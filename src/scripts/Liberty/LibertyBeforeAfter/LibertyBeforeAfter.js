// ----------------------------------------------------------------------------
// Liberty Before/After - side-by-side or split comparison of two pictures
// Free and open source (MIT). https://github.com/Libertyastrouk/Liberty-PixInsight-Tools
// ----------------------------------------------------------------------------

#feature-id    LibertyBeforeAfter : Liberty > Before and After
#feature-icon  LibertyBeforeAfter.svg
#feature-info  Makes a before-and-after picture from your raw stack and your finished \
               image: side by side, one above the other, or split down the middle, \
               with labels. Great for posts and videos.

#engine v8

#include "../LibertyCommon/LibertyCommon.jsh"

"use strict";

var BA_TOOL = "BeforeAfter";
var BA_LAYOUTS = [ "Side by side", "One above the other", "Split down the middle", "Split across the middle" ];
var BA_DEFAULTS = { layout: 2, labels: true, beforeText: "Before", afterText: "After", stretchBefore: true,
                    line: true, colour: 0xffffffff, saveWeb: false, webSize: 2, savePath: "" };
var BA_SIZES = [ [ "Full size", 0 ], [ "4096 pixels", 4096 ], [ "2048 pixels (Facebook / Instagram)", 2048 ],
                 [ "1920 pixels (YouTube / HD)", 1920 ], [ "1080 pixels (phone)", 1080 ] ];

// ------------------------------------------------ finding a cropped picture ----
// A finished picture is often cropped. To line it up with the uncropped stack,
// the stack is searched for the place the crop came from (by matching the stars
// and nebula at a small size first, then more closely at full size).

// Brightness of a rectangle of an image (or of the whole image at a scale).
function baLuma( img, scale, rect )
{
   let t = img;
   if ( scale != 1 )
   {
      t = new Image( img );
      t.resample( scale );
   }
   let r = rect || new Rect( 0, 0, t.width, t.height );
   let n = r.width * r.height;
   let L = new Float32Array( n ), buf = new Float32Array( n );
   let nc = Math.min( 3, t.numberOfChannels );
   for ( let c = 0; c < nc; ++c )
   {
      t.getSamples( buf, r, c );
      for ( let i = 0; i < n; ++i )
         L[i] += buf[i] / nc;
   }
   if ( t !== img )
      t.free();
   return { w: r.width, h: r.height, L: L };
}

// Best place for 'small' inside 'big' within the given offsets (match score 0-1).
function baFindOffset( big, small, x0, x1, y0, y1 )
{
   x0 = Math.max( 0, x0 ); y0 = Math.max( 0, y0 );
   x1 = Math.min( big.w - small.w, x1 ); y1 = Math.min( big.h - small.h, y1 );
   let best = { x: Math.max( 0, x0 ), y: Math.max( 0, y0 ), score: -2 };
   if ( x1 < x0 || y1 < y0 )
      return best;
   let step = Math.max( 1, Math.round( Math.sqrt( small.w * small.h / 40000 ) ) );
   let idx = [], sv = [];
   for ( let y = 0; y < small.h; y += step )
      for ( let x = 0; x < small.w; x += step )
      {
         idx.push( y * big.w + x );
         sv.push( small.L[y * small.w + x] );
      }
   let n = sv.length, mS = 0;
   for ( let i = 0; i < n; ++i ) mS += sv[i];
   mS /= n;
   let vS = 0;
   for ( let i = 0; i < n; ++i ) { sv[i] -= mS; vS += sv[i] * sv[i]; }
   if ( vS <= 0 )
      return best;
   for ( let oy = y0; oy <= y1; ++oy )
      for ( let ox = x0; ox <= x1; ++ox )
      {
         let base = oy * big.w + ox, sB = 0, sB2 = 0, sBS = 0;
         for ( let i = 0; i < n; ++i )
         {
            let b = big.L[base + idx[i]];
            sB += b; sB2 += b * b; sBS += b * sv[i];
         }
         let vB = sB2 - sB * sB / n;
         if ( vB <= 0 ) continue;
         let score = sBS / Math.sqrt( vB * vS );
         if ( score > best.score )
            best = { x: ox, y: oy, score: score };
      }
   return best;
}

