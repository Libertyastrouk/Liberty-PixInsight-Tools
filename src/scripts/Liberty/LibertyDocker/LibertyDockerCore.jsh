// ----------------------------------------------------------------------------
// Liberty Docker - shared code
// Free and open source. https://github.com/Libertyastrouk/Liberty-PixInsight-Tools
// ----------------------------------------------------------------------------

#ifndef __LIBERTY_DOCKER_CORE_JSH
#define __LIBERTY_DOCKER_CORE_JSH

var LL = {};

LL.VERSION = "1.4.0";
LL.TITLE = "Liberty Docker";

// Processes that are not useful on a docker.
LL.SKIP_PROCESSES = { UnknownProcess: 1, NoOperation: 1, Script: 1 };

// ---------------------------------------------------------------- files ----

LL.isWindows = function ()
{
   return CoreApplication.platform == "MSWINDOWS" || CoreApplication.platform == "Windows" ||
          File.homeDirectory.indexOf( ":" ) == 1;
};

LL.dataDir = function ()
{
   let dir = LL.isWindows() ? File.homeDirectory + "/AppData/Local/LibertyDocker"
                            : File.homeDirectory + "/.LibertyDocker";
   if ( !File.directoryExists( dir ) )
      File.createDirectory( dir, true );
   return dir;
};

LL.writeText = function ( path, text )
{
   let f = new File;
   f.createForWriting( path );
   f.outText( text );
   f.close();
};

LL.scriptDir = function ()
{
   let f = #__FILE__;
   return File.extractDrive( f ) + File.extractDirectory( f );
};

// --------------------------------------------------------------- config ----

LL.defaultConfig = function ()
{
   return {
      version: 2,
      groups: [
         { name: "Main", tools: [
            { kind: "process", id: "PixelMath", name: "PixelMath" },
            { kind: "process", id: "HistogramTransformation", name: "HistogramTransformation" },
            { kind: "process", id: "CurvesTransformation", name: "CurvesTransformation" },
            { kind: "process", id: "ScreenTransferFunction", name: "ScreenTransferFunction" } ] }
      ],
      icons: { enabled: false, x: 24, y: 24, rowStep: 40, groupGap: 28, columnStep: 190, perColumn: 14 },
      lastIconIds: [],
      iconMap: {}
   };
};

LL.configPath = function ()
{
   let path = LL.dataDir() + "/docker.json";
   // Liberty Docker was called Liberty Launchpad before 1.2.0: bring the
   // saved groups across the first time.
   if ( !File.exists( path ) )
   {
      let old = ( LL.isWindows() ? File.homeDirectory + "/AppData/Local/LibertyLaunchpad"
                                 : File.homeDirectory + "/.LibertyLaunchpad" ) + "/launchpad.json";
      try
      {
         if ( File.exists( old ) )
            LL.writeText( path, File.readTextFile( old ) );
      }
      catch ( e ) {}
   }
   return path;
};

LL.loadConfig = function ()
{
   let def = LL.defaultConfig();
   try
   {
      if ( File.exists( LL.configPath() ) )
      {
         let cfg = JSON.parse( File.readTextFile( LL.configPath() ) );
         if ( cfg && cfg.groups instanceof Array )
         {
            if ( !cfg.icons )
               cfg.icons = def.icons;
            for ( let k in def.icons )
               if ( cfg.icons[k] === undefined )
                  cfg.icons[k] = def.icons[k];
            if ( !( cfg.lastIconIds instanceof Array ) )
               cfg.lastIconIds = [];
            // From 1.1.0 the side panel shows the tools, so the workspace
            // icons start switched off (the Manager can turn them back on).
            if ( !( cfg.version >= 2 ) )
            {
               cfg.icons.enabled = false;
               cfg.version = 2;
            }
            return cfg;
         }
      }
   }
   catch ( e )
   {
      console.warningln( "<end><cbr>" + LL.TITLE + ": could not read the settings file, starting fresh: " + e );
   }
   return def;
};

LL.saveConfig = function ( cfg )
{
   LL.writeText( LL.configPath(), JSON.stringify( cfg, null, 2 ) );
   try
   {
      LL.writePanelFile( cfg );
   }
   catch ( e )
   {
      console.warningln( "<end><cbr>" + LL.TITLE + ": could not write the side panel file: " + e );
   }
};

