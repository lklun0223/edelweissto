const CACHE = 'workie-p6-workspace-v62';
const loopback = ['127.0.0.1','localhost','[::1]'].includes(new URL(self.registration.scope).hostname);
const SHELL_PATHS = [
  "index.html",
  "update.html",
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
  "nextgen/mobile.css",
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

// Install a complete, revision-consistent shell before making it active. A
// failed download leaves the preceding shell intact, including offline access.
self.addEventListener('install', event => {
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    try {
      await Promise.all(SHELL_PATHS.map(async path=>{
        const address=new URL(url(path));
        address.searchParams.set('workie-release',CACHE);
        const response=await fetch(address,{cache:'no-store'});
        if(!response.ok)throw Error('Unable to load '+path);
        if(path==='index.html'&&!(await response.clone().text()).includes('name="workie-release" content="'+CACHE+'"'))
          throw Error('Release entry point not ready');
        await cache.put(url(path),response);
      }));
      await self.skipWaiting();
    }catch(error){
      await caches.delete(cacheName);
      throw error;
    }
  })());
});
self.addEventListener('message', event => {
  if(event.data==='workie-build-info'&&event.ports[0]){
    event.ports[0].postMessage({release:CACHE});
    return;
  }
  // Compatibility with the previous Settings installer.
  if(event.data==='workie-install-update'&&event.ports[0]){
    event.ports[0].postMessage('installing');
    event.waitUntil(self.skipWaiting());
  }
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Only Workie's versioned *shell caches* are removed, never user records.
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key !== cacheName && key.startsWith(cachePrefix))
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
async function availableRelease(){
  const abort=new AbortController();
  const timer=setTimeout(()=>abort.abort(),2500);
  try{
    const response=await fetch(url('release.json'),{cache:'no-store',signal:abort.signal});
    if(!response.ok)return null;
    const {release}=await response.json();
    return typeof release==='string'&&/^workie-[a-z0-9-]+$/.test(release)?release:null;
  }catch{return null;}finally{clearTimeout(timer);}
}
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const href = event.request.url;
  const address = new URL(href);
  const root = new URL(self.registration.scope);
  const appEntry = event.request.mode === 'navigate' && address.origin === root.origin &&
    [root.pathname, new URL('index.html', root).pathname].includes(address.pathname);
  const recovery=event.request.mode==='navigate'&&address.origin===root.origin&&address.pathname===new URL('update.html',root).pathname;
  if (!appEntry && !recovery && !shell.has(href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    if(recovery){
      // This independent entry remains usable even when the app cannot boot.
      try{const result=await fetch(event.request,{cache:'no-store'});if(result.ok)return result;}catch{}
      return await cache.match(url('update.html'))??Response.error();
    }
    if(appEntry&&!address.searchParams.has('workie-offline')){
      // A new navigation checks a tiny online release marker *before* serving
      // the UI. During offline/slow connection the known-good shell still opens.
      const next=await availableRelease();
      if(next&&next!==CACHE)return Response.redirect(url('update.html')+'?release='+encodeURIComponent(next),302);
    }
    const key=appEntry?url('index.html'):href;
    // The app and its modules must come from the same cached release.
    return await cache.match(key) ?? fetch(event.request);
  })());
});
