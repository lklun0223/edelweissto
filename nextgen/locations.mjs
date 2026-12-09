// Public place names only. Provider results are a presentation cache, never ledger edits.
export const GEOCODER='https://photon.komoot.io/api/';
const storageKey='workie.verified-locations.v1', flights=new Map();
const normalize=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export const locationKey=(name,country='')=>JSON.stringify([normalize(name),normalize(country)]);
let cache={};try{cache=JSON.parse(globalThis.localStorage?.getItem(storageKey)||'{}');}catch{}
if(!cache||typeof cache!=='object'||Array.isArray(cache))cache={};
const valid=p=>p&&Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lon)&&Math.abs(p.lon)<=180&&p.source==='Photon / OpenStreetMap';
export function locationResult(name,country=''){const row=cache[locationKey(name,country)];return row&&typeof row==='object'?{...row,selected:valid(row.selected)?row.selected:null,candidates:Array.isArray(row.candidates)?row.candidates.filter(valid):[]}:null;}
function store(key,row){cache[key]=row;try{globalThis.localStorage?.setItem(storageKey,JSON.stringify(cache));}catch{}}
export function chooseLocation(name,country,result){if(!valid(result))throw Error('Choose a verified place.');store(locationKey(name,country),{selected:result,candidates:[result],checked:Date.now()});}
export function candidatesFromGeoJSON(payload){
 return (payload?.features??[]).filter(f=>f?.geometry?.type==='Point').map(f=>{
  const p=f.properties??{},[lon,lat]=f.geometry.coordinates??[];
  return {lat,lon,name:p.name??p.city??'',country:p.country??'',countryCode:p.countrycode??'',
   city:p.city??'',state:p.state??'',label:[p.name,p.city,p.state,p.country].filter((v,i,a)=>v&&a.indexOf(v)===i).join(', '),
   providerId:String(p.osm_type??'')+':'+String(p.osm_id??''),source:'Photon / OpenStreetMap'};
 }).filter(valid).filter((p,i,a)=>a.findIndex(q=>q.providerId===p.providerId&&q.lat===p.lat&&q.lon===p.lon)===i);
}
let queue=Promise.resolve(),lastRequest=0;
export function resolveLocation(name,country='',{retry=false,query=null,fetcher=globalThis.fetch}={}){
 if(!name?.trim())return Promise.resolve(null);
 const key=locationKey(name,country),prior=locationResult(name,country);
 if(prior?.selected||!retry&&prior&&Date.now()-prior.checked<600000)return Promise.resolve(prior);
 if(flights.has(key))return flights.get(key);
 const task=queue.catch(()=>{}).then(async()=>{
  const wait=Math.max(0,lastRequest+1050-Date.now());if(wait)await new Promise(r=>setTimeout(r,wait));lastRequest=Date.now();
  try{
   const params=new URLSearchParams({q:query??[name,country].filter(Boolean).join(', '),limit:'6',lang:'en'});
   let payload;
   for(let attempt=0;attempt<2;attempt++){
    try{
     const response=await fetcher(GEOCODER+'?'+params,{credentials:'omit',signal:AbortSignal.timeout(20000)});
     if(!response.ok)throw Error('Location search unavailable');
     payload=await response.json();break;
    }catch(error){if(attempt)throw error;await new Promise(resolve=>setTimeout(resolve,1050));lastRequest=Date.now();}
   }
   const candidates=candidatesFromGeoJSON(payload);
   const exact=candidates.filter(p=>[p.name,[p.city,p.name].filter(Boolean).join(' '),[p.name,p.city].filter(Boolean).join(' ')].some(label=>normalize(label)===normalize(name))&&(!country||[p.country,p.countryCode].some(c=>normalize(c)===normalize(country))));
   // No automatic choice between separate same-name places, even in one country.
   const selected=exact.length&&exact.every(p=>Math.abs(p.lat-exact[0].lat)<.003&&Math.abs(p.lon-exact[0].lon)<.003)?exact[0]:null;
   const row={selected,candidates,checked:Date.now()};store(key,row);return row;
  }catch{const row={selected:null,candidates:prior?.candidates??[],checked:Date.now(),failed:true};store(key,row);return row;}
 }).finally(()=>flights.delete(key));
 queue=task;flights.set(key,task);return task;
}
export function missingLocations(stages){
 const found=new Map();
 for(const row of stages??[]){if(row.cancelled)continue;const d=row.data;
  for(const prefix of ['departure','arrival']){
   const name=d[prefix+'_location'],country=d[prefix+'_country']??'';
   if(!name||d[prefix+'_lat']!=null||d.route_geometry?.length||locationResult(name,country)?.selected)continue;
   found.set(locationKey(name,country),{name,country,stage:row.id});
  }
 }
 return [...found.values()];
}
