import {knownMapPlace} from './p4-map/model.js';
import cities from './p4-map/assets/geonames-cities.mjs';
import airports from './p4-map/assets/ourairports-hubs.mjs';
import stations from './p4-map/assets/trainline-hubs.mjs';

// Only public place labels and country hints are sent to Photon.
export const GEOCODER='https://photon.komoot.io/api/';
const storageKey='workie.verified-locations.v1', matcherVersion=5, flights=new Map();
const source='Photon / OpenStreetMap';
const localSources={settlement:'GeoNames',airport:'OurAirports',station:'Trainline EU'};
const trustedSources=new Set([source,...Object.values(localSources)]);
const retryCooldown=30000;
const normalize=value=>String(value??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase()
 .replace(/[łøđß]/g,glyph=>({ł:'l',ø:'o',đ:'d',ß:'ss'})[glyph])
 .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const keyFor=(name,country)=>JSON.stringify([normalize(name),normalize(country)]);
const regionNames=new Intl.DisplayNames(['en'],{type:'region',fallback:'none'});
const countryCodes=new Map([['czech republic','CZ'],['slovak republic','SK'],['uk','GB'],['usa','US']]);
for(const first of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')for(const second of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'){
 const code=first+second,name=regionNames.of(code);
 if(!name||new Intl.Locale('und-'+code).region!==code)continue;
 countryCodes.set(normalize(name),code);
 countryCodes.set(normalize(code),code);
}
for(const language of ['zh-Hant-HK','zh-Hant']){
 const names=new Intl.DisplayNames([language],{type:'region',fallback:'none'});
 for(const code of new Set(countryCodes.values())){
  const label=names.of(code);
  if(label)countryCodes.set(normalize(label),code);
 }
}
const countryCode=country=>countryCodes.get(normalize(country))??null;
const airportWords=/\b(airport|aerodrome|flughafen|letiste|lotnisko|repuloter|aeroport|aeropuerto)\b/;
const airportCodes=new Set(airports.flatMap(row=>row.slice(4,6)));
const stationWords=/\b(station|bahnhof|hauptbahnhof|hbf|nadrazi|palyaudvar|dworzec|gare|stazione)\b/;
// Official airport codes and names identify the same public OpenStreetMap airport
// even when Photon does not expose the IATA tag on the aerodrome.
const airportIdentities=[
 {code:'BTS',region:'SK',query:'Bratislava Airport',label:'Bratislava Airport',aliases:['bratislava airport','m r stefanik international airport','m r stefanik airport'],osm:'W:375663981'},
 {code:'KRK',region:'PL',query:'Kraków Airport',label:'Kraków Airport',aliases:['krakow airport','krakow balice airport','john paul ii international airport krakow balice'],osm:'W:93759497'},
];
const airportSuffix=/\s+(?:terminal|terminál)\s+[\p{L}\p{N}]+(?:\s.*)?$/iu;
function describe(name,country){
 const parts=String(name??'').trim().split(',').map(part=>part.trim());
 const embedded=parts.length>1&&countryCode(parts.at(-1))?parts.pop():'';
 const title=parts.join(', ');
 const region=countryCode(country||embedded);
 const conflict=Boolean(country&&embedded&&countryCode(embedded)!==countryCode(country));
 const words=normalize(title);
 const airportNamed=airportWords.test(words);
 const station=stationWords.test(words)||/\b(railway|train)\b/.test(words);
 const bareCode=title.toUpperCase();
 const code=station?null:(/^[A-Z]{3,4}$/.test(title)||airportCodes.has(bareCode)?bareCode:
   title.match(/\(([a-z]{3,4})\)/i)?.[1].toUpperCase()??
   (airportNamed?title.match(/\b([A-Z]{3,4})$/)?.[1]:null));
 const kind=station?'station':airportNamed||code?(/\bterminal\b/.test(words)?'terminal':'airport'):'place';
 const airport=kind==='airport'&&!conflict?airportIdentities.find(identity=>{
  if(region&&identity.region!==region||country&&!region)return false;
  const byName=identity.aliases.includes(normalize(title.replace(/\([A-Z]{3,4}\)|\b[A-Z]{3,4}$/, '')));
  return code?identity.code===code&&(!airportNamed||byName):byName;
 }):null;
 return {title,country:country||embedded,region,conflict,kind,code,airport};
}
const requestKey=spec=>keyFor(spec.title,spec.conflict?spec.country+' / conflicting country':spec.region??spec.country);
export const locationKey=(name,country='')=>requestKey(describe(name,country));

let cache={};
try{cache=JSON.parse(globalThis.localStorage?.getItem(storageKey)||'{}');}catch{}
if(!cache||typeof cache!=='object'||Array.isArray(cache))cache={};
const valid=p=>p&&Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lon)&&Math.abs(p.lon)<=180&&trustedSources.has(p.source);
export function locationResult(name,country=''){
 if(!name?.trim())return null;
 const spec=describe(name,country),key=requestKey(spec);
 const entries=[cache[key],cache[keyFor(name,country)],!spec.conflict&&cache[keyFor(spec.title,spec.region?regionNames.of(spec.region):spec.country)]];
 const confirmed=entries.find(entry=>valid(entry?.selected));
 if(confirmed)return {...confirmed,candidates:(Array.isArray(confirmed.candidates)?confirmed.candidates:[]).filter(valid)};
 const local=localMatches(spec);
 if(local.length){
  const alternatives=entries.find(entry=>entry?.manualSearch)?.candidates??[];
  return {selected:local.length===1?local[0]:null,candidates:distinct([...alternatives,...local]).slice(0,6),matcherVersion};
 }
 const row=entries.find(Boolean);
 return row&&typeof row==='object'?{...row,selected:null,
   candidates:Array.isArray(row.candidates)?row.candidates.filter(valid):[]}:null;
}
function store(key,row){
 cache[key]=row;
 try{globalThis.localStorage?.setItem(storageKey,JSON.stringify(cache));}catch{}
}
export function chooseLocation(name,country,result){
 if(!valid(result))throw Error('Choose a verified place.');
 const prior=locationResult(name,country);
 const candidates=distinct([result,...prior?.candidates??[]]);
 store(locationKey(name,country),{selected:result,candidates,checked:Date.now(),matcherVersion});
}

