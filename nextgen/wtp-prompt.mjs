import {conversationContext,conversationInstructions,planningModules} from './ai-context.mjs';
import {aiImportModules,aiImportRegistry,schemaForPrompt,aiBatchRules,aiUpdateRules,aiSequenceRules,
  aiTimeRules,refundableRules,readProposalForDiagnosis,TransferSyntaxError,aiFxRules,aiModuleLookup,aiPaymentRules,fxAIFields} from './wtp.mjs';

const date='2026-01-04';
const money={amount:10,currency:'HKD'};
const plan={...money,category:'TRANSPORT',priority:'MEDIUM',due_date:null,confidence:'ESTIMATE'};
const samples={
  budget_item:['Campus transit',plan,'cost'],trip:['Example visit',{destination:'Brno',status:'PLANNED'},'trip'],
  itinerary_stage:['Train to Brno',{trip_id:'$ref:trip',sequence:0,mode:'train',departure_location:'Wien Hauptbahnhof',departure_country:'Austria',arrival_location:'Brno',arrival_country:'Czechia',arrival_lat:49.1922443,arrival_lon:16.6113382,source:'OpenStreetMap relation 438171 via Photon',departure_zone:'Europe/Vienna',arrival_zone:'Europe/Prague',duration_minutes:92,timing:'ESTIMATE',planning_status:'PROPOSED',booking_status:'UNVERIFIED'},null,['trip']],
  trip_budget_item:['Rail estimate',{...plan,trip_id:'$ref:trip'},'trip-cost',['trip']],
  budget_payment:['Actual transit payment',{...money,date,type:'SPECIAL',budget_item_id:'$ref:cost',payment_instrument:'Cash'},null,['budget_item']],
  trip_payment:['Actual rail payment',{...money,date,type:'SPECIAL',budget_item_id:'$ref:trip-cost',payment_instrument:'Wise'},null,['trip_budget_item']],
  income_entry:['Reported income',{...money,date}],
  expense:['Confirmed expense',{...money,date,type:'SPECIAL'}],
  cash_event:['Confirmed receipt',{...money,date,kind:'INCOME'}],grant:['Potential subsidy',{...money,status:'可申請'}],
  loan:['Loan offer',money],savings_deposit:['Confirmed deposit',{...money,date}],
  balance:['Observed balance',{...money,as_of:date}],
  account:['Wallet A',{kind:'CASH',currency:'HKD'},'account'],
  account_transfer:['Confirmed transfer',{...money,date,from_account_id:'$ref:account',to_account_id:'$ref:other'},null,['account','other']],
  fixed_bill_rule:['Rent schedule',{...money,due_date:date,frequency:'MONTHLY',bill:'rent'},'bill'],
  bill_payment:['Confirmed rent payment',{...money,date,period_date:date,rule_id:'$ref:bill'},null,['fixed_bill_rule']],
  fx_quote:['Documented rate',{currency:'EUR',rate:8,date,source:'Synthetic reference'}],
  fx_plan:['Departure plan',{target_eur:4000,target_breakdown:[{label:'Cash',amount:500},{label:'Citi GW',amount:3500}]}],
  fx_projection:['Monthly plan',{period:'2027-01',opening_as_of:'2027-01-01',opening_hkd:2000,opening_holdings:[{label:'Cash',amount:50}],actions:[{kind:'EXCHANGE',method:'Citi GW',description:'Planned conversion',currency:'EUR',amount:100,hkd_cost:840}]}],
  fx_exchange:['Confirmed exchange',{eur_received:100,rate:8.46}],
  fx_holding:['Confirmed holdings',{amount:100,scope:'FX_HOLDINGS',currency:'EUR',as_of:date}],
  fx_total:['Example confirmed exchange total',{as_of:date,amount:100}],
  euro:['Example EUR account',{kind:'BANK',currency:'EUR'},'euro'],
  task:['Check travel options',{done:false,trip_id:'$ref:trip',group:'PACKING'},null,['trip']],
  course:['Example course',{credits:3,home_approval:'PENDING',host_approval:'PENDING'}],
  housing_option:['Example residence',{...money,security_deposit:null,status:'SHORTLISTED'}],
  document:['Document metadata',{file_name:'example.pdf',media_type:'application/pdf'}],
  other:['Wallet B',{kind:'CASH',currency:'HKD'},'other'],
};
export const importScopes=Object.freeze({
  all:'All eligible modules',budget:'Budget',trips:'Trips and planned costs',
  finance:'Income, expenses and funding',subsidy:'Subsidies',fx:'FX Management',
});
const scopeEntities=scope=>scope==='subsidy'?['grant']:aiImportModules[scope]??Object.keys(aiImportRegistry);

