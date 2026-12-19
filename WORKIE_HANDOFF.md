# Workie cloud handoff

- Branch `workie/cloud-handoff-20261219` in `lklun0223/edelweissto`
- Reviewed base `main` at `e13d68b83fbd842c31cd62a437c525d7430b7e1c`
- Implementation SHA `271588989c3d35de61c5e53707681d34e130f237`
- [Draft PR #1](https://github.com/lklun0223/edelweissto/pull/1) targets main. The documentation commit follows the implementation SHA. Use `git rev-parse HEAD` for the checkout including this file.
- No merge, deployment, production data access, or authentication or Firebase rules changes.

## Completed work

- AI Import uses the checked modules for the record list, export, related data, coverage, examples and review. Selection starts fresh. Copy Instructions opens the JSON paste screen. Review and confirmation remain separate. Direct paste supports existing proposals without requiring a previous clipboard session. See `nextgen/ai-context.mjs`, `ai-import-ui.mjs`, `ai-import.css`, `ai-preparation.mjs`, `wtp-prompt.mjs`, `wtp.mjs` and `ledger.mjs`.
- Prep keeps FX Management above Work and income and Transactions and bills. FX supports an initial allocation, patching existing months and adding new months. Opening figures and manual remaining_eur are labelled references when snapshots or calculations are unavailable. Missing amounts stay unknown. See `nextgen/fx-management.mjs` and its CSS.
- Actual payments can record CASH, CARD, DEBIT_CARD, CREDIT_CARD and the existing other methods. This only records payments. See `nextgen/workspace.mjs`, `p4-preview.mjs` and `wtp.mjs`.
- Trips uses document scrolling, sticky desktop navigation and responsive cost rows. Locations by stage distinguishes unresolved stops, known locations and saved routes. Edit locations opens the coordinate fields. Removing saved geometry requires an explicit choice in the editor. See `nextgen/p4-preview.mjs` and its CSS, `itinerary-editor.mjs`, `locations.mjs` and `p4-map/{map,model}.js`.
- Focused Hong Kong Chinese and English updates are in `nextgen/i18n.mjs`, the views and `index.html`.
- Housing order is available with two or more items in the Housing group under category sorting, in linked trip costs and for legacy housing options under Prep. Use the arrows and Save order. The optional positive integer display_order sorts ascending, with unranked items last and stable ties. AI Import can patch Housing costs using selected IDs and revisions. Standalone housing research stays private. See `nextgen/housing-order.mjs` and `sw.js` (cache v42).

## Verification

Run in `/workspace/edelweissto` on the existing branch. No package installation or build is required in this cloud image.

- `node --test tests/*.mjs` passed 9 tests covering both chat modes, FX-only and Budget-only export, the legacy entry point, mixed ADD and UPDATE, untouched fields, duplicate and stale rejection, Housing order, location matching and supplied geometry.
- `python3 tests/browser.py` passed in headless Chromium with Python Playwright. It starts an isolated server and sample database and blocks external traffic. Checks cover clipboard, paste, review before writing, confirmation, payment methods after reload, Housing persistence, map rendering and opening the manual editor, English and Traditional Chinese, document scrolling and desktop sticky styles at applicable widths. Widths tested were 320, 390, 768, 1440 and 1920. Screenshots were also inspected for narrow and desktop views.
- After the final prompt adjustments, a separate Chromium check verified all 74 shared shell resources and two loopback fixtures. With the server stopped and network offline, the sample workspace reloaded, copied mixed FX and Budget instructions, opened paste and showed an example limited to those modules. The main browser suite deliberately blocks service workers.

## Known limitations and next steps

1. Live Photon lookup for Vienna failed twice with proxy CONNECT HTTP 403. Matching and map tests used fixtures. No personal saved locations were available. In a network-enabled review environment, allow HTTPS to photon.komoot.io and run `python3 -m http.server 3000 --bind 127.0.0.1`. Open `/?workspace=sample` on that server in a fresh browser profile. In Trips, check each endpoint under Locations by stage, including a missing stop and an ambiguous public name. Save a verified correction, reload and check that existing geometry remains. Never infer a route from endpoints.
2. Independently review the draft and test older synthetic backup round trips and sync with an isolated Firebase test account or emulator before release. Older strict clients may reject CARD, remaining_eur or display_order. Live sign-in, cross-device sync and production migration were not tested. No other reproducible failure remained in the exercised paths.
3. Keep further commits on the development branch. Obtain explicit approval before merging or deploying. No hosted HTTP preview was configured in this environment.
