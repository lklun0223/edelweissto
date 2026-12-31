import {aiImportModules,aiImportRegistry,aiBatchRules,aiUpdateRules,aiSequenceRules,aiTimeRules,refundableRules,aiFxRules,aiRecordModule,aiPaymentRules,linkablePayment,costPaymentLink,fxAIFields} from './wtp.mjs';
import {recommendationRules} from './payment-recommendations.mjs';

const privateContextFields=new Set(['contact','address','location']);
export function importContext(rows,inventory=rows) {
  const excluded=new Set(inventory.filter(row=>!Object.hasOwn(aiImportRegistry,row.entity)).map(row=>row.id));
  const byId=new Map(inventory.map(row=>[row.id,row]));
  return rows.filter(row=>Object.hasOwn(aiImportRegistry,row.entity)).map(row=>{
    const {fields,references}=aiImportRegistry[row.entity];
    const linkedToTutoring=excluded.has(row.data.owner_id)||row.data.source_id||row.data.student_id||
      row.data.work_income_id||row.data.included_work_ids?.length;
    const data=Object.fromEntries(Object.entries(row.data).filter(([key,value])=>
      Object.hasOwn(fields,key)&&!privateContextFields.has(key)&&!(linkedToTutoring&&['note','file_name'].includes(key))&&
      !(references.includes(key)&&excluded.has(value))));
    if(['fx_plan','fx_projection'].includes(row.entity)){
      const plan=row.entity==='fx_plan', key=plan?'target_breakdown':'holdings';
      const legacy=(row.data.allocations??[]).map(item=>({...item,label:byId.get(item.account_id)?.data.description}));
      if(!Object.hasOwn(data,key)&&legacy.length)
        data[key]=legacy.filter(item=>item.label&&item[plan?'target_eur':'balance_eur']!=null)
          .map(item=>({label:item.label,amount:item[plan?'target_eur':'balance_eur']}));
      if(!Object.hasOwn(data,key)){
        const previousPlan=plan?row:inventory.find(item=>item.entity==='fx_plan');
        const slots=[['cash','EUR Cash'],['bank','EUR Bank']];
        const amounts=slots.flatMap(([slot,label])=>{
          const amount=row.data[slot+(plan?'_target':'_eur')];
          return amount==null?[]:[{label:byId.get(previousPlan?.data[slot+'_account_id'])?.data.description??label,amount}];
        });
        if(amounts.length)data[key]=amounts;
      }
    }
    if(row.entity==='fx_projection'&&Array.isArray(data.actions)){for(const key of ['card_debts','planned_eur','holdings','spending','reserve_hkd','opening_eur','fx_cost_hkd','exchange_allocations','funding_in','funding_out','cash_eur','bank_eur','allocations'])delete data[key];}
    if(row.entity==='balance'&&data.scope==='FX_HOLDINGS')delete data.account_id;
    if(linkedToTutoring)data.description='Record with private Work context';
    return {entity:row.entity,record_id:row.id,expected_revision:row.revision,data};
  });
}


export const planningModules={budget:'Budget',trips:'Trips and itinerary',finance:'Finance',fx:'FX Management'};
const links=row=>aiImportRegistry[row.entity].references.flatMap(key=>key==='allocations'?(row.data[key]??[]).map(item=>item.account_id):row.data[key]??[]);
const costTypes=new Set(['budget_item','trip_budget_item']);
const actuals=new Set(['expense','bill_payment','cash_event','savings_deposit','account_transfer','balance']);

