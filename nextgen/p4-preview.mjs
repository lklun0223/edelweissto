import {touchRow,reorderRows} from './workspace-touch.mjs';
import {workspaceSkeleton,missingAmountLabel} from './workspace-skeleton.mjs';
import {recommendationField,recommendationTitle,recommendationLabels,recommendationEditor,readPaymentRecommendations} from './payment-recommendations.mjs';
import {recordOrder,recordOrderOperations,orderEditor} from './housing-order.mjs';
import {translate} from './i18n.mjs';
import {budgetAllocations} from './fx-spending.mjs';
import {persistedItinerary,mappedStages,stageHasMap} from './itinerary.mjs';
import {itineraryLocations,needsLocationLookup,locationKey,locationResult,resolveLocation,chooseLocation,resumeLocationLookups} from './locations.mjs';
import {displayMoney,displayPayment,displayMode} from './currency-display.mjs';
import {itineraryForm,readItineraryForm} from './itinerary-editor.mjs';
import {isSnapshotSettlement,prepareBatch} from './ledger.mjs';
import {morphSurface} from './live-motion.mjs';
import {CATEGORIES} from './coverage.mjs';
import {difference, expenditureSummary, planPosition, refundableMetrics, sumKnown, travelFunding, tripSpending} from './product-finance.mjs';
import {paymentValue, weeklyBalanceEffect, today} from './ledger.mjs';
import {mountMap} from './p4-map/map.js';
import {duration,localTime,modeLabels,places,knownMapPlace,schedule,stageName} from './p4-map/model.js';
import {flipNumber} from './flip-number.mjs';
import {move,permitsMotion,slideMotion,stopMotion} from './interaction.mjs';

const glyphs={
  Food:'M5 3v7m3-7v7M3 3v7c0 3 7 3 7 0M6.5 12v9M17 3v18m0-18c5 3 5 9 0 9',Leisure:'M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM15 6v12',Plus:'M12 5v14m-7-7h14',Pencil:'m4 16-1 5 5-1L20 8l-4-4zM13 7l4 4',
  More:'M5 12h.01M12 12h.01M19 12h.01',Trash:'M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3',
  ArrowLeft:'m12 5-7 7 7 7M5 12h14',ChevronRight:'m9 6 6 6-6 6',
  Filter:'M3 5h18M6 12h12M9 19h6',
  Chevrons:'m9 9 3-3 3 3m-6 6 3 3 3-3',List:'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  Payment:'M3 6h18v12H3zM3 10h18M6 15h4',Note:'M5 3h14v14l-4 4H5zM8 8h8m-8 4h8',
  Play:'m8 5 12 7-12 7z',Flight:'m2 16 8-4V4l2-2 2 2v8l8 4v2l-8-2v4l2 1v1l-4-1-4 1v-1l2-1v-4l-8 2z',
  Train:'M5 5c0-2 2-3 7-3s7 1 7 3v11c0 2-2 3-7 3s-7-1-7-3zM5 11h14M9 19l-2 3m8-3 2 3',
  Coach:'M4 7c0-3 2-4 8-4s8 1 8 4v12H4zM4 12h16M6 19v2m12-2v2',
  Stay:'M3 11h18 M3 17V7m18 10V9m-14 2V8h4v3m2 0V8h4v3',
  Map:'m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15',
};
const icon=name=>'<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="'+glyphs[name]+
  '" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const modeIcon=stage=>icon(({flight:'Flight',train:'Train',bus:'Coach',stay:'Stay'})[stage.mode]??'Map');
const categories=Object.fromEntries(CATEGORIES.map(({id,name})=>[id,name]));
const paymentLabels={CASH:'Cash',CARD:'Card',DEBIT_CARD:'Debit card',CREDIT_CARD:'Credit card',BANK_TRANSFER:'Bank transfer',E_WALLET:'E-wallet',OTHER:'Other'};
const statusNames={DRAFT:'Draft',PLANNED:'Planned',CONFIRMED:'Reserved',CANCELLED:'Cancelled',COMPLETED:'Completed'};
const state={
  Budget:{selection:'flight',filter:'all',opened:false,payments:false,notes:false},
  Trips:{selection:'poland',filter:'all',opened:false,payments:false,notes:false},
};
export function captureStageZero(view){
  const current=state[view];if(!current)return null;
  return {selection:current.selection,filter:current.filter,opened:Boolean(current.opened),listScroll:current.listScroll??0,
    stage:stageSelection[current.selection]??null};
}
export function restoreStageZero(view,snapshot){
  const current=state[view];if(!current||!snapshot)return;
  if(typeof snapshot.selection==='string'||snapshot.selection===null)current.selection=snapshot.selection;
  const filters=view==='Trips'?filtersTrips:filtersBudget;
  if(Object.hasOwn(filters,snapshot.filter))current.filter=snapshot.filter;
  current.opened=Boolean(snapshot.opened);
  if(Number.isFinite(snapshot.listScroll)&&snapshot.listScroll>=0)current.listScroll=snapshot.listScroll;
  if(view==='Trips'&&typeof snapshot.stage==='string'&&current.selection)stageSelection[current.selection]=snapshot.stage;
}
const pendingLists=new Map();
export function retainStageZeroDetail(view){if(state[view])state[view].opened=true;}
export function selectStageZeroStage(trip,id){selectStageZeroTrip(trip);stageSelection[trip]=id.startsWith('sample-itinerary:')?id.split(':').at(-1):id;}
export function selectStageZeroTrip(id) {
  state.Trips.selection=id;
  state.Trips.opened=true;
}
const stageSelection={poland:'gdn',danube:'brz',brno:'city'};
const filtersBudget={all:'All categories',...categories,REFUNDABLE:'Refundable'};
const budgetKinds={COST:'Ordinary cost',SECURITY_DEPOSIT:'Refundable',RESERVE:'Reserve'};
const isRefundable=({data})=>data.kind==='SECURITY_DEPOSIT';
export function selectStageZeroBudgetCategory(category) {
  if(Object.hasOwn(filtersBudget,category)){
    state.Budget.filter=category;
    state.Budget.selection=null;
    state.Budget.opened=false;
  }
}
const locationTypeLabels={settlement:'City or town',station:'Railway station',airport:'Airport',terminal:'Airport terminal'};
const locationCandidateKey=row=>row.providerId??JSON.stringify([row.lat,row.lon,row.label]);
const filtersTrips={all:'All trips',PLANNED:'Planned',CONFIRMED:'Reserved',CANCELLED:'Cancelled'};
const numberFormat=new Intl.NumberFormat('en-HK',{minimumFractionDigits:2,maximumFractionDigits:2});
const currencyCodes=new Set(Intl.supportedValuesOf('currency'));
const fmt=(value,currency='HKD')=>value==null?'—':currency+' '+numberFormat.format(value/100).replace(/^-/,'−');
function formattedMoney(ledger,shown,native,currency,missingLabel){
  const original=shown.currency!==currency&&Number.isFinite(native)?' · '+fmt(native,currency):'';
  return (shown.approx?'≈ ':'')+fmt(shown.cents,shown.currency)+original+
    (shown.missing?' · '+translate(missingLabel,ledger.settings.language):'');
}
const moneyText=(ledger,value,currency,hkd,approx=true)=>
  formattedMoney(ledger,displayMoney(ledger,value,currency,{hkd,approx}),value,currency,'Rate needed');
const paymentText=(ledger,row)=>formattedMoney(ledger,displayPayment(ledger,row),
  Math.round(row.data.amount*100)*(row.data.kind==='REFUND'?-1:1),row.data.currency,'Dated rate needed');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateValue=value=>{
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
  const moment=Date.parse(value+'T12:00:00Z');
  return Number.isFinite(moment)&&new Date(moment).toISOString().slice(0,10)===value?moment:null;
};
const prettyDate=(value,language)=>{
  const moment=dateValue(value);
  return moment===null?'Date pending':new Intl.DateTimeFormat(language==='zh-Hant'?'zh-HK':'en-GB',{
    day:'numeric',month:'short',year:'numeric',timeZone:'UTC',
  }).format(moment);
};
const dateRange=(start,end,language)=>{
  if(dateValue(start)===null)return dateValue(end)===null?'Dates pending':prettyDate(end,language);
  if(dateValue(end)===null||start===end)return prettyDate(start,language);
  if(language==='zh-Hant')return prettyDate(start,language)+' – '+prettyDate(end,language);
  if(start.slice(0,7)===end.slice(0,7))return Number(start.slice(-2))+'–'+prettyDate(end);
  return prettyDate(start).replace(' '+end.slice(0,4),'')+' – '+prettyDate(end);
};
const button=(label,action,symbol='',kind='',attributes='')=>'<button type="button" class="p4-btn '+kind+'" data-act="'+action+
 '" data-control-role="'+(kind.includes('p4-danger')?'danger':kind.includes('p4-emphasis')?'primary':kind.includes('p4-icon-button')?'icon':
   ['back','delete-stage','replay','skip','done-property'].includes(action)?'tertiary':'secondary')+'" '+attributes+'>'+
  (symbol?icon(symbol):'')+label+'</button>';
const options=(choices,selected)=>Object.entries(choices).map(([value,label])=>'<option value="'+value+'"'+
  (selected===value?' selected':'')+'>'+label+'</option>').join('');
const narrow=()=>matchMedia('(max-width: 880px)').matches;
const prefersReduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const negative=value=>value<0?' data-negative':'';
const approxText=approx=>approx?'≈ ':'';
let mountedMap=null;
let working=null,rebasePresentationLedger=null;
export function rebaseStageZeroPresentation(next){rebasePresentationLedger?.(next);}
export function leaveStageZero(){
 const form=document.querySelector('.p4-record-form,.p4-edit-stage,.p4-itinerary-form');
 if(form?.querySelector('[type=submit]:disabled'))return false;
 if(form?.dataset.dirty==='true'&&!confirm('Discard unsaved changes?'))return false;
 working=null;return true;
}
let boardNumbers=new Map();
export function clearStageZero(){
  mountedMap?.destroy();
  mountedMap=null;
}

let releaseDocumentFollow,releaseLocationListeners,releaseTripNavigation;
export function releaseStageZeroFollow(){
  releaseTripNavigation?.();
  releaseTripNavigation=null;
  releaseLocationListeners?.();
  releaseLocationListeners=null;
  releaseDocumentFollow?.();
  releaseDocumentFollow=null;
}

function tripNavigation(detail,t){
  releaseTripNavigation?.();
  const sections=[
    ['Overview','.p4-dossier-head'],['Itinerary','.p4-trip-stages'],
    ['Costs','.p4-trip-costs'],['Payments','[data-disclose=payments]'],
  ].map(([name,selector])=>{
    const section=detail.querySelector(selector);
    section.id='trip-'+name.toLowerCase();
    return {name,section};
  });
  sections[0].section.insertAdjacentHTML('afterend','<nav class="p4-trip-nav" aria-label="'+t('Trip sections')+'">'+
    sections.map(({name,section})=>'<a href="#'+section.id+'">'+t(name)+'</a>').join('')+'</nav>');
  const nav=detail.querySelector('.p4-trip-nav'),links=[...nav.querySelectorAll('a')];
  const offset=()=>Math.max(0,parseFloat(getComputedStyle(nav).top)||0)+nav.offsetHeight+12;
  let frame=0,anchorJump=null;
  function measure(){
    const height=nav.offsetHeight+'px';
    if(detail.style.getPropertyValue('--p4-trip-nav-height')!==height)detail.style.setProperty('--p4-trip-nav-height',height);
    let active=0;
    if(nav.offsetHeight){
      const atEnd=scrollY>0&&scrollY+innerHeight>=document.documentElement.scrollHeight-3;
      const boundary=offset()+3;
      sections.forEach(({section},i)=>{
        const top=section.getBoundingClientRect().top;
        if(top<=boundary||atEnd&&top<innerHeight)active=i;
      });
      // A short section near the footer may share a scroll position with the next anchor.
      if(anchorJump&&Math.abs(scrollY-anchorJump.top)<3){
        active=anchorJump.index;
        anchorJump.arrived=true;
      }else if(anchorJump?.arrived)anchorJump=null;
    }
    links.forEach((link,i)=>{
      if(i===active)link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    });
  }
  function refresh(){
    if(frame)return;
    frame=requestAnimationFrame(()=>{frame=0;measure();});
  }
  function go(index){
    const {section}=sections[index];
    if(section.tagName==='DETAILS')section.open=true;
    const focus=section.querySelector('h2,h3,summary')??section;
    if(focus.tagName!=='SUMMARY')focus.tabIndex=-1;
    focus.focus({preventScroll:true});
    const limit=document.documentElement.scrollHeight-innerHeight;
    const top=Math.max(0,Math.min(limit,scrollY+section.getBoundingClientRect().top-offset()));
    anchorJump={index,top,arrived:false};
    window.scrollTo({top,behavior:permitsMotion()?'smooth':'instant'});
    refresh();
  }
  links.forEach((link,i)=>link.addEventListener('click',event=>{event.preventDefault();go(i);}));
  const observer=new ResizeObserver(refresh);
  observer.observe(detail);
  observer.observe(nav);
  window.addEventListener('scroll',refresh,{passive:true});
  measure();
  releaseTripNavigation=()=>{
    window.removeEventListener('scroll',refresh);
    observer.disconnect();
    cancelAnimationFrame(frame);
  };
  return go;
}

