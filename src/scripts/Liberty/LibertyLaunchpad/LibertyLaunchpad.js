// ----------------------------------------------------------------------------
// Liberty Launchpad - your favourite processes and scripts, one click away
// Free and open source. https://github.com/Libertyastrouk/Liberty-PixInsight-Tools
// ----------------------------------------------------------------------------

#feature-id    LibertyLaunchpad : Liberty > Liberty Launchpad
#feature-info  Opens your chosen PixInsight processes and scripts, sorted into \
               your own groups. Use Launchpad Manager to choose them.

#engine v8


#include "LibertyLaunchpadCore.jsh"

"use strict";

class LaunchpadDialog extends Dialog
{
   constructor( cfg )
   {
   super();

   let self = this;
   this.chosen = null;
   this.openManager = false;
   this.windowTitle = LL.TITLE;

   this.search = new Edit( this );
   this.search.toolTip = "Type to find a tool";
   this.search.onTextUpdated = function () { self.filterButtons( this.text ); };

   let searchLabel = new Label( this );
   searchLabel.text = "Find:";
   searchLabel.textAlignment = TextAlignment.Right | TextAlignment.VertCenter;

   let top = new HorizontalSizer;
   top.spacing = 6;
   top.add( searchLabel );
   top.add( this.search, 100 );

   this.buttons = [];
   let body = new VerticalSizer;
   body.spacing = 8;
   const PER_ROW = 3;
   let count = 0;
   for ( let g = 0; g < cfg.groups.length; ++g )
   {
      let group = cfg.groups[g];
      let box = new GroupBox( this );
      box.title = group.name;
      box.sizer = new VerticalSizer;
      box.sizer.margin = 6;
      box.sizer.spacing = 4;
      let row = null;
      let inRow = 0;
      for ( let t = 0; t < group.tools.length; ++t )
      {
         let tool = group.tools[t];
         if ( !LL.toolAvailable( tool ) )
            continue;
         if ( row == null || inRow == PER_ROW )
         {
            if ( row != null )
               row.addStretch();
            row = new HorizontalSizer;
            row.spacing = 4;
            box.sizer.add( row );
            inRow = 0;
         }
         let b = new PushButton( this );
         b.text = tool.name;
         b.toolTip = ( tool.kind == "process" ? "Process: " : "Script: " ) + tool.name;
         b.setScaledMinWidth( 170 );
         b.tool = tool;
         b.onClick = function () { self.chosen = this.tool; self.ok(); };
         row.add( b );
         this.buttons.push( { button: b, group: box, name: tool.name.toLowerCase() } );
         ++inRow;
         ++count;
      }
      if ( row != null )
         row.addStretch();
      else
      {
         let empty = new Label( this );
         empty.text = "(no tools in this group yet)";
         box.sizer.add( empty );
      }
      body.add( box );
   }
   if ( count == 0 )
   {
      let hint = new Label( this );
      hint.text = "Your launchpad is empty. Click Manager to choose your tools.";
      body.add( hint );
   }

   this.managerButton = new PushButton( this );
   this.managerButton.text = "Manager...";
   this.managerButton.toolTip = "Choose the tools and groups on your launchpad";
   this.managerButton.onClick = function () { self.openManager = true; self.ok(); };

   let closeButton = new PushButton( this );
   closeButton.text = "Close";
   closeButton.onClick = function () { self.cancel(); };

   let version = new Label( this );
   version.text = "Liberty Launchpad " + LL.VERSION + " - free";

   let bottom = new HorizontalSizer;
   bottom.spacing = 6;
   bottom.add( version );
   bottom.addStretch();
   bottom.add( this.managerButton );
   bottom.add( closeButton );

   this.sizer = new VerticalSizer;
   this.sizer.margin = 8;
   this.sizer.spacing = 8;
   this.sizer.add( top );
   this.sizer.add( body );
   this.sizer.addStretch();
   this.sizer.add( bottom );
   this.adjustToContents();

   this.filterButtons = function ( text )
   {
      let q = text.trim().toLowerCase();
      for ( let i = 0; i < self.buttons.length; ++i )
         self.buttons[i].button.visible = q.length == 0 || self.buttons[i].name.indexOf( q ) >= 0;
   };

   this.onShow = function () { self.search.hasFocus = true; };
   }
}

function main()
{
   let cfg = LL.loadConfig();
   let dlg = new LaunchpadDialog( cfg );
   dlg.execute();
   if ( dlg.openManager )
   {
      LL.sendToPixInsight( LL.scriptDir() + "/LibertyLaunchpadManager.js" );
      return;
   }
   if ( dlg.chosen )
      LL.launch( dlg.chosen );
}

if ( typeof LL_NO_MAIN === "undefined" )
   main();
