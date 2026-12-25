import {cents,today} from './ledger.mjs';
import {unrecordedValue} from './workspace-skeleton.mjs';
import {fundingChecks} from './fx-funding-check.mjs';

const sum=values=>{
  if(values.some(value=>value===null))return null;
  const total=values.reduce((acc,value)=>acc+value,0);
  return Number.isSafeInteger(total)?total:null;
};

export const fxLegacyFields={
  fx_plan:['cash_account_id','bank_account_id','from_account_id','allocations','cash_target','bank_target','cash_opening','bank_opening','reserved_hkd'],
  fx_projection:['allocations','cash_eur','bank_eur'],
  fx_total:['account_id'],
};

export function fxLabelEditor({h,button,tr,value,spending=false,title}){
  const rows=h('div',{class:'ng-fx-allocation-inputs'});
  const notify=()=>rows.dispatchEvent(new Event('input',{bubbles:true}));
  const add=(item={})=>{
    const label=h('input',{required:true,maxlength:18,value:item.label??'','aria-label':tr('Short label')});
    const amount=h('input',{required:true,type:'number',min:0,step:'.01',inputmode:'decimal',value:item.amount??'','aria-label':tr('Amount')});
    const currency=spending?h('input',{required:true,pattern:'[A-Za-z]{3}',maxlength:3,value:item.currency??'','aria-label':tr('Currency')}):null;
    const line=h('div',{class:'ng-form-grid'},label,amount,currency,button(tr('Remove'),()=>{line.remove();notify();}));
    rows.append(line);
  };
  for(const item of value??[])add(item);
  return {element:h('fieldset',{class:'ng-field ng-fx-allocations-editor'},h('legend',{},tr(title)),rows,
    button(tr('Add amount'),()=>{add();notify();})),
    read:({validate=false}={})=>[...rows.children].map(row=>{
      const [label,amount,currency]=row.querySelectorAll('input');
      if(validate&&[label,amount,currency].some(input=>input&&!input.validity.valid))throw Error(tr('Review the highlighted fields before saving.'));
      return {label:label.value.trim(),amount:amount.valueAsNumber,...(currency?{currency:currency.value.toUpperCase()}:{})};
    })};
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
  const labelled=(rows,key)=>rows.map(item=>({key:item.label.normalize('NFKC').toLowerCase(),name:item.label,[key]:cents(item.amount)}));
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
  const projections=records.filter(row=>row.entity==='fx_projection').sort((a,b)=>a.data.period.localeCompare(b.data.period))
    .map(row=>({row,total:cents(row.data.planned_eur),projected:row.data.holdings?
      labelled(row.data.holdings,'balance'):historic(row.data,true)}));
  const thisMonth=projections.find(item=>item.row.data.period===asOf.slice(0,7))?.total??null;
  return {plan,history,totals,reference,aggregate,converted,target,remaining,projections,allocations,holdings,totalHoldings,thisMonth,
    impliedCost:stated.length?sum(stated.map(({data})=>exchangeImpliedCost(data))):null,
    actualCost:settlements.length?sum(settlements.map(({data})=>cents(data.hkd_paid))):null,
    pricedCount:rated.length,weightedRate:pricedEUR?rated.reduce((total,row)=>total+row.cost,0)/pricedEUR:null};
}