function sampleBatch(entities,batch_id) {
  const operations=new Map();
  const add=key=>{
    if(operations.has(key))return;
    const [description,data,alias,dependencies=[]]=samples[key];
    for(const dependency of dependencies)add(dependency);
    const entity=['other','euro'].includes(key)?'account':key==='fx_holding'?'balance':key.endsWith('_payment')&&key!=='bill_payment'?'expense':key;
    operations.set(key,{op:'ADD',entity,...(alias?{local_ref:alias}:{}),data:{description,...data}});
  };
  for(const entity of entities)add(entity);
  return {protocol:'workie-transfer',version:1,batch_id,operations:[...operations.values()]};
}
export function transferExample(scope='all',batchId=crypto.randomUUID()) {
  const scopes=Array.isArray(scope)?scope:[scope];
  const examples={fx:['fx_exchange','fx_projection','fx_holding','fx_plan'],budget:['budget_payment'],trips:['itinerary_stage','trip_payment']};
  const entities=scopes.flatMap(key=>examples[key]??scopeEntities(key));
  return JSON.stringify(sampleBatch(entities,batchId),null,2);
}

export const importIntents=Object.freeze({add:'Add new records',update:'Update existing records',both:'Add and update records'});
export {importContext} from './ai-context.mjs';

export function inventoryCoverage(eligible,context,complete) {
  const normalized=eligible.map(row=>({...row,id:row.id??row.record_id}));
  const moduleOf=aiModuleLookup(normalized);
  const inventory=(rows,module)=>rows.filter(row=>moduleOf({...row,id:row.id??row.record_id})===module);
  return Object.keys(aiImportModules).map(module=>{
    const total=inventory(eligible,module).length,included=inventory(context,module);
    return {module,count:included.length,coverage:complete||total===included.length&&included.length>0?
      included.length?'complete eligible inventory':'empty inventory':included.length?'selected records only':'not included',
      identities:included.filter(row=>row.record_id&&Number.isSafeInteger(row.expected_revision)).length,
      relationships:included.filter(row=>aiImportRegistry[row.entity].references.some(key=>row.data[key])).length};
  });
}

