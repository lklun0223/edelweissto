"""Synthetic-only browser workflow and geometry checks at actual viewport sizes."""
from pathlib import Path
from datetime import date, timedelta
import re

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


def check(page, url, width):
    page.goto(url)
    expect(page.locator('.p4-list')).to_be_visible()
    assert page.evaluate('innerWidth') == width
    route(page, 'Home')
    expect(page.locator('.v3-chart-legend')).to_be_visible()
    assert page.locator('.v3-chart-allocated').first.evaluate(
        "el=>getComputedStyle(el).backgroundImage.includes('repeating-linear-gradient')")
    projected=page.locator('[data-finance-metric=projected]')
    expect(projected).to_be_visible()
    assert projected.evaluate("el=>Number(getComputedStyle(el.querySelector('dt')).fontWeight)>=700")
    expect(projected.locator('.ng-flip-number')).to_be_visible()
    toolbar=page.locator('.ng-header-tools')
    expect(toolbar).to_have_css('background-color','rgba(0, 0, 0, 0)')
    if width>=1181:
        expect(page.locator('#ng-mobile-navigation')).to_have_css('background-color','rgba(0, 0, 0, 0)')
    else:
        assert page.locator('#ng-mobile-navigation button').evaluate_all("els=>els.every(el=>el.getBoundingClientRect().height>=44)")
    no_overflow(page,'Home')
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
        page.locator('#ng-theme').click()
        expect(page.locator('#ng-theme')).to_have_attribute('aria-pressed',str(dark).lower())
    route(page, 'Budget')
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
    route(page,'Trips')
    page.locator('[data-record=poland]:visible').first.click()
    expect(page.locator('.p4-itinerary')).to_be_visible()
    rows_aligned(page,'.p4-cost-open')
    no_overflow(page,'Trip costs')
    route(page,'Pre-departure')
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
    chart=page.locator('.ng-week-savings-chart')
    chart.locator('[data-chart-range="4"]').click()
    expect(chart.locator('[data-chart-range="4"]')).to_have_attribute('aria-pressed','true')
    chart.locator('[data-chart-range=all]').click()
    expect(chart.locator('[data-chart-range=all]')).to_have_attribute('aria-pressed','true')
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
    assert page.evaluate('navigator.clipboard.readText()').find('one fx_exchange per confirmed transaction')>=0
    no_overflow(page,'AI Import')
    print(f'{width}px: Home, aligned Budget and Trip costs, date shortcuts, FX and clipboard flow passed')


if __name__=='__main__':
    with serve(Path(__file__).resolve().parents[1]/'.workie-staging') as url, sync_playwright() as pw:
        browser=pw.chromium.launch()
        for width,height in [(320,568),(390,844),(768,1024),(1440,900)]:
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
