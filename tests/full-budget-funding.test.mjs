import test from 'node:test';
import assert from 'node:assert/strict';
import {fundingPosition,planPosition,travelCapacity,applyTripScenario} from '../nextgen/product-finance.mjs';
import {allocationView} from '../nextgen/allocation-view.mjs';

const trip={id:'trip',entity:'trip',data:{status:'PLANNED'}};
const budgetRows=[{id:'living',data:{}},{id:'deposit',data:{}},{id:'trip-cost',data:{trip_id:'trip'}}];
const model={budgetRows,expected:5704600,available:4600,approved:5700000,missing:0,recordedPaid:2281499,tripPaid:0,
  obligations:[
    {id:'living',category:'HOUSING',cents:3656765,paid:1281499,paymentIds:[],refundIds:[]},
    {id:'deposit',category:'HOUSING',cents:0,paid:1000000,paymentIds:[],refundIds:[],
      refundable:{full:true,remaining:0,remainingHkd:0,paidHkd:1000000,heldHkd:1000000,totalHkd:1000000,refundedHkd:0,expectedNetHkd:0,nonRefundableHkd:0}},
    {id:'trip-cost',category:'OTHERS',cents:1974214,paid:0,paymentIds:[],refundIds:[]},
  ]};

test('reported 101.3% regression: all payments consume the same funding envelope',()=>{
  const position=fundingPosition(model);
  assert.equal(position.gross,7912478);
  assert.equal(position.total,5630979);
  assert.equal(position.paid,2281499);
  assert.equal(position.projected,-2207878);
  assert.equal(position.coverage.toFixed(1),'72.1');
  assert.equal(position.pool.remaining,3423101);
  assert.equal(position.funding.rows.reduce((sum,row)=>sum+row.expected,0),3423101);
  assert.equal(position.funding.rows.reduce((sum,row)=>sum+row.gap,0),2207878);
  assert.equal(position.netCost,6912478);
  assert.equal(position.expectedRefund,1000000);
  assert.equal(planPosition(model).expectedPosition,-233664);
  const trips=travelCapacity(model,[trip]);
  assert.equal(trips.expectedAfter,position.projected);
  assert.equal(trips.tripsGross,1974214);
});
test('fully paid deposit and an unpaid deposit both reduce eventual cost, not upfront funding needs',()=>{
  const next=structuredClone(model);
  next.obligations[1].cents=50000;
  next.obligations[1].refundable.remainingHkd=50000;
  next.obligations[1].refundable.remaining=50000;
  const position=fundingPosition(next);
  assert.equal(position.gross,7962478);
  assert.equal(position.expectedRefund,1050000);
  assert.equal(position.netCost,6912478);
  assert.equal(position.projected,-2257878);
  next.obligations[1].refundable.heldHkd=null;
  assert.equal(fundingPosition(next).netCost,null);
});
test('paid-in-full budget still has meaningful coverage; missing historic payment does not report 100%',()=>{
  const item={id:'living',category:'HOUSING',cents:0,paid:10000,paymentIds:[],refundIds:[]};
  const next={...model,obligations:[item],budgetRows:[budgetRows[0]],expected:8000,available:8000,approved:0,recordedPaid:10000};
  assert.equal(fundingPosition(next).coverage,80);
  assert.equal(fundingPosition(next).projected,-2000);
  assert.equal(fundingPosition({...next,recordedPaid:null}).coverage,null);
});
test('the waterfall uses only remaining funds for unpaid costs; deposit refunds do not become cash early',()=>{
  const state={records:[trip]};
  const position=fundingPosition(model,state);
  const chart=allocationView(position,{classifiedPreview:true});
  assert.equal(chart.total,7912478);
  assert.equal(chart.rows.reduce((sum,row)=>sum+row.paid,0),2281499);
  assert.equal(chart.rows.reduce((sum,row)=>sum+row.expected,0),3423101);
  assert.equal(chart.rows.reduce((sum,row)=>sum+row.gap,0),2207878);
  assert.equal(chart.rows.find(row=>row.id==='REFUNDABLE').paid,1000000);
  const excluded=applyTripScenario(model,{records:[trip]},new Set(['trip']));
  assert.equal(fundingPosition(excluded).gross,5938264);
  assert.equal(fundingPosition(excluded).projected,-233664);
});
