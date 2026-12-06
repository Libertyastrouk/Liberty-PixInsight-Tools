// Liberty Docker module - free and open source (MIT)
// https://github.com/Libertyastrouk/Liberty-PixInsight-Tools
//
// The side panel: your groups of processes and scripts as neat tiles in one
// box. The groups come from docker.lpd, written by the Docker Manager
// script, so changes made there show up here by themselves.

#ifndef __DockerInterface_h
#define __DockerInterface_h

#include <pcl/CheckBox.h>
#include <pcl/Edit.h>
#include <pcl/FileInfo.h>
#include <pcl/Label.h>
#include <pcl/ProcessInterface.h>
#include <pcl/PushButton.h>
#include <pcl/Sizer.h>
#include <pcl/Timer.h>
#include <pcl/ToolButton.h>

#include <memory>
#include <vector>

#include "DockerInstance.h"

namespace pcl
{

class DockerInterface : public ProcessInterface
{
public:

   DockerInterface();
   virtual ~DockerInterface();

   IsoString Id() const override;
   MetaProcess* Process() const override;
   IsoString IconImageSVG() const override;
   InterfaceFeatures Features() const override;
   void ResetInstance() override;
   bool Launch( const MetaProcess&, const ProcessImplementation*, bool& dynamic, unsigned& flags ) override;
   ProcessImplementation* NewProcess() const override;
   bool ValidateProcess( const ProcessImplementation&, String& whyNot ) const override;
   bool RequiresInstanceValidation() const override;
   bool ImportProcess( const ProcessImplementation& ) override;
   void SaveSettings() const override;
   void LoadSettings() override;

   // Opens the panel a few seconds after PixInsight starts, if wanted.
   void ScheduleStartupOpen();

   // Opens the panel (used when the process itself is run).
   void LaunchStandalone();

private:

   struct Tool
   {
      bool    isProcess = true;
      String  id;       // process id, or script file path
      String  name;
      String  icon;     // picture file, may be empty
   };

   struct Group
   {
      String            name;
      std::vector<Tool> tools;
   };

   struct Tile
   {
      PushButton* button = nullptr;
      Tool        tool;
      String      search;  // lower case name
      int         group = 0;
   };

   // Everything that is rebuilt when the groups change.
   struct Body
   {
      Control                                   control;
      VerticalSizer                             sizer;
      std::vector<std::unique_ptr<Control>>     controls;
      std::vector<std::unique_ptr<pcl::Sizer>>  sizers;
      std::vector<Tile>                         tiles;
      std::vector<Label*>                       headers;
      std::vector<Control*>                     groupBoxes;
      std::vector<String>                       groupNames;
   };

   struct GUIData
   {
      GUIData( DockerInterface& );

      VerticalSizer     Global_Sizer;
         HorizontalSizer   Top_Sizer;
            Label             Title_Label;
            ToolButton        Refresh_ToolButton;
            ToolButton        Manager_ToolButton;
         Edit              Find_Edit;
         // body goes here
         Label             Empty_Label;
         CheckBox          OpenAtStart_CheckBox;

      Timer             Watch_Timer;
   };

   GUIData*                m_gui = nullptr;
   std::unique_ptr<Body>   m_body;
   std::vector<Group>      m_groups;
   String                  m_managerPath;
   FileTime                m_fileTime;
   bool                    m_haveFileTime = false;
   bool                    m_openAtStart = true;
   bool                    m_busy = false;
   std::vector<String>     m_collapsed;
   Timer*                  m_startupTimer = nullptr;
   DockerInstance       m_instance;

   static String DataDir();
   static String PanelFilePath();
   String ManagerScriptPath() const;
   bool ReadPanelFile();
   void BuildBody();
   void ApplyFilter();
   void UpdateHeaders();
   bool IsCollapsed( const String& group ) const;
   void SetCollapsed( const String& group, bool collapsed );
   void LaunchTool( const Tool& );

   void e_TileClick( Button& sender, bool checked );
   void e_HeaderPress( Control& sender, const pcl::Point& pos, int button, unsigned buttons, unsigned modifiers );
   void e_ToolClick( Button& sender, bool checked );
   void e_FindUpdated( Edit& sender, const String& text );
   void e_OpenAtStartClick( Button& sender, bool checked );
   void e_WatchTimer( Timer& sender );
   void e_StartupTimer( Timer& sender );
   void e_MouseEnter( Control& sender );

   friend struct GUIData;
};

PCL_BEGIN_LOCAL
extern DockerInterface* TheDockerInterface;
PCL_END_LOCAL

} // pcl

#endif   // __DockerInterface_h
