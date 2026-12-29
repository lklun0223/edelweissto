"""Round trip the generated FX instructions against the synthetic staging build."""
import json
import os
import re
from pathlib import Path
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

from p6_browser import button, records, route, set_clipboard
from p6_outstanding_browser import serve


def new(entity, **data):
    return {'op': 'ADD', 'entity': entity, 'data': data}


def packet(operations):
    return json.dumps({'protocol': 'workie-transfer', 'version': 1, 'batch_id': str(uuid4()), 'operations': operations})


def update(row, **changes):
    return {'op': 'UPDATE', 'entity': row['entity'], 'record_id': row['id'],
            'expected_revision': row['revision'], 'changes': changes}


def import_batch(page, mode, ops, review):
    button(page, 'AI Import').click()
    dialog = page.locator('.ng-ai-import')
    button(dialog, 'Prepare for AI').click()
    dialog.get_by_label('Chat', exact=True).select_option(label=mode)
    button(dialog, 'Copy Instructions').click()
    expect(dialog).to_have_attribute('data-ai-stage', 'paste')
    prompt = page.evaluate('navigator.clipboard.readText()')
    for rule in ('one fx_exchange per confirmed transaction', 'weighted average', 'fx_projection:', 'WeWa', 'target_breakdown', 'budget_record_id', 'item total MUST equal spending.amount', 'exchange_allocations', 'INCLUDING completed/paid items'):
        assert rule in prompt, rule
    for excluded in ('account:', 'account_id', 'balance_eur', 'cash_account_id'):
        assert excluded not in prompt, excluded
    # Use the exact per-export batch identifier shown to the external model.
    batch = {'protocol':'workie-transfer','version':1,'batch_id':re.search(r'"batch_id"\s*:\s*"([a-f0-9-]+)"',prompt)[1]}
    batch['operations'] = ops
    set_clipboard(page, json.dumps(batch))
    button(dialog, 'Paste from clipboard').click()
    button(dialog, 'Review changes').click()
    expect(dialog.locator('[data-import-module=fx]')).to_have_count(len(ops))
    review(dialog)
    button(dialog, 'Confirm '+str(len(ops))+(' change' if len(ops)==1 else ' changes')).click()
    expect(dialog).to_have_attribute('data-ai-stage', 'done')
    button(dialog, 'Done').click()


