import {workspaceSkeleton} from './workspace-skeleton.mjs';
import {recommendationField,recommendationEditor,readPaymentRecommendations} from './payment-recommendations.mjs';
import {prepareAIWithRates,referenceFingerprint} from './ai-preparation.mjs';
import {TransferSyntaxError,aiImportRegistry,parseWtp,schema,aiImportLimits,aiModuleLookup,linkablePayment,costPaymentLink} from './wtp.mjs';
import {importScopes,transferExample,describeAIImportFailure} from './wtp-prompt.mjs';
import {cents,paymentValue,prepareAIImport,today,weeklyBalanceEffect} from './ledger.mjs';
import {budgetBreakdown,planPosition,planningModel,refundableMetrics,travelCapacity} from './product-finance.mjs';
import {valuationLedger,displayQuote} from './rates.mjs';
import {sundayHistory} from './weekly-settlement.mjs';
import {replaceMotion,stopMotion} from './interaction.mjs';
import {fxAuditContext,conversationContext,conversationEntities,conversationInstructions,planningModules} from './ai-context.mjs';
import {dialogTransform} from './live-motion.mjs';
import {fxLabelEditor,exchangeImpliedCost,fxPosition} from './fx-management.mjs';
import {paymentBudgetOverview} from './fx-funding-overview.mjs';
import {fundingChecks} from './fx-funding-check.mjs';

const paymentTypes=new Set(['expense','bill_payment']);
const movementTypes=new Set(['cash_event','savings_deposit','account_transfer','fx_exchange']);
const own=(object,key)=>Object.hasOwn(object,key);
function contextPreference() {
  try{return JSON.parse(localStorage.getItem('workie-ai-context-v1'))??{};}catch{return {};}
}
function saveContextPreference(preference) {
  try{localStorage.setItem('workie-ai-context-v1',JSON.stringify(preference));}catch{}
}
const counts=changes=>({
  added:changes.filter(row=>row.op==='ADD').length,
  updated:changes.filter(row=>row.op==='UPDATE').length,
  payments:changes.filter(row=>row.op==='ADD'&&paymentTypes.has(row.entity)).length,
  paymentUpdates:changes.filter(row=>row.op==='UPDATE'&&paymentTypes.has(row.entity)).length,
  movements:changes.filter(row=>movementTypes.has(row.entity)).length,
});
const changedFields=({before,after})=>[...new Set([...Object.keys(before??{}),...Object.keys(after)])]
  .filter(key=>key!=='entry_created_at'&&JSON.stringify(before?.[key])!==JSON.stringify(after[key]));
const projected=(ledger,selection)=>planningModel(ledger,sundayHistory(ledger.settings).at(-1),today(),valuationLedger(ledger),selection);

function financialProjection(current,after,changes,selection) {
  const from=projected(current,selection),to=projected(after,selection);
  const scopes=new Set([null]);
  const priorRows=new Map(current.records.map(record=>[record.id,record.data]));
  const updatedRows=new Map(after.records.map(record=>[record.id,record.data]));
  for(const row of changes){
    for(const [item,rows] of [[row.before,priorRows],[row.after,updatedRows]]){
      if(item?.trip_id)scopes.add(item.trip_id);
      const related=rows.get(item?.related_id);
      const associatedTrip=related?.trip_id??rows.get(item?.budget_item_id??related?.budget_item_id)?.trip_id;
      if(associatedTrip)scopes.add(associatedTrip);
    }
    if(row.entity==='trip')scopes.add(row.record_id);
  }
  const results=[];
  function add(label,before,after,group=null) {
    if(before===null||JSON.stringify(before)!==JSON.stringify(after)||after?.incomplete)results.push({label,before,after,group});
  }
  for(const scope of scopes){
    const first=planPosition(from,scope),last=planPosition(to,scope);
    if(!first.obligations.length&&!last.obligations.length)continue;
    const subject=scope?after.records.find(row=>row.id===scope)?.data.description:null;
    add(scope?'Trip planned costs':'Planned expenditure',budgetBreakdown(first.obligations,'planned'),
      budgetBreakdown(last.obligations,'planned'),subject);
    add(scope?'Trip balance still to pay':'Budget still to pay',budgetBreakdown(first.obligations,'cents'),
      budgetBreakdown(last.obligations,'cents'),subject);
  }
  add('Trips still to pay',travelCapacity(from,current.records.filter(record=>record.entity==='trip')).tripsOutstanding,
    travelCapacity(to,after.records.filter(record=>record.entity==='trip')).tripsOutstanding);
  if(from.available!==to.available)add('Available cash',from.available,to.available);
  if(from.expected!==to.expected)add('Expected funding',from.expected,to.expected);
  return results;
}