const accountLabel=(item,tr)=>item.name??tr(item.label);
function fundingTimeline({h,tr,ledger,months,holdings,reserveAccount,hasAggregate,periodLabel,money,onSelect}){
  const monthIndex=month=>Number(month.slice(0,4))*12+Number(month.slice(5,7))-1;
  const monthKey=index=>Math.floor(index/12)+'-'+String(index%12+1).padStart(2,'0');
  function series(item,currency,forecast){
    const actual=new Map();
    for(const {data} of ledger.records.filter(row=>row.entity==='balance'&&row.data.as_of<=today()&&
      (item.aggregate?row.data.scope==='FX_HOLDINGS':item.id&&row.data.scope==='ACCOUNT'&&row.data.account_id===item.id)).sort((a,b)=>a.data.as_of.localeCompare(b.data.as_of))){
      actual.set(data.as_of.slice(0,7),{value:cents(data.amount),date:data.as_of});
    }
    return {label:accountLabel(item,tr),currency,actual,forecast};
  }
  const accounts=new Map([...holdings.map(item=>[item.key,item]),...months.flatMap(month=>month.projected.map(item=>[item.key,item]))]);
  const euro=[...accounts.values()].map(item=>series(item,'EUR',new Map(months.flatMap(month=>{
    const value=month.projected.find(entry=>entry.key===item.key)?.balance;
    return value==null?[]:[[month.row.data.period,value]];
  }))));
  if(hasAggregate)euro.push(series({aggregate:true,label:'Recorded EUR holdings'},'EUR',new Map()));
  const reserve=series({id:reserveAccount,label:'HKD Reserved Funds'},'HKD',new Map(months.flatMap(({row})=>
    row.data.reserve_hkd==null?[]:[[row.data.period,cents(row.data.reserve_hkd)]])));
  const keys=[...new Set([...months.map(month=>month.row.data.period),
    ...[...euro,reserve].flatMap(item=>[...item.actual.keys()])])].sort();
  if(!keys.length)return null;
  const start=monthIndex(keys[0]),end=monthIndex(keys.at(-1)),span=end-start;
  const x=month=>span?10+480*(monthIndex(month)-start)/span:250;
  const tickCount=Math.min(7,span);
  const ticks=tickCount?Array.from({length:tickCount+1},(_,i)=>monthKey(start+Math.round(span*i/tickCount))):keys;
  const monthLabel=month=>new Intl.DateTimeFormat(ledger.settings.language==='zh-Hant'?'zh-HK':'en-HK',
    {month:'short',year:'2-digit',timeZone:'UTC'}).format(new Date(month+'-01T00:00:00Z'));
  const periodTitle=h('strong',{'aria-live':'polite'});
  const move=delta=>select(keys[Math.max(0,Math.min(keys.length-1,keys.indexOf(active)+delta))]);
  const previous=h('button',{type:'button','aria-label':tr('Previous month'),onclick:()=>move(-1)},'‹');
  const next=h('button',{type:'button','aria-label':tr('Next month'),onclick:()=>move(1)},'›');
  const views=[];
  const colors=['var(--finance-plot-ink)','var(--finance-paid)','var(--finance-debit)','var(--status-warning)'];
  let active=keys.includes(today().slice(0,7))?today().slice(0,7):keys.at(-1);
  const choose=event=>{
    const bounds=event.currentTarget.getBoundingClientRect();
    const target=start+span*((event.clientX-bounds.left)*500/bounds.width-10)/480;
    select(keys.reduce((closest,key)=>Math.abs(monthIndex(key)-target)<Math.abs(monthIndex(closest)-target)?key:closest));
  };
  const svg=(tag,attrs)=>{
    const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
    return node;
  };
  function chart(label,currency,items){
    const values=items.flatMap(item=>[...item.forecast.values(),...[...item.actual.values()].map(value=>value.value)]);
    if(!values.length)return h('section',{class:'ng-fx-funding-plot'},h('h4',{},tr(label)),unrecordedValue(h,tr));
    const maximum=Math.max(100,...values),power=10**Math.floor(Math.log10(maximum/4));
    const unit=([1,2,2.5,5,10].find(scale=>scale*power>=maximum/4)??10)*power;
    const cap=4*unit,y=value=>108-96*value/cap;
    const plot=svg('svg',{viewBox:'0 0 500 120',preserveAspectRatio:'none','aria-hidden':'true'});
    const labels=h('div',{class:'ng-fx-point-labels','aria-hidden':'true'});
    plot.addEventListener('click',choose);
    const axis=h('div',{class:'ng-fx-value-axis','aria-hidden':'true'},
      ...Array.from({length:5},(_,i)=>h('span',{},((4-i)*unit/100).toLocaleString(ledger.settings.language,
        {notation:cap>=1e7?'compact':'standard'}))));
    for(let i=0;i<5;i++)plot.append(svg('line',{class:'ng-fx-grid-line',x1:10,x2:490,y1:y(i*unit),y2:y(i*unit)}));
    const cursor=svg('line',{class:'ng-fx-chart-cursor',y1:12,y2:108});
    plot.append(cursor);
    items.forEach((item,index)=>{
      const color=colors[index%colors.length];
      for(const [points,forecast] of [[new Map([...item.actual].map(([key,entry])=>[key,entry.value])),false],[item.forecast,true]]){
        if(!points.size)continue;
        const entries=[...points].sort(([a],[b])=>a.localeCompare(b));
        let segment=[];
        const trace=()=>{
          if(segment.length>1)plot.append(svg('polyline',{class:forecast?'ng-fx-chart-forecast':'ng-fx-chart-actual',
            stroke:color,points:segment.join(' ')}));
          segment=[];
        };
        for(const [i,[key,value]] of entries.entries()){
          if(forecast&&i&&monthIndex(key)-monthIndex(entries[i-1][0])>1)trace();
          segment.push(x(key)+','+y(value));
        }
        trace();
        for(const [key,value] of entries){
          const marker=svg('line',{x1:x(key),x2:x(key)+.01,y1:y(value),y2:y(value),stroke:color,
            'stroke-linecap':'round','stroke-width':forecast?9:7});
          plot.append(marker);
          if(forecast)plot.append(svg('line',{x1:x(key),x2:x(key)+.01,y1:y(value),y2:y(value),stroke:'var(--product-surface)',
            'stroke-linecap':'round','stroke-width':4}));
        }
      }
    });
    const details=h('dl',{class:'ng-fx-chart-values'});
    views.push({cursor,details,items,labels,y});
    return h('section',{class:'ng-fx-funding-plot'},h('h4',{},tr(label)+' · '+currency),
      h('div',{class:'ng-fx-funding-plot-grid'},axis,h('div',{class:'ng-fx-chart-area'},plot,labels),h('div',{class:'ng-fx-month-axis','aria-hidden':'true'},
        ...ticks.map(key=>h('span',{},monthLabel(key))))),details);
  }
  function select(key){
    active=key;
    periodTitle.textContent=periodLabel(key);
    previous.disabled=key===keys[0];next.disabled=key===keys.at(-1);
    for(const {cursor,details,items,labels,y} of views){
      cursor.setAttribute('x1',x(key));cursor.setAttribute('x2',x(key));
      const points=items.flatMap((item,index)=>[
        [item.actual.get(key)?.value,false],[item.forecast.get(key),true]
      ].filter(([value])=>value!=null).map(([value,forecast])=>({item,index,value,forecast})));
      details.replaceChildren(...items.map((item,index)=>h('div',{},
        h('dt',{},h('i',{style:'--fx-account-color:'+colors[index%colors.length]}),item.label),
        h('dd',{},...points.filter(point=>point.item===item).map(({value,forecast})=>
          h('span',{},tr(forecast?'Forecast':'Actual snapshot'),' ',money(value,item.currency)))))));
      const occupied=[];
      labels.replaceChildren(...points.sort((a,b)=>y(a.value)-y(b.value)).map(({item,index,value})=>{
        const top=Math.min(90,Math.max(5,y(value)/120*100));
        let offset=top;
        while(occupied.some(v=>Math.abs(v-offset)<15))offset+=15;
        if(offset>92)return null;
        occupied.push(offset);
        return h('span',{class:'ng-fx-point-label',style:'--plot-x:'+x(key)/5+'%;--plot-y:'+offset+'%;--plot-label-color:'+colors[index%colors.length]},
          new Intl.NumberFormat(ledger.settings.language,{maximumFractionDigits:2}).format(value/100));
      }).filter(Boolean));
    }
    onSelect(key);
  }
  const panel=h('section',{class:'ng-fx-timeline'},
    h('div',{class:'ng-fx-timeline-tools'},h('div',{class:'ng-fx-month-navigation'},previous,periodTitle,next),
      h('span',{},h('i',{class:'ng-fx-key-actual'}),tr('Actual snapshot'),' · ',h('i',{class:'ng-fx-key-forecast'}),tr('Forecast'))),
    chart('EUR account balances','EUR',euro),chart('HKD reserve trend','HKD',[reserve]));
  return {panel,select,active};
}

