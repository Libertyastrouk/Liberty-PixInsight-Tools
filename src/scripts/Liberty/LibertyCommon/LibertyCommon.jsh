// ----------------------------------------------------------------------------
// Liberty Tools - shared code for the Liberty scripts
// Free and open source (MIT). https://github.com/Libertyastrouk/Liberty-PixInsight-Tools
// ----------------------------------------------------------------------------

#ifndef __LIBERTY_COMMON_JSH
#define __LIBERTY_COMMON_JSH

var LC = {};

LC.VERSION = "1.4.0";
LC.WEBSITE = "https://github.com/Libertyastrouk/Liberty-PixInsight-Tools";
LC.BLUE = 0xff2f7dff;
LC.RED = 0xffe8283a;

// ---------------------------------------------------------------- files ----

LC.isWindows = function ()
{
   return File.homeDirectory.indexOf( ":" ) == 1;
};

LC.dataDir = function ()
{
   let dir = LC.isWindows() ? File.homeDirectory + "/AppData/Local/LibertyTools"
                            : File.homeDirectory + "/.LibertyTools";
   if ( !File.directoryExists( dir ) )
      File.createDirectory( dir, true );
   return dir;
};

LC.writeText = function ( path, text )
{
   let f = new File;
   f.createForWriting( path );
   f.outText( text );
   f.close();
};

LC.loadSettings = function ( tool, defaults )
{
   let s = JSON.parse( JSON.stringify( defaults || {} ) );
   try
   {
      let path = LC.dataDir() + "/" + tool + ".json";
      if ( File.exists( path ) )
      {
         let saved = JSON.parse( File.readTextFile( path ) );
         for ( let k in saved )
            s[k] = saved[k];
      }
   }
   catch ( e ) {}
   return s;
};

LC.saveSettings = function ( tool, s )
{
   try { LC.writeText( LC.dataDir() + "/" + tool + ".json", JSON.stringify( s, null, 2 ) ); } catch ( e ) {}
};

// ------------------------------------------------------------- windows ----

LC.openViews = function ()
{
   let list = [];
   let ws = ImageWindow.windows;
   for ( let i = 0; i < ws.length; ++i )
      if ( !ws[i].isNull )
         list.push( ws[i].mainView );
   return list;
};

LC.activeView = function ()
{
   let w = ImageWindow.activeWindow;
   return ( w && !w.isNull ) ? w.mainView : null;
};

LC.uniqueId = function ( base )
{
   let id = base.replace( /[^A-Za-z0-9_]/g, "_" );
   if ( !/^[A-Za-z_]/.test( id ) )
      id = "_" + id;
   let n = 1, out = id;
   for ( ;; )
   {
      let v = View.viewById( out );
      if ( !v || v.isNull )
         break;
      out = id + "_" + ( ++n );
   }
   return out;
};

// A new window holding a copy of the image (keeps the original untouched).
LC.copyToNewWindow = function ( view, newId )
{
   let img = view.image;
   let w = new ImageWindow( img.width, img.height, img.numberOfChannels, 32, true,
                            img.colorSpace != ColorSpace.Gray, LC.uniqueId( newId ) );
   w.mainView.beginProcess( UndoFlag.NoSwapFile );
   w.mainView.image.assign( img );
   w.mainView.endProcess();
   try { w.keywords = view.window.keywords; } catch ( e ) {}
   return w;
};

// A window holding the given Image.
LC.windowFromImage = function ( img, id )
{
   let w = new ImageWindow( img.width, img.height, img.numberOfChannels, 32, true,
                            img.numberOfChannels >= 3, LC.uniqueId( id ) );
   w.mainView.beginProcess( UndoFlag.NoSwapFile );
   w.mainView.image.assign( img );
   w.mainView.endProcess();
   return w;
};

// Resize a window so its long edge is at most maxEdge pixels.
LC.limitSize = function ( window, maxEdge )
{
   let img = window.mainView.image;
   let edge = Math.max( img.width, img.height );
   if ( !( maxEdge > 0 ) || edge <= maxEdge )
      return;
   let k = maxEdge / edge;
   let P = new Resample;
   P.mode = Resample.AbsolutePixels;
   P.absoluteMode = Resample.ForceWidthAndHeight;
   P.xSize = Math.round( img.width * k );
   P.ySize = Math.round( img.height * k );
   P.noGUIMessages = true;
   P.executeOn( window.mainView );
};

