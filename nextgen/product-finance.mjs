import {allocateFunding,allocateWaterfall,FUNDING_GROUPS} from './coverage.mjs';
import {actualCashRecords,financialModel,isSnapshotSettlement,paymentValue,recordedMovements,today} from './ledger.mjs';

export function sumKnown(values) {
  if(values.some(value=>!Number.isSafeInteger(value)))return null;
  const total=values.reduce((sum,value)=>sum+value,0);
  return Number.isSafeInteger(total)?total:null;
}

export function difference(left,right) {
  return sumKnown([left,right===null?null:-right]);
}

export function expenditureSummary(paid,outstanding) {
  return {paid,outstanding,total:sumKnown([paid,outstanding])};
}

export function budgetScope(row) {
  return row.data.trip_id||null;
}

export const reconciliationEffects={
  valuation:'Payment valuation at the planning rate',returnedDeposit:'Returned deposits',rounding:'Conversion rounding',
  refundFloor:'Refunds beyond linked payments',overpayment:'Overpayments',closed:'Closed planned amounts',
};

export function budgetReconciliation(obligations) {
  const fields=Object.keys(reconciliationEffects);
  const effects=Object.fromEntries(fields.map(key=>[key,sumKnown(obligations.map(row=>row.reconciliation?.[key]??null))]));
  const planned=sumKnown(obligations.map(row=>row.planned)),paid=sumKnown(obligations.map(row=>row.paid));
  const remaining=sumKnown(obligations.map(row=>row.cents));
  const explained=sumKnown([difference(planned,paid),...Object.values(effects)]);
  return {planned,paid,remaining,effects,complete:explained!==null&&explained===remaining,
    entries:obligations.filter(row=>fields.some(key=>row.reconciliation?.[key]!==0))};
}

export function budgetBreakdown(obligations,key) {
  const [native,currency,missingQuote]={
    planned:['required','currency','missingQuote'],
    original:['originalNative','originalCurrency','missingOriginalQuote'],
    cents:['remaining','currency','missingQuote'],
  }[key];
  const known=[],byCurrency=new Map();
  let needsReview=false;
  for(const item of obligations) {
    if(item[key]!==null)known.push(item[key]);
    else if(item[native]>0&&item[missingQuote]) {
      const values=byCurrency.get(item[currency])??[];
      values.push(item[native]);byCurrency.set(item[currency],values);
    } else needsReview=true;
  }
  const subtotal=sumKnown(known);
  return {subtotal,needsReview,unconverted:[...byCurrency].map(([code,values])=>[code,sumKnown(values)]),
    incomplete:needsReview||byCurrency.size>0||subtotal===null};
}

// The exchange funding envelope pays for the whole plan, not just future
// bills. Recorded payments consume that envelope once. Keep actual cash and
// approved grants unchanged: this is a planning allocation, not a ledger entry.
export function budgetFundingPool(model,paid) {
  const remaining=difference(model.expected,paid);
  if(remaining===null||model.approved==null||model.missing)return {cash:null,approved:null,remaining};
  const grantCapacity=Math.max(0,Math.min(model.approved,model.expected));
  const available=Math.max(0,remaining);
  const approved=Math.min(available,Math.max(0,grantCapacity-Math.max(0,paid)));
  return {approved,cash:available-approved,remaining};
}

export function planPosition(model,scope=null) {
  const budgetRows=model.budgetRows.filter(row=>budgetScope(row)===scope);
  const obligations=(scope!==null?model.originalObligations??model.obligations:model.obligations).filter((_,index)=>budgetScope(model.budgetRows[index])===scope);
  const total=sumKnown(obligations.map(item=>item.cents));
  const recordedPaid=sumKnown(obligations.map(item=>item.paid));
  const gross=sumKnown([recordedPaid,total]);
  const pool=budgetFundingPool(model,recordedPaid);
  return {...model,budgetRows,obligations,total,gross,recordedPaid,
    waterfall:allocateWaterfall(difference(model.available,recordedPaid),obligations),
    planned:allocateWaterfall(pool.remaining,obligations),
    cashPosition:difference(model.available,gross),
    expectedPosition:difference(model.expected,gross)};
}

