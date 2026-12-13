import {prepareAIWithRates,referenceFingerprint} from './ai-preparation.mjs';
import {displayQuote,rateRequirements} from './rates.mjs';
import {TransferSyntaxError,aiImportRegistry,parseWtp,schema,aiImportLimits} from './wtp.mjs';
import {importIntents,importScopes,transferExample,describeAIImportFailure} from './wtp-prompt.mjs';
import {cents,paymentValue,prepareAIImport,today,weeklyBalanceEffect} from './ledger.mjs';
import {budgetBreakdown,planPosition,planningModel,refundableMetrics,travelCapacity} from './product-finance.mjs';
import {valuationLedger} from './rates.mjs';
import {sundayHistory} from './weekly-settlement.mjs';
import {replaceMotion,move} from './interaction.mjs';
import {conversationContext,conversationEntities,conversationInstructions,planningModules} from './ai-context.mjs';
import {selectionIndicator} from './live-motion.mjs';

const paymentTypes=new Set(['expense','bill_payment']);
const movementTypes=new Set(['cash_event','savings_deposit','account_transfer']);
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
  if(!own(importScopes,initialScope))initialScope='all';
  const area=h('div',{class:'ng-ai-flow'});
  const footer=h('footer',{class:'ng-scoped-apply ng-ai-footer'});
  const steps=h('ol',{class:'ng-import-steps','aria-label':tr('Import stages')},
    ...['Paste','Review','Done'].map(label=>h('li',{},tr(label))));
  let run=0,stage='',draft=readDraft(),plan,confirm,saving=false;
  let intent='add';
  const preference=contextPreference();
  let mode=preference.mode==='new'?'new':'existing';
  let related=preference.related!==false;
  let inventory=['identities','details'].includes(preference.inventory)?preference.inventory:'partial';
  const defaultModules=initialScope==='all'?Object.keys(planningModules):[initialScope==='subsidy'?'finance':initialScope];
  const scopes=new Set((Array.isArray(preference.scopes?.[initialScope])?preference.scopes[initialScope]:defaultModules)
    .filter(key=>own(planningModules,key)));
  const selection=new Set(Array.isArray(preference.selection)?preference.selection:[]);
  if(tripId)selection.add(tripId);
  function persistContext() {
    saveContextPreference({mode,related,inventory,scopes:{...contextPreference().scopes,[initialScope]:[...scopes]},selection:[...selection]});
  }
  let source,diagnostic,remedies,check,feedback;
  const caption=text=>h('p',{class:'ng-caption'},tr(text));
  const heading=(label,detail)=>h('div',{class:'ng-ai-heading'},h('h3',{tabindex:'-1'},tr(label)),caption(detail));
  const action=(name,call,kind)=>button(tr(name),call,kind);
  const moduleLabel=entity=>tr(importScopes[aiImportRegistry[entity].module]);
  const visibleName=row=>row?.data.description||tr(names[row?.entity]??'Record');
  const textValue=(entity,data,key,map)=>data?.[key]==null||data[key]===''?tr('Not set'):fieldValue(entity,data,key,map);
  function setStage(value,body,actions,{focus=true}={}) {
    stage=value;run++;
    host.dataset.aiStage=value;
    const title=host.querySelector(':scope > header h2');
    if(title)title.textContent=tr(value==='prepare'?'Prepare for AI':'Import from AI');
    const index=['paste','review','done'].indexOf(value);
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
    if(index>=0)selectionIndicator(steps,steps.querySelector('[aria-current=step]'),'workie-step-indicator');
  }
  function choices() {
    const box=h('section',{class:'ng-ai-choices','aria-label':tr('AI import actions')},
      ...[
        ['Prepare for AI','Choose records and copy instructions.',prepare,'ClipboardList'],
        ['Import AI response','Paste and review proposed changes.',()=>paste(),'ClipboardPaste'],
      ].map(([name,detail,go,image],index)=>h('button',{type:'button',class:'ng-ai-choice',onclick:go,
        'aria-label':tr(name),'aria-describedby':'ng-ai-choice-'+index},
        icon(image),h('span',{},h('strong',{},tr(name)),h('small',{id:'ng-ai-choice-'+index},tr(detail))),icon('ChevronRight'))));
    setStage('choice',box,[action('Cancel',()=>void close())],{focus:false});
  }

  function recordMetadata(record) {
    const {data,entity}=record;
    const date=data.date??data.due_date??data.start_date??data.as_of;
    return [tr(names[entity]),data.category&&textValue(entity,data,'category'),date&&dateLabel(date),
      data.status&&textValue(entity,data,'status'),data.amount!=null&&data.currency&&amount(cents(data.amount),data.currency)].filter(Boolean).join(' · ');
  }
  function prepare() {
    const requested=h('select',{'aria-label':tr('Requested intent'),onchange:event=>{
      intent=event.target.value;invalidate();
    }},...Object.entries(importIntents).map(([key,name])=>h('option',{value:key},tr(name))));
    requested.value=intent;
    const filterOptions=Object.entries(importScopes).filter(([key])=>key!=='all'&&key!=='subsidy');
    const filterKeys=filterOptions.map(([key])=>key);
    const shortModuleNames={budget:'Budget',trips:'Trips',finance:'Finances',preparation:'Prep'};
    const visibleModules=new Set(initialScope==='all'?filterKeys:[initialScope==='subsidy'?'finance':initialScope]);
    const moduleSummary=h('span',{},'');
    const moduleLabelNode=h('span',{id:'ng-ai-modules-label'},tr('Show modules'));
    const allModules=h('input',{type:'checkbox',onchange:()=>{
      visibleModules.clear();
      if(allModules.checked)for(const key of filterKeys)visibleModules.add(key);
      filter();
    }});
    const checkboxes=new Map();
    const modules=h('details',{class:'ng-ai-module-filter'},h('summary',{'aria-labelledby':'ng-ai-modules-label ng-ai-visible-summary'},
      h('span',{id:'ng-ai-visible-summary'},moduleSummary)),
    h('fieldset',{},h('legend',{class:'ng-screen-reader'},tr('Show modules')),
      h('label',{},allModules,tr('All eligible modules')),
      ...filterOptions.map(([key,name])=>{
        const item=h('input',{type:'checkbox','data-module-filter':key,onchange:()=>{
          if(item.checked)visibleModules.add(key);else visibleModules.delete(key);
          filter();
        }});
        checkboxes.set(key,item);
        return h('label',{},item,tr(name));
      })));
    modules.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&modules.open){
        event.preventDefault();
        event.stopPropagation();
        modules.open=false;
        modules.querySelector('summary').focus();
      }
    });
    const search=h('input',{type:'search',placeholder:tr('Search records')});
    search.addEventListener('input',filter);
    const only=h('input',{type:'checkbox',onchange:()=>filter()});
    const list=h('div',{class:'ng-ai-records'});
    const subtotal=h('p',{class:'ng-ai-selection-total',role:'status'});
    const coverageList=h('ul',{class:'ng-ai-coverage'});
    const selectionList=h('ul',{class:'ng-ai-selected'});
    const status=h('p',{class:'ng-ai-copy-status',role:'status'});
    const textArea=h('textarea',{readonly:true,rows:8,'aria-label':tr('Exact instructions and context')});
    const exact=h('details',{class:'ng-ai-exact'},h('summary',{},tr('Exact instructions and context')),textArea);
    const summaryIntent=h('strong',{class:'ng-ai-preview-intent'});
    const copy=action('Copy instructions',async()=>{
      const wanted=prompt();
      try{await navigator.clipboard.writeText(wanted);status.textContent=tr('Instructions copied.');}
      catch{exact.open=true;textArea.value=wanted;textArea.focus();textArea.select();
        status.textContent=tr('Clipboard access failed. Download the complete TXT file or copy the selected text.');}
    },'primary');
    const download=action('Download instructions as TXT',()=>{
      const url=URL.createObjectURL(new Blob([prompt()],{type:'text/plain;charset=utf-8'}));
      const link=h('a',{href:url,download:'workie-ai-instructions.txt'});
      document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
    });
    const bulk=action('Select all shown',()=>{
      for(const row of filtered())selection.add(row.id);
      invalidate();filter();
    });
    const clear=action('Clear selection',()=>{selection.clear();invalidate();filter();});
    const conversation=h('select',{'aria-label':tr('Conversation context'),onchange:event=>{
      mode=event.target.value;invalidate();updateSummary();
    }},h('option',{value:'existing'},tr('Existing conversation')),h('option',{value:'new'},tr('New conversation')));
    conversation.value=mode;
    const planning=h('fieldset',{class:'ng-ai-planning'},h('legend',{},tr('Planning scope')),
      ...Object.entries(planningModules).map(([key,label])=>h('label',{class:'ng-check'},h('input',{
        type:'checkbox',checked:scopes.has(key),'data-planning-scope':key,onchange:event=>{
          if(event.target.checked)scopes.add(key);else scopes.delete(key);
          invalidate();updateSummary();
        },
      }),tr(label))));
    const autoRelated=h('input',{type:'checkbox',checked:related,onchange:event=>{
      related=event.target.checked;invalidate();updateSummary();
    }});
    const inventorySelect=h('select',{'aria-label':tr('Inventory to include'),onchange:event=>{
      inventory=event.target.value;invalidate();updateSummary();
    }},...[
      ['partial','Selected and related only'],['identities','Complete identity inventory for scope'],['details','Complete detailed context for scope'],
    ].map(([key,label])=>h('option',{value:key},tr(label))));
    inventorySelect.value=inventory;
    let generated;
    const rows=()=>getLedger().records.filter(row=>own(aiImportRegistry,row.entity));
    const selected=()=>rows().filter(row=>selection.has(row.id));
    const buildContext=()=>conversationContext(getLedger().records,{selected:selection,modules:scopes,inventory,related});
    const currentIntent=()=>tr(importIntents[intent]);
    function prompt(context=buildContext()) {
      const ledger=getLedger();
      const included=new Set([...context.selected,...context.references].map(row=>row.record_id));
      const rates=rateContext(ledger,ledger.records.filter(row=>included.has(row.id)));
      const signature=JSON.stringify([[...scopes],intent,mode,context,rates]);
      if(generated?.signature!==signature)generated={signature,text:conversationInstructions({
        modules:scopes,intent,mode,context,rateContext:rates,
      })};
      return generated.text;
    }
    function invalidate() {
      persistContext();
      status.textContent='';
      if(exact.open)textArea.value=prompt();
    }
    exact.addEventListener('toggle',()=>{if(exact.open)textArea.value=prompt();});
    function filtered() {
      const query=search.value.normalize('NFKC').toLocaleLowerCase().trim();
      return rows().filter(row=>visibleModules.has(aiImportRegistry[row.entity].module)
        &&(!only.checked||selection.has(row.id))
        &&(!query||(visibleName(row)+' '+moduleLabel(row.entity)+' '+recordMetadata(row)).normalize('NFKC').toLocaleLowerCase().includes(query)));
    }
    function filter() {
      allModules.checked=visibleModules.size===filterKeys.length;
      allModules.indeterminate=visibleModules.size>0&&!allModules.checked;
      for(const [key,box] of checkboxes)box.checked=visibleModules.has(key);
      moduleSummary.textContent=tr(visibleModules.size===0?'No modules':allModules.checked?'All modules':
        visibleModules.size===1?shortModuleNames[[...visibleModules][0]]:'{number} modules shown').replace('{number}',visibleModules.size);
      const groups=new Map(),shown=filtered();
      for(const row of shown){
        const group=moduleLabel(row.entity);
        if(!groups.has(group))groups.set(group,[]);
        groups.get(group).push(row);
      }
      list.replaceChildren(...[...groups].map(([label,records])=>h('section',{},h('h4',{},label),...records.map(row=>{
        const box=h('input',{type:'checkbox',checked:selection.has(row.id),'data-record-select':row.id});
        box.addEventListener('change',()=>{
          if(box.checked)selection.add(row.id);else selection.delete(row.id);
          invalidate();updateSummary();
          if(only.checked&&!box.checked){filter();search.focus();}
        });
        return h('label',{class:'ng-ai-record'},box,h('span',{},
          h('strong',{},visibleName(row)),h('small',{},recordMetadata(row))),
          h('small',{class:'ng-ai-selected-mark','aria-hidden':'true'},tr('Selected')));
      }))));
      if(!shown.length)list.append(caption('No records match this view.'));
      bulk.textContent=tr('Select all shown')+' ('+shown.length+')';
      bulk.disabled=!shown.some(row=>!selection.has(row.id));
      updateSummary();
    }
    function updateSummary() {
      const context=buildContext(),total=context.selected.length+context.references.length+context.identities.length;
      const valid=scopes.size>0&&(intent!=='update'||conversationEntities(scopes,intent,context.selected).length>0);
      subtotal.textContent=valid?total+' '+tr('records included')+' · '+prompt(context).length.toLocaleString()+' '+tr('characters'):
        tr(scopes.size?'Select a record in the planning scope to update.':'Choose a planning scope.');
      summaryIntent.textContent=currentIntent();
      if(selectedDetails.open)renderSelected(context);
      coverageList.replaceChildren(...context.coverage.map(item=>
        h('li',{},tr(planningModules[item.module])+' · '+tr(item.coverage)+' · '+item.details+' '+tr('detailed')+
          ' · '+item.identities+'/'+item.eligible+' '+tr('identities'))));
      clear.disabled=!selected().length;
      copy.disabled=download.disabled=!valid;
      bulk.disabled=!filtered().some(row=>!selection.has(row.id));
    }
    requested.addEventListener('change',updateSummary);
    const selectedDetails=h('details',{},h('summary',{},tr('Which records are included?')),selectionList);
    const renderSelected=context=>{
      const targets=new Set(conversationEntities(scopes,intent,context.selected));
      selectionList.replaceChildren(...[
        ...context.selected.map(row=>[row,tr(intent==='add'||!targets.has(row.entity)?'Selected reference':'Selected')]),
        ...context.references.map(row=>[row,tr('Read-only reference')]),
        ...context.identities.map(row=>[row,tr('Identity only')]),
      ].map(([row,label])=>h('li',{},(row.data?.description??row.name??names[row.entity])+' · '+label)));
    };
    selectedDetails.addEventListener('toggle',()=>{if(selectedDetails.open)renderSelected(buildContext());});
    const controls=h('div',{class:'ng-ai-filter'},h('label',{},h('span',{class:'ng-screen-reader'},tr('Search records')),search),
      h('div',{class:'ng-ai-modules-control'},moduleLabelNode,modules));
    const summary=h('details',{class:'ng-ai-export-summary',open:matchMedia('(min-width: 860px)').matches},
      h('summary',{},tr('Export preview')),summaryIntent,
      selectedDetails,h('details',{},h('summary',{},tr('Inventory coverage')),coverageList),
      h('details',{},h('summary',{},tr('Privacy and sharing')),
        caption('Student records, tutoring schedules, private Work links and attachments stay on this device. Check the included records before sharing.')),
      exact);
    const body=h('section',{class:'ng-ai-selection-workspace'},
      caption('Choose what to share. Review any changes before applying.'),
      h('div',{class:'ng-ai-context-controls'},
        h('label',{class:'ng-ai-intent'},tr('Conversation context'),conversation),
        h('label',{class:'ng-ai-intent'},tr('Allow proposals to'),requested),planning),
      h('label',{class:'ng-check'},autoRelated,tr('Include related records automatically')),
      h('div',{class:'ng-ai-prepare-grid'},h('div',{class:'ng-ai-selector-tools'},controls,
        h('div',{class:'ng-ai-selection-actions'},h('label',{class:'ng-check'},only,h('span',{},tr('Selected only'))),
          bulk,h('details',{class:'ng-ai-bulk'},h('summary',{},tr('More')),h('label',{},tr('Inventory to include'),inventorySelect),clear)),list),summary));
    body.addEventListener('click',event=>{
      if(modules.open&&!modules.contains(event.target))modules.open=false;
    });
    filter();setStage('prepare',body,[action('Back',choices),h('div',{class:'ng-ai-copy-context'},subtotal,status),download,copy]);
  }

  function paste(error=null) {
    source=h('textarea',{id:'ng-transfer-input',rows:9,spellcheck:false,'aria-label':tr('AI response JSON'),
      'aria-describedby':'ng-transfer-diagnostic'});
    source.value=draft;
    diagnostic=h('div',{id:'ng-transfer-diagnostic',class:'ng-transfer-diagnostic',role:'alert'});
    remedies=h('div',{class:'ng-actions'});
    feedback=h('p',{class:'ng-caption',role:'status'});
    check=action('Check & preview changes',()=>void validate(), 'primary');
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
      h('details',{},h('summary',{},tr('Valid JSON example')),
        h('pre',{class:'ng-ai-example'},transferExample(initialScope))));
    setStage('paste',body,[action('Back',choices),check]);
    if(error)showError(error);
  }

  function showError(error) {
    source.setAttribute('aria-invalid','true');
    const {errors,repair}=describeAIImportFailure(error,draft);
    diagnostic.replaceChildren(...errors.map(message=>h('p',{},message)));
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
    check.disabled=true;source.readOnly=true;feedback.textContent=tr('Checking proposal…');
    diagnostic.textContent='';remedies.replaceChildren();
    try{
      await new Promise(resolve=>setTimeout(resolve,0));
      if(ticket!==run||host.dataset.closing)return;
      const prepared=await prepareAIWithRates(current,text,{service:rateService});
      if(ticket!==run||text!==draft||host.dataset.closing)return;
      if(current.revision!==getLedger().revision)throw Error('Records changed while building the preview. Preview again.');
      plan={prepared,text,revision:current.revision,references:referenceFingerprint(prepared.next)};
      review(current);
    }catch(error){
      if(ticket===run&&!host.dataset.closing){plan=null;showError(error);}
    }
    finally{if(ticket===run){source.readOnly=false;check.disabled=!draft.trim();}}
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
    const moneyChanges=changes.some(row=>row.entity==='fx_quote'||row.after.amount!=null&&row.entity!=='trip')||
      changes.some(row=>row.entity==='trip'&&row.op==='UPDATE');
    const financial=moneyChanges?financialProjection(current,after,changes):[];
    const readMoney=value=>{
      if(typeof value==='number')return amount(value,'HKD');
      if(value===null)return tr('Unavailable with existing rates or records');
      return [value.incomplete?tr('Known HKD subtotal')+' · ':null,value.subtotal===null?tr('Unavailable'):amount(value.subtotal,'HKD'),
        ...value.unconverted.map(([currency,cents])=>h('span',{class:'ng-ai-rate-detail'},amount(cents,currency)+' · '+tr('Rate needed'))),
        value.needsReview?h('span',{class:'ng-ai-rate-detail'},tr('Check affected records')):null];
    };
    const impact=h('section',{class:'ng-ai-financial','aria-label':tr('Financial impact'),tabindex:'-1'},h('h4',{},tr('Financial impact')),
      totals.payments||totals.paymentUpdates||totals.movements?overviewCounts(totals):null,
      totals.payments||totals.paymentUpdates||totals.movements?caption('Review the actual expenses, payments and other cash movements above. Linked payments are included only through the existing Workie totals.'):null,
      !moneyChanges?caption('No payments or planned costs change.'):
        financial.length?h('div',{class:'ng-ai-impact'},caption('Calculated totals in HKD use the references shown above. The records above show their original currencies.'),
          ...financial.map(({label,before,after,group})=>comparison(group?group+' · '+tr(label):tr(label),readMoney(before),readMoney(after)))):
          caption('No calculated budget or cash totals change. Review the original amounts in each record.'));
    if(moneyChanges)detail.append(action('View financial impact',()=>{
      impact.scrollIntoView({block:'nearest'});impact.focus({preventScroll:true});
    }));
    if(pageCount>1)detail.append(controls);
    detail.append(operations,impact);
    if(!changes.length){setStage('review',detail,[action('Back to paste',()=>{plan=null;paste();}),action('Done',()=>void close())]);return;}
    confirm=action(tr('Confirm')+' '+changes.length+' '+tr(changes.length===1?'change':'changes'),()=>void apply(),'primary');
    setStage('review',detail,[action('Back to paste',()=>{plan=null;paste();}),confirm]);
  }
  function comparison(label,before,after) {
    return h('div',{class:'ng-ai-compare'},h('strong',{},label),
      h('div',{},h('span',{},tr('Before')),h('p',{},before)),
      h('div',{},h('span',{},tr('After')),h('p',{},after)));
  }
  function changeCard(change,records,obligations) {
    const update=change.op==='UPDATE',data=change.after;
    const original=plan.prepared.batch.operations[change.operationIndex];
    const all=changedFields(change);
    if(update&&data.amount!=null&&change.before.amount!=null&&all.includes('currency')&&!all.includes('amount'))all.unshift('amount');
    const relationships=aiImportRegistry[change.entity].references.filter(key=>data[key])
      .map(key=>tr(fieldLabel(key,change.entity))+' · '+textValue(change.entity,data,key,records));
    const fields=update?all:all.filter(key=>['amount','status','date','due_date','start_date','end_date','destination','category','kind','refundable_amount','note'].includes(key));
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
    return h('article',{class:'ng-ai-change','data-import-module':aiImportRegistry[change.entity].module,
      'data-operation-index':change.operationIndex},
      h('div',{class:'ng-ai-change-title'},h('span',{class:'ng-change-badge','data-operation':change.op},
        icon(update?'Pencil':'Plus'),tr(update?'Update':'Add')),
        h('div',{},h('h5',{},update?change.before.description:data.description),h('small',{},moduleLabel(change.entity)+' · '+tr(names[change.entity])))),
      relationships.length?h('p',{class:'ng-ai-links'},tr('Linked records')+' · '+relationships.join(' · ')):null,
      retained.length?h('p',{class:'ng-caption'},tr('Retained fields')+' · '+retained.map(key=>
        tr(fieldLabel(key,change.entity))+' '+textValue(change.entity,data,key,records)).join(' · ')):null,
      historical.length?h('div',{class:'ng-warning'},h('strong',{},tr('Review existing payment associations')),
        caption('These payments remain linked to the same record. If they belong to a different obligation, go back and retain the original item before adding the new estimate.'),
        ...historical.map(row=>h('p',{},visibleName(row)+' · '+dateLabel(row.data.date)+' · '+amount(cents(row.data.amount),row.data.currency)))):null,
      obligation?.refundable?h('details',{class:'ng-ai-new-details'},
        h('summary',{},tr('Refundable details')),
        h('dl',{},...refundableMetrics.map(([label,key])=>h('div',{},h('dt',{},tr(label)),
          h('dd',{},obligation.refundable[key]===null?'—':amount(obligation.refundable[key],obligation.currency)))))):null,
      obligation?h('p',{class:'ng-caption'},tr('Still to pay')+' · '+
        (obligation.remaining===null?tr('Payment needs review'):amount(obligation.remaining,obligation.currency))):null,
      balanceEffect?h('p',{class:'ng-ai-links','data-weekly-balance-effect':balanceEffect},tr('Weekly balance effect')+' · '+
        tr(balanceEffect==='TRACKED'?(data.kind==='REFUND'?'Adds to balance':'Deducts from balance'):'Budget only')+
        (!update&&!original.data.weekly_balance_effect?' · '+tr('Default'):'')):null,
      foreignPayment&&data.settlement_hkd==null?h('p',{class:'ng-caption'},tr('HKD settlement pending confirmation')+
        (paymentValue(updated,payment)===null?' · '+data.currency+'/HKD · '+dateLabel(data.date)+' · '+tr('Historical rate needed'):'')):null,
      paymentTypes.has(change.entity)||movementTypes.has(change.entity)?caption('Actual movement. Confirm only if it occurred.'):null,
      update?(fields.length?h('div',{class:'ng-ai-changes'},...fields
        .map(key=>comparison(tr(fieldLabel(key,change.entity)),textValue(change.entity,change.before,key,records),textValue(change.entity,data,key,records)))):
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
    setStage('done',receipt,[action('Done',()=>void close(),'primary')]);
    onDone(current.revision);
  }

  host.append(area,footer);
  if(startAt==='paste')paste();else choices();
}
