// ----------------------------------------------------------------------------
// Liberty Session Report - total exposure, frames, filters and dates, ready to post
// Free and open source (MIT). https://github.com/Libertyastrouk/Liberty-PixInsight-Tools
// ----------------------------------------------------------------------------

#feature-id    LibertySessionReport : Liberty > Session Report
#feature-icon  LibertySessionReport.svg
#feature-info  Reads your stack or your light frames and writes a neat summary: \
               target, total exposure, frames per filter, dates, telescope and camera. \
               Copy it straight into Facebook, Instagram, Astrobin or a YouTube description.

#engine v8

#include "../LibertyCommon/LibertyCommon.jsh"

"use strict";

var SR_TOOL = "SessionReport";

// Headers of an open image, or of every image file in a folder.
function srEntriesFromView( view )
{
   return [ { name: view.id, kw: LC.keywordMap( view.window.keywords ) } ];
}

function srEntriesFromFolder( dir, recursive )
{
   let files = [];
   [ "fit", "fits", "fts", "xisf", "FIT", "FITS", "FTS", "XISF" ].forEach( ext =>
   {
      try { files = files.concat( File.searchDirectory( dir + "/*." + ext, recursive ) ); } catch ( e ) {}
   } );
   let seen = {};
   files = files.filter( f => { let k = f.toLowerCase(); if ( seen[k] ) return false; seen[k] = 1; return true; } );
   let list = [];
   files.forEach( ( f, i ) =>
   {
      if ( i % 25 == 0 )
      {
         console.writeln( "Session Report: reading " + ( i + 1 ) + " of " + files.length );
         CoreApplication.processEvents();
      }
      let kw = LC.readFileKeywords( f );
      if ( kw )
         list.push( { name: f, kw: kw } );
   } );
   return list;
}

class SessionReportDialog extends Dialog
{
   constructor()
   {
   super();
   let self = this;
   this.settings = LC.loadSettings( SR_TOOL, { folder: "", recursive: true, footer: "Processed in PixInsight" } );
   this.windowTitle = "Liberty Session Report";
   this.info = null;

   let head = LC.heading( this, "Session Report",
      "Reads the headers of your stack or light frames. Nothing in your pictures is changed." );

   // ---- source: open picture
   this.fromView = new RadioButton( this );
   this.fromView.text = "An open picture (a stack or finished image):";
   this.viewList = LC.viewCombo( this );
   this.fromView.checked = this.viewList.views.length > 0;

   // ---- source: folder
   this.fromFolder = new RadioButton( this );
   this.fromFolder.text = "A folder of light frames or stacks:";
   this.fromFolder.checked = !this.fromView.checked;
   this.folderEdit = new Edit( this );
   this.folderEdit.text = this.settings.folder;
   this.folderEdit.setScaledMinWidth( 300 );
   let browse = LC.button( this, "Choose...", "Pick the folder with your light frames", function ()
   {
      let d = new GetDirectoryDialog;
      d.caption = "Folder with your light frames";
      if ( self.folderEdit.text.length ) d.initialPath = self.folderEdit.text;
      if ( d.execute() )
      {
         self.folderEdit.text = d.directory;
         self.fromFolder.checked = true;
      }
   } );
   this.recursive = new CheckBox( this );
   this.recursive.text = "Include folders inside it";
   this.recursive.checked = this.settings.recursive;

   this.footerEdit = new Edit( this );
   this.footerEdit.text = this.settings.footer;
   this.footerEdit.toolTip = "A line added at the end, e.g. 'Processed in PixInsight' or your name. Leave empty for none.";

   let make = LC.button( this, "Make report", "Read the headers and write the summary", function () { self.makeReport(); } );
   make.defaultButton = true;

   // ---- result
   this.text = new TextBox( this );
   this.text.readOnly = false;
   this.text.setScaledMinSize( 520, 280 );
   this.text.styleSheet = "QTextEdit { font-family: Consolas, 'DejaVu Sans Mono', monospace; font-size: 11pt; }";
   this.text.toolTip = "You can change the text here. To copy it: click in the box, press Ctrl+A then Ctrl+C.";

   let copyHelp = new Label( this );
   copyHelp.text = "To copy: click in the box, press Ctrl+A, then Ctrl+C.";

   let saveTxt = LC.button( this, "Save as text file...", "Save the report as a .txt file", function () { self.saveText(); } );
   let useSig = LC.button( this, "Use on Signature", "The Liberty Signature tool will use this target, time and kit for its info line",
                           function () { self.sendToSignature(); } );
   let close = LC.button( this, "Close", "", function () { self.saveSettings(); self.ok(); } );

   this.sizer = new VerticalSizer;
   this.sizer.margin = 10;
   this.sizer.spacing = 8;
   this.sizer.add( head );
   this.sizer.add( this.fromView );
   this.sizer.add( LC.row( [ 24, this.viewList, null ] ) );
   this.sizer.add( this.fromFolder );
   this.sizer.add( LC.row( [ 24, this.folderEdit, browse ] ) );
   this.sizer.add( LC.row( [ 24, this.recursive, null ] ) );
   this.sizer.add( LC.row( [ LC.label( this, "Last line:" ), this.footerEdit ] ) );
   this.sizer.add( LC.row( [ null, make ] ) );
   this.sizer.add( this.text, 100 );
   this.sizer.add( copyHelp );
   this.sizer.add( LC.row( [ saveTxt, useSig, null, close ] ) );
   this.adjustToContents();

   this.onShow = function () { if ( self.fromView.checked ) self.makeReport(); };
   }

