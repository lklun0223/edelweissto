import {cents,today} from './ledger.mjs';
import {parseWtp} from './wtp.mjs';

const sum=values=>{
  if(values.some(value=>value===null))return null;
  const total=values.reduce((acc,value)=>acc+value,0);
  return Number.isSafeInteger(total)?total:null;
};

export const fxLegacyFields={
  fx_plan:['cash_account_id','bank_account_id','cash_target','bank_target','cash_opening','bank_opening'],
  fx_projection:['cash_eur','bank_eur'],
};

export function fxAllocationEditor({h,button,tr,value,accounts,projection=false}){
  const columns=projection?[['balance_eur','Projected month-end balance']]:
    [['target_eur','Target'],['opening_eur','Opening balance']];
  const rows=h('div',{class:'ng-fx-allocation-inputs'});
  const notify=()=>rows.dispatchEvent(new Event('input',{bubbles:true}));
  const add=item=>{
    const account=h('select',{'aria-label':tr('EUR account'),required:true},h('option',{value:''},tr('Choose…')),
      ...accounts.map(row=>h('option',{value:row.id},row.data.description)));
    account.value=item?.account_id??'';
    const money=(label,amount)=>h('label',{},tr(label),
      h('input',{type:'number',min:0,step:'.01',inputmode:'decimal',value:amount??''}));
    const line=h('div',{class:'ng-form-grid'},account,...columns.map(([key,label])=>money(label,item?.[key])),
      button(tr('Remove'),()=>{line.remove();notify();}));
    rows.append(line);
  };
  for(const item of value??[])add(item);
  const element=h('fieldset',{class:'ng-field ng-fx-allocations-editor'},h('legend',{},tr(projection?'Projected EUR balances':'Account allocations')),rows,
    accounts.length?button(tr(projection?'Add projected balance':'Add allocation'),()=>{add();notify();}):
      h('p',{class:'ng-caption'},tr('Add a EUR account before assigning amounts.')));
  const read=({validate=false}={})=>[...rows.children].map(row=>{
    const [account,...amounts]=row.querySelectorAll('select,input');
    if(validate&&(!account.validity.valid||amounts.some(input=>!input.validity.valid)))
      throw Error(tr('Review the highlighted fields before saving.'));
    return {account_id:account.value,...Object.fromEntries(columns.map(([key],i)=>
      [key,amounts[i].value===''?null:amounts[i].valueAsNumber]))};
  });
  return {element,read};
}