// A plain text copy of the groups for the Liberty Docker side panel
// (the C++ module), which cannot read JSON. One item per line, fields split
// by tabs:  M <manager script>  |  G <group>  |  P <id> <name> <icon>  |  S <path> <name> <icon>
LL.panelPath = function ()
{
   return LL.dataDir() + "/docker.lpd";
};

LL.writePanelFile = function ( cfg )
{
   const TAB = String.fromCharCode( 9 );
   let clean = function ( s ) { return String( s ).replace( /[\t\r\n]/g, " " ); };
   let lines = [ "LPD" + TAB + "1", "M" + TAB + clean( LL.scriptDir() + "/LibertyDockerManager.js" ) ];
   for ( let g = 0; g < cfg.groups.length; ++g )
   {
      let group = cfg.groups[g];
      lines.push( "G" + TAB + clean( group.name ) );
      for ( let t = 0; t < group.tools.length; ++t )
      {
         let tool = group.tools[t];
         if ( !LL.toolAvailable( tool ) )
            continue;
         lines.push( ( tool.kind == "process" ? "P" : "S" ) + TAB + clean( tool.id ) + TAB +
                     clean( tool.name ) + TAB + clean( LL.iconPathFor( tool ) ) );
      }
   }
   lines.push( "" );
   LL.writeText( LL.panelPath(), lines.join( String.fromCharCode( 10 ) ) );
};

// ---------------------------------------------------------------- tools ----

LL.global = function ()
{
   return ( function () { return this; } )() || globalThis;
};

LL.processExists = function ( id )
{
   try
   {
      let f = LL.global()[id];
      return typeof f === "function" && f.prototype instanceof ProcessInstance;
   }
   catch ( e )
   {
      return false;
   }
};

// Every installed process: [{kind, id, name, category}]
LL.allProcesses = function ()
{
   let g = LL.global();
   let names = Object.getOwnPropertyNames( g );
   let list = [];
   for ( let i = 0; i < names.length; ++i )
   {
      let n = names[i];
      // Process objects are named with a capital letter; reading the other
      // globals would only print "deprecated" warnings.
      if ( !/^[A-Z]/.test( n ) || LL.SKIP_PROCESSES[n] )
         continue;
      if ( !LL.processExists( n ) )
         continue;
      let cat = "Other";
      try
      {
         let P = new g[n];
         // Interface-only processes (Blink, Statistics...) cannot be opened
         // or made into icons from a script.
         P.canLaunchInterface();
         let c = P.processCategory();
         if ( c && c.length > 0 )
            cat = c.split( "," )[0].trim();
      }
      catch ( e )
      {
         continue;
      }
      list.push( { kind: "process", id: n, name: n, category: cat } );
   }
   list.sort( function ( a, b ) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1; } );
   return list;
};

// Every featured script in the installation: [{kind, id (file path), name, category}]
LL.allScripts = function ()
{
   let root = CoreApplication.srcDirPath + "/scripts";
   let files = [];
   try { files = File.searchDirectory( root + "/*.js", true ); } catch ( e ) {}
   // Recipes made with Liberty Recipes (one small script per recipe).
   let recipes = LL.recipesDir();
   try { if ( File.directoryExists( recipes ) ) files = files.concat( File.searchDirectory( recipes + "/*.js", false ) ); } catch ( e ) {}
   let list = [];
   let seen = {};
   for ( let i = 0; i < files.length; ++i )
   {
      let path = files[i];
      let text;
      try { text = File.readTextFile( path ); } catch ( e ) { continue; }
      let m = /^[ \t]*#feature-id[ \t]+(.+)$/m.exec( text.substring( 0, 20000 ) );
      if ( !m )
         continue;
      // Forms: "Name : Menu > Sub | Other > Sub"  or  "Menu > Sub > Name"
      let spec = m[1].trim();
      let name, menu;
      let colon = spec.indexOf( ":" );
      if ( colon > 0 && spec.indexOf( ">" ) > colon )
      {
         menu = spec.substring( colon + 1 ).split( "|" )[0].trim();
         // The name in PixInsight's Script menu ("Before and After"), not the id ("LibertyBeforeAfter").
         let parts = menu.split( ">" );
         name = parts[parts.length - 1].trim() || spec.substring( 0, colon ).trim();
      }
      else
      {
         let parts = spec.split( "|" )[0].split( ">" );
         name = parts[parts.length - 1].trim();
         menu = spec.split( "|" )[0].trim();
      }
      let category = menu.split( ">" )[0].trim() || "Scripts";
      if ( seen[path] )
         continue;
      seen[path] = true;
      list.push( { kind: "script", id: path, name: name, category: category } );
   }
   list.sort( function ( a, b ) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1; } );
   return list;
};

