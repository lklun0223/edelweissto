import {workspaceSkeleton,unrecordedValue} from './workspace-skeleton.mjs';
import {sheetGrip} from './workspace-touch.mjs';
import {undoEntry,invertUndo} from './workspace-undo.mjs';
import {recommendationField,recommendationTitle,recommendationLabels,recommendationEditor,readPaymentRecommendations} from './payment-recommendations.mjs';
import {planningDeletion,preparePlanningDeletion} from './planning-deletion.mjs';
import {displayMoney,displayMode} from './currency-display.mjs';
import {cachedReference} from './reference-cache.mjs';
import {createFXService} from './automatic-fx.mjs';
import {selectionIndicator,workspaceTransitions,landingArrival,waterfallArrival} from './live-motion.mjs';
import {renderStageZero,clearStageZero,releaseStageZeroFollow,leaveStageZero,rebaseStageZeroPresentation,selectStageZeroBudgetCategory,selectStageZeroTrip,selectStageZeroStage,retainStageZeroDetail,captureStageZero,restoreStageZero} from './p4-preview.mjs';
import {schema,importRegistry,parseWtp,aiRecordModule} from './wtp.mjs';
import {mountAIImport} from './ai-import-ui.mjs';
import {exportRecordsCsv} from './csv.mjs';
import {CATEGORIES} from './coverage.mjs';
import {calendarDay,HONG_KONG,lessonInterval,manualTimerStart,possibleLessonTimes,wallTime,weekOf} from './lesson-time.mjs';
import {dependentSettlements,latestSunday,reconcileWeeklyInputs,retainWeeklyObservation,saveSundaySavings,saveWeeklyIncomeTotal,settlementVersion,settlementView,isoWeek,isWeeklySpecialExpense,setupSundays,sundayHistory,sundayVersions,weeklyFormula,weeklyHistory,weeklyRangeDates,weeklySettlement,weeklyTimeline} from './weekly-settlement.mjs';
import {incomeTrend,weeklyIncome,studentAttendance,lessonOperations,linkConfirmedIncome} from './work-analytics.mjs';
import {addSpecialIncome,confirmLegacyReceipts,generalReceipt,includeReceiptInWeeklyTotal,prepareOperations,setIncludedWork,unconfirmedLegacyReceipts,workReceipt} from './work-receipts.mjs';
import {translate} from './i18n.mjs';
import {BackupHistoryConflict,backupChanges,mergeBackup,withTransferHistory} from './backup-merge.mjs';
import {previewReplacement,replacementScopes,scopeLabels} from './backup-replacement.mjs';
import {allocationView,allocationDeltas,allocationFraction} from './allocation-view.mjs';
import {fundingInstrument} from './presentation.mjs';
import {flipNumber} from './flip-number.mjs';
import {budgetBreakdown,budgetScope,difference,expenditureSummary,fundingPosition,planningModel,periodMoney,planPosition,potentialBudgetDuplicates,sumKnown,travelFunding,tripSpending,tripScenarioSelection,migrateTripScenario} from './product-finance.mjs';
import {actionIcons,adaptiveChrome,positionActionPopup,displayedNumbers,installControlMotion,move,permitsMotion,replaceMotion,resizePanel,slideMotion,stopMotion,tweenNumbers} from './interaction.mjs';
import {celebrationsEnabled,exchangeProgress,setCelebrations,journeySettings,journeyTimeline,
  journeyThresholds,milestones as journeyTitles,recordJourneyChange,setJourneyTarget,tripMotifs} from './exchange-progress.mjs';
import {displayQuote,planningOverride,rateIsStale,rateRequirements,valuationLedger} from './rates.mjs';
import {fxEntryCard,fxManagement,fxLabelEditor,fxLegacyFields} from './fx-management.mjs';
import {budgetAllocations} from './fx-spending.mjs';
import {currencyInstrument} from './currency-centre.mjs';
import {exportWorkData,inspectWorkData,requireWorkScope} from './work-data.mjs';
import {clone,today,cents,expenseClassification,prepareBatch,reconcileBalance,quote,convert,paymentValue,isBudgetPayment,weeklyBalanceEffect,billOccurrences,workIncome,generateSeries,activeBudget,accountBalances,isSnapshotSettlement,includedExpenseDetails,recordedMovements,emptyLedger} from './ledger.mjs';
import {readLedger,migrationPreview,activateMigration,legacyImportGroups,selectiveMigration,commitLedger,restorePoints,restoreLedger,exportLedger,inspectBackup,digest,workspacePreview} from './repository.mjs';

const names={
  budget_item:'Budget item',expense:'Expense',savings_deposit:'Savings deposit',
  income_entry:'Income summary',grant:'Grant',loan:'Loan',cash_event:'Money movement',
  trip:'Trip',trip_budget_item:'Trip budget',fixed_bill_rule:'Fixed bill',bill_payment:'Bill payment',
  itinerary_stage:'Itinerary stage',task:'Task',student:'Student',lesson:'Lesson',account:'Account',fx_quote:'Exchange rate',balance:'Confirmed balance',
  document:'Local document',
  lesson_series:'Weekly lesson pattern',
  account_transfer:'Transfer between accounts',fx_plan:'FX allocation settings',fx_projection:'Monthly exchange plan',fx_exchange:'FX transaction',
  fx_total:'Confirmed exchange total',
  course:'Course approval',housing_option:'Housing option',
};
const optionLabels={
  CARD:'Card',DEBIT_CARD:'Debit card',CREDIT_CARD:'Credit card',BANK_TRANSFER:'Bank transfer',E_WALLET:'E-wallet',
  BUDGET_ONLY:'Budget only',TRACKED:'Affects weekly balance',
  TRANSPORT:'Transport',HOUSING:'Housing',FOOD:'Food',LEISURE:'Leisure',
  OTHERS:'Others',
  HIGH:'High',MEDIUM:'Medium',LOW:'Low',GENERAL:'General',SPECIAL:'Special',
  IN:'Into exchange fund',OUT:'Out of exchange fund',COST:'Cost',SECURITY_DEPOSIT:'Refundable',
  RESERVE:'Emergency reserve',ONCE:'One-off',MONTHLY:'Monthly',DAILY:'Daily',WEEKLY:'Weekly',
  QUOTED:'Quoted',ESTIMATE:'Estimate',CONFIRMED:'Confirmed',PLANNED:'Planned',CANCELLED:'Cancelled',
  INCOME:'Actual income',REFUND:'Refund received',LOAN_DRAW:'Loan principal received',
  LOAN_REPAYMENT:'Principal repaid',INTEREST:'Interest / fees paid',SECURITY_PAYMENT:'Security deposit paid',
  CASH:'Cash',BANK:'Bank',EWALLET:'E-wallet',VISA:'Visa D',UNIVERSITY:'University deadlines',
  COURSES:'Courses / credit approval',GRANT:'Grant application',INSURANCE:'Insurance / ÖGK',
  ARRIVAL:'Arrival checklist',RETURN:'Return / end of lease',PACKING:'Packing list',OTHER:'Other',
  EXCHANGE:'Exchange fund',ACCOUNT:'One account',FX_HOLDINGS:'Total EUR holdings',WAIVED:'Waived',rent:'Rent',water:'Water',electricity:'Electricity',
  internet:'Internet',phone:'Phone',other:'Other',ADD:'Add',UPDATE:'Update',DELETE:'Delete',
  PENDING:'Pending',APPROVED:'Approved',REJECTED:'Rejected',SHORTLISTED:'Shortlisted',APPLIED:'Applied',RESERVED:'Reserved',
  可申請:'Eligible to apply',已申請等待批核:'Application pending',已批核等待發放:'Approved · awaiting payment',已發放:'Paid out',
};
const descriptions={
  balance:'選擇交換資金總額或單一賬戶，確認涵蓋範圍及截至日期。核對後，該範圍的原有收支會標為已包含。',
  savings_deposit:'將已有資金調入交換用途。這筆轉入只影響交換資金範圍。',
  income_entry:'收入統計記錄。交換資金透過已核對餘額、Savings deposit 或實際 Cash event 記錄。',
  cash_event:'記錄已發生的收款、貸款本金、押金支付或退款。退款請連結原始支付。',
  grant:'只將已批核等待發放的尚未到帳金額加入預期涵蓋。已發放資助請核對實際收款。',
  expense:'記錄實際付款。固定賬單仍包含在總支出，可控支出另列。',
  fx_quote:'每一單位原幣兌 HKD。輸入報價日期及來源，供離線換算使用。',
  budget_item:'設定計劃成本及付款日。已付款項請用 Expense 連結此項目。',
};
const editorDescriptions={
  balance:'Choose the exchange fund or a single account. Confirm the date and which payments the balance includes.',
  savings_deposit:'Move money you already own into the exchange fund.',
  income_entry:'Record a reporting total for Work. Use a savings deposit or an actual payment to update exchange cash.',
  cash_event:'Record a payment or receipt that already happened. Link refunds to the original payment.',
  grant:'Approved grants affect expected coverage. Record a receipt when the money arrives.',
  expense:'Record an actual payment. Fixed bills count toward total outflow and are shown separately from controllable spending.',
  fx_quote:'Enter the HKD value of one unit of the currency, with its quote date and source.',
  budget_item:'Plan the cost and payment date. Link the actual expense when you pay.',
};
const groups={
  Expenses:['expense','fixed_bill_rule','bill_payment'],
  Funding:['savings_deposit','grant','loan','cash_event','income_entry','account','account_transfer','balance','fx_quote'],
  Work:['student','lesson','lesson_series','income_entry'],
  Administration:['task','course','document'],
};
const tabs=['Home','Budget','Trips','Pre-departure','Settings'];
const folioTitles={Home:'Home',Budget:'Budget',Trips:'Trips','Pre-departure':'Prep',Settings:'Settings'};
const folioSections={Home:'Finances',Budget:'Exchange budget',Trips:'Travel','Pre-departure':'Exchange life',Settings:'Preferences'};
const routeIcons={Home:'house',Budget:'layers',Trips:'map','Pre-departure':'wallet',Settings:'settings'};
const secondarySections=new Set();
const recordFilters=new Map();
let ledger=null,view='Budget',editing=null,dialogOpener=null;
let renderedModel=null;
let root,content,status,dialog,form;
let query='',filterEntity='',filterCategory='';
let weeklyChartRange='8';
const weeklyExpenseDisclosure=new Map();
let migrationRequired=false,resetChrome;
const expenseFilter={type:'',category:'',from:'',to:'',method:'',account:''};
let expenseFiltersOpen=false;
let financePeriod='week';
let settlementWeek=weekOf(today()), settlementDetail='';
let prepTool=null;
const savingsDrafts=new Map();
let fxStatus='',fxLoading=false;
let currentTrip=null;
let tripListScroll=0,tripTab='itinerary';
const budgetSelection=new Map();
const budgetDisclosures=new Map();
let workDays=7,workDate=today(),showCurrentHour=false,workMobileGrid=false;
const workZone=HONG_KONG;
try {
  const saved=JSON.parse(sessionStorage.getItem('workie_calendar_view')??'null');
  if([1,3,7].includes(saved?.days))workDays=saved.days;
  if(/^\d{4}-\d{2}-\d{2}$/.test(saved?.date??'')&&Number.isFinite(Date.parse(saved.date)))workDate=saved.date;
} catch {}
const viewState=new Map();
const prepScroll=new Map();
function rememberNavigation(){
  viewState.set(view,{query,filterEntity,filterCategory,trip:currentTrip,prepTool,settingsDetail,scroll:window.scrollY,
    stage:captureStageZero(view),weeklyChartRange,settlementWeek,selectedWeek,homePage});
  if(view==='Pre-departure')prepScroll.set(prepTool??'overview',window.scrollY);
}
function restoreNavigationContext(name,context){
  if(!context)return;
  if(context.stage)restoreStageZero(name,context.stage);
  if(name==='Pre-departure'){
    if(['4','8','12','all'].includes(context.weeklyChartRange))weeklyChartRange=context.weeklyChartRange;
    if(/^\d{4}-\d{2}-\d{2}$/.test(context.settlementWeek??''))settlementWeek=context.settlementWeek;
    if(typeof context.selectedWeek==='string')selectedWeek=context.selectedWeek;
  }
  if(name==='Home'&&[0,1,2].includes(context.homePage))homePage=context.homePage;
}
const chartSelections=new Map();
let selectedAllocation='';
let selectedWeek='';
let transferDraft='';
let pageTransitions;
const reduceMotion=()=>!permitsMotion();
const tr=text=>translate(text,ledger?.settings.language);
const pageHeading=()=>root.querySelector('#ng-page-title');
const headerActions=()=>root.querySelector('.ng-page-actions');
const headerLocal=()=>root.querySelector('.ng-page-local');
function workspaceHeader() {
  return h('header',{class:'ng-page-header'},
    h('div',{class:'ng-page-leading'},h('h1',{id:'ng-page-title',tabindex:'-1'},tr('Home')),
      h('div',{class:'ng-page-local'})),h('div',{class:'ng-page-actions'}));
}
function legacyChanges() {
  if(!ledger?.legacy)return false;
  const raw=localStorage.getItem('tutoring_data');
  if(raw===null)return false;
  if(raw===ledger.legacy.raw||raw===ledger.legacy.original?.raw||
    Object.values(ledger.legacy.derivationSources??{}).some(source=>source.raw===raw))return false;
  try {
    const old=JSON.parse(ledger.legacy.raw),current=JSON.parse(raw);
    return !current||['expenses','finance','tripCategories','budgetPlanning','exchangeRate',
      'sources','records','scheduled','smartExpenses','workTools'].some(key=>JSON.stringify(old[key])!==JSON.stringify(current[key]));
  } catch {return true;}
}
const tripScenarioKey='workie.trip-scenario.v1';
const scenarioStorageKey=()=>tripScenarioKey+(previewMode??'');
function scenarioTrips(){
  if(ledger?.settings.trip_scenario!==undefined)return tripScenarioSelection(ledger);
  try{return new Set(Object.keys(migrateTripScenario(ledger,localStorage.getItem(scenarioStorageKey()))??{}));}
  catch{return new Set();}
}
function removeLegacyTripScenario(){
  try{localStorage.removeItem(scenarioStorageKey());}catch{}
}
let scenarioSaving=false;
async function toggleScenarioTrip(id){
  if(scenarioSaving||!leaveInlineEditor()||!leaveStageZero())return;
  if(!ledger.records.some(row=>row.id===id&&row.entity==='trip'&&row.data.status==='PLANNED'))return;
  scenarioSaving=true;
  const selected=scenarioTrips(),next=clone(ledger),y=scrollY;
  next.settings.trip_scenario={...(next.settings.trip_scenario??Object.fromEntries([...selected].map(key=>[key,true]))),[id]:!selected.has(id)};
  try{
    await save(next,'Update trip funding selection',next.revision,{announce:false});
    removeLegacyTripScenario();
    window.scrollTo({top:y,behavior:'instant'});
    content.querySelector('[data-scenario-trip="'+CSS.escape(id)+'"]')?.focus({preventScroll:true});
  }catch(error){say(error.message,true);}
  finally{scenarioSaving=false;}
}
function scenarioProjection(model){
  const excluded=model.scenarioExcludedTrips??[];
  if(!excluded.length)return null;
  return h('p',{class:'ng-caption ng-scenario-projection'},tr('{count} trips excluded from projected costs').replace('{count}',excluded.length));
}
function displayModel() {
  return planningModel(ledger,sundayHistory(ledger.settings).at(-1),today(),valuationLedger(ledger),scenarioTrips());
}
const previewMode=workspacePreview();
const localEmptyPreview=previewMode==='empty',samplePreview=previewMode==='sample';
let sampleAssets;
let homeArrivalPending=true,homeEntrance=null,landingArrived=false;
const channel=typeof BroadcastChannel!=='undefined'?new BroadcastChannel(previewMode?'workie-terminal-'+previewMode+'-preview':'workie-nextgen'):null;
function markActive() {
  try {if(!previewMode)localStorage.setItem('workie_nextgen_active','true');} catch {}
  document.documentElement.classList.remove('ng-boot');
}
const h=(tag,attributes={},...children)=>{
  const node=document.createElement(tag);
  for(const [key,value] of Object.entries(attributes)) {
    if(key==='class') node.className=value;
    else if(key==='text') node.textContent=value;
    else if(key.startsWith('on')) node.addEventListener(key.slice(2),value);
    else if(value!==false && value!==null && value!==undefined) node.setAttribute(key,value===true?'':value);
  }
  node.append(...children.flat().filter(value=>value!==null && value!==undefined));
  return node;
};
const button=(text,onclick,kind='secondary')=>h('button',{type:'button',class:'ng-button '+kind,'data-control-role':kind,onclick},text);
function icon(name) {
  const shape=window.lucide?.[name];
  return shape?window.lucide.createElement(shape,{class:'ng-action-icon','aria-hidden':'true','focusable':'false','stroke-width':'1.75'}):null;
}
function actionButton(label,name,onclick,{kind='secondary',only=false,display=label}={}) {
  name=actionIcons[name]??name;
  const text=tr(label);
  const showLabel=!only||!window.lucide?.[name];
  return h('button',{type:'button',class:'ng-button ng-action-control '+kind+(showLabel?'':' ng-icon-action'),
    'data-control-role':showLabel?kind:'icon','aria-label':text,title:!showLabel||display!==label?text:null,onclick},icon(name),showLabel?h('span',{},tr(display)):null);
}
function segments(name,label,choices,value,onchange) {
  const selected=choices.findIndex(([key])=>key===value);
  const track=h('div',{class:'ng-segment-track',style:'--segments:'+choices.length+';--segment:'+Math.max(0,selected)},
    ...choices.map(([key,text,disabled],index)=>h('label',{},
      h('input',{type:'radio',name,value:key,checked:key===value,disabled,onchange:()=>{
        track.style.setProperty('--segment',index);
        onchange?.(key);
      }}),h('span',{},tr(text)))));
  return h('fieldset',{class:'ng-segment-control'},h('legend',{class:'ng-screen-reader'},tr(label)),track);
}
function commandMenu(label,actions) {
  const trigger=actionButton(label,'Ellipsis',open,{only:true});
  trigger.classList.add('ng-command-menu');
  trigger.setAttribute('aria-haspopup','menu');
  trigger.setAttribute('aria-expanded','false');
  const items=[...actions.querySelectorAll('button,a[href]')];
  for(const item of items) {
    if(item.classList.contains('ng-icon-action')&&item.hasAttribute('aria-label')) {
      item.append(h('span',{},item.getAttribute('aria-label')));
      item.classList.remove('ng-icon-action');
      item.dataset.controlRole=item.classList.contains('danger')?'danger':'secondary';
    }
    item.setAttribute('role','menuitem');
    item.tabIndex=-1;
  }
  const panel=h('div',{class:'ng-financial-menu',popover:'auto',role:'menu','aria-label':tr('Record actions')},items);
  let listeners;
  function position() {
    if(!trigger.isConnected||!trigger.getClientRects().length){panel.hidePopover();return;}
    if(!positionActionPopup(trigger,panel))panel.hidePopover();
  }
  function close(restore) {
    if(panel.matches(':popover-open'))panel.hidePopover();
    if(restore&&trigger.isConnected)trigger.focus({preventScroll:true});
  }
  function open() {
    if(panel.matches(':popover-open')){close(true);return;}
    trigger.after(panel);
    try{panel.showPopover({source:trigger});}catch{panel.remove();return;}
    trigger.setAttribute('aria-expanded','true');
    position();
    if(!panel.matches(':popover-open'))return;
    listeners?.abort();
    listeners=new AbortController();
    const {signal}=listeners;
    window.addEventListener('resize',position,{signal});
    window.addEventListener('scroll',event=>{if(!(event.target instanceof Node)||!panel.contains(event.target))position();},{signal,capture:true,passive:true});
    window.visualViewport?.addEventListener('resize',position,{signal});
    window.visualViewport?.addEventListener('scroll',position,{signal});
    items.find(item=>!item.disabled)?.focus({preventScroll:true});
  }
  trigger.addEventListener('keydown',event=>{
    if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;
    event.preventDefault();
    if(!panel.matches(':popover-open'))open();
    if(event.key==='ArrowUp')items.findLast(item=>!item.disabled)?.focus({preventScroll:true});
  });
  panel.addEventListener('toggle',event=>{
    if(event.newState==='open'||panel.matches(':popover-open'))return;
    listeners?.abort();
    trigger.setAttribute('aria-expanded','false');
    panel.remove();
  });
  panel.addEventListener('click',event=>{
    if(event.target.closest('[role="menuitem"]'))close(true);
  },true);
  panel.addEventListener('keydown',event=>{
    if(event.key==='Tab'){close(true);return;}
    if(event.key==='Escape'){event.preventDefault();close(true);return;}
    if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
    event.preventDefault();
    const available=items.filter(item=>!item.disabled),current=available.indexOf(document.activeElement);
    const index=event.key==='Home'?0:event.key==='End'?available.length-1:
      (current+(event.key==='ArrowDown'?1:-1)+available.length)%available.length;
    available[index]?.focus({preventScroll:true});
  });
  return trigger;
}
const figureSize=text=>text.length>19?'wide':text.length>15?'long':null;
const financialFigures=new WeakMap();
function financialFigure(node,key,value,draw) {
  node.dataset.moneyKey=key;
  financialFigures.set(node,{value,draw});
  return node;
}
function visibleAmounts() {
  return new Map([...content.querySelectorAll('[data-money-key]')].filter(node=>node.getClientRects().length)
    .map(node=>[node.dataset.moneyKey,displayedNumbers(node)?.value??financialFigures.get(node).shown??financialFigures.get(node).value]));
}
function animateFinancialFigures(before) {
  const surface=document.querySelector('dialog[open]');
  let featured=false;
  for(const node of content.querySelectorAll('[data-money-key]')){
    const figure=financialFigures.get(node),{value,draw}=figure,previous=before.get(node.dataset.moneyKey);
    if(!Number.isFinite(previous)||!Number.isFinite(value)||previous===value||!node.getClientRects().length)continue;
    const paint=({value})=>{figure.shown=value;draw(node,value);};
    const showDelta=!featured&&!node.dataset.moneyKey.includes(':bar:');
    if(showDelta)featured=true;
    const start=()=>{
      if(!node.isConnected)return;
      tweenNumbers(node,{value:previous},{value},paint);
      if(showDelta)financialDelta(node,value-previous);
    };
    if(surface&&permitsMotion()){
      paint({value:previous});
      surface.addEventListener('close',start,{once:true});
    }else start();
  }
}
function financialDelta(node,change) {
  const anchor=node.tagName==='DD'?node.parentElement:node;
  const badge=h('span',{class:'ng-finance-delta','aria-hidden':'true'},
    tr('Change')+' '+(change>0?'+':'')+amount(change));
  anchor.classList.add('ng-delta-anchor');
  anchor.append(badge);
  move(badge,'replace',[{opacity:0,translate:'0 4px'},{opacity:1,translate:'none'}]);
  setTimeout(()=>badge.remove(),1500);
}
function moneyText(cents,currency=null,options={}) {
  if(cents===null)return unrecordedValue(h,tr);
  const text=amount(cents,currency,options);
  const prefix=text.match(/^(-?)([A-Z]{3})(?=\s)/);
  return h('span',{class:'ng-money','data-size':figureSize(text)},prefix?
    [h('span',{class:'ng-money-unit'},prefix[1]+prefix[2]),h('span',{class:'ng-money-value'},text.slice(prefix[0].length))]:text);
}
function ledgerMoney(value,currency,estimate=false,options={}) {
  const shown=displayMoney(ledger,value,currency,options);
  const formatted=Number.isSafeInteger(shown.cents)&&/^[A-Z]{3}$/.test(shown.currency)?
    new Intl.NumberFormat(ledger.settings.language==='zh-Hant'?'zh-HK':'en-HK',
      {minimumFractionDigits:2,maximumFractionDigits:2}).format(shown.cents/100):null;
  return h('span',{class:'ng-ledger-money'},formatted===null?tr('Unavailable'):
    (estimate||shown.approx?'≈ ':'')+shown.currency+' '+formatted+(shown.missing?' · '+tr('Rate needed'):''));
}

function ledgerPaymentState(item) {
  if(item.unlinkedPaid||item.paidNative===null)return 'Payment needs review';
  if(!item.linkedPayments||item.paidNative<=0)return 'Unpaid';
  if(item.required===null)return 'Payment needs review';
  return item.paidNative>=item.required?'Fully paid':'Partly paid';
}
const availableMoney=value=>value===null?tr('Unavailable'):amount(value);

function retryReference(label,ready) {
  const feedback=h('span',{role:'status',class:'workie-retry-feedback'});
  const retry=actionButton(label,'RefreshCw',async()=>{
    retry.disabled=true;
    retry.setAttribute('aria-busy','true');
    feedback.textContent=tr('Checking rates…');
    let available=false;
    try{
      await fxService?.refresh({force:true});
      available=Boolean(ready());
    }catch{}
    finally{
      retry.disabled=false;
      retry.removeAttribute('aria-busy');
      const message=tr(available?'Reference rates updated.':'Still unavailable. Try again or open Exchange rates.');
      if(feedback.isConnected)feedback.textContent=message;
      else say(message,!available);
    }
  });
  return h('div',{class:'workie-reference-retry'},retry,feedback);
}
function financialPrerequisites(obligations) {
  // Planning quotes cannot value a transaction at its earlier payment date.
  // Explain the actual dated prerequisite without repricing the payment.
  for(const item of obligations) {
    for(const id of [...item.paymentIds,...item.refundIds]) {
      const payment=ledger.records.find(row=>row.id===id);
      if(!payment||paymentValue(ledger,payment,item.currency)!==null)continue;
      const currency=[payment.data.currency,item.currency].find(code=>code!=='HKD'&&!quote(ledger,code,payment.data.date));
      if(!currency)continue;
      const date=payment.data.date;
      return h('div',{class:'workie-prerequisite',role:'status'},
        h('span',{},currency+'/HKD '+tr('rate needed for payment on')+' '+compactDate(date,{day:'numeric',month:'short',year:'numeric'})),
        retryReference('Retry historical reference',()=>paymentValue(ledger,payment,item.currency)!==null),button(tr('Exchange rates'),()=>showSection('Settings','exchange-rates')));
    }
  }
  const currencies=[...new Set(obligations.filter(row=>row.cents===null||row.planned===null)
    .map(row=>row.currency).filter(currency=>currency&&currency!=='HKD'&&!displayQuote(ledger,currency)))];
  if(!currencies.length)return null;
  return h('div',{class:'workie-prerequisite',role:'status'},
    h('span',{},currencies.map(code=>code+'/HKD').join(', ')+' '+tr('exchange rate needed')),
    retryReference('Retry conversion',()=>currencies.every(code=>displayQuote(ledger,code))),button(tr('Exchange rates'),()=>showSection('Settings','exchange-rates')));
}
function budgetDependencies(views,{print=false,historical=false}={}) {
  const incomplete=views.map(([label,obligations,key])=>({label,...budgetBreakdown(obligations,key)}))
    .filter(view=>view.incomplete);
  if(!incomplete.length&&!historical)return !print&&views.some(([,obligations])=>
    obligations.some(item=>item.currency==='EUR'||item.originalCurrency==='EUR'))?budgetRateStatus():null;
  const [first,second]=incomplete;
  if(views[0][0]==='Planned expenditure'&&second&&!first.needsReview&&!second.needsReview&&
    first.subtotal===second.subtotal&&JSON.stringify(first.unconverted)===JSON.stringify(second.unconverted)) {
    first.label='Planned and still to pay';incomplete.pop();
  }
  const currencies=new Set(incomplete.flatMap(view=>view.unconverted.map(([currency])=>currency)));
  const needsEUR=currencies.has('EUR');
  const ids=new Set(historical?views.flatMap(([,items])=>items.flatMap(item=>[...item.paymentIds,...item.refundIds])):[]);
  const historicalIssues=ledger.records.filter(row=>ids.has(row.id)&&paymentValue(ledger,row)===null);
  const historicalNotice=historicalIssues.length?
    tr(historicalIssues.length===1?'One payment needs a historical rate':'Payments need historical rates')+
      (historicalIssues.length===1?'':' · '+historicalIssues.length):
    tr('Review historical payments');
  if(!print&&historical&&!incomplete.length)return h('div',{class:'ng-ledger-warning'},
    h('span',{},historicalNotice),button(tr('Exchange rates'),()=>showSection('Settings','exchange-rates')));
  return h('section',{class:'ng-budget-dependencies','aria-label':tr('Incomplete budget totals')},
    needsEUR?h('p',{class:'ng-budget-dependency-title'},tr('EUR/HKD exchange rate needed to complete your budget total.')):null,
    [...currencies].filter(currency=>currency!=='EUR').map(currency=>h('p',{},currency+'/HKD · '+tr('Exchange rate needed.'))),
    ...incomplete.map(view=>h('div',{class:'ng-budget-partial'},
      h('strong',{},tr(view.label)),h('dl',{},
        h('div',{},h('dt',{},tr('Known HKD subtotal')),h('dd',{},ledgerMoney(view.subtotal,'HKD'))),
        ...view.unconverted.map(([currency,value])=>h('div',{},h('dt',{},tr('Unconverted subtotal')),
          h('dd',{},ledgerMoney(value,currency))))),
      view.needsReview?h('p',{class:'ng-caption'},tr('Review incomplete item amounts and linked payments for this total.')):null)),
    ...(print?historicalIssues:[]).map(row=>h('p',{class:'ng-caption'},row.data.description+' · ',
      ledgerMoney(cents(row.data.amount),row.data.currency,false,{hkd:null}),' · '+row.data.currency+'/HKD · '+row.data.date+' · '+tr('Historical rate needed'))),
    historical&&(!print||!historicalIssues.length)?h('p',{class:'ng-caption'},historicalNotice):null,
    print?null:h('div',{class:'ng-actions ng-budget-fx-actions'},needsEUR?[
      actionButton('Use automatic reference rate','RefreshCw',useAutomaticRate),
      actionButton('Enter manual EUR/HKD rate','Pencil',enterManualRate),
    ]:null,([...currencies].some(currency=>currency!=='EUR')||historical)?
      actionButton('Exchange rates','rates',()=>showSection('Settings','exchange-rates')):null),
    needsEUR&&!print?referenceStatus(fxStatus):null);
}

function budgetRateStatus() {
  const rate=displayQuote(ledger,'EUR');
  return rate&&ledger.settings.auto_fx?.enabled?referenceStatus(fxStatus||(rateIsStale(rate)?eurRateSummary(rate):''),'ng-budget-rate-status'):null;
}
const retryableReference=message=>['Reference unavailable · retry available','Cached references · retry available','Offline · cached references'].includes(message);
function referenceStatus(message,className=''){
  const output=h('output',{'data-fx-status':'',class:'ng-caption '+className,role:'status'},tr(message));
  if(view!=='Home')return output;
  const retry=retryReference('Retry',()=>fxService?.status==='ready');
  const actions=h('div',{class:'workie-home-reference-actions',hidden:!retryableReference(message)},retry,
    button(tr('Exchange rates'),()=>showSection('Settings','exchange-rates')));
  const checking=workspaceSkeleton(h,'rates',tr('Checking rates…'));
  const known=Boolean(displayQuote(ledger,'EUR'));
  checking.hidden=known||fxService?.status!=='refreshing';
  return h('div',{class:'workie-home-reference','data-fx-reference-slot':known?'known':'missing'},output,checking,actions);
}
function chartControls(name,output,choices) {
  const select=(choice,announce=true)=>{
    const changed=chartSelections.get(name)!==choice.key;
    chartSelections.set(name,choice.key);
    for(const entry of choices) {
      const current=entry===choice;
      entry.control.setAttribute('aria-pressed',String(current));
      if(entry.segment)entry.segment.dataset.selected=String(current);
    }
    if(announce||output.textContent!==choice.label)output.textContent=choice.label;
    choice.inspect?.();
    if(changed&&announce)replaceMotion(output);
  };
  for(const [index,choice] of choices.entries()) {
    const {control}=choice;
    control.setAttribute('aria-pressed','false');
    control.setAttribute('aria-controls',output.id);
    control.addEventListener('click',()=>select(choice));
    control.addEventListener('focus',()=>select(choice));
    control.addEventListener('pointermove',event=>{
      if(event.pointerType==='mouse'&&chartSelections.get(name)!==choice.key)select(choice);
    });
    control.addEventListener('keydown',event=>{
      const target={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:choices.length-1}[event.key];
      if(target===undefined)return;
      event.preventDefault();
      choices[Math.max(0,Math.min(target,choices.length-1))].control.focus();
    });
  }
  const selected=choices.find(choice=>choice.key===chartSelections.get(name));
  if(selected)select(selected,false);
}
function openDialog(modal) {
  if(modal.open||document.querySelector('dialog[open]'))return false;
  const title=modal.querySelector('h2');
  if(title) {
    title.id||='ng-dialog-title-'+crypto.randomUUID();
    modal.setAttribute('aria-labelledby',title.id);
  }
  modal.lang=ledger?.settings.language??'en';
  if(modal===dialog||modal.matches('.ng-budget-transfer-dialog'))modal.classList.add('ng-workie-surface');
  if(modal===dialog&&!modal.classList.contains('ng-quick-payment')&&['Budget','Trips'].includes(view)&&matchMedia('(min-width: 881px)').matches) {
    const detail=content.querySelector('.p4-detail');
    if(detail) {
      inlineEditor=h('section',{class:'workie-inline-editor','aria-labelledby':'ng-editor-title'},form);
      for(const child of detail.children){child.hidden=true;child.setAttribute('data-inline-hidden','');}
      retainStageZeroDetail(view);
      detail.closest('.p4-workspace').dataset.open='true';
      detail.append(inlineEditor);
      inlineEditor.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeEditor();}});
      title?.setAttribute('tabindex','-1');title?.focus({preventScroll:true});
      title?.scrollIntoView({block:'nearest',behavior:'instant'});
      return true;
    }
  }
  modal.showModal();
  adjustEditorViewport(modal);
  move(modal,'enter',[{translate:'0 24px',scale:'.975'},{translate:'none',scale:'1'}]);
  if(modal.matches('.ng-budget-transfer-dialog')) {
    title?.setAttribute('tabindex','-1');
    title?.focus({preventScroll:true});
  }
  if(modal===dialog) {
    const origin=dialogOpener?.getBoundingClientRect();
    const sheet=modal.getBoundingClientRect();
    if(origin&&sheet.width&&sheet.height) {
      const within=(value,max)=>Math.max(0,Math.min(max,value));
      modal.style.transformOrigin=within(origin.x+origin.width/2-sheet.x,sheet.width)+'px '+
        within(origin.y+origin.height/2-sheet.y,sheet.height)+'px';
    }
    title?.setAttribute('tabindex','-1');
    title?.focus({preventScroll:true});
    if(editing?.row)linkEditorToRecord(modal,dialogOpener,title);
  }
  return true;
}
let inlineEditor=null;
let editorTrace;
function linkEditorToRecord(modal,source,title,returning=false) {
  editorTrace?.remove();
  if(!permitsMotion()||!source?.getClientRects().length||!title?.getClientRects().length)return;
  const origin=source.getBoundingClientRect(),target=title.getBoundingClientRect();
  if(origin.bottom<0||origin.top>=innerHeight)return;
  const trace=h('div',{class:'ng-editor-trace',popover:'manual','aria-hidden':'true'});
  if(typeof trace.showPopover!=='function')return;
  document.body.append(trace);
  try{trace.showPopover();}catch{trace.remove();return;}
  editorTrace=trace;
  const a={translate:origin.left+'px '+origin.bottom+'px',scale:Math.min(origin.width,120)/120+' 1',opacity:.8};
  const b={translate:target.left+'px '+target.bottom+'px',scale:Math.min(target.width,120)/120+' 1',opacity:.24};
  const animation=move(trace,returning?'exit':'enter',returning?[b,a]:[a,b]);
  if(animation)void animation.finished.catch(()=>{}).finally(()=>trace.remove());else trace.remove();
}
async function dismissEditor(focus) {
  return dismissSurface(dialog,focus);
}
async function dismissSheet(modal,focus) {
  return dismissSurface(modal,focus,true);
}
function visibleReturnControl(control,fallback){
  if(control?.isConnected&&control.getClientRects().length)return control;
  const trigger=control?.closest('details[data-action-menu]')?.querySelector('summary');
  return trigger?.isConnected&&trigger.getClientRects().length?trigger:fallback;
}
async function dismissSurface(modal,focus,remove=false) {
  if(modal===dialog&&inlineEditor) {
    const detail=inlineEditor.parentElement;
    dialog.append(form);inlineEditor.remove();inlineEditor=null;
    for(const child of detail?.querySelectorAll('[data-inline-hidden]')??[]){child.hidden=false;child.removeAttribute('data-inline-hidden');}
    const opener=visibleReturnControl(focus,content.querySelector('.p4-detail [data-act=payment],.p4-detail h2')??pageHeading());
    opener?.focus({preventScroll:true});
    opener?.scrollIntoView({block:'nearest',behavior:'instant'});
    return true;
  }
  if(!modal.open||modal.dataset.closing)return false;
  const style=getComputedStyle(modal);
  const current={opacity:style.opacity,translate:style.translate,scale:style.scale};
  modal.dataset.closing='true';
  if(modal.classList.contains('ng-workie-surface')){
    if(modal===dialog&&editing?.row)linkEditorToRecord(modal,focus,modal.querySelector('h2'),true);
    const destination={opacity:.15,translate:style.getPropertyValue('--workie-surface-offset').trim(),scale:style.getPropertyValue('--workie-surface-scale').trim()};
    const exit=move(modal,'exit',[current,destination]);
    if(exit)await exit.finished.catch(()=>{});
  }
  modal.close();
  delete modal.dataset.closing;
  if(remove)modal.remove();
  visibleReturnControl(focus,pageHeading())?.focus({preventScroll:true});
  return true;
}
function adjustEditorViewport(target) {
  const viewport=window.visualViewport;
  const surface=target instanceof HTMLDialogElement?target:document.querySelector('dialog[open]');
  if(!surface?.open||!viewport)return;
  const offset=Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop);
  const height=viewport.height+'px';
  const changed=surface.style.getPropertyValue('--ng-viewport-height')!==height;
  surface.style.setProperty('--ng-viewport-height',height);
  surface.style.setProperty('--ng-viewport-bottom',offset+'px');
  if(changed)requestAnimationFrame(()=>{
    const field=document.activeElement;
    const scroll=field?.closest('.ng-sheet-body,.ng-editor-body');
    if(!surface.open||!scroll||!surface.contains(field)||surface.hasAttribute('data-composing'))return;
    const bounds=scroll.getBoundingClientRect(),control=field.getBoundingClientRect();
    if(control.bottom>bounds.bottom-12||control.top<bounds.top+12)
      field.scrollIntoView({block:'nearest',behavior:'instant'});
  });
}
function say(message,error=false) {
  status.textContent=tr(message);
  status.setAttribute('role',error?'alert':'status');
  status.toggleAttribute('data-error',error);

}
function amountParts(cents,currency=null,{signed=false,native=false,...options}={}) {
  if(cents===null || !Number.isFinite(cents)) return [{type:'literal',value:'—'}];
  const shown=currency===null||native?{cents,currency:currency??'HKD'}:displayMoney(ledger,cents,currency,options);
  cents=shown.cents;currency=shown.currency;
  if(!/^[A-Z]{3}$/.test(currency))return [{type:'literal',value:'原幣待核對'}];
  return new Intl.NumberFormat(ledger?.settings.language==='zh-Hant'?'zh-HK':'en-HK',
    {style:'currency',currency,currencyDisplay:'code',signDisplay:signed?'exceptZero':'auto'}).formatToParts(cents/100).concat(shown.missing?[{type:'literal',value:' · Rate needed'}]:[]).map((part,index)=>index===0&&shown.approx?{...part,value:'≈ '+part.value}:part);
}
const amount=(cents,currency=null,options={})=>amountParts(cents,currency,options).map(part=>part.value).join('');
const recordAmount=row=>amount(cents(row.data.amount),row.data.currency,['expense','cash_event','income_entry','savings_deposit','bill_payment','account_transfer'].includes(row.entity)?{hkd:paymentValue(ledger,row),approx:row.data.settlement_hkd==null}:{});
const fieldLabel=(key,entity)=>key==='rate'&&entity==='student'?'Hourly rate':({
  [recommendationField]:recommendationTitle,
  weekly_balance_effect:'Weekly balance effect',
  settlement_hkd:'Confirmed HKD settlement',
  description:'Name',amount:'Amount',currency:'Original currency',date:'Actual date',
  as_of:'Balance as of',due_date:'Payment / deadline',expected_date:'Expected disbursement',
  category:'Category',priority:'Priority',type:'Expense type',fixed:'Fixed bill',bill:'Bill label',share:'Your share (0–1)',
  payee:'Payee',
  frequency:'Frequency',start_date:'Start date',end_date:'End date',source:'Source / reference',
  scope:'Balance scope',source_date:'Source date',confidence:'Estimate confidence',period:'Reporting month',
  rate:'Rate',student_id:'Student',start_time:'Start time',duration:'Duration (hours)',
  lesson_date:'Lesson date (optional)',end_time:'End time',rate_override:'Hourly rate override',
  related_id:'Original record',budget_item_id:'Budget item',rule_id:'Bill rule',trip_id:'Journey',
  included_in_general_id:'Included in General total',
  payment_method:'Payment type',payment_instrument:'Payment instrument',obligation_status:'Outstanding obligation',
  account_id:'Funding Account',cash_account_id:'EUR Cash account',bank_account_id:'EUR bank account',
  actions:'Monthly actions',opening_holdings:'Opening balances by currency',opening_card_debts:'Opening card debt (HKD)',card_debts:'Closing card debt (HKD)',payment_methods:'Planned payment methods',allocations:entity==='fx_projection'?'Projected EUR balances':'Account allocations',remaining_eur:'To exchange before departure',used_eur:'Confirmed EUR used',used_eur_as_of:'EUR usage as at',target_eur:'Departure EUR target',target_breakdown:'Departure target breakdown',holdings:'Projected balances by currency',spending:'Planned spending',opening_eur:'Opening EUR balance',opening_hkd:'Opening HKD reserve',opening_as_of:'Opening balance date',fx_cost_hkd:'Estimated HKD exchange cost',exchange_allocations:'Exchange destinations',funding_in:'Other money in',funding_out:'Other money out',superseded:'Reconciled to transactions',observed_on:'Observed on',period:entity==='fx_exchange'?'Confirmed month':'Month',cash_target:'EUR Cash target',bank_target:'Bank account target',reserved_hkd:'HKD Reserved Funds',cash_eur:'Projected cash balance',
  bank_eur:'Projected bank balance',cash_opening:'Opening EUR Cash',bank_opening:'Opening bank balance',
  planned_eur:'Planned new FX',reserve_hkd:'Projected HKD reserve',reference_cost_hkd:'Historical reference amount',
  hkd_paid:'Actual total cost (HKD)',eur_received:'EUR received',fee_hkd:'Transaction fees (HKD)',
  fee_expense_id:'Existing fee expense',provider:'Exchange provider',source_id:'Related source',note:'Notes',income:'Stored lesson income',
    balance_id:'Confirmed balance',after_balance:'This payment occurred after the selected balance was confirmed',
    from_account_id:'From account',to_account_id:'To account',owner_id:'Related record',
    home_approval:'Home-university approval',host_approval:'Host-university approval',credits:'Credits',
    repayment_amount:'Scheduled repayment amount',repayment_frequency:'Repayment frequency',period_date:'Bill period due date',
    status:'Status',destination:'Destination',kind:'Kind',done:'Complete',group:'Group',
    included_work_ids:'Included work records',participants:'Participants',active:'Active',scenario:'Scenario',
})[key]??key.replaceAll('_',' ');
function fieldValue(entity,record,key,records=ledger.records,options={}) {
  const value=record?.[key];
  if(value==null)return '—';
  const rule=schema[entity]?.[key];
  if(typeof value==='boolean')return tr(value?'Yes':'No');
  if(key==='settlement_hkd'||['hkd_paid','reserved_hkd','fee_hkd','reserve_hkd','reference_cost_hkd','opening_hkd','fx_cost_hkd'].includes(key))return amount(cents(value),'HKD');
  if(['remaining_eur','used_eur','eur_received','cash_eur','bank_eur','cash_target','bank_target','cash_opening','bank_opening','planned_eur','opening_eur','target_eur'].includes(key))return amount(cents(value),'EUR',{native:true});
  if((key==='amount'||rule?.type==='money')&&record.currency)return amount(cents(value),record.currency,['expense','cash_event','income_entry','savings_deposit','bill_payment','account_transfer'].includes(entity)&&key==='amount'?{...options,hkd:paymentValue(ledger,{data:record}),approx:record.settlement_hkd==null}:options);
  if(rule?.enum)return tr(optionLabels[value]??value);
  if(rule?.type==='date')return compactDate(value,{day:'numeric',month:'short',year:'numeric'});
  const lookup=id=>(records instanceof Map?records.get(id):records.find(row=>row.id===id))?.data.description??id;
  if(key===recommendationField||key==='payment_methods')return recommendationLabels(value).join(' · ')||tr('None');
  if(['target_breakdown','opening_holdings','holdings','opening_card_debts','card_debts','spending','funding_in','funding_out','exchange_allocations'].includes(key))return value.map(item=>
    item.label+' · '+amount(cents(item.amount),item.currency??(['opening_card_debts','card_debts'].includes(key)?'HKD':'EUR'),{native:true})+
    (item.items?.length?' — '+item.items.map(entry=>entry.description+' '+amount(cents(entry.amount),item.currency,{native:true})).join('; '):'')).join(' / ')||'—';
  if(key==='actions')return value.map(a=>[a.kind,a.method,a.description,amount(cents(a.amount),a.currency,{native:true})].join(' · ')).join(' / ')||'—';
  if(key==='allocations'){
    const money=value=>value==null?tr('Not set'):amount(cents(value),'EUR',{native:true});
    return value.map(row=>lookup(row.account_id)+' · '+(entity==='fx_projection'?money(row.balance_eur):
      tr('Target')+' '+money(row.target_eur)+' · '+tr('Opening balance')+' '+money(row.opening_eur))).join(' / ')||'—';
  }
  if(rule?.type==='shares')return value.map(row=>row.name+' · '+Math.round(row.share*100)+'%').join(' · ');
  if(rule?.type==='references')return value.map(lookup).join(' · ')||'—';
  if(importRegistry[entity]?.references.includes(key))return lookup(value);
  if(typeof value==='object')return Object.entries(value).filter(([,part])=>part!=null)
    .map(([name])=>tr(fieldLabel(name,entity))+' · '+fieldValue(entity,value,name,records,options)).join(' · ')||'—';
  return String(value);
}
function download(value,name,type='application/json') {
  const url=URL.createObjectURL(new Blob([typeof value==='string'?value:JSON.stringify(value,null,2)],{type}));
  const link=h('a',{href:url,download:name});
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
async function run(action) {
  try {await action();} catch(error) {say(error.message,true);}
}
let fxService,fxPresentationPending=false;
function discoverRates(){if(fxService&&!migrationRequired)void fxService.refresh();}
function ratePresentationChanged({changed=false}={}){
  reportRate(!navigator.onLine?'Offline · cached references':fxService?.status==='refreshing'?'Refreshing automatically…':
    fxService?.status==='cached'?'Cached references · retry available':fxService?.status==='unavailable'?'Reference unavailable · retry available':'Automatic references up to date');
  if(changed)fxPresentationPending=true;
  flushFXPresentation();
}
function flushFXPresentation(){
  // Provider metadata never advances a financial draft's revision. Apply its
  // derived presentation after the draft closes if a lookup finished meanwhile.
  if(!fxPresentationPending||!ledger||fxService?.status==='refreshing'||pageTransitions?.running||homeEntrance||inlineWeekly||inlineEditor||
    document.querySelector('dialog[open],.p4-workspace[data-editing],.p4-workspace[data-stage-editing],.ng-fx-override[data-dirty=true]')||
    ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName))return;
  fxPresentationPending=false;render({preserveUndo:true});
}
async function save(next,reason,expectedRevision=next.revision,{previousWeek=null,announce=true,themeTransition=false,
  celebrateTask=false,journeyIntent=null,tripId,motif,verifyRecovery=false}={}) {
  if(migrationRequired)throw Error('Review the existing local records before saving changes in Workie.');
  if(ledger.revision!==expectedRevision)throw Error('More recent changes exist. Review and retry.');
  const route=view,week=settlementWeek;
  const before=displayModel();
  const sameCurrency=displayMode(ledger)===displayMode(next);
  const beforePeriod=content.querySelector('.ng-period-summary')?periodMoney(ledger,financePeriod):null;
  const beforeWeek=content.querySelector('#ng-weekly-title')?previousWeek??settlementView(weeklyWithDraft(settlementWeek)):null;
  const intent=journeyIntent??(/^Save Sunday (?:Savings|history)/.test(reason)?'savings':
    celebrateTask||reason==='Update task'||reason==='Update arrival checklist'?'task':null);
  const events=intent?recordJourneyChange(ledger,next,{date:today(),beforeSunday:sundayHistory(ledger.settings).at(-1),
    afterSunday:sundayHistory(next.settings).at(-1),intent,tripId,motif}):[];
  if(journeyIntent&&!events.length)return false;
  const withoutPresentation=value=>JSON.stringify({...value,settings:{...value.settings,theme:undefined,money_display:undefined}});
  const presentationOnly=(themeTransition||reason==='Change display currency')&&withoutPresentation(ledger)===withoutPresentation(next);
  const beforeSave=ledger;
  ledger=await commitLedger(expectedRevision,next,reason,{verifyRecovery});
  rememberUndo(beforeSave,ledger,reason,verifyRecovery);
  // A presentation-only preference save does not stale a financial draft. Every other
  // revision still requires the existing reopen/review guard.
  if(presentationOnly){refreshCurrencyControl();inlineWeekly?.rebasePresentation?.(expectedRevision,ledger.revision);rebaseStageZeroPresentation(ledger);}
  const draw=()=>presentationOnly&&(inlineEditor||content.querySelector('.p4-record-form,.p4-edit-stage,.p4-itinerary-form,.ng-fx-override[data-dirty=true]'))?applyTheme(ledger.settings.theme):render();
  pendingHomeFigures??=lastHomeFigures;
  pendingHomeChart??=lastHomeChart;
  markActive();
  queueMicrotask(discoverRates);
  channel?.postMessage(ledger.revision);
  const figures=sameCurrency?visibleAmounts():new Map();
  const numbers=displayedNumbers(content.querySelector('.ng-week-flow'));
  if(themeTransition&&document.startViewTransition&&permitsMotion()){
    await transitionTheme(draw);
  }else if(themeTransition&&permitsMotion()){
    const transition=move(content,'replace',[{opacity:.62},{opacity:1}]);
    draw();
    if(!transition)replaceMotion(content);
  }else draw();
  if(announce)say('Saved on this device.');
  if(events.length&&celebrationsEnabled(localStorage)){
    const milestones=events[0].kind==='J01'?[events.at(-1)]:events;
    const play=()=>playMilestones(milestones);
    const surface=document.querySelector('dialog[open]');
    if(surface)surface.addEventListener('close',play,{once:true});
    else play();
  }
  if(route!==view)return;
  animateFinancialFigures(figures);
  if(beforePeriod)animateAmounts(content,beforePeriod,periodMoney(ledger,financePeriod));
  if(beforeWeek&&week===settlementWeek) {
    const updated=settlementView(weeklyWithDraft(settlementWeek));
    animateSettlement(content.querySelector('.ng-week-flow'),beforeWeek,updated,numbers);
  }
  if(['Budget','Trips'].includes(view)&&!reduceMotion()) {
    for(const delta of allocationDeltas(allocationView(before),allocationView(renderedModel))) {
      for(const track of content.querySelectorAll('[data-allocation="'+delta.id+'-'+delta.field+'"]')) {
        const scale=track.dataset.allocationAxis==='y'?'scaleY':'scaleX';
        move(track,'progress',[{transform:scale+'('+delta.from+')'},{transform:scale+'('+delta.to+')'}]);
      }
    }
  }
}
function animateAmounts(host,before,after) {
  if(reduceMotion())return;
  for(const field of host.querySelectorAll('[data-period-metric]')) {
    const key=field.dataset.periodMetric;
    if(before[key]!==after[key])replaceMotion(field);
  }
}
const undoStack=[],redoStack=[];
let undoHead,undoBarrier=false,undoBusy=false,undoControl,undoHistory,undoFeedback;
function rememberUndo(before,after,reason,irreversible){
  const label=reason.startsWith('Apply Workie Transfer ')?'AI Import':reason;
  const entry=irreversible?null:undoEntry(before,after,label);
  const lost=undoHead!==undefined&&undoHead!==before.revision||!entry;
  if(lost){
    undoBarrier=Boolean(undoStack.length||redoStack.length)||!entry;
    undoStack.length=redoStack.length=0;
  }
  if(entry&&(entry.records.length||entry.settings.length)){
    undoStack.push(entry);
    if(undoStack.length>24)undoStack.shift();
    redoStack.length=0;
  }
  undoHead=after.revision;
}
function refreshUndo(){
  if(!undoControl)return;
  const conflict=undoHead!==undefined&&undoHead!==ledger?.revision;
  undoControl.setAttribute('aria-label',tr('Undo'));
  undoControl.disabled=undoBusy||conflict||!undoStack.length;
  undoControl.title=undoStack.length?tr('Undo')+' · '+tr(undoStack.at(-1).label):tr('Undo');
  undoHistory.replaceChildren(
    ...[...undoStack].reverse().map((entry,index)=>button(tr(index?'Undo through':'Undo')+' · '+tr(entry.label),()=>void changeHistory('undo',index+1),'tertiary')),
    ...(redoStack.length?[button(tr('Redo')+' · '+tr(redoStack.at(-1).label),()=>void changeHistory('redo'),'tertiary')]:[])
  );
  for(const control of undoHistory.querySelectorAll('button'))control.disabled=conflict||undoBusy;
  if(conflict||undoBarrier)undoHistory.append(h('p',{class:'ng-caption'},tr('Earlier changes require review in Settings.')));
  else if(!undoStack.length&&!redoStack.length)undoHistory.append(h('p',{class:'ng-caption'},tr('Nothing to undo yet.')));
}
async function changeHistory(direction,count=1){
  if(undoBusy||document.querySelector('dialog[open],.p4-record-form,.p4-itinerary-form,.p4-edit-stage')||inlineWeekly||inlineEditor)return;
  const from=direction==='undo'?undoStack:redoStack,to=direction==='undo'?redoStack:undoStack;
  if(!from.length)return;
  undoBusy=true;refreshUndo();
  const y=scrollY;
  try{
    const entries=from.slice(-count).reverse();
    const next=entries.reduce((current,entry)=>invertUndo(current,entry,direction,undoHead),ledger);
    ledger=await commitLedger(undoHead,next,(direction==='undo'?'Undo ':'Redo ')+entries.at(-1).label);
    undoHead=ledger.revision;
    from.splice(-entries.length);to.push(...entries);
    channel?.postMessage(ledger.revision);render();
    window.scrollTo({top:y,behavior:'instant'});
    const message=tr(direction==='undo'?'Change undone.':'Change redone.');
    undoFeedback.textContent=message;say(message);
    discoverRates();
  }catch(issue){
    const latest=await readLedger().catch(()=>null);
    if(latest&&latest.revision!==ledger.revision){ledger=latest;render();}
    undoFeedback.textContent=tr(issue.message);say(issue.message,true);
  }
  finally{undoBusy=false;refreshUndo();}
}
function showUndo(_revision,message){
  say(message);
  refreshUndo();
}
function cashEntryDefaults(data) {
  const base=renderedModel?.exchangeOverride;
  if(base&&!base.requiresReconciliation&&data.date===base.data.as_of&&data.date===today()) {
    return {...data,balance_id:base.id,after_balance:true};
  }
  return data;
}
function expenseCurrencies() {
  const support=ledger.records.filter(row=>row.entity==='fx_quote').map(row=>row.data.currency);
  return [...new Set(['HKD','EUR',ledger.settings.expense_currency,...support])].filter(code=>/^[A-Z]{3}$/.test(code??''));
}
function currencyOption(currency) {
  return h('option',{value:currency},currency+({HKD:' $',EUR:' €',USD:' $',GBP:' £',JPY:' ¥'}[currency]??''));
}
function recordWeeklyExpense(report,{specialOnly=false}={}) {
  transferDialog(tr(specialOnly?'Add Special Expense':'New expense'),(modal,close)=>{
    modal.classList.add('ng-expense-sheet');
    const totals=ledger.records.filter(row=>row.entity==='expense'&&row.data.type==='GENERAL'&&
      row.data.entry_week===report.week&&!row.data.voided);
    const original=!specialOnly&&totals.length===1?totals[0]:null;
    const figure=entryAmount('amount',original?.data.amount??'',true);
    figure.min='.01';
    const currency=h('select',{name:'currency'},...expenseCurrencies().map(currencyOption));
    const defaultCurrency=ledger.settings.expense_currency??'HKD';
    currency.value=original?.data.currency??defaultCurrency;
    const description=h('input',{name:'description',type:'text',inputmode:'text',spellcheck:'true',autocapitalize:'sentences',maxlength:240,value:original?.data.description??''});
    const cutoff=observationDay(report.end);
    const date=h('input',{name:'date',type:'date',min:report.week,max:cutoff,value:cutoff,required:true});
    const actualDate=quickDate(entryField('Expense date',date),date);
    const fixed=h('input',{type:'checkbox',role:'switch',name:'fixed',checked:original?.data.fixed,'aria-describedby':'ng-expense-guidance'});
    const category=h('select',{name:'category'},h('option',{value:''},tr('No category')),
      ...CATEGORIES.map(row=>h('option',{value:row.id},row.label+' · '+tr(row.name))));
    const categoryField=entryField('Category (optional)',category);
    const methodField=inputFor('payment_method',schema.expense.payment_method,null);
    const fundingField=inputFor('account_id',schema.expense.account_id,null);
    const paymentMethod=methodField.querySelector('select'),fundingAccount=fundingField.querySelector('select');
    const included=h('input',{name:'included_in_general',type:'checkbox'});
    const includedField=h('label',{class:'ng-check'},included,h('span',{},tr('Already included in the General total')));
    const aggregateForDate=()=>ledger.records.find(row=>row.entity==='expense'&&row.data.type==='GENERAL'&&
      row.data.entry_week&&row.data.date===calendarDay(weekOf(date.value||today()),6)&&!row.data.voided&&
      row.data.currency===currency.value&&(row.data.account_id??'')===fundingAccount.value&&Boolean(row.data.fixed)===fixed.checked);
    const hint=h('p',{id:'ng-expense-guidance',class:'ng-caption'},
      tr('Counts toward cash outflow and is excluded from controllable spending.'));
    const period=h('p',{class:'ng-caption'},weekEnding(report.end));
    const generalHint=h('p',{class:'ng-caption'},tr('Exclude any Special Expenses already counted separately, including payments deducted from weekly balance.'));
    const ambiguity=h('p',{class:'ng-entry-error'},tr('Several totals exist. Use History / Manage to review them before adding another.'));
    let mode=specialOnly?'SPECIAL':'GENERAL';
    const drafts={};
    const choices=segments('type','Expense type',[['GENERAL','General'],['SPECIAL','Special']],mode,key=>{
      const height=fields.getBoundingClientRect().height;
      drafts[mode]={amount:figure.value,currency:currency.value,description:description.value,fixed:fixed.checked};
      mode=key;present();resizePanel(fields,height);
      const draft=drafts[key]??{amount:'',currency:defaultCurrency,description:'',fixed:false};
      figure.value=draft.amount;currency.value=draft.currency;description.value=draft.description;fixed.checked=draft.fixed;
      present();
    });
    function present() {
      actualDate.hidden=date.disabled=mode==='GENERAL';
      period.hidden=mode==='SPECIAL';hint.hidden=!fixed.checked;
      generalHint.hidden=mode==='SPECIAL';
      categoryField.hidden=methodField.hidden=fundingField.hidden=mode==='GENERAL';
      includedField.hidden=mode==='GENERAL'||!aggregateForDate();
      if(includedField.hidden)included.checked=false;
      ambiguity.hidden=mode==='SPECIAL'||totals.length<2;
    }
    fixed.addEventListener('change',present);
    date.addEventListener('input',present);currency.addEventListener('change',present);fundingAccount.addEventListener('change',present);
    const fields=h('div',{},actualDate,period,generalHint,ambiguity);
    const panel=h('form',{id:'ng-new-expense',class:'ng-entry-form ng-expense-composer'},specialOnly?null:choices,
      h('div',{class:'ng-amount-entry'},entryField('Amount',figure),entryField('Currency',currency)),
      fields,entryField('Description (optional)',description),includedField);
    const {error,submit}=entrySubmit(panel,modal,close,'Save expense',async current=>{
      const aggregate=mode==='GENERAL';
      if(aggregate&&totals.length>1)throw Error('Several totals exist. Use History / Manage to review them before adding another.');
      const data={...(aggregate?original?.data:null),description:description.value.trim()||tr('Expense'),amount:Number(figure.value),
        currency:currency.value,date:aggregate?report.end:date.value,type:mode,fixed:fixed.checked,
        ...(aggregate?{entry_week:report.week,entry_created_at:original?.data.entry_created_at??new Date().toISOString()}:
          {payment_method:paymentMethod.value||null,account_id:fundingAccount.value||null,category:category.value||null,included_in_general_id:included.checked?aggregateForDate()?.id??null:null})};
      const operation=aggregate&&original?{op:'UPDATE',entity:'expense',record_id:original.id,expected_revision:original.revision,changes:data}:
        {op:'ADD',entity:'expense',data:cashEntryDefaults(data)};
      const {next}=await prepareOperations(current,[operation]);
      return {next,reason:'Record pre-departure expense',message:'Expense saved.',id:operation.record_id??next.records.at(-1).id};
    },'expense');
    panel.append(h('details',{class:'ng-entry-options ng-week-bridge'},
      h('summary',{},h('span',{},icon('ChevronDown'),tr('More details'))),
      h('div',{class:'ng-expense-extra'},categoryField,methodField,fundingField,
        h('label',{class:'ng-expense-fixed ng-switch'},h('span',{},tr('Fixed bill')),fixed,h('i',{'aria-hidden':'true'})),hint)));
    submit.setAttribute('form',panel.id);
    modal.append(panel,h('footer',{class:'ng-scoped-apply ng-expense-footer'},error,
      h('div',{class:'ng-expense-footer-row'},manageWeekly('expense',close,report.week),
        h('div',{class:'ng-expense-footer-actions'},button(tr('Cancel'),()=>void close(),'tertiary'),submit))));
    present();
  },{quick:true});
}
function applyTheme(theme) {
  document.documentElement.classList.toggle('dark',theme==='dark');
  document.documentElement.classList.toggle('light',theme==='light');
  document.documentElement.style.colorScheme=theme;
  document.querySelector('meta[name="theme-color"]').content=getComputedStyle(document.documentElement).getPropertyValue('--product-paper').trim();
  document.querySelector('#ng-theme')?.setAttribute('aria-pressed',String(theme==='dark'));
  try {localStorage.setItem('workie_nextgen_theme',theme);} catch {}
}
let themeMotion;
async function transitionTheme(update) {
  pageTransitions?.cancel({finish:true});
  themeMotion?.skipTransition();
  const html=document.documentElement;
  html.classList.add('work-theme-transition');
  const transition=themeMotion=document.startViewTransition(update);
  // Resize or tab visibility can cancel native visual capture; the DOM update
  // remains authoritative, and updateCallbackDone still reports real failures.
  void transition.ready.catch(()=>{});
  void transition.finished.catch(()=>{}).finally(()=>{
    if(themeMotion===transition){themeMotion=null;html.classList.remove('work-theme-transition');}
  });
  await transition.updateCallbackDone;
}
async function changeTheme(theme) {
  if(!ledger){applyTheme(theme);return;}
  const next=clone(ledger);next.settings.theme=theme;
  await save(next,'Change appearance',next.revision,{announce:false,themeTransition:true});
}
function metrics(model,{includeAvailable=true}={}) {
  return h('dl',{class:'ng-metrics'},
    ...[...(includeAvailable?[['Available now',amount(model.available)]]:[]),['Expected coverage',amount(model.expected)],
      ['Approved, awaiting issue',amount(model.approved)],['Remaining budget gap',amount(model.gap)]]
      .map(([label,value])=>h('div',{},h('dt',{},tr(label)),h('dd',{},value))));
}
function waterfall(model,{folio=false}={}) {
  const chart=allocationView(model);
  const fill=(row,field)=>h('span',{class:field==='covered'?'ng-track-cash':'ng-track-expected',
    'data-allocation':row.id+'-'+field,style:'transform:scaleX('+(row.target?(row[field]??0)/row.target:0)+')'});
  const ruler=chart.complete&&chart.total>0?h('div',{class:'ng-funding-ruler','aria-hidden':'true'},
    ...chart.rows.filter(row=>row.target>0).map(row=>h('span',{class:'ng-ruler-segment',style:'--segment:'+row.width+'%'},
      fill(row,'expected'),fill(row,'covered')))):null;
  const detail=h('output',{class:'ng-allocation-detail','aria-live':'polite'});
  const list=h('div',{class:'ng-allocation-list'});
  if(folio)list.addEventListener('keydown',event=>{
    const controls=[...list.children],index=controls.indexOf(event.target);
    const target={ArrowUp:index-1,ArrowDown:index+1,Home:0,End:controls.length-1}[event.key];
    if(index<0||target===undefined)return;
    event.preventDefault();
    controls[Math.max(0,Math.min(controls.length-1,target))].focus();
  });
  const inspect=row=>{
    selectedAllocation=row.id;
    for(const button of list.children)button.setAttribute('aria-pressed',String(button.dataset.category===row.id));
    detail.replaceChildren(h('strong',{},row.label+' '+tr(row.name)),
      h('dl',{},...[['Available now',row.covered],['Added by approved grants',row.grant],['Still needed with grants',row.expected===null?null:row.target-row.expected]]
        .map(([label,value])=>h('div',{},h('dt',{},tr(label)),h('dd',{},amount(value))))),
      button(tr('Open budget category'),()=>navigate('Budget',{query:'',filterEntity:'',filterCategory:row.id,scroll:0})));
  };
  for(const row of chart.rows) {
    const label=row.label+' '+tr(row.name);
    const select=()=>inspect(row);
    list.append(h('button',{type:'button',class:'ng-allocation','data-category':row.id,'aria-pressed':'false',
      onclick:select,onfocus:select,onpointerenter:event=>{if(event.pointerType==='mouse')select();}},
      h('span',{class:'ng-category'},h('b',{},row.label),h('span',{},tr(row.name),
        row.next?h('small',{class:'ng-next-threshold'},tr('Next threshold')):null)),
      h('span',{class:'ng-allocation-values'},h('strong',{},amount(row.covered)),h('small',{},tr('Plan')+' '+amount(row.target))),
      h('span',{class:'ng-track','aria-hidden':'true','data-known':String(row.covered!==null),
        style:folio&&chart.complete?'--folio-segment-start:'+row.start+'%;--folio-segment-width:'+row.width+'%':null},
        fill(row,'expected'),fill(row,'covered'))));
  }
  inspect(chart.rows.find(row=>row.id===selectedAllocation)||chart.rows.find(row=>row.next)||chart.rows[0]);
  const data=h('details',{class:'ng-chart-data'},h('summary',{},tr('Allocation data')),
    h('table',{class:'ng-table'},h('caption',{},tr('Budget allocation')),
      h('thead',{},h('tr',{},...['Category','Plan','Available now','With approved grants'].map(label=>h('th',{scope:'col'},tr(label))))),
      h('tbody',{},...chart.rows.map(row=>h('tr',{},h('th',{scope:'row'},row.label+' '+tr(row.name)),
        ...[row.target,row.covered,row.expected].map(value=>h('td',{},amount(value))))))));
  return h('section',{class:'ng-waterfall'+(folio?' folio-allocation':''),'aria-label':tr('Sequential budget allocation')},
    h('div',{class:'ng-section-title'},h('h2',{},tr(folio?'Funding waterfall':'Budget allocation')),h('span',{class:'ng-caption'},CATEGORIES.map(row=>row.label).join(' → '))),
    ruler,ruler?h('div',{class:'ng-ruler-axis'},h('span',{},amount(0)),h('span',{},amount(chart.total))):null,
    h('p',{class:'ng-chart-legend'},h('span',{},h('i',{class:'ng-legend-swatch cash','aria-hidden':'true'}),tr('Available now')),
      h('span',{},h('i',{class:'ng-legend-swatch expected','aria-hidden':'true'}),tr('Approved, awaiting issue'))),
    list,detail,data,
    model.waterfall.unclassified.length?h('div',{class:'ng-warning'},tr('Assign a main category to review coverage.'),
      button(tr('Review budget'),()=>navigate('Budget',{query:'',filterEntity:'',filterCategory:'',scroll:0}))):null);
}

let lastHomeFigures=null,pendingHomeFigures=null,lastHomeChart=null,pendingHomeChart=null,homePage=0;

function animateHomeWaterfall(instrument,before,after) {
  if(!before?.complete||!after.complete||!instrument.isConnected)return;
  for(const row of after.rows){
    const old=before.rows.find(entry=>entry.id===row.id);
    const column=instrument.querySelector('[data-category="'+row.id+'"]');
    if(!old||!column)continue;
    const geometry=item=>({height:item.width+'%',bottom:item.start+'%'});
    if(old.start!==row.start||old.width!==row.width){
      move(column.querySelector('.v3-chart-block'),'cascade',[geometry(old),geometry(row)]);
      move(column.querySelector('.v3-chart-link'),'cascade',[
        {bottom:(old.start+old.width)+'%'},{bottom:(row.start+row.width)+'%'},
      ]);
    }
    for(const field of ['paid','expected']){
      const from=allocationFraction(old,field),to=allocationFraction(row,field);
      if(old[field]!==null&&row[field]!==null&&from!==to)move(column.querySelector('[data-allocation="'+row.id+'-'+field+'"]'),
        'cascade',[{height:from*100+'%'},{height:to*100+'%'}]);
    }
  }
}

function overview(deferEntrance=false) {
  const model=renderedModel;
  const funding=fundingPosition(model,ledger);
  const savings=model.reference;
  const end=latestSunday(today());
  const history=sundayHistory(ledger.settings);
  const pendingSunday=savings&&savings.end<end?end:null;
  const weekly=weeklyFormula(ledger,end);
  const empty=!savings&&!model.base&&!model.obligations.length&&!model.grants.length;
  const planned=model.obligations.length>0;
  const projected=planned?funding.projected:null;
  const entrance=homeArrivalPending;homeArrivalPending=false;
  const figures=new Map(),animations=[],reveals=[];
  const previous=pendingHomeFigures??lastHomeFigures;
  const previousChart=pendingHomeChart;
  pendingHomeFigures=null;
  pendingHomeChart=null;
  const chart=allocationView(funding,{classifiedPreview:true});
  const currency=amountParts(0).find(part=>part.type==='currency')?.value??'HKD';
  let longest=1;
  const flip=(key,parts,currencyContext=false)=>{
    const component=flipNumber(parts,{live:true,currencyContext});
    if(currencyContext)longest=Math.max(longest,Number(component.element.dataset.length));
    figures.set(key,parts);reveals.push({component,key});
    const old=previous?.get(key);
    if(old&&old.map(part=>part.value).join('')!==parts.map(part=>part.value).join(''))animations.push({component,old,parts});
    return component.element;
  };
  const detailRows={
    expected:()=>[['Cash available now',model.available],['+ '+tr('Approved outstanding'),model.approved],['= '+tr('Expected funding'),model.expected]],
    projected:()=>[['Expected funding',model.expected],['− '+tr('Estimated total cost'),funding.gross],['= '+tr(projected<0?'Projected funding shortfall':'Projected surplus'),projected]],
    gross:()=>[['Budget',sumKnown(model.obligations.filter((row,index)=>!budgetScope(model.budgetRows[index])).flatMap(row=>[row.cents,row.paid]))],
      ['+ '+tr('Trips'),sumKnown([model.tripPaid,...model.obligations.filter((row,index)=>budgetScope(model.budgetRows[index])).map(row=>row.cents)])],
      ['= '+tr('Estimated total cost'),funding.gross]],
    net:()=>[['Estimated total cost',funding.gross],['− '+tr('Expected deposit refunds'),funding.expectedRefund],['= '+tr('Estimated total cost after deposit refunds'),funding.netCost]],
    remaining:()=>[['Budget',sumKnown(model.obligations.filter((row,index)=>!budgetScope(model.budgetRows[index])).map(row=>row.cents))],['+ '+tr('Trips'),sumKnown(model.obligations.filter((row,index)=>budgetScope(model.budgetRows[index])).map(row=>row.cents))],['= '+tr('Total still to pay'),funding.total]],
    weekly:()=>[['Current Sunday Balance',weekly.closing],['− '+tr('Previous Sunday Balance'),weekly.opening],['= '+tr('Weekly change'),weekly.change]]
  };
  const explain=(key,label)=>formulaDetails(label,detailRows[key](),key==='weekly'?[['Prep',()=>navigate('Pre-departure')]]:[
    ['Budget',()=>navigate('Budget')],['Trips',()=>navigate('Trips')],['Manage subsidies',()=>showSection('Pre-departure','subsidy')]]);
  const metric=(key,label,value,{signed=false}={})=>h('dl',{class:'ng-terminal-metric','data-finance-metric':key},
    h('dt',{},key==='gross'?'− ':key==='projected'?'= ':'',tr(label)),h('dd',{'data-cents':value,'data-negative':String(value!==null&&value<0),'data-positive':String(value>0)},
      value===null?(empty||!model.issues.length?unrecordedValue(h,tr):
        h('span',{class:'workie-missing-value','aria-label':tr('Amount unavailable')},'—')):
        detailRows[key]?h('button',{type:'button',class:'ng-number-explain','aria-label':tr(label)+' · '+tr('View calculation'),onclick:()=>explain(key,label)},flip(key,amountParts(value,null,{signed}),true)):
        flip(key,amountParts(value,null,{signed}),true)));
  const support=(note,...actions)=>h('div',{class:'ng-terminal-support'},note,...actions);
  const shortcut=(label,display,glyph,activate)=>{
    const control=actionButton(label,glyph,activate,{display});
    control.classList.add('ng-terminal-shortcut');
    return control;
  };
  const update=savings?shortcut('Update Sunday balance','Update balance','Pencil',()=>editWeeklyFormula(weekly,'closing','home-sunday')):
    shortcut('Add Sunday balance','Add balance','Plus',()=>editWeeklyFormula(weekly,'closing','home-sunday'));
  update.dataset.entryAnchor='home-sunday';
  const cash=h('div',{class:'ng-terminal-cash'},
    metric('cash','Cash available now',empty?null:model.available),
    support(h('div',{class:'ng-terminal-confirmation'},
      savings?h('span',{'data-sunday-checkpoint':savings.end},tr('Last confirmed')+' · '+compactDate(savings.end)):
        h('span',{},tr(model.cashIssue??'Add a Sunday balance to include available cash.')),
      pendingSunday?h('span',{'data-sunday-pending':pendingSunday},tr('Settlement pending')+' · '+compactDate(pendingSunday)):null),
    update));
  const groups=h('div',{class:'ng-terminal-groups'},
    h('div',{class:'ng-terminal-group','data-terminal-page':'0',id:'ng-terminal-page-0'},
      metric('approved','Approved outstanding',!model.grants.length||model.missing?null:model.approved),
      support(h('span',{},tr(model.grants.length?'Grants awaiting payment':'Subsidy records')),
        model.grants.length?shortcut('Subsidies','Manage subsidies','subsidy',()=>showSection('Pre-departure','subsidy')):
          shortcut('Add subsidy','Add subsidy','Plus',()=>edit('grant',null,{status:'可申請',currency:'HKD'})))),
    h('div',{class:'ng-terminal-group','data-terminal-page':'1',id:'ng-terminal-page-1'},
      metric('expected','Expected funding',empty?null:model.expected),
      metric('gross','Estimated total cost',planned?funding.gross:null),
      metric('projected',projected===null?'Projected funding position':projected<0?'Projected funding shortfall':'Projected surplus',
        projected,{signed:true})),
    h('div',{class:'ng-terminal-group','data-terminal-page':'2',id:'ng-terminal-page-2'},
      metric('remaining','Total still to pay',planned?funding.total:null),
      metric('net','Estimated total cost after deposit refunds',planned?funding.netCost:null),
      metric('weekly','Weekly change',weekly.change,{signed:true}),
      support(h('span',{},compactDate(end)+(weekly.estimatedChange?' · '+tr('Estimated'):'')),
        shortcut('History','Savings history','History',()=>openSundayHistory(end,history)),
        weekly.change===null?shortcut('Complete weekly reconciliation','Complete week','Plus',()=>editWeeklyFormula(weekly,'closing','home-week')):null)));
  const pages=['Funding','Obligations','Weekly'];
  const paging=segments('terminal-page','Financial overview pages',pages.map((label,index)=>[String(index),label]),
    String(homePage),value=>selectPage(Number(value),true));
  function selectPage(index,animate=false) {
    if(index<0||index>=pages.length)return;
    const old=homePage;
    homePage=index;
    for(const group of groups.children)group.toggleAttribute('data-current',Number(group.dataset.terminalPage)===index);
    for(const input of paging.querySelectorAll('input'))input.checked=Number(input.value)===index;
    paging.querySelector('.ng-segment-track').style.setProperty('--segment',index);
    if(animate&&index!==old)slideMotion(groups.children[index],index>old?1:-1);
  }
  selectPage(homePage);
  let start=null;
  groups.addEventListener('touchstart',event=>{
    if(event.touches.length===1)start=event.touches[0];
  },{passive:true});
  groups.addEventListener('touchend',event=>{
    if(!start)return;
    const touch=event.changedTouches[0],x=touch.clientX-start.clientX,y=touch.clientY-start.clientY;
    start=null;
    if(Math.abs(x)>48&&Math.abs(x)>Math.abs(y)*1.5)selectPage(homePage+(x<0?1:-1),true);
  },{passive:true});
  groups.addEventListener('touchcancel',()=>{start=null;},{passive:true});
  const board=h('section',{class:'ng-terminal-board','aria-labelledby':'ng-terminal-board-title',
    style:'--terminal-characters:'+Math.max(8,longest)},
    h('header',{class:'ng-terminal-heading'},
      h('h2',{id:'ng-terminal-board-title'},tr('Financial position')),
      h('span',{class:'ng-terminal-currency'},currency)),
    cash,paging,groups,scenarioProjection(model),
    ledger.settings.welcome_step||localStorage.getItem(welcomePreference)==='new-finances'?
      actionButton('Resume setup','Sparkles',()=>onboarding(ledger.settings.welcome_step??'fresh')):null,
    model.missing?h('p',{class:'ng-caption'},tr('Approved funding needs review.'),' ',button(tr('Funding details'),grantDiagnostics)):null,
    model.base?button(tr(model.historyReview.length?'Review available cash':'Cash sources'),()=>cashReview(model)):null,
    planned?(financialPrerequisites(model.obligations)??budgetDependencies([['Total still to pay',model.obligations,'cents']])):null);
  const instrument=fundingInstrument({h,button,chart,amount,tr,selected:selectedAllocation,empty:!planned,
    coverageValue:parts=>flip('coverage',parts),
    onSelect:id=>{selectedAllocation=id;},
    onOpenCategory:id=>{
      if(id==='TRIPS'){navigate('Trips',{scroll:0});return;}
      selectStageZeroBudgetCategory(id);navigate('Budget',{query:'',filterEntity:'',filterCategory:id,scroll:0});
    },
    onReviewPlan:()=>navigate('Budget',{query:'',filterEntity:'',filterCategory:'',scroll:0}),
    prerequisite:financialPrerequisites(model.obligations)});
  content.append(h('div',{class:'ng-terminal-layout','data-state':empty?'empty':
    model.missing||model.available==null||!planned?'partial':'complete'},h('div',{class:'ng-terminal-left'},board,homeMilestones()),instrument));
  lastHomeFigures=figures;
  lastHomeChart=chart;
  if(entrance&&permitsMotion()){
    const tracks=[...reveals.flatMap(({component,key},i)=>component.reveal({
      delay:key==='coverage'?140:Math.min(i,5)*76,paused:deferEntrance,
    })),...waterfallArrival(instrument,{paused:deferEntrance})];
    if(tracks.length){
      homeEntrance=tracks;
      void Promise.allSettled(tracks.map(track=>track.finished)).then(()=>{
        if(homeEntrance===tracks){homeEntrance=null;flushFXPresentation();}
      });
    }
    return deferEntrance?()=>{
      if(homeEntrance!==tracks)return;
      for(const track of tracks)if(permitsMotion())track.play();else track.cancel();
    }:undefined;
  }
  const animate=()=>{
    if(entrance)return;
    for(const {component,old,parts} of animations){
      if(!component.element.isConnected||!component.element.getClientRects().length)continue;
      component.set(old,{animate:false});component.set(parts);
    }
    animateHomeWaterfall(instrument,previousChart,chart);
  };
  if((animations.length||previousChart)&&permitsMotion()){
    const dialog=document.querySelector('dialog[open]');
    if(dialog)dialog.addEventListener('close',animate,{once:true});
    else requestAnimationFrame(animate);
  }
}
function approvedDisplay(model) {
  return model.missing&&model.approved===0?null:model.approved;
}

function grantDiagnostics() {
  const saved=ledger.records.filter(row=>row.entity==='grant');
  const names=new Map();
  for(const group of potentialBudgetDuplicates(saved))for(const row of group)names.set(row.id,group.length);
  const items=new Map(renderedModel.grants.map(grant=>[grant.id,grant]));
  const approved=renderedModel.grants.filter(grant=>grant.status==='已批核等待發放');
  const overview=!saved.length?'No grant is saved in this browser’s ledger.':
    !approved.length?'No saved grant has the approved, awaiting payment status.':
    renderedModel.missing?'One or more approved grants have an amount, receipt or conversion that needs review.':
    renderedModel.approved===0?'The approved grants have no outstanding amount.':
    'Approved amounts still due are included in expected funding.';
  transferDialog(tr('Funding details'),modal=>modal.append(
    h('p',{class:'ng-caption'},tr('Read-only · This browser only.'),' ',tr('Cloud sync is off. Reload to check the latest saved records in this profile.')),
    h('p',{},tr(overview)),
    h('p',{},tr('Approved outstanding'),' · ',availableMoney(approvedDisplay(renderedModel))),
    h('p',{class:'ng-caption'},tr('Grant records'),' · '+saved.length+' · '+tr('Local revision')+' '+ledger.revision),
    ...saved.map(row=>{
      const {description,status,amount:value,currency}=row.data;
      const grant=items.get(row.id);
      const ref=displayQuote(ledger,currency);
      const explanation=status!=='已批核等待發放'?'This saved status does not project an outstanding grant.':
        value==null?'An approved amount has not been entered.':
        grant.receivedNative===null?'A linked receipt needs its dated exchange rate.':
        grant.outstandingNative===0?'Nothing remains outstanding.':
        !ref?'An exchange rate is needed to project the outstanding amount.':
        grant.outstandingCents===null?'The converted amount is outside the supported range.':
        'Only the outstanding part is included in expected funding.';
      return h('section',{class:'ng-grant-detail'},h('h3',{},description),
        h('dl',{},...[['Saved status',tr(optionLabels[status]??status)],['Saved amount',value==null?tr('Missing amount'):amount(cents(value),currency)],
          ['Linked receipts',grant?String(grant.receiptCount):'—'],
          ['Received',grant?.receivedNative!=null?amount(grant.receivedNative,currency):tr('Unavailable')],
          [status==='已批核等待發放'?'Outstanding':'Unreceived amount',
            grant?.outstandingNative!=null?amount(grant.outstandingNative,currency):tr('Unavailable')],
          ['Planning rate',currency==='HKD'?'HKD · '+tr('Base currency'):
            ref?(currency+'/HKD · '+ref.rate+' · '+ref.date):tr('Exchange rate needed.')]]
          .map(([label,detail])=>h('div',{},h('dt',{},tr(label)),h('dd',{},detail)))),
        h('p',{class:'ng-caption'},tr(explanation)),names.has(row.id)?h('p',{class:'ng-caption'},
          tr('Other saved grants share this name. Compare them before deciding whether one is a duplicate or has been superseded.')):null);
    }),
    saved.length?h('p',{class:'ng-caption'},tr('Check the saved grant in this profile. Workie does not infer which grant is current.')):null));
}
function planningControls() {
  const model=renderedModel;
  return h('div',{class:'ng-actions'},
    !model.reference&&model.exchangeOverride&&!model.exchangeOverride.requiresReconciliation?button(
      tr(model.base?'Use Sunday savings':'Use saved exchange override'),()=>run(async()=>{
        const next=clone(ledger);next.settings.planning_basis=model.base?'SUNDAY':'EXCHANGE';
        await save(next,'Change planning cash source');
      })):model.reference?h('p',{class:'ng-caption'},tr('The last confirmed Sunday balance is used for Home and Trip planning.')):null,
    actionButton(model.exchangeOverride?'Review exchange override':'Set an exchange cash override','funds',
      ()=>edit('balance',model.exchangeOverride,{scope:'EXCHANGE',as_of:today(),currency:'HKD',description:tr('Exchange cash')})));
}
function cashReview(model) {
  const opening=weeklySettlement(ledger,weekOf(today())).opening;
  const references=new Map(ledger.records.map(row=>[row.id,row]));
  transferDialog(tr('Cash sources'),(modal,close)=>{
    const difference= model.issues.filter(message=>!message.startsWith('Reconcile historical payment ')&&
      !message.startsWith('Reconcile edited payment '));
    modal.append(h('div',{},h('p',{class:'ng-caption'},tr('Home starts from the latest confirmed Sunday balance when available.')),
      h('dl',{class:'ng-counts'},
        h('dt',{},tr('Weekly opening savings')),h('dd',{},weeklyMoney(opening)),
        h('dt',{},tr('Confirmed exchange amount')),h('dd',{},moneyText(model.baseline,'HKD')),
        h('dt',{},tr('Cash available now')),h('dd',{},moneyText(model.available,'HKD'))),
      h('p',{class:'ng-caption'},tr('Account balances track individual accounts. Savings deposits move existing money into the exchange fund. Remaining exchange commitments come from Budget items and their linked payments.')),
      model.historyReview.length?h('details',{class:'ng-secondary'},h('summary',{},tr('Historical payment review'),icon('ChevronDown')),
        h('ul',{class:'ng-cash-review-list'},...model.historyReview.map(item=>{
          const row=references.get(item.id);
          const source=row?.origin?.path?.startsWith('expenses/')?'Gen 1 expense history':
            row?.origin?'Preserved legacy source':'Workie ledger';
          return h('li',{},h('strong',{},row?.data.description??tr('Saved record')),
            h('small',{},tr(source)+' · '+tr(item.reason)),
            row?.data.budget_item_id?h('small',{},tr('Linked budget payment')):null);
        }))):null,
      difference.length?h('ul',{class:'ng-caption'},...difference.map(message=>h('li',{},tr(message)))):null,
      actionButton(model.base?'Review exchange cash':'Confirm exchange cash','funds',async()=>{
        await close();
        edit('balance',model.base,{scope:'EXCHANGE',as_of:today(),description:tr('Exchange cash')});
      },{kind:'primary'})));
  });
}
function milestones() {
  const tasks=ledger.records.filter(row=>['task','course','grant'].includes(row.entity)&&row.data.due_date&&!row.data.done&&row.data.status!=='已發放')
    .sort((a,b)=>a.data.due_date.localeCompare(b.data.due_date));
  const departure=ledger.settings.departure_date;
  const days=departure?Math.round((Date.parse(departure+'T00:00:00Z')-Date.parse(today()+'T00:00:00Z'))/86400000):null;
  return h('section',{class:'ng-surface ng-milestones'},h('h2',{},tr('Exchange milestones')),
    h('p',{class:'ng-countdown'},days===null?'Set your departure date in Settings':days>0?days+' days to departure':days===0?'Departure day':Math.abs(days)+' days since departure'),
    departure?h('p',{class:'ng-caption'},departure+' · as of '+today()):null,
    tasks.length?h('ol',{class:'ng-timeline'},...tasks.slice(0,6).map(row=>h('li',{},
      h('time',{datetime:row.data.due_date},row.data.due_date),button(row.data.description,()=>edit(row.entity,row)),
      h('small',{},row.data.source?row.data.source:'User-maintained date')))):
      h('p',{class:'ng-caption'},'Add dated tasks in Administration to build your milestone timeline.'));
}
const welcomePreference='workie_welcome_v1';
const historyPreference='workie_financial_history_seen';
function establishedWorkspace() {
  return Boolean(ledger.revision||ledger.legacy||ledger.records.length||ledger.batches.length||ledger.settings.setup_complete||
    Object.entries(ledger.settings).some(([key,value])=>value!=null&&
      !['currency','scenario','theme','language','auto_fx','manual_eur_rate','expense_currency'].includes(key)&&
      (typeof value!=='object'||Object.keys(value).length>0)));
}
function completeBackupAction() {
  return actionButton('Export complete backup','Download',
    ()=>run(async()=>download(await exportLedger(ledger),'workie-nextgen-'+today()+'.json')));
}
function landing(){
  const start=button(tr('Start a new workspace'),()=>run(async()=>{
    if(migrationRequired)throw Error('Review the earlier records or import a backup before starting.');
    const next=clone(ledger);
    next.settings.setup_complete=true;
    await save(next,'Start local workspace');
    navigate('Home',{scroll:0});
  }));
  const google=syncSettings('landing');
  const backup=button(tr('Import a backup'),()=>chooseLegacyBackup());
  const review=migrationRequired?button(tr('Review earlier records'),()=>run(async()=>{
    renderMigrationPreview(await migrationPreview(localStorage));
  }),'primary'):null;
  const recovery=!previewMode?h('a',{class:'ng-landing-update',href:'./update.html'},tr('Update Workie')):null;
  const surface=h('section',{class:'ng-terminal-landing','aria-labelledby':'ng-landing-title'},
    actionButton('Switch light and dark appearance','Sun',()=>{
      applyTheme(document.documentElement.classList.contains('dark')?'light':'dark');
    },{only:true}),
    h('div',{class:'ng-landing-brand'},h('h1',{id:'ng-landing-title'},'Workie.'),h('p',{},tr('Plan your exchange and keep track of your money.'))),
    h('div',{class:'ng-landing-actions'},
      migrationRequired?h('p',{class:'ng-caption',role:'status'},tr('Earlier records were found on this device. Review or restore them before connecting.')):null,
      review,migrationRequired?null:google,backup,migrationRequired?null:start,recovery));
  content.append(surface);if(!landingArrived){landingArrived=true;landingArrival(surface);}
}
function workspaceStatus() {
  const transferred=ledger.batches.length;
  const records=ledger.records.length,sundays=sundayHistory(ledger.settings).length;
  const restored=ledger.audit.some(row=>['Import verified backup','Merge verified backup','Replace from verified backup'].includes(row.reason));
  const sources=[ledger.legacy?tr('Gen 1 JSON'):null,restored?tr('Workie backup'):null,transferred?tr('Workie Transfer'):null].filter(Boolean);
  return h('div',{class:'ng-local-data-status','data-local-data-status':''},
    h('strong',{},tr('Your workspace is on this device')),
    h('p',{},records+' '+tr(records===1?'record':'records')+' · '+sundays+' '+tr(sundays===1?'saved Sunday':'saved Sundays')),
    h('p',{},tr('Data sources')+' · '+(sources.join(' · ')||tr('Saved in Workie'))));
}
function onboarding(mode='welcome') {
  if(typeof mode!=='string')mode='welcome';
  if(['budget','subsidy','finish'].includes(mode)){setupPlanning(mode);return;}
  if(mode==='fresh'&&establishedWorkspace())mode='welcome';
  const returning=mode==='welcome'&&establishedWorkspace();
  const choose=async(close,step)=>{await close();onboarding(step);};
  const financial=mode==='fresh'||mode==='history';
  transferDialog(tr(returning?'Welcome back':financial?'Set up weekly history':'Welcome to Workie'),(modal,close)=>{
    modal.classList.add('ng-welcome-sheet');
    const gen1=async()=>{await close();chooseLegacyBackup({kind:'gen1'});};
    const restore=async()=>{await close();chooseLegacyBackup({kind:'backup'});};
    if(financial){financialSetup(modal,close,mode==='history');return;}
    if(returning) {
      modal.append(workspaceStatus(),h('div',{class:'ng-actions'},
        actionButton('Continue to Workie','Check',()=>void close(),{kind:'primary'}),
        ledger.settings.welcome_step?button(tr('Resume setup'),()=>choose(close,ledger.settings.welcome_step)):null,
        actionButton('Complete missing weekly history','history',()=>choose(close,'history')),
        completeBackupAction(),
        ledger.legacy?button(tr('Review imported Gen 1 data'),async()=>{await close();reviewImportedExpenses();}):null));
      return;
    }
    const path=(title,caption,label,symbol,onclick,disabled=false)=>h('section',{class:'ng-welcome-choice'},
      h('h3',{},tr(title)),h('p',{},tr(caption)),
      Object.assign(actionButton(label,symbol,onclick,{kind:'primary'}),{disabled}));
    modal.append(h('p',{class:'ng-welcome-intro'},tr('Plan your exchange. Understand your money.')),
      h('div',{class:'ng-welcome-paths'},
        path("I'm new to Workie",'Set up your savings, weekly finances and Exchange budget.','Start new workspace','Wallet',()=>{
          localStorage.setItem(welcomePreference,'new-finances');void choose(close,'fresh');
        },migrationRequired),
        path('I used Workie Gen 1','Bring your previous students, income and selected expenses into Workie Gen 2.',
          'Import or review Gen 1 data','ArchiveRestore',gen1)));
    if(migrationRequired)modal.append(h('p',{class:'ng-caption'},tr('Gen 1 records are on this device. Review them before saving, or keep them in the original archive without importing them.')));
    modal.append(h('div',{class:'ng-actions'},button(tr('Restore a complete Gen 2 backup'),restore),
        button(tr('Explore without entering data'),async()=>{
          localStorage.setItem(welcomePreference,'explore');await close();render();
        })));
  },{quick:true,onDismiss:()=>{
    if(mode==='history')localStorage.setItem(historyPreference,'seen');
    if(mode==='welcome'&&!establishedWorkspace()&&!localStorage.getItem(welcomePreference))localStorage.setItem(welcomePreference,'explore');
  }});
}
function setupPlanning(step) {
  const budget=step==='budget',finish=step==='finish';
  const scope=budget?'budget':'subsidy';
  const heading=finish?'Finish setup':budget?'Exchange budget':'Subsidy';
  const count=budget?planPosition(renderedModel).obligations.length:renderedModel.grants.length;
  transferDialog(tr(heading),(modal,close)=>{
    modal.classList.add('ng-welcome-sheet');
    const resume=()=>onboarding(step);
    const status=h('p',{class:'ng-entry-error',role:'alert'});
    const forward=async()=>{
      const controls=[...modal.querySelectorAll('button:not(:disabled)')];
      controls.forEach(control=>{control.disabled=true;});
      try{
        const next=clone(ledger);
        if(finish){delete next.settings.welcome_step;next.settings.setup_complete=true;}
        else next.settings.welcome_step=budget?'subsidy':'finish';
        await save(next,'Continue Workie setup');
        await close();
        if(finish)navigate('Home');else onboarding(next.settings.welcome_step);
      }catch(error){
        controls.forEach(control=>{control.disabled=false;});
        status.textContent=tr(error.message);
      }
    };
    modal.append(h('p',{class:'ng-caption'},tr('Step')+' '+(budget?2:finish?4:3)+' / 4'));
    if(finish) {
      const figures=planPosition(renderedModel);
      const line=(name,value)=>h('div',{},h('dt',{},tr(name)),h('dd',{},value));
      modal.append(h('dl',{class:'ng-welcome-review'},
        line('Latest Sunday savings',figures.reference?moneyText(figures.reference.balance):tr('Not recorded')),
        line('Budget still to pay',figures.obligations.length?moneyText(figures.total):tr('No budget items yet.')),
        line('Approved outstanding',moneyText(figures.approved)),
        figures.expected===null?null:line('Expected funding',moneyText(figures.expected))),
        h('p',{class:'ng-caption'},tr('You can complete missing weeks, add funding or plan an additional trip later.')));
    } else {
      modal.append(h('p',{class:'ng-caption'},tr(budget?'Add your exchange costs to the budget categories.':'Add subsidy information when you have it.')),
        h('div',{class:'ng-actions'},
          button(tr(budget?'Enter manually':'Add manually'),async()=>{
            await close();
            edit(budget?'budget_item':'grant',null,budget?{priority:'MEDIUM',currency:'HKD'}:
              {status:'可申請',currency:'HKD'},{onClose:resume});
          },'primary'),
          button(tr('AI Import'),async()=>{await close();openAIImport(scope,{onDismiss:resume});})));
      if(count)modal.append(h('p',{role:'status'},String(count)+' '+tr(count===1?'record':'records')));
    }
    const label=finish?'Enter Workie':budget&&count===0?'Add a budget later':!budget&&count===0?'I have no subsidy information yet':'Continue';
    modal.append(status,h('footer',{class:'ng-scoped-apply'},button(tr(label),forward,'primary')));
  },{quick:true});
}
function mountWeeklyLedger(modal,close,{dates,focusDate=null,setup=false,returning=true}={}) {
  modal.classList.add('ng-task-surface','ng-ledger-surface');
  if(!setup)modal.classList.add('ng-ledger-history');
  const revision=ledger.revision,last=latestSunday();
  const openingDay=calendarDay(dates[0],-7);
  const opening=setup?h('input',{name:'setup_opening',type:'text',inputmode:'decimal',autocomplete:'off',
    placeholder:'—',value:weeklyFormula(ledger,dates[0]).opening===null?'':savingsDigits(weeklyFormula(ledger,dates[0]).opening)}):null;
  const openingArea=opening?h('details',{class:'ng-ledger-baseline'},h('summary',{},tr('Starting balance')+' · '+compactDate(openingDay)),
    entryField('Starting balance (HKD)',opening)):null;
  const earningCandidates=setup?unconfirmedLegacyReceipts(ledger,weekOf(dates[0]),dates.at(-1)):[];
  const bulk=earningCandidates.length?h('input',{type:'checkbox',name:'confirm-history-receipts'}):null;
  const baseline=weeklyFormula(ledger,dates[0]).opening;
  const list=h('div',{class:'ng-week-ledger'});
  const heading=setup?null:h('div',{class:'ng-week-ledger-columns','aria-hidden':'true'},
    h('span',{},tr('Week')),h('span',{},tr('Period')),h('span',{},tr('Status')),h('span',{},tr('Sunday balance')),h('span'));
  const error=h('p',{class:'ng-entry-error',role:'alert'});
  const form=h('form',{id:'ng-week-ledger-form',class:'ng-entry-form'});
  const rows=new Map();
  const savedAmount=(value)=>value===null?'—':savingsDigits(value);
  let preview=ledger,active=null,submit;
  function project(strict=false){
    let next=clone(preview);
    const start=opening?savingsCents(opening.value):null;
    if(strict&&start===undefined)throw Error('Enter a valid starting balance.');
    if(start!=null&&start!==baseline)saveSundaySavings(next.settings,openingDay,start);
    for(const [date,row] of [...rows].sort(([a],[b])=>a.localeCompare(b))){
      row.source=next;
      row.editor.refresh();
      let report=weeklyFormula(next,date),invalid=false;
      if(row.dirty)try{
        const draft=row.editor.read(strict);
        if(row.balanceOnly){
          if(draft.observed==null)throw Error('Enter the Sunday balance before choosing Balance only.');
          const proposed=weeklyFormula(next,date,today(),{observed:draft.observed});
          if(proposed.reconciliation)throw Error('The balance conflicts with saved amounts. Reconcile this week before saving.');
          next=clone(next);
          saveSundaySavings(next.settings,date,draft.observed);
          report=proposed;
        }else{
          const result=reconcileWeeklyInputs(next,date,draft);
          next=result.next;report=result.report;
        }
      }catch(problem){
        if(strict){select(date);throw Error(weekEnding(date)+' · '+problem.message);}
        invalid=true;
      }
      const complete=report.opening!==null&&report.income!==null&&report.expense!==null&&report.closing!==null;
      const state=invalid||report.reconciliation?'Review figures':row.balanceOnly?'Balance only':complete?'Complete':'Incomplete';
      row.status.textContent=tr(state);row.status.dataset.weekState=state;
      row.figures.textContent=savedAmount(report.closing);
      row.control.lastElementChild.replaceChildren(icon(complete?'Pencil':'Plus'));
    }
    if(submit&&!modal.dataset.applying)submit.disabled=!setup&&![...rows.values()].some(row=>row.dirty);
    return next;
  }
  function select(date){
    active=date;
    for(const [day,row] of rows){
      row.editor.node.hidden=day!==date;
      if(row.balanceAction)row.balanceAction.hidden=day!==date;
      row.control.setAttribute('aria-expanded',String(day===date));
    }
  }
  function append(date){
    if(rows.has(date))return;
    const initial=weeklyFormula(ledger,date);
    const status=h('small',{class:'ng-week-line-status'}),figures=h('strong',{class:'ng-week-line-value'});
    const row={source:ledger,status,figures,dirty:false};
    row.editor=weeklyFormulaEditor(initial,{source:()=>row.source,onChange:()=>{
      row.dirty=true;row.balanceOnly=false;project();
    }});
    const balance=initial.opening===null||initial.recordedIncome===null&&initial.recordedExpense===null
      ?button(tr('Keep Sunday balance only'),()=>{
        if(row.editor.read().observed==null){row.editor.field('observed').focus();return;}
        row.balanceOnly=row.dirty=true;project();
      }):null;
    if(balance){balance.hidden=true;balance.classList.add('ng-week-balance-only');}
    row.balanceAction=balance;
    row.editor.node.id='ng-week-edit-'+date;
    row.control=h('button',{type:'button',class:'ng-week-line','aria-controls':row.editor.node.id,
      onclick:()=>select(active===date?null:date)},
      setup?h('span',{},h('strong',{},tr('Week {number}').replace('{number}',isoWeek(initial.week))),h('small',{},weekDateRange(initial.week))):
        h('strong',{class:'ng-week-line-week'},tr('Week {number}').replace('{number}',isoWeek(initial.week))),
      setup?null:h('span',{class:'ng-week-line-period'},compactWeekDateRange(initial.week)),
      status,figures,h('span',{class:'ng-week-line-icon','aria-hidden':'true'}));
    row.editor.node.hidden=true;
    row.control.setAttribute('aria-expanded','false');
    row.wrapper=h('section',{'data-week':date,'data-selected-week':!setup&&date===focusDate?'true':null},row.control,row.editor.node,balance);
    const following=[...rows].sort(([a],[b])=>setup?a.localeCompare(b):b.localeCompare(a)).find(([day])=>setup?day>date:day<date)?.[1].wrapper;
    list.insertBefore(row.wrapper,following??null);
    rows.set(date,row);
  }
  for(const date of setup?dates:dates.toSorted((a,b)=>b.localeCompare(a)))append(date);
  const pick=h('input',{name:'sunday',type:'date',value:focusDate??last,max:last});
  const toolbar=h('div',{class:'ng-week-ledger-tools'},entryField('Sunday ending date',pick),button(tr('Open week'),()=>{
    const date=pick.value;
    if(!date||date>last||calendarDay(weekOf(date),6)!==date){error.textContent=tr('Choose a completed Sunday.');return;}
    error.textContent='';append(date);select(date);project();rows.get(date).control.focus();rows.get(date).control.scrollIntoView({block:'nearest',behavior:'instant'});
  }));
  const saved=ledger.settings;
  const departure=h('input',{type:'date',name:'setup_departure',value:saved.departure_date??''});
  const returningDate=h('input',{type:'date',name:'setup_return',value:saved.return_date??''});
  const currency=h('select',{name:'setup_currency'},...['HKD','EUR'].map(value=>
    h('option',{value,selected:value===(saved.currency??'HKD')},value)));
  if(bulk)bulk.addEventListener('change',async()=>{
    error.textContent='';
    try{
      const pending=bulk.checked?await confirmLegacyReceipts(ledger,earningCandidates):ledger;
      if(bulk.checked===Boolean(pending!==ledger)){preview=pending;project();}
    }catch(problem){bulk.checked=false;error.textContent=tr(problem.message);}
  });
  opening?.addEventListener('input',()=>project());
  const context=h('div',{class:'ng-week-ledger-context'},h('p',{class:'ng-task-context'},
    tr('Hong Kong weeks')+' · HKD'),setup?openingArea:toolbar);
  if(!setup)context.append(actionButton('Transactions and bills','ReceiptText',async()=>{await close();openPrepTool('transactions');},{kind:'tertiary'}));
  form.append(...[context,heading,list,bulk?h('label',{class:'ng-setup-bulk'},bulk,tr('Include verified tutoring receipts')+' · '+earningCandidates.length):null,
    setup?h('details',{class:'ng-ledger-baseline'},h('summary',{},tr('Currency and exchange dates')),
      h('div',{class:'ng-setup-grid'},entryField('Preferred currency',currency),entryField('Departure date',departure),
        entryField('Return date',returningDate))):null,error].filter(Boolean));
  submit=h('button',{type:'submit',form:form.id,class:'ng-button primary'},tr(setup?'Save weekly history':'Save changes'));
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(submit.disabled||modal.hasAttribute('data-composing'))return;
    submit.disabled=true;modal.dataset.applying='true';error.textContent='';
    try{
      if(revision!==ledger.revision)throw Error('Records changed. Reopen weekly history to continue.');
      if(departure.value&&returningDate.value&&departure.value>returningDate.value)throw Error('Return must be on or after departure.');
      if(!setup&&![...rows.values()].some(row=>row.dirty))throw Error('No changes to save.');
      if(bulk?.checked)preview=await confirmLegacyReceipts(ledger,earningCandidates);
      const next=project(true);
      if(setup){
        Object.assign(next.settings,{currency:currency.value,departure_date:departure.value||null,
          return_date:returningDate.value||null,history_setup_complete:true});
        if(!returning)next.settings.welcome_step='budget';
        else if(!next.settings.welcome_step)next.settings.setup_complete=true;
      }
      await save(next,'Save weekly history',revision);
      if(setup){localStorage.setItem(historyPreference,'seen');localStorage.removeItem(welcomePreference);}
      delete modal.dataset.applying;await close();
      chooseSettlementWeek(weekOf(active??last));
      if(setup&&!returning)onboarding('budget');
      else showUndo(revision,'Weekly history saved.');
    }catch(problem){error.textContent=tr(problem.message);error.scrollIntoView({block:'nearest'});}
    finally{delete modal.dataset.applying;submit.disabled=!setup&&![...rows.values()].some(row=>row.dirty);}
  });
  modal.append(form,h('footer',{class:'ng-scoped-apply'},button(tr(setup?'Later':'Cancel'),()=>void close(),'tertiary'),submit));
  project();
  if(focusDate&&setup)select(focusDate);
}
function financialSetup(modal,close,returning) {
  mountWeeklyLedger(modal,close,{dates:setupSundays(),setup:true,returning});
}

async function changeTaskCompletion(row){
  const prepared=await prepareBatch(ledger,JSON.stringify({protocol:'workie-transfer',version:1,batch_id:crypto.randomUUID(),
    operations:[{op:'UPDATE',entity:'task',record_id:row.id,expected_revision:row.revision,changes:{done:!row.data.done}}]}));
  await save(prepared.next,'Update task');
}
function recordRow(row,folio=false,{select,selected=false,detail=false}={}) {
  const data=row.data,flags=[];
  if(isSnapshotSettlement(row))flags.push('Wallet settlement estimate');
  const due=paymentUrgency(data);
  if(due.rank<3)flags.push(due.label);
  if(data.priority==='HIGH') flags.push('High priority');
  if(row.origin && data.category===null) flags.push('Choose category');
  const value=data.amount===null || data.amount===undefined?'':amount(Math.round(data.amount*100),data.currency??'HKD',['expense','cash_event','income_entry','savings_deposit','bill_payment','account_transfer'].includes(row.entity)?{hkd:paymentValue(ledger,row),approx:data.settlement_hkd==null}:{});
  const budget=['budget_item','trip_budget_item'].includes(row.entity);
  const participantShare=data.participants?.find(participant=>participant.self)?.share??data.share??1;
  const annotation=budget?[data.subcategory,optionLabels[data.frequency]??'One-off',
    participantShare!==1?'Your share '+(participantShare*100).toFixed(1)+'%':''].filter(Boolean).join(' · '):
    row.entity==='course'?tr('Credits')+' '+data.credits+' · '+tr('Home university')+' '+fieldValue(row.entity,data,'home_approval')+
      ' · '+tr('Host university')+' '+fieldValue(row.entity,data,'host_approval'):
    [data.payment_method?fieldValue(row.entity,data,'payment_method'):null,
      data.account_id?fieldValue(row.entity,data,'account_id'):null].filter(Boolean).join(' · ');
  const remaining=budget?(renderedModel?.originalObligations??renderedModel?.obligations)?.find(item=>item.id===row.id):null;
  const paymentIds=new Set(budget?ledger.records.filter(payment=>payment.data.budget_item_id===row.id||
    payment.entity==='cash_event'&&payment.data.kind==='SECURITY_PAYMENT'&&payment.data.related_id===row.id)
    .filter(payment=>!payment.data.voided).map(payment=>payment.id):[]);
  const refunds=paymentIds.size?ledger.records.filter(payment=>payment.entity==='cash_event'&&payment.data.kind==='REFUND'&&
    !payment.data.voided&&payment.data.date<=today()&&paymentIds.has(payment.data.related_id)): [];
  const refunded=refunds.map(payment=>paymentValue(ledger,payment));
  const actions=[];
  if(row.entity==='student')actions.push(button(tr('Student details'),()=>studentInspector(row)));
  if(row.entity==='grant')actions.push(actionButton('Record grant receipt','payment',()=>edit('cash_event',null,
    {description:'Grant receipt · '+data.description,kind:'INCOME',related_id:row.id,currency:data.currency||'HKD'})));
  if(row.entity==='loan')actions.push(button('Record draw',()=>edit('cash_event',null,
    {description:'Loan draw · '+data.description,kind:'LOAN_DRAW',related_id:row.id,currency:data.currency||'HKD'})),
    button('Record repayment',()=>edit('cash_event',null,
      {description:'Loan repayment · '+data.description,kind:'LOAN_REPAYMENT',related_id:row.id,currency:data.currency||'HKD'})));
  if(budget&&!folio&&data.kind!=='RESERVE')actions.push(button('Link payment',()=>data.kind==='SECURITY_DEPOSIT'?
    edit('cash_event',null,{description:data.description,kind:'SECURITY_PAYMENT',related_id:row.id,currency:data.currency}):
    edit('expense',null,{description:data.description,budget_item_id:row.id,trip_id:data.trip_id,currency:data.currency})));
  if(budget)actions.push(button(tr(data.completed_on?'Reopen item':'Mark complete'),()=>settleBudget(row,data.completed_on?null:today())));
  if(row.entity==='expense'&&!isSnapshotSettlement(row)||row.entity==='cash_event'&&data.kind==='SECURITY_PAYMENT') {
    actions.push(button('Record refund',()=>edit('cash_event',null,
      {description:'Refund · '+data.description,kind:'REFUND',related_id:row.id,currency:data.currency})));
  }
  if(['expense','grant'].includes(row.entity)) actions.push(button(row.entity==='expense'?'Attach receipt':'Attach document',()=>attachDocument(null,row.id)));
  if(typeof data.source==='string' && /^https?:\/\/\S+$/.test(data.source)) {
    actions.push(h('a',{href:data.source,target:'_blank',rel:'noopener noreferrer',class:'ng-button'},tr('Open source')));
  }
  const documents=ledger.records.filter(record=>record.entity==='document'&&record.data.owner_id===row.id);
  for(const documentRow of documents) {
    if(ledger.attachments?.[documentRow.id]) actions.push(button(documentRow.data.file_name,()=>{
      const link=h('a',{href:ledger.attachments[documentRow.id],download:documentRow.data.file_name});
      document.body.append(link);link.click();link.remove();
    }));
  }
  const linkedBudget=row.entity==='task'&&ledger.records.find(item=>item.id===data.budget_item_id);
  if(linkedBudget)actions.push(button(tr('Open linked budget item'),()=>edit(linkedBudget.entity,linkedBudget)));
  if(row.entity==='task') actions.push(button(tr(data.done?'Reopen':'Complete'),()=>run(()=>changeTaskCompletion(row))));
  if(row.entity==='document') {
    if(ledger.attachments?.[row.id]) actions.push(button(tr('Download'),()=>{
      const link=h('a',{href:ledger.attachments[row.id],download:data.file_name});document.body.append(link);link.click();link.remove();
    }));
    actions.push(button(ledger.attachments?.[row.id]?'Replace file':'Attach file',()=>attachDocument(row)));
  }
  const recordActions=h('div',{class:'ng-record-actions'},...actions,
    actionButton('Edit','Pencil',()=>edit(row.entity,row),{only:true}),
    actionButton('Delete','Trash2',()=>remove(row),{kind:'danger',only:true}));
  if(row.entity==='grant') {
    const totals=renderedModel.grants.find(grant=>grant.id===row.id);
    const primary=actions[0];
    const options=h('div',{class:'ng-record-actions'},...actions.slice(1),
      actionButton('Edit','Pencil',()=>edit(row.entity,row)),actionButton('Delete','Trash2',()=>remove(row),{kind:'danger'}));
    return h('article',{class:'ng-grant-row','data-record-id':row.id,'data-grant-status':data.status},
      h('div',{},h('strong',{},data.description),h('small',{},tr(optionLabels[data.status]??data.status))),moneyText(cents(data.amount),data.currency),
      totals?h('p',{class:'ng-grant-progress'},tr('Received')+' '+moneyText(totals.receivedCents).textContent,
        data.status==='已批核等待發放'?' · '+tr('Outstanding')+' '+moneyText(totals.outstandingCents).textContent:null):null,
      h('div',{class:'ng-grant-actions'},primary,commandMenu(tr('Actions for')+' '+data.description,options)),
      data.note?ledgerNotes(row):null);
  }
  if(folio===true) {
    const state=remaining?ledgerPaymentState(remaining):null;
    const historicalMissing=remaining?.linkedPayments>0&&remaining.paid===null;
    const planningMissing=remaining?.currency!=='HKD'&&remaining?.planned===null&&remaining?.required>0;
    const balance=remaining?.complete&&state!=='Fully paid'?tr('Completed'):null;
    const metadata=[data.due_date?tr('Due')+' '+compactDate(data.due_date):null,data.subcategory,
      data.frequency&&data.frequency!=='ONCE'?tr(optionLabels[data.frequency]??data.frequency):null].filter(Boolean);
    const actions=h('div',{class:'ng-budget-row-actions'},
      data.kind!=='RESERVE'?actionButton('Record payment','payment',()=>openBudgetPayment(row),
        {only:!detail||state==='Fully paid',kind:detail&&state!=='Fully paid'?'primary':'secondary'}):null,
      commandMenu(tr('Actions for')+' '+data.description,recordActions));
    const details=[remaining?.deposit?tr('Refundable deposit'):null,
      participantShare!==1?tr('Your share')+' '+(participantShare*100).toFixed(1)+'%':null,
      data.confidence?tr(optionLabels[data.confidence]??data.confidence):null,
      data.kind==='RESERVE'?tr('Emergency reserve'):null].filter(Boolean);
    const showRemaining=remaining&&state!=='Unpaid'&&state!=='Fully paid';
    const showEstimate=remaining?.currency!=='HKD'&&remaining?.planned!=null&&state==='Unpaid';
    const rateAction=planningMissing&&state!=='Fully paid'&&!historicalMissing?
      button(tr('Add reference rate'),()=>showSection('Settings','exchange-rates')):null;
    if(rateAction)rateAction.classList.add('ng-ledger-rate-link');
    const identity=h(detail?'div':'button',{type:detail?null:'button',class:'folio-budget-open',
      'aria-pressed':select?String(selected):null,...(detail?{}:{onclick:event=>select?select(row,event):edit(row.entity,row)})},
        h(detail?'div':'span',{class:'folio-budget-name'},
          detail?h('h2',{class:'ng-detail-title',tabindex:'-1'},data.description):h('strong',{},data.description),
          state?h('small',{class:'ng-ledger-state','data-state':state},tr(state)):null,
          detail&&remaining?.complete?h('small',{class:'ng-ledger-state'},tr('Completed')):null,
          !detail&&(metadata.length||flags.length)?h('small',{},[...metadata,...flags.map(tr)].join(' · ')):null),
        detail&&remaining?null:h('span',{class:'folio-budget-money'},
          h('strong',{},remaining?ledgerMoney(remaining.required,remaining.currency):value),
          balance?h('small',{},balance):showRemaining?h('small',{},tr('Still to pay')+' ',ledgerMoney(remaining.remaining,remaining.currency)):
            showEstimate?h('small',{},ledgerMoney(remaining.planned,'HKD',true)):null));
    return h('article',{class:'folio-budget-item'+(detail?' ng-budget-selected-record':''),
      'data-record-id':select?null:row.id,'data-budget-choice':select?row.id:null,'data-urgency':String(due.rank)},identity,
      detail&&remaining?recordPosition(remaining):null,
      detail?h('div',{class:'ng-detail-actions'},actionButton('Edit item','Pencil',()=>edit(row.entity,row)),actions):actions,
      select?null:detail&&remaining?budgetDetailSections(row,remaining,[...metadata,...flags.map(tr),...details],rateAction):
        h('div',{class:'ng-ledger-support'},
        remaining?budgetPaymentHistory(row,remaining):null,
        data.note?ledgerNotes(row):null,rateAction));
  }
  return h('article',{class:'ng-record','data-record-id':row.id,'data-urgency':String(due.rank)},
    h('button',{type:'button',class:'ng-record-open',onclick:()=>edit(row.entity,row)},
      h('span',{},h('strong',{},data.description),h('small',{},[tr(names[row.entity]),data.date??data.due_date??'',
        tr(optionLabels[data.status]??data.status??''),...flags.map(tr)].filter(Boolean).join(' · ')),
        annotation?h('small',{},annotation):null,
        row.entity==='expense'&&data.payee?h('small',{},tr('Payee')+' · '+data.payee):null,
        remaining?h('small',{},'Plan '+amount(remaining.planned)+' · Paid '+amount(remaining.paid)+' · Remaining '+amount(remaining.cents)):null,
        refunded.length?h('small',{},tr('Refunded')+' '+amount(refunded.includes(null)?null:refunded.reduce((sum,value)=>sum+value,0))):null,
        budget&&data.confidence?h('small',{},tr(optionLabels[data.confidence]??data.confidence)):null,
        budget&&data.kind==='RESERVE'?h('small',{},tr('Emergency reserve')+' · '+tr('Held in the plan. Record spending separately.')):null,
        row.entity==='grant'&&data.expected_date?h('small',{},'Expected disbursement '+data.expected_date):null,
        row.entity==='loan'&&data.repayment_amount!=null?h('small',{},'Scheduled repayment '+amount(Math.round(data.repayment_amount*100),data.currency)+' · '+
          (optionLabels[data.repayment_frequency]??'Schedule pending')):null,
        data.source_date?h('small',{},'Source recorded '+data.source_date):null),
      h('b',{},value.replaceAll('\u00a0',' '))),
    recordActions);
}
const expandedPayments=new Set(),expandedLedgerNotes=new Set();
function ledgerNotes(row) {
  return h('details',{class:'ng-ledger-notes',open:expandedLedgerNotes.has(row.id),
    ontoggle:event=>{
      if(!event.target.isConnected)return;
      if(event.target.open)expandedLedgerNotes.add(row.id);else expandedLedgerNotes.delete(row.id);
    }},
    h('summary',{},tr('Notes'),icon('ChevronDown')),h('p',{class:'ng-ledger-note'},row.data.note));
}
function openBudgetPayment(item,payment=null,refundFor=null) {
  const deposit=item.data.kind==='SECURITY_DEPOSIT';
  const entity=payment?.entity??(refundFor||deposit?'cash_event':'expense');
  const defaults=refundFor?
    {currency:refundFor.data.currency,description:tr('Refund')+' · '+refundFor.data.description,kind:'REFUND',related_id:refundFor.id}:
    deposit?{description:item.data.description,currency:item.data.currency,kind:'SECURITY_PAYMENT',related_id:item.id}:
      {description:item.data.description,currency:item.data.currency,category:item.data.category,type:'SPECIAL',
        budget_item_id:item.id,trip_id:item.data.trip_id??null};
  const opener=document.activeElement;
  opener.dataset.editorAnchor='payment-'+item.id;
  expandedPayments.add(item.id);
  const outstanding=(renderedModel?.originalObligations??renderedModel?.obligations)?.find(row=>row.id===item.id)?.remaining;
  const prefill=!payment&&!refundFor&&Number.isSafeInteger(outstanding)&&outstanding>0?outstanding/100:undefined;
  edit(entity,payment,{...defaults,amount:prefill,paymentFor:item.data.description,paymentItem:item.id,
    quickPayment:!payment&&!refundFor,recommendations:recommendationLabels(item.data[recommendationField])});
}
function recordPosition(obligation) {
  const {required,paidNative,remaining,currency}=obligation;
  return h('dl',{class:'ng-record-position'},...[['Planned amount',required],['Recorded paid',paidNative],
    ['Outstanding obligation',remaining]].map(([label,value])=>
    h('div',{},h('dt',{},tr(label)),h('dd',{},ledgerMoney(value,currency)))));
}
function budgetDetailSections(item,obligation,metadata,rateAction) {
  const reference=displayQuote(ledger,obligation.currency);
  const plan=h('dl',{class:'ng-plan-facts'},...[
    ['Original estimate',ledgerMoney(obligation.originalNative,obligation.originalCurrency)],
    ['Planning status',tr(obligation.complete?'Completed':'Open in plan')],
    ['Date completed',obligation.complete?compactDate(item.data.completed_on):null],
    ['Planning reference',reference&&obligation.currency!=='HKD'?
      '1 '+obligation.currency+' = '+reference.rate+' HKD · '+reference.date+' · '+reference.source:null],
    ['Other planning information',metadata.join(' · ')],
  ].filter(([,value])=>value).map(([label,value])=>h('div',{},h('dt',{},tr(label)),h('dd',{},value))));
  const payments=budgetPaymentHistory(item,obligation);
  const sections=[['payments','Payment history',payments],['notes','Notes',item.data.note?h('p',{class:'ng-ledger-note'},item.data.note):
    h('p',{class:'ng-caption'},tr('No notes saved.'))],['plan','Plan details',h('div',{},plan,rateAction)]];
  const body=h('div',{class:'ng-record-section-body',id:'ng-record-section-'+item.id});
  let selected=expandedPayments.has(item.id)?'payments':null;
  const controls=sections.map(([key,label])=>h('button',{type:'button',class:'ng-button','data-record-section':key,
    'aria-controls':body.id,onclick:()=>{
      selected=selected===key?null:key;
      draw(true);
    }},tr(label)));
  function draw(animate=false) {
    for(const button of controls)button.setAttribute('aria-expanded',String(button.dataset.recordSection===selected));
    if(selected==='payments')expandedPayments.add(item.id);else expandedPayments.delete(item.id);
    body.hidden=!selected;
    body.replaceChildren(...sections.filter(([key])=>selected===key).map(([, ,panel])=>panel));
    if(animate&&!body.hidden)replaceMotion(body);
  }
  draw();
  const allocations=budgetAllocations(ledger.records,item.id);
  const monthLabel=row=>compactDate(row.period+'-01',{month:'short',year:'numeric'});
  const allocationPanel=h('section',{class:'ng-budget-fx-allocations'+(allocations.length?'':' ng-budget-fx-empty')},
    h('h3',{},tr('Planned payment allocation')),
    allocations.length?h('dl',{},...allocations.map(method=>h('div',{},
      h('dt',{},method.label,method.rows.length===1?h('small',{},monthLabel(method.rows[0])):null),
      h('dd',{},moneyText(method.amount,method.currency,{native:true}),
        method.currency!=='HKD'&&method.hkd!=null?h('small',{},'≈ ',moneyText(method.hkd,'HKD',{native:true})):null),
      method.rows.length>1?h('details',{class:'ng-budget-fx-months'},h('summary',{},tr('Monthly breakdown')),
        ...method.rows.map(row=>h('div',{},h('span',{},monthLabel(row)),h('span',{},moneyText(cents(row.amount),method.currency,{native:true}))))):null))):
      h('p',{class:'ng-caption'},tr('No linked spending allocations')));
  return h('div',{class:'ng-record-sections'},allocationPanel,h('div',{class:'ng-record-section-controls'},...controls),body);
}
function budgetPaymentHistory(item,obligation) {
  const selected=new Set([...obligation.paymentIds,...obligation.refundIds]);
  const payments=ledger.records.filter(row=>selected.has(row.id)).reverse().sort((a,b)=>b.data.date.localeCompare(a.data.date));
  const records=new Map(ledger.records.map(row=>[row.id,row]));
  return h('div',{class:'ng-ledger-history-body'},!payments.length?h('p',{class:'ng-caption'},tr('No payments recorded.')):null,
    ...payments.map(payment=>{
      const refund=payment.data.kind==='REFUND';
      const value=Math.round(payment.data.amount*100);
      const foreign=payment.data.currency!=='HKD';
      const historical=foreign?quote(ledger,payment.data.currency,payment.data.date):null;
      const settled=foreign&&payment.data.settlement_hkd!=null;
      const converted=paymentValue(ledger,payment);
      const balanceEffect=weeklyBalanceEffect(payment,records);
      return h('div',{class:'ng-linked-payment','data-payment-id':payment.id},
        h('div',{},h('strong',{},payment.data.description),
          h('small',{},[compactDate(payment.data.date),tr(refund?'Refund':'Payment'),
            tr(balanceEffect==='BUDGET_ONLY'?'Budget only':refund?'Adds to balance':'Deducts from balance')].join(' · '))),
        ledgerMoney(refund?-value:value,payment.data.currency,false,{hkd:converted===null?null:(refund?-1:1)*converted,approx:!settled}),
        h('div',{class:'ng-linked-actions'},
          actionButton(refund?'Edit refund':'Edit payment','Pencil',()=>openBudgetPayment(item,payment),{only:true}),
          commandMenu(tr('Payment actions')+' · '+payment.data.description,h('div',{},
          refund?null:actionButton('Record refund','Undo2',()=>openBudgetPayment(item,null,payment),{only:true}),
          actionButton('Review association','List',()=>edit(payment.entity,payment)),
          actionButton(refund?'Delete refund':'Delete payment','Trash2',()=>remove(payment),{only:true,kind:'danger'})))),
        foreign||payment.data.note?h('details',{class:'ng-payment-context'},h('summary',{},tr('Settlement and notes')),
          foreign?h('p',{},settled?[tr('Confirmed HKD settlement')+' · ',ledgerMoney((refund?-1:1)*converted,'HKD')]:
            tr('HKD settlement pending confirmation')):null,
          foreign&&!settled?(historical&&converted!==null?h('p',{},tr('Historical reference')+' · ',ledgerMoney(refund?-converted:converted,'HKD',true),
            ' · '+historical.date+' · '+historical.source):
            button(payment.data.currency+'/HKD · '+tr('Add historical rate'),()=>showSection('Settings','exchange-rates'))):null,
          payment.data.note?h('p',{class:'ng-ledger-note'},payment.data.note):null):null);
    }));
}
function compactDate(date,options={day:'numeric',month:'short'}) {
  return new Intl.DateTimeFormat(ledger?.settings.language==='zh-Hant'?'zh-HK':'en-GB',{...options,timeZone:'UTC'})
    .format(new Date(date+'T00:00:00Z'));
}
function paymentUrgency(data,date=today()) {
  if(!data.due_date||data.done||data.status==='CANCELLED'||data.status==='已發放')return {rank:3};
  const days=(Date.parse(data.due_date+'T00:00:00Z')-Date.parse(date+'T00:00:00Z'))/86400000;
  if(days<0)return {rank:0,label:'Overdue'};
  if(days===0)return {rank:1,label:'Due today'};
  if(days<=7)return {rank:2,label:'Due within seven days'};
  return {rank:3};
}
function listView(workspace=view,host=content,{withWorkTools=true}={}) {
  if(host!==content) {
    if(!recordFilters.has(workspace))recordFilters.set(workspace,{query:'',entity:''});
  }
  const isEmbedded=host!==content;
  const filtersForSection=recordFilters.get(workspace);
  const entities=groups[workspace];
  const isWork=workspace==='Work';
  const tools=h('div',{class:'ng-tools'});
  const select=h('select',{'aria-label':tr('Record type'),onchange:event=>{
    if(isEmbedded){filtersForSection.entity=event.target.value;renderRows();}
    else {filterEntity=event.target.value;render();}
  }},
    h('option',{value:''},tr('All records')),...entities.map(entity=>h('option',{value:entity},tr(names[entity]))));
  select.value=isEmbedded?filtersForSection.entity:filterEntity;
  const search=h('input',{type:'search',placeholder:tr(workspace==='Expenses'?'Search expenses':'Search records'),
    value:isEmbedded?filtersForSection.query:query,'aria-label':tr('Search records'),
    oninput:event=>{if(isEmbedded)filtersForSection.query=event.target.value;else query=event.target.value;renderRows();}});
  tools.append(search,select);
  let expenseCategory=null,dateError=null;
  if(workspace==='Expenses') {
    const linkedCategories=new Map(ledger.records.filter(row=>['budget_item','trip_budget_item'].includes(row.entity)).map(row=>[row.id,row.data.category]));
    expenseCategory=row=>row.data.category??linkedCategories.get(row.data.budget_item_id);
    const type=h('select',{'aria-label':tr('Expense type filter'),onchange:event=>{expenseFilter.type=event.target.value;renderRows();}},
      h('option',{value:''},tr('Any expense type')),...['GENERAL','SPECIAL','UNCLASSIFIED'].map(value=>h('option',{value},tr(optionLabels[value]??'Historical, unclassified'))));
    type.value=expenseFilter.type;
    const category=h('select',{'aria-label':tr('Expense category filter'),onchange:event=>{expenseFilter.category=event.target.value;renderRows();}},
      h('option',{value:''},tr('All categories')),...CATEGORIES.map(row=>h('option',{value:row.id},row.label+' '+tr(row.name))));
    category.value=expenseFilter.category;
    const paymentFilter=(key,label,choices)=>{
      const control=h('select',{'aria-label':tr(label),onchange:()=>{
        expenseFilter[key]=control.value;renderRows();
      }},h('option',{value:''},tr('All')),h('option',{value:'unset'},tr('Unspecified')),
        ...choices.map(([value,text])=>h('option',{value},text)));
      control.value=expenseFilter[key];
      return control;
    };
    const method=paymentFilter('method','Payment Method',schema.expense.payment_method.enum.map(code=>[code,tr(optionLabels[code])]));
    const account=paymentFilter('account','Funding Account',ledger.records.filter(row=>row.entity==='account').map(row=>[row.id,row.data.description]));
    const date=(key,label)=>h('label',{class:'ng-field'},h('span',{},tr(label)),
      h('input',{type:'date',value:expenseFilter[key],'aria-describedby':'ng-expense-filter-error',
        onchange:event=>{expenseFilter[key]=event.target.value;renderRows();}}));
    const resetExpense=button(tr('Clear filters'),()=>{
      filtersForSection.query='';filtersForSection.entity='';
      Object.assign(expenseFilter,{type:'',category:'',from:'',to:'',method:'',account:''});
      render();
      content.querySelector('#ng-section-expenses input[type="search"]')?.focus();
    });
    dateError=h('p',{id:'ng-expense-filter-error',class:'ng-inline-error',role:'alert'});
    tools.append(h('details',{class:'ng-subcategory-tools ng-expense-filter',open:expenseFiltersOpen,
      ontoggle:event=>{if(event.target.isConnected)expenseFiltersOpen=event.target.open;}},
      h('summary',{},tr('Expense filters')),
      h('div',{class:'ng-tools'},type,category,entryField('Payment Method',method),entryField('Funding Account',account),
        date('from','From date'),date('to','Through date'),resetExpense,dateError)));
  }
  const availableEntities=entities.filter(entity=>entity!=='document');
  const kind=h('select',{'aria-label':tr('New record type')},...availableEntities.map(entity=>
    h('option',{value:entity},tr(names[entity]))));
  const add=button(tr('Add '+names[availableEntities[0]].toLowerCase()),()=>edit(kind.value),'primary');
  kind.onchange=()=>{add.textContent=tr('Add '+names[kind.value].toLowerCase());};
  const module={Work:'schedule',Administration:'preparation',Expenses:'finance'}[workspace];
  const actions=h('div',{class:'ng-actions ng-record-create'},kind,add,module?aiImportAction(module):null);
  const rows=h('div',{id:isEmbedded?'ng-records-'+workspace.toLowerCase():'ng-records',class:'ng-surface'});
  const filters=h('div',{class:'ng-record-controls'},actions,tools);
  if(isWork&&withWorkTools) {
    host.append(h('details',{class:'folio-work-records'},h('summary',{},tr('Students, lessons & work records')),filters,rows));
  } else {
    host.append(filters,rows);
  }
  const date=today();
  function renderRows() {
    const text=isEmbedded?filtersForSection.query:query;
    const entity=isEmbedded?filtersForSection.entity:filterEntity;
    const invalidRange=workspace==='Expenses'&&expenseFilter.from&&expenseFilter.to&&expenseFilter.from>expenseFilter.to;
    if(dateError)dateError.textContent=invalidRange?tr('The end date must be on or after the start date.'):'';
    if(invalidRange){rows.replaceChildren(h('p',{class:'ng-empty'},tr('Choose a valid date range to see matching records.')));return;}
    const filtered=ledger.records.filter(row=>entities.includes(row.entity) &&
      (!entity || row.entity===entity) &&
      JSON.stringify(row.data).toLowerCase().includes(text.toLowerCase()) &&
      (workspace!=='Expenses'||((!expenseFilter.type||row.entity==='expense'&&(row.data.type??'UNCLASSIFIED')===expenseFilter.type)&&
        (!expenseFilter.category||row.entity==='expense'&&expenseCategory(row)===expenseFilter.category)&&
        (!expenseFilter.method||row.entity!=='fixed_bill_rule'&&(row.data.payment_method??'unset')===expenseFilter.method)&&
        (!expenseFilter.account||row.entity!=='fixed_bill_rule'&&(row.data.account_id??'unset')===expenseFilter.account)&&
        (!expenseFilter.from||row.data.date&&row.data.date>=expenseFilter.from)&&(!expenseFilter.to||row.data.date&&row.data.date<=expenseFilter.to))))
      .sort((a,b)=>{
        const urgent=row=>paymentUrgency(row.data,date).rank;
        const priority={HIGH:0,MEDIUM:1,LOW:2};
        return urgent(a)-urgent(b) || (priority[a.data.priority]??1)-(priority[b.data.priority]??1) ||
          (a.data.due_date??'9999').localeCompare(b.data.due_date??'9999') || a.data.description.localeCompare(b.data.description);
      });
    const hasFilters=text||entity||workspace==='Expenses'&&Object.values(expenseFilter).some(Boolean);
    rows.replaceChildren(...(filtered.length?filtered.map(recordRow):[
      h('div',{class:'ng-empty-state'},h('h2',{},tr(hasFilters?'No matching records':'No records yet')),
        h('p',{class:'ng-caption'},tr(hasFilters?'Try another search or clear the filters.':'Add a record to start this workspace.')),
        hasFilters?button(tr('Clear filters'),()=>{
          if(isEmbedded)Object.assign(filtersForSection,{query:'',entity:''});
          else {query='';filterEntity='';filterCategory='';}
          if(workspace==='Expenses')Object.assign(expenseFilter,{type:'',category:'',from:'',to:'',method:'',account:''});
          render();
          (isEmbedded?content.querySelector('#'+host.id):content)?.querySelector('input[type="search"]')?.focus();
        }):null),
    ]));
  }
  renderRows();
  if(workspace==='Funding') fundingWorkspace(host);
  if(workspace==='Expenses') bills(host);
  if(workspace==='Administration') {
    actions.append(button(tr('Attach local document'),()=>attachDocument()));
    checklistTemplates(host);
    host.prepend(h('div',{class:'ng-admin-overview'},
      h('div',{class:'ng-admin-calendar'},milestones(),arrivalPanel()),reminderCentre()));
  }
  if(isWork&&withWorkTools) {workAnalytics(host);workCalendar(host);host.append(timerPanel());workDataTools(host);}
}
function workAnalytics(host=content) {
  const trend=incomeTrend(ledger),currencies=[...new Set(trend.flatMap(month=>month.byCurrency.map(value=>value.currency)))];
  const section=h('section',{class:'ng-surface ng-work-analytics'},h('h2',{},tr('Recorded income trend')),
    h('p',{class:'ng-caption'},'Monthly summaries replace class earnings in the same month and currency. Empty months have no recorded value.'));
  if(!trend.length)section.append(h('p',{class:'ng-empty'},'Confirm a lesson or add an income summary to start your recorded history.'));
  for(const currency of currencies) {
    const largest=Math.max(1,...trend.flatMap(month=>month.byCurrency.filter(value=>value.currency===currency).map(value=>value.total??0)));
    const readout=h('output',{id:'ng-work-income-'+currency,class:'ng-chart-readout',role:'status'},tr('Choose a month to inspect its recorded value.'));
    const choices=trend.map(month=>{
      const value=month.byCurrency.find(value=>value.currency===currency);
      const total=value?amount(value.total,currency):tr('No recorded value');
      const source=tr(value?.source==='MONTHLY_SUMMARY'?'Monthly summary':value?'Recorded lessons':'No recorded value');
      const label=[month.month,total,value?source:null].filter(Boolean).join(' · ');
      const track=h('span',{class:'ng-income-track','aria-hidden':'true','data-known':String(value?.total!=null)},h('span',{
        class:'ng-income-value',style:'height:'+((value?.total??0)/largest*100)+'%'}));
      const control=h('button',{type:'button',class:'ng-button ng-income-point','aria-label':label},track,h('small',{},month.month.slice(5)));
      return {key:month.month,label,total,source,control};
    });
    chartControls('income-'+currency,readout,choices);
    const chart=h('div',{class:'ng-income-chart',role:'group','aria-label':currency+' '+tr('Recorded monthly income')},...choices.map(choice=>choice.control));
    section.append(h('div',{class:'ng-income-instrument'},h('h3',{},currency),chart,readout,
      h('details',{class:'ng-chart-data'},h('summary',{},tr('Monthly income data')+' · '+currency),
        h('table',{class:'ng-table'},h('thead',{},h('tr',{},...['Month','Amount','Source'].map(label=>h('th',{scope:'col'},tr(label))))),
          h('tbody',{},...choices.map(choice=>h('tr',{},h('th',{scope:'row'},choice.key),h('td',{},choice.total),h('td',{},choice.source))))))));
  }
  const weeks=weeklyIncome(ledger);
  section.append(h('details',{class:'ng-plan-tools'},h('summary',{},'Weekly recorded income'),
    h('p',{class:'ng-caption'},'Monday to Sunday class records. Monthly summaries are shown in the monthly chart.'),
    weeks.length?h('table',{class:'ng-table'},h('thead',{},h('tr',{},h('th',{},'Week of'),h('th',{},'Recorded income'),h('th',{},'Entries'))),
      h('tbody',{},...weeks.map(row=>h('tr',{},h('th',{scope:'row'},row.week),h('td',{},amount(row.total,row.currency)),h('td',{},String(row.count)))))):
      h('p',{class:'ng-empty'},'No weekly class earnings recorded.')));
  const students=ledger.records.filter(row=>row.entity==='student');
  const attendance=students.map(student=>({student,value:studentAttendance(ledger,student.id)}));
  const largest=Math.max(1,...attendance.map(({value})=>value.hours));
  section.append(h('h3',{},tr('Attendance & recorded hours')),
    h('p',{class:'ng-caption'},'Completed sessions and historical income records with stored duration. Planned and cancelled lessons are shown separately.'),
    ...attendance.map(({student,value})=>{
      return h('div',{class:'ng-attendance-row'},button(student.data.description,()=>studentInspector(student)),
        h('span',{},value.sessions+' completed · '+value.hours.toFixed(2)+'h'+(value.unknownHours?' · '+value.unknownHours+' durations need review':'')),
        h('meter',{min:0,max:largest,value:value.hours,
          'aria-label':student.data.description+' recorded hours'}));
    }));
  host.prepend(section);
}
function studentInspector(student) {
  const value=studentAttendance(ledger,student.id),opener=document.activeElement;
  const modal=h('dialog',{class:'ng-search-dialog ng-student-inspector ng-settlement-sheet'});
  const close=()=>{modal.close();modal.remove();opener?.focus();};
  const {data}=student;
  const information=[
    ['Banknote','Hourly rate',amount(data.rate==null?null:Math.round(data.rate*100),data.currency)],
    ['Phone','Contact',data.contact],['MapPin','Location',data.location],['Map','Address',data.address],
  ].flatMap(([symbol,label,detail])=>detail?[h('div',{},h('dt',{},icon(symbol),tr(label)),h('dd',{},detail))]:[]);
  const hours=value.hours.toFixed(2)+(value.unknownHours?' · '+value.unknownHours+' '+tr('unknown durations'):'');
  const history=value.history.slice(0,40);
  modal.append(h('header',{class:'ng-student-heading'},
    h('div',{},h('h2',{},data.description),h('p',{class:'ng-caption'},[data.grade,data.subject].filter(Boolean).join(' · '))),
    actionButton('Close','X',close,{only:true})),
    h('div',{class:'ng-student-actions'},
      actionButton('Edit student','Pencil',()=>{close();edit('student',student);}),
      actionButton('Add lesson','CalendarPlus',()=>{close();edit('lesson',null,{student_id:student.id,
        description:'Lesson · '+data.description,currency:data.currency});})),
    h('dl',{class:'ng-student-facts'},...information),
    data.note?h('p',{class:'ng-student-note'},data.note):null,
    h('details',{class:'ng-week-bridge'},h('summary',{},h('span',{},icon('ChevronDown'),tr('Attendance and earnings'))),
      h('dl',{class:'ng-student-facts'},
        h('div',{},h('dt',{},tr('Completed sessions')),h('dd',{},String(value.sessions))),
        h('div',{},h('dt',{},tr('Recorded hours')),h('dd',{},hours)),
        h('div',{},h('dt',{},tr('Planned / cancelled')),h('dd',{},value.planned+' / '+value.cancelled)),
        ...value.byCurrency.map(entry=>h('div',{},h('dt',{},tr('Stored earnings')),h('dd',{},amount(entry.total,entry.currency)))))),
    h('h3',{},tr('Session history')),
    history.length?h('ul',{class:'ng-student-sessions'},...history.map(row=>h('li',{},h('button',{
      type:'button',class:'ng-study-row',onclick:()=>{close();edit(row.entity,row);}},
    icon(({CONFIRMED:'CircleCheck',CANCELLED:'CircleX',PLANNED:'CalendarDays'})[row.data.status]??'ReceiptText'),
    h('span',{},h('strong',{},row.data.date?compactDate(row.data.date,{day:'numeric',month:'short',year:'numeric'}):row.data.description),
      h('small',{},[tr(optionLabels[row.data.status]??'Historical earnings'),row.data.start_time??tr('Lesson time unspecified'),
        row.data.date&&row.data.description!==data.description?row.data.description:null].filter(Boolean).join(' · '))),icon('ChevronRight'))))):
      h('p',{class:'ng-caption'},tr('No sessions recorded.')));
  modal.addEventListener('cancel',event=>{event.preventDefault();close();});
  document.body.append(modal);openDialog(modal);
}
function fundingWorkspace(host=content) {
  const model=renderedModel;
  const accounts=accountBalances(ledger);
  const lead=h('section',{class:'ng-funding-lead'},h('div',{class:'ng-funding-readout'},
    h('h2',{},tr('Available now')),h('p',{},amount(model.available)),
    model.base&&model.available!==null?h('p',{class:'ng-caption'},tr('Balance confirmed through')+' '+model.base.data.as_of):
      h('p',{class:'ng-caption'},tr('Confirm the exchange balance to see available cash.'))),
    metrics(model,{includeAvailable:false}));
  const instruments=h('div',{class:'ng-funding-analysis'},fundingSources(model),
    accounts.length?h('section',{class:'ng-surface ng-account-balances'},h('h2',{},tr('Account balances')),
      h('p',{class:'ng-caption'},tr('Account balances are a separate breakdown. Exchange cash appears above.')),
      h('dl',{},...accounts.map(account=>h('div',{},h('dt',{},account.description),
        h('dd',{},amount(account.cents,account.currency)),
        h('small',{},account.asOf?tr('Confirmed through')+' '+account.asOf:tr('Confirm an account balance to start')))))):null);
  host.prepend(lead,instruments);
}
function fundingSources(model) {
  const base=model.base?[{id:model.base.id,description:tr('Confirmed balance')+' · '+model.base.data.as_of,cents:model.baseline}]:[];
  const rows=[...base,...model.applied];
  const sources=rows.filter(row=>row.cents>0);
  const total=sources.reduce((sum,row)=>sum+row.cents,0);
  const isComplete=model.available!==null&&Number.isSafeInteger(total);
  const proportion=row=>isComplete&&row.cents>0?row.cents/total*100:null;
  const chart=isComplete&&sources.length?h('div',{class:'ng-source-composition','aria-hidden':'true'},
    ...sources.map((row,index)=>h('span',{style:'width:'+proportion(row)+'%',class:'ng-source-segment ng-source-'+index%4})))
    :h('p',{class:'ng-caption'},tr(isComplete?'No positive funding recorded.':'Reconcile the balance and missing amounts to see funding proportions.'));
  const output=h('output',{id:'ng-funding-source-readout',class:'ng-chart-readout',role:'status'},tr('Choose an entry to inspect its amount.'));
  const choices=rows.map(row=>{
    const index=sources.indexOf(row),share=proportion(row);
    const details=[row.description,amount(row.cents),share===null?null:share.toFixed(1)+'%'].filter(Boolean).join(' · ');
    const control=h('button',{type:'button',class:'ng-button'},
      index>=0&&isComplete?h('span',{class:'ng-source-dot ng-source-'+index%4,'aria-hidden':'true'}):null,
      h('span',{},row.description+' · '+amount(row.cents)));
    return {key:row.id??row.description,label:details,control,segment:isComplete&&index>=0?chart.children[index]:null};
  });
  chartControls('funding',output,choices);
  const table=rows.length?h('details',{class:'ng-chart-data'},h('summary',{},tr('Funding source data')),
    h('table',{class:'ng-table'},h('thead',{},h('tr',{},...['Source','Amount','Share of inflows'].map(label=>h('th',{scope:'col'},tr(label))))),
      h('tbody',{},...rows.map(row=>h('tr',{},h('th',{scope:'row'},row.description),h('td',{},amount(row.cents)),
        h('td',{},proportion(row)===null?'—':proportion(row).toFixed(1)+'%')))))):null;
  return h('section',{class:'ng-surface ng-funding-instrument'},h('h2',{},tr('Funding sources')),
    chart,h('p',{class:'ng-caption'},tr('The chart shows positive funding before outflows. Loans remain liabilities.')),
    choices.length?h('div',{class:'ng-source-legend',role:'group','aria-label':tr('Funding sources')},...choices.map(choice=>choice.control)):null,
    choices.length?output:null,table);
}
function reminderCentre({preparation=false}={}) {
  const current=today();
  const horizon=new Date(Date.parse(current+'T00:00:00Z')+14*86400000).toISOString().slice(0,10);
  const reminders=ledger.records.flatMap(row=>{
    const data=row.data;
    if(preparation&&(data.trip_id||!['task','course','grant'].includes(row.entity)))return [];
    if(row.entity==='task'&&!data.done&&data.due_date&&data.due_date<=horizon)return [{row,date:data.due_date,label:'Task due'}];
    if(row.entity==='course'&&[data.home_approval,data.host_approval].includes('PENDING')&&data.due_date&&data.due_date<=horizon)
      return [{row,date:data.due_date,label:'Course approval'}];
    if(row.entity==='grant') {
      if(data.status==='已批核等待發放'&&data.expected_date&&data.expected_date<=horizon)return [{row,date:data.expected_date,label:'Expected grant disbursement'}];
      if(data.status==='可申請'&&data.due_date&&data.due_date<=horizon)return [{row,date:data.due_date,label:'Grant application deadline'}];
    }
    if(['trip_budget_item','budget_item'].includes(row.entity)&&data.trip_id&&activeBudget(ledger,row)&&data.due_date&&data.due_date<=horizon&&
      renderedModel.obligations.find(item=>item.id===row.id)?.cents!==0)return [{row,date:data.due_date,label:'Journey payment due'}];
    return [];
  });
  const start=new Date(Date.parse(current+'T00:00:00Z')-30*86400000).toISOString().slice(0,10);
  if(!preparation)for(const occurrence of billOccurrences(ledger,start,44).filter(row=>!row.paid&&row.data.active!==false))
    reminders.push({occurrence,date:occurrence.date,label:'Unpaid fixed bill'});
  reminders.sort((a,b)=>a.date.localeCompare(b.date));
  return h('section',{class:'ng-surface'},h('h2',{},'Reminders'),
    h('p',{class:'ng-caption'},tr('Due and upcoming through')+' '+compactDate(horizon)),
    reminders.length?h('ol',{class:'ng-timeline'},...reminders.map(({row,occurrence,date,label})=>h('li',{},
      h('time',{datetime:date},compactDate(date)+(date<current?' · '+tr('Overdue'):'')),
      button(row?.data.description??occurrence.data.description,()=>row?edit(row.entity,row):
        edit('bill_payment',null,{description:occurrence.data.description,amount:occurrence.data.amount,
          currency:occurrence.data.currency,rule_id:occurrence.id,period_date:date})),h('small',{},tr(label))))):
      h('p',{class:'ng-empty'},tr('No pending reminders in this period.')));
}
const arrivalTasks=['Confirm accommodation access and contact','Review saved arrival and registration instructions',
  'Check the next university appointment','Keep emergency and insurance contacts accessible'];
async function addChecklist(group,descriptions) {
  const next=clone(ledger);
  const missing=descriptions.filter(description=>!next.records.some(row=>row.entity==='task'&&row.data.group===group&&row.data.description===description));
  if(!missing.length){say(tr('These checklist items already exist.'));return;}
  for(const description of missing)next.records.push({id:crypto.randomUUID(),revision:1,entity:'task',
    data:{description,group,done:false,due_date:null,note:'Planning prompt. Review dates and requirements using your own official source.'}});
  await save(next,'Add '+group+' checklist');
  say(missing.length+' '+tr('items added. Add verified dates where needed.'));
}
function arrivalPanel() {
  const saved=ledger.settings.arrival_time;
  const deviceZone=Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zones=new Set([deviceZone,'Europe/Vienna',...(Intl.supportedValuesOf?.('timeZone')??[])]);
  const zone=zones.has(saved?.zone)?saved.zone:saved&&!saved.zone?'Europe/Vienna':deviceZone;
  const zoneInput=h('select',{},...[...zones].sort().map(name=>h('option',{value:name,selected:name===zone},name)));
  const start=Number.isFinite(saved?.instant)?saved.instant:null;
  const time=h('input',{type:'datetime-local',required:true,value:saved?.local??''});
  const repeated=h('select',{'aria-label':tr('Occurrence of local arrival time'),hidden:true},
    h('option',{value:''},tr('Choose an occurrence')),h('option',{value:'0'},tr('First occurrence')),h('option',{value:'1'},tr('Second occurrence')));
  const error=h('p',{class:'ng-inline-error',role:'alert'});
  const resetTime=()=>{repeated.hidden=true;repeated.value='';error.textContent='';};
  time.oninput=resetTime;
  zoneInput.onchange=resetTime;
  const form=h('form',{class:'ng-arrival-form',onsubmit:event=>{
    event.preventDefault();
    const [date,localTime]=time.value.split('T');
    const candidates=possibleLessonTimes(date,localTime,zoneInput.value);
    if(!candidates.length){error.textContent=tr('This arrival time does not exist in the selected time zone. Choose a different local time.');return;}
    if(candidates.length>1&&repeated.value===''){
      repeated.hidden=false;repeated.focus();error.textContent=tr('This local time occurs twice. Choose the verified occurrence.');return;
    }
    run(async()=>{
      const next=clone(ledger);
      next.settings.arrival_time={local:time.value,instant:candidates[Number(repeated.value)],zone:zoneInput.value};
      await save(next,'Set arrival time');
    });
  }},h('label',{class:'ng-field'},h('span',{},tr('Local arrival time')),time),
    h('label',{class:'ng-field'},h('span',{},tr('Arrival time zone')),zoneInput),repeated,
    h('button',{type:'submit',class:'ng-button'},tr('Save arrival time')),error);
  const now=Date.now(),end=start===null?null:start+72*3600000;
  const format=value=>new Intl.DateTimeFormat(ledger.settings.language??'en',{timeZone:zone,dateStyle:'medium',timeStyle:'short'}).format(value);
  const windowStatus=start===null?'Set your arrival time to see the 72-hour window.':
    now<start?'Before arrival':now<end?'Arrival window in progress':'Arrival window ended';
  const tasks=ledger.records.filter(row=>row.entity==='task'&&row.data.group==='ARRIVAL');
  return h('section',{class:'ng-surface ng-arrival','aria-labelledby':'ng-arrival-title'},
    h('h2',{id:'ng-arrival-title'},tr('First 72 hours')),
    h('p',{class:'ng-caption',role:'status'},tr(windowStatus)),
    start===null?null:h('p',{class:'ng-arrival-window'},h('time',{datetime:new Date(start).toISOString()},format(start)),
      ' – ',h('time',{datetime:new Date(end).toISOString()},format(end)),' · ',zone),
    form,
    ...tasks.map(row=>h('div',{class:'ng-arrival-task','data-arrival-task':row.id},
      h('label',{class:'ng-check'},h('input',{type:'checkbox',checked:row.data.done,onchange:event=>run(async()=>{
        const next=clone(ledger),task=next.records.find(item=>item.id===row.id);
        task.data.done=event.target.checked;task.revision++;await save(next,'Update arrival checklist');
        content.querySelector('[data-arrival-task="'+CSS.escape(row.id)+'"] input')?.focus({preventScroll:true});
      })}),h('span',{},row.data.description)),
      row.data.due_date?h('time',{datetime:row.data.due_date},row.data.due_date):null,
      button(tr('Edit task'),()=>edit('task',row)))),
    arrivalTasks.some(description=>!tasks.some(row=>row.data.description===description))?
      button(tr('Add arrival checklist'),()=>run(()=>addChecklist('ARRIVAL',arrivalTasks)),tasks.length?'':'primary'):null);
}
function checklistTemplates(host=content) {
  const templates={
    VISA:['Save the current official Visa D instructions','Review documents against your saved official checklist','Record your application and collection dates'],
    UNIVERSITY:['Record host-university deadlines','Keep university contact details available offline','Review your registration confirmation'],
    HOUSING:['Compare lease dates, monthly cost and refundable deposit','Save the accommodation quote and source','Record the reservation status'],
    GRANT:['Save the grant application source and due date','Record the current approval stage','Review the expected disbursement date'],
    INSURANCE:['Save the policy or cover confirmation','Keep insurer contact details offline','Review outstanding insurance / ÖGK steps against the official source'],
    ARRIVAL:arrivalTasks,
    RETURN:['Record the checkout / handover date','Review deposit-refund instructions and contact','Record refunds only when actually received','Export a complete backup before handoff'],
    PACKING:['Review required documents for this trip','Check chargers and personal essentials','Review the items you need for the trip conditions'],
  };
  const select=h('select',{'aria-label':tr('Checklist template')},...Object.keys(templates).map(key=>h('option',{value:key},tr(optionLabels[key]??key))));
  host.prepend(h('section',{class:'ng-surface'},h('h2',{},tr('Prepare your exchange')),
    h('p',{class:'ng-caption'},'Start with a planning checklist, then add your verified dates and official sources.'),
    h('div',{class:'ng-actions'},select,button(tr('Add checklist'),()=>run(()=>addChecklist(select.value,templates[select.value])))),
    h('div',{class:'ng-administration-links'},
      h('h3',{},tr('University / ÖH fee')),
      button(tr('Plan university / ÖH fee'),()=>edit('budget_item',null,
        {description:'University / ÖH fee',subcategory:'University fees',priority:'MEDIUM',due_date:null})),
      button(tr('Track university / ÖH deadline'),()=>edit('task',null,
        {description:'University / ÖH fee',group:'UNIVERSITY',due_date:null})))));
}
function expenditureMetrics(scope,summary,labels,{paidReference=false,outstandingReference=false}={}) {
  const references={total:paidReference||outstandingReference,paid:paidReference,outstanding:outstandingReference};
  const values=h('dl',{class:'ng-expenditure-metrics'},...labels.map(([key,label])=>{
    const value=summary[key];
    const figure=cents=>cents===null?tr('Unavailable'):
      h('span',{class:'ng-expenditure-amount'},
        references[key]?h('span',{class:'ng-expenditure-estimate'},'≈'):null,moneyText(cents,'HKD'));
    const draw=(node,cents)=>node.replaceChildren(figure(cents));
    return h('div',{},h('dt',{},tr(label)),financialFigure(
      h('dd',{'data-expenditure-value':key,'data-cents':value},figure(value)),
      scope+':'+key,value,draw));
  }));
  const share=summary.total>0&&summary.paid>=0&&summary.outstanding>=0?summary.paid/summary.total:null;
  return h('div',{class:'ng-expenditure'},values,share===null?null:h('div',{class:'ng-expenditure-track','aria-hidden':'true'},
    h('span',{style:'inline-size:'+(share*100)+'%'})),summary.paid<0?h('p',{class:'ng-caption'},tr('Net refunds exceed payments.')):null);
}

function budgetWorkspace(trip=null,host=content) {
  const key=trip?.id??null;
  const position=planPosition(renderedModel,key);
  const records=renderedModel.budgetRows.filter(row=>budgetScope(row)===key);
  const duplicateGroups=potentialBudgetDuplicates(records);
  const original=sumKnown(position.obligations.map(item=>item.original));
  const spending=trip?tripSpending(ledger,position.obligations,new Set([trip.id])):null;
  const actual=spending?spending.paid:sumKnown(position.obligations.map(item=>item.paid));
  const metrics=expenditureSummary(actual,position.total);
  const during=Boolean(ledger.settings.departure_date&&today()>=ledger.settings.departure_date);
  const entity=trip?'trip_budget_item':'budget_item';
  const defaults={priority:'MEDIUM',currency:trip?.data.currency??'HKD',
    ...(trip?{trip_id:trip.id,scenario:trip.data.scenario??'Base'}:{scenario:ledger.settings.scenario})};
  const remainingLabel=trip?'Trips still to pay':'Budget still to pay';
  const metricLabels=[['total',trip?'Estimated total trip cost':'Estimated total cost'],['paid','Paid so far'],['outstanding',remainingLabel]];
  const labels=metricLabels.map(([key,label])=>[label,metrics[key]]);
  if(trip)labels.push(['Original budget',original],['Savings / overspend',difference(original,metrics.total)]);
  const dependencies=[
    [remainingLabel,position.obligations,'cents'],
  ];
  const paymentReview=actual===null;
  const paymentIds=new Set(position.obligations.flatMap(item=>[...item.paymentIds,...item.refundIds]));
  const referencePayments=spending?.reference??ledger.records.some(row=>row.data.currency!=='HKD'&&row.data.settlement_hkd==null&&paymentIds.has(row.id));
  const referenceOutstanding=position.obligations.some(item=>item.currency!=='HKD'&&item.cents>0);
  const add=category=>edit(entity,null,{...defaults,category});
  const miscellaneous=trip?[]:records.filter(row=>row.data.category!=='OTHERS'&&row.data.category!=='HOUSING'&&
    row.data.kind!=='SECURITY_DEPOSIT'&&miscellaneousSubcategories.has(row.data.subcategory?.trim().toLowerCase()));
  const commands=h('div',{class:'ng-actions ng-budget-command'},actionButton('Add budget item','budget',()=>add(trip?undefined:filterCategory||undefined),{kind:'primary',display:'Add item'}),
      aiImportAction(trip?'trips':'budget',{tripId:trip?.id,display:'AI Import'}),
      commandMenu(tr('More budget actions'),h('div',{},
        actionButton('Print budget','Printer',()=>window.print(),{display:'Print'}),
        miscellaneous.length?actionButton('Review miscellaneous costs','ListFilter',()=>classifyBudget(miscellaneous,true)):null)));
  if(!trip)headerActions().append(commands);
  const summary=h('section',{class:'ng-final-budget-summary','data-budget-scope':key??'vienna','data-budget-phase':during?'actual':'planned'},
    expenditureMetrics('budget:'+key,metrics,metricLabels,{paidReference:referencePayments,outstandingReference:referenceOutstanding}),
    trip?commands:null,
    budgetDependencies(dependencies,{historical:paymentReview}));
  const chapters=h('div',{class:'ng-budget-chapters',id:'ng-records'});
  const inspector=h('section',{class:'ng-record-inspector','aria-label':tr('Budget item details')});
  const shell=h('div',{class:'ng-master-detail ng-budget-split'},chapters,inspector);
  let contextCategory=CATEGORIES.find(category=>category.id===(!trip&&filterCategory))??
    CATEGORIES.find(category=>records.some(row=>row.data.category===category.id))??CATEGORIES[0];
  function categoryOverview(){
    const entries=records.filter(row=>row.data.category===contextCategory.id);
    const obligations=position.obligations.filter(item=>item.category===contextCategory.id);
    const subtotal=budgetBreakdown(obligations,'cents');
    return h('div',{class:'ng-detail-placeholder ng-context-overview'},
      h('p',{class:'ng-context-label'},tr('Budget category')),
      h('h2',{},tr(contextCategory.name)),
      h('dl',{},h('div',{},h('dt',{},tr('Items')),h('dd',{},String(entries.length))),
        h('div',{},h('dt',{},tr(subtotal.incomplete?'Known subtotal':'Still to pay')),
          h('dd',{},moneyText(obligations.length?subtotal.subtotal:0,'HKD')))),
      subtotal.unconverted.length?h('p',{class:'ng-caption'},tr('Some items need a reference rate.')):null,
      h('p',{class:'ng-caption'},tr(entries.length?'Open an item from the list to see payments and notes.':'There are no items in this category.')),
      actionButton('Add item to category','Plus',()=>add(contextCategory.id),{display:'Add item'}));
  }
  const storedSelection=budgetSelection.get(key);
  const selectedId=!trip&&filterCategory&&!records.some(row=>row.id===storedSelection&&row.data.category===filterCategory)?null:storedSelection;
  function drawBudgetDetail(id,{focus=false,keyboard=false,returnFocus=false}={}) {
    const row=records.find(item=>item.id===id);
    if(row)budgetSelection.set(key,row.id);else budgetSelection.delete(key);
    shell.toggleAttribute('data-selected',Boolean(row));
    for(const choice of chapters.querySelectorAll('[data-budget-choice]'))
      choice.querySelector('.folio-budget-open')?.setAttribute('aria-pressed',String(choice.dataset.budgetChoice===row?.id));
    if(row)contextCategory=CATEGORIES.find(category=>category.id===row.data.category)??contextCategory;
    const back=row?actionButton('Back to budget items','ChevronLeft',()=>drawBudgetDetail(null,{returnFocus:row.id})):null;
    back?.classList.add('ng-record-back');
    inspector.replaceChildren(row?h('div',{class:'ng-detail-inner'},back,recordRow(row,true,{detail:true})):categoryOverview());
    if(focus&&isSplit(shell)){
      inspector.scrollTop=0;
      replaceMotion(inspector);
      if(keyboard)inspector.querySelector('h2')?.focus({preventScroll:true});
    }
    if(focus&&!isSplit(shell)) {
      inspector.querySelector('h2')?.focus({preventScroll:true});
      window.scrollTo({top:0,behavior:'instant'});
      resetChrome?.();
    }
    if(returnFocus)chapters.querySelector('[data-budget-choice="'+CSS.escape(returnFocus)+'"] .folio-budget-open')?.focus();
  }
  inspector.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!event.defaultPrevented&&shell.hasAttribute('data-selected')&&!document.querySelector(':popover-open')){
      event.preventDefault();drawBudgetDetail(null,{returnFocus:budgetSelection.get(key)});
    }
  });
  const choice=row=>recordRow(row,true,{select:(item,event)=>drawBudgetDetail(item.id,{focus:true,keyboard:event.detail===0}),selected:row.id===selectedId});
  if(!budgetDisclosures.has(key))budgetDisclosures.set(key,new Set([filterCategory||CATEGORIES[0].id]));
  const expanded=budgetDisclosures.get(key);
  if(!trip&&filterCategory)expanded.add(filterCategory);
  for(const category of CATEGORIES) {
    const rows=records.filter(row=>row.data.category===category.id);
    const obligations=position.obligations.filter(item=>item.category===category.id);
    const subtotal=budgetBreakdown(obligations,'cents');
    const section=h('details',{class:'ng-final-category','data-budget-category':category.id,open:expanded.has(category.id),
      ontoggle:event=>{
        if(!event.target.isConnected)return;
        if(event.target.open)expanded.add(category.id);else expanded.delete(category.id);
      }},
      h('summary',{},h('span',{class:'ng-ledger-category-name'},h('b',{},category.label),tr(category.name)),
        h('span',{class:'ng-ledger-category-total'},h('small',{},tr('Still to pay')),
          subtotal.incomplete?h('small',{},tr('Known subtotal')):null,
          h('strong',{},ledgerMoney(subtotal.subtotal,'HKD',obligations.some(item=>item.currency!=='HKD'&&item.cents>0))),
          ...subtotal.unconverted.map(([code,value])=>h('small',{},ledgerMoney(value,code),' · '+tr('Rate needed'))),
          subtotal.needsReview?h('small',{},tr('Needs review')):null),icon('ChevronDown')),
      ...rows.map(choice),
      rows.length?null:h('p',{class:'ng-caption'},tr('No items in this category.')));
    section.querySelector('summary').addEventListener('click',()=>{
      contextCategory=category;
      if(!shell.hasAttribute('data-selected'))inspector.replaceChildren(categoryOverview());
    });
    chapters.append(section);
  }
  const unassigned=records.filter(row=>!CATEGORIES.some(category=>category.id===row.data.category));
  if(unassigned.length) {
    const ids=new Set(unassigned.map(row=>row.id));
    const subtotal=sumKnown(position.obligations.filter(item=>ids.has(item.id)).map(item=>item.cents));
    chapters.append(h('details',{class:'ng-secondary'},h('summary',{},h('span',{},tr('Items needing a category')),
        h('small',{class:'ng-section-value'},String(unassigned.length)),icon('ChevronDown')),
      h('p',{class:'ng-caption'},tr('Included in the plan total, outside the category allocation.')+' ',moneyText(subtotal)),
      actionButton('Classify items','ListFilter',()=>classifyBudget(unassigned)),
      ...unassigned.map(choice)));
  }
  const overview=h('div',{class:'ng-budget-overview'},summary);
  if(duplicateGroups.length)overview.append(sectionDisclosure('budget-name-review-'+(key??'vienna'),
    'Review similarly named items',host=>host.append(h('p',{class:'ng-caption'},tr('Compare amounts and dates before deciding whether both items belong in the plan.')),
      ...duplicateGroups.map(group=>h('ul',{},...group.map(row=>h('li',{},
        actionButton(row.data.description,'Pencil',()=>edit(row.entity,row),{
          display:row.data.description+' · '+recordAmount(row)+
            (row.data.due_date?' · '+compactDate(row.data.due_date):''),
        })))))), 'ListFilter',String(duplicateGroups.length)));
  host.append(overview,shell,budgetPrint(trip,records,position,labels,dependencies,paymentReview));
  drawBudgetDetail(selectedId);
}
function budgetPrint(trip,records,position,labels,dependencies,paymentReview) {
  const obligations=new Map(position.obligations.map(item=>[item.id,item]));
  const categories=[...CATEGORIES,{id:null,name:'Items needing a category'}];
  const knownCategories=new Set(CATEGORIES.map(category=>category.id));
  return h('section',{class:'ng-budget-print'},
    h('header',{},h('p',{},'Workie · '+today()),h('h1',{},trip?.data.description??tr('Exchange budget'))),
    h('dl',{class:'ng-print-totals'},...labels.map(([label,value])=>h('div',{},h('dt',{},tr(label)),
      h('dd',{},value===null?tr('Unavailable'):amount(value,'HKD'))))),
    budgetDependencies(dependencies,{print:true,historical:paymentReview}),
    ...categories.map(category=>{
      const rows=records.filter(row=>category.id===null?!knownCategories.has(row.data.category):row.data.category===category.id);
      if(!rows.length)return null;
      return h('section',{},h('h2',{},tr(category.name)),
        ...rows.map(row=>{
          const item=obligations.get(row.id), data=row.data, base=cents(data.amount);
          const payment=item.complete?'Complete':item.unlinkedPaid||item.paidNative===null?'Payment needs review':
            item.paidNative<=0?'Unpaid':item.remaining===0?'Paid':'Partly paid';
          return h('article',{},h('div',{},h('strong',{},data.description),
            h('p',{},[data.subcategory,data.kind==='SECURITY_DEPOSIT'?tr('Refundable security deposit'):null,data.due_date].filter(Boolean).join(' · '))),
            h('div',{},h('strong',{},base===null?tr('Unavailable'):amount(base,data.currency)),
              h('p',{},tr(payment)),item.required!==null&&item.required!==base?
                h('p',{},tr('Planned expenditure')+' · '+amount(item.required,data.currency)):null));
        }));
    }));
}
const miscellaneousSubcategories=new Set(['health insurance','travel insurance','visa d','visa d fees','sim card',
  'mobile data','general administration','醫療保險','旅遊保險','電話卡','流動數據']);
function classifyBudget(rows,suggestOthers=false) {
  const revision=ledger.revision;
  transferDialog(tr('Classify items'),(modal,close)=>{
    const fields=new Map();
    const status=h('p',{role:'alert',class:'ng-entry-error'});
    const controls=rows.map(row=>{
      const select=h('select',{},h('option',{value:''},tr('Leave unchanged')),
        ...CATEGORIES.map(category=>h('option',{value:category.id},category.label+' '+tr(category.name))));
      fields.set(row.id,select);
      return h('label',{class:'ng-field'},h('span',{},row.data.description),select,
        suggestOthers?h('small',{class:'ng-caption'},tr('Suggested category: Others')+' · '+row.data.subcategory):null);
    });
    const submit=h('button',{type:'submit',class:'ng-button primary',disabled:true},tr('Save categories'));
    const panel=h('form',{class:'ng-entry-form',onchange:update,onsubmit:async event=>{
      event.preventDefault();
      if(submit.disabled)return;
      submit.disabled=true;status.textContent='';
      try {
        if(revision!==ledger.revision)throw Error('Records changed. Open classification again.');
        const operations=rows.flatMap(row=>{
          const category=fields.get(row.id).value;
          if(!category)return [];
          return [{op:'UPDATE',entity:row.entity,record_id:row.id,expected_revision:row.revision,changes:{category}}];
        });
        if(!operations.length)return;
        const {next}=await prepareOperations(ledger,operations);
        await save(next,'Classify reviewed budget items',revision);
        await close();showUndo(revision,'Categories saved.');
      } catch(error){status.textContent=tr(error.message);}
      finally {update();}
    }},h('p',{class:'ng-caption'},tr('Changing categories changes their funding order. The saved amounts stay the same.')),
      ...controls,status,submit);
    function update(){submit.disabled=![...fields.values()].some(control=>control.value);}
    modal.append(panel);
  });
}
const isSplit=shell=>getComputedStyle(shell).getPropertyValue('--split').trim()==='yes';
function tripDateText(trip) {
  const dates=[...new Set([trip.data.start_date,trip.data.end_date].filter(Boolean))];
  return dates.map((date,index)=>compactDate(date,{day:'numeric',month:'short',
    year:!index&&dates.length===2&&dates[0].slice(0,4)===dates[1].slice(0,4)?undefined:'numeric'})).join(' – ')||tr('Dates to be confirmed');
}
const tripSceneIcons={route:'Route',rail:'TrainFront',city:'Landmark',mountain:'Mountain',water:'Waves'};
function tripStatus(trip,started){
  if(trip.data.status==='CANCELLED')return 'Cancelled';
  if(started)return 'Started';
  return trip.data.status==='CONFIRMED'?'Reserved':'Planned';
}
function tripStatusLine(trip,started){
  const status=tripStatus(trip,started);
  return h('span',{class:'ng-trip-status','data-trip-status':status},
    h('span',{},tr(status)),
    started&&status==='Started'?h('time',{datetime:started.date},compactDate(started.date)):null,
    h('small',{},tr(trip.data.status==='CANCELLED'?'Excluded from funding plan':'In funding plan')));
}
function tripDetail(trip,selectTrip) {
  const data=trip.data;
  const title=data.destination?.trim()||data.description;
  const started=journeyTimeline(ledger.settings).find(row=>row.id==='J06:'+trip.id);
  const position=planPosition(renderedModel,trip.id);
  const cancelled=data.status==='CANCELLED';
  const headlineCost=cancelled?tripSpending(ledger,position.obligations,new Set([trip.id])).paid:position.total;
  const tasks=ledger.records.filter(row=>row.entity==='task'&&row.data.trip_id===trip.id);
  const costs=h('div',{class:'ng-trip-costs'});
  const itinerary=h('section',{class:'ng-trip-reading',id:'ng-trip-itinerary'},
    h('h3',{},tr('Itinerary and trip details')),
    data.note?h('p',{class:'ng-trip-itinerary'},data.note):h('p',{class:'ng-caption'},tr('No itinerary saved.')));
  const back=actionButton('All trips','ChevronLeft',()=>selectTrip(null));
  back.classList.add('ng-record-back');
  const detail=h('div',{class:'ng-detail-inner'},
    back,
    h('header',{class:'ng-trip-detail-heading'},h('p',{class:'ng-caption'},tripDateText(trip)),
      h('h2',{class:'ng-detail-title',tabindex:'-1'},title),
      title!==data.description?h('p',{},data.description):null,
      h('div',{class:'ng-trip-detail-facts'},tripStatusLine(trip,started),
        h('span',{class:'ng-trip-detail-cost'},h('small',{},tr(cancelled?'Historical net spending':'Still to pay')),moneyText(headlineCost)))),
    h('div',{class:'ng-trip-tools'},
      started?null:tripOpeningAction(trip),actionButton('Edit trip','Pencil',()=>edit('trip',trip)),
      commandMenu(tr('Trip actions'),h('div',{},
        actionButton('Delete trip','Trash2',()=>remove(trip),{kind:'danger'})))),
    segments('ng-trip-mode','Trip detail sections',[['itinerary','Itinerary'],['costs','Costs']],tripTab,key=>{
      tripTab=key;itinerary.hidden=key!=='itinerary';costs.hidden=key!=='costs';
    }),
    itinerary,costs);
  itinerary.hidden=tripTab!=='itinerary';
  costs.hidden=tripTab!=='costs';
  const dated=renderedModel.budgetRows.filter(row=>budgetScope(row)===trip.id&&row.data.due_date&&
    renderedModel.obligations.find(item=>item.id===row.id)?.cents!==0);
  itinerary.append(h('details',{class:'ng-secondary'},h('summary',{},tr('Packing and payment reminders')),
    ...tasks.map(row=>recordRow(row)),
    ...dated.map(row=>h('p',{},compactDate(row.data.due_date)+' · '+row.data.description)),
    button(tr('Add packing item'),()=>edit('task',null,{trip_id:trip.id,group:'PACKING'}))));
  budgetWorkspace(trip,costs);
  const independent=ledger.records.filter(row=>row.entity==='expense'&&row.data.trip_id===trip.id&&
    !row.data.budget_item_id&&!row.data.voided&&!isSnapshotSettlement(row));
  if(independent.length)costs.append(h('details',{class:'ng-secondary'},
    h('summary',{},tr('Other recorded trip expenses'),h('small',{},String(independent.length)),icon('ChevronDown')),
    ...independent.map(row=>recordRow(row))));
  return detail;
}
function tripWorkspace() {
  const trips=ledger.records.filter(row=>row.entity==='trip').sort((a,b)=>
    (a.data.start_date??'9999').localeCompare(b.data.start_date??'9999')||a.data.description.localeCompare(b.data.description));
  const capacity=travelFunding(renderedModel,trips);
  const vienna=planPosition(renderedModel);
  const eligible=new Set(trips.filter(row=>row.data.status!=='CANCELLED').map(row=>row.id));
  const spending=tripSpending(ledger,capacity.tripObligations,eligible);
  const metricLabels=[['total','Estimated total trip cost'],['paid','Paid so far'],['outstanding','Trips still to pay']];
  const drawCapacity=(node,value)=>node.replaceChildren(ledgerMoney(value,'HKD'));
  const capacityLine=(label,key,components)=>{
    const value=capacity[key];
    return h('div',{},h('dt',{},tr(label)),financialFigure(h('dd',{'data-travel-metric':key,'data-cents':value,
      'data-shortfall':String(value!==null&&value<0)},ledgerMoney(value,'HKD')),'travel:'+key,value,drawCapacity),
      components?.grants!=null&&components.cash!=null?h('small',{},tr('Approved grants')+' '+amount(components.grants,'HKD')+
        ' · '+tr('Cash')+' '+amount(components.cash,'HKD')):null);
  };
  const costPanel=h('section',{class:'ng-financial-panel','aria-labelledby':'ng-trip-spending-title'},
    h('h2',{id:'ng-trip-spending-title'},tr('Trip spending')),
    expenditureMetrics('all-trips',expenditureSummary(spending.paid,capacity.tripsOutstanding),metricLabels,
      {paidReference:spending.reference,outstandingReference:capacity.tripObligations.some(item=>item.currency!=='HKD'&&item.cents>0)}),
    h('p',{class:'ng-caption'},tr('Trips in the funding plan. Cancelled trips are shown separately.')));
  const capacityPanel=h('section',{class:'ng-financial-panel','aria-labelledby':'ng-capacity-title'},
    h('h2',{id:'ng-capacity-title'},tr('Travel funding')),
    h('dl',{class:'ng-capacity-breakdown'},
      capacityLine(capacity.expected<0?'Budget funding shortfall':'Funding remaining after Budget','expected',capacity.expected>=0?capacity.afterBudget:null),
      capacityLine('Estimated total trip cost','tripsGross'),
      capacityLine('Remaining after Budget and Trips','expectedAfter',capacity.expectedAfter>=0?capacity.afterTrips:null)),
    capacity.availableForTrips===0&&capacity.tripsOutstanding>0?h('p',{class:'ng-caption'},tr('No positive funding is available for Trips.')):null,
    budgetDependencies([['Budget still to pay',vienna.obligations,'cents'],['Trips still to pay',capacity.tripObligations,'cents']],{historical:spending.paid===null}),
    renderedModel.missing?h('p',{class:'ng-caption'},tr('Approved funding needs review.'),' ',
      button(tr('Funding details'),grantDiagnostics)):null,
    renderedModel.cashIssue?h('p',{class:'ng-caption'},tr(renderedModel.cashIssue),' ',
      button(tr(renderedModel.reference?'Review funding':'Enter a Sunday balance'),()=>renderedModel.reference?navigate('Home'):onboarding('history'))):null);
  const list=h('div',{class:'ng-trip-list'});
  const startedTrips=new Map(journeyTimeline(ledger.settings).filter(row=>row.kind==='J06').map(row=>[row.tripId,row]));
  for(const row of trips) {
    const plan=planPosition(renderedModel,row.id);
    const cancelled=row.data.status==='CANCELLED';
    const value=cancelled?tripSpending(ledger,plan.obligations,new Set([row.id])).paid:plan.total;
    const name=row.data.destination?.trim()||row.data.description;
    const started=startedTrips.get(row.id);
    list.append(h('button',{type:'button',class:'ng-trip-row','data-trip-id':row.id,
      'aria-pressed':'false',onclick:event=>selectTrip(row.id,{keyboard:event.detail===0})},
      h('span',{class:'ng-trip-identity'},h('strong',{},icon(tripSceneIcons[started?.motif]??'MapPin'),name),
        h('small',{},tripDateText(row)),tripStatusLine(row,started),
        row.data.note?.trim()?h('small',{class:'ng-trip-preview-note'},row.data.note.trim().split(/\r?\n/)[0]):null),
      h('span',{'data-trip-amounts':''},h('strong',{},moneyText(value)),h('small',{},tr(cancelled?'Historical net spending':'Still to pay'))),
      icon('ChevronRight')??h('b',{'aria-hidden':'true'},'›')));
  }
  if(!trips.length)list.append(h('p',{class:'ng-empty'},tr('Add a trip to give it a separate budget.')));
  headerActions().append(h('div',{class:'ng-actions ng-budget-command'},
    actionButton('Add trip','trip',()=>edit('trip',null,{status:'PLANNED'}),{kind:'primary'}),
    aiImportAction('trips',{display:'AI Import'})));
  const master=h('section',{class:'ng-trips-portfolio'},
    h('div',{class:'ng-master-toolbar'},h('h2',{},tr('Trip plans'))),
    list);
  const inspector=h('section',{class:'ng-record-inspector','aria-label':tr('Trip details')});
  const shell=h('div',{class:'ng-master-detail ng-trip-split'},master,inspector);
  function drawTrip() {
    const trip=trips.find(row=>row.id===currentTrip);
    shell.toggleAttribute('data-selected',Boolean(trip));
    for(const choice of list.querySelectorAll('[data-trip-id]'))
      choice.setAttribute('aria-pressed',String(choice.dataset.tripId===trip?.id));
    const next=trips.find(row=>row.data.status!=='CANCELLED'&&row.data.start_date&&row.data.start_date>=today());
    inspector.replaceChildren(trip?tripDetail(trip,selectTrip):
      h('div',{class:'ng-detail-placeholder ng-context-overview'},h('p',{class:'ng-context-label'},tr('Travel planning')),
        h('h2',{},tr(next?'Next scheduled trip':'Trip plans')),
        next?h('p',{},h('strong',{},next.data.destination?.trim()||next.data.description),' · '+tripDateText(next)):null,
        h('p',{class:'ng-caption'},tr(trips.length?'Open a trip from the list to review its itinerary and costs.':'Add a trip to plan its itinerary and costs.')),
        next?actionButton('Open next scheduled trip','ChevronRight',()=>selectTrip(next.id)):
          actionButton('Plan a trip','Plus',()=>edit('trip',null,{status:'PLANNED'}))));
  }
  function selectTrip(id,{keyboard=false}={}) {
    if(currentTrip===id)return;
    const previous=currentTrip,wide=isSplit(shell);
    if(!previous&&id&&!wide)tripListScroll=window.scrollY;
    currentTrip=id;tripTab='itinerary';
    history.pushState({...history.state,workieRoute:'Trips',workieTrip:id},'');
    drawTrip();
    if(wide){
      inspector.scrollTop=0;
      replaceMotion(inspector);
      if(id&&keyboard)inspector.querySelector('h2')?.focus({preventScroll:true});
      if(!id&&previous)list.querySelector('[data-trip-id="'+CSS.escape(previous)+'"]')?.focus({preventScroll:true});
    }
    else {
      window.scrollTo({top:id?0:tripListScroll,behavior:'instant'});
      if(id)inspector.querySelector('h2')?.focus({preventScroll:true});
      else list.querySelector('[data-trip-id="'+CSS.escape(previous)+'"]')?.focus({preventScroll:true});
      resetChrome?.();
    }
  }
  inspector.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!event.defaultPrevented&&currentTrip&&!document.querySelector(':popover-open')){
      event.preventDefault();selectTrip(null);
    }
  });
  content.append(h('div',{class:'ng-trips-overview'},costPanel,capacityPanel),shell);
  drawTrip();
}
function settleBudget(row,completed_on) {
  return run(async()=>{
    const batch={protocol:'workie-transfer',version:1,batch_id:crypto.randomUUID(),
      operations:[{op:'UPDATE',entity:row.entity,record_id:row.id,expected_revision:row.revision,changes:{completed_on}}]};
    const prepared=await prepareBatch(ledger,JSON.stringify(batch));
    await save(prepared.next,completed_on?'Complete budget item':'Reopen budget item');
  });
}
function workCalendar(host=content) {
  const dayAt=(date,offset)=>new Date(Date.parse(date+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);
  const monday=date=>dayAt(date,-((new Date(date+'T00:00:00Z').getUTCDay()+6)%7));
  const anchor=workDays===7?monday(workDate):workDate;
  const dates=Array.from({length:workDays},(_,index)=>dayAt(anchor,index));
  const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:workZone,year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const localParts=instant=>{
    const parts=Object.fromEntries(formatter.formatToParts(instant).map(part=>[part.type,part.value]));
    return {date:parts.year+'-'+parts.month+'-'+parts.day,minutes:Number(parts.hour)*60+Number(parts.minute)};
  };
  const lessons=ledger.records.filter(row=>row.entity==='lesson'&&row.data.status!=='CANCELLED');
  const unscheduled=[];
  const visible=lessons.flatMap(row=>{
    try {
      const local=localParts(new Date(lessonInterval(row.data).start));
      return dates.includes(local.date)?[{row,...local}]:[];
    } catch {unscheduled.push(row);return [];}
  });
  const refresh=()=>{
    try {sessionStorage.setItem('workie_calendar_view',JSON.stringify({days:workDays,date:workDate,zone:workZone}));} catch {}
    render();
  };
  const shift=days=>{
    workDate=dayAt(workDate,days);refresh();
  };
  const date=h('input',{type:'date',value:workDate,'aria-label':tr('Calendar date'),onchange:event=>{
    workDate=event.target.value||localParts(new Date()).date;showCurrentHour=false;refresh();
  }});
  const step=(label,symbol,delta)=>{
    const control=button(symbol,()=>shift(delta));control.setAttribute('aria-label',tr(label));return control;
  };
  const nowButton=button(tr('Now'),()=>{
    workDate=localParts(new Date()).date;showCurrentHour=true;workMobileGrid=true;refresh();
    content.querySelector('.ng-calendar-now')?.scrollIntoView({block:'center',inline:'center'});
  });
  const modes=h('div',{class:'ng-calendar-modes',role:'group','aria-label':tr('Days in calendar')},...[1,3,7].map(days=>{
      const item=button(tr(days+' day'),()=>{workDays=days;refresh();});
      item.setAttribute('aria-pressed',String(workDays===days));return item;
  }));
  const calendarTools=h('details',{class:'ng-calendar-tools'},h('summary',{},tr('Calendar tools')),
    h('div',{class:'ng-actions'},date,modes,nowButton,button(tr('Export calendar (.ics)'),()=>{
      const entries=visible.map(({row})=>({id:row.id,date:row.data.date,startTime:row.data.start_time,duration:row.data.duration,timeZone:row.data.time_zone??'Asia/Hong_Kong',
          ...(row.data.start_at?{occurrenceAt:Date.parse(row.data.start_at)}:{})}));
      const exported=window.WorkieCalendar.buildCalendar(entries,{resolve:possibleLessonTimes,now:Date.now(),defaultZone:'Asia/Hong_Kong'});
      if(!exported.count){say('No lessons with verified times in this range.');return;}
      download(exported.ics,'workie-lessons-'+workDate+'.ics','text/calendar;charset=utf-8');
      say(exported.count+' lessons exported. '+exported.skipped+' uncertain times skipped.');
    }),button(tr('Generate next six weeks'),()=>run(async()=>{
      const proposed=generateSeries(ledger,workDate);
      if(!proposed.added.length){say(proposed.conflicts.length?proposed.conflicts.map(row=>row.date+' '+row.message).join(' · '):'All eligible lessons already exist.');return;}
      const message='Add '+proposed.added.length+' lessons?'+(proposed.conflicts.length?'\nConflicting dates will be skipped\n'+proposed.conflicts.map(row=>row.date+' '+row.description).join('\n'):'');
      if(window.confirm(message))await save(proposed.next,'Generate recurring lessons');
    }))));
  const workDisplay=button(tr(workMobileGrid?'Show agenda':'Show time grid'),()=>{
    workMobileGrid=!workMobileGrid;refresh();content.querySelector('.folio-work-display')?.focus();
  });
  workDisplay.classList.add('folio-work-display');
  const toolbar=h('div',{class:'folio-calendar-toolbar'},
    h('div',{class:'folio-calendar-range'},
      h('p',{class:'folio-label'},tr('Hong Kong time')),
      h('p',{class:'folio-range-title'},workDays===1?compactDate(anchor):compactDate(anchor)+' – '+compactDate(dates.at(-1)))),
    h('div',{class:'folio-calendar-controls'},step('Previous','‹',-workDays),
      button(tr('Today'),()=>{workDate=localParts(new Date()).date;refresh();}),step('Next','›',workDays),calendarTools),
    button(tr('Add lesson'),()=>edit('lesson',null,{date:workDate,time_zone:workZone}),'primary'),aiImportAction('schedule'));
  const grid=h('div',{class:'ng-calendar',style:'--days:'+workDays});
  const now=localParts(new Date());
  const offHours=(start,end)=>start<480||end>1320;
  const showFullDay=visible.some(entry=>offHours(entry.minutes,entry.minutes+entry.row.data.duration*60))||
    showCurrentHour&&dates.includes(now.date)&&offHours(now.minutes,now.minutes);
  const startMinute=showFullDay?0:480;
  const endMinute=startMinute===0?1440:1320;
  const rail=h('div',{class:'folio-hour-rail','aria-hidden':'true'});
  const hourMarkers=()=>Array.from({length:(endMinute-startMinute)/60+1},(_,index)=>{
    const minute=startMinute+index*60;
    return h('span',{class:'ng-hour','aria-hidden':'true',style:'top:'+(index*60/(endMinute-startMinute)*100)+'%'},clockTime(minute));
  });
  rail.append(...hourMarkers());
  for(const date of dates) {
    const events=h('div',{class:'ng-day-events','data-calendar-date':date});
    if(now.date===date&&now.minutes>=startMinute&&now.minutes<=endMinute)events.append(h('span',{class:'ng-calendar-now',
      style:'top:'+((now.minutes-startMinute)/(endMinute-startMinute)*100)+'%'},h('time',{datetime:clockTime(now.minutes)},clockTime(now.minutes))));
    events.append(...hourMarkers());
    for(const entry of visible.filter(entry=>entry.date===date)) {
      const row=entry.row;
      const card=h('article',{class:'ng-lesson','data-lesson-id':row.id,'data-lesson-state':row.data.status,
        style:'top:'+((entry.minutes-startMinute)/(endMinute-startMinute)*100)+'%;--folio-duration:'+(row.data.duration*60/(endMinute-startMinute)*100)+'%'},
        h('button',{type:'button',class:'ng-record-open',onclick:()=>edit('lesson',row)},
          h('span',{},h('small',{},clockTime(entry.minutes)+'–'+clockTime(entry.minutes+row.data.duration*60)),
            h('strong',{},row.data.description))),
        row.data.status==='PLANNED'?h('button',{type:'button',class:'ng-button folio-lesson-confirm',
          'aria-label':tr('Confirm lesson'),title:tr('Confirm lesson'),onclick:()=>confirmLesson(row)},'✓'):null);
      const move=button('↕',event=>{if(event.detail===0)edit('lesson',row);});
      move.title='Move lesson';
      move.classList.add('ng-drag-handle');move.setAttribute('aria-label','Move '+row.data.description+' or use Edit to change time');
      bindLessonDrag(move,card,row,grid,startMinute,endMinute);
      card.append(move);events.append(card);
    }
    let hold=null,holdOrigin=null;
    const cancel=()=>{clearTimeout(hold);hold=null;};
    events.addEventListener('pointerdown',event=>{
      if(event.target.closest('.ng-lesson'))return;
      cancel();
      holdOrigin={x:event.clientX,y:event.clientY};
      const minutes=Math.round((startMinute+(event.clientY-events.getBoundingClientRect().top)/events.getBoundingClientRect().height*(endMinute-startMinute))/15)*15;
      if(minutes>=0&&minutes<1440)hold=setTimeout(()=>edit('lesson',null,{date,start_time:clockTime(minutes),time_zone:workZone}),450);
    });
    for(const name of ['pointerup','pointercancel'])events.addEventListener(name,cancel);
    events.addEventListener('pointermove',event=>{
      if(holdOrigin && Math.hypot(event.clientX-holdOrigin.x,event.clientY-holdOrigin.y)>8)cancel();
    });
    grid.append(h('section',{class:'ng-day','data-today':String(date===now.date)},h('h3',{},
      h('span',{},compactDate(date,{weekday:'short'})),h('b',{},compactDate(date,{day:'numeric'}))),
      events,button(tr('Add lesson'),()=>edit('lesson',null,{date,time_zone:workZone}))));
  }
  const agenda=h('div',{class:'folio-agenda'});
  const dayStrip=h('nav',{class:'folio-day-strip','aria-label':tr('Days in this calendar range')});
  const activeDay=h('div',{class:'folio-agenda-day'});
  const nextDays=h('section',{class:'folio-agenda-next'});
  const selectDay=date=>{
    workDate=date;
    toolbar.querySelector('input[type="date"]').value=workDate;
    try {sessionStorage.setItem('workie_calendar_view',JSON.stringify({days:workDays,date:workDate,zone:workZone}));} catch {}
    renderDay();
  };
  const renderDay=()=>{
    const entries=visible.filter(entry=>entry.date===workDate).sort((a,b)=>a.minutes-b.minutes);
    for(const control of dayStrip.children)control.setAttribute('aria-pressed',String(control.dataset.date===workDate));
    activeDay.replaceChildren(h('div',{class:'folio-agenda-heading'},
      h('h2',{},compactDate(workDate,{weekday:'long',day:'numeric',month:'short'})),
      h('span',{class:'folio-label'},entries.length+' '+tr(entries.length===1?'lesson':'lessons'))),
      ...(entries.length?entries.map(({row,minutes})=>h('article',{class:'folio-agenda-entry','data-agenda-lesson':row.id},
        h('time',{datetime:clockTime(minutes)},clockTime(minutes)),
        h('button',{type:'button',class:'folio-agenda-open',onclick:()=>edit('lesson',row)},
          h('strong',{},row.data.description),h('small',{},clockTime(minutes+row.data.duration*60)+' · '+tr(row.data.status==='CONFIRMED'?'Confirmed':'Planned'))),
        row.data.status==='PLANNED'?h('button',{type:'button',class:'ng-button folio-agenda-confirm',
          'aria-label':tr('Confirm lesson'),onclick:()=>confirmLesson(row)},'✓'):null)):
        [h('p',{class:'folio-agenda-empty'},tr('No lessons scheduled for this day.'))]));
    const next=visible.filter(entry=>entry.date>workDate)
      .sort((a,b)=>a.date.localeCompare(b.date)||a.minutes-b.minutes).slice(0,3);
    nextDays.hidden=!next.length;
    nextDays.replaceChildren(h('h2',{},tr('Coming up')),
      ...next.map(({row,date,minutes})=>h('button',{type:'button',class:'folio-agenda-preview',
        onclick:()=>{selectDay(date);dayStrip.querySelector('[aria-pressed=true]')?.focus();}},
        h('time',{datetime:date},compactDate(date,{weekday:'short',day:'numeric'})),
        h('strong',{},row.data.description),h('span',{},clockTime(minutes)))));
  };
  for(const date of dates) {
    const day=button('',()=>selectDay(date));
    day.dataset.date=date;
    day.dataset.hasEvents=String(visible.some(entry=>entry.date===date));
    day.append(h('span',{},compactDate(date,{weekday:'short'})),h('strong',{},compactDate(date,{day:'numeric'})));
    dayStrip.append(day);
  }
  renderDay();
  agenda.append(dayStrip,activeDay,nextDays);
  host.prepend(h('section',{class:'ng-work-calendar folio-calendar','aria-label':tr('Work calendar'),'data-mobile-grid':String(workMobileGrid)},toolbar,
    h('div',{class:'folio-calendar-canvas'},rail,grid),agenda,workDisplay,
    unscheduled.length?h('section',{},h('h3',{},'Lessons needing a time'),...unscheduled.map(recordRow)):null,
    h('details',{class:'folio-work-records'},h('summary',{},tr('Recorded earnings')),
      h('p',{class:'ng-caption'},'A monthly summary replaces individual recorded lessons in that month and currency.'),
      h('table',{class:'ng-table'},h('caption',{},tr('Recorded earnings')),
      h('tbody',{},...workIncome(ledger).flatMap(month=>month.byCurrency.map(value=>
        h('tr',{},h('th',{scope:'row'},month.month),h('td',{},amount(value.total,value.currency)),
          h('td',{},value.source==='MONTHLY_SUMMARY'?'Monthly summary':'Recorded lessons')))))))));
}
function workDataTools(host=content) {
  const file=h('input',{type:'file',accept:'.json,application/json','aria-label':tr('Import Work data')});
  file.onchange=()=>run(async()=>{
    const selected=file.files[0];
    if(!selected)return;
    try {reviewBackup(await inspectWorkData(await selected.text()));}
    finally {file.value='';}
  });
  host.append(h('details',{class:'ng-surface ng-plan-tools'},h('summary',{},tr('Work data')),
    h('p',{class:'ng-caption'},tr('Move students, lessons, recurring patterns and earnings between devices. Import reviews conflicts before merging.')),
    button(tr('Export Work data'),()=>run(async()=>download(await exportWorkData(ledger),'workie-work-'+today()+'.json'))),
    h('label',{class:'ng-field'},h('span',{},tr('Import Work data')),file)));
}
function clockTime(minutes) {
  minutes=Math.round(minutes);
  return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
}
function bindLessonDrag(handle,card,row,grid,startMinute,endMinute) {
  let gesture=null;
  handle.addEventListener('pointerdown',event=>{
    event.preventDefault();event.stopPropagation();
    handle.focus({preventScroll:true});
    handle.setPointerCapture(event.pointerId);
    gesture={x:event.clientX,y:event.clientY,date:null,time:null};
    card.classList.add('ng-moving');
  });
  handle.addEventListener('pointermove',event=>{
    if(!gesture)return;
    card.style.transform='translate('+(event.clientX-gesture.x)+'px,'+(event.clientY-gesture.y)+'px)';
    const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-calendar-date]');
    for(const day of grid.querySelectorAll('.ng-day-events'))day.classList.toggle('ng-drop-target',day===target);
    if(!target){gesture.date=null;return;}
    const bounds=target.getBoundingClientRect();
    const minutes=Math.round((startMinute+(event.clientY-bounds.top)/bounds.height*(endMinute-startMinute))/15)*15;
    if(minutes<0||minutes+row.data.duration*60>1440){gesture.date=null;return;}
    gesture.date=target.dataset.calendarDate;gesture.time=clockTime(minutes);
  });
  const finish=event=>{
    if(!gesture)return;
    const drop=gesture;gesture=null;card.classList.remove('ng-moving');card.style.transform='';
    for(const day of grid.querySelectorAll('.ng-day-events'))day.classList.remove('ng-drop-target');
    if(event.type==='pointercancel'||!drop.date)return;
    run(async()=>{
      const prepared=await prepareBatch(ledger,JSON.stringify({protocol:'workie-transfer',version:1,batch_id:crypto.randomUUID(),
        operations:lessonOperations(ledger,row,{...row.data,date:drop.date,start_time:drop.time,start_at:null,time_zone:workZone})}));
      const earlier=ledger.revision;
      await save(prepared.next,'Move lesson with conflict check');
      showUndo(earlier,tr('Lesson moved.'));
    });
  };
  handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',finish);
}
function timerElapsed(timer) {
  return Math.max(0,timer.elapsed+(timer.running?Date.now()-timer.lastStart:0));
}
function timerPanel() {
  const current=ledger.settings.timer;
  if(current) {
    const student=ledger.records.find(row=>row.id===current.student_id);
    const text=h('output',{id:'ng-timer-clock','aria-label':'Elapsed lesson time'},timerReadout(current));
    const earnings=h('output',{id:'ng-timer-earnings','aria-label':tr('Estimated earnings')},timerEarnings(current));
    const pause=button(tr(current.running?'Pause':'Resume'),()=>run(async()=>{
      const next=clone(ledger),timer=next.settings.timer;
      if(timer.running) timer.elapsed=timerElapsed(timer);
      timer.running=!timer.running;timer.lastStart=timer.running?Date.now():null;
      await save(next,timer.running?'Resume lesson timer':'Pause lesson timer');
      content.querySelector('[data-ng-timer-toggle]')?.focus({preventScroll:true});
    }));
    pause.dataset.ngTimerToggle='';
    const finish=button(tr('Review lesson'),()=>run(async()=>{
      const elapsed=timerElapsed(current),seconds=Math.max(1,Math.floor(elapsed/1000));
      if(seconds>86400)throw Error('Review this timer manually. Split sessions longer than 24 hours before saving.');
      const next=clone(ledger);
      next.settings.timer={...current,running:false,lastStart:null,elapsed};
      await save(next,'Pause timer for lesson review');
      const start=wallTime(current.startedAt,current.time_zone);
      edit('lesson',null,{description:'Lesson · '+student.data.description,student_id:student.id,
        date:start.date,start_time:start.time,start_at:new Date(current.startedAt).toISOString(),
        time_zone:current.time_zone,duration:seconds/3600,status:'CONFIRMED',
        income:Math.round(current.rate*seconds/36)/100,currency:current.currency});
      if(editing)editing.timerId=current.id;
    }),'primary');
    return h('section',{class:'ng-surface ng-timer'},h('h2',{},student?.data.description??'Lesson timer'),
      h('div',{class:'ng-timer-instrument'},text,h('div',{},h('small',{},tr('Estimated earnings')),earnings)),
      h('p',{class:'ng-caption'},tr('Started')+' '+wallTime(current.startedAt,current.time_zone).time+' · '+
        (current.time_zone===workZone?tr('Hong Kong time'):current.time_zone)+' · '+amount(Math.round(current.rate*100),current.currency)+' / '+tr('hour')),
      current.requiresReview?h('p',{class:'ng-warning'},'Restored timer is paused. Review its elapsed duration before saving the lesson.'):null,
      h('div',{class:'ng-actions'},pause,finish,button(tr('Discard timer'),()=>run(async()=>{
        if(!window.confirm('Discard this timer? A restore point will be saved.'))return;
        const next=clone(ledger);next.settings.timer=null;await save(next,'Discard lesson timer');
      }),'danger')));
  }
  const students=ledger.records.filter(row=>row.entity==='student');
  const select=h('select',{'aria-label':tr('Timer student')},...students.map(row=>h('option',{value:row.id},row.data.description)));
  const date=h('input',{type:'date',value:today(),max:today(),required:true,'aria-label':tr('Actual lesson date')});
  const time=h('input',{type:'time',value:wallTime(Date.now()).time,required:true,'aria-label':tr('Actual start time')});
  const rate=h('output',{class:'ng-timer-rate'});
  const error=h('p',{class:'ng-entry-error',role:'alert'});
  for(const field of [date,time])field.addEventListener('input',()=>{
    error.textContent='';
    time.removeAttribute('aria-invalid');
  });
  const refresh=()=>{
    const student=students.find(row=>row.id===select.value);
    rate.textContent=typeof student?.data.rate==='number'?amount(Math.round(student.data.rate*100),student.data.currency)+' / '+tr('hour'):tr('Hourly rate required');
  };
  select.addEventListener('change',refresh);refresh();
  const start=now=>run(async()=>{
    const student=students.find(row=>row.id===select.value);
    if(!student)throw Error('Add a student before timing a lesson.');
    if(typeof student.data.rate!=='number' || !Number.isFinite(student.data.rate))throw Error('Set the student hourly rate before starting the timer.');
    error.textContent='';
    const instant=Date.now();
    let startedAt;
    try {startedAt=now?instant:manualTimerStart(date.value,time.value,instant);}
    catch(problem){error.textContent=tr(problem.message);time.setAttribute('aria-invalid','true');time.focus();return;}
    const next=clone(ledger);
    next.settings.timer={id:crypto.randomUUID(),student_id:student.id,startedAt,
      lastStart:instant,elapsed:instant-startedAt,running:true,time_zone:workZone,rate:student.data.rate,currency:student.data.currency};
    await save(next,'Start lesson timer');
    content.querySelector('[data-ng-timer-toggle]')?.focus({preventScroll:true});
  });
  const timingLabel=h('small',{},tr('Now'));
  const timing=h('details',{class:'ng-timer-start ng-week-bridge'},
    h('summary',{},h('span',{},icon('Clock3'),tr('Start time')),timingLabel),
    h('div',{class:'ng-timer-fields'},
      h('label',{class:'ng-field'},h('span',{},tr('Actual lesson date')),date),
      h('label',{class:'ng-field'},h('span',{},tr('Actual start time')),time)));
  const action=h('span',{},tr('Start now'));
  const submit=h('button',{type:'button',class:'ng-button primary ng-action-control',onclick:()=>start(!timing.open)},icon('Timer'),action);
  timing.addEventListener('toggle',()=>{
    action.textContent=tr(timing.open?'Start from entered time':'Start now');
    timingLabel.textContent=tr(timing.open?'Hong Kong time':'Now');
    if(!timing.open){error.textContent='';time.removeAttribute('aria-invalid');}
  });
  return h('section',{class:'ng-surface ng-timer-setup'},h('h2',{},tr('Lesson timer')),
    students.length?h('div',{},h('div',{class:'ng-timer-fields'},
      h('label',{class:'ng-field'},h('span',{},tr('Student')),select),rate),timing,error,submit):
      h('p',{class:'ng-caption'},tr('Add a student to start timing lessons.')));
}
function timerReadout(timer) {
  const seconds=Math.floor(timerElapsed(timer)/1000);
  return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(value=>String(value).padStart(2,'0')).join(':');
}
function timerEarnings(timer) {
  return amount(Math.round(timer.rate*timerElapsed(timer)/36000),timer.currency);
}
async function confirmLesson(row) {
  await run(async()=>{
    const student=ledger.records.find(record=>record.id===row.data.student_id);
    if(!student)throw Error('Choose an existing student before confirming this lesson.');
    if(row.data.income==null&&(!Number.isFinite(student.data.rate)||!Number.isFinite(row.data.duration))) {
      throw Error('Enter the stored lesson income or confirm both the hourly rate and actual duration.');
    }
    const earned=row.data.income??Math.round(student.data.rate*row.data.duration*100)/100;
    const data={...row.data,status:'CONFIRMED',income:earned,currency:row.data.income==null?student.data.currency:row.data.currency};
    const operations=lessonOperations(ledger,row,data);
    const prepared=await prepareBatch(ledger,JSON.stringify({protocol:'workie-transfer',version:1,batch_id:crypto.randomUUID(),operations}));
    linkConfirmedIncome(prepared.next,row.id);
    await save(prepared.next,'Confirm lesson and stored earnings');
  });
}
function attachDocument(existing=null,ownerId=null) {
  const input=h('input',{type:'file'});
  input.onchange=()=>run(async()=>{
    const file=input.files[0];if(!file)return;
    if(file.size>2*1024*1024) throw Error('Choose a document up to 2 MB.');
    const data=await new Promise((resolve,reject)=>{
      const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file);
    });
    const next=clone(ledger),id=existing?.id??crypto.randomUUID();
    if(existing) {
      const row=next.records.find(row=>row.id===id);
      row.data={...row.data,file_name:file.name,media_type:file.type||'application/octet-stream'};
      row.revision++;
    } else next.records.push({id,revision:1,entity:'document',data:{description:file.name,file_name:file.name,
      media_type:file.type||'application/octet-stream',owner_id:ownerId}});
    next.attachments??={};next.attachments[id]=data;
    await save(next,'Attach local document');
  });
  input.click();
}
function bills(host=content) {
  const since=new Date(Date.parse(today()+'T00:00:00Z')-30*86400000).toISOString().slice(0,10);
  const rows=billOccurrences(ledger,since,90);
  host.append(h('section',{class:'ng-surface ng-bills-panel'},
    h('h2',{},'Bills due & paid'),
    rows.length?rows.map(row=>h('div',{class:'ng-record'},
      h('span',{},row.date+' · '+row.data.description+' · '+recordAmount(row)),
      row.paid?h('strong',{},'Paid '+row.paid.data.date):
        button(tr('Record payment'),()=>edit('bill_payment',null,{description:row.data.description,
          amount:row.data.amount,currency:row.data.currency,rule_id:row.id,period_date:row.date})))) :
      h('p',{class:'ng-caption'},'Create a fixed bill rule to see upcoming payments.')));
}
function spending(host=content) {
  const months=new Map();
  const included=includedExpenseDetails(ledger);
  const records=new Map(ledger.records.map(row=>[row.id,row]));
  const outflows=ledger.records.filter(row=>['expense','bill_payment'].includes(row.entity)&&!row.data.voided&&
    !included.has(row.id)&&weeklyBalanceEffect(row,records)!=='BUDGET_ONLY');
  for(const row of outflows) {
    const month=row.data.date?.slice(0,7);
    if(!month) continue;
    const total=months.get(month)??{actual:0,flexible:0,unknown:false,direct:0,settlement:null,settlementUnknown:false};
    const value=paymentValue(ledger,row);
    const derived=isSnapshotSettlement(row);
    if(derived) {
      if(value===null)total.settlementUnknown=true;
      else total.settlement=(total.settlement??0)+value;
      months.set(month,total);continue;
    }
    total.direct++;
    if(value===null) total.unknown=true;
    else {
      total.actual+=value;
      if(row.entity==='expense' && row.data.type==='GENERAL' && row.data.fixed===false) total.flexible+=value;
    }
    months.set(month,total);
  }
  const table=h('table',{class:'ng-table'},
    h('caption',{},'Recorded monthly outflow in HKD'),
    h('thead',{},h('tr',{},h('th',{},'Month'),h('th',{},'Direct outflow'),h('th',{},'Controllable'),h('th',{},'Snapshot settlements'))),
    h('tbody',{},...[...months].sort(([a],[b])=>b.localeCompare(a)).map(([month,total])=>
      h('tr',{},h('th',{scope:'row'},month),h('td',{},amount(total.unknown||!total.direct?null:total.actual,'HKD')),
        h('td',{},amount(total.unknown||!total.direct?null:total.flexible,'HKD')),
        h('td',{},amount(total.settlementUnknown?null:total.settlement,'HKD'))))));
  host.append(h('section',{class:'ng-surface ng-monthly-outflow'},table,
    h('p',{class:'ng-caption'},'Missing months have no recorded total. Historical unclassified expenses stay outside the controllable metric.')));
  const observations=outflows.map(row=>{
    const value=paymentValue(ledger,row);
    return {id:row.id,purpose:row.data.description,date:row.data.date,amount:value===null?null:value/100,
      ...(isSnapshotSettlement(row)?{provenance:'snapshot'}:{}),
      currency:'HKD',type:row.entity==='bill_payment'?'GENERAL':row.data.type,
      fixed:row.entity==='bill_payment'?true:row.data.fixed};
  });
  const summary=window.WorkieExpense.summarize(observations,today());
  const peak=Math.max(1,summary.projectedCents??0,...summary.weeks.flatMap(row=>[Math.abs(row.actual??0),Math.abs(row.controllable??0)]));
  const selected=h('output',{class:'ng-week-readout',role:'status'});
  const chart=h('div',{class:'ng-week-chart','aria-label':'Weekly direct and controllable spending'});
  let initial=null;
  for(const row of summary.weeks) {
    const label='Week '+row.start+' · direct '+amount(row.actual,'HKD')+' · controllable '+amount(row.controllable,'HKD');
    const choose=()=>{selectedWeek=row.start;selected.textContent=label;for(const item of chart.children)item.setAttribute('aria-pressed',String(item===point));};
    const point=h('button',{type:'button',class:'ng-week-point','aria-label':label,'aria-pressed':'false',onclick:choose,onfocus:choose,
      onpointerenter:event=>{if(event.pointerType==='mouse')choose();}},
      h('span',{class:'ng-week-bars','aria-hidden':'true'},
        row.actual===null&&row.controllable===null?h('b',{},'?'):null,
        h('span',{class:'ng-week-actual','data-negative':String(row.actual<0),style:row.actual===null?'display:none':'height:'+(Math.abs(row.actual)/peak*100)+'%'}),
        h('span',{class:'ng-week-controllable',style:row.controllable===null?'display:none':'height:'+(row.controllable/peak*100)+'%'})),
      h('span',{},row.start.slice(5)));
    if(row.start===selectedWeek||(!selectedWeek&&row===summary.weeks.at(-1)))initial=choose;
    chart.append(point);
  }
  if(initial)initial();
  const weeklyTable=h('details',{class:'ng-chart-data'},h('summary',{},tr('Weekly spending data')),
    h('table',{class:'ng-table'},h('thead',{},h('tr',{},...['Week of','Direct outflow','Controllable','Snapshot settlements'].map(label=>h('th',{scope:'col'},tr(label))))),
      h('tbody',{},...summary.weeks.map(row=>h('tr',{},h('th',{scope:'row'},row.start),...[row.actual,row.controllable,row.settlement]
        .map(value=>h('td',{},amount(value,'HKD'))))))));
  host.append(h('section',{class:'ng-surface ng-spending-instrument'},h('h2',{},tr('Recent spending & forecast')),chart,selected,
    h('p',{class:'ng-chart-legend'},h('span',{},h('i',{class:'ng-legend-swatch cash','aria-hidden':'true'}),tr('Direct outflow')),
      h('span',{},h('i',{class:'ng-legend-swatch expected','aria-hidden':'true'}),tr('Controllable')),
      h('span',{},tr('? No recorded value'))),
    h('div',{class:'ng-forecast-readout'},h('strong',{},tr('Projected controllable week')),
      h('b',{},amount(summary.projectedCents,'HKD')),
      summary.projectedCents===null?null:h('span',{class:'ng-projection-track','aria-hidden':'true'},
        h('span',{style:'width:'+summary.projectedCents/peak*100+'%'})),
      h('p',{class:'ng-caption'},summary.projectedCents===null?tr('More observations are needed for a weekly projection.'):
        summary.days+' '+tr('observed days in the latest 28 days.'))),
    weeklyTable));
}
function openLegacy(destination) {
  document.body.classList.remove('ng-active');document.body.classList.add('ng-legacy-open');root.hidden=true;
  document.querySelector('#ng-return').hidden=false;
  destination?.();
}
function legacyEntries(beforeOpen=()=>{}) {
  const settings=()=>window.switchTab('settings');
  const entries=[
    ['Weekly targets and journal',()=>{window.switchTab('dashboard');document.querySelector('[data-work-journal]').click();},'#budget-journal-form'],
    ['Historical savings estimate',()=>{settings();document.querySelector('.advanced-settings').open=true;},'#dash-current-total'],
    ['Budget scenarios and archives',()=>window.switchExchangeView('budget'),'#budget-summary-content'],
    ['Backup exports and reminders',settings,'#settings-backup-group'],
    ['Opening balance and included grants',()=>{window.switchTab('dashboard');window.openPreparationEditor();},'#budget-preparation-form'],
    ['Octopus and E-wallet history',()=>window.switchExchangeView('expenses'),'#smart-expense-module'],
    ['Student location notes',()=>window.switchWorkView('students'),'#student-search'],
    ['Schedule and current-time tools',()=>window.switchWorkView('schedule'),'#week-view-options'],
  ];
  return h('ul',{},...entries.map(([label,go,selector])=>h('li',{},button(tr(label),()=>{
    beforeOpen();
    openLegacy(()=>{
      go();
      requestAnimationFrame(()=>{
        const target=document.querySelector(selector);
        if(!target)return;
        target.scrollIntoView({block:'start'});
        if(!window.budgetSheetVisible()) {
          if(!target.matches('button,input,select,textarea,a[href]'))target.tabIndex=-1;
          target.focus({preventScroll:true});
        }
      });
    });
  }))));
}
function walletHistory(host=content) {
  const snapshots=ledger.legacy?JSON.parse(ledger.legacy.raw).smartExpenses??[]:[];
  const columns=[['octSpent','Octopus spent'],['octReload','Octopus reloads'],['ewSpent','E-wallet spent'],['ewTransfer','E-wallet transfers']];
  const sampleValue=(row,key)=>row[key]===null||row[key]===undefined||row[key]===''?null:Math.round(Number(row[key])*100);
  host.append(h('section',{class:'ng-surface'},h('h2',{},'Cumulative wallet snapshots'),
    h('p',{class:'ng-caption'},'Original HKD readings. The legacy wallet workspace retains interval comparisons, monthly settlement and snapshot editing.'),
    snapshots.length?h('details',{class:'ng-wallet-snapshots'},h('summary',{},snapshots.length+' original readings'),
      ...snapshots.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))).map(row=>
        h('div',{class:'ng-wallet-reading'},h('time',{datetime:row.date},row.date),
          h('dl',{class:'ng-counts'},...columns.flatMap(([key,label])=>[h('dt',{},label),h('dd',{},amount(sampleValue(row,key),'HKD'))]))))):
      h('p',{class:'ng-caption'},'Your original source has no wallet readings.'),
    button('Open wallet workspace',()=>openLegacy(()=>{
      window.switchExchangeView?.('expenses');
      requestAnimationFrame(()=>document.querySelector('#smart-expense-module')?.scrollIntoView({block:'start'}));
    }))));
}
function inputFor(key,rule,value) {
  let control;
  if(key==='payment_methods')return h('label',{class:'ng-field'},h('span',{},tr('Planned payment methods')),h('input',{name:key,value:(value??[]).join(', '),placeholder:'Cash, Citi GW, WeWa'}));
  if(rule.type==='fx-actions')return h('label',{class:'ng-field'},h('span',{},tr('Monthly actions')),h('textarea',{name:key,value:value?JSON.stringify(value,null,2):'',rows:5}));
  if(['fx-label-amounts','fx-spending','fx-method-spending'].includes(rule.type)){
    const hidden=h('input',{type:'hidden',name:key,value:value?JSON.stringify(value):''});
    const {element,read}=fxLabelEditor({h,button,tr,value,spending:rule.type!=='fx-label-amounts'||['opening_holdings','holdings'].includes(key),itemised:rule.type==='fx-method-spending',records:ledger.records,title:fieldLabel(key,editing.entity)});
    element.addEventListener('input',()=>{
      hidden.value=JSON.stringify(read());
      form.dataset.dirty='true';
    });
    element.append(hidden);
    return element;
  }
  if(rule.type==='shares') {
    const hidden=h('input',{type:'hidden',name:key,value:JSON.stringify(value??[])});
    const entries=h('div',{class:'ng-participants'});
    function sync() {
      hidden.value=JSON.stringify([...entries.children].map(line=>({
        name:line.querySelector('[data-person]').value,
        share:Number(line.querySelector('[data-share]').value)/100,
        self:line.querySelector('[data-self]').checked,
      })));
      const share=form.elements.namedItem('share');
      if(share)share.closest('label').hidden=entries.children.length>0;
      form.dataset.dirty='true';
    }
    function add(participant={name:'',share:0,self:false}) {
      const name=h('input',{'data-person':'','aria-label':tr('Participant name'),placeholder:tr('Name'),value:participant.name});
      const share=h('input',{type:'number','data-share':'','aria-label':tr('Percentage share'),min:0,max:100,step:'any',value:participant.share*100});
      const self=h('input',{type:'checkbox','data-self':'','aria-label':tr('This participant is you')});
      self.checked=participant.self;
      const line=h('div',{class:'ng-participant'},name,share,
        h('label',{},self,' You'),button(tr('Remove'),()=>{line.remove();sync();}));
      line.oninput=sync;entries.append(line);
    }
    for(const participant of value??[])add(participant);
    return h('fieldset',{class:'ng-shares'},h('legend',{},tr('Shared cost participants')),hidden,entries,
      button(tr('Add participant'),()=>{add();sync();}),
      h('p',{class:'ng-caption'},'Set percentage shares totaling 100% and mark your own entry. Your percentage determines the exchange budget allocation.'));
  }
  const links={trip_id:['trip'],student_id:['student'],budget_item_id:['budget_item','trip_budget_item'],
    rule_id:['fixed_bill_rule'],account_id:['account'],from_account_id:['account'],to_account_id:['account'],cash_account_id:['account'],bank_account_id:['account'],
    balance_id:['balance'],series_id:['lesson_series'],owner_id:Object.keys(schema),source_id:['student','lesson'],included_in_general_id:['expense'],
    fee_expense_id:['expense'],related_id:['grant','loan','expense','cash_event','budget_item','trip_budget_item']};
  if(rule.enum || links[key]) {
    const fxAccountType=['fx_plan','fx_exchange'].includes(editing?.entity)?
      {from_account_id:['HKD'],to_account_id:['EUR'],cash_account_id:['EUR','CASH'],bank_account_id:['EUR','BANK']}[key]:null;
    const choices=rule.enum??ledger.records.filter(row=>links[key].includes(row.entity)&&row.id!==editing?.row?.id&&
      (key!=='included_in_general_id'||row.data.type==='GENERAL'&&row.data.entry_week)&&
      (!fxAccountType||row.data.currency===fxAccountType[0]&&(!fxAccountType[1]||row.data.kind===fxAccountType[1]))).map(row=>row.id);
    control=h('select',{},h('option',{value:''},tr(['payment_method','account_id'].includes(key)?'Unspecified':rule.optional?'Optional':'Choose…')),
      ...choices.map(choice=>h('option',{value:choice},rule.enum?tr(optionLabels[choice]??choice):ledger.records.find(row=>row.id===choice)?.data.description??choice)));
    control.value=value??'';
  } else if(rule.type==='boolean') {
    control=h('input',{type:'checkbox'});
    control.checked=!!value;
  } else if(key==='note' || key==='source' || key==='address') {
    control=h('textarea',{rows:3,maxlength:rule.maxLength??2000});
    control.value=value??'';
  } else {
    const type=rule.type==='date'?'date':rule.type==='time'?'time':rule.type==='month'?'month':['money','number'].includes(rule.type)?'number':'text';
    control=h('input',{type,value:value??'',step:rule.type==='money'?'0.01':'any',
      ...(type==='number'?{min:rule.minimum??0,max:rule.maximum??null,inputmode:'decimal'}:{}),
      ...(rule.maxLength?{maxlength:rule.maxLength}:{}),
      ...(rule.type==='currency'?{maxlength:3,pattern:'[A-Z]{3}'}:{})});
  }
  control.name=key;
  if(!rule.optional && !rule.nullable && rule.type!=='boolean') control.required=true;
  return h('label',{class:rule.type==='boolean'?'ng-check':'ng-field'},
    h('span',{},tr(fieldLabel(key,editing?.entity))),control);
}
function edit(entity,row=null,defaults={},options={}) {
  if(document.querySelector('dialog[open]')||inlineEditor)return;
  const quick=entity==='expense'&&!row&&defaults.quick===true;
  const paymentFor=defaults.paymentFor, weeklyIncomeWeek=defaults.weeklyIncomeWeek, quickPayment=defaults.quickPayment;
  const expenseWeek=entity==='expense'&&!row&&!defaults.budget_item_id&&!defaults.trip_id&&!defaults.rule_id?
    settlementWeek:null;
  if(!row&&(quick||paymentFor))defaults=cashEntryDefaults({date:today(),...defaults});
  const quickBalance=!row&&(quick||paymentFor)?defaults.balance_id??null:null;
  editing={entity,row,quick,quickBalance,paymentFor,weeklyIncomeWeek,expenseWeek,onClose:options.onClose,
    originalDate:row?.data.date??defaults.date,originalTime:row?.data.start_time??defaults.start_time};
  dialog.dataset.folio=String(view in folioTitles);
  dialog.dataset.v3='true';
  dialog.toggleAttribute('data-financial-editor',Boolean(paymentFor)||['budget_item','trip_budget_item','expense','cash_event','income_entry'].includes(entity));
  dialog.classList.toggle('ng-payment-surface',Boolean(paymentFor));
  dialog.classList.toggle('ng-quick-payment',Boolean(quickPayment));
  form.dataset.dirty='false';
  dialogOpener=document.activeElement;
  const close=actionButton('Close','X',closeEditor,{only:true});
  close.classList.add('v3-inspector-close','ng-action-close');
  form.replaceChildren(h('div',{class:'ng-dialog-title'},h('div',{},
    !paymentFor&&view in folioTitles?h('p',{class:'folio-label'},tr(folioSections[view])):null,
    h('h2',{id:'ng-editor-title'},tr(weeklyIncomeWeek?(row?'Edit income':'Record income'):
      paymentFor?(row?'Edit linked transaction':defaults.kind==='REFUND'?'Record refund':'Record payment'):
      quick?'Quick expense':(row?'Edit ':'Add ')+(entity==='grant'?'subsidy':names[entity])))),close));
  if(quickPayment){
    const grip=h('div',{class:'ng-sheet-grip','aria-hidden':'true'});
    form.firstElementChild.prepend(grip);sheetGrip(grip,dialog,closeEditor);
  }
  if(paymentFor)form.append(h('p',{class:'ng-payment-context'},paymentFor));
  else if(weeklyIncomeWeek)form.append(h('p',{class:'ng-caption'},tr('A blank received date uses Sunday')+' · '+
    compactDate(calendarDay(weeklyIncomeWeek,6),{day:'numeric',month:'long',year:'numeric'})));
  else if(!quick&&descriptions[entity]) form.append(h('p',{class:'ng-caption'},ledger.settings.language==='zh-Hant'?descriptions[entity]:editorDescriptions[entity]));
  if(quickBalance)form.append(h('p',{class:'ng-caption'},tr('Today’s expenses are recorded after the confirmed opening balance.')));
  if(row&&paymentFor&&renderedModel?.base?.reconciliation?.some(entry=>entry.id===row.id))
    form.append(h('p',{class:'ng-warning'},tr('This payment is included in the opening balance. After changing it, review the balance reconciliation.')));
  if(row&&['budget_item','trip_budget_item'].includes(entity)){
    const prior=ledger.records.filter(payment=>!payment.data.voided&&
      (payment.data.budget_item_id===row.id||payment.data.kind==='SECURITY_PAYMENT'&&payment.data.related_id===row.id));
    if(prior.length)form.append(h('details',{class:'ng-secondary'},h('summary',{},tr('Existing payment associations')+' · '+prior.length),
      h('p',{class:'ng-caption'},tr('This edit keeps these links. If a payment belongs to a different obligation, keep the original item and record the new estimate separately.')),
      ...prior.map(payment=>h('p',{},payment.data.description+' · '+payment.data.date+' · '+recordAmount(payment)))));
  }
  const grid=h('div',{class:'ng-form-grid'});
  const principal={
    budget_item:['description','amount','currency','category','due_date','priority','kind','refundable_amount'],
    lesson:['description','student_id','date','start_time','duration','status'],
    grant:['description','amount','currency','status','expected_date'],
    savings_deposit:['description','amount','currency','date','direction'],
  };
  if(quick)principal.expense=['amount','description','payment_method','account_id'];
  if(paymentFor)principal[entity]=['amount','currency','date','payment_instrument',...(quickPayment?[]:['payment_method','account_id'])];
  if(weeklyIncomeWeek)principal.cash_event=['amount','currency','description','date','student_id'];
  const core=paymentFor||view in folioTitles?principal[entity]:null;
  const mainFields=core?h('div',{class:'ng-form-grid folio-editor-fields'}):null;
  const fields=new Map();
  const fxHolding=entity==='balance'&&(row?.data.scope??defaults.scope)==='FX_HOLDINGS';
  const legacyFx=fxHolding?['account_id']:fxLegacyFields[entity]??[];
  const context=h('fieldset',{class:'ng-form-context ng-form-grid'},h('legend',{},tr('Details and references')));
  const contextual=new Set(['source','source_date','confidence','note','related_id','budget_item_id','trip_id','rule_id','completed_on',
    'balance_id','account_id','owner_id','after_balance','voided','settlement_hkd']);
  if(entity==='expense')for(const key of ['payee','category'])contextual.add(key);
    if(['balance','account_transfer','cash_event','trip_budget_item','bill_payment'].includes(entity)) {
    for(const key of ['account_id','related_id','trip_id','rule_id'])contextual.delete(key);
  }
  if(entity==='trip_budget_item')principal.trip_budget_item=principal.budget_item;
  if(entity==='trip')principal.trip=['description','destination','start_date','end_date','currency','status'];
  for(const [key,rule] of Object.entries(schema[entity])) {
    if(key==='weekly_balance_effect'||key===recommendationField)continue;
    const fallback={currency:'HKD',time_zone:'Asia/Hong_Kong',scenario:entity==='budget_item'?ledger.settings.scenario:'Base',
      ...(entity==='expense'?{type:'GENERAL'}:{}),
      date:today(),active:entity==='fixed_bill_rule'};
    const effective=entity==='expense'&&key==='type'&&row?expenseClassification(ledger,row):null;
    const value=weeklyIncomeWeek&&key==='date'&&row?.data.receipt_week===weeklyIncomeWeek?'':effective==='ARCHIVE'?
      row.data[key]??fallback[key]:effective??row?.data[key]??defaults[key]??fallback[key];
    if(legacyFx.includes(key))continue;
    if(fxHolding&&['scope','currency'].includes(key)){
      form.append(h('input',{type:'hidden',name:key,value}));continue;
    }
    const linkedFields=entity==='expense'?['budget_item_id','trip_id','category']:['related_id','kind'];
    const tutoringField=['student_id','lesson_date','start_time','end_time','duration'].includes(key);
    if(['entry_week','entry_created_at','retrieved','display_order'].includes(key)||row?.data.entry_week&&['date','type'].includes(key)||
      key==='settlement_hkd'&&weeklyIncomeWeek||key==='scenario'||paymentFor&&linkedFields.includes(key)||
      ['lesson','lesson_series'].includes(entity)&&['time_zone','start_at'].includes(key)||
      entity==='cash_event'&&(['work_income_id','receipt_week','included_work_ids'].includes(key)||!weeklyIncomeWeek&&tutoringField||
        weeklyIncomeWeek&&['kind','related_id','balance_id','after_balance','voided','account_id'].includes(key))) {
      form.append(h('input',{type:'hidden',name:key,value:rule.type==='references'?JSON.stringify(value??[]):value??''}));
      continue;
    }
    const field=inputFor(key,rule,value);
    if(key==='kind'&&['budget_item','trip_budget_item'].includes(entity))field.querySelector('span').textContent=tr('Refundability');
    if(key==='refundable_amount'){
      field.querySelector('span').textContent=tr('Refundable part');
      field.append(h('small',{},tr('Leave blank if the full amount is refundable.')));
    }
    if(key==='trip_id'&&['budget_item','trip_budget_item','expense'].includes(entity))
      field.append(h('small',{},tr('Associates this record with a trip. The amount stays the same.')));
    if(key==='settlement_hkd')field.append(h('small',{},tr('Use the exact HKD amount on your card or bank statement. Leave blank when unknown.')));
    if(effective==='ARCHIVE'){
      field.querySelector('select').addEventListener('change',event=>{event.target.dataset.explicitType='true';});
      field.append(h('small',{},tr('Change the classification to return this expense to weekly records.')));
    }
    if(weeklyIncomeWeek&&['date','description','amount'].includes(key)) {
      field.querySelector('span').textContent=tr(key==='date'?'Received date (optional)':key==='amount'?'Amount':'Description (optional)');
      if(key!=='amount')field.querySelector('input').required=false;
    }
    if(quick&&key==='description') {
      field.querySelector('span').textContent=tr('Description (optional)');
      field.querySelector('input').required=false;
    }
    if(key==='date'&&options.selectedWeek&&field.querySelector('input[type=date]')){
      const date=field.querySelector('input[type=date]');
      date.min=options.selectedWeek;
      date.max=observationDay(calendarDay(options.selectedWeek,6));
    }
    fields.set(key,field);
    if(!core?.includes(key))(contextual.has(key)?context:grid).append(field);
  }
  if(core) {
    if(paymentFor){
      const figure=fields.get('amount');
      const currency=fields.get('currency');
      figure.classList.add('workie-money-number');
      currency.classList.add('workie-money-currency');
      figure.querySelector('input').placeholder=tr('Enter amount');
      currency.querySelector('span').classList.add('ng-screen-reader');
      mainFields.append(h('div',{class:'workie-money-entry ng-payment-value'},figure,currency));
    }
    if(quickPayment){
      const amountInput=fields.get('amount').querySelector('input');
      const currencyInput=fields.get('currency').querySelector('input,select');
      currencyInput.addEventListener('change',()=>{if(Number(amountInput.value)===defaults.amount)amountInput.value='';});
      const dateField=fields.get('date'),date=dateField.querySelector('input');
      date.max=today();
      const method=fields.get('payment_method'),select=method.querySelector('select');
      const instrument=fields.get('payment_instrument'),name=instrument.querySelector('input');
      name.maxLength=18;name.placeholder='Citi GW, Wise, Cash';
      mainFields.append(instrument,quickDate(dateField,date));
      if(defaults.recommendations.length){
        const choices={cash:'CASH','citi gw':'CARD',revolut:'CARD',wewa:'CREDIT_CARD'};
        const words=h('span',{class:'ng-screen-reader',role:'status'});
        mainFields.append(h('div',{class:'ng-quick-payment-suggestions','aria-label':tr(recommendationTitle),role:'group'},
          ...defaults.recommendations.map(shortcut=>button(shortcut,()=>{
            const suggested=choices[shortcut.toLowerCase()];
            name.value=shortcut;
            if(suggested)select.value=suggested;
            name.dispatchEvent(new Event('input',{bubbles:true}));
            words.textContent=tr('Confirm the actual method and amount.');
            name.focus({preventScroll:true});
          },'tertiary')),words));
      }
    }else for(const key of core)if(!paymentFor||!['amount','currency'].includes(key))mainFields.append(fields.get(key));
    form.append(mainFields);
    if(grid.hasChildNodes()||context.children.length>1) {
      const details=h('details',{class:'folio-work-records'},h('summary',{},tr('More details')));
      if(grid.hasChildNodes())details.append(grid);
      if(context.children.length>1)details.append(context);
      form.append(details);
    }
  } else {
    form.append(grid);
    if(context.children.length>1)form.append(context);
  }
  if(entity==='fx_exchange'){
    const eur=form.elements.namedItem('eur_received'),hkd=form.elements.namedItem('hkd_paid'),fee=form.elements.namedItem('fee_hkd');
    const output=h('output',{class:'ng-caption','aria-live':'polite'});
    const display=new Intl.NumberFormat(ledger.settings.language==='zh-Hant'?'zh-HK':'en-HK',{maximumFractionDigits:5});
    const updateRates=()=>{
      const paid=hkd.valueAsNumber,received=eur.valueAsNumber,fees=fee.value===''?0:fee.valueAsNumber;
      output.textContent=paid>fees&&received>0?
        tr('Applied rate')+' '+display.format((paid-fees)/received)+' · '+tr('Effective rate')+' '+display.format(paid/received)+' HKD / EUR':'';
    };
    for(const control of [eur,hkd,fee])control.addEventListener('input',updateRates);
    fields.get('fee_expense_id').append(h('small',{},tr('Link a matching existing expense if the fee was recorded separately.')));
    grid.append(output);updateRates();
  }
  const refundableField=fields.get('refundable_amount');
  if(refundableField){
    const kind=form.elements.namedItem('kind');
    const updateRefundable=()=>{refundableField.hidden=kind.value!=='SECURITY_DEPOSIT';};
    kind.addEventListener('change',updateRefundable);
    updateRefundable();
  }
  if(expenseWeek) {
    const dateField=fields.get('date');
    const period=h('p',{class:'ng-caption'},weekEnding(calendarDay(expenseWeek,6)));
    const control=key=>form.elements.namedItem(key);
    const updatePeriod=()=>{
      const isWeekly=control('type').value==='GENERAL'&&
        !['budget_item_id','trip_id','rule_id'].some(key=>control(key)?.value);
      dateField.hidden=isWeekly;
      control('date').disabled=isWeekly;
      period.hidden=!isWeekly;
    };
    for(const key of ['type','budget_item_id','trip_id','rule_id'])control(key)?.addEventListener('change',updatePeriod);
    dateField.after(period);
    updatePeriod();
  }
  if(Object.hasOwn(schema[entity],'weekly_balance_effect')&&!weeklyIncomeWeek) {
    const records=new Map(ledger.records.map(record=>[record.id,record]));
    const yes=h('option',{value:'TRACKED'});
    const effect=h('select',{name:'weekly_balance_effect'},h('option',{value:'BUDGET_ONLY'},tr(paymentFor?'Budget only':'No · Budget only')),yes);
    effect.value=row?.data.weekly_balance_effect??(row?'TRACKED':'BUDGET_ONLY');
    const hint=h('small',{id:'ng-weekly-balance-effect-hint'});
    effect.setAttribute('aria-describedby',hint.id);
    const legacy=h('small',{},tr('This existing payment has counted toward weekly balance.'));
    const field=entryField(paymentFor?'Weekly balance':'Should this payment affect your weekly balance?',effect);
    field.append(hint,legacy);
    (quickPayment?form.querySelector('.folio-work-records')??form:form).append(field);
    const control=key=>form.elements.namedItem(key)?.value;
    function updateEffect() {
      const kind=control('kind'),refund=kind==='REFUND';
      const relevant=isBudgetPayment({entity,data:{kind,budget_item_id:control('budget_item_id'),related_id:control('related_id')}},records);
      field.hidden=effect.disabled=!relevant;
      yes.textContent=tr(paymentFor?(refund?'Add to weekly balance':'Deduct from weekly balance'):
        refund?'Yes · Add to balance':'Yes · Deduct from balance');
      const tracked=effect.value==='TRACKED';
      hint.textContent=tr(tracked?
        refund?'Refund received in funds tracked by Workie and not already counted.':'Paid from funds tracked by Workie and not already included in other weekly expenses.':
        refund?'Refund received outside tracked funds or already counted.':'Paid through other funds or already included in weekly expenses.');
      legacy.hidden=!row||row.data.weekly_balance_effect!=null||effect.value!=='TRACKED';
    }
    for(const key of ['budget_item_id','kind','related_id','weekly_balance_effect'])
      form.elements.namedItem(key)?.addEventListener('change',updateEffect);
    updateEffect();
  }
  if(Object.hasOwn(schema[entity],recommendationField))
    form.append(recommendationEditor(row?.data[recommendationField]??defaults[recommendationField],tr));
  form.append(h('p',{id:'ng-form-error',role:'alert'}));
  form.addEventListener('invalid',showInvalidField,true);
  if(row?.data.participants?.length)form.elements.namedItem('share').closest('label').hidden=true;
  if(entity==='balance'&&(row?.data.scope??defaults.scope)!=='FX_HOLDINGS') form.append(h('label',{class:'ng-check'},
    h('input',{type:'checkbox',name:'reconcile',required:true}),
    h('span',{},'I have checked that this balance includes all listed payments through the balance date. 核對範圍及原有收支後才確認。')));
  form.append(h('div',{class:'ng-form-actions'},button(tr('Cancel'),closeEditor),
    h('button',{type:'submit',class:'ng-button primary'},tr(weeklyIncomeWeek?'Save income':
      paymentFor?defaults.kind==='REFUND'||row?.data.kind==='REFUND'?'Save refund':'Save payment':'Save '+names[entity].toLowerCase()))));
  const [heading,...parts]=form.children;
  const footer=parts.pop();
  form.replaceChildren(heading,h('div',{class:'ng-editor-body'},parts),footer);
  openDialog(dialog);
}
function closeEditor() {
  if(dialog.dataset.closing)return;
  if(form.querySelector('[type="submit"]')?.disabled)return;
  if(form.dataset.dirty==='true' && !window.confirm('Discard unsaved changes?')) return;
  form.dataset.dirty='false';void dismissEditor(dialogOpener).then(()=>editing.onClose?.());
}
function showInvalidField(event) {
  const disclosure=event.target.closest('details');
  if(disclosure)disclosure.open=true;
  event.target.setAttribute('aria-invalid','true');
  event.target.setAttribute('aria-errormessage','ng-form-error');
  if(!form.querySelector('#ng-form-error').textContent) {
    form.querySelector('#ng-form-error').textContent=tr('Review the highlighted fields before saving.');
  }
}
async function submitEditor(event) {
  event.preventDefault();
  const submit=form.querySelector('[type="submit"]');
  if(submit.disabled)return;
  const label=submit.textContent;
  submit.disabled=true;submit.textContent=tr('Saving on this device…');
  const {entity,row,quick,quickBalance,paymentFor,weeklyIncomeWeek,expenseWeek,onClose}=editing,data={};
  try {
    const revision=ledger.revision;
    for(const [key,rule] of Object.entries(schema[entity])) {
      const control=form.elements.namedItem(key);
      if((fxLegacyFields[entity]?.includes(key)||!control&&entity==='balance'&&key==='account_id')||
        key==='retrieved'||key===recommendationField||
        key==='weekly_balance_effect'||key==='settlement_hkd'&&weeklyIncomeWeek)continue;
      if(key==='type'&&entity==='expense'&&row&&expenseClassification(ledger,row)==='ARCHIVE'&&!control.dataset.explicitType)continue;
      if(rule.type==='boolean') data[key]=control.type==='hidden'?control.value==='true':control.checked;
      else if(control.value==='') {
        if(rule.nullable) data[key]=null;
        else if(rule.allowEmpty) data[key]='';
        else if(!rule.optional) data[key]='';
      } else if(key==='payment_methods')data[key]=control.value.split(',').map(x=>x.trim()).filter(Boolean);
      else data[key]=['shares','references','fx-label-amounts','fx-spending','fx-method-spending','fx-actions'].includes(rule.type)?JSON.parse(control.value):['money','number'].includes(rule.type)?Number(control.value):
        rule.type==='currency'?control.value.toUpperCase():control.value;
    }
    if(Object.hasOwn(schema[entity],recommendationField)){
      const values=readPaymentRecommendations(form,row?.data[recommendationField],tr);
      if(values!==undefined)data[recommendationField]=values;
    }
    if(Object.hasOwn(schema[entity],'refundable_amount')&&data.kind!=='SECURITY_DEPOSIT')data.refundable_amount=null;
    const effect=form.elements.namedItem('weekly_balance_effect');
    if(effect&&!effect.disabled) {
      if(!row||effect.value!=='TRACKED'||row.data.weekly_balance_effect!=null)data.weekly_balance_effect=effect.value;
    } else if(row?.data.weekly_balance_effect!=null&&effect?.disabled) {
      data.weekly_balance_effect=null;
    }
    if(!Object.hasOwn(row?.data??{},'settlement_hkd')&&data.settlement_hkd===null)delete data.settlement_hkd;
    if(data.payment_instrument!=null)data.payment_instrument=data.payment_instrument.trim()||null;
    if(quick&&!data.description?.trim())data.description='日常支出';
    if(expenseWeek&&data.type==='GENERAL'&&!data.budget_item_id&&!data.trip_id&&!data.rule_id) {
      data.date=calendarDay(expenseWeek,6);
      data.entry_week=expenseWeek;
      data.entry_created_at=new Date().toISOString();
    }
    if(weeklyIncomeWeek) {
      if(!data.description?.trim())data.description=tr(data.student_id||data.work_income_id?'Tutoring income':'Income');
      data.receipt_week=data.date?null:weeklyIncomeWeek;
      if(!data.date)data.date=calendarDay(weeklyIncomeWeek,6);
      if(!row)Object.assign(data,cashEntryDefaults(data));
      else if(data.date!==row.data.date){data.balance_id=null;data.after_balance=false;}
    }
    if(entity==='lesson'&&data.start_at&&(data.date!==editing.originalDate||data.start_time!==editing.originalTime))data.start_at=null;
    if(quickBalance&&data.balance_id===quickBalance&&data.date!==today()) {
      data.after_balance=false;data.balance_id=null;
    }
    if(data.participants?.length)data.share=data.participants.find(participant=>participant.self)?.share;
    const operation=row?{op:'UPDATE',entity,record_id:row.id,expected_revision:row.revision,changes:data}:
      {op:'ADD',entity,data};
    const operations=entity==='lesson'&&row?lessonOperations(ledger,row,data):[operation];
    const batch={protocol:'workie-transfer',version:1,batch_id:crypto.randomUUID(),operations};
    const prepared=await prepareBatch(ledger,JSON.stringify(batch));
    if(entity==='balance'&&data.scope!=='FX_HOLDINGS') {
      const balance=prepared.next.records.find(record=>record.entity==='balance' &&
        (row?record.id===row.id:!ledger.records.some(old=>old.id===record.id)));
      reconcileBalance(prepared.next,balance.id);
    }
    const timedLesson=Boolean(editing.timerId);
    if(timedLesson) {
      if(ledger.settings.timer?.id!==editing.timerId) throw Error('The timer changed. Review it again before saving.');
      prepared.next.settings.timer=null;
    }
    const focusId=row?.id??prepared.next.records.find(record=>!ledger.records.some(old=>old.id===record.id))?.id;
    if(entity==='lesson'&&focusId)linkConfirmedIncome(prepared.next,focusId);
    await save(prepared.next,'Save '+names[entity],revision,{celebrateTask:entity==='task'});
    form.dataset.dirty='false';
    const id=focusId?CSS.escape(focusId):null;
    const candidates=id?content.querySelectorAll('[data-agenda-lesson="'+id+'"] button, [data-lesson-id="'+id+'"] button, [data-record-id="'+id+'"] button, button[data-trip-id="'+id+'"]'):[];
    const category=candidates[0]?.closest('details[data-budget-category]');
    if(category)category.open=true;
    const focusTarget=[...candidates].find(control=>control.getClientRects().length);
    const anchor=dialogOpener?.dataset.editorAnchor;
    const replacement=anchor?content.querySelector('[data-editor-anchor="'+CSS.escape(anchor)+'"]'):null;
    await dismissEditor(focusTarget??replacement??dialogOpener);
    onClose?.();
    if(focusTarget?.isConnected) {
      focusTarget.scrollIntoView({block:'nearest',behavior:'instant'});
      const subject=focusTarget.closest('[data-record-id]')??focusTarget;
      move(subject,row?'replace':'enter',row?[{opacity:.58},{opacity:1}]:[{opacity:.3,translate:'0 9px'},{opacity:1,translate:'none'}]);
    }
    if(paymentFor)showUndo(revision,row?'Transaction updated.':'Transaction saved.');
    if(timedLesson||weeklyIncomeWeek||entity==='cash_event'&&data.kind==='INCOME'&&!row)showUndo(revision,'Income saved.',focusId);
    if(entity==='savings_deposit'&&row) {
      showUndo(prepared.next.revision,tr('Savings deposit corrected.'),row.id);
      return;
    }
  } catch(error) {
    const location=error.message.match(/^\$\.operations\[\d+\]\.(?:(?:data|changes)\.)?([^:]+):\s*(.*)$/);
    const control=location&&form.elements.namedItem(location[1]);
    form.querySelector('#ng-form-error').textContent=tr(location?.[2]??error.message);
    if(control?.focus) {
      const disclosure=control.closest('details');
      if(disclosure)disclosure.open=true;
      control.setAttribute('aria-invalid','true');control.setAttribute('aria-errormessage','ng-form-error');control.focus();
    }
  }
  finally {submit.disabled=false;submit.textContent=label;}
}
function confirmPlanningDeletion(record,{beforeSave=()=>()=>{},onDone=()=>{}}={}) {
  const plan=planningDeletion(ledger,record),revision=ledger.revision;
  const blocked=plan.transactions.length||plan.other.length;
  transferDialog(tr('Delete record'),(modal,close)=>{
    modal.classList.add('ng-delete-review');
    const alert=h('p',{role:'alert',class:'ng-warning'});
    const section=(label,rows)=>rows.length?h('section',{},h('h4',{},tr(label)+' ('+rows.length+')'),
      h('ul',{},...rows.slice(0,6).map(row=>h('li',{},row.data.description))),
      rows.length>6?h('p',{class:'ng-caption'},tr('Additional records')+' · '+(rows.length-6)):null):null;
    const apply=button(tr('Delete permanently'),async()=>{
      if(modal.dataset.applying)return;
      apply.disabled=true;modal.dataset.applying='true';
      let undoSelection=()=>{};
      try{
        if(ledger.revision!==revision)throw Error('Records changed. Close this review and open Delete again.');
        const next=preparePlanningDeletion(ledger,record);
        undoSelection=beforeSave();
        await save(next,'Delete '+plan.current.data.description,revision);
        delete modal.dataset.applying;
        await close();
        showUndo(revision,'Record deleted.',record.id);
        onDone();
      }catch(error){undoSelection();alert.textContent=tr(error.message);}
      finally{delete modal.dataset.applying;apply.disabled=false;}
    },'danger');
    modal.append(...[h('h3',{},plan.current.data.description),
      section('Itinerary stages to delete',plan.stages),section('Linked costs to delete',plan.linkedCosts),
      section('Financial transactions to keep',plan.transactions),section('Other linked records to keep',plan.other),
      h('p',{class:'ng-caption'},tr(blocked?'Move the linked records to the correct plan before deleting. Financial history stays intact.':
        'A restore point will be saved. Records that now belong to another trip are kept.')),
      alert,h('footer',{class:'ng-scoped-apply'},button(tr(blocked?'Close':'Cancel'),()=>void close()),blocked?null:apply)].filter(Boolean));
  },{quick:true});
}
async function remove(row) {
  if(!window.confirm('Delete '+row.data.description+'? A restore point will be saved.')) return;
  await run(async()=>{
    const previousRevision=ledger.revision;
    const siblings=reduceMotion()?new Map():new Map([...content.querySelectorAll('[data-record-id]')]
      .filter(node=>node.dataset.recordId!==row.id).map(node=>[node.dataset.recordId,node.getBoundingClientRect().top+scrollY]));
    const removed=content.querySelector('[data-record-id="'+CSS.escape(row.id)+'"]');
    const bounds=removed?.getBoundingClientRect();
    const exit=permitsMotion()&&bounds?.bottom>0&&bounds.top<innerHeight?
      h('div',{class:'ng-record-exit','aria-hidden':'true',style:'left:'+bounds.left+'px;top:'+bounds.top+'px;width:'+bounds.width+'px'},row.data.description):null;
    const prepared=await prepareBatch(ledger,JSON.stringify({protocol:'workie-transfer',version:1,
      batch_id:crypto.randomUUID(),operations:row.entity==='lesson'?lessonOperations(ledger,row):
        [{op:'DELETE',entity:row.entity,record_id:row.id,expected_revision:row.revision}]}));
    await save(prepared.next,'Delete '+names[row.entity]);
    if(exit){
      document.body.append(exit);
      move(exit,'exit',[{opacity:.8},{opacity:0,translate:'0 -8px'}])?.finished.catch(()=>{}).finally(()=>exit.remove());
    }
    for(const node of content.querySelectorAll('[data-record-id]')) {
      const before=siblings.get(node.dataset.recordId);
      if(before===undefined)continue;
      const offset=before-node.getBoundingClientRect().top-scrollY;
      if(Math.abs(offset)>1)move(node,'reorder',[{transform:'translateY('+offset+'px)'},{transform:'none'}]);
    }
    showUndo(previousRevision,'Deleted '+row.data.description+'.',row.id);
  });
}
let inlineWeekly=null;
function leaveInlineWeekly(){
  if(!inlineWeekly)return true;
  if(inlineWeekly.panel.dataset.applying==='true')return false;
  if(inlineWeekly.dirty&&!confirm(tr('Discard unsaved changes?')))return false;
  void inlineWeekly.close();return true;
}
function transferDialog(title,body,{quick=false,onDismiss,inlineHost=null}={}) {
  if(inlineHost){
    if(inlineWeekly)return;
    const opener=document.activeElement,children=[...inlineHost.childNodes];
    const panel=h('section',{class:'ng-inline-weekly','aria-label':title});
    const close=async(focus=opener)=>{
      if(panel.dataset.applying==='true')return;
      if(inlineWeekly?.host.isConnected)inlineWeekly.host.replaceChildren(...inlineWeekly.children);
      else panel.remove();
      inlineWeekly=null;
      (focus?.isConnected?focus:content.querySelector('.ng-weekly-formula [data-formula=closing]')??pageHeading())?.focus({preventScroll:true});
    };
    inlineWeekly={panel,close,dirty:false,host:inlineHost,children,selector:inlineHost.matches('.ng-formula-records')?'.ng-formula-records':'.ng-week-formula-content'};
    panel.addEventListener('input',()=>{inlineWeekly&&(inlineWeekly.dirty=true);});
    const height=inlineHost.getBoundingClientRect().height;
    panel.append(h('header',{},h('h2',{id:inlineHost.getAttribute('aria-labelledby')??'ng-inline-week-title'},title),actionButton('Close','X',()=>void close(),{only:true})));
    body(panel,close);inlineHost.replaceChildren(panel);
    const after=inlineHost.getBoundingClientRect().height;
    if(height!==after)move(inlineHost,'morph',[{height:height+'px',overflow:'clip'},{height:after+'px',overflow:'clip'}]);
    return;
  }
  if(document.querySelector('dialog[open]'))return;
  const opener=document.activeElement;
  const modal=h('dialog',{class:'ng-search-dialog ng-budget-transfer-dialog'+(quick?' ng-quick-sheet':'')});
  const close=async(focus=opener,{returnToSetup=true}={})=>{
    if(modal.dataset.applying==='true')return;
    if(!await dismissSheet(modal,focus))return;
    if(returnToSetup)onDismiss?.();
  };
  modal.append(h('header',{},h('h2',{},title),actionButton('Close','X',()=>void close(),{only:true})));
  // The browser owns IME composition and candidate selection. Keep the
  // actual editor stationary and never interpret the composing key as Save/Close.
  modal.addEventListener('compositionstart',()=>{modal.dataset.composing='true';});
  modal.addEventListener('compositionend',()=>{delete modal.dataset.composing;});
  modal.addEventListener('focusin',event=>{
    if(event.target.matches('input[type=text],input:not([type]),textarea,[contenteditable=true]')){
      stopMotion(modal,'enter');
      modal.dataset.nativeTextEditing='true';
    }else delete modal.dataset.nativeTextEditing;
  });
  modal.addEventListener('focusout',event=>{
    if(!modal.contains(event.relatedTarget)){
      delete modal.dataset.composing;delete modal.dataset.nativeTextEditing;
    }
  });
  modal.addEventListener('cancel',event=>{
    event.preventDefault();
    if(!modal.hasAttribute('data-composing'))void close();
  });
  body(modal,close);
  const footer=modal.querySelector('.ng-scoped-apply');
  footer?.remove();
  const scroller=h('div',{class:'ng-sheet-body'},...[...modal.children].slice(1));
  modal.append(scroller);
  if(footer)modal.append(footer);
  document.body.append(modal);openDialog(modal);
}
function aiImportAction(scope='all',{display,...options}={}) {
  return actionButton('AI Import','import',()=>openAIImport(scope,options),{display});
}
function openAIImport(scope='all',{onDismiss,tripId,startAt,fxAudit=false}={}) {
  if(migrationRequired){say('Review existing records before importing AI changes.',true);return;}
  const reviewDate=(date,options)=> /^\d{4}-\d{2}-\d{2}$/.test(date??'')&&Number.isFinite(Date.parse(date))?
    compactDate(date,options):tr('Date pending');
  const seed=transferDraft;transferDraft='';
  transferDialog(tr('AI Import'),(modal,close)=>mountAIImport(modal,close,{
    h,button,icon,tr,names,fieldLabel,fieldValue:(entity,data,key,map)=>schema[entity]?.[key]?.type==='date'&&data?.[key]!=null?
      reviewDate(data[key],{day:'numeric',month:'short',year:'numeric'}):fieldValue(entity,data,key,map,{native:true}),amount:(value,code)=>amount(value,code,{native:true}),dateLabel:reviewDate,
    getLedger:()=>ledger,getScenario:scenarioTrips,readDraft:()=>seed,
    rateService:fxService,save:(next,id)=>save(next,'Apply Workie Transfer '+id),
    onDone:revision=>showUndo(revision,tr('Changes saved on this device.')),
    onView:showImportedRecord,onResume:async(resumeScope,resumeTrip,resumeAudit)=>{
      await close(undefined,{returnToSetup:false});
      openAIImport(resumeScope,{tripId:resumeTrip,startAt:'paste',fxAudit:resumeAudit});
    },initialScope:scope,tripId,startAt,fxAudit,
    itineraryReviewSample:samplePreview&&scope==='trips'?sampleAssets?.mountItineraryReviewSample:null,
  }),{quick:true,onDismiss});
}
function showImportedRecord(change) {
  const row=ledger.records.find(row=>row.id===change.record_id);
  if(!row)return;
  if(aiRecordModule(row)==='fx'){
    navigate('Pre-departure',{prepTool:'fx',scroll:0},{immediate:true});
    if(row.entity==='fx_exchange')editFxTransaction(row);
    else edit(row.entity,row);
    return;
  }
  if(row.entity==='itinerary_stage'){selectStageZeroStage(row.data.trip_id,row.id);navigate('Trips',{trip:row.data.trip_id,scroll:0});return;}
  if(row.entity==='trip'){selectStageZeroTrip(row.id);navigate('Trips',{trip:row.id,scroll:0});return;}
  if(row.data.trip_id)navigate('Trips',{trip:row.data.trip_id,scroll:0},{immediate:true});
  else if(row.entity==='budget_item')navigate('Budget',{filterCategory:row.data.category,scroll:0},{immediate:true});
  else if(row.entity==='grant')showSection('Pre-departure','subsidy');
  else if(importRegistry[row.entity].module==='preparation'){say('This record is preserved in your backup. Preparation administration is retired.');return;}
  else navigate('Pre-departure',{prepArea:'weekly',scroll:0},{immediate:true});
  edit(row.entity,row);
}
let settingsDetail=null;
let settingsPane='account';
const settingsColumns=matchMedia('(min-width:900px)');
async function setMoneyDisplay(mode){
 const next=clone(ledger);next.settings.money_display=mode;await save(next,'Change display currency');
}
function refreshCurrencyControl(){
 const currency=root.querySelector('#ng-currency');if(!currency)return;
 const mode=displayMode(ledger)==='HKD'?'HKD equivalent':'Original currency';
 currency.setAttribute('aria-label',tr('Display currency')+' · '+mode+'. '+tr('Switch currency'));
 currency.title=mode;currency.dataset.mode=displayMode(ledger);
}
function displayCurrencySettings() {
 return h('div',{'data-display-currency':''},h('h3',{},tr('Display currency')),
  h('div',{class:'ng-actions ng-segmented'},...['ORIGINAL','HKD'].map(mode=>{
   const choice=button(mode==='HKD'?'HKD equivalent':'Original currency',()=>run(()=>setMoneyDisplay(mode)));
   choice.setAttribute('aria-pressed',String(mode===displayMode(ledger)));return choice;
  })));
}

function settings() {
  const language=h('select',{'aria-label':tr('Language'),onchange:event=>run(async()=>{
    const next=clone(ledger);next.settings.language=event.target.value;await save(next,'Change interface language');
    content.querySelector('[data-language]')?.focus();
  }),'data-language':''},h('option',{value:'en',lang:'en'},'English'),h('option',{value:'zh-Hant',lang:'zh-Hant'},'繁體中文'));
  language.value=ledger.settings.language??'en';
  const theme=document.documentElement.classList.contains('dark')?'dark':'light';
  const themes=segments('appearance','Theme',[['light','Light'],['dark','Dark']],theme,value=>run(async()=>{
    await changeTheme(value);
    content.querySelector('[name="appearance"]:checked')?.focus({preventScroll:true});
  }));
  const recoveries=h('div',{class:'ng-restore-list'});
  const readPoints=()=>{
    if(!recoveries.hasChildNodes()||recoveries.querySelector('[role=alert]'))recoveries.replaceChildren(
      workspaceSkeleton(h,'recovery',tr('Loading restore points')));
    restorePoints().then(points=>recoveries.replaceChildren(...(points.length?points.slice(0,20).map(point=>{
      const timestamp=new Intl.DateTimeFormat('en-HK',{dateStyle:'medium',timeStyle:'short',timeZone:workZone}).format(new Date(point.at));
      const title=point.reason?.replace(/^Save isolated P4 preview record$/,'Edit a budget item or trip')
        .replace(/^Apply Workie Transfer .+$/,'Apply imported changes').replace(/^Stage 0 synthetic fixture$/,'Create sample workspace')
        .replace(/^Save Expense$/,'Record expense').replace(/\b\d{4}-\d{2}-\d{2}\b/g,date=>
          compactDate(date,{day:'numeric',month:'short',year:'numeric'}))||tr('Saved workspace');
      return h('div',{class:'ng-restore-point'},h('div',{},h('strong',{},tr(title)),h('time',{datetime:point.at},timestamp),h('small',{},tr('Local revision')+' '+(point.data?.revision??'—'))),
        button(tr('Review'),()=>reviewRestorePoint(point,title,timestamp)));
    }):[h('p',{class:'ng-caption'},tr('Restore points appear after you save a change.'))])))
      .catch(()=>recoveries.replaceChildren(h('p',{role:'alert'},tr('Could not load restore points.')),button(tr('Retry'),readPoints)));
  };
  const panels=h('div',{},
    h('section',{class:'ng-surface ng-settings-appearance'},h('h2',{},tr('Appearance')),themes,
      h('label',{class:'ng-check ng-celebration-preference'},
        h('input',{type:'checkbox',checked:celebrationsEnabled(localStorage),onchange:event=>{
          try{setCelebrations(localStorage,event.target.checked);}
          catch{event.target.checked=celebrationsEnabled(localStorage);say('Could not save this device preference.',true);}
        }}),h('span',{},tr('Celebrate milestones'))),
      h('label',{class:'ng-field'},h('span',{},tr('Language')),language),
      h('label',{class:'ng-field'},h('span',{},tr('Default expense currency')),
        h('select',{onchange:event=>run(async()=>{
          const next=clone(ledger);next.settings.expense_currency=event.target.value;
          await save(next,'Change default expense currency');
        })},...expenseCurrencies().map(code=>{
          const option=currencyOption(code);
          option.selected=code===(ledger.settings.expense_currency??'HKD');
          return option;
        }))),
      h('h3',{'data-settings-dates':''},tr('Exchange dates')),
      ...[['departure_date','Departure date'],['return_date','Return date']].map(([key,label])=>
        h('label',{class:'ng-field'},h('span',{},tr(label)),h('input',{type:'date',value:ledger.settings[key]??'',
          onchange:event=>run(async()=>{
            const next=clone(ledger);next.settings[key]=event.target.value||null;
            try {await save(next,'Change '+label.toLowerCase());}
            catch(error) {event.target.value=ledger.settings[key]??'';throw error;}
          })})))),
    h('section',{class:'ng-surface'},h('h2',{},tr('Backup and restore')),
      h('div',{class:'ng-settings-actions'},
        actionButton('Import a backup','import',()=>chooseLegacyBackup(),{kind:'primary'}),
        completeBackupAction(),
        actionButton('Export records as CSV','Table2',()=>download(exportRecordsCsv(ledger.records),'workie-records-'+today()+'.csv','text/csv;charset=utf-8'),{display:'Export CSV'})),
      ),
    h('section',{class:'ng-surface'},h('h2',{},tr('Migration records')),
      h('p',{class:'ng-caption'},ledger.legacy?'Original source checksum '+ledger.legacy.sourceHash:'Started with an empty local ledger.'),
      ...(ledger.legacy?.warnings??[]).map(message=>h('p',{class:'ng-warning'},message)),
      h('details',{class:'ng-legacy-directory'},h('summary',{},tr('Find preserved workflows')),legacyEntries()),
      button(tr('Open legacy workspace'),()=>openLegacy())));
  const audit=h('div',{class:'ng-audit'},
    ...ledger.audit.slice().reverse().slice(0,30).map(entry=>h('details',{},
      h('summary',{},entry.at+' · '+entry.reason+' · '+(entry.changes?.length??0)+' records'),
      h('pre',{},JSON.stringify({records:entry.changes??[],...(entry.settings_before!==undefined?
        {settings_before:entry.settings_before,settings_after:entry.settings_after}:{})},null,2)))));
  const [appearance,backup,migrationRecords]=panels.children;
  const dates=h('div',{class:'ng-setting-fields'});
  const origin=appearance.querySelector('[data-settings-dates]');
  while(origin.nextSibling)dates.append(origin.nextSibling);
  origin.remove();
  const group=(id,label,node,symbol,value)=>sectionDisclosure(id,label,host=>{
    node.classList.remove('ng-surface');
    node.querySelector(':scope > h2')?.remove();
    host.append(node);
  },symbol,value);
  const backupTools=h('div',{class:'ng-settings-subsections'},
    sectionDisclosure('gen1','Gen 1 import and review',host=>host.append(h('div',{class:'ng-settings-actions'},
      actionButton('Restore Gen 1 data','import',chooseLegacyBackup),
      ledger.legacy?actionButton('Review imported Gen 1 data','migration',reviewImportedExpenses):null,
      legacyChanges()?actionButton('Review legacy changes','migration',()=>run(async()=>{
        renderMigrationPreview(await migrationPreview(localStorage));
      })):null)),'migration'),
    sectionDisclosure('transfer','Advanced transfer',host=>host.append(aiImportAction()),'transfer'),
    sectionDisclosure('welcome-settings','Welcome and weekly history',host=>host.append(h('div',{class:'ng-settings-actions'},
      establishedWorkspace()?workspaceStatus():null,
      actionButton('Welcome and setup','Sparkles',()=>onboarding()),
      actionButton('Review weekly history','history',()=>onboarding('history')))),'history'));
  const appearanceSummary=tr(theme==='dark'?'Dark':'Light')+' · '+(language.value==='en'?'English':'繁體中文');
  const dateSummary=[ledger.settings.departure_date,ledger.settings.return_date].filter(Boolean)
    .map(date=>compactDate(date)).join(' – ')||tr('Set dates');
  const rate=displayQuote(ledger,'EUR');
  const rateSummary=rate?'EUR / HKD · '+rate.rate:tr('EUR/HKD rate needed');
  const build=document.querySelector('meta[name="workie-build"]')?.content;
  const advanced=()=>h('div',{},
      backupTools,
      ledger.legacy?button(tr('Export original data'),()=>download(ledger.legacy.original?.raw??ledger.legacy.raw,'workie-original-'+today()+'.json')):null,
      sectionDisclosure('cash-planning','Planning cash source',host=>host.append(planningControls()),'funds'),
      sectionDisclosure('diagnostics','Diagnostics and migration audit',host=>host.append(
        h('p',{class:'ng-caption'},ledger.records.length+' '+tr('local records')+' · '+tr('Local revision')+' '+ledger.revision),
        actionButton('Funding details','CircleHelp',grantDiagnostics),
        group('migration','Migration records',migrationRecords,'migration'),group('audit','Technical audit',audit,'history')),'CircleHelp'));
  const unwrap=node=>{node.classList.remove('ng-surface');node.querySelector(':scope > h2')?.remove();return node;};
  const groups=[
      ['account','Your account','UserRound',null,()=>syncSettings('account')],
      ['appearance','Appearance & language','Palette',appearanceSummary,()=>unwrap(appearance)],
      ['exchange-dates','Exchange dates','CalendarRange',dateSummary,()=>dates],
      ['currency','Exchange rates','ArrowLeftRight',rateSummary,exchangeRateLibrary],
      ['data','Data & sync','Cloud',null,()=>{
        readPoints();return h('div',{class:'ng-data-sync'},
          sectionDisclosure('data-sync','Synchronization and devices',host=>host.append(syncSettings()),'Cloud'),
          sectionDisclosure('undo-history','History & recovery',host=>{
            host.append(h('div',{class:'ng-history-recovery'},h('h3',{},tr('Undo history')),undoHistory,
              h('h3',{},tr('Recent changes')),historyList(ledger.audit.slice().reverse().slice(0,20)),
              h('h3',{},tr('Restore points')),recoveries));refreshUndo();
          },'Undo2'),
          unwrap(backup),sectionDisclosure('settings-advanced','Advanced data tools',host=>host.append(advanced()),'SlidersHorizontal'));
      }],
      ['app-update','About Workie','Info',build??null,()=>{
        const host=h('div',{},h('p',{class:'ng-current-build'},build??tr('Unavailable')));
        appUpdatePanel(host);
        if(workspacePreview()===null&&['127.0.0.1','localhost','[::1]'].includes(location.hostname))host.append(h('p',{},h('a',{href:'?workspace=empty',target:'_blank',rel:'noopener'},tr('Open first-use preview'))));
        return host;
      }],

    ];
    const pane=h('section',{class:'ng-settings-pane',id:'ng-settings-pane','aria-labelledby':'ng-settings-pane-title'});
    const hub=h('div',{class:'ng-settings-hub ng-settings-split ng-terminal-settings'});
    let listScroll=0;
    const controls=groups.map(([key,label,symbol,value])=>h('button',{type:'button','data-setting':key,class:key==='app-update'?'ng-settings-secondary':'',
      'aria-controls':pane.id,onclick:()=>select(key,true)},icon(symbol),h('span',{},tr(label)),
      value?h('small',{},value):null,icon('ChevronRight')));
    const navigation=h('nav',{class:'ng-settings-choices','aria-label':tr('Settings')},...controls);
    const frames=new Map();
    function select(key,animate=false) {
      const [id,label, , , make]=groups.find(([id])=>id===({backups:'data',sync:'data','settings-advanced':'data'}[key]??key))??groups[0];
      if(id!==settingsPane&&pane.querySelector('.ng-fx-override[data-dirty=true]')&&!confirm('Discard unsaved changes?'))return;
      settingsPane=id;
      if(animate||!settingsColumns.matches)settingsDetail=id;
      for(const control of controls)control.setAttribute('aria-current',control.dataset.setting===id?'true':'false');
      if(!frames.has(id))frames.set(id,make());
      const back=actionButton('Back to Settings','ChevronLeft',()=>{
        if(pane.querySelector('.ng-fx-override[data-dirty=true]')&&!confirm('Discard unsaved changes?'))return;
        settingsDetail=null;hub.removeAttribute('data-focused');pane.hidden=true;
        window.scrollTo({top:listScroll,behavior:'instant'});
        navigation.querySelector('[aria-current=true]')?.focus({preventScroll:true});
        slideMotion(navigation,-1);
      });
      back.classList.add('ng-settings-back');
      pane.replaceChildren(back,h('h2',{id:'ng-settings-pane-title',tabindex:'-1'},tr(label)),frames.get(id));
      const mobile=!settingsColumns.matches;
      if(mobile&&animate&&!hub.hasAttribute('data-focused'))listScroll=window.scrollY;
      hub.toggleAttribute('data-focused',mobile);pane.hidden=false;
      pane.querySelector('.ng-fx-instrument')?.dispatchEvent(new Event('workie-visible'));
      if(animate){
        if(mobile){window.scrollTo({top:0,behavior:'instant'});slideMotion(pane,1);}
        else replaceMotion(pane);
        pane.querySelector('h2').focus({preventScroll:true});
      }
    }
    hub.append(navigation,pane);content.append(hub);
    if(settingsDetail||settingsColumns.matches)select(settingsDetail??settingsPane);
    else pane.hidden=true;
}
function changedFields(before,after){
  return [...new Set([...Object.keys(before??{}),...Object.keys(after??{})])].filter(key=>JSON.stringify(before?.[key])!==JSON.stringify(after?.[key]));
}
function describeChanges(changes){
  const counts=['ADD','UPDATE','DELETE'].map(op=>changes.filter(row=>row.op===op).length);
  return counts.map((count,i)=>count?count+' '+tr(['Added records','Updated records','Removed records'][i]):null).filter(Boolean).join(' · ')||tr('No record changes');
}
function recordChanges(changes){
  const display=(entity,data,key)=>{
    try{return fieldValue(entity,data,key,ledger.records,{native:true});}catch{return data?.[key]==null?'—':String(data[key]);}
  };
  return h('div',{class:'ng-record-diffs'},...changes.map(row=>{
    const title=row.after?.description??row.before?.description??tr(names[row.entity]??row.entity);
    return h('details',{class:'ng-record-diff'},h('summary',{},h('span',{},title),h('small',{},tr(({ADD:'Added',UPDATE:'Updated',DELETE:'Removed'})[row.op]))),
      h('dl',{},...changedFields(row.before,row.after).map(key=>h('div',{},h('dt',{},tr(fieldLabel(key,row.entity))),
        h('dd',{},row.before&&row.op!=='ADD'?h('span',{class:'ng-history-before'},display(row.entity,row.before,key)):null,
          row.after&&row.op!=='DELETE'?h('span',{},display(row.entity,row.after,key)):null)))));
  }));
}
function historyList(entries){
  return h('div',{class:'ng-readable-history'},...(entries.length?entries.map(entry=>{
    const changes=entry.changes??[],settings=changedFields(entry.settings_before,entry.settings_after);
    const detail=h('details',{},h('summary',{},h('span',{},tr(entry.reason)),h('small',{},new Intl.DateTimeFormat('en-HK',{dateStyle:'medium',timeStyle:'short',timeZone:workZone}).format(new Date(entry.at))+' · '+describeChanges(changes))));
    let rendered=false;
    detail.addEventListener('toggle',()=>{if(!detail.open||rendered)return;rendered=true;detail.append(recordChanges(changes));
      if(settings.length)detail.append(h('p',{class:'ng-caption'},tr('Settings changed')+' · '+settings.map(key=>tr(fieldLabel(key))).join(', ')));});
    return detail;
  }):[h('p',{class:'ng-caption'},tr('Nothing to undo yet.'))]));
}
function reviewRestorePoint(point,title,timestamp){
  const revision=ledger.revision;
  transferDialog(tr('Review restore point'),(modal,close)=>{
    modal.classList.add('ng-task-surface','ng-recovery-surface');
    const current=ledger.records.length;
    const snapshot=point.backup?.payload??point.data;
    const restored=snapshot?.records?.length;
    const before=new Map(ledger.records.map(row=>[row.id,row])),after=new Map((snapshot?.records??[]).map(row=>[row.id,row]));
    const changes=[...new Set([...before.keys(),...after.keys()])].flatMap(id=>{
      const a=before.get(id),b=after.get(id);
      if(a&&b&&!changedFields(a.data,b.data).length)return [];
      return [{entity:(b??a).entity,op:a?(b?'UPDATE':'DELETE'):'ADD',before:a?.data,after:b?.data}];
    });
    const error=h('p',{role:'alert',class:'ng-entry-error'});
    const apply=button(tr('Restore this point'),async()=>{
      apply.disabled=true;modal.dataset.applying='true';error.textContent='';
      try{
        const previous=ledger;ledger=await restoreLedger(point.id,revision);rememberUndo(previous,ledger,'Restore point',true);channel?.postMessage(ledger.revision);
        delete modal.dataset.applying;await close();render();discoverRates();say(tr('Restore completed.'));
      }catch(problem){error.textContent=tr(problem.message);}
      finally{delete modal.dataset.applying;apply.disabled=false;}
    },'primary');
    modal.append(h('p',{class:'ng-task-context'},tr(title)+' · '+timestamp),
      h('p',{},tr('This restores an earlier copy. Workie saves your current records first.')),
      h('dl',{class:'ng-restore-counts'},h('div',{},h('dt',{},tr('Current records')),h('dd',{},String(current))),
        ...(restored==null?[]:[h('div',{},h('dt',{},tr('Records at this point')),h('dd',{},String(restored)))])),
      h('p',{class:'ng-caption'},describeChanges(changes)),recordChanges(changes),
      changedFields(ledger.settings,snapshot?.settings).length?h('p',{class:'ng-caption'},tr('Settings changed')+' · '+changedFields(ledger.settings,snapshot?.settings).map(key=>tr(fieldLabel(key))).join(', ')):null,error,
      h('footer',{class:'ng-scoped-apply'},button(tr('Cancel'),()=>void close()),apply));
  },{quick:true});
}
function eurRateSummary(rate) {
  return rate?'EUR/HKD '+rate.rate+' · '+rate.date+(rateIsStale(rate)?' · '+tr('Stale'):''):tr('EUR/HKD rate needed');
}
function useAutomaticRate() {
  return run(async()=>{
    const config=ledger.settings.auto_fx??{};
    if(!config.enabled||ledger.settings.fx_overrides?.EUR) {
      const next=clone(ledger);
      next.settings.auto_fx={...config,enabled:true};
      if(next.settings.fx_overrides)delete next.settings.fx_overrides.EUR;
      await save(next,'Enable the automatic EUR/HKD reference');
    }
    await refreshReferenceRate();
  });
}
function enterManualRate() {
  transferDialog(tr('Manual EUR/HKD rate'),(modal,close)=>{
    const field=h('input',{name:'rate',type:'number',inputmode:'decimal',step:'any',max:'1000000000',required:true,
      value:ledger.settings.manual_eur_rate?.rate??''});
    const submit=h('button',{type:'submit',class:'ng-button ng-primary'},tr('Save planning rate'));
    const feedback=h('p',{role:'alert',class:'ng-entry-error'});
    modal.append(h('form',{onsubmit:async event=>{
      event.preventDefault();
      if(!Number.isFinite(field.valueAsNumber)||field.valueAsNumber<=0) {
        feedback.textContent=tr('Enter a positive EUR/HKD rate.');field.focus();return;
      }
      submit.disabled=true;
      try {
        const next=clone(ledger);
        next.settings.manual_eur_rate={rate:field.valueAsNumber,date:today()};
        (next.settings.fx_overrides??={}).EUR={rate:field.valueAsNumber,date:today()};
        next.settings.auto_fx={...next.settings.auto_fx,enabled:false};
        fxStatus='';
        await save(next,'Set a manual EUR/HKD planning rate');
        await close(document.querySelector('#ng-page-title'));
      } catch(error) {
        feedback.textContent=tr(error.message);submit.disabled=false;
      }
    }},h('label',{class:'ng-field'},h('span',{},tr('HKD per 1 EUR')),field),
      h('p',{class:'ng-caption'},tr('Applies to planning estimates. Recorded payments keep their dated rates.')),
      feedback,submit));
  },{quick:true});
}
function updatePendingReferences(){
  const pending=fxService?.status==='refreshing';
  for(const slot of content.querySelectorAll('[data-fx-reference-slot]')){
    if(slot.dataset.fxReferenceSlot==='known')continue;
    const placeholder=slot.querySelector('.ng-skeleton');
    if(placeholder)placeholder.hidden=!pending;
    const fallback=slot.querySelector(':scope > :is(button,.ng-fx-reference-fallback)');
    if(fallback)fallback.hidden=pending;
  }
}
function reportRate(message) {
  fxStatus=message;
  updatePendingReferences();
  for(const node of document.querySelectorAll('[data-fx-status]'))node.textContent=tr(fxStatus);
  for(const actions of document.querySelectorAll('.workie-home-reference-actions'))
    actions.hidden=!retryableReference(message)&&!actions.querySelector('[aria-busy=true]');
}
let rateLibraryStatus='',rateLibraryBusy=false;
function exchangeRateLibrary() {
  const requirements=rateRequirements(ledger),stored=ledger.records.filter(row=>row.entity==='fx_quote').toSorted((a,b)=>b.data.date.localeCompare(a.data.date));
  const currencies=[...new Set([...ledger.records.filter(row=>!row.data.voided).map(row=>row.data.currency),ledger.settings.currency,'EUR'])]
    .filter(code=>/^[A-Z]{3}$/.test(code??'')&&code!=='HKD');
  const manual=(currency,date=today())=>edit('fx_quote',null,{currency,date,source:'Manual historical reference',description:currency+'/HKD dated reference'});
  const reference=currency=>{
    const cached=cachedReference(currency,today(),{historical:false,additional:ledger.reference_rates??[]});
    const saved=stored.find(row=>row.data.currency===currency&&row.data.retrieved)?.data;
    const legacy=currency==='EUR'?ledger.settings.auto_fx?.reference:null;
    return [cached,saved,legacy].filter(Boolean).sort((a,b)=>b.date.localeCompare(a.date))[0]??null;
  };
  function overrideControls(currency){
    const override=planningOverride(ledger,currency),feedback=h('p',{role:'alert',class:'ng-entry-error'});
    const input=h('input',{name:'planning-rate',type:'number',step:'any',min:'0.00000001',max:'1000000000',required:true,value:override?.rate??''});
    const submit=h('button',{type:'submit',class:'ng-button'},tr('Save planning override'));
    const form=h('form',{class:'ng-fx-override',onsubmit:async event=>{
      event.preventDefault();if(submit.disabled)return;submit.disabled=true;
      try{
        if(!Number.isFinite(input.valueAsNumber)||input.valueAsNumber<=0)throw Error('Enter a positive rate.');
        const next=clone(ledger);(next.settings.fx_overrides??={})[currency]={rate:input.valueAsNumber,date:today()};
        await save(next,'Set '+currency+' planning override');
      }catch(error){feedback.textContent=error.message;submit.disabled=false;}
    }},h('label',{class:'ng-field'},h('span',{},'HKD per 1 '+currency),input),submit,feedback);
    form.addEventListener('input',()=>{form.dataset.dirty='true';});
    const release=override?actionButton('Use automatic planning rate','RefreshCw',()=>run(async()=>{
      const next=clone(ledger);if(next.settings.fx_overrides)delete next.settings.fx_overrides[currency];
      if(currency==='EUR')next.settings.auto_fx={...next.settings.auto_fx,enabled:true};
      await save(next,'Release '+currency+' planning override');
      await fxService.refresh({force:true});
    })):null;
    return h('details',{class:'ng-fx-manual'},h('summary',{},tr('Manual options'),icon('ChevronDown')),
      form,release,actionButton('Add historical reference','Pencil',()=>manual(currency)));
  }
  const instrument=currencyInstrument({h,tr,button,segments,currencies,reference,effectiveRate:code=>displayQuote(ledger,code),
    manualControls:overrideControls,retry:()=>fxService.refresh({force:true}),status:()=>fxStatus,
    shortDate:date=>compactDate(date),longDate:date=>compactDate(date,{day:'numeric',month:'long',year:'numeric'}),locale:ledger.settings.language==='zh-Hant'?'zh-HK':'en-HK'});
  const unresolved=requirements.filter(item=>!item.rate);
  const failed=['cached','unavailable','offline'].includes(fxService?.status);
  const recovery=unresolved.length&&failed?h('section',{class:'ng-fx-recovery'},h('h3',{},tr('References to review')),
    ...[...new Set(unresolved.map(item=>item.currency))].map(currency=>h('div',{class:'ng-fx-rate-row'},
      h('span',{},currency+'/HKD · '+unresolved.filter(item=>item.currency===currency).map(item=>item.planning?tr('Planning'):item.date).join(', ')),
      actionButton('Retry '+currency+' reference','RefreshCw',()=>void fxService.refresh({force:true})),
      actionButton('Enter '+currency+' reference','Pencil',()=>manual(currency,unresolved.find(item=>item.currency===currency).date))))):null;
  return h('section',{id:'ng-section-exchange-rates',class:'ng-currency-centre'},instrument,
    h('p',{class:'ng-fx-in-use'},tr('Currencies in use')+' · '+currencies.filter(code=>ledger.records.some(row=>row.entity!=='fx_quote'&&row.data.currency===code)).join(' · ')),recovery,
    h('details',{class:'ng-secondary'},h('summary',{},tr('Saved historical references')+' · '+stored.length,icon('ChevronDown')),
      ...stored.map(row=>h('div',{class:'ng-fx-library-row'},h('span',{},h('strong',{},row.data.currency+'/HKD · '+row.data.rate),
        h('small',{},row.data.date+' · '+row.data.source)),!row.data.retrieved?actionButton('Edit historical reference','Pencil',()=>edit('fx_quote',row),{only:true}):null))),
    h('details',{class:'ng-secondary'},h('summary',{},tr('Display currency'),icon('ChevronDown')),displayCurrencySettings()));
}
function automaticRateSettings(){return h('p',{class:'ng-caption','data-fx-status':''},fxStatus||tr('Reference rates refresh automatically.'));}
async function refreshReferenceRate(){return fxService?.refresh({force:true});}
let syncController,syncMount;
function syncControllerReady() {
  return syncController?Promise.resolve(syncController):syncMount??=import('./sync-ui.mjs').then(({mountSync})=>syncController=mountSync({
    h,button,dialog:transferDialog,blocked:()=>migrationRequired||Boolean(previewMode)||ledger.audit.some(row=>row.reason==='Stage 0 synthetic fixture')||ledger.records.some(row=>row.id.startsWith('sample-itinerary:')),
    draftOpen:()=>Boolean(inlineWeekly||inlineEditor||document.querySelector('dialog[open],.p4-workspace[data-editing],.p4-workspace[data-stage-editing],.ng-fx-override[data-dirty=true]')),
    lang:()=>ledger.settings.language,
    adopt:async()=>{
      if(inlineWeekly||inlineEditor||document.querySelector('dialog[open],.p4-workspace[data-editing],.p4-workspace[data-stage-editing],.ng-fx-override[data-dirty=true]')){say('Records changed. Finish or cancel your draft, then reload before saving.',true);return;}
      const current=await readLedger();
      if(current){ledger=current;markActive();channel?.postMessage(current.revision);render();discoverRates();}
    },
  })).finally(()=>{syncMount=null;});
}
function syncSettings(surface='sync') {
  const host=h('div',{class:'ng-sync-status','data-sync-surface':surface});
  if(previewMode){
    host.append(h('p',{class:'ng-caption'},tr('This preview uses an isolated local workspace.')));
    return host;
  }
  if(!syncController)host.append(workspaceSkeleton(h,'recovery',tr('Loading sync settings…')));
  void syncControllerReady().then(controller=>{
    if(host.isConnected)controller.attach(host);
  }).catch(()=>host.replaceChildren(h('p',{role:'alert'},tr('Google sign-in could not load. Try again.')),
    button(tr('Retry sign-in'),()=>host.replaceWith(syncSettings(surface)))));
  return host;
}
let releaseCheckAt=0,releaseCheckPending=false;
async function checkAvailableRelease() {
  if(previewMode||document.hidden||releaseCheckPending||Date.now()-releaseCheckAt<30000)return;
  const current=document.querySelector('meta[name="workie-release"]')?.content;
  if(!current)return;
  releaseCheckPending=true;releaseCheckAt=Date.now();
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),5000);
  try{
    const response=await fetch('./release.json?workie-check='+Date.now(),{cache:'no-store',signal:abort.signal});
    if(!response.ok)return;
    const {release,build}=await response.json();
    if(!/^workie-[a-z0-9-]+$/.test(release??''))return;
    const banner=document.getElementById('ng-release-notice');
    if(!banner)return;
    if(release===current){banner.hidden=true;return;}
    banner.replaceChildren(h('span',{},tr('A Workie update is available')+(typeof build==='string'?' · '+build:'')),
      h('a',{class:'ng-button',href:'./update.html'},tr('Update Workie')));
    banner.hidden=false;
  }catch{}finally{clearTimeout(timer);releaseCheckPending=false;}
}
function appUpdatePanel(host) {
  if(previewMode)return;
  host.append(h('a',{class:'ng-button ng-update-link',href:'./update.html'},tr('Update Workie')),
    h('p',{class:'ng-caption'},tr('Workie checks for updates when opened. Your saved records are kept.')));
}
function migrationTotals(old,next) {
  const historical=entity=>next.records.filter(row=>row.entity===entity);
  const income=historical('income_entry').filter(row=>row.origin?.path?.startsWith('records/'));
  const expenses=historical('expense').filter(row=>row.origin?.path?.startsWith('expenses/'));
  const oldExpenses=old.expenses??[];
  const currencies=new Set([...oldExpenses.map(row=>row.currency??'HKD'),...expenses.map(row=>row.data.currency)]);
  const lines=[[tr('Historical income'), 'HKD', (old.records??[]).map(row=>row.income), income.map(row=>row.data.amount)]];
  for(const currency of currencies) {
    lines.push([tr('Recorded expenses'),currency,
      oldExpenses.filter(row=>(row.currency??'HKD')===currency).map(row=>row.amount),
      expenses.filter(row=>row.data.currency===currency).map(row=>row.data.amount)]);
  }
  return h('section',{'aria-label':tr('Migration financial reconciliation')},
    h('h3',{},tr('Migration financial reconciliation')),
    h('div',{class:'ng-reconcile-rows'},...lines.map(([label,currency,before,after])=>{
      const beforeTotal=sumKnown(before.map(cents)),afterTotal=sumKnown(after.map(cents));
      const status=beforeTotal===null||afterTotal===null?tr('Review amounts'):
        beforeTotal===afterTotal&&before.length===after.length?tr('Matched'):tr('Review difference');
      const cell=(label,value)=>h('div',{},h('dt',{},tr(label)),h('dd',{},value===null?tr('Review amounts'):moneyText(value,currency)));
      return h('section',{class:'ng-reconcile-amount'},h('h4',{},label+' · '+currency),
        h('dl',{},cell('Before',beforeTotal),cell('After',afterTotal)),h('small',{},status));
    })));
}
async function prepareFileReview(source) {
  const text=source.replace(/^\uFEFF/,'');
  if(text.trimStart().startsWith(String.fromCharCode(96).repeat(3))) {
    parseWtp(text);
    return ()=>{transferDraft=text;openAIImport('all',{startAt:'paste'});};
  }
  let envelope;
  try{envelope=JSON.parse(text);}
  catch{throw Error('This file is not valid JSON. Choose an exported Workie backup.');}
  if(envelope?.format==='workie-nextgen-backup') {
    const backup=await inspectBackup(text);
    return ()=>reviewBackup(backup.scope==='work'?requireWorkScope(backup):backup);
  }
  if(envelope?.protocol==='workie-transfer') {
    parseWtp(text);
    return ()=>{transferDraft=text;openAIImport('all',{startAt:'paste'});};
  }
  const preview=await migrationPreview(localStorage,text);
  return ()=>renderMigrationPreview(preview);
}
function reviewBackup(incoming,{mergeOnly=false}={}) {
  const workOnly=incoming.scope==='work';
  const restore=!mergeOnly&&replacementScopes(incoming).includes('all')&&!establishedWorkspace();
  const scopes=restore||mergeOnly||migrationRequired?[]:replacementScopes(incoming);
  const revision=ledger.revision,changes=backupChanges(ledger,incoming).filter(change=>change.op!=='DELETE'),choices=new Map();
  let historyConflict;
  if(!restore)try{mergeBackup(ledger,incoming,new Set());}
  catch(problem){if(problem instanceof BackupHistoryConflict)historyConflict=problem;}
  transferDialog(tr(workOnly?'Review Work data':'Review backup'),(modal,close)=>{
    modal.classList.add('ng-restore-review','ng-task-surface');
    const error=h('p',{role:'alert',class:'ng-entry-error'});
    const merge=h('div',{class:'ng-backup-merge'});
    const replacement=h('div',{class:'ng-backup-replacement',hidden:true});
    const count=op=>changes.filter(change=>change.op===op).length;
    const inventory=new Map();
    const moduleNames={budget:'Budget',trips:'Trips',finance:'Finances',schedule:'Work',preparation:'Prep'};
    for(const record of incoming.records){
      const module=importRegistry[record.entity]?.module;
      const label=moduleNames[module]??'Other records';
      inventory.set(label,(inventory.get(label)??0)+1);
    }
    if(scopes.length)modal.append(segments('ng-backup-mode','Import mode',[
      ['merge',restore?'Restore backup':'Merge with existing data'],['replace','Replace existing data']], 'merge',mode=>{
      merge.hidden=mode==='replace';replacement.hidden=mode!=='replace';submit.hidden=mode==='replace';replace.hidden=mode!=='replace';
      error.textContent='';updateReplace();
    }));
    modal.append(establishedWorkspace()?completeBackupAction():h('p',{class:'ng-task-context'},tr('Complete Workie backup')),merge,replacement,error);
    merge.append(h('dl',{class:'ng-restore-counts ng-backup-counts'},
      h('div',{},h('dt',{},tr('New records')),h('dd',{},String(count('ADD')))),
      h('div',{},h('dt',{},tr('Conflicting records')),h('dd',{},String(count('CONFLICT'))))),
      h('p',{class:'ng-caption'},tr(restore?'A complete backup restores its records, settings and Sunday history.':
        'Current records are kept by default. Review each conflict before choosing backup values.')));
    merge.append(h('dl',{class:'ng-backup-inventory'},...[...inventory].map(([label,value])=>
      h('div',{},h('dt',{},tr(label)),h('dd',{},String(value))))));
    if(historyConflict)merge.append(h('p',{class:'ng-warning',role:'status'},tr(historyConflict.kind)+' · '+compactDate(historyConflict.period)+
      ' · '+tr('The two copies differ. Merge is unavailable. Review replacement options or keep this workspace.')));
    const newRecords=h('details',{class:'ng-backup-record-list'},h('summary',{},tr('Review new records')+' · '+count('ADD')));
    const additions=h('ul');
    newRecords.append(additions);
    const visibleRecord=row=>h('div',{},h('strong',{},row.data.description??row.id),
      h('small',{},[tr(names[row.entity]??'Record'),row.data.currency&&Number.isFinite(row.data.amount)?
        recordAmount(row):null].filter(Boolean).join(' · ')));
    for(const change of changes) {
      const name=change.after.data.description??change.id;
      if(change.op==='ADD'){additions.append(h('li',{},visibleRecord(change.after)));continue;}
      const chooser=h('select',{'aria-label':tr('Resolve')+' '+name},
        h('option',{value:'current'},tr('Keep current')),h('option',{value:'backup'},tr('Use backup')));
      if(change.op==='CONFLICT')choices.set(change.id,chooser);
      merge.append(h('details',{class:'ng-backup-record-list'},h('summary',{},tr('Conflict')+' · '+name),
        h('div',{class:'ng-backup-compare'},
          h('div',{},h('p',{class:'ng-caption'},tr('Current record')),visibleRecord(change.before)),
          h('div',{},h('p',{class:'ng-caption'},tr('Backup record')),visibleRecord(change.after))),
        change.classificationChanged?h('p',{class:'ng-caption'},tr('Expense classification')+' · '+
          (change.beforeClass?tr(optionLabels[change.beforeClass]??change.beforeClass):tr('Use recorded type'))+' → '+
          (change.afterClass?tr(optionLabels[change.afterClass]??change.afterClass):tr('Use recorded type'))):null,
        h('details',{},h('summary',{},tr('All details')),h('pre',{},JSON.stringify(
          {current:change.before.data,backup:change.after.data},null,2))),chooser));
    }
    if(additions.children.length)merge.append(newRecords);
    let submit;
    const apply=async()=>{
      submit.disabled=true;modal.dataset.applying='true';error.textContent='';
      try {
        if(ledger.revision!==revision)throw Error('Current records changed. Preview the backup again.');
        const selected=new Set([...choices].filter(([,control])=>control.value==='backup').map(([id])=>id));
        const next=restore?clone(incoming):mergeBackup(ledger,incoming,selected);
        if(restore)next.batches=withTransferHistory(ledger,incoming);
        if(restore&&migrationRequired){
          const raw=localStorage.getItem('tutoring_data');
          ledger=await activateMigration({fromBackup:true,localHash:raw===null?null:await digest(raw),next},localStorage,{selective:true});
          migrationRequired=false;markActive();channel?.postMessage(ledger.revision);render();discoverRates();
        }else await save(next,restore?'Import verified backup':mergeOnly&&!workOnly?'Merge Gen 1 JSON':'Merge verified backup',revision);
        delete modal.dataset.applying;await close();
      }catch(problem){error.textContent=tr(problem.message);error.scrollIntoView({block:'nearest'});}
      finally{delete modal.dataset.applying;submit.disabled=false;}
    };
    submit=button(tr(restore?'Confirm restoration':'Merge into current workspace'),apply,'primary');
    submit.disabled=Boolean(historyConflict);
    let plan=null,request=0,busy=false;
    const scope=h('select',{name:'replacement_scope',onchange:()=>void preview()},
      h('option',{value:''},tr('Choose what to replace')),
      ...scopes.map(key=>h('option',{value:key},tr(scopeLabels[key]))));
    const confirmation=h('input',{type:'checkbox',onchange:updateReplace});
    const approve=h('label',{class:'ng-check'},confirmation,
      h('span',{},tr('I confirm that records missing from this backup will be removed within the selected scope.')));
    approve.hidden=true;
    const comparison=h('div',{class:'ng-replacement-comparison',role:'region','aria-label':tr('Replacement preview')});
    replacement.append(h('label',{class:'ng-field'},h('span',{},tr('Replacement scope')),scope),
      h('p',{class:'ng-caption'},tr('A verified recovery point is saved before replacing data. Device preferences and sign-in are kept.')),
      comparison,approve);
    const replace=button(tr('Confirm replacement'),async()=>{
      if(replace.disabled||!plan||busy)return;
      const reviewed=plan;
      busy=true;modal.dataset.applying='true';scope.disabled=true;updateReplace();
      try{
        if(ledger.revision!==revision)throw Error('Current records changed. Preview the backup again.');
        await save(reviewed.next,'Replace from verified backup',revision,{verifyRecovery:true,announce:false});
        delete modal.dataset.applying;
        await close();
        showUndo(revision,'Replacement saved on this device. Check Sync and handoff for cloud status.');
      }catch(problem){error.textContent=tr(problem.message);error.scrollIntoView({block:'nearest'});}
      finally{delete modal.dataset.applying;scope.disabled=false;busy=false;updateReplace();}
    },'primary');
    replace.hidden=true;replace.disabled=true;
    function updateReplace(){replace.disabled=busy||!plan?.changed||!confirmation.checked||replacement.hidden;}
    async function preview(){
      const key=scope.value,ticket=++request;
      plan=null;confirmation.checked=false;approve.hidden=true;error.textContent='';updateReplace();
      comparison.replaceChildren();
      if(!key)return;
      comparison.append(h('p',{class:'ng-caption',role:'status'},tr('Checking replacement…')));
      try{
        if(ledger.revision!==revision)throw Error('Current records changed. Preview the backup again.');
        const reviewed=await previewReplacement(ledger,incoming,key);
        if(ticket!==request||!modal.isConnected)return;
        plan=reviewed;
        comparison.replaceChildren(replacementPreview(ledger,plan));
        approve.hidden=!plan.changed;
      }catch(problem){
        if(ticket===request){comparison.replaceChildren();error.textContent=tr(problem.message);}
      }
      updateReplace();
    }
    modal.append(h('footer',{class:'ng-scoped-apply ng-restore-footer'},submit,replace,button(tr('Cancel'),()=>void close())));
  },{quick:true});
}
function replacementPreview(current,plan) {
  const labels={existing:'Existing',incoming:'Incoming',retained:'Retained',added:'Added',updated:'Updated',removed:'Removed',final:'Final'};
  const metrics=state=>{
    const date=today(),sunday=sundayHistory(state.settings).at(-1);
    const funding=fundingPosition(planningModel(state,sunday,date,valuationLedger(state)));
    const week=weeklyFormula(state,latestSunday(),date);
    return [funding.total,funding.available,week.income,week.expense,week.closing];
  };
  const before=metrics(current),after=metrics(plan.next);
  const terms=keys=>h('dl',{class:'ng-replacement-counts'},...keys.map(([label,value])=>
    h('div',{},h('dt',{},tr(label)),h('dd',{},String(value)))));
  const changedNames=plan.changes.map(({op,before,after})=>h('li',{},
    tr(op)+' · '+((after??before).data.description||(after??before).id)));
  const totalRows=[['Existing',plan.existing],['Incoming',plan.incoming],['Final',plan.final]];
  const moduleName={budget:'Budget',trips:'Trips',finance:'Finance',schedule:'Work',preparation:'Preparation'};
  return h('section',{'data-replacement-scope':plan.scope},
    h('h3',{},tr(scopeLabels[plan.scope])),
    terms(totalRows),
    h('p',{class:'ng-caption'},tr('Existing and final counts cover this device. The incoming count covers the selected scope.')),
    plan.changed?null:h('p',{class:'ng-caption'},tr('The selected data already matches this backup.')),
    plan.scope==='weekly'?h('p',{class:'ng-caption'},tr('This scope includes saved Sunday balances, weekly totals and standalone income and expenses. Linked Budget and Trip payments stay in place.')):null,
    plan.scope==='all'?h('p',{class:'ng-caption'},tr('The complete scope also replaces exchange dates, financial planning data and Journey history. The device appearance and sign-in are kept.')):null,
    ...plan.counts.map(([module,counts])=>h('section',{class:'ng-replacement-module'},
      h('h4',{},tr(moduleName[module]??module)),terms(Object.entries(counts).map(([key,value])=>[labels[key],value])))),
    changedNames.length?h('details',{},h('summary',{},tr('Review individual changes')+' · '+changedNames.length),h('ul',{},changedNames)):null,
    h('h4',{},tr('Financial impact')),
    h('div',{class:'ng-replacement-finances'},...['Total still to pay','Cash available now','Weekly Income','Weekly Total Expense','Current Sunday Balance']
      .map((label,i)=>h('div',{},h('strong',{},tr(label)),
        h('dl',{},h('div',{},h('dt',{},tr('Before')),h('dd',{},moneyText(before[i],'HKD'))),
          h('div',{},h('dt',{},tr('After')),h('dd',{},moneyText(after[i],'HKD'))))))),
    h('p',{class:'ng-caption'},tr('Relationships checked on this device. Cloud-only records and conflicting changes are handled in Sync and handoff.')));
}
function chooseLegacyBackup({kind='any'}={}) {
  transferDialog(tr(kind==='gen1'?'Review earlier data':'Import a backup'),(modal,close)=>{
    modal.classList.add('ng-task-surface','ng-recovery-surface');
    const source=h('input',{type:'file',accept:'.json,application/json','aria-label':tr('Choose JSON backup')});
    const output=h('p',{role:'alert',class:'ng-entry-error'});
    const scan=async file=>{
      if((!file&&localStorage.getItem('tutoring_data')===null)||source.disabled)return;
      source.disabled=true;output.setAttribute('role','status');output.textContent=tr('Checking file…');
      try{
        const text=file?await file.text():null;
        let review=null;
        if(file&&kind==='gen1'){
          const candidate=await migrationPreview(localStorage,text);
          review=()=>renderMigrationPreview(candidate);
        }else if(file&&kind==='backup'){
          const candidate=await inspectBackup(text);
          if(candidate.scope==='work')throw Error('Choose a complete Gen 2 backup.');
          review=()=>reviewBackup(candidate);
        }else if(file)review=await prepareFileReview(text);
        const preview=file?null:await migrationPreview(localStorage);
        if(!modal.isConnected||modal.dataset.closing)return;
        await close();
        if(review)review();else renderMigrationPreview(preview);
      }catch(problem){output.setAttribute('role','alert');output.textContent=tr(problem.message);source.value='';}
      finally{source.disabled=false;}
    };
    source.addEventListener('change',()=>{if(source.files[0])void scan(source.files[0]);});
    const drop=entryField('Choose JSON backup',source);
    drop.classList.add('ng-welcome-drop');
    drop.addEventListener('dragover',event=>event.preventDefault());
    drop.addEventListener('drop',event=>{
      event.preventDefault();
      if(event.dataTransfer.files.length===1)void scan(event.dataTransfer.files[0]);
      else output.textContent=tr('Choose one JSON backup.');
    });
    modal.append(drop,h('p',{class:'ng-caption'},tr('Workie checks the file before you can change any records.')),output);
    if(ledger.revision)modal.append(completeBackupAction());
    if(kind!=='backup'&&localStorage.getItem('tutoring_data')!==null)modal.append(button(tr('Review existing records'),()=>scan(null)));
  },{quick:true});
}
function renderMigrationPreview(preview) {
  if(!preview.sourceHash){say('No earlier records were found in this browser.');return;}
  const expected=ledger.revision,active=expected>0;
  const selected=new Set(legacyImportGroups.filter(group=>group.selected).map(group=>group.id));
  const excluded=new Set();
  const groupsForAll=new Set(legacyImportGroups.map(group=>group.id));
  const info=selectiveMigration(preview,null,groupsForAll).report;
  transferDialog(tr('Review earlier records'),(modal,close)=>{
    modal.classList.add('ng-restore-review','ng-task-surface');
    const checkboxes=h('div',{class:'ng-migration-groups'});
    const summary=h('div',{class:'ng-migration-summary','aria-live':'polite'});
    const error=h('p',{class:'ng-entry-error',role:'alert'});
    const details=h('details',{class:'ng-entry-options'},h('summary',{},tr('Review records and possible duplicates')));
    const items=h('div');details.append(items);
    const extra=JSON.parse(preview.next.legacy.raw).smartExpenses?.length??0;
    const explanations={students:'Profiles and hourly rates',work:'Lessons and earnings. Confirm received cash separately.',
      expenses:'Individual expenses with dates and amounts.',summaries:'Kept for reference and excluded from current spending.',
      vienna:'Only the selected plan. Review each item before including it.',
      other:'The original archive keeps all other data. Selected dated rates can be used.'};
    for(const {id,label} of legacyImportGroups){
      const check=h('input',{type:'checkbox',name:id,checked:selected.has(id),onchange:()=>{
        if(check.checked)selected.add(id);else selected.delete(id);
        refresh();
      }});
      checkboxes.append(h('label',{class:'ng-migration-group'},check,h('span',{},h('strong',{},tr(label)),
        h('small',{},tr(explanations[id]))),h('b',{},String(info.counts[id]+(id==='other'?extra:0)))));
    }
    const sums=(records,entity)=>{
      const byCurrency=new Map();
      for(const row of records.filter(row=>row.entity===entity)){
        const value=cents(row.data.amount);
        if(value===null)continue;
        const currency=row.data.currency||'HKD';
        byCurrency.set(currency,(byCurrency.get(currency)??0)+value);
      }
      return [...byCurrency].map(([currency,value])=>amount(value,currency)).join(' · ')||tr('Not recorded');
    };
    const alternatives=preview.next.records.filter(row=>row.entity==='budget_item'&&!row.data.trip_id&&row.data.scenario===preview.next.settings.scenario);
    const listBudget=h('details',{class:'ng-entry-options'},h('summary',{},tr('Choose items from the old Vienna Budget')),
      ...alternatives.map(row=>{
        const field=h('input',{type:'checkbox',checked:true,onchange:()=>{
          if(field.checked)excluded.delete(row.id);else excluded.add(row.id);
          refresh();
        }});
        return h('label',{class:'ng-check'},field,h('span',{},row.data.description,' · ',moneyText(cents(row.data.amount),row.data.currency)));
      }));
    const refresh=()=>{
      const {next,report}=selectiveMigration(preview,active?ledger:null,selected,excluded);
      const entry=(label,value)=>h('div',{},h('dt',{},tr(label)),h('dd',{},String(value)));
      summary.replaceChildren(h('dl',{class:'ng-restore-counts'},entry('Records to add',report.add),
        entry('Already in this workspace',report.existing),entry('Need review',report.suggested.length+report.orphaned.length+report.duplicates.length),
        entry('Possible duplicates',report.duplicates.length),entry('Kept in original archive',report.archive+extra),
        entry('Tutoring earnings',sums(ledger.records,'income_entry')+' → '+sums(next.records,'income_entry')),
        entry('Individual expenses',sums(ledger.records.filter(row=>!isSnapshotSettlement(row)),'expense')+' → '+
          sums(next.records.filter(row=>!isSnapshotSettlement(row)),'expense'))));
      items.replaceChildren(...[
        ...report.suggested.map(row=>[row,'Suggested classification: Special Expense']),
        ...report.orphaned.map(row=>[row,'Historical student link unavailable']),
        ...report.duplicates.map(row=>[row,'Possible duplicate kept outside this import']),
      ].map(([row,label])=>h('p',{class:'ng-caption'},row.data.description,' · ',tr(label))));
      details.hidden=!items.childElementCount;
      listBudget.hidden=!selected.has('vienna')||!alternatives.length;
    };
    const submit=button(tr('Save selected data'),async()=>{
      submit.disabled=true;modal.dataset.applying='true';error.textContent='';
      try{
        if(expected!==ledger.revision)throw Error('Current records changed. Preview the backup again.');
        if(!preview.fromBackup&&await digest(localStorage.getItem('tutoring_data')??'')!==preview.sourceHash)
          throw Error('Legacy records changed. Preview migration again.');
        const {next}=selectiveMigration(preview,active?ledger:null,selected,excluded);
        if(active)await save(next,'Import selected Gen 1 data',expected);
        else{
          ledger=await activateMigration({...preview,next},localStorage,{selective:true});
          migrationRequired=false;markActive();channel?.postMessage(ledger.revision);render();discoverRates();
        }
        delete modal.dataset.applying;await close(pageHeading());
        onboarding('history');
        showUndo(expected,'Selected Gen 1 data saved.');
      }catch(problem){error.textContent=tr(problem.message);error.scrollIntoView({block:'nearest'});}
      finally{delete modal.dataset.applying;submit.disabled=false;}
    },'primary');
    modal.append(h('p',{class:'ng-caption'},tr('Choose what enters your workspace. The original backup stays on this device.')),
      checkboxes,listBudget,summary,details,error,h('footer',{class:'ng-scoped-apply ng-restore-footer'},
        submit,button(tr('Back'),async()=>{await close();chooseLegacyBackup({kind:'gen1'});})));
    refresh();
  },{quick:true});
}

function reviewImportedExpenses() {
  const revision=ledger.revision;
  const records=ledger.records.filter(row=>row.origin&&row.entity==='expense'&&row.origin.path?.startsWith('expenses/'));
  transferDialog(tr('Review imported Gen 1 data'),(modal,close)=>{
    const filter=h('select',{},h('option',{value:'review'},tr('Needs classification')),
      h('option',{value:'all'},tr('All imported expenses')));
    const list=h('div',{class:'ng-migration-groups'});
    const details=h('output',{role:'status',class:'ng-caption'});
    const edits=new Map();
    const redraw=()=>{
      const visible=filter.value==='all'?records:records.filter(row=>!isSnapshotSettlement(row)&&!row.data.type);
      list.replaceChildren(...visible.map(row=>{
        const snapshot=isSnapshotSettlement(row);
        const current=edits.get(row.id)??expenseClassification(ledger,row)??'';
        const select=h('select',{},...[
          ['',tr('Needs classification')],['SPECIAL',tr('Special Expense')],['GENERAL',tr('General Expense')],
          ...(!row.data.budget_item_id&&!row.data.trip_id&&!row.data.included_in_general_id&&!row.representedBy?[['ARCHIVE',tr('Archive only')]]:[]),
        ].map(([value,label])=>h('option',{value,selected:value===current},label)));
        select.addEventListener('change',()=>edits.set(row.id,select.value));
        return h('div',{class:'ng-migration-review-row'},h('strong',{},row.data.description),
          h('small',{},row.data.date??'',' · ',recordAmount(row)),
          snapshot?h('span',{},tr('Monthly summary · archive only')):entryField('Expense classification',select));
      }));
      if(!visible.length)list.append(h('p',{class:'ng-caption'},tr('No imported expenses in this view.')));
    };
    filter.addEventListener('change',redraw);
    const saveButton=button(tr('Save classifications'),async()=>{
      if(!edits.size){await close();return;}
      saveButton.disabled=true;modal.dataset.applying='true';
      try{
        const next=clone(ledger),classes=next.settings.legacy_expense_classes??={};
        for(const [id,value] of edits){if(value)classes[id]=value;else delete classes[id];}
        await save(next,'Review imported expense classifications',revision);
        delete modal.dataset.applying;await close();showUndo(revision,'Import classifications saved.');
      }catch(error){details.textContent=tr(error.message);}
      finally{delete modal.dataset.applying;saveButton.disabled=false;}
    },'primary');
    modal.append(h('p',{class:'ng-caption'},tr('Review imported expenses here without importing them again.')),
      entryField('Show',filter),list,details,h('footer',{class:'ng-scoped-apply'},saveButton));
    redraw();
  },{quick:true});
}
function render({preserveUndo=false,deferHomeEntrance=false}={}) {
  if(!ledger) return;
  fxPresentationPending=false;
  refreshUndo();
  if(ledger.settings.theme)applyTheme(ledger.settings.theme);
  const lang=ledger.settings.language??'en';
  root.lang=lang;dialog.lang=lang;
  for(const item of document.querySelectorAll('[data-ng-label]')) {
    const label=tr(item.dataset.ngLabel==='Pre-departure'?'Prep':item.dataset.ngLabel);
    (item.querySelector('.ng-nav-label')??item).textContent=label;
    const short=item.querySelector('.ng-nav-short');
    if(short)short.textContent=tr('Prep');
    item.setAttribute('aria-label',label);
  }
  renderedModel=displayModel();
  const migrationChoice=root.querySelector('#ng-migration-choice');
  const oldCloud=localStorage.getItem('firebase_config')!==null&&!ledger.revision;
  migrationChoice.hidden=!migrationRequired&&!oldCloud;
  migrationChoice.querySelector('#ng-review-migration').hidden=!migrationRequired;
  migrationChoice.querySelector('p').textContent=tr(migrationRequired?
    'Workie found records from an earlier version. Review these records or choose a Gen 1 backup. Synced records from other devices do not load automatically.':
    'This browser has a Gen 1 cloud configuration. Import a Gen 1 backup to bring those records into this workspace.');
  releaseStageZeroFollow();
  clearStageZero();
  for(const animation of homeEntrance??[])animation.cancel();
  homeEntrance=null;
  content.replaceChildren();
  content.dataset.route=view;
  root.dataset.route=view;
  root.dataset.folio=String(view in folioTitles);
  root.querySelector('#ng-page-title').textContent=tr(folioTitles[view]??view);
  root.querySelector('.ng-compact-title').textContent=tr(folioTitles[view]??view);
  headerActions().replaceChildren();
  headerLocal().replaceChildren();
  const showLanding=!samplePreview&&!establishedWorkspace();
  root.toggleAttribute('data-stage-landing',showLanding);
  document.body.toggleAttribute('data-stage-landing',showLanding);
  if(showLanding){landing();return;}
  document.querySelector('#ng-theme')?.setAttribute('aria-label',tr('Switch light and dark appearance'));
  for(const item of document.querySelectorAll('[data-ng-view]')) item.setAttribute('aria-current',item.dataset.ngView===view?'page':'false');
  const navigation=document.querySelector('#ng-mobile-navigation');
  navigation?.style.setProperty('--v3-tab-index',tabs.indexOf(view));
  selectionIndicator(navigation,navigation?.querySelector('[aria-current=page]'),'workie-nav-indicator');
  refreshCurrencyControl();
  let reveal;
  if(view==='Home') reveal=overview(deferHomeEntrance);
  else if(view==='Settings') {
    settings();

  }
  else if(view==='Pre-departure') preDeparture();
  else renderStageZero({view,content,header:headerActions(),ledger,model:renderedModel,tripPlanningExamples:sampleAssets?.tripPlanningExamples,
    save:(next,reason)=>save(next,reason??'Save planning record'),openPayment:openBudgetPayment,editPayment:record=>edit(record.entity,record),
    deleteRecord:confirmPlanningDeletion,
    editCost:record=>edit(record.entity,record),
    cancelTrip:async record=>{
      const revision=ledger.revision;
      const {next}=await prepareBatch(ledger,JSON.stringify({protocol:'workie-transfer',version:1,batch_id:crypto.randomUUID(),
        operations:[{op:'UPDATE',entity:'trip',record_id:record.id,expected_revision:record.revision,changes:{status:'CANCELLED'}}]}));
      await save(next,'Cancel trip',revision);
      showUndo(revision,'Trip cancelled.',record.id);
    },
    tripAction:tripOpeningAction,scenarioExcluded:scenarioTrips(),toggleScenarioTrip,
    openScopedAI:tripId=>openAIImport(view==='Trips'?'trips':'budget',{tripId}),
    beforeRecordChange:leaveInlineEditor,
    prerequisite:financialPrerequisites(view==='Budget'?planPosition(renderedModel).obligations:renderedModel.obligations),
    prerequisiteFor:financialPrerequisites,
    aiAction:()=>aiImportAction(view==='Trips'?'trips':'budget',{display:'AI Import'})});
  updatePendingReferences();
  if(inlineWeekly&&!inlineWeekly.panel.isConnected&&inlineWeekly.panel.dataset.applying!=='true'){
    const host=content.querySelector(inlineWeekly.selector);
    if(host){inlineWeekly.host=host;inlineWeekly.children=[...host.childNodes];host.replaceChildren(inlineWeekly.panel);}
  }
  // A theme change or another local update must not destroy an active transaction draft.
  if(inlineEditor&&!inlineEditor.isConnected) {
    const detail=content.querySelector('.p4-detail');
    if(detail){
      for(const child of detail.children){child.hidden=true;child.setAttribute('data-inline-hidden','');}
      detail.append(inlineEditor);
    }
  }
  return reveal;
}
function sectionDisclosure(id,label,build,symbol,summaryValue=null) {
  const host=h('div',{class:'ng-secondary-body',id:'ng-section-'+id});
  const panel=h('details',{class:'ng-secondary',open:secondarySections.has(id),
    ontoggle:()=>{
      if(!panel.isConnected)return;
      if(panel.open) {
        secondarySections.add(id);
        if(!host.hasChildNodes())build(host);
      } else {
        secondarySections.delete(id);
      }
    }},h('summary',{},symbol?icon(actionIcons[symbol]??symbol):null,h('span',{},tr(label)),
      summaryValue?h('small',{class:'ng-section-value',title:summaryValue},summaryValue):null,
      icon('ChevronDown')),host);
  if(panel.open)build(host);
  return panel;
}
function editAction(label,symbol,entity,defaults={},options={}) {
  const control=actionButton(label,symbol,()=>edit(entity,null,defaults),options);
  control.dataset.editorAnchor=label;
  return control;
}
function weeklyMoney(value,{unit=true,signed=false}={}) {
  if(value===null){
    const marker=unrecordedValue(h,tr);marker.classList.add('ng-week-unknown');return marker;
  }
  if(unit&&!signed)return moneyText(value,'HKD');
  const text=new Intl.NumberFormat(ledger.settings.language==='zh-Hant'?'zh-HK':'en-HK',{
    minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:signed?'exceptZero':'auto',
  }).format(value/100);
  return h('span',{class:'ng-money','data-size':figureSize(text+' HKD')},
    h('span',{class:unit?'ng-money-unit':'ng-screen-reader'},'HKD '),text);
}
function animateSettlement(flow,previous,next,displayed) {
  if(!flow)return;
  const keys=['opening','income','settledExpense','differenceForWeek','adjustments','closing'];
  const signedKeys=['adjustments','differenceForWeek','cashChange'];
  const values=figures=>({...Object.fromEntries(keys.map(key=>[key,key==='settledExpense'&&figures.implied<0?null:figures[key]])),
    cashChange:difference(figures.closing,figures.opening),
    bar:Math.round(10000*Math.min(1,Math.max(-1,(figures.differenceForWeek??0)/Math.max(1,figures.income??0,figures.settledExpense??0))))});
  const fields=[...flow.querySelectorAll('.ng-week-number')];
  const track=flow.querySelector('.ng-week-track');
  tweenNumbers(flow,displayed??(previous?values(previous):null),values(next),current=>{
    for(const field of fields) {
      const key=field.dataset.weekNumber,value=current[key],signed=signedKeys.includes(key);
      if(field.dataset.cents===String(value))continue;
      field.dataset.cents=String(value);
      field.parentElement.dataset.negative=String(value<0);
      field.replaceChildren(weeklyMoney(value,{unit:false,signed}));
    }
    track.style.setProperty('--week-positive',Math.max(0,current.bar/10000));
    track.style.setProperty('--week-negative',Math.max(0,-current.bar/10000));
    track.dataset.signed=String(current.bar);
  });
}
function compactWeekDateRange(week) {
  const end=calendarDay(week,6);
  return new Intl.DateTimeFormat(ledger.settings.language==='zh-Hant'?'zh-HK':'en-GB',
    {day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).formatRange(
      new Date(week+'T00:00:00Z'),new Date(end+'T00:00:00Z'));
}
function weekDateRange(week) {return compactWeekDateRange(week);}
const weekEnding=end=>tr('Week ending Sunday')+' · '+compactDate(end,{day:'numeric',month:'short',year:'numeric'});
const observationDay=(end,date=today())=>date<end?date:end;
function manageWeekly(key,close,week) {
  return actionButton('History / Manage','history',async()=>{
    await close();
    settlementDetail=key;settlementWeek=week;
    openPrepTool(key);
    const panel=content.querySelector('#ng-week-detail');
    panel?.scrollIntoView({block:'nearest',behavior:reduceMotion()?'instant':'smooth'});
    panel?.focus({preventScroll:true});
  });
}
function chooseSettlementWeek(week,focusSelector='#ng-sunday-title') {
  if(week===settlementWeek||week>weekOf(today())||!leaveInlineWeekly())return;
  settlementWeek=week;
  settlementDetail='';
  render();
  const target=content.querySelector(focusSelector);
  (target&&!target.disabled?target:content.querySelector('#ng-sunday-title,#ng-weekly-title'))
    ?.focus({preventScroll:true});
}
function weeklyFormulaEditor(initial,{source=()=>ledger,onChange=()=>{}}={}) {
  const columns=[
    ['opening','Previous Sunday balance','',initial.opening],
    ['income','Weekly Income','+',initial.recordedIncome],
    ['expense','Weekly Total Expense','−',initial.recordedExpense],
    ['observed','Current Sunday balance','=',initial.observed],
  ];
  const fields=new Map();
  const select=h('select',{name:'calculate','aria-label':tr('Calculate')},
    ...[['expense','Expense'],['observed','Closing balance'],['income','Income']].map(([value,label])=>
      h('option',{value},tr(label))));
  const change=h('output',{class:'ng-equation-change','aria-live':'polite'});
  const guidance=h('p',{class:'ng-equation-tip'});
  const grid=h('div',{class:'ng-equation-edit'},...columns.map(([key,label,operator,value])=>{
    const input=h('input',{name:key,type:'text',inputmode:'decimal',autocomplete:'off',placeholder:'—',
      value:value===null?'':savingsDigits(value)});
    input.addEventListener('input',()=>{input.dataset.changed='true';});
    input.addEventListener('blur',()=>{
      const value=savingsCents(input.value);
      if(value!=null)input.value=savingsDigits(value);
    });
    const note=h('small',{class:'ng-money-state'});
    const result=h('output',{class:'ng-equation-result','aria-label':tr(label)});
    fields.set(key,{input,result,note,saved:value});
    return h('div',{class:'ng-equation-cell','data-term':key},
      h('span',{class:'ng-equation-symbol','aria-hidden':'true'},operator),
      h('label',{class:'ng-monetary-input'},h('span',{},tr(label)),input,result,note));
  }));
  const node=h('section',{class:'ng-equation-editor'},
    h('header',{},h('strong',{},'HKD'),h('label',{},tr('Calculate'),select)),grid,
    h('div',{class:'ng-equation-foot'},h('span',{},tr('Weekly change')),change),guidance);
  function read(strict=false){
    const draft={derive:select.value};
    for(const [key,{input}] of fields){
      if(key===draft.derive)continue;
      const value=savingsCents(input.value);
      const invalid=value===undefined||value!==null&&['income','expense'].includes(key)&&value<0;
      input.setAttribute('aria-invalid',String(invalid));
      if(invalid&&strict){input.focus();throw Error('Enter a valid amount with up to two decimal places.');}
      draft[key]=invalid?null:value;
    }
    return draft;
  }
  function refresh(){
    const opening=fields.get('opening').input;
    if(!opening.dataset.changed){
      const amount=weeklyFormula(source(),initial.end).opening;
      opening.value=amount===null?'':savingsDigits(amount);
    }
    const draft=read();
    const {derive}=draft;
    const plan=weeklyFormula(source(),initial.end,today(),{...draft,[derive]:null});
    const derived=derive==='observed'?plan.closing:plan[derive];
    for(const [key,{input,result,note,saved}] of fields){
      input.hidden=input.disabled=key===derive;
      result.hidden=key!==derive;
      if(key===derive){
        result.textContent=derived===null?'—':savingsDigits(derived);
        note.textContent=tr(derived===null?'Waiting for amounts':'Calculated');
      }else{
        note.textContent=tr(draft[key]===null?'Enter amount':draft[key]!==saved?
          saved===null?'Entered':'Edited':key==='opening'&&initial.openingEstimated?'Estimated':'Saved');
      }
    }
    change.textContent=plan.change===null?'—':(plan.change>0?'+':'')+savingsDigits(plan.change);
    const saved=fields.get(derive).saved;
    guidance.textContent=plan.general<0?tr('Total Expense is below your recorded Special Expenses.'):
      derive==='expense'&&derived!==null&&saved!==null&&saved!==derived?
        tr('Replaces saved expense total')+' · '+savingsDigits(saved):
      derive==='observed'?tr('Calculated balances stay estimates until you record the Sunday balance.'):
      derive==='income'&&saved!==null&&derived!==null&&saved!==derived?
        tr('Review the recorded receipts before replacing the saved income total.'):
        plan.special>0?tr('Includes Special Expenses')+' · '+savingsDigits(plan.special):'';
  }
  node.addEventListener('input',()=>{refresh();onChange();});
  refresh();
  return {node,read,refresh,field:key=>fields.get(key).input};
}
function editWeeklyFormula(report,key,anchor=key) {
  let base=ledger.revision;
  transferDialog(tr('Weekly figures'),(modal,close)=>{
    modal.classList.add('ng-task-surface','ng-formula-surface');
    if(modal.matches('.ng-inline-weekly'))inlineWeekly.rebasePresentation=(from,to)=>{if(base===from)base=to;};
    const editor=weeklyFormulaEditor(report);
    const form=h('form',{class:'ng-entry-form',id:'ng-reconcile-week'},
      h('p',{class:'ng-task-context'},weekDateRange(report.week)+' · '+tr('Hong Kong time')),editor.node);
    const error=h('p',{class:'ng-entry-error',role:'alert'});
    const submit=h('button',{type:'submit',form:form.id,class:'ng-button primary'},tr('Save weekly figures'));
    const observation=report.end<=today()?button(tr('Save balance only'),async()=>{
      const value=editor.read().observed;
      if(value==null){error.textContent=tr('Enter the current Sunday balance.');editor.field('observed').focus();return;}
      observation.disabled=true;submit.disabled=true;modal.dataset.applying='true';error.textContent='';
      try{
        if(base!==ledger.revision)throw Error('Records changed. Reopen this week to review the latest amounts.');
        const next=clone(ledger);
        if(!saveSundaySavings(next.settings,report.end,value))throw Error('No balance changes to save.');
        await save(next,'Save Sunday balance '+report.end,base);
        delete modal.dataset.applying;await close();showUndo(base,'Sunday balance saved.');
      }catch(problem){error.textContent=tr(problem.message);}
      finally{delete modal.dataset.applying;observation.disabled=false;submit.disabled=false;}
    }):null;
    if(observation){
      const showObservation=()=>{observation.hidden=editor.field('observed').disabled;};
      editor.node.addEventListener('change',showObservation);showObservation();
    }
    form.append(error);
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(submit.disabled)return;
      submit.disabled=true;modal.dataset.applying='true';error.textContent='';
      try{
        if(base!==ledger.revision)throw Error('Records changed. Reopen this week to review the latest amounts.');
        const {next}=reconcileWeeklyInputs(ledger,report.end,editor.read(true));
        await save(next,'Reconcile week '+report.end,base);
        delete modal.dataset.applying;
        await close(content.querySelector('[data-entry-anchor="'+anchor+'"]')??undefined);
        showUndo(base,'Week saved.');
      }catch(problem){error.textContent=tr(problem.message);}
      finally{delete modal.dataset.applying;submit.disabled=false;}
    });
    modal.append(form,h('footer',{class:'ng-scoped-apply'},button(tr('Cancel'),()=>void close()),observation??null,submit));
    requestAnimationFrame(()=>{
      const input=editor.field(key==='closing'?'observed':key);
      if(input&&!input.disabled)input.focus({preventScroll:true});
    });
  },{quick:true,inlineHost:view==='Pre-departure'?content.querySelector('.ng-week-formula-content'):null});
}
function formulaDetails(label,rows,links=[]){
  transferDialog(tr(label),(modal,close)=>{
    modal.classList.add('ng-task-surface','ng-calculation-sheet');
    modal.append(h('dl',{class:'ng-calculation-lines'},...rows.map(([name,value])=>h('div',{},h('dt',{},tr(name)),h('dd',{'data-cents':value},moneyText(value))))),
      links.length?h('div',{class:'ng-calculation-links'},...links.map(([name,open])=>button(tr(name),async()=>{await close();open();},'tertiary'))):null,
      h('footer',{class:'ng-scoped-apply'},button(tr('Close'),()=>void close())));
  },{quick:true});
}
function weeklyFormulaPanel(report,settlement) {
  const {week,end,opening,closing,observed,income,expense,recordedIncome,recordedExpense,reconciliation,general}=report;
  const term=(key,label,value,status,open=null)=>h(open?'button':'div',{type:open?'button':null,
    class:'ng-formula-term'+(open?' ng-formula-edit':''),'data-entry-anchor':open?key:null,'data-formula':key,
    'data-cents':value,onclick:open,'aria-label':open?tr(value===null?'Add':'Edit')+' '+tr(label):null,'aria-haspopup':open&&view!=='Pre-departure'?'dialog':null},
    h('span',{},h('strong',{},tr(label)),status?h('small',{},tr(status)):null),
    h('span',{class:'ng-formula-value'},h('span',{class:'ng-formula-main'},value===null?h('span',{class:'ng-amount-empty','aria-label':tr('Amount missing')},'—'):
      weeklyMoney(value,{unit:false})),
      h('span',{class:'ng-formula-icon','aria-hidden':'true'},open?icon(value===null?'Plus':'Pencil'):null),
      key==='expense'&&value!==null&&report.special!==null&&report.special>0?
        h('small',{class:'ng-formula-expense-included','data-included-special':report.special},tr('Includes Special Expenses')+' ',weeklyMoney(report.special,{unit:false})):null));
  const {change,estimatedChange}=report;
  const sundayOccurred=end<=today();
  const editTerm=key=>{
    if(sundayOccurred)return editWeeklyFormula(report,key);
    if(key==='income')return recordWeeklyIncome(report);
    if(key==='expense')return recordWeeklyExpense(report);
    if(key==='opening')chooseSettlementWeek(calendarDay(week,-7));
  };
  const complete=[opening,income,expense,closing].every(value=>value!==null);
  const empty=[opening,income,expense,closing].every(value=>value===null);
  const review=Boolean(reconciliation)||general<0||report.inferExpense<0||report.ambiguousIncome||report.missingRates||
    report.incomeTotal!==null&&report.actualIncome>report.incomeTotal||report.inferIncome<0;
  const action=review?'Review figures':complete&&observed===null&&end<=today()?'Confirm Sunday balance':null;
  const actionTarget=opening===null?'opening':income===null?'income':expense===null?'expense':review?'expense':'closing';
  const arrow=(direction,label,iconName,offset)=>{
    const control=actionButton(label,iconName,()=>chooseSettlementWeek(calendarDay(week,offset),
      '[data-prep-week='+direction+']'),{only:true});
    control.dataset.prepWeek=direction;
    control.disabled=offset>0&&week>=weekOf(today());
    return control;
  };
  return h('section',{class:'ng-weekly ng-weekly-formula','aria-labelledby':'ng-sunday-title','data-sunday':end},
    h('header',{class:'ng-week-heading'},h('div',{},
      h('h2',{id:'ng-sunday-title',tabindex:'-1'},tr('Weekly balance')),
      h('p',{class:'ng-caption'},tr('Week {number}').replace('{number}',isoWeek(week))+' · '+tr('Hong Kong time'))),
      h('nav',{class:'ng-week-controls ng-prep-week-nav','aria-label':tr('Weekly navigation')},
        arrow('previous','Previous week','ChevronLeft',-7),
        h('time',{datetime:week},weekDateRange(week)),
        arrow('next','Next week','ChevronRight',7))),
    h('div',{class:'ng-week-formula-content'},h('div',{class:'ng-formula-equation ng-equation-read','data-state':empty?'empty':complete?'complete':'partial'},
      h('small',{class:'ng-formula-unit'},'HKD'),
      term('opening','Previous Sunday Balance',opening,report.openingEstimated?'Estimated':null,
        sundayOccurred&&!report.openingEstimated?()=>editTerm('opening'):null),
      term('income','Weekly Income',income,income===null?'':recordedIncome===null?'Calculated':'Saved',income===null||recordedIncome!==null?()=>editTerm('income'):null),
      term('expense','Weekly Total Expense',expense,expense===null?'':recordedExpense===null?'Calculated':'Saved',expense===null||recordedExpense!==null?()=>editTerm('expense'):null),
      expense!==null?h('button',{type:'button',class:'ng-week-explain','data-week-calculation':'expense',onclick:()=>formulaDetails('Weekly Total Expense',[
        ['General Expense',report.general],['+ '+tr('Special Expenses'),report.special],['= '+tr('Weekly Total Expense'),expense]],
        [['Expense records',()=>{const target=content.querySelector('[data-record-group=expenses]')??content.querySelector('.ng-formula-records');target?.scrollIntoView({block:'start',behavior:'smooth'});} ]])},tr('View calculation'),icon('ChevronRight')):null,
      term('closing','Current Sunday Balance',closing,reconciliation?'Needs review':settlement,
        sundayOccurred?()=>editTerm('closing'):null),
      change===null?null:h('div',{class:'ng-sunday-change ng-formula-change','data-sign':change<0?'negative':change>0?'positive':'zero'},
        h('span',{class:'ng-change-label'},tr('Weekly change'),estimatedChange?h('small',{},tr('Estimated')):null),
        h('span',{class:'ng-change-amount'},change!==0?icon(change<0?'ArrowDownRight':'ArrowUpRight'):null,weeklyMoney(change,{unit:false,signed:true}))),
      empty?h('p',{class:'ng-caption ng-prep-start'},tr('Start with a Sunday balance, then complete the week.')):null,
      action?h('div',{class:'ng-equation-links'},actionButton(action,review?'Pencil':'Plus',()=>editTerm(actionTarget))):null),
    reconciliation?h('p',{class:'ng-week-changed',role:'status'},tr('Entered figures differ by')+' ',weeklyMoney(Math.abs(reconciliation)),
      ' · ',button(tr('Review total expense'),()=>editTerm('expense'))):null,
    general<0?h('p',{class:'ng-week-changed',role:'status'},tr('Special Expenses exceed the weekly total by')+' ',weeklyMoney(-general),
      ' · ',button(tr('Review total expense'),()=>editTerm('expense'))):null,
    report.inferExpense<0?h('p',{class:'ng-week-changed'},tr('The Sunday balance exceeds opening savings plus weekly income.'),' ',
      button(tr('Review income'),()=>recordWeeklyIncome(report))):null,
    report.missingRates?h('p',{class:'ng-week-changed'},tr('A received or spent amount needs a dated exchange rate.'),' ',
      button(tr('Exchange rates'),()=>showSection('Settings','exchange-rates'))):null,
    report.ambiguousIncome||report.incomeTotal!==null&&report.actualIncome>report.incomeTotal||report.inferIncome<0?
      h('p',{class:'ng-week-changed'},tr('Review the weekly income and recorded receipts.'),' ',
        button(tr('Review income'),()=>recordWeeklyIncome(report))):null));
}
function openSundayHistory(end,history,focusDate=null) {
  const last=latestSunday();
  const dates=[...new Set([...history.map(row=>row.end),...Object.keys(ledger.settings.weekly_formula_incomes??{}),
    ...Object.keys(ledger.settings.weekly_formula_expenses??{}),...Array.from({length:8},(_,index)=>calendarDay(last,-7*index)),
    ...(focusDate&&focusDate<=last?[focusDate]:[])])].sort();
  transferDialog(tr('Weekly history'),(modal,close)=>mountWeeklyLedger(modal,close,{dates,
    focusDate:focusDate??(end<=last?end:last)}),{quick:true});
}

function weeklySettlementPanel() {
  const report=weeklySettlement(ledger,settlementWeek);
  const {week,confirmed,preceding,observation,end}=report;
  const figures=settlementView(weeklyWithDraft(settlementWeek));
  const {opening,income,settledExpense,differenceForWeek,adjustments,discrepancy}=figures;
  const strip=h('div',{class:'ng-week-controls'},
    actionButton('Previous week','ChevronLeft',()=>chooseSettlementWeek(calendarDay(week,-7)),{only:true}),
    h('time',{datetime:week},weekDateRange(week)),
    actionButton('Next week','ChevronRight',()=>chooseSettlementWeek(calendarDay(week,7)),{only:true}));
  strip.lastElementChild.disabled=week>=weekOf(today());
  const number=(key,value)=>h('span',{class:'ng-week-number','data-week-number':key},
    weeklyMoney(value,{unit:false,signed:['adjustments','differenceForWeek','cashChange'].includes(key)}));
  const details=(key,label,value)=>{
    const metric=key==='expense'?'settledExpense':key;
    return h('button',{type:'button',class:'ng-week-term','aria-haspopup':'dialog',
      'data-week-value':metric,'data-entry-anchor':key,onclick:()=>key==='income'?recordWeeklyIncome(report):recordWeeklyExpense(report)},
    h('span',{class:'ng-week-amount-label'},tr(label),icon('Plus')),
    number(metric,value),
    key==='expense'?h('small',{class:'ng-week-expense-basis',hidden:figures.observed===null&&!discrepancy},
      tr(figures.observed===null?'Settled total':'Implied total')):null);
  };
  const equation=h('div',{class:'ng-week-equation'},details('income','Income',income),h('b',{'aria-hidden':'true'},'−'),
    details('expense','Expense',settledExpense),h('b',{'aria-hidden':'true'},'='),
    h('div',{class:'ng-week-term ng-week-net','data-week-value':'differenceForWeek','data-negative':String(differenceForWeek<0)},
      h('span',{class:'ng-week-amount-label'},tr('Weekly difference')),number('differenceForWeek',differenceForWeek)));
  const comparison=h('div',{},settlementComparison(figures,Boolean(confirmed&&!observation)));
  const variance=h('small',{class:'ng-week-variance'});
  const earlier=ledger.settings.weekly_observation_history?.[week]??[];
  const reconciliation=h('details',{class:'ng-week-bridge'},h('summary',{},
    h('span',{},icon('ChevronDown'),tr('Reconciliation')),variance),comparison,
    report.changed?h('p',{class:'ng-caption'},tr('Current recorded expenses')+' · ',weeklyMoney(report.expense),
      ' · '+tr('Current income')+' · ',weeklyMoney(report.income)):null,
    earlier.length?h('section',{class:'ng-week-movements'},h('h3',{},tr('Earlier savings observations')),
      ...earlier.map(row=>h('div',{class:'ng-week-bridge-row'},h('time',{datetime:row.as_of},compactDate(row.as_of)),
        weeklyMoney(row.amount)))):null,
    report.rows.adjustments.length||report.rows.neutral.length?h('div',{class:'ng-week-movements'},
      h('h3',{},tr(report.changed?'Current cash movements':'Other cash movements')),
      ...[...report.rows.adjustments,...report.rows.neutral].map(entry=>h('div',{class:'ng-week-bridge-row'},
        h('span',{},entry.record.data.description),entry.kind==='savings'||entry.kind==='transfer'?
          h('small',{},tr('Internal movement')):weeklyMoney(entry.cents,{signed:true})))):null);
  const detail=settlementDetail?weeklyTransactionList(weeklySettlement(ledger,week,{asOf:end}),settlementDetail):null;
  const status=h('small',{class:'ng-week-state'});
  const note=h('p',{class:'ng-observation-note','aria-live':'polite'});
  const original=observation?.amount??confirmed?.closing??null;
  const input=h('input',{name:'observed-savings',type:'text',inputmode:'decimal',autocomplete:'off',
    'aria-label':tr('This week’s savings in Hong Kong dollars'),'aria-describedby':'ng-observation-note',
    value:savingsDrafts.get(week)??(original===null?'':savingsDigits(original))});
  note.id='ng-observation-note';
  const submit=h('button',{type:'submit',class:'ng-button primary ng-action-control ng-observation-save','aria-label':tr('Save savings observation'),
    title:tr('Save savings observation'),disabled:true},icon('Check'),h('span',{},tr('Save')));
  let displayed=figures,edited=savingsDrafts.has(week);
  const amountFromInput=()=>savingsCents(input.value);
  const present=(next,observed,isDraft)=>{
    animateSettlement(flow,edited?displayed:null,next);
    displayed=next;
    input.placeholder=next.closing===null?tr('Enter savings'):savingsDigits(next.closing);
    status.textContent=tr(observed?'Provisional observation':confirmed&&!isDraft?'Confirmed Sunday closing':'Calculated estimate');
    const basis=equation.querySelector('.ng-week-expense-basis');
    basis.hidden=next.observed===null&&!next.discrepancy;
    basis.textContent=tr(next.observed!==null?'Implied total':'Settled total');
    variance.replaceChildren(...(next.discrepancy&&next.implied>=0?[weeklyMoney(next.discrepancy,{unit:false,signed:true}),' '+tr('unmatched')]:[]));
    comparison.replaceChildren(settlementComparison(next,Boolean(confirmed&&!observed&&!isDraft)));
    const value=amountFromInput(),invalid=edited&&value===undefined;
    if(invalid)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');
    note.textContent=tr(invalid?'Enter an amount with up to two decimal places.':
      next.implied<0?'Savings exceed the recorded inflows. Review the unexplained difference.':
      observed?(isDraft?'Save this observation':tr('Observed on')+' '+compactDate(observation.as_of)):!confirmed&&!edited?'Enter actual savings to infer expenses.':'');
    const sameObservation=value===original&&(!observation||observation.as_of===observationDay(end));
    submit.disabled=invalid||!edited||sameObservation||value===null&&!observation;
  };
  const savings=h('form',{class:'ng-week-balance ng-week-closing',onsubmit:async event=>{
    event.preventDefault();
    if(submit.disabled)return;
    const value=amountFromInput(),revision=ledger.revision;
    if(value===undefined)return;
    submit.disabled=true;
    await run(async()=>{
      const next=clone(ledger),observations=next.settings.weekly_observations??={};
      if(value===null)delete observations[week];
      else {
        const date=observationDay(end);
        if(observation?.as_of!==date)retainWeeklyObservation(next.settings,week,observation);
        observations[week]={amount:value,as_of:date};
      }
      const draft=savingsDrafts.get(week);savingsDrafts.delete(week);
      try {await save(next,value===null?'Clear savings observation':'Save savings observation',revision,{previousWeek:displayed});}
      catch(error){savingsDrafts.set(week,draft);throw error;}
      showUndo(revision,value===null?'Savings observation cleared.':'Savings observation saved.');
      content.querySelector('[name="observed-savings"]')?.focus({preventScroll:true});
    });
    if(submit.isConnected)submit.disabled=false;
  }},
  h('div',{class:'ng-observation-head'},h('label',{for:'ng-actual-savings'},tr('This week’s savings')),status),
  h('div',{class:'ng-observation-entry'},input,submit),note);
  input.id='ng-actual-savings';
  input.addEventListener('input',()=>{
    edited=true;
    savingsDrafts.set(week,input.value);
    const value=amountFromInput();
    const next=value===undefined?displayed:weeklySettlement(ledger,week,{observed:value,entered:null,preview:true});
    present(next,value!==null&&value!==undefined,true);
  });
  const flow=h('div',{class:'ng-week-flow'},
    h('div',{class:'ng-week-balance ng-week-opening'},
      h('div',{},h('span',{},tr(preceding?'Last week’s closing savings':'Starting savings')),
        h('small',{},'HKD · '+tr(preceding?'Previous confirmed settlement':report.openingPoint?.source==='IMPORTED'?
          'Imported historical record':'Initial balance'),report.openingPoint&&!preceding?' · '+compactDate(report.from):null)),
      h('strong',{'data-week-value':'opening','data-negative':String(opening<0)},number('opening',opening))),
    equation,h('div',{class:'ng-week-track','aria-hidden':'true'},h('i',{'data-side':'negative'}),h('i',{'data-side':'positive'})),
    adjustments||adjustments===null?h('div',{class:'ng-week-other','data-week-value':'adjustments','data-negative':String(adjustments<0)},
      tr('Other cash movements'),' ',number('adjustments',adjustments),
      h('small',{},' · '+tr('Opening-to-closing change')+' ',number('cashChange',difference(figures.closing,figures.opening)))):null,savings);
  present(figures,edited?amountFromInput()!=null:Boolean(observation),edited);
  return h('section',{class:'ng-weekly','aria-labelledby':'ng-weekly-title','data-week-of':week},
    h('header',{class:'ng-week-heading'},
      h('h2',{id:'ng-weekly-title',tabindex:'-1'},tr('Weekly settlement')),
      h('div',{class:'ng-week-toolbar'},strip,actionButton('Settlement history','History',openSettlementHistory,{only:true}))),
    opening===null?h('div',{class:'ng-week-first'},
      h('h3',{},tr('Start with your savings')),
      h('p',{class:'ng-caption'},tr('Enter a known balance and its effective date to start your weekly calculation.')),
      h('div',{class:'ng-actions'},actionButton('Start with my savings','Wallet',()=>openOpening(week),{kind:'primary'}),
        actionButton('Add past weeks','CalendarDays',openSettlementHistory),
        actionButton('Restore Gen 1 data','import',chooseLegacyBackup)),
      h('div',{class:'ng-actions'},actionButton('New income','income',()=>recordWeeklyIncome(report)),
        actionButton('New expense','expense',()=>recordWeeklyExpense(report))),detail):flow,
    report.changed?h('p',{class:'ng-week-changed',role:'status'},icon('CircleAlert'),tr('Records changed since confirmation.')):null,
    opening===null?null:h('div',{class:'ng-week-actions'},actionButton(confirmed?'Review settlement':end>today()?'Settlement details':'Settle week',
      'CheckCheck',()=>openSettlementEditor(week),{kind:confirmed?'secondary':'primary'}),
      preceding?actionButton('Review previous settlement','Pencil',()=>openSettlementEditor(calendarDay(week,-7)),{only:true}):
        confirmed?null:actionButton('Edit opening savings','Pencil',()=>openOpening(week),{only:true}),reconciliation),
    opening===null?null:detail);
}
function openOpening(week) {
  const initial=weeklySettlement(ledger,week);
  const legacy=ledger.legacy?JSON.parse(ledger.legacy.raw):null;
  const imported=cents(legacy?.INITIAL_AMOUNT);
  transferDialog(tr('Opening savings'),(modal,close)=>{
    const figure=h('input',{name:'opening_amount',type:'text',inputmode:'decimal',required:true,
      value:initial.opening===null?'':savingsDigits(initial.opening)});
    const date=h('input',{name:'effective_date',type:'date',max:today(),required:true,value:initial.openingPoint?.as_of??week});
    let origin=initial.openingPoint?.source??'INITIAL';
    figure.addEventListener('input',()=>{origin='INITIAL';});
    const panel=h('form',{class:'ng-entry-form'},entryField('Known savings (HKD)',figure),entryField('Effective date',date),
      h('p',{class:'ng-caption'},tr('This sets your starting savings on that date. It does not add income.')),
      imported===null?null:button(tr('Use imported starting amount'),()=>{
        figure.value=savingsDigits(imported);origin='IMPORTED';figure.focus();
      }));
    entrySubmit(panel,modal,close,'Save opening savings',async current=>{
      const value=savingsCents(figure.value),selected=weekOf(date.value);
      if(!Number.isSafeInteger(value)||date.value>today())throw Error('Enter a valid starting amount and effective date.');
      const selectedReport=weeklySettlement(current,selected);
      if(selectedReport.preceding)throw Error('This week starts from a previous confirmed settlement. Review that settlement first.');
      if(selectedReport.confirmed)throw Error('Review the confirmed settlement to correct its opening.');
      const next=clone(current);
      (next.settings.weekly_openings??={})[selected]={amount:value,as_of:date.value,source:origin};
      settlementWeek=selected;
      return {next,reason:'Set opening savings '+selected,message:'Opening savings saved.'};
    },'opening');
    modal.append(panel);
  },{quick:true});
}
function savingsDigits(value) {
  return new Intl.NumberFormat('en-HK',{minimumFractionDigits:2,maximumFractionDigits:2}).format(value/100);
}
function savingsCents(value) {
  const text=value.trim();
  if(text==='')return null;
  if(!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{0,2})?$/.test(text))return undefined;
  const cents=Math.round(Number(text.replaceAll(',',''))*100);
  return Number.isSafeInteger(cents)?cents:undefined;
}
function weeklyWithDraft(week) {
  const value=savingsDrafts.get(week);
  const observed=value===undefined?undefined:savingsCents(value);
  return weeklySettlement(ledger,week,observed===undefined?{}:{observed,entered:null,preview:true});
}
function settlementComparison(figures,confirmed=false) {
  const {expense,implied,entered,discrepancy,calculated,adjustments}=figures;
  const row=(label,value,signed=false)=>h('div',{},h('dt',{},tr(label)),h('dd',{},weeklyMoney(value,{signed})));
  return h('div',{class:'ng-settlement-review'},
    h('dl',{},row('Recorded expenses',expense),
      implied===null?null:row('Implied expenses',implied),entered===null?null:row('Entered weekly expense',entered),
      discrepancy?row(confirmed?'Confirmed expense adjustment':'Expense adjustment',discrepancy,true):null,
      adjustments?row('Other cash movements',adjustments,true):null,
      discrepancy?row('Closing from records',calculated):null),
    discrepancy?h('p',{class:'ng-caption'},tr('The expense difference is still unmatched to transactions.')):null);
}
function openSettlementHistory() {
  transferDialog(tr('Settlement history'),(modal,close)=>{
    modal.classList.add('ng-settlement-sheet');
    const chosen=h('input',{type:'date',name:'historical_week',max:today(),value:settlementWeek,required:true});
    modal.append(h('form',{class:'ng-entry-form',onsubmit:async event=>{
      event.preventDefault();
      if(!chosen.value||chosen.value>today())return;
      await close();chooseSettlementWeek(weekOf(chosen.value));
    }},entryField('Choose a date in the week',chosen),h('button',{type:'submit',class:'ng-button primary'},tr('Open selected week'))));
    const dates=weeklyHistory(ledger).map(row=>row.week).reverse();
    modal.append(dates.length?h('ul',{class:'ng-week-history'},...dates.map(week=>{
      const versions=ledger.settings.weekly_settlements?.[week]??[];
      const report=weeklySettlement(ledger,week);
      return h('li',{},h('button',{type:'button',class:'ng-study-row',onclick:async()=>{await close();chooseSettlementWeek(week);}},
        icon('CalendarDays'),h('span',{},h('strong',{},weekDateRange(week)),
          h('small',{},versions.length>1?versions.length+' '+tr('versions'):tr(versions.length?'Confirmed':report.observation?'Observed':'Estimate'))),
        weeklyMoney(versions.at(-1)?.closing??report.closing),icon('ChevronRight')),
        versions.length>1?h('ul',{class:'ng-week-versions'},...versions.map((row,index)=>
          h('li',{},h('details',{class:'ng-week-bridge'},h('summary',{},
            h('span',{},icon('ChevronDown'),tr(index?'Correction':'Original confirmation')),
            weeklyMoney(row.closing)),
          h('p',{class:'ng-caption'},new Intl.DateTimeFormat(ledger.settings.language==='zh-Hant'?'zh-HK':'en-HK',
            {timeZone:workZone,dateStyle:'medium',timeStyle:'short'}).format(new Date(row.confirmed_at))),
          settlementComparison(settlementView({confirmed:row}),true))))):null);
    })):h('p',{class:'ng-caption'},tr('Confirmed weeks appear here.')));
  });
}
function openSettlementEditor(week) {
  const initial=weeklyWithDraft(week),revision=ledger.revision;
  const midweek=initial.observation&&initial.observation.as_of<initial.end?initial.observation:null;
  const value=cents=>cents===null?'':(cents/100).toFixed(2);
  transferDialog(tr(initial.confirmed?'Review weekly settlement':'Confirm weekly settlement'),(modal,close)=>{
    modal.classList.add('ng-settlement-sheet');
    const field=(name,label,initialValue,attributes={})=>h('label',{class:'ng-field'},h('span',{},tr(label)),
      h('input',{type:'number',name,step:'.01',inputmode:'decimal',value:value(initialValue),...attributes}));
    const opening=field('opening','Opening savings (HKD)',initial.opening,{readOnly:Boolean(initial.preceding)});
    const expense=field('entered','Weekly expense (HKD)',initial.entered,{min:0,placeholder:value(initial.expense)});
    const actual=field('observed','Actual closing savings (HKD)',midweek&&!initial.preview?null:initial.observed);
    let mode=initial.observed===null?'expense':'balance';
    const options=segments('settlement-mode','Settlement method',[['expense','Weekly expense'],['balance','Closing savings']],mode,key=>{
      mode=key;refresh();
    });
    const summary=h('div',{class:'ng-settlement-preview'}),error=h('p',{role:'alert',class:'ng-entry-error'});
    const note=h('textarea',{name:'settlement_note',rows:2,maxlength:2000},initial.confirmed?.note??'');
    const dependencies=h('div',{class:'ng-week-dependent','aria-live':'polite'});
    const hint=h('p',{class:'ng-caption ng-settlement-hint'},tr('Leave weekly expense blank to use recorded expenses.'));
    const submit=h('button',{type:'submit',class:'ng-button primary'},tr(initial.confirmed?'Confirm correction':'Confirm settlement'));
    const read=()=>{
      const parse=control=>control.value===''?null:Math.round(Number(control.value)*100);
      return weeklySettlement(ledger,week,{opening:parse(opening.lastElementChild),
        entered:mode==='expense'?parse(expense.lastElementChild):null,observed:mode==='balance'?parse(actual.lastElementChild):null});
    };
    const openingOnly=!initial.preceding&&!initial.confirmed?button(tr('Save opening only'),async()=>{
      if(openingOnly.disabled)return;
      openingOnly.disabled=true;
      try {
        const next=clone(ledger);
        const openings=next.settings.weekly_openings??={};
        openings[week]=initial.openingPoint?{...initial.openingPoint,amount:read().opening}:read().opening;
        await save(next,'Set opening savings '+week,revision);
        await close();
        showUndo(revision,'Opening savings saved.');
      } catch(problem){error.textContent=tr(problem.message);refresh();}
    }):null;
    const refresh=()=>{
      const report=read();
      expense.hidden=expense.lastElementChild.disabled=mode!=='expense';
      actual.hidden=actual.lastElementChild.disabled=mode!=='balance';
      hint.hidden=mode!=='expense';
      const missingActual=mode==='balance'&&report.observed===null;
      closingResult.replaceChildren(weeklyMoney(missingActual?null:report.closing));
      detail.replaceChildren(settlementComparison(report));
      notice.replaceChildren(...(report.discrepancy?[weeklyMoney(report.discrepancy,{signed:true}),' '+tr('unmatched')]:[]));
      alert.textContent=report.implied!==null&&report.implied<0?tr('Negative implied expenses. Check receipts and other cash movements.'):'';
      const impacts=initial.confirmed?dependentSettlements(ledger,week,report.closing):[];
      dependencies.replaceChildren(...(impacts.length?[h('p',{class:'ng-caption'},
        tr('Later confirmed weeks stay saved and will need review. These are the revised closing amounts.')),
      h('ul',{},...impacts.map(row=>h('li',{},compactDate(calendarDay(row.week,6))+' · ',
        weeklyMoney(row.before),' → ',weeklyMoney(row.after))))]:[]));
      submit.disabled=report.end>today()||report.calculated===null||report.closing===null||missingActual||report.implied!==null&&report.implied<0;
      if(openingOnly)openingOnly.disabled=!Number.isSafeInteger(report.opening)||report.observed!==null||report.entered!==null;
    };
    const closingResult=h('strong',{}),alert=h('p',{class:'ng-entry-error'});
    const detail=h('div',{}),notice=h('small',{});
    summary.append(h('div',{class:'ng-settlement-total','aria-live':'polite'},h('span',{},tr('This week’s closing savings')),closingResult),alert,
      h('details',{class:'ng-week-bridge'},h('summary',{},h('span',{},icon('ChevronDown'),tr('Reconciliation')),notice),detail));
    const form=h('form',{oninput:refresh,onsubmit:async event=>{
      event.preventDefault();
      if(submit.disabled)return;
      submit.disabled=true;
      try {
        if(ledger.revision!==revision)throw Error('Records changed. Open the settlement again to review the latest figures.');
        const version=settlementVersion(read(),new Date().toISOString(),note.value.trim());
        const next=clone(ledger);
        const history=next.settings.weekly_settlements??={};
        (history[week]??=[]).push(version);
        retainWeeklyObservation(next.settings,week,midweek);
        if(next.settings.weekly_observations)delete next.settings.weekly_observations[week];
        const draft=savingsDrafts.get(week);savingsDrafts.delete(week);
        try {await save(next,(initial.confirmed?'Correct':'Confirm')+' weekly settlement '+week,revision);}
        catch(error){if(draft!==undefined)savingsDrafts.set(week,draft);throw error;}
        await close();
        showUndo(revision,'Weekly settlement saved.');
      } catch(problem){error.textContent=tr(problem.message);refresh();}
    }},h('p',{class:'ng-caption'},weekDateRange(week)+' · '+tr('Hong Kong time')),
    initial.confirmed?h('p',{class:'ng-caption'},tr('Prior confirmed closing')+' · ',weeklyMoney(initial.confirmed.closing)):null,
    midweek?h('p',{class:'ng-caption'},tr('Observed on')+' '+compactDate(midweek.as_of)+' · ',weeklyMoney(midweek.amount),
      h('span',{},' '+tr('Use the Sunday balance to confirm closing savings.'))):null,
    opening,options,expense,actual,hint,entryField('Notes (optional)',note),dependencies,
    summary,initial.end>today()?h('p',{class:'ng-caption'},tr('Confirm the weekly balance on Sunday or later.')):null,
    error,h('div',{class:'ng-actions'},submit,openingOnly));
    modal.append(form);refresh();
  });
}
function recordWeeklyIncome(report,row=null,earnings=null,anchor='income') {
  if(!row&&!earnings)report=weeklyFormula(ledger,report.end);
  const title=row?'Edit income':earnings?'Record additional receipt':'New income';
  transferDialog(tr(title),(modal,close)=>{
    modal.classList.add('ng-quick-entry');
    if(row||earnings){modal.append(generalIncomeForm(report,row,earnings,modal,close));return;}
    const figure=h('input',{name:'amount',type:'text',inputmode:'decimal',required:true,
      placeholder:tr('Enter amount'),value:report.recordedIncome===null?'':savingsDigits(report.recordedIncome)});
    const general=h('form',{class:'ng-entry-form','data-income-pane':'general'},
      entryField('General Income',figure),h('p',{class:'ng-caption'},weekEnding(report.end),' · HKD'),
      h('p',{class:'ng-caption'},tr('Enter the full amount received this week, including receipts already shown.')),
      report.actualIncome===null?null:h('p',{class:'ng-caption'},tr('Recorded receipts')+' · ',weeklyMoney(report.actualIncome)));
    entrySubmit(general,modal,close,'Save income',async ledger=>{
      const value=savingsCents(figure.value);
      if(value==null||value<0)throw Error('Enter a valid amount.');
      const next=clone(ledger);saveWeeklyIncomeTotal(next,report.end,value);
      return {next,reason:'Save weekly income total',message:'Income saved.'};
    },anchor);
    const special=specialIncomeForm(report,modal,close);
    special.hidden=true;
    const body=h('div',{class:'ng-income-modes'},general,special);
    modal.append(segments('income-mode','Income mode',[['general','General 一般'],['special','Special 詳細']], 'general',key=>{
      const height=body.getBoundingClientRect().height;
      general.hidden=key!=='general';special.hidden=key!=='special';
      modal.classList.toggle('ng-income-detailed',key==='special');
      resizePanel(body,height);
    }),body);
  },{quick:true,inlineHost:view==='Pre-departure'&&matchMedia('(min-width: 881px)').matches?content.querySelector('.ng-formula-records'):null});
}
const entryField=(label,control)=>h('label',{class:'ng-field'},h('span',{},tr(label)),control);
function quickDate(field,date){
  const shift=days=>{
    const changed=calendarDay(date.value||today(),days);
    if((date.min&&changed<date.min)||(date.max&&changed>date.max))return;
    date.value=changed;date.dispatchEvent(new Event('input',{bubbles:true}));date.dispatchEvent(new Event('change',{bubbles:true}));
  };
  const prior=actionButton('Previous day','ChevronLeft',()=>shift(-1),{only:true});
  const next=actionButton('Next day','ChevronRight',()=>shift(1),{only:true});
  const sync=()=>{prior.disabled=Boolean(date.min&&date.value&&date.value<=date.min);
    next.disabled=Boolean(date.max&&(!date.value||date.value>=date.max));};
  date.addEventListener('input',sync);date.addEventListener('change',sync);
  date.addEventListener('click',()=>{try{date.showPicker?.();}catch{}});
  sync();
  return h('div',{class:'ng-quick-date'},prior,field,next);
}
function entryAmount(name,value='',required=false) {
  return h('input',{name,type:'number',min:0,step:'.01',inputmode:'decimal',placeholder:'0.00',value,required});
}
function cashReceiptOptions(selected=null) {
  return ledger.records.filter(generalReceipt).sort((a,b)=>b.data.date.localeCompare(a.data.date))
    .map(row=>h('option',{value:row.id,selected:row.id===selected},
      compactDate(row.data.date)+' · '+row.data.description+' · '+recordAmount(row)));
}
function receiptAggregateFor(state,date) {
  const week=weekOf(date);
  return state.records.find(row=>generalReceipt(row)&&(row.data.entry_week??row.data.receipt_week)===week);
}
function entrySubmit(panel,modal,close,label,action,anchor='income') {
  const error=h('p',{class:'ng-entry-error',role:'alert'});
  const submit=h('button',{type:'submit',class:'ng-button primary ng-action-control'},icon('Check'),tr(label));
  panel.append(error,submit);
  panel.addEventListener('submit',async event=>{
    event.preventDefault();
    if(submit.disabled||modal.hasAttribute('data-composing'))return;
    submit.disabled=true;modal.dataset.applying='true';error.textContent='';
    try {
      const revision=ledger.revision;
      const {next,reason,message,id}=await action(ledger);
      await save(next,reason,revision);
      delete modal.dataset.applying;
      const target=content.querySelector('[data-entry-anchor="'+anchor+'"]');
      await close(target??undefined);
      showUndo(revision,message,id);
      target?.focus({preventScroll:true});
    } catch(problem) {
      error.textContent=tr(problem.message);
    } finally {
      delete modal.dataset.applying;submit.disabled=false;
    }
  });
  return {error,submit};
}
function generalIncomeForm(report,row,earnings,modal,close) {
  const totals=ledger.records.filter(candidate=>generalReceipt(candidate)&&
    (candidate.data.entry_week??candidate.data.receipt_week)===report.week);
  if(!row&&!earnings&&totals.length===1)row=totals[0];
  const data=row?.data??{};
  const aggregate=!earnings&&(!row||Boolean(data.entry_week??data.receipt_week));
  const alreadyAmbiguous=!row&&!earnings&&totals.length>1;
  const supplied=data.amount??earnings?.data.amount??earnings?.data.income??'';
  const figure=entryAmount('amount',supplied,true);
  const code=data.currency??earnings?.data.currency??'HKD';
  const currency=h('select',{name:'currency'},...[...new Set(['HKD',code,...expenseCurrencies()])].map(currencyOption));
  currency.value=code;
  const description=h('input',{name:'description',value:data.description??earnings?.data.description??'',maxlength:240});
  const date=h('input',{name:'date',type:'date',min:report.week,max:observationDay(report.end),value:data.date??observationDay(report.end),required:true});
  const included=h('input',{type:'checkbox',name:'included_in_declared_total'});
  const existingIncluded=Boolean(row&&ledger.settings.weekly_formula_incomes?.[calendarDay(weekOf(data.date),6)]?.included?.includes(row.id));
  const editReceiptLink=Boolean(earnings||row?.data.work_income_id);
  const includedField=h('label',{class:'ng-setup-bulk'},included,h('span',{},tr('Already included in the weekly income total')));
  const syncIncluded=()=>{
    const canInclude=Boolean(date.value&&!receiptAggregateFor(ledger,date.value)&&
      Object.hasOwn(ledger.settings.weekly_formula_incomes??{},calendarDay(weekOf(date.value),6)));
    includedField.hidden=!canInclude;
    included.disabled=!canInclude;
    included.checked=canInclude&&existingIncluded&&data.date===date.value;
  };
  if(editReceiptLink){syncIncluded();date.addEventListener('input',syncIncluded);}
  const panel=h('form',{class:'ng-entry-form','data-income-pane':'general'},
    h('div',{class:'ng-amount-entry'},entryField('Amount',figure),entryField('Currency',currency)),
    aggregate?null:entryField('Description (optional)',description),
    aggregate?h('p',{class:'ng-caption'},weekEnding(report.end)):quickDate(entryField('Received date',date),date),
    editReceiptLink?includedField:null,
    row&&aggregate?h('p',{class:'ng-caption'},tr('Saving updates the existing weekly total.')):null,
    alreadyAmbiguous?h('p',{class:'ng-warning'},tr('Multiple historical totals exist. Open History / Manage to review them.')):null);
  if(!alreadyAmbiguous)entrySubmit(panel,modal,close,row&&aggregate?'Update weekly income':'Save income',async current=>{
    const paidDate=aggregate?report.end:date.value;
    const saved={...data,kind:'INCOME',amount:Number(figure.value),currency:currency.value,date:paidDate,
      description:description.value.trim()||tr(earnings?'Tutoring income':'Income'),
      ...(aggregate?{receipt_week:report.week,...(!row||data.entry_week?
        {entry_week:report.week,entry_created_at:data.entry_created_at??new Date().toISOString()}:{})}:{}),
    };
    if(earnings){saved.work_income_id=earnings.id;saved.lesson_date=earnings.data.date;}
    if(!row)Object.assign(saved,cashEntryDefaults(saved));
    else if(paidDate!==data.date){saved.balance_id=null;saved.after_balance=false;}
    const operation=row?{op:'UPDATE',entity:'cash_event',record_id:row.id,expected_revision:row.revision,changes:saved}:
      {op:'ADD',entity:'cash_event',data:saved};
    const {next}=await prepareOperations(current,[operation]);
    if(editReceiptLink&&!included.disabled){
      if(row)for(const total of Object.values(next.settings.weekly_formula_incomes??{})) {
        if(total&&typeof total==='object')total.included=total.included.filter(id=>id!==row.id);
      }
      const payment=row?next.records.find(record=>record.id===row.id):next.records.at(-1);
      if(included.checked&&!includeReceiptInWeeklyTotal(next,payment))throw Error('The receipt date has no saved weekly income total.');
    }
    return {next,reason:row?'Edit income':'Record income',message:'Income saved.',id:row?.id??next.records.at(-1).id};
  });
  if(aggregate)panel.append(h('details',{class:'ng-entry-options ng-week-bridge',open:alreadyAmbiguous},
    h('summary',{},h('span',{},icon('ChevronDown'),tr('More details'))),
    entryField('Description (optional)',description),manageWeekly('income',close,report.week)));
  else if(!row)panel.append(manageWeekly('income',close,report.week));
  return panel;
}
function specialIncomeForm(report,modal,close) {
  const students=ledger.records.filter(row=>row.entity==='student');
  const student=h('select',{name:'student_id',required:true},h('option',{value:''},tr('Choose student')),
    ...students.map(row=>h('option',{value:row.id},row.data.description)));
  const date=h('input',{name:'date',type:'date',min:report.week,max:report.end,value:observationDay(report.end),required:true});
  const start=h('input',{name:'start_time',type:'time'});
  const end=h('input',{name:'end_time',type:'time'});
  const hours=h('input',{name:'duration',type:'number',step:'any',min:'.01',max:24,inputmode:'decimal',required:true});
  const status=h('select',{name:'status'},...['CONFIRMED','PLANNED','CANCELLED'].map(value=>h('option',{value},tr(optionLabels[value]))));
  const covered=h('option',{value:'included-declared'},tr('Received and included in weekly income'));
  const receipt=h('select',{name:'aggregate'},h('option',{value:''},tr('Earned only')),
    h('option',{value:'received'},tr('Received separately')),covered,...cashReceiptOptions());
  const receivedOn=h('input',{name:'received_on',type:'date',min:report.week,max:observationDay(report.end)});
  const receivedField=entryField('Payment received on',receivedOn);
  let editedPaymentDate=false;
  receivedOn.addEventListener('input',()=>{editedPaymentDate=true;});
  const note=h('textarea',{name:'note',rows:2,maxlength:2000});
  const earnings=entryAmount('income'),rate=h('span',{class:'ng-caption'}),quoteValue=h('output',{class:'ng-special-earnings'}),
    guide=h('p',{class:'ng-caption'});
  const minutes=time=>{const [h,m]=time.split(':').map(Number);return h*60+m;};
  const duration=()=>end.value&&start.value?((minutes(end.value)-minutes(start.value)+1440)%1440)/60:Number(hours.value);
  const currentStudent=()=>students.find(row=>row.id===student.value);
  const refresh=()=>{
    const chosen=currentStudent(),rateValue=chosen?.data.rate;
    start.required=status.value==='PLANNED'||Boolean(end.value);
    hours.required=!(end.value&&start.value);hours.disabled=Boolean(end.value&&start.value);
    if(status.value!=='CONFIRMED')receipt.value='';
    receipt.disabled=status.value!=='CONFIRMED';
    receivedField.hidden=!['received','included-declared'].includes(receipt.value);
    receivedOn.required=!receivedField.hidden;
    receivedOn.disabled=receivedField.hidden;
    if(!editedPaymentDate)receivedOn.value=date.value;
    covered.disabled=!receivedOn.value||Boolean(receiptAggregateFor(ledger,receivedOn.value))||
      !Object.hasOwn(ledger.settings.weekly_formula_incomes??{},calendarDay(weekOf(receivedOn.value),6));
    rate.textContent=Number.isFinite(rateValue)?amount(Math.round(rateValue*100),chosen.data.currency)+' / '+tr('hour'):tr('Choose student');
    const total=earnings.value!==''?Number(earnings.value):Number.isFinite(rateValue)&&duration()>0?rateValue*duration():null;
    quoteValue.textContent=total===null?'—':amount(Math.round(total*100),chosen?.data.currency??'HKD');
    guide.textContent=tr(receipt.value==='included-declared'?'Records the receipt as part of the saved weekly income.':
      receipt.value==='received'?'Records a separate cash receipt.':
      receipt.value?'Included in this receipt.':'Record payment separately when received.');
  };
  const panel=h('form',{class:'ng-entry-form','data-income-pane':'special',oninput:refresh},
    h('div',{class:'ng-entry-fields'},entryField('Student',student),entryField('Lesson date',date)),
    h('p',{class:'ng-entry-rate'},tr('Hong Kong time'),' · ',rate),
    h('div',{class:'ng-entry-fields ng-entry-times'},entryField('Start time',start),entryField('End time',end),entryField('Duration (hours)',hours)),
    h('div',{class:'ng-special-total'},h('span',{},tr('Lesson earnings')),quoteValue),
    h('div',{class:'ng-entry-fields'},entryField('Lesson status',status),entryField('Payment treatment',receipt)),
    receivedField,guide,h('details',{class:'ng-week-bridge'},h('summary',{},h('span',{},icon('ChevronDown'),tr('Notes and earnings adjustment'))),
      entryField('Manual earnings',earnings),entryField('Note',note)));
  panel.addEventListener('change',refresh);
  entrySubmit(panel,modal,close,'Save lesson',async current=>{
    const chosen=currentStudent(),length=duration();
    if(!chosen||!Number.isFinite(length)||length<=0)throw Error('Choose a student and enter the lesson end time or duration.');
    const total=earnings.value===''?(Number.isFinite(chosen.data.rate)?Math.round(chosen.data.rate*length*100)/100:null):Number(earnings.value);
    if(total===null&&status.value==='CONFIRMED')throw Error('Enter the lesson earnings or set the student rate.');
    const data={description:tr('Lesson')+' · '+chosen.data.description,student_id:chosen.id,currency:chosen.data.currency,
      date:date.value,start_time:start.value||null,end_time:end.value||null,duration:length,time_zone:workZone,
      status:status.value,income:total,note:note.value.trim()};
    const paid=['received','included-declared'].includes(receipt.value);
    if(receipt.value==='included-declared'&&covered.disabled)throw Error('Choose an existing receipt or a week with a declared income total.');
    const payment=paid?cashEntryDefaults({date:receivedOn.value}):null;
    const next=await addSpecialIncome(current,data,paid?null:receipt.value,{receipt:payment});
    if(receipt.value==='included-declared'&&!includeReceiptInWeeklyTotal(next,next.records.at(-1)))
      throw Error('The receipt date has no saved weekly income total.');
    return {next,reason:paid?'Save lesson and separate receipt':receipt.value?'Save lesson included in General Income':'Save lesson earnings',message:'Lesson saved.'};
  });
  refresh();
  return panel;
}
function changeWorkReceipt(earning,currentReceipt=null) {
  transferDialog(tr('Link to General Income'),(modal,close)=>{
    const receipt=h('select',{name:'aggregate',required:!currentReceipt},
      h('option',{value:''},tr(currentReceipt?'Remove link':'Choose receipt')),...cashReceiptOptions(currentReceipt?.id));
    const panel=h('form',{class:'ng-entry-form'},h('p',{class:'ng-caption'},earning.data.description),entryField('General Income receipt',receipt));
    entrySubmit(panel,modal,close,'Save link',async current=>{
      let next=current;
      if(currentReceipt&&currentReceipt.id!==receipt.value)next=await setIncludedWork(next,currentReceipt.id,earning.id,false);
      if(receipt.value&&currentReceipt?.id!==receipt.value)next=await setIncludedWork(next,receipt.value,earning.id);
      return {next,reason:'Update receipt link',message:'Receipt link saved.'};
    });
    modal.append(panel);
  },{quick:true});
}
function weeklyTransactionList(report,key,formula=false,subset=null) {
  const income=key==='income';
  const entries=(subset?.entries??report.rows[income?'income':'expenses']).toSorted((a,b)=>b.date.localeCompare(a.date));
  const line=(label,meta,total,actions,id,data=null)=>h('li',{class:'ng-week-transaction','data-record-id':id},
    h('div',{},h('strong',{},label),h('small',{},meta),
      formula&&data?.currency!=='HKD'&&data?.amount!=null?h('small',{},tr('Original amount')+' ',moneyText(cents(data.amount),data.currency,{native:true})):null,
      formula&&data?.note?h('details',{class:'ng-week-record-note'},h('summary',{},tr('Notes')),h('p',{},data.note)):null),data?.amount!=null?moneyText(cents(data.amount)*(total!==null?Math.sign(total)||1:income?1:-1),data.currency,{hkd:total,approx:data.settlement_hkd==null}):weeklyMoney(total),
    actions.length?commandMenu(tr('Actions for')+' '+label,h('div',{},...actions)):null);
  const cutoff=report.end<today()?report.end:today();
  const included=income?new Map():includedExpenseDetails(ledger,cutoff);
  const details=subset?.details??ledger.records.filter(row=>included.has(row.id)&&!row.representedBy&&!isSnapshotSettlement(row)&&
    row.data.date>=report.week&&row.data.date<=cutoff);
  const list=h('ul',{class:'ng-week-transactions'},...entries.map(entry=>{
    const row=entry.record;
    const meta=income?(entry.grant?'Grant receipt':row.data.kind==='REFUND'?'Refund received':row.data.kind==='LOAN_DRAW'?'Loan principal received':
      row.data.work_income_id?'Additional lesson receipt':'General Income'):
      entry.deposit?'Refundable deposit':row.data.kind==='LOAN_REPAYMENT'?'Principal repaid':row.data.kind==='INTEREST'?'Interest / fees paid':
      row.data.budget_item_id?(row.data.trip_id?'Trip payment':'Budget payment'):row.data.fixed||row.entity==='bill_payment'?'Fixed bill':expenseClassification(ledger,row)==='SPECIAL'?'Special':'General';
    const actions=row.data.budget_item_id?[actionButton('Open budget item','ChevronRight',()=>{
      const item=ledger.records.find(record=>record.id===row.data.budget_item_id);
      if(!item)return;
      const trip=budgetScope(item);
      const open=budgetDisclosures.get(trip)??new Set();
      open.add(item.data.category);budgetDisclosures.set(trip,open);
      budgetSelection.set(trip??null,item.id);
      if(trip)tripTab='costs';
      navigate(trip?'Trips':'Budget',{trip,filterCategory:item.data.category});
      requestAnimationFrame(()=>content.querySelector('.ng-record-inspector .ng-detail-title')?.focus());
    },{only:true})]:[
        actionButton('Edit','Pencil',()=>income&&!entry.grant&&row.data.kind==='INCOME'?recordWeeklyIncome(report,row):edit(row.entity,row,{}, {selectedWeek:report.week})),
        actionButton('Delete','Trash2',()=>remove(row),{kind:'danger'})];
    const linked=row.data.included_work_ids??[];
    const explained=sumKnown(linked.map(id=>{
      const earning=ledger.records.find(candidate=>candidate.id===id);
      return earning?convert(ledger,earning.data.income??earning.data.amount,earning.data.currency,earning.data.date):null;
    }));
    const membership=formula&&income&&report.sources.includedIncome?
      ' · '+tr(report.sources.includedIncome.includes(row.id)?'Included in saved income':'Outside saved income'):null;
    return line(row.data.description,compactDate(row.data.date)+' · '+tr(meta)+(membership??'')+
      (linked.length?' · '+linked.length+' '+tr(linked.length===1?'included lesson':'included lessons')+' · '+tr('Explained')+' '+amount(explained,'HKD')+
        ' · '+tr('Unexplained')+' '+amount(difference(entry.cents,explained),'HKD'):''),
      income?entry.cents:entry.cents===null?null:-entry.cents,actions,row.id,row.data);
  }),...details.map(row=>line(row.data.description,compactDate(row.data.date)+' · '+tr('Included in')+' '+included.get(row.id).data.description,
    paymentValue(ledger,row),
    [actionButton('Edit','Pencil',()=>edit('expense',row,{}, {selectedWeek:report.week})),actionButton('Delete','Trash2',()=>remove(row),{kind:'danger'})],row.id,row.data)));
  const addIncome=actionButton('New income','income',()=>recordWeeklyIncome(report),{kind:'primary'});
  addIncome.dataset.entryAnchor='income';
  const panel=h('section',{id:formula?'ng-week-detail-'+key+(subset?.kind?'-'+subset.kind:''):'ng-week-detail',class:'ng-week-detail',tabindex:'-1',
    'aria-label':formula?tr(income?'Income transactions':'Expense transactions'):null,'aria-labelledby':formula?null:'ng-week-detail-title'},
    formula?null:h('div',{class:'ng-week-detail-heading'},h('h3',{id:'ng-week-detail-title'},tr(income?'Weekly income':'Weekly expenses')),income?addIncome:null),
    formula?null:h('p',{class:'ng-week-detail-total'},tr(income?'Recorded income':'Recorded expenses'),' ',weeklyMoney(income?report.income:report.expense)),
    entries.length||details.length?list:h('p',{class:'ng-caption'},tr(formula?'No individual transactions for this week.':
      income?'No receipts recorded for this week.':'No expenses recorded for this week.')));
  if(income) {
    const posted=ledger.records.filter(row=>row.entity==='income_entry'&&!row.data.period);
    const lessonIds=new Set(posted.map(row=>row.data.source_id));
    const earnings=[...posted,...ledger.records.filter(row=>row.entity==='lesson'&&row.data.status==='CONFIRMED'&&
      (!row.origin||row.origin.edited)&&!lessonIds.has(row.id))].filter(row=>row.data.date>=report.week&&row.data.date<=report.end||
        entries.some(entry=>entry.record===workReceipt(ledger,row)));
    if(earnings.length)panel.append(h('details',{class:'ng-week-work',open:!formula},h('summary',{},tr('Tutoring earnings')),
      h('ul',{class:'ng-week-transactions'},...earnings.map(row=>{
        const receipt=workReceipt(ledger,row);
        const individual=Boolean(receipt?.data.work_income_id);
        const included=receipt&&ledger.settings.weekly_formula_incomes?.[calendarDay(weekOf(receipt.data.date),6)]?.included?.includes(receipt.id);
        const label=receipt?(individual&&!included?'Additional receipt recorded':'Included in General Income'):'Earned only';
        const actions=receipt?(individual?[]:[actionButton('Manage receipt link','Link2',()=>{
          const linked=ledger.records.find(candidate=>receipt.data.included_work_ids.includes(candidate.id)&&
            (candidate.id===row.id||candidate.id===row.data.source_id||candidate.data.source_id&&candidate.data.source_id===row.data.source_id));
          if(linked)changeWorkReceipt(linked,receipt);
        })]):[
          actionButton('Link to General Income','Link2',()=>changeWorkReceipt(row)),
          actionButton('Record additional receipt','payment',()=>recordWeeklyIncome(report,null,row)),
        ];
        return line(row.data.description,compactDate(row.data.date)+' · '+tr(label)+(receipt?' · '+receipt.data.description:''),
          convert(ledger,row.data.amount??row.data.income,row.data.currency,row.data.date),actions,row.id);
      }))));
  }
  return panel;
}
function weeklyRecords(report) {
  const {sources}=report;
  const provenance={
    entered:'Entered for this week',movements:'From recorded movements',settlement:'Saved with the weekly settlement',
    inferred:'Calculated from Sunday balances',missing:'',
  };
  const line=(kind,title,value,source)=>h('div',{class:'ng-week-source','data-week-source':kind,'data-source':source,'data-cents':value},
    h('dt',{},h('strong',{},tr(title)),source!=='missing'&&kind!=='general'&&kind!=='special'?h('small',{},tr(provenance[source]??source)):
      kind==='special'&&source==='Review recorded costs'?h('small',{},tr('Review recorded costs')):null),h('dd',{},weeklyMoney(value)));
  const statements=[
    line('income',sources.income==='entered'?'Saved General Income':'General Income',
      sources.income==='entered'?sources.enteredIncome:report.income,sources.income),
    sources.includedIncome&&report.income!==null&&report.income!==sources.enteredIncome?
      line('other-income','Other included income',difference(report.income,sources.enteredIncome),'Outside the saved aggregate'):null,
  ];
  const cutoff=report.end<today()?report.end:today();
  const included=includedExpenseDetails(ledger,cutoff);
  const separate=ledger.records.filter(row=>included.has(row.id)&&!row.representedBy&&!isSnapshotSettlement(row)&&
    row.data.date>=report.week&&row.data.date<=cutoff);
  const ids=new Map(ledger.records.map(row=>[row.id,row]));
  const isSpecial=row=>isWeeklySpecialExpense(ledger,row,ids);
  const expenseRow=(kind,label,value,source,operator=null,subset=null)=>{
    const count=subset?subset.entries.length+subset.details.length:0;
    const row=line(kind,label,value,source);
    row.classList.add('ng-expense-equation-row');
    const title=row.querySelector('dt');
    if(operator)title.prepend(h('span',{class:'ng-expense-operator','aria-hidden':'true'},operator));
    if(count){
      const key='expense-breakdown-'+report.end+'-'+kind;
      // A short special-expense list is immediately visible; longer lists and general records expand on demand.
      const open=weeklyExpenseDisclosure.has(key)?weeklyExpenseDisclosure.get(key):kind==='special'&&count<=3;
      const body=h('dd',{class:'ng-week-expense-details',id:'ng-week-detail-'+kind,hidden:!open});
      let built=false;
      const build=()=>{if(!built){body.append(weeklyTransactionList(report,'expenses',true,subset));built=true;}};
      if(open)build();
      const trigger=h('button',{type:'button',class:'ng-expense-detail-toggle','aria-expanded':String(open),
        'aria-controls':body.id,'aria-label':tr(label)+' · '+count+' '+tr(count===1?'record':'records'),
        onclick:()=>{const next=body.hidden;body.hidden=!next;trigger.setAttribute('aria-expanded',String(next));
          weeklyExpenseDisclosure.set(key,next);if(next)build();}},
        h('span',{},String(count)),icon('ChevronDown'));
      title.append(trigger);
      row.append(body);
    }
    return row;
  };
  const bucket=special=>({kind:special?'special':'general',entries:report.rows.expenses.filter(entry=>isSpecial(entry.record)===special),
    details:separate.filter(row=>isSpecial(row)===special)});
  const hasExpenseEvidence=report.expense!==null||report.special>0;
  const costs=[
    expenseRow('general','General Expense',report.general,report.general===null?'missing':'inferred',null,bucket(false)),
    expenseRow('special','Special Expenses',hasExpenseEvidence?report.special:null,report.special===null?'Review recorded costs':
      report.expense===null?'From recorded movements':'Included in the weekly total','+',bucket(true)),
    expenseRow('expense','Weekly Total Expense',report.expense,sources.expense,'='),
  ];
  const workDetails=ledger.records.some(row=>row.data.date>=report.week&&row.data.date<=report.end&&
    (row.entity==='income_entry'&&!row.data.period||row.entity==='lesson'&&row.data.status==='CONFIRMED'&&(!row.origin||row.origin.edited)));
  const group=(key,label,rows,action,count)=>{
    const disclosure=count||key==='income'&&workDetails?sectionDisclosure('formula-'+key,key==='income'?'Income records':'Expense records',
      host=>host.append(weeklyTransactionList(report,key,true)),null,count?String(count):null):null;
    disclosure?.classList.add('ng-week-record-disclosure');
    return h('section',{class:'ng-week-record-group','data-record-group':key},
      h('header',{},h('h3',{},tr(label)),action),h('dl',{},...rows),disclosure);
  };
  const expenseActions=actionButton('Add Special Expense','Plus',()=>recordWeeklyExpense(report,{specialOnly:true}));
  return h('section',{class:'ng-finance-panel ng-formula-records','aria-labelledby':'ng-week-records-heading','data-record-week':report.end},
    h('header',{class:'ng-finance-panel-heading'},h('h2',{id:'ng-week-records-heading'},tr('Weekly records'))),
    group('income','Income',statements,null,report.rows.income.length),
    h('section',{class:'ng-week-record-group ng-expense-breakdown','data-record-group':'expenses'},
      h('header',{},h('h3',{},tr('Expenses')),expenseActions),
      h('dl',{class:'ng-expense-equation'},...costs)));
}
function chartWeekStatistics(end) {
  const report=weeklyFormula(ledger,end);
  const hasExpenseEvidence=report.expense!==null||report.special>0;
  const stats=[
    ['Income',report.income,report.recordedIncome===null?'Implied':'Recorded'],
    ['Total Expense',report.expense,report.recordedExpense===null?'Inferred':'Recorded'],
    ['General Expense',report.general!==null&&report.general>=0?report.general:null,'Calculated'],
    ['Special Expense',hasExpenseEvidence?report.special:null,'Recorded'],
    ['Closing Savings',report.closing,report.observed===null?'Estimated':'Observed'],
    ['Savings Change',report.change,report.estimatedChange?'Estimated':'Calculated'],
  ];
  return h('dl',{class:'ng-chart-statistics'},...stats.filter(([,value])=>value!==null).map(([label,value,status])=>h('div',{},h('dt',{},tr(label)),
    h('dd',{},weeklyMoney(value,{signed:label==='Savings Change'})),h('small',{},tr(status)))));
}
function incompleteWeekStatus(report){
  const hasRecords=report.rows.income.length||report.rows.expenses.length||report.special>0||
    report.recordedIncome!==null||report.recordedExpense!==null;
  return hasRecords?'Incomplete week':'Missing week';
}
function weeklyChart(end,history) {
  const chart=h('section',{class:'ng-week-savings-chart','aria-labelledby':'ng-week-chart-title','data-sunday':end});
  const plot=h('div',{class:'ng-week-chart-body'});
  const rangeSummary=h('p',{class:'ng-week-range-summary','data-week-range-summary':'','aria-live':'polite'});
  const redraw=animate=>{
    plot.replaceChildren();
    const provisional=Object.entries(ledger.settings.weekly_observations??{}).map(([week,observation])=>({
      end:calendarDay(week,6),balance:observation.amount,asOf:observation.as_of,change:null,status:'Provisional',
    })).filter(row=>row.asOf<row.end&&row.asOf<=today()&&!history.some(saved=>saved.end===row.end));
    const chartHistory=[...history,...provisional];
    const byDate=new Map(chartHistory.map(row=>[row.end,row]));
    const asOf=today();
    const currentEnd=calendarDay(weekOf(asOf),6);
    const rangeDates=weeklyRangeDates(weeklyChartRange,end,currentEnd,[...byDate.keys(),
      ...Object.keys(ledger.settings.weekly_formula_incomes??{}),...Object.keys(ledger.settings.weekly_formula_expenses??{}),
      ...recordedMovements(ledger,asOf,{includeLegacyWeeklyEstimate:false}).filter(row=>row.kind!=='savings').map(row=>row.date)]);
    chart.dataset.range=weeklyChartRange;
    chart.dataset.weekCount=String(rangeDates.length);
    rangeSummary.textContent=compactDate(rangeDates[0],{day:'numeric',month:'short',year:'numeric'})+' – '+
      compactDate(rangeDates.at(-1),{day:'numeric',month:'short',year:'numeric'})+' · '+rangeDates.length+' '+tr('Weeks shown');
    const shown=[];
    let prior;
    for(const date of rangeDates) {
      const report=weeklyFormula(ledger,date,asOf,prior?{opening:prior.closing}:{});
      prior=report;
      const saved=byDate.get(date);
      shown.push(saved?{...saved,change:report.change,estimatedChange:report.estimatedChange}:
        {end:date,balance:report.estimate,change:report.change,estimatedChange:report.estimatedChange,
          status:date>asOf?'Week in progress':report.estimate===null?incompleteWeekStatus(report):'Estimated'});
    }
    const max=shown.reduce((highest,row)=>Math.max(highest,Math.abs(row.change??0)),1);
    const track=h('div',{class:'ng-week-chart-track',role:'group','aria-label':tr('Examine weekly savings')});
    const scroll=h('div',{class:'ng-week-chart-scroll','data-density':shown.length>12?'long':shown.length>8?'dense':shown.length>4?'standard':'short'},track);
    track.style.setProperty('--week-count',String(shown.length));
    const readout=h('output',{id:'ng-week-chart-readout',class:'ng-screen-reader','aria-live':'polite'});
    const detail=h('div',{class:'ng-week-chart-detail'});
    let selected;
    const controls=shown.map((row,index)=>{
      const value=row.change;
      const sign=value===null?row.status==='Baseline'?'baseline':row.asOf?'provisional':'unknown':value<0?'negative':value>0?'positive':'zero';
      const caption=compactDate(row.end,{weekday:'short',day:'numeric',month:'short',year:'numeric'});
      const status=tr(row.status==='Saved'?'Confirmed Sunday':row.status)+(row.asOf?' · '+compactDate(row.asOf):'')+
        (row.estimatedChange&&!['Estimated','Missing week'].includes(row.status)?' · '+tr('Estimated change'):'');
      const current=row.end===currentEnd;
      const label=[caption,current?tr('Current week'):null,status,value===null?null:weeklyMoney(value,{signed:true}).textContent]
        .filter(Boolean).join(' · ');
      const bar=value===null||value===0?null:h('span',{class:'ng-week-chart-bar'});
      const shortValue=value===null?'—':new Intl.NumberFormat('en-HK',{notation:'compact',maximumFractionDigits:1,signDisplay:'exceptZero'}).format(value/100);
      const marker=h('span',{class:'ng-week-chart-plot','aria-hidden':'true','data-sign':sign,
        style:'--measure:'+Math.abs(value??0)/max*100+'%'},bar);
      const selector='.ng-week-chart-column[data-sunday="'+row.end+'"]';
      const control=h('button',{type:'button',class:'ng-week-chart-column','aria-label':label,
        'aria-pressed':String(row.end===end),'aria-controls':readout.id,
        'data-sunday':row.end,'data-status':row.status,'data-sign':sign,'data-estimated':row.estimatedChange?'true':null,
        onclick:()=>chooseSettlementWeek(weekOf(row.end),selector)},
        h('span',{class:'ng-week-chart-amount'},h('span',{class:'ng-week-value-full'},value===null?'—':weeklyMoney(value,{unit:false,signed:true})),h('span',{class:'ng-week-value-short','aria-hidden':'true'},shortValue)),
        marker,h('time',{datetime:row.end},h('span',{class:'ng-week-date-full'},compactDate(row.end)),h('span',{class:'ng-week-date-short','aria-hidden':'true'},row.end.slice(5).split('-').map(Number).join('/'))));
      track.append(control);
      control.addEventListener('keydown',event=>{
        const target={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:shown.length-1}[event.key];
        if(target===undefined)return;
        event.preventDefault();
        controls[Math.max(0,Math.min(target,shown.length-1))].focus();
      });
      if(animate&&bar&&!reduceMotion())requestAnimationFrame(()=>move(bar,'cascade',[{scale:'1 0'},{scale:'1 1'}],
        {delay:32*Math.min(index,5)}));
      if(row.end===end){
        selected=control;
        readout.textContent=label;
        detail.append(h('div',{class:'ng-week-chart-selected'},
          h('span',{class:'ng-chart-selected-period'},h('strong',{},caption),h('small',{},status)),
          h('span',{class:'ng-chart-selected-metric'},h('small',{},tr('Sunday balance')),weeklyMoney(row.balance,{unit:false})),
          h('span',{class:'ng-chart-selected-metric','data-sign':sign},h('small',{},tr('Weekly change')),weeklyMoney(value,{unit:false,signed:true}))));
      }
      return control;
    });
    plot.append(h('span',{class:'ng-week-zero','aria-hidden':'true'},'0'),scroll,readout,detail);
    if(!chartHistory.length)plot.append(chartWeekStatistics(end));
    requestAnimationFrame(()=>{
      if(!selected?.isConnected)return;
      const bounds=scroll.getBoundingClientRect(),column=selected.getBoundingClientRect();
      if(column.left<bounds.left||column.right>bounds.right)
        scroll.scrollLeft+=column.left-bounds.left-(scroll.clientWidth-column.width)/2;
    });
  };
  const ranges=[['4','4 weeks'],['8','8 weeks'],['12','12 weeks'],['all','All history']];
  const range=h('div',{class:'ng-chart-ranges',role:'group','aria-label':tr('History range')});
  for(const [key,label] of ranges)range.append(h('button',{type:'button','data-chart-range':key,
    'aria-label':tr(label),'aria-pressed':String(weeklyChartRange===key),onclick:()=>{
      if(weeklyChartRange===key)return;
      weeklyChartRange=key;
      for(const control of range.children)control.setAttribute('aria-pressed',String(control.dataset.chartRange===key));
      redraw(true);
    }},key==='all'?tr('All'):tr(label)));
  chart.append(h('header',{class:'ng-week-chart-head'},h('h2',{id:'ng-week-chart-title'},tr('Savings chart')),
    actionButton('Review weekly figures','History',()=>openSundayHistory(end,history),{kind:'tertiary',display:'Weekly history'})),
    range,rangeSummary,plot);
  redraw(true);
  return chart;
}
function openPrepTool(tool) {
  if(!leaveInlineWeekly())return;
  const previous=prepTool;
  prepScroll.set(previous??'overview',window.scrollY);
  prepTool=tool;render();window.scrollTo({top:prepScroll.get(tool??'overview')??0,behavior:'instant'});resetChrome?.();
  (tool?root.querySelector('[data-prep-back]'):content.querySelector('[data-prep-tool="'+previous+'"]'))?.focus({preventScroll:true});
}
function prepTransactions(host) {
  const recent=ledger.records.filter(row=>row.entity==='expense'&&!row.data.voided&&!row.data.budget_item_id&&!row.data.trip_id&&!isSnapshotSettlement(row))
    .reverse().sort((a,b)=>b.data.date.localeCompare(a.data.date)).slice(0,3);
  const activity=h('section',{class:'ng-recent-expenses'},h('h2',{},tr('Recent expenses')),
    ...(recent.length?recent.map(row=>h('div',{class:'ng-recent-row'},
      h('span',{},h('strong',{},row.data.description),h('small',{},compactDate(row.data.date)+' · '+
        tr(row.data.type==='SPECIAL'?'Special':'General'))),
      moneyText(Math.round(row.data.amount*100),row.data.currency,{hkd:paymentValue(ledger,row),approx:row.data.settlement_hkd==null}),
      actionButton('Edit expense','Pencil',()=>edit('expense',row),{only:true}))):
      [h('p',{class:'ng-caption'},tr('Saved expenses appear here.'))]));
  host.append(activity,sectionDisclosure('expenses','Expenses and bills',child=>listView('Expenses',child),'expense'),
    sectionDisclosure('wallets','Octopus and e-wallet history',walletHistory,'funds'),
    sectionDisclosure('financial-actions','Savings, loans and balances',financialActions,'funds'));
}
function editFxTransaction(row){
  const data=row?.data??{},current=ledger;
  transferDialog(tr(row?'Edit exchange':'Record exchange'),(modal,close)=>{
    modal.classList.add('ng-fx-exchange-sheet','ng-quick-entry');
    const field=(label,control)=>h('label',{class:'ng-field'},h('span',{},tr(label)),control);
    const numeric=(value,required=false)=>h('input',{type:'number',min:'.01',step:'.01',inputmode:'decimal',required,value:value??''});
    const paid=numeric(data.hkd_paid);
    const received=numeric(data.eur_received,!row||data.eur_received!=null);
    const date=h('input',{type:'date',max:today(),value:data.date??'','aria-label':tr('Actual date')});
    const period=h('input',{type:'month',max:today().slice(0,7),value:data.period??''});
    const observation=h('input',{type:'date',max:today(),value:data.observed_on??''});
    const confirmedRate=h('input',{type:'number',min:'.00000001',step:'any',inputmode:'decimal',value:data.rate??''});
    const provider=h('input',{value:data.provider??'',maxlength:240});
    const fee=h('input',{type:'number',min:0,step:'.01',inputmode:'decimal',value:data.fee_hkd??''});
    const note=h('input',{value:data.note??'',maxlength:2000});
    const rate=h('output',{class:'ng-fx-effective-rate','aria-live':'polite'});
    const refresh=()=>{
      const value=confirmedRate.valueAsNumber||paid.valueAsNumber/received.valueAsNumber;
      rate.replaceChildren(tr('Effective rate'),' · ',Number.isFinite(value)&&value>0?
        new Intl.NumberFormat(ledger.settings.language,{maximumFractionDigits:5}).format(value)+' HKD / EUR':
        unrecordedValue(h,tr));
    };
    const error=h('p',{role:'alert',class:'ng-inline-error'});
    const submit=h('button',{type:'submit',form:'ng-fx-transaction-entry',class:'ng-button primary'},tr('Save exchange'));
    const body=h('form',{id:'ng-fx-transaction-entry'},
      h('div',{class:'ng-fx-amount-entry'},field('Actual HKD paid',paid),field('Actual EUR received',received)),
      rate,quickDate(field('Actual date',date),date),
      h('details',{class:'ng-fx-exchange-extra'},h('summary',{},tr('More details')),
        h('div',{class:'ng-form-grid'},field('Confirmed rate',confirmedRate),field('Confirmed month',period),field('Observed on',observation),
          field('Exchange provider',provider),field('Transaction fees (HKD)',fee),field('Notes',note))),error);
    body.addEventListener('input',refresh);
    body.onsubmit=async event=>{
      event.preventDefault();
      const fields={...data,description:data.description??tr('FX transaction'),date:date.value||null,period:period.value||null,observed_on:observation.value||null,rate:confirmedRate.value===''?null:confirmedRate.valueAsNumber,
        hkd_paid:paid.value===''?null:paid.valueAsNumber,eur_received:received.value===''?null:received.valueAsNumber,
        provider:provider.value.trim()||null,
        fee_hkd:fee.value===''?null:fee.valueAsNumber,note:note.value.trim()};
      if(submit.disabled||modal.hasAttribute('data-composing'))return;
      error.textContent='';submit.disabled=true;modal.dataset.applying='true';
      try{
        const operation=row?{op:'UPDATE',entity:'fx_exchange',record_id:row.id,expected_revision:row.revision,changes:fields}:
          {op:'ADD',entity:'fx_exchange',data:fields};
        const {next}=await prepareOperations(current,[operation]);
        await save(next,tr('Save exchange'),current.revision);
        delete modal.dataset.applying;
        await close();
        showUndo(current.revision,tr('Changes saved on this device.'));
      }catch(issue){error.textContent=tr(issue.message);}
      finally{submit.disabled=false;delete modal.dataset.applying;}
    };
    refresh();
    modal.append(body,h('footer',{class:'ng-scoped-apply'},button(tr('Cancel'),()=>void close()),submit));
  },{quick:true});
}
function preDeparture() {
  if(prepTool){
    const back=actionButton('Back to Prep','ChevronLeft',()=>openPrepTool(null));
    back.dataset.prepBack='';
    (prepTool==='fx'?headerLocal():content).append(back);
    if(prepTool==='work')content.append(h('section',{class:'ng-work-aux'},h('h2',{},tr('Work tools'))),
      sectionDisclosure('income','Income management',incomePanel,'income',
        ledger.settings.timer?.running?tr('Timer running'):tr('Earnings and tutoring')));
    else if(prepTool==='fx'){
      headerActions().append(aiImportAction('fx',{display:'AI Import',fxAudit:true}));
      content.append(fxManagement({ledger,model:displayModel(),openingRate:displayQuote(ledger,'EUR'),h,tr,moneyText,compactDate,
        editAction,button,edit,editExchange:editFxTransaction,remove,auditAllocation:()=>openAIImport('fx',{startAt:'prepare',fxAudit:true}),skeleton:()=>workspaceSkeleton(h,'rates',tr('Checking rates…')),
        rateRecovery:()=>showSection('Settings','exchange-rates'),
        retryRate:()=>retryReference('Retry',()=>Boolean(displayQuote(ledger,'EUR')))}));
    }
    else if(prepTool==='settlement')content.append(weeklySettlementPanel());
    else if(prepTool==='cash')content.append(financeDashboard());
    else if(prepTool==='transactions')prepTransactions(content);
    else content.append(weeklyTransactionList(weeklyFormula(ledger,calendarDay(settlementWeek,6)),prepTool));
    return;
  }
  const end=calendarDay(settlementWeek,6);
  const history=sundayHistory(ledger.settings);
  const report=weeklyFormula(ledger,end);
  const settlement=report.observed!==null?tr('Confirmed Sunday balance'):
    tr(report.end>today()?'Week in progress':report.estimate===null?incompleteWeekStatus(report):'Settlement pending');
  const finances=h('div',{class:'ng-pre-finances'},weeklyFormulaPanel(report,settlement),weeklyRecords(report));
  const fx=fxEntryCard({h,tr,icon,ledger,moneyText,open:()=>openPrepTool('fx')});
  const work=actionButton('Work and income','BriefcaseBusiness',()=>{
    secondarySections.add('income');openPrepTool('work');
  },{kind:'navigation'});
  const transactions=actionButton('Transactions and bills','ReceiptText',()=>openPrepTool('transactions'),{kind:'navigation'});
  work.dataset.prepTool='work';
  transactions.dataset.prepTool='transactions';
  const tools=h('nav',{class:'ng-prep-utilities','aria-label':tr('Preparation tools')},fx,work,transactions);
  const trends=h('div',{class:'ng-pre-finances'},weeklyChart(end,history),subsidyPanel(),tools);
  content.append(h('div',{class:'ng-prep-terminal'},h('div',{class:'ng-pre-layout'},finances,trends)));
}
function journeyData(state) {
  return exchangeProgress(state.records,sundayHistory(state.settings));
}
let milestoneCard;
const journeyName=entry=>tr(entry.kind==='J04'?'Arrival confirmed':entry.kind==='J06'?'A new destination':journeyTitles[entry.kind]);
const completedTaskLabel=count=>tr(count===1?'tracked task complete':'tracked tasks complete');
const journeyDetail=entry=>entry.kind==='J01'?entry.threshold+'% · '+amount(entry.balance,'HKD')+' / '+amount(entry.target,'HKD'):
  entry.kind==='J06'?entry.name:entry.kind==='J03'?tr('Configured departure day'):entry.count?entry.count+' '+completedTaskLabel(entry.count):'';

const routePaths={
  route:'M12 65 Q45 13 76 49 T134 32 Q148 23 168 35',
  rail:'M8 69 H44 Q55 69 65 55 L88 30 Q96 22 114 22 H172',
  city:'M9 64 H37 V37 H58 V56 H76 V20 H101 V50 H120 V30 H148 V60 H173',
  mountain:'M12 65 L48 28 L67 53 L105 14 L144 60 L168 36',
  water:'M12 52 Q32 30 52 52 T92 52 T132 52 T168 45',
  ready:'M44 66 V22 H110 V66 Z M62 22 V12 H134 V57 H111 M57 35 H96 M57 44 H96 M57 54 H81',
  departure:'M11 62 C43 68 79 42 108 30 S146 17 168 18 M12 56 V68 M162 18 H171 M168 14 V22',
  vienna:'M5 68 H175 M21 68 V51 H51 V68 M53 68 V48 L66 37 L82 48 V68 M68 48 V31 H72 V25 L77 8 L82 25 V30 H85 V57 H105 V68 M88 43 L98 37 L106 46 V57 M127 68 L141 44 L155 68 M141 24 V62 M121 43 H161 M127 29 L155 57 M155 29 L127 57 M161 43 A20 20 0 1 1 121 43 A20 20 0 1 1 161 43 Z',
  home:'M8 66 H172 M24 66 V29 H62 V66 M30 66 V35 H55 V66 M48 51 H51 M76 55 V30 H111 V55 Z M76 38 H111 M83 45 H88 M94 45 H99 M83 50 H88 M136 66 L131 54 H156 L152 66 M143 55 V35 Q143 26 154 24 Q153 35 143 38 M143 46 Q133 37 128 39 Q131 47 143 47',
  retrospective:'M11 57 C49 57 48 34 76 34 S105 53 123 43 S149 18 168 21 M12 52 V62 M76 29 V39 M123 38 V48 M168 16 V26',
};
const routeDetails={
  rail:'M118 25 V14 H151 L164 23 V32 H118 Z M124 14 V7 H145 V14 M126 20 H135 M142 20 H151 M147 38 A3 3 0 1 0 147 32 A3 3 0 1 0 147 38 M126 38 A3 3 0 1 0 126 32 A3 3 0 1 0 126 38',
  city:'M13 72 H170 M82 29 H94 M82 37 H94 M82 45 H94 M126 38 H142 M126 46 H142 M126 54 H142 M43 44 H52 M43 50 H52 M162 64 V49 M158 53 H166',
  mountain:'M12 75 H169 M40 38 L48 28 L55 38 M94 25 L105 14 L115 26 M146 70 Q153 60 166 59',
  water:'M12 62 Q32 40 52 62 T92 62 T132 62 T168 55 M13 72 H167 M80 40 H105 L98 48 H87 Z M92 22 V39 M94 24 L101 36 H94 Z',
  departure:'M8 71 H171 M25 71 V64 M57 71 V64 M89 71 V64 M121 71 V64 M153 71 V64',
  vienna:'M14 74 H170 M27 56 H44 M27 62 H44 M57 52 L65 45 L75 52 M57 58 L65 51 L75 58 M63 67 V60 H71 V67 M75 31 H80 M78 23 V35 M112 68 V53 H120 V68',
  home:'M17 73 H165 M29 24 H56 M80 22 H105 M132 19 H155',
};
function journeyDrawing(motif) {
  if(!motif)return null;
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 180 80');svg.setAttribute('aria-hidden','true');
  svg.setAttribute('class','ng-journey-drawing');
  for(const name of ['track','ink']){
    const line=document.createElementNS(svg.namespaceURI,'path');
    line.setAttribute('d',routePaths[motif]??routePaths.route);
    line.setAttribute('pathLength','1');line.setAttribute('class','ng-route-'+name);svg.append(line);
  }
  if(routeDetails[motif]){
    const accent=document.createElementNS(svg.namespaceURI,'path');
    accent.setAttribute('d',routeDetails[motif]);accent.setAttribute('class','ng-route-detail');svg.append(accent);
  }
  return svg;
}
function journeyLog(entries,{sequence=false}={}) {
  return h('ol',{class:'ng-journey-log'+(sequence?' ng-journey-sequence':''),tabindex:sequence?'0':null,
    'aria-label':sequence?tr('Earlier milestones'):null},...entries.map((entry,index)=>
    h('li',{'data-journey-entry':entry.id,style:'--journey-beat:'+index},
      h('time',{datetime:entry.date},compactDate(entry.date,{day:'numeric',month:'short',year:'numeric'})),
      h('strong',{},journeyName(entry)),journeyDetail(entry)?h('span',{},journeyDetail(entry)):null,
      !sequence?h('div',{class:'ng-journey-replay-actions'},
        button(tr('Replay milestone'),()=>playMilestones([entry],{replay:true})),
        entry.tripId&&ledger.records.some(row=>row.id===entry.tripId)?
          button(tr('Open trip record'),()=>navigate('Trips',{trip:entry.tripId,scroll:0})):null):null)));
}
const milestoneTiming={J01:3400,J02:3800,J03:4300,J04:4700,J05:4100,J06:3900,J07:8600};
const milestoneChapters={J01:'Savings milestone',J02:'Preparation complete',J03:'Scheduled departure',
  J04:'Arrival confirmed',J05:'Settling in',J06:'Trip started',J07:'Exchange complete'};
function homeMilestones(){
  const entries=journeyTimeline(ledger.settings);
  const done=new Set(entries.map(entry=>entry.kind));
  const count=Object.keys(milestoneChapters).filter(key=>done.has(key)).length;
  const upcoming=ledger.settings.departure_date>=today()&&!done.has('J03')?
    tr('Scheduled departure')+' · '+compactDate(ledger.settings.departure_date):'';
  const show=()=>transferDialog(tr('Milestones'),(modal,close)=>{
    modal.classList.add('ng-task-surface','ng-milestone-collection');
    const list=h('ul',{},...Object.entries(milestoneChapters).map(([key,title])=>{
      const matches=entries.filter(entry=>entry.kind===key);
      const last=matches.at(-1);
      return h('li',{},icon(last?'CircleCheck':'Circle'),h('div',{},h('strong',{},tr(title)),
        h('small',{},last?compactDate(last.date):tr('Ahead'))),last?button(tr('Replay'),async()=>{
          await close();playMilestones([last],{replay:true});
        }):null);
    }));
    const arrival=!done.has('J04')&&!done.has('J07');
    modal.append(list,h('div',{class:'ng-actions'},
      arrival?actionButton('Confirm arrival','MapPin',async()=>{await close();confirmJourney('arrival');}):null,
      done.has('J04')&&!done.has('J07')?actionButton('Confirm exchange completion','Flag',async()=>{await close();confirmJourney('completion');}):null,
      actionButton('Savings target','Target',async()=>{await close();journeyTargetEditor();})));
    const extra=entries.filter((entry,index)=>entries.findLastIndex(row=>row.kind===entry.kind)!==index);
    if(extra.length)modal.append(h('details',{},h('summary',{},tr('Earlier milestones')),journeyLog(extra)));
  },{quick:true});
  return h('button',{type:'button',class:'ng-home-milestones',onclick:show},icon('Award'),
    h('span',{},h('strong',{},tr('Milestones')),upcoming?h('small',{},upcoming):null),
    h('span',{},h('small',{},count+' / 7'),h('progress',{value:count,max:7,'aria-label':tr('Milestones completed')})),icon('ChevronRight'));
}
const milestoneMotifs={J03:'departure',J04:'city',J05:'home'};
function savingsMilestone(entry,reduced) {
  const reached=Math.min(100,Math.max(0,entry.balance/entry.target*100));
  const amountText=h('strong',{'aria-hidden':'true'},weeklyMoney(entry.balance));
  if(!reduced)requestAnimationFrame(()=>{
    if(amountText.isConnected)tweenNumbers(amountText,{value:Math.ceil(entry.target*entry.threshold/100)},{value:entry.balance},
      ({value})=>amountText.replaceChildren(weeklyMoney(value)));
  });
  return h('div',{class:'ng-moment-savings'},h('strong',{class:'ng-moment-threshold'},entry.threshold+'%'),
    h('p',{},h('span',{},tr('Confirmed Sunday balance')),amountText,h('span',{class:'ng-screen-reader'},amount(entry.balance,'HKD'))),
    h('div',{class:'ng-moment-savings-track',style:'--achieved:'+reached+'%;--threshold:'+entry.threshold+'%','aria-hidden':'true'},
      h('i',{class:'ng-moment-savings-fill'}),h('b',{class:'ng-moment-savings-marker'}),
      ...journeyThresholds.map(value=>h('span',{class:'ng-moment-tick',style:'--tick:'+value+'%'}))),
    h('p',{class:'ng-moment-savings-label'},h('span',{},tr('Savings target')),h('span',{},amount(entry.target,'HKD'))));
}
function preparationMilestone(entry) {
  return h('div',{class:'ng-moment-checklist'},
    h('div',{class:'ng-moment-checklist-art','aria-hidden':'true'},
      ...['CalendarCheck','ListChecks','Check'].map((name,index)=>h('div',{style:'--piece:'+index},icon(name)))),
    h('p',{},h('strong',{},String(entry.count)),' '+completedTaskLabel(entry.count)));
}
function travelMilestone(entry,motif){
  return h('div',{class:'ng-moment-travel-scene'},
    journeyDrawing(motif),
    entry.kind==='J03'?h('p',{},tr('Scheduled departure')):null);
}
function playMilestones(entries,{replay=false}={}) {
  if(milestoneCard||!entries.length||document.querySelector('dialog[open]'))return;
  const origin=document.activeElement;
  let next=0;
  const play=()=>{
    const entry=entries[next++];
    if(!entry){
      (origin?.isConnected?origin:pageHeading())?.focus({preventScroll:true});
      return;
    }
    const ending=entry.kind==='J07',trip=entry.kind==='J06';
    const motif=trip?entry.motif:milestoneMotifs[entry.kind];
    const reduced=reduceMotion();
    const duration=reduced?0:milestoneTiming[entry.kind];
    const timeline=ending?journeyTimeline(ledger.settings).filter(row=>row.kind!=='J07'):[];
    const artwork=entry.kind==='J01'?savingsMilestone(entry,reduced):entry.kind==='J02'?preparationMilestone(entry):
      ending?null:travelMilestone(entry,motif);
    const close=()=>card.close('continue');
    const card=h('dialog',{class:'ng-milestone-stage','data-kind':entry.kind,'data-motif':motif,'aria-labelledby':'ng-moment-title',
      'data-reduced':String(reduced),style:'--moment-time:'+duration+'ms'},
      h('div',{class:'ng-moment-inner'},
        h('header',{class:'ng-moment-header'},h('p',{},tr(milestoneChapters[entry.kind])),
          h('time',{datetime:entry.date},compactDate(entry.date,{day:'numeric',month:'long',year:'numeric'}))),
        h('div',{class:'ng-moment-scene'},
          h('div',{class:'ng-moment-copy'},h('h2',{id:'ng-moment-title',class:'ng-moment-title'},trip?entry.name:journeyName(entry)),
            trip?h('p',{},journeyName(entry)):entry.kind==='J05'?h('p',{},entry.count+' '+completedTaskLabel(entry.count)):
            ending?h('p',{},tr('Your recorded exchange milestones')):null),
          artwork,
          ending?(timeline.length?journeyLog(timeline,{sequence:true}):
            h('p',{class:'ng-moment-empty'},tr('Completion is the first milestone in this history.'))):null),
        h('footer',{class:'ng-moment-actions'},
          button(tr(duration?'Skip animation':'Continue'),close,'primary'))));
    milestoneCard=card;
    document.body.append(card);
    if(!openDialog(card)){milestoneCard=null;card.remove();return;}
    card.querySelector('button')?.focus({preventScroll:true});
    const timer=duration&&!replay?setTimeout(close,duration):null;
    if(ending)card.querySelector('.ng-journey-sequence')?.addEventListener('focusin',()=>clearTimeout(timer));
    card.addEventListener('close',()=>{
      clearTimeout(timer);card.remove();milestoneCard=null;
      play();
    },{once:true});
  };
  play();
}
function savingsJourneyRail() {
  const {target}=journeySettings(ledger.settings);
  const sunday=sundayHistory(ledger.settings).at(-1);
  if(!target||!sunday)return null;
  const progress=Math.min(10000,Math.max(0,Math.round(sunday.balance/target*10000)));
  const next=journeyThresholds.find(marker=>sunday.balance<Math.ceil(target*marker/100));
  const bar=financialFigure(h('span',{class:'ng-journey-fill',style:'--journey-fill:'+progress/100+'%'}),
    'savings:bar:progress',progress,(node,value)=>node.style.setProperty('--journey-fill',value/100+'%'));
  const value=financialFigure(h('strong',{},moneyText(sunday.balance,'HKD')),'savings:current',sunday.balance,
    (node,cents)=>node.replaceChildren(moneyText(cents,'HKD')));
  return h('section',{class:'ng-journey-savings','aria-label':tr('Savings journey')},
    h('div',{class:'ng-journey-saving-heading'},h('div',{},h('h2',{},tr('Savings journey')),
      h('small',{},compactDate(sunday.end)+' · '+tr('Latest Sunday balance'))),value),
    h('div',{class:'ng-journey-meter',role:'progressbar','aria-label':tr('Savings target'),'aria-valuemin':'0',
      'aria-valuemax':'100','aria-valuenow':String(progress/100),'aria-valuetext':amount(sunday.balance,'HKD')+' / '+amount(target,'HKD')},
      bar,...journeyThresholds.map(marker=>h('i',{'data-marker':marker,style:'--marker:'+marker+'%','aria-hidden':'true'}))),
    h('div',{class:'ng-journey-saving-caption'},h('small',{},next?tr('Next marker')+' · '+next+'%':tr('Target reached')),
      h('small',{},tr('Target')+' · '+amount(target,'HKD'))),
    h('p',{class:'ng-journey-reached',role:'status'}));
}
function journeyTargetEditor() {
  const {target}=journeySettings(ledger.settings);
  transferDialog(tr('Savings target'),(modal,close)=>{
    const input=h('input',{name:'journey_target',inputmode:'decimal',type:'text',required:true,value:target?savingsDigits(target):''});
    const form=h('form',{class:'ng-entry-form'},entryField(tr('Target in HKD'),input),
      h('p',{class:'ng-caption'},tr('Progress uses the latest saved Sunday balance. Setting a target does not record a past milestone.')));
    entrySubmit(form,modal,close,'Save',async current=>{
      const target=savingsCents(input.value);
      if(!target||target<0)throw Error('Enter a positive HKD savings target.');
      const next=clone(current);
      setJourneyTarget(next.settings,target,sundayHistory(current.settings).at(-1)?.balance);
      return {next,reason:'Set journey savings target',message:'Saved on this device.'};
    });
    modal.append(form);
  },{quick:true});
}
const journeyConfirmText={
  arrival:['Confirm arrival','Record today only if you have arrived at your exchange destination.'],
  trip:['Confirm trip start','Record today only if this trip has actually begun.'],
  completion:['Confirm exchange completion','Record today only if your exchange has actually ended.'],
};
function confirmJourney(intent,trip=null) {
  const [title,description]=journeyConfirmText[intent];
  transferDialog(tr(title),(modal,close)=>{
    const motif=trip?h('select',{name:'journey_motif'},...tripMotifs.map((value,index)=>
      h('option',{value},tr(['General route','Rail journey','City visit','Mountain route','Waterside visit'][index])))):null;
    const confirm=button(tr(title),()=>run(async()=>{
      confirm.disabled=true;
      try{
        await save(clone(ledger),title,ledger.revision,{journeyIntent:intent,tripId:trip?.id,motif:motif?.value});
        await close();
      }finally{confirm.disabled=false;}
    }),'primary');
    modal.append(h('p',{},tr(description)),h('p',{class:'ng-caption'},compactDate(today())),
      motif?h('label',{class:'ng-field'},h('span',{},tr('Trip setting')),motif):null,
      h('footer',{class:'ng-scoped-apply'},confirm,button(tr('Cancel'),()=>void close())));
  },{quick:true});
}
function tripOpeningAction(trip) {
  const entries=journeyTimeline(ledger.settings),started=entries.find(row=>row.id==='J06:'+trip.id);
  if(started)return null;
  if(trip.data.status!=='CONFIRMED'||entries.some(row=>row.kind==='J07'))return null;
  return actionButton('Start trip','Play',()=>confirmJourney('trip',trip),{kind:'primary'});
}
let checkingDeparture=false;
async function checkJourneyDate() {
  if(!ledger||migrationRequired||checkingDeparture||document.querySelector('dialog[open]')||ledger.settings.departure_date!==today()||
    journeySettings(ledger.settings).events.some(row=>row.kind==='J03'||row.kind==='J07'))return;
  checkingDeparture=true;
  try{await save(clone(ledger),'Configured departure day',ledger.revision,{journeyIntent:'departure',announce:false});}
  catch(error){console.debug('Departure day will be checked again.',error.message);}
  finally{checkingDeparture=false;}
}
function subsidies(host) {
  const grants=ledger.records.filter(row=>row.entity==='grant');
  const receipts=ledger.records.filter(row=>row.entity==='cash_event'&&row.data.kind==='INCOME'&&!row.data.voided&&row.data.related_id&&
    grants.some(grant=>grant.id===row.data.related_id));
  host.append(h('div',{class:'ng-context-records'},...(grants.length?grants.map(row=>recordRow(row)):
      [h('p',{class:'ng-empty'},tr('Add a subsidy to track its approval and expected disbursement.'))])));
  if(receipts.length)host.append(sectionDisclosure('subsidy-receipts','Grant receipt history',
    child=>child.append(...receipts.map(row=>recordRow(row))),'history'));
}
function subsidyPanel() {
  const model=renderedModel;
  const summaries=[[model.missing&&model.approved>0?'Approved outstanding with known rates':'Approved outstanding',approvedDisplay(model)],
    ['Received funding',sumKnown(model.grants.map(row=>row.receivedCents))]];
  return h('section',{class:'ng-finance-panel ng-finance-subsidies','aria-labelledby':'ng-subsidies-heading'},
    h('header',{class:'ng-finance-panel-heading'},h('h2',{id:'ng-subsidies-heading'},tr('Subsidies')),
      h('div',{class:'p4-commands','aria-label':tr('Subsidy actions')},editAction('Add subsidy','Plus','grant',{status:'可申請',currency:'HKD'}),aiImportAction('subsidy'))),
    !model.grants.length?h('p',{class:'ng-caption'},tr('Track approvals and payments here.')):null,
    model.grants.length?h('dl',{class:'ng-subsidy-summary'},...summaries.map(([label,value])=>
      h('div',{},h('dt',{},tr(label)),h('dd',{},moneyText(value,'HKD'))))):null,
    model.missing?h('p',{class:'ng-caption'},tr('Approved funding needs review.'),' ',
      button(tr('Funding details'),grantDiagnostics)):null,
    sectionDisclosure('subsidy','Manage subsidies',subsidies,'subsidy',String(model.grants.length)));
}
function financialActions(host) {
  const grants=new Set(ledger.records.filter(row=>row.entity==='grant').map(row=>row.id));
  const rows=ledger.records.filter(row=>['balance','account','account_transfer','savings_deposit','loan'].includes(row.entity)||
    row.entity==='cash_event'&&row.data.kind!=='INCOME'&&!grants.has(row.data.related_id));
  host.append(h('div',{class:'ng-actions ng-context-actions'},
    editAction('Add savings','funds','savings_deposit',{direction:'IN'}),
    editAction('Reconcile opening balance','sync','balance',{scope:'EXCHANGE'}),
    editAction('Add account','funds','account'),editAction('Transfer between accounts','transfer','account_transfer'),
    editAction('Add loan','payment','loan'),editAction('Record cash movement','payment','cash_event')),
    ...rows.map(row=>recordRow(row)));
  fundingWorkspace(host);
}
function incomePanel(host) {
  const direct=ledger.records.filter(row=>row.entity==='cash_event'&&row.data.kind==='INCOME'&&!row.data.voided&&!row.data.related_id)
    .sort((a,b)=>b.data.date.localeCompare(a.data.date));
  host.append(h('div',{class:'ng-actions ng-context-actions'},aiImportAction('finance')),
    h('p',{class:'ng-caption'},tr('Actual income received')),
    h('dl',{class:'ng-plan-summary ng-income-totals'},...[['week','This week'],['month','This month']].map(([key,label])=>{
      const value=periodMoney(ledger,key).income;
      return h('div',{},h('dt',{},tr(label)),financialFigure(h('dd',{},moneyText(value)),
        'received:'+key,value,(node,cents)=>node.replaceChildren(moneyText(cents))));
    })),
    sectionDisclosure('income-history','Income history',child=>{
      workAnalytics(child);
      child.append(h('h3',{},tr('Recorded income')),...(direct.length?direct.map(row=>recordRow(row)):
        [h('p',{class:'ng-empty'},tr('Direct income appears here after it is saved.'))]));
    },'history'),
    sectionDisclosure('income-students','Students and lesson records',child=>listView('Work',child,{withWorkTools:false}),'students'),
    sectionDisclosure('income-calendar','Timetable',workCalendar,'calendar'),
    sectionDisclosure('income-timer','Earnings timer',child=>child.append(timerPanel()),'timer'),
    sectionDisclosure('income-handoff','Work backup and handoff',workDataTools,'backup'));
}
function financeDashboard() {
  const panel=h('section',{class:'ng-period-dashboard','aria-label':tr('Cash movement statistics')});
  const summary=h('div',{class:'ng-period-summary'});
  const tabset=segments('finance-period','Financial period',[['week','This week'],['month','This month']],financePeriod,key=>{
    const before=periodMoney(ledger,financePeriod);
    financePeriod=key;
    draw(before);
  });
  function draw(before) {
    const report=periodMoney(ledger,financePeriod);
    const display=value=>value===null?tr('No recorded value'):amount(value);
    const totals=h('dl',{class:'ng-plan-summary'},
      ...[['Income','income'],['Expenditure net of refunds','spending'],['Net cash change','net']]
        .map(([text,key])=>h('div',{},h('dt',{},tr(text)),financialFigure(
          h('dd',{'data-period-metric':key},report[key]===null?display(null):moneyText(report[key])),
          'period:'+financePeriod+':'+key,report[key],(node,cents)=>node.replaceChildren(moneyText(cents))))));
    const highest=Math.max(1,...report.slices.flatMap(row=>[Math.abs(row.income??0),Math.abs(row.spending??0)]));
    const output=h('output',{id:'ng-finance-chart-readout',class:'ng-chart-readout',role:'status'});
    const choices=report.slices.map(slice=>{
      const label=compactDate(slice.from)+(slice.from===slice.to?'':' – '+compactDate(slice.to));
      const text=label+' · '+tr('Income')+' '+display(slice.income)+' · '+tr('Expenditure')+' '+display(slice.spending);
      const value=(key)=>h('i',{'data-kind':key,'data-known':String(slice[key]!==null),
        style:'--bar:'+Math.abs(slice[key]??0)/highest*100+'%'});
      return {key:slice.from,label:text,control:h('button',{type:'button',class:'ng-period-point','aria-label':text},
        h('span',{'aria-hidden':'true'},value('income'),value('spending')),h('small',{},compactDate(slice.from)))};
    });
    const chartKey='cash-period-'+financePeriod;
    if(choices.length&&!choices.some(choice=>choice.key===chartSelections.get(chartKey)))chartSelections.set(chartKey,choices.at(-1).key);
    chartControls(chartKey,output,choices);
    summary.replaceChildren(totals,h('div',{class:'ng-period-chart',role:'group','aria-label':tr('Income and expenditure by date')},
      ...choices.map(row=>row.control)),output,
      h('p',{class:'ng-caption'},tr('Net cash change includes recorded savings transfers, security deposits and financing movements.')));
    if(before)animateAmounts(summary,before,report);
  }
  panel.append(h('div',{class:'ng-finance-heading'},h('h2',{},tr('Cash activity')),tabset),summary,
    sectionDisclosure('trends','Spending forecast',spending,'ChartNoAxesCombined'));draw();
  return panel;
}
function showSection(route,id) {
  let settingsContext;
  if(route==='Settings'){
    if(id==='exchange-rates'){
      navigate(route,{settingsDetail:'currency',scroll:0},{after:()=>pageHeading().focus({preventScroll:true})});
      return;
    }
    if(['gen1','transfer','welcome-settings'].includes(id)){secondarySections.add('settings-advanced');settingsPane='data';}
    if(['cash-planning','diagnostics','migration','audit'].includes(id)){secondarySections.add('settings-advanced');settingsPane='data';}
    if(['migration','audit'].includes(id))secondarySections.add('diagnostics');
    if(id==='exchange-dates')settingsPane='exchange-dates';
    settingsContext={settingsDetail:settingsPane,scroll:0};
  }
  secondarySections.add(id);
  navigate(route,route==='Pre-departure'?{scroll:0}:settingsContext,{after:()=>{
    const label=content.querySelector('#ng-section-'+id)?.parentElement.querySelector('summary');
    (label??(route==='Settings'?content.querySelector('.ng-settings-choices [aria-current=true]'):null))?.focus();
  }});
}
function leaveInlineEditor() {
  if(!inlineEditor)return true;
  if(form.querySelector('[type=submit]')?.disabled)return false;
  if(form.dataset.dirty==='true'&&!confirm('Discard unsaved changes?'))return false;
  form.dataset.dirty='false';void dismissEditor(dialogOpener);return true;
}
function navigate(name,context=viewState.get(name),{after,immediate=false}={}) {
  if(!tabs.includes(name))return;
  pageTransitions.cancel();
  if(name===view&&arguments.length===1)return;
  if(name!==view&&content.querySelector('.ng-fx-override[data-dirty=true]')&&!confirm('Discard unsaved changes?'))return;
  if(name!==view&&!leaveStageZero())return;
  if(!leaveInlineEditor())return;
  if(!leaveInlineWeekly())return;
  if(!ledger){
    view=name;showOpeningWorkspace();
    return;
  }
  const previous=view;
  rememberNavigation();
  const update=deferHomeEntrance=>{
    restoreNavigationContext(name,context);
    settingsDetail=name==='Settings'?context?.settingsDetail??null:null;
    prepTool=name==='Pre-departure'?context?.prepTool??(!context&&name===previous?prepTool:null):null;
    view=name;query=context?.query??'';filterEntity=context?.filterEntity??'';filterCategory=context?.filterCategory??'';
    if(name==='Home'&&name!==previous)homeArrivalPending=true;
    currentTrip=name==='Trips'?context?.trip??null:null;
    if(name!==previous&&history.state?.workieRoute!==name)history.pushState({...history.state,workieRoute:name,workieTrip:currentTrip},'');
    stopMotion(content,'slide');
    say('');
    const reveal=render({deferHomeEntrance});
    window.scrollTo({top:context?.scroll??0,behavior:'instant'});resetChrome?.();
    if(name!==previous)(pageHeading().getClientRects().length?pageHeading():content).focus({preventScroll:true});
    after?.();
    return reveal;
  };
  const direction=Math.sign(tabs.indexOf(name)-tabs.indexOf(previous));
  pageTransitions.start(update,immediate||root.hasAttribute('data-stage-landing')?0:direction);
}
function showOpeningWorkspace(){
  const layout={Home:'home',Budget:'records',Trips:'records','Pre-departure':'prep',Settings:'settings'}[view]??'home';
  content.replaceChildren(workspaceSkeleton(h,layout,tr('Opening your records')));
  root.dataset.route=view;
  root.dataset.folio=String(view in folioTitles);
  root.querySelector('#ng-page-title').textContent=tr(folioTitles[view]??view);
  for(const item of document.querySelectorAll('[data-ng-view]'))
    item.setAttribute('aria-current',item.dataset.ngView===view?'page':'false');
}
async function start() {
  view=samplePreview?'Budget':'Home';
  installControlMotion(document);
  for(const event of ['focusout','close'])document.addEventListener(event,()=>queueMicrotask(flushFXPresentation),true);
  settingsColumns.addEventListener('change',()=>{
    if(!ledger||view!=='Settings'||root.hidden)return;
    if(content.querySelector('.ng-fx-override[data-dirty=true]')){
      content.querySelector('.ng-settings-hub')?.toggleAttribute('data-focused',!settingsColumns.matches);
      if(!settingsColumns.matches)settingsDetail=settingsPane;return;
    }
    render();
  });
  root=h('section',{id:'nextgen-workspace',class:'ng-workspace-shell','aria-label':'Workie'});
  status=h('p',{id:'ng-status',role:'status',class:'ng-status'});
  content=h('div',{id:'ng-content',class:'ng-workspace-grid',tabindex:'-1'});

  const destination=name=>{
    const item=button(name,()=>navigate(name));
    item.replaceChildren(h('i',{'data-lucide':routeIcons[name],'aria-hidden':'true'}),h('span',{class:'ng-nav-label'},name));
    if(name==='Pre-departure')item.append(h('span',{class:'ng-nav-short','aria-hidden':'true'},'Prep'));
    item.dataset.ngView=name;item.dataset.ngLabel=name;return item;
  };
  const themeButton=button('',()=>run(async()=>{
    const dark=!document.documentElement.classList.contains('dark');
    await changeTheme(dark?'dark':'light');
  }));
  themeButton.id='ng-theme';themeButton.disabled=true;themeButton.classList.add('ng-icon-button');
  themeButton.setAttribute('aria-label','Switch light and dark appearance');
  themeButton.setAttribute('aria-pressed',String(document.documentElement.classList.contains('dark')));
  themeButton.append(h('i',{'data-lucide':'sun','aria-hidden':'true'}));
  const currencyButton=button('',()=>run(async()=>{
    if(!ledger)return;
    await setMoneyDisplay(displayMode(ledger)==='HKD'?'ORIGINAL':'HKD');
  }));
  currencyButton.id='ng-currency';currencyButton.disabled=true;currencyButton.classList.add('ng-icon-button');
  currencyButton.setAttribute('aria-label','Switch display currency');
  currencyButton.append(h('i',{'data-lucide':'banknote','aria-hidden':'true'}));
  undoControl=actionButton('Undo','Undo2',()=>void changeHistory('undo'),{only:true});
  undoControl.id='ng-global-undo';
  undoHistory=h('div',{class:'ng-undo-history'});
  undoFeedback=h('span',{class:'ng-screen-reader',role:'status'});
  const undoTools=h('div',{class:'ng-undo-tools'},undoControl,undoFeedback);
  refreshUndo();
  document.addEventListener('keydown',event=>{
    const key=event.key.toLowerCase();
    if(!(event.metaKey||event.ctrlKey)||event.altKey||!['y','z'].includes(key)||
      event.target.closest?.('input,textarea,select,[contenteditable=true]')||document.querySelector('dialog[open]'))return;
    event.preventDefault();
    void changeHistory(key==='y'||event.shiftKey?'redo':'undo');
  });
  const tool=(label,icon,action)=>h('button',{type:'button',class:'ng-button v3-tool','data-ng-label':label,
    'aria-label':label,onclick:()=>{if(ledger)action();}},
    h('i',{'data-lucide':icon,'aria-hidden':'true'}),h('span',{class:'ng-nav-label'},label));
  root.append(h('div',{class:'ng-masthead'},
    h('div',{class:'ng-chrome-brand'},
    h('a',{class:'folio-wordmark',href:'#',onclick:event=>{event.preventDefault();if(ledger)navigate('Home');}},'Workie',
      h('span',{'aria-hidden':'true'},'·')),h('span',{class:'ng-compact-title','aria-hidden':'true'})),
    h('div',{class:'ng-header-tools'},
      undoTools,currencyButton,themeButton)),
    workspaceHeader(),status,
    h('aside',{id:'ng-release-notice',class:'ng-release-notice',role:'status',hidden:true}),
    h('aside',{id:'ng-migration-choice',class:'ng-warning',hidden:true},
      h('p',{},tr('Workie found records from an earlier version. Review these records or choose a Gen 1 backup. Synced records from other devices do not load automatically.')),
      actionButton('Restore Gen 1 data','import',chooseLegacyBackup)),content);
  document.querySelector('#views-root').prepend(root);
  const skip=document.querySelector('.skip-content-link');
  skip.addEventListener('click',event=>{
    if(root.hidden)return;
    event.preventDefault();
    pageHeading().focus();
  });
  const destinations=h('nav',{id:'ng-mobile-navigation','aria-label':'Workie destinations'},...tabs.map(destination));
  const masthead=root.querySelector('.ng-masthead');
  masthead.append(destinations);
  pageTransitions=workspaceTransitions({content,heading:root.querySelector('.ng-page-header'),masthead,
    navigation:destinations,onFinish:flushFXPresentation,onError:error=>say(error.message,true)});
  document.body.classList.add('ng-mounted');
  resetChrome=adaptiveChrome(document,window);
  document.addEventListener('pointerdown',event=>{
    for(const menu of document.querySelectorAll('.ng-command-menu[open]'))if(!menu.contains(event.target))menu.open=false;
  });
  window.lucide?.createIcons();
  history.replaceState({...history.state,workieRoute:view},'');
  window.addEventListener('popstate',event=>{
    const route=event.state?.workieRoute;
    if(!ledger||root.hidden||!tabs.includes(route))return;
    if(route!==view||route==='Trips'&&currentTrip!==(event.state.workieTrip??null)) {
      navigate(route,{...viewState.get(route),trip:event.state.workieTrip});
    }else pageTransitions.cancel();
  });
  setInterval(()=>{
    const clock=document.querySelector('#ng-timer-clock');
    const timer=ledger?.settings.timer;
    if(clock&&timer?.running) {
      clock.textContent=timerReadout(timer);
      document.querySelector('#ng-timer-earnings').textContent=timerEarnings(timer);
    }
  },1000);
  const returnFromLegacy=after=>{
    window.requestBudgetClose(()=>{
      document.body.classList.remove('ng-legacy-open');
      document.body.classList.add('ng-active');root.hidden=false;returnButton.hidden=true;render();
      pageHeading().focus({preventScroll:true});
      after?.();
    });
  };
  const returnButton=button(tr('Return to NextGen'),()=>returnFromLegacy());
  document.querySelector('#legacy-ai-import')?.addEventListener('click',()=>returnFromLegacy(()=>openAIImport('finance')));
  returnButton.id='ng-return';returnButton.hidden=true;
  document.body.append(returnButton);
  dialog=h('dialog',{id:'ng-editor','aria-labelledby':'ng-editor-title'});form=h('form',{onsubmit:submitEditor});
  window.visualViewport?.addEventListener('resize',adjustEditorViewport);
  window.visualViewport?.addEventListener('scroll',adjustEditorViewport);
  form.addEventListener('input',event=>{
    form.dataset.dirty='true';
    event.target.removeAttribute('aria-invalid');event.target.removeAttribute('aria-errormessage');
    if(!form.querySelector('[aria-invalid=true]'))form.querySelector('#ng-form-error').textContent='';
  });
  dialog.addEventListener('cancel',event=>{event.preventDefault();closeEditor();});
  matchMedia('(min-width: 881px)').addEventListener('change',event=>{
    if(!event.matches||!dialog.open||!['Budget','Trips'].includes(view))return;
    const focused=document.activeElement;
    dialog.close();openDialog(dialog);
    if(focused?.isConnected)focused.focus({preventScroll:true});
  });
  dialog.append(form);document.body.append(dialog);
  document.body.classList.add('ng-active');
  showOpeningWorkspace();
  if(samplePreview)sampleAssets={
    ...await import('./p4-fixture.mjs'),
    ...await import('./p4-itinerary-review.mjs'),
  };
  ledger=await readLedger()??(samplePreview?await commitLedger(0,sampleAssets.stageZeroLedger(),'Stage 0 synthetic fixture'):null);
  if(ledger){
    try{
      const previous=localStorage.getItem(scenarioStorageKey());
      if(previous!==null){
        const selection=migrateTripScenario(ledger,previous);
        if(selection){
          const next=clone(ledger);next.settings.trip_scenario=selection;
          ledger=await commitLedger(ledger.revision,next,'Migrate trip funding selections');
          channel?.postMessage(ledger.revision);
        }
        removeLegacyTripScenario();
      }
    }catch(error){console.warn('Trip funding selection migration will retry on reload.',error);}
  }
  migrationRequired=!ledger&&localStorage.getItem('tutoring_data')!==null;
  window.addEventListener('storage',event=>{
    if(event.key==='tutoring_data'&&ledger&&!ledger.revision&&!root.hidden&&!dialog.open) {
      migrationRequired=event.newValue!==null;
      render();
    }
  });
  channel?.addEventListener('message',async()=>{
    window.dispatchEvent(new Event('workie-ledger-change'));
    if(dialog.open||inlineEditor||inlineWeekly||document.querySelector('.p4-workspace[data-editing],.p4-workspace[data-stage-editing],.ng-fx-override[data-dirty=true]')) {say('Another tab changed the data. Finish or cancel your draft, then reload before saving.',true);return;}
    const saved=await readLedger();
    if(saved){ledger=saved;migrationRequired=false;render();discoverRates();}
  });
  if(ledger)markActive();
  ledger??=emptyLedger();
  themeButton.disabled=currencyButton.disabled=false;
  fxService=createFXService({getLedger:()=>ledger,onChange:ratePresentationChanged});
  fxService.attach();
  const startButton=button(tr('Review existing records'),()=>run(async()=>{
    renderMigrationPreview(await migrationPreview(localStorage));
  }),'primary');
  startButton.id='ng-review-migration';
  root.querySelector('#ng-migration-choice').append(startButton);
  document.body.classList.add('ng-active');
  document.documentElement.classList.remove('ng-boot');
  render();
  queueMicrotask(discoverRates);
  if(!previewMode&&(localStorage.getItem('workie-sync-auto')||localStorage.getItem('workie-sync-session')))void syncControllerReady().catch(()=>{});
  void checkJourneyDate();
  window.addEventListener('focus',()=>{void checkJourneyDate();void checkAvailableRelease();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){void checkJourneyDate();void checkAvailableRelease();}});
  void checkAvailableRelease();
  setInterval(()=>void checkJourneyDate(),60000);
  if(!root.hasAttribute('data-stage-landing')&&!localEmptyPreview&&!establishedWorkspace()&&!localStorage.getItem(welcomePreference))onboarding();
  else if(!migrationRequired&&(ledger.settings.welcome_step||
    ledger.legacy&&!ledger.settings.history_setup_complete&&!localStorage.getItem(historyPreference)))onboarding();
}
if(typeof document!=='undefined') start().catch(error=>{
  document.documentElement.classList.remove('ng-boot');
  if(status) {
    say(tr('Could not open the workspace.')+' '+tr(error.message),true);
    document.body.classList.add('ng-active');
    root.querySelectorAll('.ng-header-tools button,.ng-nav button').forEach(control=>{control.disabled=true;});
    document.querySelectorAll('#ng-mobile-navigation button,#ng-sidebar button').forEach(control=>{control.disabled=true;});
    content.replaceChildren(h('section',{class:'ng-surface ng-empty-state','data-state':'error'},h('h2',{},tr('Could not open your records')),
      h('p',{class:'ng-caption'},tr('Try again, or open the earlier workspace to make a recovery copy.')),
      button(tr('Retry opening Workie'),()=>location.reload(),'primary'),
      !previewMode?h('a',{class:'ng-landing-update',href:'./update.html'},tr('Update Workie')):null,
      button(tr('Open legacy workspace'),()=>openLegacy(()=>window.switchTab('settings')))));
  }
  else console.error(error);
});
