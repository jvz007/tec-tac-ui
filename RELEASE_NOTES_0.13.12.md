# UI 0.13.12

Date: 1 December 2026. Requires Core 1.18.60 or later.

## What changes for you

A superuser can now make a new Endpoint Agent installer address from System Configuration.

- A new card, "Installer address", sits under Module licensing. Only a superuser sees it.
- The button "Make a new installer address" asks one plain Yes or No first: "The old address stops working at once. Install commands already copied stop working."
- On Yes, Core makes the new address. The card says so and points you to Endpoint Agent Management, which shows the new address. This page never shows the address itself.
- If Core refuses, you see Core's own sentence. If it could not make the change, the old address still works.

## For module developers

Nothing changes. No registry, runtime helper or `api()` behaviour is touched. No module uses this route.

## Assumptions

- The card gates itself on `context.user.superuser === true`, the same test as the licensing mode. The page is also open to managers, who do not see the card. Core refuses anyone else with 403.
- The Yes/No uses the danger style, like End all sessions.
- The success line shows no address. Endpoint Agent Management reads it from Core.
- `tests/release-0.13.12.mjs` stays in the same place in the test list as earlier release tests, because `tests/test-runner-0.12.117.mjs` pins that position. The new installer address test is appended under 0.13.12.
- The "not available" message on System Configuration now reads `v-if="!allowed"` instead of `v-else`, so the new card can sit after the licensing card without changing the lines earlier tests pin.
- `tests/api-contract-routes-0.12.58-1.mjs` gets the new route added by name (as for earlier Core routes), because the contract export on disk is 1.17.31. Nothing in it was loosened.
- Held for the later forms patch: the Preferences Save bar for an unsaved session theme, and refused fields in the Users and sign-in provider panels.

## Checks

Release test: `tests/release-0.13.12.mjs`. New test: `tests/installer-address-0.13.12.mjs`. The 0.13.11 notes moved to `docs/releases/`.

## Dev-server checklist

1. Sign in as a superuser. Open System Configuration. PASS: an "Installer address" card sits under Module licensing. FAIL: no card.
2. Sign in as a manager who is not a superuser. PASS: no Installer address card. FAIL: the card shows.
3. Press "Make a new installer address", then No. PASS: nothing changes in Endpoint Agent Management. FAIL: the address changed.
4. Press it again, then Yes. PASS: the card says a new address is in place, and Endpoint Agent Management shows a different address. FAIL: an error, or the address is unchanged. Send back: the sentence on the card.
5. Use an install command copied before step 4. PASS: it no longer downloads. FAIL: it still works.
