"""Builds the PixInsight update repository in repository/.

Run:  py -3 tools/build_repository.py
Makes repository/LibertyTools-<version>.tar.gz (every Liberty script) and repository/updates.xri.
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
LIBERTY = ROOT / 'src' / 'scripts' / 'Liberty'
REPO = ROOT / 'repository'

common = (LIBERTY / 'LibertyCommon' / 'LibertyCommon.jsh').read_text(encoding='utf-8')
VERSION = re.search(r'LC\.VERSION = "([^"]+)"', common).group(1)
docker = (LIBERTY / 'LibertyDocker' / 'LibertyDockerCore.jsh').read_text(encoding='utf-8')
assert re.search(r'LL\.VERSION = "([^"]+)"', docker).group(1) == VERSION, 'LL.VERSION and LC.VERSION differ'
TODAY = datetime.date.today().strftime('%Y%m%d')

# Every folder under src/scripts/Liberty is one tool.
TOOLS = sorted(d.name for d in LIBERTY.iterdir() if d.is_dir())


def add_dir(tar, name):
    info = tarfile.TarInfo(name + '/')
    info.type = tarfile.DIRTYPE
    info.mode = 0o755
    info.mtime = 0
    tar.addfile(info)


def add_file(tar, name, path):
    data = path.read_bytes()
    info = tarfile.TarInfo(name)
    info.size = len(data)
    info.mode = 0o644
    info.mtime = 0
    tar.addfile(info, io.BytesIO(data))


def build_package():
    name = f'LibertyTools-{VERSION}.tar.gz'
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode='w:gz', format=tarfile.USTAR_FORMAT) as tar:
        for folder in ('src', 'src/scripts', 'src/scripts/Liberty'):
            add_dir(tar, folder)
        for tool in TOOLS:
            add_dir(tar, f'src/scripts/Liberty/{tool}')
            for f in sorted((LIBERTY / tool).iterdir()):
                if f.is_dir() and f.name == 'fonts':
                    # Free fonts (SIL OFL) used by Liberty Signature, with their licences.
                    add_dir(tar, f'src/scripts/Liberty/{tool}/fonts')
                    for g in sorted(f.iterdir()):
                        if g.suffix in ('.ttf', '.txt'):
                            add_file(tar, f'src/scripts/Liberty/{tool}/fonts/{g.name}', g)
                    continue
                if f.suffix not in ('.js', '.jsh', '.xsgn', '.svg'):
                    continue
                add_file(tar, f'src/scripts/Liberty/{tool}/{f.name}', f)
    data = buf.getvalue()
    for old in list(REPO.glob('LibertyTools-*.tar.gz')) + list(REPO.glob('LibertyDocker-*.tar.gz')):
        if old.name != name:
            old.unlink()
    (REPO / name).write_bytes(data)
    return name, hashlib.sha1(data).hexdigest()


def main():
    REPO.mkdir(exist_ok=True)
    name, sha1 = build_package()
    removes = '\n'.join(f'            src/scripts/Liberty/{t}/' for t in TOOLS + ['LibertyLaunchpad', 'LibertySeestarPrep'])
    xri = f'''<?xml version="1.0" encoding="UTF-8"?>
<xri version="1.0">
   <description>
      <p>Liberty PixInsight Tools - free and open source tools for PixInsight by Liberty Astro.</p>
   </description>
   <platform os="all" arch="noarch" version="1.9.0:1.9.99">
      <package fileName="{name}" sha1="{sha1}" type="script" releaseDate="{TODAY}">
         <title>
            Liberty Tools {VERSION}
         </title>
         <remove>
{removes}
         </remove>
         <description>
            <p>Liberty Tools {VERSION}, all under Script &gt; Liberty:</p>
            <ul>
               <li>Docker Manager - your favourite processes, scripts and recipes in your own groups.</li>
               <li>Signature - your name, logo and session details on a finished picture, saved for the web.</li>
               <li>Recipes - record the steps you did on one picture and replay them on the next.</li>
               <li>Before and After - side-by-side or split comparisons with labels.</li>
               <li>Liberty Prep - crop black edges, remove the gradient, fix the colour and stretch in one click.</li>
               <li>Session Report - total exposure, frames per filter and dates, ready to paste into a post.</li>
            </ul>
            <p>New in 1.4.0: Signature has handwriting, calligraphy and old sign-writing fonts (13 free fonts, installed with "More fonts..."), ready-made looks, a colour for each line and a live preview. Recipes remember the steps you did (Remember Steps) so you can keep working and make a recipe later. Before and After lines up a cropped picture with the stack. Liberty Prep balances stretched pictures too. Session Report counts stacks once and writes SHO, HOO and LRGB. The Docker opens tools with one click.</p>
            <p>Free and open source (MIT licence). https://github.com/Libertyastrouk/Liberty-PixInsight-Tools</p>
         </description>
      </package>
   </platform>
</xri>
'''
    (REPO / 'updates.xri').write_text(xri, encoding='utf-8', newline='\n')
    print(f'built {name} sha1={sha1} tools={TOOLS}')


if __name__ == '__main__':
    main()
