// Protocol primitives. Product adapters must resolve identity/revision and revalidate
// this preview under the same transaction used to write records and batch history.
import {calendarDay,weekOf} from './lesson-time.mjs';
import {CATEGORIES} from './coverage.mjs';
import {recommendationError,recommendationRules} from './payment-recommendations.mjs';
import {paymentCurrencyKey,reservedPoolLabel} from './fx-method-labels.mjs';
import {actionError,fxDerivedKeys,foreignCurrency} from './fx-plan-engine.mjs';
const protocol = 'workie-transfer';
const version = 1;
const maxBytes = 128 * 1024;
const maxOperations = 100;
export const aiImportLimits=Object.freeze({operations:250,bytes:512*1024});
export const aiBatchRules=
  'Return one JSON object with protocol "'+protocol+'", version '+version+', a valid UUID batch_id supplied by Workie, and '+
  'operations containing 1–'+aiImportLimits.operations+' confirmed ADD or UPDATE proposals. The entire UTF-8 JSON must be at most '+aiImportLimits.bytes+' bytes. '+
  'If there are no confirmed changes, say so in chat; do not emit an empty batch.';
export const refundableRules='Use kind SECURITY_DEPOSIT for explicitly refundable funds in any category. Omit refundable_amount or use null for full refundability. For a partial deposit, set refundable_amount in the same currency and per occurrence as amount, before any personal share. It must be between zero and amount. Set it to null when changing the kind to COST or RESERVE. Cancellation rights alone do not make an ordinary expense refundable. Record only actual payments as SECURITY_PAYMENT and received refunds as REFUND linked to the original payment.';
export const aiUpdateRules=
  'Send at most one UPDATE per existing record ID in a batch. Copy the exact record_id, entity and positive integer expected_revision '+
  'from the latest Workie context. A title, example ID or $ref alias is not an UPDATE target. Combine compatible changes in one nonempty changes object. '+
  'Ask the user to resolve contradictory changes. Omit unchanged fields.';
export const aiSequenceRules=
  'For oversized proposals, review and confirm one batch at a time. Keep operations that depend on batch-local aliases together. '+
  'For each later batch, obtain a fresh batch ID and re-copy Workie record IDs and revisions after the previous batch is saved. '+
  'Use saved record IDs for cross-batch links. Do not silently discard or re-submit operations that have already been applied.';
export const utcInstantFormat='YYYY-MM-DDTHH:mm:ssZ or YYYY-MM-DDTHH:mm:ss.sssZ';
export const aiTimeRules=
  'Use '+utcInstantFormat+' for departure_at and arrival_at, with valid UTC calendar dates and seconds. '+
  'Each exact time needs its matching location and IANA time zone (for example Asia/Hong_Kong). Local date fields use YYYY-MM-DD. '+
  'With only a known date, use departure_date or arrival_date and omit the unknown instant. Optional unknown times and dates can be omitted on ADD. '+
  'On UPDATE omission preserves the saved value; use null only to explicitly clear a nullable field.';