// Save a finished picture for the web (JPEG or PNG). Works on a copy.
LC.saveForWeb = function ( view, path, maxEdge, quality )
{
   let w = LC.copyToNewWindow( view, "Liberty_save" );
   try
   {
      LC.limitSize( w, maxEdge );
      w.setSampleFormat( 8, false );
      let hints = /\.jpe?g$/i.test( path ) ? "quality " + ( quality || 92 ) : "";
      return w.saveAs( path, false, false, false, false, hints );
   }
   finally
   {
      w.forceClose();
   }
};

// --------------------------------------------------------------- stretch ----

LC.mtf = function ( m, x )
{
   if ( x <= 0 ) return 0;
   if ( x >= 1 ) return 1;
   if ( x == m ) return 0.5;
   return ( m - 1 ) * x / ( ( 2 * m - 1 ) * x - m );
};

// A picture is "linear" (straight from the stack) when it is mostly black.
LC.isLinear = function ( image )
{
   return image.median() < 0.08;
};

// The same numbers as PixInsight's automatic screen stretch, made permanent.
LC.autoStretchH = function ( image, linked, targetBackground )
{
   let tb = targetBackground || 0.25;
   let H = [ [0, 0.5, 1, 0, 1], [0, 0.5, 1, 0, 1], [0, 0.5, 1, 0, 1], [0, 0.5, 1, 0, 1], [0, 0.5, 1, 0, 1] ];
   let n = image.numberOfChannels >= 3 ? 3 : 1;
   let c0s = [], ms = [];
   for ( let c = 0; c < n; ++c )
   {
      image.selectedChannel = c;
      let med = image.median();
      let mad = image.MAD() * 1.4826;
      let c0 = ( mad > 0 ) ? Math.max( 0, Math.min( 1, med - 2.8 * mad ) ) : 0;
      c0s.push( c0 );
      ms.push( med );
   }
   image.resetSelections();
   if ( linked || n == 1 )
   {
      let c0 = c0s.reduce( ( a, b ) => a + b, 0 ) / c0s.length;
      let med = ms.reduce( ( a, b ) => a + b, 0 ) / ms.length;
      H[3] = [ c0, LC.mtf( tb, med - c0 ), 1, 0, 1 ];
   }
   else
      for ( let c = 0; c < 3; ++c )
         H[c] = [ c0s[c], LC.mtf( tb, ms[c] - c0s[c] ), 1, 0, 1 ];
   return H;
};

LC.autoStretch = function ( view, linked, targetBackground )
{
   let P = new HistogramTransformation;
   P.H = LC.autoStretchH( view.image, linked, targetBackground );
   return P.executeOn( view );
};

// Stretch an Image in memory (no window needed).
LC.autoStretchImage = function ( image, linked )
{
   let w = LC.windowFromImage( image, "Liberty_tmp" );
   try
   {
      LC.autoStretch( w.mainView, linked );
      let out = new Image;
      out.assign( w.mainView.image );
      return out;
   }
   finally
   {
      w.forceClose();
   }
};

// -------------------------------------------------------------- headers ----

LC.keywordMap = function ( keywords )
{
   let m = {};
   if ( !keywords )
      return m;
   for ( let i = 0; i < keywords.length; ++i )
   {
      let k = keywords[i];
      let name = k.name.trim().toUpperCase();
      if ( name == "" || name == "COMMENT" || name == "HISTORY" || name in m )
         continue;
      let v = k.strippedValue.trim();
      m[name] = v;
   }
   return m;
};

LC.readFileKeywords = function ( path )
{
   let ext = File.extractExtension( path ).toLowerCase();
   let F = new FileFormat( ext, true, false );
   if ( F.isNull )
      return null;
   let f = new FileFormatInstance( F );
   try
   {
      let d = f.open( path, "verbosity 0" );
      if ( !d || d.length < 1 )
         return null;
      let kw = F.canStoreKeywords ? f.keywords : [];
      return LC.keywordMap( kw );
   }
   catch ( e )
   {
      return null;
   }
   finally
   {
      try { f.close(); } catch ( e ) {}
   }
};

