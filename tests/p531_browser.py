"""Verify P5.3.1 against the generated synthetic staging site and mocked FX provider."""
import json
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import parse_qs, urlparse
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

from browser import Handler


def navigate(page, view):
    page.locator(f'[data-ng-view="{view}"]:visible').first.click()


def read_ledger(page):
    return page.evaluate("async()=> (await import('./nextgen/repository.mjs')).readLedger()")


def button(host, name):
    return host.get_by_role('button', name=name, exact=True).first


def verify(page, url):
    page.goto(url)
    expect(page.locator('.p4-list')).to_be_visible()
    navigate(page, 'Trips')
    page.locator('.p4-row[data-record=poland]').click()
    expect(page.locator('.p4-itinerary li')).to_have_count(7)
    expect(page.locator('.p4-unresolved-locations')).to_have_count(0)
    page.evaluate("""async()=>{
        const {readLedger,commitLedger,workspacePreview}=await import('./nextgen/repository.mjs');
        if(workspacePreview()!=='sample')throw Error('Sample only');
        const ledger=await readLedger();
        for(const id of ['gdn','krk','zak']){
          const {data}=ledger.records.find(row=>row.id==='sample-itinerary:poland:'+id);
          for(const part of ['location','lat','lon','at'])delete data['departure_'+part];
        }
        await commitLedger(ledger.revision,ledger,'P5.3.1 one-location stays on saved Poland plan');
    }""")
    page.reload()
    navigate(page, 'Trips')
    trip=page.locator('.p4-row[data-record=poland]:visible')
    if trip.count():
        trip.first.click()
    expect(page.locator('.p4-map .marker')).to_have_count(4)
    expect(page.locator('.p4-unresolved-locations')).to_have_count(0)
    checks=page.locator('.p4-map-check')
    checks.locator('summary').click()
    expect(checks.get_by_text('Known location',exact=False)).to_have_count(3)
    unpaid=page.locator('.p4-cost-row').filter(has_text='Meals, museum and ridge walk')
    expect(unpaid.locator('.p4-pill')).to_have_text('Unpaid')
    expect(unpaid).not_to_contain_text('Recorded payment')
    expect(unpaid).not_to_contain_text('left')
    partial=page.locator('.p4-cost-row').filter(has_text='Flights, rail and coach')
    expect(partial.locator('.p4-pill')).to_have_text('Partly paid')
    expect(partial).to_contain_text('Recorded payment')
    expect(partial).to_contain_text('left')

    unpaid.locator('summary[aria-label="Cost actions"]').click()
    button(unpaid, 'Edit cost').click()
    editor=page.locator('dialog[open]')
    button(editor, 'Add payment recommendation').click()
    editor.locator('[data-recommendation]').fill('Cash')
    editor.locator('[type=submit]').click()
    expect(editor).to_have_count(0)
    expect(unpaid.locator('.p4-recommendations')).to_have_text('Cash')

    navigate(page, 'Budget')
    row=page.locator('.p4-row[data-record=flight]')
    if row.is_visible():
        row.click()
    detail=page.locator('.p4-detail')
    expect(detail.locator('.p4-recommendations')).to_have_count(0)
    payment=next(row for row in read_ledger(page)['records'] if row['id']=='flight-pay')
    button(detail,'Edit').click()
    budget_form=detail.locator('.p4-record-form')
    for index,label in enumerate(['WeWa','Citi GW','Mox','Cash']):
        button(budget_form,'Add payment recommendation').click()
        budget_form.locator('[data-recommendation]').nth(index).fill(label)
    budget_form.locator('[data-move-up]').nth(1).click()
    budget_form.get_by_role('button',name='Remove method',exact=True).last.click()
    budget_form.locator('[type=submit]').click()
    expect(detail.locator('.p4-recommendations > span')).to_have_text(['Citi GW','WeWa','Mox'])
    page.reload()
    row=page.locator('.p4-row[data-record=flight]')
    expect(row.locator('.p4-recommendations > span')).to_have_text(['Citi GW','WeWa','Mox'])
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    if row.is_visible():
        row.click()
    expect(detail.locator('.p4-recommendations > span')).to_have_text(['Citi GW','WeWa','Mox'])

    if page.locator('.p4-back:visible').count():
        page.locator('.p4-back:visible').first.click()
    button(page,'AI Import').click()
    dialog=page.locator('.ng-ai-import')
    button(dialog,'Prepare for AI').click()
    expect(dialog.locator('.ng-ai-records')).to_be_visible()
    dialog.locator('[data-planning-scope=trips]').check()
    dialog.locator('#ng-ai-record-list').get_by_text('Hong Kong–Vienna return flight',exact=True).click()
    dialog.locator('#ng-ai-record-list').get_by_text('Meals, museum and ridge walk',exact=True).click()
    for width,height in ((320,568),(320,900),(1440,900)):
        page.set_viewport_size({'width':width,'height':height})
        assert dialog.evaluate("""sheet=>{
          const list=sheet.querySelector('.ng-ai-records');
          const retained=['header','.ng-ai-scope-line','.ng-ai-export-summary','.ng-ai-footer']
             .map(selector=>sheet.querySelector(selector));
          const top=retained.map(node=>node.getBoundingClientRect().top);
          list.scrollTop=list.scrollHeight;
          return list.scrollTop>0&&sheet.scrollWidth<=sheet.clientWidth+1&&retained.every((node,index)=>
             Math.abs(node.getBoundingClientRect().top-top[index])<1&&top[index]>=0&&node.getBoundingClientRect().bottom<=innerHeight+1);
        }""")
    button(dialog,'Copy Instructions').click()
    expect(dialog.locator('.ng-ai-response h3')).to_be_focused()
    instructions=page.evaluate('navigator.clipboard.readText()')
    assert 'short payment-method abbreviations' in instructions and '"recommended_payment_methods"' in instructions
    original=read_ledger(page)
    rows={record['id']:record for record in original['records']}
    def update(identity,labels):
        record=rows[identity]
        return {'op':'UPDATE','entity':record['entity'],'record_id':identity,
                'expected_revision':record['revision'],'changes':{'recommended_payment_methods':labels}}
    planned={'description':'Synthetic Cash planning','amount':42,'currency':'HKD',
             'category':'FOOD','priority':'MEDIUM','due_date':None,'recommended_payment_methods':['WeWa','Cash']}
    payload={'protocol':'workie-transfer','version':1,'batch_id':str(uuid4()),'operations':[
        {'op':'ADD','entity':'budget_item','data':planned},
        {'op':'ADD','entity':'trip_budget_item','data':{**planned,'description':'Synthetic trip planning','trip_id':'poland'}},
        update('flight',['Revolut','Citi GW']),update('poland-outings',[]),
    ]}
    page.locator('.ng-ai-manual > summary').click()
    dialog.locator('#ng-transfer-input').fill(json.dumps(payload))
    button(dialog,'Review changes').click()
    review=dialog.locator('.ng-ai-change > .ng-ai-new-details,.ng-ai-change > .ng-ai-changes')
    expect(review.get_by_text('Recommended payment methods',exact=True)).to_have_count(4)
    correction=dialog.locator('[data-operation-index="2"] .ng-ai-correct')
    correction.locator('summary').click()
    expect(correction.locator('[data-recommendation]')).to_have_count(2)
    correction.locator('[data-recommendation]').last.fill('Wise')
    button(correction,'Check corrected fields').click()
    expect(review.get_by_text('Revolut · Wise',exact=True)).to_be_visible()
    assert read_ledger(page)['revision']==original['revision']
    button(dialog,'Confirm 4 changes').click()
    button(dialog,'Done').click()
    page.reload()
    saved=read_ledger(page)['records']
    assert next(r for r in saved if r['id']=='flight-pay')==payment
    assert next(r for r in saved if r['id']=='flight')['data']['recommended_payment_methods']==['Revolut','Wise']
    assert next(r for r in saved if r['id']=='poland-outings')['data']['recommended_payment_methods']==[]
    assert sum(r['data'].get('recommended_payment_methods')==['WeWa','Cash'] for r in saved)==2
    print('Saved Poland stays, Trip cost states, manual recommendations, scroll layout and AI ADD/UPDATE passed')


