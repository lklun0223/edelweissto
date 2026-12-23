"""Focused FX Staging checks on isolated synthetic workspaces."""
import json
import os
from pathlib import Path
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

from p6_browser import button, records, route, set_clipboard
from p6_outstanding_browser import serve


def new(entity, **data):
    return {'op': 'ADD', 'entity': entity, 'data': data}


def account(alias, name, currency, kind):
    return {**new('account', description=name, currency=currency, kind=kind), 'local_ref': alias}


def packet(operations):
    return json.dumps({'protocol': 'workie-transfer', 'version': 1, 'batch_id': str(uuid4()), 'operations': operations})


def fx_fixture(month, next_month, legacy):
    ops = [account('funds', 'Funding wallet', 'HKD', 'BANK'),
           account('harbour', 'Harbour Purse', 'EUR', 'CASH'),
           account('alpine', 'Alpine Savings', 'EUR', 'BANK')]
    plan = dict(description='Departure allocation', start_date='2025-01-01', from_account_id='$ref:funds')
    forecast = dict(description='Current forecast', period=month, planned_eur=300, reserve_hkd=2000)
    if legacy:
        plan.update(cash_account_id='$ref:harbour', bank_account_id='$ref:alpine', cash_target=500, bank_target=3500,
                    cash_opening=100, bank_opening=0)
        forecast.update(cash_eur=700, bank_eur=1900)
    else:
        ops.append(account('spare', 'Spare Wallet', 'EUR', 'EWALLET'))
        plan.update(allocations=[{'account_id': '$ref:harbour', 'target_eur': 500, 'opening_eur': 100},
                                 {'account_id': '$ref:alpine', 'target_eur': 3500, 'opening_eur': 0}])
        forecast.update(allocations=[{'account_id': '$ref:harbour', 'balance_eur': 700},
                                     {'account_id': '$ref:alpine', 'balance_eur': 1900}])
    return ops + [
        new('fx_plan', **plan),
        new('balance', description='Confirmed purse balance', amount=220, currency='EUR', as_of='2025-02-01',
            scope='ACCOUNT', account_id='$ref:harbour'),
        new('balance', description='Confirmed zero savings', amount=0, currency='EUR', as_of='2025-01-01',
            scope='ACCOUNT', account_id='$ref:alpine'),
        new('fx_exchange', description='Completed start-day exchange', date='2025-01-01', hkd_paid=820,
            eur_received=100, from_account_id='$ref:funds', to_account_id='$ref:harbour'),
        new('fx_exchange', description='Completed later exchange', date='2025-02-02', hkd_paid=328, eur_received=40,
            from_account_id='$ref:funds', to_account_id='$ref:harbour'),
        new('fx_projection', **forecast),
        new('fx_projection', description='Next forecast', period=next_month, planned_eur=0,
            allocations=[{'account_id': '$ref:harbour', 'balance_eur': 900}, {'account_id': '$ref:alpine', 'balance_eur': 0}])
    ]


def layout(page):
    geometry = page.locator('.ng-prep-utilities').evaluate("""nav=>{
        const box=id=>{
            const {left,right,top,bottom}=nav.querySelector('[data-prep-tool="'+id+'"]').getBoundingClientRect();
            return {left,right,top,bottom};
        };
        const {left,right}=nav.getBoundingClientRect();
        return {left,right,fx:box('fx'),work:box('work'),bills:box('transactions')};
    }""")
    fx, work, bills = [geometry[k] for k in ('fx', 'work', 'bills')]
    assert abs(fx['left']-geometry['left'])<1 and abs(fx['right']-geometry['right'])<1, geometry
    assert work['top']>=fx['bottom'] and abs(work['top']-bills['top'])<1 and work['right']<=bills['left'], geometry
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')