function followShorterColumn(list,detail){
  const desktop=matchMedia('(min-width: 881px)');
  const split=detail.parentElement;
  const masthead=document.querySelector('#nextgen-workspace > .ng-masthead');
  const dock=document.querySelector('#ng-mobile-navigation');
  const viewport=window.visualViewport;
  const setLength=(node,property,value)=>{
    const length=Math.round(value)+'px';
    if(node.style.getPropertyValue(property)!==length)node.style.setProperty(property,length);
  };
  function measure(){
    if(!desktop.matches)return null;
    const chrome=getComputedStyle(masthead);
    const headingGap=parseFloat(chrome.getPropertyValue('--p4-sticky-gap'));
    const top=(viewport?.offsetTop??0)+(parseFloat(chrome.top)||0)+masthead.offsetHeight+headingGap;
    const dockStyle=getComputedStyle(dock);
    const viewportBottom=(viewport?.offsetTop??0)+(viewport?.height??innerHeight);
    const fixedDock=dockStyle.position==='fixed'&&dockStyle.visibility==='visible';
    const bottom=(fixedDock?Math.min(viewportBottom,dock.getBoundingClientRect().top):viewportBottom)-12;
    setLength(split,'--p4-follow-start',top);
    setLength(split,'--p4-follow-end',bottom);
    const listHeight=list.offsetHeight,detailHeight=detail.offsetHeight;
    for(const [column,height,otherHeight] of [[list,listHeight,detailHeight],[detail,detailHeight,listHeight]]){
      setLength(column,'--p4-column-height',height);
      const shorter=height+1<otherHeight;
      const headingHeight=column.firstElementChild?.offsetHeight??0;
      column.toggleAttribute('data-follow',shorter);
      column.toggleAttribute('data-follow-heading',height>bottom-top&&headingHeight>0&&
        headingHeight<(bottom-top)/2&&(column===list||shorter));
    }
    return {top,bottom};
  }
  const observer=new ResizeObserver(measure);
  for(const node of [list,detail,masthead,dock])observer.observe(node);
  window.addEventListener('resize',measure);
  viewport?.addEventListener('resize',measure);
  viewport?.addEventListener('scroll',measure);
  measure();
  releaseDocumentFollow=()=>{
    observer.disconnect();
    window.removeEventListener('resize',measure);
    viewport?.removeEventListener('resize',measure);
    viewport?.removeEventListener('scroll',measure);
  };
  return measure;
}

function payState(value){
  if(!value||value.paidNative===null||value.unlinkedPaid)return 'Needs review';
  if(value.paidNative<=0)return 'Unpaid';
  if(value.required===null)return 'Needs review';
  return value.paidNative>=value.required?'Paid':'Partly paid';
}
function pill(text,display=text){
  const theme=['Paid','Reserved','Booked','Completed'].includes(text)?'positive':
    ['Partly paid','Estimated','Needs review'].includes(text)?'warning':'neutral';
  return '<span class="p4-pill" data-tone="'+theme+'">'+esc(display)+'</span>';
}
function paymentStateMarkup(record,status,language){
  const labels=recommendationLabels(record.data[recommendationField]);
  const recommendations=labels.length?'<span class="p4-recommendations" role="group" aria-label="'+
    esc(translate(recommendationTitle,language))+'">'+labels.map(label=>'<span>'+esc(label)+'</span>').join('')+'</span>':'';
  return '<span class="p4-payment-state">'+pill(status,translate(status,language))+recommendations+'</span>';
}
function board(model,ledger,isTrip,empty){
  const t=key=>esc(translate(key,ledger.settings.language));
  const trips=ledger.records.filter(row=>row.entity==='trip');
  const plan=planPosition(model);
  const capacity=travelFunding(model,trips);
  const obligations=isTrip?capacity.tripObligations:plan.obligations;
  const paid=isTrip?tripSpending(ledger,obligations,new Set(trips.filter(t=>t.data.status!=='CANCELLED').map(t=>t.id)),today()):
    {paid:sumKnown(obligations.map(value=>value.paid)),reference:obligations.some(value=>value.paymentIds.some(id=>
      ledger.records.some(row=>row.id===id&&row.data.currency!=='HKD'&&row.data.settlement_hkd==null)))};
  const outstandingReference=obligations.some(row=>row.currency!=='HKD'&&row.cents>0);
  const totals=expenditureSummary(paid.paid,isTrip?capacity.tripsOutstanding:plan.total);
  const available=isTrip?capacity.expected:model.expected;
  const balance=isTrip?capacity.expectedAfter:plan.expectedPosition;
  const valuePanel=(list,name,summary)=>'<section class="p4-board-side"><header><h2>'+t(name)+'</h2>'+summary+'</header><dl>'+
    list.map(([key,label,value,reference])=>'<div><dt>'+t(label)+'</dt><dd'+negative(value)+
      (value>0&&['After Budget','After Budget & Trips'].includes(label)?' data-positive':'')+'>' +
      (empty||value==null?missingAmount(t):
        '<span class="p4-money" data-board-number="'+key+'" data-cents="'+value+'">'+approxText(reference)+
        esc(fmt(value).replace(/^HKD /,''))+'</span>')+'</dd></div>').join('')+'</dl></section>';
  const income=valuePanel([
    ['total','Estimated total cost',totals.total,paid.reference||outstandingReference],
    ['paid','Paid so far',totals.paid,paid.reference],
    ['outstanding','Still to pay',totals.outstanding,outstandingReference],
  ],'Expenditure','<span>HKD</span>');
  const allocation=valuePanel([
    ['before',isTrip?'After Budget':'Before Budget',available,false],
    ['deduct',isTrip?'Estimated total trip cost':'Estimated total cost',totals.total===null?null:-totals.total,paid.reference||outstandingReference],
    ['after',isTrip?'After Budget & Trips':'After Budget',balance,outstandingReference],
  ],'Funding position','<span>HKD</span>');
  const ratio=totals.total>0&&totals.paid!==null?Math.min(1,Math.max(0,totals.paid/totals.total)):null;
  const boardState=empty?'empty':totals.total===null||balance===null||available===null?'partial':'complete';
  return '<section class="p4-board" data-state="'+boardState+'" aria-label="Financial board">'+income+allocation+
    (empty||ratio===null?'':'<div class="p4-board-meter" role="img" aria-label="Paid portion of estimated total cost"><i style="--paid:'+ratio*100+'%"></i></div>')+'</section>';
}
function attachBoardMotion(root,route){
  for(const node of root.querySelectorAll('[data-board-number]')){
    if(node.dataset.cents==='')continue;
    const key=route+':'+node.dataset.boardNumber;
    const value=Number(node.dataset.cents);
    const prior=boardNumbers.get(key);
    boardNumbers.set(key,value);
    if(prior===undefined||prior===value||prefersReduced())continue;
    const format=new Intl.NumberFormat('en-HK',{style:'currency',currency:'HKD',currencyDisplay:'code'});
    const component=flipNumber(format.formatToParts(prior/100),{currencyContext:true,live:true});
    node.replaceChildren(node.textContent.startsWith('≈')?'≈ ':'',component.element);
    component.set(format.formatToParts(value/100));
  }
}
const remainingText=(value,ledger)=>ledger.settings.language==='zh-Hant'?'尚欠 '+value:value+' left';
// Preserve the display-mode amount, while making the original currency or
// missing-rate explanation a separately readable secondary line.
function rowMoney(value){
  const [main,...rest]=String(value??'').split(' · ');
  return '<span class="p4-amount-main">'+esc(main)+'</span>'+
    (rest.length?'<span class="p4-amount-reference">'+esc(rest.join(' · '))+'</span>':'');
}

function lineItem(record,amount,subtitle,status,second,language,movable=true){
  return '<button type="button" class="p4-row" data-record="'+esc(record.id)+'" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"'+
    (movable?' data-reorder-id="'+esc(record.id)+'"':'')+'><strong class="p4-row-name">'+esc(record.data.description)+'</strong>'+
    '<b class="p4-row-amount">'+rowMoney(amount)+'</b>'+
    (status?paymentStateMarkup(record,status,language):'')+(subtitle?'<small class="'+(status&&record.entity!=='trip'?'p4-row-flag':'p4-row-note')+'">'+esc(subtitle)+'</small>':'')+
    (second?'<small class="p4-row-balance">'+esc(second)+'</small>':'')+'</button>';
}
const expenseExpansion=new Map();
const categorySymbols={TRANSPORT:'Train',HOUSING:'Stay',FOOD:'Food',LEISURE:'Leisure',OTHERS:'Note'};
function groupSubtotal(rows,indexed,ledger){
  const native=new Map();
  for(const row of rows){const item=indexed.get(row.id);if(!item)continue;
    const values=native.get(item.currency)??[];values.push(item.required);native.set(item.currency,values);}
  const parts=[...native].map(([currency,values])=>esc(fmt(sumKnown(values),currency)));
  const converted=sumKnown(rows.map(row=>indexed.get(row.id)?.planned??null));
  if(displayMode(ledger)==='HKD'){if(converted!==null)return (native.size===1&&native.has('HKD')?'':'≈ ')+esc(fmt(converted));parts.push('<span aria-label="Conversion needs a rate">Rate needed</span>');}
  return parts.join('<span class="p4-subtotal-separator"> · </span>');
}
function expenseGroups(records,indexed,{ledger,scope,renderRow}){
  if(!records.length)return '';
  const groups=[...CATEGORIES,{id:'UNCLASSIFIED',name:'Unclassified'}].map(category=>({...category,
    rows:records.filter(row=>(categories[row.data.category]?row.data.category:'UNCLASSIFIED')===category.id)})).filter(group=>group.rows.length);
  return (scope==='Budget'?'':'<div class="p4-group-actions">'+button('Expand all','expand-groups','','','data-group-scope="'+esc(scope)+'"')+
    button('Collapse all','collapse-groups','','','data-group-scope="'+esc(scope)+'"')+'</div>')+groups.map(group=>{
    const key=scope+':'+group.id,open=expenseExpansion.get(key)!==false;
    return '<details class="p4-expense-group" data-expense-group="'+esc(key)+'" data-group-scope="'+esc(scope)+'"'+(open?' open':'')+'><summary>'+
      '<span class="p4-category-icon">'+icon(categorySymbols[group.id]??'Note')+'</span><span class="p4-category-name">'+esc(translate(group.name,ledger.settings.language))+
      ' <small>'+group.rows.length+'</small></span><span class="p4-category-subtotal" aria-label="Planned subtotal">'+groupSubtotal(group.rows,indexed,ledger)+
      '</span><span class="p4-category-chevron" aria-hidden="true">⌄</span></summary><div class="p4-category-records">'+recordOrder(group.rows).map(renderRow).join('')+'</div></details>';
  }).join('');
}
function budgetList(records,model,current,ledger){
  const t=key=>esc(translate(key,ledger.settings.language));
  const indexed=new Map(model.obligations.map(value=>[value.id,value]));
  const filtered=records.filter(row=>row.entity==='trip_budget_item'?current.filter==='REFUNDABLE'&&isRefundable(row):
    current.filter==='all'||current.filter==='REFUNDABLE'&&isRefundable(row)||row.data.category===current.filter);
  const itemHTML=row=>{
    const entry=indexed.get(row.id);
    const badge=isRefundable(row)?translate('Refundable',ledger.settings.language):'';
    const meta=badge;
    if(!entry)return lineItem(row,fmt(Math.round(row.data.amount*100),row.data.currency),meta,'Excluded from funding','');
    return lineItem(row,moneyText(ledger,entry.required,entry.currency,entry.planned),meta,payState(entry),
      entry.complete&&payState(entry)!=='Paid'?translate('Completed',ledger.settings.language):entry.remaining>0&&entry.remaining!==entry.required?remainingText(moneyText(ledger,entry.remaining,entry.currency,entry.cents),ledger):'',ledger.settings.language);
  };
  if(!filtered.length)return '<p class="p4-empty">No items in this category.</p>';
  return expenseGroups(filtered,indexed,{ledger,scope:'Budget',renderRow:itemHTML});
}
function tripValues(ledger,model,trip){
  const plan=planPosition(model,trip.id);
  const paid=tripSpending(ledger,plan.obligations,new Set([trip.id]),today());
  return {...expenditureSummary(paid.paid,plan.total),plan,reference:paid.reference};
}
function tripDateLabel(record,tripPlanningExamples={},language){
  const {start_date,end_date}=record.data;
  const qualifier=tripPlanningExamples[record.id]?.tentativeDate&&start_date?'Possible date · ':'';
  const range=dateRange(start_date,end_date,language);
  return qualifier+translate(range,language);
}
function tripList(records,model,ledger,current,tripPlanningExamples,scenario){
  const filtered=recordOrder(records.filter(row=>current.filter==='all'||row.data.status===current.filter))
    .map(row=>[row,tripValues(ledger,model,row)]);
  if(!filtered.length)return '<p class="p4-empty">'+esc(translate('No trips match this filter.',ledger.settings.language))+'</p>';
  return filtered.map(([row,value])=>{
    const saved=persistedItinerary(ledger,row),measure=saved&&schedule(saved);
    const planned=row.data.status==='PLANNED',excluded=planned&&scenario.has(row.id);
    const entry=lineItem(row,fmt(value.total),[row.data.destination,tripDateLabel(row,tripPlanningExamples,ledger.settings.language)].filter(Boolean).join(' · '),
      planned?null:statusNames[row.data.status]??row.data.status,row.data.status==='CANCELLED'||excluded?translate('Excluded from funding',ledger.settings.language):
        remainingText(fmt(value.outstanding),ledger)+(measure&&!measure.untimed?' · '+durationText(measure.total,ledger.settings.language):''),ledger.settings.language,false);
    const reorderId=' data-reorder-id="'+esc(row.id)+'"';
    if(!planned)return '<div'+reorderId+'>'+entry+'</div>';
    const label=esc(translate(excluded?'Excluded':'Planned',ledger.settings.language));
    return '<div class="p4-trip-option" data-excluded="'+excluded+'"'+(!excluded&&value.total===value.outstanding&&(!measure||measure.untimed)?' data-full-unpaid="true"':'')+reorderId+'>'+entry+
      '<button type="button" class="p4-scenario-option" data-scenario-trip="'+esc(row.id)+'" aria-pressed="'+excluded+
      '" aria-label="'+esc(translate('Exclude from funding scenario',ledger.settings.language)+' · '+row.data.description)+'">'+label+' ↻</button></div>';
  }).join('');
}