export function isUtcInstant(value) {
  return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(value)&&
    Number.isFinite(Date.parse(value))&&new Date(value).toISOString().replace('.000Z','Z')===value.replace('.000Z','Z');
}
const enumerated = (values) => ({type:'string',enum:values});
const text = {type:'string',maxLength:240};
const amount = {type:'money'};
const currency = {type:'currency'};
const date = {type:'date'};
const optionalDate = {type:'date',nullable:true,optional:true};
const optionalAmount={...amount,nullable:true,optional:true};
const reference = {type:'string',maxLength:180,nullable:true,optional:true};
const note = {type:'string',maxLength:2000,optional:true,allowEmpty:true};
const cashScope = {balance_id:reference,after_balance:{type:'boolean',optional:true},voided:{type:'boolean',optional:true},account_id:reference};
const payment = {description:text,amount,currency,date,...cashScope};
export const paymentMethod={...enumerated(['CASH','CARD','DEBIT_CARD','CREDIT_CARD','BANK_TRANSFER','E_WALLET','OTHER']),optional:true,nullable:true};
const settlementHkd={...amount,optional:true,nullable:true};
const weeklyBalanceEffect={...enumerated(['BUDGET_ONLY','TRACKED']),optional:true,nullable:true};
const paymentInstrument={type:'payment-instrument',optional:true,nullable:true};
const budgetCategory=enumerated(CATEGORIES.map(({id})=>id));
const weeklyEntry = {entry_week:optionalDate,entry_created_at:{type:'string',maxLength:24,optional:true,nullable:true}};
const displayOrder={type:'number',integer:true,minimum:1,maximum:1000000,optional:true,nullable:true};
const budgetFields={
  display_order:displayOrder,
  recommended_payment_methods:{type:'payment-recommendations',optional:true},
  description:{type:'string',maxLength:240},amount,currency,
  category:budgetCategory,
  due_date:optionalDate,priority:enumerated(['HIGH','MEDIUM','LOW']),
  subcategory:{...text,optional:true},trip_id:reference,completed_on:optionalDate,
  obligation_status:{...enumerated(['WAIVED','CANCELLED']),optional:true,nullable:true},
  frequency:{...enumerated(['ONCE','MONTHLY','DAILY']),optional:true},
  start_date:optionalDate,end_date:optionalDate,share:{type:'number',minimum:0,maximum:1,optional:true},
  participants:{type:'shares',optional:true},source:{...note},source_date:optionalDate,
  confidence:{...enumerated(['QUOTED','ESTIMATE','CONFIRMED']),optional:true},
  kind:{...enumerated(['COST','SECURITY_DEPOSIT','RESERVE']),optional:true},
  refundable_amount:{...amount,nullable:true,optional:true},scenario:{...text,optional:true},note,
};
export const schema = {
  budget_item:{...budgetFields,due_date:{type:'date',nullable:true}},
  expense:{
    description:{type:'string',maxLength:240}, amount:{type:'money'}, currency:{type:'currency'},
    date:{type:'date'}, type:enumerated(['GENERAL','SPECIAL']), fixed:{type:'boolean',optional:true},
    payee:{...text,optional:true,nullable:true},payment_method:paymentMethod,payment_instrument:paymentInstrument,
    category:{...budgetCategory,optional:true,nullable:true},
    bill:{...enumerated(['rent','water','electricity','internet','phone','other']),nullable:true,optional:true},
    budget_item_id:reference,trip_id:reference,rule_id:reference,note,
    included_in_general_id:reference,settlement_hkd:settlementHkd,weekly_balance_effect:weeklyBalanceEffect,
    ...cashScope,...weeklyEntry,
  },
  savings_deposit:{...payment,direction:{...enumerated(['IN','OUT']),optional:true},account_id:reference,note},
  income_entry:{description:text,amount,currency,date,period:{type:'month',optional:true},source_id:reference,note},
  grant:{description:text,amount:{...amount,nullable:true},currency,
    status:enumerated(['可申請','已申請等待批核','已批核等待發放','已發放']),
    expected_date:optionalDate,due_date:optionalDate,source:{...note},source_date:optionalDate,note},
  loan:{description:text,amount,currency,due_date:optionalDate,
    repayment_amount:{...amount,optional:true},repayment_frequency:{...enumerated(['MONTHLY','WEEKLY','ONCE']),optional:true},note},
  cash_event:{...payment,payment_method:paymentMethod,payment_instrument:paymentInstrument,kind:enumerated(['INCOME','REFUND','LOAN_DRAW','LOAN_REPAYMENT','INTEREST','SECURITY_PAYMENT']),
    settlement_hkd:settlementHkd,weekly_balance_effect:weeklyBalanceEffect,
    ...weeklyEntry,
    related_id:reference,student_id:reference,work_income_id:reference,receipt_week:optionalDate,
    included_work_ids:{type:'references',optional:true},
    lesson_date:optionalDate,start_time:{type:'time',optional:true,nullable:true},end_time:{type:'time',optional:true,nullable:true},
    duration:{type:'number',minimum:0.00001,maximum:24,optional:true,nullable:true},note},
  trip:{description:text,display_order:displayOrder,destination:note,currency:{...currency,optional:true},start_date:optionalDate,end_date:optionalDate,
    status:{...enumerated(['PLANNED','CONFIRMED','CANCELLED']),optional:true},scenario:{...text,optional:true},note},
  trip_budget_item:{...budgetFields,trip_id:{type:'string',maxLength:180}},
  itinerary_stage:{description:text,trip_id:{type:'string',maxLength:180},
    sequence:{type:'number',integer:true,minimum:0,maximum:1000},
    mode:enumerated(['stay','flight','train','bus','walk','car','ferry','unknown']),
    departure_location:{...text,nullable:true,optional:true},arrival_location:{...text,nullable:true,optional:true},
    departure_country:{...text,nullable:true,optional:true},arrival_country:{...text,nullable:true,optional:true},
    departure_date:optionalDate,arrival_date:optionalDate,
    departure_zone:{type:'timezone',nullable:true,optional:true},arrival_zone:{type:'timezone',nullable:true,optional:true},
    departure_at:{type:'instant',nullable:true,optional:true},arrival_at:{type:'instant',nullable:true,optional:true},
    duration_minutes:{type:'number',integer:true,minimum:0,maximum:525600,nullable:true,optional:true},
    timing:{...enumerated(['UNKNOWN','ESTIMATE','CONFIRMED']),optional:true},
    planning_status:{...enumerated(['PROPOSED','APPROVED']),optional:true},
    booking_status:{...enumerated(['UNVERIFIED','PLANNED','CONFIRMED','CANCELLED','COMPLETED']),optional:true},
    departure_lat:{type:'number',minimum:-90,maximum:90,nullable:true,optional:true},
    departure_lon:{type:'number',minimum:-180,maximum:180,nullable:true,optional:true},
    arrival_lat:{type:'number',minimum:-90,maximum:90,nullable:true,optional:true},
    arrival_lon:{type:'number',minimum:-180,maximum:180,nullable:true,optional:true},
    route_geometry:{type:'coordinates',nullable:true,optional:true},operator:{...text,nullable:true,optional:true},service_number:{...text,nullable:true,optional:true},
    accommodation:note,transfer:note,source:note,source_date:optionalDate,budget_item_id:reference,note},

  fixed_bill_rule:{description:text,amount,currency,due_date:date,
    frequency:enumerated(['MONTHLY','WEEKLY','ONCE']),bill:enumerated(['rent','water','electricity','internet','phone','other']),
    end_date:optionalDate,active:{type:'boolean',optional:true},note},
  bill_payment:{...payment,payment_method:paymentMethod,rule_id:{type:'string',maxLength:180},period_date:date,note},
  task:{description:text,due_date:optionalDate,done:{type:'boolean'},trip_id:reference,budget_item_id:reference,
    group:{...enumerated(['VISA','UNIVERSITY','COURSES','HOUSING','GRANT','INSURANCE','ARRIVAL','RETURN','PACKING','OTHER']),optional:true},
    source:{...note},source_date:optionalDate,note},
  student:{description:text,rate:amount,currency,grade:{...note},subject:{...note},
    contact:{...note},address:{...note},location:{...note},note},
  lesson:{description:text,student_id:{type:'string',maxLength:180},date:date,
    start_time:{type:'time',optional:true,nullable:true},end_time:{type:'time',optional:true,nullable:true},
    duration:{type:'number',minimum:0.00001,maximum:24,optional:true,nullable:true},
    status:enumerated(['PLANNED','CONFIRMED','CANCELLED']),income:{...amount,nullable:true,optional:true},currency,
    time_zone:{type:'timezone',optional:true},start_at:{type:'instant',nullable:true,optional:true},series_id:reference,note},
  lesson_series:{description:text,student_id:{type:'string',maxLength:180},weekday:{type:'number',integer:true,minimum:0,maximum:6},
    start_time:{type:'time'},duration:{type:'number',minimum:0.25,maximum:24},currency,
    effective_from:date,end_date:optionalDate,active:{type:'boolean'},time_zone:{type:'timezone',optional:true},
    rate_override:{...amount,optional:true,nullable:true},note},
  account:{description:text,kind:enumerated(['CASH','BANK','EWALLET','CREDIT_CARD']),currency,note},
  account_transfer:{description:text,amount,currency,date,
    from_account_id:{type:'string',maxLength:180},to_account_id:{type:'string',maxLength:180},note},
  fx_plan:{description:text,start_date:optionalDate,target_eur:optionalAmount,payment_methods:{type:'payment-recommendations',optional:true},target_breakdown:{type:'fx-label-amounts',optional:true},cash_account_id:reference,bank_account_id:reference,from_account_id:reference,
    allocations:{type:'fx-allocations',optional:true},cash_target:optionalAmount,bank_target:optionalAmount,reserved_hkd:optionalAmount,
    cash_opening:optionalAmount,bank_opening:optionalAmount,remaining_eur:optionalAmount,used_eur:optionalAmount,used_eur_as_of:optionalDate},
  fx_projection:{description:text,period:{type:'month'},opening_holdings:{type:'fx-label-amounts',optional:true},opening_card_debts:{type:'fx-label-amounts',optional:true},card_debts:{type:'fx-label-amounts',optional:true},actions:{type:'fx-actions',optional:true},planned_eur:optionalAmount,holdings:{type:'fx-label-amounts',optional:true},spending:{type:'fx-method-spending',optional:true},allocations:{type:'fx-projection-allocations',optional:true},cash_eur:optionalAmount,
    bank_eur:optionalAmount,reserve_hkd:optionalAmount,reference_cost_hkd:optionalAmount,opening_as_of:optionalDate,
    opening_eur:optionalAmount,opening_hkd:optionalAmount,fx_cost_hkd:optionalAmount,exchange_allocations:{type:'fx-spending',optional:true},
    funding_in:{type:'fx-spending',optional:true},funding_out:{type:'fx-spending',optional:true},note},
  fx_exchange:{description:text,date:optionalDate,period:{type:'month',optional:true,nullable:true},observed_on:optionalDate,rate:{type:'number',minimum:0.00000001,maximum:1e9,optional:true,nullable:true},hkd_paid:optionalAmount,eur_received:optionalAmount,
    from_account_id:reference,to_account_id:reference,fee_hkd:optionalAmount,fee_expense_id:reference,
    provider:{...text,optional:true,nullable:true},note},
  fx_total:{description:text,amount,superseded:{type:'boolean',optional:true},as_of:date,start_date:optionalDate,account_id:reference,note},
  fx_quote:{description:text,currency,rate:{type:'number',minimum:0.00000001,maximum:1e9},date,source:text,
    retrieved:{type:'boolean',optional:true}},
  balance:{description:text,amount,currency,as_of:date,scope:{...enumerated(['EXCHANGE','ACCOUNT','FX_HOLDINGS']),optional:true},account_id:reference},
  document:{description:text,file_name:text,media_type:text,owner_id:reference,note},
  course:{description:text,credits:{type:'number',minimum:0,maximum:120},
    home_approval:enumerated(['PENDING','APPROVED','REJECTED']),host_approval:enumerated(['PENDING','APPROVED','REJECTED']),
    due_date:optionalDate,source:{...note},note},
  housing_option:{display_order:displayOrder,description:text,amount:{...amount,nullable:true},currency,
    security_deposit:{...amount,nullable:true},start_date:optionalDate,end_date:optionalDate,
    status:enumerated(['SHORTLISTED','APPLIED','RESERVED','CONFIRMED','CANCELLED']),
    source:{...note},source_date:optionalDate,address:{...note},note},
};
export const importModules=Object.freeze({
  budget:['budget_item'],trips:['trip','trip_budget_item','itinerary_stage'],
  finance:['income_entry','expense','cash_event','grant','loan','savings_deposit','balance','account','account_transfer','fixed_bill_rule','bill_payment','fx_quote','fx_plan','fx_projection','fx_exchange','fx_total'],
  schedule:['student','lesson','lesson_series'],preparation:['task','course','housing_option','document'],
});
const relationships=new Set(['trip_id','student_id','budget_item_id','rule_id','account_id','from_account_id','to_account_id',
  'cash_account_id','bank_account_id','allocations','fee_expense_id','balance_id','series_id','owner_id','source_id','related_id','work_income_id','included_in_general_id','included_work_ids']);
