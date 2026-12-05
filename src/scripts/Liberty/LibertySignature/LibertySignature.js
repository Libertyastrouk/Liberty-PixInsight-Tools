// ----------------------------------------------------------------------------
// Liberty Signature - your name, logo and session details on a finished picture
// Free and open source (MIT). https://github.com/Libertyastrouk/Liberty-PixInsight-Tools
// ----------------------------------------------------------------------------

#feature-id    LibertySignature : Liberty > Signature
#feature-icon  LibertySignature.svg
#feature-info  Adds your name, your logo and an info line (target, total exposure, \
               telescope, camera, date) to a copy of your finished picture, then \
               saves it ready for Facebook, Instagram, Astrobin or YouTube.

#engine v8

#include "../LibertyCommon/LibertyCommon.jsh"

"use strict";

var SG_TOOL = "Signature";

var SG_POSITIONS = [ "Bottom right", "Bottom left", "Bottom centre", "Top right", "Top left" ];
var SG_PANELS = [ [ "None (shadow only)", 0 ], [ "Soft dark panel", 0x70 ], [ "Solid dark panel", 0xc0 ] ];
var SG_SIZES = [ [ "Full size", 0 ], [ "4096 pixels (Astrobin)", 4096 ], [ "2048 pixels (Facebook / Instagram)", 2048 ],
                 [ "1920 pixels (YouTube / HD)", 1920 ], [ "1080 pixels (phone)", 1080 ] ];

var SG_DEFAULTS = {
   name: "", infoText: "", logo: "", position: 0, sizePercent: 3, colour: 0xffffffff,
   panel: 1, saveWeb: true, webSize: 2, savePath: "", quality: 92
};

// Draws the signature onto an Image (in place).
function sgDraw( image, o )
{
   let W = image.width, H = image.height;
   let big = Math.max( 10, Math.round( Math.min( W, H ) * o.sizePercent / 100 ) );
   let fName = new Font( FontFamily.SansSerif );
   fName.pixelSize = big;
   fName.bold = true;
   let fInfo = new Font( FontFamily.SansSerif );
   fInfo.pixelSize = Math.max( 8, Math.round( big * 0.55 ) );

   let lines = [];
   if ( o.name && o.name.trim().length ) lines.push( { text: o.name.trim(), font: fName } );
   if ( o.infoText && o.infoText.trim().length ) lines.push( { text: o.infoText.trim(), font: fInfo } );

   let logo = null;
   if ( o.logo && File.exists( o.logo ) )
   {
      try { logo = new Bitmap( o.logo ); } catch ( e ) { logo = null; }
   }
   if ( lines.length == 0 && !logo )
      return false;

   let gap = Math.round( big * 0.25 );
   let pad = Math.round( big * 0.45 );
   let textW = 0, textH = 0;
   lines.forEach( ( l, i ) => { textW = Math.max( textW, l.font.width( l.text ) ); textH += l.font.height + ( i ? gap : 0 ); } );
   let logoH = 0, logoW = 0;
   if ( logo )
   {
      logoH = Math.max( textH, Math.round( big * 1.6 ) );
      logoW = Math.round( logo.width * logoH / logo.height );
      logo = logo.scaledTo( logoW, logoH );
   }
   let blockW = logoW + ( logoW && textW ? pad : 0 ) + textW;
   let blockH = Math.max( logoH, textH );
   let boxW = blockW + 2 * pad, boxH = blockH + 2 * pad;
   let margin = Math.round( Math.min( W, H ) * 0.02 );

   let p = SG_POSITIONS[o.position] || SG_POSITIONS[0];
   let x0 = /left/.test( p ) ? margin : /centre/.test( p ) ? Math.round( ( W - boxW ) / 2 ) : W - margin - boxW;
   let y0 = /Top/.test( p ) ? margin : H - margin - boxH;
   x0 = Math.max( 0, x0 ); y0 = Math.max( 0, y0 );

   let bmp = new Bitmap( W, H );
   bmp.fill( 0x00000000 );
   let g = new Graphics( bmp );
   try
   {
      g.antialiasing = true;
      g.textAntialiasing = true;
      let alpha = SG_PANELS[o.panel] ? SG_PANELS[o.panel][1] : 0;
      if ( alpha > 0 )
      {
         g.pen = new Pen( 0x00000000 );
         g.brush = new Brush( ( alpha << 24 ) >>> 0 );
         g.fillRect( new Rect( x0, y0, x0 + boxW, y0 + boxH ), g.brush );
      }
      let x = x0 + pad;
      if ( logo )
      {
         g.drawBitmap( x, y0 + pad + Math.round( ( blockH - logoH ) / 2 ), logo );
         x += logoW + pad;
      }
      let right = /right/.test( p );
      let y = y0 + pad + Math.round( ( blockH - textH ) / 2 );
      let shadow = Math.max( 1, Math.round( big / 18 ) );
      lines.forEach( ( l, i ) =>
      {
         if ( i ) y += gap;
         g.font = l.font;
         let lx = right && !logo ? x + textW - l.font.width( l.text ) : x;
         let base = y + l.font.ascent;
         if ( alpha < 0xa0 )
         {
            g.pen = new Pen( 0xa0000000 );
            g.drawText( lx + shadow, base + shadow, l.text );
         }
         g.pen = new Pen( i == 0 ? o.colour : ( ( o.colour & 0x00ffffff ) | 0xe0000000 ) >>> 0 );
         g.drawText( lx, base, l.text );
         y += l.font.height;
      } );
   }
   finally
   {
      g.end();
   }
   image.blend( bmp );
   return true;
}

