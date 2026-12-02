# UI 0.13.14

Date: 2 December 2026. Requires Core 1.18.61 or later.

## What changes for you

The sign-in page now shows a "Sign in with <name>" button for each single sign-on (SSO) provider Tactical has. Add Entra ID or Google on Access > Single sign-on, reload the sign-in page, and its button is there. Before, no button ever showed, because the page waited for a module to register providers and none does.

- The page asks Tactical which providers it has, the same way Tactical's own login page does. It reads this once when the page opens.
- Remove a provider, or switch SSO off, and the button is gone on the next page load.
- The password form always stays, as in Tactical. If local sign-in is blocked, Tactical refuses the password for everyone except a local superuser.
- The sign-in steps are unchanged. Tactical's identity provider handles any MFA for an SSO account, as in Tactical. Tec-Tac then runs its normal session check.
- If the provider returns an error, you see Tactical's words, "There was an error logging into your provider", and a Back to sign in button.

## For module developers

Nothing breaks. `ssoProviders.register` still works. A module entry whose `provider_id` matches a provider Tactical lists is hidden, so it never shows twice. No module in `modules/` registers one today. No contract, registry or `api()` behaviour changes. `beginTacticalSso` behaves as before.

## Assumptions

- Button text is "Sign in with <provider name from Tactical>". Tactical's page says "Log in with SSO" over a list of names.
- The password form stays visible when Tactical blocks local sign-in. Tactical enforces the block itself, and no unauthenticated read of that setting exists.
- The provider list is read once per page load.
- A provider error shows Tactical's fixed wording, not the provider's own text (kept from 0.12.110).
- No provider icons: the existing look is kept.
- No Core change. Core 1.18.61 is enough.

## Checks

Release test: `tests/release-0.13.14.mjs`. New test: `tests/sso-login-buttons-0.13.14.mjs`. The 0.13.13 notes moved to `docs/releases/`.

## Dev-server checklist

1. Add Entra ID or Google on Access > Single sign-on. Reload the sign-in page. PASS: its button shows. FAIL: no button.
2. Click it and sign in as an existing user. PASS: you land signed in. FAIL: an error.
3. Sign in with an identity Tactical does not know. PASS: Tactical's wording and Back to sign in. FAIL: anything else.
4. Remove the provider and reload. PASS: the button is gone. FAIL: still shown.
5. Use a user with an authenticator. PASS: the provider's own MFA applies. FAIL: Tec-Tac asks for a second code it should not.

Send back: PASS or FAIL for each line.
