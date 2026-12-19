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

## Permanent staging on GitHub Pages

Staging uses the synthetic build from `da39965` and the push-triggered `.github/workflows/staging-pages.yml`. It publishes generated files to a dedicated public repository. The build replaces the CSP in the generated HTML because GitHub Pages does not apply `_headers` rules. It omits Firebase and sync modules, permits only Photon connections for optional geocoding, disables service worker registration, and seeds the existing sample workspace. Edits stay local to each reviewer's browser. Use synthetic entries and files in staging.

### One-time setup

1. Use the separate GitHub organization `edelweisso`. Create its public `edelweissto-preview` repository with an initial `main` commit. Its default Pages URL will be `https://edelweisso.github.io/edelweissto-preview/`. A repository under `lklun0223` would share origin-wide storage with production even though the current production worker is registered relative to `/edelweissto/`.
2. In the target repository, open **Settings → Pages**. Select **Deploy from a branch**, `main`, and `/ (root)`. Leave the custom domain blank. Treat the target branch as generated output. The publisher replaces its tracked files on each deploy.
3. In the source repository `lklun0223/edelweissto`, open **Settings → Secrets and variables → Actions**. The workflow already targets `edelweisso/edelweissto-preview`. Add the repository secret `WORKIE_STAGING_TOKEN` in GitHub with a fine-grained PAT scoped only to the target repository, with **Contents: Read and write** and **Pages: Read-only**. If the target organization requires token approval, approve it there. Add the credential directly in GitHub Settings.
4. Push the next commit to `workie/cloud-handoff-20261219`, or manually run the workflow for that branch after initial setup. The publisher validates the target Pages URL, branch and origin before pushing. A push authenticated with the target PAT triggers GitHub Pages. The source repository's built-in token is scoped to the source repository.
5. After Pages finishes, open the stable staging URL in a fresh browser. Confirm it shows Workie Staging, synthetic Budget and Trips, and no Firebase UI. Check that `workie-source.txt` matches the intended development commit. In a fresh browser test only, load production to register its worker then load staging in the same browser context. Confirm staging has no controller or registrations, no production localStorage keys, and only the sample database. Confirm `sw.js` and `nextgen/sync-firebase.mjs` return 404 under staging.

### Future review workflow

Push to the designated development branch and check the source workflow and target Pages deployment. Share the same staging URL for each review. Use `workie-source.txt` to identify the deployed commit. Clear site data for the staging origin to restore the initial fixture. Renew the target token through the source Actions secret before it expires.

The local Chromium smoke test verified sample data, isolated IndexedDB, interaction, disabled Firebase and network calls, and no staging Service Worker. A second local test activated the original Workie worker on a different origin and checked that neither its controller nor its localStorage reached staging. The staging repository and deployment are active. The existing Codex GitHub installation has no organization administration, Pages write, or Actions secret administration access.

## P5 visual and motion refinements

- Vintage Rose Day and Night use shared canvas, surface, selected, text, accent, control and shadow tokens. Day action and secondary text are darkened from the reference swatches for selected-surface contrast. Financial positive, warning, paid and deficit treatments remain distinct. Cartography and chart controls share the theme. The legacy standalone interface retains its own styling.
- Budget Details groups compact Edit, Record payment and Item actions, with a subtle surface behind Record payment. AI Import uses a single themed dialog with a compact-to-full transform, shorter labels and collapsed advanced sharing. Export filtering, the split button, validation and confirmation follow the existing flow.
- Home retains the same flip-number positions, formatting, funding formula and hierarchy. Initial entry flips together, changes animate from the previous formatted value, and returning with unchanged data renders immediately. Page transitions move 10 px without clipping. Shared interaction timings still honor reduced motion. Saved route playback uses the shared 850 ms timing.
- Passed `node --test tests/*.mjs` (9 tests), `python3 tests/browser.py`, and `PYTHONDONTWRITEBYTECODE=1 python3 tests/motion.py`. Chromium exercised rapid navigation and value changes, record and stage selection, accordion and menu states, edit cancellation, AI Import, route replay, marker selection, document scrolling, both appearance modes, English and Hong Kong Traditional Chinese, and reduced motion. Responsive checks used 320, 390, 768, 1440 and 1920 px. Network-dependent checks used local fixtures.
- The public staging target is `https://edelweisso.github.io/edelweissto-preview/`. GitHub publishes the branch automatically. Use the source workflow and target Pages deployment to verify the release, and `workie-source.txt` to identify the displayed source revision. Direct Pages HTTP requests from Codex Cloud may be blocked by the network policy.

## P5.1 readability correction

- Neutral Day and Night canvas, card, nested-panel and text tokens replace the rose-tinted reading surfaces. Rose remains in selection and interaction accents. A darker Day action shade keeps text legible on the selected surface. Dividers retain the reference colours and form boundaries use a separate higher-contrast token.
- Funding waterfall uses green for paid, patterned ochre for approved grants, slate blue for cash funded and neutral grey for unfunded. The chart and legend share the same colour tokens. A selected column retains the rose highlight and all four fills. The geometry, hatch pattern, allocation and metrics are unchanged.
- Budget and Trips use 14 px record names and amounts, 12 px category subtotals and status pills, and 13 px notes previews. FX table labels and money values receive targeted improvements. The existing document scrolling, interactions, data and funding calculations remain in place.
- Run `PYTHONDONTWRITEBYTECODE=1 python3 tests/readability.py` for the focused Chromium checks at 320, 390, 768, 1440 and 1920 px. Synthetic fixtures expose unfunded amounts and a populated FX table. Measured minimum contrast was 4.79:1 for the checked text tokens, 3.10:1 for control edges and 3.49:1 for waterfall fills including the grant stripe. These measurements cover the tested surfaces and do not constitute a site-wide accessibility audit. The existing Browser and Motion suites and nine Node tests also passed.

## P5.2 location resolution and Night Mode

- Maps use saved coordinates and verified cache choices first. The offline gazetteer then matches exact place aliases and typed airport or station identities. The data is a GeoNames regional extract with global homonyms, scheduled OurAirports hubs, and selected Trainline Europe main stations. See [map sources and licences](nextgen/p4-map/sources.html) for pinned upstream data and attribution. Airport matches are separate from city centres and no route is inferred.
- Locations outside local coverage use Photon. Temporary HTTP and network errors get at most three attempts per search with backoff and request spacing. Failed cache entries are eligible after cooldown and reconnect rechecks the active itinerary. Ambiguous or insufficient matches stay in review. Unavailable searches are shown separately and known markers remain visible.
- Night Mode uses neutral greys, brighter headings and key figures, softer body text and a lower-intensity secondary colour. Day tokens, semantic financial colours, chart geometry, flip-number behaviour, storage schema and sync behavior are unchanged.
- Run `node staging/build.mjs && PYTHONDONTWRITEBYTECODE=1 python3 tests/locations_browser.py` for the actual generated Staging bundle. It exercises name-only saved Poland records, a fresh imported Czech itinerary, legacy failed cache, offline matches, city/airport distinctions, partial maps, bounded mocked 503s, reconnect, reload and preservation of confirmed coordinates and stored route data. No location picker or retry click is required for these checks. Live network-dependent checks are separate because Codex Cloud may block direct Pages and Photon requests.