export function fxPosition(ledger,rate,asOf=today()){
  const records=ledger.records;
  const plan=records.find(row=>row.entity==='fx_plan')??null;
  const accounts=new Map(records.filter(row=>row.entity==='account').map(row=>[row.id,row]));
  const snapshots=new Map();
  for(const row of records)if(row.entity==='balance'&&row.data.scope==='ACCOUNT'&&row.data.as_of<=asOf){
    const {account_id:id,as_of:date,amount}=row.data;
    if(!snapshots.has(id)||snapshots.get(id).asOf<=date)snapshots.set(id,{record:row,cents:cents(amount),asOf:date});
  }
  const account=(id,label,key=id)=>({id,name:accounts.get(id)?.data.description??null,label,key});
  const legacy={
    cash:account(plan?.data.cash_account_id,'Cash',plan?.data.cash_account_id||'legacy-cash'),
    bank:account(plan?.data.bank_account_id,'Bank account',plan?.data.bank_account_id||'legacy-bank'),
  };
  const info=plan?.data??{};
  const history=records.filter(row=>row.entity==='fx_exchange'&&row.data.date<=asOf)
    .sort((a,b)=>b.data.date.localeCompare(a.data.date));
  const byDestination=new Map();
  for(const row of history){
    const id=row.data.to_account_id;
    if(!byDestination.has(id))byDestination.set(id,[]);
    byDestination.get(id).push(row);
  }
  const exchanges=(id,include)=>sum((byDestination.get(id)??[])
    .filter(row=>include(row.data.date)).map(row=>cents(row.data.eur_received)));
  const targets=info.allocations?.length?info.allocations.map(item=>({
    ...account(item.account_id,'EUR account'),target:cents(item.target_eur),opening:cents(item.opening_eur),
  })):Object.entries(legacy).flatMap(([slot,item])=>
    item.id||info[slot+'_target']!=null||info[slot+'_opening']!=null?
      [{...item,target:cents(info[slot+'_target']),opening:cents(info[slot+'_opening'])}]:[]);
  const allocations=targets.map(item=>{
    const snapshot=snapshots.get(item.id);
    const useSnapshot=snapshot&&(item.opening===null||snapshot.asOf>=info.start_date);
    // A dated snapshot covers that whole day. A plan opening is before
    // start-day exchanges and is used until a later balance is recorded.
    const base=useSnapshot?snapshot.cents:item.opening;
    const extra=exchanges(item.id,date=>useSnapshot?date>snapshot.asOf:date>=info.start_date);
    return {...item,remaining:item.target===0?0:item.target===null||!item.id||base===null||extra===null?
      null:Math.max(0,item.target-base-extra)};
  });
  const target=targets.length?sum(targets.map(item=>item.target)):null;
  const remaining=targets.length?sum(allocations.map(item=>item.remaining)):null;
  const applied=remaining===null||target===null?null:target-remaining;
  const destinations=new Set(targets.flatMap(item=>item.id?[item.id]:[]));
  const converted=destinations.size?sum([...destinations].map(id=>exchanges(id,date=>date>=info.start_date))):null;
  const holdings=[...accounts.values()].filter(row=>row.data.currency==='EUR')
    .map(row=>({...account(row.id,'EUR account'),snapshot:snapshots.get(row.id)}));
  const confirmedHoldings=holdings.filter(item=>item.snapshot).map(item=>item.snapshot.cents);
  const totalHoldings=confirmedHoldings.length?sum(confirmedHoldings):null;
  const month=asOf.slice(0,7);
  const projections=records.filter(row=>row.entity==='fx_projection').sort((a,b)=>a.data.period.localeCompare(b.data.period)).map(row=>{
    const total=cents(row.data.planned_eur);
    const estimate=Number.isFinite(rate?.rate)&&total!==null?Math.round(total*rate.rate):null;
    const projected=row.data.allocations?.length?row.data.allocations.map(item=>({...account(item.account_id,'EUR account'),balance:cents(item.balance_eur)})):
      Object.entries(legacy).flatMap(([slot,item])=>row.data[slot+'_eur']!=null?[{...item,balance:cents(row.data[slot+'_eur'])}]:[]);
    return {row,total,projected,estimate:Number.isSafeInteger(estimate)?estimate:null};
  });
  const next=projections.find(item=>item.row.data.period>=month&&item.total>0&&
    (info.start_date==null||item.row.data.period>=info.start_date.slice(0,7)));
  return {plan,history,converted,target,remaining,applied,reserved:cents(info.reserved_hkd),projections,next,allocations,
    reserveSnapshot:snapshots.get(info.from_account_id),holdings,totalHoldings,missingHoldings:holdings.length-confirmedHoldings.length,
    thisMonth:projections.find(item=>item.row.data.period===month)?.total??null,
    remainingReference:cents(info.remaining_eur),progress:target>0&&applied!==null?applied/target:null};
}

const accountLabel=(item,tr)=>item.name??tr(item.label);
const fxPercent=(value,language)=>new Intl.NumberFormat(language==='zh-Hant'?'zh-HK':'en-HK',
  {style:'percent',maximumFractionDigits:1}).format(value);

