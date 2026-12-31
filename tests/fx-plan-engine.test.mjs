import test from 'node:test';
import assert from 'node:assert/strict';
import {projectFX} from '../nextgen/fx-plan-engine.mjs';
import {fundingChecks} from '../nextgen/fx-funding-check.mjs';
import {methodAllocations} from '../nextgen/fx-spending.mjs';
import {emptyLedger,prepareBatch} from '../nextgen/ledger.mjs';
const row=(period,data)=>({entity:'fx_projection',id:period,revision:1,data:{description:period,period,...data}});
const action=(kind,method,currency,amount,extra={})=>({kind,method,currency,amount,description:kind,...extra});
const january=row('2027-01',{opening_as_of:'2027-01-01',opening_holdings:[{label:'Cash',amount:100},{label:'GW',amount:200}],opening_hkd:5000,
  actions:[action('EXCHANGE','Cash','EUR',50,{hkd_cost:420}),action('TRANSFER','Cash','EUR',20,{from_method:'GW'}),
    action('PAY','Cash','EUR',70,{budget_record_id:'cost',hkd_equivalent:588}),
    action('CREDIT','WeWa','HKD',800,{budget_record_id:'other'})]});
const february=row('2027-02',{actions:[action('REPAY','WeWa','HKD',800),action('REFUND','GW','EUR',40),action('PAY','GW','EUR',10)]});
test('one action list computes balances, carries per-method amounts and does not double-charge credit',()=>{
  const [jan,feb]=projectFX([january,february]);
  assert.deepEqual(jan.data.holdings,[{label:'Cash',amount:100},{label:'GW',amount:180}]);
  assert.equal(jan.data.reserve_hkd,4580);assert.equal(feb.data.reserve_hkd,3780);
  assert.deepEqual(feb.data.holdings,[{label:'Cash',amount:100},{label:'GW',amount:210}]);
  assert.equal(jan.data.spending[1].amount,800);
  assert.equal(feb.data.spending.length,1);
  assert.equal(fundingChecks([january,february]).get(february.id).status,'balanced');
  assert.equal(methodAllocations([january,february],{label:'WeWa'}).hkd,80000);
  assert.equal(january.data.holdings,undefined);
});
test('unknown opening is incomplete; old generated figures cannot fill the missing opening',()=>{
  const projection=row('2027-06',{actions:[],planned_eur:100,holdings:[{label:'Cash',amount:500}],reserve_hkd:1000});
  const [derived]=projectFX([projection]);
  assert.equal(derived.fxPlanStatus,'incomplete');assert.equal(derived.data.holdings,undefined);
  assert.equal(derived.data.reserve_hkd,undefined);assert.equal(derived.data.planned_eur,0);
});
test('invalid negative balances are rejected instead of hiding a deficit',async()=>{
  const projection=row('2027-01',{opening_holdings:[{label:'Cash',amount:0}],opening_hkd:100,
    actions:[action('PAY','Cash','EUR',20)]});
  assert.equal(fundingChecks([projection]).get(projection.id).status,'invalid');
  const batch={protocol:'workie-transfer',version:1,batch_id:crypto.randomUUID(),operations:[{op:'ADD',entity:'fx_projection',data:projection.data}]};
  await assert.rejects(()=>prepareBatch(emptyLedger(),JSON.stringify(batch)),/ends below zero/);
});

test('one instrument can hold EUR and GBP without merging currency units, card repayments are separate and reserve stays in HKD',()=>{
  const jan=row('2027-01',{opening_holdings:[{label:'Cash',currency:'EUR',amount:100},{label:'Citi GW',currency:'EUR',amount:200},{label:'Citi GW',currency:'GBP',amount:0}],opening_card_debts:[],opening_hkd:5000,
    actions:[action('EXCHANGE','Citi GW','GBP',100,{hkd_cost:1000}),action('PAY','Citi GW','GBP',20,{hkd_equivalent:200}),
      action('EXCHANGE','Citi GW','EUR',50,{hkd_cost:420}),action('CREDIT','WeWa','HKD',800),action('RESERVE','HKD Reserve','HKD',1000,{budget_record_id:'reserve'})]});
  const feb=row('2027-02',{actions:[action('PAY','Citi GW','EUR',30),action('PAY','Citi GW','GBP',10),action('REPAY','WeWa','HKD',800)]});
  const [a,b]=projectFX([jan,feb]);
  assert.equal(a.data.planned_eur,50);
  assert.equal(a.data.fx_cost_hkd,1420);
  assert.equal(a.data.reserve_hkd,3580);
  assert.equal(a.data.card_debts[0].amount,800);
  assert.equal(a.data.reservations[0].amount,1000);
  assert.equal(b.data.reserve_hkd,2780);
  assert.equal(b.data.card_debts[0].amount,0);
  assert.equal(b.data.holdings.find(x=>x.currency==='GBP').amount,70);
  assert.equal(b.data.holdings.find(x=>x.currency==='EUR'&&x.label==='Citi GW').amount,220);
  assert.equal(fundingChecks([jan,feb]).get(feb.id).status,'balanced');
});
test('known card debt cannot be overpaid or refunded as if it were additional cash',async()=>{
  const projection=row('2027-01',{opening_holdings:[],opening_card_debts:[{label:'WeWa',amount:50}],opening_hkd:1000,
    actions:[action('CREDIT','WeWa','HKD',10),action('CARD_REFUND','WeWa','HKD',20),action('REPAY','WeWa','HKD',50)]});
  assert.equal(projectFX([projection])[0].fxPlanStatus,'invalid');
  const packet=JSON.stringify({protocol:'workie-transfer',version:1,batch_id:crypto.randomUUID(),operations:[{op:'ADD',entity:'fx_projection',data:projection.data}]});
  await assert.rejects(()=>prepareBatch(emptyLedger(),packet),/repayments or refunds exceed/);
});
test('AI import rejects invented payment labels; explicit reviewed registry permits flexible instruments',async()=>{
  const {prepareAIWithRates}=await import('../nextgen/ai-preparation.mjs');
  const projection=row('2027-01',{opening_holdings:[],opening_card_debts:[],opening_hkd:1000,actions:[action('PAY','Citi GW hotel','HKD',50)]});
  const packet=ops=>JSON.stringify({protocol:'workie-transfer',version:1,batch_id:crypto.randomUUID(),operations:ops});
  const scope={modules:new Set(['fx'])};
  await assert.rejects(()=>prepareAIWithRates(emptyLedger(),packet([{op:'ADD',entity:'fx_projection',data:projection.data}]),scope),/agreed FX payment methods/);
  projection.data.actions[0].method='Custom card';
  const result=await prepareAIWithRates(emptyLedger(),packet([{op:'ADD',entity:'fx_plan',data:{description:'Confirmed methods',payment_methods:['Custom card']}},{op:'ADD',entity:'fx_projection',data:projection.data}]),scope);
  assert.equal(projectFX(result.next.records)[0].data.reserve_hkd,950);
});