function placeKind(p){
 if(p.osm_key==='aeroway'&&p.osm_value==='terminal')return 'terminal';
 if(p.osm_key==='aeroway'&&p.osm_value==='aerodrome'||p.type==='airport')return 'airport';
 if(p.osm_key==='railway'&&['station','halt'].includes(p.osm_value)&&p.extra?.station!=='subway')return 'station';
 if(['city','town','village','hamlet','municipality'].includes(p.type)||
    p.osm_key==='place'&&['city','town','village','hamlet','municipality'].includes(p.osm_value))return 'settlement';
 return 'other';
}
const codePattern=/^[A-Z]{3,4}$/;
export function candidatesFromGeoJSON(payload){
 const features=Array.isArray(payload?.features)?payload.features:[];
 return features.filter(f=>f?.geometry?.type==='Point'&&Array.isArray(f.geometry.coordinates)).map(f=>{
  const p=f.properties??{},[lon,lat]=f.geometry.coordinates;
  const name=p.name??p.city??'';
  const kind=placeKind(p),city=p.city??'',state=p.state??p.county??'',country=p.country??'';
  const settlement=p.osm_key==='place'?p.osm_value:null;
  const codes=[p.iata,p.icao,p.extra?.iata,p.extra?.icao,...String(name).matchAll(/\(([A-Z]{3,4})\)/g)].map(value=>Array.isArray(value)?value[1]:value)
    .filter(value=>typeof value==='string'&&codePattern.test(value));
  const aliases=Object.entries(p.extra??{}).filter(([key,value])=>key.startsWith('name:')&&typeof value==='string').map(([,value])=>value);
  return {lat,lon,name,country,countryCode:String(p.countrycode??'').toUpperCase(),city,state,kind,settlement,codes,aliases,
   label:[...new Set([name,city,state,country].filter(Boolean))].join(', '),
   providerId:p.osm_type&&p.osm_id!=null?p.osm_type+':'+p.osm_id:null,source};
 }).filter(p=>valid(p)&&p.name);
}
const inCountry=(row,spec)=>!spec.country||Boolean(spec.region&&(row.countryCode||countryCode(row.country))===spec.region||
 normalize(row.country)===normalize(spec.country)||normalize(row.countryCode)===normalize(spec.country));
