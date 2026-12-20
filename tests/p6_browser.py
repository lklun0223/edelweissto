"""Exercise the rendered P6 workflows using only a generated synthetic workspace."""
import json
import os
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

from browser import Handler


def button(host, label):
    return host.get_by_role('button', name=label, exact=True).first


def route(page, name):
    page.locator(f'[data-ng-view="{name}"]:visible').first.click()
    expect(page.locator('#nextgen-workspace')).to_have_attribute('data-route', name)


def records(page):
    return page.evaluate("async()=> (await (await import('./nextgen/repository.mjs')).readLedger()).records")


def capture(page, label):
    directory=os.environ.get('WORKIE_SCREENSHOTS')
    if directory:
        page.screenshot(path=str(Path(directory)/f'p6-{label}.png'), animations='disabled')


def set_clipboard(page,text):
    page.evaluate('text=>navigator.clipboard.writeText(text)',text)


def import_flow(page,view):
    button(page,'AI Import').click()
    dialog=page.locator('.ng-ai-import')
    button(dialog,'Prepare for AI').click()
    expect(dialog.locator('.ng-ai-export-summary')).to_be_visible()
    dialog.locator('[data-record-select=pass]').check()
    capture(page,view+'-prepare')
    button(dialog,'Copy Instructions').click()
    expect(dialog).to_have_attribute('data-ai-stage','paste')
    expect(dialog.locator('#ng-transfer-input')).to_be_hidden()
    expect(button(dialog,'Paste from clipboard')).to_be_visible()
    capture(page,view+'-paste')
    set_clipboard(page,'{broken response')
    button(dialog,'Paste from clipboard').click()
    expect(dialog.get_by_text('Response received.',exact=True)).to_be_visible()
    button(dialog,'Review changes').click()
    expect(dialog.locator('.ng-ai-issue')).to_be_visible()
    assert not dialog.locator('.ng-ai-issue details').evaluate('(el)=>el.open')
    capture(page,view+'-error')
    old=next(row for row in records(page) if row['id']=='pass')
    data={'description':'Synthetic taxi plan','amount':56,'currency':'HKD','category':'TRANSPORT','priority':'MEDIUM','due_date':None}
    batch={'protocol':'workie-transfer','version':1,'batch_id':str(uuid4()),'operations':[
      {'op':'ADD','entity':'budget_item','data':data},
      {'op':'UPDATE','entity':'budget_item','record_id':old['id'],'expected_revision':old['revision'],'changes':{'amount':2500}},
    ]}
    set_clipboard(page,json.dumps(batch))
    button(dialog,'Replace from clipboard').click()
    button(dialog,'Review changes').click()
    expect(dialog.locator('.ng-ai-change')).to_have_count(2)
    expect(dialog.locator('.ng-ai-change .ng-ai-compare')).to_contain_text('2,500')
    assert dialog.locator('.ng-ai-change').evaluate_all('(cards)=>cards.every(card=>card.scrollWidth<=card.clientWidth+1)')
    capture(page,view+'-review')
    correction=dialog.locator('.ng-ai-change[data-operation-index="1"] .ng-ai-correct')
    correction.locator('summary').click()
    correction.locator('input').first.fill('2400')
    button(correction,'Check corrected fields').click()
    expect(dialog.locator('.ng-ai-change .ng-ai-compare')).to_contain_text('2,400')
    assert not any(row['data']['description']=='Synthetic taxi plan' for row in records(page))
    button(dialog,'Confirm 2 changes').click()
    expect(dialog).to_have_attribute('data-ai-stage','done')
    capture(page,view+'-done')
    button(dialog,'Done').click()
    expect(page.locator('#ng-global-undo')).to_be_enabled()
    page.locator('#ng-global-undo').click()
    expect(page.locator('.p4-list')).to_be_visible()
    after=records(page)
    assert not any(row['data']['description']=='Synthetic taxi plan' for row in after)
    assert next(row for row in after if row['id']=='pass')['data']['amount']==old['data']['amount']
    page.locator('#ng-global-undo').focus()
    page.keyboard.press('Control+Shift+z')
    expect(page.get_by_text('Synthetic taxi plan',exact=True).first).to_be_visible()
    assert next(row for row in records(page) if row['id']=='pass')['data']['amount']==2400
    print(view+' AI Prepare, Paste, error, correction, receipt and atomic Undo/Redo passed')


def touch(client,kind,points):
    client.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[
        {'x':x,'y':y,'id':index} for index,(x,y) in enumerate(points)
    ]})


