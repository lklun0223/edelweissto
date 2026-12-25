"""Synthetic-only browser workflow and geometry checks at actual viewport sizes."""
from pathlib import Path
from datetime import date, timedelta

from playwright.sync_api import expect, sync_playwright
from p6_browser import button, route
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
    no_overflow(page,'Home')
    route(page, 'Budget')
    rows_aligned(page,'.p4-list .p4-row')
    assert page.locator('.p4-expense-group[open]').evaluate_all("""groups=>groups.every(g=>{
      const category=g.querySelector('.p4-category-name'),row=g.querySelector('.p4-row-name');
      return !row||Math.abs(category.getBoundingClientRect().left-row.getBoundingClientRect().left)<=2;
    })""")
    no_overflow(page,'Budget')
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
    card=page.locator('.ng-prep-fx-card')
    expect(card).to_be_visible()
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
