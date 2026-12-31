import {projectFX,holdingCurrency} from './fx-plan-engine.mjs';
import {cents,today} from './ledger.mjs';
import {unrecordedValue} from './workspace-skeleton.mjs';
import {fundingChecks} from './fx-funding-check.mjs';
import {fundingOverview,exchangeSplit,paymentBudgetOverview,monthEnd} from './fx-funding-overview.mjs';
import {methodAllocations,paymentColumns} from './fx-spending.mjs';
import {paymentIdentity} from './fx-method-labels.mjs';

const sum=values=>{
  if(values.some(value=>value===null))return null;
  const total=values.reduce((acc,value)=>acc+value,0);
  return Number.isSafeInteger(total)?total:null;
};

export const fxLegacyFields={
  fx_plan:['cash_account_id','bank_account_id','from_account_id','allocations','cash_target','bank_target','cash_opening','bank_opening','reserved_hkd'],
  fx_projection:['allocations','cash_eur','bank_eur','card_debts'],
  fx_total:['account_id'],
};

export function fxLabelEditor({h,button,tr,value,spending=false,itemised=false,records=[],title}){
  const rows=h('div',{class:'ng-fx-allocation-inputs'});
  const notify=()=>rows.dispatchEvent(new Event('input',{bubbles:true}));
  const validateInputs=(inputs,validate)=>{if(validate&&inputs.some(input=>!input.validity.valid))throw Error(tr('Review the highlighted fields before saving.'));};
  const add=(item={})=>{
    const label=h('input',{required:true,maxlength:18,value:item.label??'','aria-label':tr('Short label'),placeholder:tr('Short label')});
    const amount=h('input',{required:true,type:'number',min:0,step:'.01',inputmode:'decimal',value:item.amount??'','aria-label':tr('Amount'),placeholder:tr('Amount')});
    const currency=spending?h('input',{required:true,pattern:'[A-Za-z]{3}',maxlength:3,value:item.currency??'EUR','aria-label':tr('Currency'),placeholder:'EUR'}):null;
    const details=h('div',{class:'ng-fx-item-editor-list'});
    const addItem=(entry={})=>{
      const description=h('input',{required:true,maxlength:250,value:entry.description??'',placeholder:tr('Budget item'),'aria-label':tr('Budget item')});
      const costs=records.filter(row=>['budget_item','trip_budget_item'].includes(row.entity));
      const link=h('select',{'aria-label':tr('Linked budget item')},h('option',{value:''},tr('No linked record')),
        ...costs.map(row=>h('option',{value:row.id},row.data.description)),
        entry.budget_record_id&&!costs.some(row=>row.id===entry.budget_record_id)?h('option',{value:entry.budget_record_id},entry.description):null);
      link.value=entry.budget_record_id??'';
      link.onchange=()=>{const cost=costs.find(row=>row.id===link.value);if(cost)description.value=cost.data.description;notify();};
      const numeric=(label,value,required=false)=>h('label',{class:'ng-field'},h('span',{},tr(label)),h('input',{type:'number',min:0,step:'.01',inputmode:'decimal',required,value:value??''}));
      const amt=numeric('Amount',entry.amount,true),eur=numeric('EUR equivalent',entry.eur_equivalent),hkd=numeric('HKD equivalent',entry.hkd_equivalent);
      const inner=h('div',{class:'ng-fx-item-editor'},description,link,h('div',{class:'ng-fx-item-editor-amounts'},amt,eur,hkd),
        button(tr('Remove'),()=>{inner.remove();notify();},'tertiary'));
      const fields=[amt,eur,hkd].map(el=>el.querySelector('input'));
      inner.read=validate=>{validateInputs([description,...fields],validate);return {description:description.value.trim(),amount:fields[0].valueAsNumber,
        ...(link.value?{budget_record_id:link.value}:{}),...(fields[1].value!==''?{eur_equivalent:fields[1].valueAsNumber}:{}),
        ...(fields[2].value!==''?{hkd_equivalent:fields[2].valueAsNumber}:{})};};
      details.append(inner);
    };
    for(const entry of item.items??[])addItem(entry);
    const line=h('div',{class:'ng-fx-method-editor'},h('div',{class:'ng-form-grid'},label,amount,currency,
      button(tr('Remove'),()=>{line.remove();notify();})),itemised?h('details',{},h('summary',{},tr('Spending breakdown')),details,
        button(tr('Add budget item'),()=>{addItem();notify();},'tertiary')):null);
    line.read=validate=>{validateInputs([label,amount,currency].filter(Boolean),validate);return {label:label.value.trim(),amount:amount.valueAsNumber,
      ...(currency?{currency:currency.value.toUpperCase()}:{}),...(itemised&&details.children.length?{items:[...details.children].map(row=>row.read(validate))}:{})};};
    rows.append(line);
  };
  for(const item of value??[])add(item);
  return {element:h('fieldset',{class:'ng-field ng-fx-allocations-editor'},h('legend',{},tr(title)),rows,
    button(tr('Add amount'),()=>{add();notify();})),
    read:({validate=false}={})=>[...rows.children].map(row=>row.read(validate))};
}

export function exchangeImpliedCost(data){
  return data.rate!=null&&data.eur_received!=null?cents(Math.round(data.rate*data.eur_received*100)/100):null;
}

