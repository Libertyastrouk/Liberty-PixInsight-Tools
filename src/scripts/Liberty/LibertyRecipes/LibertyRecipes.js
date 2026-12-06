// ----------------------------------------------------------------------------
// Liberty Recipes - record the steps you did on one picture, replay them on the next
// Free and open source (MIT). https://github.com/Libertyastrouk/Liberty-PixInsight-Tools
// ----------------------------------------------------------------------------

#feature-id    LibertyRecipes : Liberty > Recipes
#feature-icon  LibertyRecipes.svg
#feature-info  Records the processing steps you did on one picture (for example \
               BlurXTerminator, StarXTerminator, a stretch and curves) and replays \
               them on another picture with one click. Your recipes can also go on \
               the Liberty Docker.

#engine v8

#include "../LibertyCommon/LibertyCommon.jsh"
#include "../LibertyDocker/LibertyDockerCore.jsh"

"use strict";

var RC = {};

RC.dir = function ()
{
   let d = LC.dataDir() + "/Recipes";
   if ( !File.directoryExists( d ) )
      File.createDirectory( d, true );
   return d;
};

RC.load = function ()
{
   try
   {
      let p = RC.dir() + "/recipes.json";
      if ( File.exists( p ) )
         return JSON.parse( File.readTextFile( p ) );
   }
   catch ( e ) {}
   return [];
};

RC.save = function ( list, renamed )
{
   LC.writeText( RC.dir() + "/recipes.json", JSON.stringify( list, null, 1 ) );
   RC.writeDockerScripts( list );
   // Keep the Liberty Docker in step: renamed recipes follow, deleted ones go.
   try { LL.syncRecipes( RC.dir(), renamed || null ); } catch ( e ) {}
};

RC.safeName = function ( name )
{
   return name.replace( /[^A-Za-z0-9 _\-]/g, "" ).trim() || "Recipe";
};

// Two names that would make the same Docker script file.
RC.sameName = function ( a, b )
{
   return RC.safeName( a ).toLowerCase() == RC.safeName( b ).toLowerCase();
};

RC.scriptPath = function ( name )
{
   return RC.dir() + "/" + RC.safeName( name ) + ".js";
};

// Each recipe also becomes a tiny script, so the Liberty Docker can show it as a button.
RC.writeDockerScripts = function ( list )
{
   let dir = RC.dir();
   try
   {
      File.searchDirectory( dir + "/*.js", false ).forEach( f => { try { File.remove( f ); } catch ( e ) {} } );
   }
   catch ( e ) {}
   let me = #__FILE__;
   me = File.extractDrive( me ) + File.extractDirectory( me ) + "/LibertyRecipes.js";
   list.forEach( r =>
   {
      let safe = RC.safeName( r.name );
      LC.writeText( dir + "/" + safe + ".js",
         "// Liberty Recipe: " + safe + " (made by Liberty Recipes; replays the recipe on the active picture)\n" +
         "#feature-id    Recipe" + safe.replace( / /g, "" ) + " : Liberty Recipes > " + safe + "\n" +
         "#feature-icon  " + File.extractDrive( me ) + File.extractDirectory( me ) + "/LibertyRecipes.svg\n" +
         "#engine v8\n" +
         "var LIBERTY_RECIPE_RUN = " + JSON.stringify( r.name ) + ";\n" +
         "#include \"" + me + "\"\n" );
   } );
};

// The steps in a picture's history that can be replayed.
RC.stepsOf = function ( view )
{
   let steps = [];
   let srcOf = P =>
   {
      let id = P.processId();
      if ( id == "Script" || id == "UnknownProcess" )
         return null;
      try { return P.toSource( "JavaScript", "P" ); } catch ( e ) { return null; }
   };
   // The step that made this picture (for example ChannelExtraction, StarXTerminator's stars
   // picture, or PixelMath 'create new image'). It is not in the picture's own history.
   try
   {
      let ip = view.initialProcessing;
      for ( let i = 0; ip && i < ip.length; ++i )
      {
         let src = srcOf( ip[i] );
         if ( src )
            steps.push( { id: ip[i].processId(), source: src, start: RC.startOf( src ), pic: view.id, initial: true } );
      }
   }
   catch ( e ) {}
   // Steps after historyIndex were undone (Ctrl+Z) but can still be redone: keep them too,
   // marked, so undoing by mistake does not lose them.
   let n = view.processing.length;
   for ( let i = 0; i < n; ++i )
   {
      let P = view.processing[i];
      let id = P.processId();
      let src = srcOf( P );
      let s = { id: id, source: src, start: RC.startOf( src ), pic: view.id };
      if ( i >= view.historyIndex )
         s.undone = true;
      steps.push( s );
   }
   return steps;
};

// Which picture a recipe step belongs to. The picture's name is part of it: a stars picture's
// first step (the StarXTerminator that made it) has the same time as the step on the main picture.
RC.groupOf = function ( s )
{
   return s.group ? s.group + "|" + ( ( s.names && s.names[0] ) || s.pic || "" ) : "";
};

// True for a picture made by a step (a stars picture, an extracted channel, a PixelMath new image).
RC.isMadePicture = function ( view )
{
   try
   {
      let ip = view.initialProcessing;
      for ( let i = 0; ip && i < ip.length; ++i )
      {
         let id = ip[i].processId();
         if ( id != "Script" && id != "UnknownProcess" )
            return true;
      }
   }
   catch ( e ) {}
   return false;
};

