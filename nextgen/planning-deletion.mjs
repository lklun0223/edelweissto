import {importRegistry} from './wtp.mjs';
import {validateRelations} from './ledger.mjs';

const costs=new Set(['budget_item','trip_budget_item']);
const planning=new Set(['trip','itinerary_stage',...costs]);
const movements=new Set(['expense','cash_event','bill_payment','savings_deposit','income_entry','account_transfer']);
const referencedIds=row=>(importRegistry[row.entity]?.references??[]).flatMap(field=>row.data[field]??[]);

export function planningDeletion(ledger,record) {
  const current=ledger.records.find(row=>row.id===record.id&&row.entity===record.entity);
  if(!current||current.revision!==record.revision)throw Error('This record changed. Reopen it before deleting.');
  if(!planning.has(current.entity))throw Error('Choose a Trip, planned cost or itinerary stage.');
  const owned=current.entity==='trip'?ledger.records.filter(row=>row.data.trip_id===current.id):[];
  const stages=owned.filter(row=>row.entity==='itinerary_stage');
  const linkedCosts=owned.filter(row=>costs.has(row.entity));
  const targets=new Set([current.id,...stages.map(row=>row.id),...linkedCosts.map(row=>row.id)]);
  // Inspect every saved reference, including voided and unedited legacy records.
  const references=new Map(ledger.records.map(row=>[row.id,referencedIds(row)]));
  const linked=new Set(targets);
  let changed;
  do {
    changed=false;
    for(const row of ledger.records)if(!linked.has(row.id)&&references.get(row.id).some(id=>linked.has(id))){
      linked.add(row.id);
      changed=true;
    }
  }while(changed);
  const retained=ledger.records.filter(row=>linked.has(row.id)&&!targets.has(row.id));
  const transactions=retained.filter(row=>movements.has(row.entity));
  const other=retained.filter(row=>!movements.has(row.entity));
  return {current,stages,linkedCosts,targets,transactions,other};
}

export function preparePlanningDeletion(ledger,record) {
  const plan=planningDeletion(ledger,record);
  if(plan.transactions.length||plan.other.length)
    throw Error('Review and move the linked records before deleting this plan.');
  const next=structuredClone(ledger);
  next.records=next.records.filter(row=>!plan.targets.has(row.id));
  for(const id of plan.targets)if(next.attachments)delete next.attachments[id];
  // Explicit intent also supports deletion of the last synced planning record.
  next.replacementDeletes=[...new Set([...(next.replacementDeletes??[]),...[...plan.targets].map(id=>'record/'+id)])];
  // The repository applies its existing revision, audit, sync and restore checks.
  validateRelations(next);
  return next;
}