export function fxPosition(ledger,rate,asOf=today()){
  const records=ledger.records,plan=records.find(row=>row.entity==='fx_plan')??null,info=plan?.data??{};
  const accounts=new Map(records.filter(row=>row.entity==='account').map(row=>[row.id,row]));
  const scopeRows=records.filter(row=>row.entity==='balance'&&row.data.as_of<=asOf);
  const aggregate=scopeRows.filter(row=>row.data.scope==='FX_HOLDINGS').sort((a,b)=>b.data.as_of.localeCompare(a.data.as_of))[0];
  const snapshot=row=>row?{record:row,cents:cents(row.data.amount),asOf:row.data.as_of}:undefined;
  const holdings=[...accounts.values()].filter(row=>row.data.currency==='EUR').flatMap(row=>{
    const latest=scopeRows.filter(item=>item.data.scope==='ACCOUNT'&&item.data.account_id===row.id)
      .sort((a,b)=>b.data.as_of.localeCompare(a.data.as_of))[0];
    return latest?[{id:row.id,key:row.id,name:row.data.description,snapshot:snapshot(latest)}]:[];
  });
  const totalHoldings=aggregate?cents(aggregate.data.amount):null;
  const account=(id,label)=>({id,key:id||label,name:accounts.get(id)?.data.description,label});
  const historic=(data,projection=false)=>{
    const key=projection?'balance':'target';
    if(data.allocations?.length)return data.allocations.map(item=>({...account(item.account_id,'EUR balance'),
      [key]:cents(item[projection?'balance_eur':'target_eur'])}));
    return [['cash','EUR Cash'],['bank',/\bCiti\s+GW\b/i.test(info.description??'')?'Citi GW':'EUR Bank']].flatMap(([slot,label])=>{
      const value=cents(data[slot+(projection?'_eur':'_target')]);
      return value===null?[]:[{...account(info[slot+'_account_id'],label),[key]:value}];
    });
  };
  const labelled=(rows,key)=>rows.map(item=>({key:paymentIdentity(item.label),name:item.label,currency:holdingCurrency(item),[key]:cents(item.amount)}));
  const allocations=info.target_breakdown?labelled(info.target_breakdown,'target'):historic(info);
  const target=info.target_eur!=null?cents(info.target_eur):allocations.length?sum(allocations.map(item=>item.target)):null;
  const remaining=info.remaining_eur!=null?cents(info.remaining_eur):
    target===0?0:target!==null&&totalHoldings!==null?Math.max(0,target-totalHoldings):null;
  const history=records.filter(row=>row.entity==='fx_exchange'&&(!row.data.date||row.data.date<=asOf)&&(!row.data.period||row.data.period<=asOf.slice(0,7)))
    .sort((a,b)=>(b.data.date??b.data.period??'').localeCompare(a.data.date??a.data.period??''));
  const totals=records.filter(row=>row.entity==='fx_total'&&row.data.as_of<=asOf).sort((a,b)=>b.data.as_of.localeCompare(a.data.as_of));
  const observed=history.filter(row=>row.data.eur_received!=null);
  const rated=observed.flatMap(({data})=>{
    const euro=cents(data.eur_received);
    const cost=data.rate!=null?data.rate*euro:data.hkd_paid!=null?(cents(data.hkd_paid)-(cents(data.fee_hkd)??0)):null;
    return cost===null?[]:[{euro,cost}];
  });
  // An unreconciled cumulative reference remains valid. Only demonstrably later
  // transactions can be added to it; undated or overlapping records must be reconciled explicitly.
  const reference=totals.find(row=>!row.data.superseded&&!row.data.account_id);
  const later=reference?observed.filter(({data})=>data.date?data.date>reference.data.as_of:
    data.period&&data.period>reference.data.as_of.slice(0,7)):[];
  const converted=reference?cents(reference.data.amount)+sum(later.map(row=>cents(row.data.eur_received))):
    observed.length?sum(observed.map(row=>cents(row.data.eur_received))):null;
  const pricedEUR=rated.reduce((total,row)=>total+row.euro,0);
  const stated=history.filter(row=>row.data.rate!=null&&row.data.eur_received!=null);
  const settlements=history.filter(row=>row.data.hkd_paid!=null);
  const projections=projectFX(records)
    .map(row=>({row,total:cents(row.data.planned_eur),projected:row.data.holdings?
      labelled(row.data.holdings,'balance'):historic(row.data,true)}));
  const thisMonth=projections.find(item=>item.row.data.period===asOf.slice(0,7))?.total??null;
  const used=aggregate&&info.used_eur_as_of===aggregate.data.as_of?cents(info.used_eur):null;
  const exchangeTotal=sum([converted,remaining]);
  // Departure holdings are not lifetime converted EUR. Unexplained differences
  // must be visible (pre-departure net spending may explain the difference).
  const departureDifference=target===null||totalHoldings===null||remaining===null?null:totalHoldings+remaining-target;
  const breakdownTotal=allocations.length?sum(allocations.map(item=>item.target)):null;
  const targetDifference=target===null||breakdownTotal===null?null:target-breakdownTotal;
  const usageDifference=converted===null||totalHoldings===null?null:converted-totalHoldings-(used??0);
  return {plan,history,totals,reference,aggregate,converted,target,remaining,projections,allocations,holdings,totalHoldings,thisMonth,used,exchangeTotal,usageDifference,departureDifference,targetDifference,
    impliedCost:stated.length?sum(stated.map(({data})=>exchangeImpliedCost(data))):null,
    actualCost:settlements.length?sum(settlements.map(({data})=>cents(data.hkd_paid))):null,
    pricedCount:rated.length,weightedRate:pricedEUR?rated.reduce((total,row)=>total+row.cost,0)/pricedEUR:null};
}

const accountLabel=(item,tr)=>item.name??tr(item.label);
// Embedded in the budget & allocation overview: no second gross-budget dashboard.
function paymentBudgetView({budget,h,tr,money,auditAllocation,button,onMethod}){
  const palette=['#b9c9b1','#b2c6d3','#ead9a9','#d6b6bc','#c6b9d7','#b7ceca','#d9c8b0'];
  const row=(method,color)=>h('button',{type:'button',class:'ng-fx-allocation-method','data-allocation-method':method.key,
    'aria-label':method.label+' · '+tr('All months'),onclick:event=>onMethod(method,event.currentTarget)},
    h('span',{class:'ng-fx-method-key'},h('i',{style:'--method-color:'+color}),tr(method.label)),
    h('span',{},money(method.paid,'HKD')),h('span',{},money(method.planned,'HKD')),
    h('strong',{},money(method.total,'HKD')));
  const panel=h('div',{class:'ng-fx-allocation-inline'},
    h('header',{class:'ng-fx-funding-heading'},h('h5',{},tr('Allocation by payment method')),
      auditAllocation?button(tr('Check allocations with AI'),auditAllocation,'secondary'):null),
    h('div',{class:'ng-fx-allocation-head'},h('small',{},tr('Payment method')),h('small',{},tr('Recorded payments')),h('small',{},tr('Still to pay (allocated)')),h('small',{},tr('Full allocation'))),
    ...budget.methods.map((method,i)=>row(method,palette[i%palette.length])),
    h('div',{class:'ng-fx-coverage-line'},h('span',{},tr('Recorded payments'),' ',money(budget.paid,'HKD')),
      h('span',{},tr('Allocated unpaid costs'),' ',money(budget.allocated-budget.paid-budget.reserveAllocated,'HKD')),
      budget.reserveAllocated>0?h('span',{},tr('Emergency reserve earmarked'),' ',money(budget.reserveAllocated,'HKD')):null,
      h('strong',{},tr(budget.gap<0?'Allocation exceeds budget':'Not yet allocated'),' ',money(budget.gap===null?null:Math.abs(budget.gap),'HKD'))),
    budget.reserveShortfall>0?h('p',{class:'ng-fx-flow-warning'},tr('Reserve shortfall')+' · ',money(budget.reserveShortfall,'HKD')):null,
        budget.cardDebtUnverified?h('p',{class:'ng-fx-flow-warning'},tr('Card debt is not reconciled — confirm the opening balance.')):budget.unpaidCardDebt>0?h('p',{class:'ng-fx-flow-warning'},tr('Card debt outstanding at the end of the plan')+' · ',money(budget.unpaidCardDebt,'HKD')):null,
    (!budget.reconciled)?
      h('details',{class:'ng-fx-envelope-audit'},h('summary',{},tr('Check allocation differences')),
        h('p',{class:'ng-caption'},tr('Unallocated is the part of the budget not covered by recorded payments or planned allocations, not a funding shortfall.')),
        h('p',{class:'ng-caption'},tr('Unlinked planned spending'),' · ',money(budget.unlinkedForecast,'HKD')),
        budget.conflicts.length||budget.unknown.length?h('p',{class:'ng-fx-flow-warning'},tr('Allocation needs review. Some amounts are missing or overlap recorded payments; figures are not a verified full budget.')):null,
        h('div',{class:'ng-fx-envelope-audit-grid'},h('small',{},tr('Budget item')),h('small',{},tr('Still to pay')),h('small',{},tr('Linked allocation')),h('small',{},tr('Difference')),
          ...budget.differences.flatMap(item=>[h('span',{},item.name),money(item.outstanding,'HKD'),money(item.assigned,'HKD'),money(item.difference,'HKD')]))):null);
  return panel;
}