export function mountAIImport(host,close,{h,button,icon,tr,names,fieldLabel,fieldValue,amount,dateLabel,
  getLedger,getScenario=()=>new Set(),readDraft,save,onDone,onView,onResume,rateService,initialScope='all',tripId=null,startAt='choice',itineraryReviewSample=null,fxAudit=false}) {
  host.classList.add('ng-ai-import');
  host.lang=getLedger().settings.language??'en';
  if(!own(importScopes,initialScope))initialScope='all';
  const area=h('div',{class:'ng-ai-flow'});
  const footer=h('footer',{class:'ng-scoped-apply ng-ai-footer'});
  const steps=h('ol',{class:'ng-import-steps','aria-label':tr('Import stages')},
    ...['Prepare','Response','Review'].map(label=>h('li',{},h('i',{'aria-hidden':'true'}),tr(label))));
  const scopeKey='workie-ai-session-v2:',key=JSON.stringify([initialScope,tripId,...(fxAudit?['allocation-audit']:[])]);
  const pendingKey='workie-ai-pending-response-v2';
  const readSession=(id=key)=>{try{return JSON.parse(localStorage.getItem(scopeKey+id))??{};}catch{return {};}};
  const saved=readSession(),seed=readDraft();
  const options=initialScope==='fx'?['fx','budget','trips']:Object.keys(planningModules);
  const ids=value=>Array.isArray(value)?value.filter(id=>typeof id==='string'):[];
  const scopes=new Set(Array.isArray(saved.modules)?ids(saved.modules).filter(value=>options.includes(value)):
    (initialScope==='all'?options:[initialScope==='subsidy'?'finance':initialScope]));
  let run=0,stage='',draft=seed||saved.draft||'',plan,confirm,saving=false,authorized=seed?null:saved.authorized,nextAuthorization=seed?null:saved.nextAuthorization;
  let intent=['add','update','both'].includes(saved.intent)?saved.intent:'both';
  let mode=(saved.mode??contextPreference().mode)==='new'?'new':'existing';
  let related=Boolean(saved.related),inventory=['partial','identities','details'].includes(saved.inventory)?saved.inventory:'partial';
  let partial=Boolean(saved.partial);
  const selection=new Set(ids(saved.selection)),excluded=new Set(ids(saved.excluded));
  const linkPayments=new Set(ids(saved.linkPayments));
  function persist(){
    try{
      localStorage.setItem(scopeKey+key,JSON.stringify({modules:[...scopes],intent,mode,related,inventory,
        partial,selection:[...selection],excluded:[...excluded],linkPayments:[...linkPayments],authorized,nextAuthorization,draft}));
      if(draft.trim()||authorized||nextAuthorization)localStorage.setItem(pendingKey,key);
      else if(localStorage.getItem(pendingKey)===key)localStorage.removeItem(pendingKey);
    }catch{}
  }
  let source,diagnostic,remedies,check,feedback;
  const caption=text=>h('p',{class:'ng-caption'},tr(text));
  const heading=(label,detail)=>h('div',{class:'ng-ai-heading'},h('h3',{tabindex:'-1'},tr(label)),caption(detail));
  const action=(name,call,kind)=>button(tr(name),call,kind);
  function exportButtonStyle(control,glyph){const mark=icon(glyph);if(mark)control.prepend(mark);}
  const moduleLabel=key=>tr(importScopes[key]);
  const monthLabel=month=>dateLabel(month+'-01',{month:'long',year:'numeric'});
  const visibleName=row=>row?.data.description||tr(names[row?.entity]??'Record');
  const textValue=(entity,data,key,map)=>data?.[key]==null||data[key]===''?tr('Not set'):fieldValue(entity,data,key,map,{native:true});
  function setStage(value,body,actions,{focus=true}={}) {
    const previous=stage;
    const from=host.open&&previous?host.getBoundingClientRect():null;
    stopMotion(host,'morph');
    stage=value;run++;
    host.dataset.aiStage=value;
    const title=host.querySelector(':scope > header h2');
    if(title)title.textContent=tr('AI Import');
    const index={prepare:0,paste:1,review:2,done:3}[value]??-1;
    [...steps.querySelectorAll('li')].forEach((step,number)=>{
      step.dataset.complete=String(number<index);
      if(number===index)step.setAttribute('aria-current','step');else step.removeAttribute('aria-current');
    });
    area.replaceChildren(...(index<0?[body]:[steps,body]));footer.replaceChildren(...actions);
    if(!host.open)return;
    const scroll=host.querySelector('.ng-sheet-body');
    if(scroll)scroll.scrollTop=0;
    if(focus)(body.querySelector('h3')??title)?.focus({preventScroll:true});
    if(from&&(previous==='choice'||value==='choice')){
      dialogTransform(host,from);
    }else if(previous!==value)replaceMotion(body);
  }
  function choices() {
    let other;
    try{
      const pending=localStorage.getItem(pendingKey);
      if(pending&&pending!==key&&onResume){
        const state=readSession(pending),[scope,trip,kind]=JSON.parse(pending);
        if(own(importScopes,scope)&&(state.draft||state.authorized))other=()=>onResume(scope,trip,kind==='allocation-audit');
      }
    }catch{}
    const box=h('section',{class:'ng-ai-choices','aria-label':tr('AI import actions')},
      ...[
        ['Prepare for AI','Choose what to share.',()=>{
          // A new preparation starts with this page's complete module, not stale checkboxes.
          // Returning from Paste uses prepare() directly and keeps the current batch.
          if(!draft.trim()){
            scopes.clear();for(const module of (initialScope==='all'?options:[initialScope==='subsidy'?'finance':initialScope]))scopes.add(module);
            partial=false;selection.clear();excluded.clear();linkPayments.clear();related=false;inventory='partial';
            authorized=nextAuthorization=null;persist();
          }
          prepare();
        },'ClipboardList'],
        ['Paste response','Paste and review proposed changes.',()=>paste(),'ClipboardPaste'],
        ...(other?[['Resume previous import','Continue with its authorised records.',other,'History']]:[]),
      ].map(([name,detail,go,image],index)=>h('button',{type:'button',class:'ng-ai-choice',onclick:go,
        'aria-label':tr(name),'aria-describedby':'ng-ai-choice-'+index},
        icon(image),h('span',{},h('strong',{},tr(name)),h('small',{id:'ng-ai-choice-'+index},tr(detail))),icon('ChevronRight'))));
    setStage('choice',box,[],{focus:false});
  }

  let generated;
  let onlySelected=false,sharingOpen=false,previewOpen=false;
  const recordModules=options;
  const rows=()=>getLedger().records.filter(row=>own(aiImportRegistry,row.entity));
  const costScope=()=>scopes.has('budget')||scopes.has('trips');
  const isExtra=row=>costScope()&&linkPayments.has(row.id)&&linkablePayment(row);
  function includedIds(records=rows()){
    const moduleOf=aiModuleLookup(records,scopes);
    return new Set(records.filter(row=>!excluded.has(row.id)&&(isExtra(row)||
      scopes.has(moduleOf(row))&&(!partial||selection.has(row.id)))).map(row=>row.id));
  }
  const buildContext=()=>{
    const ledger=getLedger(),base=conversationContext(ledger.records,{selected:includedIds(),modules:scopes,inventory,related,excluded});
    if(!fxAudit||!scopes.has('fx')){
      if(scopes.has('trips')){
        const visible=new Set([...base.selected,...base.references,...base.identities].map(row=>row.record_id));
        base.scenarioExcludedTrips=[...getScenario()].filter(id=>visible.has(id)&&ledger.records.some(row=>row.id===id&&row.data.status==='PLANNED'));
      }
      return base;
    }
    const model=projected(ledger,getScenario()),rate=displayQuote(ledger,'EUR')?.rate,projections=fxPosition(ledger).projections;
    const complete=base.coverage.every(item=>item.details===item.eligible)&&!partial&&!excluded.size;
    return fxAuditContext(ledger.records,base,model,paymentBudgetOverview(model,projections,ledger,rate),complete);
  };
  const authorize=()=>{
    const {selected,references,identities}=buildContext();
    return {modules:[...scopes],intent,ids:[...includedIds()],links:[...selected,...references,...identities].map(row=>row.record_id)};
  };
  function saveDraft(value){draft=value;persist();}
  function prompt(context=buildContext()) {
    const signature=JSON.stringify([[...scopes],intent,mode,context]);
    if(generated?.signature!==signature)generated={signature,text:conversationInstructions({
      modules:scopes,intent,mode,context,
    })};
    return generated;
  }
  function downloadInstructions({text}){
    const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
    const link=h('a',{href:url,download:'workie-ai-instructions.txt'});
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function copyInstructions(snapshot,control,success,failure){
    if(control?.disabled||control?.getAttribute('aria-busy')==='true')return;
    if(control){control.disabled=true;control.setAttribute('aria-busy','true');}
    const ticket=run;
    try{
      await navigator.clipboard.writeText(snapshot.text);
      if(ticket===run&&!host.dataset.closing&&snapshot===generated)success();
    }catch{
      if(ticket===run&&!host.dataset.closing)failure();
    }finally{
      if(control){control.removeAttribute('aria-busy');control.disabled=false;}
    }
  }
  const labelCount=(label,count)=>tr(label).replace('{count}',count.toLocaleString(getLedger().settings.language==='zh-Hant'?'zh-HK':'en'));
  const footerGroups=(left,right)=>[
    h('div',{class:'ng-ai-footer-context'},...left),h('div',{class:'ng-ai-footer-actions'},...right),
  ];
  function modulePicker(onchange){
    return h('div',{class:'ng-ai-picker-options',role:'group','aria-label':tr('Planning scope')},
      ...recordModules.map(key=>{
        const input=h('input',{type:'checkbox','data-planning-scope':key,checked:scopes.has(key),onchange:()=>{
          if(input.checked)scopes.add(key);else scopes.delete(key);
          onchange();
        }});
        return h('label',{},input,tr(planningModules[key]));
      }));
  }
  function prepare() {
    const list=h('div',{class:'ng-ai-records',id:'ng-ai-record-list',role:'region','aria-labelledby':'ng-ai-records-heading',tabindex:'0'});
    const status=h('p',{class:'ng-ai-copy-status',role:'status'});
    const shownCount=h('small',{class:'ng-ai-visible-count'});
    const characters=h('small',{class:'ng-ai-char-count'});
    const included=h('strong',{class:'ng-ai-preview-total'});
    const summaryModules=h('p',{class:'ng-caption'});
    const emptyModules=h('p',{class:'ng-caption'});
    const coverage=h('ul',{class:'ng-ai-coverage'});
    const includedList=h('ul',{class:'ng-ai-selected'});
    const instructions=h('textarea',{readonly:true,rows:9,lang:'en','aria-label':tr('Exact instructions and context')});
    const exact=h('details',{class:'ng-ai-exact'},h('summary',{},tr('Exact instructions and context')),instructions);
    const includedDetails=h('details',{},h('summary',{},tr('Which records are included?')),includedList);
    const settings=h('details',{class:'ng-ai-sharing',open:sharingOpen},h('summary',{},tr('Advanced sharing')));
    const only=h('input',{type:'checkbox',checked:onlySelected,onchange:()=>{
      onlySelected=only.checked;renderList();
    },'aria-controls':'ng-ai-record-list'});
    const download=action('Download TXT',()=>{
      rememberScope();
      downloadInstructions(prompt());
    },'tertiary');
    const copy=action('Copy Instructions',event=>void copyInstructions(prompt(),event.currentTarget,()=>{
      rememberScope();
      paste();
      feedback.textContent=tr('Instructions copied. Use them in your AI chat, then paste its reply here.');
    },()=>{
      exportPreview.open=true;exact.open=true;instructions.value=prompt().text;instructions.focus();instructions.select();
      status.textContent=tr('Clipboard access failed. Download the complete TXT file or copy the selected text.');
    }).finally(()=>{if(copy.isConnected)renderSummary();}),'primary');
    exportButtonStyle(copy,'ClipboardList');
    const split=h('div',{class:'ng-ai-copy-action'},copy);
    const direct=action('Paste response',()=>paste(),'tertiary');
    const footerLeft=h('div',{class:'ng-ai-footer-note'},status);
    const requested=h('select',{'aria-label':tr('Allowed changes'),onchange:event=>{
      intent=event.target.value;changed();
    }},...Object.entries({add:'Add records',update:'Update records',both:'Add or update'}).map(([key,name])=>h('option',{value:key},tr(name))));
    requested.value=intent;
    const conversation=h('select',{'aria-label':tr('Chat'),onchange:event=>{
      mode=event.target.value;changed();
    }},h('option',{value:'existing'},tr('Existing chat')),h('option',{value:'new'},tr('New chat')));
    conversation.value=mode;
    const autoRelated=h('input',{type:'checkbox',role:'switch',checked:related,onchange:()=>{
      related=autoRelated.checked;changed();
    }});
    const inventorySelect=h('select',{'aria-label':tr('Inventory to include'),onchange:event=>{
      inventory=event.target.value;changed();
    }},...[['partial','Selected and related only'],['identities','Complete identity inventory for scope'],
      ['details','Complete detailed context for scope']].map(([key,label])=>h('option',{value:key},tr(label))));
    inventorySelect.value=inventory;
    const partialToggle=h('input',{type:'checkbox',checked:partial,onchange:()=>{
      const prior=includedIds();
      partial=partialToggle.checked;
      selection.clear();
      if(partial)for(const id of prior)selection.add(id);
      changed();renderList();
    }});
    settings.append(h('div',{class:'ng-ai-sharing-fields'},
      h('label',{class:'ng-ai-switch'},h('span',{},tr('Include related records automatically')),autoRelated,h('span',{'aria-hidden':'true'})),
      h('label',{class:'ng-check'},partialToggle,tr('Choose records individually')),
      h('label',{class:'ng-field'},h('span',{},tr('Inventory to include')),inventorySelect),
      caption('Student records, tutoring schedules, private Work links and attachments stay on this device. Check the included records before sharing.')));
    settings.addEventListener('toggle',()=>{if(settings.isConnected)sharingOpen=settings.open;});
    const planning=modulePicker(()=>{
      onlySelected=only.checked=false;
      changed();renderList();
    });
    const linkSelector=h('select',{'aria-label':tr('Link an existing payment'),onchange:()=>{
      if(!linkSelector.value)return;
      linkPayments.add(linkSelector.value);excluded.delete(linkSelector.value);
      changed();renderList();
    }});
    const linkField=h('label',{class:'ng-field'},h('span',{},tr('Link an existing payment')),linkSelector);
    const bulk=action('Select all shown',()=>{
      for(const row of filtered()){selection.add(row.id);excluded.delete(row.id);}
      changed();renderList();
    },'tertiary');
    const clear=action('Clear selection',()=>{
      for(const id of includedIds())excluded.add(id);
      selection.clear();changed();renderList();
    },'tertiary');
    const exportPreview=h('details',{class:'ng-ai-preview-disclosure',open:previewOpen},
      h('summary',{class:'ng-ai-export-heading'},tr('Advanced')),
      characters,includedDetails,h('details',{},h('summary',{},tr('Inventory coverage')),coverage),settings,linkField,exact,download);
    exportPreview.addEventListener('toggle',()=>{if(exportPreview.isConnected)previewOpen=exportPreview.open;});
    const body=h('section',{class:'ng-ai-selection-workspace'},
      h('div',{class:'ng-ai-section-head'},h('h3',{tabindex:'-1'},tr('Prepare for AI'))),
      fxAudit?h('p',{class:'ng-caption ng-ai-allocation-audit'},tr('Budget and Trips are read-only unless selected below. Select them only to correct confirmed source records.')):null,
      h('div',{class:'ng-ai-scope-line'},planning),
      h('div',{class:'ng-ai-prepare-grid'},
        h('aside',{class:'ng-ai-export-summary','aria-labelledby':'ng-ai-export-heading'},
          h('div',{class:'ng-ai-sharing-title'},icon('ClipboardList'),h('h4',{id:'ng-ai-export-heading'},tr('Sharing with AI'))),
          included,summaryModules,emptyModules,
          h('div',{class:'ng-ai-context-controls'},
            h('label',{class:'ng-ai-intent'},h('span',{},tr('Chat')),conversation),
            h('label',{class:'ng-ai-intent'},h('span',{},tr('Allowed changes')),requested)),
          exportPreview),
        h('section',{class:'ng-ai-selection-column','aria-labelledby':'ng-ai-records-heading'},
          h('header',{class:'ng-ai-record-heading'},h('h4',{id:'ng-ai-records-heading'},tr('Select records')),shownCount),
          h('div',{class:'ng-ai-selection-actions'},
            h('label',{class:'ng-check'},only,h('span',{},tr('Selected only'))),bulk,clear),list)));
    includedDetails.addEventListener('toggle',()=>{if(includedDetails.open)renderSummary();});
    exact.addEventListener('toggle',()=>{if(exact.open)renderSummary();});
    function changed(){
      generated=null;persist();saveContextPreference({mode});status.textContent='';renderSummary();
    }
    function filtered(records=rows(),moduleOf=aiModuleLookup(records,scopes)){
      const included=includedIds(records);
      return records.filter(row=>(scopes.has(moduleOf(row))||isExtra(row))&&(!onlySelected||included.has(row.id)));
    }
    function renderList(){
      const records=rows(),moduleOf=aiModuleLookup(records,scopes),groups=new Map(),shown=filtered(records,moduleOf),included=includedIds(records);
      for(const row of shown){
        const group=isExtra(row)?tr('Selected payments'):moduleLabel(moduleOf(row));
        if(!groups.has(group))groups.set(group,[]);
        groups.get(group).push(row);
      }
      list.replaceChildren(...[...groups].map(([label,records])=>h('section',{},h('h4',{},label),...records.map(row=>{
        const field=h('input',{type:'checkbox',checked:included.has(row.id),'data-record-select':row.id,
          'aria-label':visibleName(row),onchange:()=>{
            if(field.checked){selection.add(row.id);excluded.delete(row.id);}else{selection.delete(row.id);excluded.add(row.id);}
            changed();
            if(onlySelected&&!field.checked){renderList();only.focus();}
          }});
        const {data}=row;
        const date=data.date??data.due_date??data.start_date??data.as_of;
        const value=data.amount!=null&&data.currency?amount(cents(data.amount),data.currency):row.entity==='fx_projection'?monthLabel(data.period):date?dateLabel(date):null;
        return h('label',{class:'ng-ai-record'},field,h('span',{class:'ng-ai-record-copy'},
          h('strong',{},visibleName(row)),h('small',{},[!(scopes.size===1&&scopes.has('budget'))&&tr(names[row.entity]),data.category&&textValue(row.entity,data,'category'),
            data.status&&textValue(row.entity,data,'status')].filter(Boolean).join(' · '))),
          value?h('span',{class:'ng-ai-record-value'},value):null);
      }))));
      if(!shown.length){
        const emptyScope=scopes.size>0&&!records.some(row=>scopes.has(moduleOf(row)));
        list.append(caption(emptyScope?(intent==='update'?'No existing records to update. Choose Add records to import new records.':
          'No existing records. You can still import new records.'):'No records match this view.'));
      }
      renderSummary();
    }
    function renderSummary(){
      const context=buildContext(),total=context.selected.length+context.references.length+context.identities.length;
      const valid=scopes.size>0&&(intent!=='update'||conversationEntities(scopes,intent,context.selected).length>0);
      const current=valid?prompt(context):null;
      const selected=includedIds(),checked=selected.size,shown=filtered();
      shownCount.textContent=labelCount('{count} shown',shown.length);
      summaryModules.textContent=[...scopes].map(key=>tr(planningModules[key])).join(' · ')+
        (scopes.size?' · '+tr(partial?'Selected records':'Whole modules'):'');
      linkField.hidden=!costScope()||intent==='add';
      linkSelector.replaceChildren(h('option',{value:''},tr('Choose…')),...rows()
        .filter(row=>linkablePayment(row)&&!selected.has(row.id)).map(row=>h('option',{value:row.id},
          visibleName(row)+' · '+dateLabel(row.data.date)+' · '+amount(cents(row.data.amount),row.data.currency,{native:true}))));
      included.textContent=valid?labelCount(total===1?'{count} record included':'{count} records included',total):
        tr(scopes.size?'Select a record in the planning scope to update.':'Choose a planning scope.');
      const empty=context.coverage.filter(item=>item.eligible===0);
      emptyModules.hidden=!empty.length||empty.length===scopes.size||intent==='update';
      emptyModules.textContent=emptyModules.hidden?'':tr('New records can still be imported into {modules}.')
        .replace('{modules}',empty.map(item=>tr(planningModules[item.module])).join(' · '));
      characters.textContent=current?labelCount('{count} characters',[...current.text].length):'';
      instructions.value=valid?current.text:'';
      if(includedDetails.open){
        const targets=new Set(conversationEntities(scopes,intent,context.selected));
        includedList.replaceChildren(...[
          ...context.selected.map(row=>[row,tr(intent==='add'||!targets.has(row.entity)?'Selected reference':'Selected')]),
          ...context.references.map(row=>[row,tr('Read-only reference')]),
          ...context.identities.map(row=>[row,tr('Identity only')]),
        ].map(([row,label])=>h('li',{},(row.data?.description??row.name??tr(names[row.entity]))+' · '+label)));
      }
      coverage.replaceChildren(...context.coverage.map(item=>h('li',{},
        h('strong',{},tr(planningModules[item.module])),
        h('span',{},tr(item.coverage)+' · '+item.identities+'/'+item.eligible+' '+tr('identities')))));
      download.disabled=!valid;
      copy.disabled=!valid||copy.getAttribute('aria-busy')==='true';
      clear.disabled=checked===0;bulk.disabled=!shown.some(row=>!selected.has(row.id));
      clear.hidden=checked===0;
      direct.disabled=!valid;
    }
    setStage('prepare',body,footerGroups([footerLeft,direct],[split]));
    renderList();
  }

  let pasteEditor,diagnosticCard,pasteTitle,pasteDescription,reviewPending;
  function paste(error=null) {
    source=h('textarea',{id:'ng-transfer-input',rows:8,spellcheck:false,'aria-label':tr('AI response JSON'),
      'aria-describedby':'ng-transfer-diagnostic'});
    source.value=draft;
    diagnostic=h('div',{id:'ng-transfer-diagnostic'});
    remedies=h('div',{class:'ng-actions'});
    diagnosticCard=h('section',{class:'ng-ai-issue',role:'alert',hidden:true},diagnostic,remedies);
    feedback=h('p',{class:'ng-ai-response-note',role:'status'});
    pasteEditor=h('details',{class:'ng-ai-manual'},h('summary',{},tr('Enter response manually')),source);
    const title=h('h3',{tabindex:'-1'},tr('Paste response'));
    const scopeNote=h('p',{class:'ng-caption ng-ai-authorised'});
    pasteTitle=title;
    reviewPending=h('div',{class:'ng-ai-review-pending',hidden:true},workspaceSkeleton(h,'review',tr('Checking proposal…')));
    const intro=h('p',{class:'ng-ai-response-description'},tr('Bring your AI reply into Workie to check it before saving.'));
    pasteDescription=intro;
    check=action('Review changes',()=>void validate(),'primary');
    const pasteButton=action('Paste from clipboard',async()=>{
      const field=source,editor=pasteEditor;
      try{
        const value=await navigator.clipboard.readText();
        if(!field.isConnected||field!==source||source.readOnly||stage!=='paste')return;
        if(!value.trim()){feedback.textContent=tr('The clipboard has no text.');return;}
        editor.open=false;
        if(value!==draft){authorized=nextAuthorization??authorized??authorize();nextAuthorization=null;}
        source.value=value;source.dispatchEvent(new Event('input'));check.focus({preventScroll:true});
      }catch{if(field.isConnected){
        feedback.textContent=tr('Clipboard access failed. Paste directly into the field.');
        editor.open=true;field.focus();
      }}
    },'primary');
    const canPaste=typeof navigator.clipboard?.readText==='function';
    const manualButton=action('Enter response manually',()=>{pasteEditor.open=true;source.focus();},'primary');
    const replace=action('Replace from clipboard',()=>pasteButton.click(),'tertiary');
    function showResponse(){
      const received=Boolean(draft.trim());
      body.toggleAttribute('data-response-received',received);
      title.textContent=tr(received?'Response ready':'Paste response');
      intro.textContent=tr(received?'Review the proposed changes before adding them to Workie.':'Bring your AI reply into Workie to check it before saving.');
      pasteButton.hidden=received||!canPaste;
      manualButton.hidden=received||canPaste;
      replace.hidden=!received||!canPaste;
      check.hidden=!received;
      check.disabled=!received||source.readOnly;
      scopeNote.textContent=tr('Authorised modules')+' · '+ids((authorized??authorize()).modules)
        .filter(key=>options.includes(key)).map(key=>tr(planningModules[key])).join(' · ');
    }
    source.addEventListener('input',()=>{
      if(source.value.trim()&&!authorized){authorized=nextAuthorization??authorize();nextAuthorization=null;}
      saveDraft(source.value);
      diagnosticCard.hidden=true;diagnostic.textContent='';remedies.replaceChildren();source.removeAttribute('aria-invalid');
      feedback.textContent=draft.trim()?tr('Response received.'):'';showResponse();
    });
    const recopy=action('Copy Instructions again',event=>{
      const snapshot=generated;
      if(snapshot)void copyInstructions(snapshot,event.currentTarget,
        ()=>{feedback.textContent=tr('Instructions copied.');},
        ()=>{feedback.textContent=tr('Clipboard access failed. Download the complete TXT file or copy the selected text.');});
    },'secondary');
    const advanced=h('details',{class:'ng-ai-paste-advanced'},h('summary',{},tr('Advanced')),
      caption(tr('Up to {count} proposals and {size} KiB per batch.').replace('{count}',aiImportLimits.operations).replace('{size}',aiImportLimits.bytes/1024)),
      h('details',{class:'ng-ai-example-disclosure'},h('summary',{},tr('Valid JSON example')),
        h('pre',{class:'ng-ai-example'},transferExample([...scopes]))),
      generated?h('div',{class:'ng-actions'},recopy,action('Download TXT',()=>downloadInstructions(generated),'tertiary')):null,
      itineraryReviewSample?action('Review itinerary sample',()=>itineraryReviewSample({h,button,amount,setStage,back:()=>paste(),close})):null);
    exportButtonStyle(pasteButton,'ClipboardPaste');
    const body=h('section',{class:'ng-ai-response'},
      h('div',{class:'ng-ai-response-kicker'},icon('ClipboardPaste')),title,intro,scopeNote,
      h('div',{class:'ng-ai-response-actions'},replace),
      feedback,reviewPending,diagnosticCard,pasteEditor,advanced);
    showResponse();
    setStage('paste',body,footerGroups([action('Return to export settings',prepare,'tertiary')],[pasteButton,manualButton,check]));
    if(error)showError(error);
  }
  function rememberScope(){
    nextAuthorization=authorize();
    if(!draft.trim())authorized=nextAuthorization;
    persist();
  }

  function showError(error) {
    source.setAttribute('aria-invalid','true');
    diagnosticCard.hidden=false;
    pasteTitle.textContent=tr('Response needs attention');
    pasteDescription.textContent=tr('Your records are unchanged.');
    const modules=ids((authorized??authorize()).modules);
    const {errors,repair}=describeAIImportFailure(error,draft,{fxOnly:modules.length===1&&modules[0]==='fx'});
    const allowed=modules.map(key=>planningModules[key]).filter(Boolean);
    const scopedRepair='Keep every change within the authorised Workie modules: '+allowed.join(', ')+'.\n\n'+repair;
    const reason=tr(error.expected);
    diagnostic.replaceChildren(
      caption(error instanceof TransferSyntaxError?'The reply could not be read. Try copying the complete reply again.':
        reason&&reason!==error.expected?reason:'Some changes need attention. Your records are unchanged.'),
      h('details',{},h('summary',{},tr('Validation details')),h('div',{lang:'en'},...errors.map(message=>h('p',{},message)))));
    const repairText=h('textarea',{readonly:true,rows:7,'aria-label':tr('Repair instructions'),hidden:true});
    const copyRepair=action('Copy repair instructions',async()=>{
      try{
        await navigator.clipboard.writeText(scopedRepair);
        feedback.textContent=tr('Repair instructions copied.');
      }catch{
        repairText.hidden=false;repairText.value=scopedRepair;repairText.focus();repairText.select();
      }
    });
    remedies.replaceChildren(copyRepair);
    if(error instanceof TransferSyntaxError&&error.suggestion)remedies.append(action('Remove the stray backslash',()=>{
      source.value=error.suggestion;source.dispatchEvent(new Event('input'));check.focus();
    }));
    else if(error instanceof TransferSyntaxError&&error.index!==null&&!error.extra)
      remedies.append(action('Go to the error',()=>{
        pasteEditor.open=true;source.focus();source.setSelectionRange(error.index,Math.min(source.value.length,error.index+1));
      }));
    remedies.append(repairText);
    feedback.textContent='';
  }

  async function validate() {
    const ticket=++run,current=getLedger(),text=draft;
    check.disabled=true;check.setAttribute('aria-busy','true');source.readOnly=true;feedback.textContent=tr('Checking proposal…');
    diagnosticCard.hidden=true;diagnostic.textContent='';remedies.replaceChildren();
    reviewPending.hidden=false;
    try{
      if(ticket!==run||host.dataset.closing)return;
      const scope=authorized??authorize();
      const modules=new Set(ids(scope.modules).filter(key=>options.includes(key)));
      const prepared=await prepareAIWithRates(current,text,{service:rateService,modules,
        intent:scope.intent,selection:new Set(ids(scope.ids)),links:new Set(ids(scope.links??scope.ids))});
      if(ticket!==run||text!==draft||host.dataset.closing)return;
      if(current.revision!==getLedger().revision)throw Error('Records changed while building the preview. Preview again.');
      plan={prepared,text,revision:current.revision,references:referenceFingerprint(prepared.next)};
      review(current);
    }catch(error){
      if(ticket===run&&!host.dataset.closing){plan=null;showError(error);}
    }
    finally{if(ticket===run){reviewPending.hidden=true;source.readOnly=false;check.removeAttribute('aria-busy');check.disabled=!draft.trim();}}
  }

  function overviewCounts(all) {
    return h('dl',{class:'ng-ai-counts'},...[['New records',all.added],['Updates to existing records',all.updated],
      ['New expense and bill payment records',all.payments],['Updated expense and bill payment records',all.paymentUpdates],
      ['Other cash movement changes',all.movements]].filter(([,value])=>value>0).map(([title,value])=>
        h('div',{},h('dt',{},tr(title)),h('dd',{},value))));
  }
  function review(current) {
    const {prepared}=plan,changes=prepared.diff,after=prepared.next;
    const records=new Map(after.records.map(row=>[row.id,row]));
    const obligations=new Map(projected(after).obligations.map(row=>[row.id,row]));
    const totals=counts(changes);
    const detail=document.createElement('section');
    const headingNode=heading('Review proposed changes','Check the changes before saving them together.');
    detail.className='ng-ai-review';
    const warnings=prepared.warnings.filter(message=>message.startsWith('Possible duplicate'));
    detail.append(headingNode,h('dl',{class:'ng-ai-counts'},
      ... [['New records',totals.added],['Updates to existing records',totals.updated],['Possible duplicates',warnings.length]]
        .filter(([,value])=>value>0).map(([label,value])=>
        h('div',{},h('dt',{},tr(label)),h('dd',{},value)))));
    if(prepared.references?.length)detail.append(h('details',{class:'ng-ai-rates','aria-label':tr('Conversion references')},
      h('summary',{},tr('Conversion references')),
      ...prepared.references.map(item=>h('p',{class:'ng-caption'},item.currency+'/HKD · '+item.date+' · '+
        (item.rate?item.rate.rate+' · '+item.rate.date+' · '+item.rate.source+' · '+tr(item.planning?'Planning estimate':'Historical reference'):
          tr('Reference unavailable · original currency retained'))))));
    detail.append(...prepared.warnings.map(message=>h('p',{class:'ng-warning'},tr(message))));
    const operations=h('div',{class:'ng-ai-review-operations'});
    const ordered=['ADD','UPDATE'].flatMap(op=>changes.filter(change=>change.op===op));
    const pageSize=20,pageCount=Math.ceil(ordered.length/pageSize);
    const pages=new Map();
    let pageIndex=0;
    const range=h('span',{'aria-live':'polite',tabindex:'-1'});
    const previous=action('Previous proposals',()=>go(pageIndex-1));
    const next=action('Next proposals',()=>go(pageIndex+1));
    const controls=h('nav',{class:'ng-actions','aria-label':tr('Proposal pages')},previous,range,next);
    function go(index,focus=true){
      pageIndex=index;
      if(!pages.has(index)){
        const visible=ordered.slice(index*pageSize,(index+1)*pageSize);
        pages.set(index,['ADD','UPDATE'].flatMap(op=>{
          const subset=visible.filter(row=>row.op===op);
          return subset.length?[h('section',{class:'ng-ai-change-group','data-operation-group':op},
            h('h4',{},tr(op==='ADD'?'Records to add':'Existing records to update')),
            ...subset.map(change=>changeCard(change,records,obligations)))]:[];
        }));
      }
      operations.replaceChildren(...pages.get(index));
      range.textContent=(index*pageSize+1)+'–'+Math.min((index+1)*pageSize,ordered.length)+' / '+ordered.length;
      previous.disabled=index===0;
      next.disabled=index+1>=pageCount;
      if(focus)range.focus({preventScroll:true});
    }
    if(pageCount)go(0,false);
    const moduleOf=aiModuleLookup(after.records);
    const fxOnly=changes.length>0&&changes.every(change=>moduleOf({id:change.record_id,entity:change.entity,data:change.after})==='fx');
    const moneyChanges=!fxOnly&&changes.some(row=>row.entity==='fx_quote'||row.entity==='trip'&&row.op==='UPDATE'||
      row.after.amount!=null&&row.entity!=='trip'&&(row.op==='ADD'||changedFields(row).some(key=>key!==recommendationField)));
    const financial=moneyChanges?financialProjection(current,after,changes,getScenario()):[];
    const readMoney=value=>{
      if(typeof value==='number')return amount(value,'HKD');
      if(value===null)return tr('Unavailable with existing rates or records');
      return [value.incomplete?tr('Known HKD subtotal')+' · ':null,value.subtotal===null?tr('Unavailable'):amount(value.subtotal,'HKD'),
        ...value.unconverted.map(([currency,cents])=>h('span',{class:'ng-ai-rate-detail'},amount(cents,currency,{native:true})+' · '+tr('Rate needed'))),
        value.needsReview?h('span',{class:'ng-ai-rate-detail'},tr('Check affected records')):null];
    };
    const comparable=value=>typeof value==='number'?value:value&&!value.incomplete?value.subtotal:null;
    const impact=h('section',{class:'ng-ai-financial','aria-label':tr('Financial impact'),tabindex:'-1'},h('h4',{},tr('Financial impact')),
      totals.payments||totals.paymentUpdates||totals.movements?overviewCounts(totals):null,
      totals.payments||totals.paymentUpdates||totals.movements?caption('Review the actual expenses, payments and other cash movements above. Linked payments are included only through the existing Workie totals.'):null,
      !moneyChanges?caption('No payments or planned costs change.'):
        financial.length?h('div',{class:'ng-ai-impact'},caption('Calculated totals in HKD use the references shown above. The records above show their original currencies.'),
          ...financial.map(({label,before,after,group})=>comparison(group?group+' · '+tr(label):tr(label),readMoney(before),readMoney(after),
            difference(comparable(before),comparable(after),'HKD')))):
          caption('No calculated budget or cash totals change. Review the original amounts in each record.'));
    if(pageCount>1)detail.append(controls);
    detail.append(operations);
    if(moneyChanges)detail.append(h('details',{class:'ng-ai-impact-disclosure'},h('summary',{},tr('Financial impact')),impact));
    if(!changes.length){setStage('review',detail,footerGroups([action('Back to paste',()=>{plan=null;paste();})],[action('Done',()=>void close(),'primary')]));return;}
    confirm=action(tr('Confirm')+' '+changes.length+' '+tr(changes.length===1?'change':'changes'),()=>void apply(),'primary');
    setStage('review',detail,footerGroups([action('Back to paste',()=>{plan=null;paste();})],[confirm]));
  }
  function difference(before,after,currency) {
    if(!currency||!Number.isFinite(before)||!Number.isFinite(after))return null;
    const delta=after-before;
    return (delta>0?'+':delta<0?'−':'')+amount(Math.abs(delta),currency,{native:true});
  }
  function comparison(label,before,after,delta) {
    return h('div',{class:'ng-ai-compare'},h('strong',{},label),
      h('div',{},h('span',{},tr('Before')),h('p',{class:'ng-ai-compare-value'},before)),
      h('span',{class:'ng-ai-change-arrow','aria-hidden':'true'},'→'),
      h('div',{},h('span',{},tr('After')),h('p',{class:'ng-ai-compare-value'},after)),
      delta?h('div',{class:'ng-ai-delta'},h('span',{},tr('Change')),h('p',{},delta)):null);
  }
  function changeCard(change,records,obligations) {
    const update=change.op==='UPDATE',data=change.after;
    const original=plan.prepared.batch.operations[change.operationIndex];
    const all=changedFields(change);
    if(update&&data.amount!=null&&change.before.amount!=null&&all.includes('currency')&&!all.includes('amount'))all.unshift('amount');
    const relationships=aiImportRegistry[change.entity].references.filter(key=>key!=='allocations'&&data[key])
      .map(key=>tr(fieldLabel(key,change.entity))+' · '+textValue(change.entity,data,key,records));
    const fields=update?all:all.filter(key=>data[key]!=null&&data[key]!==''&&['display_order','payment_method','allocations',recommendationField,'remaining_eur','opening_eur','opening_hkd','opening_as_of','fx_cost_hkd','exchange_allocations','funding_in','funding_out','holdings','spending','cash_opening','bank_opening','cash_target','bank_target','reserved_hkd','hkd_paid','eur_received','fee_hkd','planned_eur','cash_eur','bank_eur','reserve_hkd','reference_cost_hkd','amount','status','date','due_date','start_date','end_date','destination','category','kind','refundable_amount','note'].includes(key));
    const remaining=Object.keys(data).filter(key=>own(aiImportRegistry[change.entity].fields,key)&&
      !fields.includes(key)&&key!=='entry_created_at'&&key!=='description');
    const before=getLedger();
    const updated=plan.prepared.next;
    const isBudget=['budget_item','trip_budget_item'].includes(change.entity);
    const material=update&&isBudget&&all.some(key=>['description','amount','currency','kind','trip_id'].includes(key));
    const historical=material?before.records.filter(row=>!row.data.voided&&
      (row.data.budget_item_id===change.record_id||row.data.kind==='SECURITY_PAYMENT'&&row.data.related_id===change.record_id)):[];
    const retained=material?['currency','confidence','completed_on','kind','trip_id'].filter(key=>own(data,key)&&!all.includes(key)):[];
    const obligation=isBudget?obligations.get(change.record_id):null;
    const payment=updated.records.find(row=>row.id===change.record_id);
    const balanceEffect=weeklyBalanceEffect(payment,records);
    const foreignPayment=payment&&paymentTypes.has(change.entity)&&data.currency!=='HKD'&&data.date;
    const module=aiModuleLookup(updated.records,scopes)({id:change.record_id,entity:change.entity,data});
    const cost=records.get(costPaymentLink(payment,records));
    const fxLabel=module!=='fx'?null:
      change.entity==='fx_projection'?(data.reference_cost_hkd!=null?'Historical reference':'Forecast'):
      change.entity==='balance'?'Actual snapshot':change.entity==='fx_total'?'Confirmed exchange total':
        change.entity==='fx_exchange'?'FX transaction':'FX allocation settings';
    const period=change.entity==='fx_projection'?monthLabel(data.period):null;
    const fundingStatus=change.entity==='fx_projection'?fundingChecks(updated.records).get(payment?.id)?.status:null;
    return h('article',{class:'ng-ai-change','data-import-module':module,
      'data-operation-index':change.operationIndex},
      h('div',{class:'ng-ai-change-title'},h('span',{class:'ng-change-badge','data-operation':change.op},
        icon(update?'Pencil':'Plus'),tr(update?'Update':'Add')),
        h('div',{},h('h5',{},update?change.before.description:data.description),
          h('small',{},[moduleLabel(module),tr(fxLabel??names[change.entity]),period].filter(Boolean).join(' · ')))),
      change.entity==='fx_projection'?h('p',{class:fundingStatus==='balanced'?'ng-caption':'ng-warning'},tr(fundingStatus==='balanced'?'Monthly funding reconciled':'Funding not reconciled — opening or flows missing')):null,
      change.entity==='fx_exchange'?h('p',{class:'ng-ai-links'},amount(cents(data.eur_received),'EUR')+' · '+
        (data.date?dateLabel(data.date):data.period?monthLabel(data.period):tr('Date unknown'))+
        (exchangeImpliedCost(data)===null?'':' · '+tr('Implied HKD cost')+' '+amount(exchangeImpliedCost(data),'HKD'))):null,
      change.entity==='fx_total'&&data.superseded&&!change.before?.superseded?h('p',{class:'ng-warning'},tr('Reconciled to transactions')+
        ' · '+tr('The historical reference is retained.')):null,
      relationships.length?h('p',{class:'ng-ai-links'},tr('Linked records')+' · '+relationships.join(' · ')):null,
      cost?h('p',{class:'ng-ai-links','data-payment-review':''},tr(data.kind==='REFUND'?'Refund':data.kind==='SECURITY_PAYMENT'?'Deposit paid':'Actual payment')+
        ' · '+amount(cents(data.amount),data.currency,{native:true})+' · '+dateLabel(data.date)+
        (data.payment_instrument?' · '+data.payment_instrument:'')+' · '+cost.data.description):null,
      retained.length?h('p',{class:'ng-caption'},tr('Retained fields')+' · '+retained.map(key=>
        tr(fieldLabel(key,change.entity))+' '+textValue(change.entity,data,key,records)).join(' · ')):null,
      historical.length?h('div',{class:'ng-warning'},h('strong',{},tr('Review existing payment associations')),
        caption('These payments remain linked to the same record. If they belong to a different obligation, go back and retain the original item before adding the new estimate.'),
        ...historical.map(row=>h('p',{},visibleName(row)+' · '+dateLabel(row.data.date)+' · '+amount(cents(row.data.amount),row.data.currency,{native:true})))):null,
      obligation?.refundable?h('details',{class:'ng-ai-new-details'},
        h('summary',{},tr('Refundable details')),
        h('dl',{},...refundableMetrics.map(([label,key])=>h('div',{},h('dt',{},tr(label)),
          h('dd',{},obligation.refundable[key]===null?'—':amount(obligation.refundable[key],obligation.currency,{native:true})))))):null,
      obligation&&(update||obligation.remaining!==obligation.required)?h('p',{class:'ng-caption'},tr('Still to pay')+' · '+
        (obligation.remaining===null?tr('Payment needs review'):amount(obligation.remaining,obligation.currency,{native:true}))):null,
      balanceEffect?h('p',{class:'ng-ai-links','data-weekly-balance-effect':balanceEffect},tr('Weekly balance effect')+' · '+
        tr(balanceEffect==='TRACKED'?(data.kind==='REFUND'?'Adds to balance':'Deducts from balance'):'Budget only')+
        (!update&&!original.data.weekly_balance_effect?' · '+tr('Default'):'')):null,
      foreignPayment&&data.settlement_hkd==null?h('p',{class:'ng-caption'},tr('HKD settlement pending confirmation')+
        (paymentValue(updated,payment)===null?' · '+data.currency+'/HKD · '+dateLabel(data.date)+' · '+tr('Historical rate needed'):'')):null,
      paymentTypes.has(change.entity)||movementTypes.has(change.entity)?caption('Actual movement. Confirm only if it occurred.'):null,
      update?(fields.length?h('div',{class:'ng-ai-changes'},...fields
        .map(key=>{
          const currency=['settlement_hkd','hkd_paid','fee_hkd','reserve_hkd','reserved_hkd','reference_cost_hkd','opening_hkd','fx_cost_hkd'].includes(key)?'HKD':
            ['remaining_eur','eur_received','planned_eur','cash_eur','bank_eur','cash_target','bank_target','cash_opening','bank_opening','opening_eur','target_eur'].includes(key)?'EUR':
            data.currency===change.before.currency?data.currency:null;
          const delta=schema[change.entity]?.[key]?.type==='money'&&
            change.before[key]!=null&&data[key]!=null?difference(cents(change.before[key]),cents(data[key]),currency):null;
          return comparison(tr(fieldLabel(key,change.entity)),textValue(change.entity,change.before,key,records),
            textValue(change.entity,data,key,records),delta);
        })):
        caption('No field values differ. Confirmation still records this update.')):
        fields.length?h('dl',{class:'ng-ai-new-details'},...fields.map(key=>h('div',{},h('dt',{},tr(fieldLabel(key,change.entity))),
          h('dd',{},textValue(change.entity,data,key,records))))):null,
      remaining.length?h('details',{},h('summary',{},tr('Record details')),
        h('dl',{class:'ng-ai-new-details'},...remaining.map(key=>h('div',{},h('dt',{},tr(fieldLabel(key,change.entity))),
          h('dd',{},textValue(change.entity,data,key,records)))))):null,
      editProposedFields(change.operationIndex,plan.prepared.batch,records));
  }

  function editProposedFields(index,batch,records) {
    const op=batch.operations[index],original=op.data??op.changes;
    const fields=new Map();
    const panel=h('div',{class:'ng-ai-field-editor'});
    const note=h('p',{role:'status',class:'ng-caption'});
    panel.append(...Object.entries(original).map(([key,value])=>{
      if(key===recommendationField){
        const editor=recommendationEditor(value,tr);
        fields.set(key,editor);
        return editor;
      }
      const rule=schema[op.entity][key];
      if(['fx-label-amounts','fx-spending','fx-method-spending'].includes(rule.type)){
        const editor=fxLabelEditor({h,button,tr,value,spending:rule.type!=='fx-label-amounts'||['opening_holdings','holdings'].includes(key),itemised:rule.type==='fx-method-spending',records:[...records.values()],title:fieldLabel(key,op.entity)});
        fields.set(key,editor);
        return editor.element;
      }
      const input=rule.enum?h('select',{},...rule.enum.map(id=>h('option',{value:id},
        fieldValue(op.entity,{[key]:id},key)))):h('input',{type:rule.type==='boolean'?'checkbox':'text'});
      if(rule.type==='boolean')input.checked=value;
      else input.value=typeof value==='object'&&value!==null?JSON.stringify(value):value??'';
      fields.set(key,input);
      return h('label',{class:rule.type==='boolean'?'ng-check':'ng-field'},h('span',{},tr(fieldLabel(key,op.entity))),input);
    }));
    panel.addEventListener('input',()=>{confirm.disabled=true;note.textContent=tr('Check the corrected fields before confirming.');});
    const recheck=action('Check corrected fields',()=>{
      try{
        const revised=structuredClone(batch),target=revised.operations[index].data??revised.operations[index].changes;
        for(const [key,input] of fields){
          if(key===recommendationField){
            target[key]=readPaymentRecommendations(input,original[key],tr);
            continue;
          }
          const rule=schema[op.entity][key];
          if(['fx-label-amounts','fx-spending','fx-method-spending'].includes(rule.type)){target[key]=input.read({validate:true});continue;}
          const value=input.value;
          target[key]=rule.type==='boolean'?input.checked:value===''&&rule.nullable?null:
            ['shares','references','coordinates','fx-actions','payment-recommendations'].includes(rule.type)?JSON.parse(value):
            ['money','number'].includes(rule.type)&&value.trim()?Number(value):value;
        }
        saveDraft(JSON.stringify(revised,null,2));
        paste();void validate();
      }catch{note.textContent=tr('A corrected field has invalid content.');}
    });
    return h('details',{class:'ng-ai-correct'},h('summary',{},tr('Correct proposed fields')),panel,note,recheck);
  }
  async function apply() {
    if(!plan||saving)return;
    saving=true;
    const reviewed=plan,current=getLedger();
    host.dataset.applying='true';
    for(const control of footer.querySelectorAll('button'))control.disabled=true;
    confirm.textContent=tr('Applying changes…');
    let prepared;
    try{
      prepared=await prepareAIImport(current,reviewed.text);
      if(plan!==reviewed||draft!==reviewed.text||prepared.hash!==reviewed.prepared.hash||current.revision!==reviewed.revision||
        current.revision!==getLedger().revision)throw Error('Records or proposal changed. Preview again.');
      if(referenceFingerprint(prepared.next)!==reviewed.references)throw Error('Reference rates changed. Preview again.');
      await save(prepared.next,prepared.batch.batch_id);
    }catch(error){
      // A committed batch remains saved even if its workspace redraw fails.
      if(!prepared||!getLedger().batches.some(batch=>batch.id===prepared.batch.batch_id&&batch.hash===prepared.hash)){plan=null;paste(error);return;}
    }
    finally{delete host.dataset.applying;saving=false;}
    authorized=nextAuthorization=null;saveDraft('');plan=null;
    const totals=counts(prepared.diff);
    const moduleOf=aiModuleLookup(prepared.next.records);
    const receipt=h('section',{class:'ng-ai-receipt'},h('div',{class:'ng-ai-response-kicker'},icon('Check')),heading('Import complete','Your changes are saved on this device.'),
      overviewCounts(totals),h('h4',{},tr('View imported records')),
      h('ul',{class:'ng-ai-affected'},...prepared.diff.map(change=>h('li',{},action(change.after.description,
        async()=>{await close(undefined,{returnToSetup:false});onView(change);}),h('small',{},moduleLabel(moduleOf({id:change.record_id,entity:change.entity,data:change.after})))))));
    setStage('done',receipt,footerGroups([],[action('Done',()=>void close(),'primary')]));
    onDone(current.revision);
  }

  host.append(area,footer);
  if(startAt==='paste')paste();else if(startAt==='prepare')prepare();else choices();
}
