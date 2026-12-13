# Handoff: phase-8 / frontend / form-errors

- Date: 2026-12-13
- Branch / worktree: main (uncommitted working tree; `.git/index.lock` creation is blocked in the sandbox)
- Commits (hashes + messages): Pending host commit

## What was done

- Added `noValidate` and custom inline per-field validation (`aria-invalid`, `aria-describedby`, `role="alert"`, focus-first-invalid-field, and clear-on-type) to `LoginPage.jsx`, `RegisterPage.jsx`, and `ChangePasswordPage.jsx`, replacing native browser validation tooltips.
- Extracted shared email validation and password policy rules into `client/src/features/auth/auth-validation.js`, and upgraded `PasswordField.jsx` to support inline `error` messages, `inputRef`, and `PasswordChecklist` reuse on both `RegisterPage.jsx` and `ChangePasswordPage.jsx`.
- Eliminated the double rectangular focus outline on form inputs and standardized `.form-input`, `.form-input.is-invalid`, `.form-field-error`, `.form-error-banner`, and `.auth-submit-button` across `LoginPage.jsx`, `RegisterPage.jsx`, `ChangePasswordPage.jsx`, `EventForm.jsx`, `AddSeatsForm.jsx`, and `appearance.css` for both light and dark modes.

## Tests (real command output summary)

- Command: `npm test --prefix client -- --maxWorkers=2`
- Passed / failed / skipped: 14 test files passed (86 tests passed, 0 failed, 0 skipped)
- Command: `npm run lint` -> exited with code 0
- Command: `npx prettier --write` on modified files -> exited with code 0
- Command: `docker compose up -d --build client` -> rebuilt and restarted `tddkata-client-1`

## Contracts changed (OpenAPI, event schemas, migrations)

- None.

## Open questions / risks

- None.

## What the next agent must do

- Stage and commit changes on the host if git commits are desired.

## Files touched (must be within own ownership)

- `client/src/features/auth/auth-validation.js`
- `client/src/features/auth/PasswordField.jsx`
- `client/src/features/auth/pages/LoginPage.jsx`
- `client/src/features/auth/pages/RegisterPage.jsx`
- `client/src/features/auth/pages/ChangePasswordPage.jsx`
- `client/src/features/auth/__tests__/auth-flows.test.jsx`
- `client/src/features/admin/EventForm.jsx`
- `client/src/features/admin/AddSeatsForm.jsx`
- `client/src/appearance.css`
- `docs/handoffs/phase-8-frontend-form-errors.md`
