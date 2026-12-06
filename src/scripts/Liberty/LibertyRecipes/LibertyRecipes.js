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

RC.save = function ( list )
{
   LC.writeText( RC.dir() + "/recipes.json", JSON.stringify( list, null, 1 ) );
   RC.writeDockerScripts( list );
};

RC.safeName = function ( name )
{
   return name.replace( /[^A-Za-z0-9 _\-]/g, "" ).trim() || "Recipe";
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
   let n = Math.min( view.processing.length, view.historyIndex );
   for ( let i = 0; i < n; ++i )
   {
      let P = view.processing[i];
      let id = P.processId();
      let src = null;
      if ( id != "Script" && id != "UnknownProcess" )
         try { src = P.toSource( "JavaScript", "P" ); } catch ( e ) { src = null; }
      steps.push( { id: id, source: src } );
   }
   return steps;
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
   let recordedId = recipe.sourceId || "";
   let made = [];   // pictures made while replaying: { id, base }
   let names = {};  // name in the recipe -> name now
   recipe.steps.forEach( ( s, i ) =>
   {
      if ( s.enabled === false )
         return;
      let notes = [];
      try
      {
         let mainId = view.id;
         let open = RC.openIds();
         let source = RC.renameInSource( s.source, t =>
         {
            let to = null;
            if ( names.hasOwnProperty( t ) )
               to = names[t];
            else if ( recordedId.length && t == recordedId )
               to = mainId;
            else
            {
               // A picture made earlier in this replay with the same base name.
               let b = RC.baseName( t, recordedId );
               for ( let k = made.length - 1; k >= 0; --k )
                  if ( b.length && made[k].base == b && open.indexOf( made[k].id ) >= 0 )
                  {
                     to = made[k].id;
                     break;
                  }
               // Old recipes (no recorded picture name): 'Image1' means this picture.
               if ( to === null && !recordedId.length && open.indexOf( t ) < 0 &&
                    /\d+$/.test( t ) && RC.baseName( t ) == RC.baseName( mainId ) )
                  to = mainId;
            }
            if ( to !== null && to != t )
            {
               names[t] = to;
               if ( notes.indexOf( t ) < 0 )
                  notes.push( t );
               return to;
            }
            return t;
         } );

         let P = RC.instance( source );

         // Renaming the picture: if that name is already taken by another picture,
         // use a free one and remember it for later steps.
         if ( s.id == "ImageIdentifier" && P.id && P.id != mainId && open.indexOf( P.id ) >= 0 )
         {
            let want = P.id, n = 1;
            while ( open.indexOf( want + n ) >= 0 )
               ++n;
            P.id = want + n;
            names[want] = P.id;
            notes.push( want + " -> " + P.id + " (name in use)" );
         }

         let ok = P.executeOn( view );

         // Note the pictures this step made.
         RC.openIds().forEach( id =>
         {
            if ( open.indexOf( id ) < 0 )
               made.push( { id: id, base: RC.baseName( id, view.id ) } );
         } );
         // The picture itself may have been renamed.
         if ( view.id != mainId && recordedId.length )
            names[recordedId] = view.id;

         log.push( ( i + 1 ) + ". " + s.id + ( ok ? "" : "  (did not run)" ) +
                   ( notes.length ? "   [" + notes.map( t => t.indexOf( "->" ) > 0 ? t : t + " -> " + names[t] ).join( ", " ) + "]" : "" ) );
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
   this.recipes = RC.load();
   this.recorded = [];
   this.windowTitle = "Liberty Recipes";

   let head = LC.heading( this, "Recipes",
      "Do your steps on one picture, record them here, then replay them on other pictures with one click." );

   // ---------------- record
   let recTitle = new Label( this );
   recTitle.useRichText = true;
   recTitle.text = "<b>1. Record the steps from a picture you have processed</b>";
   this.source = LC.viewCombo( this );
   this.source.onItemSelected = function () { self.readSteps(); };
   this.steps = new TreeBox( this );
   this.steps.numberOfColumns = 1;
   this.steps.headerVisible = false;
   this.steps.rootDecoration = false;
   this.steps.setScaledMinSize( 300, 170 );
   this.steps.toolTip = "Untick any step you do not want in the recipe.\n" +
                        "Steps that depend on one picture (like a crop or DynamicBackgroundExtraction samples) may not suit other pictures.";
   this.nameEdit = new Edit( this );
   this.nameEdit.toolTip = "Give the recipe a name, e.g. 'My nebula finish'";
   let saveRec = LC.button( this, "Save recipe", "", function () { self.saveRecipe(); } );

   // ---------------- use
   let useTitle = new Label( this );
   useTitle.useRichText = true;
   useTitle.text = "<b>2. Your recipes</b>";
   this.list = new TreeBox( this );
   this.list.numberOfColumns = 2;
   this.list.headerVisible = false;
   this.list.rootDecoration = false;
   this.list.setScaledMinSize( 300, 170 );
   this.list.onCurrentNodeUpdated = function () { self.showRecipe(); };
   this.detail = new Label( this );
   this.detail.wordWrapping = true;
   this.detail.styleSheet = "QLabel { color: #8a8a8a; }";
   this.target = LC.viewCombo( this );
   this.allOpen = new CheckBox( this );
   this.allOpen.text = "Every open picture";
   let applyB = LC.button( this, "Apply recipe", "Run the recipe's steps on the picture", function () { self.applyRecipe(); } );
   applyB.defaultButton = true;
   let renameB = LC.button( this, "Rename", "", function () { self.renameRecipe(); } );
   let deleteB = LC.button( this, "Delete", "", function () { self.deleteRecipe(); } );

   let dockNote = new Label( this );
   dockNote.wordWrapping = true;
   dockNote.text = "Tip: your recipes also appear in the Liberty Docker's settings (⚙), under 'Liberty Recipes', " +
                   "so you can put them on the Docker as one-click buttons.";
   dockNote.styleSheet = "QLabel { color: #8a8a8a; }";

   let close = LC.button( this, "Close", "", function () { self.ok(); } );

   let left = new VerticalSizer;
   left.spacing = 6;
   left.add( recTitle );
   left.add( this.source );
   left.add( this.steps, 100 );
   left.add( LC.row( [ LC.label( this, "Name:" ), this.nameEdit, saveRec ] ) );

   let right = new VerticalSizer;
   right.spacing = 6;
   right.add( useTitle );
   right.add( this.list, 100 );
   right.add( this.detail );
   right.add( LC.row( [ LC.label( this, "Apply to:" ), this.target ] ) );
   right.add( LC.row( [ this.allOpen, null, renameB, deleteB, applyB ] ) );

   this.sizer = new VerticalSizer;
   this.sizer.margin = 10;
   this.sizer.spacing = 10;
   this.sizer.add( head );
   this.sizer.add( LC.row( [ left, 16, right ] ) );
   this.sizer.add( dockNote );
   this.sizer.add( LC.row( [ null, close ] ) );
   this.adjustToContents();

   this.readSteps();
   this.fillList();
   }

   readSteps()
   {
      this.steps.clear();
      let v = this.source.selectedView();
      this.recorded = v ? RC.stepsOf( v ) : [];
      if ( this.recorded.length == 0 )
      {
         let n = new TreeBoxNode( this.steps );
         n.setText( 0, v ? "This picture has no steps yet." : "Open a picture first." );
         return;
      }
      this.recorded.forEach( ( s, i ) =>
      {
         let n = new TreeBoxNode( this.steps );
         n.setText( 0, ( i + 1 ) + ".  " + s.id + ( s.source ? "" : "   (a script: cannot be recorded)" ) );
         n.checkable = !!s.source;
         n.checked = !!s.source;
         n.step = s;
      } );
   }

   saveRecipe()
   {
      let name = this.nameEdit.text.trim();
      if ( !name.length )
         return LC.message( "Type a name for the recipe first.", "Recipes", true );
      let steps = [];
      for ( let i = 0; i < this.steps.numberOfChildren; ++i )
      {
         let n = this.steps.child( i );
         if ( n.step && n.step.source && n.checked )
            steps.push( { id: n.step.id, source: n.step.source } );
      }
      if ( steps.length == 0 )
         return LC.message( "Tick at least one step first.", "Recipes", true );
      let at = this.recipes.findIndex( r => r.name.toLowerCase() == name.toLowerCase() );
      if ( at >= 0 && !LC.ask( "A recipe called '" + name + "' already exists. Replace it?", "Recipes" ) )
         return;
      let src = this.source.selectedView();
      let r = { name: name, sourceId: src ? src.id : "", steps: steps, made: ( new Date ).toISOString().substring( 0, 10 ) };
      if ( at >= 0 ) this.recipes[at] = r; else this.recipes.push( r );
      RC.save( this.recipes );
      this.fillList( name );
      this.nameEdit.text = "";
   }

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
      this.detail.text = r ? r.steps.map( ( s, i ) => ( i + 1 ) + ". " + s.id ).join( "   " ) : "No recipes yet.";
   }

   applyRecipe()
   {
      let r = this.current();
      if ( !r )
         return LC.message( "Choose a recipe first.", "Recipes", true );
      let views = this.allOpen.checked ? LC.openViews() : [ this.target.selectedView() ];
      views = views.filter( v => v );
      if ( views.length == 0 )
         return LC.message( "Open a picture first.", "Recipes", true );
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
         r.name = e.text.trim();
         RC.save( this.recipes );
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

function main()
{
   LC.hideConsole();
   // Started from a Docker button: replay that recipe on the active picture straight away.
   if ( typeof LIBERTY_RECIPE_RUN !== "undefined" )
   {
      let r = RC.load().find( x => x.name == LIBERTY_RECIPE_RUN );
      let v = LC.activeView();
      if ( !r )
         return LC.message( "The recipe '" + LIBERTY_RECIPE_RUN + "' was not found. It may have been deleted.", "Recipes", true );
      if ( !v )
         return LC.message( "Click on the picture you want the recipe used on, then try again.", "Recipes", true );
      console.writeln( "<end><cbr>Liberty Recipes: '" + r.name + "' on " + v.id );
      RC.apply( r, v ).forEach( l => console.writeln( "   " + l ) );
      return;
   }
   new RecipesDialog().execute();
}

if ( typeof LIBERTY_TEST === "undefined" )
   main();
