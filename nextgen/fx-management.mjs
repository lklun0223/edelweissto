import {cents,today} from './ledger.mjs';
import {parseWtp} from './wtp.mjs';

const sum=values=>{
  if(values.some(value=>value===null))return null;
  const total=values.reduce((acc,value)=>acc+value,0);
  return Number.isSafeInteger(total)?total:null;
};

export function fxAllocationEditor({h,button,tr,value,accounts}){
  const rows=h('div',{class:'ng-fx-allocation-inputs'});
  const notify=()=>rows.dispatchEvent(new Event('input',{bubbles:true}));
  const add=item=>{
    const account=h('select',{'aria-label':tr('EUR account'),required:true},h('option',{value:''},tr('Choose…')),
      ...accounts.map(row=>h('option',{value:row.id},row.data.description)));
    account.value=item?.account_id??'';
    const money=(label,amount)=>h('label',{},tr(label),
      h('input',{type:'number',min:0,step:'.01',inputmode:'decimal',value:amount??''}));
    const line=h('div',{class:'ng-form-grid'},account,money('Target',item?.target_eur),money('Opening balance',item?.opening_eur),
      button(tr('Remove'),()=>{line.remove();notify();}));
    rows.append(line);
  };
  for(const item of value??[])add(item);
  const element=h('fieldset',{class:'ng-field ng-fx-allocations-editor'},h('legend',{},tr('Account allocations')),rows,
    button(tr('Add allocation'),()=>{add();notify();}));
  const read=()=>[...rows.children].map(row=>{
    const [account,target,opening]=row.querySelectorAll('select,input');
    return {account_id:account.value,target_eur:target.value===''?null:target.valueAsNumber,
      opening_eur:opening.value===''?null:opening.valueAsNumber};
  });
  return {element,read};
}

