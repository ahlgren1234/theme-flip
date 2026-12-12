# Changelog

This project follows [Semantic Versioning](https://semver.org/).

## 1.0.1 - 2026-12-12

### Changed

- The 128×128 extension icon has transparent padding around the logo, as the
  Chrome Web Store asks. Toolbar icons and the popup are unchanged.

## 1.0.0 - 2026-12-12

First release.

### Added

- Emulate `prefers-color-scheme` as light or dark on the active tab, or follow
  the system setting, without opening DevTools.
- Popup that shows the active tab's mode, in light and dark appearances.
- Toolbar icon and title that follow each tab's mode.
- Keyboard shortcut (Alt+Shift+L) to cycle System, Light and Dark.