def verify(page, url, zh, dark, mode, shots):
    def label(en, zh_hk):
        return zh_hk if zh else en

    page.goto(url)
    expect(page.locator('#ng-content .p4-list')).to_be_visible()
    month, next_month = page.evaluate("""async()=>{
      const {today}=await import('./nextgen/ledger.mjs');
      const [year,month]=today().slice(0,7).split('-').map(Number);
      return [today().slice(0,7), new Date(Date.UTC(year,month,1)).toISOString().slice(0,7)];
    }""")
    ops = fx_fixture(month, next_month, mode == 'legacy')
    draft = packet(ops)
    if mode != 'clipboard' or zh:
        page.evaluate("""async({draft,zh,seed})=>{
          const {readLedger,commitLedger}=await import('./nextgen/repository.mjs');
          const {prepareAIWithRates}=await import('./nextgen/ai-preparation.mjs');
          const ledger=await readLedger();
          const next=seed?(await prepareAIWithRates(ledger,draft,{modules:new Set(['fx'])})).next:ledger;
          if(zh)next.settings.language='zh-Hant';
          await commitLedger(ledger.revision,next,'Synthetic FX browser fixture');
        }""", {'draft': draft, 'zh': zh, 'seed': mode != 'clipboard'})
        page.reload()
        expect(page.locator('#ng-content .p4-list')).to_be_visible()
    theme = page.locator('#ng-theme')
    if theme.get_attribute('aria-pressed') != str(dark).lower():
        theme.click()
    expect(theme).to_have_attribute('aria-pressed', str(dark).lower())
    route(page, 'Pre-departure')
    layout(page)
    card = page.locator('.ng-prep-fx-card')
    if mode == 'clipboard':
        expect(card.locator('[data-fx-summary=holdings] .ng-unrecorded')).to_have_attribute('aria-label', 'No saved amount')
        expect(card.locator('progress')).to_have_count(0)
        budget = [row for row in records(page) if row['entity'] == 'budget_item']
        card.click()
        button(page, 'AI Import').click()
        dialog = page.locator('.ng-ai-import')
        button(dialog, 'Prepare for AI').click()
        button(dialog, 'Copy Instructions').click()
        expect(dialog).to_have_attribute('data-ai-stage', 'paste')
        prompt = page.evaluate('navigator.clipboard.readText()')
        for rule in ['Actual dated EUR holdings use balance', 'Completed exchanges use fx_exchange',
                     'Departure targets use fx_plan', 'Monthly forecasts use fx_projection', 'balance_eur']:
            assert rule in prompt, rule
        set_clipboard(page, draft)
        button(dialog, 'Paste from clipboard').click()
        button(dialog, 'Review changes').click()
        expect(dialog.locator('[data-import-module=fx]')).to_have_count(len(ops))
        forecast = dialog.locator(f'[data-operation-index="{len(ops)-2}"]')
        expect(forecast).to_contain_text('Alpine Savings')
        expect(forecast).to_contain_text('1,900.00')
        forecast.locator('.ng-ai-correct > summary').click()
        forecast.get_by_label('Projected month-end balance', exact=True).first.fill('725')
        button(forecast, 'Check corrected fields').click()
        expect(forecast).to_contain_text('725.00')
        button(dialog, f'Confirm {len(ops)} changes').click()
        button(dialog, 'Done').click()
        assert [row for row in records(page) if row['entity'] == 'budget_item'] == budget
        button(page, 'Back to Prep').click()

    expect(card.locator('[data-fx-summary=holdings]')).to_contain_text('220.00')
    if mode != 'legacy':
        expect(card.locator('[data-fx-summary=holdings]')).to_contain_text(label('Partial', '部分合計'))
    else:
        expect(card.locator('[data-fx-summary=holdings]')).not_to_contain_text(label('Partial', '部分合計'))
    expect(card.locator('[data-fx-summary=month]')).to_contain_text('300.00')
    target = card.locator('[data-fx-summary=target]')
    for name in ['4,000.00', 'Harbour Purse', '500.00', 'Alpine Savings', '3,500.00']:
        expect(target).to_contain_text(name)
    expect(card.locator('[data-fx-summary=remaining]')).to_contain_text('3,740.00')
    expect(card.locator('progress')).to_have_attribute('value', '0.065')
    assert card.evaluate('node=>node.scrollWidth<=node.clientWidth+1')
    if shots:
        card.locator('..').screenshot(path=shots/f'prep-{page.viewport_size["width"]}-{page.locator("#nextgen-workspace").get_attribute("lang")}-{dark}.png')

    card.click()
    holdings = page.locator('.ng-fx-holdings')
    expect(holdings.locator('div').filter(has=page.get_by_text('Alpine Savings', exact=True)).locator('dd').last).to_contain_text('0.00')
    if mode != 'legacy':
        expect(holdings.locator('div').filter(has=page.get_by_text('Spare Wallet', exact=True)).locator('dd .ng-unrecorded').last).to_have_attribute('aria-label', label('No saved amount', '尚未記錄金額'))
    history = page.locator('#ng-fx-history')
    expect(history.locator('tbody tr')).to_have_count(2)
    expect(page.locator('#ng-fx-allocation')).to_contain_text('140.00')
    forecast = page.locator('#ng-fx-monthly')
    expect(forecast).to_contain_text(label('Projected EUR balances', '預計歐元結餘'))
    expect(forecast.locator('tbody tr').first).to_contain_text('725.00' if mode == 'clipboard' else '700.00')
    for name in ('Harbour Purse', 'Alpine Savings'):
        expect(forecast.locator('.ng-fx-chart-values dt').get_by_text(name, exact=True)).to_be_visible()
        expect(forecast.locator('tbody tr').first).to_contain_text(name)
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    if shots:
        forecast.screenshot(path=shots/f'forecast-{page.viewport_size["width"]}-{zh}-{dark}.png')
    if mode == 'legacy':
        legacy_data = next(row['data'] for row in records(page) if row['entity'] == 'fx_projection' and row['data']['period'] == month)
        assert legacy_data['cash_eur'] == 700 and legacy_data['bank_eur'] == 1900 and 'allocations' not in legacy_data
        legacy_plan = next(row['data'] for row in records(page) if row['entity'] == 'fx_plan')
        assert legacy_plan['cash_target'] == 500 and legacy_plan['bank_target'] == 3500 and 'allocations' not in legacy_plan
    if mode == 'clipboard':
        page.locator('.ng-fx-account-settings summary').click()
        button(page, 'Add EUR account').click()
        editor = page.locator('#ng-editor')
        editor.locator('[name=description]').fill('Metro Purse')
        editor.locator('[name=kind]').select_option('EWALLET')
        expect(editor.locator('[name=currency]')).to_have_value('EUR')
        editor.locator('button[type=submit]').click()
        expect(editor).not_to_have_attribute('open', '')
        expect(holdings).to_contain_text('Metro Purse')
        forecast.locator('tbody tr').last.locator('.ng-fx-month-open').click()
        add_allocation = button(editor, 'Add projected balance')
        add_allocation.click()
        new_allocation = editor.locator('.ng-fx-allocation-inputs > div').last
        new_allocation.locator('select').select_option(label='Metro Purse')
        new_allocation.get_by_label('Projected month-end balance').fill('123')
        editor.locator('button[type=submit]').click()
        expect(editor).not_to_have_attribute('open', '')
        expect(forecast.locator('tbody tr').last).to_contain_text('123.00')
        expect(forecast.locator('tbody tr').last).to_contain_text('Metro Purse')
        saved = records(page)
        metro_id = next(row['id'] for row in saved if row['entity'] == 'account' and row['data']['description'] == 'Metro Purse')
        assert {'account_id': metro_id, 'balance_eur': 123} in next(
            row['data']['allocations'] for row in saved if row['entity'] == 'fx_projection' and row['data']['period'] == next_month)
        fx_entities = {'account', 'balance', 'fx_exchange', 'fx_plan', 'fx_projection'}
        page.reload()
        expect(page.locator('#ng-content .p4-list')).to_be_visible()
        route(page, 'Pre-departure')
        expect(card.locator('[data-fx-summary=remaining]')).to_contain_text('3,740.00')
        card.click()
        expect(forecast.locator('tbody tr').last).to_contain_text('Metro Purse')
        assert [row for row in records(page) if row['entity'] in fx_entities] == [
            row for row in saved if row['entity'] in fx_entities]
    print(f'{page.viewport_size["width"]}px {label("English", "繁體中文")} {"Night" if dark else "Day"}: {mode} FX, card layout and values passed')


if __name__ == '__main__':
    root = Path(__file__).resolve().parents[1] / '.workie-staging'
    shots = Path(os.environ['WORKIE_SCREENSHOTS']) if 'WORKIE_SCREENSHOTS' in os.environ else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
    with serve(root) as url, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
        for width, zh, dark, mode in [(1440, False, False, 'clipboard'), (390, False, True, 'saved'),
                                      (1440, True, True, 'legacy'), (390, True, False, 'saved')]:
            page = browser.new_page(viewport={'width': width, 'height': 850}, reduced_motion='reduce', has_touch=width<500,
                                    permissions=['clipboard-read','clipboard-write'], service_workers='block')
            page.route('**/*', lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
            issues = []
            page.on('pageerror', lambda error:issues.append(str(error)))
            page.set_default_timeout(6500)
            verify(page, url, zh, dark, mode, shots)
            assert not issues, issues
            page.close()
        browser.close()