export function fxEntryCard({h,tr,icon,ledger,moneyText,open}){
  const position=fxPosition(ledger);
  const money=value=>value===null?tr('Not set'):moneyText(value,'EUR',{native:true});
  const metric=(id,label,value,detail)=>h('span',{class:'ng-prep-fx-metric','data-fx-summary':id},
    h('small',{},tr(label)),h('b',{},money(value)),detail?h('small',{class:'ng-prep-fx-detail'},detail):null);
  const {totalHoldings,missingHoldings,holdings,target,allocations,remaining,remainingReference,progress}=position;
  const targetBreakdown=allocations.map(item=>h('span',{},accountLabel(item,tr)+' · ',money(item.target)));
  const pct=progress===null?null:fxPercent(progress,ledger.settings.language);
  return h('button',{type:'button',class:'ng-prep-fx-card','aria-label':tr('FX Management'),
    'aria-describedby':'ng-prep-fx-summary','data-prep-tool':'fx',onclick:open},
    h('span',{class:'ng-prep-fx-heading'},icon('ArrowLeftRight'),h('strong',{},tr('FX Management')),icon('ChevronRight')),
    h('span',{class:'ng-prep-fx-metrics',id:'ng-prep-fx-summary'},
      metric('holdings','Recorded EUR holdings',totalHoldings,missingHoldings?tr(totalHoldings===null||missingHoldings===holdings.length?
        'No saved balance snapshots':'Partial · Some accounts have no saved balance'):null),
      metric('month','Planned exchange this month',position.thisMonth),
      metric('target','Departure EUR target',target,targetBreakdown.length?h('span',{class:'ng-prep-fx-targets'},
        target===null?tr('Some account targets are missing'):null,...targetBreakdown):null),
      metric('remaining','Remaining EUR to exchange',remaining??remainingReference,
        remaining===null?(remainingReference!==null?tr('Planning reference'):
          allocations.length?tr('More balance or target information is needed'):null):null),
      pct===null?null:h('span',{class:'ng-prep-fx-progress'},
        h('small',{},tr('FX progress')+' · '+pct),h('progress',{value:progress,max:1,'aria-label':tr('FX progress')}))));
}

