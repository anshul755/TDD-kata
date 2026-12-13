# Phase 2 frontend handoff for global typography

- Date 2026-12-13
- Branch main
- Test-first commit `131635d`

## What changed

The global stylesheet and Tailwind use Manrope for the site. Form controls inherit the same typeface, and the home and discovery headings use spacing suited to the new font. The Manrope 5.3.2 Latin variable WOFF2 and SIL Open Font License are stored under `client/public/fonts/`. Browser system fonts cover characters outside the subset. The font loads from the deployed client.

## Verification

The initial Playwright run found Segoe UI Variable on the homepage heading and failed. After the client rebuild, Chrome passed the typography test on the homepage and sign-in page and confirmed the local font was loaded. A separate dark-mode home check found no horizontal overflow at 390px and 320px.

`npm.cmd test --prefix client` reported 14 files and 74 tests passed. The Vite production build, the client container health check, ESLint, and changed-file Prettier checks passed.

## Contracts and follow-up

There were no API, event or database contract changes. The typography test is in `tests/e2e/typography.desktop.spec.js`. The implementation is in the client stylesheets and bundled font files.
