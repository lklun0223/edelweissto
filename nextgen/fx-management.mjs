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
  fx_projection:['allocations','cash_eur','bank_eur'],
  fx_total:['account_id'],
};

export function fxLabelEditor({h,button,tr,value,spending=false,itemised=false,records=[],title}){
  const rows=h('div',{class:'ng-fx-allocation-inputs'});
  const notify=()=>rows.dispatchEvent(new Event('input',{bubbles:true}));
  const validateInputs=(inputs,validate)=>{if(validate&&inputs.some(input=>!input.validity.valid))throw Error(tr('Review the highlighted fields before saving.'));};
  const add=(item={})=>{
    const label=h('input',{required:true,maxlength:18,value:item.label??'','aria-label':tr('Short label'),placeholder:tr('Short label')});
    const amount=h('input',{required:true,type:'number',min:0,step:'.01',inputmode:'decimal',value:item.amount??'','aria-label':tr('Amount'),placeholder:tr('Amount')});
    const currency=spending?h('input',{required:true,pattern:'[A-Za-z]{3}',maxlength:3,value:item.currency??'','aria-label':tr('Currency'),placeholder:'EUR'}):null;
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
  const labelled=(rows,key)=>rows.map(item=>({key:paymentIdentity(item.label),name:item.label,[key]:cents(item.amount)}));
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
  const used=aggregate&&info.used_eur_as_of===aggregate.data.as_of?cents(info.used_eur):null;
  const exchangeTotal=sum([converted,remaining]);
  const usageDifference=converted===null||totalHoldings===null?null:converted-totalHoldings-(used??0);
  return {plan,history,totals,reference,aggregate,converted,target,remaining,projections,allocations,holdings,totalHoldings,thisMonth,used,exchangeTotal,usageDifference,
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
    const matches=month.projected.filter(entry=>entry.key===item.key);
    const value=matches.length===1?matches[0].balance:null;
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
  // Show actual plan months, including gaps, rather than spreading labels evenly over dates.
  const ticks=span<=12?keys:tickCount?Array.from({length:tickCount+1},(_,i)=>monthKey(start+Math.round(span*i/tickCount))):keys;
  const monthLabel=month=>new Intl.DateTimeFormat(ledger.settings.language==='zh-Hant'?'zh-HK':'en-HK',
    {day:'numeric',month:'short',year:'2-digit',timeZone:'UTC'}).format(new Date(monthEnd(month)+'T00:00:00Z'));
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
      ...Array.from({length:5},(_,i)=>h('span',{style:'top:'+y((4-i)*unit)/120*100+'%'},((4-i)*unit/100).toLocaleString(ledger.settings.language,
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
    const markerLabels=items.flatMap((item,index)=>[
      ...[...item.actual].map(([key,entry])=>({key,value:entry.value,forecast:false})),
      ...[...item.forecast].map(([key,value])=>({key,value,forecast:true}))
    ].map(point=>({...point,index}))).sort((a,b)=>x(a.key)-x(b.key)||y(a.value)-y(b.value));
    const number=new Intl.NumberFormat(ledger.settings.language,{maximumFractionDigits:2});
    for(const point of markerLabels){
      point.node=h('span',{class:'ng-fx-point-label','data-month':point.key,style:'--plot-label-color:'+colors[point.index%colors.length]},number.format(point.value/100));
      point.leader=svg('line',{class:'ng-fx-label-leader',stroke:colors[point.index%colors.length]});
      plot.append(point.leader);
      labels.append(point.node);
    }
    // Keep every recorded/forecast point labelled. Fit labels to the real plot,
    // allowing vertical offsets when series meet or multiple values share a month.
    const layout=()=>{
      const width=labels.clientWidth,height=labels.clientHeight;if(!width||!height)return;
      const occupied=[];
      for(const point of markerLabels){
        const node=point.node,w=node.offsetWidth,h=node.offsetHeight;
        const baseX=Math.min(width-w/2,Math.max(w/2,x(point.key)/500*width));
        const baseY=y(point.value)/120*height-h-3;
        let best=null,bestScore=Infinity;
        for(let dx of [0,-18,18,-36,36,-54,54]){
          const left=Math.max(0,Math.min(width-w,baseX+dx-w/2));
          for(let i=0;i<=Math.ceil(height/(h+3));i++){
            for(const sign of i?[1,-1]:[1]){
              const top=Math.min(height-h,Math.max(0,baseY+sign*i*(h+3)));
              if(occupied.some(rect=>left<rect.right+3&&left+w+3>rect.left&&top<rect.bottom+2&&top+h+2>rect.top))continue;
              const score=Math.abs(dx)+Math.abs(top-baseY)*1.1;
              if(score<bestScore){best={left,top,right:left+w,bottom:top+h};bestScore=score;}
            }
          }
        }
        // Dense imported plans remain readable by scrolling the plot instead of suppressing labels.
        best??={left:Math.min(width-w,Math.max(0,baseX-w/2)),top:Math.max(0,Math.min(height-h,baseY))};
        node.style.left=best.left+'px';node.style.top=best.top+'px';
        // Connect displaced labels to the corresponding point without adding visual clutter
        // to labels already immediately above their marker.
        const px=x(point.key)/500*width,py=y(point.value)/120*height;
        const lx=Math.max(best.left+2,Math.min(best.left+w-2,px));
        const ly=Math.max(best.top,Math.min(best.top+h,py));
        for(const [attr,v] of Object.entries({x1:x(point.key),y1:y(point.value),x2:lx/width*500,y2:ly/height*120}))
          point.leader.setAttribute(attr,v);
        point.leader.toggleAttribute('data-displaced',Math.hypot(lx-px,ly-py)>10);
        occupied.push({...best,right:best.left+w,bottom:best.top+h});
      }
    };
    const observer=new ResizeObserver(()=>{if(labels.isConnected)layout();else observer.disconnect();});observer.observe(labels);
    const area=h('div',{class:'ng-fx-chart-area'},plot,labels);
    const scroll=h('div',{class:'ng-fx-plot-scroll',tabindex:'0','aria-label':tr('Timeline')+' · '+tr(label),
      onkeydown:event=>{if(['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();move(event.key==='ArrowLeft'?-1:1);}}},
      h('div',{class:'ng-fx-funding-plot-grid',style:'--fx-plot-min:'+Math.max(440,keys.length*86,Math.min(span,24)*76)+'px'},axis,area,
        h('div',{class:'ng-fx-month-axis','aria-hidden':'true'},...ticks.map(key=>h('span',{style:'left:'+x(key)/5+'%','data-month-tick':key},monthLabel(key))))));
    views.push({cursor,details,items,labels,scroll,area});
    return h('section',{class:'ng-fx-funding-plot'},h('h4',{},tr(label)+' · '+currency),scroll,details);
  }
  function select(key){
    active=key;
    periodTitle.textContent=periodLabel(key);
    previous.disabled=key===keys[0];next.disabled=key===keys.at(-1);
    for(const {cursor,details,items,labels,scroll,area} of views){
      cursor.setAttribute('x1',x(key));cursor.setAttribute('x2',x(key));
      const points=items.flatMap((item,index)=>[
        [item.actual.get(key)?.value,false],[item.forecast.get(key),true]
      ].filter(([value])=>value!=null).map(([value,forecast])=>({item,index,value,forecast})));
      details.replaceChildren(...items.map((item,index)=>h('div',{},
        h('dt',{},h('i',{style:'--fx-account-color:'+colors[index%colors.length]}),item.label),
        h('dd',{},...points.filter(point=>point.item===item).map(({value,forecast})=>
          h('span',{},tr(forecast?'Forecast':'Actual snapshot'),' ',money(value,item.currency)))))));
      for(const label of labels.children)label.toggleAttribute('data-active',label.dataset.month===key);
      for(const tick of scroll.querySelectorAll('[data-month-tick]'))tick.toggleAttribute('data-active',tick.dataset.monthTick===key);
      requestAnimationFrame(()=>{
        if(!scroll.isConnected||active!==key)return;
        const viewport=scroll.getBoundingClientRect(),plotBounds=area.getBoundingClientRect();
        const selected=plotBounds.left+x(key)/500*plotBounds.width;
        if(selected<viewport.left+22||selected>viewport.right-22)
          scroll.scrollLeft+=selected-(viewport.left+viewport.width/2);
      });
    }
    onSelect(key);
  }
  const controls=h('div',{class:'ng-fx-timeline-tools'},h('div',{class:'ng-fx-month-navigation'},previous,periodTitle,next));
  const panel=h('section',{class:'ng-fx-timeline'},h('div',{class:'ng-fx-timeline-tools ng-fx-chart-legend'},
      h('span',{},h('i',{class:'ng-fx-key-actual'}),tr('Actual snapshot'),' · ',h('i',{class:'ng-fx-key-forecast'}),tr('Forecast'))),
    chart('EUR account balances','EUR',euro));
  return {panel,controls,select,active};
}

// Embedded in the budget & allocation overview: no second gross-budget dashboard.
function paymentBudgetView({budget,h,tr,money,auditAllocation,button,onMethod}){
  const palette=['#b9c9b1','#b2c6d3','#ead9a9','#d6b6bc','#c6b9d7','#b7ceca','#d9c8b0'];
  const cap=Math.max(1,budget.gross??0,budget.allocated??0);
  const metrics=h('div',{class:'ng-fx-envelope-metrics'},
    ...[['Recorded payments',budget.paid],['Allocated unpaid costs',budget.allocated-budget.paid],
      [budget.gap!==null&&budget.gap<0?'Allocation exceeds budget':'Not yet allocated',budget.gap===null?null:Math.abs(budget.gap)]].map(([label,value])=>
      h('span',{},h('small',{},tr(label)),h('b',{},money(value,'HKD')))));
  const row=(method,color)=>h('button',{type:'button',class:'ng-fx-allocation-method','data-allocation-method':method.key,
    'aria-label':method.label+' · '+tr('All months'),onclick:event=>onMethod(method,event.currentTarget)},
    h('span',{class:'ng-fx-method-key'},h('i',{style:'--method-color:'+color}),tr(method.label)),
    h('span',{},money(method.paid,'HKD')),h('span',{},money(method.planned,'HKD')),
    h('strong',{},money(method.total,'HKD')));
  const panel=h('div',{class:'ng-fx-allocation-inline'},
    h('h5',{},tr('Allocation by payment method')),
    h('div',{class:'ng-fx-envelope-track ng-fx-allocation-track','aria-hidden':'true'},
      ...budget.methods.filter(method=>method.total>0).map(method=>h('i',{style:'width:'+method.total/cap*100+'%;--method-color:'+palette[budget.methods.indexOf(method)%palette.length]})),
      budget.gap>0?h('i',{class:'ng-fx-envelope-unassigned',style:'width:'+budget.gap/cap*100+'%'}):null),
    metrics,
    h('div',{class:'ng-fx-allocation-head'},h('small',{},tr('Payment method')),h('small',{},tr('Recorded payments')),h('small',{},tr('Still to pay (allocated)')),h('small',{},tr('Full allocation'))),
    ...budget.methods.map((method,i)=>row(method,palette[i%palette.length])),
    h('p',{class:'ng-caption'},tr('Select a payment method for its total, monthly amounts and cost details.')),
    (auditAllocation||budget.gap!==0||budget.unknown.length||budget.conflicts.length||(budget.excludedForecast??[]).length)?
      h('div',{class:'ng-fx-allocation-review'},
        h('p',{class:'ng-caption'},tr('Unallocated is the part of the budget not covered by recorded payments or planned allocations, not a funding shortfall.')),
        auditAllocation?button(tr('Check allocations with AI'),auditAllocation,'secondary'):null,
        h('details',{class:'ng-fx-envelope-audit'},h('summary',{},tr('Check allocation differences')),
          (budget.excludedForecast??[]).length?h('p',{class:'ng-fx-flow-warning'},tr('Excluded trip costs were removed from active allocations; the saved monthly forecast still needs review.'),' · ',String((budget.excludedForecast??[]).length)):null,
          budget.unknown.length||budget.conflicts.length?h('p',{class:'ng-fx-flow-warning'},tr('Allocation needs review. Some amounts are missing or overlap recorded payments; figures are not a verified full budget.')):null,
          h('p',{class:'ng-caption'},tr('Unlinked planned spending'),' · ',money(budget.unlinkedForecast,'HKD')),
          h('p',{class:'ng-caption'},tr('Unlinked spending cannot be matched to specific Budget or Trip items. The list below compares linked allocations only, not actual missing payments.')),
          h('div',{class:'ng-fx-envelope-audit-grid'},h('small',{},tr('Budget item')),h('small',{},tr('Still to pay')),h('small',{},tr('Linked allocation')),h('small',{},tr('Difference')),
            ...budget.differences.flatMap(item=>[h('span',{},item.name),money(item.outstanding,'HKD'),money(item.assigned,'HKD'),money(item.difference,'HKD')])))):null);
  return panel;
}

function fundingOverviewView({summary,h,tr,money,periodLabel,compactDate,onSelect,allocationPanel,onFlow}){
  const signed=(value,currency='HKD')=>value===null?unrecordedValue(h,tr):
    h('span',{},value<0?'− ':value>0?'+ ':'',money(Math.abs(value),currency));
  const metric=(label,value,key)=>h('div',{'data-funding-metric':key},h('small',{},tr(label)),h('strong',{},money(value,'HKD')));
  const shortLabel=step=>step.kind==='exchange'&&step.label!=='Unassigned FX destination'?tr('FX to')+' '+step.label:tr(step.label);
  const max=Math.max(1,...summary.steps.flatMap(step=>[Math.abs(step.before??0),Math.abs(step.after??0)]));
  const min=Math.min(0,...summary.steps.flatMap(step=>[step.before??0,step.after??0]));
  const span=max-min,percent=value=>(value-min)/span*100;
  const waterfall=h('div',{class:'ng-fx-waterfall','aria-label':tr('Budget to reserve waterfall')},
    ...summary.steps.map(step=>{
      const left=percent(Math.min(step.before??0,step.after??0)),width=Math.abs((step.after??0)-(step.before??0))/span*100;
      return h('div',{class:'ng-fx-waterfall-row','data-kind':step.kind,'data-amount':step.amount,'data-after':step.after},
        h('span',{class:'ng-fx-waterfall-label'},['exchange','out','in'].includes(step.kind)?h('button',{type:'button',class:'ng-fx-spending-link',onclick:event=>onFlow(step,event.currentTarget)},shortLabel(step)):h('strong',{},shortLabel(step)),
          step.eur!==null?h('small',{},money(step.eur,'EUR')):null),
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
        position.reference?h('small',{class:'ng-prep-fx-reference'},tr('Reference only')+' · '+position.reference.data.as_of):null)));
}

let allMonthBalancesOpen=false;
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
    const gap=position.target!=null&&position.totalHoldings!=null?Math.max(0,position.target-position.totalHoldings):null;
    const percent=position.exchangeTotal>0&&position.converted!=null?Math.min(100,Math.max(0,position.converted/position.exchangeTotal*100)):null;
    const splitKnown=position.usageDifference!==null&&position.usageDifference>=0&&position.totalHoldings>=0&&position.exchangeTotal>0;
    const segment=(value,type)=>value>0?h('i',{'data-part':type,style:'width:'+value/position.exchangeTotal*100+'%'}):null;
    host.append(h('section',{class:'ng-fx-group ng-fx-goal-dashboard',id:'ng-fx-allocation'},
      h('header',{class:'ng-finance-panel-heading'},h('h3',{},tr('Exchange plan')),
        position.plan?recordButton('Edit allocation',position.plan):
          editAction('Set allocation','Plus','fx_plan',{description:tr('FX allocation settings')},{kind:'secondary'})),
      h('div',{class:'ng-fx-goal-total'},money(position.exchangeTotal,'EUR')),
      h('p',{class:'ng-caption'},tr(position.used!==null&&position.usageDifference===0?'Holdings + confirmed used + remaining exchange':'Cumulative exchanges + remaining exchange')),
      percent!==null?h('div',{class:'ng-fx-goal-track ng-fx-exchange-progress',role:'progressbar','aria-label':tr('Cumulative EUR exchanged'),'aria-valuenow':Math.round(percent),'aria-valuemin':0,'aria-valuemax':100},
        ...(splitKnown?[segment(position.totalHoldings,'held'),segment(position.used,'used'),segment(position.usageDifference,'difference')]:[h('i',{style:'width:'+percent+'%'})])):null,
      h('div',{class:'ng-fx-goal-pair'},
        h('div',{},h('small',{},tr('Recorded EUR holdings')),h('strong',{},money(position.totalHoldings,'EUR')),
          h('div',{class:'ng-fx-goal-meta'},position.aggregate?compactDate(position.aggregate.data.as_of):null,
          position.aggregate?recordButton('Edit total holdings',position.aggregate):
            editAction('Record total holdings','Plus','balance',{description:tr('Actual EUR holdings'),scope:'FX_HOLDINGS',currency:'EUR',as_of:today()}))),
        h('div',{},h('small',{},tr('Confirmed EUR used')),h('strong',{},money(position.used,'EUR'))),
        h('div',{},h('small',{},tr('To exchange before departure')),h('strong',{},money(position.remaining,'EUR')))),
      position.usageDifference!==null&&position.usageDifference!==0?h('p',{class:'ng-caption ng-fx-usage-review'},tr('Unreconciled difference between exchanged, held and confirmed used EUR'),' · ',money(position.usageDifference,'EUR'),'. ',tr('Do not assume this is spending.')):null,
      h('div',{class:'ng-fx-departure-target'},h('div',{},h('small',{},tr('Departure EUR target')),h('strong',{},money(position.target,'EUR'))),
        h('div',{class:'ng-fx-goal-split'},...position.allocations.map(item=>h('span',{},accountLabel(item,tr),' ',money(item.target,'EUR'))))),
      gap!==null&&position.remaining!==null&&gap!==position.remaining?h('p',{class:'ng-fx-flow-warning'},tr('Check planned spending before departure and remaining exchange against the departure target.')):null,
      h('dl',{class:'ng-fx-goal-secondary'},
        h('div',{},h('dt',{},tr('Planned exchange this month')),h('dd',{},money(position.thisMonth,'EUR'))),
        h('div',{},h('dt',{},tr('Planned HKD reserve')),h('dd',{},money(cents(info.reserved_hkd),'HKD'))),
        h('div',{},h('dt',{},tr('Cumulative EUR exchanged')),h('dd',{},money(position.converted,'EUR')),h('small',{},tr('Historical exchange volume, not current holdings')))),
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
        ...headers.map(text=>h('th',{scope:'col',role:'columnheader'},typeof text==='string'?tr(text):text.node)))),
        h('tbody',{role:'rowgroup'},...rows.map(cells=>h('tr',{role:'row'},...cells.map((cell,i)=>h(i===0?'th':'td',
          i===0?{scope:'row',role:'rowheader'}:{role:'cell','data-label':compact?tr(typeof headers[i]==='string'?headers[i]:headers[i].label):null},cell)))))));
    const months=position.projections;
    let monthlyTable,overviewView;
    const overview=fundingOverview(model,months,openingRate?.rate);
    const budget=paymentBudgetOverview(model,months,ledger,openingRate?.rate);
    const checks=fundingChecks(ledger.records);
    const actionPanel=h('section',{class:'ng-fx-month-funding','aria-live':'polite',hidden:true});
    const statusLabel=check=>check?.status==='balanced'?'Monthly funding reconciled':
      check?.status==='discontinuity'?'Opening does not match previous month':check?.status==='mismatch'?'Funding does not balance':'Funding not reconciled — opening or flows missing';
    function renderFunding(key){
      const row=months.find(item=>item.row.data.period===key)?.row;
      if(!row){actionPanel.replaceChildren();actionPanel.hidden=true;return;}
      const check=checks.get(row.id),data=row.data;
      actionPanel.hidden=false;
      overviewView?.select(key);
      for(const control of monthlyTable?.querySelectorAll('.ng-fx-month-open')??[])
        control.setAttribute('aria-expanded',String(control.closest('tr')?.dataset.period===key));
      const headings=h('div',{class:'ng-fx-funding-heading'},
        h('h4',{},tr('Month-end targets')),
        h('span',{class:check.status==='balanced'?'ng-fx-funding-ok':'ng-fx-funding-pending'},tr(statusLabel(check))),recordButton('Edit month',row));
      const split=exchangeSplit(data);
      const breakdown=split.rows.filter(item=>item.hkd!==null||item.eur!==null).map(item=>h('div',{},
        h('span',{},tr('FX to')+' '+item.label),
        h('span',{},item.eur!==null?money(item.eur,'EUR'):unrecordedValue(h,tr),
          ' · ',item.hkd!==null?money(item.hkd,'HKD'):unrecordedValue(h,tr))));
      if(split.unassignedHKD>0||split.unassignedEUR>0)breakdown.push(h('div',{},
        h('span',{},tr('Unassigned FX destination')),h('span',{},split.unassignedEUR!==null?money(split.unassignedEUR,'EUR'):unrecordedValue(h,tr),
          ' · ',split.unassignedHKD!==null?money(split.unassignedHKD,'HKD'):unrecordedValue(h,tr))));
      const flowGroup=(currency,opening,fx,closing)=>group([
        ['Opening balance',money(cents(opening),currency)],
        ...(currency==='HKD'?[['− '+tr('Estimated HKD exchange cost'),money(cents(fx),currency)]]:[['Planned new FX',money(cents(fx),currency)]]),
        ...(data.funding_in??[]).filter(item=>item.currency===currency).map(item=>['+ '+item.label,money(cents(item.amount),currency)]),
        ...(data.funding_out??[]).filter(item=>item.currency===currency).map(item=>['− '+item.label,money(cents(item.amount),currency)]),
        ['Closing balance',money(closing,currency)]
      ],'ng-fx-flow-lines');
      const month=months.find(item=>item.row.id===row.id);
      const eur=month.projected.length?sum(month.projected.map(item=>item.balance)):null;
      const [year,monthNumber]=key.split('-').map(Number);
      const previousPeriod=new Date(Date.UTC(year,monthNumber-2,1)).toISOString().slice(0,7);
      const prior=months.find(item=>item.row.data.period===previousPeriod);
      const previousBalances=prior?.projected??[];
      const inner=h('div',{class:'ng-fx-flow-grid'},
        h('section',{},h('strong',{},'EUR'),flowGroup('EUR',data.opening_eur,data.planned_eur,eur)),
        h('section',{},h('strong',{},tr('HKD Reserved Funds')),flowGroup('HKD',data.opening_hkd,data.fx_cost_hkd,cents(data.reserve_hkd))));
      const hasBridge=data.opening_eur!=null||data.opening_hkd!=null||data.funding_in||data.funding_out;
      const showTarget=(label,item,opener)=>{
        const lookup=paymentIdentity(label),priorBalance=previousBalances.find(value=>paymentIdentity(value.name??value.label)===lookup)?.balance??null;
        const purchases=(data.spending??[]).filter(value=>paymentIdentity(value.label)===lookup&&value.currency==='EUR');
        const spent=purchases.length?sum(purchases.map(value=>cents(value.amount))):null;
        const net=item?.balance!=null&&priorBalance!==null&&spent!==null?item.balance-priorBalance+spent:null;
        const title=tr(label)+' · '+periodLabel(key);
        const modal=h('dialog',{class:'ng-workie-surface ng-fx-breakdown','aria-label':title},
          h('header',{},h('h2',{},title),h('button',{type:'button',class:'ng-fx-breakdown-close','aria-label':tr('Close'),onclick:()=>modal.close()},'×')),
          h('div',{class:'ng-fx-breakdown-scroll'},item?group([
            ['Opening balance',money(priorBalance,'EUR')],
            ['Other net movement',money(net,'EUR')],
            ['− '+tr('Planned spending'),money(spent,'EUR')],
            ['Closing balance',money(item.balance,'EUR')]
          ],'ng-fx-flow-lines'):flowGroup('HKD',data.opening_hkd,data.fx_cost_hkd,cents(data.reserve_hkd)),
          item?h('p',{class:'ng-caption'},tr('Inferred from balances and planned spending, not a confirmed transfer.')):null,
          item&&purchases.length?h('button',{type:'button',class:'ng-fx-spending-link',onclick:()=>{modal.close();openSpending({label,display:label},key,opener);}},tr('Spending breakdown')):null));
        modal.addEventListener('close',()=>{modal.remove();if(!document.querySelector('dialog[open]'))opener?.focus({preventScroll:true});},{once:true});
        document.body.append(modal);modal.showModal();
      };
      const targetButton=(label,value,currency,item=null)=>h('button',{type:'button','data-month-target':label,
        onclick:event=>showTarget(label,item,event.currentTarget)},h('small',{},tr(label)),h('strong',{},money(value,currency)));
      const targets=h('div',{class:'ng-fx-month-targets'},
        ...month.projected.map(item=>targetButton(accountLabel(item,tr),item.balance,'EUR',item)),
        targetButton('HKD Reserved Funds',cents(data.reserve_hkd),'HKD'));
      actionPanel.replaceChildren(...[headings,targets,hasBridge?inner:
        h('p',{class:'ng-caption'},tr('This forecast has balances only. Add a funding bridge before using it as an action plan.')),
        breakdown.length?h('section',{class:'ng-fx-destination-list'},h('h5',{},tr('Exchange destinations')),...breakdown):null,
        h('section',{class:'ng-fx-purchase-list'},h('h5',{},tr('Monthly spending and balances')),
          h('small',{},tr('Purchases are not added again to HKD settlements.')),
          h('div',{class:'ng-fx-month-method-grid'},h('small',{},tr('Payment method')),h('small',{},tr('Opening → closing balance')),h('small',{},tr('Planned spending')),
            ...[...new Map([...month.projected.map(item=>item.name??item.label),...(data.spending??[]).map(item=>item.label)].map(label=>[paymentIdentity(label),label])).values()].map(label=>{
              const holding=month.projected.find(item=>paymentIdentity(item.name??item.label)===paymentIdentity(label));
              const entries=(data.spending??[]).filter(item=>paymentIdentity(item.label)===paymentIdentity(label));
              const previous=previousBalances.find(item=>paymentIdentity(item.name??item.label)===paymentIdentity(label));
              const eurSpend=entries.filter(item=>item.currency==='EUR');
              const net=holding?.balance!=null&&previous?.balance!=null&&eurSpend.length===1?
                holding.balance-previous.balance+cents(eurSpend[0].amount):null;
              const anySpending=months.some(month=>month.row.data.spending?.some(item=>paymentIdentity(item.label)===paymentIdentity(label)));
              return [anySpending?h('button',{type:'button',class:'ng-fx-spending-link ng-fx-month-method-name',
                'aria-label':label+' · '+tr('All months'),onclick:event=>openSpending({label,display:label},null,event.currentTarget)},label):h('span',{},label),
                holding?h('span',{class:'ng-fx-month-balance-change'},
                  previous?.balance!=null?h('small',{},money(previous.balance,'EUR'),' →'):null,
                  h('strong',{},money(holding.balance,'EUR')),
                  net!==null&&net!==0?h('small',{class:'ng-fx-inferred-flow',title:tr('Inferred from balances and planned spending, not a confirmed transfer.')},
                    (net>0?'+':'−')+new Intl.NumberFormat(ledger.settings.language,{style:'currency',currency:'EUR'}).format(Math.abs(net)/100),' ',tr('Other net movement')):null):'—',
                h('span',{},...entries.map(item=>h('button',{type:'button',class:'ng-fx-spending-link',onclick:event=>openSpending({label:item.label,currency:item.currency,display:item.label},key,event.currentTarget)},money(cents(item.amount),item.currency))),!entries.length?'—':null)];
            }).flat())),
        data.opening_as_of?h('p',{class:'ng-caption'},tr('Opening balance date')+' · '+compactDate(data.opening_as_of)):null,
        data.reference_cost_hkd!=null?h('p',{class:'ng-caption'},tr('Historical reference'),' · ',money(cents(data.reference_cost_hkd),'HKD')):null,
        data.note?h('p',{class:'ng-caption'},data.note):null].filter(Boolean));
    }
    const timeline=fundingTimeline({h,tr,ledger,months,holdings:position.holdings,reserveAccount:info.from_account_id,hasAggregate:Boolean(position.aggregate),
      periodLabel,money,onSelect:key=>{
        for(const row of monthlyTable?.querySelectorAll('tr[data-period]')??[])
          row.toggleAttribute('data-selected',row.dataset.period===key);
        renderFunding(key);
      }});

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
        h('div',{class:'ng-fx-breakdown-scroll'},...overview.months.flatMap(month=>month.steps.filter(item=>item.kind===step.kind&&paymentIdentity(item.label)===paymentIdentity(step.label))
          .map(item=>h('div',{class:'ng-fx-actual-entry'},h('span',{},periodLabel(month.period)),h('span',{},item.eur!==null?money(item.eur,'EUR'):null,' ',money(Math.abs(item.amount),'HKD')))))));
      modal.addEventListener('close',()=>{modal.remove();opener?.focus({preventScroll:true});},{once:true});
      document.body.append(modal);modal.showModal();
    };
    const allocationPanel=paymentBudgetView({budget,h,tr,money,auditAllocation,button,onMethod:(method,opener)=>openSpending(method,null,opener,true)});
    overviewView=fundingOverviewView({summary:overview,h,tr,money,periodLabel,compactDate,allocationPanel,onFlow:openFlow,
      onSelect:key=>{timeline?.select(key);actionPanel.scrollIntoView({block:'start',behavior:'instant'});}});
    const methodHeader=method=>({label:displayLabel(method),node:method.currencies.length?
      h('button',{type:'button',class:'ng-fx-spending-link ng-fx-method-heading',
        'aria-label':headerAria(method),onclick:event=>openSpending({...method,display:displayLabel(method)},null,event.currentTarget)},displayLabel(method)):
      h('span',{},displayLabel(method))});
    const compactMoney=(value,currency)=>value==null?unrecordedValue(h,tr):
      (currency==='EUR'?'€':currency==='HKD'?'HK$':currency+' ')+amount(value);
    const monthlyRows=months.map(({row,total,projected})=>{
      const data=row.data;
      const monthButton=button(periodLabel(data.period),()=>{
        if(timeline)timeline.select(data.period);else renderFunding(data.period);
        actionPanel.scrollIntoView({block:'nearest',behavior:'auto'});
      },'tertiary');
      monthButton.classList.add('ng-fx-month-open');
      monthButton.setAttribute('aria-expanded','false');
      monthButton.setAttribute('aria-controls','ng-fx-month-funding');
      return [h('div',{class:'ng-fx-month-heading'},monthButton,rowActions(null,row)),
        compactMoney(total,'EUR'),
        ...columns.map(method=>{
          if(method.reserve)return compactMoney(cents(data.reserve_hkd),'HKD');
          const balances=projected.filter(item=>paymentIdentity(item.name??item.label)===method.key);
          const entries=(data.spending??[]).filter(item=>paymentIdentity(item.label)===method.key);
          const duplicate=balances.length>1||entries.some((entry,index)=>entries.slice(0,index).some(previous=>previous.currency===entry.currency));
          const mobileHeading=method.currencies.length?h('button',{type:'button',class:'ng-fx-spending-all-mobile',
            'aria-label':headerAria(method),onclick:event=>{event.stopPropagation();openSpending({...method,display:displayLabel(method)},null,event.currentTarget);}},displayLabel(method),' ↗'):
            h('span',{class:'ng-fx-spending-all-mobile'},displayLabel(method));
          const balance=method.holding?h('div',{class:'ng-fx-method-balance'},
            balances.length===1?compactMoney(balances[0].balance,'EUR'):balances.length>1?
              h('span',{class:'ng-fx-duplicate-warning'},tr('Multiple balances — check plan')):compactMoney(null,'EUR')):null;
          const spend=entries.map(item=>h('button',{type:'button',class:'ng-fx-spending-link ng-fx-method-spend','data-fx-spending-amount':method.label,
            'aria-label':periodLabel(data.period)+' · '+displayLabel(method)+' · '+item.currency+' · '+tr('Spending breakdown'),
            onclick:event=>{event.stopPropagation();timeline?.select(data.period);openSpending({...method,currency:item.currency,display:displayLabel(method)},data.period,event.currentTarget);}},
            method.holding?h('small',{},tr('Spend'),' '):null,
            h('span',{},compactMoney(cents(item.amount),item.currency)),
            !method.holding?h('small',{},tr('Planned spending')):null));
          // Do not infer an unrecorded method balance or spending amount is zero.
          return h('div',{class:'ng-fx-method-cell ng-fx-spending-cell','data-fx-method':method.key},
            mobileHeading,balance,...spend,
            !entries.length&&method.currencies.length?h('small',{class:'ng-fx-method-missing',title:tr('Spending not recorded'),'aria-label':tr('Spending not recorded')},'—'):null,
            duplicate?h('small',{class:'ng-fx-duplicate-warning'},tr('Duplicate payment method entries — check the saved plan.')):null);
        })];
    });
    actionPanel.id='ng-fx-month-funding';
    if(monthlyRows.length){
      monthlyTable=table('Monthly Funding Projection',['As at','Planned new FX',...columns.map(method=>method.reserve?'HKD Reserved Funds':methodHeader(method))],monthlyRows,true);
      [...monthlyTable.querySelectorAll('tbody tr')].forEach((row,index)=>{
        const period=months[index].row.data.period;
        row.dataset.period=period;
        row.onclick=event=>{if(!event.target.closest('button,details'))timeline?.select(period);};
        row.onfocusin=event=>{if(!event.target.classList.contains('ng-fx-spending-all-mobile'))timeline?.select(period);};
      });
      if(timeline)timeline.select(timeline.active);else renderFunding(months[0].row.data.period);
    }
    host.append(h('section',{class:'ng-fx-group',id:'ng-fx-monthly'},
      h('header',{class:'ng-finance-panel-heading'},h('h3',{},tr('Monthly funding')),
        editAction('Add month','Plus','fx_projection',{description:tr('Monthly exchange plan'),period:today().slice(0,7)})),
      overviewView.panel,(model?.scenarioExcludedTrips??[]).length?h('div',{class:'ng-fx-flow-warning'},tr('Active budget excludes selected trips. Monthly figures are the saved plan until reviewed.')):null,monthlyTable?h('section',{class:'ng-fx-month-workspace'},timeline?.controls,actionPanel,timeline?.panel):null,
      openingRate?h('p',{class:'ng-caption'},tr('Planning reference')+' · '+openingRate.rate+' HKD / EUR · '+compactDate(openingRate.date)):
        position.projections.some(item=>item.total>0)?h('div',{'data-fx-reference-slot':'missing'},skeleton?.(),
          h('div',{class:'ng-fx-reference-fallback'},h('p',{class:'ng-caption'},tr('Reference unavailable')),
            retryRate(),button(tr('Add EUR/HKD rate'),rateRecovery,'secondary'))):null,
      monthlyTable?h('details',{class:'ng-fx-all-months',open:allMonthBalancesOpen,ontoggle:event=>{if(event.currentTarget.isConnected)allMonthBalancesOpen=event.currentTarget.open;}},h('summary',{},tr('All month-end balances')),
        h('p',{class:'ng-caption ng-fx-table-legend'},tr('Month-end balances · Planned spending · HKD reserve includes exchanges and card repayment')),monthlyTable):
        h('p',{class:'ng-empty'},tr('No monthly exchanges planned.'))));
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
