"""Rendered correction checks on the synthetic Pages build."""
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from fx_browser import new, packet
from p6_browser import button, records, route, set_clipboard
from p6_outstanding_browser import serve


def submit_import(page, ops, required_text, verify):
    button(page, 'AI Import').click()
    dialog = page.locator('.ng-ai-import')
    button(dialog, 'Prepare for AI').click()
    expect(dialog.locator('.ng-ai-export-summary')).to_contain_text('Whole modules')
    button(dialog, 'Copy Instructions').click()
    expect(dialog).to_have_attribute('data-ai-stage', 'paste')
    assert required_text in page.evaluate('navigator.clipboard.readText()')
    set_clipboard(page, packet(ops))
    button(dialog, 'Paste from clipboard').click()
    button(dialog, 'Review changes').click()
    verify(dialog)
    button(dialog, 'Confirm 1 change' if len(ops)==1 else f'Confirm {len(ops)} changes').click()
    expect(dialog).to_have_attribute('data-ai-stage', 'done')
    button(dialog, 'Done').click()


def seed(page):
    return page.evaluate("""async()=>{
      const {readLedger,commitLedger}=await import('./nextgen/repository.mjs');
      const {today}=await import('./nextgen/ledger.mjs');
      const ledger=await readLedger(), date=today();
      const add=(id,entity,data)=>ledger.records.push({id,revision:1,entity,data});
      const cost={amount:100,currency:'HKD',category:'OTHERS',priority:'MEDIUM',due_date:null};
      add('p6-insurance','budget_item',{...cost,amount:85.8,currency:'EUR',description:'Swisscare ISIE Comfort',
        completed_on:'2026-12-19',recommended_payment_methods:['Wise','WeWa']});
      add('p6-long-cost','budget_item',{...cost,amount:12345678.9,
        description:'A very long insurance and administrative service name for international students'});
      add('p6-linked-trip','trip',{description:'Consolidation fixture',status:'CONFIRMED'});
      for(const [id,description,amount] of [['p6-t1','Airport bus',200],['p6-t2','Train reservation with an extended name',350]])
        add(id,'trip_budget_item',{...cost,description,amount,trip_id:'p6-linked-trip'});
      add('p6-confirmed-rate','fx_quote',{date:'2026-12-19',description:'Test EUR reference',source:'Synthetic',
        currency:'EUR',rate:9});
      await commitLedger(ledger.revision,ledger,'Synthetic consolidation fixture');
      return date;
    }""")


def order(page, group, first, second, touch):
    a, b = [group.locator(f'[data-reorder-id="{item}"]') for item in (first, second)]
    a.scroll_into_view_if_needed()
    b.scroll_into_view_if_needed()
    x = a.bounding_box()['x'] + 45
    start, end = [box['y'] + box['height']/2 for box in (a.bounding_box(), b.bounding_box())]
    if touch:
        client = page.context.new_cdp_session(page)
        client.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': start}]})
        # The product deliberately requires a hold before it consumes touch motion.
        expect(a).to_have_attribute('data-moving', '')
        for step in range(1, 7):
            client.send('Input.dispatchTouchEvent', {'type': 'touchMove',
                        'touchPoints': [{'x': x, 'y': start + (end-start)*step/6}]})
        client.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    else:
        page.mouse.move(x, start)
        page.mouse.down()
        page.mouse.move(x, end, steps=8)
        page.mouse.up()
    page.wait_for_function("""({a,b})=> {
      const first=document.querySelector('[data-reorder-id="'+a+'"]');
      const second=document.querySelector('[data-reorder-id="'+b+'"]');
      return first && second && Boolean(second.compareDocumentPosition(first)&Node.DOCUMENT_POSITION_FOLLOWING);
    }""", arg={'a': first, 'b': second})
    assert next(row for row in records(page) if row['id'] == second)['data']['display_order'] is not None