const nearby=(a,b,threshold)=>Math.abs(a.lat-b.lat)<=threshold&&Math.abs(a.lon-b.lon)<=threshold;
const namesFor=row=>[row.name,...(row.aliases??[])];
const distinct=rows=>rows.filter((row,index)=>rows.findIndex(other=>
 (row.providerId&&row.providerId===other.providerId)||
 row.kind===other.kind&&normalize(row.name)===normalize(other.name)&&nearby(row,other,.002)
)===index);
const airportName=name=>normalize(String(name).replace(airportSuffix,'').replace(/\([A-Z]{3,4}\)/gi,''))
 .split(' ').filter(word=>word&&!/^(airport|aerodrome|flughafen|letiste|lotnisko|repuloter|aeroport|aeropuerto|intl|international|nemzetkozi)$/.test(word))
 .sort().join(' ');
const stationName=name=>normalize(name).replace(/\b(?:central (?:railway |train )?station|hauptbahnhof|hbf|hlavni nadrazi)\b/g,' central ')
 .replace(/\b(?:railway station|train station|rail station|station|bahnhof|nadrazi)\b/g,' ')
 .replace(/\s+/g,' ').trim();
function credibleMatches(spec,rows){
 const options=rows.filter(row=>inCountry(row,spec));
 const exact=row=>namesFor(row).some(name=>normalize(name)===normalize(spec.title));
 if(spec.kind==='airport'||spec.kind==='terminal'){
  if(spec.airport){
   return distinct(options.filter(row=>row.kind==='airport'&&row.countryCode===spec.airport.region&&
    (row.codes.includes(spec.airport.code)||row.providerId===spec.airport.osm||spec.airport.aliases.includes(normalize(row.name)))))
    .map(row=>({...row,name:spec.airport.label,codes:[...new Set([...row.codes,spec.airport.code])]}));
  }
  const requested=airportName(spec.title.replace(new RegExp('\\b'+(spec.code??'__none__')+'$'),''));
  return distinct(options.filter(row=>{
   if(row.kind!==spec.kind)return false;
   const named=Boolean(requested&&namesFor(row).some(name=>airportName(name)===requested));
   const cityMatch=Boolean(requested&&normalize(row.city)===requested);
   if(spec.kind==='terminal')return exact(row);
   if(!spec.code)return exact(row)||named||cityMatch;
   if(row.codes.length)return row.codes.includes(spec.code)&&(!requested||named||cityMatch);
   // Some Photon responses expose the code only on a terminal. Require a
   // nearby terminal that names the same airport, not a matching city alone.
   return (!requested||named||cityMatch)&&options.some(terminal=>terminal.kind==='terminal'&&
     terminal.codes.includes(spec.code)&&nearby(row,terminal,.04)&&airportName(row.name)===airportName(terminal.name));
  }));
 }
 if(spec.kind==='station')return distinct(options.filter(row=>row.kind==='station'&&
   (exact(row)||namesFor(row).some(name=>stationName(name)===stationName(spec.title)))));
 const settlements=options.filter(row=>row.kind==='settlement'&&exact(row));
 return distinct(settlements.length?settlements:options.filter(exact));
}
function nearbyCandidates(spec,rows,manual){
 const wanted=normalize(spec.title);
 const related=name=>normalize(name)===wanted||normalize(name).startsWith(wanted+' ');
 return distinct(rows.filter(row=>inCountry(row,spec)&&(spec.kind==='place'?
   (manual||row.kind==='settlement')&&namesFor(row).some(related):
   row.kind===spec.kind&&(manual||namesFor(row).some(related))))).slice(0,6);
}

