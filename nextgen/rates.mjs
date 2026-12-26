import {cachedReference} from './reference-cache.mjs';
import {activeBudget,financialModel,paymentValue,quote,today} from './ledger.mjs';

export const RATE_URL='https://api.frankfurter.dev/v2/rates?base=EUR&quotes=HKD&providers=ecb';
const source='European Central Bank via Frankfurter';
const dateCode=/^\d{4}-\d{2}-\d{2}$/;
const isoDay=value=>new Date(value).toISOString().slice(0,10);
const validDay=value=>typeof value==='string'&&dateCode.test(value)&&Number.isFinite(Date.parse(value))&&isoDay(value)===value;
const code=value=>typeof value==='string'&&/^[A-Z]{3}$/.test(value)&&value!=='HKD';
const validObservation=(row,currency,from,to)=>row?.base===currency&&row.quote==='HKD'&&validDay(row.date)&&
  row.date>=from&&row.date<=to&&Number.isFinite(row.rate)&&row.rate>=0.00000001&&row.rate<=1e9;

async function requestRateHistory(currency,days,{end=today(),fetcher=fetch,signal}={}) {
  if(!code(currency)||![7,30,90].includes(days)||!validDay(end))throw Error('Select a valid currency and range.');
  const from=isoDay(Date.parse(end)-(days-1)*86400000);
  const params=new URLSearchParams({base:currency,quotes:'HKD',from,to:end});
  if(currency==='EUR')params.set('providers','ecb');
  const response=await fetcher('https://api.frankfurter.dev/v2/rates?'+params,{credentials:'omit',cache:'no-store',signal});
  if(!response.ok)throw Error('The provider returned HTTP '+response.status+'.');
  const payload=await response.json();
  if(!Array.isArray(payload))throw Error('The provider returned an unexpected history response.');
  const points=new Map();
  for(const row of payload)if(validObservation(row,currency,from,end))
    points.set(row.date,{date:row.date,rate:row.rate});
  if(payload.length&&!points.size)throw Error('The provider returned no valid observations.');
  return {currency,from,to:end,source:currency==='EUR'?source:'Frankfurter public reference',
    points:[...points.values()].sort((a,b)=>a.date.localeCompare(b.date))};
}

// Share a public chart request across replacement views. Consumer cancellation
// stops presentation; the shared network request has its own bounded timeout.
const historyFlights=new WeakMap();
export async function fetchRateHistory(currency,days,{end=today(),fetcher=fetch,signal}={}){
  if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
  let flights=historyFlights.get(fetcher);if(!flights)historyFlights.set(fetcher,flights=new Map());
  const key=currency+':'+days+':'+end;
  let task=flights.get(key);
  if(!task){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9500);
    task=requestRateHistory(currency,days,{end,fetcher,signal:controller.signal}).finally(()=>{clearTimeout(timer);flights.delete(key);});
    flights.set(key,task);
  }
  if(!signal)return task;
  return new Promise((resolve,reject)=>{
    const abort=()=>reject(new DOMException('Cancelled','AbortError'));
    signal.addEventListener('abort',abort,{once:true});
    task.then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
  });
}

export function convertReference(input,rate,reverse=false) {
  if(typeof input!=='string'||!/^\d+(?:\.\d+)?$/.test(input.trim())||
    !Number.isFinite(rate)||rate<=0)return null;
  const value=Number(input);
  const converted=reverse?value/rate:value*rate;
  return Number.isFinite(converted)&&converted<=Number.MAX_SAFE_INTEGER/100?converted:null;
}

