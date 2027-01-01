import test from 'node:test';
import assert from 'node:assert/strict';
import {fundingOverview,exchangeSplit,paymentBudgetOverview,monthEnd} from '../nextgen/fx-funding-overview.mjs';
import {emptyLedger,prepareBatch} from '../nextgen/ledger.mjs';

const model={obligations:[{id:'budget',planned:8000000,cents:7000000,paymentIds:['paid'],refundIds:[]}]};
const row={id:'dec',entity:'fx_projection',data:{period:'2026-12',opening_eur:1000,opening_hkd:61600,
  planned_eur:2400,fx_cost_hkd:20160,holdings:[{label:'Cash',amount:300},{label:'GW',amount:2200}],
  reserve_hkd:24440,funding_in:[],funding_out:[{label:'WeWa repayment',currency:'HKD',amount:12000},{label:'Other',currency:'HKD',amount:5000},{label:'EUR payments',currency:'EUR',amount:900}],
  exchange_allocations:[{label:'Cash',currency:'EUR',amount:400},{label:'Cash',currency:'HKD',amount:3360},{label:'GW',currency:'EUR',amount:2000},{label:'GW',currency:'HKD',amount:16800}],
  spending:[{label:'WeWa',currency:'HKD',amount:14000}]}};
test('gross budget bridge uses reserve, not card purchase twice',()=>{
  const res=fundingOverview(model,[{row}],8.4);
  assert.equal(res.gross,8000000);assert.equal(res.outstanding,7000000);assert.equal(res.gap,0);
  assert.equal(res.continuous,true);assert.equal(res.closing,2444000);
  assert.equal(res.steps.find(x=>x.label==='WeWa repayment').amount,-1200000);
  assert.equal(res.steps.find(x=>x.label==='Cash').amount,-336000);
  assert.equal(res.steps.find(x=>x.label==='GW').after,4144000);
  assert.equal(res.steps.at(-2).after,res.closing);
});
test('missing split remains unassigned; balance-only month does not create fake flows',()=>{
  const partial=structuredClone(row);partial.data.exchange_allocations=[];
  assert.equal(exchangeSplit(partial.data).unassignedHKD,2016000);
  delete partial.data.funding_out;
  const result=fundingOverview(model,[{row:partial}],8.4);
  assert.equal(result.continuous,false);assert.equal(result.months[0].balanced,false);
  assert.ok(!result.steps.some(step=>step.label==='Unassigned FX destination'));
});
test('full budget includes earlier paid purchases, all future method amounts and calendar end dates',()=>{
  const ledger={...emptyLedger(),records:[{id:'paid',entity:'expense',data:{date:'2026-11-28',amount:10000,currency:'HKD',payment_instrument:'GW'}}]};
  const jan={id:'jan',entity:'fx_projection',data:{period:'2027-01',spending:[{label:'GW',amount:2000,currency:'EUR'},{label:'Cash',amount:30000,currency:'HKD'}],reserve_hkd:5000}};
  const view=paymentBudgetOverview(model,[{row},{row:jan}],ledger,8.4);
  assert.equal(view.gross,8000000);assert.equal(view.paid,1000000);
  assert.equal(view.methods.find(x=>x.label==='GW').total,2680000);
  assert.equal(view.points[0].rows.find(x=>x.label==='GW').remaining,1680000);
  assert.equal(view.points[0].rows.find(x=>x.label==='WeWa').remaining,0);
  assert.equal(view.points[1].rows.find(x=>x.label==='GW').remaining,0);
  assert.equal(view.gap,920000);
  assert.equal(monthEnd('2026-12'),'2026-12-31');
  assert.equal(monthEnd('2027-02'),'2027-02-28');
  assert.equal(monthEnd('2028-02'),'2028-02-29');
});
test('destinations may not exceed exchange total',async()=>{
  const data={description:'test',period:'2030-01',planned_eur:20,fx_cost_hkd:168,exchange_allocations:[{label:'Cash',amount:21,currency:'EUR'}]};
  const raw=JSON.stringify({protocol:'workie-transfer',version:1,batch_id:crypto.randomUUID(),operations:[{op:'ADD',entity:'fx_projection',data}]});
  await assert.rejects(()=>prepareBatch(emptyLedger(),raw),/Exchange allocations must not exceed/);
});