function fundingOverviewView({summary,h,tr,money,periodLabel,compactDate,onSelect,allocationPanel,onFlow}){
  const signed=(value,currency='HKD')=>value===null?unrecordedValue(h,tr):
    h('span',{},value<0?'− ':value>0?'+ ':'',money(Math.abs(value),currency));
  const metric=(label,value,key)=>h('div',{'data-funding-metric':key},h('small',{},tr(label)),h('strong',{},money(value,'HKD')));
  const shortLabel=step=>step.kind==='exchange'&&step.label!=='Unassigned FX destination'?tr('FX to')+' '+step.label+(step.currency?' · '+step.currency:''):tr(step.label);
  const max=Math.max(1,...summary.steps.flatMap(step=>[Math.abs(step.before??0),Math.abs(step.after??0)]));
  const min=Math.min(0,...summary.steps.flatMap(step=>[step.before??0,step.after??0]));
  const span=max-min,percent=value=>(value-min)/span*100;
  const waterfall=h('div',{class:'ng-fx-waterfall','aria-label':tr('Budget to reserve waterfall')},
    ...summary.steps.map(step=>{
      const left=percent(Math.min(step.before??0,step.after??0)),width=Math.abs((step.after??0)-(step.before??0))/span*100;
      return h('div',{class:'ng-fx-waterfall-row','data-kind':step.kind,'data-amount':step.amount,'data-after':step.after},
        h('span',{class:'ng-fx-waterfall-label'},['exchange','out','in'].includes(step.kind)?h('button',{type:'button',class:'ng-fx-spending-link',onclick:event=>onFlow(step,event.currentTarget)},shortLabel(step)):h('strong',{},shortLabel(step)),
          step.foreign!=null?h('small',{},money(step.foreign,step.currency??'EUR')):step.eur!==null?h('small',{},money(step.eur,'EUR')):null),
        h('span',{class:'ng-fx-waterfall-track','aria-hidden':'true'},
          h('i',{style:'--flow-left:'+left+'%;--flow-width:'+width+'%'})),
        h('span',{class:'ng-fx-waterfall-delta'},step.kind==='total'?money(step.amount,'HKD'):signed(step.amount)),
        h('span',{class:'ng-fx-waterfall-after'},step.kind==='total'?null:money(step.after,'HKD')));
    }));
  const cap=Math.max(1,summary.openingHKD??0,...summary.months.map(month=>month.available??month.closing??0));
  const entries=summary.months.map(month=>{
    const parts=month.balanced?[
      {kind:'exchange',amount:month.fx},{kind:'out',amount:month.outflow},{kind:'reserve',amount:month.closing}
    ]:[{kind:'unknown',amount:month.closing}];
    return h('button',{type:'button',class:'ng-fx-flow-month','data-flow-period':month.period,'aria-pressed':'false',
      'aria-label':periodLabel(month.period)+' · '+tr('Closing HKD reserve')+' '+money(month.closing,'HKD').textContent,
      onclick:()=>onSelect(month.period)},
      h('span',{class:'ng-fx-flow-month-period'},periodLabel(month.period)),
      h('span',{class:'ng-fx-flow-month-track','aria-hidden':'true'},...parts.filter(part=>part.amount>0).map(part=>
        h('i',{'data-kind':part.kind,style:'--flow-width:'+part.amount/cap*100+'%'}))),
      h('span',{class:'ng-fx-flow-month-values'},month.balanced?h('small',{},money(month.available,'HKD')):h('small',{},tr('Flow incomplete')),
        h('strong',{},money(month.closing,'HKD'))));
  });
  const legend=h('div',{class:'ng-fx-flow-legend'},...[
    ['exchange','Planned FX cost'],['out','HKD payments and settlements'],['reserve','Closing HKD reserve']
  ].map(([kind,label])=>h('span',{},h('i',{'data-kind':kind}),tr(label))));
  const panel=h('section',{class:'ng-fx-flow-overview','aria-label':tr('Budget and allocation')},
    h('header',{},h('h4',{},tr('Budget and allocation')),h('small',{},'HKD')),
    h('div',{class:'ng-fx-flow-overview-metrics'},metric('Budget and trips total',summary.gross,'gross'),
      metric('Total still to pay',summary.outstanding,'remaining'),metric('Opening HKD reserve',summary.openingHKD,'opening'),
      metric('Final planned HKD reserve',summary.closing,'closing')),
    h('p',{class:'ng-caption'},tr('Budget is a cost estimate, not a bank balance. Exchanges move funds; card spending reduces HKD only when settled.')),
    waterfall.childElementCount?h('div',{class:'ng-fx-waterfall-wrap'},
      h('div',{class:'ng-fx-waterfall-head'},h('span',{},tr('Funding step')),h('span',{}),h('span',{},tr('Change')),h('span',{},tr('Remaining HKD'))),waterfall):null,
    summary.bridgeComplete?h('p',{class:'ng-caption'},tr('Opening EUR valuation uses the planning rate. The budget difference is not a payment or a confirmed surplus.'),' · '+summary.rate.toFixed(4)+' HKD/EUR'):
      h('p',{class:'ng-caption'},tr('Budget bridge unavailable — opening balances or planning rate missing.')),
    summary.first?.row.data.opening_as_of?h('p',{class:'ng-caption'},tr('Opening balance date')+' · '+compactDate(summary.first.row.data.opening_as_of)):null,
    !summary.continuous&&summary.months.length?h('p',{class:'ng-fx-flow-warning'},tr('Full-period flow not reconciled. Review each month below; missing transfers are not assumed to be zero.')):null,
    allocationPanel,
    entries.length?h('section',{class:'ng-fx-month-flow-chart'},h('header',{},h('h4',{},tr('Monthly HKD flow')),h('small',{},tr('Select a month'))),
      legend,h('div',{class:'ng-fx-flow-column-head'},h('span',{},tr('As at')),h('span',{},tr('Where the money goes')),h('span',{},tr('Available / reserve'))),
      ...entries):null);
  return {panel,select:key=>entries.forEach(entry=>entry.setAttribute('aria-pressed',String(entry.dataset.flowPeriod===key)))};
}

