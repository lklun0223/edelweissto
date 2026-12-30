// Read-only bridges: budget allocation is not a bank balance, and a purchase is
// not necessarily a card settlement. The known flows alone may reduce HKD.
import {fundingChecks} from './fx-funding-check.mjs';
import {paymentIdentity,paymentCurrencyKey} from './fx-method-labels.mjs';
import {holdingCurrency} from './fx-plan-engine.mjs';
import {paymentValue,convert} from './ledger.mjs';
const cents=v=>typeof v==='number'&&Number.isSafeInteger(Math.round(v*100))?Math.round(v*100):null;
const sum=values=>values.every(Number.isSafeInteger)?values.reduce((a,b)=>a+b,0):null;
const pending=(label,amount,kind,eur=null)=>({label,amount,kind,eur});
const monthIndex=key=>Number(key.slice(0,4))*12+Number(key.slice(5,7))-1;

export function exchangeSplit(data) {
  if(Array.isArray(data.actions)){
    const map=new Map();
    for(const a of data.actions.filter(a=>a.kind==='EXCHANGE')){
      const key=paymentCurrencyKey(a.method,a.currency);
      const entry=map.get(key)??{label:a.method,currency:a.currency,foreign:0,hkd:0,eur:a.currency==='EUR'?0:null};
      entry.foreign+=cents(a.amount);entry.hkd+=cents(a.hkd_cost);if(a.currency==='EUR')entry.eur+=cents(a.amount);map.set(key,entry);
    }
    return {rows:[...map.values()],unassignedHKD:0,unassignedEUR:0};
  }
  const parts=new Map();
  for(const entry of data.exchange_allocations??[]){
    const key=paymentIdentity(entry.label);
    const current=parts.get(key)??{label:entry.label,hkd:null,eur:null};
    const field=entry.currency==='HKD'?'hkd':'eur';
    current[field]=(current[field]??0)+cents(entry.amount);
    parts.set(key,current);
  }
  const rows=[...parts.values()],cost=cents(data.fx_cost_hkd),eur=cents(data.planned_eur);
  const hkdAssigned=sum(rows.map(row=>row.hkd??0)),eurAssigned=sum(rows.map(row=>row.eur??0));
  return {rows,unassignedHKD:cost===null?null:cost-hkdAssigned,unassignedEUR:eur===null?null:eur-eurAssigned};
}

