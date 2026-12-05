// Liberty Launchpad module - free and open source (MIT)

#include "LaunchpadInstance.h"
#include "LaunchpadInterface.h"

namespace pcl
{

LaunchpadInstance::LaunchpadInstance( const MetaProcess* m )
   : ProcessImplementation( m )
{
}

LaunchpadInstance::LaunchpadInstance( const LaunchpadInstance& x )
   : ProcessImplementation( x )
{
}

void LaunchpadInstance::Assign( const ProcessImplementation& )
{
}

bool LaunchpadInstance::IsHistoryUpdater( const View& ) const
{
   return false;
}

bool LaunchpadInstance::CanExecuteOn( const View&, String& whyNot ) const
{
   whyNot = "Liberty Launchpad does not work on images: it opens your tools.";
   return false;
}

bool LaunchpadInstance::CanExecuteGlobal( String& ) const
{
   return true;
}

bool LaunchpadInstance::ExecuteGlobal()
{
   if ( TheLaunchpadInterface != nullptr )
      TheLaunchpadInterface->LaunchStandalone();
   return true;
}

} // pcl
