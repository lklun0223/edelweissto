"""Exercise synthetic name-only itineraries on the actual generated staging bundle."""
import json
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import parse_qs,urlparse
from uuid import uuid4

from playwright.sync_api import expect,sync_playwright

from browser import Handler


def verify(page):
    def button(name):
        return page.get_by_role('button',name=name,exact=True).first

    expect(page.locator('.p4-list')).to_be_visible()
    # Clear coordinates from a copy of the existing sample, and seed old failed
    # cache entries. A saved curved route elsewhere must keep its exact geometry.
    page.evaluate("""async()=>{
        const {readLedger,commitLedger,workspacePreview}=await import('./nextgen/repository.mjs');
        if(workspacePreview()!=='sample')throw Error('Sample only');
        const ledger=await readLedger();
        const poland=ledger.records.filter(row=>row.entity==='itinerary_stage'&&row.data.trip_id==='poland');
        for(const {data} of poland)for(const end of ['departure','arrival']){
            delete data[end+'_lat'];
            delete data[end+'_lon'];
            data[end+'_country']=data[end+'_location']==='Vienna'?'Austria':'Poland';
        }
        const addStage=(tripId,data)=>ledger.records.push({id:crypto.randomUUID(),revision:1,entity:'itinerary_stage',
            data:{trip_id:tripId,sequence:20,description:'Synthetic test stage',mode:'unknown',...data}});
        addStage('poland',{departure_location:'Kraków Airport (KRK)',departure_country:'Poland',
            arrival_location:'Bratislava Airport (BTS)',arrival_country:'Slovakia'});
        const saved=ledger.records.find(row=>row.entity==='itinerary_stage'&&row.data.trip_id==='danube');
        const d=saved.data;
        d.route_geometry=[[d.departure_lon,d.departure_lat],[16.45,48.52],[d.arrival_lon,d.arrival_lat]];
        addStage('danube',{departure_location:'Vienna',arrival_location:'Synthetic online village',arrival_country:'GB'});
        ledger.records.push({id:'manual-stage',entity:'itinerary_stage',revision:1,data:{
            trip_id:'danube',sequence:21,description:'Confirmed fixture',mode:'stay',
            departure_location:'Synthetic confirmed stop',arrival_location:'Synthetic confirmed stop',
            departure_zone:'Europe/Prague',arrival_zone:'Europe/Prague',
        }});
        const cache={};
        for(const [name,country] of [['vienna','at'],['gdansk','pl'],['krakow','pl'],['zakopane','pl'],['synthetic online village','gb']]){
            cache[JSON.stringify([name,country])]={failed:true,selected:null,candidates:[],matcherVersion:4,checked:Date.now()};
        }
        cache[JSON.stringify(['synthetic confirmed stop',''])]={selected:{
            name:'Synthetic confirmed stop',label:'Synthetic confirmed stop',lat:49.48,lon:15.67,source:'Photon / OpenStreetMap',
        }};
        localStorage.setItem('workie.verified-locations.v1',JSON.stringify(cache));
        await commitLedger(ledger.revision,ledger,'Synthetic name-only P5.2 tests');
    }""")
    received=[]
    def photon(route):
        query=parse_qs(urlparse(route.request.url).query).get('q',[''])[0]
        received.append(query)
        # Exhaust the bounded automatic retry pass once, then simulate recovery.
        if len(received)<=3:
            route.fulfill(status=503,headers={'access-control-allow-origin':'*'},body='')
            return
        route.fulfill(status=200,headers={'access-control-allow-origin':'*'},json={'features':[{
            'geometry':{'type':'Point','coordinates':[-1.8,52.44]},'properties':{
                'name':query,'countrycode':'GB','country':'United Kingdom','osm_key':'place','osm_value':'village'
            }}]})
    page.route('https://photon.komoot.io/api/**',photon)
    page.reload()
    expect(page.locator('.p4-list')).to_be_visible()
    page.context.set_offline(True)
    button('Trips').click()
    page.locator('button[data-record=poland]').click()
    markers=page.locator('.p4-map .marker')
    expect(markers).to_have_count(6)
    for name in ['Vienna','Gdańsk','Kraków','Zakopane','KRK','BTS']:
        expect(markers.locator('.marker-label').get_by_text(name,exact=True)).to_have_count(1)
    expect(page.locator('.p4-unresolved-locations')).to_have_count(0)
    expect(page.locator('.p4-map .route-line')).to_have_count(0)
    assert not received
    print('Saved Poland markers, cities and IATA airports resolved offline despite failed legacy cache')

    page.locator('button[data-record=danube]').click()
    verified=page.locator('.p4-map [data-route-kind=verified] .route-line')
    expect(verified).to_have_count(1)
    expect(verified).to_have_css('stroke-dasharray','none')
    expect(page.locator('.p4-unresolved-locations')).to_contain_text('Vienna')
    expect(markers.locator('title').get_by_text('Synthetic confirmed stop',exact=True)).to_have_count(1)
    expect(markers.locator('title').get_by_text('Synthetic online village',exact=True)).to_have_count(0)
    page.context.set_offline(False)
    expect(page.locator('.p4-location-lookup')).to_contain_text('Location search temporarily unavailable',timeout=15000)
    assert len(received)==3,received
    # Reconnecting reinstates automatic lookup before the cooldown expires.
    page.context.set_offline(True)
    page.context.set_offline(False)
    expect(markers.locator('title').get_by_text('Synthetic online village',exact=True)).to_have_count(1)
    expect(page.locator('.p4-unresolved-locations')).to_contain_text('Vienna')
    expect(page.locator('.p4-map .route-line')).to_have_count(1)
    assert len(received)==4,received
    page.reload()
    expect(page.locator('.p4-list')).to_be_visible()
    button('Trips').click()
    page.locator('button[data-record=danube]').click()
    expect(markers.locator('title').get_by_text('Synthetic online village',exact=True)).to_have_count(1)
    assert len(received)==4,received
    assert page.evaluate("""async()=>{
        const {readLedger}=await import('./nextgen/repository.mjs');
        const ledger=await readLedger();
        const saved=ledger.records.find(row=>row.entity==='itinerary_stage'&&row.data.trip_id==='danube');
        return JSON.stringify(saved.data.route_geometry[1])==='[16.45,48.52]'&&
            !Object.hasOwn(ledger.records.find(row=>row.id==='manual-stage').data,'departure_lon');
    }""")
    print('Partial map, manual cache and saved route survived ambiguity, three 503s, reconnect and reload')

    button('AI Import').click()
    button('Paste response').click()
    batch={
        'protocol':'workie-transfer','version':1,'batch_id':str(uuid4()),
        'operations':[
            {'op':'ADD','entity':'trip','local_ref':'czech','data':{'description':'Prague + Český Krumlov','destination':'Czechia'}},
            {'op':'ADD','entity':'itinerary_stage','data':{
                'description':'Synthetic onward trip','trip_id':'$ref:czech','sequence':1,'mode':'train',
                'departure_location':'Praha','departure_country':'Czech Republic',
                'arrival_location':'Cesky Krumlov','arrival_country':'Czechia',
            }},
        ],
    }
    page.locator('.ng-ai-manual > summary').click()
    page.locator('#ng-transfer-input').fill(json.dumps(batch,ensure_ascii=False))
    button('Review changes').click()
    button('Confirm 2 changes').click()
    button('Done').click()
    page.locator('.p4-row').filter(has_text='Prague + Český Krumlov').click()
    expect(markers).to_have_count(2)
    assert set(markers.locator('.marker-label').all_text_contents())=={'Prague','Český Krumlov'}
    expect(page.locator('.p4-unresolved-locations')).to_have_count(0)
    expect(page.locator('.p4-map .route-line')).to_have_count(0)
    assert len(received)==4,received
    print('A new imported Prague + Český Krumlov itinerary resolved immediately without invented geometry')


if __name__=='__main__':
    root=Path(__file__).resolve().parents[1]/'.workie-staging'
    assert (root/'index.html').is_file(), 'Run node staging/build.mjs before this test'
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        origin=f'http://127.0.0.1:{server.server_port}'
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
        page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce')
        page.set_default_timeout(8000)
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(origin+'/')
        verify(page)
        assert not errors,errors
        browser.close()
