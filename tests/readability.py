"""Check P5.1 on the rendered workspace with synthetic funding and FX data."""
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

from browser import Handler


def check_contrast(page):
    return page.evaluate(r"""() => {
        const style = getComputedStyle(document.documentElement);
        const rgb = name => style.getPropertyValue(name).trim();
        const luminance = colour => colour.match(/../g).map(hex => parseInt(hex, 16) / 255)
            .map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)
            .reduce((total, channel, i) => total + channel * [.2126, .7152, .0722][i], 0);
        const contrast = (a, b) => {
            const values = [luminance(a), luminance(b)].sort((x,y) => y-x);
            return (values[0] + .05) / (values[1] + .05);
        };
        const canvas = document.createElement('canvas').getContext('2d');
        const colour = value => {
            canvas.fillStyle = value;
            canvas.fillRect(0,0,1,1);
            return Array.from(canvas.getImageData(0,0,1,1).data.slice(0,3), value=>value.toString(16).padStart(2,"0")).join("");
        };
        const surfaces = ['--product-paper','--product-surface','--product-elevated','--product-selected'].map(name=>colour(rgb(name)));
        const text = ['--product-ink','--product-muted','--product-action'].map(name=>colour(rgb(name)));
        const chart = getComputedStyle(document.querySelector('.v3-instrument'));
        const series = ['--finance-paid','--v3-allocated','--v3-unfunded']
            .map(name => colour(chart.getPropertyValue(name).trim()));
        const block = document.querySelector('.v3-chart-category[aria-pressed=true] .v3-chart-block')??
            document.querySelector('.v3-chart-block[data-known="true"]');
        const swatch = document.querySelector('.v3-chart-legend [data-swatch="2"]');
        const allocated = [...document.querySelectorAll('.v3-chart-allocated,.v3-chart-legend [data-swatch="0"]')];
        const allocatedStyles = allocated.map(node=>getComputedStyle(node));
        const stroke = colour(chart.getPropertyValue('--v3-allocated-edge'));
        const neutralEdge = colour(chart.getPropertyValue('--v3-unfunded-edge'));
        const visualFrame = getComputedStyle(block,'::after').boxShadow;
        const chartSurfaces = [surfaces[1],colour(chart.getPropertyValue('--finance-selected'))];
        const paid = [...document.querySelectorAll('.v3-chart-paid,.v3-chart-legend [data-swatch="3"]')];
        const expectedFill = document.documentElement.classList.contains('dark')?'f1e2bf':'f3e5bc';
        const pattern = allocatedStyles[0].backgroundImage;
        return {
            text:Math.min(...surfaces.flatMap(bg=>text.map(fg=>contrast(fg,bg)))),
            boundary:Math.min(...surfaces.map(bg=>contrast(colour(rgb('--product-control-edge')),bg))),
            series:Math.min(...chartSurfaces.flatMap(bg=>[
                contrast(series[0],bg),Math.max(contrast(series[1],bg),contrast(stroke,bg)),contrast(neutralEdge,bg)
            ])),
            distinct: new Set(series).size,
            paidMatches: paid.length>1&&paid.every(node=>{
                const style=getComputedStyle(node);return colour(style.backgroundColor)===series[0]&&style.backgroundImage==='none';
            }),
            unfundedMatches: [block,swatch].every(node=>{
                const style=getComputedStyle(node);
                return colour(style.backgroundColor)===series.at(-1)&&style.backgroundImage.startsWith('linear-gradient');
            }),
            allocatedMatches: allocated.length>1&&allocatedStyles.every(style=>
                colour(style.backgroundColor)===expectedFill&&style.backgroundImage===pattern&&
                style.boxShadow===allocatedStyles[0].boxShadow)&&pattern.startsWith('repeating-linear-gradient(135deg')&&
                pattern.includes('1px')&&pattern.includes('5px'),
            selectedDepth:visualFrame.includes('inset')&&getComputedStyle(block).boxShadow!=='none',
        };
    }""")


