import test from 'node:test';
import assert from 'node:assert/strict';
import {places,routePoints} from '../nextgen/p4-map/model.js';
import {mappedStages,persistedItinerary} from '../nextgen/itinerary.mjs';
import {itineraryLocations,resolveLocation,locationKey} from '../nextgen/locations.mjs';

test('resolve only an unambiguous matching place and country',async()=>{
  assert.equal(locationKey('Vienna','奧地利'),locationKey('Vienna','AT'));
  const {lon,lat}=places.vie;
  const result=await resolveLocation('Vienna','Austria',{fetcher:async()=>({
    ok:true,json:async()=>({features:[{geometry:{type:'Point',coordinates:[lon,lat]},
      properties:{osm_key:'place',osm_value:'city',name:'Vienna',countrycode:'AT',country:'Austria'}}]})
  })});
  assert.equal(result.selected?.lon,lon);
  assert.equal(result.selected.lat,lat);
});
test('missing endpoint preserves the other markers and only supplied paths render',()=>{
  const trip={id:'test',data:{description:'Sample'}};
  const [from,to]=[places.vie,places.brz].map(({lon,lat})=>[lon,lat]);
  const route=[from,to];
  const rows=[{route_geometry:route},{departure_lon:from[0],departure_lat:from[1],arrival_lon:to[0],arrival_lat:to[1]},
    {departure_lon:from[0],departure_lat:from[1],arrival_location:'Unknown stop'}];
  const records=rows.map((data,sequence)=>({entity:'itinerary_stage',id:String(sequence),
    data:{trip_id:trip.id,sequence,mode:'train',...data}}));
  const {stages}=persistedItinerary({records},trip);
  assert.deepEqual(itineraryLocations(stages),[{name:'Unknown stop',country:''}]);
  const mapped=mappedStages(stages);
  assert.equal(mapped.length,3);
  assert.deepEqual(routePoints(mapped[0]),route);
  assert.deepEqual(routePoints(mapped[1]),[]);
  assert.equal(mapped[2].mapPointOnly,true);
});

test('bundled results distinguish countries, aliases, airports and railway stations',async()=>{
  const cases=[
    ['Wien','奧地利','settlement',48.20849,16.37208],
    ['Bratislava Airport (BTS)','Slovakia','airport',48.1702,17.2127],
    ['Gdansk','Poland','settlement',54.35227,18.64912],
    ['Kraków','Poland','settlement',50.06143,19.93658],
    ['Zakopane','Poland','settlement',49.29899,19.94885],
    ['Kraków Airport (krk)','Poland','airport',50.077702,19.7848],
    ['Praha','Czech Republic','settlement',50.08804,14.42076],
    ['Cesky Krumlov','Czechia','settlement',48.81091,14.31521],
    ['Vienna Central Station','Austria','station',48.184923,16.375864],
    ['bts','','airport',48.1702,17.2127],
  ];
  let requests=0;
  for(const [name,country,kind,lat,lon] of cases){
    const {selected}=await resolveLocation(name,country,{fetcher:async()=>{requests++;throw Error('offline');}});
    assert.ok(selected,name);
    assert.deepEqual([selected.kind,selected.lat,selected.lon],[kind,lat,lon],name);
  }
  assert.equal(requests,0);
  const ambiguous=await resolveLocation('Vienna');
  assert.equal(ambiguous.selected,null);
  assert(ambiguous.candidates.some(row=>row.countryCode==='AT'));
  assert(ambiguous.candidates.some(row=>row.countryCode==='US'));
});
