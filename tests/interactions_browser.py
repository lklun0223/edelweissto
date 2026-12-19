"""Focused P5.3 checks against the generated synthetic Pages bundle."""
import os
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

from browser import Handler


def verify(page, url, width, dark, language, screenshot_dir):
    page.goto(url)
    expect(page.locator('.p4-list')).to_be_visible()
    page.evaluate("""async(language)=>{
        const {readLedger,commitLedger,workspacePreview}=await import('./nextgen/repository.mjs');
        const {aiRecordModule,fxAccountIds}=await import('./nextgen/wtp.mjs');
        if(workspacePreview()!=='sample')throw Error('Sample only');
        const ledger=await readLedger(),accounts=fxAccountIds(ledger.records);
        ledger.settings.language=language;
        ledger.settings.money_display='HKD';
        ledger.records=ledger.records.filter(row=>aiRecordModule(row,accounts)!=='fx');
        const poland=ledger.records.filter(row=>row.entity==='itinerary_stage'&&row.data.trip_id==='poland');
        for(const {data} of poland)for(const end of ['departure','arrival']){
            delete data[end+'_lat'];
            delete data[end+'_lon'];
            data[end+'_country']=data[end+'_location']==='Vienna'?'Austria':'Poland';
        }
        ledger.records.push({
            id:'stage-krk-bts',entity:'itinerary_stage',revision:1,
            data:{trip_id:'poland',sequence:20,description:'Airport connection',mode:'flight',
                departure_location:'Kraków Airport (KRK)',departure_country:'Poland',
                arrival_location:'Bratislava Airport (BTS)',arrival_country:'Slovakia'},
        });
        await commitLedger(ledger.revision,ledger,'Synthetic P5.3 interaction test');
    }""", language)
    page.reload()
    theme=page.locator('#ng-theme')
    if theme.get_attribute('aria-pressed')!=str(dark).lower():
        theme.click()
    expect(theme).to_have_attribute('aria-pressed',str(dark).lower())
    zh=language=='zh-Hant'

    def route(name):
        page.locator(f'[data-ng-view="{name}"]:visible').first.click()

    def fits():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')

    route('Trips')
    page.locator('.p4-row[data-record=poland]:visible').first.click()
    map_frame=page.locator('.p4-map')
    expect(map_frame.locator('.marker-number')).to_have_text(['1','2','3','4','5','6'])
    expect(map_frame.locator('.route-planned').first).to_be_visible()
    assert map_frame.locator('.route-planned').first.evaluate("(line)=>getComputedStyle(line).strokeDasharray!=='none'")
    expect(map_frame.locator('.route-line')).to_have_count(0)
    expect(page.locator('.p4-unresolved-locations,.p4-location-lookup')).to_have_count(0)
    map_check=map_frame.evaluate("""(map)=>{
        const labels=[...map.querySelectorAll('.marker-label')].filter(label=>getComputedStyle(label).visibility==='visible');
        const dots=[...map.querySelectorAll('.marker-dot')];
        const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
        const distinct=(items)=>items.every((item,i)=>items.slice(i+1).every(other=>
          !overlap(item.getBoundingClientRect(),other.getBoundingClientRect())));
        return {labels: labels.map(label=>label.textContent),labelSpace:distinct(labels),dotSpace:distinct(dots),
        labelsClear:labels.every(label=>dots.every(dot=>!overlap(label.getBoundingClientRect(),dot.getBoundingClientRect())))};
    }""")
    assert {'Vienna','BTS','Kraków','KRK'}.issubset(map_check['labels']) and all(map_check.values()),map_check
    bts=map_frame.get_by_role('button',name='6 · Bratislava Airport (BTS)',exact=True)
    bts.focus()
    bts.press('Enter')
    expect(page.locator('.p4-itinerary [data-stage=stage-krk-bts]')).to_have_attribute('aria-pressed','true')
    expect(bts).to_have_attribute('aria-pressed','true')
    fits()
    if screenshot_dir and dark and width==1920:
        map_frame.screenshot(path=str(screenshot_dir/f'p53-map-{width}.png'))

    nav=page.locator('.p4-trip-nav')
    expect(nav.locator('a')).to_have_text(['總覽','行程','費用','付款記錄'] if zh else ['Overview','Itinerary','Costs','Payments'])
    expect(nav).to_have_css('position','sticky')
    for section in ['itinerary','costs','payments','overview']:
        target=page.locator('#trip-'+section)
        nav.locator(f'a[href="#trip-{section}"]').click()
        expect(nav.locator('[aria-current=location]')).to_have_attribute('href','#trip-'+section)
        assert target.evaluate('(element)=>element.getBoundingClientRect().top<innerHeight')
    expect(page.locator('#trip-payments')).to_have_attribute('open','')
    page.evaluate("""async()=>{
        let stable=0,last=scrollY;
        while(stable<6){
          await new Promise(requestAnimationFrame);
          stable=last===scrollY?stable+1:0;
          last=scrollY;
        }
    }""")
    page.locator('#trip-itinerary').evaluate("""node=>{
        const nav=document.querySelector('.p4-trip-nav');
        const offset=(parseFloat(getComputedStyle(nav).top)||0)+nav.offsetHeight;
        window.scrollTo({top:scrollY+node.getBoundingClientRect().top-offset+25,behavior:'instant'});
    }""")
    expect(nav.locator('[aria-current=location]')).to_have_attribute('href','#trip-itinerary')
    fits()

    route('Pre-departure')
    weekly=page.locator('.ng-weekly-formula')
    chart=page.locator('.ng-week-savings-chart')
    week=weekly.get_attribute('data-sunday')
    expect(chart.locator('[aria-pressed=true]')).to_have_attribute('data-sunday',week)
    missing=chart.locator('[data-status="Missing week"]').first
    missing_date=missing.get_attribute('data-sunday')
    missing.click()
    expect(weekly).to_have_attribute('data-sunday',missing_date)
    expect(chart.locator('[aria-pressed=true]')).to_have_attribute('data-sunday',missing_date)
    expect(weekly.locator('[data-formula=closing]')).to_contain_text('該週沒有紀錄' if zh else 'Missing week')
    weekly.locator('[data-prep-week=next]').click()
    expect(chart.locator('[aria-pressed=true]')).to_have_attribute('data-sunday',weekly.get_attribute('data-sunday'))
    expect(page.locator('.ng-formula-records [data-entry-anchor]')).to_have_count(0)
    expect(chart.locator('.ng-week-chart-scroll')).to_have_css('overflow-x','auto')
    page.locator('[data-prep-tool=fx]').click()
    expect(page.get_by_role('heading',name='資金配置目標' if zh else 'Funding targets')).to_be_visible()
    fits()

    page.get_by_role('button',name='AI Import',exact=True).first.click()
    dialog=page.locator('dialog.ng-ai-import')
    dialog.get_by_role('button',name='準備 Instructions' if zh else 'Prepare for AI',exact=True).click()
    summary=dialog.locator('.ng-ai-export-summary')
    expect(summary).to_contain_text('匯率兌換' if zh else 'FX Management')
    expect(summary).to_contain_text('0')
    expect(dialog.locator('.ng-ai-records')).to_contain_text('仍可匯入新記錄' if zh else 'You can still import new records.')
    advanced=summary.locator('.ng-ai-preview-disclosure')
    expect(advanced).not_to_have_attribute('open','')
    advanced.locator(':scope > summary').click()
    expect(advanced.locator('.ng-ai-sharing > summary')).to_be_visible()
    advanced.locator(':scope > summary').click()
    assert dialog.evaluate('(el)=>el.scrollWidth<=el.clientWidth+1')
    if screenshot_dir and not dark and not zh:
        dialog.screenshot(path=str(screenshot_dir/f'p53-ai-{width}.png'))
    copy=dialog.get_by_role('button',name='複製 Instructions' if zh else 'Copy Instructions',exact=True)
    expect(copy).to_be_enabled()
    copy.click()
    expect(dialog.locator('#ng-transfer-input')).to_be_focused()
    prompt=page.evaluate('navigator.clipboard.readText()')
    assert 'fx_plan:' in prompt and 'budget_item:' not in prompt
    print(f'{width}px {language} {"Night" if dark else "Day"}: map, Trip anchors, Prep and AI verified')


if __name__=='__main__':
    root=Path(__file__).resolve().parents[1]/'.workie-staging'
    assert (root/'index.html').is_file(), 'Run node staging/build.mjs before this test'
    screenshot_dir=Path(os.environ['WORKIE_SCREENSHOTS']) if 'WORKIE_SCREENSHOTS' in os.environ else None
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        url=f'http://127.0.0.1:{server.server_port}/'
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
        for width,dark,language,reduced in [
            (320,False,'en','reduce'),(320,True,'zh-Hant','reduce'),
            (1920,False,'zh-Hant','no-preference'),(1920,True,'en','no-preference'),
        ]:
            page=browser.new_page(viewport={'width':width,'height':900},reduced_motion=reduced,
                                  permissions=['clipboard-read','clipboard-write'])
            errors=[]
            page.on('pageerror',lambda error:errors.append(str(error)))
            page.route('**/*',lambda route:route.continue_() if route.request.url.startswith(url) else route.abort())
            page.set_default_timeout(7500)
            verify(page,url,width,dark,language,screenshot_dir)
            assert not errors,errors
            page.close()
        browser.close()
