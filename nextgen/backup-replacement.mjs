import {clone,validateRelations} from './ledger.mjs';
import {importRegistry} from './wtp.mjs';
import {inspectBackup,exportLedger} from './repository.mjs';
import {withTransferHistory} from './backup-merge.mjs';
import {equal} from './sync-shared.mjs';
import {isWorkRecord} from './work-data.mjs';
import {projectSync,makeHead} from './sync-snapshot.mjs';

const weeklySettings=['sunday_savings','weekly_openings','weekly_observations','weekly_settlements',
  'weekly_observation_history','weekly_formula_incomes','weekly_formula_expenses'];
const exchangeSettings=['scenario','scenarios','departure_date','return_date','arrival_time','exchange_journey','planning_basis',
  'manual_eur_rate','auto_fx'];
const isTripCost=row=>row.entity==='trip_budget_item'||row.entity==='budget_item'&&Boolean(row.data.trip_id);
const includes={
  all:()=>true,
  budget:row=>row.entity==='budget_item'&&!row.data.trip_id,
  trips:row=>row.entity==='trip'||isTripCost(row),
  weekly:row=>row.entity==='expense'&&!row.data.trip_id&&!row.data.budget_item_id&&!row.data.rule_id&&!row.data.related_id||
    row.entity==='cash_event'&&row.data.kind==='INCOME'&&!row.data.related_id&&!row.data.work_income_id&&!row.data.trip_id,
  work:isWorkRecord,
};
export const scopeLabels={all:'Complete workspace data',budget:'Vienna Budget items',trips:'Trip plans and planned costs',
  weekly:'Weekly balances, income and expenses',work:'Work records'};
export function replacementScopes(snapshot) {
  return !Object.hasOwn(snapshot,'scope')?['all','budget','trips','weekly','work']:
    snapshot.scope==='work'?['work']:[];
}

function copyProvenance(next,incoming,rows) {
  const source=incoming.legacy;
  if(!source||!rows.some(row=>row.origin))return;
  const version=source.migrationVersion??1,key=version+':'+source.sourceHash;
  if(!next.legacy)next.legacy=clone(source);
  const legacy=next.legacy;
  if(legacy.sourceHash!==source.sourceHash||(legacy.migrationVersion??1)!==version) {
    (legacy.derivationSources??={})[key]={raw:source.raw,hash:source.sourceHash,version};
    for(const row of rows)if(row.origin&&!row.origin.sourceKey)row.origin.sourceKey=key;
  }
  Object.assign(legacy.derivationSources??={},clone(source.derivationSources??{}));
  for(const [id,ids] of Object.entries(source.selectively_seen??{}))
    (legacy.selectively_seen??={})[id]=[...new Set([...(legacy.selectively_seen[id]??[]),...ids])];
}

function checkRemovedLinks(next,removed) {
  const check=(value,label)=>{
    if(removed.has(value))throw Error(label+' still refers to a record this replacement would remove. Include the dependency or use Merge.');
  };
  for(const row of next.records) {
    const label=row.data.description||row.id;
    for(const key of importRegistry[row.entity]?.references??[]) {
      const value=row.data[key];
      for(const id of Array.isArray(value)?value:[value])check(id,label);
    }
    check(row.representedBy,label);
  }
  for(const [end,value] of Object.entries(next.settings.weekly_formula_incomes??{}))
    for(const id of value?.included??[])check(id,'Weekly income for '+end);
  for(const event of next.settings.exchange_journey?.events??[])check(event.tripId,'Journey history');
}

function updateSettings(next,incoming,scope,ids) {
  // Complete backups cover all optional financial data collections. A
  // scoped Work export has no authority over those collections.
  const keys=scope==='all'?[...weeklySettings,...exchangeSettings]:scope==='weekly'?weeklySettings:[];
  for(const key of keys) {
    if(Object.hasOwn(incoming.settings,key))next.settings[key]=clone(incoming.settings[key]);
    else delete next.settings[key];
  }
  const classes=next.settings.legacy_expense_classes??{};
  const imported=incoming.settings.legacy_expense_classes??{};
  for(const id of ids){
    if(Object.hasOwn(imported,id))Object.defineProperty(classes,id,{value:imported[id],writable:true,enumerable:true,configurable:true});
    else delete classes[id];
  }
  if(Object.keys(classes).length)next.settings.legacy_expense_classes=classes;
  else delete next.settings.legacy_expense_classes;
}

