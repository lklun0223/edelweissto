import {quote,today} from './ledger.mjs';

export const RATE_URL='https://api.frankfurter.dev/v2/rates?base=EUR&quotes=HKD&providers=ecb';
const source='European Central Bank via Frankfurter';
const dateCode=/^\d{4}-\d{2}-\d{2}$/;
const isoDay=value=>new Date(value).toISOString().slice(0,10);
const validDay=value=>typeof value==='string'&&dateCode.test(value)&&Number.isFinite(Date.parse(value))&&isoDay(value)===value;
const code=value=>typeof value==='string'&&/^[A-Z]{3}$/.test(value)&&value!=='HKD';
const validObservation=(row,currency,from,to)=>row?.base===currency&&row.quote==='HKD'&&validDay(row.date)&&
  row.date>=from&&row.date<=to&&Number.isFinite(row.rate)&&row.rate>=0.00000001&&row.rate<=1e9;

export async function fetchRateHistory(currency,days,{end=today(),fetcher=fetch,signal}={}) {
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
  const response=await fetcher('https://api.frankfurter.dev/v2/rates?'+params,{credentials:'omit',cache:'no-store',signal});
  if(!response.ok)throw Error('The provider returned HTTP '+response.status+'.');
  const result=await response.json();
  const row=Array.isArray(result)?result.filter(item=>item?.base===currency&&item.quote==='HKD'&&dateCode.test(item.date)&&
    Number.isFinite(Date.parse(item.date))&&isoDay(item.date)===item.date&&item.date>=earliest&&item.date<=requested&&
    Number.isFinite(item.rate)&&item.rate>=0.00000001&&item.rate<=1e9)
    .sort((a,b)=>b.date.localeCompare(a.date))[0]:null;
  if(!row)throw Error('No valid published reference within seven days of '+requested+'.');
  return {description:currency+'/HKD reference',currency,rate:row.rate,date:row.date,source:'Frankfurter reference',retrieved:true};
}

export function rateRequirements(ledger,asOf=today()) {
  const requests=new Map();
  const add=(currency,date,record,planning=false)=>{
    if(!/^[A-Z]{3}$/.test(currency)||currency==='HKD'||!dateCode.test(date)||date>asOf)return;
    const key=currency+' '+date+(planning?' planning':'');
    if(!requests.has(key))requests.set(key,{currency,date,planning,records:[],
      rate:planning?displayQuote(ledger,currency,date):quote(ledger,currency,date)});
    requests.get(key).records.push(record);
  };
  for(const row of ledger.records){
    const data=row.data;
    if(data.voided||row.entity==='fx_quote'||data.amount==null)continue;
    if(['budget_item','trip_budget_item','grant','loan','housing_option'].includes(row.entity))
      add(data.currency,asOf,row,true);
    else if(data.settlement_hkd==null)add(data.currency,data.date??data.as_of,row);
  }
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
function planningQuote({auto_fx:automatic,manual_eur_rate:manual},asOf) {
  if(automatic?.enabled&&automatic.reference?.date<=asOf)return automatic.reference;
  if(manual?.date<=asOf)return {...manual,currency:'EUR',source:'Manual planning rate'};
  return null;
}

export function displayQuote(ledger,currency,asOf=today()) {
  return (currency==='EUR'?planningQuote(ledger.settings,asOf):null)??quote(ledger,currency,asOf);
}
export function valuationLedger(ledger,asOf=today()) {
  const estimate=planningQuote(ledger.settings,asOf);
  if(!estimate)return ledger;
  const {currency,rate,source,date:observationDate}=estimate;
  // This quote lives only in the estimate model. Recorded dated conversions
  // still resolve through the original ledger and its manual quote records.
  return {...ledger,records:[...ledger.records,{entity:'fx_quote',data:{currency,rate,source,date:asOf,observationDate}}]};
}
