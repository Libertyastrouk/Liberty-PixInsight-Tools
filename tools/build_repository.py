"""Builds the PixInsight update repository in repository/.

Run:  py -3 tools/build_repository.py
Makes repository/LibertyDocker-<version>.tar.gz and repository/updates.xri.
PixInsight users add this address in Resources > Updates > Manage Repositories:
    https://raw.githubusercontent.com/Libertyastrouk/Liberty-PixInsight-Tools/main/repository/
"""
import datetime
import hashlib
import io
import re
import tarfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'src' / 'scripts' / 'Liberty' / 'LibertyDocker'
REPO = ROOT / 'repository'

core = (SRC / 'LibertyDockerCore.jsh').read_text(encoding='utf-8')
VERSION = re.search(r'LL\.VERSION = "([^"]+)"', core).group(1)
TODAY = datetime.date.today().strftime('%Y%m%d')


def build_package():
    name = f'LibertyDocker-{VERSION}.tar.gz'
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode='w:gz', format=tarfile.USTAR_FORMAT) as tar:
        for folder in ('src', 'src/scripts', 'src/scripts/Liberty', 'src/scripts/Liberty/LibertyDocker'):
            info = tarfile.TarInfo(folder + '/')
            info.type = tarfile.DIRTYPE
            info.mode = 0o755
            info.mtime = 0
            tar.addfile(info)
        for f in sorted(SRC.iterdir()):
            if f.suffix not in ('.js', '.jsh', '.xsgn', '.svg'):
                continue
            data = f.read_bytes()
            info = tarfile.TarInfo('src/scripts/Liberty/LibertyDocker/' + f.name)
            info.size = len(data)
            info.mode = 0o644
            info.mtime = 0
            tar.addfile(info, io.BytesIO(data))
    data = buf.getvalue()
    for old in REPO.glob('LibertyDocker-*.tar.gz'):
        if old.name != name:
            old.unlink()
    (REPO / name).write_bytes(data)
    return name, hashlib.sha1(data).hexdigest()


def main():
    REPO.mkdir(exist_ok=True)
    name, sha1 = build_package()
    xri = f'''<?xml version="1.0" encoding="UTF-8"?>
<xri version="1.0">
   <description>
      <p>Liberty PixInsight Tools - free and open source scripts for PixInsight.</p>
   </description>
   <platform os="all" arch="noarch" version="1.9.0:1.9.99">
      <package fileName="{name}" sha1="{sha1}" type="script" releaseDate="{TODAY}">
         <title>
            Liberty Docker {VERSION} (was Liberty Launchpad)
         </title>
         <remove>
            src/scripts/Liberty/LibertyDocker/
            src/scripts/Liberty/LibertyLaunchpad/
         </remove>
         <description>
            <p>Liberty Docker {VERSION}: your favourite processes and scripts in your own groups, one click away.</p>
            <p>After installing, open Script &gt; Liberty &gt; Docker Manager to choose your tools.
               Script &gt; Liberty &gt; Liberty Docker opens them.</p>
            <p>Free and open source (MIT licence). https://github.com/Libertyastrouk/Liberty-PixInsight-Tools</p>
         </description>
      </package>
   </platform>
</xri>
'''
    (REPO / 'updates.xri').write_text(xri, encoding='utf-8', newline='\n')
    print(f'built {name} sha1={sha1}')


if __name__ == '__main__':
    main()
