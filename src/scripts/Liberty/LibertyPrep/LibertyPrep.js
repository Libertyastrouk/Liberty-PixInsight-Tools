// ----------------------------------------------------------------------------
// Liberty Prep - one click to tidy a fresh stack (smart telescope or any camera)
// Free and open source (MIT). https://github.com/Libertyastrouk/Liberty-PixInsight-Tools
// ----------------------------------------------------------------------------

#feature-id    LibertyPrep : Liberty > Liberty Prep
#feature-icon  LibertyPrep.svg
#feature-info  One click to tidy a fresh stack from a smart telescope or any camera: \
               crops the black edges, removes the gradient, balances the colour, \
               takes out the green tint and gives a good starting stretch.

#engine v8

#include "../LibertyCommon/LibertyCommon.jsh"

"use strict";

var SP_TOOL = "Prep";
var SP_STRENGTH = [ [ "Gentle", 0.15 ], [ "Normal", 0.22 ], [ "Bright", 0.30 ] ];
var SP_DEFAULTS = { copy: true, crop: true, gradient: true, colour: true, green: true, greenAmount: 70,
                    stretch: true, strength: 1 };

// Finds the area without black (empty) edges. Returns a Rect, or null if nothing to crop.
function spFindCrop( image )
{
   let W = image.width, H = image.height;
   let buf = new Float32Array( W * H );
   let n = Math.min( 3, image.numberOfChannels );
   // A pixel is empty when every channel is (almost) zero.
   let empty = new Uint8Array( W * H );
   empty.fill( 1 );
   for ( let c = 0; c < n; ++c )
   {
      image.getSamples( buf, new Rect( 0, 0, W, H ), c );
      for ( let i = 0; i < buf.length; ++i )
         if ( buf[i] > 1.0e-5 )
            empty[i] = 0;
   }
   let l = 0, t = 0, r = W, b = H;
   let step = Math.max( 1, Math.floor( Math.max( W, H ) / 1500 ) );
   let rowFrac = ( y, x0, x1 ) => { let e = 0, k = 0; for ( let x = x0; x < x1; x += step, ++k ) e += empty[y * W + x]; return k ? e / k : 0; };
   let colFrac = ( x, y0, y1 ) => { let e = 0, k = 0; for ( let y = y0; y < y1; y += step, ++k ) e += empty[y * W + x]; return k ? e / k : 0; };
   for ( let guard = 0; guard < W + H; ++guard )
   {
      if ( r - l < W * 0.4 || b - t < H * 0.4 )
         break;
      let f = [ colFrac( l, t, b ), rowFrac( t, l, r ), colFrac( r - 1, t, b ), rowFrac( b - 1, l, r ) ];
      let worst = 0;
      for ( let i = 1; i < 4; ++i ) if ( f[i] > f[worst] ) worst = i;
      if ( f[worst] <= 0.002 )
         break;
      if ( worst == 0 ) ++l; else if ( worst == 1 ) ++t; else if ( worst == 2 ) --r; else --b;
   }
   // A few pixels more, to lose the soft stacking edge.
   let extra = Math.round( Math.min( W, H ) * 0.004 );
   if ( l > 0 ) l += extra;
   if ( t > 0 ) t += extra;
   if ( r < W ) r -= extra;
   if ( b < H ) b -= extra;
   if ( l == 0 && t == 0 && r == W && b == H )
      return null;
   return new Rect( l, t, r, b );
}

function spCrop( view, rect )
{
   let P = new Crop;
   P.mode = Crop.AbsolutePixels;
   P.leftMargin = -rect.x0;
   P.topMargin = -rect.y0;
   P.rightMargin = -( view.image.width - rect.x1 );
   P.bottomMargin = -( view.image.height - rect.y1 );
   P.noGUIMessages = true;
   return P.executeOn( view );
}

function spGradient( view )
{
   let P = new AutomaticBackgroundExtractor;
   P.polyDegree = 2;
   P.boxSize = 5;
   P.boxSeparation = 5;
   P.abeDownsample = 2;
   P.targetCorrection = ( typeof AutomaticBackgroundExtractor.Correction_Subtract !== "undefined" )
                        ? AutomaticBackgroundExtractor.Correction_Subtract : 1;
   P.normalize = true;
   P.discardModel = true;
   P.replaceTarget = true;
   P.correctedImageId = "";
   return P.executeOn( view );
}

function spColour( view )
{
   let P = new BackgroundNeutralization;
   P.backgroundLow = 0.0;
   // An unstretched stack has its background far below 0.1; a stretched
   // picture (e.g. a smart telescope's JPEG) has it much higher.
   P.backgroundHigh = LC.isLinear( view.image ) ? 0.1 : Math.min( 0.6, view.image.median() * 1.5 + 0.02 );
   P.mode = BackgroundNeutralization.RescaleAsNeeded;
   P.targetBackground = 0.001;
   return P.executeOn( view );
}

function spGreen( view, amount )
{
   let P = new SCNR;
   P.amount = amount;
   P.protectionMethod = SCNR.AverageNeutral;
   P.colorToRemove = SCNR.Green;
   P.preserveLightness = true;
   return P.executeOn( view );
}

