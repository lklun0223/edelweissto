import test from 'node:test';
import assert from 'node:assert/strict';
import {conversationContext,conversationInstructions} from '../nextgen/ai-context.mjs';
import {prepareAIWithRates} from '../nextgen/ai-preparation.mjs';
import {emptyLedger,financialModel,prepareBatch,today} from '../nextgen/ledger.mjs';

const batch=(...operations)=>JSON.stringify({protocol:'workie-transfer',version:1,batch_id:crypto.randomUUID(),operations});
const add=(entity,data)=>({op:'ADD',entity,data});
const update=(row,changes)=>({op:'UPDATE',entity:row.entity,record_id:row.id,expected_revision:row.revision,changes});
const fx={modules:new Set(['fx'])};
const allocation=add('fx_plan',{description:'Allocation',start_date:'2025-01-01',cash_target:250,bank_target:900,reserved_hkd:800});
const month=period=>add('fx_projection',{period,description:period,planned_eur:23,cash_eur:10,bank_eur:80,reserve_hkd:510});
const initial=batch(allocation,month('2025-03'));
const records=[
  ['budget_item','BudgetTitle',{trip_id:'TripTitle'}],['trip','TripTitle',{}],
  ['expense','ExpenseTitle',{budget_item_id:'BudgetTitle'}],['expense','PrivateExpense',{}],['fx_quote','QuoteTitle',{}],
  ['account','AccountTitle',{}],['fx_plan','PlanTitle',{cash_account_id:'AccountTitle'}],
  ['fx_exchange','ExchangeTitle',{fee_expense_id:'ExpenseTitle'}],
  ['balance','SnapshotTitle',{scope:'ACCOUNT',account_id:'AccountTitle'}],
].map(([entity,id,fields])=>({entity,id,revision:1,data:{description:id+'Description',...fields}}));
for(const mode of ['existing','new'])for(const module of ['fx','budget']){
  test(mode+' chat isolates '+module,()=>{
    const modules=new Set([module]);
    for(const inventory of ['partial','identities','details']){
      const selected=new Set(['PlanTitle','BudgetTitle','ExpenseTitle','TripTitle','QuoteTitle','AccountTitle']);
      const context=conversationContext(records,{selected,modules,related:true,inventory});
      const text=conversationInstructions({modules,context,intent:'both',mode});
      assert.deepEqual(context.coverage.map(x=>x.module),[module]);
      assert.doesNotMatch(text,/TripTitle|PrivateExpense|QuoteTitle|AccountTitleDescription/);
      if(module==='budget')assert.match(text,/ExpenseTitle/);
      else assert.doesNotMatch(text,/ExpenseTitle/);
      assert.match(text,module==='fx'?/PlanTitle/:/BudgetTitle/);
      assert.doesNotMatch(text,module==='fx'?/BudgetTitle|budget_item:/:/PlanTitle|SnapshotTitle|AccountTitle|fx_plan:/);
    }
  });
}
test('initial plan and mixed monthly edits preserve untouched fields and reject duplicates',async()=>{
  const {next}=await prepareAIWithRates(emptyLedger(),initial,fx);
  const [plan,march]=next.records;
  const ops=batch(update(plan,{cash_target:350}),update(march,{planned_eur:42}),month('2025-04'));
  const result=await prepareAIWithRates(next,ops,{...fx,selection:new Set([plan.id,march.id])});
  assert.equal(result.next.records.length,3);
  for(const [index,row,patch] of [[0,plan,{cash_target:350}],[1,march,{planned_eur:42}]]){
    const saved=result.next.records[index];
    assert.equal(saved.id,row.id);
    assert.deepEqual(saved.data,{...row.data,...patch});
    assert.equal(saved.revision,2);
  }
  assert.equal(march.data.planned_eur,23);
  await assert.rejects(prepareAIWithRates(next,initial,fx),/already applied/);
  await assert.rejects(prepareAIWithRates(next,batch(allocation),fx),/Only one FX/);
  await assert.rejects(prepareAIWithRates(next,batch(month('2025-03')),fx),/existing plan/);
  await assert.rejects(prepareAIWithRates(next,ops,{...fx,selection:new Set()}),/Select this record/);
  await assert.rejects(prepareAIWithRates(next,ops,{...fx,intent:'update'}),/intent/);
  await assert.rejects(prepareAIWithRates(next,ops,{modules:new Set(['budget'])}),/outside/);
});