export async function previewReplacement(current,incoming,scope) {
  if(!replacementScopes(incoming).includes(scope))throw Error('This file does not cover the selected replacement scope.');
  const covers=includes[scope],next=clone(current);
  const before=new Map(current.records.map(row=>[row.id,row]));
  const imported=clone(incoming.records.filter(covers));
  const incomingIds=new Set(imported.map(row=>row.id));
  const targeted=current.records.filter(covers);
  const removed=new Set(targeted.filter(row=>!incomingIds.has(row.id)).map(row=>row.id));
  const highest=new Map();
  for(const entry of current.audit)for(const change of entry.changes??[])
    highest.set(change.record_id,Math.max(highest.get(change.record_id)??0,change.previous_revision??0,change.revision??0));
  next.attachments??={};
  copyProvenance(next,incoming,imported);
  const counts=new Map();
  const module=row=>importRegistry[row.entity]?.module??row.entity;
  const bump=(row,key)=>{
    const name=module(row);
    if(!counts.has(name))counts.set(name,{existing:0,incoming:0,retained:0,added:0,updated:0,removed:0,final:0});
    counts.get(name)[key]++;
  };
  const changes=[];
  for(const row of current.records){
    bump(row,'existing');
    if(!covers(row))bump(row,'retained');
    if(removed.has(row.id)){bump(row,'removed');changes.push({op:'Remove',before:row});delete next.attachments[row.id];}
  }
  for(const row of imported){
    bump(row,'incoming');
    const old=before.get(row.id);
    if(old&&(!covers(old)||old.entity!==row.entity))throw Error('An incoming record ID belongs to another record type or scope on this device: '+row.id);
    const file=incoming.attachments?.[row.id];
    const unchanged=old&&equal({...old,revision:0},{...row,revision:0})&&
      next.attachments[row.id]===file&&current.settings.legacy_expense_classes?.[row.id]===incoming.settings.legacy_expense_classes?.[row.id];
    if(unchanged){row.revision=old.revision;bump(row,'retained');}
    else {
      row.revision=Math.max(row.revision,old?.revision??0,highest.get(row.id)??0,current.revision)+1;
      bump(row,old?'updated':'added');changes.push({op:old?'Update':'Add',before:old,after:row});
    }
    delete next.attachments[row.id];
    if(file)Object.defineProperty(next.attachments,row.id,{value:file,enumerable:true,writable:true,configurable:true});
  }
  const byId=new Map(imported.map(row=>[row.id,row]));
  next.records=current.records.flatMap(row=>removed.has(row.id)?[]:byId.get(row.id)??row);
  next.records.push(...imported.filter(row=>!before.has(row.id)));
  updateSettings(next,incoming,scope,new Set([...targeted.map(row=>row.id),...incomingIds]));
  next.batches=withTransferHistory(current,incoming);
  checkRemovedLinks(next,removed);
  validateRelations(next);
  const currentRows=projectSync(current),projected=projectSync(next);
  const pending=new Set(current.replacementDeletes??[]);
  for(const key of currentRows.keys())if(!projected.has(key))pending.add(key);
  next.replacementDeletes=[...pending].filter(key=>!projected.has(key));
  if(!next.replacementDeletes.length)delete next.replacementDeletes;
  // Preflight the most conservative local sync envelope. A later cloud
  // conflict or larger combined workspace still uses the existing review.
  await makeHead(projected,new Set(next.replacementDeletes??[]),1);
  await inspectBackup(JSON.stringify(await exportLedger(next)));
  for(const row of next.records)bump(row,'final');
  return {next,counts:[...counts],changes,scope,existing:current.records.length,incoming:imported.length,
    final:next.records.length,changed:!equal(current,next)};
}