// Makes the signed copy (and optionally saves it). Returns the new window.
function sgMake( view, o )
{
   let w = LC.copyToNewWindow( view, view.id + "_signed" );
   w.mainView.beginProcess();
   let ok = sgDraw( w.mainView.image, o );
   w.mainView.endProcess();
   if ( !ok )
   {
      w.forceClose();
      return null;
   }
   if ( o.saveWeb && o.savePath )
   {
      let edge = SG_SIZES[o.webSize] ? SG_SIZES[o.webSize][1] : 0;
      if ( LC.saveForWeb( w.mainView, o.savePath, edge, o.quality ) )
         console.noteln( "Liberty Signature: saved " + o.savePath );
      else
         console.warningln( "Liberty Signature: could not save " + o.savePath );
   }
   return w;
}

class SignatureDialog extends Dialog
{
   constructor()
   {
   super();
   let self = this;
   this.s = LC.loadSettings( SG_TOOL, SG_DEFAULTS );
   this.windowTitle = "Liberty Signature";

   let head = LC.heading( this, "Signature",
      "Puts your name, logo and details on a copy of a finished (stretched) picture. Your picture is not changed." );

   this.viewList = LC.viewCombo( this );
   this.viewList.onItemSelected = function () { self.checkLinear(); };
   this.linearWarn = new Label( this );
   this.linearWarn.styleSheet = "QLabel { color: #e8283a; }";
   this.linearWarn.wordWrapping = true;

   this.nameEdit = new Edit( this );
   this.nameEdit.text = this.s.name;
   this.nameEdit.toolTip = "Big text, e.g. your name or 'Liberty Astro'. Leave empty for none.";

   this.infoEdit = new Edit( this );
   this.infoEdit.text = this.s.infoText;
   this.infoEdit.toolTip = "Smaller line under your name. Leave empty for none.";
   let fill = LC.button( this, "Fill from picture", "Read the target, exposure, telescope, camera and date from the picture's headers",
                         function () { self.fillInfo(); } );

   this.logoEdit = new Edit( this );
   this.logoEdit.text = this.s.logo;
   this.logoEdit.toolTip = "Optional: a PNG (with see-through background), JPG or SVG of your logo.";
   let logoBrowse = LC.button( this, "Choose...", "Pick your logo file", function ()
   {
      let d = new OpenFileDialog;
      d.caption = "Your logo";
      d.filters = [ [ "Pictures", "*.png", "*.jpg", "*.jpeg", "*.svg", "*.bmp" ] ];
      if ( d.execute() )
         self.logoEdit.text = d.fileName;
   } );
   let logoClear = LC.button( this, "No logo", "", function () { self.logoEdit.text = ""; } );

   this.posCombo = new ComboBox( this );
   SG_POSITIONS.forEach( p => self.posCombo.addItem( p ) );
   this.posCombo.currentItem = this.s.position;

   this.sizeSpin = new SpinBox( this );
   this.sizeSpin.minValue = 1;
   this.sizeSpin.maxValue = 12;
   this.sizeSpin.value = this.s.sizePercent;
   this.sizeSpin.suffix = " %";
   this.sizeSpin.toolTip = "Height of your name as a percentage of the picture.";

   this.colour = LC.colourCombo( this, this.s.colour );

   this.panel = new ComboBox( this );
   SG_PANELS.forEach( p => self.panel.addItem( p[0] ) );
   this.panel.currentItem = this.s.panel;

   this.saveWeb = new CheckBox( this );
   this.saveWeb.text = "Also save a picture for the web:";
   this.saveWeb.checked = this.s.saveWeb;
   this.webSize = new ComboBox( this );
   SG_SIZES.forEach( p => self.webSize.addItem( p[0] ) );
   this.webSize.currentItem = this.s.webSize;
   this.savePath = new Edit( this );
   this.savePath.text = this.s.savePath;
   this.savePath.setScaledMinWidth( 300 );
   let saveBrowse = LC.button( this, "Save as...", "Choose where to save (JPEG or PNG)", function () { self.chooseSave(); } );

   let preview = LC.button( this, "Make signed copy", "Opens a new picture with your signature on it", function () { self.run(); } );
   preview.defaultButton = true;
   let close = LC.button( this, "Close", "", function () { self.collect(); LC.saveSettings( SG_TOOL, self.s ); self.ok(); } );

   let L = 110;
   this.sizer = new VerticalSizer;
   this.sizer.margin = 10;
   this.sizer.spacing = 8;
   this.sizer.add( head );
   this.sizer.add( LC.row( [ LC.label( this, "Picture:", L ), this.viewList, null ] ) );
   this.sizer.add( this.linearWarn );
   this.sizer.add( LC.row( [ LC.label( this, "Your name:", L ), this.nameEdit ] ) );
   this.sizer.add( LC.row( [ LC.label( this, "Info line:", L ), this.infoEdit, fill ] ) );
   this.sizer.add( LC.row( [ LC.label( this, "Logo:", L ), this.logoEdit, logoBrowse, logoClear ] ) );
   this.sizer.add( LC.row( [ LC.label( this, "Position:", L ), this.posCombo, 12, LC.label( this, "Size:" ), this.sizeSpin, null ] ) );
   this.sizer.add( LC.row( [ LC.label( this, "Colour:", L ), this.colour, 12, LC.label( this, "Behind text:" ), this.panel, null ] ) );
   this.sizer.addSpacing( 4 );
   this.sizer.add( LC.row( [ this.saveWeb, this.webSize, null ] ) );
   this.sizer.add( LC.row( [ LC.label( this, "File:", L ), this.savePath, saveBrowse ] ) );
   this.sizer.addSpacing( 4 );
   this.sizer.add( LC.row( [ null, preview, close ] ) );
   this.adjustToContents();
   this.setScaledMinWidth( 620 );

   this.onShow = function ()
   {
      self.checkLinear();
      if ( !self.infoEdit.text.length )
         self.fillInfo();
   };
   }

