// Revision checks keep local reversals separate from sync and backup restore.
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const excludedRoots=new Set(['revision','audit','records','settings','batches','checkpoints','reference_rates']);
const preferences=new Set(['theme','money_display','language']);
const snapshot=row=>row&&structuredClone(row);

export function undoEntry(before,after,label){
  if([...new Set([...Object.keys(before),...Object.keys(after)])].some(key=>
    !excludedRoots.has(key)&&!equal(before[key],after[key])))return null;
  const left=new Map(before.records.map((row,index)=>[row.id,{row,index}]));
  const right=new Map(after.records.map((row,index)=>[row.id,{row,index}]));
  const records=[...new Set([...left.keys(),...right.keys()])].flatMap(id=>{
    const from=left.get(id),to=right.get(id);
    return equal(from?.row,to?.row)?[]:[{id,before:snapshot(from),after:snapshot(to)}];
  });
  const settings=[...new Set([...Object.keys(before.settings),...Object.keys(after.settings)])]
    .filter(key=>!preferences.has(key)&&!equal(before.settings[key],after.settings[key]));
  if(settings.includes('timer'))return null;
  return {label,records,settings:settings.map(key=>({key,before:structuredClone(before.settings[key]),after:structuredClone(after.settings[key])}))};
}

export function invertUndo(ledger,entry,direction,expectedRevision){
  if(ledger.revision!==expectedRevision)throw Error('Records changed elsewhere. Review before undoing changes.');
  const next=structuredClone(ledger);
  const [source,target]=direction==='undo'?['after','before']:['before','after'];
  const current=new Map(ledger.records.map(row=>[row.id,row]));
  const comparable=row=>row&&{...row,revision:undefined};
  for(const {id,...patch} of entry.records)
    if(!equal(comparable(current.get(id)),comparable(patch[source]?.row)))throw Error('Records changed elsewhere. Review before undoing changes.');
  for(const {key,...patch} of entry.settings){
    if(!equal(ledger.settings[key],patch[source]))throw Error('Records changed elsewhere. Review before undoing changes.');
    if(patch[target]===undefined)delete next.settings[key];else next.settings[key]=structuredClone(patch[target]);
  }
  const affected=new Set(entry.records.map(row=>row.id));
  next.records=next.records.filter(row=>!affected.has(row.id));
  const restored=entry.records.filter(patch=>patch[target]).sort((a,b)=>a[target].index-b[target].index);
  for(const patch of restored){
    const {row,index}=patch[target];
    next.records.splice(index,0,{...structuredClone(row),revision:Math.max(row.revision,current.get(row.id)?.revision??0,expectedRevision)+1});
  }
  return next;
}