import {conversationContext,fxAuditContext,conversationInstructions} from '../nextgen/ai-context.mjs';
test('explicit FX allocation audit includes financial records only as read-only context',()=>{
  const cost={id:'budget',entity:'budget_item',revision:3,data:{description:'Synthetic insurance',currency:'EUR',amount:85.80,category:'OTHERS',note:'private note'}};
  const payment={id:'paid',entity:'expense',revision:2,data:{description:'Synthetic payment',amount:85.8,currency:'EUR',date:'2026-12-19',payment_instrument:'GW',budget_item_id:'budget'}};
  const fx={id:'fx',entity:'fx_projection',revision:1,data:{description:'Synthetic month',period:'2027-01'}};
  const records=[cost,payment,fx,{id:'other',entity:'expense',revision:1,data:{description:'Unrelated private expense',amount:100,currency:'HKD'}}];
  const modules=new Set(['fx']),base=conversationContext(records,{selected:new Set(['fx']),modules});
  assert.equal(base.references.length,0);
  const budget={gross:8000000,paid:1000000,allocated:4000000,gap:4000000,unlinkedForecast:5000,unknown:[],methods:[],differences:[]};
  const audit=fxAuditContext(records,base,model,budget,true);
  assert.deepEqual(audit.selected.map(x=>x.record_id),['fx']);
  assert.deepEqual(audit.references.map(x=>x.record_id),['budget','paid']);
  assert.equal(audit.references[0].data.note,undefined);
  const text=conversationInstructions({modules,intent:'both',mode:'existing',context:audit,batchId:'test'});
  assert.match(text,/ALLOCATION AUDIT/);assert.match(text,/only FX is writable/);
  assert.match(text,/Synthetic insurance/);assert.doesNotMatch(text,/Unrelated private expense|private note/);
  assert.equal(audit.fxAudit.allocated_unpaid,3000000);
  assert.equal(fxAuditContext(records,base,model,budget,false).fxAudit.gross,undefined);
});

import {applyTripScenario, planPosition, planningModel,travelFunding} from '../nextgen/product-finance.mjs';
import {fxPosition} from '../nextgen/fx-management.mjs';
test('scenario excludes only future costs, preserves paid history and individual trip estimate',()=>{
  const trip={id:'trip',entity:'trip',data:{status:'PLANNED'}};
  const cost={id:'cost',entity:'trip_budget_item',data:{trip_id:'trip',description:'Synthetic trip'}};
  const original={id:'cost',planned:120000,cents:95000,paid:25000,remaining:95000,paymentIds:['paid'],refundIds:[]};
  const model={budgetRows:[cost],obligations:[original],available:100000,expected:100000,approved:0,total:95000};
  const ledger={...emptyLedger(),records:[trip,cost,{id:'paid',entity:'expense',data:{currency:'HKD',date:'2026-12-01',amount:250,budget_item_id:'cost',payment_instrument:'GW'}}]};
  const result=applyTripScenario(model,ledger,new Set(['trip']));
  assert.equal(result.total,0);
  assert.equal(result.obligations[0].planned,25000);
  assert.equal(result.obligations[0].paid,25000);
  assert.equal(planPosition(result,'trip').total,95000);
  assert.equal(travelFunding(result,[trip]).tripsOutstanding,0);
  assert.equal(model.obligations[0].cents,95000);
  const forecast={row:{id:'projected',data:{period:'2027-02',spending:[{label:'GW',currency:'HKD',amount:950,items:[{budget_record_id:'cost',amount:950}]}]}}};
  const budget=paymentBudgetOverview(result,[forecast],ledger,8.4);
  assert.equal(budget.paid,25000);
  assert.equal(budget.allocated,25000);
  assert.equal(budget.excludedForecast[0].amount,95000);
  assert.equal(applyTripScenario(model,ledger,new Set()).total,95000);
});
test('cumulative exchange target does not fall when held EUR decreases; usage is not guessed',()=>{
  const ledger={...emptyLedger(),records:[
    {id:'plan',entity:'fx_plan',data:{description:'Synthetic',target_eur:4000,remaining_eur:2335}},
    {id:'holdings',entity:'balance',data:{scope:'FX_HOLDINGS',amount:1665,as_of:'2026-12-29'}},
    {id:'fx',entity:'fx_total',data:{amount:1750,as_of:'2026-12-29'}}
  ]};
  const position=fxPosition(ledger,null,'2026-12-29');
  assert.equal(position.exchangeTotal,408500);
  assert.equal(position.used,null);
  assert.equal(position.usageDifference,8500);
  ledger.records[0].data.used_eur=85;ledger.records[0].data.used_eur_as_of='2026-12-29';
  const confirmed=fxPosition(ledger,null,'2026-12-29');
  assert.equal(confirmed.usageDifference,0);
  assert.equal(confirmed.used,8500);
  assert.equal(confirmed.exchangeTotal,408500);
});

