# Theme Flip

Chrome extension (Manifest V3) that emulates `prefers-color-scheme` on the
active tab through `chrome.debugger`. See README.md for build and testing.

## Commands

- `pnpm install`
- `pnpm typecheck`
- `pnpm build` (output in `dist/`)
- `pnpm test` (unit tests)
- `pnpm test:browser` (the packaged ZIP in headless Chrome; needs Chrome installed)
- `pnpm package` (release ZIP in `release/`)
- `pnpm icons` (regenerate PNGs after editing `public/icons/*.svg`)

## Rules

- TypeScript in strict mode; vanilla HTML and CSS; no frameworks.
- No backend, analytics or extra permissions.
- Keep changes small. Do not add features that were not asked for.
- Do not commit to `main`, merge or publish without being asked.