// What makes a remembered step the same step next time. The step that made a picture has the
// same start time as the step in its parent picture's history, so it is kept apart.
RC.stepKey = function ( s )
{
   return s.start ? ( s.initial ? "made:" : "" ) + s.start : "";
};

// When a step was done, from the comment PixInsight puts at the top of its source.
RC.startOf = function ( source )
{
   let m = source ? /Start time:\s*(\S+)/.exec( source ) : null;
   return m ? m[1] : "";
};

// ---------------------------------------------------------------------------
// Remembered steps. Every picture's steps are kept on disk, so they are not
// lost when the picture is closed, a step is undone, or a different picture
// is picked by mistake. One entry per picture's processing session; the same
// session is recognised by its steps' start times, even if the picture was renamed.

RC.MEMORY_MAX = 100;

RC.loadMemory = function ()
{
   try
   {
      let p = RC.dir() + "/memory.json";
      if ( File.exists( p ) )
         return JSON.parse( File.readTextFile( p ) );
   }
   catch ( e ) {}
   return [];
};

RC.saveMemory = function ( list )
{
   list.sort( ( a, b ) => ( b.when || "" ).localeCompare( a.when || "" ) );
   LC.writeText( RC.dir() + "/memory.json", JSON.stringify( list.slice( 0, RC.MEMORY_MAX ), null, 1 ) );
};

// Adds a picture's steps to the memory list. Returns the number of new steps.
RC.rememberInto = function ( memory, view )
{
   let steps = RC.stepsOf( view ).filter( s => s.source );
   if ( steps.length == 0 )
      return 0;
   // Find this picture's entry by its own steps; by the step that made it only if the name matches too
   // (one step can make several pictures, like ChannelExtraction's R, G and B).
   let own = steps.filter( s => !s.initial && s.start ).map( RC.stepKey );
   let entry = memory.find( e => e.steps.some( s => own.indexOf( RC.stepKey( s ) ) >= 0 ) );
   if ( !entry )
   {
      let made = steps.filter( s => s.initial && s.start ).map( RC.stepKey );
      entry = memory.find( e => RC.entryNames( e ).indexOf( view.id ) >= 0 && e.steps.some( s => made.indexOf( RC.stepKey( s ) ) >= 0 ) );
   }
   if ( !entry )
   {
      entry = { picture: view.id, file: "", when: "", steps: [] };
      memory.push( entry );
   }
   let added = 0;
   steps.forEach( s =>
   {
      let had = s.start.length ? entry.steps.find( x => RC.stepKey( x ) == RC.stepKey( s ) ) : null;
      if ( !had )
      {
         entry.steps.push( s );
         ++added;
      }
      else if ( !!had.undone != !!s.undone )
      {
         // undone or redone since last time
         if ( s.undone ) had.undone = true; else delete had.undone;
         ++added;
      }
   } );
   entry.steps.sort( ( a, b ) => a.start.localeCompare( b.start ) );
   entry.picture = view.id;
   try { entry.file = view.window.filePath || entry.file; } catch ( e ) {}
   if ( added || !entry.when )
      entry.when = ( new Date ).toISOString();
   return added;
};

// Remembers the steps of every open picture. Returns { pictures, steps }.
RC.rememberAll = function ()
{
   let memory = RC.loadMemory();
   let r = { pictures: 0, steps: 0 };
   LC.openViews().forEach( v =>
   {
      let n = RC.rememberInto( memory, v );
      if ( n ) { ++r.pictures; r.steps += n; }
   } );
   if ( r.steps )
      RC.saveMemory( memory );
   return r;
};

// "09:37" from an ISO time, with the date if it is not today.
RC.niceTime = function ( iso )
{
   if ( !iso ) return "";
   let d = new Date( iso );
   if ( isNaN( d.getTime() ) ) return "";
   let p = n => ( n < 10 ? "0" : "" ) + n;
   let t = p( d.getHours() ) + ":" + p( d.getMinutes() );
   let now = new Date;
   if ( d.toDateString() == now.toDateString() )
      return t;
   return d.getDate() + " " + [ "Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec" ][d.getMonth()] + " " + t;
};

// Words inside the quoted text of a step (picture names used by PixelMath and others).
RC.quotedWords = function ( source )
{
   let w = [];
   ( source || "" ).replace( /"(?:[^"\\]|\\.)*"/g, q => { q.replace( /[A-Za-z_][A-Za-z0-9_]*/g, t => { if ( w.indexOf( t ) < 0 ) w.push( t ); return t; } ); return q; } );
   return w;
};

// The names a remembered picture had.
RC.entryNames = function ( e )
{
   let names = [ e.picture ];
   e.steps.forEach( x => { if ( x.pic && names.indexOf( x.pic ) < 0 ) names.push( x.pic ); } );
   return names;
};