test('emergency allocation remains reserved; a balanced cash flow cannot certify a short reserve or overlapping source allocations',()=>{
  const model={gross:100000,obligations:[{id:'reserve',planned:20000,cents:20000,paymentIds:[]},{id:'cost',planned:80000,cents:80000,paymentIds:[]}]};
  const ledger=emptyLedger();
  const row={id:'jan',entity:'fx_projection',data:{period:'2027-01',reserve_hkd:100,spending:[{label:'WeWa',currency:'HKD',amount:800,items:[{description:'Cost',amount:800,budget_record_id:'cost'}]}],reservations:[{description:'Emergency',amount:200,budget_record_id:'reserve'}]}};
  const audit=paymentBudgetOverview(model,[{row}],ledger,8.4);
  assert.equal(audit.gap,0);assert.equal(audit.reserveAllocated,20000);assert.equal(audit.reserveShortfall,10000);
  assert.equal(audit.reconciled,false);
  row.data.reserve_hkd=200;
  assert.equal(paymentBudgetOverview(model,[{row}],ledger,8.4).reconciled,true);
});

test('departure goal and remaining exchange retain confirmed values and expose reconciliation difference',()=>{
  const ledger={...emptyLedger(),records:[
    {id:'plan',entity:'fx_plan',data:{description:'Synthetic',target_eur:3056.8,remaining_eur:2335,target_breakdown:[{label:'Cash',amount:400},{label:'Citi GW',amount:2656.8}]}},
    {id:'held',entity:'balance',data:{scope:'FX_HOLDINGS',amount:1665,as_of:'2026-12-29'}},
    {id:'fx',entity:'fx_total',data:{amount:1750,as_of:'2026-12-29'}}]};
  const p=fxPosition(ledger,null,'2026-12-29');
  assert.equal(p.departureDifference,94320);
  assert.equal(p.targetDifference,0);
  assert.equal(p.used,null);
  assert.equal(p.remaining,233500);
  assert.equal(p.exchangeTotal,408500);
  ledger.records[0].data.target_eur=4000;
  const q=fxPosition(ledger,null,'2026-12-29');
  assert.equal(q.departureDifference,0);
  assert.equal(q.targetDifference,94320);
});

test('legacy trip selection migrates only known planned IDs and never overwrites a synced selection',async()=>{
  const {migrateTripScenario,tripScenarioSelection}=await import('../nextgen/product-finance.mjs');
  const ledger={...emptyLedger(),records:[
    {id:'a',entity:'trip',data:{status:'PLANNED'}},
    {id:'b',entity:'trip',data:{status:'CONFIRMED'}}]};
  assert.deepEqual(migrateTripScenario(ledger,'["a","a","b","missing"]'),{a:true});
  assert.equal(migrateTripScenario(ledger,'not json'),null);
  ledger.settings.trip_scenario={a:false,b:true};
  assert.equal(migrateTripScenario(ledger,'["a"]'),null);
  assert.deepEqual([...tripScenarioSelection(ledger)],['b']);
});
