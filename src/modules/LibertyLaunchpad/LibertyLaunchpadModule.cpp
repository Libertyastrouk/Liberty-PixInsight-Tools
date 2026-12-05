// Liberty Launchpad module - free and open source (MIT)
// https://github.com/Libertyastrouk/Liberty-PixInsight-Tools

#define MODULE_VERSION_MAJOR     1
#define MODULE_VERSION_MINOR     0
#define MODULE_VERSION_REVISION  0
#define MODULE_VERSION_BUILD     0
#define MODULE_VERSION_LANGUAGE  eng

#define MODULE_RELEASE_YEAR      2026
#define MODULE_RELEASE_MONTH     12
#define MODULE_RELEASE_DAY       5

#include "LibertyLaunchpadModule.h"
#include "LaunchpadProcess.h"
#include "LaunchpadInterface.h"

namespace pcl
{

LibertyLaunchpadModule::LibertyLaunchpadModule()
{
}

const char* LibertyLaunchpadModule::Version() const
{
   return PCL_MODULE_VERSION( MODULE_VERSION_MAJOR,
                              MODULE_VERSION_MINOR,
                              MODULE_VERSION_REVISION,
                              MODULE_VERSION_BUILD,
                              MODULE_VERSION_LANGUAGE );
}

IsoString LibertyLaunchpadModule::Name() const
{
   return "LibertyLaunchpad";
}

String LibertyLaunchpadModule::Description() const
{
   return "Liberty Launchpad - your favourite processes and scripts in a box down the side.";
}

String LibertyLaunchpadModule::Company() const
{
   return "Liberty Astro";
}

String LibertyLaunchpadModule::Author() const
{
   return "Libertyastrouk";
}

String LibertyLaunchpadModule::Copyright() const
{
   return "Copyright (c) 2026 Libertyastrouk. Free and open source, MIT licence.";
}

String LibertyLaunchpadModule::TradeMarks() const
{
   return "PixInsight";
}

String LibertyLaunchpadModule::OriginalFileName() const
{
#ifdef __PCL_WINDOWS
   return "LibertyLaunchpad-pxm.dll";
#endif
#ifdef __PCL_MACOSX
   return "LibertyLaunchpad-pxm.dylib";
#endif
#if defined( __PCL_LINUX ) || defined( __PCL_FREEBSD )
   return "LibertyLaunchpad-pxm.so";
#endif
}

void LibertyLaunchpadModule::GetReleaseDate( int& year, int& month, int& day ) const
{
   year  = MODULE_RELEASE_YEAR;
   month = MODULE_RELEASE_MONTH;
   day   = MODULE_RELEASE_DAY;
}

void LaunchpadTrace( const char* );

void LibertyLaunchpadModule::OnLoad()
{
   LaunchpadTrace( "OnLoad" );
   // Opens the box shortly after PixInsight has started, if the user wants it.
   if ( TheLaunchpadInterface != nullptr )
      TheLaunchpadInterface->ScheduleStartupOpen();
}

} // pcl

PCL_MODULE_EXPORT int InstallPixInsightModule( int mode )
{
   pcl::LaunchpadTrace( "Install begin" );
   new pcl::LibertyLaunchpadModule;

   if ( mode == pcl::InstallMode::FullInstall )
   {
      new pcl::LaunchpadProcess;
      new pcl::LaunchpadInterface;
   }
   pcl::LaunchpadTrace( "Install end" );

   return 0;
}
