"""Run with python3 tests/browser.py on the cloud computer. Only sample IndexedDB is used."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def verify(page):
    def button(label):
        return page.get_by_role('button', name=label, exact=True).first

    def ledger():
        return page.evaluate("async()=> (await import('./nextgen/repository.mjs')).readLedger()")

    def reload():
        page.reload()
        expect(page.locator('.p4-list')).to_be_visible()

    def copy():
        button('Copy Instructions').click()
        expect(page.locator('.ng-ai-response h3')).to_be_focused()
        return page.evaluate('navigator.clipboard.readText()')

    expect(page.locator('.p4-list')).to_be_visible()
    page.evaluate("""()=>localStorage.setItem('workie-ai-context-v1',JSON.stringify({
        scopes:{budget:['finance']},selection:['grant'],inventory:'details'
    }))""")
    button('AI Import').click()
    button('Prepare for AI').click()
    assert page.locator('[data-record-select]:checked').count()==page.locator('[data-record-select]').count()>0
    page.locator('[data-record-select]').first.check()
    budget=copy()
    assert 'budget_item:' in budget and 'fx_plan:' not in budget and 'Hong Kong–Vienna' in budget
    assert 'Exchange mobility award' not in budget
    button('Return to export settings').click()
    page.locator('[data-planning-scope=budget]').uncheck()
    page.locator('[data-planning-scope=fx]').check()
    page.locator('[aria-label="Chat"]').select_option('new')
    fx=copy()
    assert 'fx_plan:' in fx and 'budget_item:' not in fx and 'Hong Kong–Vienna' not in fx
    data=json.JSONDecoder().raw_decode(fx[fx.index('{'):])[0]
    data['operations']=[
        dict(op='ADD',entity='fx_plan',data=dict(description='Test plan',start_date='2025-01-01',
             cash_opening=80,bank_opening=100,reserved_hkd=800,remaining_eur=25)),
        dict(op='ADD',entity='fx_projection',data=dict(description='Test projection',period='2027-02',
             cash_eur=90,bank_eur=110,reserve_hkd=700,planned_eur=20))]
    page.locator('.ng-ai-manual > summary').click()
    page.locator('#ng-transfer-input').fill(json.dumps(data))
    button('Review changes').click()
    expect(button('Confirm 2 changes')).to_be_visible()
    assert not any(r['entity']=='fx_plan' for r in ledger()['records'])
    button('Confirm 2 changes').click()
    button('Done').click()
    button('Prep').click()
    button('FX Management').click()
    expect(page.locator('#ng-fx-monthly')).to_contain_text('February 2027')
    expect(page.locator('.ng-fx-panel')).to_contain_text('25.00')
    print('Scoped copy, paste, review, confirm, FX allocation and projection passed')
    reload()
    page.get_by_text('Vienna Youth Annual Pass',exact=True).first.click()
    methods=['CASH','CARD','CREDIT_CARD']
    for method in methods:
        button('Record payment').click()
        page.locator('[name=amount]:visible').fill('13')
        page.locator('[name=payment_method]:visible').select_option(method)
        button('Save payment').click()
        expect(button('Save payment')).to_have_count(0)
    reload()
    payments=ledger()['records'][-3:]
    assert [r['data']['payment_method'] for r in payments]==methods
    assert all(r['entity']=='expense' and r['data']['budget_item_id'] for r in payments)
    print('Payment methods persisted on actual payments')

    # Run exclusively on a fresh sample database. Geometry is an SVG rendering fixture.
    page.evaluate("""async()=>{
        const {readLedger,commitLedger,workspacePreview}=await import('./nextgen/repository.mjs');
        if(workspacePreview()!=='sample')throw Error('Test requires sample database');
        const l=await readLedger();
        const room=l.records.find(r=>r.entity==='budget_item'&&r.data.category==='HOUSING');
        l.records.push({id:crypto.randomUUID(),revision:1,entity:room.entity,
          data:{...room.data,description:'Test lodging',amount:100}});
        const stages=l.records.filter(r=>r.entity==='itinerary_stage'&&r.data.trip_id==='poland');
        const d=stages[0].data;
        d.route_geometry=[[d.departure_lon,d.departure_lat],[d.arrival_lon,d.arrival_lat]];
        const missing=stages.at(-1).data;
        missing.arrival_location='Unresolved test stop';
        missing.arrival_lon=missing.arrival_lat=null;
        await commitLedger(l.revision,l,'Synthetic test');
    }""")
    reload()
    group=page.locator('[data-expense-group="Budget:HOUSING"]')
    group.locator('.workie-housing-order summary').click()
    button('Move up · Test lodging').click()
    button('Save order').click()
    expect(group.locator('.p4-row').first).to_contain_text('Test lodging')
    reload()
    expect(group.locator('.p4-row').first).to_contain_text('Test lodging')
    assert next(r for r in ledger()['records'] if r['data']['description']=='Test lodging')['data']['amount']==100
    print('Housing order persisted')

    button('Trips').click()
    expect(page.locator('.p4-map .route-line')).to_have_count(1)
    assert page.locator('.p4-map .marker').count()>=4
    page.locator('.p4-map-check summary').click()
    expect(page.locator('.p4-map-check')).to_contain_text('Location unresolved')
    expect(page.locator('.p4-map-check')).to_contain_text('Locations only')
    button('Edit locations').last.click()
    expect(page.locator('[name=arrival_lat]')).to_be_visible()
    button('Cancel').click()
    print('Mixed map, route, missing stop and manual editor passed')

    for width in [320,390,768,1440,1920]:
        page.set_viewport_size(dict(width=width,height=800))
        reload()
        button('Trips').click()
        page.locator('button[data-record=poland]:visible').first.click()
        expect(page.locator('.p4-itinerary li')).to_have_count(7)
        assert page.evaluate("""()=>{
            const itinerary=document.querySelector('.p4-itinerary');
            itinerary.lastElementChild.lastElementChild.scrollIntoView({block:'center',behavior:'instant'});
            for(let node=itinerary;node!==document.body;node=node.parentElement){
              if(node.scrollHeight>node.clientHeight+1&&['auto','scroll','hidden'].includes(getComputedStyle(node).overflowY))return false;
            }
            return scrollY>0&&document.documentElement.scrollWidth<=innerWidth;
        }"""),width
        if width>=881:
            expect(page.locator('.p4-list')).to_have_css('position','sticky')
            expect(page.locator('.p4-itinerary-header')).to_have_css('position','sticky')
        button('Prep').click()
        button('FX Management').click()
        expect(page.locator('#ng-fx-monthly')).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
        print('Scroll and width passed',width)

    page.evaluate("""async()=>{
        const {readLedger,commitLedger}=await import('./nextgen/repository.mjs');
        const l=await readLedger();
        l.settings.language='zh-Hant';
        await commitLedger(l.revision,l,'Synthetic language test');
    }""")
    reload()
    for label in ['目前預算','已記錄付款','AI Import']:
        expect(page.locator('body')).to_contain_text(label)
    button('旅程').click()
    expect(page.locator('.p4-list h2')).to_have_text('旅行計劃')
    button('前置').click()
    for label in ['每週記錄','已批待放','工作與收入']:
        expect(page.locator('body')).to_contain_text(label)
    print('Chinese labels passed')


if __name__=='__main__':
    root=Path(__file__).resolve().parents[1]
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        origin=f'http://127.0.0.1:{server.server_port}'
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
        page=browser.new_page(viewport=dict(width=1440,height=900),reduced_motion='reduce',
                              service_workers='block',permissions=['clipboard-read','clipboard-write'])
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
        page.set_default_timeout(5000)
        page.goto(origin+'/?workspace=sample')
        verify(page)
        assert not errors,errors
        browser.close()
        server.shutdown()
