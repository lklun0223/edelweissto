import test from 'node:test';
import assert from 'node:assert/strict';
import {conversationContext,conversationInstructions} from '../nextgen/ai-context.mjs';
import {prepareAIWithRates} from '../nextgen/ai-preparation.mjs';
import {emptyLedger} from '../nextgen/ledger.mjs';

const batch=(...operations)=>JSON.stringify({protocol:'workie-transfer',version:1,batch_id:crypto.randomUUID(),operations});
const add=(entity,data)=>({op:'ADD',entity,data});
const update=(row,changes)=>({op:'UPDATE',entity:row.entity,record_id:row.id,expected_revision:row.revision,changes});
const fx={modules:new Set(['fx'])};
const allocation=add('fx_plan',{description:'Allocation',start_date:'2025-01-01',cash_target:250,bank_target:900,reserved_hkd:800});
const month=period=>add('fx_projection',{period,description:period,planned_eur:23,cash_eur:10,bank_eur:80,reserve_hkd:510});
const initial=batch(allocation,month('2025-03'));
const records=[
  ['budget_item','BudgetTitle',{trip_id:'TripTitle'}],['trip','TripTitle',{}],
  ['expense','ExpenseTitle',{budget_item_id:'BudgetTitle'}],['fx_quote','QuoteTitle',{}],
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
      assert.doesNotMatch(text,/TripTitle|ExpenseTitle|QuoteTitle|AccountTitleDescription/);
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

import {housingOrder,housingOrderOperations} from '../nextgen/housing-order.mjs';
import {prepareAIImport} from '../nextgen/ledger.mjs';
test('Housing uses stable display order without changing IDs, amounts, or baseline',async()=>{
  const ledger=emptyLedger();
  ledger.settings.departure_date='2025-01-01';
  const cost=description=>add('budget_item',{description,category:'HOUSING',priority:'MEDIUM',amount:100,currency:'HKD',due_date:null});
  const {next}=await prepareAIImport(ledger,batch(cost('Room'),cost('Deposit')));
  const [a,b]=next.records;
  assert.deepEqual(housingOrder(next.records),[a,b]);
  const source=batch(...housingOrderOperations([b,a]));
  const saved=(await prepareAIImport(next,source)).next;
  assert.deepEqual(housingOrder(saved.records).map(r=>r.id),[b.id,a.id]);
  for(const [i,row] of saved.records.entries()){
    assert.deepEqual(row.data,{...next.records[i].data,display_order:2-i});
    assert.equal(row.budgetBaseline,undefined);
  }
  await assert.rejects(prepareAIImport(next,batch(update(a,{display_order:1.5}))),/outside supported/);
  await assert.rejects(prepareAIImport(saved,batch(update(a,{display_order:2}))),/record changed/);
});

import {importContext,importInstructions,transferExample} from '../nextgen/wtp-prompt.mjs';
test('legacy prompt and examples keep module boundaries',()=>{
  const context=importContext(records);
  const fxText=importInstructions('fx',{intent:'both',context});
  assert.doesNotMatch(fxText,/budget_item:|ExpenseTitle|TripTitle|QuoteTitle|AccountTitleDescription/);
  assert.match(fxText,/PlanTitle/);
  const budgetText=importInstructions('budget',{intent:'both',context});
  assert.match(budgetText,/BudgetTitle/);
  assert.doesNotMatch(budgetText,/fx_plan:|PlanTitle|ExpenseTitle|TripTitle|QuoteTitle/);
  const example=JSON.parse(transferExample(['fx','budget']));
  assert.deepEqual(example.operations.map(op=>op.entity),['fx_projection','budget_item']);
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