// Puts steps of a remembered picture into the recipe being built, in the order they were done.
// Pictures made along the way that these steps use (the stars picture in 'stars+starless',
// the channels ChannelCombination puts back together) come with them, so their own steps
// (for example a stretch of the stars) and the step that made them are not missed.
// Returns { added, also: [ picture names brought in ] }.
RC.addToDraft = function ( draft, memory, entry, picked )
{
   let r = { added: 0, also: [] };
   let have = s => s.start && draft.steps.some( x => x.start == s.start );
   let put = ( e, s, ticked ) =>
   {
      if ( ( s.undone && !ticked ) || have( s ) )
         return false;
      let c = JSON.parse( JSON.stringify( s ) );
      c.group = ( e.steps.length ? RC.stepKey( e.steps[0] ) : "" ) || e.picture;
      c.names = RC.entryNames( e );
      delete c.undone;
      draft.steps.push( c );
      ++r.added;
      return true;
   };
   picked.forEach( s => put( entry, s, true ) );

   // Follow the pictures the steps use, a few levels deep.
   let done = [ entry ];
   let queue = picked.slice();
   for ( let round = 0; round < 4 && queue.length; ++round )
   {
      let words = [], starts = [];
      queue.forEach( s => { RC.quotedWords( s.source ).forEach( w => { if ( words.indexOf( w ) < 0 ) words.push( w ); } ); if ( s.start ) starts.push( s.start ); } );
      queue = [];
      memory.forEach( c =>
      {
         if ( done.indexOf( c ) >= 0 || !c.steps.length || !c.steps[0].initial )
            return;
         let used = RC.entryNames( c ).some( n => words.indexOf( n ) >= 0 ) || starts.indexOf( c.steps[0].start ) >= 0;
         if ( !used )
            return;
         done.push( c );
         let any = false;
         c.steps.forEach( s => { if ( put( c, s ) ) { any = true; queue.push( s ); } } );
         if ( any && r.also.indexOf( c.picture ) < 0 )
            r.also.push( c.picture );
      } );
   }
   if ( draft.steps.every( x => x.start ) )
      draft.steps.sort( ( a, b ) => a.start.localeCompare( b.start ) );
   return r;
};

// The recipe being built (kept on disk so it survives closing the window).
RC.loadDraft = function ()
{
   try
   {
      let p = RC.dir() + "/draft.json";
      if ( File.exists( p ) )
         return JSON.parse( File.readTextFile( p ) );
   }
   catch ( e ) {}
   return { name: "", steps: [] };
};

RC.saveDraft = function ( d )
{
   LC.writeText( RC.dir() + "/draft.json", JSON.stringify( d, null, 1 ) );
};

RC.instance = function ( source )
{
   let f = new Function( source + "\nreturn P;" );
   return f();
};

// Ids of all open pictures.
RC.openIds = function ()
{
   return LC.openViews().map( v => v.id );
};

// A picture name with the main picture's name taken out and any number on the end dropped,
// so 'stars', 'stars1' and 'stars2' (PixInsight adds a number when a name is in use)
// are seen as the same picture, and so are 'Image1_stars', 'Image4_stars' and 'stars'
// (StarXTerminator calls its stars picture '<picture>_stars').
RC.baseName = function ( id, mainId )
{
   let b = id;
   if ( mainId && mainId.length )
      b = b.split( mainId ).join( "" );
   return b.replace( /\d+$/, "" ).replace( /^_+|_+$/g, "" );
};

// Changes picture names, but only inside the quoted text of a step
// (PixelMath expressions, image names), never the setting names themselves.
RC.renameInSource = function ( source, fn )
{
   return source.replace( /"(?:[^"\\]|\\.)*"/g, q =>
      q.replace( /[A-Za-z_][A-Za-z0-9_]*/g, t => fn( t ) ) );
};

