"""Focused rendered checks for P6 scope recovery and whole-workspace sync."""
import json
from contextlib import contextmanager
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

from browser import Handler
from p6_browser import button, capture, records, route, set_clipboard


@contextmanager
def serve(directory):
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(directory))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        yield f'http://127.0.0.1:{server.server_port}/'


def scope_and_finance(page, url, dark):
    page.goto(url)
    route(page, 'Home')
    theme = page.locator('#ng-theme')
    if theme.get_attribute('aria-pressed') != str(dark).lower():
        theme.click()
    expect(theme).to_have_attribute('aria-pressed', str(dark).lower())
    expect(page.locator('.v3-chart-legend')).to_contain_text('Allocated funding')
    palette = page.locator('.v3-chart-legend').evaluate("node=>getComputedStyle(node).getPropertyValue('--v3-allocated').trim().toUpperCase()")
    assert palette == ('#DFB77D' if dark else '#9D7038'), palette
    expect(page.locator('.ng-undo-tools button')).to_have_count(1)
    positive = 'rgb(163, 215, 199)' if dark else 'rgb(36, 102, 88)'
    expect(page.locator('.ng-terminal-metric[data-finance-metric=projected] dd[data-positive=true]')).to_have_css('color', positive)
    capture(page, 'outstanding-waterfall-' + ('night' if dark else 'day'))

    route(page, 'Pre-departure')
    card = page.locator('.ng-prep-fx-card')
    expect(card).to_be_visible()
    expect(card).to_contain_text('FX Management')
    card.click()
    expect(page.get_by_role('heading', name='Funding targets')).to_be_visible()
    button(page, 'Back to Prep').click()

    route(page, 'Budget')
    expect(page.locator('.p4-board dd[data-positive] [data-board-number=after]')).to_have_css('color', positive)
    rows = records(page)
    flight = next(row for row in rows if row['id'] == 'flight')
    rail = next(row for row in rows if row['id'] == 'pass')
    button(page, 'AI Import').click()
    dialog = page.locator('.ng-ai-import')
    button(dialog, 'Prepare for AI').click()
    fields = dialog.locator('[data-record-select]')
    expect(fields.first).to_be_visible()
    assert fields.count() == dialog.locator('[data-record-select]:checked').count() > 1
    dialog.locator('[data-record-select=flight]').uncheck()
    dialog.locator('.ng-ai-preview-disclosure > summary').click()
    dialog.locator('.ng-ai-sharing > summary').click()
    dialog.get_by_label('Choose records individually').check()
    expect(dialog.locator('[data-record-select=pass]')).to_be_checked()
    expect(dialog.locator('[data-record-select=flight]')).not_to_be_checked()
    button(dialog, 'Copy Instructions').click()
    expect(dialog).to_have_attribute('data-ai-stage', 'paste')
    instructions = page.evaluate('navigator.clipboard.readText()')
    assert rail['data']['description'] in instructions
    assert flight['data']['description'] not in instructions

    def proposal(row):
        return json.dumps({'protocol': 'workie-transfer', 'version': 1, 'batch_id': str(uuid4()),
            'operations': [{'op': 'UPDATE', 'entity': 'budget_item', 'record_id': row['id'],
                'expected_revision': row['revision'], 'changes': {'recommended_payment_methods': ['Citi GW', 'WeWa']}}]})

    set_clipboard(page, proposal(flight))
    button(dialog, 'Paste from clipboard').click()
    button(dialog, 'Close').click()
    route(page, 'Trips')
    expect(page.locator('.p4-board dd[data-positive] [data-board-number=before]')).to_have_css('color', positive)
    expect(page.locator('.p4-board dd[data-positive] [data-board-number=after]')).to_have_css('color', positive)
    button(page, 'AI Import').click()
    button(dialog, 'Resume previous import').click()
    expect(dialog.locator('.ng-ai-authorised')).to_contain_text('Budget')
    button(dialog, 'Review changes').click()
    dialog.get_by_text('Validation details', exact=True).click()
    expect(dialog.locator('.ng-ai-issue')).to_contain_text('Select this record before updating it.')
    assert records(page) == rows
    set_clipboard(page, proposal(rail))
    button(dialog, 'Replace from clipboard').click()
    button(dialog, 'Close').click()
    page.reload()
    route(page, 'Budget')
    button(page, 'AI Import').click()
    button(dialog, 'Paste response').click()
    proposal_value = dialog.locator('#ng-transfer-input').input_value()
    assert json.loads(proposal_value)['operations'][0]['record_id'] == rail['id']
    button(dialog, 'Review changes').click()
    expect(dialog.locator('.ng-ai-change')).to_contain_text('Citi GW')
    expect(dialog.locator('.ng-ai-change')).to_contain_text('WeWa')
    assert records(page) == rows
    button(dialog, 'Confirm 1 change').click()
    button(dialog, 'Done').click()
    route(page, 'Settings')
    page.locator('[data-setting=data]').click()
    dialog_history = page.locator('details:has(> #ng-section-undo-history)')
    dialog_history.locator('summary').click()
    button(dialog_history, 'Undo · AI Import').click()
    expect(page.locator('#ng-global-undo')).to_be_disabled()
    if not button(dialog_history, 'Redo · AI Import').is_visible():
        dialog_history.locator('summary').click()
    button(dialog_history, 'Redo · AI Import').click()
    assert next(row for row in records(page) if row['id'] == 'pass')['data']['recommended_payment_methods'] == ['Citi GW', 'WeWa']
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    print(f'{page.viewport_size["width"]}px {"Night" if dark else "Day"}: chart, FX card, scope, exclusions, recovery and Settings undo/redo passed')


