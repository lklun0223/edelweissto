"""Rendered motion checks, including both page transition engines."""
from functools import partial
from http.server import ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

from browser import Handler
from readability import check_contrast


DESTINATIONS = ['Home', 'Budget', 'Trips', 'Pre-departure', 'Settings']
PAGE_MOTION_IDLE = 'html:not([data-workie-page-transition],[data-workie-page-fallback])'


def follow_transition(page, destination, engine, direction):
    report = page.evaluate("""({destination,engine})=>new Promise(resolve=>{
        const html=document.documentElement, content=document.querySelector('#ng-content');
        const chrome=()=>['#ng-mobile-navigation','.ng-header-tools'].flatMap(selector=>{
            const {x,y,width,height}=document.querySelector(selector).getBoundingClientRect();
            return [x,y,width,height];
        });
        const position=(element,pseudo)=>{
            const {opacity,transform}=getComputedStyle(element,pseudo);
            return {opacity:Number(opacity),x:new DOMMatrix(transform==='none'?'':transform).m41};
        };
        const before={route:content.dataset.route,chrome:chrome()};
        const start=performance.now(),samples=[],observed=new WeakSet();
        document.querySelector('[data-ng-view="'+destination+'"]').click();
        const immediate=content.dataset.route;
        function frame(now){
            const css=engine==='native';
            const animations=document.getAnimations().filter(animation=>
                ['workie-page-out','workie-page-in'].includes(css?animation.animationName:animation.id));
            if(animations.length){
                const entry={route:content.dataset.route,chrome:chrome(),values:{}};
                for(const animation of animations){
                    if(!observed.has(animation)){
                        observed.add(animation);
                        // Allow enough samples on a busy headless runner without seeking the animation.
                        animation.updatePlaybackRate(.5);
                    }
                    const pseudo=animation.effect.pseudoElement;
                    if(css&&!pseudo)continue;
                    const node=animation.effect.target;
                    const key=css?pseudo:animation.id+(node===content?'(page)':'(heading)');
                    entry.values[key]={...position(css?html:node,pseudo??null),time:animation.currentTime,
                        duration:animation.effect.getTiming().duration};
                }
                samples.push(entry);
            }
            const active=html.hasAttribute('data-workie-page-transition')||html.hasAttribute('data-workie-page-fallback');
            if(active&&now-start<4500)requestAnimationFrame(frame);
            else resolve({before,immediate,samples,active,after:{
                route:content.dataset.route,chrome:chrome(),position:position(content),
                visible:content.getClientRects().length>0&&content.childElementCount>0,
                focus:document.activeElement.id,
                wide:document.documentElement.scrollWidth>innerWidth,
            }});
        }
        requestAnimationFrame(frame);
    })""", dict(destination=destination, engine=engine))
    assert report['immediate'] == report['before']['route'], report
    assert report['samples'], (engine, destination, 'Expected page animation')
    assert not report['active'] and report['after']['route'] == destination, report
    assert report['after']['visible'] and not report['after']['wide'], report
    assert report['after']['focus'] in ('ng-page-title', 'ng-content'), report
    assert report['after']['position'] == {'opacity': 1, 'x': 0}, report
    for frame in [*report['samples'], report['after']]:
        assert max(abs(a-b) for a,b in zip(frame['chrome'], report['before']['chrome'])) <= 1, frame
    if engine == 'native':
        outgoing, incoming = ('::view-transition-old(workie-page)', '::view-transition-new(workie-page)')
        headings = ['::view-transition-old(workie-page-heading)', '::view-transition-new(workie-page-heading)']
        assert any(all(key in frame['values'] for key in [outgoing,incoming,*headings]) for frame in report['samples'])
        assert all(all('workie-page' in key for key in frame['values']) for frame in report['samples'])
    else:
        outgoing, incoming = ('workie-page-out(page)', 'workie-page-in(page)')
        headings = ['workie-page-out(heading)', 'workie-page-in(heading)']
        assert all(any(key in frame['values'] for frame in report['samples']) for key in headings)
        assert all(frame['route'] == report['before']['route'] for frame in report['samples'] if outgoing in frame['values'])
    phases = [[frame['values'][key] for frame in report['samples'] if key in frame['values']] for key in [outgoing,incoming]]
    for values, exiting in zip(phases,[True,False]):
        assert len(values)>=3, (destination, engine, values)
        assert values[-1]['time']>values[0]['time'], values
        middle = [entry for entry in values if .2<entry['time']/entry['duration']<.8]
        assert any(.07<entry['opacity']<.94 and 2<abs(entry['x'])<40 for entry in middle), values
        assert all(entry['x']*direction*(-1 if exiting else 1)>=-.1 for entry in values), values
        assert (values[-1]['opacity']<values[0]['opacity']) == exiting, values
        assert (abs(values[-1]['x'])>abs(values[0]['x'])) == exiting, values
    durations = [phase[0]['duration'] for phase in phases]
    assert abs((durations[0] if engine=='native' else sum(durations))-260)<1, durations
    assert max(abs(entry['x']) for entry in phases[1])>34, phases[1]