def verify(page):
    def button(name):
        return page.get_by_role('button', name=name, exact=True).first

    def fits():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')

    expect(page.locator('.p4-list')).to_be_visible()
    page.evaluate("""async()=>{
        const {readLedger,commitLedger}=await import('./nextgen/repository.mjs');
        const ledger=await readLedger();
        ledger.records.find(row=>row.entity==='grant').data.amount=8000;
        ledger.records.push({id:'p51-month',entity:'fx_projection',revision:1,
            data:{period:'2027-02',description:'Synthetic February',cash_eur:90,bank_eur:110,reserve_hkd:700,planned_eur:20}});
        await commitLedger(ledger.revision,ledger,'P5.1 contrast fixture');
    }""")
    page.reload()
    expect(page.locator('.p4-list')).to_be_visible()
    theme=page.locator('#ng-theme')
    for width in (320,390,768,1440,1920):
        page.set_viewport_size(dict(width=width,height=850))
        for dark in (False, True):
            button("Home").click()
            desired=str(dark).lower()
            if theme.get_attribute('aria-pressed') != desired:
                theme.click()
            expect(theme).to_have_attribute('aria-pressed',desired)
            button('Home').click()
            chart=page.locator('.v3-instrument')
            expect(chart).to_be_visible()
            expect(chart.locator('.v3-chart-legend > span')).to_have_text(['Already paid','Allocated funding','Unfunded'])
            category=page.locator('.v3-chart-category[data-category=HOUSING]')
            category.click()
            expect(category).to_have_attribute('aria-pressed','true')
            expect(page.locator('.v3-insight')).to_contain_text('Unfunded')
            assert page.locator('.v3-insight').evaluate("""node=>[...node.querySelectorAll('dt')]
                .find(label=>label.textContent==='Unfunded').nextElementSibling.dataset.cents>0""")
            result=check_contrast(page)
            assert result['text']>=4.5 and result['boundary']>=3 and result['series']>=3, result
            assert result['distinct']==3 and all(result[key] for key in
                ('paidMatches','unfundedMatches','allocatedMatches','selectedDepth')), result
            if width==1440:
                print('Night' if dark else 'Day', result)
            fits()

            button('Budget').click()
            row=page.locator('.p4-row[data-record=flight]')
            if not row.is_visible():
                button('All items').click()
            expect(row.locator('strong')).to_have_css('font-size','14px')
            expect(row.locator('.p4-row-values b')).to_have_css('font-size','14px')
            expect(row.locator('.p4-pill')).to_have_css('font-size','12px')
            expect(page.locator('.p4-category-subtotal').first).to_have_css('font-size','12px')
            row.click()
            expect(page.locator('.p4-note-preview')).to_have_css('font-size','13px')
            if width==1440:
                page.locator('.p4-detail-actions summary').first.click()
                expect(button('Delete item')).to_be_visible()
                page.keyboard.press('Escape')
                button('Record payment').click()
                expect(page.locator('[name=amount]:visible')).to_be_visible()
                page.keyboard.press('Escape')
            fits()

            button('Trips').click()
            trip=page.locator('.p4-row[data-record=poland]:visible')
            if trip.count():
                trip.first.click()
            expect(page.locator('.p4-itinerary li')).to_have_count(7)
            expect(page.locator('.p4-itinerary strong').first).to_have_css('font-size','14px')
            page.locator('.p4-itinerary li').last.scroll_into_view_if_needed()
            fits()

            button('Prep').click()
            if not page.locator('.ng-fx-table').is_visible():
                button('FX Management').click()
            expect(page.locator('.ng-fx-table tbody th').first).to_have_css('font-size','14px')
            expect(page.locator('.ng-fx-table .ng-money').first).to_have_css('font-size','14px')
            fits()

            button('Settings').click()
            expect(page.locator('#nextgen-workspace')).to_have_attribute('data-route','Settings')
            fits()
            button('Budget').click()
            if not button('AI Import').is_visible():
                button('All items').click()
            button('AI Import').click()
            button('Prepare for AI').click()
            dialog=page.locator('dialog.ng-ai-import')
            expect(dialog.get_by_label('Chat')).to_be_visible()
            assert dialog.evaluate('(el)=>el.scrollWidth<=el.clientWidth+1')
            page.keyboard.press('Escape')
            expect(dialog).to_have_count(0)
        print(f'{width}px passed in Day and Night')


if __name__=='__main__':
    root=Path(__file__).resolve().parents[1]
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        origin=f'http://127.0.0.1:{server.server_port}'
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
        page=browser.new_page(reduced_motion='reduce',service_workers='block')
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.route('**/*',lambda route:route.continue_() if route.request.url.startswith(origin+'/') else route.abort())
        page.set_default_timeout(5000)
        page.goto(origin+'/?workspace=sample')
        verify(page)
        assert not errors,errors
        browser.close()