def fx_import(page):
    route(page, 'Pre-departure')
    page.locator('.ng-prep-fx-card').click()
    button(page, 'AI Import').click()
    dialog = page.locator('.ng-ai-import')
    button(dialog, 'Prepare for AI').click()
    button(dialog, 'Copy Instructions').click()
    expect(dialog).to_have_attribute('data-ai-stage', 'paste')
    assert 'opening_eur' in page.evaluate('navigator.clipboard.readText()')

    def account(alias, currency, kind):
        return {'op': 'ADD', 'entity': 'account', 'local_ref': alias,
                'data': {'description': alias, 'currency': currency, 'kind': kind}}

    def add(entity, **data):
        return {'op': 'ADD', 'entity': entity, 'data': data}

    operations = [
        account('fund', 'HKD', 'BANK'), account('wallet', 'EUR', 'EWALLET'), account('safe', 'EUR', 'BANK'),
        add('fx_plan', description='Flexible plan', start_date='2025-01-01', from_account_id='$ref:fund',
            allocations=[{'account_id': '$ref:wallet', 'opening_eur': 100, 'target_eur': 500},
                         {'account_id': '$ref:safe', 'opening_eur': 50, 'target_eur': 300}]),
        add('balance', description='Recorded euros', scope='ACCOUNT', currency='EUR', amount=220,
            as_of='2025-02-02', account_id='$ref:wallet'),
        add('fx_exchange', description='Completed exchange', date='2025-02-01', hkd_paid=830, eur_received=100,
            from_account_id='$ref:fund', to_account_id='$ref:wallet'),
    ]
    text = json.dumps({'protocol': 'workie-transfer', 'version': 1, 'batch_id': str(uuid4()), 'operations': operations})
    set_clipboard(page, text)
    button(dialog, 'Paste from clipboard').click()
    button(dialog, 'Review changes').click()
    expect(dialog.locator('[data-import-module=fx]')).to_have_count(6)
    plan = dialog.locator('.ng-ai-change[data-operation-index="3"]')
    expect(plan).to_contain_text('Account allocations')
    plan.locator('.ng-ai-correct > summary').click()
    plan.get_by_label('Target', exact=True).first.fill('510')
    button(plan, 'Check corrected fields').click()
    expect(plan).to_contain_text('510.00')
    button(dialog, 'Confirm 6 changes').click()
    button(dialog, 'Done').click()
    expect(page.locator('.ng-fx-holdings')).to_contain_text('220.00')
    expect(page.locator('.ng-fx-holdings')).to_contain_text('Some accounts have no saved balance')
    expect(page.locator('#ng-fx-history')).to_contain_text('100.00')
    expect(page.locator('.ng-fx-panel')).to_contain_text('560.00')
    button(page, 'Back to Prep').click()
    expect(page.locator('.ng-prep-fx-card')).to_contain_text('220.00')
    print('FX AI Import review, saved actual EUR holdings, opening allocations and completed exchange passed')


