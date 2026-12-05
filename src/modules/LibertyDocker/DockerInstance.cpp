// Liberty Docker module - free and open source (MIT)

#include "DockerInstance.h"
#include "DockerInterface.h"

namespace pcl
{

DockerInstance::DockerInstance( const MetaProcess* m )
   : ProcessImplementation( m )
{
}

DockerInstance::DockerInstance( const DockerInstance& x )
   : ProcessImplementation( x )
{
}

void DockerInstance::Assign( const ProcessImplementation& )
{
}

bool DockerInstance::IsHistoryUpdater( const View& ) const
{
   return false;
}

bool DockerInstance::CanExecuteOn( const View&, String& whyNot ) const
{
   whyNot = "Liberty Docker does not work on images: it opens your tools.";
   return false;
}

bool DockerInstance::CanExecuteGlobal( String& ) const
{
   return true;
}

bool DockerInstance::ExecuteGlobal()
{
   if ( TheDockerInterface != nullptr )
      TheDockerInterface->LaunchStandalone();
   return true;
}

} // pcl