// Replays a recipe on a picture. Returns a list of messages.
// Pictures a step makes (for example the stars image from StarXTerminator) get a different
// name each time: PixInsight calls it 'stars1' when 'stars' is already open. So every new
// picture is noted, and later steps that name it (for example PixelMath 'stars+starless')
// are pointed at the new one.
RC.apply = function ( recipe, view )
{
   let log = [];
   let made = [];   // pictures made while replaying: { id, base }
   let names = {};  // name in the recipe -> name now
   let viewOf = id => LC.openViews().find( v => v.id == id ) || null;

   // A recipe can hold steps from more than one picture: the main picture, and pictures
   // a step made (for example the stars picture from StarXTerminator, stretched on its own).
   // Steps are grouped by the picture they were done on. The main picture is the first group
   // that was not made by a step (a made picture's group starts with the step that made it).
   let steps = recipe.steps.filter( s => s.enabled !== false );
   let madeGroups = steps.filter( s => s.group && ( s.initial || s.group.indexOf( "made:" ) == 0 ) ).map( RC.groupOf );
   let firstMain = steps.find( s => !s.group || madeGroups.indexOf( RC.groupOf( s ) ) < 0 );
   let mainGroup = firstMain ? RC.groupOf( firstMain ) : ( steps.length ? RC.groupOf( steps[0] ) : "" );
   let inMain = s => !s.group || RC.groupOf( s ) == mainGroup;
   let mainIds = [];
   if ( recipe.sourceId ) mainIds.push( recipe.sourceId );
   steps.forEach( s => { if ( inMain( s ) && s.pic && mainIds.indexOf( s.pic ) < 0 ) mainIds.push( s.pic ); } );
   let bases = t => mainIds.length ? mainIds.map( m => RC.baseName( t, m ) ) : [ RC.baseName( t ) ];

   // The picture made during this replay that matches a name from the recipe.
   let findMade = ( t, open ) =>
   {
      let bs = bases( t ).filter( b => b.length );
      for ( let k = made.length - 1; k >= 0; --k )
         if ( bs.indexOf( made[k].base ) >= 0 && open.indexOf( made[k].id ) >= 0 )
            return made[k].id;
      return null;
   };

   recipe.steps.forEach( ( s, i ) =>
   {
      if ( s.enabled === false )
         return;
      let notes = [];
      // The name the picture had when this step was recorded.
      let recordedId = s.pic || recipe.sourceId || "";
      try
      {
         let open = RC.openIds();

         // The step that made a picture runs on the main picture, once.
         if ( s.initial && steps.some( x => x !== s && !x.initial && x.start && x.start == s.start ) )
         {
            log.push( ( i + 1 ) + ". " + s.id + "  (already done above)" );
            return;
         }

         // Which picture this step runs on.
         let target = view;
         if ( !inMain( s ) && !s.initial )
         {
            let found = null;
            ( s.names && s.names.length ? s.names : [ recordedId ] ).forEach( c =>
            {
               if ( found || !c ) return;
               if ( names.hasOwnProperty( c ) && open.indexOf( names[c] ) >= 0 ) found = names[c];
               else found = findMade( c, open );
            } );
            target = found ? viewOf( found ) : null;
            if ( !target )
            {
               log.push( ( i + 1 ) + ". " + s.id + "  SKIPPED: the picture '" + recordedId + "' it was done on has not been made" );
               return;
            }
            if ( target.id != recordedId )
               notes.push( "on " + target.id );
         }
         else if ( s.initial && !inMain( s ) )
         {
            notes.push( "makes " + recordedId );
         }
         let targetId = target.id;

         // A rename step keeps its own new name (made free below if it is in use).
         let source = s.id == "ImageIdentifier" ? s.source : RC.renameInSource( s.source, t =>
         {
            let to = null;
            if ( names.hasOwnProperty( t ) )
               to = names[t];
            else if ( recordedId.length && t == recordedId && !s.initial )
               to = targetId;
            else
            {
               to = findMade( t, open );
               // Old recipes (no recorded picture name): 'Image1' means this picture.
               if ( to === null && !recordedId.length && open.indexOf( t ) < 0 &&
                    /\d+$/.test( t ) && RC.baseName( t ) == RC.baseName( view.id ) )
                  to = view.id;
               // A picture that was open before the recipe started: it may be left over from
               // another picture (like an old 'stars'), so say so.
               if ( to === null && !s.initial && open.indexOf( t ) >= 0 && t != targetId && t != view.id &&
                    !made.some( m => m.id == t ) && notes.indexOf( "uses " + t + " (already open: check it is the right picture)" ) < 0 )
                  notes.push( "uses " + t + " (already open: check it is the right picture)" );
            }
            if ( to !== null && to != t )
            {
               names[t] = to;
               if ( notes.indexOf( t + " -> " + to ) < 0 )
                  notes.push( t + " -> " + to );
               return to;
            }
            return t;
         } );

         let P = RC.instance( source );

         // Renaming the picture: if that name is already taken by another picture,
         // use a free one and remember it for later steps.
         if ( s.id == "ImageIdentifier" && P.id && P.id != targetId && open.indexOf( P.id ) >= 0 )
         {
            // 'starless' -> 'starless1'; 'starless3' -> 'starless4' (not 'starless31').
            let want = P.id, stem = want.replace( /\d+$/, "" ) || want, n = 1;
            while ( open.indexOf( stem + n ) >= 0 )
               ++n;
            P.id = stem + n;
            names[want] = P.id;
            notes.push( "renamed " + P.id + " (" + want + " is in use)" );
         }

         let ok = P.executeOn( target );

         // Note the pictures this step made.
         let newIds = RC.openIds().filter( id => open.indexOf( id ) < 0 );
         newIds.forEach( id => made.push( { id: id, base: RC.baseName( id, view.id ) } ) );
         // The step that made a picture: later steps on that picture use the new one.
         if ( s.initial && newIds.length && recordedId.length )
         {
            let b = bases( recordedId );
            let hit = newIds.find( id => b.indexOf( RC.baseName( id, view.id ) ) >= 0 ) || newIds[0];
            ( s.names && s.names.length ? s.names : [ recordedId ] ).forEach( c => { if ( c ) names[c] = hit; } );
            if ( hit != recordedId )
               notes.push( recordedId + " -> " + hit );
         }
         // The picture itself may have been renamed.
         if ( target.id != targetId )
         {
            if ( recordedId.length ) names[recordedId] = target.id;
            names[targetId] = target.id;
            made.forEach( m => { if ( m.id == targetId ) m.id = target.id; } );
         }

         log.push( ( i + 1 ) + ". " + s.id + ( ok ? "" : "  (did not run)" ) +
                   ( notes.length ? "   [" + notes.join( ", " ) + "]" : "" ) );
      }
      catch ( e )
      {
         log.push( ( i + 1 ) + ". " + s.id + "  FAILED: " + e );
      }
      CoreApplication.processEvents();
   } );
   return log;
};