import {recordOrder,recordOrderOperations} from '../nextgen/housing-order.mjs';
import {prepareAIImport} from '../nextgen/ledger.mjs';
test('Housing uses stable display order without changing IDs, amounts, or baseline',async()=>{
  const ledger=emptyLedger();
  ledger.settings.departure_date='2025-01-01';
  const cost=description=>add('budget_item',{description,category:'HOUSING',priority:'MEDIUM',amount:100,currency:'HKD',due_date:null});
  const {next}=await prepareAIImport(ledger,batch(cost('Room'),cost('Deposit')));
  const [a,b]=next.records;
  assert.deepEqual(recordOrder(next.records),[a,b]);
  const source=batch(...recordOrderOperations([b,a]));
  await assert.rejects(prepareAIImport(next,source),/outside AI Import scope/);
  const saved=(await prepareBatch(next,source)).next;
  assert.deepEqual(recordOrder(saved.records).map(r=>r.id),[b.id,a.id]);
  for(const [i,row] of saved.records.entries()){
    assert.deepEqual(row.data,{...next.records[i].data,display_order:2-i});
    assert.equal(row.budgetBaseline,undefined);
  }
  await assert.rejects(prepareBatch(next,batch(update(a,{display_order:1.5}))),/outside supported/);
  await assert.rejects(prepareBatch(saved,batch(update(a,{display_order:2}))),/record changed/);
});

import {importContext,importInstructions,transferExample} from '../nextgen/wtp-prompt.mjs';
test('legacy prompt and examples keep module boundaries',()=>{
  const context=importContext(records);
  const fxText=importInstructions('fx',{intent:'both',context});
  assert.doesNotMatch(fxText,/budget_item:|ExpenseTitle|TripTitle|QuoteTitle|AccountTitleDescription/);
  assert.match(fxText,/PlanTitle/);
  const budgetText=importInstructions('budget',{intent:'both',context});
  assert.match(budgetText,/BudgetTitle/);
  assert.doesNotMatch(budgetText,/fx_plan:|PlanTitle|PrivateExpense|TripTitle|QuoteTitle/);
  const example=JSON.parse(transferExample(['fx','budget']));
  assert.deepEqual(example.operations.map(op=>op.entity),['fx_projection','budget_item','expense']);
});