function paymentHistory(ledger,entries){
  const t=key=>esc(translate(key,ledger.settings.language));
  const lookup=new Map(ledger.records.map(row=>[row.id,row]));
  const ids=[...new Set(entries.flatMap(value=>[...value.paymentIds,...value.refundIds]))];
  const records=ids.map(id=>lookup.get(id)).filter(Boolean).sort((a,b)=>(b.data.date??'').localeCompare(a.data.date??''));
  if(!records.length)return '<div class="p4-empty p4-empty-payment">'+t('No payments')+'</div>';
  return '<div class="p4-ledger">'+records.map(record=>{
    const data=record.data;
    const value=paymentValue(ledger,record);
    const alongsideHKD=displayMode(ledger)==='HKD'&&value!==null;
    const settlement=data.currency==='HKD'?'':data.settlement_hkd==null?
      (alongsideHKD?'':value==null?t('No dated valuation')+' · ':'≈ '+fmt(value)+' '+t('historical reference')+' · ')+t('Settlement unconfirmed'):
      t('Confirmed')+(alongsideHKD?'':' '+fmt(value));
    const metadata=[data.payment_instrument??(paymentLabels[data.payment_method]?translate(paymentLabels[data.payment_method],ledger.settings.language):null),
      lookup.get(data.account_id)?.data.description].filter(Boolean).join(' · ');
    const effect=weeklyBalanceEffect(record,lookup)==='BUDGET_ONLY'?'Budget only':data.kind==='REFUND'?'Adds to balance':'Deducts from balance';
    return '<div class="p4-payment" data-record-id="'+esc(record.id)+'"><div><strong>'+esc(data.description)+'</strong><small>'+prettyDate(data.date)+' · '+t(effect)+'</small>'+(metadata?'<small>'+esc(metadata)+'</small>':'')+
      (settlement?'<small>'+settlement+'</small>':'')+'</div><b>'+paymentText(ledger,record)+'</b><div class="p4-payment-actions">'+button(t('Edit payment'),'edit-payment','Pencil','p4-icon-button','aria-label="Edit '+esc(data.description)+'" title="Edit payment" data-payment="'+esc(record.id)+'"')+
      (data.kind==='REFUND'||isSnapshotSettlement(record)?'':button(t('Record refund'),'refund-payment','','','data-payment="'+esc(record.id)+'" data-cost="'+
        esc(entries.find(entry=>entry.paymentIds.includes(record.id))?.id)+'"'))+'</div></div>';
  }).join('')+'</div>';
}
function disclosures(ledger,entries,note,current){
  const t=key=>esc(translate(key,ledger.settings.language));
  const count=new Set(entries.flatMap(value=>[...value.paymentIds,...value.refundIds])).size;
  return '<div class="p4-disclosures"><details data-disclose="payments"'+(current.payments&&count?' open':'')+'><summary>'+icon('Payment')+
    t('Payment history')+' <span>'+count+'</span></summary>'+paymentHistory(ledger,entries)+'</details>'+
    '<details data-disclose="notes"'+(current.notes?' open':'')+'><summary>'+icon('Note')+
    t('Notes')+(note?'<span class="p4-note-preview">'+esc(note.slice(0,100))+'</span>':button(t('Add note'),'note-edit','Plus','p4-note-add'))+
    '</summary>'+(note?'<p class="p4-note">'+esc(note)+'</p>'+button(t('Edit note'),'note-edit','Pencil'):'')+'</details></div>';
}
function layoutTitle(record,isTrip,summary,tripPlanningExamples,language){
  const data=record.data;
  const context=isTrip?esc(tripDateLabel(record,tripPlanningExamples,language)):esc(translate(categories[data.category]??'Budget item',language));
  const desc=isTrip?'<div class="p4-record-route"><span>'+icon('Map')+' '+esc(data.destination)+'</span>'+summary+'</div>':
    '<div class="p4-record-states">'+summary+'</div>';
  const t=key=>esc(translate(key,language));
  const actions=isTrip?recordOptions(t('More trip actions'),
    button(t('Edit trip'),'edit','Pencil')+button(t('AI Import'),'planning-ai','Note')+
    (data.status!=='CANCELLED'?button(t('Cancel trip'),'cancel-trip','','p4-danger'):'')+
    button(t('Delete trip'),'delete','Trash','p4-danger'),true,true):
    button(t('Edit'),'edit','Pencil')+button(t('Record payment'),'payment','Payment','p4-payment-action')+
    recordOptions(t('Item actions'),button(t('Delete item'),'delete','Trash','p4-danger'),true);
  return '<header class="p4-detail-head p4-record-header'+(isTrip?' p4-dossier-head':'')+'"><div class="p4-detail-tools">'+
    button(t(isTrip?'All trips':'All items'),'back','ArrowLeft','p4-back')+
    '<div class="p4-detail-actions" role="group" aria-label="'+t('Record actions')+'">'+actions+'</div></div>'+
    '<div class="p4-dossier-title"><p class="p4-eyebrow">'+context+'</p><h2 data-motion-anchor="title" tabindex="-1">'+esc(data.description)+'</h2>'+desc+'</div></header>';
}
function recordOptions(label,actions,overflow=false){
  const floating=overflow;
  return '<details class="p4-record-options'+(overflow?' p4-overflow':'')+'" data-action-menu><summary title="'+label+'" aria-label="'+label+'">'+
    (overflow?icon('More'):label+icon('ChevronRight'))+'</summary><div'+(floating?' popover="manual" class="workie-action-popup"':'')+'>'+actions+'<p role="alert"></p></div></details>';
}
function paidText(ledger,entry){
  const ids=new Set([...entry.paymentIds,...entry.refundIds]);
  const rows=ledger.records.filter(row=>ids.has(row.id));
  const buckets=new Map();
  for(const {data} of rows){
    const signed=Math.round(data.amount*100)*(data.kind==='REFUND'?-1:1);
    buckets.set(data.currency,(buckets.get(data.currency)??0)+signed);
  }
  const native=[...buckets].map(([code,value])=>fmt(value,code)).join(' · ');
  if(displayMode(ledger)==='HKD'){
    if(entry.paid!==null){
      const approx=rows.some(row=>row.data.currency!=='HKD'&&row.data.settlement_hkd==null);
      const original=[...buckets.keys()].some(code=>code!=='HKD')?' · '+native:'';
      return (approx?'≈ ':'')+fmt(entry.paid)+original;
    }
    if(native)return native+' · '+translate('Dated rate needed',ledger.settings.language);
  }
  return native||fmt(0,entry.currency);
}
function financialFlow(entry,ledger){
  const t=key=>esc(translate(key,ledger.settings.language));
  const numbers=[entry.original,entry.planned,entry.paid];
  const comparable=numbers.every(value=>value!==null&&value>=0);
  const top=comparable?Math.max(...numbers):0;
  const scaleRows=[
    ['original','Original plan',entry.originalNative,entry.originalCurrency,entry.original],
    ['planned','Current budget',entry.required,entry.currency,entry.planned],
    ['paid','Recorded payment',entry.paidNative,entry.currency,entry.paid],
  ];
  return '<section class="p4-flow" aria-labelledby="p4-flow-title"><header><div><h3 id="p4-flow-title">'+t('Financial flow')+'</h3>'+
    '<p>'+t(top?'Shared HKD scale':'Currency valuation needed for comparison')+'</p></div>'+
    '</header>'+
    '<div class="p4-flow-rows">'+scaleRows.map(([kind,label,native,currency,converted])=>
      '<div class="p4-flow-row" data-flow="'+kind+'"><span><i aria-hidden="true"></i>'+t(label)+'</span><div class="p4-flow-track" aria-hidden="true">'+
      (top?'<i style="--bar:'+100*converted/top+'%"></i>':'')+'</div><div class="p4-flow-value"><b'+(kind==='planned'?' data-motion-anchor="money"':'')+'>'+(kind==='paid'?paidText(ledger,entry):moneyText(ledger,native,currency,converted))+'</b>'+'</div></div>').join('')+'</div>'+
    '<div class="p4-flow-result"><div><span>'+t('Outstanding obligation')+'</span><strong>'+moneyText(ledger,entry.remaining,entry.currency,entry.cents)+'</strong>'+
    (entry.closed?'<small>'+t('The unpaid portion was waived or cancelled.')+'</small>':'')+'</div>'+
    (entry.closed&&entry.original!==null&&entry.paid!==null?'<div><span>'+t('Difference from original estimate')+'</span><strong>≈ '+
      fmt(difference(entry.original,entry.paid))+'</strong><small>'+t('Reference comparison · settlement may differ')+'</small></div>':'')+'</div></section>';
}
function paymentAllocationDetails(record,ledger){
  const t=key=>esc(translate(key,ledger.settings.language));
  const methods=budgetAllocations(ledger.records,record.id);
  const month=period=>new Intl.DateTimeFormat(ledger.settings.language==='zh-Hant'?'zh-HK':'en-HK',
    {year:'numeric',month:'short',timeZone:'UTC'}).format(new Date(period+'-01T00:00:00Z'));
  const list=methods.map(method=>'<div><dt>'+esc(method.label)+(method.rows.length===1?
    '<small>'+esc(month(method.rows[0].period))+'</small>':'')+'</dt><dd>'+
    esc(fmt(method.amount,method.currency))+(method.currency!=='HKD'&&method.hkd!==null?'<small>≈ '+esc(fmt(method.hkd,'HKD'))+'</small>':'')+'</dd>'+
    (method.rows.length>1?'<details class="ng-budget-fx-months"><summary>'+t('Monthly breakdown')+'</summary>'+
      method.rows.map(row=>'<div><span>'+esc(month(row.period))+'</span><span>'+esc(fmt(Math.round(row.amount*100),method.currency))+'</span></div>').join('')+'</details>':'')+'</div>').join('');
  return '<section class="ng-budget-fx-allocations p4-payment-allocation'+(list?'':' ng-budget-fx-empty')+'"><h3>'+t('Planned payment allocation')+'</h3>'+
    (list?'<dl>'+list+'</dl>':'<p class="ng-caption">'+t('No linked spending allocations')+'</p>')+'</section>';
}
function refundableDetails(entry,ledger,{compact=false}={}){
  if(!entry?.refundable)return '';
  const label=key=>esc(translate(key,ledger.settings.language)),values=entry.refundable;
  const metrics='<dl>'+refundableMetrics.map(([title,key])=>'<div><dt>'+label(title)+'</dt><dd>'+
    (values[key]===null&&values[key+'Hkd']===null?'<span class="workie-missing-value" aria-label="Amount unavailable">—</span>':
      esc(moneyText(ledger,values[key],entry.currency,values[key+'Hkd'])))+'</dd></div>').join('')+'</dl>';
  return compact?'<details class="p4-refund-details"><summary>'+label('Refundable details')+'</summary>'+metrics+'</details>':
    '<section class="p4-refund-details"><h3>'+label('Refundable details')+'</h3>'+metrics+'</section>';
}
const pendingDuration=(t,showLabel=false)=>'<span class="p4-duration-pending" aria-label="'+t('Duration has not been recorded')+'">'+
  (showLabel?t('Duration pending'):'—')+'</span>';
