# Liberty PixInsight Tools

Free and open-source tools for [PixInsight](https://pixinsight.com/).

## Liberty Launchpad

Put the PixInsight processes and scripts you use most into your own groups, and open them with one click.

* **Launchpad Manager** (Script > Liberty > Launchpad Manager) lists every process and script in your PixInsight, with search. Tick the tools you want, then sort them into groups such as Main, Stretching or Noise, in any order. There is no limit on how many you add.
* **Liberty Launchpad** (Script > Liberty > Liberty Launchpad) opens a window with your groups. Click a tool to open it.
* **Workspace icons:** the Manager can also place your tools as process icons down the side of the workspace, under a heading icon for each group. Double-click an icon to open its tool, or double-click a group heading to open the Launchpad window.
* **Desktop shortcut (Windows):** "Make desktop shortcut" creates a shortcut that starts PixInsight with your launchpad icons already in place.

### Install

1. In PixInsight, open **Resources > Updates > Manage Repositories** and click **Add**.
2. Enter this address, including the `/` at the end:

   ```
   https://raw.githubusercontent.com/Libertyastrouk/Liberty-PixInsight-Tools/main/repository/
   ```

3. Run **Resources > Updates > Check for Updates**, install the update, and restart PixInsight.

### Notes

* PixInsight does not let scripts delete process icons. When you save, the Manager adds icons only for tools that are not on the workspace yet. To remove an icon, click it and press Delete.
* Double-clicking a process icon opens that process. Double-clicking a script icon (a group heading, or a script on your launchpad) opens PixInsight's Script panel; click its round **Run** button at the bottom left to start the script. The Launchpad window starts scripts with one click.
* Blink, Statistics and NetworkService can only be opened from the Process menu, so they are not listed.
* Your launchpad is saved in `%LOCALAPPDATA%\LibertyLaunchpad` on Windows, or in `~/.LibertyLaunchpad` on macOS and Linux.

## Licence

MIT. See [LICENSE](LICENSE).