test('recommendations use short ordered labels and explicit clearing on existing cost IDs',async()=>{
  const modules=new Set(['budget','trips']);
  const options={modules};
  const budget={description:'Synthetic rail fare',amount:100,currency:'HKD',category:'TRANSPORT',priority:'MEDIUM',due_date:null};
  const methods=['Citi GW','WeWa','Octopus'];
  const seed=await prepareAIWithRates(emptyLedger(),batch(
    {...add('trip',{description:'Synthetic weekend'}),local_ref:'weekend'},
    add('trip_budget_item',{...budget,trip_id:'$ref:weekend',recommended_payment_methods:methods}),
    add('budget_item',budget)),options);
  const [trip,cost,item]=seed.next.records;
  assert.equal(trip.entity,'trip');
  assert(!Object.hasOwn(item.data,'recommended_payment_methods'));
  assert.deepEqual(cost.data.recommended_payment_methods,methods);
  const selection=new Set([item.id,cost.id]);
  const result=await prepareAIWithRates(seed.next,batch(
    update(item,{recommended_payment_methods:['Revolut','Cash']}),
    update(cost,{note:'Notes preserve the recommendation'})),{...options,selection});
  const updatedCost=result.next.records.find(row=>row.id===cost.id);
  const updatedItem=result.next.records.find(row=>row.id===item.id);
  assert.deepEqual(updatedCost.data.recommended_payment_methods,methods);
  assert.equal(updatedItem.id,item.id);
  assert.equal(updatedItem.data.amount,item.data.amount);
  const scopes=conversationContext(result.next.records,{selected:selection,modules});
  const prompt=conversationInstructions({modules,context:scopes,intent:'both',mode:'existing'});
  assert.match(prompt,/short payment-method abbreviations/);
  assert.match(prompt,/use the complete ordered list|send the complete ordered list/);
  assert.deepEqual(scopes.selected.find(row=>row.record_id===item.id).data.recommended_payment_methods,['Revolut','Cash']);
  const payment=await prepareAIImport(result.next,batch(add('expense',{
    description:'Actual synthetic rail payment',amount:100,currency:'HKD',date:'2025-01-01',
    type:'SPECIAL',budget_item_id:item.id,payment_method:'BANK_TRANSFER',
  })));
  assert.equal(payment.next.records.at(-1).data.payment_method,'BANK_TRANSFER');
  assert.deepEqual(payment.next.records.find(row=>row.id===item.id).data.recommended_payment_methods,['Revolut','Cash']);
  const clear=await prepareAIWithRates(result.next,batch(update(updatedItem,{recommended_payment_methods:[]})),{...options,selection});
  assert.deepEqual(clear.next.records.find(row=>row.id===item.id).data.recommended_payment_methods,[]);
  for(const bad of [['Citi Global Wallet'],['WeWa Credit Card'],['Cash','cash'],['Use the card for points'],null,'Cash']){
    await assert.rejects(prepareAIWithRates(seed.next,batch(update(item,{recommended_payment_methods:bad})),
      {...options,selection}),/recommended_payment_methods/);
  }
  await assert.rejects(prepareAIWithRates(seed.next,batch(update(cost,{recommended_payment_methods:[]})),
    {modules:new Set(['budget']),selection}),/outside/);
});

test('FX import resolves flexible allocations, snapshots and completed exchanges without changing other modules',async()=>{
  const {fxPosition}=await import('../nextgen/fx-management.mjs');
  const account=(local_ref,currency,kind)=>({...add('account',{description:local_ref,currency,kind}),local_ref});
  const data=batch(account('fund','HKD','BANK'),account('wallet','EUR','EWALLET'),account('safe','EUR','BANK'),
    add('fx_plan',{description:'Flexible plan',start_date:'2025-01-01',from_account_id:'$ref:fund',
      allocations:[{account_id:'$ref:wallet',opening_eur:100,target_eur:500},{account_id:'$ref:safe',target_eur:300}]}),
    add('balance',{description:'Starting balance',amount:50,currency:'EUR',as_of:'2025-01-01',scope:'ACCOUNT',account_id:'$ref:safe'}),
    add('balance',{description:'Wallet today',amount:220,currency:'EUR',as_of:'2025-02-02',scope:'ACCOUNT',account_id:'$ref:wallet'}),
    add('fx_exchange',{description:'Exchange on plan start',date:'2025-01-01',hkd_paid:830,eur_received:100,
      from_account_id:'$ref:fund',to_account_id:'$ref:wallet',fee_hkd:10}),
    add('fx_exchange',{description:'Exchange included in wallet snapshot',date:'2025-02-02',hkd_paid:166,eur_received:20,
      from_account_id:'$ref:fund',to_account_id:'$ref:wallet'}),
    add('fx_exchange',{description:'Exchange after wallet snapshot',date:'2025-02-03',hkd_paid:166,eur_received:20,
      from_account_id:'$ref:fund',to_account_id:'$ref:wallet'}),
    add('fx_projection',{description:'March forecast',period:'2025-03',planned_eur:0,
      allocations:[{account_id:'$ref:wallet',balance_eur:410},{account_id:'$ref:safe',balance_eur:0}]}));
  const {next}=await prepareAIWithRates(emptyLedger(),data,{modules:new Set(['fx'])});
  const position=fxPosition(next,null,'2025-03-01');
  assert.equal(position.totalHoldings,27000);
  assert.equal(position.remaining,51000);
  assert.equal(position.converted,14000);
  assert.equal(position.thisMonth,0);
  assert.deepEqual(position.projections[0].projected.map(({name,balance})=>[name,balance]),[['wallet',41000],['safe',0]]);
  const start=fxPosition(next,null,'2025-01-01');
  assert.equal(start.remaining,55000);
  assert.equal(start.converted,10000);
  const plan=next.records.find(row=>row.entity==='fx_plan');
  const wallet=next.records.find(row=>row.data.description==='wallet');
  const fund=next.records.find(row=>row.data.description==='fund');
  const forecast=next.records.find(row=>row.entity==='fx_projection');
  assert.equal(plan.data.allocations[0].account_id,wallet.id);
  await assert.rejects(prepareAIWithRates(next,batch(update(forecast,{allocations:[{account_id:fund.id,balance_eur:10}]})),
    {...fx,selection:new Set([forecast.id])}),/distinct EUR account/);
  await assert.rejects(prepareAIWithRates(next,batch(update(forecast,{allocations:[{account_id:wallet.id,balance_eur:10.001}]})),
    {...fx,selection:new Set([forecast.id])}),/up to two decimals/);
  await assert.rejects(prepareAIWithRates(next,batch(update(plan,{allocations:[{account_id:wallet.id},{account_id:wallet.id}]})),
    {modules:new Set(['fx']),selection:new Set([plan.id])}),/distinct EUR account/);
});