def surface(page):
    expect(page.locator('.p4-list')).to_be_visible()
    page.evaluate("""async()=>{
      const {readLedger,commitLedger}=await import('./nextgen/repository.mjs');
      const ledger=await readLedger();
      ledger.records.find(row=>row.id==='pass').data.recommended_payment_methods=['WeWa','Cash','Citi GW'];
      const room=ledger.records.find(row=>row.id==='residence');
      ledger.records.push({...room,id:'p6-housing',revision:1,data:{...room.data,description:'Synthetic housing alternative'}});
      await commitLedger(ledger.revision,ledger,'Synthetic recommendations');
    }""")
    page.reload()
    row=page.locator('.p4-row[data-record=pass]')
    row.click()
    button(page,'Record payment').click()
    editor=page.locator('#ng-editor[open]')
    expect(editor.locator('[name=amount]')).to_have_value('2648.52')
    expect(editor.locator('[name=payment_method]')).to_have_value('')
    date=editor.locator('[name=date]')
    today=date.input_value()
    button(editor,'Previous day').click()
    assert date.input_value()<today
    button(editor,'Next day').click()
    expect(date).to_have_value(today)
    page.evaluate("""()=>{window.openedPicker=false;
      document.querySelector('#ng-editor [name=date]').showPicker=()=>{window.openedPicker=true;};}""")
    date.click()
    assert page.evaluate('openedPicker')
    button(editor,'WeWa').click()
    expect(editor.locator('[name=payment_method]')).to_have_value('CREDIT_CARD')
    editor.locator('[name=amount]').fill('14')
    capture(page,'quick-payment')
    button(editor,'Save payment').click()
    expect(editor).to_have_count(0)
    last=records(page)[-1]
    assert last['data']['amount']==14 and last['data']['payment_method']=='CREDIT_CARD'
    page.locator('#ng-global-undo').click()
    expect(page.locator('#ng-global-undo')).not_to_be_enabled()
    assert not any(row['id']==last['id'] for row in records(page))
    navigate_back=page.locator('.p4-back:visible')
    if navigate_back.count():
        navigate_back.click()

    client=page.context.new_cdp_session(page)
    row.scroll_into_view_if_needed()
    rect=row.bounding_box()
    x=rect['x']+rect['width']*.78
    y=rect['y']+rect['height']/2
    touch(client,'touchStart',[(x,y)])
    touch(client,'touchMove',[(x,y-65)])
    touch(client,'touchEnd',[])
    expect(page.locator('.p4-touch-action')).to_have_count(0)
    row.scroll_into_view_if_needed()
    rect=row.bounding_box()
    y=rect['y']+rect['height']/2
    touch(client,'touchStart',[(x,y)])
    touch(client,'touchMove',[(x-84,y)])
    touch(client,'touchEnd',[])
    expect(button(page.locator('.p4-list'),'Record payment')).to_be_visible()
    row.scroll_into_view_if_needed()
    rect=row.bounding_box()
    x,y=rect['x']+rect['width']/2,rect['y']+rect['height']/2
    touch(client,'touchStart',[(x,y)])
    page.wait_for_timeout(580)
    touch(client,'touchEnd',[])
    expect(page.locator('.p4-list')).to_be_visible()
    button(page.locator('.p4-list'),'Record payment').click()
    expect(editor).to_be_visible()
    grip=editor.locator('.ng-sheet-grip').bounding_box()
    x,y=grip['x']+grip['width']/2,grip['y']+grip['height']/2
    touch(client,'touchStart',[(x,y)])
    touch(client,'touchMove',[(x,y+95)])
    touch(client,'touchEnd',[])
    expect(editor).to_have_count(0)
    housing=page.locator('.workie-housing-order')
    housing.locator('summary').click()
    housing.locator('li').last.scroll_into_view_if_needed()
    first=housing.locator('.workie-order-grip').first.bounding_box()
    last=housing.locator('.workie-order-grip').last.bounding_box()
    x=last['x']+last['width']/2
    touch(client,'touchStart',[(x,last['y']+last['height']/2)])
    touch(client,'touchMove',[(x,first['y']+first['height']/2)])
    touch(client,'touchEnd',[])
    expect(housing.locator('li').first).to_contain_text('Synthetic housing alternative')
    button(housing,'Save order').click()
    page.wait_for_function("""async()=> {
      const {readLedger}=await import('./nextgen/repository.mjs');
      return (await readLedger()).records.some(row=>row.id==='p6-housing'&&row.data.display_order===1);
    }""")

    route(page,'Home')
    funding=page.locator('[data-finance-metric=projected] dd')
    starting=funding.get_attribute('data-cents')
    route(page,'Trips')
    scenario=page.locator('[data-scenario-trip=danube]')
    expect(scenario).to_have_attribute('aria-pressed','false')
    before=records(page)
    scenario.click()
    expect(scenario).to_have_attribute('aria-pressed','true')
    route(page,'Home')
    expect(page.locator('.ng-scenario-projection')).to_contain_text('Scenario projection')
    expect(funding).to_have_attribute('data-cents',starting)
    assert records(page)==before
    route(page,'Trips')
    expect(scenario).to_have_attribute('aria-pressed','true')
    scenario.click()
    expect(scenario).to_have_attribute('aria-pressed','false')
    page.locator('[data-record=poland]').first.click()
    map_area=page.locator('.p4-map')
    expect(map_area.locator('.marker')).to_have_count(4)
    map_area.scroll_into_view_if_needed()
    box=map_area.bounding_box()
    x,y=box['x']+box['width']/2,box['y']+box['height']/2
    touch(client,'touchStart',[(x-20,y),(x+20,y)])
    touch(client,'touchMove',[(x-55,y),(x+55,y)])
    touch(client,'touchEnd',[])
    svg=map_area.locator('.cartography')
    expect(svg).to_have_attribute('data-zoomed','')
    from_viewbox=svg.get_attribute('viewBox')
    touch(client,'touchStart',[(x,y)])
    touch(client,'touchMove',[(x-36,y+15)])
    touch(client,'touchEnd',[])
    assert svg.get_attribute('viewBox')!=from_viewbox
    button(map_area,'Reset map').click()
    expect(map_area.locator('.cartography')).not_to_have_attribute('data-zoomed','')
    order=page.locator('[data-itinerary-order]')
    order.locator('summary').click()
    assert order.locator('.workie-order-grip').count()==7
    expect(order.get_by_role('button',name='Move down · Stay in Gdańsk')).to_be_enabled()

    route(page,'Budget')
    page.evaluate("""async()=>{
      const {readLedger,commitLedger}=await import('./nextgen/repository.mjs');
      const ledger=await readLedger();
      const row=ledger.records.find(row=>row.id==='pass');
      row.data.note='Later edit from another session';row.revision++;
      await commitLedger(ledger.revision,ledger,'Simulated external edit');
    }""")
    page.keyboard.press('Control+z')
    expect(page.locator('#ng-global-undo')).to_be_disabled()
    assert next(row for row in records(page) if row['id']=='pass')['data']['note']=='Later edit from another session'
    print('Quick Payment, date picker, gestures, scenario, Undo and conflict protection passed')