export const refundableMetrics=Object.freeze([
  ['Total refundable obligation','total'],['Outstanding refundable amount','remaining'],
  ['Paid and still recoverable','held'],['Refunds received','refunded'],
  ['Expected net cost','expectedNet'],['Confirmed non-refundable portion','nonRefundable'],
]);

export function fundingPosition(model,ledger=null,asOf=today()) {
  const scopes=new Map(model.budgetRows.map(row=>[row.id,budgetScope(row)]));
  const paidForOriginal=row=>row.refundable?.full?0:row.refundable?difference(row.paid,row.refundable.paidHkd):row.paid;
  const obligations=model.obligations.flatMap(row=>{
    const category=scopes.get(row.id)?'TRIPS':row.category;
    const regular={...row,id:JSON.stringify([row.id,category??null]),category,paid:paidForOriginal(row)};
    const portion=row.refundable;
    if(!portion||!portion.full&&portion.total===0)return [regular];
    const recoverable={...row,id:JSON.stringify([row.id,'REFUNDABLE']),category:'REFUNDABLE',
      cents:portion.remainingHkd,remaining:portion.remaining,paid:portion.paidHkd};
    if(portion.full)return [recoverable];
    return [{...regular,cents:difference(row.cents,portion.remainingHkd),
      remaining:difference(row.remaining,portion.remaining)},recoverable];
  });
  const total=sumKnown(model.obligations.map(item=>item.cents));
  const position={obligations,total,expected:model.expected,available:model.available};
  if(ledger) {
    const trips=new Set(ledger.records.filter(row=>row.entity==='trip'&&row.data.status!=='CANCELLED').map(row=>row.id));
    const tripPlans=model.obligations.filter(row=>trips.has(scopes.get(row.id))).map(row=>({...row,paid:paidForOriginal(row)}));
    position.paidByGroup=new Map(FUNDING_GROUPS.map(({id})=>{
      const group=obligations.filter(row=>row.category===id);
      return [id,id==='TRIPS'?tripSpending(ledger,tripPlans,trips,asOf).paid:sumKnown(group.map(row=>row.paid))];
    }));
  }
  // Use the same gross cost as Budget + eligible Trips, including directly
  // recorded trip payments. Unknown historic records remain unknown.
  const paid=Object.hasOwn(model,'recordedPaid')?model.recordedPaid:
    position.paidByGroup?sumKnown([...position.paidByGroup.values()]):sumKnown(model.obligations.map(row=>row.paid));
  const gross=sumKnown([paid,total]);
  const pool=budgetFundingPool(model,paid);
  const entries=model.obligations.filter(row=>row.refundable);
  position.refundMetrics=Object.fromEntries(refundableMetrics.map(([,key])=>
    [key,sumKnown(entries.map(row=>row.refundable[key+'Hkd']))]));
  const expectedRefund=sumKnown([position.refundMetrics.held,position.refundMetrics.remaining]);
  Object.assign(position,{paid,gross,pool,expectedRefund,netCost:difference(gross,expectedRefund),
    projected:difference(model.expected,gross),
    coverage:gross!==null&&gross>0&&model.expected!==null?model.expected*100/gross:null,
    funding:allocateFunding(pool.cash,pool.approved,obligations)});
  return position;
}