LL.toolKey = function ( t )
{
   return t.kind + ":" + t.id;
};

LL.toolAvailable = function ( t )
{
   if ( t.kind != "process" )
      return File.exists( t.id );
   if ( !LL.processExists( t.id ) )
      return false;
   try
   {
      ( new ( LL.global()[t.id] ) ).canLaunchInterface();
      return true;
   }
   catch ( e )
   {
      return false;
   }
};

// Liberty Recipes keeps one small script per recipe. When a recipe is renamed or deleted
// that script changes, so the docker is brought up to date: renamed recipes follow, and
// deleted ones are taken off. 'renamed' maps an old script path to { path, name }.
// Where Liberty Recipes keeps one small script per recipe.
LL.recipesDir = function ()
{
   return ( LL.isWindows() ? File.homeDirectory + "/AppData/Local/LibertyTools"
                           : File.homeDirectory + "/.LibertyTools" ) + "/Recipes";
};

LL.syncRecipes = function ( recipesDir, renamed )
{
   if ( !File.exists( LL.configPath() ) )
      return;
   let cfg = LL.loadConfig();
   let norm = p => String( p ).replace( /\\/g, "/" ).toLowerCase();
   let dir = norm( recipesDir );
   let changed = false;
   cfg.groups.forEach( g =>
   {
      g.tools = g.tools.filter( t =>
      {
         if ( t.kind != "script" || norm( t.id ).indexOf( dir ) != 0 )
            return true;
         let to = renamed ? renamed[t.id] : null;
         if ( to )
         {
            t.id = to.path;
            t.name = to.name;
            changed = true;
         }
         if ( !File.exists( t.id ) )
         {
            changed = true;
            return false;
         }
         return true;
      } );
   } );
   if ( changed )
      LL.saveConfig( cfg );
};

// ---------------------------------------------------------------- icons ----

LL._processIconIndex = null;
LL._bitmapCache = {};

LL.rscDir = function ()
{
   try { return CoreApplication.rscDirPath; } catch ( e ) {}
   return File.extractDrive( CoreApplication.filePath ) +
          File.extractDirectory( File.extractDirectory( CoreApplication.filePath ) ) + "/rsc";
};

LL.processIconIndex = function ()
{
   if ( LL._processIconIndex )
      return LL._processIconIndex;
   let index = { byName: {}, byFolder: {} };
   let files = [];
   try { files = File.searchDirectory( LL.rscDir() + "/icons/module/*.svg", true ); } catch ( e ) {}
   for ( let i = 0; i < files.length; ++i )
   {
      let f = files[i];
      let name = File.extractName( f );
      if ( !index.byName[name] )
         index.byName[name] = f;
      let folder = File.extractName( File.extractDirectory( f ) );
      if ( !index.byFolder[folder] )
         index.byFolder[folder] = [];
      index.byFolder[folder].push( f );
   }
   LL._processIconIndex = index;
   return index;
};