def capture_transition(page, directory, engine, label):
    if not directory:
        return
    destination = 'Home'
    root = page.locator('#nextgen-workspace')
    selector = 'native' if engine=='native' else 'out'
    page.evaluate("""({destination,selector})=>{
        const isPage=animation=>selector==='native'?animation.effect.pseudoElement?.includes('(workie-page'):
            animation.id==='workie-page-'+selector;
        window.capturePageMotion=new Promise((resolve,reject)=>{
            const elapsed=performance.now();
            const frame=()=>{
                const tracks=document.getAnimations().filter(isPage);
                if(tracks.length){
                    for(const track of tracks){track.pause();track.currentTime=0;}
                    resolve(tracks);
                }else if(performance.now()-elapsed>3000)reject(Error('Page animation did not start'));
                else requestAnimationFrame(frame);
            };
            document.querySelector('[data-ng-view="'+destination+'"]').click();
            requestAnimationFrame(frame);
        });
    }""", dict(destination=destination, selector=selector))
    page.evaluate('async()=>{await window.capturePageMotion;}')
    page.screenshot(path=directory/f'{label}-start.png')
    if engine=='native':
        page.evaluate("""async()=>{for(const track of await window.capturePageMotion)track.currentTime=130;}""")
    else:
        page.evaluate("""async()=>{
            for(const track of await window.capturePageMotion)track.finish();
            await new Promise((resolve,reject)=>requestAnimationFrame(()=>{
                const tracks=document.getAnimations().filter(track=>track.id==='workie-page-in');
                if(!tracks.length){reject(Error('Fallback entrance did not start'));return;}
                for(const track of tracks){track.pause();track.currentTime=19;}
                resolve();
            }));
        }""")
    page.screenshot(path=directory/f'{label}-midpoint.png')
    page.evaluate("""()=>{
        for(const track of document.getAnimations().filter(track=>
            track.animationName?.startsWith('workie-page-')||track.id==='workie-page-in'))track.finish();
    }""")
    expect(page.locator(PAGE_MOTION_IDLE)).to_have_count(1)
    expect(root).to_have_attribute('data-route',destination)
    page.screenshot(path=directory/f'{label}-complete.png')


