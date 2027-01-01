import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyLedger} from '../nextgen/ledger.mjs';
import {createSnapshotSync,makeHead,projectSync} from '../nextgen/sync-snapshot.mjs';
import {latestModification} from '../nextgen/sync-shared.mjs';

const day='2025-03-01T08:00:00.000Z',cloudAt='2025-03-10T08:00:00.000Z';
const workspace=(side)=>{
  const ledger=emptyLedger();
  ledger.revision=2;
  ledger.records=[{id:'trip-'+side,entity:'trip',revision:1,data:{description:'Trip '+side}},
    {id:'cost-'+side,entity:'trip_budget_item',revision:1,data:{
      trip_id:'trip-'+side,description:'Cost '+side,amount:100,currency:'HKD',priority:'MEDIUM',category:'FOOD',
    }}];
  ledger.audit=[{at:day,changes:[{entity:'trip',before:null,after:ledger.records[0].data}]}];
  return ledger;
};
async function build(){
  const device=workspace('device'),cloud=workspace('cloud');
  let current=device,head={...await makeHead(projectSync(cloud),new Set(),1),modifiedAt:cloudAt};
  const backups=[],events=[],store=new Map();
  const transport={owner:'isolated-owner',read:()=>structuredClone(head),
    async write(expected,next,fresh){
      await fresh();
      assert.equal(head.revision,expected.revision);
      assert.equal(head.operationId,expected.operationId);
      events.push('write');head={...next,modifiedAt:cloudAt};
    }};
  const storage={load:key=>store.get(key),save:(key,value)=>store.set(key,value)};
  const repository={read:()=>structuredClone(current),
    async commit(revision,next,reason,options){
      assert.equal(current.revision,revision);
      if(options.verifyRecovery){events.push('backup');backups.push(structuredClone(current));}
      events.push('commit');current={...structuredClone(next),revision:revision+1};
      return current;
    },
    async backup(revision,copy){
      assert.equal(current.revision,revision);
      events.push('backup');backups.push(structuredClone(copy));
    }};
  return {engine:createSnapshotSync(transport,storage,repository),device,cloud,events,backups,
    current:repository.read,head:transport.read,bump:()=>{head={...head,revision:head.revision+1};},
    editDevice(change){change(current);current.revision++;},
    async publish(rows){head={...await makeHead(rows,new Set(),head.revision+1),modifiedAt:cloudAt};}};
}

test('divergent first sync requires whole-version consent and preserves cloud links on local replacement',async()=>{
  const fixture=await build(),plan=await fixture.engine.preview();
  assert.equal(plan.needsVersionChoice,true);
  assert.equal(plan.conflicts.length,0);
  assert.equal(plan.deviceModifiedAt,day);
  assert.equal(plan.cloudModifiedAt,cloudAt);
  await assert.rejects(fixture.engine.apply(plan,{consent:true}),/confirm/);
  await assert.rejects(fixture.engine.replace(plan,'cloud'),/confirm/);
  await fixture.engine.replace(plan,'cloud',{consent:true});
  assert.deepEqual(fixture.events,['backup','commit']);
  const current=fixture.current();
  assert.deepEqual(current.records.map(row=>row.id),['cost-cloud','trip-cloud']);
  assert.equal(current.records[0].data.trip_id,current.records[1].id);
  assert.deepEqual(fixture.backups[0].records,fixture.device.records);
  assert.equal(fixture.head().revision,1);
});

test('cloud replacement backs up the whole previous cloud and refuses stale previews',async()=>{
  const fixture=await build(),stale=await fixture.engine.preview();
  fixture.bump();
  await assert.rejects(fixture.engine.replace(stale,'device',{consent:true}),/cloud changed/);
  assert.deepEqual(fixture.events,[]);
  const current=await fixture.engine.preview();
  await fixture.engine.replace(current,'device',{consent:true});
  assert.deepEqual(fixture.events,['backup','write']);
  assert.deepEqual(fixture.backups[0].records.map(row=>row.id),['cost-cloud','trip-cloud']);
  const rows=new Map(JSON.parse(fixture.head().payload).rows);
  assert(rows.has('record/trip-device'));
  assert(!rows.has('record/trip-cloud'));
  assert(JSON.parse(fixture.head().payload).deleted.includes('record/trip-cloud'));
  assert.deepEqual(fixture.current().records,fixture.device.records);
  assert.equal((await fixture.engine.preview()).needsVersionChoice,false);
});