export function importInstructions(scope='all',{tripId=null,intent=null,context=[],coverage=null,rateContext=[]}={}) {
  // Older callers supply serialized records. Apply the same scope boundary
  // before generating any instructions, including coverage and linked records.
  if(Object.hasOwn(planningModules,scope)){
    const modules=new Set([scope]);
    const records=context.map(row=>({id:row.record_id,revision:row.expected_revision,entity:row.entity,data:row.data}));
    const scoped=conversationContext(records,{modules,selected:new Set(records.map(row=>row.id))});
    scoped.coverage=coverage?.filter(item=>item.module===scope)??[{module:scope,coverage:'selected or partial context'}];
    return conversationInstructions({modules,intent:intent??'both',mode:'new',context:scoped});
  }
  const entities=scopeEntities(scope),batchId=crypto.randomUUID();
  const example=sampleBatch(entities,batchId);
  const described=[...new Set(example.operations.map(operation=>operation.entity))];
  return [
    'A. Discuss and confirm my choices before exporting. Planning scope: '+importScopes[scope]+
      '. Ask about missing required information. Never invent dates, bookings, facts, costs, income, grants, rates or payments.',
    intent?'Requested intent: '+importIntents[intent]+'. '+({
      add:'Return ADD operations only. The selected records are context and may be linked, but must not be updated or duplicated.',
      update:'Return UPDATE operations only for explicitly requested edits to selected records. Use only the supplied exact record_id and expected_revision.',
      both:'Return ADD for confirmed new records and UPDATE only for explicitly requested edits to selected records.',
    })[intent]+' Selection is context, not authorization to change a record. Compare with the selected records to avoid duplicates. Never turn prices mentioned in notes into expense or payment records.':null,
    'B. When I say "Export Workie Changes", return exactly one JSON object and no surrounding prose or Markdown. '+
      'Use the supplied batch_id once.',
    aiBatchRules,
    aiSequenceRules,
    intent!=='add'?aiUpdateRules:null,
    entities.includes('itinerary_stage')?aiTimeRules:null,
    'Use ADD for confirmed new records and UPDATE for edits with the exact existing record_id and expected_revision. '+
      'Ask me to copy selected records if more context is needed. AI Import does not delete records.',
    'For a new related record, put a unique lowercase local_ref on its ADD and use "$ref:alias" in a relationship field. '+
      'For existing records use their exact IDs. These are relationship references, never update targets.',
    'AI Import excludes retired Tasks, Courses, Documents and standalone housing research, student records, tutoring lessons and recurring tutoring schedules. Ordinary financial summaries remain eligible. '+
      'Use only the fields listed in Supported fields and actions.',
    'Trips may start with a destination, tentative dates, rough durations and preliminary costs. Structured itinerary_stage records persist transport stages '+
      'and destination stays, ordered by sequence and linked by trip_id. Preserve the Trip identity and its linked financial records. '+
      'Save exact departure/arrival airport or station names, local dates/times and IANA zones when verified. Convert verified local times to UTC departure_at/arrival_at. '+
      'Use departure_date/arrival_date when only dates are known; omit unknown instants. duration_minutes can retain an explicitly labelled rough estimate. '+
      'Never infer exact times from approximate durations. Keep planning_status APPROVED separate from booking_status CONFIRMED. '+
      'Include operator, service_number, accommodation, transfer and important operational Notes where known. '+
      'Link budget_item_id only to an existing cost for the same Trip. A stage or booking does not create a payment or duplicate a flight/rail cost. '+
      'Research and request verified geographical coordinates, exact city/station/airport names and countries. Use departure_country/arrival_country, departure_lat/departure_lon and arrival_lat/arrival_lon (decimal degrees, complete pairs). Cite the geographical source in source. If coordinates cannot be verified, omit them and retain exact names and countries for automatic geocoding. Example verified location: arrival_location: Brno, arrival_country: Czechia, arrival_lat: 49.1922443, arrival_lon: 16.6113382, source: OpenStreetMap relation 438171 via Photon. route_geometry must be a verified transport route as [longitude,latitude] pairs; omit it when unknown. Workie shows known points independently and draws only supplied route geometry. Workie generates its map and hourly Time Strip from these records.',
    'When planning or updating an existing journey, inspect relevant connected Gmail booking confirmations, amendments and cancellations if access is available. '+
      'Prioritize the latest verified operational information. If booking evidence is inaccessible, identify the missing verification; do not invent bookings, times or cancellations. '+
      'This is the existing external AI-assisted workflow, not a Gmail connector inside Workie.',
    'Distinguish unknown information, explicitly labelled estimates, tentative proposals, research awaiting approval, user-confirmed decisions, '+
      'verified bookings and recorded actual payments. Never turn an approximate duration into exact times. Never use zero to represent unknown. '+
      'Do not turn a recommendation into a decision, invent route details or treat a booking reference as evidence of payment. '+
      'Keep confirmed information unless the owner explicitly asks to replace it and identify any replacement for review.',
    'For an actual journey, first check the Trip inventory. Reuse its record_id as trip_id or ADD a trip if no matching trip exists in a complete inventory. '+
      'If the inventory is partial or absent, ask before creating a possible duplicate. ADD a trip_budget_item for new planned costs with the trip_id and appropriate financial category. '+
      'Transport, Housing, Food, Leisure and Others describe the kind of cost. Only trip_id associates the record with a Trip. '+
      'Use OTHERS for miscellaneous exchange costs such as health insurance, Visa D fees, mobile data and general administration. Keep accommodation fees and deposits under HOUSING. '+
      'Avoid adding a breakdown on top of a surviving lump-sum total for the same costs. Ask how to retain or replace that line before adding amounts.',
    'UPDATE is a patch. Omitted fields retain their exact values, including currency, confidence, completed_on, refundable deposit kind and relationship fields. '+
      'Use an explicit null only for a nullable field the owner has asked to clear. '+
      'When a proposed amount explicitly uses a different original currency, supply that currency and the verified amount. '+
      'Review whether earlier linked payments still belong to a materially changed obligation. Ask for clarification when the association actually conflicts. '+
      refundableRules,
    tripId&&scope==='trips'&&context.some(row=>row.entity==='trip'&&row.record_id===tripId)?'The existing trip selected in Workie has trip_id '+JSON.stringify(tripId)+
      '. Use it for costs for that trip. For a new trip use a batch-local reference.':null,
    'Use amounts in their original currency and never silently convert them. Use confidence ESTIMATE for estimates where supported. '+
      'Planned costs and grant status do not record actual payments. Only include actual cash movements explicitly confirmed by the user. '+
      'Use settlement_hkd only for an exact HKD bank or card settlement verified by the user. Never fill it from a reference rate.',
    'Research applicable reference rates when new currencies or historical valuations are introduced. Use reliable reference sources and their actual observation date. '+
      'Return fx_quote with description, currency, positive rate (HKD per one unit), date, source and optional retrieved boolean. '+
      'Never invent rates, convert the original recorded amount or fill settlement_hkd from a reference estimate. Workie also attempts independent retrieval. '+
      'Compare the relevant rate context to avoid duplicates. Reference metadata is not a payment. Conflicting rates require explicit review.',
    rateContext.length?'Relevant exchange-rate metadata (supporting context only; not authorization to UPDATE unless its identity is also selected):\n'+JSON.stringify(rateContext,null,2):null,
    'A linked Budget payment always updates the Budget obligation. Set weekly_balance_effect to BUDGET_ONLY for other funds or a payment already counted in weekly expenses. '+
      'Use TRACKED only if the user confirms the payment came from tracked funds and is not counted elsewhere. Apply the same rule to refunds using whether the refund enters tracked funds. '+
      'New linked payments default to BUDGET_ONLY. On UPDATE omit the field to preserve existing behaviour. Standalone weekly expenses do not use this field.',
    scope==='all'||scope==='fx'?aiFxRules:'',
    scope==='all'||scope==='finance'?'An unlinked General expense or weekly income total uses its Hong Kong week-ending Sunday. '+
      'Use Special for an individually dated expense, and the actual date for linked payments. Workie records creation metadata.':null,
    coverage?'Workie inventory coverage (eligible records only; no truncation; private fields and attachments excluded). '+
      'record_id and expected_revision are the authoritative existing-record identifiers. Relationship fields store record IDs.\n'+JSON.stringify(coverage,null,2):null,
    intent?'Selected Workie context (only the records selected for this prompt):\n'+JSON.stringify(context,null,2):null,
    'Supported fields and actions\n'+schemaForPrompt(intent?Object.keys(aiImportRegistry):described,{ai:true}),
    intent==='update'?('Use batch_id '+batchId+' for this proposal. Each UPDATE contains op, entity, record_id, expected_revision and a nonempty changes object. Build the operations from confirmed edits.'):
      'Synthetic example. Replace its sample facts; include only the records I confirm.\n'+JSON.stringify(example,null,2),
  ].filter(Boolean).join('\n\n');
}