def verify_home_entrance(page, previous):
    page.locator(f'[data-ng-view="{previous}"]').click()
    expect(page.locator('#nextgen-workspace')).to_have_attribute('data-route',previous)
    expect(page.locator(PAGE_MOTION_IDLE)).to_have_count(1)
    evidence=page.evaluate("""()=>new Promise(resolve=>{
        const html=document.documentElement;
        const start=performance.now(),samples=[],seen=new WeakSet();
        let delays=null;
        document.querySelector('[data-ng-view=Home]').click();
        function frame(now){
            const money=document.querySelector('[data-finance-metric=cash] .ng-flip-top');
            if(money){
                const entrance=document.querySelectorAll('.ng-flip-number[data-flip-mode=entrance]');
                const chart=document.querySelector('.v3-instrument');
                const flip=[...entrance].flatMap(node=>node.getAnimations({subtree:true}));
                const reveal=chart.getAnimations({subtree:true}).filter(track=>
                    ['workie-waterfall','workie-cascade','workie-morph'].includes(track.id));
                for(const track of [...flip,...reveal])if(!seen.has(track)){
                    seen.add(track);track.updatePlaybackRate(.65);
                }
                const first=money.getAnimations()[0];
                const bar=reveal.find(track=>track.id==='workie-waterfall'&&track.playState==='running');
                const captions=reveal.filter(track=>track.effect.target.matches('.v3-chart-caption'));
                const detail=reveal.find(track=>track.effect.target.matches('.v3-insight'));
                delays??={
                    metrics:[...entrance].slice(0,2).map(node=>
                        node.querySelector('.ng-flip-top').getAnimations()[0]?.effect.getTiming().delay),
                    columns:reveal.filter(track=>track.id==='workie-waterfall').map(track=>track.effect.getTiming().delay).sort((a,b)=>a-b),
                    captions:captions.map(track=>track.effect.getTiming().delay).sort((a,b)=>a-b),
                    detail:detail?.effect.getTiming().delay,
                };
                if(first){
                    const top=getComputedStyle(money);
                    const bottom=getComputedStyle(money.parentElement.querySelector('.ng-flip-bottom:last-child'));
                    const matrix=new DOMMatrix(top.transform==='none'?'':top.transform);
                    samples.push({time:first.currentTime,rotation:matrix.m22,top:top.backgroundColor,bottom:bottom.backgroundColor,
                        inset:bar?getComputedStyle(bar.effect.target).clipPath:null,
                        detail:detail?Number(getComputedStyle(detail.effect.target).opacity):null,
                        caption:captions.length?Number(getComputedStyle(captions[0].effect.target).opacity):null,
                        underTransition:html.hasAttribute('data-workie-page-transition')||html.hasAttribute('data-workie-page-fallback')});
                }
            }
            const home=document.querySelector('#ng-content').dataset.route==='Home';
            const active=document.querySelector('[data-flip-mode=entrance]')||html.hasAttribute('data-workie-page-transition');
            if((!home||active||!delays)&&now-start<4200)requestAnimationFrame(frame);
            else resolve({delays,samples,home,active:Boolean(active)});
        }
        requestAnimationFrame(frame);
    })""")
    assert evidence['home'] and not evidence['active'] and evidence['delays'], (previous,evidence)
    delays=evidence['delays']
    assert delays['metrics']==[0,76] and delays['detail']==190, delays
    assert min(b-a for a,b in zip(delays['columns'],delays['columns'][1:]))==45, delays
    assert delays['captions'][:3]==[100,145,190], delays
    samples=evidence['samples']
    assert any(.06<step['rotation']<.99 and step['top']!=step['bottom'] for step in samples), samples
    assert any(step['inset'] not in (None,'inset(0px)','inset(100% 0px 0px)') for step in samples), samples
    assert any(.38<step['detail']<.97 for step in samples if step['detail'] is not None), samples
    assert any(.31<step['caption']<.97 for step in samples if step['caption'] is not None), samples


