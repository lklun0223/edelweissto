import {workspaceSkeleton} from './workspace-skeleton.mjs';
import {storeReferences} from './reference-cache.mjs';
import {convertReference,fetchRateHistory,rateIsStale} from './rates.mjs';

const svgNS='http://www.w3.org/2000/svg';
const cachePrefix='workie-reference-history-v1:';
const refreshAfter=6*60*60*1000;
let selectedCurrency='EUR',selectedRange=30,activeConnectionHandler=null;
const dateValue=date=>Date.parse(date+'T00:00:00Z');

function cachedHistory(currency,days) {
  try {
    const entry=JSON.parse(localStorage.getItem(cachePrefix+currency+':'+days));
    if(entry?.currency!==currency||!Number.isFinite(entry.at)||!Array.isArray(entry.points)||
      entry.points.length>days||!Number.isFinite(dateValue(entry.from))||!Number.isFinite(dateValue(entry.to))||
      entry.points.some((point,index)=>!Number.isFinite(dateValue(point.date))||!Number.isFinite(point.rate)||point.rate<=0||
        point.date<entry.from||point.date>entry.to||index&&point.date<=entry.points[index-1].date))return null;
    return entry;
  }catch{return null;}
}

function svgElement(name,attributes={}) {
  const node=document.createElementNS(svgNS,name);
  for(const [key,value] of Object.entries(attributes))node.setAttribute(key,String(value));
  return node;
}

function drawChart(h,host,history,{tr,shortDate,longDate,formatRate,formatAxis,formatPercent}) {
  const {points,from,to}=history;
  if(!points.length){
    host.replaceChildren(h('p',{class:'ng-fx-empty'},tr('No published observations in this range.')));
    return;
  }
  const height=142,width=560,left=9,right=551,top=8,bottom=136;
  const begin=dateValue(from),end=dateValue(to),scaleX=date=>left+(dateValue(date)-begin)/Math.max(1,end-begin)*(right-left);
  const low=Math.min(...points.map(row=>row.rate)),high=Math.max(...points.map(row=>row.rate));
  const span=Math.max(high-low,high*.0004),min=low-span*.17,max=high+span*.17;
  const scaleY=rate=>bottom-(rate-min)/(max-min)*(bottom-top);
  const svg=svgElement('svg',{viewBox:'0 0 '+width+' '+height,preserveAspectRatio:'none','aria-hidden':'true'});
  for(const y of [top,(top+bottom)/2,bottom])svg.append(svgElement('path',{d:'M'+left+' '+y+'H'+right,class:'ng-fx-gridline'}));
  const trace=points.map((point,i)=>{
    const gap=i&&dateValue(point.date)-dateValue(points[i-1].date)>4*86400000;
    return (i&&!gap?'L':'M')+scaleX(point.date)+' '+scaleY(point.rate);
  }).join(' ');
  svg.append(svgElement('path',{d:trace,class:'ng-fx-trace'}));
  for(const point of points)svg.append(svgElement('circle',{cx:scaleX(point.date),cy:scaleY(point.rate),r:2,class:'ng-fx-point'}));
  const guide=svgElement('path',{class:'ng-fx-guide'});
  const dot=svgElement('circle',{r:4,class:'ng-fx-active-point'});
  svg.append(guide,dot);
  const label=h('output',{class:'ng-fx-observation','aria-live':'polite'});
  const range=h('input',{type:'range',min:0,max:points.length-1,value:points.length-1,
    'aria-label':tr('Select an observation'),oninput:event=>select(Number(event.currentTarget.value))});
  function select(index) {
    const point=points[index],x=scaleX(point.date);
    guide.setAttribute('d','M'+x+' '+top+'V'+bottom);
    dot.setAttribute('cx',x);dot.setAttribute('cy',scaleY(point.rate));
    range.value=index;
    const description=longDate(point.date)+' · '+formatRate(point.rate)+' HKD';
    range.setAttribute('aria-valuetext',description);
    label.replaceChildren(h('time',{datetime:point.date},longDate(point.date)),h('strong',{},formatRate(point.rate)+' HKD'));
  }
  svg.addEventListener('click',event=>{
    const rect=svg.getBoundingClientRect();
    const x=(event.clientX-rect.left)/rect.width*width;
    const index=points.reduce((best,point,i)=>Math.abs(scaleX(point.date)-x)<Math.abs(scaleX(points[best].date)-x)?i:best,0);
    select(index);range.focus({preventScroll:true});
  });
  const axis=h('div',{class:'ng-fx-axis','aria-hidden':'true'},...[max,(max+min)/2,min].map(value=>h('span',{},formatAxis(value))));
  const dates=[from,new Date((begin+end)/2).toISOString().slice(0,10),to];
  const change=(points.at(-1).rate/points[0].rate-1)*100;
  host.replaceChildren(
    h('div',{class:'ng-fx-plot'},axis,h('div',{},svg,
      h('div',{class:'ng-fx-axis-dates','aria-hidden':'true'},...dates.map(date=>h('time',{datetime:date},shortDate(date)))))),
    h('div',{class:'ng-fx-chart-controls'},label,points.length>1?range:null),
    h('p',{class:'ng-caption'},points.length>1?tr('Change across published observations')+' · '+formatPercent(change):
      tr('One published observation in this range.')));
  select(points.length-1);
}

