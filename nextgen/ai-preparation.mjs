import {parseWtp,previewWtp,aiImportRegistry} from './wtp.mjs';
import {clone,prepareAIImport,today} from './ledger.mjs';
import {rateRequirements} from './rates.mjs';
import {createFXService} from './automatic-fx.mjs';
// Resolve only validated currency/date dependencies. This provisional ledger is
// disposable; opening a review never writes financial records or batch history.
export async function prepareAIWithRates(ledger,text,{service}={}){
  const batch=parseWtp(text,{asOf:today(),ai:true});
  const diff=previewWtp(batch,(entity,id)=>{
    const row=ledger.records.find(item=>item.id===id&&item.entity===entity);
    return row?{revision:row.revision,data:row.data}:null;
  });
  const proposed=clone(ledger),aliases=new Map();
  batch.operations.forEach((op,index)=>{if(op.local_ref)aliases.set(op.local_ref,'wtp:'+batch.batch_id+':'+(index+1));});
  diff.forEach((change,index)=>{
    const id=change.op==='ADD'?'wtp:'+batch.batch_id+':'+(index+1):change.record_id;
    const data=clone(change.after);
    for(const key of aiImportRegistry[change.entity].references){
      const resolve=value=>typeof value==='string'&&value.startsWith('$ref:')?aliases.get(value.slice(5))??value:value;
      if(Array.isArray(data[key]))data[key]=data[key].map(resolve);else if(data[key])data[key]=resolve(data[key]);
    }
    const row={id,entity:change.entity,revision:1,data};
    const existing=proposed.records.findIndex(item=>item.id===id);
    if(existing<0)proposed.records.push(row);else proposed.records[existing]=row;
  });
  service??=createFXService({getLedger:()=>ledger});
  const retrieval=await service.refresh({ledger:proposed});
  const prepared=await prepareAIImport(ledger,text);
  prepared.references=rateRequirements(prepared.next).map(item=>({currency:item.currency,date:item.date,planning:item.planning,
    rate:item.rate,lookup:retrieval.find(row=>row.item.currency===item.currency&&row.item.date===item.date)?.status??'cached'}));
  return prepared;
}

export const referenceFingerprint=ledger=>JSON.stringify(rateRequirements(ledger).map(item=>
  [item.currency,item.date,item.planning,item.rate?.rate,item.rate?.date,item.rate?.source]));