export function fundingOverview(model,projections,rate,ledger) {
  const records=projections.map(month=>month.row).sort((a,b)=>a.data.period.localeCompare(b.data.period));
  const checks=fundingChecks(records);
  const obligations=model?.obligations??[];
  const gross=Object.hasOwn(model??{},'gross')?model.gross:obligations.length?sum(obligations.map(row=>row.planned)):null;
  const outstanding=obligations.length?sum(obligations.map(row=>row.cents)):null;
  const budgetReduction=gross===null||outstanding===null?null:gross-outstanding;
  const months=records.map(row=>{
    const data=row.data,check=checks.get(row.id),split=exchangeSplit(data);
    const received=data.funding_in?.filter(item=>item.currency==='HKD');
    const paid=data.funding_out?.filter(item=>item.currency==='HKD');
    const opening=cents(data.opening_hkd),openingEUR=cents(data.opening_eur),closing=cents(data.reserve_hkd),fx=cents(data.fx_cost_hkd);
    const inflow=received?sum(received.map(item=>cents(item.amount))):null;
    const outflow=paid?sum(paid.map(item=>cents(item.amount))):null;
    const available=opening===null||inflow===null?null:opening+inflow;
    const steps=[
      ...(received??[]).filter(item=>item.amount>0).map(item=>pending(item.label,cents(item.amount),'in')),
      ...split.rows.filter(item=>item.hkd>0).map(item=>({...pending(item.label,-item.hkd,'exchange',item.eur),currency:item.currency??'EUR',foreign:item.foreign??item.eur})),
      ...(split.unassignedHKD>0?[pending('Unassigned FX destination',-split.unassignedHKD,'exchange',split.unassignedEUR)]:[]),
      ...(paid??[]).filter(item=>item.amount>0).map(item=>pending(item.label,-cents(item.amount),'out'))
    ];
    return {row,period:data.period,check,opening,openingEUR,closing,fx,inflow,outflow,available,split,steps,
      balanced:check.status==='balanced'&&available!==null&&fx!==null&&outflow!==null&&closing!==null&&available-fx-outflow===closing};
  });
  const first=months[0],last=months.at(-1);
  const openingHKD=first?.opening??null;
  const openingEUR=first?.openingEUR??null;
  const openingEURHKD=openingEUR!==null&&Number.isFinite(rate)&&rate>0?Math.round(openingEUR*rate):null;
  const otherOpening=(first?.row.data.opening_holdings??[]).filter(row=>holdingCurrency(row)!=='EUR').map(row=>({currency:holdingCurrency(row),value:cents(row.amount),hkd:ledger?convert(ledger,row.amount,holdingCurrency(row)):null}));
  const otherHKD=sum(otherOpening.map(x=>x.hkd));
  const gap=outstanding!==null&&openingEURHKD!==null&&otherHKD!==null&&openingHKD!==null?outstanding-openingEURHKD-otherHKD-openingHKD:null;
  const bridgeComplete=gross!==null&&budgetReduction!==null&&openingEURHKD!==null&&gap!==null;
  const continuous=months.length>0&&months.every((month,i)=>month.balanced&&(!i||
    monthIndex(month.period)===monthIndex(months[i-1].period)+1&&
    month.opening===months[i-1].closing&&month.check.openEUR===months[i-1].check.closeEUR));
  const groups=new Map();
  for(const month of months)for(const step of month.steps){
    const key=step.kind+'/'+paymentCurrencyKey(step.label,step.currency??'HKD');
    const current=groups.get(key)??{...step,amount:0,eur:step.eur===null?null:0,foreign:step.foreign==null?null:0};
    current.amount+=step.amount;
    current.eur=current.eur===null||step.eur===null?null:current.eur+step.eur;
    current.foreign=current.foreign==null||step.foreign==null?null:current.foreign+step.foreign;
    groups.set(key,current);
  }
  const combined=['in','exchange','out'].flatMap(kind=>[...groups.values()].filter(step=>step.kind===kind));
  const steps=[];
  if(bridgeComplete){
    steps.push(pending('Budget and trips total',gross,'total'),
      pending('Budget already deducted',-budgetReduction,'budget'),
      pending('Opening EUR valued in HKD',-openingEURHKD,'budget',openingEUR));
    for(const part of otherOpening)steps.push({...pending('Opening foreign currency valued in HKD',-part.hkd,'budget'),currency:part.currency,foreign:part.value});
    if(gap!==0)steps.push(pending('Budget vs opening funds difference',-gap,'difference'));
  }
  if(openingHKD!==null)steps.push(pending('Opening HKD reserve',openingHKD,'total'));
  if(continuous)steps.push(...combined,pending('Closing HKD reserve',last.closing,'total'));
  // A checkable financial bridge: totals reset the running balance, deltas move it.
  let balance=null;
  for(const step of steps){
    step.before=step.kind==='total'?0:balance;
    step.after=step.kind==='total'?step.amount:balance===null?null:balance+step.amount;
    balance=step.after;
  }
  const spendingGroups=new Map();
  for(const month of months)for(const entry of month.row.data.spending??[]){
    const key=paymentIdentity(entry.label)+'/'+entry.currency;
    const item=spendingGroups.get(key)??{label:entry.label,currency:entry.currency,amount:0};
    item.amount+=cents(entry.amount);spendingGroups.set(key,item);
  }
  return {spendingTotals:[...spendingGroups.values()],gross,outstanding,budgetReduction,openingHKD,openingEUR,openingEURHKD,gap,bridgeComplete,continuous,months,steps,
    closing:last?.closing??null,first,last,rate};
}

// Month-end dates are labels for forecasts, never substitutes for transaction dates.
export function monthEnd(period){
  const [year,month]=period.split('-').map(Number);
  return new Date(Date.UTC(year,month,0)).toISOString().slice(0,10);
}

