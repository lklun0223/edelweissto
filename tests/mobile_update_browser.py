"""Exercise the production entry and service worker in isolated mobile profiles."""
import json
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
RELEASE = json.loads((ROOT/'release.json').read_text())['release']
NEXT = RELEASE+'-test'
LEGACY = """<!doctype html><meta name=viewport content="width=device-width,initial-scale=1">
<h1>Legacy welcome</h1><script>navigator.serviceWorker.register('./sw.js')</script>"""
OLD_SW = """const name='workie-nextgen-shell:%2F:legacy-test';
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.add('/index.html')).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{let p=new URL(e.request.url).pathname;
if(e.request.mode==='navigate'&&['/','/index.html'].includes(p))e.respondWith(caches.open(name).then(c=>c.match('/index.html')));});"""
MOCK_FIREBASE = """export const writesEnabled=true;
export async function loadFirebase(){
 await new Promise(resolve=>setTimeout(resolve,300));
 return {observe(fn){fn(window.__restoreSession?{uid:'mock-user',email:'test@example.invalid'}:null);return ()=>{};},
 transport(){return {owner:'mock-user',read:async()=>{window.__readCloud=true;return null;}};},
 signIn(){window.__popupGesture=navigator.userActivation.isActive;
 if(window.__hangGoogle)return new Promise(()=>{});
 return Promise.reject(Object.assign(new Error('Popup blocked'),{code:'auth/popup-blocked'}));}};
}"""

class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_GET(self):
        path=urlsplit(self.path).path
        phase=self.server.phase
        def send(body,kind):
            body=body.encode()
            self.send_response(200)
            self.send_header('Content-Type',kind)
            self.send_header('Cache-Control','no-store')
            self.send_header('Content-Length',str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        if phase=='old' and path in ('/','/index.html','/sw.js'):
            return send(OLD_SW if path=='/sw.js' else LEGACY,
                        'text/javascript' if path=='/sw.js' else 'text/html')
        if path=='/nextgen/sync-firebase.mjs':
            return send(MOCK_FIREBASE,'text/javascript')
        if phase=='next' and path in ('/','/index.html','/sw.js','/release.json'):
            name='index.html' if path=='/' else path[1:]
            kind={'index.html':'text/html','sw.js':'text/javascript','release.json':'application/json'}[name]
            return send((ROOT/name).read_text().replace(RELEASE,NEXT),kind)
        return super().do_GET()

def open_release(page,release):
    expect(page.locator('meta[name="workie-release"]')).to_have_attribute('content',release,timeout=65000)
    page.wait_for_function("()=>navigator.serviceWorker.controller!==null")
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')

def run(browser,server,url):
    for width in (320,390,430):
        server.phase='old'
        ctx=browser.new_context(viewport={'width':width,'height':740},is_mobile=True,has_touch=True,locale='en-HK')
        page=ctx.new_page()
        page.goto(url)
        expect(page.get_by_text('Legacy welcome')).to_be_visible()
        page.wait_for_function('navigator.serviceWorker.controller!==null')
        page.evaluate("localStorage.setItem('mobile-recovery-sentinel','keep')")
        server.phase='current'
        page.reload()
        expect(page.get_by_text('Legacy welcome')).to_be_visible()
        page.goto(url+'update.html')
        open_release(page,RELEASE)
        expect(page.get_by_role('link',name='Update Workie')).to_be_visible(timeout=30000)
        assert page.evaluate("localStorage.getItem('mobile-recovery-sentinel')")=='keep'
        google=page.get_by_role('button',name='Continue with Google')
        expect(google).to_be_enabled(timeout=20000)
        google.tap()
        page.wait_for_function('window.__popupGesture===true')
        # A blocked popup must not prevent local use or recovery.
        expect(google).to_be_enabled()
        page.get_by_role('button',name='Start a new workspace').tap()
        page.wait_for_function("""async()=> (await (await import('./nextgen/repository.mjs')).readLedger())?.settings.setup_complete===true""")
        before=page.evaluate("async()=> (await import('./nextgen/repository.mjs')).readLedger()")
        ctx.set_offline(True)
        page.reload()
        open_release(page,RELEASE)
        assert page.evaluate("async()=> (await import('./nextgen/repository.mjs')).readLedger()")==before
        ctx.set_offline(False)
        server.phase='next'
        page.goto(url)
        open_release(page,NEXT)
        assert page.evaluate("async()=> (await import('./nextgen/repository.mjs')).readLedger()")==before
        print(f'{width}px: stale worker recovery, Google tap gesture, offline reload, next release and saved ledger passed',flush=True)
        ctx.close()
    server.phase='current'
    ctx=browser.new_context(viewport={'width':390,'height':740},is_mobile=True,has_touch=True,locale='en-HK')
    ctx.add_init_script("localStorage.setItem('tutoring_data', JSON.stringify({students:[],records:[],expenses:[]}))")
    page=ctx.new_page()
    page.goto(url+'update.html')
    open_release(page,RELEASE)
    expect(page.get_by_role('button',name='Review earlier records')).to_be_visible()
    expect(page.get_by_role('button',name='Start a new workspace')).to_have_count(0)
    expect(page.get_by_role('button',name='Import a backup')).to_be_visible()
    expect(page.get_by_role('link',name='Update Workie')).to_be_visible()
    print('Legacy records: migration, backup and update available without overwriting local data',flush=True)
    ctx.close()

    ctx=browser.new_context(viewport={'width':320,'height':568},is_mobile=True,has_touch=True,locale='en-HK')
    ctx.add_init_script("window.__hangGoogle=true;const timer=window.setTimeout;window.setTimeout=(f,t,...args)=>timer(f,t===25000?300:t,...args)")
    page=ctx.new_page()
    page.goto(url+'update.html')
    open_release(page,RELEASE)
    expect(page.get_by_role('link',name='Update Workie')).to_be_in_viewport()
    google=page.get_by_role('button',name='Continue with Google')
    expect(google).to_be_enabled(timeout=20000)
    google.tap()
    expect(page.get_by_text('Google sign-in has not completed.',exact=False)).to_be_visible(timeout=10000)
    expect(google).to_be_enabled()
    expect(page.get_by_role('button',name='Import a backup')).to_be_visible()
    ctx.close()
    ctx=browser.new_context(viewport={'width':390,'height':740},is_mobile=True,has_touch=True,locale='en-HK')
    ctx.add_init_script("window.__restoreSession=true")
    page=ctx.new_page()
    page.goto(url+'update.html')
    open_release(page,RELEASE)
    expect(page.get_by_text('No records to sync',exact=False)).to_be_visible(timeout=25000)
    assert page.evaluate('()=>window.__readCloud===true')
    expect(page.get_by_role('button',name='Import a backup')).to_be_visible()
    print('Unresponsive popup can retry, persistent Google session automatically compares read-only cloud.',flush=True)
    ctx.close()

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as pw:
            browser=pw.chromium.launch()
            try: run(browser,server,f'http://127.0.0.1:{server.server_port}/')
            finally: browser.close()
