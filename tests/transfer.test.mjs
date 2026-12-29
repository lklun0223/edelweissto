import test from 'node:test';
import assert from 'node:assert/strict';
import {conversationContext,conversationInstructions} from '../nextgen/ai-context.mjs';
import {prepareAIWithRates} from '../nextgen/ai-preparation.mjs';
import {emptyLedger,financialModel,prepareBatch,today} from '../nextgen/ledger.mjs';

const batch=(...operations)=>JSON.stringify({protocol:'workie-transfer',version:1,batch_id:crypto.randomUUID(),operations});
const add=(entity,data)=>({op:'ADD',entity,data});
const update=(row,changes)=>({op:'UPDATE',entity:row.entity,record_id:row.id,expected_revision:row.revision,changes});
const fx={modules:new Set(['fx'])};
const allocation=add('fx_plan',{description:'Allocation',start_date:'2025-01-01',target_eur:1150,target_breakdown:[{label:"EUR Cash",amount:250},{label:"Wallet",amount:900}]});
const month=period=>add('fx_projection',{period,description:period,planned_eur:23,holdings:[{label:"EUR Cash",amount:10},{label:"Wallet",amount:80}],reserve_hkd:510});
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
  const ops=batch(update(plan,{target_eur:1250}),update(march,{planned_eur:42}),month('2025-04'));
  const result=await prepareAIWithRates(next,ops,{...fx,selection:new Set([plan.id,march.id])});
  assert.equal(result.next.records.length,3);
  for(const [index,row,patch] of [[0,plan,{target_eur:1250}],[1,march,{planned_eur:42}]]){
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
  assert.deepEqual(example.operations.map(op=>op.entity),['fx_exchange','fx_projection','balance','fx_plan','budget_item','expense']);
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

test('legacy FX records remain available and only planning fields appear in instructions',async()=>{
  const {fxPosition}=await import('../nextgen/fx-management.mjs');
  const legacy=await prepareBatch(emptyLedger(),batch(
    {...add('account',{description:'Old Wallet',currency:'EUR',kind:'BANK'}),local_ref:'wallet'},
    add('fx_plan',{description:'Old plan',start_date:'2025-01-01',allocations:[{account_id:'$ref:wallet',target_eur:300}]}),
    add('fx_projection',{description:'Old forecast',period:'2025-02',allocations:[{account_id:'$ref:wallet',balance_eur:10}]}),
    add('fx_total',{description:'Original reference',amount:1750,as_of:'2025-01-05',note:'Source from earlier conversation'})));
  const [account,plan,month,reference]=legacy.next.records;
  const position=fxPosition(legacy.next,null,'2025-02-01');
  assert.equal(position.converted,175000);
  assert.equal(position.reference.id,reference.id);
  assert.equal(position.allocations[0].name,'Old Wallet');
  assert.equal(position.projections[0].projected[0].balance,1000);
  const modules=new Set(['fx']);
  const selected=new Set(legacy.next.records.map(row=>row.id));
  const context=conversationContext(legacy.next.records,{selected,modules});
  for(const mode of ['existing','new']){
    const prompt=conversationInstructions({modules,context,intent:'both',mode});
    assert.match(prompt,/one fx_exchange per confirmed transaction/);
    assert.match(prompt,/target_breakdown/);
    assert.match(prompt,/WeWa/);
    assert.match(prompt,/Old Wallet/);
    assert.doesNotMatch(prompt,/account:|account_id|(?<![\w_])allocations[:?]/);
  }
  const {next}=await prepareAIWithRates(legacy.next,batch(
    add('fx_exchange',{description:'Confirmed conversion A',eur_received:1150,rate:8.492}),
    add('fx_exchange',{description:'Confirmed conversion B',eur_received:600,rate:8.460}),
    update(reference,{superseded:true}),
    update(month,{planned_eur:120,spending:[{label:'WeWa',amount:50,currency:'HKD'}]})
  ),{...fx,selection:selected});
  const result=fxPosition(next,null,'2025-02-01');
  assert.equal(result.converted,175000);
  assert.equal(result.impliedCost,1484180);
  assert.equal(result.actualCost,null);
  assert.equal(result.weightedRate.toFixed(5),'8.48103');
  assert.equal(result.history.length,2);
  assert.ok(result.history.every(row=>!Object.hasOwn(row.data,'date')));
  assert.deepEqual(next.records.find(row=>row.id===account.id),account);
  assert.deepEqual(next.records.find(row=>row.id===plan.id),plan);
  assert.deepEqual(next.records.find(row=>row.id===month.id).data.allocations,month.data.allocations);
  assert.deepEqual(next.records.find(row=>row.id===reference.id).data,{...reference.data,superseded:true});
  await assert.rejects(prepareAIWithRates(next,batch(add('account',{description:'No account',kind:'CASH',currency:'EUR'})),fx),/outside/);
  await assert.rejects(prepareAIWithRates(next,batch(update(month,{holdings:[{label:'Cash',amount:1.001}]})),fx),/two decimal/);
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
    add('fx_plan',{description:'Departure FX target',start_date:start,target_eur:500}),
    add('fx_projection',{description:'Current month',period,planned_eur:150}));
  const {next}=await prepareAIWithRates(emptyLedger(),records,fx);
  const model=fxPosition(next);
  assert.equal(model.totalHoldings,20000);
  assert.equal(model.remaining,30000);
  assert.equal(model.thisMonth,15000);
  assert.equal(model.history[0].data.to_account_id,undefined);
  assert.equal(financialModel(next).base,null);
  assert.equal(financialModel(next).applied.length,0);
  await assert.rejects(prepareAIWithRates(next,batch(add('fx_exchange',
    {description:'Same exchange with extra details',date,hkd_paid:700,eur_received:80})),fx),/matching exchange/);
  await assert.rejects(prepareAIWithRates(next,batch(add('fx_exchange',{description:'No known amount',date})),fx),/confirmed EUR received/);
});