export function conversationContext(records,{selected,modules,related=false,inventory='partial',excluded=new Set()}) {
  const eligible=records.filter(row=>Object.hasOwn(aiImportRegistry,row.entity));
  const byId=new Map(records.map(row=>[row.id,row]));
  const moduleOf=row=>aiRecordModule(row,byId,modules);
  const sharingCosts=modules.has('budget')||modules.has('trips');
  const scoped=eligible.filter(row=>!excluded.has(row.id)&&(modules.has(moduleOf(row))||
    sharingCosts&&selected.has(row.id)&&linkablePayment(row)));
  const explicit=scoped.filter(row=>selected.has(row.id));
  const dependencies=new Set();
  const selectedCosts=new Set(explicit.filter(row=>costTypes.has(row.entity)).map(row=>row.id));
  for(const row of scoped)if(selectedCosts.has(costPaymentLink(row,byId)))dependencies.add(row.id);
  if(related){
    const trips=new Set(explicit.filter(row=>row.entity==='trip').map(row=>row.id));
    const children=scoped.filter(row=>trips.has(row.data.trip_id)&&
      ['trip_budget_item','budget_item','itinerary_stage','expense'].includes(row.entity));
    const roots=[...explicit,...children];
    const costs=new Set(roots.filter(row=>costTypes.has(row.entity)).map(row=>row.id));
    for(const row of roots)if(row.data.budget_item_id)costs.add(row.data.budget_item_id);
    const payments=scoped.filter(row=>(actuals.has(row.entity)&&costs.has(row.data.budget_item_id))||
      (row.entity==='cash_event'&&row.data.kind==='SECURITY_PAYMENT'&&costs.has(row.data.related_id)));
    const paymentIds=new Set(payments.map(row=>row.id));
    const refunds=scoped.filter(row=>row.entity==='cash_event'&&row.data.kind==='REFUND'&&paymentIds.has(row.data.related_id));
    for(const row of [...roots,...payments,...refunds]) {
      dependencies.add(row.id);
      for(const id of links(row))dependencies.add(id);
    }
  }
  const explicitIds=new Set(explicit.map(row=>row.id));
  const references=scoped.filter(row=>!explicitIds.has(row.id)&&(dependencies.has(row.id)||inventory==='details'));
  // Keep the exact account pointers needed for FX snapshots, never the account records.
  const scopedIds=new Set(scoped.map(row=>row.id));
  function contextRows(rows){
    return importContext(rows,records).map(row=>{
      for(const key of aiImportRegistry[row.entity].references){
        const id=row.data[key];
        if(key==='allocations'&&Array.isArray(id)){
          row.data[key]=id.filter(item=>scopedIds.has(item.account_id));
          continue;
        }
        if(id&&!scopedIds.has(id))delete row.data[key];
      }
      return row;
    });
  }
  const detailed=contextRows([...explicit,...references]);
  const detailedIds=new Set(detailed.map(row=>row.record_id));
  const identities=contextRows(scoped.filter(row=>!detailedIds.has(row.id)&&inventory==='identities'))
    .map(({entity,record_id,expected_revision,data})=>({
      entity,record_id,expected_revision,name:data.description,
      ...Object.fromEntries(['trip_id','budget_item_id','sequence','category','date','period','as_of','currency','account_id'].filter(key=>data[key]!=null).map(key=>[key,data[key]])),
    }));
  const identityIds=new Set(identities.map(row=>row.record_id));
  const coverage=[...modules].map(module=>{
    const all=scoped.filter(row=>moduleOf(row)===module);
    const details=all.filter(row=>detailedIds.has(row.id)).length;
    const identityCount=details+all.filter(row=>identityIds.has(row.id)).length;
    return {module,eligible:all.length,details,identities:identityCount,
      coverage:details===all.length?'complete eligible detailed context':identityCount===all.length?
        'complete eligible identity inventory':'selected or partial context'};
  });
  return {selected:detailed.filter(row=>explicitIds.has(row.record_id)),
    references:detailed.filter(row=>!explicitIds.has(row.record_id)),identities,coverage};
}

