// Public reference metadata only. Never part of the transaction ledger or its revision.
const key='workie-reference-cache-v2';
let entries=[];
export const validReference=row=>row&&/^[A-Z]{3}$/.test(row.currency)&&row.currency!=='HKD'&&
  /^\d{4}-\d{2}-\d{2}$/.test(row.date)&&Number.isFinite(Date.parse(row.date))&&
  new Date(row.date).toISOString().slice(0,10)===row.date&&Number.isFinite(row.rate)&&row.rate>0&&row.rate<=1e9&&
  typeof row.source==='string'&&row.source.length>0&&Number.isFinite(Date.parse(row.updated_at));
export function loadReferences(storage=globalThis.localStorage){
  try{const saved=JSON.parse(storage?.getItem(key)??'[]');if(Array.isArray(saved))entries=saved.filter(validReference);}catch{}
  return entries.slice();
}
export function storeReferences(rows,storage=globalThis.localStorage){
  // Merge by observation, retaining older dates for historical valuations.
  const merged=new Map();
  const accept=row=>{if(!validReference(row))return;const id=row.currency+' '+row.date,previous=merged.get(id);if(!previous||Date.parse(row.updated_at)>Date.parse(previous.updated_at))merged.set(id,row);};
  for(const row of entries)accept(row);
  try{const current=JSON.parse(storage?.getItem(key)??'[]');if(Array.isArray(current))for(const row of current)accept(row);}catch{}
  for(const row of rows)if(validReference(row)){
    const id=row.currency+' '+row.date,previous=merged.get(id);
    if(!previous||Date.parse(row.updated_at)>Date.parse(previous.updated_at))merged.set(id,{...row,retrieved:true});
  }
  entries=[...merged.values()];
  try{storage?.setItem(key,JSON.stringify(entries));}catch{}
  return entries.slice();
}
export function cachedReference(currency,asOf,{historical=true,additional=[]}={}){
  return [...entries,...additional.filter(validReference)].filter(row=>row.currency===currency&&row.date<=asOf&&
    (!historical||Date.parse(asOf)-Date.parse(row.date)<=7*86400000))
    .sort((a,b)=>b.date.localeCompare(a.date)||Date.parse(b.updated_at)-Date.parse(a.updated_at))[0]??null;
}
export function resetReferences(){entries=[];}

export const referenceSnapshot=()=>entries.map(row=>({...row}));