test('unreconciled FX reference includes only provably later transactions',async()=>{
  const {fxPosition}=await import('../nextgen/fx-management.mjs');
  const {next}=await prepareBatch(emptyLedger(),batch(
    add('fx_total',{description:'Historical reference',amount:200,as_of:'2025-01-10'}),
    add('fx_exchange',{description:'Unknown date',eur_received:50,rate:8.5}),
    add('fx_exchange',{description:'Earlier conversion',date:'2025-01-01',eur_received:40,rate:8.5}),
    add('fx_exchange',{description:'Later conversion',date:'2025-01-11',eur_received:30,rate:8.5}),
    add('fx_exchange',{description:'Later month',period:'2025-02',eur_received:20,rate:8.5})));
  const position=fxPosition(next,null,'2025-02-10');
  assert.equal(position.converted,25000);
  assert.equal(position.totalHoldings,null);
  assert.equal(position.history.length,4);
});

test('legacy FX plan identifies named payment method without fabricating balances',async()=>{
  const {fxPosition}=await import('../nextgen/fx-management.mjs');
  const {next}=await prepareBatch(emptyLedger(),batch(
    add('fx_plan',{description:'Example Citi GW and WeWa plan',cash_target:50,bank_target:100}),
    add('fx_projection',{description:'March',period:'2025-03',cash_eur:10,bank_eur:80})));
  const result=fxPosition(next,null,'2025-02-01');
  assert.equal(result.allocations[1].label,'Citi GW');
  assert.equal(result.projections[0].projected[1].label,'Citi GW');
  assert.equal(result.totalHoldings,null);
});

