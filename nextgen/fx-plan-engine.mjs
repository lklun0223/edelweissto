// FX plans describe actions, not independently predicted balances. Nothing here
// creates a real payment, bank account, exchange transaction or ledger entry.
import {paymentIdentity,reservedPoolLabel,paymentCurrencyKey} from './fx-method-labels.mjs';
const cents=v=>typeof v==='number'&&Number.isSafeInteger(Math.round(v*100))?Math.round(v*100):null;
const units=v=>v===null?null:v/100;
const sum=(rows)=>rows.reduce((a,b)=>a+b,0);
const monthlyIndex=p=>Number(p.slice(0,4))*12+Number(p.slice(5,7));
export const foreignCurrency=code=>typeof code==='string'&&code!=='HKD'&&Intl.supportedValuesOf('currency').includes(code);
export const holdingCurrency=row=>row.currency??'EUR';
const derived=['reservations','card_debts','opening_eur','planned_eur','fx_cost_hkd','holdings','reserve_hkd','spending','exchange_allocations','funding_in','funding_out'];
export const fxDerivedKeys=derived;
export const actionKinds=['EXCHANGE','PAY','CREDIT','REPAY','CARD_REFUND','RESERVE','REFUND','FUNDING','TRANSFER'];
const amount=v=>typeof v==='number'&&v>0&&cents(v)!==null&&units(cents(v))===v;
const label=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=18&&!reservedPoolLabel(v);
export function actionError(action){
  if(!action||typeof action!=='object'||Array.isArray(action)||!actionKinds.includes(action.kind))return 'Choose a supported action kind.';
  const {kind,method,currency}=action;
  const purchase=kind==='PAY'||kind==='CREDIT'||kind==='RESERVE';
  const fields=['kind','method','amount','currency','description',...(kind==='EXCHANGE'?['hkd_cost']:[]),
    ...(kind==='TRANSFER'?['from_method']:[]),...(purchase?['budget_record_id','hkd_equivalent','eur_equivalent']:[])];
  if(Object.keys(action).some(k=>!fields.includes(k)))return 'Unexpected field for this action kind.';
  if(!(kind==='RESERVE'?reservedPoolLabel(method):label(method))||!amount(action.amount)||!(currency==='HKD'||foreignCurrency(currency)))return 'Use a short payment method, positive amount and a supported ISO settlement currency.';
  if(typeof action.description!=='string'||!action.description.trim()||action.description.length>250)return 'Describe the purpose of this action.';
  if(kind==='EXCHANGE'&&(!foreignCurrency(currency)||!amount(action.hkd_cost)))return 'An exchange needs foreign currency received and positive HKD cost.';
  if(kind==='TRANSFER'&&(!foreignCurrency(currency)||!label(action.from_method)||paymentIdentity(method)===paymentIdentity(action.from_method)))return 'Choose two different holding labels in the same currency.';
  if(['CREDIT','REPAY','CARD_REFUND','RESERVE'].includes(kind)&&currency!=='HKD')return 'Credit purchases and repayments use their planned HKD settlement amount.';
  if(purchase){
    if('budget_record_id' in action&&(typeof action.budget_record_id!=='string'||!action.budget_record_id.trim()||action.budget_record_id.length>180))return 'Use the exact Budget or Trip cost ID.';
    for(const [field,code] of [['hkd_equivalent','HKD'],['eur_equivalent','EUR']])
      if(field in action&&(!amount(action[field])||currency===code&&action[field]!==action.amount))return 'Invalid purchase equivalent.';
  }
  return null;
}
const aggregate=(map,label,currency,value)=>{const key=paymentIdentity(label)+'/'+currency;const entry=map.get(key)??{label,currency,amount:0};entry.amount+=value;map.set(key,entry);};
const list=map=>[...map.values()].map(row=>({...row,amount:units(row.amount)}));
export function projectFX(records){
  const sorted=records.filter(row=>row.entity==='fx_projection').sort((a,b)=>a.data.period.localeCompare(b.data.period));
  const result=[];let prior=null;
  for(const row of sorted){
    const raw=row.data;
    if(!Array.isArray(raw.actions)){result.push(row);prior=row;continue;}
    const data={...raw};for(const k of derived)delete data[k];
    const current={...row,data};
    const previous=prior&&monthlyIndex(raw.period)-monthlyIndex(prior.data.period)===1?prior:null;
    const explicit=Array.isArray(raw.opening_holdings)&&cents(raw.opening_hkd)!==null;
    const initial=explicit?raw.opening_holdings:previous?.data.holdings;
    const openingHKD=explicit?cents(raw.opening_hkd):cents(previous?.data.reserve_hkd);
    const balances=new Map((initial??[]).map(x=>[paymentCurrencyKey(x.label,holdingCurrency(x)),{...x,amount:cents(x.amount)}]));
    const startEUR=initial?sum([...balances.values()].filter(x=>holdingCurrency(x)==='EUR').map(x=>x.amount)):null;
    const debtOpening=Array.isArray(raw.opening_card_debts)?raw.opening_card_debts:previous?.data.card_debts;
    const debtKnown=Array.isArray(debtOpening);
    const debts=new Map((debtOpening??[]).map(x=>[paymentIdentity(x.label),{label:x.label,amount:cents(x.amount)}]));
    let debtUnverified=false;
    const debtMove=(method,delta)=>{
      const key=paymentIdentity(method),item=debts.get(key)??{label:method,amount:0};
      item.amount+=delta;debts.set(key,item);
      if(item.amount<0){if(debtKnown)invalid='Card repayments or refunds exceed opening debt plus purchases.';else debtUnverified=true;}
    };
    const incoming=new Map(),outgoing=new Map(),fx=new Map(),purchases=new Map(),reservations=[];
    let hkd=openingHKD,exchanged=0,cost=0,invalid=null;
    const move=(method,currency,delta)=>{
      const key=paymentCurrencyKey(method,currency),item=balances.get(key)??{label:method,...(currency==='EUR'?{}:{currency}),amount:0};
      item.amount+=delta;balances.set(key,item);
    };
    // Determine flows even if an opening snapshot is missing, but never invent
    // a closing balance. A plan may be imported as an incomplete draft.
    for(const a of raw.actions){
      if(actionError(a)){invalid=actionError(a);break;}
      const v=cents(a.amount),{kind,method,currency}=a;
      if(kind==='RESERVE'){reservations.push({description:a.description,amount:a.amount,budget_record_id:a.budget_record_id});continue;}
      if(kind==='EXCHANGE'){
        const paid=cents(a.hkd_cost);if(currency==='EUR')exchanged+=v;cost+=paid;
        aggregate(fx,method,currency,v);aggregate(fx,method,'HKD',paid);
        move(method,currency,v);if(hkd!==null)hkd-=paid;
      }else if(kind==='TRANSFER'){
        move(a.from_method,currency,-v);move(method,currency,v);
      }else{
        if(kind==='PAY'||kind==='CREDIT'){
          const key=paymentIdentity(method)+'/'+currency,entry=purchases.get(key)??{label:method,currency,amount:0,items:[]};
          entry.amount+=v;entry.items.push({description:a.description,amount:a.amount,
            ...Object.fromEntries(['budget_record_id','eur_equivalent','hkd_equivalent'].filter(k=>k in a).map(k=>[k,a[k]]))});purchases.set(key,entry);
        }
        if(kind==='CREDIT'){debtMove(method,v);continue;}
        if(kind==='CARD_REFUND'){debtMove(method,-v);continue;}
        if(kind==='REPAY')debtMove(method,-v);
        const plus=kind==='REFUND'||kind==='FUNDING';
        const delta=plus?v:-v;
        aggregate(plus?incoming:outgoing,kind==='REPAY'?method+' repayment':method,currency,v);
        if(currency!=='HKD')move(method,currency,delta);else if(hkd!==null)hkd+=delta;
      }
    }
    Object.assign(data,{planned_eur:units(exchanged),fx_cost_hkd:units(cost),exchange_allocations:list(fx),funding_in:list(incoming),funding_out:list(outgoing),spending:list(purchases),reservations});
    if(initial&&openingHKD!==null&&!invalid){
      Object.assign(data,{opening_holdings:initial,opening_eur:units(startEUR),opening_hkd:units(openingHKD),
        holdings:[...balances.values()].map(x=>({...x,amount:units(x.amount)})),reserve_hkd:units(hkd)});
      if(hkd<0||[...balances.values()].some(x=>x.amount<0))invalid='A payment method or HKD reserve ends below zero.';
    }else{delete data.opening_hkd;delete data.opening_holdings;}
    if(debtKnown&&!debtUnverified&&!invalid)data.card_debts=[...debts.values()].map(x=>({...x,amount:units(x.amount)}));
    // A missing opening debt cannot certify a repayment; preserve legacy plans
    // as reviewable forecasts rather than silently assuming zero debt.
    current.fxDebtStatus=debtUnverified?'unverified':debtKnown?'verified':'unknown';
    current.fxPlanStatus=invalid?'invalid':initial&&openingHKD!==null?'calculated':'incomplete';
    current.fxPlanError=invalid;
    result.push(current);prior=current;
  }
  return result;
}
