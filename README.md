# Theme Flip

Switch themes. Skip DevTools.

A Chrome extension for web developers that emulates the `prefers-color-scheme`
media feature on the active tab. This is a proof of concept.

## Build

Requires Node.js, pnpm and Chrome 118 or later.

```sh
pnpm install
pnpm typecheck
pnpm build
```

## Test

```sh
pnpm test          # unit tests with a fake chrome.debugger
pnpm test:browser  # the built extension in headless Chrome
```

`test:browser` runs `google-chrome-stable`; set `CHROME` to use another binary.
Set `SCREENSHOTS` to an existing folder to save light and dark popup images.

## How the popup knows the active mode

Nothing is stored. On open, the popup asks Chrome about the active tab:

- Theme Flip has no debugger session on the tab: **System**.
- It has a session: **Light** or **Dark**, read from what the page currently
  matches. The read runs in an isolated world, so page scripts cannot fake it.
- Chrome refuses access, or the page does not answer within a second: nothing is
  selected and the popup says why.

`chrome.debugger.getTargets()` is not used: its `attached` flag is also true for
other debugger clients, and it says nothing about emulation.

## Load the extension

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select the `dist/` folder.

After rebuilding, press the reload icon on the extension card.

## Keyboard shortcut

**Alt+Shift+L** (**Option+Shift+L** on macOS) cycles the active tab through
**System → Light → Dark → System**. Change it at
`chrome://extensions/shortcuts`. Chrome leaves it unassigned if another
extension already uses those keys.

The toolbar icon shows the active tab's mode: a sun for Light, a moon for Dark,
and the combined logo for System.

## Icons

The sources are the SVG files in `public/icons/`. The PNG files are committed, so
building needs nothing extra. After editing an SVG, run `pnpm icons`, which
needs `rsvg-convert` (librsvg).

## Manual testing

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

## Known limitations

- Chrome shows a "started debugging this browser" banner while emulating.
  Cancelling it ends emulation on every tab.
- Restricted pages such as `chrome://` and the Chrome Web Store cannot be
  emulated.
- `file://` pages need **Allow access to file URLs** enabled for the extension.
- **System** means Theme Flip is not overriding the tab. An emulation set in
  DevTools is not detected while Theme Flip is not attached.
- While Theme Flip is emulating, the popup shows what the page matches, even if
  another tool changed it.
- A page that is busy or showing a dialog may leave nothing selected.
- Arrow keys apply each card they move to, as with any radio group.
- The shortcut reports no errors. On a restricted page it does nothing.
- When the mode cannot be read, the toolbar shows the System logo and the title
  drops the mode name.
- The toolbar icon can lag while a page loads, and does not notice another tool
  changing the emulation until the tab is switched or reloaded.
- Cross-origin iframes that run in their own process may keep the system value.
- Chrome only; other browsers are untested.