LC.num = function ( m, names )
{
   for ( let i = 0; i < names.length; ++i )
      if ( names[i] in m )
      {
         let x = parseFloat( m[names[i]] );
         if ( isFinite( x ) )
            return x;
      }
   return null;
};

LC.str = function ( m, names )
{
   for ( let i = 0; i < names.length; ++i )
      if ( names[i] in m && String( m[names[i]] ).trim() != "" )
         return String( m[names[i]] ).trim();
   return null;
};

// Some capture programs cut long names short, leaving an unfinished bracket,
// e.g. "ASI Camera (1) (ASCO". Drop the unfinished part.
LC.tidyName = function ( name )
{
   if ( !name )
      return name;
   let t = String( name ).trim();
   let open = t.lastIndexOf( "(" );
   if ( open > 0 && t.indexOf( ")", open ) < 0 )
      t = t.substring( 0, open ).trim();
   return t.length ? t : null;
};

LC.formatDuration = function ( seconds )
{
   let s = Math.round( seconds );
   let h = Math.floor( s / 3600 );
   let m = Math.round( ( s - h * 3600 ) / 60 );
   if ( m == 60 ) { ++h; m = 0; }
   if ( h > 0 )
      return h + "h " + ( m < 10 ? "0" : "" ) + m + "m";
   if ( s >= 60 )
      return m + "m";
   return s + "s";
};

LC.MONTHS = [ "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec" ];

// The night a frame belongs to (an evening date), from a FITS date string.
LC.nightOf = function ( m )
{
   let local = LC.str( m, [ "DATE-LOC" ] );
   let utc = LC.str( m, [ "DATE-OBS", "DATE_OBS" ] );
   let s = local || utc;
   if ( !s )
      return null;
   let t = Date.parse( s.replace( " ", "T" ) + ( /Z|[+-]\d\d:?\d\d$/.test( s ) ? "" : "Z" ) );
   if ( !isFinite( t ) )
      return null;
   // Frames taken after midnight count as the evening before.
   let d = new Date( t - 12 * 3600 * 1000 );
   return d.getUTCFullYear() + "-" + ( "0" + ( d.getUTCMonth() + 1 ) ).slice( -2 ) + "-" + ( "0" + d.getUTCDate() ).slice( -2 );
};

LC.jdToNight = function ( jd )
{
   let t = ( jd - 2440587.5 ) * 86400000 - 12 * 3600 * 1000;
   let d = new Date( t );
   return d.getUTCFullYear() + "-" + ( "0" + ( d.getUTCMonth() + 1 ) ).slice( -2 ) + "-" + ( "0" + d.getUTCDate() ).slice( -2 );
};

LC.prettyDate = function ( night )
{
   let p = night.split( "-" );
   return parseInt( p[2], 10 ) + " " + LC.MONTHS[parseInt( p[1], 10 ) - 1] + " " + p[0];
};

LC.cleanFilter = function ( f )
{
   if ( !f )
      return "No filter";
   let s = f.trim();
   let map = { L: "Lum", LUM: "Lum", LUMINANCE: "Lum", R: "Red", G: "Green", B: "Blue",
               HA: "Ha", "H-ALPHA": "Ha", OIII: "OIII", O3: "OIII", SII: "SII", S2: "SII" };
   let u = s.toUpperCase();
   return map[u] || s;
};