// Where 'after' (W x H) sits in 'before': { scale, x, y, score } (x, y at that scale, roughly).
function baLocate( before, after )
{
   let W = after.width, H = after.height, Wb = before.width, Hb = before.height;
   let scales = [];
   if ( Wb >= W && Hb >= H ) scales.push( 1 );
   let cover = Math.max( W / Wb, H / Hb );
   if ( Math.abs( cover - 1 ) > 0.01 ) scales.push( cover );
   let c = Math.min( 1, 160 / Math.max( W, H ) );
   let m = Math.min( 1, c * 6 );
   let aC = baLuma( after, c ), aM = baLuma( after, m );
   let best = null;
   scales.forEach( s =>
   {
      let bC = baLuma( before, s * c );
      let r = baFindOffset( bC, aC, 0, bC.w, 0, bC.h );
      let bM = baLuma( before, s * m );
      let X = Math.round( r.x * m / c ), Y = Math.round( r.y * m / c ), e = Math.ceil( m / c ) + 2;
      let r2 = baFindOffset( bM, aM, X - e, X + e, Y - e, Y + e );
      let res = { scale: s, x: Math.round( r2.x / m ), y: Math.round( r2.y / m ), err: Math.ceil( 1 / m ) + 2, score: r2.score };
      if ( !best || res.score > best.score )
         best = res;
   } );
   return best;
}

// Final close match at full size around a rough position.
function baRefine( before, after, x, y, err )
{
   let W = after.width, H = after.height;
   let P = Math.min( 384, W, H );
   let px = Math.round( ( W - P ) / 2 ), py = Math.round( ( H - P ) / 2 );
   let a = baLuma( after, 1, new Rect( px, py, px + P, py + P ) );
   let bx = Math.max( 0, x + px - err ), by = Math.max( 0, y + py - err );
   let bx1 = Math.min( before.width, x + px + P + err ), by1 = Math.min( before.height, y + py + P + err );
   if ( bx1 - bx < P || by1 - by < P )
      return { x: x, y: y };
   let b = baLuma( before, 1, new Rect( bx, by, bx1, by1 ) );
   let r = baFindOffset( b, a, 0, b.w, 0, b.h );
   return { x: bx + r.x - px, y: by + r.y - py };
}

// A colour (3 channel) copy of an image at the given size. When the shapes
// differ (a cropped finished picture), 'match' is used to find the same part.
function baPrepare( view, W, H, stretch, match )
{
   let w = LC.copyToNewWindow( view, "Liberty_ba_tmp" );
   try
   {
      let v = w.mainView;
      if ( stretch && LC.isLinear( v.image ) )
         LC.autoStretch( v, false );
      let resize = function ( rw, rh )
      {
         let P = new Resample;
         P.mode = Resample.AbsolutePixels;
         P.absoluteMode = Resample.ForceWidthAndHeight;
         P.xSize = rw;
         P.ySize = rh;
         P.noGUIMessages = true;
         P.executeOn( v );
      };
      let ox = 0, oy = 0;
      let Wb = v.image.width, Hb = v.image.height;
      if ( Wb != W || Hb != H )
      {
         let sameShape = Math.abs( Wb / Hb - W / H ) < 0.01 * W / H;
         let loc = ( !sameShape && match ) ? baLocate( v.image, match ) : null;
         if ( !loc || ( sameShape && Wb < W ) )
            resize( W, H );   // same shape: just make it the same size
         else
         {
            if ( loc.scale != 1 )
               resize( Math.max( W, Math.round( Wb * loc.scale ) ), Math.max( H, Math.round( Hb * loc.scale ) ) );
            let bw = v.image.width, bh = v.image.height;
            if ( loc.score > 0.3 )
            {
               let r = baRefine( v.image, match, loc.x, loc.y, loc.err );
               ox = r.x; oy = r.y;
               baPrepare.found = true;
            }
            else
            {
               ox = Math.round( ( bw - W ) / 2 );   // no match: use the middle
               oy = Math.round( ( bh - H ) / 2 );
               baPrepare.found = false;
            }
            ox = Math.max( 0, Math.min( bw - W, ox ) );
            oy = Math.max( 0, Math.min( bh - H, oy ) );
         }
      }
      let src = v.image;
      let out = new Image( W, H, 3, ColorSpace.RGB );
      let rect = new Rect( ox, oy, ox + W, oy + H );
      let buf = new Float32Array( W * H );
      for ( let c = 0; c < 3; ++c )
      {
         src.getSamples( buf, rect, Math.min( c, src.numberOfChannels - 1 ) );
         out.setSamples( buf, new Rect( 0, 0, W, H ), c );
      }
      return out;
   }
   finally
   {
      w.forceClose();
   }
}

function baCopyRect( dst, src, srcRect, dx, dy )
{
   let w = srcRect.width, h = srcRect.height;
   let buf = new Float32Array( w * h );
   for ( let c = 0; c < 3; ++c )
   {
      src.getSamples( buf, srcRect, c );
      dst.setSamples( buf, new Rect( dx, dy, dx + w, dy + h ), c );
   }
}