// Path of the picture PixInsight uses for a tool, or a standard one.
LL.iconPathFor = function ( t )
{
   let rsc = LL.rscDir();
   if ( t.kind == "process" )
   {
      let index = LL.processIconIndex();
      if ( index.byName[t.id] )
         return index.byName[t.id];
      // e.g. GeneralizedHyperbolicStretch/GHS.svg
      let caps = t.id.replace( /[^A-Z]/g, "" );
      let inFolder = index.byFolder[t.id] || [];
      for ( let i = 0; i < inFolder.length; ++i )
         if ( File.extractName( inFolder[i] ) == caps )
            return inFolder[i];
      if ( caps.length > 1 && index.byName[caps] )
         return index.byName[caps];
      return rsc + "/icons/core/default-process-icon.svg";
   }
   try
   {
      let text = File.readTextFile( t.id ).substring( 0, 20000 );
      let m = /^[ \t]*#feature-icon[ \t]+(.+?)[ \t]*$/m.exec( text );
      if ( m )
      {
         let p = m[1].trim();
         if ( p.indexOf( "@script_icons_dir" ) == 0 )
         {
            let idm = /^[ \t]*#feature-id[ \t]+([^:\n]+?)[ \t]*:/m.exec( text );
            let sid = idm ? idm[1].trim() : File.extractName( t.id );
            p = rsc + "/icons/script/" + sid + p.substring( "@script_icons_dir".length );
         }
         else if ( !( p.indexOf( "/" ) == 0 || /^[A-Za-z]:/.test( p ) ) )
            p = File.extractDrive( t.id ) + File.extractDirectory( t.id ) + "/" + p;
         if ( File.exists( p ) )
            return p;
      }
   }
   catch ( e ) {}
   return rsc + "/icons/core/default-script-icon.svg";
};

LL.bitmapFor = function ( t, size )
{
   let path = LL.iconPathFor( t );
   let key = path + "@" + size;
   if ( LL._bitmapCache[key] )
      return LL._bitmapCache[key];
   let bmp = null;
   try
   {
      if ( /\.svg$/i.test( path ) )
         bmp = Bitmap.fromSVGData( File.readFile( path ), size, size );
      else
         bmp = ( new Bitmap( path ) ).scaledTo( size );
   }
   catch ( e )
   {
      bmp = null;
   }
   LL._bitmapCache[key] = bmp;
   return bmp;
};

// ------------------------------------------------------------ launching ----

LL.exePath = function ()
{
   return CoreApplication.filePath;
};

// Ask the running PixInsight to run a script or command file once the
// current script has finished.
LL.sendToPixInsight = function ( path )
{
   return ExternalProcess.startDetached( LL.exePath(), ["-x=" + path] ) > 0;
};

// Call this after the dialog has closed.
LL.launch = function ( t )
{
   if ( !LL.toolAvailable( t ) )
   {
      console.warningln( "<end><cbr>" + LL.TITLE + ": '" + t.name + "' is not installed any more." );
      return false;
   }
   if ( t.kind == "process" )
   {
      let P = new ( LL.global()[t.id] );
      if ( P.canLaunchInterface() )
         return P.launchInterface();
      return P.launch();
   }
   return LL.sendToPixInsight( t.id );
};

// ---------------------------------------------------------- process icons ----

LL.iconId = function ( name, taken )
{
   let id = name.replace( /[^A-Za-z0-9_]/g, "_" );
   if ( !/^[A-Za-z_]/.test( id ) )
      id = "_" + id;
   let base = id;
   for ( let n = 2; taken[id]; ++n )
      id = base + "_" + n;
   taken[id] = true;
   return id;
};