const missingAmount=t=>'<span class="ng-skeleton-line ng-unrecorded" role="img" aria-label="'+t(missingAmountLabel)+'" title="'+t(missingAmountLabel)+'"></span>';
const missingTime=(label,kind='duration')=>'<span class="workie-missing-value" data-time-missing="'+kind+'" aria-label="'+label+'">—</span>';
function durationText(minutes,language){
  if(language!=='zh-Hant')return duration(minutes);
  const hours=Math.floor(minutes/60),remaining=minutes%60;
  return (hours?hours+' 小時':'')+(hours&&remaining?' ':'')+(remaining||!hours?remaining+' 分鐘':'');
}
function timelineMarkup(sc,selected,language){
  const t=key=>esc(translate(key,language)),fmt=minutes=>esc(durationText(minutes,language));
  const stages=sc.stages.filter(row=>!row.cancelled);
  const timed=stages.filter(row=>Number.isFinite(row.minutes));
  const measured=timed.filter(row=>row.minutes>0);
  const estimated=measured.some(row=>row.timeState!=='Confirmed');
  const incomplete=timed.length!==stages.length;
  const scale=sc.total>0&&!incomplete;
  const coverage=t('{timed} of {total} stages timed').replace('{timed}',timed.length).replace('{total}',stages.length);
  const ticks=[];
  if(scale){
    const step=Math.max(60,Math.ceil(sc.total/2520)*360);
    for(let mark=0;mark<sc.total;mark+=step)if(!mark||sc.total-mark>=step*.5)ticks.push(mark);
    ticks.push(sc.total);
  }
  const metric=(label,value)=>'<div><dt>'+t(label)+'</dt><dd>'+
    (value===null?pendingDuration(t):fmt(value))+'</dd></div>';
  const proportional=scale?'<div class="p4-tick" aria-hidden="true">'+ticks.map((mark,i)=>
    '<span style="--tick:'+mark/sc.total*100+'%" data-edge="'+(i===0?'start':i===ticks.length-1?'end':'middle')+'">'+fmt(mark)+'</span>').join('')+
    '</div><div class="p4-strip" role="group" aria-label="'+t('Proportional hourly scale')+'">'+measured.map(row=>
      '<button type="button" data-stage="'+esc(row.id)+'" aria-label="'+esc(stageName(row))+' · '+fmt(row.minutes)+
      '" data-mode="'+row.mode+'" aria-pressed="'+String(row.id===selected)+'" style="--fraction:'+row.minutes/sc.total+'">'+
      (row.minutes/sc.total>.14?'<span>'+esc(row.mode==='stay'?stageName(row):places[row.to].name)+'</span><b>'+fmt(row.minutes)+'</b>':'')+'</button>').join('')+'</div>':'';
  const sequence=!scale&&stages.length?
    '<div class="p4-sequence"><p>'+t('Stage order · not to scale')+'</p><ol>'+stages.map((row,i)=>
      '<li><button type="button" data-stage="'+esc(row.id)+'" aria-pressed="'+String(row.id===selected)+'" aria-label="'+
      esc(stageName(row))+' · '+(row.minutes===null?t('Duration pending'):fmt(row.minutes))+'" data-mode="'+row.mode+'" data-duration-kind="'+(row.mode==='stay'?'stay':'transport')+'"><span class="p4-sequence-index">'+(i+1)+'</span>'+modeIcon(row)+'<span>'+esc(row.mode==='stay'?stageName(row):places[row.to].name)+
      '</span><small>'+ (row.minutes===null?'—':fmt(row.minutes))+'</small></button></li>').join('')+'</ol></div>':'';
  const hasStay=stages.some(row=>row.mode==='stay'),hasTransport=stages.some(row=>row.mode!=='stay');
  return '<section class="p4-timeline" aria-label="'+t('Time Strip')+'" data-time-layout="'+(scale?'hourly':timed.length?'partial':'sequence')+'">'+
    '<header><div><h3>'+t('Time Strip')+'</h3><p>'+coverage+(scale?' · '+t(estimated?'Includes estimated hours':'Confirmed elapsed hours'):'')+'</p>'+
    '</div><dl>'+metric(scale&&!sc.hasGap?'Timed stages':'Known stage time',timed.length?sc.total:null)+
    (hasStay?metric('At destinations',timed.some(row=>row.mode==='stay')?sc.stayed:null):'')+
    (hasTransport?metric('In transit',timed.some(row=>row.mode!=='stay')?sc.transit:null):'')+'</dl></header>'+
    proportional+(stages.length?'<div class="p4-time-key" aria-hidden="true">'+
      (hasStay?'<span data-duration-kind="stay"><i></i>'+t('At destinations')+'</span>':'')+
      (hasTransport?'<span data-duration-kind="transport"><i></i>'+t('In transit')+'</span>':'')+'</div>':'')+
    sequence+(sc.hasGap&&scale?'<p class="p4-time-key">'+t('Unallocated time excluded')+'</p>':'')+'</section>';
}
function stageDetails(row,editing=false,language){
  if(!row)return '';
  const t=key=>esc(translate(key,language)),stay=row.mode==='stay';
  const fmt=minutes=>esc(durationText(minutes,language));
  const clock=(moment,place,date,kind)=>{
    const value=localTime(moment,place,true,language==='zh-Hant'?'zh-HK':'en-GB');
    return (Number.isFinite(moment)&&value!=='Time unknown'?esc(value):
      (date?'<span>'+esc(date)+'</span>':'')+missingTime(t(kind==='departure'?'Departure time has not been recorded':'Arrival time has not been recorded'),kind));
  };
  return '<div class="p4-stage-title"'+(editing?'':' data-stage-summary')+'><div><p>'+modeIcon(row)+' '+t(modeLabels[row.mode])+' '+pill(row.status,t(row.status))+'</p>'+
    '<h3>'+esc(stageName(row))+'</h3></div><div class="p4-stage-time"><small>'+t('Time')+'</small><strong>'+
    (row.minutes===null?pendingDuration(t,true):fmt(row.minutes))+'</strong></div></div>'+
    '<dl class="p4-local-times"'+(editing?'':' data-stage-summary')+'><div><dt>'+t(stay?'Arrive':'Depart')+'</dt><dd>'+
    clock(row.start,row.from,row.data?.departure_date,'departure')+'</dd></div><div><dt>'+t(stay?'Depart':'Arrive')+'</dt><dd>'+
    clock(row.end,row.to,row.data?.arrival_date,'arrival')+'</dd></div></dl>'+
    (row.data?'<p class="p4-stage-operational">'+esc([row.data.operator,row.data.service_number].filter(Boolean).join(' · '))+'</p>'+
      '<p class="p4-stage-decision">'+t(row.planningStatus==='APPROVED'?'Approved plan':'Proposed plan')+
      (row.minutes!==null?' · '+t(row.timeState):'')+'</p>'+
      [row.data.accommodation,row.data.transfer,row.data.source].filter(Boolean).map(text=>'<p class="p4-stage-note">'+esc(text)+'</p>').join(''):'')+
    (row.note?'<p class="p4-stage-note">'+esc(row.note)+'</p>':'')+
    (!editing?'<div class="p4-stage-actions">'+button(t('Edit stage'),'edit-stage','Pencil','p4-stage-edit')+
      (row.timeState==='Confirmed'?'':button(t(row.minutes===null?'Add duration':'Edit duration'),'duration',row.minutes===null?'Plus':'Pencil','p4-stage-edit'))+
      recordOptions(t('Stage actions'),button(t('Delete stage'),'delete-stage','Trash','p4-danger'),true)+'</div>':
      '<form class="p4-edit-stage"><h4>'+t(stay?'Estimated stay':'Estimated travel time')+'</h4><label>'+t('Hours')+
      '<input name="hours" inputmode="numeric" type="number" min="0" max="744" step="1" required value="'+
      (row.minutes===null?'':Math.floor(row.minutes/60))+'"></label><label>'+t('Minutes')+
      '<input name="minutes" inputmode="numeric" type="number" min="0" max="59" step="1" required value="'+
      (row.minutes===null?'':row.minutes%60)+'"></label><output class="p4-end-preview">'+t('Other stages keep their existing times.')+'</output><div>'+
      button(t('Cancel'),'cancel-duration')+'<button class="p4-btn p4-emphasis" type="submit">'+t('Apply duration')+'</button></div><p role="alert"></p></form>');
}
function itineraryRows(sc,active,language){
  const t=key=>esc(translate(key,language));
  return '<header class="p4-itinerary-header"><h3>'+t('Itinerary')+'</h3>'+button(t('Add stage'),'add-stage','Plus')+'</header><ol>'+
    sc.stages.map(row=>'<li><button type="button" data-stage="'+esc(row.id)+'" aria-pressed="'+String(row.id===active)+'">'+
      '<span>'+modeIcon(row)+'</span><span><strong>'+esc(stageName(row))+'</strong><small>'+
      (row.cancelled?t('Cancelled')+' · ':'')+t(modeLabels[row.mode])+'</small></span><span class="p4-list-time"><small>'+t('Time')+'</small><b>'+
      (row.minutes===null?pendingDuration(t):esc(durationText(row.minutes,language)))+'</b></span></button></li>').join('')+'</ol>';
}
function tripFinances(ledger,model,record,current){
  const t=key=>esc(translate(key,ledger.settings.language));
  const value=tripValues(ledger,model,record);
  const obligations=value.plan.obligations;
  const byId=new Map(obligations.map(entry=>[entry.id,entry]));
  const costs=ledger.records.filter(row=>['budget_item','trip_budget_item'].includes(row.entity)&&row.data.trip_id===record.id);
  const linked=expenseGroups(costs,byId,{ledger,scope:'Trip:'+record.id,renderRow:item=>{
    const entry=byId.get(item.id),id='data-cost="'+esc(item.id)+'"';
    const status=entry?payState(entry):'Excluded from funding';
    const hasDetails=entry&&(status!=='Unpaid'||entry.complete||entry.paymentIds.length||entry.refundIds.length||
      entry.remaining!==entry.required||entry.cents!==entry.planned);
    return '<div class="p4-cost-row" data-reorder-id="'+esc(item.id)+'">'+
      '<button type="button" class="p4-cost-open p4-row" data-act="edit-cost" '+id+' aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown">'+
      '<strong class="p4-row-name">'+esc(item.data.description)+'</strong><b class="p4-row-amount">'+
      rowMoney(entry?moneyText(ledger,entry.required,entry.currency,entry.planned):fmt(Math.round(item.data.amount*100),item.data.currency))+'</b>'+
      paymentStateMarkup(item,status,ledger.settings.language)+
      (hasDetails?'<small class="p4-row-balance">'+remainingText(moneyText(ledger,entry.remaining,entry.currency,entry.cents),ledger)+
        ' · '+t('Recorded payment')+' '+paidText(ledger,entry)+'</small>':'')+'</button><div class="p4-cost-actions">'+
      (entry?button(t('Payment'),'trip-payment','Payment','p4-icon-button','aria-label="Record payment for '+esc(item.data.description)+'" '+id):'')+
      recordOptions(t('Cost actions'),button(t('Delete cost'),'delete-cost','','p4-danger',id),true)+'</div>'+
      refundableDetails(entry,ledger,{compact:true})+'</div>';
  }});
  return '<section class="p4-trip-costs"><header><h3>'+esc(translate('Trip finances',ledger.settings.language))+'</h3>'+((model.scenarioExcludedTrips??[]).includes(record.id)?'<p class="ng-caption">'+t('Excluded from funding')+' · '+t('Original trip estimate')+'</p>':'')+'<dl><div><dt>'+t('Estimated total')+'</dt><dd>'+fmt(value.total)+
    '</dd></div><div><dt>'+t('Paid so far')+'</dt><dd>'+fmt(value.paid)+'</dd></div><div><dt>'+t('Still to pay')+'</dt><dd>'+fmt(value.outstanding)+
    '</dd></div></dl></header>'+(linked?'<div class="p4-cost-list"><h4>'+esc(translate('Linked costs',ledger.settings.language))+'</h4>'+linked+'</div>':'')+
    disclosures(ledger,obligations,record.data.note,current)+'</section>';
}
function planningOverview(value,example,maturity,language){
  const t=key=>esc(translate(key,language));
  const candidates=example.candidates??[];
  const label=maturity==='Preliminary'?'Candidate destinations':'Trip idea';
  const budget=null; // The authoritative trip finances immediately below already show the estimate.
  return '<section class="p4-trip-planning p4-empty-route" aria-label="Trip planning"><div class="p4-planning-title">'+icon('Map')+
    '<div><h3>'+t(label)+'</h3><p>'+t(maturity==='Preliminary'?'Visit order and travel times are open.':
    'Itinerary pending. Keep the destination and initial budget here while you research.')+'</p></div></div>'+
    (candidates.length?'<ul class="p4-planning-candidates">'+candidates.map(city=>'<li>'+esc(city)+'</li>').join('')+'</ul>':'')+
    (example.approximate||budget?'<dl class="p4-planning-facts">'+
      (example.approximate?'<div><dt>Estimated duration</dt><dd>'+esc(example.approximate)+'</dd></div>':'')+
      (budget?'<div><dt>Preliminary budget</dt><dd>'+esc(budget)+'</dd></div>':'')+'</dl>':'')+
    (example.purpose?'<p class="p4-planning-purpose">'+esc(example.purpose)+'</p>':'')+
    '<div class="p4-planning-next">'+(example.next?'<p>'+esc(example.next)+'</p>':'')+
    button(t('Plan with AI'),'planning-ai','Note')+'</div></section>';
}
function field(label,name,value,attributes=''){
  return '<label>'+label+'<input name="'+name+'" value="'+esc(value)+'" '+attributes+'></label>';
}
function property(label,name,value,choices){
  const summary=choices?choices[value]:value?prettyDate(value):'Add date';
  const editor=choices?'<select name="'+name+'" aria-label="'+label+'">'+options(choices,value)+'</select>':
    '<input name="'+name+'" aria-label="'+label+'" type="date" value="'+esc(value)+'">';
  return '<div class="p4-property"><button type="button" data-act="property" aria-expanded="false" aria-controls="p4-property-'+name+'">'+
    '<span>'+label+'</span><strong>'+esc(summary)+'</strong>'+icon('ChevronRight')+'</button>'+
    '<div id="p4-property-'+name+'" class="p4-property-control" hidden>'+editor+button('Done','done-property')+'</div></div>';
}
function editForm(record,isTrip,language){
  const t=key=>esc(translate(key,language));
  const data=record?.data??{};
  const defaultCategory=Object.hasOwn(categories,state.Budget.filter)?state.Budget.filter:'TRANSPORT';
  const kind=data.kind??(record||state.Budget.filter!=='REFUNDABLE'?'COST':'SECURITY_DEPOSIT');
  const notes='<details class="p4-composer-notes"><summary>Notes'+(data.note?'<span>Added</span>':'')+'</summary>'+
    '<div class="p4-note-editor"><textarea aria-label="Notes" placeholder="Add a note" name="note" rows="3">'+esc(data.note)+
    '</textarea></div></details>';
  const identity='<label class="p4-item-identity"><span class="ng-screen-reader">'+(isTrip?'Trip name':'Item name')+'</span>'+
    '<textarea data-motion-anchor="title" name="description" rows="1" placeholder="'+(isTrip?'Name this trip':'Name this item')+'" maxlength="240" required>'+
    esc(data.description)+'</textarea>'+icon('Pencil')+'</label>';
  const fields=isTrip?'<div class="p4-form-grid">'+field(t('Destination'),'destination',data.destination,'required class="p4-input-destination"')+
    field(t('Departure'),'start_date',data.start_date,'type="date"')+field(t('Return'),'end_date',data.end_date,'type="date"')+
    '<label>'+t('Status')+'<select name="status">'+options(Object.fromEntries(Object.entries(statusNames).map(([id,label])=>[id,translate(label,language)])),data.status??'PLANNED')+'</select></label></div>'+notes:
    '<div class="workie-money-entry p4-composer-amount"><label class="workie-money-number"><span>Planned amount</span>'+
    '<input data-motion-anchor="money" name="amount" type="number" inputmode="decimal" min="0" step=".01" required placeholder="Enter amount" value="'+esc(data.amount)+'"></label>'+
    '<label class="workie-money-currency"><span class="ng-screen-reader">Currency</span>'+
    '<input name="currency" value="'+esc(data.currency??'HKD')+'" pattern="[A-Za-z]{3}" maxlength="3" autocapitalize="characters" spellcheck="false" required></label></div>'+
    '<div class="p4-property-list">'+property('Category','category',data.category??defaultCategory,categories)+
    property('Due date','due_date',data.due_date)+property('Priority','priority',data.priority??'MEDIUM',{HIGH:'High',MEDIUM:'Normal',LOW:'Low'})+
    property('Completed on','completed_on',data.completed_on)+
    '<label>'+t('Outstanding obligation')+'<select name="obligation_status"><option value="">'+t('Open')+'</option>'+
      options({WAIVED:t('Waived'),CANCELLED:t('Cancelled')},data.obligation_status)+'</select></label>'+
    '<div class="p4-refund-editor"><label>Refundability<select name="kind">'+options(budgetKinds,kind)+'</select></label>'+
    '<div data-refund-input'+(kind==='SECURITY_DEPOSIT'?'':' hidden')+'>'+field('Refundable part','refundable_amount',data.refundable_amount,'type="number" min="0" step=".01" inputmode="decimal" aria-describedby="p4-refund-part-hint"')+
    '<small id="p4-refund-part-hint">Leave blank if the full amount is refundable.</small></div></div><div data-recommendation-editor></div>'+notes+'</div>';
  return '<form class="p4-record-form p4-composer">'+identity+fields+
    '<p class="p4-form-error" role="alert"></p><div class="p4-form-actions">'+button('Cancel','cancel')+
    '<button type="submit" class="p4-btn p4-emphasis">'+t(record?'Save changes':isTrip?'Create record':'Add item')+'</button></div></form>';
}

