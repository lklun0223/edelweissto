const CACHE = 'workie-p6-workspace-v53';
const loopback = ['127.0.0.1','localhost','[::1]'].includes(new URL(self.registration.scope).hostname);
const SHELL_PATHS = [
  "index.html",
  "manifest.json",
  "icon-192.png",
  "icon-512.png",
  "nextgen/ai-import-ui.mjs",
  "nextgen/ai-context.mjs",
  "nextgen/ai-preparation.mjs",
  "nextgen/planning-deletion.mjs",
  "nextgen/allocation-view.mjs",
  "nextgen/backup-merge.mjs",
  "nextgen/backup-replacement.mjs",
  "nextgen/budget-plans.mjs",
  "nextgen/calendar-export.js",
  "nextgen/chart-4.4.9.js",
  "nextgen/cormorant-garamond.ttf",
  "nextgen/coverage.mjs",
  "nextgen/csv.mjs",
  "nextgen/currency-centre.mjs",
  "nextgen/editorial.css",
  "nextgen/exchange-progress.mjs",
  "nextgen/expense-analytics.js",
  "nextgen/flip-number.mjs",
  "nextgen/live-motion.mjs",
  "nextgen/identity.css",
  "nextgen/actions.css",
  "nextgen/ai-import.css",
  "nextgen/folio.css",
  "nextgen/i18n.mjs",
  "nextgen/inter-variable.woff2",
  "nextgen/interaction.css",
  "nextgen/interaction.mjs",
  "nextgen/journey-options.mjs",
  "nextgen/ledger.mjs",
  "nextgen/locations.mjs",
  "nextgen/p4-map/assets/geonames-cities.mjs",
  "nextgen/p4-map/assets/ourairports-hubs.mjs",
  "nextgen/p4-map/assets/trainline-hubs.mjs",
  "nextgen/currency-display.mjs",
  "nextgen/itinerary.mjs",
  "nextgen/itinerary-editor.mjs",
  "nextgen/legacy-vault.mjs",
  "nextgen/legacy-work.mjs",
  "nextgen/lesson-time.mjs",
  "nextgen/lucide-1.8.0.js",
  "nextgen/p4-preview.css",
  "nextgen/terminal-editors.css",
  "nextgen/p4-preview.mjs",
  "nextgen/housing-order.mjs",
  "nextgen/presentation.css",
  "nextgen/presentation.mjs",
  "nextgen/product-finance.mjs",
  "nextgen/product.css",
  "nextgen/rates.mjs",
  "nextgen/reference-cache.mjs",
  "nextgen/automatic-fx.mjs",
  "nextgen/refinement.css",
  "nextgen/repository.mjs",
  "nextgen/sync-firebase.mjs",
  "nextgen/sync-shared.mjs",
  "nextgen/sync-snapshot.mjs",
  "nextgen/sync-ui.mjs",
  "nextgen/tailwind-3.4.17.js",
  "nextgen/weekly-settlement.css",
  "nextgen/weekly-settlement.mjs",
  "nextgen/work-analytics.mjs",
  "nextgen/work-data.mjs",
  "nextgen/work-receipts.mjs",
  "nextgen/workspace.css",
  "nextgen/workspace.mjs",
  "nextgen/workspace-undo.mjs",
  "nextgen/workspace-touch.mjs",
  "nextgen/workspace-skeleton.mjs",
  "nextgen/fx-management.mjs",
  "nextgen/fx-funding-overview.mjs",
  "nextgen/fx-funding-check.mjs",
  "nextgen/fx-plan-engine.mjs",
  "nextgen/fx-method-labels.mjs",
  "nextgen/fx-spending.mjs",
  "nextgen/fx-management.css",
  "nextgen/wtp-prompt.mjs",
  "nextgen/wtp.mjs",
  "nextgen/payment-recommendations.mjs",
  "nextgen/p4-map/map.js",
  "nextgen/p4-map/model.js",
  "nextgen/p4-map/assets/geography.js",
  "nextgen/p4-map/sources.html",
  ...(loopback?['nextgen/p4-fixture.mjs','nextgen/p4-itinerary-review.mjs']:[])
];
const url = path => new URL(path, self.registration.scope).href;
const shell = new Set(SHELL_PATHS.map(url));
const cachePrefix = 'workie-nextgen-shell:' + encodeURIComponent(new URL(self.registration.scope).pathname) + ':';
const cacheName = cachePrefix + CACHE;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(SHELL_PATHS.map(path => new Request(url(path), {cache: 'reload'})))).then(()=>{if(loopback)return self.skipWaiting();}));
  // Production waits for open clients or the single-tab update confirmation.
});
self.addEventListener('message', event => {
  if(event.data!=='workie-install-update'||!event.ports[0]||event.source?.type!=='window')return;
  event.waitUntil((async()=>{
    const tabs=(await self.clients.matchAll({type:'window',includeUncontrolled:true}))
      .filter(client=>client.url.startsWith(self.registration.scope));
    if(tabs.length!==1||tabs[0].id!==event.source.id) {
      event.ports[0].postMessage('other-tabs');
      return;
    }
    event.ports[0].postMessage('installing');
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key !== cacheName && key.startsWith(cachePrefix))
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const href = event.request.url;
  const address = new URL(href);
  const root = new URL(self.registration.scope);
  const appEntry = event.request.mode === 'navigate' && address.origin === root.origin &&
    [root.pathname, new URL('index.html', root).pathname].includes(address.pathname);
  if (!appEntry && !shell.has(href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const key=appEntry?url('index.html'):href;
    if(['127.0.0.1','localhost','[::1]'].includes(root.hostname)) {
      try {
        const response=await fetch(event.request,{cache:'no-store'});
        if(response.ok){try{await cache.put(key,response.clone());}catch{}return response;}
      }catch{}
    }
    return await cache.match(key) ?? fetch(event.request);
  })());
});