def verify_retry(page,url):
    recovered=False
    def mock_rate(route):
        query=parse_qs(urlparse(route.request.url).query)
        headers={'access-control-allow-origin':'*'}
        if not recovered:
            route.fulfill(status=503,headers=headers,body='')
            return
        route.fulfill(status=200,headers=headers,json=[{'date':query['to'][0],
            'base':query['base'][0],'quote':'HKD','rate':8.5}])
    page.route('https://api.frankfurter.dev/**',mock_rate)
    page.goto(url+'?workspace=sample')
    expect(page.locator('.p4-list')).to_be_visible()
    page.evaluate("""async()=>{
      const {readLedger,commitLedger}=await import('./nextgen/repository.mjs');
      const ledger=await readLedger();
      ledger.settings.auto_fx={...ledger.settings.auto_fx,enabled:true};
      ledger.records.push({entity:'budget_item',id:'retry-fixture',revision:1,data:{
        description:'Synthetic EUR plan',priority:'MEDIUM',category:'FOOD',currency:'EUR',amount:50,due_date:null
      }});
      await commitLedger(ledger.revision,ledger,'P5.3.1 Home unavailable reference');
    }""")
    page.reload()
    navigate(page,'Home')
    status=page.locator('.workie-home-reference')
    expect(status).to_contain_text('Reference unavailable · retry available')
    retry=button(status,'Retry')
    assert retry.evaluate("""control=>{
      control.click();
      return control.disabled&&control.getAttribute('aria-busy')==='true'&&
        control.closest('.workie-home-reference').textContent.includes('Checking rates');
    }""")
    expect(status).to_contain_text('Still unavailable')
    expect(retry).to_be_enabled()
    recovered=True
    retry.click()
    expect(status.locator('output')).to_have_text('Automatic references up to date')
    expect(page.get_by_text('Reference rates updated.',exact=True)).to_be_attached()
    print('Exact Home status exposes Retry with loading, failure and recovery')


if __name__=='__main__':
    repo=Path(__file__).resolve().parents[1]
    assert (repo/'.workie-staging'/'index.html').is_file(), 'Run node staging/build.mjs first'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
        for directory,test in [(repo/'.workie-staging',verify),(repo/'.workie-staging',verify_retry)]:
            with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(directory))) as server:
                Thread(target=server.serve_forever,daemon=True).start()
                url=f'http://127.0.0.1:{server.server_port}/'
                page=browser.new_page(viewport={'width':320 if test==verify else 1440,'height':900},
                                      reduced_motion='reduce',permissions=['clipboard-read','clipboard-write'],
                                      service_workers='block')
                errors=[]
                page.on('pageerror',lambda error:errors.append(str(error)))
                page.route('**/*',lambda route:route.continue_() if route.request.url.startswith(url) else route.abort())
                page.set_default_timeout(9000)
                test(page,url)
                assert not errors,errors
                page.close()
        browser.close()
