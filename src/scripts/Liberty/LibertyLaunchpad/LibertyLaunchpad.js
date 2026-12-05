// ----------------------------------------------------------------------------
// Liberty Launchpad - your favourite processes and scripts, one click away
// Free and open source. https://github.com/Libertyastrouk/Liberty-PixInsight-Tools
// ----------------------------------------------------------------------------

#feature-id    LibertyLaunchpad : Liberty > Liberty Launchpad
#feature-icon  LibertyLaunchpad.svg
#feature-info  Opens your chosen PixInsight processes and scripts, sorted into \
               your own groups. Use Launchpad Manager to choose them.

#engine v8

#include "LibertyLaunchpadCore.jsh"

"use strict";

const LL_BLUE = "#2f7dff";
const LL_TILE_CSS =
   "QPushButton { text-align: left; padding: 4px 10px 4px 6px; border: 1px solid rgba(47,125,255,0.45);" +
   " border-radius: 7px; background: rgba(47,125,255,0.07); }" +
   "QPushButton:hover { background: rgba(47,125,255,0.28); border: 1px solid " + LL_BLUE + "; }" +
   "QPushButton:pressed { background: rgba(47,125,255,0.45); }";

class LaunchpadDialog extends Dialog
{
   constructor( cfg )
   {
   super();

   let self = this;
   this.chosen = null;
   this.openManager = false;
   this.windowTitle = LL.TITLE;

   const PER_ROW = Math.max( 1, Math.min( 6, cfg.tilesPerRow || 3 ) );
   const ICON = 24;

   // ---- top bar
   let title = new Label( this );
   title.useRichText = true;
   title.text = "<span style='font-size:13pt; font-weight:bold; color:" + LL_BLUE + "'>LIBERTY</span>" +
                "<span style='font-size:13pt; font-weight:bold; color:#e8283a'> &#9733;</span>" +
                "<span style='font-size:13pt;'> Launchpad</span>";

   this.search = new Edit( this );
   this.search.toolTip = "Type to find a tool";
   this.search.setScaledMinWidth( 180 );
   this.search.onTextUpdated = function () { self.filterButtons( this.text ); };
   let searchLabel = new Label( this );
   searchLabel.text = "Find:";
   searchLabel.textAlignment = TextAlignment.Right | TextAlignment.VertCenter;

   let top = new HorizontalSizer;
   top.spacing = 6;
   top.add( title );
   top.addStretch();
   top.add( searchLabel );
   top.add( this.search );

   // ---- groups of tiles
   this.buttons = [];
   this.sections = [];
   let body = new VerticalSizer;
   body.spacing = 10;
   let count = 0;
   for ( let g = 0; g < cfg.groups.length; ++g )
   {
      let group = cfg.groups[g];
      let tools = group.tools.filter( function ( t ) { return LL.toolAvailable( t ); } );

      let header = new Label( this );
      header.useRichText = true;
      header.text = "<b style='color:" + LL_BLUE + "'>" + group.name.replace( /&/g, "&amp;" ).replace( /</g, "&lt;" ) + "</b>" +
                    "<span style='color:gray'>&nbsp;&nbsp;" + tools.length + "</span>";
      let line = new Control( this );
      line.setScaledFixedHeight( 1 );
      line.styleSheet = "background: rgba(47,125,255,0.45);";
      let headerRow = new HorizontalSizer;
      headerRow.spacing = 8;
      headerRow.add( header );
      headerRow.add( line, 100 );

      let section = new VerticalSizer;
      section.spacing = 5;
      section.add( headerRow );
      let entry = { header: header, line: line, tiles: [] };

      let row = null;
      let inRow = 0;
      for ( let t = 0; t < tools.length; ++t )
      {
         let tool = tools[t];
         if ( row == null || inRow == PER_ROW )
         {
            if ( row != null )
               row.addStretch();
            row = new HorizontalSizer;
            row.spacing = 5;
            section.add( row );
            inRow = 0;
         }
         let b = new PushButton( this );
         b.text = tool.name;
         let bmp = LL.bitmapFor( tool, ICON );
         if ( bmp )
         {
            b.icon = bmp;
            b.iconWidth = ICON;
            b.iconHeight = ICON;
         }
         b.styleSheet = this.scaledStyleSheet( LL_TILE_CSS );
         b.toolTip = ( tool.kind == "process" ? "Opens the process " : "Runs the script " ) + tool.name;
         b.setScaledFixedWidth( 240 );
         b.setScaledFixedHeight( 36 );
         b.tool = tool;
         b.onClick = function () { self.chosen = this.tool; self.ok(); };
         row.add( b );
         this.buttons.push( { button: b, name: tool.name.toLowerCase() } );
         entry.tiles.push( b );
         ++inRow;
         ++count;
      }
      if ( row != null )
         row.addStretch();
      else
      {
         let empty = new Label( this );
         empty.text = "(nothing in this group yet)";
         section.add( empty );
      }
      body.add( section );
      this.sections.push( entry );
   }
   if ( count == 0 )
   {
      let hint = new Label( this );
      hint.text = "Your launchpad is empty. Click Manager to choose your tools.";
      body.add( hint );
   }

   // ---- bottom bar
   this.managerButton = new PushButton( this );
   this.managerButton.text = "Manager...";
   this.managerButton.toolTip = "Choose the tools and groups on your launchpad";
   this.managerButton.onClick = function () { self.openManager = true; self.ok(); };

   let closeButton = new PushButton( this );
   closeButton.text = "Close";
   closeButton.onClick = function () { self.cancel(); };

   let version = new Label( this );
   version.useRichText = true;
   version.text = "<span style='color:gray'>Liberty Launchpad " + LL.VERSION + " &middot; free</span>";

   let bottom = new HorizontalSizer;
   bottom.spacing = 6;
   bottom.add( version );
   bottom.addStretch();
   bottom.add( this.managerButton );
   bottom.add( closeButton );

   this.sizer = new VerticalSizer;
   this.sizer.margin = 12;
   this.sizer.spacing = 12;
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