test('FX prompts distinguish confirmed holdings, completed exchanges, departure targets and dated forecasts',()=>{
  const modules=new Set(['fx']);
  const context=conversationContext([],{selected:new Set(),modules});
  const prompt=conversationInstructions({modules,context,intent:'both',mode:'new'});
  assert.match(prompt,/Actual dated EUR holdings use balance with scope ACCOUNT/);
  assert.match(prompt,/Completed exchanges use fx_exchange only when confirmed/);
  assert.match(prompt,/Departure targets use fx_plan/);
  assert.match(prompt,/Monthly forecasts use fx_projection with period YYYY-MM/);
  assert.match(prompt,/\{account_id,balance_eur\}/);
  assert.match(prompt,/must never be added again to the balance/);
});

test('scoped actual payments reconcile Budget and Trips independently of planning completion',async()=>{
  const date=today();
  const service={refresh:async()=>[]};
  const hkd=(description,amount=100)=>({description,amount,currency:'HKD',category:'OTHERS',priority:'MEDIUM',due_date:null});
  const {next:initial}=await prepareBatch(emptyLedger(),batch(
    add('fx_quote',{description:'Confirmed dated rate',currency:'EUR',date,rate:9,source:'Synthetic'}),
    add('balance',{description:'Exchange cash',scope:'EXCHANGE',as_of:date,currency:'HKD',amount:4000}),
    add('budget_item',{...hkd('Swisscare ISIE Comfort',85.8),currency:'EUR',completed_on:date,recommended_payment_methods:['Wise']}),
    {...add('trip',{description:'Synthetic journey'}),local_ref:'journey'},
    add('trip_budget_item',{...hkd('Refundable lodging'),trip_id:'$ref:journey',kind:'SECURITY_DEPOSIT'}),
    add('expense',{description:'Existing policy receipt',type:'SPECIAL',amount:15.8,currency:'EUR',date}),
    add('expense',{description:'Unrelated expense',type:'SPECIAL',amount:70,currency:'EUR',date})));
  const [, ,item, ,deposit,existing,unrelated]=initial.records;
  const position=(ledger,row)=>financialModel(ledger).obligations.find(value=>value.id===row.id);
  assert.equal(position(initial,item).remaining,8580);
  assert.equal(position(initial,item).paidNative,0);
  const scope={service,modules:new Set(['budget']),selection:new Set([item.id,existing.id])};
  const pay=add('expense',{description:'Confirmed insurance payment',type:'SPECIAL',budget_item_id:item.id,
    date,amount:70,currency:'EUR',payment_instrument:'Citi GW'});
  const {next:partial}=await prepareAIWithRates(initial,batch(pay),scope);
  assert.equal(position(partial,item).remaining,1580);
  assert.equal(position(partial,item).paidNative,7000);
  await assert.rejects(prepareAIWithRates(partial,batch(pay),scope),/identical payment/);
  await assert.rejects(prepareAIWithRates(partial,batch(update(unrelated,{budget_item_id:item.id})),scope),/outside/);
  const {next:full}=await prepareAIWithRates(partial,batch(update(existing,{budget_item_id:item.id,payment_instrument:'Citi GW'})),scope);
  assert.equal(position(full,item).remaining,0);
  assert.equal(position(full,item).paidNative,8580);
  assert.equal(position(full,item).paid,77220);
  assert.equal(position(full,item).linkedPayments,2);
  assert.equal(full.records.filter(row=>row.entity==='expense').length,3);
  assert.deepEqual(full.records.find(row=>row.id===item.id).data.recommended_payment_methods,['Wise']);
  const replacement=full.records.find(row=>row.id===existing.id);
  const {next:corrected}=await prepareAIWithRates(full,batch(update(replacement,{payment_instrument:'Wise'})),scope);
  assert.equal(position(corrected,item).paidNative,8580);
  await assert.rejects(prepareAIWithRates(full,batch(update(item,{display_order:1})),scope),/outside AI Import scope/);
  const {next:refunded}=await prepareAIWithRates(full,batch(
    {...add('cash_event',{description:'Confirmed refundable payment',amount:100,currency:'HKD',date,kind:'SECURITY_PAYMENT',related_id:deposit.id}),local_ref:'paid'},
    add('cash_event',{description:'Deposit returned',amount:100,currency:'HKD',date,kind:'REFUND',related_id:'$ref:paid'})
  ),{service,modules:new Set(['trips']),selection:new Set([deposit.id])});
  assert.equal(position(refunded,deposit).paidNative,10000);
  assert.equal(position(refunded,deposit).remaining,0);
  assert.equal(position(refunded,deposit).paid,0);
  const {next:waived}=await prepareAIWithRates(initial,batch(update(item,{obligation_status:'WAIVED'})),scope);
  assert.equal(position(waived,item).remaining,0);
  assert.equal(position(waived,item).paidNative,0);
});

