"""Verify the four P6 follow-ups using only the generated synthetic bundle."""
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import expect, sync_playwright

from browser import Handler
from p6_browser import route, capture


def check_boot(page,url,dark):
    page.add_init_script("""(()=>{
      const open=IDBFactory.prototype.open;
      let release;
      window.releaseLedger=()=>{window.storageReady=true;release?.();};
      IDBFactory.prototype.open=function(name,...args){
        const request=open.call(this,name,...args);
        if(!name.startsWith('workie-terminal')||window.storageReady)return request;
        Object.defineProperty(request,'onsuccess',{set(handler){
          request.addEventListener('success',event=>{
            if(window.storageReady)handler.call(request,event);
            else release=()=>handler.call(request,event);
          });
        }});
        return request;
      };
    })();""")
    if dark:
        page.add_init_script("localStorage.setItem('workie_nextgen_theme','dark')")
    page.goto(url)
    skeleton=page.locator('#ng-content .ng-skeleton')
    expect(skeleton).to_have_attribute('data-layout','records')
    if dark:
        expect(skeleton.locator('i').first).to_have_css('animation-name','none')
    capture(page,'loading-records-'+('night' if dark else 'day'))
    for name,layout in [('Home','home'),('Trips','records'),('Pre-departure','prep'),('Settings','settings')]:
        route(page,name)
        expect(skeleton).to_have_attribute('data-layout',layout)
    route(page,'Home')
    capture(page,'loading-home-'+('night' if dark else 'day'))
    page.evaluate('releaseLedger()')
    expect(page.locator('.ng-terminal-layout')).to_be_visible()
    expect(skeleton).to_have_count(0)
    theme=page.locator('#ng-theme')
    if theme.get_attribute('aria-pressed')!=str(dark).lower():
        theme.click()
    expect(theme).to_have_attribute('aria-pressed',str(dark).lower())
    expect(page.locator('.v3-chart-legend > span')).to_have_text(['Already paid','Allocated funding','Unfunded'])
    page.locator('.v3-chart-category[data-category=HOUSING]').click()
    amounts=page.locator('.v3-insight dl').first.evaluate(
        "dl=>Object.fromEntries([...dl.children].map(row=>[row.querySelector('dt').textContent,Number(row.querySelector('dd').dataset.cents)]))")
    assert amounts['Still to pay']==amounts['Allocated funding']+amounts['Unfunded']
    assert amounts['Estimated total cost']==amounts['Already paid']+amounts['Still to pay']
    expect(page.locator('.v3-chart-covered,.v3-chart-expected')).to_have_count(0)
    capture(page,'waterfall-'+('night' if dark else 'day'))

    def tracks():
        return page.locator('.p4-split').evaluate("""layout=>Array.from(layout.children,
          node=>{const rect=node.getBoundingClientRect();return [rect.x,rect.width]})""")

    route(page,'Budget')
    expect(page.locator('.p4-row[data-record=flight]')).to_contain_text('Completed')
    page.locator('#ng-content').evaluate('section=>Promise.allSettled(section.getAnimations().map(animation=>animation.finished))')
    budget=tracks()
    route(page,'Trips')
    assert tracks()==budget,(tracks(),budget)
    route(page,'Budget')
    assert tracks()==budget,(tracks(),budget)
    expect(skeleton).to_have_count(0)
    print(f'Boot Skeleton, shared columns, completed status and Waterfall verified at {page.viewport_size["width"]}px')


def check_rate_history(page):
    pending=[]
    def hold(request):
        query=parse_qs(urlparse(request.request.url).query)
        if query.get('base')==['EUR'] and 'from' in query and 'to' in query:
            pending.append((request,query))
        else:
            request.abort()
    page.route('https://api.frankfurter.dev/**',hold)
    route(page,'Settings')
    page.locator('[data-setting=currency]').click()
    area=page.locator('.ng-fx-observations')
    expect(area.locator('.ng-skeleton[data-layout=rate-history]')).to_be_visible()
    capture(page,'loading-rate-history')
    assert pending
    for request,query in pending:
        request.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*'},json=[
            {'date':query['from'][0],'base':'EUR','quote':'HKD','rate':8.4},
            {'date':query['to'][0],'base':'EUR','quote':'HKD','rate':8.5},
        ])
    expect(area.locator('.ng-fx-plot')).to_be_visible()
    expect(area.locator('.ng-skeleton')).to_have_count(0)
    route(page,'Home')
    route(page,'Settings')
    page.locator('[data-setting=currency]').click()
    expect(area.locator('.ng-fx-plot')).to_be_visible()
    expect(area.locator('.ng-skeleton')).to_have_count(0)
    print('FX history skeleton clears when responses arrive and does not cover the cached chart')


if __name__=='__main__':
    repo=Path(__file__).resolve().parents[1]
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(repo/'.workie-staging'))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        url=f'http://127.0.0.1:{server.server_port}/'
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
        for width,dark in [(390,True),(1440,False)]:
            page=browser.new_page(viewport={'width':width,'height':850},reduced_motion='reduce' if dark else 'no-preference')
            errors=[]
            page.on('pageerror',lambda error:errors.append(str(error)))
            page.route('**/*',lambda request:request.continue_() if request.request.url.startswith(url) else request.abort())
            page.set_default_timeout(8500)
            check_boot(page,url,dark)
            if not dark:
                check_rate_history(page)
            assert not errors,errors
            page.close()
        browser.close()