export function fxEntryCard({h,tr,icon,ledger,moneyText,open}){
  const position=fxPosition(ledger);
  const money=value=>value===null?unrecordedValue(h,tr):moneyText(value,'EUR',{native:true});
  const metric=(id,label,value,detail)=>h('span',{class:'ng-prep-fx-metric','data-fx-summary':id},
    h('small',{},tr(label)),h('b',{},money(value)),detail?h('small',{class:'ng-prep-fx-detail'},detail):null);
  const {totalHoldings,aggregate,target,allocations,remaining,converted}=position;
  const targetBreakdown=allocations.map(item=>h('span',{},accountLabel(item,tr)+' ',money(item.target)));
  // A single dominant amount, two supporting figures, and a quiet planning footer.
  // Cumulative exchanges and present holdings remain separate facts.
  return h('button',{type:'button',class:'ng-prep-fx-card ng-prep-fx-overview','aria-label':tr('FX Management'),
    'aria-describedby':'ng-prep-fx-summary','data-prep-tool':'fx',onclick:open},
    h('span',{class:'ng-prep-fx-heading'},h('strong',{},tr('FX Management')),icon('ChevronRight')),
    h('span',{class:'ng-prep-fx-metrics',id:'ng-prep-fx-summary'},
      metric('remaining','To exchange before departure',remaining),
      h('span',{class:'ng-prep-fx-support'},
        metric('month','Planned exchange this month',position.thisMonth),
        metric('holdings','Recorded EUR holdings',totalHoldings,aggregate?.data.as_of))),
    h('span',{class:'ng-prep-fx-secondary'},
      h('span',{class:'ng-prep-fx-goal','data-fx-summary':'target'},
        h('span',{class:'ng-prep-fx-footline'},h('small',{},tr('Departure EUR target')),h('b',{},money(target))),
        targetBreakdown.length?h('span',{class:'ng-prep-fx-targets'},...targetBreakdown):null),
      h('span',{class:'ng-prep-fx-footline ng-prep-fx-exchanged','data-fx-summary':'exchanged'},
        h('small',{},tr('EUR exchanged')),h('b',{},money(converted)),
        position.reference?h('small',{class:'ng-prep-fx-reference'},tr('Reference only')+' · '+position.reference.data.as_of):null)),
    position.departureDifference||position.targetDifference?h('span',{class:'ng-prep-fx-reconcile','data-fx-summary':'departure-check'},
      tr('Departure plan needs review'),position.departureDifference?h('b',{},money(Math.abs(position.departureDifference))):null):null);
}