// Scenario selections are workspace data. An explicit false is retained so
// including a trip again can sync independently of other trips' selections.
export function tripScenarioSelection(ledger) {
  return new Set(Object.entries(ledger?.settings?.trip_scenario??{}).filter(([,excluded])=>excluded===true).map(([id])=>id));
}
export function migrateTripScenario(ledger,raw) {
  if(ledger.settings.trip_scenario!==undefined)return null;
  let selected;
  try{selected=JSON.parse(raw??'[]');}catch{return null;}
  if(!Array.isArray(selected))return null;
  const planned=new Set(ledger.records.filter(row=>row.entity==='trip'&&row.data.status==='PLANNED').map(row=>row.id));
  const entries=selected.filter(id=>typeof id==='string'&&planned.has(id)&&!['__proto__','constructor','prototype'].includes(id));
  return entries.length?Object.fromEntries(entries.map(id=>[id,true])):null;
}
// The scenario affects future obligations, never the source records or historic payments.
export function applyTripScenario(model,ledger,selection=new Set()) {
  const excluded=new Set(ledger.records.filter(row=>row.entity==='trip'&&row.data.status==='PLANNED'&&selection.has(row.id)).map(row=>row.id));
  const excludedCosts=new Set(model.budgetRows.filter(row=>excluded.has(budgetScope(row))).map(row=>row.id));
  if(!excluded.size)return model;
  const obligations=model.obligations.map(row=>{
    if(!excludedCosts.has(row.id))return row;
    const refundable=row.refundable?{...row.refundable,remaining:0,remainingHkd:0,
      total:difference(row.refundable.total,row.refundable.remaining),totalHkd:difference(row.refundable.totalHkd,row.refundable.remainingHkd),
      expectedNetHkd:difference(row.paid,row.refundable.heldHkd)}:row.refundable;
    return {...row,scenarioExcluded:true,planned:row.paid,cents:0,remaining:0,closed:true,refundable,
      reconciliation:Object.fromEntries(Object.keys(row.reconciliation??{}).map(key=>[key,0]))};
  });
  const total=sumKnown(obligations.map(row=>row.cents));
  return {...model,originalObligations:model.obligations,scenarioExcludedTrips:[...excluded],scenarioExcludedCosts:[...excludedCosts],
    obligations,total,gap:model.available===null||total===null?null:Math.max(0,total-model.available)};
}
export function planningModel(ledger,reference,asOf=today(),valuationLedger=ledger,selection=tripScenarioSelection(ledger)) {
  const model=applyTripScenario(financialModel(ledger,asOf,valuationLedger,{exchangeOverrideOnly:true}),ledger,selection);
  const exchangeOverride=model.base;
  const base=!reference&&ledger.settings.planning_basis==='EXCHANGE'&&!exchangeOverride?.requiresReconciliation?exchangeOverride:null;
  const movements=reference&&!base?recordedMovements(ledger,asOf,{includeLegacyWeeklyEstimate:false})
    .filter(row=>row.date>reference.end&&row.kind!=='savings'):[];
  const available=base?model.available:reference?sumKnown([reference.balance,...movements.map(row=>row.cents)]):null;
  const approved=model.approved;
  const expected=model.missing?null:sumKnown([available,approved]);
  const tripIds=new Set(ledger.records.filter(row=>row.entity==='trip'&&row.data.status!=='CANCELLED').map(row=>row.id));
  const scopes=new Map(model.budgetRows.map(row=>[row.id,budgetScope(row)]));
  const tripCosts=model.obligations.filter(row=>tripIds.has(scopes.get(row.id)));
  const priorTripSpending=tripSpending(ledger,tripCosts,tripIds,asOf);
  const recordedPaid=sumKnown([priorTripSpending.paid,...model.obligations.filter(row=>!scopes.get(row.id)).map(row=>row.paid)]);
  const gross=sumKnown([recordedPaid,model.total]);
  return {...model,gross,recordedPaid,tripPaid:priorTripSpending.paid,extraTripPayments:priorTripSpending.extraPayments,extraTripRefunds:priorTripSpending.extraRefunds,base,exchangeOverride,reference,available,approved,expected,
    cashIssue:available!==null?null:base?'Review the cash sources for this allocation.':
      reference?'Add the missing dated exchange rate.':'Enter a Sunday balance to calculate available cash.',
    waterfall:allocateWaterfall(available,model.obligations),planned:allocateWaterfall(expected,model.obligations)};
}

export function potentialBudgetDuplicates(records) {
  const groups=new Map();
  for(const record of records) {
    const name=record.data.description.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
    if(!name)continue;
    const group=groups.get(name)??[];
    group.push(record);groups.set(name,group);
  }
  return [...groups.values()].filter(group=>group.length>1);
}

export function travelCapacity(model,trips) {
  const vienna=planPosition(model);
  const selected=new Set(trips.filter(row=>row.data.status!=='CANCELLED').map(row=>row.id));
  const tripObligations=model.obligations.filter((_,index)=>selected.has(budgetScope(model.budgetRows[index])));
  const tripsOutstanding=sumKnown(tripObligations.map(row=>row.cents));
  const tripsPaid=Object.hasOwn(model,'tripPaid')?model.tripPaid:sumKnown(tripObligations.map(row=>row.paid));
  const tripsGross=sumKnown([tripsPaid,tripsOutstanding]);
  return {available:model.available,approved:model.approved,funding:model.expected,vienna:vienna.total,
    cash:vienna.cashPosition,expected:vienna.expectedPosition,tripsOutstanding,tripsGross,tripsPaid,tripObligations,
    cashAfter:difference(vienna.cashPosition,tripsGross),expectedAfter:difference(vienna.expectedPosition,tripsGross)};
}