// Runs the chosen steps. Returns { view, log: [...] }.
function spRun( view, o )
{
   let log = [];
   let target = view;
   if ( o.copy )
   {
      let w = LC.copyToNewWindow( view, view.id + "_prep" );
      target = w.mainView;
      log.push( "Working on a copy: " + target.id );
   }
   spRun.target = target;   // so a failed run can still show the copy
   let colour = target.image.numberOfChannels >= 3;
   let linear = LC.isLinear( target.image );
   if ( o.crop )
   {
      let r = spFindCrop( target.image );
      if ( r )
      {
         spCrop( target, r );
         log.push( "Cropped the black edges: now " + target.image.width + " x " + target.image.height );
      }
      else
         log.push( "No black edges found." );
   }
   if ( o.gradient )
   {
      if ( linear ) { spGradient( target ); log.push( "Removed the gradient (AutomaticBackgroundExtractor)." ); }
      else log.push( "Skipped gradient removal: the picture is already stretched." );
   }
   if ( o.colour && colour )
   {
      spColour( target );
      log.push( "Balanced the background colour (BackgroundNeutralization)." );
   }
   if ( o.green && colour )
   {
      spGreen( target, o.greenAmount / 100 );
      log.push( "Took out the green tint (SCNR " + o.greenAmount + "%)." );
   }
   if ( o.stretch )
   {
      if ( LC.isLinear( target.image ) )
      {
         let tb = SP_STRENGTH[o.strength] ? SP_STRENGTH[o.strength][1] : 0.22;
         LC.autoStretch( target, true, tb );
         log.push( "Stretched (" + ( SP_STRENGTH[o.strength] || SP_STRENGTH[1] )[0].toLowerCase() + ")." );
      }
      else
         log.push( "Skipped the stretch: the picture is already stretched." );
   }
   return { view: target, log: log };
}

class PrepDialog extends Dialog
{
   constructor()
   {
   super();
   let self = this;
   this.s = LC.loadSettings( SP_TOOL, SP_DEFAULTS );
   this.windowTitle = "Liberty Prep";

   let head = LC.heading( this, "Prep",
      "Tidies a fresh stack from a smart telescope or any camera. Every step can be undone with Undo." );

   this.viewList = LC.viewCombo( this );

   let cb = ( text, key, tip ) =>
   {
      let c = new CheckBox( self );
      c.text = text;
      c.checked = self.s[key];
      if ( tip ) c.toolTip = tip;
      return c;
   };
   this.copy = cb( "Work on a copy (your original stays as it is)", "copy" );
   this.crop = cb( "Crop the black edges", "crop", "Cuts off the empty black borders and corners left by stacking." );
   this.gradient = cb( "Remove the gradient (light pollution / moon glow)", "gradient", "Uses AutomaticBackgroundExtractor. Only on an unstretched stack." );
   this.colour = cb( "Balance the colour of the background", "colour", "Uses BackgroundNeutralization." );
   this.green = cb( "Take out the green tint:", "green", "Uses SCNR. Colour cameras often leave the picture a bit green." );
   this.greenAmount = new SpinBox( this );
   this.greenAmount.minValue = 10;
   this.greenAmount.maxValue = 100;
   this.greenAmount.value = this.s.greenAmount;
   this.greenAmount.suffix = " %";
   this.stretch = cb( "Give it a good starting stretch:", "stretch", "Makes the picture bright and visible, ready for curves and colour work." );
   this.strength = new ComboBox( this );
   SP_STRENGTH.forEach( x => self.strength.addItem( x[0] ) );
   this.strength.currentItem = this.s.strength;

   this.logBox = new TextBox( this );
   this.logBox.readOnly = true;
   this.logBox.setScaledMinSize( 460, 110 );

   let go = LC.button( this, "Tidy it", "", function () { self.run(); } );
   go.defaultButton = true;
   let close = LC.button( this, "Close", "", function () { self.collect(); LC.saveSettings( SP_TOOL, self.s ); self.ok(); } );

   this.sizer = new VerticalSizer;
   this.sizer.margin = 10;
   this.sizer.spacing = 7;
   this.sizer.add( head );
   this.sizer.add( LC.row( [ LC.label( this, "Stack:" ), this.viewList, null ] ) );
   this.sizer.add( this.copy );
   this.sizer.add( this.crop );
   this.sizer.add( this.gradient );
   this.sizer.add( this.colour );
   this.sizer.add( LC.row( [ this.green, this.greenAmount, null ] ) );
   this.sizer.add( LC.row( [ this.stretch, this.strength, null ] ) );
   this.sizer.add( this.logBox );
   this.sizer.add( LC.row( [ null, go, close ] ) );
   this.adjustToContents();
   }

   collect()
   {
      [ "copy", "crop", "gradient", "colour", "green", "stretch" ].forEach( k => this.s[k] = this[k].checked );
      this.s.greenAmount = this.greenAmount.value;
      this.s.strength = this.strength.currentItem;
   }

   run()
   {
      this.collect();
      LC.saveSettings( SP_TOOL, this.s );
      let v = this.viewList.selectedView();
      if ( !v )
         return LC.message( "Open your stack first.", "Liberty Prep", true );
      this.cursor = new Cursor( StdCursor.Wait );
      let r;
      try { r = spRun( v, this.s ); }
      catch ( e )
      {
         this.logBox.text = "Something went wrong: " + e;
         if ( spRun.target && spRun.target.window && !spRun.target.window.visible )
            spRun.target.window.show();   // the copy, as far as it got
         return;
      }
      finally { this.cursor = new Cursor( StdCursor.Arrow ); }
      this.logBox.text = r.log.join( "\n" ) + "\n\nDone.";
      r.view.window.show();
      r.view.window.zoomToFit();
   }
}

function main()
{
   LC.hideConsole();
   if ( LC.openViews().length == 0 )
      return LC.message( "Open your stack first, then run Liberty Prep again.", "Liberty Prep", true );
   new PrepDialog().execute();
}

if ( typeof LIBERTY_TEST === "undefined" )
   main();