let lastSelectedFXMonth=null;
export function fxManagement({ledger,model,openingRate,h,tr,moneyText,compactDate,editAction,button,edit,editExchange,rateRecovery,retryRate,remove,skeleton,auditAllocation}){
  const position=fxPosition(ledger,openingRate),info=position.plan?.data??{};
  const accountName=id=>ledger.records.find(row=>row.id===id)?.data.description;
  const money=(value,currency)=>value===null?unrecordedValue(h,tr):moneyText(value,currency,{native:true});
  const group=(entries,className)=>h('dl',{class:className},...entries.map(([label,value,detail])=>
    h('div',{},h('dt',{},tr(label)),h('dd',{},value),detail?h('small',{},detail):null)));
  const periodLabel=month=>tr('As at')+' '+compactDate(monthEnd(month),{day:'numeric',month:'short',year:'numeric'});
  const recordButton=(label,row)=>button(tr(label),()=>edit(row.entity,row),'tertiary');
  const rowActions=(label,row)=>h('div',{class:'ng-fx-row-actions'},label?recordButton(label,row):null,
    h('details',{'data-action-menu':true},h('summary',{class:'ng-icon-action','aria-label':tr('More actions')+' · '+row.data.description},'…'),
      h('div',{class:'workie-action-popup',popover:'manual'},button(tr('Delete'),()=>remove(row),'danger'))));
  const labelSnapshot=snapshot=>snapshot?tr('Snapshot')+' · '+compactDate(snapshot.asOf):null;
  const details=h('div',{class:'ng-fx-detail'});
  const build=host=>{
    const goalMetric=(label,value,detail,op)=>h('div',{},h('small',{},tr(label)),h('strong',{},money(value,'EUR')),
      detail?h('small',{},detail):null,op??null);
    host.append(h('section',{class:'ng-fx-group ng-fx-goal-dashboard',id:'ng-fx-allocation'},
      h('header',{class:'ng-finance-panel-heading'},h('h3',{},tr('Exchange plan')),
        position.plan?recordButton('Edit allocation',position.plan):editAction('Set allocation','Plus','fx_plan',{description:tr('FX allocation settings')},{kind:'secondary'})),
      h('div',{class:'ng-fx-equation'},
        goalMetric('Cumulative EUR exchanged',position.converted),
        h('span',{class:'ng-fx-equation-op'},'+'),
        goalMetric('To exchange before departure',position.remaining),
        h('span',{class:'ng-fx-equation-op'},'='),
        goalMetric('Total exchange plan',position.exchangeTotal)),
      h('div',{class:'ng-fx-goal-pair'},
        goalMetric('Recorded EUR holdings',position.totalHoldings,position.aggregate?compactDate(position.aggregate.data.as_of):null,
          position.aggregate?recordButton('Edit total holdings',position.aggregate):editAction('Record total holdings','Plus','balance',{description:tr('Actual EUR holdings'),scope:'FX_HOLDINGS',currency:'EUR',as_of:today()})),
        goalMetric('Confirmed EUR used',position.used,position.usageDifference!==null&&position.usageDifference!==0?tr('Unreconciled EUR difference')+' · '+money(position.usageDifference,'EUR').textContent:null),
        goalMetric('Planned exchange this month',position.thisMonth)),
      h('div',{class:'ng-fx-departure-target'},h('div',{},h('small',{},tr('Departure EUR target')),h('strong',{},money(position.target,'EUR'))),
        h('div',{class:'ng-fx-goal-split'},...position.allocations.map(item=>h('span',{},accountLabel(item,tr),' ',money(item.target,'EUR'))))),
      position.departureDifference!==null?h('div',{class:'ng-fx-departure-check','data-departure-difference':position.departureDifference},
        h('small',{},tr('Departure holdings check')),
        h('span',{},money(position.totalHoldings,'EUR'),' + ',money(position.remaining,'EUR'),' − ',money(position.target,'EUR'),' = ',
          h('strong',{},position.departureDifference<0?'− ':'',money(Math.abs(position.departureDifference),'EUR'))),
        position.departureDifference!==0?h('p',{class:'ng-fx-flow-warning'},tr(position.departureDifference>0?
          'Reconcile planned net EUR outflow before departure. This is not a confirmed expense.':'Reconcile additional EUR funding before departure. This is not an automatic exchange instruction.')):null):null,
      position.targetDifference?h('p',{class:'ng-fx-flow-warning'},tr('Departure allocations do not add up to the target.')+' · ',money(Math.abs(position.targetDifference),'EUR')):null,
      h('p',{class:'ng-caption'},tr('Historical exchange volume, not current holdings'))));
    const table=(label,headers,rows,compact=false)=>h('div',{class:'ng-fx-table-wrap'+(compact?' ng-fx-month-table':''),tabindex:'0','aria-label':tr(label)},
      h('table',{class:'ng-fx-table',role:'table'},h('thead',{role:'rowgroup'},h('tr',{role:'row'},
        ...headers.map(text=>h('th',{scope:'col',role:'columnheader'},typeof text==='string'?tr(text):text.node)))),
        h('tbody',{role:'rowgroup'},...rows.map(cells=>h('tr',{role:'row'},...cells.map((cell,i)=>h(i===0?'th':'td',
          i===0?{scope:'row',role:'rowheader'}:{role:'cell','data-label':compact?tr(typeof headers[i]==='string'?headers[i]:headers[i].label):null},cell)))))));
    const months=position.projections;
    let monthlyTable,overviewView;
    const overview=fundingOverview(model,months,openingRate?.rate,ledger);
    const budget=paymentBudgetOverview(model,months,ledger,openingRate?.rate);
    const checks=fundingChecks(ledger.records);
    const selectMonth=key=>{
      lastSelectedFXMonth=key;
      overviewView?.select(key);
      for(const row of monthlyTable?.querySelectorAll('tr[data-period]')??[])row.toggleAttribute('data-selected',row.dataset.period===key);
    };
    const showMonth=(key,opener=document.activeElement,focusMethod=null,focusCurrency=null)=>{
      const month=months.find(item=>item.row.data.period===key);if(!month)return;
      selectMonth(key);
      const {row}=month,data=row.data,check=checks.get(row.id);
      const split=exchangeSplit(data);
      const title=periodLabel(key);
      const flowGroup=(currency,opening,closing)=>group([
        ['Opening balance',money(cents(opening),currency)],
        [currency==='HKD'?'− '+tr('Estimated HKD exchange cost'):'Planned new FX',money(currency==='HKD'?cents(data.fx_cost_hkd):currency==='EUR'?cents(data.planned_eur):sum(split.rows.filter(x=>x.currency===currency).map(x=>x.foreign)),currency)],
        ...(data.funding_in??[]).filter(item=>item.currency===currency).map(item=>['+ '+item.label,money(cents(item.amount),currency)]),
        ...(data.funding_out??[]).filter(item=>item.currency===currency).map(item=>['− '+item.label,money(cents(item.amount),currency)]),
        ['Closing balance',money(closing,currency)]
      ],'ng-fx-flow-lines');
      const label=focusMethod??null;
      const isReserve=label==='HKD Reserved Funds';
      const holding=month.projected.find(item=>paymentIdentity(item.name??item.label)===paymentIdentity(label??'')&&(!focusCurrency||item.currency===focusCurrency));
      const holdingCode=holding?.currency??'EUR';
      const relevant=(data.actions??[]).filter(a=>a.kind==='RESERVE'?(!label||isReserve):!label||isReserve?( !label||a.kind==='EXCHANGE'||a.currency==='HKD'&&!['CREDIT','CARD_REFUND','RESERVE'].includes(a.kind)):(!focusCurrency||a.currency===focusCurrency)&&(paymentIdentity(a.method)===paymentIdentity(label)||a.from_method&&paymentIdentity(a.from_method)===paymentIdentity(label)));
      const methodStart=holding?data.opening_holdings?.find(item=>paymentIdentity(item.label)===paymentIdentity(label)&&holdingCurrency(item)===holdingCode)?.amount:null;
      const modal=h('dialog',{class:'ng-workie-surface ng-fx-breakdown ng-fx-month-funding','aria-label':title},
        h('header',{},h('div',{},h('h2',{},title+(label?' · '+tr(label):'')),h('small',{},tr(Array.isArray(data.actions)?check?.status==='balanced'?'Monthly funding reconciled':'Funding not reconciled — opening or flows missing':'Legacy forecast — review with AI'))),
          h('button',{type:'button',class:'ng-fx-breakdown-close','aria-label':tr('Close'),onclick:()=>modal.close()},'×')),
        h('div',{class:'ng-fx-breakdown-scroll'},
          holding?group([['Opening balance',money(cents(methodStart),holdingCode)],['Closing balance',money(holding.balance,holdingCode)]],'ng-fx-flow-lines'):
            h('div',{class:'ng-fx-flow-grid'},!isReserve?h('section',{},h('strong',{},'EUR'),flowGroup('EUR',data.opening_eur,month.projected.length?sum(month.projected.filter(i=>(i.currency??'EUR')==='EUR').map(i=>i.balance)):null)):null,
              ...(!isReserve?[...new Set(month.projected.map(i=>i.currency??'EUR'))].filter(code=>code!=='EUR').map(code=>h('section',{},h('strong',{},code),flowGroup(code,(data.opening_holdings??[]).filter(x=>holdingCurrency(x)===code).reduce((n,x)=>n+x.amount,0),sum(month.projected.filter(i=>i.currency===code).map(i=>i.balance))))):[]),
              h('section',{},h('strong',{},tr('HKD Reserved Funds')),flowGroup('HKD',data.opening_hkd,cents(data.reserve_hkd)))),
          !isReserve&&!holding&&Array.isArray(data.card_debts)?h('section',{},h('h3',{},tr('Closing card debt (HKD)')),...data.card_debts.map(x=>h('div',{class:'ng-fx-actual-entry'},h('span',{},x.label),money(cents(x.amount),'HKD')))):null,
          relevant.length?h('section',{class:'ng-fx-month-actions'},h('h3',{},tr('Monthly actions')),
            ...relevant.map(a=>h('div',{class:'ng-fx-actual-entry'},h('span',{},a.description,h('small',{},tr(({EXCHANGE:'Exchange',PAY:'Payment',CREDIT:'Card purchase',REPAY:'Card repayment',CARD_REFUND:'Card refund',RESERVE:'Emergency reserve',REFUND:'Refund',FUNDING:'Funding',TRANSFER:'Transfer'})[a.kind])+' · '+(a.from_method?a.from_method+' → ':'')+a.method)),
              h('span',{},money(cents(a.amount),a.currency),a.kind==='EXCHANGE'?h('small',{},money(cents(a.hkd_cost),'HKD')):null)))):
          !Array.isArray(data.actions)&&split.rows.length?h('section',{class:'ng-fx-destination-list'},h('h3',{},tr('Exchange destinations')),...split.rows.map(a=>h('div',{},h('span',{},a.label),h('span',{},money(a.eur,'EUR'),' · ',money(a.hkd,'HKD'))))):null,
          data.note?h('details',{},h('summary',{},tr('Note')),h('p',{},data.note)):null),
        h('footer',{class:'ng-fx-month-dialog-footer'},auditAllocation?button(tr('Plan with AI'),()=>{modal.close();auditAllocation();},'secondary'):null));
      modal.addEventListener('close',()=>{modal.remove();if(!document.querySelector('dialog[open]'))opener?.focus({preventScroll:true});},{once:true});
      document.body.append(modal);modal.showModal();
    };
    const methods=paymentColumns(months,item=>item.name??item.label);
    const columns=[...methods.filter(method=>method.holding),{reserve:true},...methods.filter(method=>!method.holding)];
    const displayLabel=method=>method.key==='cash'?(method.currencies.some(code=>code!=='EUR')?tr('Cash'):method.holding?tr('EUR Cash'):tr('Cash')):tr(method.label);
    const headerAria=method=>displayLabel(method)+(method.currencies.length===1?' '+method.currencies[0]:'')+' · '+tr('All months');
    const displayNumber=new Intl.NumberFormat(ledger.settings.language,{minimumFractionDigits:2,maximumFractionDigits:2});
    const amount=value=>value==null?'—':displayNumber.format(value/100);
    const openSpending=(method,period=null,opener=document.activeElement,activeOnly=false)=>{
      const allocation=methodAllocations(ledger.records,method,period,activeOnly?new Set(model?.scenarioExcludedCosts??[]):null);
      const full=!period&&!method.currency?budget.methods.find(item=>item.key===paymentIdentity(method.label)):null;
      const matching=budget.entries.filter(item=>item.key===paymentIdentity(method.label));
      const monthly=full?h('section',{class:'ng-fx-method-periods'},
        h('h3',{},tr('Monthly breakdown')),
        h('div',{class:'ng-fx-allocation-head'},h('small',{},tr('As at')),h('small',{},tr('Recorded payments')),h('small',{},tr('Planned spending')),h('small',{},tr('Remaining allocation'))),
        ...[...new Set([...matching.map(item=>item.period).filter(Boolean),...budget.points.map(item=>item.period)])].sort().map(key=>{
          const rows=matching.filter(item=>item.period===key);
          const paid=sum(rows.filter(item=>item.kind==='paid').map(item=>item.amount));
          const planned=sum(rows.filter(item=>item.kind==='planned').map(item=>item.amount));
          const used=sum(matching.filter(item=>item.period&&item.period<=key).map(item=>item.amount));
          return h('button',{class:'ng-fx-allocation-method',type:'button',onclick:()=>{
            modal.close();openSpending(method,key,opener,activeOnly);
          }},h('span',{},periodLabel(key)),money(paid,'HKD'),money(planned,'HKD'),money(full.total-used,'HKD'));
        })):null;
      const reservations=paymentIdentity(method.label)===paymentIdentity('HKD Reserved Funds')?budget.reservations.filter(item=>!period||item.period===period):[];
      const actual=matching.filter(item=>item.kind==='paid'&&(!period||item.period===period));
      if(document.querySelector('dialog[open]'))return;
      const headerTitle=(method.display??method.label)+' · '+(period?periodLabel(period):tr('All months'));
      const title=h('h2',{id:'ng-fx-spending-title'},headerTitle);
      const total=h('div',{class:'ng-fx-breakdown-total'},full?h('div',{},h('small',{},tr('Full allocation')),h('strong',{},money(full.total,'HKD'))):null,h('div',{},h('small',{},tr('Planned spending')),
        ...allocation.totals.map(item=>h('strong',{},money(item.amount,item.currency))),
        !allocation.totals.length?h('strong',{},'—'):null));
      const singleCurrency=allocation.currencies.length===1?allocation.currencies[0]:null;
      const extraCurrency=singleCurrency&&!['EUR','HKD'].includes(singleCurrency);
      const values=(eur,hkd,native,tag='span')=>[h(tag,{},amount(eur)),h(tag,{},amount(hkd)),extraCurrency?h(tag,{},amount(native)):null];
      const amountRow=(group)=>h('div',{class:'ng-fx-breakdown-row'},
        h('div',{class:'ng-fx-breakdown-name'},h('strong',{},ledger.records.find(row=>row.id===group.budget_record_id)?.data.description??group.description),
          !period||!singleCurrency?h('small',{class:'ng-fx-breakdown-periods'},...group.rows.map(row=>h('span',{},periodLabel(row.period),' · ',amount(cents(row.amount)), ' ',row.currency))):null),
        ...values(group.eur,group.hkd,group.native));
      const missingRow=month=>h('div',{class:'ng-fx-breakdown-row ng-fx-breakdown-missing'},h('div',{},h('strong',{},tr('Breakdown not provided')),
        h('small',{},periodLabel(month.period),' · ',money(cents(month.amount),month.currency))),...values(month.currency==='EUR'?cents(month.amount):null,month.currency==='HKD'?cents(month.amount):null,cents(month.amount)));
      const modal=h('dialog',{class:'ng-workie-surface ng-fx-breakdown','aria-labelledby':title.id,lang:ledger.settings.language},
        h('header',{},h('div',{},title,h('p',{},tr('Actual payments and planned spending are shown separately.'))),
          h('button',{type:'button',class:'ng-fx-breakdown-close','aria-label':tr('Close'),onclick:()=>modal.close()},'×')),
        total,!period&&allocation.unrecorded.length?h('p',{class:'ng-caption'},tr('Some months have no recorded allocation. Totals include recorded amounts only.')):null,allocation.duplicate?h('p',{class:'ng-caption ng-fx-duplicate-warning'},tr('Duplicate payment method entries — check the saved plan.')):null,
        h('div',{class:'ng-fx-breakdown-scroll'},
          monthly,
          reservations.length?h('section',{class:'ng-fx-method-actual'},h('h3',{},tr('Emergency reserve earmarked')),...reservations.map(item=>h('div',{class:'ng-fx-actual-entry'},h('span',{},item.description),money(cents(item.amount),'HKD')))):null,
          actual.length?h('section',{class:'ng-fx-method-actual'},h('h3',{},tr('Recorded payments')),
            ...actual.map(item=>h('div',{class:'ng-fx-actual-entry'},h('span',{},ledger.records.find(row=>row.id===item.id)?.data.description??tr('Recorded payment'),
              item.period?h('small',{},periodLabel(item.period)):null),money(item.amount,'HKD')))):null,
          h('div',{class:'ng-fx-breakdown-list'+(extraCurrency?' ng-fx-breakdown-extra':'')},
            h('div',{class:'ng-fx-breakdown-row ng-fx-breakdown-head'},h('span',{},tr('Budget item')),h('span',{},tr('EUR equivalent')),h('span',{},'HKD'),extraCurrency?h('span',{},singleCurrency):null),
            ...allocation.groups.map(amountRow),...allocation.missing.map(missingRow),
            !allocation.items.length&&!allocation.missing.length?h('p',{class:'ng-caption ng-fx-breakdown-empty'},tr(allocation.unrecorded.length?'Spending not recorded':'No planned spending')):null,
            h('footer',{class:'ng-fx-breakdown-footer ng-fx-breakdown-row'},h('strong',{},tr('Total')),...values(allocation.eur,allocation.hkd,allocation.total,'strong')))));
      modal.addEventListener('close',()=>{modal.remove();if(opener?.isConnected&&!document.querySelector('dialog[open]'))opener.focus({preventScroll:true});},{once:true});
      modal.addEventListener('click',event=>{
        if(event.target!==modal)return;
        const rect=modal.getBoundingClientRect();
        if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)modal.close();
      });
      document.body.append(modal);modal.showModal();
    };
    const openFlow=(step,opener)=>{
      const title=tr(step.kind==='exchange'?'FX to':step.kind==='out'?'HKD payments and settlements':'Other money in')+' · '+tr(step.label);
      const modal=h('dialog',{class:'ng-workie-surface ng-fx-breakdown','aria-label':title},
        h('header',{},h('h2',{},title),h('button',{type:'button',class:'ng-fx-breakdown-close','aria-label':tr('Close'),onclick:()=>modal.close()},'×')),
        h('div',{class:'ng-fx-breakdown-total'},h('div',{},h('small',{},tr('Total')),h('strong',{},money(Math.abs(step.amount),'HKD')))),
        h('div',{class:'ng-fx-breakdown-scroll'},...overview.months.flatMap(month=>month.steps.filter(item=>item.kind===step.kind&&paymentIdentity(item.label)===paymentIdentity(step.label)&&item.currency===step.currency)
          .map(item=>h('div',{class:'ng-fx-actual-entry'},h('span',{},periodLabel(month.period),...(month.row.data.actions??[]).filter(a=>step.kind==='exchange'?a.kind==='EXCHANGE'&&a.currency===(step.currency??'EUR')&&paymentIdentity(a.method)===paymentIdentity(step.label):step.kind==='out'?a.currency==='HKD'&&(a.kind==='PAY'&&paymentIdentity(a.method)===paymentIdentity(step.label)||a.kind==='REPAY'&&paymentIdentity(a.method+' repayment')===paymentIdentity(step.label)):a.currency==='HKD'&&['REFUND','FUNDING'].includes(a.kind)&&paymentIdentity(a.method)===paymentIdentity(step.label)).map(a=>h('small',{},a.description+' · '+money(cents(a.amount),a.currency).textContent))),h('span',{},item.foreign!=null?money(item.foreign,item.currency??'EUR'):item.eur!==null?money(item.eur,'EUR'):null,' ',money(Math.abs(item.amount),'HKD')))))));
      modal.addEventListener('close',()=>{modal.remove();opener?.focus({preventScroll:true});},{once:true});
      document.body.append(modal);modal.showModal();
    };
    const allocationPanel=paymentBudgetView({budget,h,tr,money,auditAllocation,button,onMethod:(method,opener)=>openSpending(method,null,opener,true)});
    overviewView=fundingOverviewView({summary:overview,h,tr,money,periodLabel,compactDate,allocationPanel,onFlow:openFlow,
      onSelect:key=>showMonth(key)});
    const methodHeader=method=>({label:displayLabel(method),node:method.currencies.length?
      h('button',{type:'button',class:'ng-fx-spending-link ng-fx-method-heading',
        'aria-label':headerAria(method),onclick:event=>openSpending({...method,display:displayLabel(method)},null,event.currentTarget)},displayLabel(method)):
      h('span',{},displayLabel(method))});
    const compactMoney=(value,currency)=>value==null?unrecordedValue(h,tr):
      (currency==='EUR'?'€':currency==='HKD'?'HK$':currency+' ')+amount(value);
    const monthlyRows=months.map(({row,total,projected})=>{
      const data=row.data;
      const monthButton=button(periodLabel(data.period),()=>{
        showMonth(data.period);
      },'tertiary');
      monthButton.classList.add('ng-fx-month-open');
      monthButton.setAttribute('aria-haspopup','dialog');
      return [h('div',{class:'ng-fx-month-heading'},monthButton,rowActions(null,row)),
        h('button',{type:'button',class:'ng-fx-spending-link ng-fx-number-link',onclick:event=>showMonth(data.period,event.currentTarget)},compactMoney(total,'EUR'),...(data.exchange_allocations??[]).filter(x=>!['EUR','HKD'].includes(x.currency)).map(x=>h('small',{},compactMoney(cents(x.amount),x.currency)))),
        ...columns.map(method=>{
          if(method.reserve)return h('button',{type:'button',class:'ng-fx-spending-link ng-fx-number-link',onclick:event=>showMonth(data.period,event.currentTarget,'HKD Reserved Funds')},compactMoney(cents(data.reserve_hkd),'HKD'));
          const balances=projected.filter(item=>paymentIdentity(item.name??item.label)===method.key);
          const entries=(data.spending??[]).filter(item=>paymentIdentity(item.label)===method.key);
          const duplicate=balances.some((entry,index)=>balances.slice(0,index).some(previous=>previous.currency===entry.currency))||entries.some((entry,index)=>entries.slice(0,index).some(previous=>previous.currency===entry.currency));
          const mobileHeading=method.currencies.length?h('button',{type:'button',class:'ng-fx-spending-all-mobile',
            'aria-label':headerAria(method),onclick:event=>{event.stopPropagation();openSpending({...method,display:displayLabel(method)},null,event.currentTarget);}},displayLabel(method),' ↗'):
            h('span',{class:'ng-fx-spending-all-mobile'},displayLabel(method));
          const balance=method.holding?h('div',{class:'ng-fx-method-balance'},
            balances.length?balances.map(balance=>h('button',{type:'button',class:'ng-fx-spending-link ng-fx-number-link',onclick:event=>showMonth(data.period,event.currentTarget,method.label,balance.currency??'EUR')},compactMoney(balance.balance,balance.currency??'EUR'))):compactMoney(null,'EUR')):null;
          const spend=entries.map(item=>h('button',{type:'button',class:'ng-fx-spending-link ng-fx-method-spend','data-fx-spending-amount':method.label,
            'aria-label':periodLabel(data.period)+' · '+displayLabel(method)+' · '+item.currency+' · '+tr('Spending breakdown'),
            onclick:event=>{event.stopPropagation();selectMonth(data.period);openSpending({...method,currency:item.currency,display:displayLabel(method)},data.period,event.currentTarget);}},
            method.holding?h('small',{},tr('Spend'),' '):null,
            h('span',{},compactMoney(cents(item.amount),item.currency)),
            !method.holding?h('small',{},tr('Planned spending')):null));
          const remaining=budget.points.find(point=>point.period===data.period)?.rows.find(item=>item.key===method.key)?.remaining;
          const budgetRemaining=!method.holding&&remaining!=null?h('button',{type:'button',class:'ng-fx-spending-link ng-fx-number-link ng-fx-remaining-method',onclick:event=>openSpending({...method,display:displayLabel(method)},null,event.currentTarget)},h('small',{},tr('Remaining allocation')),compactMoney(remaining,'HKD')):null;
          // Do not infer an unrecorded method balance or spending amount is zero.
          return h('div',{class:'ng-fx-method-cell ng-fx-spending-cell','data-fx-method':method.key},
            mobileHeading,balance,budgetRemaining,...spend,
            !entries.length&&method.currencies.length?h('small',{class:'ng-fx-method-missing',title:tr('Spending not recorded'),'aria-label':tr('Spending not recorded')},'—'):null,
            duplicate?h('small',{class:'ng-fx-duplicate-warning'},tr('Duplicate payment method entries — check the saved plan.')):null);
        })];
    });
    if(monthlyRows.length){
      monthlyTable=table('Monthly Funding Projection',['As at','Planned new FX',...columns.map(method=>method.reserve?'HKD Reserved Funds':methodHeader(method))],monthlyRows,true);
      [...monthlyTable.querySelectorAll('tbody tr')].forEach((row,index)=>row.dataset.period=months[index].row.data.period);
    }
    if(months.some(({row})=>row.data.period===lastSelectedFXMonth))selectMonth(lastSelectedFXMonth);
    host.append(h('section',{class:'ng-fx-group',id:'ng-fx-monthly'},
      h('header',{class:'ng-finance-panel-heading'},h('h3',{},tr('Monthly funding')),
        auditAllocation?button(tr('Plan with AI'),auditAllocation,'secondary'):null),
      overviewView.panel,
      (model?.scenarioExcludedTrips??[]).length?h('div',{class:'ng-fx-flow-warning'},tr('Active budget excludes selected trips. Monthly figures are the saved plan until reviewed.')):null,
      monthlyTable?h('section',{class:'ng-fx-month-table-section'},h('header',{},h('h4',{},tr('All month-end balances')),
        months.some(m=>!Array.isArray(m.row.data.actions))?h('small',{},tr('Legacy forecast — review with AI')):null),monthlyTable):
        h('p',{class:'ng-empty'},tr('No monthly exchanges planned.')),
      openingRate?h('p',{class:'ng-caption'},tr('Planning reference')+' · '+openingRate.rate+' HKD / EUR · '+compactDate(openingRate.date)):
        position.projections.some(item=>item.total>0)?h('div',{'data-fx-reference-slot':'missing'},skeleton?.(),
          h('div',{class:'ng-fx-reference-fallback'},h('p',{class:'ng-caption'},tr('Reference unavailable')),retryRate(),button(tr('Add EUR/HKD rate'),rateRecovery,'secondary'))):null));
    const rateLabel=value=>value==null?unrecordedValue(h,tr):
      new Intl.NumberFormat(ledger.settings.language,{maximumFractionDigits:5}).format(value)+' HKD / EUR';
    host.append(h('details',{class:'ng-fx-group',id:'ng-fx-history'},h('summary',{},tr('FX transaction history')),
      h('header',{class:'ng-finance-panel-heading'},button(tr('Record exchange'),()=>editExchange(null),'secondary')),
      group([['Transactions',position.history.length],
        ['Implied HKD cost',money(position.impliedCost,'HKD')],
        ['Actual HKD paid',money(position.actualCost,'HKD')],
        ['Weighted average rate',rateLabel(position.weightedRate),
          position.pricedCount<position.history.length?tr('Based on transactions with known pricing'):null]],'ng-fx-summary'),
      position.history.length?table('FX transaction history',
        ['Actual date','EUR received','Confirmed rate','Implied HKD cost','Actual HKD paid','Transaction fees','Actions'],
        position.history.map(row=>{
          const data=row.data;
          const date=data.date?compactDate(data.date):data.period?compactDate(data.period+'-01',{month:'long',year:'numeric'}):tr('Date unknown');
          return [h('span',{},date,data.observed_on?h('small',{},tr('Observed on')+' '+compactDate(data.observed_on)):null,
            data.provider?h('small',{},data.provider):null,data.note?h('small',{},data.note):null),
            money(cents(data.eur_received),'EUR'),rateLabel(data.rate),money(exchangeImpliedCost(data),'HKD'),money(cents(data.hkd_paid),'HKD'),
            money(cents(data.fee_hkd),'HKD'),h('div',{class:'ng-fx-row-actions'},
              button(tr('Edit exchange'),()=>editExchange(row),'tertiary'),rowActions(null,row))];
        })):h('p',{class:'ng-empty'},tr('No FX transactions recorded.')),
      position.totals.length?h('details',{},h('summary',{},tr('Historical exchange references')),
        group(position.totals.map(row=>[row.data.description,money(cents(row.data.amount),'EUR'),
          [row.data.superseded?tr('Reconciled to transactions'):tr('Reference only'),' · ',compactDate(row.data.as_of),
            row.data.account_id?' · '+(accountName(row.data.account_id)??''):null,row.data.note?' · '+row.data.note:null,
            ' ',recordButton('Edit',row)]]),'ng-fx-summary')):null));
  };
  build(details);
  return h('section',{class:'ng-finance-panel ng-fx-panel','aria-labelledby':'ng-fx-heading'},
    h('header',{class:'ng-finance-panel-heading'},h('h2',{id:'ng-fx-heading'},tr('FX Management'))),
    details);
}