export const importRegistry=Object.freeze(Object.fromEntries(Object.entries(importModules).flatMap(([module,entities])=>
  entities.map(entity=>[entity,Object.freeze({module,fields:schema[entity],
    references:Object.keys(schema[entity]).filter(field=>relationships.has(field))})]))));
// Ordinary transfers, backup and sync retain the full record registry.
const fxEntities=['fx_plan','fx_projection','fx_exchange','fx_total'];
export const aiImportModules=Object.freeze({
  budget:[...importModules.budget,'expense','cash_event'],trips:[...importModules.trips,'budget_item','expense','cash_event'],
  finance:importModules.finance.filter(entity=>!fxEntities.includes(entity)),
  fx:[...fxEntities,'balance'],
});
export function fxAccountIds(records){
  return new Set(records.flatMap(({id,entity,data})=>entity==='fx_plan'?
    [data.cash_account_id,data.bank_account_id,data.from_account_id,...(data.allocations??[]).map(item=>item.account_id)]:
    entity==='fx_exchange'?[data.from_account_id,data.to_account_id]:
    entity==='account'&&data.currency==='EUR'?[id]:[]).filter(Boolean));
}
export function costPaymentLink(row,records){
  if(row?.entity==='expense')return row.data.budget_item_id??null;
  if(row?.entity!=='cash_event')return null;
  if(row.data.kind==='SECURITY_PAYMENT')return row.data.related_id??null;
  if(row.data.kind!=='REFUND')return null;
  const original=records?.get(row.data.related_id);
  return original?.data.kind==='REFUND'?null:costPaymentLink(original,records);
}
export function linkablePayment(row){
  const d=row?.data;
  return row?.entity==='expense'&&d.type==='SPECIAL'&&d.amount>0&&!d.budget_item_id&&!d.rule_id&&
    !d.entry_week&&!d.included_in_general_id&&!d.voided&&!row.representedBy;
}
export function aiRecordModule(row,records,modules){
  if(fxEntities.includes(row.entity)||row.entity==='balance'&&row.data.scope==='FX_HOLDINGS')return 'fx';
  const cost=records?.get(costPaymentLink(row,records))??row;
  if(cost.entity==='trip_budget_item')return 'trips';
  if(cost.entity==='budget_item')return cost.data.trip_id&&modules?.has('trips')&&!modules.has('budget')?'trips':'budget';
  if(row.entity==='expense'&&row.data.trip_id)return 'trips';
  return aiImportRegistry[row.entity]?.module;
}
export function aiModuleLookup(records,modules){
  const byId=new Map(records.map(row=>[row.id,row]));
  return row=>aiRecordModule(row,byId,modules);
}
export const aiPaymentRules=[
  'If the user explicitly says a cost was paid, export the linked actual payment in this batch. Do not merely update completed_on or the recommended methods. If a matching payment already exists, link or update it instead of duplicating it. A completed date is planning only. For explicitly confirmed payments, ADD an expense with type SPECIAL and budget_item_id for the selected Budget or Trip cost. Record its actual amount, currency and date. Use UPDATE with exact ID and revision if already recorded. Link a selected existing payment by updating budget_item_id; keep its existing amounts and date unless explicitly corrected.',
  'For refundable deposits use cash_event kind SECURITY_PAYMENT with related_id pointing to the cost. For an actual refund use kind REFUND and related_id pointing to its original actual payment. Record separate, genuinely distinct instalments as separate transactions. Do not duplicate or void payments to mark a cost paid.',
  'Use payment_instrument for a confirmed short name such as Citi GW, Wise, WeWa or Cash. Use payment_method only for a known payment type. Recommendations are independent. Never guess a date, payment method, settled HKD, exchange rate, or balance.',
  'Paid status comes from linked actual payments. Use obligation_status WAIVED or CANCELLED only when the outstanding obligation is explicitly waived or cancelled. Do not use a completion date to clear a balance.',
].join(' ');
export const aiFxRules=[
  'PURPOSE: explain the complete exchange budget and implement the confirmed funding plan. Budget and active Trips are the authoritative cost totals, including earlier actual payments and refundable funding obligations already included there. FX is a flexible plan, not a bank-account ledger or a second budget.',
  'FIRST reconcile the source: full project budget = recorded payments + outstanding costs (plus/minus explicit source adjustments). Emergency reserves remain allocated funding, not a payment or a deduction. A missing actual payment, waived fee or incorrect trip inclusion must be corrected in Budget/Trips; do not hide the error in FX. With FX-only scope, stop and identify the exact source corrections; ask the user to enable Budget/Trips and recopy current instructions. With writable scope, propose the confirmed corrections for review before claiming a reconciled plan. Treat refundable deposits/refunds separately; never count the same deposit twice.',
  'Use short exact labels, not invented accounts. Use only user-agreed instrument names (fx_plan.payment_methods). Unless supplied, preserve known agreed labels, e.g. Cash, Citi GW, WeWa. Add a short label to payment_methods only when explicitly approved; no new category for a vendor, cost, trip, currency, refund or repayment. Use method Citi GW with currency EUR or GBP, not Citi GW GBP as a new method. Retain historical actual payment methods; never replace them with future recommendations.',
  'Record each actual exchange separately when confirmed: fx_exchange with eur_received, actual rate and/or actual hkd_paid if known, date or period only if confirmed. Never merge two exchanges. fx_total is legacy cumulative EUR only; Workie calculates the weighted average. Confirmed EUR holdings use balance scope FX_HOLDINGS, currency EUR, as_of. Never infer past spending from exchanged minus held. Non-EUR planned holdings are entered in monthly opening_holdings/actions, not disguised as EUR or HKD balances.',
  'For the FIRST planned month enter opening_as_of, opening_holdings [{label,currency,amount}] (currency omitted only for legacy EUR), opening_hkd (shared planned HKD pool, not assumed bank balance), and opening_card_debts [{label,amount}] in HKD; [] means explicitly no outstanding debt. If unknown, request confirmation rather than assert zero. Later months carry forward by instrument AND currency; do not repeat opening values unless explicitly rebasing to a dated snapshot.',
  'Enter ordered actions per month. Each has kind, method, description, currency, amount. EXCHANGE: foreign currency received (e.g. EUR, GBP), hkd_cost including cost/fees, method destination. PAY: direct purchase in settlement currency. CREDIT: HKD card liability including planned fees; REPAY: HKD repayment in the planned settlement month; CARD_REFUND: confirmed/planned credit toward that card liability, not new cash. REFUND or FUNDING: receipt in indicated foreign currency or HKD reserve. TRANSFER: foreign currency movement from_method to method in the same currency. Credit purchases use budget once; reduce HKD only on REPAY, which also reduces card debt. Exchanges and transfers are not expenses. RESERVE: method HKD Reserve, currency HKD, amount and budget_record_id; earmark emergency funds once, no payment or HKD deduction. The allocated reserve must remain in the plan at the end. Do not spend forecast cashback unless explicitly confirmed; record any allocation as a distinct confirmed adjustment.',
  'Reconcile every active unpaid cost including split instalments. For PAY/CREDIT specify exact budget_record_id where known, original description, settlement amount, and explicit hkd_equivalent for a non-HKD cost using agreed rates. Split costs across months/methods where needed. A planned allocation without source link may be retained, but explain the unresolved amount and never call it reconciled. Distinguish paid history from future allocations. Avoid introducing a balancing plug, guessing rates or replacing existing confirmed values. Do not invent budget expenses to close a difference. Check remaining allocated amounts, monthly source/use and repayment totals. An excluded trip retains paid history and loses future costs; revise its saved future allocation only with confirmation.',
  'For departure EUR goal use fx_plan target_eur and EUR target_breakdown; used_eur only with confirmed used_eur_as_of. remaining_eur is the agreed future EUR exchange, not the difference guessed from current holdings. Historic exchange total = confirmed cumulative exchanges + planned future exchanges (EUR only); current holdings + confirmed use + future exchange are a separate check. Show target_eur = confirmed current holdings + future EUR exchanges + pre-departure net EUR inflows minus pre-departure net EUR outflows; distinguish previous spending from future spending and full lifetime exchange volume from departure balance. Recompute target and remaining together if either changes, and make target_breakdown sum exactly to target_eur. If the reconciled difference is unknown, ask; never invent a pre-departure expense or overwrite a confirmed balance. Maintain future monthly plans in their original currencies, dates at month-end.',
  'Replace actions with the full confirmed list for each affected month; omit all derived balances, spending, card_debts and exchange totals. Workie computes all closing balances and totals. Old saved forecasts are reference only until replaced with actions. Never overwrite historical actuals or silently remove plan records. If any unresolved source, currency, repayment or allocation remains, state it before exporting; no claim of complete reconciliation.'
].join('\n');
const legacyFxFields=new Set(['cash_account_id','bank_account_id','from_account_id','to_account_id','fee_expense_id',
  'account_id','allocations','cash_target','bank_target','cash_opening','bank_opening','cash_eur','bank_eur']);
