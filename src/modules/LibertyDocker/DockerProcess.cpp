// Liberty Docker module - free and open source (MIT)

#include "DockerProcess.h"
#include "DockerIcon.h"
#include "DockerInstance.h"
#include "DockerInterface.h"

namespace pcl
{

DockerProcess* TheDockerProcess = nullptr;

DockerProcess::DockerProcess()
{
   TheDockerProcess = this;
}

IsoString DockerProcess::Id() const
{
   return "LibertyDocker";
}

IsoString DockerProcess::Category() const
{
   return "Liberty";
}

uint32 DockerProcess::Version() const
{
   return 0x100;
}

String DockerProcess::Description() const
{
   return "<html><p>Liberty Docker keeps your favourite processes and scripts in a box down the "
          "side of PixInsight, sorted into your own groups. Click a tool to open it. Use the "
          "gear button (Script &gt; Liberty &gt; Docker Manager) to choose your tools.</p></html>";
}

IsoString DockerProcess::IconImageSVG() const
{
   return DOCKER_ICON_SVG;
}

ProcessInterface* DockerProcess::DefaultInterface() const
{
   return TheDockerInterface;
}

ProcessImplementation* DockerProcess::Create() const
{
   return new DockerInstance( this );
}

ProcessImplementation* DockerProcess::Clone( const ProcessImplementation& p ) const
{
   const DockerInstance* instance = dynamic_cast<const DockerInstance*>( &p );
   return (instance != nullptr) ? new DockerInstance( *instance ) : nullptr;
}

bool DockerProcess::PrefersGlobalExecution() const
{
   return true;
}

} // pcl