// Works out the session from the headers of one or more images.
// entries: [ { name: "file or view", kw: keywordMap } ]
LC.sessionInfo = function ( entries )
{
   let lights = entries.filter( e =>
   {
      let t = ( LC.str( e.kw, [ "IMAGETYP", "FRAMETYP", "FRAME" ] ) || "light" ).toLowerCase();
      return !/dark|flat|bias|offset/.test( t );
   } );
   let isStack = e => ( LC.num( e.kw, [ "STACKCNT", "NCOMBINE" ] ) || 1 ) > 1 ||
                      /master|stack|integrat/i.test( LC.str( e.kw, [ "IMAGETYP" ] ) || "" );
   let subs = lights.filter( e => !isStack( e ) );
   // If single frames are there, count those; stacks would count the same light twice.
   let used = subs.length > 0 ? subs : lights;
   if ( subs.length == 0 && used.length > 1 )
   {
      // The same stack is often saved in several folders: count it once.
      let seen = {};
      used = used.filter( e =>
      {
         let m = e.kw;
         let key = [ LC.cleanFilter( LC.str( m, [ "FILTER", "FILTER1" ] ) ), LC.num( m, [ "STACKCNT", "NCOMBINE" ] ),
                     LC.num( m, [ "EXPTIME", "EXPOSURE", "EXP_TIME" ] ), LC.num( m, [ "LIVETIME" ] ),
                     LC.str( m, [ "DATE-OBS" ] ), LC.str( m, [ "OBJECT", "OBJNAME" ] ) ].join( "|" );
         if ( seen[key] ) return false;
         seen[key] = true;
         return true;
      } );
      // A combined picture (LRGB, SHO...) is made from the single-filter stacks:
      // when those are here too, the combined one would count them twice.
      let single = f => [ "Lum", "Red", "Green", "Blue", "Ha", "OIII", "SII", "No filter" ].indexOf( f ) >= 0;
      let filt = e => LC.cleanFilter( LC.str( e.kw, [ "FILTER", "FILTER1" ] ) );
      if ( used.some( e => single( filt( e ) ) ) )
      {
         let kept = used.filter( e => single( filt( e ) ) || !/^(L?RGB|[SHO]{2,3}|HOO|HaRGB|L?RGB.*|S?HO.*)$|[-+\/]/i.test( filt( e ) ) );
         if ( kept.length )
            used = kept;
      }
   }

   let info = { targets: [], filters: {}, filterOrder: [], nights: [], totalSeconds: 0, totalFrames: 0,
                telescopes: [], cameras: [], focal: null, ratio: null, pixel: null, gain: null, temp: null,
                observer: null, files: used.length, stacks: subs.length == 0 };
   let addOnce = ( list, v ) => { if ( v && list.indexOf( v ) < 0 ) list.push( v ); };
   let nights = {};
   used.forEach( e =>
   {
      let m = e.kw;
      let frames = Math.round( LC.num( m, [ "STACKCNT", "NCOMBINE" ] ) || 1 );
      let exp = LC.num( m, [ "EXPTIME", "EXPOSURE", "EXP_TIME" ] ) || 0;
      let total = ( frames > 1 && LC.num( m, [ "LIVETIME" ] ) ) || frames * exp;
      let filter = LC.cleanFilter( LC.str( m, [ "FILTER", "FILTER1" ] ) );
      if ( !( filter in info.filters ) )
      {
         info.filters[filter] = { frames: 0, seconds: 0, exposures: [] };
         info.filterOrder.push( filter );
      }
      let F = info.filters[filter];
      F.frames += frames;
      F.seconds += total;
      if ( exp > 0 )
         addOnce( F.exposures, exp );
      info.totalFrames += frames;
      info.totalSeconds += total;
      addOnce( info.targets, LC.str( m, [ "OBJECT", "OBJNAME" ] ) );
      addOnce( info.telescopes, LC.tidyName( LC.str( m, [ "TELESCOP" ] ) ) );
      addOnce( info.cameras, LC.tidyName( LC.str( m, [ "INSTRUME", "CAMERA" ] ) ) );
      if ( info.focal == null ) info.focal = LC.num( m, [ "FOCALLEN", "FOCAL" ] );
      if ( info.ratio == null ) info.ratio = LC.num( m, [ "FOCRATIO" ] );
      if ( info.pixel == null ) info.pixel = LC.num( m, [ "XPIXSZ", "PIXSIZE1", "PIXSIZE" ] );
      if ( info.gain == null ) info.gain = LC.num( m, [ "GAIN", "EGAIN" ] );
      if ( info.temp == null ) info.temp = LC.num( m, [ "CCD-TEMP", "CCD_TEMP", "SENSOR-TEMP" ] );
      if ( info.observer == null ) info.observer = LC.str( m, [ "OBSERVER" ] );
      let n = LC.nightOf( m );
      if ( n ) nights[n] = 1;
      let js = LC.num( m, [ "EXPSTART" ] ), je = LC.num( m, [ "EXPEND" ] );
      if ( js && je && je > js && je - js < 400 )
      {
         // A stack that spans several nights: we only know the first and last.
         nights[LC.jdToNight( js )] = 1;
         nights[LC.jdToNight( je )] = 1;
      }
   } );
   info.nights = Object.keys( nights ).sort();
   // Usual order: L, R, G, B, then narrowband, then anything else.
   let rank = f => { let i = [ "Lum", "Red", "Green", "Blue", "Ha", "OIII", "SII" ].indexOf( f ); return i < 0 ? 50 : i; };
   info.filterOrder.sort( ( a, b ) => rank( a ) - rank( b ) );
   if ( info.ratio == null && info.focal )
   {
      let ap = LC.num( used.length ? used[0].kw : {}, [ "APTDIA", "APERTURE" ] );
      if ( ap ) info.ratio = info.focal / ap;
   }
   if ( info.focal && info.pixel )
   {
      let bin = LC.num( used.length ? used[0].kw : {}, [ "XBINNING" ] ) || 1;
      info.scale = 206.265 * info.pixel * bin / info.focal;
   }
   return info;
};

