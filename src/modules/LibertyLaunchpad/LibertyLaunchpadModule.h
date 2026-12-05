// Liberty Launchpad module - free and open source (MIT)
// https://github.com/Libertyastrouk/Liberty-PixInsight-Tools

#ifndef __LibertyLaunchpadModule_h
#define __LibertyLaunchpadModule_h

#include <pcl/MetaModule.h>

namespace pcl
{

class LibertyLaunchpadModule : public MetaModule
{
public:

   LibertyLaunchpadModule();

   const char* Version() const override;
   IsoString Name() const override;
   String Description() const override;
   String Company() const override;
   String Author() const override;
   String Copyright() const override;
   String TradeMarks() const override;
   String OriginalFileName() const override;
   void GetReleaseDate( int& year, int& month, int& day ) const override;
   void OnLoad() override;
};

} // pcl

#endif