   saveSettings()
   {
      this.settings.folder = this.folderEdit.text.trim();
      this.settings.recursive = this.recursive.checked;
      this.settings.footer = this.footerEdit.text;
      LC.saveSettings( SR_TOOL, this.settings );
   }

   makeReport()
   {
      let entries = [];
      if ( this.fromView.checked )
      {
         let v = this.viewList.selectedView();
         if ( !v )
            return LC.message( "Open a picture first, or choose a folder.", "Session Report", true );
         entries = srEntriesFromView( v );
      }
      else
      {
         let dir = this.folderEdit.text.trim();
         if ( !dir.length || !File.directoryExists( dir ) )
            return LC.message( "Choose the folder with your light frames first.", "Session Report", true );
         this.cursor = new Cursor( StdCursor.Wait );
         entries = srEntriesFromFolder( dir, this.recursive.checked );
         this.cursor = new Cursor( StdCursor.Arrow );
      }
      this.info = LC.sessionInfo( entries );
      if ( this.info.totalSeconds <= 0 && this.info.targets.length == 0 )
         this.text.text = "No exposure details were found in the headers.\n\n" +
                          "Try the folder of light frames instead: single frames always carry their exposure time.";
      else
      {
         let t = LC.sessionText( this.info, this.footerEdit.text.trim() );
         if ( this.info.stacks && this.info.files > 1 )
            t += "\n\n(Counted from " + this.info.files + " stacks. If the same frames were stacked twice, they are counted twice.)";
         this.text.text = t;
      }
      this.saveSettings();
   }

   saveText()
   {
      if ( !this.text.text.length )
         return;
      let d = new SaveFileDialog;
      d.caption = "Save the session report";
      d.filters = [ [ "Text files", "*.txt" ] ];
      d.initialPath = ( this.settings.folder || File.homeDirectory ) + "/Session report.txt";
      if ( d.execute() )
         LC.writeText( d.fileName, this.text.text );
   }

   sendToSignature()
   {
      if ( !this.info )
         this.makeReport();
      if ( !this.info )
         return;
      let s = LC.loadSettings( "Signature", {} );
      s.infoText = LC.sessionLine( this.info );
      s.infoFromReport = true;   // Signature keeps this line instead of reading the picture
      LC.saveSettings( "Signature", s );
      LC.message( "Liberty Signature will use this line:\n\n" + s.infoText, "Session Report" );
   }
}

function main()
{
   LC.hideConsole();
   let d = new SessionReportDialog;
   d.execute();
}

if ( typeof LIBERTY_TEST === "undefined" )
   main();