def verify_appearance(page, snapshots):
    page.evaluate("""async()=>{
        const {readLedger,commitLedger}=await import('./nextgen/repository.mjs');
        const ledger=await readLedger();
        ledger.records.find(row=>row.entity==='grant').data.amount=8000;
        await commitLedger(ledger.revision,ledger,'Synthetic restoration contrast fixture');
    }""")
    page.reload()
    expect(page.locator('.p4-list')).to_be_visible()
    for dark in (False,True):
        theme=page.locator('#ng-theme')
        if theme.get_attribute('aria-pressed')!=str(dark).lower():
            theme.click()
        expect(theme).to_have_attribute('aria-pressed',str(dark).lower())
        page.locator('[data-ng-view=Home]').click()
        category=page.locator('.v3-chart-category[data-category=HOUSING]')
        category.scroll_into_view_if_needed()
        category.click()
        expect(category.locator('.v3-chart-block')).to_have_attribute('data-unfunded','true')
        report=check_contrast(page)
        assert report['text']>=4.5 and report['boundary']>=3 and report['series']>=3, report
        assert report['distinct']==3 and all(report[key] for key in
            ('paidMatches','allocatedMatches','unfundedMatches','selectedDepth')), report
        mode='night' if dark else 'day'
        if snapshots:
            page.locator('.v3-instrument').screenshot(path=snapshots/f'waterfall-{mode}-{page.viewport_size["width"]}.png')
        page.locator('[data-ng-view=Trips]').click()
        page.locator('.p4-row[data-record=poland]').first.click()
        map_area=page.locator('.p4-map')
        expect(map_area.locator('.marker-dot').first).to_be_visible()
        assert map_area.evaluate("""map=>{
            const land=getComputedStyle(map.querySelector('.country')).fill;
            const lake=getComputedStyle(map.querySelector('.lakes')).fill;
            const marker=getComputedStyle(map.querySelector('.marker-dot')).fill;
            const water=getComputedStyle(map).backgroundColor;
            return new Set([land,lake,marker,water]).size===4&&
                land!==getComputedStyle(document.querySelector('.p4-detail')).backgroundColor;
        }""")
        if snapshots:
            map_area.screenshot(path=snapshots/f'map-{mode}-{page.viewport_size["width"]}.png')
        if not theme.is_visible():
            page.locator('.p4-back:visible').first.click()


