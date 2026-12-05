// Liberty Launchpad module - free and open source (MIT)

#ifndef __LaunchpadProcess_h
#define __LaunchpadProcess_h

#include <pcl/MetaProcess.h>

namespace pcl
{

class LaunchpadProcess : public MetaProcess
{
public:

   LaunchpadProcess();

   IsoString Id() const override;
   IsoString Category() const override;
   uint32 Version() const override;
   String Description() const override;
   IsoString IconImageSVG() const override;
   ProcessInterface* DefaultInterface() const override;
   ProcessImplementation* Create() const override;
   ProcessImplementation* Clone( const ProcessImplementation& ) const override;
   bool PrefersGlobalExecution() const override;
};

PCL_BEGIN_LOCAL
extern LaunchpadProcess* TheLaunchpadProcess;
PCL_END_LOCAL

} // pcl

#endif