class RecipesDialog extends Dialog
{
   constructor()
   {
   super();
   let self = this;
   RC.rememberAll();
   this.recipes = RC.load();
   this.memory = RC.loadMemory();
   this.draft = RC.loadDraft();
   this.windowTitle = "Liberty Recipes";

   let head = LC.heading( this, "Recipes",
      "Your steps are remembered by themselves, even after a picture is closed or you pick the wrong one. " +
      "Pick the steps you want, build a recipe, then use it on other pictures with one click." );

   let title = ( t ) => { let l = new Label( this ); l.useRichText = true; l.text = "<b>" + t + "</b>"; return l; };

   // ---------------- 1. remembered steps
   this.source = new ComboBox( this );
   this.source.setScaledMinWidth( 440 );
   this.source.toolTip = "Every picture you have worked on, newest first. (open) = the picture is open now.";
   this.source.onItemSelected = function () { self.showSteps(); };
   this.steps = new TreeBox( this );
   this.steps.numberOfColumns = 2;
   this.steps.headerVisible = false;
   this.steps.rootDecoration = false;
   this.steps.setScaledMinSize( 440, 260 );
   this.steps.toolTip = "Tick the steps you want, then press 'Add to new recipe'.\n" +
                        "Steps that depend on one picture (like a crop or DynamicBackgroundExtraction samples) may not suit other pictures.";
   let tickAll = LC.button( this, "Tick all", "", function () { self.tickSteps( true ); } );
   let tickNone = LC.button( this, "Untick all", "", function () { self.tickSteps( false ); } );
   let forget = LC.button( this, "Forget", "Remove this picture's remembered steps from the list", function () { self.forgetEntry(); } );
   let addB = LC.button( this, "Add to new recipe  →", "Put the ticked steps at the end of the new recipe", function () { self.addTicked(); } );

   // ---------------- 2. new recipe
   this.draftList = new TreeBox( this );
   this.draftList.numberOfColumns = 2;
   this.draftList.headerVisible = false;
   this.draftList.rootDecoration = false;
   this.draftList.setScaledMinSize( 320, 260 );
   this.draftList.toolTip = "The steps of the recipe you are building, in the order they will run.\nIt is kept even if you close this window.";
   let upB = LC.button( this, "Up", "", function () { self.moveDraft( -1 ); } );
   let downB = LC.button( this, "Down", "", function () { self.moveDraft( 1 ); } );
   let removeB = LC.button( this, "Remove", "", function () { self.removeDraft(); } );
   let clearB = LC.button( this, "Clear", "", function () { self.clearDraft(); } );
   this.nameEdit = new Edit( this );
   this.nameEdit.toolTip = "Give the recipe a name, e.g. 'My nebula finish'";
   this.nameEdit.text = this.draft.name || "";
   this.nameEdit.onTextUpdated = function () { self.draft.name = this.text; RC.saveDraft( self.draft ); };
   let saveRec = LC.button( this, "Save recipe", "", function () { self.saveRecipe(); } );

   // ---------------- 3. your recipes
   this.list = new TreeBox( this );
   this.list.numberOfColumns = 2;
   this.list.headerVisible = false;
   this.list.rootDecoration = false;
   this.list.setScaledMinSize( 300, 200 );
   this.list.onCurrentNodeUpdated = function () { self.showRecipe(); };
   this.detail = new Label( this );
   this.detail.wordWrapping = true;
   this.detail.setScaledMinHeight( 50 );
   this.target = LC.viewCombo( this );
   // Do not offer a stars or channel picture first: pick the newest main picture instead.
   if ( this.target.views.length && RC.isMadePicture( this.target.selectedView() ) )
      for ( let i = this.target.views.length - 1; i >= 0; --i )
         if ( !RC.isMadePicture( this.target.views[i] ) )
         {
            this.target.currentItem = i;
            break;
         }
   this.allOpen = new CheckBox( this );
   this.allOpen.text = "Every open picture";
   let applyB = LC.button( this, "Apply recipe", "Run the recipe's steps on the picture", function () { self.applyRecipe(); } );
   applyB.defaultButton = true;
   let editB = LC.button( this, "Edit", "Put this recipe's steps in the new recipe, to change them", function () { self.editRecipe(); } );
   let renameB = LC.button( this, "Rename", "", function () { self.renameRecipe(); } );
   let deleteB = LC.button( this, "Delete", "", function () { self.deleteRecipe(); } );

   let tip = new Label( this );
   tip.wordWrapping = true;
   tip.text = "While this window is open PixInsight waits for it, so close it to carry on working. " +
              "To use a recipe without opening this window, put it on the Liberty Docker (⚙ settings, 'Liberty Recipes') " +
              "or use Script > Liberty Recipes. Script > Liberty > Remember Steps saves your steps straight away.";

   let close = LC.button( this, "Close", "", function () { self.ok(); } );

   let colA = new VerticalSizer; colA.spacing = 6;
   colA.add( title( "1. Steps you have done" ) );
   colA.add( this.source );
   colA.add( this.steps, 100 );
   colA.add( LC.row( [ tickAll, tickNone, null, forget ] ) );
   colA.add( LC.row( [ null, addB ] ) );

   let colB = new VerticalSizer; colB.spacing = 6;
   colB.add( title( "2. New recipe" ) );
   colB.add( this.draftList, 100 );
   colB.add( LC.row( [ upB, downB, null, removeB, clearB ] ) );
   colB.add( LC.row( [ LC.label( this, "Name:" ), this.nameEdit, saveRec ] ) );

   let colC = new VerticalSizer; colC.spacing = 6;
   colC.add( title( "3. Your recipes" ) );
   colC.add( this.list, 100 );
   colC.add( this.detail );
   colC.add( LC.row( [ editB, null, renameB, deleteB ] ) );
   colC.add( LC.row( [ LC.label( this, "Apply to:" ), this.target ] ) );
   colC.add( LC.row( [ this.allOpen, null, applyB ] ) );

   this.sizer = new VerticalSizer;
   this.sizer.margin = 10;
   this.sizer.spacing = 10;
   this.sizer.add( head );
   this.sizer.add( LC.row( [ colA, 16, colB, 16, colC ] ), 100 );
   this.sizer.add( tip );
   this.sizer.add( LC.row( [ null, close ] ) );
   this.adjustToContents();

   this.fillSources();
   this.showDraft();
   this.fillList();
   }