def verify_page_transitions(page, engine, snapshots):
    root = page.locator('#nextgen-workspace')
    expect(page.locator('.p4-list')).to_be_visible()
    page.evaluate('document.fonts.ready.then(()=>true)')
    current = 'Budget'
    order = ['Home','Budget','Trips','Pre-departure','Settings','Pre-departure','Trips','Budget']
    for destination in order:
        follow_transition(page, destination, engine, 1 if DESTINATIONS.index(destination)>DESTINATIONS.index(current) else -1)
        current = destination
    capture_transition(page, snapshots, engine, f'{engine}-{page.viewport_size["width"]}')
    for previous in ('Budget','Settings'):
        verify_home_entrance(page,previous)
    rapid = ['Settings','Budget','Trips']
    page.evaluate("""routes=>{
        for(const route of routes)document.querySelector('[data-ng-view="'+route+'"]').click();
    }""", rapid)
    expect(root).to_have_attribute('data-route','Trips')
    expect(page.locator(PAGE_MOTION_IDLE)).to_have_count(1)
    expect(page.locator('[data-ng-view=Trips]')).to_have_attribute('aria-current','page')
    expect(page.locator('#ng-content')).to_be_visible()

    page.locator('[data-ng-view=Budget]').click()
    expect(root).to_have_attribute('data-route','Budget')
    expect(page.locator(PAGE_MOTION_IDLE)).to_have_count(1)
    saved_scroll = page.evaluate("""()=>{
        window.scrollTo(0,Math.min(280,document.documentElement.scrollHeight-innerHeight));
        return scrollY;
    }""")
    assert saved_scroll>0
    # Click the visible sticky navigation without the driver's scroll-into-view step.
    nav = page.locator('[data-ng-view=Settings]').bounding_box()
    page.mouse.click(nav['x']+nav['width']/2,nav['y']+nav['height']/2)
    expect(root).to_have_attribute('data-route','Settings')
    expect(page.locator(PAGE_MOTION_IDLE)).to_have_count(1)
    assert page.evaluate('scrollY') == 0
    page.go_back()
    expect(root).to_have_attribute('data-route','Budget')
    expect(page.locator(PAGE_MOTION_IDLE)).to_have_count(1)
    restored = page.evaluate('scrollY')
    assert restored == saved_scroll, (engine, page.viewport_size, saved_scroll, restored)
    assert page.evaluate("getComputedStyle(document.querySelector('.ng-masthead')).position") == 'sticky'

    if engine=='native':
        page.evaluate("""()=>{
            const start=document.startViewTransition;
            document.startViewTransition=function(update){
                document.startViewTransition=start;
                const transition=start.call(this,update);
                transition.skipTransition();
                return transition;
            };
            document.querySelector('[data-ng-view=Home]').click();
        }""")
    else:
        page.evaluate("""()=>document.querySelector('[data-ng-view=Home]').click()""")
        expect(page.locator('html[data-workie-page-fallback]')).to_have_count(1)
        page.emulate_media(reduced_motion='reduce')
    expect(root).to_have_attribute('data-route','Home')
    expect(page.locator(PAGE_MOTION_IDLE)).to_have_count(1)
    expect(page.locator('.ng-terminal-board')).to_be_visible()

    page.emulate_media(reduced_motion='reduce')
    no_motion = page.evaluate("""()=>{
        const html=document.documentElement,results=[];
        for(const route of ['Trips','Pre-departure','Settings','Home','Budget']){
            document.querySelector('[data-ng-view="'+route+'"]').click();
            results.push([document.querySelector('#ng-content').dataset.route,
                html.hasAttribute('data-workie-page-transition')||html.hasAttribute('data-workie-page-fallback'),
                Boolean(document.querySelector('[data-flip-mode=entrance]'))||
                    document.getAnimations().some(track=>track.id.startsWith('workie-page-')||
                    track.animationName?.startsWith('workie-page-')||track.id==='workie-waterfall')]);
        }
        return results;
    }""")
    assert no_motion == [[name,False,False] for name in ['Trips','Pre-departure','Settings','Home','Budget']], no_motion
    print(f'{engine} at {page.viewport_size["width"]}px: directional navigation, repeated split-flaps and waterfall, interruption, scrolling and reduced motion passed')


