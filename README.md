# Liberty PixInsight Tools

Free and open-source tools for [PixInsight](https://pixinsight.com/) by Liberty Astro. Add one repository and you get them all (see [Install](#install)). Everything is under **Script > Liberty**.

| Tool | What it does |
|---|---|
| **Docker Manager** | Your favourite processes, scripts and recipes in your own groups, one click away. |
| **Signature** | Puts your name, logo and an info line (target, total exposure, telescope, camera, date) on a copy of your finished picture, and saves it at the right size for Facebook, Instagram, Astrobin or YouTube. Choose from handwriting, calligraphy and old sign-writing fonts (13 free fonts come with it: press **More fonts...**), ready-made looks, any colour for each line, with a live preview. |
| **Recipes** | Records the steps you did on one picture and replays them on the next picture, or on every open picture, with one click. Recipes can go on the Docker as buttons. **Remember Steps** (Script > Liberty > Remember Steps) saves what you have done so you can keep working and make the recipe later. |
| **Before and After** | Makes a side-by-side, top-and-bottom or split comparison of your stack and your finished picture, with labels. A dark (unstretched) stack is brightened so it can be seen. |
| **Liberty Prep** | One click to tidy a fresh stack from a smart telescope or any camera: crops the black edges, removes the gradient, balances the colour, takes out the green tint and gives a good starting stretch. Works on a copy, and every step can be undone. |
| **Session Report** | Reads your stack or a folder of light frames and writes the target, total exposure, frames per filter, dates, telescope, camera and image scale, ready to paste into a post. |

None of the tools change your original picture unless you ask them to.

## Liberty Docker

*Liberty Docker was called Liberty Launchpad before version 1.2.0. Updating moves your saved groups across by itself.*

Put the PixInsight processes and scripts you use most into your own groups, and open them with one click.

* **Docker Manager** (Script > Liberty > Docker Manager) lists every process and script in your PixInsight, with search. Tick the tools you want, then sort them into groups such as Main, Stretching or Noise, in any order. There is no limit on how many you add.
* **Workspace icons (optional, off by default):** the Manager can also place your processes as icons down the side of the workspace, group by group. Double-click an icon to open that process.
* **Desktop shortcut (Windows):** "Make desktop shortcut" creates a shortcut that starts PixInsight with your process icons already in place.

### Side panel (coming soon)

A C++ module, in `src/modules/LibertyDocker`, shows your groups in a box that stays open down the side of PixInsight. It opens by itself when PixInsight starts, folds groups away when you click their heading, has a Find box and a gear button that opens the Manager, and updates by itself when you save in the Manager.

PixInsight only loads modules signed by a Certified PixInsight Developer, so the side panel will be added to the update repository once its signing certificate is issued. Developers can build it from source with PCL and Visual C++ 2022.

## Install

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
* The other tools keep their settings and your recipes in `%LOCALAPPDATA%\LibertyTools` on Windows, or in `~/.LibertyTools` on macOS and Linux.

## Licence

MIT. See [LICENSE](LICENSE).

The fonts in `src/scripts/Liberty/LibertySignature/fonts` are by their own authors and come from [Google Fonts](https://fonts.google.com). They are under the SIL Open Font Licence 1.1; each family's licence is beside it in that folder.
