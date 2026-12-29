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