def verify(page):
    root = page.locator('#nextgen-workspace')
    projected = page.locator('[data-finance-metric="projected"]')
    dialog = page.locator('dialog.ng-ai-import')
    speech = projected.locator('.ng-flip-spoken')

    def button(label):
        return page.get_by_role('button', name=label, exact=True).first

    def route(name):
        page.locator(f'[data-ng-view="{name}"]:visible').first.click()
        expect(root).to_have_attribute('data-route',name)
        expect(page.locator(PAGE_MOTION_IDLE)).to_have_count(1)

    def width_fits():
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')

    def recorded(role):
        return page.evaluate("(role)=>window.workieMotion.filter(item=>item.role===role)", role)

    expect(root).to_have_attribute('data-route', 'Budget')
    route('Home')
    expect(speech).to_be_attached()
    initial = speech.text_content()
    assert initial.strip() and recorded('entrance')
    page.evaluate("""() => {
        for(const name of ['Budget','Home','Trips','Home','Pre-departure','Home']){
            const control=[...document.querySelectorAll('[data-ng-view]')]
                .find(node=>node.dataset.ngView===name&&node.getClientRects().length);
            control.click();
        }
    }""")
    expect(speech).to_have_text(initial)
    expect(page.locator('[data-flip-mode=entrance]')).to_have_count(0)
    expect(page.locator(PAGE_MOTION_IDLE)).to_have_count(1)
    expect(page.locator('[data-ng-view="Home"]:visible').first).to_have_attribute('aria-current','page')

    def increase_grant(amount):
        page.evaluate("""async amount=>{
            const {readLedger,commitLedger}=await import('./nextgen/repository.mjs');
            const ledger=await readLedger();
            ledger.records.find(row=>row.entity==='grant').data.amount+=amount;
            const saved=await commitLedger(ledger.revision,ledger,'Synthetic P5 motion test');
            const channel=new BroadcastChannel('workie-terminal-sample-preview');
            channel.postMessage(saved.revision);
            channel.close();
        }""", amount)

    entrances=len(recorded('entrance'))
    increase_grant(250)
    expect(speech).not_to_have_text(initial)
    first = speech.text_content()
    increase_grant(500)
    expect(speech).not_to_have_text(first)
    expect(projected.locator('[data-flipping]')).to_have_count(0)
    assert recorded('update') and len(recorded('entrance'))==entrances
    print('Initial flip, rapid navigation, same-value Home and rapid changed values passed')

    route('Budget')
    page.locator('.p4-row').nth(1).click()
    page.locator('.p4-row').nth(2).click()
    expect(page.locator('.p4-row').nth(2)).to_have_attribute('aria-pressed','true')
    page.locator('.p4-detail-actions summary').first.click()
    expect(button('Delete item')).to_be_visible()
    page.keyboard.press('Escape')
    expect(button('Delete item')).not_to_be_visible()
    payments=page.locator('[data-disclose=payments]')
    payments.locator('summary').click()
    expect(payments).to_have_attribute('open','')
    payments.locator('summary').click()
    expect(payments).not_to_have_attribute('open','')
    button('Edit').click()
    expect(page.locator('.p4-record-form')).to_be_visible()
    button('Cancel').click()
    expect(page.locator('.p4-record-form')).to_have_count(0)
    button('AI Import').click()
    expect(dialog).to_have_attribute('data-ai-stage','choice')
    button('Prepare for AI').click()
    expect(dialog).to_have_attribute('data-ai-stage','prepare')
    expect(dialog.get_by_label('Chat')).to_be_visible()
    expect(dialog.locator('.ng-ai-sharing')).not_to_have_attribute('open','')
    expect(page.locator('[data-ai-stage]')).to_have_count(1)
    assert recorded('workie-morph')
    button('Copy Instructions').click()
    expect(dialog.locator('.ng-ai-response h3')).to_be_focused()
    page.keyboard.press('Escape')
    expect(dialog).to_have_count(0)
    expect(button('AI Import')).to_be_focused()

    page.evaluate("""async()=>{
        const {readLedger,commitLedger}=await import('./nextgen/repository.mjs');
        const ledger=await readLedger();
        const row=ledger.records.find(row=>row.entity==='itinerary_stage'&&row.data.trip_id==='poland');
        const d=row.data;
        d.route_geometry=[[d.departure_lon,d.departure_lat],[d.arrival_lon,d.arrival_lat]];
        await commitLedger(ledger.revision,ledger,'Synthetic route geometry');
    }""")
    page.reload()
    expect(root).to_have_attribute('data-route','Budget')
    route('Trips')
    expect(page.locator('.route-line')).to_have_count(1)
    button('Replay route').click()
    expect(page.locator('.p4-map')).to_have_attribute('data-drawing','true')
    page.locator('.p4-itinerary button[data-stage]').nth(2).click()
    page.locator('.p4-itinerary button[data-stage]').nth(3).click()
    expect(page.locator('.p4-itinerary button[data-stage]').nth(3)).to_have_attribute('aria-pressed','true')
    marker = page.locator('.p4-map .marker[role="button"]').first
    marker.dispatch_event('click')
    expect(marker).to_have_attribute('aria-pressed','true')
    expect(page.locator('.p4-map')).to_have_attribute('data-drawing','false')
    assert page.evaluate('scrollY>0')
    print('AI container, clipboard focus, cancel, saved route, marker and rapid stage selection passed')

    for width in (320,390,768,1440,1920):
        page.set_viewport_size(dict(width=width,height=800))
        for dark in (False,True):
            theme=page.locator('#ng-theme')
            if (theme.get_attribute('aria-pressed')=='true')!=dark:
                theme.click()
            expect(theme).to_have_attribute('aria-pressed',str(dark).lower())
            expected='#1B1B1B' if dark else '#F4F2EC'
            assert page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--product-paper').trim()")==expected
            route('Budget')
            button('AI Import').click()
            button('Prepare for AI').click()
            expect(dialog.get_by_label('Chat')).to_be_visible()
            bounds=dialog.bounding_box()
            assert bounds['x']>=-1 and bounds['x']+bounds['width']<=width+1
            assert dialog.evaluate('(el)=>el.scrollWidth<=el.clientWidth+1')
            page.keyboard.press('Escape')
            expect(dialog).to_have_count(0)
            width_fits()
        print(f'AI dialog and Day/Night at {width}px passed')

    page.emulate_media(reduced_motion='reduce')
    page.evaluate('window.workieMotion.length=0')
    route('Home')
    expect(speech).to_be_attached()
    assert not recorded('entrance') and not recorded('workie-page-in')
    print('Reduced-motion navigation passed')

    page.evaluate("""async()=>{
        const {readLedger,commitLedger}=await import('./nextgen/repository.mjs');
        const ledger=await readLedger();
        ledger.settings.language='zh-Hant';
        await commitLedger(ledger.revision,ledger,'Synthetic locale test');
    }""")
    page.reload()
    expect(button('AI Import')).to_be_visible()
    for dark in (True,False):
        theme=page.locator('#ng-theme')
        if (theme.get_attribute('aria-pressed')=='true')!=dark:
            theme.click()
        expect(theme).to_have_attribute('aria-pressed',str(dark).lower())
        button('AI Import').click()
        button('準備 Instructions').click()
        expect(dialog.get_by_label('對話',exact=True)).to_be_visible()
        expect(dialog.get_by_label('可建議的變更',exact=True)).to_be_visible()
        page.keyboard.press('Escape')
        expect(dialog).to_have_count(0)
    print('Traditional Chinese AI labels in both appearance modes passed')


