// Liberty Launchpad module - free and open source (MIT)

#ifndef __LaunchpadInstance_h
#define __LaunchpadInstance_h

#include <pcl/ProcessImplementation.h>

namespace pcl
{

// The launchpad has no parameters: an instance only opens the box.
class LaunchpadInstance : public ProcessImplementation
{
public:

   LaunchpadInstance( const MetaProcess* );
   LaunchpadInstance( const LaunchpadInstance& );

   void Assign( const ProcessImplementation& ) override;
   bool IsHistoryUpdater( const View& ) const override;
   bool CanExecuteOn( const View&, String& whyNot ) const override;
   bool CanExecuteGlobal( String& whyNot ) const override;
   bool ExecuteGlobal() override;
};

} // pcl

#endif