   // ---------------------------------------------------------- 1. steps

   fillSources( keep )
   {
      let openKeys = [];
      LC.openViews().forEach( v => RC.stepsOf( v ).forEach( s => { let k = RC.stepKey( s ); if ( k ) openKeys.push( k ); } ) );
      let isOpen = e => e.steps.some( s => { let k = RC.stepKey( s ); return k && openKeys.indexOf( k ) >= 0; } );
      let isMade = e => e.steps.length > 0 && !!e.steps[0].initial;
      // Open main pictures first, then pictures made from them (stars, channels), then closed ones;
      // newest first within each.
      let rank = e => ( isOpen( e ) ? 0 : 2 ) + ( isMade( e ) ? 1 : 0 );
      this.order = this.memory.map( ( e, i ) => i );
      this.order.sort( ( a, b ) => ( rank( this.memory[a] ) - rank( this.memory[b] ) ) || ( a - b ) );
      this.source.clear();
      let pick = 0;
      this.order.forEach( ( mi, i ) =>
      {
         let e = this.memory[mi];
         // When the steps were done, so two sessions on pictures with the same name can be told apart.
         let t0 = RC.niceTime( e.steps.length ? e.steps[0].start : e.when );
         let t1 = RC.niceTime( e.steps.length ? e.steps[e.steps.length - 1].start : e.when );
         this.source.addItem( e.picture + ( isOpen( e ) ? " (open)" : "" ) + ( isMade( e ) ? " (made by a step)" : "" ) + "  -  " +
                              ( t0 == t1 ? t0 : t0 + " to " + t1 ) + "  -  " + e.steps.length + " step" + ( e.steps.length == 1 ? "" : "s" ) );
         if ( keep && e === keep )
            pick = i;
      } );
      if ( this.memory.length == 0 )
         this.source.addItem( "No steps yet: process a picture first" );
      this.source.currentItem = pick;
      this.showSteps();
   }

   entry()
   {
      return this.memory.length ? this.memory[this.order[this.source.currentItem]] : null;
   }

   showSteps()
   {
      this.steps.clear();
      let e = this.entry();
      if ( !e )
         return;
      e.steps.forEach( ( s, i ) =>
      {
         let n = new TreeBoxNode( this.steps );
         n.setText( 0, ( i + 1 ) + ".  " + s.id );
         n.setText( 1, RC.niceTime( s.start ) + ( s.undone ? "  (undone)" : "" ) + ( s.initial ? "  (made this picture)" : "" ) );
         n.checkable = true;
         n.checked = !s.undone;
         n.step = s;
      } );
      this.steps.adjustColumnWidthToContents( 0 );
   }

   tickSteps( on )
   {
      for ( let i = 0; i < this.steps.numberOfChildren; ++i )
         this.steps.child( i ).checked = on;
   }

   forgetEntry()
   {
      let e = this.entry();
      if ( !e || !LC.ask( "Forget the remembered steps of '" + e.picture + "'?\n(Your recipes are not changed.)", "Recipes" ) )
         return;
      this.memory = this.memory.filter( x => x !== e );
      RC.saveMemory( this.memory );
      this.fillSources();
   }

   addTicked()
   {
      let e = this.entry();
      if ( !e )
         return;
      let picked = [];
      for ( let i = 0; i < this.steps.numberOfChildren; ++i )
      {
         let n = this.steps.child( i );
         if ( n.checked && n.step )
            picked.push( n.step );
      }
      if ( picked.length == 0 )
         return LC.message( "Tick at least one step first.", "Recipes", true );
      let r = RC.addToDraft( this.draft, this.memory, e, picked );
      if ( r.added == 0 )
         return LC.message( "Those steps are already in the new recipe.", "Recipes", true );
      RC.saveDraft( this.draft );
      this.showDraft( this.draft.steps.length - 1 );
      if ( r.also.length )
         LC.message( "Also added the steps of the picture" + ( r.also.length == 1 ? " " : "s " ) + r.also.join( ", " ) +
                     ", made along the way and used by your steps.\n\nRemove any you do not want.", "Recipes" );
   }

   // ---------------------------------------------------------- 2. new recipe