let gazetteer;
function localMatches(spec){
 if(spec.conflict||!spec.title||spec.country&&!spec.region)return [];
 if(!gazetteer){
  gazetteer=new Map();
  const index=(kind,name,countryCode,lat,lon,providerId,aliases,codes=[],area='')=>{
   const country=regionNames.of(countryCode)??countryCode;
   const result={kind,name,lat,lon,providerId,countryCode,country,codes,aliases,source:localSources[kind],
    label:[name,area,country].filter(Boolean).join(', ')};
   const keys=namesFor(result).flatMap(label=>[normalize(label),
    ...(kind==='airport'?[airportName(label)]:kind==='station'?[stationName(label)]:[])]);
   for(const key of new Set([...keys,...codes.map(normalize)].filter(Boolean))){
    if(!gazetteer.has(key))gazetteer.set(key,[]);
    gazetteer.get(key).push(result);
   }
  };
  for(const [name,region,lat,lon,area,...aliases] of cities)
   index('settlement',name,region,lat,lon,'geonames:'+region+':'+lat+':'+lon,aliases,[],region==='US'?area:'');
  for(const [name,region,lat,lon,iata,icao,city,...aliases] of airports)
   index('airport',name,region,lat,lon,'ourairports:'+icao,
    [...aliases,...(city?[city+' Airport']:[])],[iata,icao]);
  for(const [name,region,lat,lon,id,...aliases] of stations)
   index('station',name,region,lat,lon,'trainline:'+id,aliases);
 }
 const exact=gazetteer.get(normalize(spec.title))??[];
 const scope=rows=>distinct(rows.filter(row=>inCountry(row,spec)));
 if(spec.kind==='airport'){
  if(spec.code&&normalize(spec.title)===normalize(spec.code)&&exact.some(row=>row.kind==='settlement'))
   return scope(exact);
  const title=airportName(spec.title.replace(new RegExp('\\b'+(spec.code??'__none__')+'$','i'),''));
  const rows=spec.code?gazetteer.get(normalize(spec.code))??[]:[...exact,...gazetteer.get(title)??[]];
  return scope(rows.filter(row=>row.kind==='airport'&&(!spec.code||row.codes.includes(spec.code)&&
    (!title||namesFor(row).some(name=>airportName(name)===title)))));
 }
 if(spec.kind==='terminal')return [];
 if(spec.kind==='station')return scope([...exact,...gazetteer.get(stationName(spec.title))??[]].filter(row=>row.kind==='station'));
 return scope(exact.filter(row=>row.kind!=='airport'));
}

let queue=Promise.resolve(),lastRequest=0;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function lookup(spec,fetcher,{tag,lang='en'}={}){
 const params=new URLSearchParams({q:spec.region?spec.title:[spec.title,spec.country].filter(Boolean).join(', '),limit:'6',lang});
 if(spec.region)params.set('countrycode',spec.region);
 if(tag)params.set('osm_tag',tag);
 let backoff=0;
 for(let attempt=0;attempt<3;attempt++){
  if(globalThis.navigator?.onLine===false)throw Error('Offline');
  const wait=Math.max(backoff,lastRequest+1050-Date.now());
  if(wait>0)await pause(wait);
  if(globalThis.navigator?.onLine===false)throw Error('Offline');
  lastRequest=Date.now();
  let response;
  try{
   response=await fetcher(GEOCODER+'?'+params,{credentials:'omit',signal:AbortSignal.timeout(8000)});
   if(response.ok){
    const payload=await response.json();
    if(!Array.isArray(payload?.features))throw Error('Invalid location response');
    return candidatesFromGeoJSON(payload);
   }
  }catch(error){if(attempt===2)throw error;}
  if(response&&!response.ok&&response.status!==408&&response.status!==429&&response.status<500)
   throw Error('Location search rejected');
  if(attempt===2)throw Error('Location search unavailable');
  const retryAfter=Number(response?.headers?.get('Retry-After'))*1000||0;
  backoff=Math.max(1100*2**attempt,Math.min(retryAfter,10000));
 }
}
export function needsLocationLookup({name,country}){
 if(!name?.trim()||globalThis.navigator?.onLine===false)return false;
 const result=locationResult(name,country);
 return !result?.selected&&(result?.matcherVersion!==matcherVersion||
    result.failed&&Date.now()>=(result.retryAt??0));
}