export function fxAIFields(entity){
  if(entity==='balance')return {...Object.fromEntries(Object.entries(schema.balance).filter(([key])=>key!=='account_id')),
    scope:enumerated(['FX_HOLDINGS']),currency:enumerated(['EUR'])};
  if(entity==='fx_projection')return Object.fromEntries(Object.entries(aiImportRegistry[entity].fields).filter(([key])=>['description','period','opening_as_of','opening_holdings','opening_hkd','opening_card_debts','actions','note'].includes(key)));
  return aiImportRegistry[entity].fields;
}
const tutoringFields={
  income_entry:new Set(['source_id']),
  cash_event:new Set(['student_id','work_income_id','included_work_ids','lesson_date','start_time','end_time','duration']),
};
export const aiImportRegistry=Object.freeze(Object.fromEntries([...new Set(Object.values(aiImportModules).flat())].map(entity=>{
  const {module,fields,references}=importRegistry[entity];
  const allowed=Object.fromEntries(Object.entries(fields).filter(([key])=>key!=='display_order'&&(!fxEntities.includes(entity)||!legacyFxFields.has(key))&&!tutoringFields[entity]?.has(key)));
  return [entity,Object.freeze({module,fields:Object.freeze(allowed),
    references:Object.freeze(references.filter(key=>Object.hasOwn(allowed,key)))})];
})));
const localReference=/^[a-z][a-z0-9_-]{0,39}$/;
export const importActions=Object.freeze({
  ADD:['entity','data'],UPDATE:['entity','record_id','expected_revision','changes'],
});
export function validateRecord(entity,data,{asOf=null}={}) {
  if (!Object.hasOwn(schema,entity)) problem('entity','unsupported entity');
  validateFields(data,entity,entity,false,asOf);
  return data;
}
const validCurrency = new Set(Intl.supportedValuesOf('currency'));
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const forbidden = new Set(['__proto__','prototype','constructor']);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export class TransferValidationError extends Error {
  constructor(path,expected,details={}) {
    super(path+': '+expected);
    this.name='TransferValidationError';
    this.path=path;
    this.expected=expected;
    this.details=details;
  }
}
function problem(path,expected,details) {throw new TransferValidationError(path,expected,details);}
function validateOperations(operations,validate,collect=false) {
  const errors=[];
  const results=operations.map((op,index)=>{
    if(!collect)return validate(op,index);
    try{return validate(op,index);}
    catch(error){
      if(!(error instanceof TransferValidationError))throw error;
      errors.push(error);
    }
  });
  if(errors.length){
    errors[0].issues=errors.slice();
    throw errors[0];
  }
  return results;
}
const validDate = (date) => {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const ms=Date.parse(date+'T00:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10) === date;
};

// JSON.parse accepts duplicate property names. Reject the ambiguity before
// validating the resulting object. Full syntax is already checked by JSON.parse.
function rejectDuplicateKeys(source) {
  const tokens = /"(?:[^"\\]|\\[\s\S])*"|[{}[\]:,]/g;
  const stack = [];
  for (const match of source.matchAll(tokens)) {
    const token = match[0], parent=stack.at(-1);
    if (token==='{' || token==='[') stack.push({keys:token==='{'?new Set():null});
    else if (token==='}' || token===']') stack.pop();
    else if (token.startsWith('"') && parent?.keys &&
      /^\s*:/.test(source.slice(match.index+token.length))) {
      const key=JSON.parse(token);
      if (forbidden.has(key) || parent.keys.has(key)) problem('$',`forbidden or repeated property at character ${match.index+1}`);
      parent.keys.add(key);
    }
  }
}

