import {prepareAIWithRates,referenceFingerprint} from './ai-preparation.mjs';
import {displayQuote,rateRequirements} from './rates.mjs';
import {BatchIdentifierError,TransferSyntaxError,batchHash,aiImportRegistry,parseWtp,schema} from './wtp.mjs';
import {importContext,importInstructions,importIntents,importScopes,inventoryCoverage,transferExample} from './wtp-prompt.mjs';
import {cents,paymentValue,prepareAIImport,today,weeklyBalanceEffect} from './ledger.mjs';
import {budgetBreakdown,planPosition,planningModel,travelCapacity} from './product-finance.mjs';
import {valuationLedger} from './rates.mjs';
import {sundayHistory} from './weekly-settlement.mjs';
import {replaceMotion,move} from './interaction.mjs';
import {selectionIndicator} from './live-motion.mjs';

const paymentTypes=new Set(['expense','bill_payment']);
const movementTypes=new Set(['cash_event','savings_deposit','account_transfer']);
const own=(object,key)=>Object.hasOwn(object,key);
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
  const rates=ledger.records.filter(row=>row.entity==='fx_quote'&&currencies.has(row.data.currency));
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
  let completeInventory=false;
  const selection=new Set();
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
    const copy=action('Copy AI instructions',async()=>{
      const wanted=prompt();
      try{await navigator.clipboard.writeText(wanted);status.textContent=tr('Instructions copied.');}
      catch{exact.open=true;textArea.value=wanted;textArea.focus();textArea.select();
        status.textContent=tr('Clipboard access failed. Copy the selected text manually.');}
    },'primary');
    const bulk=action('Select all shown',()=>{
      if(completeInventory)for(const row of rows())selection.add(row.id);
      completeInventory=false;
      for(const row of filtered())selection.add(row.id);
      invalidate();filter();
    });
    const clear=action('Clear selection',()=>{completeInventory=false;selection.clear();invalidate();filter();});
    const full=action('Include all eligible records',()=>{completeInventory=true;invalidate();filter();});
    let generated;
    const rows=()=>getLedger().records.filter(row=>own(aiImportRegistry,row.entity));
    const selected=()=>rows().filter(row=>completeInventory||selection.has(row.id));
    const currentIntent=()=>tr(importIntents[intent]);
    function prompt() {
      const context=importContext(selected(),getLedger().records);
      const coverage=inventoryCoverage(rows(),context,completeInventory);
      const signature=JSON.stringify([initialScope,intent,context,coverage]);
      if(generated?.signature!==signature)generated={signature,text:importInstructions(initialScope,{
        intent,context,coverage,rateContext:rateContext(getLedger(),selected()),tripId:context.some(row=>row.entity==='trip'&&row.record_id===tripId)?tripId:null,
      })};
      return generated.text;
    }
    function invalidate() {
      status.textContent='';textArea.value='';
      if(exact.open)textArea.value=prompt();
    }
    exact.addEventListener('toggle',()=>{if(exact.open)textArea.value=prompt();});
    function filtered() {
      const query=search.value.normalize('NFKC').toLocaleLowerCase().trim();
      return rows().filter(row=>visibleModules.has(aiImportRegistry[row.entity].module)
        &&(!only.checked||completeInventory||selection.has(row.id))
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
        const box=h('input',{type:'checkbox',checked:completeInventory||selection.has(row.id),'data-record-select':row.id});
        box.addEventListener('change',()=>{
          if(completeInventory){
            for(const picked of rows())selection.add(picked.id);
            completeInventory=false;
          }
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
      const values=selected();
      subtotal.textContent=values.length+' '+tr(completeInventory?'eligible records included':values.length===1?'record selected':'records selected');
      summaryIntent.textContent=currentIntent();
      if(selectedDetails.open)renderSelected(values);
      selectionList.hidden=!values.length;
      coverageList.replaceChildren(...inventoryCoverage(rows(),importContext(values,getLedger().records),completeInventory).map(item=>
        h('li',{},tr(importScopes[item.module])+' · '+item.count+' · '+tr(item.coverage)+
          (item.count?' · '+item.identities+' '+tr('with IDs and revisions')+' · '+item.relationships+' '+tr('with links'):''))));
      clear.disabled=!values.length;
      full.disabled=completeInventory;
      copy.disabled=intent==='update'&&!values.length;
      bulk.disabled=completeInventory||!filtered().some(row=>!selection.has(row.id));
    }
    requested.addEventListener('change',updateSummary);
    const selectedDetails=h('details',{},h('summary',{},tr('Which records are included?')),selectionList);
    const renderSelected=values=>selectionList.replaceChildren(...values.map(row=>h('li',{},visibleName(row)+' · '+moduleLabel(row.entity))));
    selectedDetails.addEventListener('toggle',()=>{if(selectedDetails.open)renderSelected(selected());});
    const controls=h('div',{class:'ng-ai-filter'},h('label',{},h('span',{class:'ng-screen-reader'},tr('Search records')),search),
      h('div',{class:'ng-ai-modules-control'},moduleLabelNode,modules));
    const summary=h('details',{class:'ng-ai-export-summary',open:matchMedia('(min-width: 860px)').matches},
      h('summary',{},tr('Export preview')),summaryIntent,
      selectedDetails,h('details',{},h('summary',{},tr('Inventory coverage')),coverageList),
      h('details',{},h('summary',{},tr('Privacy and sharing')),
        caption('Student records, tutoring schedules, private Work links, attachments and unselected records stay on this device. Check selected notes for personal information.')),
      exact);
    const body=h('section',{class:'ng-ai-selection-workspace'},
      caption('Choose what to share. Review any changes before applying.'),
      h('label',{class:'ng-ai-intent'},tr('Allow proposals to'),requested),
      h('div',{class:'ng-ai-prepare-grid'},h('div',{class:'ng-ai-selector-tools'},controls,
        h('div',{class:'ng-ai-selection-actions'},h('label',{class:'ng-check'},only,h('span',{},tr('Selected only'))),
          bulk,h('details',{class:'ng-ai-bulk'},h('summary',{},tr('More')),full,clear)),list),summary));
    body.addEventListener('click',event=>{
      if(modules.open&&!modules.contains(event.target))modules.open=false;
    });
    filter();setStage('prepare',body,[action('Back',choices),h('div',{class:'ng-ai-copy-context'},subtotal,status),copy]);
  }

  function paste(error=null) {
    source=h('textarea',{id:'ng-transfer-input',rows:9,spellcheck:false,'aria-label':tr('AI response JSON'),
      'aria-describedby':'ng-transfer-diagnostic'});
    source.value=draft;
    diagnostic=h('p',{id:'ng-transfer-diagnostic',class:'ng-transfer-diagnostic',role:'alert'});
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
      source,diagnostic,remedies,feedback,
      itineraryReviewSample?action('Review itinerary sample',()=>itineraryReviewSample({h,button,amount,setStage,back:()=>paste(),close})):null,
      h('details',{},h('summary',{},tr('Valid JSON example')),
        h('pre',{class:'ng-ai-example'},transferExample(initialScope))));
    setStage('paste',body,[action('Back',choices),check]);
    if(error)showError(error);
  }

  function showError(error) {
    source.setAttribute('aria-invalid','true');
    const message=error?.message??'Check the proposal before trying again.';
    const match=message.match(/^\$\.operations\[(\d+)](?:\.(.*?))?:\s*(.*)$/);
    if(error instanceof TransferSyntaxError){
      diagnostic.textContent=tr('Invalid JSON')+(error.line===null?'':' · '+tr('Line')+' '+error.line+' · '+tr('Column')+' '+error.column)+
        '. '+tr(error.extra?'Paste one complete JSON object without surrounding text.':'Check the punctuation near this point. No records were changed.');
      if(error.suggestion)remedies.append(action('Remove the stray backslash',()=>{
        source.value=error.suggestion;source.dispatchEvent(new Event('input'));source.focus();
      }));
      else if(error.index!==null&&!error.extra)remedies.append(action('Go to the error',()=>{
        source.focus();source.setSelectionRange(error.index,Math.min(source.value.length,error.index+1));
      }));
    }else if(error instanceof BatchIdentifierError){
      diagnostic.textContent=tr('Workie needs a valid batch ID before it can check this proposal.');
      remedies.append(action('Prepare fresh draft',async()=>{
        const original=source.value;
        try{
          const next=error.freshDraft(),batch=parseWtp(next);
          for(const previous of getLedger().batches)
            if(await batchHash({...batch,batch_id:previous.id})===previous.hash)throw Error('These changes were already applied. A new ID cannot be issued for this draft.');
          if(stage!=='paste'||!source.isConnected||source.value!==original)return;
          source.value=next;source.dispatchEvent(new Event('input'));feedback.textContent=tr('Draft ID added. Check the proposal again.');
        }catch(problem){if(stage==='paste'&&source.value===original)showError(problem);}
      }));
    }else if(match){
      const index=Number(match[1]),key=match[2]?.split('.').at(-1);
      let op;
      try{op=JSON.parse(draft).operations?.[index];}catch{}
      const record=getLedger().records.find(row=>row.id===op?.record_id);
      const label=record?.data.description??op?.data?.description??tr(names[op?.entity]??'Record');
      const reason=match[3];
      const help=/record changed/.test(reason)?'This record changed after it was copied. Prepare fresh instructions with its current revision.':
        /reference|not found|does not exist|must link/i.test(reason)?'Check that the linked record exists or is added in this batch. Correct the reference and check again.':
        'Correct the indicated field and check the whole proposal again.';
      diagnostic.textContent=tr('Change')+' '+(index+1)+' · '+label+(key?' · '+tr(fieldLabel(key,op?.entity)):'')+
        '. '+tr(reason)+'. '+tr(help);
      remedies.append(action('Return to JSON input',()=>source.focus()));
    }else diagnostic.textContent=tr(message);
    feedback.textContent=tr('Batch blocked. No records were changed.');
  }

  async function validate() {
    const ticket=++run,current=getLedger(),text=draft;
    check.disabled=true;source.readOnly=true;feedback.textContent=tr('Checking proposal…');
    diagnostic.textContent='';remedies.replaceChildren();
    try{
      const prepared=await prepareAIWithRates(current,text,{service:rateService});
      if(ticket!==run||text!==draft||host.dataset.closing)return;
      if(current.revision!==getLedger().revision)throw Error('Records changed while building the preview. Preview again.');
      plan={prepared,text,revision:current.revision,references:referenceFingerprint(prepared.next)};
      review(current);
    }catch(error){if(ticket===run&&!host.dataset.closing)showError(error);}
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
    const categories=['ADD','UPDATE'];
    for(const op of categories){
      const subset=changes.filter(row=>row.op===op);
      if(!subset.length)continue;
      operations.append(h('section',{class:'ng-ai-change-group','data-operation-group':op},
        h('h4',{},tr(op==='ADD'?'Records to add':'Existing records to update')),
        ...subset.map(change=>changeCard(change,records,obligations))));
    }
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
    const all=changedFields(change);
    if(update&&data.amount!=null&&change.before.amount!=null&&all.includes('currency')&&!all.includes('amount'))all.unshift('amount');
    const relationships=aiImportRegistry[change.entity].references.filter(key=>data[key])
      .map(key=>tr(fieldLabel(key,change.entity))+' · '+textValue(change.entity,data,key,records));
    const fields=update?all:all.filter(key=>['amount','status','date','due_date','start_date','end_date','destination','category','note'].includes(key));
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
    return h('article',{class:'ng-ai-change','data-import-module':aiImportRegistry[change.entity].module},
      h('div',{class:'ng-ai-change-title'},h('span',{class:'ng-change-badge','data-operation':change.op},
        icon(update?'Pencil':'Plus'),tr(update?'Update':'Add')),
        h('div',{},h('h5',{},update?change.before.description:data.description),h('small',{},moduleLabel(change.entity)+' · '+tr(names[change.entity])))),
      relationships.length?h('p',{class:'ng-ai-links'},tr('Linked records')+' · '+relationships.join(' · ')):null,
      retained.length?h('p',{class:'ng-caption'},tr('Retained fields')+' · '+retained.map(key=>
        tr(fieldLabel(key,change.entity))+' '+textValue(change.entity,data,key,records)).join(' · ')):null,
      historical.length?h('div',{class:'ng-warning'},h('strong',{},tr('Review existing payment associations')),
        caption('These payments remain linked to the same record. If they belong to a different obligation, go back and retain the original item before adding the new estimate.'),
        ...historical.map(row=>h('p',{},visibleName(row)+' · '+dateLabel(row.data.date)+' · '+amount(cents(row.data.amount),row.data.currency)))):null,
      obligation?h('p',{class:'ng-caption'},tr('Still to pay')+' · '+
        (obligation.remaining===null?tr('Payment needs review'):amount(obligation.remaining,obligation.currency))):null,
      balanceEffect?h('p',{class:'ng-ai-links','data-weekly-balance-effect':balanceEffect},tr('Weekly balance effect')+' · '+
        tr(balanceEffect==='TRACKED'?(data.kind==='REFUND'?'Adds to balance':'Deducts from balance'):'Budget only')+
        (!update&&!plan.prepared.batch.operations[plan.prepared.diff.indexOf(change)].data.weekly_balance_effect?' · '+tr('Default'):'')):null,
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
      editProposedFields(plan.prepared.diff.indexOf(change),plan.prepared.batch));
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
            ['shares','references'].includes(rule.type)?JSON.parse(value):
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
