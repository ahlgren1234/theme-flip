# Theme Flip

Switch themes. Skip DevTools.

A Chrome extension for web developers that emulates the `prefers-color-scheme`
media feature on the active tab.

**[Add to Chrome](https://chromewebstore.google.com/detail/theme-flip/jkfkmhlfcajgkojoialajcdmdddhkoko)** — free in the
Chrome Web Store.

Current version: 1.0.2 ([changelog](CHANGELOG.md)).

## Features

- Switch the active tab between **Light**, **Dark** and **System** from the
  toolbar popup, without opening DevTools or changing your OS setting.
- CSS media queries and `matchMedia()` both follow, including `change` events.
- Each tab has its own mode, which survives reloads.
- The toolbar icon shows the active tab's mode: a sun for Light, a moon for
  Dark, and the combined logo for System.
- Keyboard shortcut to cycle through the modes.

## Installation

Theme Flip needs Chrome 118 or later.

### From the Chrome Web Store (recommended)

Open [Theme Flip in the Chrome Web Store](https://chromewebstore.google.com/detail/theme-flip/jkfkmhlfcajgkojoialajcdmdddhkoko)
and click **Add to Chrome**. Chrome then updates it automatically when a new
version is published in the store.

If you loaded it manually before, remove that copy so you do not run both.

### Manually, from a GitHub release

No build tools are needed.

1. Download `theme-flip-v….zip` from the
   [latest release](https://github.com/ahlgren1234/theme-flip/releases/latest)
   (not "Source code").
2. Extract it into a folder you will keep.
3. Open `chrome://extensions` and turn on **Developer mode**.
4. Click **Load unpacked** and select the extracted folder.

Installed this way, Theme Flip does not update itself. To update, replace the
folder's contents with a newer release and press the reload icon on the
extension card.

### From source

This needs Node.js and pnpm:

```sh
pnpm install
pnpm build
```

Then load the `dist/` folder as in steps 3 and 4 above.

## Keyboard shortcut

**Alt+Shift+L** (**Option+Shift+L** on macOS) cycles the active tab through
**System → Light → Dark → System**. Change it at
`chrome://extensions/shortcuts`. Chrome leaves it unassigned if another
extension already uses those keys.

## Permissions and the debugging banner

Theme Flip requests one permission, `debugger`. Chrome has no other extension
API that can emulate a media feature, so Theme Flip uses the same DevTools
protocol that DevTools itself uses.

**While a tab is emulating, Chrome shows a banner saying that Theme Flip
"started debugging this browser".** This is expected, and an extension cannot
hide it. Choosing **System** on every emulated tab removes it. Pressing
**Cancel** on the banner ends emulation on all tabs.

The permission is powerful: Chrome describes it as access to the page debugger
backend and the ability to read and change all your data on all websites.
Theme Flip uses it only to:

- attach to a tab when you choose Light or Dark for it, and detach on System;
- set the emulated color scheme (`Emulation.setEmulatedMedia`);
- read the scheme the page matches, by evaluating one fixed `matchMedia()`
  expression in an isolated world (`Page.getFrameTree`,
  `Page.createIsolatedWorld`, `Runtime.evaluate`).

To show the right toolbar icon, it also tries that read when you switch tabs or
a tab loads. This does not attach to the tab, and Chrome rejects it unless Theme
Flip is already attached.

## Privacy

See the [Privacy Policy](PRIVACY.md).

- Theme Flip collects no data, has no analytics or backend, and makes no network
  requests.
- It stores nothing.
- It reads nothing from a page except whether it matches the dark color scheme.
- Errors and debugger detachments are logged to the local extension console only.

The popup footer links to the author's website and GitHub. They open only when
you click them.

## Development

```sh
pnpm install
pnpm typecheck
pnpm build         # output in dist/
```

After rebuilding, press the reload icon on the extension card.

### Tests

```sh
pnpm test          # unit tests with a fake chrome.debugger
pnpm test:browser  # the packaged extension in headless Chrome
```

`test:browser` runs `google-chrome-stable`; set `CHROME` to use another binary.
Set `SCREENSHOTS` to an existing folder to save light and dark popup images.
GitHub Actions runs all of these on pull requests and on `main`.

### Packaging a release

```sh
pnpm package       # release/theme-flip-v<version>.zip
```

This builds and packs everything in `dist/`, and fails if a file referenced by
the manifest, a page, a stylesheet or a script is not there. The unit tests also
check the toolbar icons, whose paths are built at run time. The same build output
always gives a byte-identical ZIP. Upload that file, unchanged, to the GitHub
release and the Chrome Web Store.

To build it on GitHub instead, run the **Release package** workflow from the
Actions tab. It tests the ZIP, prints its SHA-256 and offers it as a download. It
creates no tag or release.

### How the popup knows the active mode

Nothing is stored. On open, the popup asks Chrome about the active tab:

- Theme Flip has no debugger session on the tab: **System**.
- It has a session: **Light** or **Dark**, read from what the page currently
  matches. The read runs in an isolated world, so page scripts cannot fake it.
- Chrome refuses access, or the page does not answer within a second: nothing is
  selected and the popup says why.

`chrome.debugger.getTargets()` is not used: its `attached` flag is also true for
other debugger clients, and it says nothing about emulation.

### Icons

The sources are the SVG files in `public/icons/`. The PNG files are committed, so
building needs nothing extra. After editing an SVG, run `pnpm icons`, which
needs `rsvg-convert` (librsvg).

`system-128.png` is the exception: it is the padded
[Chrome Web Store icon](marketing/chrome-web-store/README.md), copied by
`pnpm icons`. After editing the logo, regenerate the store graphics first.

### Manual testing

Serve the test page:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory test
```

Open <http://127.0.0.1:8000/> and open the Theme Flip popup from the toolbar.

| Step | Action | Expected |
| --- | --- | --- |
| 1 | Click **Dark** | Dark page; CSS and `matchMedia()` both say `dark`; a debugging banner appears |
| 2 | Click **Light** | Light page; both say `light / no match`; change counter goes up |
| 3 | Click **Dark**, close the popup, wait a minute | Page stays dark |
| 4 | Reload the page | Page stays dark |
| 5 | Click **System** | Page follows the OS setting; banner goes away |
| 6 | Click **System** again | No error |
| 7 | Click **Dark**, then **Cancel** on the banner | Page follows the OS setting |
| 8 | Click **Dark** again | Works again after the cancel |
| 9 | Open DevTools, then use the buttons | Buttons work, or the popup shows an error |
| 10 | Open `chrome://version` and open the popup | Nothing selected; an error is shown |
| 11 | Apply **Dark** in two tabs, click **System** in one | The other tab stays dark |
| 12 | After each of steps 1, 5 and 7, reopen the popup | The selected card matches the tab |
| 13 | Use **Tab**, arrow keys and **Space** in the popup | Focus is visible; the arrows select and apply |
| 14 | Activate each footer link | It opens in a new tab |
| 15 | Press **Alt+Shift+L** three times | Light, Dark, System; the toolbar icon follows |
| 16 | Apply **Dark**, switch tabs and back, then reload | Each tab shows its own icon |
| 17 | Apply **Dark** in two tabs, then **Cancel** on the banner | Both icons return to System |
| 18 | View the toolbar in a light and a dark browser theme | All three icons are readable |

To check against the OS setting, run steps 1 to 5 with the OS in light mode and
again in dark mode.

To see service worker logs, click **service worker** on the extension card. Note
that an open inspector keeps the worker alive, so close it for step 3.

## Website

The product page in `docs/` is plain HTML, CSS and JavaScript, meant for GitHub
Pages (`main`, `/docs`). To preview it:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

[PRIVACY.md](PRIVACY.md) is the only source of the privacy policy. After editing
it, run `pnpm privacy` to regenerate `docs/privacy/index.html`, and check the
summary in `docs/index.html`. `pnpm test` fails if the two are out of step.

`docs/assets/popup.png` is a screenshot of the real popup. After changing the
popup, run `SCREENSHOTS=<folder> pnpm test:browser` and copy `popup-light.png`
from that folder over it.

After editing `docs/assets/og.svg`, regenerate the social image with
`rsvg-convert docs/assets/og.svg -o docs/assets/og.png`.

## Known limitations

- The debugging banner cannot be hidden while emulating (see
  [above](#permissions-and-the-debugging-banner)).
- Emulation does not survive closing the tab, restarting Chrome or reloading the
  extension.
- Only `prefers-color-scheme` is emulated. A site with its own theme switch may
  ignore it.
- Restricted pages such as `chrome://` and the Chrome Web Store cannot be
  emulated.
- `file://` pages need **Allow access to file URLs** enabled for the extension.
- **System** means Theme Flip is not overriding the tab. An emulation set in
  DevTools is not detected while Theme Flip is not attached.
- While Theme Flip is emulating, the popup shows what the page matches, even if
  another tool changed it.
- A page that is busy or showing a dialog may leave nothing selected, and may
  delay a requested change until it responds.
- Arrow keys apply each card they move to, as with any radio group.
- The shortcut reports no errors. On a restricted page it does nothing.
- When the mode cannot be read, the toolbar shows the System logo and the title
  drops the mode name.
- The toolbar icon can lag while a page loads, and does not notice another tool
  changing the emulation until the tab is switched or reloaded.
- Cross-origin iframes that run in their own process may keep the system value.
- Chrome only; other browsers are untested.