LL.xmlEscape = function ( s )
{
   return String( s ).replace( /&/g, "&amp;" ).replace( /</g, "&lt;" ).replace( />/g, "&gt;" ).replace( /"/g, "&quot;" );
};

// Builds two icon files: the whole docker (loaded when PixInsight starts
// from the desktop shortcut) and just the icons that are not on the workspace
// yet (loaded straight away). PixInsight cannot delete icons from a script, so
// icons already on the workspace stay where they are. Returns the command file
// path, or "" when there is nothing to load.
LL.writeIconFiles = function ( cfg )
{
   let dir = LL.dataDir();
   let existing = {};
   let current = ProcessInstance.icons();
   for ( let i = 0; i < current.length; ++i )
      existing[current[i]] = true;
   let ours = {};
   for ( let i = 0; i < cfg.lastIconIds.length; ++i )
      ours[cfg.lastIconIds[i]] = true;
   // Icon names the user is already using for their own icons.
   let taken = {};
   for ( let id in existing )
      if ( !ours[id] )
         taken[id] = true;
   if ( !cfg.iconMap || typeof cfg.iconMap != "object" )
      cfg.iconMap = {};
   let newMap = {};

   let ic = cfg.icons;
   let all = [], add = [], ids = [];
   let x = ic.x, y = ic.y, inColumn = 0, n = 0;
   function place( key, name, instXml )
   {
      let id = cfg.iconMap[key];
      if ( !id || taken[id] )
         id = LL.iconId( name, taken );
      else
         taken[id] = true;
      newMap[key] = id;
      if ( inColumn >= ic.perColumn )
      {
         x += ic.columnStep;
         y = ic.y;
         inColumn = 0;
      }
      let inst = "LL_instance_" + ( ++n );
      let lines = instXml.replace( "%ID%", inst ) + "\n" +
                  '   <icon id="' + id + '" instance="' + inst + '" xpos="' + Math.round( x ) + '" ypos="' + Math.round( y ) + '" workspace="Workspace01"/>';
      all.push( lines );
      if ( !( existing[id] && ours[id] ) )
         add.push( lines );
      ids.push( id );
      y += ic.rowStep;
      ++inColumn;
   }
   for ( let g = 0; g < cfg.groups.length; ++g )
   {
      let group = cfg.groups[g];
      // Only processes go on the workspace: a double-click opens them. Scripts
      // open from the Liberty Docker box.
      let processes = group.tools.filter( function ( tool ) { return tool.kind == "process" && LL.toolAvailable( tool ); } );
      if ( processes.length == 0 )
         continue;
      if ( inColumn > 0 )
         y += ic.groupGap;
      for ( let t = 0; t < processes.length; ++t )
      {
         let tool = processes[t];
         place( group.name + "/" + LL.toolKey( tool ), tool.name, '   <instance class="' + tool.id + '" id="%ID%"/>' );
      }
   }
   function xpsm( items )
   {
      return '<?xml version="1.0" encoding="UTF-8"?>\n' +
             '<xpsm version="1.0" xmlns="http://www.pixinsight.com/xpsm" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.pixinsight.com/xpsm http://pixinsight.com/xpsm/xpsm-1.0.xsd">\n' +
             items.join( "\n" ) + ( items.length ? "\n" : "" ) + '</xpsm>\n';
   }
   LL.writeText( dir + "/LibertyDocker.xpsm", xpsm( all ) );
   LL.writeText( dir + "/LibertyDockerAdd.xpsm", xpsm( add ) );
   let scpPath = dir + "/LibertyDocker.scp";
   LL.writeText( scpPath, 'open "' + dir + '/LibertyDockerAdd.xpsm"\n' );

   if ( ic.enabled )
   {
      // Icons that are still on the workspace stay "ours" even if they were
      // taken off the docker, so they are never renamed into a clash.
      let keep = ids.slice();
      for ( let id in ours )
         if ( existing[id] && keep.indexOf( id ) < 0 )
            keep.push( id );
      cfg.lastIconIds = keep;
      cfg.iconMap = newMap;
      LL.lastAddedCount = add.length;
      return add.length > 0 ? scpPath : "";
   }
   LL.lastAddedCount = 0;
   return "";
};

// Only re-loads the saved icon file (used when PixInsight starts).
LL.writeStartupFile = function ()
{
   let dir = LL.dataDir();
   let path = dir + "/LibertyDockerStartup.scp";
   LL.writeText( path, 'open "' + dir + '/LibertyDocker.xpsm"\n' );
   return path;
};

// Windows: a desktop shortcut that starts PixInsight with the docker icons.
LL.makeDesktopShortcut = function ()
{
   if ( !LL.isWindows() )
      return false;
   let startup = File.unixPathToWindows( LL.writeStartupFile() );
   let exe = File.unixPathToWindows( LL.exePath() );
   let ps = LL.dataDir() + "/make_shortcut.ps1";
   LL.writeText( ps,
      "$s = (New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop') + '\\PixInsight (Liberty Docker).lnk')\r\n" +
      "$s.TargetPath = '" + exe.replace( /'/g, "''" ) + "'\r\n" +
      "$s.Arguments = '\"-r=" + startup.replace( /'/g, "''" ) + "\"'\r\n" +
      "$s.WorkingDirectory = '" + File.unixPathToWindows( File.extractDirectory( LL.exePath() ) ).replace( /'/g, "''" ) + "'\r\n" +
      "$s.IconLocation = '" + exe.replace( /'/g, "''" ) + ",0'\r\n" +
      "$s.Save()\r\n" );
   let p = new ExternalProcess;
   p.start( "powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", File.unixPathToWindows( ps )] );
   p.waitForFinished( 30000 );
   return p.exitCode == 0;
};

#endif // __LIBERTY_DOCKER_CORE_JSH