export function travelFunding(model,trips) {
  const capacity=travelCapacity(model,trips);
  const all=fundingPosition(model),budget=fundingPosition(planPosition(model));
  const remaining=position=>({
    grants:difference(position.pool.approved,sumKnown(position.funding.rows.map(row=>row.grant))),
    cash:difference(position.pool.cash,sumKnown(position.funding.rows.map(row=>row.covered))),
  });
  return {...capacity,afterBudget:remaining(budget),afterTrips:remaining(all),
    availableForTrips:capacity.expected===null?null:Math.max(0,capacity.expected)};
}

export function tripSpending(ledger,obligations,tripIds,asOf=today()) {
  const costs=new Map(ledger.records.filter(row=>row.entity==='budget_item'||row.entity==='trip_budget_item')
    .map(row=>[row.id,budgetScope(row)]));
  const counted=new Set(obligations.flatMap(row=>row.paymentIds));
  const actual=actualCashRecords(ledger,asOf,false);
  const payments=actual.filter(row=>{
    if(counted.has(row.id)||isSnapshotSettlement(row))return false;
    const {budget_item_id,related_id,kind,trip_id}=row.data;
    if(row.entity==='expense')return tripIds.has(budget_item_id?costs.get(budget_item_id):trip_id);
    return row.entity==='cash_event'&&kind==='SECURITY_PAYMENT'&&tripIds.has(costs.get(related_id));
  });
  const extraIds=new Set(payments.map(row=>row.id));
  const refunds=actual.filter(row=>row.entity==='cash_event'&&row.data.kind==='REFUND'&&extraIds.has(row.data.related_id));
  const representedIds=new Set(obligations.flatMap(row=>[...row.paymentIds,...row.refundIds]));
  return {paid:difference(sumKnown([...obligations.map(row=>row.paid),...payments.map(row=>paymentValue(ledger,row))]),
    sumKnown(refunds.map(row=>paymentValue(ledger,row)))),
    extraPayments:payments.map(row=>row.id),extraRefunds:refunds.map(row=>row.id),
    reference:[...payments,...refunds,...actual.filter(row=>representedIds.has(row.id))]
      .some(row=>row.data.currency!=='HKD'&&row.data.settlement_hkd==null)};
}

function summarise(movements) {
  const values=kind=>movements.filter(row=>kind.includes(row.kind)).map(row=>row.cents);
  const observed=list=>list.length?sumKnown(list):null;
  const cash=values(['savings','financing','deposit']);
  const income=observed(values(['income']));
  const out=observed(values(['spending','refund']));
  return {income,spending:out===null?null:-out,otherCash:observed(cash),
    net:observed(movements.map(row=>row.cents))};
}

export function periodMoney(ledger,period,asOf=today()) {
  const date=new Date(asOf+'T00:00:00Z');
  const start=period==='month'?asOf.slice(0,7)+'-01':new Date(date.getTime()-((date.getUTCDay()+6)%7)*86400000).toISOString().slice(0,10);
  const actual=recordedMovements(ledger,asOf).filter(row=>row.date>=start&&(period==='week'||row.date.slice(0,7)===start.slice(0,7)));
  const end=actual.reduce((latest,row)=>row.date>latest?row.date:latest,asOf);
  const slices=[];
  const step=period==='month'?7:1;
  for(let time=Date.parse(start+'T00:00:00Z');time<=Date.parse(end+'T00:00:00Z');time+=step*86400000) {
    const from=new Date(time).toISOString().slice(0,10);
    const to=new Date(time+(step-1)*86400000).toISOString().slice(0,10);
    slices.push({from,to:to>end?end:to,...summarise(actual.filter(row=>row.date>=from&&row.date<=to))});
  }
  return {start,end,...summarise(actual),slices};
}