if __name__=='__main__':
    repo=Path(__file__).resolve().parents[1]
    bundle=repo/'.workie-staging'
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(bundle))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        url=f'http://127.0.0.1:{server.server_port}/'
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
        for width,height,label in [(390,800,'mobile'),(1440,900,'desktop')]:
            page=browser.new_page(viewport={'width':width,'height':height},has_touch=label=='mobile',
                                  permissions=['clipboard-read','clipboard-write'],reduced_motion='reduce')
            errors=[]
            page.on('pageerror',lambda error:errors.append(str(error)))
            page.route('**/*',lambda request:request.continue_() if request.request.url.startswith(url) else request.abort())
            page.set_default_timeout(8500)
            page.goto(url)
            import_flow(page,label)
            assert not errors,errors
            page.close()
        page=browser.new_page(viewport={'width':390,'height':800},has_touch=True,reduced_motion='reduce')
        page.route('**/*',lambda request:request.continue_() if request.request.url.startswith(url) else request.abort())
        page.goto(url)
        surface(page)
        for width,height in [(320,568),(360,640),(390,740),(430,800),(740,390),(820,1100)]:
            page.set_viewport_size({'width':width,'height':height})
            for view in ('Home','Budget','Trips','Pre-departure','Settings'):
                route(page,view)
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,height,view)
                if view=='Pre-departure':
                    button(page,'FX Management').click()
                    expect(page.get_by_role('heading',name='Funding targets')).to_be_visible()
                    button(page,'Back to Prep').click()
        print('Home, Budget, Trips, Prep, FX and Settings navigated at phone, landscape and tablet widths')
        browser.close()
