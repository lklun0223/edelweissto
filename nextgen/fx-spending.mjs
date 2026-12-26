// Monthly spending allocations are planning references, not payments or balances.
import {cents} from './ledger.mjs';
export const methodKey=(label,currency)=>label.normalize('NFKC').trim().toLowerCase()+'|'+currency;
const sum=values=>{if(values.some(value=>value==null))return null;const total=values.reduce((a,b)=>a+b,0);return Number.isSafeInteger(total)?total:null;};
export const equivalent=(item,currency,methodCurrency)=>currency===methodCurrency?cents(item.amount):
  cents(item[currency==='EUR'?'eur_equivalent':'hkd_equivalent']);
export function methodAllocations(records,method,period=null){
  const months=records.filter(row=>row.entity==='fx_projection'&&(!period||row.data.period===period))
    .sort((a,b)=>a.data.period.localeCompare(b.data.period)).flatMap(({data})=>(data.spending??[])
      .filter(entry=>methodKey(entry.label,entry.currency)===methodKey(method.label,method.currency))
      .map(entry=>({period:data.period,...entry})));
  const items=months.flatMap(month=>(month.items??[]).map(item=>({...item,period:month.period,currency:month.currency})));
  const missing=months.filter(month=>cents(month.amount)>0&&!month.items?.length);
  const groups=new Map();
  for(const item of items){
    const key=item.budget_record_id||item.description.normalize('NFKC').trim().toLowerCase();
    const rows=groups.get(key)??[];rows.push(item);groups.set(key,rows);
  }
  const total=sum(months.map(month=>cents(month.amount)));
  return {months,items,missing,total,
    eur:method.currency==='EUR'?total:missing.length?null:sum(items.map(item=>equivalent(item,'EUR',method.currency))),
    hkd:method.currency==='HKD'?total:missing.length?null:sum(items.map(item=>equivalent(item,'HKD',method.currency))),
    groups:[...groups.values()].map(rows=>({description:rows[0].description,budget_record_id:rows[0].budget_record_id,rows,
      native:sum(rows.map(item=>cents(item.amount))),
      eur:sum(rows.map(item=>equivalent(item,'EUR',method.currency))),
      hkd:sum(rows.map(item=>equivalent(item,'HKD',method.currency)))}))};
}
export function budgetAllocations(records,id){
  const groups=new Map();
  for(const {data} of records.filter(row=>row.entity==='fx_projection')){
    for(const method of data.spending??[]){
      const key=methodKey(method.label,method.currency);
      for(const item of method.items??[]){
        if(item.budget_record_id!==id)continue;
        const group=groups.get(key)??{label:method.label,currency:method.currency,rows:[]};
        group.rows.push({...item,period:data.period});groups.set(key,group);
      }
    }
  }
  return [...groups.values()].map(group=>({...group,
    rows:group.rows.sort((a,b)=>a.period.localeCompare(b.period)),
    amount:sum(group.rows.map(item=>cents(item.amount))),
    eur:sum(group.rows.map(item=>equivalent(item,'EUR',group.currency))),
    hkd:sum(group.rows.map(item=>equivalent(item,'HKD',group.currency)))}));
}