export function fxManagement({ledger,openingRate,h,tr,moneyText,compactDate,editAction,button,edit,rateRecovery,remove,skeleton}){
  const position=fxPosition(ledger,openingRate),info=position.plan?.data??{};
  const accountName=id=>ledger.records.find(row=>row.id===id)?.data.description;
  const money=(value,currency)=>value===null?
    h('span',{class:'workie-missing-value'},tr('Not set')):moneyText(value,currency,{native:true});
  const group=(entries,className)=>h('dl',{class:className},...entries.map(([label,value,detail])=>
    h('div',{},h('dt',{},tr(label)),h('dd',{},value),detail?h('small',{},detail):null)));
  const periodLabel=month=>compactDate(month+'-01',{month:'long',year:'numeric'});
  const recordButton=(label,row)=>button(tr(label),()=>edit(row.entity,row),'tertiary');
  const rowActions=(label,row)=>h('div',{class:'ng-fx-row-actions'},recordButton(label,row),
    h('details',{'data-action-menu':true},h('summary',{class:'ng-icon-action','aria-label':tr('More actions')+' · '+row.data.description},'…'),
      h('div',{class:'workie-action-popup',popover:'manual'},button(tr('Delete'),()=>remove(row),'danger'))));
  const labelSnapshot=snapshot=>snapshot?tr('Snapshot')+' · '+compactDate(snapshot.asOf):null;
  const snapshotActions=(label,id,currency,snapshot)=>id?h('div',{class:'ng-actions'},
    snapshot?recordButton(tr('Edit')+' · '+tr(label),snapshot.record):null,
    editAction(tr('Add balance snapshot')+' · '+tr(label),'Plus','balance',{
      description:accountName(id)??tr(label),scope:'ACCOUNT',account_id:id,currency,as_of:today(),
    })):null;
  const details=h('div',{class:'ng-fx-detail'});
  const build=host=>{
    host.append(h('section',{class:'ng-fx-group',id:'ng-fx-allocation'},
      h('header',{class:'ng-finance-panel-heading'},h('h3',{},tr('Funding targets')),
        position.plan?recordButton('Edit allocation',position.plan):
          editAction('Set allocation','Plus','fx_plan',{description:tr('FX allocation settings'),start_date:today()},{kind:'secondary'})),
      position.plan?group([
        ['Plan start',info.start_date?compactDate(info.start_date):'—'],
        ...position.allocations.map(item=>[accountLabel(item,tr),money(item.target,'EUR'),
          tr('Opening balance')+' · '+(item.opening===null?tr('Not set'):moneyText(item.opening,'EUR',{native:true}))]),
        ['HKD Reserved Funds',money(position.reserved,'HKD'),accountName(info.from_account_id)],
        ['EUR exchanged',money(position.converted,'EUR'),tr('Since plan start')],
      ],'ng-fx-summary'):h('p',{class:'ng-empty'},tr('Set an allocation or use AI Import to start.')),
      h('div',{class:'ng-actions ng-fx-account-actions'},
        editAction('Add EUR account','Plus','account',{currency:'EUR'}),
        editAction('Add HKD account','Plus','account',{currency:'HKD'})),
      position.holdings.length?h('section',{class:'ng-fx-holdings'},h('h4',{},tr('Actual EUR holdings')),
        group([['Recorded snapshot total',money(position.totalHoldings,'EUR'),
          position.missingHoldings?tr(position.totalHoldings===null?'No saved balance snapshots':'Partial · Some accounts have no saved balance'):null],
          ...position.holdings.map(({id,snapshot})=>[accountName(id),money(snapshot?.cents??null,'EUR'),labelSnapshot(snapshot)])],
          'ng-fx-summary'),
        h('div',{class:'ng-actions'},...position.holdings.map(({id,snapshot})=>snapshotActions(accountName(id),id,'EUR',snapshot)))):null,
      snapshotActions('HKD Reserved Funds',info.from_account_id,'HKD',position.reserveSnapshot)));
    const table=(label,headers,rows)=>h('div',{class:'ng-fx-table-wrap',tabindex:'0','aria-label':tr(label)},
      h('table',{class:'ng-fx-table'},h('thead',{},h('tr',{},...headers.map(text=>h('th',{scope:'col'},tr(text))))),
        h('tbody',{},...rows.map(cells=>h('tr',{},...cells.map((cell,i)=>h(i===0?'th':'td',i===0?{scope:'row'}:{},cell)))))));
    const months=position.projections;
    const trend=(label,currency,values,actual)=>{
      if(!values.some(value=>value!==null))return null;
      // Month forecasts follow any dated actual snapshot within that month.
      const points=months.map(({row},i)=>({date:row.data.period+'-end',value:values[i]}));
      if(actual)points.push({date:actual.asOf,value:actual.cents,actual:true});
      points.sort((a,b)=>a.date.localeCompare(b.date));
      const maximum=Math.max(1,...points.map(point=>point.value??0));
      const ns='http://www.w3.org/2000/svg';
      const plot=document.createElementNS(ns,'svg');
      plot.setAttribute('viewBox','0 0 200 54');plot.setAttribute('aria-hidden','true');
      const segment=[];
      function flush(){
        if(segment.length>1){
          const forecast=document.createElementNS(ns,'polyline');
          forecast.setAttribute('points',segment.join(' '));plot.prepend(forecast);
        }
        segment.length=0;
      }
      for(const [index,point] of points.entries()){
        if(point.value===null){flush();continue;}
        const x=7+186*index/Math.max(1,points.length-1),y=49-43*point.value/maximum;
        if(!point.actual)segment.push(x+','+y);
        const dot=document.createElementNS(ns,'circle');
        dot.setAttribute('cx',x);dot.setAttribute('cy',y);
        dot.setAttribute('r',point.actual?'3':'2');dot.dataset.actual=String(Boolean(point.actual));plot.append(dot);
      }
      flush();
      const forecast=values.filter(value=>value!==null);
      return h('figure',{class:'ng-fx-trend'},h('figcaption',{},label),plot,
        h('small',{},tr('Forecast')+' · ',money(forecast[0],currency),forecast.length>1?[' → ',money(forecast.at(-1),currency)]:null),
        actual?h('small',{},tr('Actual snapshot')+' · '+compactDate(actual.asOf)+' · ',money(actual.cents,currency)):null);
    };
    const forecastAccounts=new Map(months.flatMap(month=>month.projected.map(item=>[item.key,item])));
    const trends=Array.from(forecastAccounts.values(),item=>trend(accountLabel(item,tr),'EUR',
      months.map(month=>month.projected.find(entry=>entry.key===item.key)?.balance??null),
      position.holdings.find(entry=>entry.id===item.id)?.snapshot));
    const monthlyRows=months.map(({row,total,projected})=>{
      const data=row.data,reference=data.reference_cost_hkd!=null;
      const breakdown=projected.length?h('dl',{class:'ng-fx-month-balances'},...projected.map(item=>
        h('div',{},h('dt',{},accountLabel(item,tr)),h('dd',{},money(item.balance,'EUR'))))):money(null,'EUR');
      return [periodLabel(data.period),tr(reference?'Historical reference':'Forecast'),money(total,'EUR'),breakdown,
        h('span',{},money(cents(data.reserve_hkd),'HKD'),reference?h('small',{},tr('Historical reference')+' · ',
          money(cents(data.reference_cost_hkd),'HKD'),data.note?' · '+data.note:null):null),
        rowActions('Edit month',row)];
    });
    host.append(h('section',{class:'ng-fx-group',id:'ng-fx-monthly'},
      h('header',{class:'ng-finance-panel-heading'},h('h3',{},tr('Monthly Funding Projection')),
        editAction('Add month','Plus','fx_projection',{description:tr('Monthly exchange plan'),period:today().slice(0,7)})),
      months.length?h('div',{class:'ng-fx-trends'},...trends,
        trend(tr('HKD reserve trend'),'HKD',months.map(({row})=>cents(row.data.reserve_hkd)),position.reserveSnapshot)):null,
      openingRate?h('p',{class:'ng-caption'},tr('Planning reference')+' · '+openingRate.rate+' HKD / EUR · '+compactDate(openingRate.date)):
        position.projections.some(item=>item.total>0)?h('div',{'data-fx-reference-slot':'missing'},skeleton?.(),
          button(tr('Add EUR/HKD rate'),rateRecovery,'secondary')):null,
      monthlyRows.length?table('Monthly Funding Projection',['Month','Status','Planned new FX','Projected EUR balances','HKD Reserved Funds','Actions'],monthlyRows):
        h('p',{class:'ng-empty'},tr('No monthly exchanges planned.'))));
    host.append(h('section',{class:'ng-fx-group',id:'ng-fx-history'},
      h('header',{class:'ng-finance-panel-heading'},h('h3',{},tr('FX transaction history')),
        editAction('Record exchange','Plus','fx_exchange',{description:tr('FX transaction'),date:today(),from_account_id:info.from_account_id})),
      position.history.length?table('FX transaction history',[
        'Actual date','Accounts','Exchanged amount','EUR received','Applied rate','Transaction fees','Actual total cost','Effective rate','Exchange provider','Actions',
      ],position.history.map(row=>{
        const {date,hkd_paid:hkd,eur_received:eur,from_account_id:from,to_account_id:to,fee_hkd:fee,provider,note}=row.data;
        const rate=value=>new Intl.NumberFormat(ledger.settings.language==='zh-Hant'?'zh-HK':'en-HK',{maximumFractionDigits:5}).format(value)+' HKD / EUR';
        const principal=cents(hkd)-(cents(fee)??0);
        return [compactDate(date),accountName(from)+' → '+accountName(to),money(principal,'HKD'),money(cents(eur),'EUR'),
          rate(principal/(100*eur)),money(cents(fee),'HKD'),money(cents(hkd),'HKD'),rate(hkd/eur),
          provider?h('span',{},provider,note?h('small',{},note):null):note??'—',rowActions('Edit exchange',row)];
      })):h('p',{class:'ng-empty'},tr('No FX transactions recorded.'))));
  };
  build(details);
  return h('section',{class:'ng-finance-panel ng-fx-panel','aria-labelledby':'ng-fx-heading'},
    h('header',{class:'ng-finance-panel-heading'},h('h2',{id:'ng-fx-heading'},tr('FX Management'))),
    position.plan||position.projections.length?group([
      ['Departure EUR target',money(position.target,'EUR')],
      ['HKD Reserved Funds',money(position.reserveSnapshot?.cents??position.reserved,'HKD'),
        labelSnapshot(position.reserveSnapshot)??(position.reserved!==null?tr('Funding targets'):null)],
      ['Remaining Planned FX',money(position.remaining??position.remainingReference,'EUR'),
        position.remaining===null&&position.remainingReference!==null?tr('Planning reference'):null],
      ['FX progress',position.progress===null?tr('Not set'):h('span',{class:'ng-fx-progress'},fxPercent(position.progress,ledger.settings.language),
        h('progress',{value:position.progress,max:1,'aria-label':tr('FX progress')}))],
      ['Next planned exchange',position.next?h('span',{},periodLabel(position.next.row.data.period),' · ',tr('Month-end'),' · ',money(position.next.total,'EUR')):tr('Not set')],
    ],'ng-fx-summary'):null,details);
}