function keys(value, path, allowed, required=allowed) {
  if (!object(value)) problem(path,'must be an object');
  for (const key of Object.keys(value)) if (!allowed.includes(key)) problem(`${path}.${key}`,'unexpected property');
  for (const key of required) if (!Object.hasOwn(value,key)) problem(`${path}.${key}`,'required property missing');
}

function validateFields(fields, entity, path, patch, asOf) {
  const rules=schema[entity], allowed=Object.keys(rules);
  keys(fields,path,allowed,patch?[]:allowed.filter(key=>!rules[key].optional));
  if (patch && Object.keys(fields).length===0) problem(path,'cannot be empty');
  if(fields.refundable_amount!=null){
    if((!patch||Object.hasOwn(fields,'kind'))&&fields.kind!=='SECURITY_DEPOSIT')
      problem(path+'.refundable_amount','choose kind SECURITY_DEPOSIT for a refundable amount, or clear the refundable amount');
    if(Object.hasOwn(fields,'amount')&&typeof fields.refundable_amount==='number'&&fields.refundable_amount>fields.amount)
      problem(path+'.refundable_amount','must not exceed the planned amount in the original currency');
  }
  for (const [key,value] of Object.entries(fields)) {
    const rule=rules[key], where=`${path}.${key}`;
    if (value===null && rule.nullable) continue;
    if (rule.type==='money') {
      if (typeof value!=='number' || value<0 || !Number.isFinite(value) ||
        !Number.isSafeInteger(Math.round(value*100)) || Math.round(value*100)/100!==value) {
        problem(where,'must be non-negative, with no more than two decimal places');
      }
    } else if (rule.type==='currency') {
      if (!validCurrency.has(value)) problem(where,'must be a supported ISO currency code');
    } else if (rule.type==='date') {
      if (!validDate(value)) problem(where,'must be a valid calendar date (YYYY-MM-DD)');
      if (['date','as_of','observed_on'].includes(key) && ['expense','savings_deposit','bill_payment','cash_event','balance','account_transfer','fx_exchange','fx_total'].includes(entity) && asOf && value>asOf) {
        const week=weekOf(asOf);
        const isAggregate=entity==='expense'&&fields.type==='GENERAL'||entity==='cash_event'&&fields.kind==='INCOME';
        const period=fields.entry_week??(entity==='cash_event'?fields.receipt_week:null);
        if(!isAggregate||period!==week||value!==calendarDay(week,6))problem(where,'cannot record a future cash event');
      }
      if (key==='completed_on'&&asOf&&value>asOf) problem(where,'cannot complete an item in the future');
    } else if (rule.type==='number') {
      if(typeof value!=='number' || !Number.isFinite(value) || value<rule.minimum || value>rule.maximum ||
        rule.integer&&!Number.isInteger(value)) problem(where,'number outside supported range');
    } else if (rule.type==='time') {
      if(typeof value!=='string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) problem(where,'expected HH:mm');
    } else if (rule.type==='month') {
      if(typeof value!=='string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) problem(where,'expected YYYY-MM');
    } else if (rule.type==='timezone') {
      try {if(typeof value!=='string') throw Error();new Intl.DateTimeFormat('en',{timeZone:value});}
      catch {problem(where,'expected a valid IANA time zone');}
    } else if (rule.type==='instant') {
      if(!isUtcInstant(value))problem(where,'expected a valid UTC instant in '+utcInstantFormat+' format');
    } else if (rule.type==='coordinates') {
      if(!Array.isArray(value)||value.length<2||value.length>500||value.some(point=>!Array.isArray(point)||point.length!==2||
        !Number.isFinite(point[0])||point[0]<-180||point[0]>180||!Number.isFinite(point[1])||point[1]<-90||point[1]>90))problem(where,'expected 2–500 real [longitude, latitude] points');
    } else if (rule.type==='payment-instrument') {
      const error=recommendationError([value]);
      if(error)problem(where,error);
    } else if (rule.type==='payment-recommendations') {
      const error=recommendationError(value);
      if(error)problem(where,error);
    } else if(rule.type==='fx-actions'){
      if(!Array.isArray(value)||value.length>250)problem(where,'expected up to 250 planned actions');
      for(const [index,action] of value.entries()){const error=actionError(action);if(error)problem(where+'['+index+']',error);}
    } else if (['fx-label-amounts','fx-spending','fx-method-spending'].includes(rule.type)) {
      if(!Array.isArray(value)||value.length>100)problem(where,'expected up to 100 labelled amounts');
      const spending=rule.type!=='fx-label-amounts',method=rule.type==='fx-method-spending',seen=new Set();
      for(const [i,entry] of value.entries()){
        const path=where+'['+i+']';
        const required=spending?['label','amount','currency']:['label','amount'];
        keys(entry,path,method?[...required,'items']:['holdings','opening_holdings'].includes(key)?[...required,'currency']:required,required);
        if(!spending&&Object.hasOwn(entry,'currency')&&!foreignCurrency(entry.currency))problem(path+'.currency','use a supported foreign currency; HKD uses the reserve.');
        const label=entry.label;
        if(recommendationError([label]))problem(path+'.label','use a short label');
        if(spending&&!validCurrency.has(entry.currency))problem(path+'.currency','expected the confirmed spending currency');
        if(['funding_in','funding_out','exchange_allocations'].includes(key)&&!['EUR','HKD'].includes(entry.currency))problem(path+'.currency','Use the legacy forecast funding currency (EUR or HKD); use actions for other currencies.');
        
        const labelKey=label.normalize('NFKC').toLowerCase()+'/'+(entry.currency??'EUR');
        if(seen.has(labelKey))problem(path+'.label','duplicate label and currency');
        seen.add(labelKey);
        const amount=entry.amount;
        if(typeof amount!=='number'||amount<0||!Number.isSafeInteger(Math.round(amount*100))||
          Math.round(amount*100)/100!==amount)problem(path+'.amount','expected a non-negative amount with up to two decimal places');
        if(method&&Object.hasOwn(entry,'items')){
          if(!Array.isArray(entry.items)||entry.items.length>250)problem(path+'.items','expected up to 250 planned budget allocations');
          const validAmount=value=>typeof value==='number'&&value>=0&&Number.isSafeInteger(Math.round(value*100))&&Math.round(value*100)/100===value;
          let subtotal=0;
          for(const [j,item] of entry.items.entries()){
            const at=path+'.items['+j+']';
            keys(item,at,['description','amount','budget_record_id','eur_equivalent','hkd_equivalent'],['description','amount']);
            if(typeof item.description!=='string'||!item.description.trim()||item.description.length>250)problem(at+'.description','use the budget or trip cost name');
            if(!validAmount(item.amount))problem(at+'.amount','expected a non-negative amount in the method currency');
            if(Object.hasOwn(item,'budget_record_id')&&(typeof item.budget_record_id!=='string'||!item.budget_record_id.trim()||item.budget_record_id.length>180))problem(at+'.budget_record_id','use the exact existing budget item ID');
            for(const [field,currency] of [['eur_equivalent','EUR'],['hkd_equivalent','HKD']]){
              if(Object.hasOwn(item,field)&&(!validAmount(item[field])||entry.currency===currency&&item[field]!==item.amount))
                problem(at+'.'+field,'expected a valid equivalent; native currency must equal amount');
            }
            subtotal+=Math.round(item.amount*100);
          }
          if(subtotal!==Math.round(entry.amount*100))problem(path+'.items','itemised amounts must add up exactly to the monthly method amount');
        }

      }
    } else if (['fx-allocations','fx-projection-allocations'].includes(rule.type)) {
      if(!Array.isArray(value)||value.length>100)problem(where,'expected up to 100 EUR account allocations');
      const accounts=new Set();
      const amounts=rule.type==='fx-allocations'?['target_eur','opening_eur']:['balance_eur'];
      for(const [index,row] of value.entries()){
        const path=where+'['+index+']';
        keys(row,path,['account_id',...amounts],['account_id']);
        if(typeof row.account_id!=='string'||!row.account_id.trim()||row.account_id.length>180||accounts.has(row.account_id))
          problem(path+'.account_id','expected a distinct EUR account ID');
        accounts.add(row.account_id);
        for(const key of amounts){
          const amount=row[key];
          if(amount!=null&&(typeof amount!=='number'||amount<0||!Number.isSafeInteger(Math.round(amount*100))||
            Math.round(amount*100)/100!==amount))problem(path+'.'+key,'expected a non-negative EUR amount with up to two decimals');
        }
      }
    } else if (rule.type==='references') {
      if(!Array.isArray(value)||value.length>100||new Set(value).size!==value.length||
        value.some(id=>typeof id!=='string'||!id.trim()||id.length>180))problem(where,'expected up to 100 distinct record IDs');
    } else if (rule.type==='shares') {
      if(!Array.isArray(value)||value.length>50)problem(where,'expected a list of participants');
      const seen=new Set();let total=0,self=0;
      for(const [index,participant] of value.entries()) {
        keys(participant,where+'['+index+']',['name','share','self']);
        if(typeof participant.name!=='string'||!participant.name.trim()||seen.has(participant.name)||
          typeof participant.share!=='number'||!Number.isFinite(participant.share)||participant.share<0||
          participant.share>1||typeof participant.self!=='boolean') problem(where,'invalid or repeated participant');
        seen.add(participant.name);total+=participant.share;if(participant.self)self++;
      }
      if(value.length && (Math.abs(total-1)>0.000001||self!==1)) problem(where,'shares must total 100% and identify exactly one participant as you');
    } else if (typeof value!==rule.type || rule.enum && !rule.enum.includes(value) ||
      rule.maxLength && ((!rule.allowEmpty && !value.trim()) || value.length>rule.maxLength)) {
      problem(where,rule.enum?`expected ${rule.enum.join(' or ')}`:`expected ${rule.type}`);
    }
  }
}

export class TransferSyntaxError extends Error {
  constructor(source, problem, start=0, body=source) {
    super('invalid JSON');
    this.parserMessage=problem.message;
    this.name='TransferSyntaxError';
    const position=problem.message.match(/\bposition (\d+)\b/i)?.[1];
    const location=problem.message.match(/\bline (\d+)\s+column (\d+)\b/i);
    let index=position===undefined?null:Number(position);
    if(index===null&&location) {
      const lines=body.split('\n');
      index=lines.slice(0,Number(location[1])-1).reduce((n,line)=>n+line.length+1,0)+Number(location[2])-1;
    }
    if(index===null&&/end of (json |input|data)|unterminated/i.test(problem.message))index=body.length;
    const escapes=[];
    let inString=false;
    for(let i=0;i<body.length;i++) {
      if(body[i]==='\\') {
        if(inString)i++;
        else if(body[i+1]==='[')escapes.push(i);
      } else if(body[i]==='"')inString=!inString;
    }
    const escaped=escapes.length===1?escapes[0]:null;
    if(index===null)index=escaped;
    this.index=index===null?null:Math.max(0,Math.min(source.length,start+index));
    const before=this.index===null?null:source.slice(0,this.index);
    this.line=before===null?null:before.split('\n').length;
    this.column=before===null?null:before.length-before.lastIndexOf('\n');
    this.escapedArray=escaped!==null&&index===escaped;
    const trimmed=body.trimStart();
    if(trimmed.startsWith('{')) {
      let depth=0,quoted=false;
      for(let cursor=0;cursor<trimmed.length;cursor++) {
        const char=trimmed[cursor];
        if(quoted&&char==='\\'){cursor++;continue;}
        if(char==='"'){quoted=!quoted;continue;}
        if(quoted)continue;
        if(char==='{'||char==='[')depth++;
        if((char==='}'||char===']')&&--depth===0) {
          const rest=trimmed.slice(cursor+1).trim();
          if(rest) {
            try {
              JSON.parse(trimmed.slice(0,cursor+1));
              this.extra=rest.startsWith('{')?'multiple':'trailing';
            } catch { /* Keep the underlying JSON error. */ }
          }
          break;
        }
      }
    }
    const fences=source.match(/^[ \t]*\x60{3}(?:json)?[ \t]*\r?$/gim)?.length??0;
    if(fences>2)this.extra='multiple';
    else if(fences===2&&!start)this.extra='fenced';
    if(this.escapedArray) {
      const corrected=body.slice(0,escaped)+body.slice(escaped+1);
      try {
        JSON.parse(corrected);
        this.suggestion=source.slice(0,start)+corrected+source.slice(start+body.length);
      } catch { /* Multiple syntax errors require manual editing. */ }
    }
  }
}

export class BatchIdentifierError extends Error {
  constructor(payload) {
    super('$.batch_id: expected a UUID');
    this.name='BatchIdentifierError';
    this.missing=!Object.hasOwn(payload,'batch_id');
    this.payload=payload;
    this.path='$.batch_id';
    this.expected='expected the valid UUID supplied by Workie for this batch';
  }

  freshDraft() {
    return JSON.stringify({...this.payload,batch_id:crypto.randomUUID()},null,2);
  }
}

function fencedSource(source) {
  const fence=/^([ \t\r\n]*\x60{3}(?:json)?[ \t]*\r?\n)([\s\S]*?)\r?\n[ \t]*\x60{3}[ \t\r\n]*$/i.exec(source);
  return {body:fence?.[2]??source,start:fence?.[1].length??0};
}

export function readProposalForDiagnosis(source) {
  if(typeof source!=='string'||source.length>aiImportLimits.bytes)return null;
  try{return JSON.parse(fencedSource(source).body);}catch{return null;}
}

export function parseWtp(source, {asOf=null,ai=false}={}) {
  if(typeof source!=='string')problem('$','expected JSON text');
  const limit=ai?aiImportLimits:{operations:maxOperations,bytes:maxBytes};
  if(source.length>limit.bytes)problem('$','expected at most '+limit.bytes+' UTF-8 bytes',{
    received:'at least '+source.length+' bytes',
  });
  const bytes=new TextEncoder().encode(source).length;
  if(bytes>limit.bytes)problem('$','expected at most '+limit.bytes+' UTF-8 bytes',{received:bytes+' bytes'});
  const {body,start}=fencedSource(source);
  let payload;
  try {payload=JSON.parse(body);} catch(error) {throw new TransferSyntaxError(source,error,start,body);}
  rejectDuplicateKeys(body);
  keys(payload,'$',['protocol','version','batch_id','operations'],['protocol','version','operations']);
  if (payload.protocol!==protocol) problem('$.protocol',`expected ${protocol}`);
  if (payload.version!==version) problem('$.version',`expected ${version}`);
  if (typeof payload.batch_id!=='string' || !uuid.test(payload.batch_id)) throw new BatchIdentifierError(payload);
  if (!Array.isArray(payload.operations) || !payload.operations.length || payload.operations.length>limit.operations) {
    problem('$.operations','expected 1–'+limit.operations+' proposals in a JSON array',{
      received:Array.isArray(payload.operations)?payload.operations.length+' proposals':undefined,
    });
  }
  const touched=new Map(),aliases=new Set();
  validateOperations(payload.operations,(operation,i)=>{
    const path=`$.operations[${i}]`;
    if (!object(operation))problem(path,'must be an object');
    if(!Object.hasOwn(operation,'op'))problem(`${path}.op`,'required property missing. Use ADD for new records, UPDATE for edits or DELETE for removals.');
    if(!['ADD','UPDATE','DELETE'].includes(operation.op))problem(`${path}.op`,'expected ADD, UPDATE or DELETE');
    if (!Object.hasOwn(schema,operation.entity)) problem(`${path}.entity`,'unsupported entity');
    if(ai){
      if(!Object.hasOwn(importActions,operation.op))problem(path+'.op','AI Import supports ADD and UPDATE. Remove records manually in Workie.');
      const rules=aiImportRegistry[operation.entity];
      if(!rules)problem(path+'.entity','This record type is outside AI Import scope.');
      const part=operation.op==='ADD'?'data':'changes';
      if(object(operation[part]))for(const key of Object.keys(operation[part]))
        if(!Object.hasOwn(rules.fields,key))problem(path+'.'+part+'.'+key,'This field is outside AI Import scope.');
    }
    const base=['op','entity'];
    if(operation.op==='ADD') {
      keys(operation,path,[...base,'data',...(Object.hasOwn(operation,'local_ref')?['local_ref']:[])]);
      if(Object.hasOwn(operation,'local_ref')) {
        if(typeof operation.local_ref!=='string'||!localReference.test(operation.local_ref)||aliases.has(operation.local_ref))
          problem(path+'.local_ref','expected a unique lowercase batch-local alias');
        aliases.add(operation.local_ref);
      }
      validateFields(operation.data,operation.entity,path+'.data',false,asOf);
      if(ai)validateFxMethodProposal(operation.entity,operation.data,path+'.data');
      return;
    }
    keys(operation,path,[...base,'record_id','expected_revision',...(operation.op==='UPDATE'?['changes']:[])]);
    if (typeof operation.record_id!=='string' || !operation.record_id.trim() || operation.record_id.length>180) {
      problem(path+'.record_id','expected the exact ID from Workie');
    }
    if (!Number.isSafeInteger(operation.expected_revision) || operation.expected_revision<1) {
      problem(path+'.expected_revision','expected the positive revision from Workie');
    }
    const target=ai?operation.record_id:JSON.stringify([operation.entity,operation.record_id]);
    if(touched.has(target))problem(path+'.record_id','more than one proposal targets this record; expected one UPDATE per record ID',{
      firstPath:'$.operations['+touched.get(target)+'].record_id',
    });
    touched.set(target,i);
    if (operation.op==='UPDATE'){
      validateFields(operation.changes,operation.entity,path+'.changes',true,asOf);
      if(ai)validateFxMethodProposal(operation.entity,operation.changes,path+'.changes');
    }
  },ai);
  return {...payload,batch_id:payload.batch_id.toLowerCase()};
}

// A new AI proposal must not encode two aliases of one instrument/currency or
// try to turn the shared HKD reserve into another wallet. Existing records retain
// their original values and can still be edited without rewriting old lists.
function validateFxMethodProposal(entity,fields,path){
  if(entity==='fx_projection'&&Object.hasOwn(fields,'actions')&&fxDerivedKeys.some(key=>Object.hasOwn(fields,key)))problem(path,'Do not submit derived balances or spending alongside actions. Workie calculates those fields.');
  const keys=entity==='fx_plan'?['target_breakdown']:entity==='fx_projection'?['opening_holdings','holdings','opening_card_debts','card_debts','spending','exchange_allocations']:[];
  for(const key of keys){
    const seen=new Set();
    for(const [index,entry] of (fields[key]??[]).entries()){
      const at=path+'.'+key+'['+index+'].label';
      if(reservedPoolLabel(entry.label))problem(at,'The shared HKD reserve is not a payment method; use reserve_hkd or reserved_hkd.');
      const id=paymentCurrencyKey(entry.label,entry.currency??'EUR');
      if(seen.has(id))problem(at,'Duplicate payment method and currency: combine the entries using one short label.');
      seen.add(id);
    }
  }
}

// ADD identities are deterministic across preview, confirmation and sync replay.
export function aiAddIds(batch,lookupIdentity) {
  return batch.operations.map((operation,index)=>{
    if(operation.op!=='ADD')return null;
    const id='wtp:'+batch.batch_id+':'+(index+1);
    if(lookupIdentity(id))problem('$.operations['+index+'].op',
      'generated ADD identity already exists. Compare with the saved record and verify which work is new before requesting a fresh batch ID.',
      {recordId:id,label:operation.data.description});
    return id;
  });
}

export function resolveProposalLinks(change,operation,aliases,generatedId){
  const fields=operation.data??operation.changes;
  for(const key of importRegistry[change.entity].references){
    if(!Object.hasOwn(fields,key))continue;
    const resolve=value=>{
      if(typeof value!=='string'||!value.startsWith('$ref:'))return value;
      const path='$.operations['+change.operationIndex+'].'+(change.op==='ADD'?'data.':'changes.')+key;
      const id=aliases.get(value.slice(5));
      if(!id)problem(path,'Unknown batch-local reference '+value+'. Use an ADD local_ref from this batch or a saved Workie ID.');
      if(id===generatedId)problem(path,'A record cannot link to itself. Select the intended related record.');
      return id;
    };
    const value=fields[key];
    change.after[key]=key==='allocations'?value.map(item=>({...item,account_id:resolve(item.account_id)})):
      Array.isArray(value)?value.map(resolve):resolve(value);
  }
}

export async function batchHash(batch) {
  const stable = value => Array.isArray(value) ? value.map(stable) : object(value) ?
    Object.fromEntries(Object.keys(value).sort().map(key=>[key,stable(value[key])])) : value;
  const binary=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(stable(batch))));
  return Array.from(new Uint8Array(binary),byte=>byte.toString(16).padStart(2,'0')).join('');
}

