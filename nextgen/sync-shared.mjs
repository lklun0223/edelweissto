export const canonical = value => Array.isArray(value) ? value.map(canonical) :
  value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])) : value;
export const equal = (a,b) => JSON.stringify(canonical(a??null)) === JSON.stringify(canonical(b??null));

export function mergeRows(local,remote,base,choices=new Map(),same=equal,combine) {
  const values=new Map(),conflicts=[],combined=new Set();
  for(const key of new Set([...local.keys(),...remote.keys(),...(base?.keys()??[])])) {
    const a=local.get(key)??null,b=remote.get(key)??null, before=base?.get(key)??null;
    let value;
    if(same(a,b))value=a;
    else if(!base&&a===null)value=b;
    else if(!base&&b===null)value=a;
    else if(base&&same(a,before))value=b;
    else if(base&&same(b,before))value=a;
    else if((value=combine?.(key,before,a,b))!=null)combined.add(key);
    else if(choices.get(key)==='device')value=a;
    else if(choices.get(key)==='cloud')value=b;
    else {conflicts.push({key,device:a,cloud:b});continue;}
    if(value!==null)values.set(key,value);
  }
  return {values,conflicts,combined};
}

export function indexedDBCheckpoints() {
  const access=(owner,method,value)=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('workie-sync-checkpoints',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('owners');
    open.onerror=()=>reject(open.error);
    open.onblocked=()=>reject(Error('Close older Workie tabs to open the sync checkpoint.'));
    open.onsuccess=()=>{
      const db=open.result;
      const tx=db.transaction('owners',method==='put'?'readwrite':'readonly');
      const store=tx.objectStore('owners');
      const req=method==='put'?store.put(value,owner):store.get(owner);
      tx.oncomplete=()=>{db.close();resolve(req.result??null);};
      tx.onabort=()=>{db.close();reject(tx.error??Error('Could not save the sync checkpoint.'));};
    };
  });
  return {load:owner=>access(owner,'get'),save:(owner,value)=>access(owner,'put',value)};
}

export const weekSettings=new Set(['sunday_savings','weekly_formula_incomes','weekly_formula_expenses',
  'weekly_openings','weekly_observations','weekly_settlements','weekly_observation_history','legacy_expense_classes']);
export const mapSettings=new Set([...weekSettings,'trip_scenario']);
export const sharedSettings=new Set(['scenario','scenarios','departure_date','return_date','expense_currency',
  'planning_basis','auto_fx','manual_eur_rate',...mapSettings]);
export const latestModification=ledger=>ledger.audit.reduce((latest,entry)=>{
  const changed=entry.changes?.some(row=>row.entity!=='document'&&!equal(row.before,row.after))||
    [...sharedSettings].some(key=>!equal(entry.settings_before?.[key],entry.settings_after?.[key]));
  if(Object.hasOwn(entry,'data_at'))return entry.data_at&&Number.isFinite(Date.parse(entry.data_at))?entry.data_at:null;
  const date=changed?entry.at:null;
  return date&&Number.isFinite(Date.parse(date))&&(!latest||Date.parse(date)>Date.parse(latest))?date:latest;
},null);
