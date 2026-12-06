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
   panel: 1, saveWeb: true, webSize: 2, savePath: "", quality: 92,
   nameFont: "", nameBold: true, infoFont: "", infoColour: 0xe0ffffff
};

// Fonts that look like hand writing, calligraphy or old sign writing. The ones
// installed on this computer are listed first in the font lists.
var SG_FANCY_FONTS = [
   // calligraphy and script
   "Great Vibes", "Pinyon Script", "Allura", "Parisienne", "Alex Brush", "Tangerine", "Italianno",
   "Edwardian Script ITC", "Vladimir Script", "Kunstler Script", "Palace Script MT", "French Script MT",
   "Script MT Bold", "Brush Script MT", "Monotype Corsiva", "Lucida Calligraphy", "Lucida Handwriting",
   "Mistral", "Freestyle Script", "Vivaldi", "Gabriola", "Segoe Script", "Dancing Script", "Sacramento",
   "Satisfy", "Kaushan Script", "Pacifico", "Cookie", "Lobster",
   // old sign writing and blackletter
   "UnifrakturMaguntia", "UnifrakturCook", "Pirata One", "Old English Text MT", "Blackadder ITC",
   "IM FELL English", "IM FELL DW Pica", "Cinzel Decorative", "Cinzel", "Rye", "Trajan Pro",
   // hand written
   "Segoe Print", "Ink Free", "Bradley Hand ITC", "Caveat", "Kalam", "Homemade Apple",
   // elegant serif
   "Palatino Linotype", "Book Antiqua", "Garamond", "EB Garamond", "Playfair Display", "Cormorant Garamond",
   "Baskerville Old Face", "Antic Didone", "Linux Libertine Display G", "Georgia", "Sitka Display", "Constantia"
];

// Ready-made looks: [ name, name font, bold, name colour, info font, info colour ].
var SG_STYLES = [
   [ "Plain and modern", "", true, 0xffffffff, "", 0xe0ffffff ],
   [ "Elegant script in gold", "#script", false, 0xffe6c35c, "#info", 0xf0f2e6c8 ],
   [ "Calligraphy in white", "#callig", false, 0xffffffff, "#info", 0xe0e6e6e6 ],
   [ "Old sign writing", "#old", false, 0xffe8d8a8, "#info", 0xe0e8d8a8 ],
   [ "Hand written", "#hand", false, 0xffffffff, "#hand", 0xe0ffffff ],
   [ "Classic serif in silver", "#serif", true, 0xffd8dce4, "#info", 0xe0b8bcc4 ],
   [ "Liberty blue", "", true, 0xff2f7dff, "", 0xe0ffffff ]
];

// Free fonts that come with Liberty Signature (SIL Open Font Licence, see the
// fonts folder). They are installed for this user only by "More fonts...".
var SG_BUNDLED_FONTS = [ "Great Vibes", "Pinyon Script", "Allura", "Parisienne", "Alex Brush", "Dancing Script",
                         "UnifrakturMaguntia", "Pirata One", "Cinzel Decorative", "IM FELL English", "Rye",
                         "Cormorant Garamond", "Caveat" ];

