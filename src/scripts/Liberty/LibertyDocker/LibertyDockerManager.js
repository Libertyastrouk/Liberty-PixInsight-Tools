// ----------------------------------------------------------------------------
// Liberty Docker Manager - choose the tools and groups on your docker
// Free and open source. https://github.com/Libertyastrouk/Liberty-PixInsight-Tools
// ----------------------------------------------------------------------------

#feature-id    LibertyDockerManager : Liberty > Docker Manager
#feature-icon  LibertyDocker.svg
#feature-info  Choose which processes and scripts go on your Liberty Docker, \
               sort them into groups, and place them as icons down the side of \
               the workspace.

#engine v8


#include "LibertyDockerCore.jsh"

"use strict";

// ------------------------------------------------------- small name box ----

class NameDialog extends Dialog
{
   constructor( title, value )
   {
   super();
   let self = this;
   this.windowTitle = title;
   this.edit = new Edit( this );
   this.edit.text = value || "";
   this.edit.setScaledMinWidth( 260 );
   let ok = new PushButton( this );
   ok.text = "OK";
   ok.defaultButton = true;
   ok.onClick = function () { self.ok(); };
   let cancel = new PushButton( this );
   cancel.text = "Cancel";
   cancel.onClick = function () { self.cancel(); };
   let buttons = new HorizontalSizer;
   buttons.spacing = 6;
   buttons.addStretch();
   buttons.add( ok );
   buttons.add( cancel );
   this.sizer = new VerticalSizer;
   this.sizer.margin = 8;
   this.sizer.spacing = 8;
   this.sizer.add( this.edit );
   this.sizer.add( buttons );
   this.adjustToContents();
   this.onShow = function () { self.edit.hasFocus = true; self.edit.selectAll(); };
   }
}

function askName( title, value )
{
   let d = new NameDialog( title, value );
   if ( d.execute() )
   {
      let s = d.edit.text.trim();
      if ( s.length > 0 )
         return s;
   }
   return null;
}

// ------------------------------------------------------------- manager ----