// Explicit allocation audit: financial source records are references, never writable targets.
export function fxAuditContext(records,context,model,budget,complete){
  const obligations=model.obligations??[];
  const ids=new Set(obligations.flatMap(row=>[row.id,...(row.paymentIds??[]),...(row.refundIds??[])]));
  const costs=records.filter(row=>ids.has(row.id));
  for(const row of costs)if(row.data.trip_id)ids.add(row.data.trip_id);
  const allowed=new Set(['description','category','currency','amount','planned_amount','budget_amount','current_amount','original_amount','date','period','trip_id','budget_item_id','related_id','kind','status','payment_method','payment_instrument','settlement_hkd','completed_on','refundability','refundable','refundable_amount','recommended_payment_methods','state','obligation_status','frequency','start_date','end_date','due_date','share','participants','scenario','priority']);
  const refs=importContext(records.filter(row=>ids.has(row.id)),records).map(row=>({...row,data:Object.fromEntries(Object.entries(row.data).filter(([key])=>allowed.has(key)))}));
  const seen=new Set([...context.selected,...context.references,...context.identities].map(row=>row.record_id));
  const audit=complete?{
    unit:'HKD cents (divide by 100)',gross:budget.gross,recorded_paid:budget.paid,allocated_unpaid:budget.allocated-budget.paid,
    allocation_reconciled:budget.reconciled??false,card_debt_at_end:budget.cardDebt??null,card_debt_unverified:budget.cardDebtUnverified??false,earmarked_reserve:budget.reserveAllocated??0,reserve_shortfall:budget.reserveShortfall??null,
    unallocated:budget.gap,unlinked_planned:budget.unlinkedForecast,unknown_amounts:budget.unknown,
    items:obligations.map(row=>({record_id:row.id,planned:row.planned,paid:row.paid,outstanding:row.cents,deposit:row.deposit,
      linked_payment_ids:row.paymentIds,linked_refund_ids:row.refundIds})),
    differences:budget.differences.map(({record_id,assigned,difference})=>({record_id,assigned,difference})),excluded_trip_ids:model.scenarioExcludedTrips??[],excluded_cost_ids:model.scenarioExcludedCosts??[],excluded_forecast:budget.excludedForecast??[],
  }:{status:'Partial FX selection. Do not claim a complete reconciliation. Request whole FX module.'};
  return {...context,references:[...context.references,...refs.filter(row=>!seen.has(row.record_id))],fxAudit:audit};
}

export function conversationEntities(modules,intent,selected) {
  const scoped=[...new Set([...modules].flatMap(module=>aiImportModules[module]??[]))];
  if(intent!=='update')return scoped;
  return [...new Set(selected.map(row=>row.entity).filter(entity=>scoped.includes(entity)))];
}

function ruleText(rule) {
  const value=rule.enum?.map(item=>JSON.stringify(item)).join('|')??rule.type;
  const range=rule.minimum!=null||rule.maximum!=null?' ['+(rule.minimum??'unbounded')+', '+(rule.maximum??'unbounded')+']':'';
  return value+range+(rule.integer?' integer':'')+(rule.maxLength?' max '+rule.maxLength+' chars':'')+
    (rule.allowEmpty?' (empty allowed)':'')+(rule.nullable?' or null':'');
}
const typeRules={
  currency:'currency: uppercase ISO 4217 code supported by Workie (Intl.supportedValuesOf("currency")); preserve original currency.',
  money:'money: finite non-negative JSON number, ≤2 decimals and safe integer cents.',
  date:'date: valid YYYY-MM-DD. Actual cash movements and completion cannot be future-dated, except a dated current Hong Kong week aggregate using its Sunday.',
  month:'month: YYYY-MM.',
  timezone:'timezone: valid IANA time zone.',
  instant:'instant: verified UTC YYYY-MM-DDTHH:mm:ssZ (optional three-digit milliseconds).',
  coordinates:'coordinates: 2–500 verified [longitude,latitude] pairs; longitude −180…180, latitude −90…90.',
  shares:'shares: up to 50 {name,share,self} entries with distinct nonempty names. Nonempty lists total 1 and identify exactly one self:true.',
  references:'references: up to 100 distinct existing IDs or batch aliases as allowed for that field.',
  'fx-actions':'Ordered monthly movements; see the FX instructions below. Each purchase names the cost, not the repayment.',
  'fx-label-amounts':'[{label,amount,currency?}]. opening_holdings uses distinct instrument/currency; omitted currency is legacy EUR. target_breakdown is EUR; opening_card_debts is HKD (omit currency for both). Never mix currency units.',
  'fx-method-spending':'Monthly method entries: [{label,amount,currency,items?:[{description,amount,budget_record_id?,eur_equivalent?,hkd_equivalent?}]}]. Use one entry per method and currency; reuse the exact same label as holdings when applicable. Sum items in method currency to amount; use exact existing cost IDs when known; omit unknown items/equivalents. Missing is not zero.',
  'fx-spending':'Labelled flows or spending: [{label,amount,currency}], using short labels and the appropriate currency; funding_in/out use EUR or HKD.',
  'fx-allocations':'fx-allocations: up to 100 {account_id,target_eur,opening_eur} entries with distinct EUR account IDs or batch aliases. Amounts use EUR.',
  'fx-projection-allocations':'fx-projection-allocations: up to 100 {account_id,balance_eur} entries with distinct EUR account IDs or batch aliases. Amounts are projected month-end EUR balances.',
};

