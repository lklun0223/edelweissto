import {parseWtp,previewWtp,aiAddIds,resolveProposalLinks,aiRecordModule,fxAccountIds,TransferValidationError} from './wtp.mjs';
import {clone,prepareAIImport,today} from './ledger.mjs';
import {rateRequirements} from './rates.mjs';
import {createFXService} from './automatic-fx.mjs';
// Resolve only validated currency/date dependencies. This provisional ledger is
// disposable; opening a review never writes financial records or batch history.
export async function prepareAIWithRates(ledger,text,{service,scope}={}){
  const batch=parseWtp(text,{asOf:today(),ai:true});
  if(ledger.batches.some(row=>row.id===batch.batch_id))return prepareAIImport(ledger,text);
  const identity=new Map(ledger.records.map(row=>[row.id,row]));
  const diff=previewWtp(batch,(entity,id)=>{
    const row=identity.get(id);
    return row?.entity===entity?row:null;
  },{ai:true,lookupIdentity:id=>identity.get(id)});
  const ids=aiAddIds(batch,id=>identity.get(id));
  const aliases=new Map(batch.operations.flatMap((operation,index)=>operation.local_ref?[[operation.local_ref,ids[index]]]:[]));
  const proposed=clone(ledger);
  const indexes=new Map(proposed.records.map((row,index)=>[row.id,index]));
  diff.forEach((change,index)=>{
    const id=ids[index]??change.record_id;
    resolveProposalLinks(change,batch.operations[index],aliases,ids[index]);
    const existing=indexes.get(id);
    if(existing===undefined)proposed.records.push({id,entity:change.entity,revision:1,data:change.after});
    else proposed.records[existing]={...proposed.records[existing],data:change.after};
  });
  const accounts=fxAccountIds(proposed.records);
  const outside=diff.findIndex(change=>aiRecordModule({entity:change.entity,data:change.after},accounts)!=='fx');
  if(scope==='fx'&&outside!==-1){
    const change=diff[outside];
    throw new TransferValidationError('$.operations['+outside+'].entity',
      'FX Management accepts allocation, monthly projection, actual exchange, and snapshots of linked FX accounts. Open the matching module for other records.',
      {entity:change.entity,recordId:change.record_id,label:change.after.description});
  }
  if(diff.length&&outside===-1)return prepareAIImport(ledger,text);
  service??=createFXService({getLedger:()=>ledger});
  const retrieval=await service.refresh({ledger:proposed});
  const prepared=await prepareAIImport(ledger,text);
  prepared.references=rateRequirements(prepared.next).map(item=>({currency:item.currency,date:item.date,planning:item.planning,
    rate:item.rate,lookup:retrieval.find(row=>row.item.currency===item.currency&&row.item.date===item.date)?.status??'cached'}));
  return prepared;
}

export const referenceFingerprint=ledger=>JSON.stringify(rateRequirements(ledger).map(item=>
  [item.currency,item.date,item.planning,item.rate?.rate,item.rate?.date,item.rate?.source]));