class ManagerDialog extends Dialog
{
   constructor( cfg )
   {
   super();
   let self = this;
   this.cfg = JSON.parse( JSON.stringify( cfg ) );
   this.windowTitle = "Liberty Docker Manager";

   this.available = LL.allProcesses().concat( LL.allScripts() );
   // Scripts on the docker show the name from PixInsight's Script menu
   // (earlier versions saved the id, like 'LibertyBeforeAfter').
   let scriptNames = {};
   this.available.forEach( t => { if ( t.kind == "script" ) scriptNames[t.id] = t.name; } );
   this.cfg.groups.forEach( g => g.tools.forEach( t => { if ( t.kind == "script" && scriptNames[t.id] ) t.name = scriptNames[t.id]; } ) );

   // ---- left: everything installed
   this.search = new Edit( this );
   this.search.toolTip = "Type part of a name to find a tool";
   this.search.onTextUpdated = function () { self.fillAvailable(); };

   this.kind = new ComboBox( this );
   this.kind.addItem( "Processes and scripts" );
   this.kind.addItem( "Processes only" );
   this.kind.addItem( "Scripts only" );
   this.kind.onItemSelected = function () { self.fillAvailable(); };

   let findRow = new HorizontalSizer;
   findRow.spacing = 6;
   let findLabel = new Label( this );
   findLabel.text = "Find:";
   findLabel.textAlignment = TextAlignment.Right | TextAlignment.VertCenter;
   findRow.add( findLabel );
   findRow.add( this.search, 100 );
   findRow.add( this.kind );

   this.availableTree = new TreeBox( this );
   this.availableTree.numberOfColumns = 1;
   this.availableTree.headerVisible = false;
   this.availableTree.multipleSelection = true;
   this.availableTree.setScaledMinSize( 340, 420 );
   this.availableTree.onNodeDoubleClicked = function () { self.addSelected(); };

   let addButton = new PushButton( this );
   addButton.text = "Add to group  >>";
   addButton.toolTip = "Adds the selected tools to the selected group (or double-click a tool)";
   addButton.onClick = function () { self.addSelected(); };

   let left = new VerticalSizer;
   left.spacing = 6;
   let leftTitle = new Label( this );
   leftTitle.text = "Everything in your PixInsight (" + this.available.length + " tools)";
   left.add( leftTitle );
   left.add( findRow );
   left.add( this.availableTree, 100 );
   left.add( addButton );

   // ---- right: the docker
   this.padTree = new TreeBox( this );
   this.padTree.numberOfColumns = 1;
   this.padTree.headerVisible = false;
   this.padTree.setScaledMinSize( 300, 420 );

   function button( text, tip, fn )
   {
      let b = new PushButton( self );
      b.text = text;
      b.toolTip = tip;
      b.onClick = fn;
      return b;
   }
   let groupButtons = new HorizontalSizer;
   groupButtons.spacing = 4;
   groupButtons.add( button( "New group", "Adds a new empty group", function () { self.newGroup(); } ) );
   groupButtons.add( button( "Rename", "Renames the selected group", function () { self.renameGroup(); } ) );
   groupButtons.add( button( "Remove", "Removes the selected tool or group", function () { self.removeSelected(); } ) );
   groupButtons.addStretch();
   groupButtons.add( button( "Up", "Moves the selected tool or group up", function () { self.moveSelected( -1 ); } ) );
   groupButtons.add( button( "Down", "Moves the selected tool or group down", function () { self.moveSelected( +1 ); } ) );

   let right = new VerticalSizer;
   right.spacing = 6;
   let rightTitle = new Label( this );
   rightTitle.text = "Your docker";
   right.add( rightTitle );
   right.add( this.padTree, 100 );
   right.add( groupButtons );

   let lists = new HorizontalSizer;
   lists.spacing = 12;
   lists.add( left, 55 );
   lists.add( right, 45 );

   // ---- icon options
   this.iconsCheck = new CheckBox( this );
   this.iconsCheck.text = "Put my processes as icons down the side of the workspace";
   this.iconsCheck.checked = this.cfg.icons.enabled;
   this.iconsCheck.toolTip = "One icon per process, group by group. Double-click an icon to open that process. " +
                             "Scripts are not put on the workspace: open them from the Liberty Docker box " +
                             "(Process > Liberty > LibertyDocker). Saving adds icons for new processes; to take an icon " +
                             "away, right-click it and choose Delete.";

   this.xEdit = new SpinBox( this );
   this.xEdit.setRange( 0, 8000 );
   this.xEdit.value = this.cfg.icons.x;
   this.xEdit.toolTip = "How far from the left edge of the workspace the icon column starts. " +
                        "Use a big number (for example 1700) to put it on the right.";
   this.stepEdit = new SpinBox( this );
   this.stepEdit.setRange( 30, 200 );
   this.stepEdit.value = this.cfg.icons.rowStep;
   this.stepEdit.toolTip = "Space between icons";
   this.perColumnEdit = new SpinBox( this );
   this.perColumnEdit.setRange( 3, 60 );
   this.perColumnEdit.value = this.cfg.icons.perColumn;
   this.perColumnEdit.toolTip = "Icons in one column before a new column starts";

   function label( text )
   {
      let l = new Label( self );
      l.text = text;
      l.textAlignment = TextAlignment.Right | TextAlignment.VertCenter;
      return l;
   }
   let iconRow = new HorizontalSizer;
   iconRow.spacing = 6;
   iconRow.add( label( "Column position:" ) );
   iconRow.add( this.xEdit );
   iconRow.addSpacing( 12 );
   iconRow.add( label( "Spacing:" ) );
   iconRow.add( this.stepEdit );
   iconRow.addSpacing( 12 );
   iconRow.add( label( "Icons per column:" ) );
   iconRow.add( this.perColumnEdit );
   iconRow.addStretch();

   let iconBox = new GroupBox( this );
   iconBox.title = "Workspace icons";
   iconBox.sizer = new VerticalSizer;
   iconBox.sizer.margin = 6;
   iconBox.sizer.spacing = 6;
   iconBox.sizer.add( this.iconsCheck );
   iconBox.sizer.add( iconRow );
   if ( LL.isWindows() )
   {
      let shortcutRow = new HorizontalSizer;
      shortcutRow.spacing = 6;
      let shortcutInfo = new Label( this );
      shortcutInfo.text = "A desktop shortcut starts PixInsight with your docker icons already there.";
      shortcutRow.add( shortcutInfo );
      shortcutRow.addStretch();
      shortcutRow.add( button( "Make desktop shortcut", "Creates 'PixInsight (Liberty Docker)' on your desktop",
                               function () { self.makeShortcut(); } ) );
      iconBox.sizer.add( shortcutRow );
   }

   // ---- bottom
   let saveButton = new PushButton( this );
   saveButton.text = "Save";
   saveButton.defaultButton = true;
   saveButton.toolTip = "Saves your docker and updates the workspace icons";
   saveButton.onClick = function () { self.collect(); self.ok(); };
   let cancelButton = new PushButton( this );
   cancelButton.text = "Cancel";
   cancelButton.onClick = function () { self.cancel(); };
   let version = new Label( this );
   version.text = "Liberty Docker " + LL.VERSION + " - free and open source";
   let bottom = new HorizontalSizer;
   bottom.spacing = 6;
   bottom.add( version );
   bottom.addStretch();
   bottom.add( saveButton );
   bottom.add( cancelButton );

   this.sizer = new VerticalSizer;
   this.sizer.margin = 8;
   this.sizer.spacing = 8;
   this.sizer.add( lists, 100 );
   this.sizer.add( iconBox );
   this.sizer.add( bottom );
   this.adjustToContents();

   // ------------------------------------------------------------ logic ----

   this.fillAvailable = function ()
   {
      let q = self.search.text.trim().toLowerCase();
      let mode = self.kind.currentItem;
      self.availableTree.clear();
      let cats = {};
      let order = [];
      for ( let i = 0; i < self.available.length; ++i )
      {
         let t = self.available[i];
         if ( mode == 1 && t.kind != "process" || mode == 2 && t.kind != "script" )
            continue;
         if ( q.length > 0 && t.name.toLowerCase().indexOf( q ) < 0 && t.category.toLowerCase().indexOf( q ) < 0 )
            continue;
         let catName = ( t.kind == "process" ? "" : "Scripts: " ) + t.category;
         if ( !cats[catName] )
         {
            cats[catName] = [];
            order.push( catName );
         }
         cats[catName].push( t );
      }
      order.sort( function ( a, b ) { return a.toLowerCase() < b.toLowerCase() ? -1 : 1; } );
      for ( let c = 0; c < order.length; ++c )
      {
         let parent = new TreeBoxNode( self.availableTree );
         parent.setText( 0, order[c] + "  (" + cats[order[c]].length + ")" );
         parent.selectable = false;
         let tools = cats[order[c]];
         for ( let i = 0; i < tools.length; ++i )
         {
            let node = new TreeBoxNode( parent );
            node.setText( 0, tools[i].name );
            let bmp = LL.bitmapFor( tools[i], 16 );
            if ( bmp )
               node.setIcon( 0, bmp );
            node.setToolTip( 0, tools[i].kind == "process" ? "Process" : "Script: " + tools[i].id );
            node.tool = tools[i];
         }
         parent.expanded = q.length > 0;
      }
   };

   this.fillPad = function ( selectGroup, selectTool )
   {
      self.padTree.clear();
      for ( let g = 0; g < self.cfg.groups.length; ++g )
      {
         let group = self.cfg.groups[g];
         let gnode = new TreeBoxNode( self.padTree );
         gnode.setText( 0, group.name + "  (" + group.tools.length + ")" );
         gnode.groupIndex = g;
         gnode.expanded = true;
         for ( let t = 0; t < group.tools.length; ++t )
         {
            let tool = group.tools[t];
            let node = new TreeBoxNode( gnode );
            node.setText( 0, tool.name + ( LL.toolAvailable( tool ) ? "" : "   (not installed)" ) );
            let bmp = LL.bitmapFor( tool, 16 );
            if ( bmp )
               node.setIcon( 0, bmp );
            node.groupIndex = g;
            node.toolIndex = t;
            if ( g === selectGroup && t === selectTool )
               self.padTree.currentNode = node;
         }
         if ( g === selectGroup && ( selectTool === undefined || selectTool === null ) )
            self.padTree.currentNode = gnode;
      }
   };

   this.currentGroupIndex = function ()
   {
      let n = self.padTree.currentNode;
      if ( n && n.groupIndex !== undefined )
         return n.groupIndex;
      return self.cfg.groups.length > 0 ? 0 : -1;
   };

   this.addSelected = function ()
   {
      let sel = self.availableTree.selectedNodes;
      let tools = [];
      for ( let i = 0; i < sel.length; ++i )
         if ( sel[i].tool )
            tools.push( sel[i].tool );
      if ( tools.length == 0 )
         return;
      if ( self.cfg.groups.length == 0 )
         self.cfg.groups.push( { name: "Main", tools: [] } );
      let g = self.currentGroupIndex();
      let group = self.cfg.groups[g];
      let have = {};
      for ( let i = 0; i < group.tools.length; ++i )
         have[LL.toolKey( group.tools[i] )] = true;
      for ( let i = 0; i < tools.length; ++i )
         if ( !have[LL.toolKey( tools[i] )] )
            group.tools.push( { kind: tools[i].kind, id: tools[i].id, name: tools[i].name } );
      self.fillPad( g, group.tools.length - 1 );
   };

   this.newGroup = function ()
   {
      let name = askName( "New group", "Group " + ( self.cfg.groups.length + 1 ) );
      if ( name )
      {
         self.cfg.groups.push( { name: name, tools: [] } );
         self.fillPad( self.cfg.groups.length - 1 );
      }
   };

   this.renameGroup = function ()
   {
      let g = self.currentGroupIndex();
      if ( g < 0 )
         return;
      let name = askName( "Rename group", self.cfg.groups[g].name );
      if ( name )
      {
         self.cfg.groups[g].name = name;
         self.fillPad( g );
      }
   };

   this.removeSelected = function ()
   {
      let n = self.padTree.currentNode;
      if ( !n || n.groupIndex === undefined )
         return;
      let g = n.groupIndex;
      if ( n.toolIndex !== undefined )
      {
         self.cfg.groups[g].tools.splice( n.toolIndex, 1 );
         let left = self.cfg.groups[g].tools.length;
         self.fillPad( g, left > 0 ? Math.min( n.toolIndex, left - 1 ) : null );
      }
      else
      {
         let group = self.cfg.groups[g];
         if ( group.tools.length > 0 )
         {
            let mb = new MessageBox( "Remove the group '" + group.name + "' and its " + group.tools.length + " tools?",
                                     "Liberty Docker", StdIcon.Question, StdButton.Yes, StdButton.No );
            if ( mb.execute() != StdButton.Yes )
               return;
         }
         self.cfg.groups.splice( g, 1 );
         self.fillPad( Math.min( g, self.cfg.groups.length - 1 ) );
      }
   };

   this.moveSelected = function ( dir )
   {
      let n = self.padTree.currentNode;
      if ( !n || n.groupIndex === undefined )
         return;
      let g = n.groupIndex;
      if ( n.toolIndex !== undefined )
      {
         let list = self.cfg.groups[g].tools;
         let i = n.toolIndex, j = i + dir;
         if ( j >= 0 && j < list.length )
         {
            let tmp = list[i]; list[i] = list[j]; list[j] = tmp;
            self.fillPad( g, j );
         }
         else if ( j < 0 && g > 0 || j >= list.length && g < self.cfg.groups.length - 1 )
         {
            // move the tool into the next/previous group
            let tool = list.splice( i, 1 )[0];
            let other = self.cfg.groups[g + dir].tools;
            if ( dir < 0 )
            {
               other.push( tool );
               self.fillPad( g - 1, other.length - 1 );
            }
            else
            {
               other.unshift( tool );
               self.fillPad( g + 1, 0 );
            }
         }
      }
      else
      {
         let j = g + dir;
         if ( j >= 0 && j < self.cfg.groups.length )
         {
            let tmp = self.cfg.groups[g]; self.cfg.groups[g] = self.cfg.groups[j]; self.cfg.groups[j] = tmp;
            self.fillPad( j );
         }
      }
   };

   this.collect = function ()
   {
      self.cfg.icons.enabled = self.iconsCheck.checked;
      self.cfg.icons.x = self.xEdit.value;
      self.cfg.icons.rowStep = self.stepEdit.value;
      self.cfg.icons.perColumn = self.perColumnEdit.value;
   };

   this.makeShortcut = function ()
   {
      self.collect();
      let ok = LL.makeDesktopShortcut();
      new MessageBox( ok ? "Made 'PixInsight (Liberty Docker)' on your desktop. Start PixInsight with it " +
                           "(or pin it to the taskbar) and your docker icons are there every time."
                         : "Sorry, the desktop shortcut could not be made.",
                      "Liberty Docker", ok ? StdIcon.Information : StdIcon.Warning, StdButton.Ok ).execute();
   };

   this.fillAvailable();
   this.fillPad( 0 );
   }
}

function managerMain()
{
   // Drop recipes that were deleted in Liberty Recipes.
   try { LL.syncRecipes( LL.recipesDir() ); } catch ( e ) {}
   let cfg = LL.loadConfig();
   let dlg = new ManagerDialog( cfg );
   if ( !dlg.execute() )
      return;
   let newCfg = dlg.cfg;
   let scp = LL.writeIconFiles( newCfg );
   LL.saveConfig( newCfg );
   LL.writeStartupFile();
   if ( scp.length > 0 )
      LL.sendToPixInsight( scp );
   console.writeln( "<end><cbr>Liberty Docker: saved " + newCfg.groups.length + " group(s)" +
                    ( scp.length > 0 ? ", adding " + LL.lastAddedCount + " icon(s) to the workspace." : "." ) );
}

// PixInsight's console covers the pictures: keep it put away, as the other Liberty tools do.
function main()
{
   try { console.hide(); } catch ( e ) {}
   try { managerMain(); } finally { try { console.hide(); } catch ( e ) {} }
}

if ( typeof LL_NO_MAIN === "undefined" )
   main();