export function conversationInstructions({modules,intent,mode,context,batchId=crypto.randomUUID()}) {
  const entities=conversationEntities(modules,intent,context.selected);
  const targets=context.selected.filter(row=>entities.includes(row.entity));
  const references=[...context.references,...context.selected.filter(row=>!entities.includes(row.entity))];
  const fxOnly=modules.size===1&&modules.has('fx');
  const fieldsFor=entity=>modules.has('fx')&&entity==='fx_projection'||fxOnly?fxAIFields(entity):aiImportRegistry[entity].fields;
  const types=new Set(entities.flatMap(entity=>Object.values(fieldsFor(entity)).map(rule=>rule.type)));
  const relationshipFields=new Set(entities.flatMap(entity=>aiImportRegistry[entity].references.filter(key=>Object.hasOwn(fieldsFor(entity),key))));
  const relationshipTargets={
    trip_id:'trip',budget_item_id:'budget_item or trip_budget_item',
    rule_id:'fixed_bill_rule',account_id:'account',from_account_id:'account',to_account_id:'account',
    cash_account_id:'EUR cash account',bank_account_id:'EUR bank account',fee_expense_id:'existing matching HKD Special Expense',
    balance_id:'balance',included_in_general_id:'same-week General expense with matching currency, account and fixed-bill type',
  };
  const linkRules=Object.entries(relationshipTargets).filter(([key])=>relationshipFields.has(key))
    .map(([key,target])=>key+' → '+target);
  const money=types.has('money');
  const full=mode==='new';
  const json=value=>JSON.stringify(value,null,full?2:0);
  const sections=[
    'Workie batch headers (add confirmed operations before exporting)\n'+json({protocol:'workie-transfer',version:1,batch_id:batchId}),
    'Planning scope: '+[...modules].map(module=>planningModules[module]).join(', ')+'.',
    context.scenarioExcludedTrips?.length?'The user excluded these trip IDs from active funding; retain their original plans and actual payments: '+json(context.scenarioExcludedTrips):null,
    context.fxAudit?'FUNDING PLAN (ALLOCATION AUDIT): '+(fxOnly?'Budget and Trips financial sources are read-only; only FX is writable.':'Only explicitly selected Budget/Trips records are writable; FX remains a separate plan.')+
      ' Financial summary uses HKD cents. This is the current saved-source snapshot, not permission to replace totals. Correct known upstream errors before finalising FX. '+json(context.fxAudit):null,
    'Only propose changes within this scope. Ignore earlier exports and selections. The Workie state below is current for this export. Ask only for specific missing records, revisions, links or field definitions. Never invent them.',
    'After confirmation and the command “Export Workie Changes”, return exactly one JSON object without Markdown or commentary. Use this batch ID once.',
    'Allowed operations: '+(intent==='both'?'ADD and UPDATE':intent.toUpperCase())+'.',
    aiBatchRules,
    fxOnly?null:aiSequenceRules,
    intent!=='add'?aiUpdateRules:null,
    entities.includes('itinerary_stage')?aiTimeRules:null,
    intent!=='update'?'ADD format: {"op":"ADD","entity":"…","data":{…}}. Optional local_ref: unique lowercase alias matching [a-z][a-z0-9_-]{0,39}. Use "$ref:alias" only in relationship fields.':'',
    intent!=='add'?'UPDATE format: {"op":"UPDATE","entity":"…","record_id":"…","expected_revision":1,"changes":{…}}. Patch only fields the user confirms; keep omitted fields unchanged. Only explicitly selected records in scope may be updated. Use the exact ID and revision.':'',
    'Relationships use the supplied existing IDs and valid entity types. Reference context and identity inventory do not authorize edits. Check identities before adding duplicates; if coverage is partial, ask about possible matches.',
    linkRules.length?'Relationship targets: '+linkRules.join('; ')+'.':'',
    entities.includes('account_transfer')?'An internal transfer requires two different accounts.':'',
    entities.includes('cash_event')?'Use related_id only for the actual linked record: a grant receipt, loan movement, security deposit obligation, or original payment for a refund.':'',
    'Inventory coverage (eligible Workie records only): '+json(context.coverage),
    'Supported entity fields. ? = optional on ADD; otherwise required. UPDATE changes must be nonempty. Null only where listed. Stars mark relationship fields.\n'+entities.map(entity=>{
      const fields=fieldsFor(entity),{references}=aiImportRegistry[entity];
      return entity+': '+Object.entries(fields).map(([key,rule])=>
        key+(rule.optional?'?':'')+(references.includes(key)?'*':'')+' '+ruleText(rule)).join('; ');
    }).join('\n'),
    [...types].map(type=>typeRules[type]).filter(Boolean).join('\n'),
    money&&!(modules.size===1&&modules.has('fx'))?'Keep plans, estimates and actual payments separate. Do not convert original amounts, invent rates, or use a reference quote for settlement_hkd. The latter is only a verified HKD settlement. Preserve linked payments on edits unless the owner confirms otherwise.':'',
    entities.some(entity=>costTypes.has(entity))?refundableRules+' '+recommendationRules:null,
    entities.some(entity=>costTypes.has(entity))?'Preserve the existing display order. New items append to their category.':'',
    entities.some(entity=>['expense','cash_event'].includes(entity))?aiPaymentRules:'',
    entities.some(entity=>costTypes.has(entity))?'Assign the financial category by type (insurance and general administration: OTHERS). Avoid counting both a lump sum and its breakdown. A Trip cost links by trip_id.':'',
    entities.includes('itinerary_stage')?'Each stage links to its Trip and has a unique active sequence. Link budget_item_id only to a cost of the same Trip. Use both endpoints for transport and one known location for a Stay. Use verified exact place names and countries, paired coordinates and sourced route geometry; omit unverified coordinates and geometry. Exact times need a location and IANA zone. Keep approximate duration separate and use local dates when exact times are unknown. Preserve planning and verified booking status independently. A stage does not create a payment.':'',
    entities.some(entity=>actuals.has(entity)&&entity!=='balance')?'Use actual dates for linked payments; never fabricate receipts. New linked payments default to BUDGET_ONLY. A refund inherits its original payment’s weekly treatment. Use TRACKED for a payment affecting weekly funds, and preserve existing weekly treatment unless instructed.':'',
    modules.has('fx')&&entities.some(entity=>aiImportModules.fx.includes(entity))?aiFxRules:'',
    fxOnly&&intent!=='update'?'Illustration only (do not import sample numbers): '+json([
      {op:'ADD',entity:'fx_projection',data:{description:'January plan',period:'2027-01',opening_as_of:'2027-01-01',
        opening_holdings:[{label:'Cash',currency:'EUR',amount:100},{label:'Citi GW',currency:'EUR',amount:200},{label:'Citi GW',currency:'GBP',amount:0}],opening_hkd:2000,opening_card_debts:[],
        actions:[{kind:'EXCHANGE',method:'Cash',description:'Cash exchange',currency:'EUR',amount:50,hkd_cost:420},
          {kind:'EXCHANGE',method:'Citi GW',description:'GBP exchange',currency:'GBP',amount:30,hkd_cost:300},
          {kind:'PAY',method:'Cash',description:'Meal',currency:'EUR',amount:10,budget_record_id:'<existing cost ID>'},
          {kind:'CREDIT',method:'WeWa',description:'Travel',currency:'HKD',amount:100,budget_record_id:'<existing cost ID>'},
          {kind:'REPAY',method:'WeWa',description:'Card settlement',currency:'HKD',amount:100}]}},
    ]):'', 

    entities.includes('fx_quote')?'Use positive HKD per unit, actual observation date and reliable source. Check existing quotes before adding; conflicting quotes require review.':'',
    money&&modules.has('finance')&&!entities.includes('fx_quote')?'If an exchange-rate record is required, ask for the relevant Finance schema or have the rate added in Workie.':'',
    full?'Discuss options before proposing changes. Distinguish approvals, tentative plans, verified bookings and settlements. Use unknown for unsupplied information rather than zero. Where supported, label estimates as ESTIMATE.':'',
    full&&entities.includes('itinerary_stage')?'For a journey, check relevant connected Gmail booking confirmations or amendments if available. Confirm dates, locations and timing from the latest source. Workie plots known coordinates and resolves missing place coordinates when identifiable.':'',
    'Explicitly selected records'+(intent==='add'?' (linking context only)':'')+'\n'+json(targets),
    references.length?'Included reference context (read only)\n'+json(references):'',
    context.identities.length?'Identity-only inventory (read only)\n'+json(context.identities):'',
  ];
  return sections.filter(Boolean).join('\n\n');
}
