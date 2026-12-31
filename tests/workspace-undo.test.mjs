import test from 'node:test';
import assert from 'node:assert/strict';
import {undoEntry,invertUndo} from '../nextgen/workspace-undo.mjs';

test('atomic reversal preserves unrelated records and consumed import IDs',()=>{
  const before={revision:10,records:[{id:'a',entity:'budget_item',revision:1,data:{amount:20}}],
    settings:{theme:'light'},batches:[]};
  const after={...before,revision:11,records:[
    {id:'a',entity:'budget_item',revision:2,data:{amount:40}},
    {id:'b',entity:'expense',revision:1,data:{budget_item_id:'a',amount:10}},
  ],batches:[{id:'batch'}]};
  const patch=undoEntry(before,after,'AI Import');
  const reverted=invertUndo(after,patch,'undo',11);
  assert.equal(reverted.records[0].data.amount,20);
  assert.equal(reverted.records.length,1);
  assert(reverted.records[0].revision>after.records[0].revision);
  assert.deepEqual(reverted.batches,after.batches);
  const restored=invertUndo({...reverted,revision:12,settings:{theme:'dark'}},patch,'redo',12);
  assert.deepEqual(restored.records.map(row=>row.data),after.records.map(row=>row.data));
  assert.equal(restored.settings.theme,'dark');
  assert.throws(()=>invertUndo({...after,revision:12},patch,'undo',11),/elsewhere/);
  assert.throws(()=>invertUndo({...after,records:[{...after.records[0],data:{amount:60}},after.records[1]]},
    patch,'undo',11),/elsewhere/);
  assert.equal(undoEntry(before,{...after,attachments:{file:'changed'}},'Attach document'),null);
});