test('FX monthly shared reserve deducts exchange and card settlement and rejects unexplained balances',async()=>{
  const january={description:'January funding',period:'2027-01',opening_eur:2050,opening_hkd:18020,
    planned_eur:2268,fx_cost_hkd:19011.51,funding_in:[{label:'Expected grant',amount:18000,currency:'HKD'}],
    funding_out:[{label:'Card statement',amount:626.49,currency:'HKD'},{label:'Rent',amount:300,currency:'EUR'}],
    holdings:[{label:'Cash',amount:400},{label:'Travel wallet',amount:3618}],reserve_hkd:16382,
    spending:[{label:'Flexible card',amount:626.49,currency:'HKD'}]};
  const result=await prepareBatch(emptyLedger(),batch(add('fx_projection',january)));
  const row=result.next.records.find(row=>row.entity==='fx_projection');
  assert.equal(row.data.reserve_hkd,16382);
  await assert.rejects(()=>prepareBatch(result.next,batch(update(row,{funding_in:[]}))),/Monthly funding does not balance/);
  await assert.rejects(()=>prepareBatch(result.next,batch(update(row,{fx_cost_hkd:0}))),/Monthly funding does not balance/);
  await assert.rejects(()=>prepareBatch(result.next,batch(update(row,{funding_out:[{label:'Foreign charge',amount:10,currency:'CZK'}]}))),/forecast funding currency/);
  const feb={description:'February funding',period:'2027-02',opening_eur:4018,opening_hkd:16382,
    planned_eur:0,fx_cost_hkd:0,funding_in:[],funding_out:[{label:'Rent',amount:620,currency:'EUR'},{label:'Card statement',amount:3000,currency:'HKD'}],
    holdings:[{label:'Cash',amount:380},{label:'Another wallet',amount:3018}],reserve_hkd:13382};
  const continued=await prepareBatch(result.next,batch(add('fx_projection',feb)));
  assert.equal(continued.next.records.filter(row=>row.entity==='fx_projection').length,2);
  await assert.rejects(()=>prepareBatch(result.next,batch(add('fx_projection',{...feb,opening_hkd:15000,reserve_hkd:12000}))),/previous month/);
  const text=conversationInstructions({modules:new Set(['fx']),context:conversationContext(result.next.records,{selected:new Set([row.id]),modules:new Set(['fx']),inventory:'details'}),mode:'existing',intent:'both'});
  assert.match(text,/SINGLE shared expected closing HKD pool/);
  assert.match(text,/not required columns/);
  assert.match(text,/paying card statements/);
  assert.doesNotMatch(text,/Spending is never a balance or subtracted from the reserve/);
});

test('FX spending breakdown reconciles by method and month and links Budget without creating payments',async()=>{
  const {methodAllocations,budgetAllocations}=await import('../nextgen/fx-spending.mjs');
  const initial=await prepareBatch(emptyLedger(),batch(add('budget_item',{description:'Synthetic food',category:'FOOD',amount:100,currency:'EUR',kind:'COST',priority:'MEDIUM',due_date:null})));
  const cost=initial.next.records[0];
  const make=(period,amount,items)=>add('fx_projection',{description:period,period,spending:[{label:'Flexible card',currency:'HKD',amount,...(items?{items}:{})}]});
  const first={description:'Synthetic food',budget_record_id:cost.id,amount:150,eur_equivalent:17.5};
  const second={description:'Synthetic food',budget_record_id:cost.id,amount:250,eur_equivalent:30};
  const {next}=await prepareBatch(initial.next,batch(make('2027-02',150,[first]),make('2027-03',250,[second]),make('2027-04',100)));
  const method={label:'Flexible card',currency:'HKD'};
  const feb=methodAllocations(next.records,method,'2027-02');
  assert.equal(feb.total,15000);assert.equal(feb.eur,1750);assert.equal(feb.hkd,15000);
  const all=methodAllocations(next.records,method);
  assert.equal(all.total,50000);assert.equal(all.groups.length,1);assert.equal(all.groups[0].native,40000);
  assert.equal(all.groups[0].eur,4750);assert.equal(all.missing.length,1);assert.equal(all.eur,null);
  assert.equal(budgetAllocations(next.records,cost.id)[0].amount,40000);
  assert.equal(budgetAllocations(next.records,cost.id)[0].rows.length,2);
  assert.deepEqual(next.records.find(row=>row.id===cost.id).data,cost.data);
  assert.equal(next.records.filter(row=>row.entity==='expense').length,0);
  await assert.rejects(()=>prepareBatch(initial.next,batch(make('2027-02',151,[first]))),/must add up exactly/);
  await assert.rejects(()=>prepareBatch(initial.next,batch(make('2027-02',150,[{...first,hkd_equivalent:149}]))),/native currency must equal amount/);
  const prompt=conversationInstructions({modules:new Set(['fx']),context:conversationContext(next.records,{selected:new Set(next.records.map(r=>r.id)),modules:new Set(['fx'])}),mode:'existing',intent:'both'});
  assert.match(prompt,/budget_record_id/);assert.match(prompt,/item total MUST equal spending.amount/);
});