// Diagnose the user's exact draft, including accepted fenced JSON. The repair
// prompt exports only affected values and narrowly relevant field definitions.
export function describeAIImportFailure(error,source,{fxOnly=false}={}) {
  const payload=readProposalForDiagnosis(source);
  const definitions=new Map();
  const sections=new Set();
  const errors=(error.issues??[error]).map(issue=>{
    if(issue instanceof TransferSyntaxError) {
      sections.add(aiBatchRules);
      const location=issue.line===null?'':' at line '+issue.line+', column '+issue.column;
      return 'Invalid JSON'+location+'. '+issue.parserMessage;
    }
    const fallback=issue.message?.match(/^(\$[^:]*): (.*)$/);
    const path=issue.path??fallback?.[1]??'$';
    const expected=issue.expected??fallback?.[2]??issue.message??'Check the proposal before trying again.';
    const match=path.match(/^\$\.operations\[(\d+)](?:\.(.*))?$/);
    const index=match?Number(match[1]):null;
    const operation=match&&Array.isArray(payload?.operations)?payload.operations[index]:null;
    const fieldPath=match?.[2]??'';
    const details=issue.details??{};
    const entity=details.entity??operation?.entity;
    const registry=Object.hasOwn(aiImportRegistry,entity)?{...aiImportRegistry[entity],
      fields:fxOnly&&['balance','fx_projection'].includes(entity)?fxAIFields(entity):aiImportRegistry[entity].fields}:null;
    const field=details.field??fieldPath.match(/^(?:data|changes)\.([^.\[]+)/)?.[1];
    const rules=field&&registry&&Object.hasOwn(registry.fields,field)?{[field]:registry.fields[field]}:
      registry&&['data','changes'].includes(fieldPath)?registry.fields:null;
    if(rules)definitions.set(entity,{...definitions.get(entity),...rules});
    if(entity==='itinerary_stage'&&(field&&/_(at|date|zone|location)$/.test(field)||
      !field&&rules))sections.add(aiTimeRules);
    if(field&&registry?.references.includes(field))
      sections.add('Link with exact existing Workie IDs. Use "$ref:alias" only for a matching ADD local_ref in the same batch. Do not invent links.');
    if(fieldPath?.endsWith('refundable_amount'))sections.add(refundableRules);
    if(['expense','cash_event'].includes(entity))sections.add(aiPaymentRules);
    if(fxOnly||['fx_plan','fx_total','fx_exchange','fx_projection'].includes(entity))sections.add(aiFxRules);
    if(fieldPath==='record_id'||fieldPath==='expected_revision'||/record changed/.test(expected)){
      sections.add(aiUpdateRules);
      if(/record changed/.test(expected))
        sections.add('Request the current selected record and review its changed values before revising a stale UPDATE.');
    }
    if(path==='$.operations'||path==='$'||path==='$.batch_id'||fieldPath==='op'||fieldPath==='entity')sections.add(aiBatchRules);
    if(path==='$.operations'||path==='$'||path==='$.batch_id')sections.add(aiSequenceRules);
    if(/already applied/.test(expected))sections.add('This proposal was already saved. Do not issue a new ID to replay it.');
    const keys=(match?fieldPath:path.slice(2)).match(/[^.[\]]+/g)??[];
    const value=path==='$'?undefined:keys.reduce((value,key)=>
      value!=null&&Object.hasOwn(value,key)?value[key]:undefined,match?operation:payload);
    const shown=details.received??(value!==undefined?JSON.stringify(value):
      details.value!==undefined?JSON.stringify(details.value)+' (saved value)':path==='$'?'unavailable':'<omitted>');
    const id=operation?.record_id??details.recordId;
    const label=operation?.data?.description??details.label??operation?.changes?.description;
    const affected=[entity,id!=null?'ID '+JSON.stringify(id):null,label?'name '+JSON.stringify(label):null,
      operation?.local_ref?'alias '+JSON.stringify(operation.local_ref):null].filter(Boolean).join(' · ');
    const prefix=(index!==null?'Operation '+(index+1)+' · ':'')+(affected?affected+' · ':'');
    return prefix+path+' · Rejected '+shown+' · '+expected+(details.firstPath?' · First target: '+details.firstPath:'');
  });
  return {errors,repair:[
    'Repair the Workie JSON I already shared. Correct the listed errors only and return a complete proposal for the next batch. '+
      'Keep every intended operation accounted for. Ask before resolving a conflict or changing the intended record or value.',
    'Validation errors:\n'+errors.map(line=>'- '+line).join('\n'),
    ...sections,
    definitions.size?'Relevant Workie field definitions:\n'+JSON.stringify(Object.fromEntries(definitions),null,2):null,
    'If you cannot safely correct the proposal with this context, ask for the exact missing IDs, revisions, or values. Never guess.',
  ].filter(Boolean).join('\n\n')};
}
