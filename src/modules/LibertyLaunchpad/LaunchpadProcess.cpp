// Liberty Launchpad module - free and open source (MIT)

#include "LaunchpadProcess.h"
#include "LaunchpadIcon.h"
#include "LaunchpadInstance.h"
#include "LaunchpadInterface.h"

namespace pcl
{

LaunchpadProcess* TheLaunchpadProcess = nullptr;

LaunchpadProcess::LaunchpadProcess()
{
   TheLaunchpadProcess = this;
}

IsoString LaunchpadProcess::Id() const
{
   return "LibertyLaunchpad";
}

IsoString LaunchpadProcess::Category() const
{
   return "Liberty";
}

uint32 LaunchpadProcess::Version() const
{
   return 0x100;
}

String LaunchpadProcess::Description() const
{
   return "<html><p>Liberty Launchpad keeps your favourite processes and scripts in a box down the "
          "side of PixInsight, sorted into your own groups. Click a tool to open it. Use the "
          "gear button (Script &gt; Liberty &gt; Launchpad Manager) to choose your tools.</p></html>";
}

IsoString LaunchpadProcess::IconImageSVG() const
{
   return LAUNCHPAD_ICON_SVG;
}

ProcessInterface* LaunchpadProcess::DefaultInterface() const
{
   return TheLaunchpadInterface;
}

ProcessImplementation* LaunchpadProcess::Create() const
{
   return new LaunchpadInstance( this );
}

ProcessImplementation* LaunchpadProcess::Clone( const ProcessImplementation& p ) const
{
   const LaunchpadInstance* instance = dynamic_cast<const LaunchpadInstance*>( &p );
   return (instance != nullptr) ? new LaunchpadInstance( *instance ) : nullptr;
}

bool LaunchpadProcess::PrefersGlobalExecution() const
{
   return true;
}

} // pcl