export function fxEntryCard({h,tr,icon,ledger,moneyText,open}){
  const position=fxPosition(ledger);
  const money=value=>value===null?unrecordedValue(h,tr):moneyText(value,'EUR',{native:true});
  const metric=(id,label,value,detail)=>h('span',{class:'ng-prep-fx-metric','data-fx-summary':id},
    h('small',{},tr(label)),h('b',{},money(value)),detail?h('small',{class:'ng-prep-fx-detail'},detail):null);
  const {totalHoldings,aggregate,target,allocations,remaining,converted}=position;
  const targetBreakdown=allocations.map(item=>h('span',{},accountLabel(item,tr)+' · ',money(item.target)));
  return h('button',{type:'button',class:'ng-prep-fx-card','aria-label':tr('FX Management'),
    'aria-describedby':'ng-prep-fx-summary','data-prep-tool':'fx',onclick:open},
    h('span',{class:'ng-prep-fx-heading'},icon('ArrowLeftRight'),h('strong',{},tr('FX Management')),icon('ChevronRight')),
    h('span',{class:'ng-prep-fx-metrics',id:'ng-prep-fx-summary'},
      metric('exchanged','EUR exchanged',converted,position.reference?tr('Reference only')+' · '+position.reference.data.as_of:null),
      metric('month','To exchange this month',position.thisMonth),
      metric('remaining','To exchange before departure',remaining),
      metric('holdings','Recorded EUR holdings',totalHoldings,aggregate?.data.as_of),
      metric('target','Departure EUR target',target,targetBreakdown.length?h('span',{class:'ng-prep-fx-targets'},...targetBreakdown):null)));
}