// The starter plan uses the existing transfer contract. It can add planning
// and snapshot rows only. Existing account names, dates and plans take priority.
export function starterFxOperations(ledger,source){
  if(ledger.records.some(row=>row.entity==='fx_plan'))throw Error('An FX allocation plan already exists.');
  const batch=parseWtp(source,{asOf:today()});
  const allowed=new Set(['account','balance','fx_plan','fx_projection']);
  if(batch.operations.some(row=>row.op!=='ADD'||!allowed.has(row.entity))||
    batch.operations.filter(row=>row.entity==='fx_plan').length!==1||
    batch.operations.some(row=>row.entity==='balance'&&row.data.scope!=='ACCOUNT'))
    throw Error('Choose a Workie FX starting plan with allocation, account snapshots and monthly projections.');
  const aliases=new Map(),seen=new Set();
  for(const row of batch.operations.filter(item=>item.entity==='account')){
    if(!row.local_ref)throw Error('Every new account in a starting plan needs a local reference.');
    const {description,kind,currency}=row.data,name=description.trim().toLowerCase();
    const signature=JSON.stringify([name,kind,currency]);
    if(seen.has(signature))throw Error('The starting plan repeats an account.');
    seen.add(signature);
    const existing=ledger.records.filter(item=>item.entity==='account'&&item.data.description.trim().toLowerCase()===name&&
      item.data.kind===kind&&item.data.currency===currency);
    if(existing.length>1)throw Error('Multiple matching accounts exist. Review them before importing the FX starting plan.');
    if(existing.length===1)aliases.set('$ref:'+row.local_ref,existing[0].id);
  }
  const snapshots=new Set(ledger.records.filter(row=>row.entity==='balance'&&row.data.scope==='ACCOUNT')
    .map(row=>row.data.account_id+' '+row.data.as_of));
  const periods=new Set(ledger.records.filter(row=>row.entity==='fx_projection').map(row=>row.data.period));
  return batch.operations.flatMap(row=>{
    if(row.entity==='account'&&aliases.has('$ref:'+row.local_ref))return [];
    const data={...row.data};
    for(const key of ['account_id','cash_account_id','bank_account_id','from_account_id'])
      if(aliases.has(data[key]))data[key]=aliases.get(data[key]);
    if(data.allocations)data.allocations=data.allocations.map(item=>({...item,account_id:aliases.get(item.account_id)??item.account_id}));
    if(row.entity==='balance'){
      const key=data.account_id+' '+data.as_of;
      if(snapshots.has(key))return [];
      snapshots.add(key);
    }
    if(row.entity==='fx_projection'){
      if(periods.has(data.period))return [];
      periods.add(data.period);
    }
    return [{...row,data}];
  });
}
