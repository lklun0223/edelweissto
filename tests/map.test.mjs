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