LC.dateRange = function ( nights )
{
   if ( nights.length == 0 )
      return "";
   if ( nights.length == 1 )
      return LC.prettyDate( nights[0] );
   let a = nights[0].split( "-" ), b = nights[nights.length - 1].split( "-" );
   if ( a[0] == b[0] && a[1] == b[1] )
      return parseInt( a[2], 10 ) + "-" + LC.prettyDate( nights[nights.length - 1] );
   return LC.prettyDate( nights[0] ) + " to " + LC.prettyDate( nights[nights.length - 1] );
};

LC.exposureText = function ( F )
{
   if ( F.exposures.length == 1 )
      return F.frames + " x " + LC.formatExposure( F.exposures[0] );
   return F.frames + " frames";
};

LC.formatExposure = function ( s )
{
   return ( Math.round( s * 100 ) / 100 ) + "s";
};

// Full report, ready to paste into a post.
LC.sessionText = function ( info, extra )
{
   let L = [];
   if ( info.targets.length ) L.push( info.targets.join( " / " ) );
   L.push( "" );
   L.push( "Total integration: " + LC.formatDuration( info.totalSeconds ) +
           ( info.totalFrames > 0 ? " (" + info.totalFrames + " frames)" : "" ) );
   info.filterOrder.forEach( f =>
   {
      let F = info.filters[f];
      L.push( "  " + f + ": " + LC.exposureText( F ) + " = " + LC.formatDuration( F.seconds ) );
   } );
   if ( info.nights.length )
      L.push( "Dates: " + LC.dateRange( info.nights ) +
              ( info.nights.length > 1 ? " (" + info.nights.length + " nights)" : "" ) );
   L.push( "" );
   if ( info.telescopes.length )
   {
      let t = "Telescope: " + info.telescopes.join( ", " );
      let bits = [];
      if ( info.focal ) bits.push( Math.round( info.focal ) + " mm" );
      if ( info.ratio ) bits.push( "f/" + ( Math.round( info.ratio * 10 ) / 10 ) );
      if ( bits.length ) t += " (" + bits.join( ", " ) + ")";
      L.push( t );
   }
   else if ( info.focal )
      L.push( "Focal length: " + Math.round( info.focal ) + " mm" );
   if ( info.cameras.length )
   {
      let c = "Camera: " + info.cameras.join( ", " );
      let bits = [];
      if ( info.gain != null ) bits.push( "gain " + info.gain );
      if ( info.temp != null ) bits.push( Math.round( info.temp ) + "°C" );
      if ( bits.length ) c += ", " + bits.join( ", " );
      L.push( c );
   }
   if ( info.scale )
      L.push( "Image scale: " + info.scale.toFixed( 2 ) + "\"/pixel" );
   if ( extra )
   {
      L.push( "" );
      L.push( extra );
   }
   return L.join( "\n" ).replace( /\n{3,}/g, "\n\n" ).trim();
};

// One short line for the Signature panel.
// Filters written the way astronomers do: LRGB, SHO, HOO, "LRGB + Ha".
LC.filterCode = function ( filters )
{
   let bb = { Lum: "L", Red: "R", Green: "G", Blue: "B" };
   let rgb = filters.filter( f => f in bb ).map( f => bb[f] ).join( "" );
   let nb = filters.filter( f => [ "Ha", "OIII", "SII" ].indexOf( f ) >= 0 );
   let has = f => nb.indexOf( f ) >= 0;
   let nbCode = nb.length == 3 ? "SHO" : ( has( "Ha" ) && has( "OIII" ) ) ? "HOO" : nb.join( "/" );
   let other = filters.filter( f => !( f in bb ) && nb.indexOf( f ) < 0 );
   return [ rgb, nbCode ].concat( other ).filter( x => x && x.length ).join( " + " );
};