test('last modification ignores preference-only and sync bookkeeping events',()=>{
  const ledger=workspace('device');
  ledger.audit.push({at:cloudAt,changes:[],settings_before:{theme:'light'},settings_after:{theme:'dark'}});
  assert.equal(latestModification(ledger),day);
  ledger.audit.push({at:cloudAt,changes:[],data_at:'2025-02-20T10:00:00.000Z'});
  assert.equal(latestModification(ledger),'2025-02-20T10:00:00.000Z');
});

test('compatible changes still sync automatically and concurrent device edits block replacement',async()=>{
  const fixture=await build();
  const original=await fixture.engine.preview();
  fixture.editDevice(ledger=>{ledger.records[0].data.note='A more recent edit';});
  await assert.rejects(fixture.engine.replace(original,'cloud',{consent:true}),/device changed/);
  assert.deepEqual(fixture.events,[]);
  await fixture.engine.replace(await fixture.engine.preview(),'cloud',{consent:true});
  fixture.editDevice(ledger=>{ledger.records.find(row=>row.entity==='trip').data.note='Local edit';});
  fixture.cloud.records.find(row=>row.entity==='trip_budget_item').data.amount=125;
  await fixture.publish(projectSync(fixture.cloud));
  const plan=await fixture.engine.preview();
  assert.equal(plan.needsVersionChoice,false);
  await fixture.engine.apply(plan,{consent:true});
  assert.equal(fixture.current().records.find(row=>row.entity==='trip').data.note,'Local edit');
  assert.equal(fixture.current().records.find(row=>row.entity==='trip_budget_item').data.amount,125);
});

test('trip exclusion, re-inclusion and independent changes sync by trip without changing payments',async()=>{
  const fixture=await build();
  await fixture.engine.replace(await fixture.engine.preview(),'cloud',{consent:true});
  fixture.editDevice(ledger=>{
    ledger.records.find(row=>row.entity==='trip').data.status='PLANNED';
    ledger.settings.trip_scenario={'trip-cloud':true};
  });
  const originalRecords=fixture.current().records;
  const upload=await fixture.engine.preview();
  assert.equal(upload.needsVersionChoice,false);
  await fixture.engine.apply(upload,{consent:true});
  let rows=new Map(JSON.parse(fixture.head().payload).rows);
  assert.equal(rows.get('trip_scenario/trip-cloud'),true);
  // An independent exclusion on the other device and re-inclusion here
  // must not overwrite each other, including explicit false.
  fixture.editDevice(ledger=>{ledger.settings.trip_scenario['trip-cloud']=false;});
  rows.set('trip_scenario/trip-other',true);
  await fixture.publish(rows);
  const merge=await fixture.engine.preview();
  assert.equal(merge.conflicts.length,0);
  await fixture.engine.apply(merge,{consent:true});
  assert.deepEqual(fixture.current().settings.trip_scenario,{'trip-cloud':false,'trip-other':true});
  assert.deepEqual(fixture.current().records.map(row=>row.data),originalRecords.map(row=>row.data));
  rows=new Map(JSON.parse(fixture.head().payload).rows);
  assert.equal(rows.get('trip_scenario/trip-cloud'),false);
  assert.equal(rows.get('trip_scenario/trip-other'),true);
  // A cloud-side toggle is downloaded to the existing workspace.
  rows.set('trip_scenario/trip-cloud',true);
  await fixture.publish(rows);
  await fixture.engine.apply(await fixture.engine.preview(),{consent:true});
  assert.equal(fixture.current().settings.trip_scenario['trip-cloud'],true);
});