if __name__=='__main__':
    root=Path(__file__).resolve().parents[1]
    snapshots=Path(os.environ['WORKIE_TRANSITION_FRAMES']) if 'WORKIE_TRANSITION_FRAMES' in os.environ else None
    if snapshots:
        snapshots.mkdir(parents=True,exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        origin=f'http://127.0.0.1:{server.server_port}'
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
        for engine,width in [('native',390),('native',1440),('fallback',390),('fallback',1440)]:
            viewport=browser.new_page(viewport=dict(width=width,height=820),has_touch=width==390,service_workers='block')
            viewport.route('**/*',lambda route:route.continue_() if route.request.url.startswith(origin+'/') else route.abort())
            if engine=='fallback':
                viewport.add_init_script("Object.defineProperty(document,'startViewTransition',{value:undefined});")
            errors=[]
            viewport.on('pageerror',lambda error:errors.append(str(error)))
            viewport.goto(origin+'/?workspace=sample')
            verify_page_transitions(viewport,engine,snapshots)
            if engine=='native':
                verify_appearance(viewport,snapshots)
                print(f'{width}px: Day and Night Waterfall pattern, legend, contrast and independent map palette passed')
            assert not errors,errors
            viewport.close()
        page=browser.new_page(viewport=dict(width=1440,height=900),service_workers='block',
                              permissions=['clipboard-read','clipboard-write'])
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/*',lambda route:route.continue_() if route.request.url.startswith(origin+'/') else route.abort())
        page.add_init_script("""window.workieMotion=[];
          const animate=Element.prototype.animate;
          Element.prototype.animate=function(...args){
            const animation=animate.apply(this,args);
            const flip=this.closest('[data-flip-mode]');
            queueMicrotask(()=>window.workieMotion.push({role:flip?.dataset.flipMode??animation.id}));
            return animation;
          };""")
        page.set_default_timeout(5000)
        page.goto(origin+'/?workspace=sample')
        verify(page)
        assert not errors,errors
        browser.close()
        server.shutdown()