export function resumeLocationLookups(){
 for(const entry of Object.values(cache))if(entry?.failed)entry.retryAt=0;
}

const zoneCountries={ 'Europe/Vienna':'AT','Europe/Bratislava':'SK','Europe/Warsaw':'PL','Europe/Prague':'CZ' };
export function itineraryLocationCountry(data,prefix){
 const country=data[prefix+'_country'];
 if(country)return country;
 const name=data[prefix+'_location'];
 if(describe(name,'').country)return '';
 // Preserve older choices saved before an itinerary inferred a country from its time zone.
 if(valid(cache[locationKey(name)]?.selected)||valid(cache[keyFor(name,'')]?.selected))return '';
 return zoneCountries[data[prefix+'_zone']]||'';
}

export function resolveLocation(name,country='',{retry=false,query=null,fetcher=globalThis.fetch}={}){
 if(!name?.trim())return Promise.resolve(null);
 const key=locationKey(name,country),prior=locationResult(name,country);
 if(!retry&&!needsLocationLookup({name,country}))return Promise.resolve(prior);
 if(flights.has(key))return flights.get(key);
 const task=queue.catch(()=>{}).then(async()=>{
  const spec=query?describe(query,''):describe(name,country);
  if(query&&!spec.country){const original=describe(name,country);spec.country=original.country;spec.region=original.region;}
  const local=localMatches(spec);
  if(local.length){
   const selected=locationResult(name,country)?.selected??(!retry&&local.length===1?local[0]:null);
   const result={selected,candidates:distinct([...(selected?[selected]:[]),...local]).slice(0,6),matcherVersion,manualSearch:retry};
   store(key,result);return result;
  }
  const localLanguage=spec.region?new Intl.Locale('und-'+spec.region).maximize().language:'en';
  const tag=spec.kind==='airport'?'aeroway:aerodrome':spec.kind==='station'?'railway:station':spec.kind==='terminal'?'aeroway:terminal':null;
  try{
   const search=spec.airport?{...spec,title:spec.airport.query,region:spec.airport.region}:spec;
   let rows=spec.conflict&&!retry?[]:await lookup(search,fetcher,{tag});
   let matches=credibleMatches(spec,rows);
   if(!matches.length&&!spec.conflict&&spec.kind==='airport'&&spec.code&&!spec.airport){
    const evidence=await lookup({...spec,title:spec.code},fetcher,{tag:'aeroway:terminal'});
    rows=[...rows,...evidence];
    matches=credibleMatches(spec,rows);
   }else if(!matches.length&&!spec.conflict&&localLanguage!=='en'){
    rows=[...rows,...await lookup(search,fetcher,{tag,lang:localLanguage})];
    matches=credibleMatches(spec,rows);
   }
   const selected=locationResult(name,country)?.selected??(!retry&&matches.length===1?matches[0]:null);
   const candidates=matches.length?matches.slice(0,6):nearbyCandidates(spec,rows,retry);
   const result={selected,candidates,checked:Date.now(),matcherVersion,manualSearch:retry};
   store(key,result);return result;
  }catch{
   const latest=locationResult(name,country);
   const result={selected:latest?.selected??null,candidates:latest?.candidates??[],checked:Date.now(),matcherVersion,failed:true,retryAt:Date.now()+retryCooldown};
   store(key,result);return result;
  }
 }).finally(()=>flights.delete(key));
 queue=task;flights.set(key,task);return task;
}
export function itineraryLocations(stages){
 const found=new Map();
 for(const row of stages??[]){
  if(row.cancelled)continue;
  const stayKnown=row.mode==='stay'&&[row.from,row.to].some(knownMapPlace);
  for(const prefix of ['departure','arrival']){
   if(stayKnown&&!knownMapPlace(prefix==='departure'?row.from:row.to))continue;
   const d=row.data,name=d[prefix+'_location'],country=itineraryLocationCountry(d,prefix);
   if(!name||Number.isFinite(d[prefix+'_lat'])&&Number.isFinite(d[prefix+'_lon'])||d.route_geometry?.length)continue;
   found.set(locationKey(name,country),{name,country});
  }
 }
 return [...found.values()];
}