export async function fetchDatedRate(currency,requested,{fetcher=fetch,signal}={}) {
  if(!/^[A-Z]{3}$/.test(currency)||currency==='HKD'||!dateCode.test(requested)||
    !Number.isFinite(Date.parse(requested))||isoDay(requested)!==requested)throw Error('Select a valid currency and date.');
  const earliest=isoDay(Date.parse(requested)-7*86400000);
  const params=new URLSearchParams({base:currency,quotes:'HKD',from:earliest,to:requested});
  if(currency==='EUR')params.set('providers','ecb');
  const response=await fetcher('https://api.frankfurter.dev/v2/rates?'+params,{credentials:'omit',cache:'no-store',signal});
  if(!response.ok)throw Error('The provider returned HTTP '+response.status+'.');
  const result=await response.json();
  const row=Array.isArray(result)?result.filter(item=>item?.base===currency&&item.quote==='HKD'&&dateCode.test(item.date)&&
    Number.isFinite(Date.parse(item.date))&&isoDay(item.date)===item.date&&item.date>=earliest&&item.date<=requested&&
    Number.isFinite(item.rate)&&item.rate>=0.00000001&&item.rate<=1e9)
    .sort((a,b)=>b.date.localeCompare(a.date))[0]:null;
  if(!row)throw Error('No valid published reference within seven days of '+requested+'.');
  return {description:currency+'/HKD reference',currency,rate:row.rate,date:row.date,source:'Frankfurter public reference',retrieved:true};
}