SYNC_FIXTURE = """async()=>{
  const {mountSync}=await import('./nextgen/sync-ui.mjs');
  const {emptyLedger}=await import('./nextgen/ledger.mjs');
  const {makeHead,projectSync}=await import('./nextgen/sync-snapshot.mjs');
  const deviceDate='2025-01-01T02:15:00.000Z',cloudDate='2025-01-02T03:30:00.000Z';
  const workspace=(side,at)=>{
    const ledger=emptyLedger();
    const row={entity:'trip',id:side,revision:1,data:{description:side+' synthetic trip'}};
    ledger.records=[row];ledger.audit=[{at,changes:[{id:side,after:row}]}];
    return ledger;
  };
  let device=workspace('device',deviceDate);
  let cloud={...await makeHead(projectSync(workspace('cloud',cloudDate)),new Set(),1),modifiedAt:cloudDate};
  const events=[],values=new Map();
  window.fixtureState=()=>({device:device.records[0].id,events:[...events]});
  const h=(tag,attrs,...children)=>{
    const node=document.createElement(tag);
    for(const [key,value] of Object.entries(attrs)){
      if(typeof value==='function')node[key]=value;else node.setAttribute(key,value);
    }
    node.append(...children.filter(value=>value!=null));
    return node;
  };
  const host=h('div',{'data-sync-surface':'sync'});
  document.body.prepend(host);
  const dialog=(title,body)=>{
    const modal=h('dialog',{class:'ng-search-dialog ng-budget-transfer-dialog ng-quick-sheet'});
    modal.append(h('header',{},h('h2',{},title)));
    body(modal,async()=>{modal.close();modal.remove();});
    const footer=modal.querySelector('.ng-scoped-apply');
    const scroll=h('div',{class:'ng-sheet-body'},...Array.from(modal.children).slice(1,-1));
    modal.append(scroll,footer);
    document.body.append(modal);modal.showModal();
  };
  const transport={owner:'synthetic',read:async()=>cloud,listen:()=>()=>{},
    async write(expected,next,fresh){await fresh();if(expected.revision!==cloud.revision)throw Error('Cloud changed');
      events.push('write');cloud={...next,modifiedAt:new Date().toISOString()};}};
  let observe;
  const controller=mountSync({h,dialog,button:(text,onclick,kind)=>h('button',{onclick,class:'ng-button '+(kind==='primary'?'ng-primary':'')},text),
    adopt:async()=>{},blocked:()=>false,draftOpen:()=>false,lang:()=>document.documentElement.dataset.testLang,
    load:async()=>({observe(fn){observe=fn;},signIn:async()=>observe({uid:'synthetic',email:'synthetic@example.invalid'}),transport:()=>transport}),
    storage:{load:async key=>values.get(key),save:async(key,value)=>values.set(key,value)},
    repository:{read:async()=>structuredClone(device),backup:async()=>events.push('backup'),commit:async(expected,next,reason,options)=>{
      if(device.revision!==expected)throw Error('Local revision changed');
      if(options.verifyRecovery)events.push('backup');
      events.push('commit');device=structuredClone(next);device.revision++;return device;
    }},
  });
  controller.attach(host);
}"""


def sync_workflow(page, url, zh):
    page.goto(url + '?workspace=sample')
    expect(page.locator('.p4-list')).to_be_visible()
    theme = page.locator('#ng-theme')
    if theme.get_attribute('aria-pressed') != str(zh).lower():
        theme.click()
    page.evaluate("(zh)=>{document.documentElement.dataset.testLang=zh?'zh-Hant':'en'}", zh)
    page.evaluate(SYNC_FIXTURE)
    host = page.locator('body > [data-sync-surface=sync]')
    button(host, '使用 Google 登入' if zh else 'Sign in with Google').click()
    sheet = page.get_by_role('dialog', name='選擇工作區版本' if zh else 'Choose a workspace version')
    expect(sheet.locator('.ng-version-cards')).to_be_visible()
    expect(sheet.locator('[data-version-side=cloud] strong')).to_have_text('較新版本' if zh else 'Newer version')
    timestamps = sheet.locator('time').all_text_contents()
    assert '10:15' in timestamps[0] and '11:30' in timestamps[1], timestamps
    assert page.evaluate('fixtureState()') == {'device': 'device', 'events': []}
    capture(page, 'outstanding-sync-' + ('night' if zh else 'day'))
    label = ('還原雲端資料' if zh else 'Overwrite cloud data')
    button(sheet, label).click()
    expect(button(sheet, label)).to_be_disabled()
    button(sheet, '返回' if zh else 'Back').click()
    expect(sheet.locator('.ng-version-cards')).to_be_visible()
    button(sheet, label).click()
    sheet.get_by_role('checkbox').check()
    button(sheet, label).click()
    expect(sheet).to_have_count(0)
    expected = {'device': 'cloud', 'events': ['backup', 'commit']} if zh else {'device': 'device', 'events': ['backup', 'write']}
    page.wait_for_function('expected=>JSON.stringify(fixtureState())===JSON.stringify(expected)', arg=expected)
    print(f'{page.viewport_size["width"]}px: isolated sync preview, Hong Kong timestamps, explicit consent and backup before replacement passed')


if __name__ == '__main__':
    repo = Path(__file__).resolve().parents[1]
    with serve(repo / '.workie-staging') as stage, serve(repo) as src, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
        for width, dark in [(390, True), (1440, False)]:
            for url, check in [(stage, scope_and_finance), (src, sync_workflow)]:
                page = browser.new_page(viewport={'width': width, 'height': 820}, reduced_motion='reduce',
                    has_touch=dark, permissions=['clipboard-read', 'clipboard-write'])
                page.set_default_timeout(8000)
                page.route('**/*', lambda request: request.continue_() if request.request.url.startswith(url) else request.abort())
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                check(page, url, dark)
                if url == stage and not dark:
                    fx_import(page)
                assert not errors, errors
                page.close()
        browser.close()