function baMake( beforeView, afterView, o )
{
   let W = afterView.image.width, H = afterView.image.height;
   let B = baPrepare( afterView, W, H, o.stretchBefore );
   baPrepare.found = null;
   let A = baPrepare( beforeView, W, H, o.stretchBefore, B );
   if ( baPrepare.found === false )
      console.warningln( "Liberty Before/After: the two pictures are different shapes and the matching part " +
                         "of the 'before' picture could not be found, so its middle is used." );
   let layout = o.layout;
   let gapPx = Math.max( 2, Math.round( Math.min( W, H ) * 0.004 ) );
   let RW = W, RH = H;
   if ( layout == 0 ) RW = 2 * W + gapPx;
   if ( layout == 1 ) RH = 2 * H + gapPx;
   let R = new Image( RW, RH, 3, ColorSpace.RGB );
   R.fill( 0 );
   let labelsAt = [];
   if ( layout == 0 )
   {
      baCopyRect( R, A, new Rect( 0, 0, W, H ), 0, 0 );
      baCopyRect( R, B, new Rect( 0, 0, W, H ), W + gapPx, 0 );
      labelsAt = [ [ 0, 0, W ], [ W + gapPx, 0, W ] ];
   }
   else if ( layout == 1 )
   {
      baCopyRect( R, A, new Rect( 0, 0, W, H ), 0, 0 );
      baCopyRect( R, B, new Rect( 0, 0, W, H ), 0, H + gapPx );
      labelsAt = [ [ 0, 0, W ], [ 0, H + gapPx, W ] ];
   }
   else if ( layout == 2 )
   {
      let half = Math.round( W / 2 );
      baCopyRect( R, A, new Rect( 0, 0, half, H ), 0, 0 );
      baCopyRect( R, B, new Rect( half, 0, W, H ), half, 0 );
      labelsAt = [ [ 0, 0, half ], [ half, 0, W - half ] ];
   }
   else
   {
      let half = Math.round( H / 2 );
      baCopyRect( R, A, new Rect( 0, 0, W, half ), 0, 0 );
      baCopyRect( R, B, new Rect( 0, half, W, H ), 0, half );
      labelsAt = [ [ 0, 0, W ], [ 0, half, W ] ];
   }

   // Divider line and labels.
   let bmp = new Bitmap( RW, RH );
   bmp.fill( 0x00000000 );
   let g = new Graphics( bmp );
   try
   {
      g.antialiasing = true;
      g.textAntialiasing = true;
      if ( o.line && layout >= 2 )
      {
         let lw = Math.max( 2, Math.round( Math.min( W, H ) * 0.003 ) );
         g.pen = new Pen( o.colour, lw );
         if ( layout == 2 ) g.drawLine( Math.round( W / 2 ), 0, Math.round( W / 2 ), RH );
         else g.drawLine( 0, Math.round( H / 2 ), RW, Math.round( H / 2 ) );
      }
      if ( o.labels )
      {
         let f = new Font( FontFamily.SansSerif );
         f.pixelSize = Math.max( 12, Math.round( Math.min( W, H ) * 0.045 ) );
         f.bold = true;
         g.font = f;
         let pad = Math.round( f.pixelSize * 0.6 );
         let shadow = Math.max( 1, Math.round( f.pixelSize / 16 ) );
         [ o.beforeText, o.afterText ].forEach( ( t, i ) =>
         {
            if ( !t || !t.trim().length ) return;
            let a = labelsAt[i];
            let x = a[0] + pad;
            if ( layout == 2 && i == 1 ) x = a[0] + a[2] - pad - f.width( t );
            let y = a[1] + pad + f.ascent;
            if ( layout == 3 && i == 1 ) y = RH - pad - f.descent;
            g.pen = new Pen( 0xb0000000 );
            g.drawText( x + shadow, y + shadow, t );
            g.pen = new Pen( o.colour );
            g.drawText( x, y, t );
         } );
      }
   }
   finally
   {
      g.end();
   }
   R.blend( bmp );

   let win = LC.windowFromImage( R, "BeforeAfter" );
   if ( o.saveWeb && o.savePath )
   {
      let edge = BA_SIZES[o.webSize] ? BA_SIZES[o.webSize][1] : 0;
      if ( LC.saveForWeb( win.mainView, o.savePath, edge, 92 ) )
         console.noteln( "Liberty Before/After: saved " + o.savePath );
   }
   return win;
}

