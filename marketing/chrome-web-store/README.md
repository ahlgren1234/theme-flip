# Chrome Web Store graphics

| File | Size | Format |
| --- | --- | --- |
| `assets/screenshot-1-popup.png` | 1280×800 | 24-bit PNG |
| `assets/screenshot-2-light-dark.png` | 1280×800 | 24-bit PNG |
| `assets/screenshot-3-shortcut.png` | 1280×800 | 24-bit PNG |
| `assets/promo-small-440x280.png` | 440×280 | 24-bit PNG |
| `assets/store-icon-128.png` | 128×128 | PNG with alpha, 96×96 artwork |

## Regenerate

From the repository root:

```sh
pnpm install
pnpm build
node marketing/chrome-web-store/generate.mjs
```

Needs Chrome (set `CHROME` for another binary) and ImageMagick (`magick`). Text
uses Liberation Sans and the code sample uses JetBrainsMono Nerd Font; with
other fonts installed the output differs slightly.

Preview by opening `preview.html` in a browser.

`assets/store-icon-128.png` is also the extension's packaged 128px icon. After
regenerating it, run `pnpm icons` to copy it to `public/icons/system-128.png`.

## Sources

- `generate.mjs` captures the built extension and renders the layouts.
- `compose.html` holds the layouts; `compose.html#popup`, `#compare`,
  `#shortcut`, `#promo` and `#icon` open them one at a time.
- `sample.html` is the page shown in the screenshots.
- `captures/` holds the raw captures, rewritten on each run.

## What is real and what is drawn

The popup, the page in each mode and the toolbar icons come from the extension
running in headless Chrome. The window frame, address bar (`localhost:3000`),
popup placement, keycaps and captions are drawn. The sample page was written for
these graphics. Chrome's debugging banner is not pictured; screenshot 1 says so.

The popup runs in a tab during capture, with its "active tab" pointed at the
sample page. The shortcut is triggered through its command event, because
headless Chrome cannot receive the key press.

## Store requirements

Checked on 2026-12-12 against
[Supplying images](https://developer.chrome.com/docs/webstore/images) and
[Listing information](https://developer.chrome.com/docs/webstore/cws-dashboard-listing):

- Screenshots: 1 to 5, 1280×800 or 640×400, square corners, no padding. The
  store downscales them to 640×400.
- Small promo tile: 440×280, PNG or JPEG. Little text, fills the whole area.
- Icon: 128×128 PNG, 96×96 artwork with 16px transparent padding.
- Marquee tile (1400×560): optional, not made.
