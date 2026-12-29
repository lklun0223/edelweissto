// Monthly spending allocations are planning references, not payments or balances.
import {cents} from './ledger.mjs';
import {paymentIdentity,paymentCurrencyKey} from './fx-method-labels.mjs';
export const methodKey=paymentCurrencyKey;
const sum=values=>{if(values.some(value=>value==null))return null;const total=values.reduce((a,b)=>a+b,0);return Number.isSafeInteger(total)?total:null;};
export const equivalent=(item,currency,methodCurrency)=>currency===methodCurrency?cents(item.amount):
  cents(item[currency==='EUR'?'eur_equivalent':'hkd_equivalent']);
export function methodAllocations(records,method,period=null,excludedCosts=null){
  const matching=entry=>paymentIdentity(entry.label)===paymentIdentity(method.label)&&(!method.currency||entry.currency===method.currency);
  const projections=records.filter(row=>row.entity==='fx_projection'&&(!period||row.data.period===period)).sort((a,b)=>a.data.period.localeCompare(b.data.period));
  const months=projections.flatMap(({data})=>(data.spending??[]).filter(matching).map(entry=>{
    if(!excludedCosts?.size||!entry.items?.length)return {period:data.period,...entry};
    const items=entry.items.filter(item=>!excludedCosts.has(item.budget_record_id));
    return {period:data.period,...entry,items,amount:sum(items.map(item=>cents(item.amount)))/100};
  }));
  const unrecorded=projections.filter(({data})=>!(data.spending??[]).some(matching)).map(({data})=>data.period);
  const items=months.flatMap(month=>(month.items??[]).map(item=>({...item,period:month.period,currency:month.currency})));
  const missing=months.filter(month=>cents(month.amount)>0&&!month.items?.length);
  const currencies=[...new Set(months.map(month=>month.currency))];
  if(!currencies.length&&method.currency)currencies.push(method.currency);
  const totals=currencies.map(currency=>({currency,amount:sum(months.filter(month=>month.currency===currency).map(month=>cents(month.amount)))}));
  const groups=new Map();
  for(const item of items){
    const id=item.budget_record_id||item.description.normalize('NFKC').trim().toLowerCase();
    const rows=groups.get(id)??[];rows.push(item);groups.set(id,rows);
  }
  const total=c=>missing.some(month=>month.currency!==c)?null:sum([
    ...items.map(item=>equivalent(item,c,item.currency)),
    ...missing.filter(month=>month.currency===c).map(month=>cents(month.amount))]);
  const duplicate=months.some((month,index)=>months.slice(0,index)
    .some(previous=>previous.period===month.period&&previous.currency===month.currency));
  return {months,items,missing,unrecorded,currencies,totals,duplicate,total:totals.length===1?totals[0].amount:null,
    eur:total('EUR'),hkd:total('HKD'),
    groups:[...groups.values()].map(rows=>({description:rows[0].description,budget_record_id:rows[0].budget_record_id,rows,
      native:new Set(rows.map(row=>row.currency)).size===1?sum(rows.map(item=>cents(item.amount))):null,
      eur:sum(rows.map(item=>equivalent(item,'EUR',item.currency))),
      hkd:sum(rows.map(item=>equivalent(item,'HKD',item.currency)))}))};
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

// Derive presentation columns from existing data, never create another account
// or mutate the records. Cash currency qualifiers are recognized historical aliases.
export function paymentColumns(months,labelFor){
  const columns=new Map();
  const add=(label,holding,currency)=>{
    const key=paymentIdentity(label);
    let column=columns.get(key);
    if(!column){
      column={key,label,holding:false,currencies:[]};
      columns.set(key,column);
    }
    if(holding)column.holding=true;
    else if(!column.currencies.includes(currency))column.currencies.push(currency);
  };
  // Give holdings visual priority, then append actual spending-only methods.
  for(const month of months)for(const item of month.projected)add(labelFor(item),true,'EUR');
  for(const {row} of months)for(const item of row.data.spending??[])add(item.label,false,item.currency);
  return [...columns.values()];
}
