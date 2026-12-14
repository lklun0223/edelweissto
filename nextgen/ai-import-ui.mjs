import {prepareAIWithRates,referenceFingerprint} from './ai-preparation.mjs';
import {displayQuote,rateRequirements} from './rates.mjs';
import {TransferSyntaxError,aiImportRegistry,parseWtp,schema,aiImportLimits,aiRecordModule,fxAccountIds} from './wtp.mjs';
import {importScopes,transferExample,describeAIImportFailure} from './wtp-prompt.mjs';
import {cents,paymentValue,prepareAIImport,today,weeklyBalanceEffect} from './ledger.mjs';
import {budgetBreakdown,planPosition,planningModel,refundableMetrics,travelCapacity} from './product-finance.mjs';
import {valuationLedger} from './rates.mjs';
import {sundayHistory} from './weekly-settlement.mjs';
import {replaceMotion,move} from './interaction.mjs';
import {conversationContext,conversationEntities,conversationInstructions,planningModules} from './ai-context.mjs';
import {selectionIndicator} from './live-motion.mjs';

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
function rateContext(ledger,selected){
  const selectedTrips=new Set(selected.filter(row=>row.entity==='trip').map(row=>row.id));
  const relevant=ledger.records.filter(row=>selectedTrips.has(row.data.trip_id));
  const currencies=new Set([...selected,...relevant].map(row=>row.data.currency).filter(code=>code&&code!=='HKD'));
  const requirements=rateRequirements({...ledger,records:ledger.records.filter(row=>selected.includes(row)||row.entity==='fx_quote')});
  const rates=ledger.records.filter(row=>row.entity==='fx_quote'&&requirements.some(item=>
    item.currency===row.data.currency&&item.rate?.date===row.data.date&&item.rate?.rate===row.data.rate));
  const fields=rate=>Object.fromEntries(['currency','rate','date','source','retrieved'].filter(key=>Object.hasOwn(rate,key)).map(key=>[key,rate[key]]));
  const saved=rates.map(row=>({record_id:row.id,expected_revision:row.revision,...fields(row.data)}));
  for(const currency of currencies){const rate=displayQuote(ledger,currency);if(rate&&!saved.some(item=>item.currency===currency&&item.date===rate.date&&item.rate===rate.rate))saved.push({...fields(rate),currency});}
  return saved;
}
const projected=ledger=>planningModel(ledger,sundayHistory(ledger.settings).at(-1),today(),valuationLedger(ledger));