test('FX method identity combines holdings and purchases without combining native currencies',async()=>{
  const {paymentColumns,methodAllocations}=await import('../nextgen/fx-spending.mjs');
  const shared={description:'Mixed methods',period:'2027-02',holdings:[{label:'EUR Cash',amount:370},{label:'Citi GW',amount:3548}],
    spending:[{label:'Cash',amount:30,currency:'EUR',items:[{description:'Food',amount:30,hkd_equivalent:250}]},
      {label:'Cash',amount:10,currency:'HKD',items:[{description:'HK purchase',amount:10,eur_equivalent:1}]},
      {label:'Citi GW',amount:670,currency:'EUR'}]};
  const result=await prepareAIWithRates(emptyLedger(),batch(add('fx_projection',shared),add('fx_projection',{description:'Unrecorded month',period:'2027-03'})),fx);
  const row=result.next.records.find(r=>r.data.period==='2027-02');
  const columns=paymentColumns([{row,projected:row.data.holdings}],item=>item.label);
  assert.deepEqual(columns.map(c=>[c.key,c.holding,c.currencies]),[['cash',true,['EUR','HKD']],['citi gw',true,['EUR']]]);
  const cash=methodAllocations(result.next.records,{label:'EUR Cash'});
  assert.deepEqual(cash.totals,[{currency:'EUR',amount:3000},{currency:'HKD',amount:1000}]);
  assert.equal(cash.total,null);assert.equal(cash.eur,3100);assert.equal(cash.hkd,26000);
  assert.deepEqual(cash.unrecorded,['2027-03']);
  const citi=methodAllocations(result.next.records,{label:'Citi GW'});
  assert.equal(citi.eur,67000);assert.equal(citi.hkd,null);
  await assert.rejects(()=>prepareAIWithRates(emptyLedger(),batch(add('fx_projection',{...shared,spending:[...shared.spending,{label:'EUR Cash',amount:2,currency:'EUR'}]})),fx),/Duplicate payment method and currency/);
  await assert.rejects(()=>prepareAIWithRates(emptyLedger(),batch(add('fx_projection',{...shared,spending:[{label:'HKD reserve',amount:5,currency:'HKD'}]})),fx),/reserve is not a payment method/);
  await assert.rejects(()=>prepareAIWithRates(emptyLedger(),batch(add('fx_projection',{...shared,spending:[{label:'Cash',amount:30,currency:'EUR',items:[{description:'Unresolved item',amount:30,budget_record_id:'not-a-real-item'}]}]})),fx),/existing Budget or Trip cost/);
  for(const mode of ['new','existing']){
    const prompt=conversationInstructions({modules:new Set(['fx']),context:conversationContext(result.next.records,{selected:new Set(result.next.records.map(r=>r.id)),modules:new Set(['fx'])}),mode,intent:'both'});
    assert.match(prompt,/PAYMENT METHOD IDENTITY/);assert.match(prompt,/Do not append currency/);
    assert.match(prompt,/balanced closing pools alone do not prove/);assert.match(prompt,/explicitly agreed split/);
  }
});