// The whole-project cost envelope includes paid costs. The FX ledger remains a
// separate plan for currency transfers/settlements and must not be added to it.
export function paymentBudgetOverview(model,projections,ledger,rate){
  const obligations=model?.obligations??[];
  const gross=Object.hasOwn(model??{},'gross')?model.gross:obligations.length?sum(obligations.map(row=>row.planned)):null;
  const byId=new Map(ledger.records.map(row=>[row.id,row]));
  const entries=[],unknown=[];
  const add=(label,amount,period,kind,id=null)=>{if(amount===null){unknown.push({label,period,kind});return;}
    if(amount!==0)entries.push({label,key:paymentIdentity(label),amount,period,kind,id});};
  const method=payment=>payment.data.payment_instrument||payment.data.payment_method||'Unrecorded payment method';
  // The payment IDs supplied by the financial model are already scoped to active
  // budget/trip costs, excluding unrelated personal spending and card repayment.
  const seen=new Set();
  for(const cost of obligations){
    for(const id of cost.paymentIds??[]){
      const row=byId.get(id);if(!row||seen.has(id))continue;seen.add(id);
      add(method(row),paymentValue(ledger,row),row.data.date?.slice(0,7)??null,'paid',cost.id);
    }
    for(const id of cost.refundIds??[]){
      const row=byId.get(id);if(!row||seen.has(id))continue;seen.add(id);
      const original=byId.get(row.data.related_id)??row;
      const amount=paymentValue(ledger,row);
      add(method(original),amount===null?null:-amount,row.data.date?.slice(0,7)??null,'paid',cost.id);
    }
    if(cost.unlinkedPaid)unknown.push({label:'Unrecorded payment method',kind:'paid'});
  }
  for(const id of [...(model?.extraTripPayments??[]),...(model?.extraTripRefunds??[])]){
    const row=byId.get(id);if(!row||seen.has(id))continue;seen.add(id);
    const refund=row.data.kind==='REFUND',original=refund?byId.get(row.data.related_id)??row:row;
    const amount=paymentValue(ledger,row);
    add(method(original),amount===null?null:refund?-amount:amount,row.data.date?.slice(0,7)??null,'paid',original.data.budget_item_id??original.data.trip_id??null);
  }
  const linkedForecast=new Map(),excludedForecast=[],excludedCosts=new Set(model?.scenarioExcludedCosts??[]);
  for(const {row} of projections)for(const item of row.data.spending??[]){
    const amountOf=(amount,currency,details)=>{
      if(currency==='HKD')return cents(amount);
      if(details?.length&&details.every(part=>part.hkd_equivalent!=null))return sum(details.map(part=>cents(part.hkd_equivalent)));
      if(currency==='EUR'&&Number.isFinite(rate)&&rate>0)return Math.round(cents(amount)*rate);
      return convert(ledger,amount,currency);
    };
    if(item.items?.length){
      for(const part of item.items){
        const amount=amountOf(part.amount,item.currency,[part]);
        if(excludedCosts.has(part.budget_record_id)){
          excludedForecast.push({period:row.data.period,label:item.label,record_id:part.budget_record_id,amount});
          continue;
        }
        add(item.label,amount,row.data.period,'planned',part.budget_record_id??null);
        if(part.budget_record_id&&amount!==null)linkedForecast.set(part.budget_record_id,(linkedForecast.get(part.budget_record_id)??0)+amount);
      }
    }else add(item.label,amountOf(item.amount,item.currency),row.data.period,'planned');
  }
  let reserveAllocated=0;
  const reservations=[];
  for(const {row} of projections)for(const part of row.data.reservations??[]){
    const amount=cents(part.amount);
    if(excludedCosts.has(part.budget_record_id))continue;
    reserveAllocated+=amount;
    reservations.push({...part,period:row.data.period});
    add('HKD Reserved Funds',amount,null,'planned',part.budget_record_id??null);
    if(part.budget_record_id)linkedForecast.set(part.budget_record_id,(linkedForecast.get(part.budget_record_id)??0)+amount);
  }
  const finalReserve=cents(projections.at(-1)?.row.data.reserve_hkd);
  const reserveShortfall=reserveAllocated===0?0:finalReserve===null?null:Math.max(0,reserveAllocated-finalReserve);
  // Reports an overlap or a changed budget; never silently scale either record.
  const conflicts=obligations.filter(cost=>linkedForecast.has(cost.id)&&cost.cents!=null&&linkedForecast.get(cost.id)>cost.cents+1);
  const keys=new Map();
  for(const entry of entries){
    const item=keys.get(entry.key)??{key:entry.key,label:entry.label,paid:0,planned:0,total:0};
    item[entry.kind]+=entry.amount;item.total+=entry.amount;keys.set(entry.key,item);
  }
  const methods=[...keys.values()];
  const allocated=sum(methods.map(item=>item.total)),paid=sum(methods.map(item=>item.paid));
  const gap=gross===null||unknown.length?null:gross-allocated;
  const periods=[...new Set(projections.map(({row})=>row.data.period))].sort();
  const points=periods.map(period=>{
    const rows=methods.map(method=>{
      const used=sum(entries.filter(entry=>entry.key===method.key&&entry.period&&entry.period<=period).map(entry=>entry.amount));
      return {...method,used,remaining:method.total-used};
    });
    return {period,rows,remaining:sum(rows.map(row=>row.remaining)),reserve: cents(projections.find(({row})=>row.data.period===period)?.row.data.reserve_hkd)};
  });
  const activeIds=new Set(obligations.map(item=>item.id));
  const unlinkedForecast=sum(entries.filter(entry=>entry.kind==='planned'&&!activeIds.has(entry.id)).map(entry=>entry.amount));
  const differences=obligations.filter(cost=>cost.cents!=null&&cost.cents!==(linkedForecast.get(cost.id)??0))
    .map(cost=>({record_id:cost.id,name:byId.get(cost.id)?.data.description??cost.id,outstanding:cost.cents,assigned:linkedForecast.get(cost.id)??0,
      difference:cost.cents-(linkedForecast.get(cost.id)??0)})).sort((a,b)=>Math.abs(b.difference)-Math.abs(a.difference));
  const cardDebt=projections.at(-1)?.row.data.card_debts??null;
  const creditPlanned=projections.some(({row})=>row.data.actions?.some(action=>['CREDIT','REPAY','CARD_REFUND'].includes(action.kind)));
  const cardDebtUnverified=creditPlanned&&cardDebt===null;
  const unpaidCardDebt=cardDebt?.reduce((n,row)=>n+cents(row.amount),0)??null;
  const reconciled=gross!==null&&gap===0&&!unknown.length&&!conflicts.length&&!unlinkedForecast&&
    !differences.length&&!excludedForecast.length&&reserveShortfall===0&&!cardDebtUnverified&&!(unpaidCardDebt>0);
  return {gross,paid,allocated,gap,methods,points,unknown,conflicts,entries,differences,unlinkedForecast,excludedForecast,
    cardDebt,cardDebtUnverified,unpaidCardDebt,reserveAllocated,reserveShortfall,reservations,reconciled};
}
