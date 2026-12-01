# UI 0.13.13

Date: 1 December 2026. Requires Core 1.18.61 or later.

## What changes for you

Three gaps left from the forms release (0.13.11) are closed: the forms follow-up.

- **Header theme and Save.** If you pick a theme from the header, My Preferences now shows its Save bar. Save makes that theme permanent. Before, the bar stayed hidden unless you changed something else too.
- **Users.** When Core refuses first name, last name, role, "Account active" or "Block dashboard login", the reason now shows under that field.
- **Sign-in providers.** When Core refuses the name of an existing provider, the reason now shows under the name line.

## For module developers

Nothing changes. No registry, runtime helper, `api()` behaviour or shared form helper is touched. No module uses these three files.

## Assumptions

- Discard does not end a header theme. The header theme stays in effect, so the Save bar stays until you press Save or pick the saved theme again.
- Save is unchanged. It saves the theme in the select and ends the header theme.
- The Core requirement rises to 1.18.61 only to record the Core this was tested against. No new Core route is used.
- `tests/release-0.13.13.mjs` replaces `release-0.13.12.mjs` in the same place in the test list. The new test is appended under 0.13.13. The 0.13.12 notes moved to `docs/releases/`.

## Checks

Release test: `tests/release-0.13.13.mjs`. New test: `tests/form-follow-up-0.13.13.mjs`. `tests/form-rules-0.13.11.mjs` is unchanged.

## Dev-server checklist

1. Open My Preferences. Choose a different theme from the header menu. PASS: the Save bar appears. FAIL: no bar.
2. Press Save. PASS: the bar goes and the theme is still in place after a refresh. FAIL: the old theme returns.
3. Choose another header theme, then Discard. PASS: the bar stays and the theme stays. FAIL: the bar goes with an unsaved theme.
4. In Users, edit a user and clear nothing, but make Core refuse a field (for example a role Core rejects). PASS: the reason shows under that field. FAIL: only the general line shows.
5. In sign-in providers, edit a provider and cause a refused name. PASS: the reason shows under the name line. FAIL: no reason shown. Send back: the sentence you saw.