def assert_amount_geometry(row):
    assert row.evaluate("""row=>{
      const name=row.querySelector('.p4-row-name').getBoundingClientRect();
      const amount=row.querySelector('.p4-row-amount').getBoundingClientRect();
      const state=row.querySelector('.p4-payment-state').getBoundingClientRect();
      return name.right<=amount.left && Math.abs(name.top-amount.top)<1 && state.top>=Math.max(name.bottom,amount.bottom) &&
             row.scrollWidth<=row.clientWidth+2;
    }""")


def verify_budget(page, touch, screenshots):
    route(page, 'Budget')
    row = page.locator('[data-record=p6-insurance]')
    long = page.locator('[data-record=p6-long-cost]')
    expect(row).to_contain_text('Unpaid')
    expect(row).to_contain_text('Wise')
    expect(row).to_contain_text('WeWa')
    assert_amount_geometry(long)
    list_bounds = page.locator('.p4-list').bounding_box()
    if screenshots:
        page.locator('.p4-list').screenshot(path=screenshots/f'budget-{page.viewport_size["width"]}.png')
    payment = new('expense', description='Confirmed policy payment', type='SPECIAL', budget_item_id='p6-insurance',
                  amount=85.80, currency='EUR', date='2026-12-19', payment_instrument='Citi GW')

    def review(dialog):
        actual = dialog.locator('[data-payment-review]')
        expect(actual).to_contain_text('Swisscare ISIE Comfort')
        expect(actual).to_contain_text('Citi GW')
        expect(actual).to_contain_text('85.80')
        expect(dialog.locator('[data-import-module=budget]')).to_have_count(1)

    submit_import(page, [payment], 'payment_instrument', review)
    expect(row.locator('.p4-pill')).to_have_text('Paid')
    row.click()
    expect(page.locator('.p4-flow-result')).to_contain_text('0.00')
    payment_rows = [row for row in records(page) if row['data'].get('budget_item_id') == 'p6-insurance']
    assert len(payment_rows) == 1
    assert payment_rows[0]['data']['payment_instrument'] == 'Citi GW'
    if touch:
        button(page, 'All items').click()
    order(page, row.locator('..'), 'p6-insurance', 'p6-long-cost', touch)
    long.press('Alt+ArrowDown')
    page.wait_for_function("""()=>Boolean(document.querySelector('[data-record=p6-insurance]')
        .compareDocumentPosition(document.querySelector('[data-record=p6-long-cost]'))&Node.DOCUMENT_POSITION_FOLLOWING)""")
    route(page, 'Trips')
    trip_list = page.locator('.p4-list').bounding_box()
    assert abs(trip_list['width']-list_bounds['width']) <= 1 and abs(trip_list['x']-list_bounds['x']) <= 1
    page.locator('[data-record=p6-linked-trip]').click()
    first = page.locator('[data-reorder-id=p6-t1]')
    second = page.locator('[data-reorder-id=p6-t2]')
    assert_amount_geometry(second.locator('.p4-cost-open'))
    order(page, first.locator('..'), 'p6-t1', 'p6-t2', touch)
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.reload()
    expect(page.locator('#ng-content .p4-list')).to_be_visible()
    assert next(row for row in records(page) if row['id']=='p6-t2')['data']['display_order']==1
    print(f'{page.viewport_size["width"]}: scoped policy payment, long amounts, common columns, row drag and keyboard order passed')