export function rateRequirements(ledger,asOf=today()) {
  const requests=new Map();
  const add=(currency,date,record,planning=false)=>{
    if(!code(currency)||!validDay(date)||date>asOf)return;
    const key=currency+' '+date+(planning?' planning':'');
    if(!requests.has(key))requests.set(key,{currency,date,planning,records:[],
      rate:planning?displayQuote(ledger,currency,date):quote(ledger,currency,date)});
    if(!requests.get(key).records.some(row=>row.id===record.id))requests.get(key).records.push(record);
  };
  const obligations=new Map(financialModel(ledger,asOf,valuationLedger(ledger,asOf)).obligations.map(row=>[row.id,row]));
  for(const row of ledger.records){
    const d=row.data;
    if(d.voided||row.entity==='fx_quote')continue;
    if(['budget_item','trip_budget_item'].includes(row.entity)){
      if(!activeBudget(ledger,row))continue;
      const item=obligations.get(row.id),complete=item?.closed&&item.complete;
      const date=complete?d.completed_on:asOf;
      if(d.amount!=null&&Number(d.amount)!==0)add(d.currency,date,row,!complete);
      if(row.budgetBaseline?.amount!=null&&Number(row.budgetBaseline.amount)!==0)
        add(row.budgetBaseline.currency??d.currency,date,row,!complete);
      continue;
    }
    if(row.entity==='balance'&&d.scope==='FX_HOLDINGS')continue;
    if(row.entity==='fx_projection'&&d.planned_eur>0){
      add('EUR',asOf,row,true);
      continue;
    }
    const amounts=row.entity==='lesson'?[d.income]:row.entity==='housing_option'?[d.amount,d.security_deposit]:[d.amount];
    if(!amounts.some(value=>value!=null&&Number(value)!==0))continue;
    if(row.entity==='lesson'&&d.status!=='CONFIRMED')continue;
    if(row.entity==='grant'){
      const grant=financialModel(ledger,asOf).grants.find(item=>item.id===row.id);
      if(grant?.outstandingNative!==0&&grant)add(d.currency,asOf,row,true);
    }else if(['housing_option','fixed_bill_rule'].includes(row.entity)){
      if(d.status!=='CANCELLED'&&d.active!==false)add(d.currency,asOf,row,true);
    }else if(row.entity==='loan'){
      const events=ledger.records.filter(item=>item.entity==='cash_event'&&!item.data.voided&&item.data.related_id===row.id&&item.data.date<=asOf&&['LOAN_DRAW','LOAN_REPAYMENT'].includes(item.data.kind));
      const values=events.map(item=>paymentValue(ledger,item,d.currency));
      if(values.some(value=>value===null)||values.reduce((total,value,index)=>total+value*(events[index].data.kind==='LOAN_DRAW'?1:-1),0)>0) add(d.currency,asOf,row,true);
    }
    else if(d.settlement_hkd==null)add(d.currency,row.entity==='balance'?asOf:d.date??d.as_of,row,row.entity==='balance');
    // Native account balances, linked payments and refund limits can need a
    // second historical currency even when the HKD settlement is already known.
    for(const id of [d.account_id,d.from_account_id,d.to_account_id,d.budget_item_id,d.related_id]){
      const related=ledger.records.find(item=>item.id===id);if(!related)continue;
      if(related.data.currency!==d.currency)add(related.data.currency,d.date??d.as_of,row);
      const budget=related.entity==='expense'?ledger.records.find(item=>item.id===related.data.budget_item_id):null;
      if(budget?.data.currency!==d.currency)add(budget?.data.currency,d.date??d.as_of,row);
    }
  }
  if(ledger.settings.currency!=='HKD')add(ledger.settings.currency,asOf,{id:'display',data:{description:'Display currency'}},true);
  return [...requests.values()].sort((a,b)=>Number(!!a.rate)-Number(!!b.rate)||b.date.localeCompare(a.date));
}
export function rateIsStale(rate,now=today()) {
  return !rate||Date.parse(now)-Date.parse(rate.date)>4*86400000;
}
export async function fetchReferenceRate({fetcher=fetch,now=today(),signal}={}) {
  const response=await fetcher(RATE_URL,{credentials:'omit',cache:'no-store',signal});
  if(!response.ok)throw Error('The exchange-rate provider returned HTTP '+response.status+'.');
  const result=await response.json();
  const row=Array.isArray(result)?result.find(entry=>entry.base==='EUR'&&entry.quote==='HKD'):null;
  const date=row&&new Date(row.date+'T00:00:00Z');
  if(!row||!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||!Number.isFinite(date.getTime())||
    date.toISOString().slice(0,10)!==row.date||row.date>now||!Number.isFinite(row.rate)||row.rate<=0||row.rate>1e9) {
    throw Error('The provider returned an invalid EUR/HKD reference rate.');
  }
  return {currency:'EUR',rate:row.rate,date:row.date,source,updated_at:new Date().toISOString()};
}
function planningQuote(settings,asOf) {
  const {auto_fx:automatic,manual_eur_rate:manual}=settings;
  if(!automatic?.enabled&&manual?.date<=asOf)return {...manual,currency:'EUR',source:'Manual planning rate'};
  if(automatic?.enabled&&automatic.reference?.date<=asOf)return automatic.reference;
  return null;
}
export function planningOverride(ledger,currency,asOf=today()){
  const explicit=ledger.settings.fx_overrides?.[currency];
  if(explicit?.date<=asOf)return {...explicit,currency,source:'Manual planning override'};
  if(currency==='EUR'&&!ledger.settings.auto_fx?.enabled&&ledger.settings.manual_eur_rate?.date<=asOf)
    return planningQuote(ledger.settings,asOf);
  return null;
}
export function displayQuote(ledger,currency,asOf=today()) {
  if(currency==='HKD')return quote(ledger,currency,asOf);
  const override=planningOverride(ledger,currency,asOf);
  if(override)return override;
  const publicRate=cachedReference(currency,asOf,{historical:false,additional:ledger.reference_rates??[]});
  const legacy=currency==='EUR'?planningQuote(ledger.settings,asOf):null;
  return !legacy||publicRate&&publicRate.date>=legacy.date?publicRate??quote(ledger,currency,asOf):legacy;
}
export function valuationLedger(ledger,asOf=today()) {
  const currencies=new Set(ledger.records.flatMap(row=>[row.data.currency,row.budgetBaseline?.currency]).concat(ledger.settings.currency));
  const estimates=[...currencies].filter(code).map(currency=>displayQuote(ledger,currency,asOf)).filter(Boolean);
  if(!estimates.length)return ledger;
  return {...ledger,records:[...ledger.records,...estimates.map(({currency,rate,source,date:observationDate})=>
    ({entity:'fx_quote',data:{currency,rate,source,date:asOf,observationDate}}))]};
}
