// Liberty Docker module - free and open source (MIT)
// https://github.com/Libertyastrouk/Liberty-PixInsight-Tools

#define MODULE_VERSION_MAJOR     1
#define MODULE_VERSION_MINOR     0
#define MODULE_VERSION_REVISION  0
#define MODULE_VERSION_BUILD     0
#define MODULE_VERSION_LANGUAGE  eng

#define MODULE_RELEASE_YEAR      2026
#define MODULE_RELEASE_MONTH     12
#define MODULE_RELEASE_DAY       5

#include "LibertyDockerModule.h"
#include "DockerProcess.h"
#include "DockerInterface.h"

namespace pcl
{

LibertyDockerModule::LibertyDockerModule()
{
}

const char* LibertyDockerModule::Version() const
{
   return PCL_MODULE_VERSION( MODULE_VERSION_MAJOR,
                              MODULE_VERSION_MINOR,
                              MODULE_VERSION_REVISION,
                              MODULE_VERSION_BUILD,
                              MODULE_VERSION_LANGUAGE );
}

IsoString LibertyDockerModule::Name() const
{
   return "LibertyDocker";
}

String LibertyDockerModule::Description() const
{
   return "Liberty Docker - your favourite processes and scripts in a box down the side.";
}

String LibertyDockerModule::Company() const
{
   return "Liberty Astro";
}

String LibertyDockerModule::Author() const
{
   return "Libertyastrouk";
}

String LibertyDockerModule::Copyright() const
{
   return "Copyright (c) 2026 Libertyastrouk. Free and open source, MIT licence.";
}

String LibertyDockerModule::TradeMarks() const
{
   return "PixInsight";
}

String LibertyDockerModule::OriginalFileName() const
{
#ifdef __PCL_WINDOWS
   return "LibertyDocker-pxm.dll";
#endif
#ifdef __PCL_MACOSX
   return "LibertyDocker-pxm.dylib";
#endif
#if defined( __PCL_LINUX ) || defined( __PCL_FREEBSD )
   return "LibertyDocker-pxm.so";
#endif
}

void LibertyDockerModule::GetReleaseDate( int& year, int& month, int& day ) const
{
   year  = MODULE_RELEASE_YEAR;
   month = MODULE_RELEASE_MONTH;
   day   = MODULE_RELEASE_DAY;
}

void DockerTrace( const char* );

void LibertyDockerModule::OnLoad()
{
   DockerTrace( "OnLoad" );
   // Opens the box shortly after PixInsight has started, if the user wants it.
   if ( TheDockerInterface != nullptr )
      TheDockerInterface->ScheduleStartupOpen();
}

} // pcl

PCL_MODULE_EXPORT int InstallPixInsightModule( int mode )
{
   pcl::DockerTrace( "Install begin" );
   new pcl::LibertyDockerModule;

   if ( mode == pcl::InstallMode::FullInstall )
   {
      new pcl::DockerProcess;
      new pcl::DockerInterface;
   }
   pcl::DockerTrace( "Install end" );

   return 0;
}