export function fxManagement({ledger,openingRate,h,tr,moneyText,compactDate,editAction,button,edit,editExchange,rateRecovery,retryRate,remove,skeleton}){
  const position=fxPosition(ledger,openingRate),info=position.plan?.data??{};
  const accountName=id=>ledger.records.find(row=>row.id===id)?.data.description;
  const money=(value,currency)=>value===null?unrecordedValue(h,tr):moneyText(value,currency,{native:true});
  const group=(entries,className)=>h('dl',{class:className},...entries.map(([label,value,detail])=>
    h('div',{},h('dt',{},tr(label)),h('dd',{},value),detail?h('small',{},detail):null)));
  const periodLabel=month=>compactDate(month+'-01',{month:'long',year:'numeric'});
  const recordButton=(label,row)=>button(tr(label),()=>edit(row.entity,row),'tertiary');
  const rowActions=(label,row)=>h('div',{class:'ng-fx-row-actions'},label?recordButton(label,row):null,
    h('details',{'data-action-menu':true},h('summary',{class:'ng-icon-action','aria-label':tr('More actions')+' · '+row.data.description},'…'),
      h('div',{class:'workie-action-popup',popover:'manual'},button(tr('Delete'),()=>remove(row),'danger'))));
  const labelSnapshot=snapshot=>snapshot?tr('Snapshot')+' · '+compactDate(snapshot.asOf):null;
  const details=h('div',{class:'ng-fx-detail'});
  const build=host=>{
    host.append(h('section',{class:'ng-fx-group',id:'ng-fx-allocation'},
      h('header',{class:'ng-finance-panel-heading'},h('h3',{},tr('Funding targets')),
        position.plan?recordButton('Edit allocation',position.plan):
          editAction('Set allocation','Plus','fx_plan',{description:tr('FX allocation settings')},{kind:'secondary'})),
      position.plan?group([
        ['Departure EUR target',money(position.target,'EUR')],
        ...position.allocations.map(item=>[accountLabel(item,tr),money(item.target,'EUR')]),
        ...(info.reserved_hkd!=null?[['HKD Reserved Funds',money(cents(info.reserved_hkd),'HKD')]]:[]),
      ],'ng-fx-summary'):null,
      h('div',{class:'ng-actions'},position.aggregate?recordButton('Edit total holdings',position.aggregate):
        editAction('Record total holdings','Plus','balance',{description:tr('Actual EUR holdings'),scope:'FX_HOLDINGS',currency:'EUR',as_of:today()})),
      info.start_date||info.allocations?.some(item=>item.opening_eur!=null)||info.cash_opening!=null||info.bank_opening!=null?
        h('details',{},h('summary',{},tr('Historical plan details')),group([
          ...(info.start_date?[['Plan start',compactDate(info.start_date)]]:[]),
          ...((info.allocations?.length?info.allocations.map(item=>[accountName(item.account_id)??'EUR balance',item.opening_eur]):
            [['EUR Cash',info.cash_opening],['EUR Bank',info.bank_opening]]).filter(([,value])=>value!=null)
              .map(([label,value])=>[label,money(cents(value),'EUR'),tr('Opening balance')]))
        ],'ng-fx-summary')):null,
      position.holdings.length?h('details',{},h('summary',{},tr('Historical balance references')),
        group(position.holdings.map(item=>[item.name,money(item.snapshot.cents,'EUR'),labelSnapshot(item.snapshot)]),'ng-fx-summary')):null));
    const table=(label,headers,rows,compact=false)=>h('div',{class:'ng-fx-table-wrap'+(compact?' ng-fx-month-table':''),tabindex:'0','aria-label':tr(label)},
      h('table',{class:'ng-fx-table',role:'table'},h('thead',{role:'rowgroup'},h('tr',{role:'row'},
        ...headers.map(text=>h('th',{scope:'col',role:'columnheader'},tr(text))))),
        h('tbody',{role:'rowgroup'},...rows.map(cells=>h('tr',{role:'row'},...cells.map((cell,i)=>h(i===0?'th':'td',
          i===0?{scope:'row',role:'rowheader'}:{role:'cell','data-label':compact?tr(headers[i]):null},cell)))))));
    const months=position.projections;
    let monthlyTable;
    const checks=fundingChecks(ledger.records);
    const actionPanel=h('section',{class:'ng-fx-month-funding','aria-live':'polite'});
    const statusLabel=check=>check?.status==='balanced'?'Monthly funding reconciled':
      check?.status==='discontinuity'?'Opening does not match previous month':check?.status==='mismatch'?'Funding does not balance':'Funding not reconciled — opening or flows missing';
    function renderFunding(key){
      const row=months.find(item=>item.row.data.period===key)?.row;
      if(!row){actionPanel.replaceChildren();return;}
      const check=checks.get(row.id),data=row.data;
      const headings=h('div',{class:'ng-fx-funding-heading'},
        h('h4',{},periodLabel(key)+' · '+tr('Monthly funding actions')),
        h('span',{class:check.status==='balanced'?'ng-fx-funding-ok':'ng-fx-funding-pending'},tr(statusLabel(check))));
      const flowGroup=(currency,opening,fx,closing)=>group([
        ['Opening balance',money(cents(opening),currency)],
        ...(currency==='HKD'?[['Estimated HKD exchange cost',money(cents(fx),currency)]]:[['Planned new FX',money(cents(fx),currency)]]),
        ...(data.funding_in??[]).filter(item=>item.currency===currency).map(item=>['+ '+item.label,money(cents(item.amount),currency)]),
        ...(data.funding_out??[]).filter(item=>item.currency===currency).map(item=>['− '+item.label,money(cents(item.amount),currency)]),
        ['Closing balance',money(closing,currency)]
      ],'ng-fx-flow-lines');
      const month=months.find(item=>item.row.id===row.id);
      const eur=month.projected.length?sum(month.projected.map(item=>item.balance)):null;
      const inner=h('div',{class:'ng-fx-flow-grid'},
        h('section',{},h('strong',{},'EUR'),flowGroup('EUR',data.opening_eur,data.planned_eur,eur)),
        h('section',{},h('strong',{},tr('HKD Reserved Funds')),flowGroup('HKD',data.opening_hkd,data.fx_cost_hkd,cents(data.reserve_hkd))));
      const hasBridge=data.opening_eur!=null||data.opening_hkd!=null||data.funding_in||data.funding_out;
      actionPanel.replaceChildren(...[headings,hasBridge?inner:
        h('p',{class:'ng-caption'},tr('This forecast has balances only. Add a funding bridge before using it as an action plan.')),
        data.opening_as_of?h('p',{class:'ng-caption'},tr('Opening balance date')+' · '+compactDate(data.opening_as_of)):null,
        data.note?h('p',{class:'ng-caption'},data.note):null].filter(Boolean));
    }
    const timeline=fundingTimeline({h,tr,ledger,months,holdings:position.holdings,reserveAccount:info.from_account_id,hasAggregate:Boolean(position.aggregate),
      periodLabel,money,onSelect:key=>{
        for(const row of monthlyTable?.querySelectorAll('tr[data-period]')??[])
          row.toggleAttribute('data-selected',row.dataset.period===key);
        renderFunding(key);
      }});
    const holdingColumns=[...new Map(months.flatMap(month=>month.projected).map(item=>[item.key,item])).values()];
    const spendingColumns=[...new Map(months.flatMap(({row})=>(row.data.spending??[]).map(item=>[item.label.toLowerCase()+'|'+item.currency,item]))).values()];
    const monthlyRows=months.map(({row,total,projected})=>{
      const data=row.data,reference=data.reference_cost_hkd!=null;
      const monthButton=button(periodLabel(data.period),()=>edit('fx_projection',row),'tertiary');
      monthButton.classList.add('ng-fx-month-open');
      return [h('div',{class:'ng-fx-month-heading'},monthButton,rowActions(null,row)),
        money(total,'EUR'),...holdingColumns.map(column=>money(projected.find(item=>item.key===column.key)?.balance??null,'EUR')),
        h('span',{},money(cents(data.reserve_hkd),'HKD'),reference?h('small',{},tr('Historical reference')+' · ',
          money(cents(data.reference_cost_hkd),'HKD'),data.note?' · '+data.note:null):null),
        ...spendingColumns.map(column=>{
          const item=data.spending?.find(item=>item.label.toLowerCase()===column.label.toLowerCase()&&item.currency===column.currency);
          return money(item?cents(item.amount):null,column.currency??'HKD');
        })];
    });
    if(monthlyRows.length){
      monthlyTable=table('Monthly Funding Projection',['Month','Planned new FX',...holdingColumns.map(item=>accountLabel(item,tr)),
        'HKD Reserved Funds',...spendingColumns.map(item=>item.label+(item.currency?' · '+item.currency:''))],monthlyRows,true);
      [...monthlyTable.querySelectorAll('tbody tr')].forEach((row,index)=>{
        const period=months[index].row.data.period;
        row.dataset.period=period;
        row.onclick=()=>timeline?.select(period);
        row.onfocusin=()=>timeline?.select(period);
      });
      if(timeline)timeline.select(timeline.active);else renderFunding(months[0].row.data.period);
    }
    host.append(h('section',{class:'ng-fx-group',id:'ng-fx-monthly'},
      h('header',{class:'ng-finance-panel-heading'},h('h3',{},tr('Monthly Funding Projection')),
        editAction('Add month','Plus','fx_projection',{description:tr('Monthly exchange plan'),period:today().slice(0,7)})),
      timeline?.panel,
      openingRate?h('p',{class:'ng-caption'},tr('Planning reference')+' · '+openingRate.rate+' HKD / EUR · '+compactDate(openingRate.date)):
        position.projections.some(item=>item.total>0)?h('div',{'data-fx-reference-slot':'missing'},skeleton?.(),
          h('div',{class:'ng-fx-reference-fallback'},h('p',{class:'ng-caption'},tr('Reference unavailable')),
            retryRate(),button(tr('Add EUR/HKD rate'),rateRecovery,'secondary'))):null,
      monthlyTable?h('p',{class:'ng-caption'},tr('Method spending is a recommendation, not another balance. The HKD reserve covers both exchange and card repayment.')):null,
      monthlyTable??h('p',{class:'ng-empty'},tr('No monthly exchanges planned.')),
      monthlyTable?actionPanel:null));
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
          const date=data.date?compactDate(data.date):data.period?periodLabel(data.period):tr('Date unknown');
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
    group([['EUR exchanged',money(position.converted,'EUR'),position.reference?tr('Reference only')+' · '+compactDate(position.reference.data.as_of):null],
      ['To exchange this month',money(position.thisMonth,'EUR')],
      ['To exchange before departure',money(position.remaining,'EUR')],
      ],
    'ng-fx-summary ng-fx-overview'),group([['Recorded EUR holdings',money(position.totalHoldings,'EUR'),position.aggregate?compactDate(position.aggregate.data.as_of):null]],'ng-fx-holdings-summary ng-fx-summary'),details);
}