function sgFontsDir()
{
   return File.extractDrive( #__FILE__ ) + File.extractDirectory( #__FILE__ ) + "/fonts";
}

// Bundled fonts that are not installed yet.
function sgMissingFonts()
{
   let have = {};
   let all = [];
   try { all = Font.families(); } catch ( e ) {}
   all.forEach( f => have[f.toLowerCase()] = true );
   return SG_BUNDLED_FONTS.filter( f => !have[f.toLowerCase()] );
}

// Installs the bundled fonts for this user (no administrator needed).
// PixInsight only sees new fonts after it is restarted.
function sgInstallFonts()
{
   let dir = sgFontsDir();
   if ( !File.directoryExists( dir ) )
      return false;
   let p = new ExternalProcess;
   if ( LC.isWindows() )
   {
      let ps = LC.dataDir() + "/install_fonts.ps1";
      let src = File.unixPathToWindows( dir ).replace( /'/g, "''" );
      File.writeTextFile( ps,
         "$src = '" + src + "'\r\n" +
         "$dst = Join-Path $env:LOCALAPPDATA 'Microsoft\\Windows\\Fonts'\r\n" +
         "New-Item -ItemType Directory -Force -Path $dst | Out-Null\r\n" +
         "$key = 'HKCU:\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Fonts'\r\n" +
         "if (-not (Test-Path $key)) { New-Item -Path $key -Force | Out-Null }\r\n" +
         "Get-ChildItem -Path $src -Filter *.ttf | ForEach-Object {\r\n" +
         "  $t = Join-Path $dst $_.Name\r\n" +
         "  Copy-Item -LiteralPath $_.FullName -Destination $t -Force -ErrorAction SilentlyContinue\r\n" +
         "  New-ItemProperty -Path $key -Name ($_.BaseName + ' (TrueType)') -Value $t -PropertyType String -Force | Out-Null\r\n" +
         "}\r\n" );
      p.start( "powershell.exe", [ "-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", File.unixPathToWindows( ps ) ] );
   }
   else
   {
      let mac = CoreApplication.platform == "MACOSX" || CoreApplication.platform == "macOS";
      let dst = mac ? "$HOME/Library/Fonts" : "$HOME/.local/share/fonts";
      p.start( "/bin/sh", [ "-c", "mkdir -p \"" + dst + "\" && cp \"" + dir + "\"/*.ttf \"" + dst + "/\"" +
                                  ( mac ? "" : " && (fc-cache -f >/dev/null 2>&1 || true)" ) ] );
   }
   if ( !p.waitForFinished( 60000 ) )
      return false;
   return p.exitCode == 0;
}

// Installed fonts: the fancy ones first, then the rest.
function sgFontLists()
{
   let all = [];
   try { all = Font.scalableFamilies(); } catch ( e ) { try { all = Font.families(); } catch ( e2 ) {} }
   let have = {};
   all.forEach( f => have[f.toLowerCase()] = f );
   let fancy = [];
   SG_FANCY_FONTS.forEach( f => { if ( have[f.toLowerCase()] && fancy.indexOf( have[f.toLowerCase()] ) < 0 ) fancy.push( have[f.toLowerCase()] ); } );
   let rest = all.filter( f => fancy.indexOf( f ) < 0 && !/^(@|Marlett|Symbol|Webdings|Wingdings|MT Extra|Cambria Math|HoloLens|Segoe MDL2|Segoe Fluent|Segoe UI Symbol|Segoe UI Emoji)/.test( f ) );
   return { fancy: fancy, rest: rest };
}

// The first installed font of a kind ("#script", "#old", "#hand", "#serif").
function sgFontOfKind( kind, fancy )
{
   let groups = {
      "#script": [ "Great Vibes", "Pinyon Script", "Allura", "Edwardian Script ITC", "Vladimir Script", "Kunstler Script",
                   "Parisienne", "Alex Brush", "Palace Script MT", "French Script MT", "Monotype Corsiva",
                   "Lucida Calligraphy", "Gabriola", "Segoe Script" ],
      "#callig": [ "Pinyon Script", "Allura", "Alex Brush", "Edwardian Script ITC", "Parisienne", "Lucida Calligraphy",
                   "Great Vibes", "Gabriola", "Segoe Script" ],
      // Info line: a serif with ordinary (lining) numbers, so "1" and "0" read clearly.
      "#info": [ "Palatino Linotype", "Book Antiqua", "Georgia", "Constantia", "EB Garamond", "Cormorant Garamond" ],
      "#old": [ "UnifrakturMaguntia", "Pirata One", "Old English Text MT", "Blackadder ITC", "IM FELL English",
                "Cinzel Decorative", "Cinzel", "Rye", "Gabriola" ],
      "#hand": [ "Caveat", "Segoe Print", "Ink Free", "Bradley Hand ITC", "Kalam", "Segoe Script" ],
      "#serif": [ "Cormorant Garamond", "EB Garamond", "Garamond", "Palatino Linotype", "Book Antiqua",
                  "Playfair Display", "Georgia", "Constantia" ]
   };
   let low = fancy.map( f => f.toLowerCase() );
   let list = groups[kind] || [];
   for ( let i = 0; i < list.length; ++i )
   {
      let k = low.indexOf( list[i].toLowerCase() );
      if ( k >= 0 )
         return fancy[k];
   }
   return "";
}

// Many script fonts draw much smaller letters than a plain font of the same
// size. Make the text about as wide as it would be in the plain font.
function sgFitFont( family, bold, px, text )
{
   let f = sgFont( family, bold, px );
   if ( family && family.length && text && text.trim().length )
   {
      let w = f.width( text.trim() ), ref = sgFont( "", bold, px ).width( text.trim() );
      if ( w > 0 && ref > w * 1.05 )
         f = sgFont( family, bold, Math.round( px * Math.min( 1.8, ref / w ) ) );
   }
   return f;
}

function sgFont( family, bold, px )
{
   let f = ( family && family.length ) ? new Font( family ) : new Font( FontFamily.SansSerif );
   f.pixelSize = px;
   f.bold = !!bold;
   return f;
}

// Draws the signature onto an Image (in place).
function sgDraw( image, o )
{
   let bmp = sgOverlay( image.width, image.height, o );
   if ( !bmp )
      return false;
   image.blend( bmp );
   return true;
}

// The signature on a see-through Bitmap of W x H (also used for the preview).
// With 'region' (a Rect) only that part of the W x H picture is drawn.
// sgOverlay.box is left holding where the signature went.
function sgOverlay( W, H, o, region )
{
   let logoFile = null;
   if ( o.logo && File.exists( o.logo ) )
   {
      try { logoFile = new Bitmap( o.logo ); } catch ( e ) { logoFile = null; }
   }
   let margin = Math.round( Math.min( W, H ) * 0.02 );

   // Works out the sizes for a given name height. Called again with a smaller
   // height when a long info line would not fit across the picture.
   let big, lines, gap, pad, textW, textH, logo, logoW, logoH, blockW, blockH, boxW, boxH;
   let layout = function ( b )
   {
      big = b;
      let fName = sgFitFont( o.nameFont, o.nameBold, big, o.name );
      let fInfo = sgFitFont( o.infoFont, false, Math.max( 6, Math.round( big * 0.55 ) ), o.infoText );
      lines = [];
      if ( o.name && o.name.trim().length ) lines.push( { text: o.name.trim(), font: fName } );
      if ( o.infoText && o.infoText.trim().length ) lines.push( { text: o.infoText.trim(), font: fInfo } );
      gap = Math.round( big * 0.25 );
      pad = Math.round( big * 0.45 );
      textW = 0; textH = 0;
      lines.forEach( ( l, i ) => { textW = Math.max( textW, l.font.width( l.text ) ); textH += l.font.height + ( i ? gap : 0 ); } );
      logo = null; logoH = 0; logoW = 0;
      if ( logoFile )
      {
         logoH = Math.max( textH, Math.round( big * 1.6 ) );
         logoW = Math.max( 1, Math.round( logoFile.width * logoH / logoFile.height ) );
         logo = logoFile;
      }
      blockW = logoW + ( logoW && textW ? pad : 0 ) + textW;
      blockH = Math.max( logoH, textH );
      boxW = blockW + 2 * pad;
      boxH = blockH + 2 * pad;
   };
   layout( Math.max( 10, Math.round( Math.min( W, H ) * o.sizePercent / 100 ) ) );
   if ( lines.length == 0 && !logoFile )
      return null;
   for ( let tries = 0; tries < 8 && boxW > W - 2 * margin && big > 8; ++tries )
      layout( Math.max( 8, Math.floor( big * ( W - 2 * margin ) / boxW ) ) );
   if ( logo )
      logo = logo.scaledTo( logoW, logoH );

   let p = SG_POSITIONS[o.position] || SG_POSITIONS[0];
   let x0 = /left/.test( p ) ? margin : /centre/.test( p ) ? Math.round( ( W - boxW ) / 2 ) : W - margin - boxW;
   let y0 = /Top/.test( p ) ? margin : H - margin - boxH;
   x0 = Math.max( 0, x0 ); y0 = Math.max( 0, y0 );

   sgOverlay.box = new Rect( x0, y0, x0 + boxW, y0 + boxH );
   let bmp = region ? new Bitmap( Math.max( 1, region.width ), Math.max( 1, region.height ) ) : new Bitmap( W, H );
   bmp.fill( 0x00000000 );
   let g = new Graphics( bmp );
   try
   {
      if ( region )
         g.translateTransformation( -region.x0, -region.y0 );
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
         let col = i == 0 ? o.colour
                          : ( o.infoColour !== undefined ? o.infoColour : ( ( o.colour & 0x00ffffff ) | 0xe0000000 ) >>> 0 );
         g.pen = new Pen( col );
         g.drawText( lx, base, l.text );
         y += l.font.height;
      } );
   }
   finally
   {
      g.end();
   }
   return bmp;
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

   // If the picture in front is a signed copy, offer the original instead.
   let act = LC.activeView();
   let orig = null;
   if ( act )
   {
      let m = /^(.*)_signed(_?\d+)?$/.exec( act.id );
      if ( m && LC.openViews().some( v => v.id == m[1] ) )
         orig = m[1];
   }
   this.viewList = LC.viewCombo( this, orig );
   this.viewList.onItemSelected = function () { self.checkLinear(); self.followPicture(); self.updatePreview(); };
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

   // Fonts and colours.
   let lists = sgFontLists();
   this.fancyFonts = lists.fancy;
   let fontCombo = function ( current, tip )
   {
      let c = new ComboBox( self );
      c.fonts = [ "" ].concat( lists.fancy, [ null ], lists.rest );
      c.fonts.forEach( f => c.addItem( f === "" ? "Plain (standard)" : f === null ? "\u2500\u2500\u2500\u2500  all other fonts  \u2500\u2500\u2500\u2500" : f ) );
      c.setFont = function ( name )
      {
         let i = name ? this.fonts.findIndex( f => f && f.toLowerCase() == name.toLowerCase() ) : 0;
         this.currentItem = Math.max( 0, i );
      };
      c.chosen = function () { return this.fonts[this.currentItem] || ""; };
      c.setFont( current );
      c.toolTip = tip;
      c.setScaledMinWidth( 230 );
      c.onItemSelected = function () { self.updatePreview(); };
      return c;
   };
   let colourBox = function ( current )
   {
      let c = new ColorComboBox( self );
      c.currentColor = current;
      c.onColorSelected = function () { self.updatePreview(); };
      c.toolTip = "Pick a colour, or 'Custom' at the bottom for any colour you like";
      return c;
   };
   this.nameFont = fontCombo( this.s.nameFont, "Font for your name. Handwriting, calligraphy and old sign-writing fonts are listed first." );
   this.nameBold = new CheckBox( this );
   this.nameBold.text = "Bold";
   this.nameBold.checked = this.s.nameBold;
   this.nameBold.onCheck = function () { self.updatePreview(); };
   this.nameColour = colourBox( this.s.colour );
   this.infoFont = fontCombo( this.s.infoFont, "Font for the info line" );
   let moreFonts = LC.button( this, "More fonts...",
      "Install free calligraphy, script and old sign-writing fonts that come with Liberty Signature",
      function () { self.getFonts(); } );
   this.infoColour = colourBox( this.s.infoColour );

   this.style = new ComboBox( this );
   this.style.addItem( "Pick a ready-made look..." );
   SG_STYLES.forEach( x => self.style.addItem( x[0] ) );
   this.style.toolTip = "Sets the fonts and colours in one go. You can change them afterwards.";
   this.style.onItemSelected = function ( i )
   {
      if ( i <= 0 )
         return;
      let st = SG_STYLES[i - 1];
      let pick = f => f.charAt( 0 ) == "#" ? sgFontOfKind( f, self.fancyFonts ) : f;
      self.nameFont.setFont( pick( st[1] ) );
      self.nameBold.checked = st[2];
      self.nameColour.currentColor = st[3];
      self.infoFont.setFont( pick( st[4] ) );
      self.infoColour.currentColor = st[5];
      self.updatePreview();
   };

   this.panel = new ComboBox( this );
   SG_PANELS.forEach( p => self.panel.addItem( p[0] ) );
   this.panel.currentItem = this.s.panel;

   [ this.posCombo, this.panel ].forEach( c => c.onItemSelected = function () { self.updatePreview(); } );
   this.sizeSpin.onValueUpdated = function () { self.updatePreview(); };
   [ this.nameEdit, this.infoEdit, this.logoEdit ].forEach( e => e.onTextUpdated = function () { self.updatePreview(); } );

   // Live preview of the signature on the picture.
   this.preview = new Control( this );
   this.preview.setScaledFixedSize( 460, 360 );
   this.preview.toolTip = "Preview. Click it to see your signature close up, click again for the whole picture.";
   this.preview.cursor = new Cursor( StdCursor.PointingHand );
   this.closeUp = false;
   this.preview.onMousePress = function () { self.closeUp = !self.closeUp; self.updatePreview(); };
   this.preview.onPaint = function ()
   {
      let g = new Graphics( this );
      try
      {
         g.fillRect( this.boundsRect, new Brush( 0xff202020 ) );
         if ( self.prevBmp )
            g.drawBitmap( Math.round( ( this.width - self.prevBmp.width ) / 2 ),
                          Math.round( ( this.height - self.prevBmp.height ) / 2 ), self.prevBmp );
      }
      finally { g.end(); }
   };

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

   let L = 90;
   let left = new VerticalSizer;
   left.spacing = 8;
   left.add( LC.row( [ LC.label( this, "Picture:", L ), this.viewList, null ] ) );
   left.add( this.linearWarn );
   left.add( LC.row( [ LC.label( this, "Your name:", L ), this.nameEdit ] ) );
   left.add( LC.row( [ LC.label( this, "Font:", L ), this.nameFont, this.nameBold, this.nameColour, moreFonts, null ] ) );
   left.add( LC.row( [ LC.label( this, "Info line:", L ), this.infoEdit, fill ] ) );
   left.add( LC.row( [ LC.label( this, "Font:", L ), this.infoFont, this.infoColour, null ] ) );
   left.add( LC.row( [ LC.label( this, "Look:", L ), this.style, null ] ) );
   left.add( LC.row( [ LC.label( this, "Logo:", L ), this.logoEdit, logoBrowse, logoClear ] ) );
   left.add( LC.row( [ LC.label( this, "Position:", L ), this.posCombo, 12, LC.label( this, "Size:" ), this.sizeSpin, null ] ) );
   left.add( LC.row( [ LC.label( this, "Behind text:", L ), this.panel, null ] ) );
   left.addSpacing( 4 );
   left.add( LC.row( [ this.saveWeb, this.webSize, null ] ) );
   left.add( LC.row( [ LC.label( this, "File:", L ), this.savePath, saveBrowse ] ) );
   left.addStretch();

   let main = new HorizontalSizer;
   main.spacing = 12;
   main.add( left, 100 );
   main.add( this.preview );

   this.sizer = new VerticalSizer;
   this.sizer.margin = 10;
   this.sizer.spacing = 8;
   this.sizer.add( head );
   this.sizer.add( main );
   this.sizer.add( LC.row( [ null, preview, close ] ) );
   this.adjustToContents();
   this.setScaledMinWidth( 1000 );

   this.onShow = function ()
   {
      self.checkLinear();
      // A line sent from Session Report (often from all the light frames) is
      // kept the first time; choosing another picture reads that picture.
      self.followPicture( self.s.infoFromReport );
      self.s.infoFromReport = false;
      self.updatePreview();
   };
   }

   getFonts()
   {
      let missing = sgMissingFonts();
      if ( missing.length == 0 )
         return LC.message( "All the Liberty fonts are installed already. They are near the top of the font lists.",
                            "Liberty Signature" );
      if ( !LC.ask( "Install " + missing.length + " free fonts for you?\n\n" + missing.join( ", " ) +
                    "\n\nThey are free to use (SIL Open Font Licence) and are installed for you only. " +
                    "You will need to restart PixInsight before you can choose them.", "Liberty Signature" ) )
         return;
      this.cursor = new Cursor( StdCursor.Wait );
      let ok = false;
      try { ok = sgInstallFonts(); } finally { this.cursor = new Cursor( StdCursor.Arrow ); }
      if ( ok )
         LC.message( "Fonts installed. Close PixInsight and open it again, then pick them from the font lists " +
                     "or choose a ready-made look.", "Liberty Signature" );
      else
         LC.message( "The fonts could not be installed. You can install them yourself: open the 'fonts' folder in\n" +
                     sgFontsDir() + "\nand double-click each font.", "Liberty Signature", true );
   }

   // Redraws the small preview: the picture with the signature on top.
   updatePreview()
   {
      let v = this.viewList.selectedView();
      if ( !v )
         return;
      try
      {
         if ( !this.thumb || this.thumbId != v.id )
         {
            let W = v.image.width, H = v.image.height;
            let box = this.preview.width;
            let zoom = Math.max( 1, Math.floor( Math.max( W, H ) / box ) );
            let bmp = v.image.render( zoom > 1 ? -zoom : 1 );
            let k = Math.min( box / W, this.preview.height / H );
            this.thumb = bmp.scaledTo( Math.max( 1, Math.round( W * k ) ), Math.max( 1, Math.round( H * k ) ) );
            this.thumbId = v.id;
            this.thumbScale = k;
            this.thumbFull = Math.min( W, H );
         }
         this.collect();
         if ( this.closeUp )
         {
            // The part of the full-size picture around the signature.
            let W = v.image.width, H = v.image.height;
            if ( !sgOverlay( W, H, this.s, new Rect( 0, 0, 1, 1 ) ) )
            {
               this.prevBmp = null;
               this.preview.update();
               return;
            }
            let b = sgOverlay.box;
            let mx = Math.round( b.width * 0.15 ) + 10, my = Math.round( b.height * 0.4 ) + 10;
            let r = new Rect( Math.max( 0, b.x0 - mx ), Math.max( 0, b.y0 - my ), Math.min( W, b.x1 + mx ), Math.min( H, b.y1 + my ) );
            let part = new Image( r.width, r.height, v.image.numberOfChannels, v.image.colorSpace );
            let buf = new Float32Array( r.width * r.height );
            for ( let c = 0; c < v.image.numberOfChannels; ++c )
            {
               v.image.getSamples( buf, r, c );
               part.setSamples( buf, new Rect( 0, 0, r.width, r.height ), c );
            }
            let pic = part.render();
            part.free();
            let ov = sgOverlay( W, H, this.s, r );
            let g = new Graphics( pic );
            try { g.drawBitmap( 0, 0, ov ); } finally { g.end(); }
            let k = Math.min( this.preview.width / r.width, this.preview.height / r.height );
            this.prevBmp = pic.scaledTo( Math.max( 1, Math.round( r.width * k ) ), Math.max( 1, Math.round( r.height * k ) ) );
            this.preview.update();
            return;
         }
         // Draw at a size that keeps the text in proportion, then shrink.
         let tw = this.thumb.width, th = this.thumb.height;
         let up = Math.max( 1, Math.min( 4, Math.round( 900 / Math.max( tw, th ) ) ) );
         let ov = sgOverlay( tw * up, th * up, this.s );
         let out = new Bitmap( this.thumb );
         if ( ov )
         {
            let g = new Graphics( out );
            try { g.smoothInterpolation = true; g.drawBitmap( 0, 0, ov.scaledTo( tw, th ) ); } finally { g.end(); }
         }
         this.prevBmp = out;
      }
      catch ( e ) { this.prevBmp = null; }
      this.preview.update();
   }

   checkLinear()
   {
      let v = this.viewList.selectedView();
      this.linearWarn.text = ( v && LC.isLinear( v.image ) )
         ? "This picture looks unstretched (very dark). Signature is meant for a finished picture." : "";
      this.linearWarn.visible = this.linearWarn.text.length > 0;
   }

   // The info line and the file name belong to one picture: when another
   // picture is chosen (or the window opens), read its details and name the
   // file after it, so one picture's details are never put on the next.
   followPicture( keepInfo )
   {
      if ( !keepInfo )
         this.fillInfo();
      let v = this.viewList.selectedView();
      let p = this.savePath.text.trim();
      if ( v && p.length )
      {
         let ext = File.extractExtension( p ).toLowerCase() == ".png" ? ".png" : ".jpg";
         this.savePath.text = File.extractDrive( p ) + File.extractDirectory( p ) + "/" + v.id + "_signed" + ext;
      }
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
      this.s.colour = this.nameColour.currentColor >>> 0;
      this.s.nameFont = this.nameFont.chosen();
      this.s.nameBold = this.nameBold.checked;
      this.s.infoFont = this.infoFont.chosen();
      this.s.infoColour = this.infoColour.currentColor >>> 0;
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
