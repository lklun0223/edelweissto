"""Synthetic-only browser workflow and geometry checks at actual viewport sizes."""
from pathlib import Path
from datetime import date, timedelta
import re
import os

from playwright.sync_api import expect, sync_playwright
from p6_browser import button, route, records
from p6_outstanding_browser import serve


def no_overflow(page, label):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), label


def rows_aligned(page, selector):
    rows = page.locator(selector + ':visible')
    assert rows.count(), selector
    assert rows.evaluate_all("""rows=>rows.every(row=>{
      const title=row.querySelector('.p4-row-name'), amount=row.querySelector('.p4-row-amount');
      if(!title||!amount)return false;
      const a=title.getBoundingClientRect(),b=amount.getBoundingClientRect();
      return a.right<=b.left+1 && Math.abs(a.top-b.top)<=2 && row.scrollWidth<=row.clientWidth+2;
    })"""), selector


def capture_phone(page, width, name):
    folder=os.environ.get('WORKIE_SCREENSHOTS')
    if folder and width==390:
        path=Path(folder)
        path.mkdir(parents=True,exist_ok=True)
        page.evaluate('()=>window.scrollTo(0,0)')
        page.screenshot(path=str(path/(name+'.png')),animations='disabled')


def check(page, url, width):
    page.goto(url)
    expect(page.locator('.p4-list')).to_be_visible()
    assert page.evaluate('innerWidth') == width
    route(page, 'Home')
    capture_phone(page,width,'01-home')
    expect(page.locator('.v3-chart-legend')).to_be_visible()
    assert page.locator('.v3-chart-allocated').first.evaluate(
        "el=>getComputedStyle(el).backgroundImage.includes('repeating-linear-gradient')")
    projected=page.locator('[data-finance-metric=projected]')
    expect(projected).to_be_visible()
    assert projected.evaluate("el=>Number(getComputedStyle(el.querySelector('dt')).fontWeight)>=700")
    expect(projected.locator('.ng-flip-number')).to_be_visible()
    projected.locator('.ng-number-explain').click()
    calculation=page.locator('.ng-calculation-sheet')
    expect(calculation).to_be_visible()
    values=calculation.locator('.ng-calculation-lines dd').evaluate_all("els=>els.map(el=>Number(el.dataset.cents))")
    assert len(values)==3 and values[0]-values[1]==values[2],values
    button(calculation,'Close').click()
    expect(calculation).to_be_hidden()
    home_values=page.locator('.ng-terminal-metric dd[data-cents]').evaluate_all(
        "els=>Object.fromEntries(els.map(el=>[el.parentElement.dataset.financeMetric,Number(el.dataset.cents)]))")
    gross=home_values['gross']
    assert home_values['expected']-gross==home_values['projected'],home_values
    assert abs(float(page.locator('[data-coverage]').get_attribute('data-coverage'))-100*home_values['expected']/gross)<1e-8
    assert home_values['net']<=gross
    assert page.locator('.ng-terminal-board').evaluate("""el=>{
      const order=['cash','approved','expected','gross','projected','remaining','net','weekly'];
      const rows=order.map(key=>el.querySelector('[data-finance-metric='+key+']').getBoundingClientRect());
      return rows.every((r,i)=>i===0||r.top>=rows[i-1].bottom-.5)
        && rows[5].top>rows[4].bottom && rows[7].top>rows[6].bottom;
    }""")
    route(page,'Budget')
    budget_total=int(page.locator('[data-board-number=total]').get_attribute('data-cents'))
    budget_after=int(page.locator('[data-board-number=after]').get_attribute('data-cents'))
    assert budget_after==home_values['expected']-budget_total
    route(page,'Trips')
    trips_total=int(page.locator('[data-board-number=total]').get_attribute('data-cents'))
    assert budget_total+trips_total==gross
    assert int(page.locator('[data-board-number=after]').get_attribute('data-cents'))==home_values['projected']
    route(page,'Home')

    toolbar=page.locator('.ng-header-tools')
    expect(toolbar).to_have_css('background-color','rgba(0, 0, 0, 0)')
    if width>=1181:
        expect(page.locator('#ng-mobile-navigation')).to_have_css('background-color','rgba(0, 0, 0, 0)')
    else:
        assert page.locator('#ng-mobile-navigation button').evaluate_all("els=>els.every(el=>el.getBoundingClientRect().height>=44)")
    no_overflow(page,'Home')
    if width<=690:
        dock=page.locator('#ng-mobile-navigation')
        assert dock.evaluate("""el=>{const r=el.getBoundingClientRect();
          return Math.abs(r.left)<2 && Math.abs(r.right-innerWidth)<2 &&
          getComputedStyle(el).backgroundColor.startsWith('rgb(')}""")
        page.evaluate('window.scrollTo(0,document.documentElement.scrollHeight)')
        page.wait_for_timeout(250)
        assert dock.evaluate("""el=>{const r=el.getBoundingClientRect();return Math.abs(r.left)<2 && Math.abs(r.right-innerWidth)<2}""")
        page.evaluate('window.scrollTo(0,0)')

    # Exercise both themes in the actual application, then restore the fixture.
    if width in (390,1440):
        dark=page.locator('html').evaluate("el=>el.classList.contains('dark')")
        page.locator('#ng-theme').click()
        if dark:
            expect(page.locator('html')).not_to_have_class(re.compile(r'\bdark\b'))
        else:
            expect(page.locator('html')).to_have_class(re.compile(r'\bdark\b'))
        expect(projected.locator('.ng-flip-number')).to_be_visible()
        no_overflow(page,'Alternate theme')
        capture_phone(page,width,'02-home-alternate')
        page.locator('#ng-theme').click()
        expect(page.locator('#ng-theme')).to_have_attribute('aria-pressed',str(dark).lower())
    route(page, 'Budget')
    capture_phone(page,width,'03-budget')
    rows_aligned(page,'.p4-list .p4-row')
    assert page.locator('.p4-expense-group[open]').evaluate_all("""groups=>groups.every(g=>{
      const category=g.querySelector('.p4-category-name'),row=g.querySelector('.p4-row-name');
      return !row||Math.abs(category.getBoundingClientRect().left-row.getBoundingClientRect().left)<=2;
    })""")
    no_overflow(page,'Budget')
    # In HKD view, native currency remains visible, but is visibly secondary.
    currency=page.locator('#ng-currency')
    original=currency.get_attribute('data-mode')
    if original!='HKD':
        currency.click()
        expect(currency).to_have_attribute('data-mode','HKD')
    flight=page.locator('.p4-list [data-record=flight]')
    expect(flight.locator('.p4-amount-main')).to_contain_text('HKD')
    expect(flight.locator('.p4-amount-reference')).to_contain_text('CNY')
    assert flight.locator('.p4-row-amount').evaluate("el=>{const a=el.querySelector('.p4-amount-main'),b=el.querySelector('.p4-amount-reference');return Number.parseFloat(getComputedStyle(a).fontSize)>Number.parseFloat(getComputedStyle(b).fontSize)&&a.getBoundingClientRect().bottom<=b.getBoundingClientRect().top+1}")
    rows_aligned(page,'.p4-list .p4-row')
    no_overflow(page,'Dual-currency Budget')
    if original!='HKD':
        currency.click()
        expect(currency).to_have_attribute('data-mode',original)
    page.locator('[data-record=pass]').click()
    button(page,'Record payment').click()
    editor=page.locator('#ng-editor.ng-quick-payment')
    expect(editor).to_be_visible()
    assert editor.evaluate('el=> {const r=el.getBoundingClientRect(); return r.left>=-1 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1}')
    actual=editor.locator('input[name=date]')
    before=date.fromisoformat(actual.input_value())
    button(editor,'Previous day').click()
    expect(actual).to_have_value(str(before-timedelta(days=1)))
    button(editor,'Next day').click()
    expect(actual).to_have_value(str(before))
    page.once('dialog', lambda dialog: dialog.accept())
    button(editor,'Cancel').click()
    expect(editor).to_be_hidden()
    no_overflow(page,'Payment')
    route(page,'Home')
    route(page,'Budget')
    expect(page.locator('.p4-list [data-record=pass]')).to_have_attribute('aria-pressed','true')
    route(page,'Trips')
    capture_phone(page,width,'04-trips')
    if width<=690:
        planned=page.locator('.p4-trip-option:visible')
        assert planned.count()>0
        assert planned.evaluate_all("""rows=>rows.every(row=>{
          const a=row.getBoundingClientRect(),b=row.querySelector('.p4-row').getBoundingClientRect(),
            c=row.querySelector('.p4-scenario-option').getBoundingClientRect();
          return c.height>=44 && c.top>=b.bottom-1 && c.bottom<=a.bottom+1 &&
            (!row.nextElementSibling||a.bottom<=row.nextElementSibling.getBoundingClientRect().top+1);
        })"""),'Trip status must not overlay an item or another row'
        scenario=planned.first.locator('.p4-scenario-option')
        before=scenario.get_attribute('aria-pressed')
        trip_id=scenario.get_attribute('data-scenario-trip')
        read_selection="async id=> (await (await import('./nextgen/repository.mjs')).readLedger()).settings.trip_scenario?.[id]"
        scenario.tap()
        expect(scenario).to_have_attribute('aria-pressed',str(before!='true').lower())
        assert page.evaluate(read_selection,trip_id)==(before!='true')
        assert not page.locator('.p4-workspace').evaluate("el=>el.hasAttribute('data-open')")
        scenario.tap()
        expect(scenario).to_have_attribute('aria-pressed',before)
        assert page.evaluate(read_selection,trip_id)==(before=='true')
        # Last row's action must be reachable ABOVE the dock, not behind it.
        page.evaluate('window.scrollTo(0,document.documentElement.scrollHeight)')
        last=planned.last.locator('.p4-scenario-option')
        assert last.evaluate("""el=>el.getBoundingClientRect().bottom <= document.querySelector('#ng-mobile-navigation').getBoundingClientRect().top+1""")
        page.evaluate('window.scrollTo(0,0)')
    page.locator('[data-record=poland]:visible').first.click()
    expect(page.locator('.p4-itinerary')).to_be_visible()
    rows_aligned(page,'.p4-cost-open')
    no_overflow(page,'Trip costs')
    route(page,'Pre-departure')
    capture_phone(page,width,'05-prep')
    # Real special-expense form: purpose is visible, footer independent of scroll.
    button(page,'Add Special Expense').click()
    expense=page.locator('.ng-expense-sheet')
    expect(expense).to_be_visible()
    amount=expense.locator('input[name=amount]')
    purpose=expense.locator('input[name=description]')
    save=expense.locator('footer button[type=submit]')
    expect(purpose).to_be_visible()
    expect(save).to_be_in_viewport()
    assert expense.evaluate("""el=>{const a=el.querySelector('[name=amount]').getBoundingClientRect(),
        b=el.querySelector('[name=currency]').getBoundingClientRect();
        return Math.abs(a.top-b.top)<=1 && Math.abs(a.height-b.height)<=1 &&
          el.querySelector('.ng-sheet-body').getBoundingClientRect().bottom<=el.querySelector('footer').getBoundingClientRect().top+1
      }""")
    amount.fill('19.50')
    purpose.focus()
    # CDP dispatches actual browser composition events, unlike filling committed text.
    cdp=page.context.new_cdp_session(page)
    cdp.send('Input.imeSetComposition',{'text':'一月','selectionStart':2,'selectionEnd':2})
    expect(expense).to_have_attribute('data-composing','true')
    expect(purpose).to_be_focused()
    assert purpose.evaluate("el=>el.inputMode==='text' && el.spellcheck")
    assert expense.evaluate("el=>getComputedStyle(el).transform==='none' && getComputedStyle(el).scale==='none'")
    expense.locator('form').evaluate('form=>form.requestSubmit()')
    expect(expense).to_be_visible()
    cdp.send('Input.insertText',{'text':'一月旅行'})
    expect(purpose).to_have_value('一月旅行')
    expect(expense).not_to_have_attribute('data-composing','true')
    if width<500:
        height=page.viewport_size['height']
        # Shortened viewport approximates soft-keyboard pressure, not native Gboard.
        page.set_viewport_size({'width':width,'height':max(310,height-290)})
        expect(purpose).to_be_in_viewport()
        expect(save).to_be_in_viewport()
        expect(purpose).to_have_value('一月旅行')
        page.set_viewport_size({'width':width,'height':height})
    expense.locator('details.ng-entry-options > summary').click()
    expect(expense.locator('[name=category]')).to_be_visible()
    expect(save).to_be_in_viewport()
    save.click()
    expect(expense).to_be_hidden()
    assert any(r['entity']=='expense' and r['data']['description']=='一月旅行' and r['data']['amount']==19.5 and r['data']['type']=='SPECIAL' for r in records(page))
    no_overflow(page,'Special expense')
    # Weekly expense breakdown is the decomposition of the same total, never a second charge.
    expense_group=page.locator('[data-record-group=expenses]')
    assert expense_group.locator('[data-week-source]').evaluate_all(
        "rows=>rows.map(row=>row.dataset.weekSource)")==['general','special','expense']
    values=expense_group.locator('[data-week-source]').evaluate_all(
        "rows=>Object.fromEntries(rows.map(row=>[row.dataset.weekSource,row.hasAttribute('data-cents')?Number(row.dataset.cents):null]))")
    assert values['special']>=1950
    if values['general'] is not None and values['expense'] is not None:
        assert values['general']+values['special']==values['expense']
        expect(page.locator('[data-included-special]')).to_have_attribute('data-included-special',str(values['special']))
    special_row=expense_group.locator('[data-week-source=special]')
    toggle=special_row.locator('.ng-expense-detail-toggle')
    details=special_row.locator('.ng-week-expense-details')
    expect(toggle).to_be_visible()
    if not details.is_visible():
        toggle.click()
    expect(details.get_by_text('一月旅行',exact=True)).to_be_visible()
    expect(special_row.locator('.ng-expense-operator')).to_have_text('+')
    expect(expense_group.locator('[data-week-source=expense] .ng-expense-operator')).to_have_text('=')
    toggle.click()
    expect(details).to_be_hidden()
    toggle.click()
    expect(details.get_by_text('一月旅行',exact=True)).to_be_visible()
    assert page.locator('.ng-formula-change .ng-week-track').count()==0
    no_overflow(page,'Expense equation')
    # Add a dated synthetic observation 16 weeks ago. Exercise the visible axis,
    # not merely aria-pressed: a 12-week chart must actually fit all 12 bars.
    page.evaluate('''async()=>{
      const repo=await import('./nextgen/repository.mjs');
      const {saveSundaySavings,latestSunday}=await import('./nextgen/weekly-settlement.mjs');
      const {calendarDay}=await import('./nextgen/lesson-time.mjs');
      const saved=await repo.readLedger(), old=calendarDay(latestSunday(),-16*7);
      saveSundaySavings(saved.settings,old,123456);
      await repo.commitLedger(saved.revision,saved,'synthetic range regression');
    }''')
    page.reload()
    expect(page.locator('.p4-list')).to_be_visible()
    route(page,'Pre-departure')
    chart=page.locator('.ng-week-savings-chart')
    columns=chart.locator('.ng-week-chart-column')
    selected=chart.locator('.ng-week-chart-column[aria-pressed=true]').get_attribute('data-sunday')
    axes={}
    for n in [4,8,12]:
        chart.locator(f'[data-chart-range="{n}"]').click()
        expect(chart).to_have_attribute('data-week-count',str(n))
        expect(columns).to_have_count(n)
        axes[n]=columns.evaluate_all("els=>els.map(el=>el.dataset.sunday)")
        assert len(set(axes[n]))==n and axes[n]==sorted(axes[n])
        assert chart.locator('.ng-week-chart-scroll').evaluate('''el=>{
          const bounds=el.getBoundingClientRect();
          return el.scrollWidth<=el.clientWidth+2 && [...el.querySelectorAll('.ng-week-chart-column')].every(col=>{
            const r=col.getBoundingClientRect();
            return r.left>=bounds.left-1 && r.right<=bounds.right+1 && r.width>0;
          });
        }'''), f'{width}px {n} weeks not fully visible'
        expect(chart.locator('[data-week-range-summary]')).to_contain_text(str(n))
        expect(chart.locator('.ng-week-chart-column[aria-pressed=true]')).to_have_attribute('data-sunday',selected)
        no_overflow(page,f'{n} week chart')
    assert axes[4]==axes[8][-4:] and axes[8]==axes[12][-8:]
    chart.locator('[data-chart-range=all]').click()
    expect(chart.locator('[data-chart-range=all]')).to_have_attribute('aria-pressed','true')
    assert columns.count()>12
    all_dates=columns.evaluate_all("els=>els.map(el=>el.dataset.sunday)")
    assert all_dates[-12:]==axes[12]
    oldest=all_dates[0]
    columns.first.click()
    expect(page.locator('.ng-weekly-formula')).to_have_attribute('data-sunday',oldest)
    chart.locator('[data-chart-range="4"]').click()
    expect(columns).to_have_count(4)
    expect(columns.last).to_have_attribute('data-sunday',oldest)
    chart.locator('[data-chart-range=all]').click()
    chart.locator(f'.ng-week-chart-column[data-sunday="{selected}"]').click()
    expect(page.locator('.ng-weekly-formula')).to_have_attribute('data-sunday',selected)
    chart.locator('[data-chart-range="12"]').click()
    expect(columns).to_have_count(12)
    route(page,'Home')
    route(page,'Pre-departure')
    expect(chart.locator('[data-chart-range="12"]')).to_have_attribute('aria-pressed','true')
    expect(page.locator('.ng-weekly-formula')).to_have_attribute('data-sunday',selected)
    expect(columns).to_have_count(12)
    no_overflow(page,'All/old week selection')
    before_history=records(page)
    button(chart,'Review weekly figures').click()
    history=page.locator('.ng-ledger-history')
    expect(history).to_be_visible()
    history_rows=history.locator('.ng-week-ledger > section')
    days=history_rows.evaluate_all("rows=>rows.map(row=>row.dataset.week)")
    assert days==sorted(days,reverse=True) and len(days)>=8
    assert history.locator('.ng-week-line[aria-expanded=true]').count()==0
    expect(history.locator('footer button[type=submit]')).to_be_disabled()
    history_rows.first.locator('.ng-week-line').click()
    expect(history_rows.first.locator('.ng-week-line')).to_have_attribute('aria-expanded','true')
    expect(history.locator('footer button[type=submit]')).to_be_disabled()
    no_overflow(page,'Weekly history')
    button(history,'Cancel').click()
    expect(history).to_be_hidden()
    assert records(page)==before_history
    card=page.locator('.ng-prep-fx-card')
    expect(card).to_be_visible()
    assert card.evaluate("""el=>{
      const main=el.querySelector('[data-fx-summary=remaining] .ng-money-value');
      const small=el.querySelector('[data-fx-summary=holdings] .ng-money-value');
      return !main||!small||parseFloat(getComputedStyle(main).fontSize)>parseFloat(getComputedStyle(small).fontSize);
    }""")
    no_overflow(page,'Prep')
    card.click()
    expect(page.locator('#ng-fx-monthly')).to_be_visible()
    capture_phone(page,width,'06-fx')
    assert not page.get_by_text('Manage FX accounts',exact=True).count()
    no_overflow(page,'FX')
    button(page,'AI Import').click()
    dialog=page.locator('.ng-ai-import')
    button(dialog,'Prepare for AI').click()
    expect(dialog.locator('[data-planning-scope=fx]')).to_be_checked()
    assert dialog.locator('[data-planning-scope]:checked').count()==1
    assert dialog.locator('[data-record-select]:checked').count()==dialog.locator('[data-record-select]').count()
    copy=button(dialog,'Copy Instructions')
    expect(copy).to_be_in_viewport()
    copy.click()
    expect(dialog).to_have_attribute('data-ai-stage','paste')
    expect(button(dialog,'Paste from clipboard')).to_be_in_viewport()
    assert page.evaluate('navigator.clipboard.readText()').find('Record each actual exchange separately')>=0
    no_overflow(page,'AI Import')
    if width in (390,1440):
        button(dialog,'Close').click()
        expect(dialog).to_be_hidden()
        page.locator('#ng-fx-history > summary').click()
        button(page,'Record exchange').click()
        exchange=page.locator('.ng-fx-exchange-sheet')
        expect(exchange).to_be_visible()
        before={r['id']:r['data'] for r in records(page)}
        exchange.get_by_label('Actual HKD paid',exact=True).fill('84.25')
        exchange.get_by_label('Actual EUR received',exact=True).fill('10')
        actual=exchange.locator('input[aria-label="Actual date"]')
        today=date.fromisoformat(actual.get_attribute('max'))
        button(exchange,'Previous day').click()
        expect(actual).to_have_value(str(today-timedelta(days=1)))
        button(exchange,'Next day').click()
        expect(actual).to_have_value(str(today))
        button(exchange,'Save exchange').click()
        expect(exchange).to_be_hidden()
        added=[r for r in records(page) if r['id'] not in before]
        assert len(added)==1 and added[0]['entity']=='fx_exchange',added
        assert added[0]['data']['eur_received']==10 and added[0]['data']['hkd_paid']==84.25
        route(page,'Settings')
        capture_phone(page,width,'07-settings')
        page.locator('[data-setting=data]').click()
        history=page.locator('details:has(> #ng-section-undo-history)')
        if history.get_attribute('open') is None:
            history.locator(':scope > summary').click()
        changes=page.locator('.ng-readable-history > details').filter(has=page.get_by_text('Save exchange',exact=True)).first
        expect(changes).to_be_visible()
        changes.locator(':scope > summary').click()
        expect(changes.locator('.ng-record-diff')).to_have_count(1)
        changes.locator('.ng-record-diff > summary').click()
        expect(changes.locator('.ng-record-diff dl')).to_be_visible()
        point=page.locator('.ng-restore-point').filter(has=page.get_by_text('Save exchange',exact=True)).first
        button(point,'Review').click()
        recovery=page.locator('.ng-recovery-surface')
        expect(recovery).to_contain_text('1 Removed records')
        assert any(r['id']==added[0]['id'] for r in records(page))
        button(recovery,'Restore this point').click()
        expect(recovery).to_be_hidden()
        assert {r['id']:r['data'] for r in records(page)}==before
        expect(page.locator('.ng-undo-tools button')).to_be_disabled()
        print(f'{width}px: FX quick entry, audit diff and confirmed restore passed')
    print(f'{width}px: Home, aligned Budget and Trip costs, date shortcuts, FX and clipboard flow passed')


if __name__=='__main__':
    with serve(Path(__file__).resolve().parents[1]/'.workie-staging') as url, sync_playwright() as pw:
        browser=pw.chromium.launch()
        for width,height in [(320,568),(390,844),(430,932),(768,1024),(1440,900)]:
            page=browser.new_page(viewport={'width':width,'height':height},
                is_mobile=width<500,has_touch=width<500,reduced_motion='reduce',
                permissions=['clipboard-read','clipboard-write'])
            page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
            errors=[]
            page.on('pageerror',lambda error:errors.append(str(error)))
            page.set_default_timeout(8000)
            check(page,url,width)
            assert not errors,errors
            page.close()
        browser.close()
