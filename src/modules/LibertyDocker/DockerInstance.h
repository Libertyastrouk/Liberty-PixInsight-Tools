// Liberty Docker module - free and open source (MIT)

#ifndef __DockerInstance_h
#define __DockerInstance_h

#include <pcl/ProcessImplementation.h>

namespace pcl
{

// The docker has no parameters: an instance only opens the box.
class DockerInstance : public ProcessImplementation
{
public:

   DockerInstance( const MetaProcess* );
   DockerInstance( const DockerInstance& );

   void Assign( const ProcessImplementation& ) override;
   bool IsHistoryUpdater( const View& ) const override;
   bool CanExecuteOn( const View&, String& whyNot ) const override;
   bool CanExecuteGlobal( String& whyNot ) const override;
   bool ExecuteGlobal() override;
};

} // pcl

#endif