class BeforeAfterDialog extends Dialog
{
   constructor()
   {
   super();
   let self = this;
   this.s = LC.loadSettings( BA_TOOL, BA_DEFAULTS );
   this.windowTitle = "Liberty Before and After";

   let head = LC.heading( this, "Before and After",
      "Pick your stack (before) and your finished picture (after). A new picture is made; yours are not changed." );

   let views = LC.openViews();
   this.before = LC.viewCombo( this, views.length > 1 ? views[0].id : null );
   this.after = LC.viewCombo( this, views.length > 1 ? views[views.length - 1].id : null );

   this.layout = new ComboBox( this );
   BA_LAYOUTS.forEach( x => self.layout.addItem( x ) );
   this.layout.currentItem = this.s.layout;

   this.stretch = new CheckBox( this );
   this.stretch.text = "Brighten an unstretched (dark) picture so it can be seen";
   this.stretch.checked = this.s.stretchBefore;

   this.labels = new CheckBox( this );
   this.labels.text = "Labels:";
   this.labels.checked = this.s.labels;
   this.beforeText = new Edit( this );
   this.beforeText.text = this.s.beforeText;
   this.afterText = new Edit( this );
   this.afterText.text = this.s.afterText;

   this.line = new CheckBox( this );
   this.line.text = "Line between them (split layouts)";
   this.line.checked = this.s.line;
   this.colour = LC.colourCombo( this, this.s.colour );

   this.saveWeb = new CheckBox( this );
   this.saveWeb.text = "Also save it for the web:";
   this.saveWeb.checked = this.s.saveWeb;
   this.webSize = new ComboBox( this );
   BA_SIZES.forEach( x => self.webSize.addItem( x[0] ) );
   this.webSize.currentItem = this.s.webSize;
   this.savePath = new Edit( this );
   this.savePath.text = this.s.savePath;
   this.savePath.setScaledMinWidth( 300 );
   let browse = LC.button( this, "Save as...", "", function ()
   {
      let d = new SaveFileDialog;
      d.caption = "Save the before-and-after picture";
      d.filters = [ [ "JPEG", "*.jpg" ], [ "PNG", "*.png" ] ];
      d.initialPath = ( self.savePath.text.length ? self.savePath.text : File.homeDirectory + "/before_after.jpg" );
      if ( d.execute() ) { self.savePath.text = d.fileName; self.saveWeb.checked = true; }
   } );

   let make = LC.button( this, "Make it", "", function () { self.run(); } );
   make.defaultButton = true;
   let close = LC.button( this, "Close", "", function () { self.collect(); LC.saveSettings( BA_TOOL, self.s ); self.ok(); } );

   let L = 90;
   this.sizer = new VerticalSizer;
   this.sizer.margin = 10;
   this.sizer.spacing = 8;
   this.sizer.add( head );
   this.sizer.add( LC.row( [ LC.label( this, "Before:", L ), this.before, null ] ) );
   this.sizer.add( LC.row( [ LC.label( this, "After:", L ), this.after, null ] ) );
   this.sizer.add( LC.row( [ LC.label( this, "Layout:", L ), this.layout, null ] ) );
   this.sizer.add( LC.row( [ L + 6, this.stretch ] ) );
   this.sizer.add( LC.row( [ L + 6, this.labels, this.beforeText, this.afterText ] ) );
   this.sizer.add( LC.row( [ L + 6, this.line, 12, LC.label( this, "Colour:" ), this.colour, null ] ) );
   this.sizer.add( LC.row( [ this.saveWeb, this.webSize, null ] ) );
   this.sizer.add( LC.row( [ LC.label( this, "File:", L ), this.savePath, browse ] ) );
   this.sizer.add( LC.row( [ null, make, close ] ) );
   this.adjustToContents();
   }

   collect()
   {
      this.s.layout = this.layout.currentItem;
      this.s.stretchBefore = this.stretch.checked;
      this.s.labels = this.labels.checked;
      this.s.beforeText = this.beforeText.text;
      this.s.afterText = this.afterText.text;
      this.s.line = this.line.checked;
      this.s.colour = this.colour.colour();
      this.s.saveWeb = this.saveWeb.checked;
      this.s.webSize = this.webSize.currentItem;
      this.s.savePath = this.savePath.text.trim();
   }

   run()
   {
      this.collect();
      LC.saveSettings( BA_TOOL, this.s );
      let a = this.before.selectedView(), b = this.after.selectedView();
      if ( !a || !b )
         return LC.message( "Open both pictures first.", "Before and After", true );
      if ( a.id == b.id && !LC.ask( "Before and After are the same picture. Carry on anyway?", "Before and After" ) )
         return;
      this.cursor = new Cursor( StdCursor.Wait );
      let w;
      try { w = baMake( a, b, this.s ); }
      finally { this.cursor = new Cursor( StdCursor.Arrow ); }
      if ( w ) { w.show(); w.zoomToFit(); }
   }
}

function main()
{
   LC.hideConsole();
   if ( LC.openViews().length == 0 )
      return LC.message( "Open your two pictures first (your stack and your finished image).", "Before and After", true );
   new BeforeAfterDialog().execute();
}

if ( typeof LIBERTY_TEST === "undefined" )
   main();