LC.sessionLine = function ( info )
{
   let parts = [];
   if ( info.targets.length ) parts.push( info.targets[0] );
   if ( info.totalSeconds > 0 )
   {
      let f = info.filterOrder.filter( x => x != "No filter" );
      parts.push( LC.formatDuration( info.totalSeconds ) + ( f.length ? " " + LC.filterCode( f ) : "" ) );
   }
   if ( info.telescopes.length ) parts.push( info.telescopes[0] );
   if ( info.cameras.length ) parts.push( info.cameras[0] );
   if ( info.nights.length )
   {
      let p = info.nights[info.nights.length - 1].split( "-" );
      parts.push( LC.MONTHS[parseInt( p[1], 10 ) - 1] + " " + p[0] );
   }
   return parts.join( "  •  " );
};

// ----------------------------------------------------------- dialog bits ----

// PixInsight opens its text console when a script starts; it covers the
// pictures, so the Liberty tools put it away again.
LC.hideConsole = function ()
{
   try { console.hide(); } catch ( e ) {}
};

LC.heading = function ( parent, title, subtitle )
{
   let l = new Label( parent );
   l.useRichText = true;
   l.text = "<span style='font-size:14pt; font-weight:bold; color:#2f7dff'>LIBERTY</span>" +
            "<span style='font-size:14pt; font-weight:bold; color:#e8283a'> ★</span>" +
            "<span style='font-size:14pt;'> " + title + "</span>" +
            ( subtitle ? "<br><span style='font-size:10pt'>" + subtitle + "</span>" : "" );
   l.wordWrapping = true;
   return l;
};

LC.label = function ( parent, text, width )
{
   let l = new Label( parent );
   l.text = text;
   l.textAlignment = TextAlignment.Right | TextAlignment.VertCenter;
   if ( width )
      l.setScaledMinWidth( width );
   return l;
};

LC.row = function ( items, spacing )
{
   let s = new HorizontalSizer;
   s.spacing = spacing || 6;
   items.forEach( x =>
   {
      if ( x === null ) s.addStretch();
      else if ( typeof x == "number" ) s.addSpacing( x );
      else s.add( x );
   } );
   return s;
};

LC.button = function ( parent, text, tip, fn )
{
   let b = new PushButton( parent );
   b.text = text;
   if ( tip ) b.toolTip = tip;
   b.onClick = fn;
   return b;
};

LC.viewCombo = function ( parent, selectId )
{
   let c = new ComboBox( parent );
   c.views = LC.openViews();
   let active = LC.activeView();
   let pick = 0;
   c.views.forEach( ( v, i ) =>
   {
      c.addItem( v.id );
      if ( ( selectId && v.id == selectId ) || ( !selectId && active && v.id == active.id ) )
         pick = i;
   } );
   if ( c.views.length )
      c.currentItem = pick;
   c.selectedView = function () { return this.views.length ? this.views[this.currentItem] : null; };
   c.setScaledMinWidth( 260 );
   return c;
};

LC.message = function ( text, title, warn )
{
   new MessageBox( text, title || "Liberty Tools", warn ? StdIcon.Warning : StdIcon.Information, StdButton.Ok ).execute();
};

LC.ask = function ( text, title )
{
   return new MessageBox( text, title || "Liberty Tools", StdIcon.Question, StdButton.Yes, StdButton.No ).execute() == StdButton.Yes;
};

LC.COLOURS = [
   [ "White", 0xffffffff ], [ "Liberty blue", 0xff2f7dff ], [ "Liberty red", 0xffe8283a ],
   [ "Gold", 0xffffc940 ], [ "Light grey", 0xffc8c8c8 ], [ "Black", 0xff000000 ] ];

LC.colourCombo = function ( parent, current )
{
   let c = new ComboBox( parent );
   let pick = 0;
   LC.COLOURS.forEach( ( x, i ) => { c.addItem( x[0] ); if ( x[1] == current ) pick = i; } );
   c.currentItem = pick;
   c.colour = function () { return LC.COLOURS[this.currentItem][1]; };
   return c;
};

#endif