   checkLinear()
   {
      let v = this.viewList.selectedView();
      this.linearWarn.text = ( v && LC.isLinear( v.image ) )
         ? "This picture looks unstretched (very dark). Signature is meant for a finished picture." : "";
   }

   fillInfo()
   {
      let v = this.viewList.selectedView();
      if ( !v )
         return;
      let info = LC.sessionInfo( [ { name: v.id, kw: LC.keywordMap( v.window.keywords ) } ] );
      let line = LC.sessionLine( info );
      if ( line.length )
         this.infoEdit.text = line;
   }

   chooseSave()
   {
      let v = this.viewList.selectedView();
      let d = new SaveFileDialog;
      d.caption = "Save the signed picture";
      d.filters = [ [ "JPEG", "*.jpg" ], [ "PNG", "*.png" ] ];
      let dir = this.savePath.text.length ? File.extractDrive( this.savePath.text ) + File.extractDirectory( this.savePath.text )
                                          : ( v && v.window.filePath.length ? File.extractDrive( v.window.filePath ) + File.extractDirectory( v.window.filePath ) : File.homeDirectory );
      d.initialPath = dir + "/" + ( v ? v.id : "picture" ) + "_signed.jpg";
      if ( d.execute() )
      {
         this.savePath.text = d.fileName;
         this.saveWeb.checked = true;
      }
   }

   collect()
   {
      this.s.name = this.nameEdit.text;
      this.s.infoText = this.infoEdit.text;
      this.s.logo = this.logoEdit.text.trim();
      this.s.position = this.posCombo.currentItem;
      this.s.sizePercent = this.sizeSpin.value;
      this.s.colour = this.colour.colour();
      this.s.panel = this.panel.currentItem;
      this.s.saveWeb = this.saveWeb.checked;
      this.s.webSize = this.webSize.currentItem;
      this.s.savePath = this.savePath.text.trim();
   }

   run()
   {
      this.collect();
      let v = this.viewList.selectedView();
      if ( !v )
         return LC.message( "Open your finished picture first.", "Liberty Signature", true );
      if ( !this.s.name.trim().length && !this.s.infoText.trim().length && !this.s.logo.length )
         return LC.message( "Type your name, an info line or choose a logo first.", "Liberty Signature", true );
      if ( this.s.saveWeb && !this.s.savePath.length )
      {
         this.chooseSave();
         this.collect();
         if ( !this.s.savePath.length )
            this.s.saveWeb = false;
      }
      LC.saveSettings( SG_TOOL, this.s );
      let w = sgMake( v, this.s );
      if ( w )
      {
         w.show();
         w.zoomToFit();
      }
   }
}

function main()
{
   LC.hideConsole();
   if ( LC.openViews().length == 0 )
      return LC.message( "Open your finished picture first, then run Signature again.", "Liberty Signature", true );
   let d = new SignatureDialog;
   d.execute();
}

if ( typeof LIBERTY_TEST === "undefined" )
   main();