def verify_fx(page, date, screenshots):
    route(page, 'Pre-departure')
    card = page.locator('.ng-prep-fx-card')
    missing = card.locator('[data-fx-summary=holdings] .ng-unrecorded')
    expect(missing).to_have_attribute('aria-label', 'No saved amount')
    expect(missing).to_have_css('animation-name', 'none')
    card.click()
    period=date[:7]
    ops = [
        {**new('account', description='Travel EUR', currency='EUR', kind='BANK'), 'local_ref':'travel'},
        new('balance', description='First snapshot', currency='EUR', amount=135, as_of='2026-11-15', scope='ACCOUNT', account_id='$ref:travel'),
        new('balance', description='Second snapshot', currency='EUR', amount=0, as_of=date, scope='ACCOUNT', account_id='$ref:travel'),
        new('balance', description='Confirmed total holdings', currency='EUR', amount=200, as_of=date, scope='FX_HOLDINGS'),
        new('fx_total', description='Confirmed total', amount=80, start_date=period+'-01', as_of=date),
        new('fx_exchange', description='Confirmed exchange', date=date, eur_received=80),
        new('fx_plan', description='Departure', start_date=period+'-01', cash_target=500),
        new('fx_projection', description='This month forecast', period=period, planned_eur=150,
            reserve_hkd=1500, allocations=[{'account_id':'$ref:travel','balance_eur':245}]),
    ]
    submit_import(page, ops, 'confirmed cumulative EUR exchange', lambda dialog:
                  expect(dialog.locator('[data-import-module=fx]')).to_have_count(len(ops)))
    button(page, 'Back to Prep').click()
    for field, value in [('holdings','200.00'), ('month','70.00'), ('remaining','300.00'), ('target','500.00')]:
        expect(card.locator(f'[data-fx-summary={field}]')).to_contain_text(value)
    card.click()
    chart = page.locator('.ng-fx-timeline')
    expect(chart.locator('.ng-fx-chart-actual').first).to_be_visible()
    expect(chart.locator('.ng-fx-chart-values').first).to_contain_text('Actual snapshot EUR 0.00')
    expect(chart.locator('.ng-fx-chart-values').first).to_contain_text('245.00')
    expect(page.locator(f'#ng-fx-monthly tr[data-period="{period}"]')).to_have_attribute('data-selected', '')
    chart.get_by_label('Select month').select_option('2026-11')
    expect(chart.locator('.ng-fx-chart-values').first).to_contain_text('135.00')
    expect(page.locator('#ng-fx-monthly tr[data-selected]')).to_have_count(0)
    if screenshots:
        chart.screenshot(path=screenshots/f'timeline-{page.viewport_size["width"]}.png')
    button(page, 'Record exchange').click()
    editor = page.locator('.ng-fx-exchange-sheet')
    expect(editor.get_by_label('Exchange provider')).to_be_hidden()
    editor.get_by_label('Actual HKD paid').fill('850')
    editor.get_by_label('Actual EUR received').fill('100')
    expect(editor.locator('output')).to_contain_text('8.5 HKD / EUR')
    if screenshots:
        editor.screenshot(path=screenshots/f'exchange-{page.viewport_size["width"]}.png')
    button(editor, 'Save exchange').click()
    expect(editor).to_have_count(0)
    expect(page.locator('#ng-fx-history tbody tr')).to_have_count(2)
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print(f'{page.viewport_size["width"]}: FX holdings, cumulative and transaction import, timelines and compact editor passed')


if __name__ == '__main__':
    root = Path(__file__).resolve().parents[1] / '.workie-staging'
    screenshots = Path(os.environ['WORKIE_SCREENSHOTS']) if 'WORKIE_SCREENSHOTS' in os.environ else None
    if screenshots:
        screenshots.mkdir(parents=True, exist_ok=True)
    with serve(root) as url, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
        for size, dark in [(1440, False), (390, True)]:
            page = browser.new_page(viewport={'width': size, 'height': 880}, has_touch=size<500,
                                    permissions=['clipboard-read', 'clipboard-write'], reduced_motion='reduce')
            page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
            errors = []
            page.on('pageerror', lambda problem: errors.append(str(problem)))
            page.set_default_timeout(8500)
            page.goto(url)
            expect(page.locator('#ng-content .p4-list')).to_be_visible()
            date = seed(page)
            page.reload()
            expect(page.locator('#ng-content .p4-list')).to_be_visible()
            theme=page.locator('#ng-theme')
            if theme.get_attribute('aria-pressed')!=str(dark).lower():
                theme.click()
            expect(theme).to_have_attribute('aria-pressed', str(dark).lower())
            verify_budget(page, size<500, screenshots)
            verify_fx(page, date, screenshots)
            assert not errors, errors
            page.close()
        browser.close()
