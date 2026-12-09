import {rateRequirements,fetchDatedRate} from './rates.mjs';
import {cachedReference,loadReferences,storeReferences,referenceSnapshot} from './reference-cache.mjs';
export const FX_REFRESH_MS=6*60*60*1000;
const cooldown=15*60*1000;
export function createFXService({getLedger,onChange=()=>{},fetcher=globalThis.fetch,online=()=>globalThis.navigator?.onLine!==false,
  clock=()=>Date.now(),storage=globalThis.localStorage,timeout=8000}={}){
  loadReferences(storage);
  const flights=new Map(),attempts=new Map();
  let status='idle';
  const notify=(changed=false)=>onChange({status,changed,unresolved:rateRequirements(getLedger()).filter(row=>!row.rate)});
  async function retrieve(item,{force=false}={}){
    const key=item.currency+' '+(item.planning?'latest':item.date);
    if(flights.has(key))return flights.get(key);
    const cached=cachedReference(item.currency,item.date,{historical:!item.planning});
    const previous=attempts.get(key);
    if(!online())return {status:'offline',item};
    if(!force&&item.planning&&cached&&clock()-Date.parse(cached.updated_at)<FX_REFRESH_MS)return {status:'cached',item};
    if(!force&&!item.planning&&item.rate)return {status:'cached',item};
    if(!force&&previous&&clock()-previous.at<cooldown)return {status:'deferred',item,error:previous.error};
    const task=(async()=>{
      attempts.set(key,{at:clock()});
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
      try{
        // Current planning uses the latest observation no later than today;
        // dated payments use only the preceding seven-day historical window.
        const reference=await fetchDatedRate(item.currency,item.date,{fetcher,signal:controller.signal});
        storeReferences([{...reference,updated_at:new Date(clock()).toISOString()}],storage);
        attempts.set(key,{at:clock()});
        return {status:'retrieved',item,reference};
      }catch(error){attempts.set(key,{at:clock(),error:error.message});return {status:'error',item,error:error.message};}
      finally{clearTimeout(timer);flights.delete(key);}
    })();
    flights.set(key,task);return task;
  }
  async function refresh({ledger=getLedger(),force=false}={}){
    if(!ledger)return [];
    const previousStatus=status,before=JSON.stringify(referenceSnapshot().map(({currency,date,rate,source})=>[currency,date,rate,source]));
    status=online()?'refreshing':'offline';notify();
    if(ledger.reference_rates)storeReferences(ledger.reference_rates,storage);
    const requests=rateRequirements(ledger);
    const results=[];
    // Bound concurrency and never retry on component render.
    for(let i=0;i<requests.length;i+=3)results.push(...await Promise.all(requests.slice(i,i+3).map(item=>retrieve(item,{force}))));
    status=!online()?'offline':results.some(row=>row.status==='error'||row.error)?
      requests.some(item=>cachedReference(item.currency,item.date,{historical:!item.planning}))?'cached':'unavailable':'ready';
    const changed=before!==JSON.stringify(referenceSnapshot().map(({currency,date,rate,source})=>[currency,date,rate,source]))||
      previousStatus!==status&&['offline','cached','unavailable'].includes(status);
    notify(changed);return results;
  }
  function attach(target=globalThis.window,document=globalThis.document){
    let lastActive=clock(),lastReconnect=-Infinity;
    const active=()=>{if(document?.hidden||clock()-lastActive<10*60*1000)return;lastActive=clock();void refresh();};
    target?.addEventListener('online',()=>{const force=clock()-lastReconnect>=30000;if(force)lastReconnect=clock();void refresh({force});});
    target?.addEventListener('focus',active);
    document?.addEventListener('visibilitychange',active);
    target?.addEventListener('storage',event=>{if(event.key==='workie-reference-cache-v2'){loadReferences(storage);notify(true);}});
    // One bounded recovery attempt, then normal focus/online/start triggers own retries.
    setTimeout(()=>{if(['cached','unavailable'].includes(status))void refresh();},cooldown+1000);
    setInterval(()=>void refresh(),FX_REFRESH_MS);
  }
  return {refresh,retrieve,attach,get status(){return status;}};
}
