// Liberty Docker module - free and open source (MIT)
// https://github.com/Libertyastrouk/Liberty-PixInsight-Tools

#include "DockerInterface.h"
#include "DockerIcon.h"
#include "DockerProcess.h"

#include <pcl/Bitmap.h>
#include <pcl/Console.h>
#include <pcl/Cursor.h>
#include <pcl/ErrorHandler.h>
#include <pcl/File.h>
#include <pcl/GlobalSettings.h>
#include <pcl/MessageBox.h>
#include <pcl/Process.h>
#include <pcl/Settings.h>

#include <cstdio>
#include <cstdlib>

namespace pcl
{

DockerInterface* TheDockerInterface = nullptr;

static const int   ICON_SIZE  = 30;
static const int   TILE_WIDTH = 270;
static const char* BLUE       = "#2f7dff";

static String TileStyle()
{
   return "QPushButton { text-align: left; padding: 4px 10px 4px 6px; font-size: 11pt;"
          " border: 1px solid rgba(47,125,255,0.45); border-radius: 6px;"
          " background: rgba(47,125,255,0.07); }"
          "QPushButton:hover { background: rgba(47,125,255,0.28); border: 1px solid #2f7dff; }"
          "QPushButton:pressed { background: rgba(47,125,255,0.45); }";
}

static String TopButtonStyle()
{
   return "QToolButton { font-size: 20pt; color: #2f7dff; border: 1px solid rgba(47,125,255,0.45);"
          " border-radius: 7px; background: rgba(47,125,255,0.07); padding: 0px; }"
          "QToolButton:hover { background: rgba(47,125,255,0.28); border: 1px solid #2f7dff; }"
          "QToolButton:pressed { background: rgba(47,125,255,0.45); }";
}

static String HeaderStyle()
{
   return "QPushButton { text-align: left; border: none; background-color: transparent; background-image: none; border-image: none;"
          " padding: 2px 0px 2px 0px; margin: 0px; font-size: 12pt; font-weight: bold; color: #2f7dff; }"
          "QPushButton:hover { color: #6ea2ff; background-color: transparent; }"
          "QPushButton:pressed { color: #1d5fd0; background-color: transparent; }";
}

void DockerTrace( const char* s )
{
   static const char* path = ::getenv( "LIBERTY_DOCKER_TEST" );
   if ( path != nullptr && path[0] != 0 && *path != '1' )
   {
      FILE* f = ::fopen( path, "a" );
      if ( f != nullptr )
      {
         ::fprintf( f, "%s%c", s, 10 );
         ::fclose( f );
      }
   }
}

static void Trace( const String& s )
{
   DockerTrace( s.ToUTF8().c_str() );
}

// ----------------------------------------------------------------------------

DockerInterface::DockerInterface()
   : m_instance( TheDockerProcess )
{
   TheDockerInterface = this;
}

DockerInterface::~DockerInterface()
{
   m_body.reset();
   if ( m_gui != nullptr )
      delete m_gui, m_gui = nullptr;
   if ( m_startupTimer != nullptr )
      delete m_startupTimer, m_startupTimer = nullptr;
}

IsoString DockerInterface::Id() const
{
   return "LibertyDocker";
}

MetaProcess* DockerInterface::Process() const
{
   return TheDockerProcess;
}

IsoString DockerInterface::IconImageSVG() const
{
   return DOCKER_ICON_SVG;
}

InterfaceFeatures DockerInterface::Features() const
{
   return InterfaceFeature::None;
}

void DockerInterface::ResetInstance()
{
}

bool DockerInterface::Launch( const MetaProcess& P, const ProcessImplementation*, bool& dynamic, unsigned& /*flags*/ )
{
   Trace( "Launch begin" );
   if ( m_gui == nullptr )
   {
      try
      {
         m_gui = new GUIData( *this );
         Trace( "Launch: GUI made" );
         SetWindowTitle( "Liberty Docker" );
         ReadPanelFile();
         Trace( "Launch: file read" );
         BuildBody();
         Trace( "Launch: body built" );
      }
      catch ( ... )
      {
         Trace( "Launch: error caught" );
      }
   }
   dynamic = false;
   return &P == TheDockerProcess;
}

ProcessImplementation* DockerInterface::NewProcess() const
{
   return new DockerInstance( m_instance );
}

bool DockerInterface::ValidateProcess( const ProcessImplementation& p, String& whyNot ) const
{
   if ( dynamic_cast<const DockerInstance*>( &p ) != nullptr )
      return true;
   whyNot = "Not a Liberty Docker instance.";
   return false;
}

bool DockerInterface::RequiresInstanceValidation() const
{
   return true;
}

bool DockerInterface::ImportProcess( const ProcessImplementation& )
{
   return true;
}

void DockerInterface::SaveSettings() const
{
   Settings::Write( "OpenAtStart", m_openAtStart );
   String collapsed;
   for ( const String& g : m_collapsed )
   {
      if ( !collapsed.IsEmpty() )
         collapsed << '\n';
      collapsed << g;
   }
   Settings::Write( "CollapsedGroups", collapsed );
}

void DockerInterface::LoadSettings()
{
   bool b = true;
   if ( Settings::Read( "OpenAtStart", b ) )
      m_openAtStart = b;
   String collapsed;
   m_collapsed.clear();
   if ( Settings::Read( "CollapsedGroups", collapsed ) )
   {
      StringList list;
      collapsed.Break( list, char16_type( '\n' ), true );
      for ( const String& g : list )
         if ( !g.IsEmpty() )
            m_collapsed.push_back( g );
   }
}

// ----------------------------------------------------------------------------

void DockerInterface::ScheduleStartupOpen()
{
   Trace( "ScheduleStartupOpen begin" );
   try
   {
      LoadSettings();
      if ( !m_openAtStart )
         return;
      if ( m_startupTimer == nullptr )
      {
         m_startupTimer = new Timer;
         m_startupTimer->SetSingleShot();
         m_startupTimer->SetInterval( 2.5 );
         m_startupTimer->OnTimer( (Timer::timer_event_handler)&DockerInterface::e_StartupTimer, *this );
      }
      m_startupTimer->Start();
   }
   catch ( ... )
   {
      Trace( "ScheduleStartupOpen: error caught" );
   }
   Trace( "ScheduleStartupOpen end" );
}

void DockerInterface::LaunchStandalone()
{
   ProcessInterface::Launch();
}

void DockerInterface::e_StartupTimer( Timer& )
{
   Trace( "e_StartupTimer begin" );
   try
   {
      try
      {
         LaunchStandalone();
      }
      ERROR_HANDLER
   }
   catch ( ... )
   {
      Trace( "e_StartupTimer: error caught" );
   }
   Trace( "e_StartupTimer end" );
}

// ----------------------------------------------------------------------------

String DockerInterface::DataDir()
{
#ifdef __PCL_WINDOWS
   return File::HomeDirectory() + "/AppData/Local/LibertyDocker";
#else
   return File::HomeDirectory() + "/.LibertyDocker";
#endif
}

String DockerInterface::PanelFilePath()
{
   return DataDir() + "/docker.lpd";
}

String DockerInterface::ManagerScriptPath() const
{
   if ( !m_managerPath.IsEmpty() && File::Exists( m_managerPath ) )
      return m_managerPath;
   return PixInsightSettings::GlobalString( "Application/SrcDirectory" )
            + "/scripts/Liberty/LibertyDocker/LibertyDockerManager.js";
}

bool DockerInterface::ReadPanelFile()
{
   String path = PanelFilePath();
   m_groups.clear();
   m_haveFileTime = false;
   if ( !File::Exists( path ) )
      return false;
   try
   {
      m_fileTime = FileInfo( path ).LastModified();
      m_haveFileTime = true;
      IsoStringList lines = File::ReadLines( path, ReadTextOption::RemoveEmptyLines | ReadTextOption::TrimTrailingSpaces );
      for ( const IsoString& raw : lines )
      {
         String line = raw.UTF8ToUTF16();
         StringList f;
         line.Break( f, char16_type( '\t' ), true );
         if ( f.IsEmpty() )
            continue;
         if ( f[0] == "M" && f.Length() > 1 )
            m_managerPath = f[1];
         else if ( f[0] == "G" && f.Length() > 1 )
         {
            Group g;
            g.name = f[1];
            m_groups.push_back( g );
         }
         else if ( ( f[0] == "P" || f[0] == "S" ) && f.Length() > 2 )
         {
            if ( m_groups.empty() )
            {
               Group g;
               g.name = "My tools";
               m_groups.push_back( g );
            }
            Tool t;
            t.isProcess = f[0] == "P";
            t.id = f[1];
            t.name = f[2];
            if ( f.Length() > 3 )
               t.icon = f[3];
            m_groups.back().tools.push_back( t );
         }
      }
      return true;
   }
   catch ( ... )
   {
      m_groups.clear();
      return false;
   }
}

static Bitmap ToolIcon( bool isProcess, const String& id, const String& iconPath, int size )
{
   // The icon file comes from the panel file (the Manager finds it). Asking
   // PixInsight for a process icon from here brought PixInsight down, so we
   // read the picture file ourselves.
   String path = iconPath;
   if ( path.IsEmpty() || !File::Exists( path ) )
      path = PixInsightSettings::GlobalString( "Application/RscDirectory" )
               + ( isProcess ? "/icons/core/default-process-icon.svg" : "/icons/core/default-script-icon.svg" );
   Trace( "icon " + path );
   if ( !File::Exists( path ) )
      return Bitmap();
   try
   {
      if ( path.EndsWithIC( ".svg" ) )
         return Bitmap::FromSVGFile( path, size, size );
      return Bitmap( path ).ScaledToSize( size, size );
   }
   catch ( ... )
   {
   }
   return Bitmap();
}

void DockerInterface::BuildBody()
{
   if ( m_gui == nullptr )
      return;

   DisableUpdates();

   if ( m_body )
   {
      m_gui->Global_Sizer.Remove( m_body->control );
      m_body->control.Hide();
      m_body.reset();
   }

   Trace( "BuildBody: old body gone" );
   m_body = std::make_unique<Body>();
   Body& B = *m_body;
   B.control.SetParent( *this );
   B.sizer.SetSpacing( 3 );
   B.sizer.SetMargin( 0 );

   int count = 0;
   for ( size_t gi = 0; gi < m_groups.size(); ++gi )
   {
      const Group& group = m_groups[gi];

      Label* header = new Label( String(), B.control );
      B.controls.emplace_back( header );
      header->EnableRichText();
      header->SetToolTip( "Click to fold or unfold this group" );
      header->SetCursor( StdCursor::PointingHand );
      header->OnMousePress( (Control::mouse_button_event_handler)&DockerInterface::e_HeaderPress, *this );
      B.headers.push_back( header );
      B.groupNames.push_back( group.name );
      if ( gi > 0 )
         B.sizer.AddSpacing( 6 );
      B.sizer.Add( *header );

      Control* line = new Control( B.control );
      B.controls.emplace_back( line );
      line->SetScaledFixedHeight( 2 );
      line->SetStyleSheet( "background-color: rgba(47,125,255,0.55);" );
      B.sizer.Add( *line );
      B.sizer.AddSpacing( 2 );

      Control* box = new Control( B.control );
      B.controls.emplace_back( box );
      VerticalSizer* boxSizer = new VerticalSizer;
      B.sizers.emplace_back( boxSizer );
      boxSizer->SetSpacing( 3 );
      boxSizer->SetMargin( 0 );
      B.groupBoxes.push_back( box );

      for ( const Tool& tool : group.tools )
      {
         PushButton* b = new PushButton( String(), Bitmap::Null(), *box );
         B.controls.emplace_back( b );
         b->SetText( tool.name );
         Bitmap icon = ToolIcon( tool.isProcess, tool.id, tool.icon, LogicalPixelsToPhysical( ICON_SIZE ) );
         if ( !icon.IsEmpty() )
         {
            b->SetIcon( icon );
            b->SetScaledIconSize( ICON_SIZE, ICON_SIZE );
         }
         b->SetStyleSheet( ScaledStyleSheet( TileStyle() ) );
         b->SetToolTip( ( tool.isProcess ? "Opens the process " : "Runs the script " ) + tool.name );
         b->SetScaledFixedHeight( 42 );
         b->SetScaledMinWidth( TILE_WIDTH );
         b->OnClick( (Button::click_event_handler)&DockerInterface::e_TileClick, *this );
         boxSizer->Add( *b );

         Tile tile;
         tile.button = b;
         tile.tool = tool;
         tile.search = tool.name.CaseFolded();
         tile.group = int( gi );
         B.tiles.push_back( tile );
         ++count;
      }
      if ( group.tools.empty() )
      {
         Label* empty = new Label( String(), *box );
         B.controls.emplace_back( empty );
         empty->SetText( "(nothing in this group yet)" );
         boxSizer->Add( *empty );
      }
      box->SetSizer( *boxSizer );
      B.sizer.Add( *box );
   }

   Trace( "BuildBody: tiles made" );
   B.control.SetSizer( B.sizer );
   m_gui->Global_Sizer.Insert( 2, B.control );

   if ( m_groups.empty() )
      m_gui->Empty_Label.SetText( File::Exists( PanelFilePath() )
            ? "Your docker is empty. Click the gear to choose your tools."
            : "Welcome! Click the gear to choose your tools and groups." );
   m_gui->Empty_Label.SetVisible( count == 0 );

   Trace( "BuildBody: inserted" );
   UpdateHeaders();

   ApplyFilter();
   EnableUpdates();
   AdjustToContents();

   // Test report, only when the LIBERTY_DOCKER_TEST environment variable is set.
   if ( ::getenv( "LIBERTY_DOCKER_TEST" ) != nullptr )
   {
      Console console;
      console.WriteLn( String().Format( "<end><cbr>LLTEST: groups=%d tiles=%d size=%dx%d visible=%d",
                                        int( m_groups.size() ), count, Width(), Height(), IsVisible() ? 1 : 0 ) );
      for ( const Tile& t : B.tiles )
      {
         Bitmap icon = t.button->Icon();
         console.WriteLn( "LLTEST: tile '" + t.tool.name + "' " + ( t.tool.isProcess ? "process " : "script " ) + t.tool.id
                          + ( icon.IsEmpty() ? " (no icon)" : " (icon)" ) );
      }
      static bool launched = false;
      if ( !launched )
         for ( const Tile& t : B.tiles )
            if ( t.tool.isProcess )
            {
               launched = true;
               console.WriteLn( "LLTEST: opening " + t.tool.id );
               LaunchTool( t.tool );
               console.WriteLn( "LLTEST: opened" );
               break;
            }
   }
}

void DockerInterface::UpdateHeaders()
{
   if ( !m_body )
      return;
   Body& B = *m_body;
   for ( size_t gi = 0; gi < B.headers.size(); ++gi )
   {
      bool folded = IsCollapsed( B.groupNames[gi] );
      int n = int( m_groups[gi].tools.size() );
      String name = B.groupNames[gi];
      name.ReplaceString( "&", "&amp;" );
      name.ReplaceString( "<", "&lt;" );
      B.headers[gi]->SetText( "<span style='font-size:12pt; font-weight:bold; color:#2f7dff'>"
                              + String( folded ? L"\u25B8&nbsp;&nbsp;" : L"\u25BE&nbsp;&nbsp;" ) + name
                              + String().Format( "</span><span style='font-size:10pt; color:#2f7dff'>&nbsp;&nbsp;&nbsp;(%d)</span>", n ) );
   }
}

bool DockerInterface::IsCollapsed( const String& group ) const
{
   for ( const String& g : m_collapsed )
      if ( g == group )
         return true;
   return false;
}

void DockerInterface::SetCollapsed( const String& group, bool collapsed )
{
   for ( auto i = m_collapsed.begin(); i != m_collapsed.end(); ++i )
      if ( *i == group )
      {
         m_collapsed.erase( i );
         break;
      }
   if ( collapsed )
      m_collapsed.push_back( group );
}

void DockerInterface::ApplyFilter()
{
   if ( !m_body || m_gui == nullptr )
      return;
   String q = m_gui->Find_Edit.Text().Trimmed().CaseFolded();
   Body& B = *m_body;
   std::vector<int> shown( B.groupBoxes.size(), 0 );
   for ( Tile& t : B.tiles )
   {
      bool show = q.IsEmpty() || t.search.Contains( q );
      t.button->SetVisible( show );
      if ( show )
         ++shown[t.group];
   }
   for ( size_t gi = 0; gi < B.groupBoxes.size(); ++gi )
   {
      bool folded = q.IsEmpty() && IsCollapsed( B.groupNames[gi] );
      B.groupBoxes[gi]->SetVisible( !folded && ( q.IsEmpty() || shown[gi] > 0 ) );
      B.headers[gi]->SetVisible( q.IsEmpty() || shown[gi] > 0 );
   }
}

void DockerInterface::LaunchTool( const Tool& tool )
{
   try
   {
      if ( tool.isProcess )
      {
         pcl::Process P( IsoString( tool.id ) );
         if ( !P.Launch() )
            Console().WarningLn( "<end><cbr>Liberty Docker: could not open " + tool.name );
      }
      else
      {
         if ( !File::Exists( tool.id ) )
         {
            MessageBox( "The script '" + tool.name + "' was not found:\n" + tool.id,
                        "Liberty Docker", StdIcon::Warning, StdButton::Ok ).Execute();
            return;
         }
         Console().ExecuteScript( tool.id );
      }
   }
   catch ( ... )
   {
      Console().WarningLn( "<end><cbr>Liberty Docker: '" + tool.name + "' is not installed any more. "
                           "Open the Manager (gear button) to tidy your groups." );
   }
}

// ----------------------------------------------------------------------------

void DockerInterface::e_TileClick( Button& sender, bool )
{
   Trace( "e_TileClick begin" );
   try
   {
      if ( !m_body )
         return;
      for ( const Tile& t : m_body->tiles )
         if ( t.button == &sender )
         {
            Tool tool = t.tool;
            m_busy = true; // no rebuilding while this button's click is running
            LaunchTool( tool );
            m_busy = false;
            return;
         }
   }
   catch ( ... )
   {
      Trace( "e_TileClick: error caught" );
   }
   Trace( "e_TileClick end" );
}

void DockerInterface::e_HeaderPress( Control& sender, const pcl::Point&, int, unsigned, unsigned )
{
   Trace( "e_HeaderPress begin" );
   try
   {
      if ( !m_body )
         return;
      for ( size_t gi = 0; gi < m_body->headers.size(); ++gi )
         if ( m_body->headers[gi] == &sender )
         {
            String name = m_body->groupNames[gi];
            SetCollapsed( name, !IsCollapsed( name ) );
            SaveSettings();
            UpdateHeaders();
            ApplyFilter();
            AdjustToContents();
            return;
         }
   }
   catch ( ... )
   {
      Trace( "e_HeaderPress: error caught" );
   }
   Trace( "e_HeaderPress end" );
}

void DockerInterface::e_ToolClick( Button& sender, bool )
{
   Trace( "e_ToolClick begin" );
   try
   {
      if ( m_gui == nullptr )
         return;
      if ( sender == m_gui->Manager_ToolButton )
      {
         String path = ManagerScriptPath();
         if ( !File::Exists( path ) )
         {
            MessageBox( "The Docker Manager script was not found. Install Liberty Docker from "
                        "Resources > Updates (see the GitHub page Liberty-PixInsight-Tools).",
                        "Liberty Docker", StdIcon::Warning, StdButton::Ok ).Execute();
            return;
         }
         m_busy = true;
         try
         {
            Console().ExecuteScript( path );
         }
         catch ( ... )
         {
         }
         m_busy = false;
         ReadPanelFile();
         BuildBody();
      }
      else if ( sender == m_gui->Refresh_ToolButton )
      {
         ReadPanelFile();
         BuildBody();
      }
   }
   catch ( ... )
   {
      Trace( "e_ToolClick: error caught" );
   }
   Trace( "e_ToolClick end" );
}

void DockerInterface::e_FindUpdated( Edit&, const String& )
{
   Trace( "e_FindUpdated begin" );
   try
   {
      ApplyFilter();
   }
   catch ( ... )
   {
      Trace( "e_FindUpdated: error caught" );
   }
   Trace( "e_FindUpdated end" );
}

void DockerInterface::e_OpenAtStartClick( Button& sender, bool checked )
{
   Trace( "e_OpenAtStartClick begin" );
   try
   {
      m_openAtStart = checked;
      SaveSettings();
   }
   catch ( ... )
   {
      Trace( "e_OpenAtStartClick: error caught" );
   }
   Trace( "e_OpenAtStartClick end" );
}

void DockerInterface::e_WatchTimer( Timer& )
{
   Trace( "e_WatchTimer begin" );
   try
   {
      if ( m_busy )
         return;
      String path = PanelFilePath();
      bool exists = File::Exists( path );
      if ( !exists && !m_haveFileTime )
         return;
      if ( exists && m_haveFileTime )
      {
         try
         {
            if ( FileInfo( path ).LastModified() == m_fileTime )
               return;
         }
         catch ( ... )
         {
            return;
         }
      }
      ReadPanelFile();
      BuildBody();
   }
   catch ( ... )
   {
      Trace( "e_WatchTimer: error caught" );
   }
   Trace( "e_WatchTimer end" );
}

// When a picture is the active window, Windows uses the first click on the Docker
// only to make the Docker active, so a tool needed two clicks. Making the Docker
// active as soon as the mouse comes over it lets one click run the tool.
void DockerInterface::e_MouseEnter( Control& )
{
   try
   {
      if ( IsVisible() && IsEnabled() && !IsActiveWindow() )
         ActivateWindow();
   }
   catch ( ... )
   {
      Trace( "e_MouseEnter: error caught" );
   }
}

// ----------------------------------------------------------------------------

DockerInterface::GUIData::GUIData( DockerInterface& w )
{
   Title_Label.EnableRichText();
   Title_Label.SetText( "<span style='font-size:14pt; font-weight:bold; color:#2f7dff'>LIBERTY</span>"
                        "<span style='font-size:14pt; font-weight:bold; color:#e8283a'> &#9733;</span>"
                        "<span style='font-size:14pt;'> Docker</span>" );

   Refresh_ToolButton.SetText( String( L"\u21BB" ) );
   Refresh_ToolButton.SetToolTip( "Reload: shows your latest groups again (nothing is removed)" );
   Refresh_ToolButton.SetStyleSheet( w.ScaledStyleSheet( TopButtonStyle() ) );
   Refresh_ToolButton.SetScaledFixedSize( 38, 38 );
   Refresh_ToolButton.OnClick( (Button::click_event_handler)&DockerInterface::e_ToolClick, w );

   Manager_ToolButton.SetText( String( L"\u2699" ) );
   Manager_ToolButton.SetToolTip( "Settings: choose the tools and groups in this box" );
   Manager_ToolButton.SetStyleSheet( w.ScaledStyleSheet( TopButtonStyle() ) );
   Manager_ToolButton.SetScaledFixedSize( 38, 38 );
   Manager_ToolButton.OnClick( (Button::click_event_handler)&DockerInterface::e_ToolClick, w );

   Top_Sizer.SetSpacing( 6 );
   Top_Sizer.Add( Title_Label );
   Top_Sizer.AddStretch();
   Top_Sizer.Add( Refresh_ToolButton );
   Top_Sizer.Add( Manager_ToolButton );

   Find_Edit.SetToolTip( "Type to find a tool" );
   Find_Edit.SetStyleSheet( w.ScaledStyleSheet( "QLineEdit { font-size: 11pt; padding: 4px; }" ) );
   Find_Edit.OnTextUpdated( (Edit::text_event_handler)&DockerInterface::e_FindUpdated, w );

   Empty_Label.EnableWordWrapping();
   Empty_Label.SetScaledMinWidth( TILE_WIDTH );
   Empty_Label.Hide();

   OpenAtStart_CheckBox.SetText( "Open when PixInsight starts" );
   OpenAtStart_CheckBox.SetStyleSheet( w.ScaledStyleSheet( "QCheckBox { font-size: 10pt; }" ) );
   OpenAtStart_CheckBox.SetChecked( w.m_openAtStart );
   OpenAtStart_CheckBox.OnClick( (Button::click_event_handler)&DockerInterface::e_OpenAtStartClick, w );

   Global_Sizer.SetMargin( 10 );
   Global_Sizer.SetSpacing( 8 );
   Global_Sizer.Add( Top_Sizer );
   Global_Sizer.Add( Find_Edit );
   // index 2: the groups (BuildBody inserts them here)
   Global_Sizer.Add( Empty_Label );
   Global_Sizer.AddStretch();
   Global_Sizer.Add( OpenAtStart_CheckBox );

   w.SetSizer( Global_Sizer );
   w.OnEnter( (Control::event_handler)&DockerInterface::e_MouseEnter, w );

   Watch_Timer.SetInterval( 2 );
   Watch_Timer.SetPeriodic( true );
   Watch_Timer.OnTimer( (Timer::timer_event_handler)&DockerInterface::e_WatchTimer, w );
   Watch_Timer.Start();
}

} // pcl
