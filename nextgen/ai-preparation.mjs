import {parseWtp,previewWtp,aiAddIds,resolveProposalLinks,aiRecordModule,TransferValidationError,costPaymentLink,linkablePayment,fxAIFields} from './wtp.mjs';
import {clone,prepareAIImport,today} from './ledger.mjs';
import {rateRequirements} from './rates.mjs';
import {createFXService} from './automatic-fx.mjs';
// Resolve only validated currency/date dependencies. This provisional ledger is
// disposable; opening a review never writes financial records or batch history.
export async function prepareAIWithRates(ledger,text,{service,scope,modules=scope&&scope!=='all'?new Set([scope==='subsidy'?'finance':scope]):null,intent='both',selection,links=selection}={}){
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
  const proposedById=new Map(proposed.records.map(row=>[row.id,row]));
  const added=new Set(ids.filter(Boolean));
  const moduleOf=(change,index)=>aiRecordModule(proposedById.get(ids[index]??change.record_id),proposedById,modules);
  for(const [index,change] of diff.entries()){
    const before=identity.get(change.record_id);
    const reject=message=>{throw new TransferValidationError('$.operations['+index+']',message,
      {entity:change.entity,recordId:change.record_id,label:change.after.description});};
    const module=moduleOf(change,index),paymentScope=module==='budget'||module==='trips';
    const linkExisting=paymentScope&&linkablePayment(before)&&selection?.has(before.id);
    if(modules&&(!modules.has(module)||before&&!linkExisting&&!modules.has(aiRecordModule(before,identity,modules))))
      reject('This record is outside the selected modules.');
    if(intent!=='both'&&intent!==change.op.toLowerCase())reject('This operation is outside the requested intent.');
    if(change.op==='UPDATE'&&selection&&!selection.has(change.record_id))reject('Select this record before updating it.');
    const operation=batch.operations[index],fields=operation.data??operation.changes;
    if(change.entity==='fx_projection'){
      const parts=Object.hasOwn(fields,'actions')?fields.actions:Object.hasOwn(fields,'spending')?
        fields.spending.flatMap(method=>method.items??[]):[];
      for(const entry of parts){
        if(!entry.budget_record_id)continue;
        const cost=proposedById.get(entry.budget_record_id);
        if(!cost||!['budget_item','trip_budget_item'].includes(cost.entity))
          reject('Planned spending must link to an existing Budget or Trip cost, not a parent trip or guessed ID.');
        if(Object.hasOwn(fields,'actions')&&links&&!links.has(cost.id)&&!added.has(cost.id))
          reject('Include the linked cost in the funding plan sharing scope.');
      }
      if(Array.isArray(change.after.actions)&&!Object.hasOwn(fields,'actions')&&['holdings','spending','planned_eur','reserve_hkd','opening_eur','fx_cost_hkd','exchange_allocations','funding_in','funding_out'].some(key=>Object.hasOwn(fields,key)))
        reject('This month uses actions. Change the actions rather than calculated balances.');
    }
    if(module==='fx'&&change.entity==='balance'&&Object.keys(fields).some(key=>!Object.hasOwn(fxAIFields('balance'),key)))
      reject('FX holdings are independent of account links.');
    const paymentLink=costPaymentLink(proposedById.get(ids[index]??change.record_id),proposedById);
    if(paymentScope&&paymentLink&&links&&(Object.hasOwn(fields,'budget_item_id')||Object.hasOwn(fields,'related_id'))){
      const allowed=id=>links.has(id)||added.has(id);
      if(!allowed(paymentLink)||change.after.kind==='REFUND'&&!allowed(change.after.related_id))
        reject('Include the linked cost and original payment in the sharing scope.');
    }
    if(paymentScope&&paymentLink&&change.entity==='expense'&&change.after.type!=='SPECIAL')
      reject('A linked actual payment must be a Special expense.');
    if(paymentLink&&linkExisting&&before.data.trip_id&&before.data.trip_id!==proposedById.get(paymentLink)?.data.trip_id)
      reject('Choose a cost belonging to the payment’s existing trip.');
    if(paymentScope&&paymentLink&&change.after.kind==='SECURITY_PAYMENT'&&
      proposedById.get(paymentLink)?.data.kind!=='SECURITY_DEPOSIT')
      reject('Choose a refundable deposit for this payment.');
  }
  if(diff.length&&diff.every((change,index)=>moduleOf(change,index)==='fx'))return prepareAIImport(ledger,text);
  service??=createFXService({getLedger:()=>ledger});
  const retrieval=await service.refresh({ledger:proposed});
  const prepared=await prepareAIImport(ledger,text);
  prepared.references=rateRequirements(prepared.next).map(item=>({currency:item.currency,date:item.date,planning:item.planning,
    rate:item.rate,lookup:retrieval.find(row=>row.item.currency===item.currency&&row.item.date===item.date)?.status??'cached'}));
  return prepared;
}

export const referenceFingerprint=ledger=>JSON.stringify(rateRequirements(ledger).map(item=>
  [item.currency,item.date,item.planning,item.rate?.rate,item.rate?.date,item.rate?.source]));