   showDraft( select )
   {
      this.draftList.clear();
      this.draft.steps.forEach( ( s, i ) =>
      {
         let n = new TreeBoxNode( this.draftList );
         n.setText( 0, ( i + 1 ) + ".  " + s.id );
         n.setText( 1, ( s.pic || "" ) + ( s.start ? "  " + RC.niceTime( s.start ) : "" ) );
         n.index = i;
         if ( select === i )
            this.draftList.currentNode = n;
      } );
      if ( this.draft.steps.length == 0 )
      {
         let n = new TreeBoxNode( this.draftList );
         n.setText( 0, "Empty: tick steps on the left and press 'Add'." );
      }
      this.draftList.adjustColumnWidthToContents( 0 );
   }

   draftIndex()
   {
      let n = this.draftList.currentNode;
      return ( n && typeof n.index == "number" ) ? n.index : -1;
   }

   moveDraft( d )
   {
      let i = this.draftIndex(), j = i + d;
      if ( i < 0 || j < 0 || j >= this.draft.steps.length )
         return;
      let s = this.draft.steps;
      let t = s[i]; s[i] = s[j]; s[j] = t;
      RC.saveDraft( this.draft );
      this.showDraft( j );
   }

   removeDraft()
   {
      let i = this.draftIndex();
      if ( i < 0 )
         return;
      this.draft.steps.splice( i, 1 );
      RC.saveDraft( this.draft );
      this.showDraft( Math.min( i, this.draft.steps.length - 1 ) );
   }

   clearDraft()
   {
      if ( this.draft.steps.length && !LC.ask( "Empty the new recipe?", "Recipes" ) )
         return;
      this.draft = { name: "", steps: [] };
      this.nameEdit.text = "";
      RC.saveDraft( this.draft );
      this.showDraft();
   }

   saveRecipe()
   {
      let name = this.nameEdit.text.trim();
      if ( this.draft.steps.length == 0 )
         return LC.message( "The new recipe has no steps yet. Tick steps on the left and press 'Add'.", "Recipes", true );
      if ( !name.length )
         return LC.message( "Type a name for the recipe first.", "Recipes", true );
      let at = this.recipes.findIndex( r => RC.sameName( r.name, name ) );
      if ( at >= 0 && !LC.ask( "A recipe called '" + name + "' already exists. Replace it?", "Recipes" ) )
         return;
      let r = { name: name, steps: this.draft.steps.map( s => ( { id: s.id, source: s.source, start: s.start || "", pic: s.pic || "", group: s.group || "", names: s.names || [], initial: !!s.initial } ) ),
                made: ( new Date ).toISOString().substring( 0, 10 ) };
      if ( at >= 0 ) this.recipes[at] = r; else this.recipes.push( r );
      RC.save( this.recipes );
      this.draft = { name: "", steps: [] };
      this.nameEdit.text = "";
      RC.saveDraft( this.draft );
      this.showDraft();
      this.fillList( name );
   }

   // ---------------------------------------------------------- 3. recipes

   fillList( select )
   {
      this.list.clear();
      this.recipes.forEach( r =>
      {
         let n = new TreeBoxNode( this.list );
         n.setText( 0, r.name );
         n.setText( 1, r.steps.length + " step" + ( r.steps.length == 1 ? "" : "s" ) );
         n.recipe = r;
         if ( select && r.name == select )
            this.list.currentNode = n;
      } );
      if ( !select && this.list.numberOfChildren > 0 )
         this.list.currentNode = this.list.child( 0 );
      this.list.adjustColumnWidthToContents( 0 );
      this.showRecipe();
   }

   current()
   {
      let n = this.list.currentNode;
      return ( n && n.recipe ) ? n.recipe : null;
   }

   showRecipe()
   {
      let r = this.current();
      if ( !r )
      {
         this.detail.text = "No recipes yet.";
         return;
      }
      // Say which steps run on a picture made along the way (like the stars picture).
      let steps = r.steps;
      let madeGroups = steps.filter( s => s.group && ( s.initial || s.group.indexOf( "made:" ) == 0 ) ).map( RC.groupOf );
      let main = steps.find( s => !s.group || madeGroups.indexOf( RC.groupOf( s ) ) < 0 );
      let mainGroup = main ? RC.groupOf( main ) : "";
      this.detail.text = steps.map( ( s, i ) => ( i + 1 ) + ". " + s.id +
         ( s.group && RC.groupOf( s ) != mainGroup && !s.initial ? " (on " + ( s.pic || "another picture" ) + ")" : "" ) ).join( "   " );
   }

   editRecipe()
   {
      let r = this.current();
      if ( !r )
         return;
      if ( this.draft.steps.length && !LC.ask( "The new recipe already has steps. Replace them with '" + r.name + "'?", "Recipes" ) )
         return;
      this.draft = { name: r.name, steps: JSON.parse( JSON.stringify( r.steps ) ) };
      this.draft.steps.forEach( s => { if ( !s.pic ) s.pic = r.sourceId || ""; if ( !s.start ) s.start = RC.startOf( s.source ); } );
      this.nameEdit.text = r.name;
      RC.saveDraft( this.draft );
      this.showDraft();
   }

