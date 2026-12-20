"""Focused Chromium checks for the P5 motion and appearance changes."""
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

from browser import Handler


def verify(page):
    root = page.locator('#nextgen-workspace')
    projected = page.locator('[data-finance-metric="projected"]')
    dialog = page.locator('dialog.ng-ai-import')
    speech = projected.locator('.ng-flip-spoken')

    def button(label):
        return page.get_by_role('button', name=label, exact=True).first

    def route(name):
        page.locator(f'[data-ng-view="{name}"]:visible').first.click()

    def width_fits():
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')

    def recorded(role):
        return page.evaluate("(role)=>window.workieMotion.filter(item=>item.role===role)", role)

    expect(root).to_have_attribute('data-route', 'Budget')
    route('Home')
    expect(speech).to_be_attached()
    initial = speech.text_content()
    assert initial.strip() and recorded('entrance')
    page.evaluate("""() => {
        for(const name of ['Budget','Home','Trips','Home','Pre-departure','Home']){
            const control=[...document.querySelectorAll('[data-ng-view]')]
                .find(node=>node.dataset.ngView===name&&node.getClientRects().length);
            control.click();
        }
    }""")
    expect(speech).to_have_text(initial)
    expect(page.locator('[data-flip-mode=entrance]')).to_have_count(0)
    assert page.evaluate("""() => {
        const nav=document.querySelector('#ng-content').getAnimations().find(animation=>animation.id==='workie-navigate');
        return !nav||nav.effect.getTiming().duration>=300&&nav.effect.getKeyframes().every(
            frame=>Math.abs(parseFloat(frame.translate)||0)<=20&&!frame.clipPath);
    }""")
    expect(page.locator('[data-ng-view="Home"]:visible').first).to_have_attribute('aria-current','page')

    def increase_grant(amount):
        page.evaluate("""async amount=>{
            const {readLedger,commitLedger}=await import('./nextgen/repository.mjs');
            const ledger=await readLedger();
            ledger.records.find(row=>row.entity==='grant').data.amount+=amount;
            const saved=await commitLedger(ledger.revision,ledger,'Synthetic P5 motion test');
            const channel=new BroadcastChannel('workie-terminal-sample-preview');
            channel.postMessage(saved.revision);
            channel.close();
        }""", amount)

    increase_grant(250)
    expect(speech).not_to_have_text(initial)
    first = speech.text_content()
    increase_grant(500)
    expect(speech).not_to_have_text(first)
    expect(projected.locator('[data-flipping]')).to_have_count(0)
    assert recorded('update')
    print('Initial flip, rapid navigation, same-value Home and rapid changed values passed')

    route('Budget')
    page.locator('.p4-row').nth(1).click()
    page.locator('.p4-row').nth(2).click()
    expect(page.locator('.p4-row').nth(2)).to_have_attribute('aria-pressed','true')
    page.locator('.p4-detail-actions summary').first.click()
    expect(button('Delete item')).to_be_visible()
    page.keyboard.press('Escape')
    expect(button('Delete item')).not_to_be_visible()
    payments=page.locator('[data-disclose=payments]')
    payments.locator('summary').click()
    expect(payments).to_have_attribute('open','')
    payments.locator('summary').click()
    expect(payments).not_to_have_attribute('open','')
    button('Edit').click()
    expect(page.locator('.p4-record-form')).to_be_visible()
    button('Cancel').click()
    expect(page.locator('.p4-record-form')).to_have_count(0)
    button('AI Import').click()
    expect(dialog).to_have_attribute('data-ai-stage','choice')
    button('Prepare for AI').click()
    expect(dialog).to_have_attribute('data-ai-stage','prepare')
    expect(dialog.get_by_label('Chat')).to_be_visible()
    expect(dialog.locator('.ng-ai-sharing')).not_to_have_attribute('open','')
    expect(page.locator('[data-ai-stage]')).to_have_count(1)
    assert recorded('workie-morph')
    button('Copy Instructions').click()
    expect(dialog.locator('.ng-ai-response h3')).to_be_focused()
    page.keyboard.press('Escape')
    expect(dialog).to_have_count(0)
    expect(button('AI Import')).to_be_focused()

    page.evaluate("""async()=>{
        const {readLedger,commitLedger}=await import('./nextgen/repository.mjs');
        const ledger=await readLedger();
        const row=ledger.records.find(row=>row.entity==='itinerary_stage'&&row.data.trip_id==='poland');
        const d=row.data;
        d.route_geometry=[[d.departure_lon,d.departure_lat],[d.arrival_lon,d.arrival_lat]];
        await commitLedger(ledger.revision,ledger,'Synthetic route geometry');
    }""")
    page.reload()
    expect(root).to_have_attribute('data-route','Budget')
    route('Trips')
    expect(page.locator('.route-line')).to_have_count(1)
    button('Replay route').click()
    expect(page.locator('.p4-map')).to_have_attribute('data-drawing','true')
    page.locator('.p4-itinerary button[data-stage]').nth(2).click()
    page.locator('.p4-itinerary button[data-stage]').nth(3).click()
    expect(page.locator('.p4-itinerary button[data-stage]').nth(3)).to_have_attribute('aria-pressed','true')
    marker = page.locator('.p4-map .marker[role="button"]').first
    marker.dispatch_event('click')
    expect(marker).to_have_attribute('aria-pressed','true')
    expect(page.locator('.p4-map')).to_have_attribute('data-drawing','false')
    assert page.evaluate('scrollY>0')
    print('AI container, clipboard focus, cancel, saved route, marker and rapid stage selection passed')

    for width in (320,390,768,1440,1920):
        page.set_viewport_size(dict(width=width,height=800))
        for dark in (False,True):
            theme=page.locator('#ng-theme')
            if (theme.get_attribute('aria-pressed')=='true')!=dark:
                theme.click()
            expect(theme).to_have_attribute('aria-pressed',str(dark).lower())
            expected='#1B1B1B' if dark else '#F1EFEB'
            assert page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--product-paper').trim()")==expected
            route('Budget')
            button('AI Import').click()
            button('Prepare for AI').click()
            expect(dialog.get_by_label('Chat')).to_be_visible()
            bounds=dialog.bounding_box()
            assert bounds['x']>=-1 and bounds['x']+bounds['width']<=width+1
            assert dialog.evaluate('(el)=>el.scrollWidth<=el.clientWidth+1')
            page.keyboard.press('Escape')
            expect(dialog).to_have_count(0)
            width_fits()
        print(f'AI dialog and Day/Night at {width}px passed')

    page.emulate_media(reduced_motion='reduce')
    page.evaluate('window.workieMotion.length=0')
    route('Home')
    expect(speech).to_be_attached()
    assert not recorded('entrance') and not recorded('workie-navigate')
    print('Reduced-motion navigation passed')

    page.evaluate("""async()=>{
        const {readLedger,commitLedger}=await import('./nextgen/repository.mjs');
        const ledger=await readLedger();
        ledger.settings.language='zh-Hant';
        await commitLedger(ledger.revision,ledger,'Synthetic locale test');
    }""")
    page.reload()
    expect(button('AI Import')).to_be_visible()
    for dark in (True,False):
        theme=page.locator('#ng-theme')
        if (theme.get_attribute('aria-pressed')=='true')!=dark:
            theme.click()
        expect(theme).to_have_attribute('aria-pressed',str(dark).lower())
        button('AI Import').click()
        button('準備 Instructions').click()
        expect(dialog.get_by_label('對話',exact=True)).to_be_visible()
        expect(dialog.get_by_label('可建議的變更',exact=True)).to_be_visible()
        page.keyboard.press('Escape')
        expect(dialog).to_have_count(0)
    print('Traditional Chinese AI labels in both appearance modes passed')


if __name__=='__main__':
    root=Path(__file__).resolve().parents[1]
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        origin=f'http://127.0.0.1:{server.server_port}'
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
        page=browser.new_page(viewport=dict(width=1440,height=900),service_workers='block',
                              permissions=['clipboard-read','clipboard-write'])
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/*',lambda route:route.continue_() if route.request.url.startswith(origin+'/') else route.abort())
        page.add_init_script("""window.workieMotion=[];
          const animate=Element.prototype.animate;
          Element.prototype.animate=function(...args){
            const animation=animate.apply(this,args);
            const flip=this.closest('[data-flip-mode]');
            queueMicrotask(()=>window.workieMotion.push({role:flip?.dataset.flipMode??animation.id}));
            return animation;
          };""")
        page.set_default_timeout(5000)
        page.goto(origin+'/?workspace=sample')
        verify(page)
        assert not errors,errors
        browser.close()
        server.shutdown()