export function currencyInstrument({h,tr,button,segments,currencies,reference,effectiveRate,shortDate,longDate,locale,manualControls,retry,status=()=>''}) {
  if(!currencies.includes(selectedCurrency))selectedCurrency=currencies[0];
  let pair=selectedCurrency,days=selectedRange,history=null,reversed=false,request=null;
  const rateFmt=new Intl.NumberFormat(locale,{minimumFractionDigits:2,maximumFractionDigits:8});
  const axisFmt=new Intl.NumberFormat(locale,{minimumFractionDigits:2,maximumFractionDigits:4});
  const percentFmt=new Intl.NumberFormat(locale,{maximumFractionDigits:2,signDisplay:'exceptZero'});
  const formatRate=value=>rateFmt.format(value);
  const observations=h('div',{class:'ng-fx-observations'});
  const ratePanel=h('div',{class:'ng-fx-rate'});
  const manualHost=h('div',{class:'ng-fx-manual-host'},manualControls?.(pair));
  const automatic=h('p',{class:'ng-caption','data-fx-status':'',role:'status'},status());
  const feedback=h('p',{class:'ng-fx-feedback',role:'status'});
  const amount=h('input',{name:'fx_amount',type:'text',inputmode:'decimal',value:'100',oninput:renderCalculator});
  const sourceLabel=h('span',{});
  const result=h('output',{'for':'ng-fx-amount','aria-live':'polite'});
  amount.id='ng-fx-amount';
  const pairChoice=h('select',{'aria-label':tr('Currency pair'),onchange:event=>{
    if(manualHost.querySelector('form[data-dirty=true]')&&!confirm('Discard unsaved changes?')){event.currentTarget.value=pair;return;}
    selectedCurrency=pair=event.currentTarget.value;
    manualHost.replaceChildren(...(manualControls?[manualControls(pair)]:[]));
    void load();
  }},...currencies.map(currency=>h('option',{value:currency,selected:pair===currency},currency+' / HKD')));
  const refresh=button(tr('Refresh history'),()=>void load({manual:true}));
  const calculator=h('section',{class:'ng-fx-calculator ng-workspace-panel'},
    h('h2',{},tr('Quick conversion')),h('label',{class:'ng-field'},sourceLabel,amount),
    h('div',{class:'ng-fx-conversion-result'},result,button(tr('Reverse conversion'),()=>{
      reversed=!reversed;renderCalculator();
    })),h('p',{class:'ng-caption','data-fx-calculator-source':''}));
  const sourceText=calculator.querySelector('[data-fx-calculator-source]');
  function currentReference(){
    const point=history?.points.at(-1),saved=reference(pair);
    return point&&(!saved||point.date>=saved.date)?{...point,source:history.source}:saved;
  }
  function renderCalculator(){
    const current=currentReference()??effectiveRate(pair);
    const [from,to]=reversed?['HKD',pair]:[pair,'HKD'];
    sourceLabel.textContent=tr('Amount')+' · '+from;
    const value=convertReference(amount.value,current?.rate,reversed);
    result.textContent=value===null?'—':new Intl.NumberFormat(locale,{style:'currency',currency:to,currencyDisplay:'code'}).format(value);
    sourceText.textContent=current?tr('Uses')+' '+formatRate(current.rate)+' HKD / '+pair+' · '+longDate(current.date)+' · '+tr(current.source):
      tr('A rate is needed to convert this currency.');
  }
  function present(){
    const current=currentReference(),planning=effectiveRate(pair);
    const lead=current??planning;
    ratePanel.dataset.state=current&&planning?'complete':lead?'partial':'empty';
    ratePanel.replaceChildren(h('p',{class:'ng-fx-pair'},tr(current?'Public reference':lead?'Planning rate':'Exchange rate')),
      h('div',{class:'ng-fx-reading'},h('strong',{class:'ng-fx-value'},lead?formatRate(lead.rate):'—'),
        h('small',{},lead?'HKD / '+pair:tr('No rate saved'))),
      ...(lead?[h('small',{},longDate(lead.date)+' · '+tr(lead.source)+(current&&rateIsStale(current)?' · '+tr('Stale'):''))]:[]),
      ...(current&&planning&&current.rate!==planning.rate?[h('div',{class:'ng-fx-planning'},h('small',{},tr('Planning override')),
        h('strong',{},planning?'1 '+pair+' = '+formatRate(planning.rate)+' HKD':tr('No planning rate')),
        planning?h('small',{},longDate(planning.date)+' · '+tr(planning.source)):null)]:[]));
    renderCalculator();
    if(history)drawChart(h,observations,history,{tr,shortDate,longDate,formatRate,
      formatAxis:value=>axisFmt.format(value),formatPercent:value=>percentFmt.format(value)+'%'});
  }
  async function load({manual=false}={}){
    request?.abort();
    request=null;
    history=cachedHistory(pair,days);
    present();
    if(!history)observations.replaceChildren();
    if(!navigator.onLine){
      feedback.textContent=tr(history?'Offline · showing saved observations.':'Offline · connect to retrieve exchange-rate history.');
      refresh.disabled=true;
      return;
    }
    const previous=history;
    if(!manual&&previous&&Date.now()-previous.at<refreshAfter){
      feedback.textContent=tr('Saved public reference observations');
      refresh.disabled=false;
      return;
    }
    const controller=new AbortController();
    request=controller;refresh.disabled=true;
    feedback.textContent=tr('Loading published exchange rates…');
    if(!history){
      observations.dataset.state='loading';
      observations.append(workspaceSkeleton(h,'rate-history',tr('Loading published exchange rates…')));
    }
    const timer=setTimeout(()=>controller.abort(),9500);
    try{
      const data=await fetchRateHistory(pair,days,{signal:controller.signal});
      if(request!==controller)return;
      if(!data.points.length&&previous?.points.length)throw Error('The provider returned no observations. Keeping the saved series.');
      history={...data,at:Date.now()};
      storeReferences(data.points.map(point=>({...point,currency:pair,source:data.source,updated_at:new Date().toISOString()})));
      if(!instrument.isConnected)return;
      try{localStorage.setItem(cachePrefix+pair+':'+days,JSON.stringify(history));}catch{}
      present();
      observations.dataset.state=history.points.length?'complete':'empty';
      feedback.textContent=tr(!history.points.length?'No published observations in this range.':
        manual&&previous?.points.at(-1)?.date===history.points.at(-1)?.date?
          'No newer observation available.':'');
    }catch{
      if(request!==controller)return;
      if(!history)observations.replaceChildren();
      observations.dataset.state='error';
      feedback.textContent=tr(history?'Refresh failed · showing saved observations.':'Exchange-rate history is unavailable. Try refreshing.');
    }finally{
      clearTimeout(timer);
      if(request===controller)refresh.disabled=!navigator.onLine;
    }
  }
  const instrument=h('div',{class:'ng-fx-instrument'},
    h('section',{class:'ng-fx-hero ng-workspace-panel'},h('header',{class:'ng-detail-toolbar'},pairChoice,refresh),ratePanel,
      segments('ng-fx-range','Chart time range',[[7,'7 days'],[30,'30 days'],[90,'90 days']],days,key=>{
        selectedRange=days=key;void load();
      }),feedback,observations),
    calculator,h('div',{class:'ng-fx-status-row'},automatic,retry?button(tr('Retry reference rates'),async event=>{
      const control=event.currentTarget;control.disabled=true;try{await retry();}finally{control.disabled=false;}
    }):null),manualHost);
  let started=false;
  function activate(){
    if(!instrument.isConnected||started)return;
    started=true;
    activeConnectionHandler?.abort();
    activeConnectionHandler=new AbortController();
    for(const event of ['online','offline'])addEventListener(event,()=>{
      if(instrument.isConnected)void load();
      else activeConnectionHandler.abort();
    },{signal:activeConnectionHandler.signal});
    void load();
  }
  instrument.addEventListener('workie-visible',activate);
  queueMicrotask(activate);
  return instrument;
}
