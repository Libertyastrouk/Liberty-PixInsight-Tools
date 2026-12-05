// Liberty Docker module - free and open source (MIT)

#ifndef __DockerProcess_h
#define __DockerProcess_h

#include <pcl/MetaProcess.h>

namespace pcl
{

class DockerProcess : public MetaProcess
{
public:

   DockerProcess();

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
extern DockerProcess* TheDockerProcess;
PCL_END_LOCAL

} // pcl

#endif
