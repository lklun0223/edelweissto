import {projectFX} from './fx-plan-engine.mjs';
// Planning only: HKD reserve and total EUR are separate currency pools. Named
// spending suggestions are instructions, not a third pool of money.
const cents=value=>typeof value==='number'&&Number.isSafeInteger(Math.round(value*100))?Math.round(value*100):null;
const total=(rows,currency)=>rows.filter(row=>row.currency===currency).reduce((sum,row)=>sum+cents(row.amount),0);
const values=['opening_eur','opening_hkd','planned_eur','fx_cost_hkd','reserve_hkd'];
export function fundingCheck(data){
  const complete=values.every(key=>cents(data[key])!==null)&&
    ['holdings','funding_in','funding_out'].every(key=>Array.isArray(data[key]));
  if(!complete)return {status:'incomplete'};
  const closeEUR=data.holdings.reduce((sum,row)=>sum+cents(row.amount),0);
  const closeHKD=cents(data.reserve_hkd),eurIn=total(data.funding_in,'EUR'),eurOut=total(data.funding_out,'EUR'),
    hkdIn=total(data.funding_in,'HKD'),hkdOut=total(data.funding_out,'HKD');
  const openEUR=cents(data.opening_eur),openHKD=cents(data.opening_hkd),
    exchanged=cents(data.planned_eur),fxCost=cents(data.fx_cost_hkd);
  const expectedEUR=openEUR+exchanged+eurIn-eurOut,expectedHKD=openHKD+hkdIn-fxCost-hkdOut;
  const fxMismatch=(exchanged===0)!==(fxCost===0);
  const status=expectedEUR===closeEUR&&expectedHKD===closeHKD&&!fxMismatch?'balanced':'mismatch';
  return {status,openEUR,openHKD,closeEUR,closeHKD,eurIn,eurOut,hkdIn,hkdOut,exchanged,fxCost,expectedEUR,expectedHKD,fxMismatch};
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
      (check.openEUR!==previous.check.closeEUR||check.openHKD!==previous.check.closeHKD)){
      check.status='discontinuity';
      check.previous=previous.row.id;
    }
    checks.set(row.id,check);
    previous={row,check};
  }
  return checks;
}
