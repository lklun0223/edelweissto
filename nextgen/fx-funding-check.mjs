import {projectFX,holdingCurrency} from './fx-plan-engine.mjs';
import {paymentCurrencyKey} from './fx-method-labels.mjs';
const sameHoldings=(a=[],b=[])=>{const map=rows=>JSON.stringify(rows.filter(x=>x.amount!==0).map(x=>[paymentCurrencyKey(x.label,holdingCurrency(x)),x.amount]).sort((x,y)=>x[0].localeCompare(y[0])));return map(a)===map(b);};
// Planning only: HKD reserve and total EUR are separate currency pools. Named
// spending suggestions are instructions, not a third pool of money.
const cents=value=>typeof value==='number'&&Number.isSafeInteger(Math.round(value*100))?Math.round(value*100):null;
const total=(rows,currency)=>rows.filter(row=>row.currency===currency).reduce((sum,row)=>sum+cents(row.amount),0);
const values=['opening_eur','opening_hkd','planned_eur','fx_cost_hkd','reserve_hkd'];
export function fundingCheck(data){
  const complete=values.every(key=>cents(data[key])!==null)&&
    ['holdings','funding_in','funding_out'].every(key=>Array.isArray(data[key]));
  if(!complete)return {status:'incomplete'};
  const closeEUR=data.holdings.filter(row=>holdingCurrency(row)==='EUR').reduce((sum,row)=>sum+cents(row.amount),0);
  const closeHKD=cents(data.reserve_hkd),eurIn=total(data.funding_in,'EUR'),eurOut=total(data.funding_out,'EUR'),
    hkdIn=total(data.funding_in,'HKD'),hkdOut=total(data.funding_out,'HKD');
  const openEUR=cents(data.opening_eur),openHKD=cents(data.opening_hkd),
    exchanged=cents(data.planned_eur),fxCost=cents(data.fx_cost_hkd);
  const expectedEUR=openEUR+exchanged+eurIn-eurOut,expectedHKD=openHKD+hkdIn-fxCost-hkdOut;
  const foreignExchanges=(data.exchange_allocations??[]).filter(row=>row.currency!=='HKD');
  const fxMismatch=(exchanged===0&&!foreignExchanges.some(row=>row.amount>0))!==(fxCost===0);
  const currencies=new Set([...data.holdings,...(data.opening_holdings??[]),...foreignExchanges].map(holdingCurrency));
  const otherCurrencies=[...currencies].filter(code=>code!=='EUR').map(code=>{
    const opening=(data.opening_holdings??[]).filter(row=>holdingCurrency(row)===code).reduce((n,row)=>n+cents(row.amount),0);
    const closing=data.holdings.filter(row=>holdingCurrency(row)===code).reduce((n,row)=>n+cents(row.amount),0);
    const expected=opening+total(foreignExchanges,code)+total(data.funding_in,code)-total(data.funding_out,code);
    return {currency:code,opening,closing,expected};
  });
  const status=expectedEUR===closeEUR&&expectedHKD===closeHKD&&!fxMismatch&&otherCurrencies.every(row=>row.expected===row.closing)?'balanced':'mismatch';
  return {status,otherCurrencies,openEUR,openHKD,closeEUR,closeHKD,eurIn,eurOut,hkdIn,hkdOut,exchanged,fxCost,expectedEUR,expectedHKD,fxMismatch};
}
const index=period=>Number(period.slice(0,4))*12+Number(period.slice(5,7))-1;
export function fundingChecks(records){
  const rows=projectFX(records);
  const checks=new Map();
  let previous=null;
  for(const row of rows){
    const check=fundingCheck(row.data);
    if(row.fxPlanStatus==='invalid'){check.status='invalid';check.error=row.fxPlanError;}
    // A current-month rebase to a stated later day is a deliberate new starting
    // point, not a fictitious bridge from last month's forecast.
    const rebase=row.data.opening_as_of?.slice(0,7)===row.data.period&&row.data.opening_as_of.slice(8)!=='01';
    if(previous&&index(row.data.period)-index(previous.row.data.period)===1&&!rebase&&
      check.status==='balanced'&&previous.check.status==='balanced'&&
      (check.openEUR!==previous.check.closeEUR||check.openHKD!==previous.check.closeHKD||
      (Array.isArray(row.data.actions)&&Array.isArray(previous.row.data.actions)&&
        !sameHoldings(row.data.opening_holdings,previous.row.data.holdings))||
        (Array.isArray(row.data.opening_card_debts)&&Array.isArray(previous.row.data.card_debts)&&!sameHoldings(row.data.opening_card_debts,previous.row.data.card_debts)))){
      check.status='discontinuity';
      check.previous=previous.row.id;
    }
    checks.set(row.id,check);
    previous={row,check};
  }
  return checks;
}
