# UI 0.13.11

Date: 1 December 2026. Requires Core 1.18.59 or later (unchanged).

## What changes for you

This release applies one forms rule across Core's own screens and gives modules the parts to follow it.

- **Preferences has one Save bar.** The Save button no longer sits in the page header. A bar at the bottom says what it saves: "Save preferences (theme, text size, menu and dashboards)". It appears when something changed, with a Discard button. Reset all stays in the header.
- **Required fields are marked.** A small star (and hidden text for screen readers) follows the label in: Create user (Username, Initial password), the API key editor (Name, Owner), the client, site and sign-in provider dialogs. In Create user and the client and site dialogs, Save is off while a required field is empty and its hover text names the field. The API key editor checks the name when you press Save.
- **A refused field shows why.** When Core or Tactical refuses a save with a 400, the field gets a red border and its reason under it. Before this, the client, site and custom-field dialogs showed the error on the page behind the dialog, where you could not see it.
- **A refused key with no field is named.** The form's own error line reads, for example, "Also refused: colour (Not a colour.). This page has no field for it."
- **Engineer Console web address length follows Core.** The card now checks the address against the maximum Core reports (it was fixed at 300). A 301 to 400 character `https://` address is accepted when Core reports 400, and 401 is refused. This closes the held Low from the 0.13.10 review.

## For module developers

All additive. No registry, runtime helper or `api()` behaviour changes.

- `FormRow` has an optional `required` prop. A row that shows an `error` now turns its control border red (CSS only; the markup is the same). Rows that pass neither render as before.
- New `FormSaveBar` in `context.components` (props `label`, `dirty`, `saving`, `canSave`, `disabledReason`, `summary`; events `save`, `discard`).
- New frozen `context.forms` with `fieldErrors(error, { fields })` and `missingRequired(values, names)`. `registerPublic` gets neither. A module on an older UI sees `context.forms` as `undefined`: feature-check it. Documented in `docs/module-components.md` and `docs/ui-design-standards.md` section 7.
- Modules that use `FormRow` today (agent-management, backups, reportmanager, scriptmanager) need no change.

## Assumptions

- A required field shows a star, not a coloured box, to keep the current look.
- A refused field gets the existing `--danger` border and its reason. The browser never blocks Save for a rule only Core can judge.
- The red border on a `FormRow` uses `:has()` in CSS, so FormRow's own markup and its existing test stay as they were.
- The Theme label on Preferences keeps its text "(saved when you press Save preferences)", because the bar's label still starts with those words and an earlier test pins the text. The label is now true for the bar, not a workaround.
- Forms that already keep Save under their own fields are unchanged: RuntimeSettingsCard's cards, SessionSecurityPanel, AccountSecurityPanel, LicensingCard, TacticalUiPreferencesCard, SchedulerSettingsView, StorageView.
- Custom fields on a client or site: Tactical's refused keys are not field names we know, so a refusal appears in the dialog's error line, not on one input.
- `tests/shared-kit-0.12.114.mjs` and `tests/filter-editor-binding-0.12.116.mjs` change by design: the registry now lists FormSaveBar (membership only). No other assertion was relaxed. Four existing guards also shaped the code, not the tests: the SSO dialog markup stays under its size window (small `RequiredMark` and `FieldError` parts), the API key Save button keeps its `disabled` rule, `saveSiteEdit` keeps its shape, and no CSS outside the SearchSelect block names `.tt-error`.
- The brand board rule text (`docs/ui-brand-board`) was edited outside this package because Johan asked for it in this run. It is not part of this commit.
- Not done here: the contract row text for the new parts (Core's export), the review-checklist line (needs Johan's sign-off), and each module's own forms (each module's next patch).

## Checks

Release test: `tests/release-0.13.11.mjs`. New tests: `tests/form-rules-0.13.11.mjs`, `tests/console-ui-url-maximum-0.13.11.mjs`. The 0.13.10 notes moved to `docs/releases/`.

## Dev-server checklist

1. Open Preferences. PASS: no Save button in the header. Change the text size: a bar appears at the bottom reading "Save preferences (theme, text size, menu and dashboards)". Press it: "Preferences saved." and the bar goes away. FAIL: a header Save, or no bar. Send back: a screenshot.
2. Settings, Users, Add user. PASS: Username and Initial password show a star, and Create user is off with a hover text naming the empty field. Enter a username that already exists and a password: the Username field turns red with Tactical's reason. FAIL: only a message at the top of the page.
3. Clients, New client, enter a name with the character `|`. PASS: the refusal shows inside the dialog, with the Client name field marked. FAIL: the message only shows behind the dialog.
4. Settings, Runtime settings, Console web address: type a 350 character `https://` address (when Core reports 400). PASS: it saves. At 401 characters the card refuses it. FAIL: refused at 301.