function financialProjection(current,after,changes) {
  const from=projected(current),to=projected(after);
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
  getLedger,readDraft,writeDraft,save,onDone,onView,rateService,initialScope='all',tripId=null,startAt='choice',itineraryReviewSample=null}) {
  host.classList.add('ng-ai-import');
  host.lang=getLedger().settings.language??'en';
  if(!own(importScopes,initialScope))initialScope='all';
  const area=h('div',{class:'ng-ai-flow'});
  const footer=h('footer',{class:'ng-scoped-apply ng-ai-footer'});
  const steps=h('ol',{class:'ng-import-steps','aria-label':tr('Import stages')},
    ...['Prepare instructions','Paste AI response','Review & apply'].map(label=>h('li',{},tr(label))));
  let run=0,stage='',draft=readDraft(),plan,confirm,saving=false;
  let intent='add';
  const preference=contextPreference();
  let mode=preference.mode==='new'?'new':'existing';
  let related=preference.related!==false;
  let inventory=['identities','details'].includes(preference.inventory)?preference.inventory:'partial';
  const defaultModules=initialScope==='all'?Object.keys(planningModules):[initialScope==='subsidy'?'finance':initialScope];
  const scopes=new Set((Array.isArray(preference.scopes?.[initialScope])?preference.scopes[initialScope]:defaultModules)
    .filter(key=>own(planningModules,key)&&(initialScope!=='fx'||key==='fx')));
  const savedSelection=initialScope==='fx'?preference.fxSelection:preference.selection;
  const selection=new Set(Array.isArray(savedSelection)?savedSelection:[]);
  if(tripId)selection.add(tripId);
  function persistContext() {
    const previous=contextPreference();
    saveContextPreference({...previous,mode,related,inventory,scopes:{...previous.scopes,[initialScope]:[...scopes]},
      [initialScope==='fx'?'fxSelection':'selection']:[...selection]});
  }
  let source,diagnostic,remedies,check,feedback;
  const caption=text=>h('p',{class:'ng-caption'},tr(text));
  const heading=(label,detail)=>h('div',{class:'ng-ai-heading'},h('h3',{tabindex:'-1'},tr(label)),caption(detail));
  const action=(name,call,kind)=>button(tr(name),call,kind);
  const moduleLabel=key=>tr(importScopes[key]);
  const monthLabel=month=>dateLabel(month+'-01',{month:'long',year:'numeric'});
  const visibleName=row=>row?.data.description||tr(names[row?.entity]??'Record');
  const textValue=(entity,data,key,map)=>data?.[key]==null||data[key]===''?tr('Not set'):fieldValue(entity,data,key,map,{native:true});
  function setStage(value,body,actions,{focus=true}={}) {
    stage=value;run++;
    host.dataset.aiStage=value;
    const title=host.querySelector(':scope > header h2');
    if(title)title.textContent=tr('Import from AI');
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
    move(body,'navigate',[{translate:'0 20px',clipPath:'inset(0 0 8% 0)'},{translate:'none',clipPath:'inset(0)'}]);
    if(index>=0&&index<3)selectionIndicator(steps,steps.querySelector('[aria-current=step]'),'workie-step-indicator');
  }
  function choices() {
    const box=h('section',{class:'ng-ai-choices','aria-label':tr('AI import actions')},
      ...[
        ['Prepare for AI','Choose records and copy instructions.',prepare,'ClipboardList'],
        ['Paste AI response','Paste and review proposed changes.',()=>paste(),'ClipboardPaste'],
      ].map(([name,detail,go,image],index)=>h('button',{type:'button',class:'ng-ai-choice',onclick:go,
        'aria-label':tr(name),'aria-describedby':'ng-ai-choice-'+index},
        icon(image),h('span',{},h('strong',{},tr(name)),h('small',{id:'ng-ai-choice-'+index},tr(detail))),icon('ChevronRight'))));
    setStage('choice',box,[],{focus:false});
  }

  let generated,exported,copiedSignature;
  let onlySelected=false,sharingOpen=false,previewOpen=matchMedia('(min-width: 761px)').matches;
  const recordModules=initialScope==='fx'?['fx']:Object.keys(planningModules);
  const visibleModules=new Set(defaultModules);
  const rows=()=>getLedger().records.filter(row=>own(aiImportRegistry,row.entity));
  const buildContext=()=>conversationContext(getLedger().records,{selected:selection,modules:scopes,inventory,related});
  function prompt(context=buildContext()) {
    const ledger=getLedger();
    const included=new Set([...context.selected,...context.references].map(row=>row.record_id));
    const rates=rateContext(ledger,ledger.records.filter(row=>included.has(row.id)));
    const signature=JSON.stringify([[...scopes],intent,mode,context,rates]);
    if(exported?.signature===signature)return exported;
    if(generated?.signature!==signature)generated={signature,text:conversationInstructions({
      modules:scopes,intent,mode,context,rateContext:rates,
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
      exported=snapshot;
      copiedSignature=snapshot.signature;
      if(ticket===run&&!host.dataset.closing)success();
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
  function modulePicker(label,options,choices,onchange,attributes){
    const value=h('span',{class:'ng-ai-picker-value'});
    const menu=h('details',{class:'ng-ai-picker','data-action-menu':true},
      h('summary',{},h('span',{},tr(label)),value,icon('ChevronDown')));
    const controls=new Map();
    const update=()=>{
      for(const [key,input] of controls)input.checked=choices.has(key);
      value.textContent=choices.size===1?tr(planningModules[[...choices][0]]):choices.size===options.length?tr('All modules'):
        labelCount('{count} modules',choices.size);
    };
    menu.append(h('div',{class:'ng-ai-picker-options workie-action-popup',popover:'manual','data-align':'start'},...options.map(key=>{
      const input=h('input',{type:'checkbox',[attributes]:key,onchange:()=>{
        if(input.checked)choices.add(key);else choices.delete(key);
        update();onchange();
      }});
      controls.set(key,input);
      return h('label',{},input,tr(planningModules[key]));
    })));
    update();
    return menu;
  }
  function prepare() {
    const list=h('div',{class:'ng-ai-records',id:'ng-ai-record-list'});
    const status=h('p',{class:'ng-ai-copy-status',role:'status'});
    const totals=h('p',{class:'ng-ai-selection-total',role:'status'});
    const shownCount=h('small',{class:'ng-ai-visible-count'});
    const characters=h('small',{class:'ng-ai-char-count'});
    const included=h('strong',{class:'ng-ai-preview-total'});
    const coverage=h('ul',{class:'ng-ai-coverage'});
    const includedList=h('ul',{class:'ng-ai-selected'});
    const instructions=h('textarea',{readonly:true,rows:9,lang:'en','aria-label':tr('Exact instructions and context')});
    const exact=h('details',{class:'ng-ai-exact'},h('summary',{},tr('Exact instructions and context')),instructions);
    const includedDetails=h('details',{},h('summary',{},tr('Which records are included?')),includedList);
    const settings=h('details',{class:'ng-ai-sharing',open:sharingOpen},h('summary',{},tr('Data sharing')));
    const only=h('input',{type:'checkbox',checked:onlySelected,onchange:()=>{
      onlySelected=only.checked;renderList();
    },'aria-controls':'ng-ai-record-list'});
    const download=action('Download instructions as TXT',()=>{
      const result=prompt();exported=result;downloadInstructions(result);
    },'tertiary');
    const copy=action('Copy instructions',event=>void copyInstructions(prompt(),event.currentTarget,()=>{
      status.textContent=tr('Instructions copied.');
      renderSummary();
      continueAfterCopy.focus({preventScroll:true});
    },()=>{
      exact.open=true;instructions.value=prompt().text;instructions.focus();instructions.select();
      status.textContent=tr('Clipboard access failed. Download the complete TXT file or copy the selected text.');
    }).finally(()=>{if(copy.isConnected)renderSummary();}),'primary');
    const options=h('details',{class:'ng-ai-export-options','data-action-menu':true},
      h('summary',{class:'ng-icon-action','aria-label':tr('Instruction export options'),title:tr('Instruction export options')},icon('ChevronDown')),
      h('div',{class:'workie-action-popup',popover:'manual'},download));
    const split=h('div',{class:'workie-split'},copy,options);
    const continueAfterCopy=action('Paste AI response',()=>paste(),'primary');
    const direct=action('Paste AI response',()=>paste(),'secondary');
    const footerLeft=h('div',{class:'ng-ai-footer-note'},totals,status);
    const requested=h('select',{'aria-label':tr('Requested intent'),onchange:event=>{
      intent=event.target.value;changed();
    }},...Object.entries({add:'Add records',update:'Update records',both:'Add or update'}).map(([key,name])=>h('option',{value:key},tr(name))));
    requested.value=intent;
    const conversation=h('select',{'aria-label':tr('Conversation context'),onchange:event=>{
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
    settings.append(h('div',{class:'ng-ai-sharing-fields'},
      h('label',{class:'ng-ai-switch'},h('span',{},tr('Include related records automatically')),autoRelated,h('span',{'aria-hidden':'true'})),
      h('label',{class:'ng-field'},h('span',{},tr('Inventory to include')),inventorySelect),
      caption('Student records, tutoring schedules, private Work links and attachments stay on this device. Check the included records before sharing.')));
    settings.addEventListener('toggle',()=>{if(settings.isConnected)sharingOpen=settings.open;});
    const viewFilter=modulePicker('Show modules',recordModules,visibleModules,renderList,'data-module-filter');
    const planning=modulePicker('Planning scope',recordModules,scopes,changed,'data-planning-scope');
    const bulk=action('Select all shown',()=>{
      for(const row of filtered())selection.add(row.id);
      changed();renderList();
    },'tertiary');
    const clear=action('Clear selection',()=>{
      selection.clear();changed();renderList();
    },'tertiary');
    const exportPreview=h('details',{class:'ng-ai-preview-disclosure',open:previewOpen},
      h('summary',{class:'ng-ai-export-heading'},h('h3',{id:'ng-ai-export-heading'},tr('Export preview')),characters),
      included,includedDetails,h('details',{},h('summary',{},tr('Inventory coverage')),coverage),settings,exact);
    exportPreview.addEventListener('toggle',()=>{if(exportPreview.isConnected)previewOpen=exportPreview.open;});
    const body=h('section',{class:'ng-ai-selection-workspace'},
      h('div',{class:'ng-ai-context-controls'},
        h('label',{class:'ng-ai-intent'},h('span',{},tr('Conversation context')),conversation),
        h('label',{class:'ng-ai-intent'},h('span',{},tr('Allow proposals to')),requested)),
      h('div',{class:'ng-ai-scope-line'},planning,caption('Planning scope controls what the AI may propose. The record filter changes only the list below.')),
      h('div',{class:'ng-ai-prepare-grid'},
        h('section',{class:'ng-ai-selection-column','aria-labelledby':'ng-ai-records-heading'},
          h('header',{class:'ng-ai-record-heading'},h('h3',{id:'ng-ai-records-heading',tabindex:'-1'},tr('Select records')),shownCount),
          h('div',{class:'ng-ai-selection-actions'},viewFilter,
            h('label',{class:'ng-check'},only,h('span',{},tr('Selected only'))),bulk,clear),list),
        h('aside',{class:'ng-ai-export-summary','aria-labelledby':'ng-ai-export-heading'},exportPreview)));
    includedDetails.addEventListener('toggle',()=>{if(includedDetails.open)renderSummary();});
    exact.addEventListener('toggle',()=>{if(exact.open)renderSummary();});
    function changed(){
      persistContext();status.textContent='';renderSummary();
    }
    function filtered(records=rows(),accounts=fxAccountIds(records)){
      return records.filter(row=>visibleModules.has(aiRecordModule(row,accounts))&&(!onlySelected||selection.has(row.id)));
    }
    function renderList(){
      const records=rows(),accounts=fxAccountIds(records),groups=new Map(),shown=filtered(records,accounts);
      for(const row of shown){
        const group=moduleLabel(aiRecordModule(row,accounts));
        if(!groups.has(group))groups.set(group,[]);
        groups.get(group).push(row);
      }
      list.replaceChildren(...[...groups].map(([label,records])=>h('section',{},h('h4',{},label),...records.map(row=>{
        const field=h('input',{type:'checkbox',checked:selection.has(row.id),'data-record-select':row.id,
          'aria-label':visibleName(row),onchange:()=>{
            if(field.checked)selection.add(row.id);else selection.delete(row.id);
            changed();
            if(onlySelected&&!field.checked){renderList();only.focus();}
          }});
        const {data}=row;
        const date=data.date??data.due_date??data.start_date??data.as_of;
        const value=data.amount!=null&&data.currency?amount(cents(data.amount),data.currency):row.entity==='fx_projection'?monthLabel(data.period):date?dateLabel(date):null;
        return h('label',{class:'ng-ai-record'},field,h('span',{class:'ng-ai-record-copy'},
          h('strong',{},visibleName(row)),h('small',{},[tr(names[row.entity]),data.category&&textValue(row.entity,data,'category'),
            data.status&&textValue(row.entity,data,'status')].filter(Boolean).join(' · '))),
          value?h('span',{class:'ng-ai-record-value'},value):null);
      }))));
      if(!shown.length)list.append(caption('No records match this view.'));
      renderSummary();
    }
    function renderSummary(){
      const context=buildContext(),total=context.selected.length+context.references.length+context.identities.length;
      const valid=scopes.size>0&&(intent!=='update'||conversationEntities(scopes,intent,context.selected).length>0);
      const current=valid?prompt(context):null,wasCopied=current&&copiedSignature===current.signature;
      const checked=rows().filter(row=>selection.has(row.id)).length,shown=filtered();
      totals.textContent=labelCount('{count} selected',checked);
      shownCount.textContent=labelCount('{count} shown',shown.length);
      included.textContent=valid?labelCount(total===1?'{count} record included':'{count} records included',total):
        tr(scopes.size?'Select a record in the planning scope to update.':'Choose a planning scope.');
      characters.textContent=current?labelCount('{count} characters',[...current.text].length):'';
      if(exact.open)instructions.value=valid?current.text:'';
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
      clear.disabled=checked===0;bulk.disabled=!shown.some(row=>!selection.has(row.id));
      const left=footer.querySelector('.ng-ai-footer-context'),right=footer.querySelector('.ng-ai-footer-actions');
      if(stage==='prepare'&&left&&right){
        const copyName=tr(wasCopied?'Re-copy instructions':'Copy instructions');
        copy.textContent=copyName;
        copy.classList.toggle('primary',!wasCopied);copy.classList.toggle('secondary',Boolean(wasCopied));
        copy.dataset.controlRole=wasCopied?'secondary':'primary';
        direct.hidden=Boolean(wasCopied);
        continueAfterCopy.hidden=!wasCopied;
      }
    }
    setStage('prepare',body,footerGroups([footerLeft,direct],[split,continueAfterCopy]));
    renderList();
  }

  function paste(error=null) {
    source=h('textarea',{id:'ng-transfer-input',rows:14,spellcheck:false,'aria-label':tr('AI response JSON'),
      'aria-describedby':'ng-transfer-diagnostic'});
    source.value=draft;
    diagnostic=h('div',{id:'ng-transfer-diagnostic',class:'ng-transfer-diagnostic',role:'alert'});
    remedies=h('div',{class:'ng-actions'});
    feedback=h('p',{class:'ng-caption',role:'status'});
    check=action('Review changes',()=>void validate(), 'primary');
    check.disabled=!draft.trim();
    source.addEventListener('input',()=>{
      draft=source.value;writeDraft(draft);check.disabled=!draft.trim()||source.readOnly;
      diagnostic.textContent='';remedies.replaceChildren();source.removeAttribute('aria-invalid');
    });
    const pasteButton=action('Paste from clipboard',async()=>{
      const field=source;
      try{
        const value=await navigator.clipboard.readText();
        if(!field.isConnected||field!==source||source.readOnly||stage!=='paste')return;
        if(!value){feedback.textContent=tr('The clipboard has no text.');return;}
        source.value=value;source.dispatchEvent(new Event('input'));source.focus();
      }catch{if(field.isConnected){feedback.textContent=tr('Clipboard access failed. Paste directly into the field.');source.focus();}}
    });
    const body=h('section',{},heading('Paste AI response','Paste one Workie JSON response. No records have changed.'),
      h('div',{class:'ng-ai-paste-bar'},h('label',{for:'ng-transfer-input'},tr('AI response JSON')),
        typeof navigator.clipboard?.readText==='function'?pasteButton:null),
      source,caption(tr('Up to {count} proposals and {size} KiB per batch.')
        .replace('{count}',aiImportLimits.operations).replace('{size}',aiImportLimits.bytes/1024)),
      diagnostic,remedies,feedback,
      itineraryReviewSample?action('Review itinerary sample',()=>itineraryReviewSample({h,button,amount,setStage,back:()=>paste(),close})):null,
      h('details',{class:'ng-ai-example-disclosure'},h('summary',{},tr('Valid JSON example')),
        h('pre',{class:'ng-ai-example'},transferExample(initialScope))));
    const recopy=action('Re-copy instructions',event=>{
      const snapshot=exported??generated;
      if(snapshot)void copyInstructions(snapshot,event.currentTarget,
        ()=>{feedback.textContent=tr('Instructions copied.');},
        ()=>{feedback.textContent=tr('Clipboard access failed. Download the complete TXT file or copy the selected text.');});
    },'secondary');
    recopy.disabled=!(exported??generated);
    const txt=(exported??generated)?action('Download instructions as TXT',()=>downloadInstructions(exported??generated),'tertiary'):null;
    setStage('paste',body,footerGroups([action('Return to export settings',prepare)], [txt,recopy,check]));
    if(error)showError(error);
  }

  function showError(error) {
    source.setAttribute('aria-invalid','true');
    const {errors,repair}=describeAIImportFailure(error,draft);
    const messages=errors.map(message=>h('p',{},message));
    if(host.lang==='zh-Hant'){
      const fields=[...new Set(errors.flatMap(message=>message.match(/\$\.[\w.[\]]+/g)??[]))];
      diagnostic.replaceChildren(caption('Review the marked fields, then check the proposal again.'),
        ...(fields.length?[h('p',{},fields.join(' · '))]:[]),
        h('details',{},h('summary',{},tr('Validation details')),h('div',{lang:'en'},...messages)));
    }else diagnostic.replaceChildren(...messages);
    remedies.replaceChildren();
    const repairText=h('textarea',{readonly:true,rows:7,'aria-label':tr('Repair instructions'),hidden:true});
    const copyRepair=action('Copy repair instructions',async()=>{
      try {
        await navigator.clipboard.writeText(repair);
        feedback.textContent=tr('Repair instructions copied.');
      }catch{
        repairText.hidden=false;repairText.value=repair;repairText.focus();repairText.select();
        feedback.textContent=tr('Clipboard access failed. Copy the selected repair instructions manually.');
      }
    });
    remedies.append(copyRepair);
    if(error instanceof TransferSyntaxError&&error.suggestion)remedies.append(action('Remove the stray backslash',()=>{
      source.value=error.suggestion;source.dispatchEvent(new Event('input'));source.focus();
    }));
    else if(error instanceof TransferSyntaxError&&error.index!==null&&!error.extra)
      remedies.append(action('Go to the error',()=>{
        source.focus();source.setSelectionRange(error.index,Math.min(source.value.length,error.index+1));
      }));
    remedies.append(repairText);
    feedback.textContent=tr('Batch blocked. No records were changed.');
  }

  async function validate() {
    const ticket=++run,current=getLedger(),text=draft;
    check.disabled=true;check.setAttribute('aria-busy','true');source.readOnly=true;feedback.textContent=tr('Checking proposal…');
    diagnostic.textContent='';remedies.replaceChildren();
    try{
      await new Promise(resolve=>setTimeout(resolve,0));
      if(ticket!==run||host.dataset.closing)return;
      const prepared=await prepareAIWithRates(current,text,{service:rateService,scope:initialScope});
      if(ticket!==run||text!==draft||host.dataset.closing)return;
      if(current.revision!==getLedger().revision)throw Error('Records changed while building the preview. Preview again.');
      plan={prepared,text,revision:current.revision,references:referenceFingerprint(prepared.next)};
      review(current);
    }catch(error){
      if(ticket===run&&!host.dataset.closing){plan=null;showError(error);}
    }
    finally{if(ticket===run){source.readOnly=false;check.removeAttribute('aria-busy');check.disabled=!draft.trim();}}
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
    const headingNode=heading('Review proposed changes','Confirm the whole batch only after checking what will be added and updated.');
    const warnings=prepared.warnings.filter(message=>message.startsWith('Possible duplicate'));
    detail.append(headingNode,h('dl',{class:'ng-ai-counts'},
      ... [['New records',totals.added],['Updates to existing records',totals.updated],['Possible duplicates',warnings.length]]
        .filter(([,value])=>value>0).map(([label,value])=>
        h('div',{},h('dt',{},tr(label)),h('dd',{},value)))));
    if(prepared.references?.length)detail.append(h('section',{class:'ng-ai-rates','aria-label':tr('Conversion references')},
      h('h4',{},tr('Conversion references')),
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
    const accounts=fxAccountIds(after.records);
    const fxOnly=changes.length>0&&changes.every(change=>aiRecordModule({entity:change.entity,data:change.after},accounts)==='fx');
    const moneyChanges=!fxOnly&&(changes.some(row=>row.entity==='fx_quote'||row.after.amount!=null&&row.entity!=='trip')||
      changes.some(row=>row.entity==='trip'&&row.op==='UPDATE'));
    const financial=moneyChanges?financialProjection(current,after,changes):[];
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
    if(moneyChanges)detail.append(action('View financial impact',()=>{
      impact.scrollIntoView({block:'nearest'});impact.focus({preventScroll:true});
    }));
    if(pageCount>1)detail.append(controls);
    detail.append(operations);
    if(!fxOnly)detail.append(impact);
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
      h('div',{},h('span',{},tr('After')),h('p',{class:'ng-ai-compare-value'},after)),
      delta?h('div',{class:'ng-ai-delta'},h('span',{},tr('Change')),h('p',{},delta)):null);
  }
  function changeCard(change,records,obligations) {
    const update=change.op==='UPDATE',data=change.after;
    const original=plan.prepared.batch.operations[change.operationIndex];
    const all=changedFields(change);
    if(update&&data.amount!=null&&change.before.amount!=null&&all.includes('currency')&&!all.includes('amount'))all.unshift('amount');
    const relationships=aiImportRegistry[change.entity].references.filter(key=>data[key])
      .map(key=>tr(fieldLabel(key,change.entity))+' · '+textValue(change.entity,data,key,records));
    const fields=update?all:all.filter(key=>['hkd_paid','eur_received','fee_hkd','planned_eur','cash_eur','bank_eur','reserve_hkd','reference_cost_hkd','amount','status','date','due_date','start_date','end_date','destination','category','kind','refundable_amount','note'].includes(key));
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
    const module=aiRecordModule({entity:change.entity,data},fxAccountIds(updated.records));
    const fxLabel=module!=='fx'?null:
      change.entity==='fx_projection'?(data.reference_cost_hkd!=null?'Historical reference':'Forecast'):
      change.entity==='balance'?'Actual snapshot':change.entity==='fx_exchange'?'FX transaction':'FX allocation settings';
    const period=change.entity==='fx_projection'?monthLabel(data.period):null;
    return h('article',{class:'ng-ai-change','data-import-module':module,
      'data-operation-index':change.operationIndex},
      h('div',{class:'ng-ai-change-title'},h('span',{class:'ng-change-badge','data-operation':change.op},
        icon(update?'Pencil':'Plus'),tr(update?'Update':'Add')),
        h('div',{},h('h5',{},update?change.before.description:data.description),
          h('small',{},[moduleLabel(module),tr(fxLabel??names[change.entity]),period].filter(Boolean).join(' · ')))),
      relationships.length?h('p',{class:'ng-ai-links'},tr('Linked records')+' · '+relationships.join(' · ')):null,
      retained.length?h('p',{class:'ng-caption'},tr('Retained fields')+' · '+retained.map(key=>
        tr(fieldLabel(key,change.entity))+' '+textValue(change.entity,data,key,records)).join(' · ')):null,
      historical.length?h('div',{class:'ng-warning'},h('strong',{},tr('Review existing payment associations')),
        caption('These payments remain linked to the same record. If they belong to a different obligation, go back and retain the original item before adding the new estimate.'),
        ...historical.map(row=>h('p',{},visibleName(row)+' · '+dateLabel(row.data.date)+' · '+amount(cents(row.data.amount),row.data.currency,{native:true})))):null,
      obligation?.refundable?h('details',{class:'ng-ai-new-details'},
        h('summary',{},tr('Refundable details')),
        h('dl',{},...refundableMetrics.map(([label,key])=>h('div',{},h('dt',{},tr(label)),
          h('dd',{},obligation.refundable[key]===null?'—':amount(obligation.refundable[key],obligation.currency,{native:true})))))):null,
      obligation?h('p',{class:'ng-caption'},tr('Still to pay')+' · '+
        (obligation.remaining===null?tr('Payment needs review'):amount(obligation.remaining,obligation.currency,{native:true}))):null,
      balanceEffect?h('p',{class:'ng-ai-links','data-weekly-balance-effect':balanceEffect},tr('Weekly balance effect')+' · '+
        tr(balanceEffect==='TRACKED'?(data.kind==='REFUND'?'Adds to balance':'Deducts from balance'):'Budget only')+
        (!update&&!original.data.weekly_balance_effect?' · '+tr('Default'):'')):null,
      foreignPayment&&data.settlement_hkd==null?h('p',{class:'ng-caption'},tr('HKD settlement pending confirmation')+
        (paymentValue(updated,payment)===null?' · '+data.currency+'/HKD · '+dateLabel(data.date)+' · '+tr('Historical rate needed'):'')):null,
      paymentTypes.has(change.entity)||movementTypes.has(change.entity)?caption('Actual movement. Confirm only if it occurred.'):null,
      update?(fields.length?h('div',{class:'ng-ai-changes'},...fields
        .map(key=>{
          const currency=['settlement_hkd','hkd_paid','fee_hkd','reserve_hkd','reserved_hkd','reference_cost_hkd'].includes(key)?'HKD':
            ['eur_received','planned_eur','cash_eur','bank_eur','cash_target','bank_target','cash_opening','bank_opening'].includes(key)?'EUR':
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
      editProposedFields(change.operationIndex,plan.prepared.batch));
  }

  function editProposedFields(index,batch) {
    const op=batch.operations[index],original=op.data??op.changes;
    const fields=new Map();
    const panel=h('div',{class:'ng-ai-field-editor'});
    const note=h('p',{role:'status',class:'ng-caption'});
    panel.append(...Object.entries(original).map(([key,value])=>{
      const rule=schema[op.entity][key];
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
          const rule=schema[op.entity][key],value=input.value;
          target[key]=rule.type==='boolean'?input.checked:value===''&&rule.nullable?null:
            ['shares','references','coordinates'].includes(rule.type)?JSON.parse(value):
            ['money','number'].includes(rule.type)&&value.trim()?Number(value):value;
        }
        draft=JSON.stringify(revised,null,2);writeDraft(draft);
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
    draft='';writeDraft('');plan=null;
    const totals=counts(prepared.diff);
    const receipt=h('section',{class:'ng-ai-receipt'},heading('Import complete','Saved on this device. Check Sync and handoff for cloud status.'),
      overviewCounts(totals),h('h4',{},tr('View imported records')),
      h('ul',{class:'ng-ai-affected'},...prepared.diff.map(change=>h('li',{},action(change.after.description,
        async()=>{await close(undefined,{returnToSetup:false});onView(change);}),h('small',{},moduleLabel(change.entity))))));
    setStage('done',receipt,footerGroups([],[action('Done',()=>void close(),'primary')]));
    onDone(current.revision);
  }

  host.append(area,footer);
  if(startAt==='paste')paste();else choices();
}
