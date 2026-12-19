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

## Persistent staging on Cloudflare Pages

The staging target uses Cloudflare Pages Git integration and Cloudflare Access. Use the Pages Free plan and the Zero Trust Free plan if available for your account and reviewer count. The only dependency is Node.js. There is no deploy token in GitHub and no Firebase project to configure.

### One-time setup by a Cloudflare account owner

1. In Cloudflare **Workers & Pages**, create a dedicated **Pages** project via **Connect to Git**. Authorize the Cloudflare GitHub App for **Only select repositories**, then select `lklun0223/edelweissto`. You need permission to install the app for the repository and manage Pages projects and Access applications in the Cloudflare account. Keep using the existing GitHub Pages setup for production.
2. Choose a project name such as `workie-review`. Set the Pages **Production branch** to `main`, which lacks the staging build script. Disable automatic production deployments in **Settings → Builds & deployments → Branch control**. During initial creation, any build of today's `main` with the staging command will fail. Keep preview builds disabled until Access is in place.
3. Set framework preset **None**, root to the repository root, build command to `node staging/build.mjs` and output directory to `.workie-staging`. No secrets, Functions, routes to the GitHub Pages domain, or cloud service bindings are required.
4. Enable **Access policy** for Pages preview deployments. In Zero Trust **Access → Applications**, restrict the generated preview application to the exact reviewer emails or a managed reviewer group. Email one-time PIN works for individually allowlisted reviewers. Remove any broad Allow or Bypass policy. This setting covers preview hostnames. Keep the base `<project>.pages.dev` endpoint without a successful production deployment.
5. Set **Preview branch control → Custom branches** to include only `workie/cloud-handoff-20261219`, then enable preview builds. Trigger the first build from that branch through the dashboard if available, or use a push to the branch. Share the stable **branch alias** from the deployment details. It should have the form `workie-cloud-handoff-20261219.<project>.pages.dev`. Use the actual dashboard URL.
6. Before sharing, use a signed-out session to verify that both the branch alias and its commit-specific URL require Access and that the base endpoint serves no app. Sign in as an allowed reviewer and confirm Workie Staging opens directly to synthetic Budget records, Trips works, and the document has the staging Content-Security-Policy header. Verify `/sw.js` and `/nextgen/sync-firebase.mjs` return 404 after sign-in.

### Development and review

Push changes to `workie/cloud-handoff-20261219` and check that Pages shows that commit in the preview deployment. Reviewers can keep using the same branch alias. Use the commit-specific Access-protected URL when feedback needs to refer to an exact revision. For a failed build, inspect the Pages build log and correct the development branch before retrying.

The build copies the static app into an ignored output directory, selects the existing sample workspace in that copy, removes service worker registration, and excludes the sync UI and Firebase modules. The staging response policy blocks programmatic network calls, cross-origin scripts, workers, frames and form submissions. External rate and map lookups are therefore unavailable in staging. The distinct HTTPS origin and sample IndexedDB isolate edits from GitHub Pages, and edits persist in each reviewer's browser. Use synthetic edits and files only. Clear data for the staging origin to reset the fixtures. Disabling service workers and response caching keeps new commits available after reload.

Run `node staging/build.mjs` to generate a local artifact. A plain static server can render it, but will not enforce Pages' `_headers` rules. Local Chromium smoke testing with those headers verified the first-load sample workspace, interactive Trips, sample-only IndexedDB, no registered worker, missing sync endpoints and a blocked network request. A simulated Pages build of `main` was rejected. The Cloudflare account connection, deployment and Access policy still require the owner's setup and hosted verification.