def verify(page, url, dark):
    page.goto(url)
    expect(page.locator('#ng-content .p4-list')).to_be_visible()
    month, day = page.evaluate("""async()=>{const {today}=await import('./nextgen/ledger.mjs');return [today().slice(0,7),today()];}""")
    legacy = [
        {**new('account', description='Legacy wallet', kind='BANK', currency='EUR'), 'local_ref': 'wallet'},
        new('fx_plan', description='Current departure plan', allocations=[{'account_id':'$ref:wallet','target_eur':500,'opening_eur':75}]),
        new('fx_projection', description='Earlier forecast', period='2025-02',
            allocations=[{'account_id':'$ref:wallet','balance_eur':75}]),
        new('fx_total', description='Earlier cumulative reference', amount=1750, as_of=day, note='Original reference source'),
    ]
    page.evaluate("""async text=>{
      const {readLedger,commitLedger}=await import('./nextgen/repository.mjs');
      const {prepareBatch}=await import('./nextgen/ledger.mjs');const ledger=await readLedger();
      const {next}=await prepareBatch(ledger,text);await commitLedger(ledger.revision,next,'Synthetic legacy FX fixture');
    }""",packet(legacy))
    page.reload()
    expect(page.locator('#ng-content .p4-list')).to_be_visible()
    theme=page.locator('#ng-theme')
    if theme.get_attribute('aria-pressed')!=str(dark).lower():
        theme.click()
    route(page, 'Pre-departure')
    card=page.locator('.ng-prep-fx-card')
    expect(card.locator('[data-fx-summary=exchanged]')).to_contain_text('1,750.00')
    card.click()
    expect(page.locator('#ng-fx-allocation')).to_contain_text('Legacy wallet')
    assert not page.get_by_text('Manage FX accounts',exact=True).count()
    all_records=records(page)
    plan=next(row for row in all_records if row['entity']=='fx_plan')
    reference=next(row for row in all_records if row['entity']=='fx_total')
    accounts=[row for row in all_records if row['entity']=='account']
    history=page.locator('#ng-fx-history')
    history.locator(':scope > summary').click()
    history.get_by_text('Historical exchange references',exact=True).click()
    expect(history).to_contain_text('Original reference source')
    expect(history).to_contain_text('Reference only')

    ops=[
        new('fx_exchange', description='Confirmed exchange A', eur_received=1150, rate=8.492),
        new('fx_exchange', description='Confirmed exchange B', eur_received=600, rate=8.460),
        update(reference, superseded=True),
        update(plan, target_eur=2500, remaining_eur=750,
            target_breakdown=[{'label':'EUR Cash','amount':500},{'label':'Citi GW','amount':2000}]),
        new('balance', description='Confirmed holdings', scope='FX_HOLDINGS', currency='EUR', as_of=day, amount=900),
        new('fx_projection', description='Current forecast', period=month, planned_eur=350, reserve_hkd=2200,
            holdings=[{'label':'EUR Cash','amount':420},{'label':'Citi GW','amount':1500}],
            spending=[{'label':'WeWa','amount':600,'currency':'HKD'},
                {'label':'Cash','amount':30,'currency':'EUR','items':[{'description':'Cash food','amount':30,'hkd_equivalent':250}]},
                {'label':'Cash','amount':10,'currency':'HKD','items':[{'description':'HK cash','amount':10,'eur_equivalent':1}]},
                {'label':'Citi GW','amount':60,'currency':'EUR','items':[{'description':'Card purchase','amount':60,'hkd_equivalent':500}]}]),
    ]
    def review(dialog):
        expect(dialog.get_by_text('Confirmed exchange A',exact=True)).to_be_visible()
        expect(dialog.get_by_text('Current forecast',exact=True)).to_be_visible()
        expect(dialog.get_by_text('The historical reference is retained.',exact=False)).to_be_visible()
        expect(dialog.get_by_text('Date unknown',exact=False)).to_have_count(2)
    import_batch(page,'Existing chat',ops,review)
    month_row=page.locator(f'#ng-fx-monthly [data-period="{month}"]')
    expect(month_row).to_contain_text('1,500.00')
    forecast=next(row for row in records(page) if row['entity']=='fx_projection' and row['data']['period']==month)
    import_batch(page,'New chat',[update(forecast,planned_eur=0)],lambda dialog:
        expect(dialog.locator('.ng-ai-changes')).to_contain_text('0.00'))
    page.reload()
    expect(page.locator('#ng-content .p4-list')).to_be_visible()
    route(page,'Pre-departure')
    expect(card.locator('[data-fx-summary=exchanged]')).to_contain_text('1,750.00')
    expect(card.locator('[data-fx-summary=month]')).to_contain_text('0.00')
    expect(card.locator('[data-fx-summary=remaining]')).to_contain_text('750.00')
    expect(card.locator('[data-fx-summary=holdings]')).to_contain_text('900.00')
    expect(card.locator('[data-fx-summary=target]')).to_contain_text('Citi GW')
    card.click()
    for value in ['420.00','1,500.00','2,200.00','600.00','HK$']:
        expect(month_row).to_contain_text(value)
    for value in ['Cash','Citi GW','WeWa']:
        expect(page.locator('.ng-fx-month-table thead')).to_contain_text(value)
    expect(page.locator('.ng-fx-timeline')).not_to_contain_text('WeWa')
    expect(page.locator('.ng-fx-timeline select')).to_have_count(0)
    expect(page.locator('.ng-fx-point-label').first).to_be_visible()
    assert page.locator('.ng-fx-point-label').count() >= 3
    assert len(set(page.locator('.ng-fx-point-label').evaluate_all("els=>els.map(el=>el.dataset.month)"))) >= 2
    page.evaluate("()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))")
    assert page.locator('.ng-fx-point-labels').evaluate_all("""plots=>plots.every(plot=>{const boxes=[...plot.children].map(el=>el.getBoundingClientRect());return boxes.every((a,i)=>boxes.slice(i+1).every(b=>a.right<=b.left+1||b.right<=a.left+1||a.bottom<=b.top+1||b.bottom<=a.top+1))})""")
    if page.locator('.ng-fx-all-months').get_attribute('open') is None:
        page.locator('.ng-fx-all-months > summary').click()
    month_row.locator('[data-fx-spending-amount="WeWa"]').click()
    breakdown=page.locator('.ng-fx-breakdown[open]')
    expect(breakdown).to_contain_text('Breakdown not provided')
    expect(breakdown).to_contain_text('600.00')
    breakdown.get_by_role('button',name='Close',exact=True).click()
    cash=month_row.locator('[data-fx-method="cash"]')
    expect(cash).to_have_count(1)
    for value in ['420.00','30.00','10.00']:
        expect(cash).to_contain_text(value)
    citi=month_row.locator('[data-fx-method="citi gw"]')
    expect(citi).to_have_count(1)
    expect(citi).to_contain_text('1,500.00')
    expect(citi).to_contain_text('60.00')
    cash.locator('.ng-fx-method-spend').first.click()
    expect(breakdown).to_contain_text('Cash food')
    expect(breakdown).not_to_contain_text('HK cash')
    breakdown.get_by_role('button',name='Close',exact=True).click()
    (cash.locator('.ng-fx-spending-all-mobile') if page.viewport_size['width']<=660 else page.locator('.ng-fx-method-heading[aria-label="Cash · All months"]')).click()
    expect(breakdown).to_contain_text('Cash food')
    expect(breakdown).to_contain_text('HK cash')
    expect(breakdown.locator('footer')).to_contain_text('31.00')
    expect(breakdown.locator('footer')).to_contain_text('260.00')
    breakdown.get_by_role('button',name='Close',exact=True).click()
    assert month_row.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
    history.locator(':scope > summary').click()
    expect(history.locator('tbody tr')).to_have_count(2)
    expect(history).to_contain_text('14,841.80')
    expect(history).to_contain_text('8.48103')
    history.get_by_text('Historical exchange references',exact=True).click()
    expect(history).to_contain_text('Reconciled to transactions')
    expect(history).to_contain_text('Original reference source')
    saved=records(page)
    assert [row for row in saved if row['entity']=='account']==accounts
    assert all('date' not in row['data'] and 'hkd_paid' not in row['data'] for row in saved if row['entity']=='fx_exchange')
    assert next(row for row in saved if row['id']==plan['id'])['data']['allocations']==plan['data']['allocations']
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    button(page,'Check allocations with AI').click()
    audit=page.locator('.ng-ai-import')
    expect(audit).to_have_attribute('data-ai-stage','prepare')
    expect(audit).to_contain_text('Budget and Trips financial records will be shared as read-only references.')
    button(audit,'Copy Instructions').click()
    expect(audit).to_have_attribute('data-ai-stage','paste')
    audit_prompt=page.evaluate('navigator.clipboard.readText()')
    for rule in ('ALLOCATION AUDIT','only FX is writable','Included reference context (read only)','unallocated'):
        assert rule in audit_prompt,rule
    assert 'Planning scope: FX Management.' in audit_prompt
    page.keyboard.press('Escape')
    expect(audit).to_have_count(0)
    # An independent future planning month must be an executable funding bridge, not a pile of balances.
    period='2030-02'
    cost=next(row for row in records(page) if row['entity']=='budget_item')
    executable=new('fx_projection',description='Executable month',period=period,opening_eur=200,opening_hkd=2000,
        planned_eur=50,fx_cost_hkd=420,exchange_allocations=[{'label':'Travel cash','amount':20,'currency':'EUR'},{'label':'Travel cash','amount':168,'currency':'HKD'},{'label':'Other card','amount':30,'currency':'EUR'},{'label':'Other card','amount':252,'currency':'HKD'}],holdings=[{'label':'Travel cash','amount':50},{'label':'Other card','amount':170}],
        reserve_hkd=1330,spending=[{'label':'New method','amount':250,'currency':'HKD','items':[{'description':cost['data']['description'],'budget_record_id':cost['id'],'amount':100,'eur_equivalent':12},{'description':'Synthetic transport','amount':150,'eur_equivalent':18}]}],
        funding_in=[],funding_out=[{'label':'EUR purchases','amount':30,'currency':'EUR'},{'label':'Card statement','amount':250,'currency':'HKD'}])
    import_batch(page,'Existing chat',[executable],lambda dialog:
        expect(dialog.get_by_text('Monthly funding reconciled',exact=True)).to_be_visible())
    forecast_row=page.locator(f'#ng-fx-monthly tr[data-period="{period}"]')
    if page.locator('.ng-fx-all-months').get_attribute('open') is None:
        page.locator('.ng-fx-all-months > summary').click()
    forecast_row.locator('.ng-fx-month-open').click()
    panel=page.locator('.ng-fx-month-funding')
    expect(panel).to_contain_text('Monthly funding reconciled')
    expect(panel.locator('.ng-fx-destination-list')).to_contain_text('Travel cash')
    expect(panel.locator('.ng-fx-month-method-name')).to_contain_text('New method')
    expect(panel.locator('.ng-fx-destination-list')).to_contain_text('168.00')
    expect(page.locator('.ng-fx-flow-overview')).to_contain_text('Budget and allocation')
    expect(page.locator('.ng-fx-allocation-inline')).to_contain_text('New method')
    page.locator('[data-allocation-method="new method"]').click()
    expect(breakdown).to_contain_text('Monthly breakdown')
    expect(breakdown).to_contain_text('28 Feb 2030')
    expect(breakdown).to_contain_text('250.00')
    breakdown.get_by_role('button',name='Close',exact=True).click()
    panel.locator('[data-month-target="HKD Reserved Funds"]').click()
    expect(breakdown).to_contain_text('1,330.00')
    expect(breakdown).to_contain_text('420.00')
    breakdown.get_by_role('button',name='Close',exact=True).click()
    page.evaluate("()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))")
    assert page.locator('.ng-fx-plot-scroll').evaluate_all("""scrolls=>scrolls.every(el=>{const marker=el.querySelector('.ng-fx-chart-cursor').getBoundingClientRect(),box=el.getBoundingClientRect();return marker.left>=box.left-1&&marker.right<=box.right+1})""")
    for value in ['2,000.00','420.00','250.00','1,330.00','220.00']:
        expect(panel).to_contain_text(value)
    expect(page.locator('.ng-fx-month-table thead')).to_contain_text('Other card')
    expect(page.locator('.ng-fx-month-table thead')).to_contain_text('New method')
    later=new('fx_projection',description='Later allocation',period='2030-03',spending=[{'label':'New method','amount':80,'currency':'HKD','items':[{'description':cost['data']['description'],'budget_record_id':cost['id'],'amount':80,'eur_equivalent':9.5}]}])
    import_batch(page,'Existing chat',[later],lambda dialog:
        expect(dialog.locator('.ng-ai-new-details').first).to_be_visible())
    expect(page.locator('.ng-fx-all-months')).to_have_attribute('open','')
    forecast_row.locator('[data-fx-spending-amount="New method"]').click()
    expect(breakdown).to_contain_text('Synthetic transport')
    expect(breakdown.locator('footer')).to_contain_text('250.00')
    expect(breakdown.locator('footer')).to_contain_text('30.00')
    expect(breakdown).not_to_contain_text('80.00')
    assert breakdown.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
    def aligned():
        return breakdown.locator(".ng-fx-breakdown-row").evaluate_all("rows=>{const header=[...rows[0].children].map(el=>el.getBoundingClientRect().right);return rows.every(row=>[...row.children].every((el,i)=>Math.abs(el.getBoundingClientRect().right-header[i])<1.1))}")
    assert aligned()
    if page.viewport_size['width']<=660:
        old=page.viewport_size
        page.set_viewport_size({'width':320,'height':568})
        page.evaluate("()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))")
        assert aligned()
        assert breakdown.locator('.ng-fx-breakdown-scroll').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
        page.set_viewport_size(old)
    page.keyboard.press('Escape')
    expect(breakdown).to_have_count(0)
    assert forecast_row.locator('[data-fx-spending-amount="New method"]').evaluate('el=>document.activeElement===el')
    (forecast_row.locator('.ng-fx-spending-all-mobile[aria-label="New method HKD · All months"]') if page.viewport_size['width']<=660 else page.locator('.ng-fx-method-heading[aria-label="New method HKD · All months"]')).click()
    expect(breakdown.locator('footer')).to_contain_text('330.00')
    expect(breakdown).to_contain_text('180.00')
    expect(breakdown.locator('.ng-fx-breakdown-name')).to_have_count(2)
    breakdown.get_by_role('button',name='Close',exact=True).click()
    route(page,'Budget')
    page.locator('.p4-row').filter(has_text=cost['data']['description']).first.click()
    expect(page.locator('.ng-budget-fx-allocations')).to_contain_text('New method')
    expect(page.locator('.ng-budget-fx-allocations')).to_contain_text('180.00')
    months=page.locator('.ng-budget-fx-months')
    expect(months).to_have_count(1)
    months.locator('summary').click()
    expect(months).to_contain_text('100.00')
    expect(months).to_contain_text('80.00')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    route(page,'Trips')
    trip_total=page.locator('[data-board-number="total"]')
    original=int(trip_total.get_attribute('data-cents'))
    scenario=page.locator('[data-scenario-trip=danube]')
    expect(scenario).to_have_attribute('aria-pressed','false')
    before=records(page)
    scenario.click()
    expect(scenario).to_have_attribute('aria-pressed','true')
    assert int(trip_total.get_attribute('data-cents'))<original
    route(page,'Home')
    expect(page.locator('.ng-scenario-projection')).to_contain_text('excluded')
    route(page,'Trips')
    scenario.click()
    expect(trip_total).to_have_attribute('data-cents',str(original))
    assert records(page)==before
    print(f'{page.viewport_size["width"]}px: Existing/New chat, undated FX math, independent plan, retained legacy data and executable funding bridge passed')


if __name__=='__main__':
    with serve(Path(__file__).resolve().parents[1]/'.workie-staging') as url, sync_playwright() as pw:
        browser=pw.chromium.launch(**({} if os.environ.get('WORKIE_PLAYWRIGHT_CHROMIUM')=='1' else {'executable_path':'/usr/bin/chromium'}))
        for width,dark in [(1440,False),(390,True)]:
            page=browser.new_page(viewport={'width':width,'height':850},has_touch=width<500,reduced_motion='reduce',
                                  permissions=['clipboard-read','clipboard-write'])
            page.route('**/*', lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
            errors=[]
            page.on('pageerror',lambda error:errors.append(str(error)))
            page.set_default_timeout(8500)
            verify(page,url,dark)
            assert not errors, errors
            page.close()
        browser.close()