const morph=morphSurface;
export function renderStageZero({view,content,header,ledger,model,tripPlanningExamples={},save,deleteRecord,editCost,cancelTrip,openPayment,editPayment,aiAction,openScopedAI,tripAction,scenarioExcluded=new Set(),toggleScenarioTrip,prerequisite,prerequisiteFor=()=>null,beforeRecordChange=()=>true}){
  rebasePresentationLedger=next=>{ledger=next;};
  const locationWatches=new WeakSet();
  let mapGeometry=null;
  const isTrip=view==='Trips', current=state[view],language=ledger.settings.language;
  const t=key=>esc(translate(key,language));
  const records=ledger.records.filter(record=>isTrip?record.entity==='trip':
    record.entity==='budget_item'||record.entity==='trip_budget_item'&&isRefundable(record));
  const inFilter=row=>isTrip||(current.filter==='REFUNDABLE'?isRefundable(row):row.entity==='budget_item'&&
    (current.filter==='all'||row.data.category===current.filter));
  if(!records.some(record=>inFilter(record)&&record.id===current.selection))current.selection=records.find(inFilter)?.id??null;
  const outer=document.createElement('div');outer.className='p4-workspace';
  outer.dataset.workspace=view.toLowerCase();
  outer.dataset.state=records.length?'complete':'empty';
  if(current.opened)outer.dataset.open='true';
  const tools=document.createElement('div');tools.className='p4-commands';tools.setAttribute('role','group');tools.setAttribute('aria-label',isTrip?'Trip actions':'Budget actions');
  tools.innerHTML=button(t(isTrip?'Add trip':'Add item'),'add','Plus','p4-emphasis');
  tools.append(aiAction());
  header.append(tools);
  const create=()=>changeEdit('create');
  tools.querySelector('[data-act=add]').onclick=create;
  outer.innerHTML=board(model,ledger,isTrip,!records.length)+'<div class="p4-split"><aside class="p4-list" aria-label="'+(t(isTrip?'Trips':'Budget items'))+
    '"><header><div><h2>'+(t(isTrip?'Trip plans':'Budget items'))+'</h2><span>'+records.length+'</span></div>'+
    '<div class="p4-list-toolbar"><details class="p4-list-tools" data-action-menu><summary aria-label="'+t('Filter')+'" title="'+t('Filter')+'">'+icon('Filter')+'<span>'+t('Filter')+'</span></summary><div class="p4-list-controls workie-action-popup" popover="manual" data-align="end"><label><span>'+t('Filter')+'</span><select data-filter aria-label="'+(isTrip?t('Filter trips'):'Filter categories')+'">'+
    options(isTrip?Object.fromEntries(Object.entries(filtersTrips).map(([key,label])=>[key,translate(label,language)])):filtersBudget,current.filter)+'</select></label>'+(!isTrip?'<div class="p4-menu-group-actions">'+button('Expand all','expand-groups','','','data-group-scope="Budget"')+button('Collapse all','collapse-groups','','','data-group-scope="Budget"')+'</div>':'')+'</div></details></div></header><div class="p4-rows" role="region" aria-label="'+t(isTrip?'Trip plans':'Budget items')+'"></div></aside>'+
    '<article class="p4-detail" aria-label="'+t(isTrip?'Trip details':'Budget item details')+'"></article></div>';
  content.append(outer);
  if(prerequisite)outer.querySelector('.p4-board').append(prerequisite);
  attachBoardMotion(outer,view);
  const detail=outer.querySelector('.p4-detail');
  const list=outer.querySelector('.p4-rows');
  let measureFollow;
  function revealInDocument(target,{alignStart=false}={}){
    if(!target)return;
    const bounds=measureFollow?.();
    if(!bounds){target.scrollIntoView({block:alignStart?'start':'nearest'});return;}
    const {top,bottom}=target.getBoundingClientRect();
    if(!alignStart&&top>=bounds.top-1&&bottom<=bounds.bottom)return;
    const column=detail.getBoundingClientRect();
    const followsPastTop=detail.hasAttribute('data-follow')&&column.height>bounds.bottom-bounds.top;
    const naturalTop=followsPastTop?detail.parentElement.getBoundingClientRect().top+top-column.top:top;
    const headerHeight=alignStart&&detail.hasAttribute('data-follow-heading')?detail.firstElementChild.offsetHeight:0;
    window.scrollBy({top:alignStart||top<bounds.top?naturalTop-bounds.top-headerHeight:bottom-bounds.bottom,behavior:'instant'});
  }
  let stageEditing=false;
  const get=()=>records.find(row=>row.id===current.selection);
  // Move the whole Trip row, including its independent scenario control.
  // Animating only the description leaves the status button over another trip.
  const motionRow=row=>isTrip?(row.closest('[data-reorder-id]')??row):row;
  const measureList=()=>new Map([...list.querySelectorAll('[data-record]')].filter(row=>row.getClientRects().length)
    .map(row=>[row.dataset.record,motionRow(row).getBoundingClientRect().top+window.scrollY]));
  function animateRows(before,added){
    if(!before||!permitsMotion())return;
    for(const row of list.querySelectorAll('[data-record]')){
      if(!row.getClientRects().length)continue;
      const old=before.get(row.dataset.record);
      const target=motionRow(row);
      const shift=old===undefined?0:old-target.getBoundingClientRect().top-window.scrollY;
      if(Math.abs(shift)>1)move(target,'reflow',[{translate:'0 '+shift+'px'},{translate:'none'}]);
      else if(row.dataset.record===added)move(target,'reflow',[{translate:'0 -6px',opacity:.55},{translate:'none',opacity:1}]);
    }
  }
  function resumeListMotion(){
    const pending=pendingLists.get(view);
    if(!pending||!list.getClientRects().length)return;
    pendingLists.delete(view);
    animateRows(pending.bounds,pending.added);
  }
  function mountOrdering(host,fullGroup){
    for(const group of host){
      reorderRows(group,async(ids,focused)=>{
        if(!decide())return;
        const visible=new Set(ids),all=recordOrder(fullGroup(group));
        const reference=new Map(all.map(row=>[row.id,row]));
        let index=0;
        const order=all.map(row=>visible.has(row.id)?reference.get(ids[index++]):row);
        const operations=recordOrderOperations(order);
        if(!operations.length)return;
        try{
          const {next}=await prepareBatch(ledger,JSON.stringify({protocol:'workie-transfer',version:1,batch_id:crypto.randomUUID(),operations}));
          await save(next,'Reorder records');
          const moved=content.querySelector('[data-reorder-id="'+CSS.escape(focused)+'"]');
          (moved?.matches('button')?moved:moved?.querySelector('button'))?.focus({preventScroll:true});
        }catch(problem){
          const message=document.createElement('p');message.role='alert';message.textContent=problem.message;group.before(message);
        }
      });
    }
  }
  const sameCategory=(rows,group)=>rows.filter(row=>(categories[row.data.category]?row.data.category:'UNCLASSIFIED')===
    group.parentElement.dataset.expenseGroup.split(':').at(-1));
  function drawList(reflow=false){
    if(!records.length){
      list.innerHTML='<div class="p4-empty workie-empty-records"><strong>'+(isTrip?'Plan a trip':'Plan your costs')+'</strong>'+
        '<p>'+(isTrip?'Start with a destination. Add the itinerary later.':'Add a planned cost to build your budget.')+'</p></div>';
      return;
    }
    const previous=reflow&&permitsMotion()?measureList():null;
    list.innerHTML=isTrip?tripList(records,model,ledger,current,tripPlanningExamples,scenarioExcluded):budgetList(records,model,current,ledger);
    if(isTrip){
      if(!list.dataset.orderBound){mountOrdering([list],()=>records);list.dataset.orderBound='true';}
    }else if(current.filter!=='REFUNDABLE')mountOrdering(list.querySelectorAll('.p4-category-records'),group=>
      sameCategory(records.filter(row=>row.entity==='budget_item'),group));
    for(const row of list.querySelectorAll('[data-record]')){
      row.setAttribute('aria-pressed',String(row.dataset.record===current.selection));
    }
    for(const row of list.querySelectorAll('button[data-record]')){
      touchRow(row,()=>{
        list.querySelector('.p4-touch-action')?.remove();
        const control=document.createElement('button');
        control.className='p4-touch-action ng-button secondary';control.type='button';
        control.textContent=translate(isTrip?'Open itinerary':'Record payment',language);
        control.addEventListener('click',()=>{
          if(!decide())return;
          if(isTrip){selectRecord(row.dataset.record);goToTripSection?.(1);}
          else {const item=records.find(record=>record.id===row.dataset.record);if(item)openPayment(item);}
        });
        row.after(control);
      },{hold:false});
    }
    animateRows(previous);
    resumeListMotion();
  }
  const decide=()=>beforeRecordChange()&&(!detail.querySelector('.p4-record-form[data-dirty=true],.p4-edit-stage[data-dirty=true],.p4-itinerary-form[data-dirty=true]')||confirm('Discard unsaved changes?'));
  function changeEdit(mode){
    if(!decide())return;
    outer.querySelector('.p4-list-tools').open=false;
    stageEditing=false;
    const previous=working;
    working=mode?{view,mode,fromList:!current.opened}:null;
    if(mode&&narrow()&&!current.opened)current.listScroll=window.scrollY;
    if(!mode&&previous?.mode==='create'&&previous.fromList&&narrow())return returnToList();
    if(mode){current.opened=true;outer.dataset.open='true';}
    morph(detail,drawDetail,()=>detail.querySelector(mode?(narrow()?'h2':'[name=description]'):'[data-act=edit]'));
    if(mode&&!narrow())revealInDocument(detail.querySelector('h2'));
    if(mode==='create'&&narrow()&&working.fromList)slideMotion(detail,1);
    if(narrow()&&mode)window.scrollTo({top:0,behavior:'instant'});
  }
  let goToTripSection;
  function drawDetail(){
    releaseTripNavigation?.();releaseTripNavigation=null;
    clearStageZero();
    const record=get();
    detail.dataset.recordId=record?.id??'';
    outer.toggleAttribute('data-editing',working?.view===view);
    if(working?.view===view) {
      const source=working.mode==='edit'?record:null;
      detail.innerHTML='<header class="p4-detail-head p4-edit-heading"><h2 tabindex="-1">'+
        t(source?(isTrip?'Edit trip':'Edit item'):(isTrip?'New trip':'New item'))+
        '</h2></header>'+editForm(source,isTrip,language);
      if(!isTrip)detail.querySelector('[data-recommendation-editor]').append(
        recommendationEditor(source?.data[recommendationField],key=>translate(key,language)));
    }else if(!record){
      detail.dataset.state='empty';
      detail.innerHTML='<header class="p4-detail-head"><h2>'+(isTrip?'Trip dossier':'Item details')+'</h2></header>'+
        '<div class="p4-detail-template"><p>'+(isTrip?'A trip’s route, itinerary and costs appear here.':'An item’s estimate and payment history appear here.')+'</p>'+
        '<dl><div><dt>'+(isTrip?'Travel dates':'Planned amount')+'</dt><dd>'+missingAmount(t)+'</dd></div>'+
        '<div><dt>'+(isTrip?'Trip costs':'Payments')+'</dt><dd>'+missingAmount(t)+'</dd></div></dl>'+
        button(isTrip?'Add trip':'Add item','create-detail','Plus')+'</div>';
    }
    else if(isTrip)drawTrip(record);
    else {
      const entry=model.obligations.find(value=>value.id===record.id);
      detail.dataset.state=!entry||entry.paid===null||entry.remaining===null?'partial':'complete';
      detail.innerHTML=layoutTitle(record,false,paymentStateMarkup(record,entry?payState(entry):'Excluded from funding',language)+
        (isRefundable(record)?pill(translate('Refundable',ledger.settings.language)):'')+
        (entry?.complete?'<span>'+t('Completed')+'</span>':''),null,language)
        +(entry?financialFlow(entry,ledger)+refundableDetails(entry,ledger):'')+paymentAllocationDetails(record,ledger)+(entry?disclosures(ledger,[entry],record.data.note,current):'');
      const needed=entry&&prerequisiteFor([entry]);
      if(needed)detail.querySelector('.p4-flow').append(needed);
    }

  }
  function drawTrip(record){
    mountedMap?.destroy();mountedMap=null;mapGeometry=null;
    const itinerary=persistedItinerary(ledger,record);
    const example=tripPlanningExamples[record.id]??{};
    const maturity=example.approved?'Confirmed plan':itinerary?'Detailed plan':example.candidates?'Preliminary':'Not planned';
    detail.dataset.maturity=maturity;
    detail.dataset.state=itinerary?'complete':'partial';
    const status=scenarioExcluded.has(record.id)&&record.data.status==='PLANNED'?'Excluded':statusNames[record.data.status]??record.data.status;
    detail.innerHTML=layoutTitle(record,true,pill(status,t(status))+
      '<span class="p4-plan-state">'+t(maturity)+'</span>',tripPlanningExamples,language)+
      (itinerary?'<section class="p4-geography" aria-label="'+t('Geographical timeline')+'"><div class="p4-map" aria-label="'+t('Travel route')+'">'+
        '<span class="p4-map-label">'+esc(record.data.destination||record.data.description)+'</span>'+
        '<div class="p4-route-controls" hidden>'+button(t('Replay route'),'replay','Play')+
        button(t('Skip'),'skip','','','disabled')+'</div></div><div class="p4-map-caption"><span class="p4-map-legend"><span data-map-line="verified">'+t('Saved route')+'</span><span data-map-line="planned">'+t('Planned connection')+'</span></span>'+'<span class="p4-map-sources"><a aria-label="Natural Earth mapping sources" href="./nextgen/p4-map/sources.html" target="_blank" rel="noopener">Map sources</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap · Photon</a></span></div><div class="p4-location-resolution"></div>'+
        '<div class="p4-timeline-slot"></div></section><div class="p4-trip-stages"><section class="p4-stage" aria-label="'+t('Selected stage')+'"></section>'+
        '<section class="p4-itinerary" aria-label="'+t('Stage-by-stage itinerary')+'"></section></div>':
        planningOverview(tripValues(ledger,model,record),example,maturity,language)+'<div class="p4-trip-stages"><section class="p4-stage"></section><section class="p4-itinerary"><header class="p4-itinerary-header"><h3>'+t('Itinerary')+'</h3>'+button(t('Add stage'),'add-stage','Plus')+'</header></section></div>')+
      tripFinances(ledger,model,record,current);
    goToTripSection=tripNavigation(detail,t);
    mountOrdering(detail.querySelectorAll('.p4-cost-list .p4-category-records'),group=>
      sameCategory(ledger.records.filter(row=>['budget_item','trip_budget_item'].includes(row.entity)&&row.data.trip_id===record.id),group));
    const primary=tripAction?.(record);
    if(primary)detail.querySelector('.p4-detail-actions').prepend(primary);
    else if(['DRAFT','PLANNED'].includes(record.data.status)){
      detail.querySelector('.p4-detail-actions').insertAdjacentHTML('afterbegin',itinerary?
        button(t('Review itinerary'),'review-itinerary','List','p4-emphasis'):
        button(t('Add stage'),'add-stage','Plus','p4-emphasis'));
    }
    if(!itinerary)return;
    if(!itinerary.stages.some(row=>row.id===stageSelection[record.id]))stageSelection[record.id]=(itinerary.stages.find(row=>!row.cancelled)??itinerary.stages[0])?.id;
    drawStages(record);
    refreshTripLocations(record,itinerary);
  }
  function refreshTripLocations(record,itinerary=persistedItinerary(ledger,record)){
    const frame=detail.querySelector('.p4-map'),panel=detail.querySelector('.p4-location-resolution');
    if(!frame||!panel||!itinerary)return;
    const mapped=mappedStages(itinerary.stages),active=stageSelection[record.id];
    const geometry=JSON.stringify(mapped.map(({id,mode,from,to,geometry})=>[id,mode,from,to,geometry]));
    const items=itineraryLocations(itinerary.stages);
    const missing=itinerary.stages.flatMap(row=>{
      if(row.cancelled)return [];
      const endpoints=[['departure',row.from],['arrival',row.to]];
      if(row.mode==='stay'){
        return endpoints.some(([prefix,key])=>row.data[prefix+'_location']||knownMapPlace(key))?[]:
          [{row,prefix:'arrival'}];
      }
      return endpoints.filter(([prefix,key])=>!row.data[prefix+'_location']&&!knownMapPlace(key)).map(([prefix])=>({row,prefix}));
    });
    const locations=items.map(item=>{
      const result=locationResult(item.name,item.country);
      const state=result?.selected?'resolved':needsLocationLookup(item)?'pending':
        result?.failed||navigator.onLine===false&&!result?.candidates?.length?'unavailable':'review';
      return {item,result,state};
    });
    const pending=locations.filter(row=>row.state==='pending');
    const unavailable=locations.some(row=>row.state==='unavailable');
    const needsReview=missing.length>0||locations.some(row=>row.state==='review');
    frame.querySelector('.p4-route-controls').hidden=!mapped.some(row=>row.mode!=='stay'&&row.geometry?.length);
    if(geometry!==mapGeometry){
      mapGeometry=geometry;
      const focused=frame.contains(document.activeElement);
      mountedMap?.destroy();mountedMap=null;
      frame.querySelector('.cartography')?.remove();
      frame.querySelector('.p4-map-pending')?.remove();
      frame.dataset.drawing='false';
      frame.querySelector('[data-act=skip]').disabled=true;
      if(mapped.length){
        mountedMap=mountMap(frame,mapped,{view:'b',language,select:id=>selectStage(record,id),
          finish:()=>{const skip=frame.querySelector('[data-act=skip]');if(skip)skip.disabled=true;}});
        mountedMap.update(mapped,active);
        if(focused)frame.querySelector('[aria-pressed=true], .p4-route-controls:not([hidden]) button')?.focus({preventScroll:true});
      }else{
        const status=document.createElement('div');
        status.className='p4-map-pending';status.setAttribute('role','status');
        frame.append(status);
      }
    }
    const status=frame.querySelector('.p4-map-pending');
    frame.toggleAttribute('data-map-empty',!mapped.length);
    frame.toggleAttribute('data-map-loading',!mapped.length&&pending.length>0);
    if(status&&pending.length){
      if(!status.firstElementChild?.matches('.ng-skeleton')){
        const element=(tag,attrs,...children)=>{
          const node=document.createElement(tag);
          for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
          node.append(...children);
          return node;
        };
        status.removeAttribute('role');
        status.replaceChildren(workspaceSkeleton(element,'map',t('Finding locations…')));
      }
    }else if(status){
      status.setAttribute('role','status');
      status.innerHTML=icon('Map')+'<span>'+t(unavailable?'Location search temporarily unavailable':
        needsReview?'Locations needed for the map':'Add a place to show the map.')+'</span>'+
        (unavailable?button(t('Location lookup'),'location-lookup'):
          needsReview?button(t('Review locations'),'review-locations'):button(t('Edit stage'),'edit-stage','Pencil'));
    }
    const expanded=panel.querySelector('.p4-resolved-locations')?.open;
    const unresolvedOpen=panel.querySelector('.p4-unresolved-locations')?.open;
    const lookupOpen=panel.querySelector('.p4-location-lookup')?.open;
    const drafts=new Map([...panel.querySelectorAll('details[data-location-key]')].map(node=>[node.dataset.locationKey,{
      open:node.open,query:node.querySelector('input')?.value,choice:node.querySelector('select')?.value,
      focused:node.contains(document.activeElement)?document.activeElement.tagName.toLowerCase():null,
    }]));
    const resolved=[],unresolved=[],unavailableRows=[];
    for(const {item,result,state} of locations){
      const key=locationKey(item.name,item.country),draft=drafts.get(key);
      const present=result?.selected;
      const finding=state==='pending';

      const choices=result?.candidates??[];
      const label=finding?'Finding locations…':present?'Change match':state==='unavailable'?'Location search temporarily unavailable':'Choose location';
      const value=draft?.query??item.name+(item.country&&!item.name.toLowerCase().endsWith(item.country.toLowerCase())?', '+item.country:'');
      const selection=choices.some(row=>locationCandidateKey(row)===draft?.choice)?draft.choice:'';
      const html='<details data-location-key="'+esc(key)+'"'+(draft?.open?' open':'')+'><summary>'+esc(item.name)+' · '+t(label)+'</summary>'+
        '<div class="p4-location-controls">'+(present?'<small>'+esc(present.label)+'</small>':'')+
        '<label>'+t('Place and country')+'<input aria-label="'+t('Place and country')+'" value="'+esc(value)+'"></label>'+
        button(t('Search locations'),'find-location','','',(finding?'disabled ':'')+'data-location-key="'+esc(key)+'"')+
        (choices.length?'<label>'+t('Matching places')+'<select aria-label="'+t('Matching places')+'"><option value="">'+t('Select a place')+'</option>'+
          choices.map(row=>{
            const id=locationCandidateKey(row);
            return '<option value="'+esc(id)+'"'+(selection===id?' selected':'')+'>'+esc(row.label)+(locationTypeLabels[row.kind]?' · '+t(locationTypeLabels[row.kind]):'')+'</option>';
          }).join('')+'</select></label>'+button(t('Use location'),'choose-location','','',
            'data-location-key="'+esc(key)+'"'+(selection?'':' disabled')):present||finding?'':'<small>'+t(state==='unavailable'?'Location search temporarily unavailable':'No verified match. Try an exact name and country.')+'</small>')+'</div></details>';
      (present?resolved:finding||state==='unavailable'?unavailableRows:unresolved).push(html);
    }
    for(const {row,prefix} of missing)unresolved.push('<div class="p4-location-missing"><span>'+esc(stageName(row))+'</span>'+
      button(t(row.mode==='stay'?'Add stay location':prefix==='departure'?'Add departure location':'Add arrival location'),'add-stage-location','Plus','',
        'data-missing-stage="'+esc(row.id)+'"')+'</div>');
    const stagesOpen=panel.querySelector('.p4-map-check')?.open;
    const checks=itinerary.stages.filter(row=>!row.cancelled).map(row=>{
      const status=!stageHasMap(row)?'Location unresolved':row.mode==='stay'?'Known location':
        row.geometry?.length?'Saved route':'Locations only · no route geometry';
      return '<div class="p4-location-missing"><span>'+esc(stageName(row))+' · '+t(status)+'</span>'+
        button(t('Edit locations'),'add-stage-location','Pencil','','data-missing-stage="'+esc(row.id)+'"')+'</div>';
    });
    panel.hidden=!checks.length;
    panel.innerHTML=(pending.length&&mapped.length?'<small role="status">'+t('Finding locations…')+'</small>':'')+
      (unresolved.length?'<details class="p4-unresolved-locations"'+(unresolvedOpen?' open':'')+'><summary>'+
        t('Review locations')+' <span>'+unresolved.length+'</span></summary>'+unresolved.join('')+'</details>':'')+
      (unavailableRows.length?'<details class="p4-location-lookup"'+(lookupOpen?' open':'')+'><summary>'+
        t('Location lookup')+'</summary>'+unavailableRows.join('')+'</details>':'')+
      (resolved.length?'<details class="p4-resolved-locations"'+(expanded?' open':'')+'><summary>'+t('Adjust resolved locations')+'</summary>'+
        resolved.join('')+'</details>':'')+
      (checks.length?'<details class="p4-map-check"'+(stagesOpen?' open':'')+'><summary>'+t('Locations by stage')+'</summary>'+checks.join('')+'</details>':'');
    for(const node of panel.querySelectorAll('details[data-location-key]')){
      const tag=drafts.get(node.dataset.locationKey)?.focused;
      if(tag&&['summary','input','select','button'].includes(tag))node.querySelector(tag)?.focus({preventScroll:true});
    }
    for(const {item} of pending){
      const task=resolveLocation(item.name,item.country);
      if(locationWatches.has(task))continue;
      locationWatches.add(task);
      void task.then(()=>{if(outer.isConnected&&get()&&!working&&!stageEditing)refreshTripLocations(get());});
    }
  }
  if(isTrip){
    const refreshActive=()=>{
      if(outer.isConnected&&get()&&!working&&!stageEditing)refreshTripLocations(get());
    };
    const reconnect=()=>{resumeLocationLookups();refreshActive();};
    window.addEventListener('online',reconnect);
    window.addEventListener('focus',refreshActive);
    releaseLocationListeners=()=>{
      window.removeEventListener('online',reconnect);
      window.removeEventListener('focus',refreshActive);
    };
  }
  function drawStages(record){
    const sc=schedule(persistedItinerary(ledger,record)), active=stageSelection[record.id];
    detail.querySelector('.p4-timeline-slot').innerHTML=timelineMarkup(sc,active,language);
    detail.querySelector('.p4-itinerary').innerHTML=itineraryRows(sc,active,language);
    detail.querySelector('[data-itinerary-order]')?.remove();
    if(sc.stages.length>1&&!stageEditing){
      const itinerary=detail.querySelector('.p4-trip-stages');
      const ordered=sc.stages.map(stage=>ledger.records.find(row=>row.id===stage.recordId));
      const editor=orderEditor(ledger,ordered,save,{
        title:'Reorder stages',reason:'Reorder itinerary',
        operations:rows=>rows.flatMap((row,index)=>row.data.sequence===index?[]:[{
          op:'UPDATE',entity:'itinerary_stage',record_id:row.id,expected_revision:row.revision,changes:{sequence:index},
        }]),
      });
      editor.dataset.itineraryOrder='';itinerary.append(editor);
    }
    detail.querySelector('.p4-stage').innerHTML=stageDetails(sc.stages.find(row=>row.id===active),stageEditing,language);
    mountedMap?.update(mappedStages(sc.stages),active);
  }
  function selectStage(record,id){
    if(id===stageSelection[record.id]||!decide())return;
    const focused=document.activeElement;
    const focusGroup=focused.closest('.p4-itinerary,.p4-strip,.p4-sequence');
    const groupSelector=focusGroup?.className;
    const before=detail.querySelector('.p4-strip [aria-pressed=true]')?.getBoundingClientRect();
    stageSelection[record.id]=id;
    stageEditing=false;outer.removeAttribute('data-stage-editing');
    morph(detail.querySelector('.p4-stage'),()=>drawStages(record));
    const target=detail.querySelector('.p4-strip [aria-pressed=true]');
    if(before&&target){
      const after=target.getBoundingClientRect();
      if(before.width&&after.width)move(target,'indicator',[
        {boxShadow:'inset '+Math.max(-after.width,Math.min(after.width,before.left-after.left))+'px 0 0 var(--p4-accent)',opacity:.72},
        {boxShadow:'inset 0 0 0 1px var(--p4-accent)',opacity:1}]);
    }
    if(groupSelector)detail.querySelector('.'+groupSelector+' [data-stage="'+id+'"]')?.focus({preventScroll:true});
  }
  function showDuration(on){
    const record=get(),section=detail.querySelector('.p4-stage');
    stageEditing=on;outer.toggleAttribute('data-stage-editing',on);
    if(on){current.opened=true;outer.dataset.open='true';}
    const active=schedule(persistedItinerary(ledger,record)).stages.find(row=>row.id===stageSelection[record.id]);
    morph(section,()=>{section.innerHTML=stageDetails(active,on,language);},()=>section.querySelector(on?'[name=hours]':'[data-act=duration]'));
    if(on)section.querySelector('form').addEventListener('input',event=>{
      const fields=event.currentTarget.elements;
      const minutes=fields.hours.valueAsNumber*60+fields.minutes.valueAsNumber;
      const finish=Number.isFinite(minutes)&&minutes>0&&active.start!==null?
        localTime(active.start+minutes*60_000,active.to,true):null;
      section.querySelector('output').textContent=finish?'Estimated '+(active.mode==='stay'?'departure':'arrival')+' · '+finish:
        'Other stages keep their existing times.';
    });
  }
  let stageDraft=null;
  function editStage(adding=false,locations=false){
    if(!decide())return;
    const trip=get(),itinerary=persistedItinerary(ledger,trip);
    const selected=itinerary?.stages.find(row=>row.id===stageSelection[trip.id]);
    const source=adding?null:ledger.records.find(row=>row.id===selected?.recordId);
    const data=source?.data??{trip_id:trip.id,sequence:Math.max(-1,...(itinerary?.stages.map(row=>row.data.sequence)??[]))+1,mode:'unknown',timing:'UNKNOWN',booking_status:'UNVERIFIED',planning_status:'PROPOSED'};
    stageDraft=source;stageEditing=true;current.opened=true;outer.dataset.open='true';outer.setAttribute('data-stage-editing','');
    const target=detail.querySelector('.p4-stage');
    morph(target,()=>{target.innerHTML=itineraryForm(data,ledger.records.filter(row=>['budget_item','trip_budget_item'].includes(row.entity)&&row.data.trip_id===trip.id),!source,language);
      if(locations)target.querySelector('details').open=true;
    },()=>target.querySelector(locations?'[name=departure_location]':'[name=description]'));
  }
  function selectRecord(id){
    if(!decide())return;
    stageEditing=false;
    working=null;
    const changed=current.selection!==id;
    if(narrow()&&!current.opened){
      current.listScroll=window.scrollY;
      current.listBounds=measureList();
    }
    current.selection=id;
    current.opened=true;
    outer.dataset.open='true';
    const oldSelection=list.querySelector('[aria-pressed=true]')?.getBoundingClientRect();
    if(narrow())morph(detail,drawDetail);
    else drawDetail();
    for(const control of list.querySelectorAll('[data-record]'))control.setAttribute('aria-pressed',String(control.dataset.record===id));
    if(narrow()){
      window.scrollTo({top:0,behavior:'instant'});
      slideMotion(detail,1);
      detail.querySelector('h2')?.focus({preventScroll:true});
    }else if(changed){
      revealInDocument(detail.querySelector('h2'));
      move(list.querySelector('[aria-pressed=true]'),'indicator',[
        {background:'var(--p4-raised)'},{background:'var(--p4-select)'}]);
    }
    const chosen=list.querySelector('[aria-pressed=true]');
    if(chosen&&oldSelection){const target=chosen.getBoundingClientRect(),rail=document.createElement('span');rail.className='workie-record-rail';rail.setAttribute('aria-hidden','true');list.querySelector('.workie-record-rail')?.remove();rail.style.height=target.height+'px';rail.style.top=target.top-list.getBoundingClientRect().top+'px';list.append(rail);move(rail,'indicator',[{translate:'0 '+(oldSelection.top-target.top)+'px'},{translate:'none'}]);}
    resumeListMotion();
  }
  function returnToList(){
    current.opened=false;
    delete outer.dataset.open;
    working=null;
    drawDetail();
    if(narrow()){
      slideMotion(outer.querySelector('.p4-list'),-1);
      window.scrollTo({top:current.listScroll??0,behavior:'instant'});
    }
    (list.querySelector('[aria-pressed=true]')??tools.querySelector('[data-act=add]'))?.focus({preventScroll:true});
  }
  outer.addEventListener('pointerdown',event=>{const menu=outer.querySelector('.p4-list-tools[open]');if(menu&&!menu.contains(event.target))menu.open=false;});
  outer.addEventListener('change',event=>{
    const property=event.target.closest('.p4-property');
    if(property){
      const input=event.target;
      property.querySelector('strong').textContent=input.selectedOptions?.[0]?.textContent||
        (input.value?prettyDate(input.value):'Add date');
      return;
    }
    if(event.target.matches('.p4-location-controls select')){
      event.target.closest('details').querySelector('[data-act=choose-location]').disabled=!event.target.value;
      return;
    }
    if(event.target.matches('.p4-record-form [name=kind]')){
      event.target.closest('form').querySelector('[data-refund-input]').hidden=event.target.value!=='SECURITY_DEPOSIT';
      return;
    }
    if(event.target.matches('[data-filter]')){
      current.filter=event.target.value;
      if(!isTrip&&(!get()||!inFilter(get()))){
        current.selection=records.find(inFilter)?.id??null;
        drawDetail();
      }
    }
    else return;
    drawList(true);
    outer.querySelector('.p4-list-tools').open=false;
  });
  outer.addEventListener('toggle',event=>{
    if(event.target.dataset.expenseGroup){
      expenseExpansion.set(event.target.dataset.expenseGroup,event.target.open);
      const body=event.target.querySelector('.p4-category-records');
      if(event.target.open&&body)move(body,'expand',[{opacity:.6,translate:'0 -4px'},{opacity:1,translate:'none'}]);
      return;
    }
    if(event.target.dataset.disclose)current[event.target.dataset.disclose]=event.target.open;
    const panel=event.target.querySelector(':scope > .p4-note-editor');
    if(!panel)return;
    if(!event.target.open){stopMotion(panel,'expand');return;}
    const height=panel.getBoundingClientRect().height;
    if(height>0)move(panel,'expand',[{blockSize:'0px',overflow:'clip'},{blockSize:height+'px',overflow:'clip'}]);
  },true);
  outer.addEventListener('input',event=>{const form=event.target.closest('form');if(form)form.dataset.dirty='true';});
  outer.addEventListener('click',async event=>{
    const control=event.target.closest('button');
    if(!control||control.namespaceURI!=='http://www.w3.org/1999/xhtml')return;
    if(control.dataset.scenarioTrip)return toggleScenarioTrip?.(control.dataset.scenarioTrip);
    if(control.dataset.record)return selectRecord(control.dataset.record);
    if(control.dataset.stage)return selectStage(get(),control.dataset.stage);
    const action=control.dataset.act;
    if(action==='review-locations'||action==='location-lookup'){
      const panel=detail.querySelector(action==='review-locations'?'.p4-unresolved-locations':'.p4-location-lookup');
      if(panel){panel.open=true;panel.querySelector('summary').focus();}
      return;
    }
    if(action==='add-stage-location'&&decide()){
      const record=get();
      if(record){stageSelection[record.id]=control.dataset.missingStage;editStage(false,true);}
      return;
    }
    if(action==='find-location'||action==='choose-location'){
      const record=get(),itinerary=persistedItinerary(ledger,record);
      const item=itineraryLocations(itinerary?.stages).find(item=>locationKey(item.name,item.country)===control.dataset.locationKey);
      if(!item||working||stageEditing)return;
      const disclosure=control.closest('details');
      if(action==='choose-location'){
        const candidate=locationResult(item.name,item.country)?.candidates.find(row=>
          locationCandidateKey(row)===disclosure.querySelector('select').value);
        if(!candidate)return;
        chooseLocation(item.name,item.country,candidate);
        detail.querySelector('.p4-resolved-locations')?.setAttribute('open','');
      }else{
        const query=disclosure.querySelector('input').value.trim();
        if(!query)return disclosure.querySelector('input').focus();
        control.disabled=true;
        await resolveLocation(item.name,item.country,{retry:true,query});
      }
      if(outer.isConnected&&get()?.id===record.id&&!working&&!stageEditing){
        refreshTripLocations(record);
        if(action==='choose-location')detail.querySelector('.p4-resolved-locations > summary')?.focus({preventScroll:true});
      }
      return;
    }
    if(action==='expand-groups'||action==='collapse-groups'){
      const scope=control.dataset.groupScope;
      for(const group of outer.querySelectorAll('details[data-expense-group]'))if(group.dataset.groupScope===scope){group.open=action==='expand-groups';expenseExpansion.set(group.dataset.expenseGroup,group.open);}
      return;
    }
    if(action==='back'&&decide())returnToList();
    if(action==='property'||action==='done-property'){
      const row=control.closest('.p4-property');
      const toggle=row.querySelector('[aria-expanded]');
      const property=toggle.nextElementSibling;
      const open=property.hidden;
      const form=row.closest('form');
      stopMotion(form,'reflow');
      const before=form.getBoundingClientRect().height;
      for(const expanded of form.querySelectorAll('.p4-property [aria-expanded=true]')){
        expanded.setAttribute('aria-expanded','false');
        expanded.nextElementSibling.hidden=true;
      }
      if(open){
        property.hidden=false;
        toggle.setAttribute('aria-expanded','true');
        property.querySelector('select,input').focus({preventScroll:true});
      }else toggle.focus({preventScroll:true});
      const after=form.getBoundingClientRect().height;
      if(before!==after)move(form,'reflow',[{height:before+'px',overflow:'clip'},{height:after+'px',overflow:'clip'}]);
    }
    if(action==='edit')changeEdit('edit');
    if(action==='create-detail')changeEdit('create');
    if(['delete','delete-stage','delete-cost','edit-cost','cancel-trip'].includes(action)){
      if(!decide())return;
      const trip=get();
      const stage=action==='delete-stage'&&persistedItinerary(ledger,trip)?.stages.find(row=>row.id===stageSelection[trip.id]);
      const record=action==='delete-stage'?ledger.records.find(row=>row.id===stage?.recordId):
        control.dataset.cost?ledger.records.find(row=>row.id===control.dataset.cost):trip;
      if(!record)return;
      try{
        if(action==='edit-cost'){editCost(record);return;}
        if(action==='cancel-trip'){
          if(confirm('Cancel '+record.data.description+'? Its plan and records will be kept.'))await cancelTrip(record);
          return;
        }
        const menu=control.closest('details[data-action-menu]');
        if(menu){menu.open=false;menu.querySelector('summary')?.focus({preventScroll:true});}
        if(action!=='delete'){deleteRecord(record);return;}
        deleteRecord(record,{
          beforeSave:()=>{
            const previous={selection:current.selection,opened:current.opened};
            pendingLists.set(view,{bounds:narrow()?current.listBounds:measureList()});
            current.selection=(records[records.findIndex(row=>row.id===record.id)+1]??records.find(row=>row.id!==record.id))?.id??null;
            current.opened=false;
            return ()=>{Object.assign(current,previous);pendingLists.delete(view);};
          },
          onDone:()=>content.querySelector('.p4-row[aria-pressed=true],.p4-workspace h2')?.focus({preventScroll:true}),
        });
      }catch(problem){control.closest('details').querySelector('[role=alert]').textContent=problem.message;}
      return;
    }
    if(action==='cancel'){
      delete detail.querySelector('form')?.dataset.dirty;
      changeEdit(null);
    }
    if(action==='payment'){current.payments=true;openPayment(get());}
    if(action==='edit-payment')editPayment?.(ledger.records.find(row=>row.id===control.dataset.payment));
    if(action==='refund-payment'){
      const cost=ledger.records.find(row=>row.id===control.dataset.cost);
      const payment=ledger.records.find(row=>row.id===control.dataset.payment);
      if(cost&&payment)openPayment(cost,null,payment);
    }
    if(action==='note-edit'){event.preventDefault();changeEdit('edit');const notes=detail.querySelector('.p4-composer-notes');if(notes)notes.open=true;detail.querySelector('[name=note]')?.focus();}
    if(action==='planning-ai')openScopedAI(get()?.id);
    if(action==='trip-payment'){
      current.payments=true;
      const cost=ledger.records.find(row=>row.id===control.dataset.cost);
      if(cost)openPayment(cost);
    }
    if(action==='review-itinerary')goToTripSection?.(1);
    if(action==='add-stage')editStage(true);
    if(action==='edit-stage')editStage();
    if(action==='cancel-stage'&&decide()){stageEditing=false;outer.removeAttribute('data-stage-editing');drawTrip(get());}
    if(action==='duration')showDuration(true);
    if(action==='cancel-duration')showDuration(false);
    if(action==='replay'){mountedMap.replay();if(detail.querySelector('.p4-map').dataset.drawing==='true')detail.querySelector('[data-act=skip]').disabled=false;}
    if(action==='skip'){mountedMap.skip();detail.querySelector('[data-act=replay]').focus();}
  });
  outer.addEventListener('keydown',event=>{
    if(event.key==='Escape'){
      const property=event.target.closest('.p4-property');
      if(property?.querySelector('[aria-expanded=true]'))property.querySelector('[data-act=done-property]').click();
      else if(stageEditing){
        if(!decide())return;
        if(detail.querySelector('.p4-itinerary-form')){stageEditing=false;outer.removeAttribute('data-stage-editing');drawTrip(get());}
        else showDuration(false);
      }
      else if(working)detail.querySelector('[data-act=cancel]')?.click();
      else if(narrow()&&current.opened&&decide())returnToList();
    }
  });
  outer.addEventListener('submit',async event=>{
    if(!event.target.matches('.p4-record-form,.p4-edit-stage,.p4-itinerary-form'))return;
    event.preventDefault();
    const form=event.target, fields=Object.fromEntries(new FormData(form));
    if(form.classList.contains('p4-itinerary-form')){
      const error=form.querySelector('[role=alert]'),submit=form.querySelector('[type=submit]');
      try{
        const data=readItineraryForm(form,stageDraft?.data??{trip_id:get().id});
        const operation=stageDraft?{op:'UPDATE',entity:'itinerary_stage',record_id:stageDraft.id,expected_revision:stageDraft.revision,changes:data}:{op:'ADD',entity:'itinerary_stage',data};
        const prepared=await prepareBatch(ledger,JSON.stringify({protocol:'workie-transfer',version:1,batch_id:crypto.randomUUID(),operations:[operation]}));
        const saved=prepared.next.records.find(row=>row.entity==='itinerary_stage'&&row.id===(stageDraft?.id??prepared.next.records.at(-1).id));
        stageSelection[get().id]=saved.id.startsWith('sample-itinerary:')?saved.id.split(':').at(-1):saved.id;
        submit.disabled=true;await save(prepared.next,stageDraft?'Edit itinerary stage':'Add itinerary stage');
      }catch(problem){error.textContent=problem.message;submit.disabled=false;}
      return;
    }

    if(form.classList.contains('p4-edit-stage')){
      const record=get(),minutes=Number(fields.hours)*60+Number(fields.minutes);
      if(!Number.isInteger(minutes)||minutes<1||minutes>44640){form.querySelector('[role=alert]').textContent='Enter 1 minute to 744 hours.';return;}
      const itinerary=persistedItinerary(ledger,record),index=itinerary.stages.findIndex(row=>row.id===stageSelection[record.id]);
      const row=itinerary.stages[index],source=ledger.records.find(item=>item.id===row.recordId);
      const next=itinerary.stages.slice(index+1).find(stage=>stage.sampleStart!==null);
      if(row.timeState==='Confirmed')return;
      if(next&&row.sampleStart!==null&&row.sampleStart+minutes*60000>next.sampleStart){
        form.querySelector('[role=alert]').textContent='This would overlap the next stage. Its saved time is unchanged.';return;
      }
      const changes={duration_minutes:minutes,timing:'ESTIMATE'};
      if(source.data.departure_at&&source.data.arrival_at)changes.arrival_at=new Date(Date.parse(source.data.departure_at)+minutes*60000).toISOString();
      try{
        const prepared=await prepareBatch(ledger,JSON.stringify({protocol:'workie-transfer',version:1,batch_id:crypto.randomUUID(),operations:[{op:'UPDATE',entity:'itinerary_stage',record_id:source.id,expected_revision:source.revision,changes}]}));
        await save(prepared.next,'Edit stage duration');
      }catch(problem){form.querySelector('[role=alert]').textContent=problem.message;}
      return;
    }
    const source=working?.mode==='edit'?get():null;
    const error=form.querySelector('[role=alert]');
    fields.description=fields.description.trim().replace(/[\r\n]+/g,' ');
    if(!fields.description){error.textContent='Enter a record name.';return;}
    if(isTrip&&fields.start_date&&fields.end_date&&fields.end_date<fields.start_date){
      error.textContent='Return date must follow departure.';return;
    }
    for(const key of ['start_date','end_date','due_date','completed_on','obligation_status'])if(fields[key]==='')fields[key]=null;
    if(!isTrip){
      try{
        const values=readPaymentRecommendations(form,source?.data[recommendationField],key=>translate(key,language));
        if(values!==undefined)fields[recommendationField]=values;
      }catch(problem){error.textContent=problem.message;return;}
      fields.amount=Number(fields.amount);
      fields.currency=fields.currency.toUpperCase();
      fields.refundable_amount=fields.kind==='SECURITY_DEPOSIT'&&fields.refundable_amount!==''?Number(fields.refundable_amount):null;
      if(fields.refundable_amount!==null&&(!Number.isFinite(fields.refundable_amount)||fields.refundable_amount<0||fields.refundable_amount>fields.amount)){
        error.textContent='The refundable part must be between zero and the planned amount.';form.elements.refundable_amount.focus();return;
      }
      if(!currencyCodes.has(fields.currency)){error.textContent='Enter a valid currency code.';return;}
      if(!Number.isSafeInteger(Math.round(fields.amount*100))){error.textContent='Enter a smaller amount.';return;}
    }
    const next=structuredClone(ledger);
    const target=source?next.records.find(row=>row.id===source.id):{
      id:crypto.randomUUID(),entity:isTrip?'trip':'budget_item',revision:0,data:isTrip?{currency:'HKD'}:{currency:'HKD',priority:'MEDIUM'},
    };
    if(!isTrip&&!target.budgetBaseline&&source&&(fields.amount!==source.data.amount||fields.currency!==source.data.currency))target.budgetBaseline={amount:target.data.amount,currency:target.data.currency};
    Object.assign(target.data,fields);
    target.revision++;
    if(!source)next.records.push(target);
    const previousSelection=current.selection, op=working;
    current.selection=target.id;
    working=null;
    if(!source)pendingLists.set(view,{bounds:measureList(),added:target.id});
    form.querySelector('button[type=submit]').disabled=true;
    try {await save(next,(source?'Edit ':'Add ')+(isTrip?'trip':'budget item'));content.querySelector('.p4-detail h2')?.focus({preventScroll:true});}
    catch(issue){
      pendingLists.delete(view);
      current.selection=previousSelection;
      working=op;
      error.textContent=issue.message;
      form.querySelector('button[type=submit]').disabled=false;
    }
  });
  drawList();
  drawDetail();
  measureFollow=followShorterColumn(list.parentElement,detail);
}