// A pure, all-or-nothing preview. Neither the supplied record map nor any persistent
// state is mutated. Completion of preview is not authorization to commit.
export function previewWtp(batch,lookup,{ai=false,lookupIdentity}={}) {
  return validateOperations(batch.operations,(operation,i)=>{
    const {op,entity,record_id,expected_revision,data,changes}=operation;
    if (op==='ADD') return {op,entity,operationIndex:i,before:null,after:structuredClone(data)};
    const stored=lookup(entity,record_id);
    const path='$.operations['+i+']';
    if(!stored){
      const identity=lookupIdentity?.(record_id);
      problem(path+'.record_id',identity?
        'record ID belongs to '+identity.entity+'; expected the exact ID and matching entity from Workie':
        'record was not found; expected an existing Workie ID for '+entity,{label:identity?.data.description});
    }
    if(stored.revision!==expected_revision)problem(path+'.expected_revision',
      'record changed since it was copied; current Workie revision is '+stored.revision,{label:stored.data.description});
    const before=structuredClone(stored.data);
    return {op,entity,record_id,operationIndex:i,before,after:op==='DELETE'?null:{...before,...structuredClone(changes)}};
  },ai);
}

export const schemaForPrompt = (entities=null,{ai=false}={}) => {
  const supported=(entities??Object.keys(ai?aiImportRegistry:schema))
    .filter(key=>Object.hasOwn(ai?aiImportRegistry:schema,key));
  return JSON.stringify({protocol,version,maxOperations:ai?aiImportLimits.operations:maxOperations,maxBytes:ai?aiImportLimits.bytes:maxBytes,
  value_rules:{
    currency:'ISO 4217 uppercase currency code. Amounts preserve their original currency.',
    currencies:[...validCurrency],
    money:'Non-negative finite JSON number, maximum two decimal places and a safe integer number of cents.',
    date:'Valid YYYY-MM-DD calendar date. Null is permitted only for fields marked nullable.',
    references:'Copy existing immutable IDs from selected record context. Do not invent a reference.',
    income_entry:'Reporting income summary. Actual exchange cash is reconciled separately through balances, savings deposits and cash events.',
    itinerary_stage:'One ordered transport stage or destination stay linked to a Trip. UTC instants require the exact local location and IANA zone. Omit unknown times; duration_minutes may be a labelled estimate. departure_date/arrival_date can retain dates with unknown times. booking_status and planning_status are separate. budget_item_id links an existing Trip cost without creating payments. For transport use both departure and arrival locations. A Stay needs only one known location. Use exact place and country names. Verified departure_lat/departure_lon and arrival_lat/arrival_lon are decimal degrees, supplied as pairs. route_geometry contains only verified actual route [longitude, latitude] points, never a guessed line. Missing coordinates are geocoded from place names and countries; ambiguous results require selection.',
    fx_quote:'rate is HKD per one unit of currency, with a recorded date and source.',
    refundable_amount:refundableRules,
    ...(ai&&supported.includes('expense')?{payment:aiPaymentRules}:{}),
    ...(supported.some(entity=>schema[entity].recommended_payment_methods)?{recommended_payment_methods:recommendationRules}:{}),
    weekly_balance_effect:'For linked Budget payments and their refunds only. BUDGET_ONLY excludes the movement from weekly funds; TRACKED includes it once. New payments default to BUDGET_ONLY. Omit on UPDATE to preserve the existing treatment.',
    shares:'participants is an array of {name, share, self}. share ranges from 0 to 1, totals 1, and exactly one participant has self:true.',
  },
  operations:ai?{...importActions,optional_ADD:['local_ref']}:{...importActions,DELETE:['entity','record_id','expected_revision']},
  fields:Object.fromEntries(supported.map(key=>[key,ai?aiImportRegistry[key].fields:schema[key]])),
  ...(ai?{reference_fields:Object.fromEntries(supported.map(key=>[key,aiImportRegistry[key].references]))}:{})},null,2);
};