   applyRecipe()
   {
      let r = this.current();
      if ( !r )
         return LC.message( "Choose a recipe first.", "Recipes", true );
      let views = this.allOpen.checked ? LC.openViews() : [ this.target.selectedView() ];
      views = views.filter( v => v && !v.isNull );
      if ( views.length == 0 )
         return LC.message( "Open a picture first.", "Recipes", true );
      if ( this.allOpen.checked && !LC.ask( "Use '" + r.name + "' on all " + views.length + " open pictures?\n\n   " +
                                            views.map( v => v.id ).join( "\n   " ) +
                                            "\n\nClose any you do not want it on (like stars pictures from an earlier run) first.", "Recipes" ) )
         return;
      this.cursor = new Cursor( StdCursor.Wait );
      let out = [];
      try
      {
         views.forEach( v =>
         {
            console.writeln( "<end><cbr>Liberty Recipes: '" + r.name + "' on " + v.id );
            out.push( v.id + ":\n   " + RC.apply( r, v ).join( "\n   " ) );
         } );
      }
      finally
      {
         this.cursor = new Cursor( StdCursor.Arrow );
      }
      // The pictures have new steps now: remember them and show them.
      let keep = this.entry();
      RC.rememberAll();
      this.memory = RC.loadMemory();
      this.fillSources( keep ? this.memory.find( e => e.steps.some( s => keep.steps.some( k => k.start && k.start == s.start ) ) ) : null );
      LC.message( "Recipe '" + r.name + "' done.\n\n" + out.join( "\n\n" ) + "\n\nUse Undo (Ctrl+Z) on a picture to take a step back.", "Recipes" );
   }

   renameRecipe()
   {
      let r = this.current();
      if ( !r )
         return;
      let d = new Dialog;
      d.windowTitle = "Rename recipe";
      let e = new Edit( d );
      e.text = r.name;
      e.setScaledMinWidth( 260 );
      let ok = LC.button( d, "OK", "", function () { d.ok(); } );
      ok.defaultButton = true;
      d.sizer = new VerticalSizer;
      d.sizer.margin = 8;
      d.sizer.spacing = 8;
      d.sizer.add( e );
      d.sizer.add( LC.row( [ null, ok, LC.button( d, "Cancel", "", function () { d.cancel(); } ) ] ) );
      if ( d.execute() && e.text.trim().length )
      {
         let name = e.text.trim();
         if ( this.recipes.some( x => x !== r && RC.sameName( x.name, name ) ) )
            return LC.message( "There is already a recipe called '" + name + "' (or one that differs only in punctuation).", "Recipes", true );
         // The Docker button follows the recipe to its new name.
         let renamed = {};
         renamed[RC.scriptPath( r.name )] = { path: RC.scriptPath( name ), name: name };
         r.name = name;
         RC.save( this.recipes, renamed );
         this.fillList( r.name );
      }
   }

   deleteRecipe()
   {
      let r = this.current();
      if ( !r || !LC.ask( "Delete the recipe '" + r.name + "'?", "Recipes" ) )
         return;
      this.recipes = this.recipes.filter( x => x !== r );
      RC.save( this.recipes );
      this.fillList();
   }
}

function recipesMain()
{
   LC.hideConsole();
   // Script > Liberty > Remember Steps: save every open picture's steps, then get out of the way.
   if ( typeof LIBERTY_REMEMBER !== "undefined" )
   {
      let r = RC.rememberAll();
      console.writeln( "<end><cbr>Liberty Recipes: remembered " + r.steps + " new step(s) from " + r.pictures + " picture(s)." );
      LC.message( r.steps ? "Remembered " + r.steps + " new step" + ( r.steps == 1 ? "" : "s" ) + " from " + r.pictures +
                            " picture" + ( r.pictures == 1 ? "" : "s" ) + ".\n\nOpen Liberty > Recipes when you want to make a recipe from them."
                          : "Nothing new to remember: the steps of the open pictures are already saved.", "Remember Steps" );
      return;
   }
   // Started from a Docker button: replay that recipe on the active picture straight away.
   if ( typeof LIBERTY_RECIPE_RUN !== "undefined" )
   {
      let r = RC.load().find( x => x.name == LIBERTY_RECIPE_RUN );
      let v = LC.activeView();
      if ( !r )
         return LC.message( "The recipe '" + LIBERTY_RECIPE_RUN + "' was not found. It may have been deleted.", "Recipes", true );
      if ( !v )
         return LC.message( "Click on the picture you want the recipe used on, then try again.", "Recipes", true );
      if ( RC.isMadePicture( v ) &&
           !LC.ask( "'" + v.id + "' looks like a picture made by a step (like a stars picture or one channel).\n\n" +
                    "Use the recipe '" + r.name + "' on it anyway?\n\n(Click on your main picture first to use it there.)", "Recipes" ) )
         return;
      RC.rememberAll();
      console.writeln( "<end><cbr>Liberty Recipes: '" + r.name + "' on " + v.id );
      let log = RC.apply( r, v );
      log.forEach( l => console.writeln( "   " + l ) );
      // The console is hidden, so say so when something needs a look.
      if ( log.some( l => /FAILED|SKIPPED|did not run|check it is the right picture/.test( l ) ) )
         LC.message( "Recipe '" + r.name + "' on " + v.id + ":\n\n   " + log.join( "\n   " ) +
                     "\n\nUse Undo (Ctrl+Z) on a picture to take a step back.", "Recipes", true );
      return;
   }
   new RecipesDialog().execute();
}

// PixInsight can bring its console back while a script runs; put it away again at the end too.
function main()
{
   try { recipesMain(); } finally { LC.hideConsole(); }
}

if ( typeof LIBERTY_TEST === "undefined" )
   main();
