# Theme Flip Privacy Policy

Effective date: December 12, 2026

Theme Flip is a Chrome extension that emulates the `prefers-color-scheme` media
feature on a tab. It does not collect, store, sell or transmit personal data.

## What the extension accesses

Everything below is processed locally, in your browser:

- **Tab IDs and loading status**, to apply your choice to the right tab and keep
  its toolbar icon up to date.
- **Whether a page matches the dark color scheme**, to show the current mode.
- **The page's frame tree**, which Chrome returns with details such as page
  addresses. Theme Flip needs it to run the check above, uses only the main
  frame's ID and does not keep the rest.
- **Errors and debugger detachments**, which are written to the extension's local
  console with the tab ID. Chrome's error messages may mention a page address.

Theme Flip does not read page text, form input, passwords, cookies or browsing
history.

## Why the debugger permission is required

Chrome has no other extension API that can emulate a media feature. The
`debugger` permission gives access to the DevTools protocol.

It is a powerful permission: Chrome describes it as access to the page debugger
backend and the ability to read and change all your data on all websites. Theme
Flip uses it only to:

- attach to a tab when you choose Light or Dark, and detach when you choose
  System;
- set the emulated color scheme;
- check which color scheme the page matches.

The check is also attempted when you switch tabs, when a tab loads and when you
open the popup. It does not attach to the tab, and Chrome rejects it on tabs
Theme Flip is not already attached to.

## How emulation works

When you choose Light or Dark, Theme Flip asks Chrome, through the DevTools
protocol, to report that value of `prefers-color-scheme` to the page. CSS media
queries and `matchMedia()` then follow it. To check the result, Theme Flip
evaluates one fixed `matchMedia()` expression, isolated from the page's scripts.

This all happens inside your browser. Your operating system setting is not
changed. The page's own code can react to the new color scheme, just as it would
if you changed the setting yourself.

## No collection, sharing or tracking

- No personal data is collected, stored, sold, shared or transmitted.
- There are no analytics, tracking or advertising.
- Theme Flip sets no cookies and saves nothing in browser storage.
- There is no backend, and the extension makes no network requests and uses no
  external services.

The popup links to the developer's website and to GitHub. They open only when you
click them, and those sites have their own privacy practices.

## The debugging banner

While Theme Flip is attached to a tab, Chrome shows a banner saying that Theme
Flip "started debugging this browser". Its purpose is to make you aware that an
extension is using the debugger. Theme Flip cannot hide it.

## How to stop emulation

- Choose **System** in the popup, or cycle to it with the keyboard shortcut, on
  each emulated tab.
- Press **Cancel** on the debugging banner to end emulation on all tabs.
- Close the tab, restart Chrome, or disable or remove the extension.

## Chrome Web Store Limited Use

The use of information received from Google APIs will adhere to the Chrome Web
Store User Data Policy, including the Limited Use requirements.

## Changes to this policy

Changes are published in this file, with a new effective date. Its history is
available on GitHub.

## Contact

For questions about this policy, open an issue at
<https://github.com/ahlgren1234/theme-flip/issues>. Issues are public, so do not
include personal or sensitive information.
