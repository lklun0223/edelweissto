import {isUtcInstant,utcInstantFormat} from './wtp.mjs';
import {itineraryLocationCountry,locationResult} from './locations.mjs';
import {places,knownMapPlace} from './p4-map/model.js';
export function validateItinerary(records,reject=(message)=>{throw Error(message)}){
  const rows=records.filter(row=>row.entity==='itinerary_stage');
  const active=new Map();
  for(const row of rows){
    const d=row.data,fail=(text,field)=>reject(text,field,row.id);
    for(const prefix of ['departure','arrival']){
      const instant=d[prefix+'_at'],zone=d[prefix+'_zone'];
      if(instant!=null){
        if(!isUtcInstant(instant))fail('Use a valid UTC instant in '+utcInstantFormat+' format.',prefix+'_at');
        if(!d[prefix+'_location']||!zone)fail('An exact time needs its location and IANA time zone.',prefix+'_at');
        const local=localInput(instant,zone);
        if(!local)fail('Use a valid IANA time zone, for example Asia/Hong_Kong.',prefix+'_zone');
        if(d[prefix+'_date']&&local.slice(0,10)!==d[prefix+'_date'])
          fail('Use the local YYYY-MM-DD date that matches the instant and time zone.',prefix+'_date');
      }
      if((d[prefix+'_lat']==null)!==(d[prefix+'_lon']==null))fail('Enter both latitude and longitude or leave both unknown.',prefix+'_lat');
    }
    if(d.departure_date&&d.arrival_date&&d.arrival_date<d.departure_date&&
      (d.departure_zone&&d.departure_zone===d.arrival_zone||d.mode==='stay'&&d.departure_location===d.arrival_location))fail('Arrival date must follow departure in this location.','arrival_date');
    if(d.departure_at&&d.arrival_at){
      const minutes=(Date.parse(d.arrival_at)-Date.parse(d.departure_at))/60000;
      if(minutes<0)fail('Arrival must follow departure in the actual time zones.','arrival_at');
      if(d.duration_minutes!=null&&Math.abs(minutes-d.duration_minutes)>1)fail('Duration conflicts with the saved departure and arrival.','duration_minutes');
    }
    const budget=records.find(item=>item.id===d.budget_item_id);
    if(budget&&budget.data.trip_id!==d.trip_id)fail('Link a cost belonging to this Trip.','budget_item_id');
    if(d.booking_status==='CANCELLED')continue;
    const stages=active.get(d.trip_id)??[];stages.push(row);active.set(d.trip_id,stages);
  }
  for(const stages of active.values()){
    stages.sort((a,b)=>a.data.sequence-b.data.sequence);
    let lastArrival=null,lastId=null;
    for(let i=0;i<stages.length;i++){
      const before=stages[i-1],after=stages[i];
      if(before?.data.sequence===after.data.sequence)reject('Two active stages have the same order.','sequence',after.id,before.id);
      if(lastArrival!==null&&after.data.departure_at&&lastArrival>Date.parse(after.data.departure_at))
        reject('This stage overlaps a previous saved stage.','departure_at',after.id,lastId);
      if(after.data.arrival_at&&(lastArrival===null||Date.parse(after.data.arrival_at)>lastArrival)){
        lastArrival=Date.parse(after.data.arrival_at);lastId=after.id;
      }
    }
  }
}
export function persistedItinerary(ledger,trip){
  const rows=ledger.records.filter(row=>row.entity==='itinerary_stage'&&row.data.trip_id===trip.id)
    .sort((a,b)=>a.data.sequence-b.data.sequence||a.id.localeCompare(b.id));
  if(!rows.length)return null;
  const stages=rows.map(row=>{
    const d=row.data;
    const location=prefix=>{
      const geometry=prefix==='departure'?d.route_geometry?.[0]:d.route_geometry?.at(-1);
      const resolved=locationResult(d[prefix+'_location'],itineraryLocationCountry(d,prefix))?.selected;
      const imported=[d[prefix+'_lon'],d[prefix+'_lat']];
      const existing=imported.every(Number.isFinite)?imported:geometry;
      const [lon,lat]=existing??[resolved?.lon??null,resolved?.lat??null];
      const place={name:d[prefix+'_location']||'Location pending',
        mapLabel:existing?undefined:resolved?.codes?.find(code=>code.length===3)??resolved?.name,
        zone:d[prefix+'_zone']||'UTC',lat,lon};
      const knownKey=Object.keys(places).find(key=>['name','mapLabel','zone','lat','lon'].every(field=>places[key][field]===place[field]));
      const key=knownKey??'persisted:'+JSON.stringify([place.name,place.mapLabel,place.zone,place.lat,place.lon]);
      if(!knownKey)places[key]=place;return key;
    };
    const from=location('departure'),to=location('arrival');
    const start=isUtcInstant(d.departure_at)?Date.parse(d.departure_at):null,end=isUtcInstant(d.arrival_at)?Date.parse(d.arrival_at):null;
    const minutes=start!==null&&end!==null?(end-start)/60000:d.duration_minutes??null;
    return {id:row.id.startsWith('sample-itinerary:')?row.id.split(':').at(-1):row.id,recordId:row.id,revision:row.revision,
      data:d,persisted:true,mode:d.mode,from,to,minutes,sampleStart:start,explicitEnd:end,
      status:({UNVERIFIED:'Unverified',PLANNED:'Planned',CONFIRMED:'Booked',CANCELLED:'Cancelled',COMPLETED:'Completed'})[d.booking_status]??'Unverified',
      cancelled:d.booking_status==='CANCELLED',timeState:({UNKNOWN:'Unknown',ESTIMATE:'Estimated',CONFIRMED:'Confirmed'})[d.timing]??'Unknown',
      note:d.note??'',geometry:d.route_geometry,planningStatus:d.planning_status??'PROPOSED'};
  });
  return {name:trip.data.description,start:null,stages};
}
export function stageHasMap(stage){
  if(stage.cancelled)return false;
  const ends=[stage.from,stage.to];
  return stage.mode==='stay'?ends.some(knownMapPlace):ends.every(knownMapPlace);
}
export function localInput(instant,zone){
  if(!isUtcInstant(instant)||typeof zone!=='string'||!zone)return '';
  try{
    const format=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',
      hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    const p=Object.fromEntries(format.formatToParts(new Date(instant)).map(part=>[part.type,part.value]));
    return p.year.padStart(4,'0')+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute;
  }catch(error){
    if(error instanceof RangeError)return '';
    throw error;
  }
}
export function instantFromLocal(local,zone){
  if(!local)return null;
  if(!zone)throw Error('Choose a time zone for this local time.');
  const naive=Date.parse(local+'Z');
  if(!Number.isFinite(naive))throw Error('Enter a valid local date and time.');
  const offsets=new Set();
  for(const delta of [-172800000,0,172800000]){
    const probe=naive+delta;
    const localProbe=localInput(new Date(probe).toISOString(),zone);
    if(!localProbe)throw Error('Choose a valid IANA time zone.');
    offsets.add(Date.parse(localProbe+'Z')-probe);
  }
  const matches=[...offsets].map(offset=>naive-offset).filter(value=>localInput(new Date(value).toISOString(),zone)===local);
  if(matches.length!==1)throw Error(matches.length?'This local time occurs twice. Confirm its UTC offset before saving through AI Import.':'This local time does not exist in the selected time zone.');
  return new Date(matches[0]).toISOString();
}

// A known endpoint remains useful without pretending the missing endpoint exists.
export function mappedStages(stages){
 return stages.filter(row=>!row.cancelled).flatMap(row=>{
  if([row.from,row.to].every(knownMapPlace))return [row];
  const known=[row.from,row.to].find(knownMapPlace);
  if(!known)return [];
  return [{...row,from:known,to:known,mode:'stay',geometry:null,mapPointOnly:row.mode!=='stay'}];
 });
}