export function fxPosition(ledger,rate,asOf=today()){
  const records=ledger.records;
  const plan=records.find(row=>row.entity==='fx_plan')??null;
  const onlyLatest=(id,on=asOf)=>{
    const dates=records.filter(row=>id&&row.entity==='balance'&&row.data.scope==='ACCOUNT'&&row.data.account_id===id&&row.data.as_of<=on);
    const date=dates.map(row=>row.data.as_of).sort().at(-1);
    return !date?null:dates.findLast(row=>row.data.as_of===date);
  };
  const info=plan?.data??{};
  const flexible=info.allocations?.length>0;
  const allocations=flexible?info.allocations:[
    {account_id:info.cash_account_id,target_eur:info.cash_target,opening_eur:info.cash_opening},
    {account_id:info.bank_account_id,target_eur:info.bank_target,opening_eur:info.bank_opening},
  ];
  const destinations=allocations.map(item=>item.account_id);
  const history=records.filter(row=>row.entity==='fx_exchange'&&row.data.date<=asOf)
    .sort((a,b)=>b.data.date.localeCompare(a.data.date));
  const period=history.filter(row=>plan&&row.data.date>info.start_date&&
    (!info.from_account_id||row.data.from_account_id===info.from_account_id)&&destinations.includes(row.data.to_account_id));
  const purchased=destinations.map(id=>id?sum(period.filter(row=>row.data.to_account_id===id).map(row=>cents(row.data.eur_received))):null);
  const targets=allocations.map(item=>cents(item.target_eur));
  const target=sum(targets), converted=sum(purchased);
  const opening=allocations.map(item=>cents(item.opening_eur)??
    (flexible?cents(onlyLatest(item.account_id,info.start_date)?.data.amount):null));
  const remaining=sum(targets.map((value,i)=>value===null||opening[i]===null||purchased[i]===null?null:
    Math.max(0,value-opening[i]-purchased[i])));
  const applied=remaining===null||target===null?null:target-remaining;
  const reserved=cents(info.reserved_hkd);
  const snapshotValue=(id,on)=>{const base=onlyLatest(id,on);return base?{record:base,cents:cents(base.data.amount),asOf:base.data.as_of}:null;};
  const balance=destinations.map(id=>snapshotValue(id));
  const eurAccounts=records.filter(row=>row.entity==='account'&&row.data.currency==='EUR');
  const holdings=eurAccounts.map(row=>({id:row.id,snapshot:snapshotValue(row.id)}));
  const confirmedHoldings=holdings.filter(item=>item.snapshot).map(item=>item.snapshot.cents);
  const totalHoldings=confirmedHoldings.length?sum(confirmedHoldings):null;
  const reserveSnapshot=snapshotValue(info.from_account_id);
  const openingReserve=snapshotValue(info.from_account_id,info.start_date);
  const knownOn=info.start_date&&!flexible?[...destinations.map(id=>snapshotValue(id,info.start_date)),openingReserve]:[];
  const projections=records.filter(row=>row.entity==='fx_projection').sort((a,b)=>a.data.period.localeCompare(b.data.period)).map(row=>{
    const total=cents(row.data.planned_eur);
    const estimate=Number.isFinite(rate?.rate)&&total!==null?Math.round(total*rate.rate):null;
    return {row,total,estimate:Number.isSafeInteger(estimate)?estimate:null};
  });
  const next=projections.find(item=>item.row.data.period>=asOf.slice(0,7)&&item.total>0&&
    (info.start_date==null||item.row.data.period>=info.start_date.slice(0,7)));
  return {plan,history,purchased,converted,target,remaining,applied,reserved,projections,next,balance,reserveSnapshot,knownOn,holdings,totalHoldings,allocations,opening,flexible};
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
  const progress=position.target>0&&position.applied!==null?
    100*position.applied/position.target:null;
  const progressText=progress===null?null:new Intl.NumberFormat(ledger.settings.language==='zh-Hant'?'zh-HK':'en-HK',{
    style:'percent',maximumFractionDigits:2,
  }).format(progress/100);
  const labelSnapshot=snapshot=>snapshot?tr('Snapshot')+' · '+compactDate(snapshot.asOf):null;
  const snapshotActions=(label,id,currency,snapshot)=>id?h('div',{class:'ng-actions'},
    snapshot?recordButton(tr('Edit')+' · '+tr(label),snapshot.record):null,
    editAction(tr('Add balance snapshot')+' · '+tr(label),'Plus','balance',{
      description:accountName(id)??tr(label),scope:'ACCOUNT',account_id:id,currency,as_of:today(),
    })):null;
  const holding=(label,index,key)=>{
    const snapshot=position.balance[index],opening=cents(info[key]);
    return [label,money(snapshot?.cents??opening,'EUR'),labelSnapshot(snapshot)??(opening!==null?tr('Opening balance'):null)];
  };
  const details=h('div',{class:'ng-fx-detail'});
  const build=host=>{
    host.append(h('section',{class:'ng-fx-group',id:'ng-fx-allocation'},
      h('header',{class:'ng-finance-panel-heading'},h('h3',{},tr('Funding targets')),
        position.plan?recordButton('Edit allocation',position.plan):
          editAction('Set allocation','Plus','fx_plan',{description:tr('FX allocation settings'),start_date:today()},{kind:'secondary'})),
      position.plan?group([
        ['Plan start',info.start_date?compactDate(info.start_date):'—'],
        ...(position.flexible?position.allocations.flatMap((item,i)=>[
          [accountName(item.account_id),money(cents(item.target_eur),'EUR'),tr('Funding targets')],
          [accountName(item.account_id),money(position.opening[i],'EUR'),tr('Opening balance')],
        ]):[
          ['EUR Cash target',money(cents(info.cash_target),'EUR'),accountName(info.cash_account_id)],
          ['Citi EUR target',money(cents(info.bank_target),'EUR'),accountName(info.bank_account_id)],
          ['Opening EUR Cash',money(cents(info.cash_opening),'EUR')],
          ['Opening Citi EUR',money(cents(info.bank_opening),'EUR')],
        ]),
        ['HKD Reserved Funds',money(position.reserved,'HKD'),accountName(info.from_account_id)],
        ['EUR exchanged',money(position.converted,'EUR')],
      ],'ng-fx-summary'):h('p',{class:'ng-empty'},tr('Set an allocation or use AI Import to start.')),
      h('div',{class:'ng-actions ng-fx-account-actions'},
        editAction('Add EUR Cash account','Plus','account',{description:'EUR Cash',currency:'EUR',kind:'CASH'}),
        editAction('Add Citi EUR account','Plus','account',{description:'Citi EUR',currency:'EUR',kind:'BANK'}),
        editAction('Add HKD account','Plus','account',{description:'HKD Reserved Funds',currency:'HKD',kind:'BANK'})),
      position.holdings.length?h('section',{class:'ng-fx-holdings'},h('h4',{},tr('Actual EUR holdings')),
        group([['Recorded snapshot total',money(position.totalHoldings,'EUR'),
          position.holdings.some(item=>!item.snapshot)?tr('Some accounts have no saved balance'):null],
          ...position.holdings.map(({id,snapshot})=>[accountName(id),money(snapshot?.cents??null,'EUR'),labelSnapshot(snapshot)])],
          'ng-fx-summary'),
        h('div',{class:'ng-actions'},...position.holdings.map(({id,snapshot})=>snapshotActions(accountName(id),id,'EUR',snapshot)))):null,
      snapshotActions('HKD Reserved Funds',info.from_account_id,'HKD',position.reserveSnapshot)));
    const table=(label,headers,rows)=>h('div',{class:'ng-fx-table-wrap',tabindex:'0','aria-label':tr(label)},
      h('table',{class:'ng-fx-table'},h('thead',{},h('tr',{},...headers.map(text=>h('th',{scope:'col'},tr(text))))),
        h('tbody',{},...rows.map(cells=>h('tr',{},...cells.map((cell,i)=>h(i===0?'th':'td',i===0?{scope:'row'}:{},cell)))))));
    const actual=position.knownOn.some(Boolean)?position.knownOn.map(row=>row?.cents??null):null;
    const months=position.projections.map(item=>item.row.data);
    const points=[];
    for(const data of months){
      if(actual&&!points.some(point=>point.actual)&&data.period>=info.start_date.slice(0,7))
        points.push({values:actual,actual:true});
      points.push({values:[cents(data.cash_eur),cents(data.bank_eur),cents(data.reserve_hkd)]});
    }
    if(actual&&!points.some(point=>point.actual))points.push({values:actual,actual:true});
    const trend=(title,currency,read)=>{
      const marks=points.map((point,index)=>({index,value:read(point.values),actual:point.actual})).filter(point=>point.value!==null);
      if(marks.length<2)return null;
      const max=Math.max(1,...marks.map(point=>point.value));
      const x=point=>7+186*point.index/Math.max(1,points.length-1);
      const y=point=>49-43*point.value/max;
      const ns='http://www.w3.org/2000/svg';
      const plot=document.createElementNS(ns,'svg');
      plot.setAttribute('viewBox','0 0 200 54');plot.setAttribute('aria-hidden','true');
      const forecast=document.createElementNS(ns,'polyline');
      forecast.setAttribute('points',marks.map(point=>x(point)+','+y(point)).join(' '));plot.append(forecast);
      for(const mark of marks){
        const dot=document.createElementNS(ns,'circle');
        dot.setAttribute('cx',x(mark));dot.setAttribute('cy',y(mark));
        dot.setAttribute('r',mark.actual?'3':'1.7');dot.dataset.actual=String(Boolean(mark.actual));plot.append(dot);
      }
      return h('figure',{class:'ng-fx-trend'},h('figcaption',{},tr(title)),plot,
        h('small',{},money(marks[0].value,currency),' → ',money(marks.at(-1).value,currency)));
    };
    const monthlyRows=months.map((data,i)=>{
      const row=position.projections[i].row;
      const reference=data.reference_cost_hkd!=null;
      return [periodLabel(data.period),tr(reference?'Historical reference':'Forecast'),money(cents(data.planned_eur),'EUR'),
        money(cents(data.cash_eur),'EUR'),money(cents(data.bank_eur),'EUR'),
        h('span',{},money(cents(data.reserve_hkd),'HKD'),reference?h('small',{},tr('Historical reference')+' · ',
          money(cents(data.reference_cost_hkd),'HKD'),data.note?' · '+data.note:null):null),
        rowActions('Edit month',row)];
    });
    if(actual){
      const index=months.findIndex(data=>data.period>=info.start_date.slice(0,7));
      monthlyRows.splice(index<0?monthlyRows.length:index,0,[compactDate(info.start_date,{day:'numeric',month:'short',year:'numeric'}),
        tr('Actual snapshot'),money(sum(actual.slice(0,2)),'EUR'),money(actual[0],'EUR'),money(actual[1],'EUR'),money(actual[2],'HKD'),'—']);
    }
    host.append(h('section',{class:'ng-fx-group',id:'ng-fx-monthly'},
      h('header',{class:'ng-finance-panel-heading'},h('h3',{},tr('Monthly Funding Projection')),
        editAction('Add month','Plus','fx_projection',{description:tr('Monthly exchange plan'),period:today().slice(0,7)})),
      months.length?h('div',{class:'ng-fx-trends'},trend('EUR holdings trend','EUR',values=>sum(values.slice(0,2))),
        trend('HKD reserve trend','HKD',values=>values[2])):null,
      openingRate?h('p',{class:'ng-caption'},tr('Planning reference')+' · '+openingRate.rate+' HKD / EUR · '+compactDate(openingRate.date)):
        position.projections.some(item=>item.total>0)?h('div',{'data-fx-reference-slot':'missing'},skeleton?.(),
          button(tr('Add EUR/HKD rate'),rateRecovery,'secondary')):null,
      monthlyRows.length?table('Monthly Funding Projection',['Month','Status','Planned new FX','EUR Cash','Citi EUR','HKD Reserved Funds','Actions'],monthlyRows):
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
      ...(position.flexible?[]:[holding('EUR Cash',0,'cash_opening'),holding('Citi EUR',1,'bank_opening')]),
      ['HKD Reserved Funds',money(position.reserveSnapshot?.cents??position.reserved,'HKD'),
        labelSnapshot(position.reserveSnapshot)??(position.reserved!==null?tr('Funding targets'):null)],
      ['Remaining Planned FX',money(position.remaining??cents(info.remaining_eur),'EUR'),
        position.remaining===null&&info.remaining_eur!=null?tr('Planning reference'):null],
      ['FX progress',progress===null?tr('Not set'):h('span',{class:'ng-fx-progress'},progressText,
        h('progress',{value:progress,max:100,'aria-label':tr('FX progress')}))],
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
