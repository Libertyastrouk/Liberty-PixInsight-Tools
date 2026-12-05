# Liberty PixInsight Tools

Free and open-source tools for [PixInsight](https://pixinsight.com/).

## Liberty Docker

*Liberty Docker was called Liberty Launchpad before version 1.2.0. Updating moves your saved groups across by itself.*

Put the PixInsight processes and scripts you use most into your own groups, and open them with one click.

* **Docker Manager** (Script > Liberty > Docker Manager) lists every process and script in your PixInsight, with search. Tick the tools you want, then sort them into groups such as Main, Stretching or Noise, in any order. There is no limit on how many you add.
* **Liberty Docker** (Script > Liberty > Liberty Docker) opens a tidy window with your groups, each tool shown as a tile with its own icon. Click a tile to open that process or run that script.
* **Workspace icons (optional, off by default):** the Manager can also place your processes as icons down the side of the workspace, group by group. Double-click an icon to open that process.
* **Desktop shortcut (Windows):** "Make desktop shortcut" creates a shortcut that starts PixInsight with your process icons already in place.

### Side panel (coming soon)

A C++ module, in `src/modules/LibertyDocker`, shows your groups in a box that stays open down the side of PixInsight. It opens by itself when PixInsight starts, folds groups away when you click their heading, has a Find box and a gear button that opens the Manager, and updates by itself when you save in the Manager.

PixInsight only loads modules signed by a Certified PixInsight Developer, so the side panel will be added to the update repository once its signing certificate is issued. Developers can build it from source with PCL and Visual C++ 2022.

### Install

1. In PixInsight, open **Resources > Updates > Manage Repositories** and click **Add**.
2. Enter this address, including the `/` at the end:

   ```
   https://raw.githubusercontent.com/Libertyastrouk/Liberty-PixInsight-Tools/main/repository/
   ```

3. Run **Resources > Updates > Check for Updates**, install the update, and restart PixInsight.

### Notes

* PixInsight does not let scripts delete process icons. When you save, the Manager adds icons only for tools that are not on the workspace yet. To remove an icon, right-click it and choose Delete.
* Blink, Statistics and NetworkService can only be opened from the Process menu, so they are not listed.
* Your docker is saved in `%LOCALAPPDATA%\LibertyDocker` on Windows, or in `~/.LibertyDocker` on macOS and Linux.

## Licence

MIT. See [LICENSE](LICENSE).