test('independent FX actuals accept unknown accounts and keep cumulative and snapshot amounts separate',async()=>{
  const {fxPosition}=await import('../nextgen/fx-management.mjs');
  const date=today(),period=date.slice(0,7),start=period+'-01';
  const records=batch(
    add('balance',{description:'Confirmed EUR total',currency:'EUR',as_of:date,amount:200,scope:'FX_HOLDINGS'}),
    add('fx_total',{description:'Converted this month',as_of:date,start_date:start,amount:80}),
    add('fx_exchange',{description:'Actual exchange',date,eur_received:80}),
    add('fx_plan',{description:'Departure FX target',start_date:start,cash_target:500}),
    add('fx_projection',{description:'Current month',period,planned_eur:150}));
  const {next}=await prepareAIWithRates(emptyLedger(),records,fx);
  const model=fxPosition(next);
  assert.equal(model.totalHoldings,20000);
  assert.equal(model.remaining,30000);
  assert.equal(model.remainingThisMonth,7000);
  assert.equal(model.history[0].data.to_account_id,undefined);
  assert.equal(financialModel(next).base,null);
  assert.equal(financialModel(next).applied.length,0);
  await assert.rejects(prepareAIWithRates(next,batch(add('fx_exchange',
    {description:'Same exchange with extra details',date,hkd_paid:700,eur_received:80})),fx),/matching exchange/);
  await assert.rejects(prepareAIWithRates(next,batch(add('fx_exchange',{description:'No known amount',date})),fx),/confirmed positive/);
});
