import {allocateFunding,allocateWaterfall} from './coverage.mjs';

/**
 * Layout on one cumulative scale. This adapts the verified ledger calculation
 * for display without recomputing which category receives money.
 */
export function allocationView(model,{classifiedPreview=false}={}) {
  const unclassified=new Set((model.funding??model.waterfall).unclassified);
  const unpriced=model.obligations.filter(item=>item.cents===null);
  const partial=classifiedPreview&&(unclassified.size>0||unpriced.length>0);
  const fullCost=Boolean(model.paidByGroup);
  const known=partial&&!fullCost?model.obligations.filter(item=>item.cents!==null&&!unclassified.has(item.id)):null;
  const actual=model.funding?(known?allocateFunding(null,null,known):model.funding):
    known?allocateWaterfall(null,known):model.waterfall;
  const projected=known?actual:model.planned;
  const rows=actual.rows.map((row,index)=>{
    const expected=model.funding?row.expected:projected.rows[index].covered;
    const grant=model.funding?row.grant:expected===null||row.covered===null?null:Math.max(0,expected-row.covered);
    if(!fullCost)return {...row,expected,grant,cost:row.target};
    const paid=model.paidByGroup.get(row.id);
    // Keep the authoritative target even when a classified preview can draw
    // only part of the plan. Unknown portions must never appear as zero.
    const target=row.target;
    const cost=paid!==null&&target!==null&&Number.isSafeInteger(paid+target)?paid+target:null;
    const allocations=target===0?{expected:0,grant:0,covered:0,gap:0}:{expected,grant};
    return {...row,...allocations,paid,cost};
  });
  const canDraw=row=>row.cost!==null&&row.cost>=0;
  const total=rows.reduce((sum,row)=>sum+(canDraw(row)?row.cost:0),0);
  const omitted=fullCost&&rows.some(row=>!canDraw(row));
  const drawable=(!actual.unclassified.length||fullCost)&&(fullCost||rows.every(canDraw))&&Number.isSafeInteger(total);
  const complete=drawable&&!partial&&!omitted;
  let start=0;
  return {complete,drawable,partial:partial||omitted,fullCost,hasNetRefunds:rows.some(row=>row.paid<0),
    unclassifiedCount:unclassified.size,unpricedCount:unpriced.length,fundingFirst:Boolean(model.funding),total:drawable?total:null,
    obligationsTotal:model.total,gross:model.gross,paid:model.paid,coverage:model.coverage,available:model.available,expectedFunding:model.expected,refundMetrics:model.refundMetrics,rows:rows.map(row=>{
    const width=drawable&&total>0&&canDraw(row)?row.cost/total*100:0;
    const result={...row,start,width,next:row.gap>0&&actual.next===row.id};
    start+=width;
    return result;
  })};
}

export function allocationFraction(row,field) {
  if(!(row.cost>0)||row[field]==null)return 0;
  // Net refunds reduce the plotted cost. A negative paid segment has no
  // height, and any funding below the net-cost baseline is clipped.
  return Math.max(0,row[field]+(field==='paid'?0:row.paid??0))/row.cost;
}

export function allocationDeltas(previous,current) {
  if(!previous.complete||!current.complete)return [];
  const transitions=[];
  for(const row of current.rows) {
    const old=previous.rows.find(item=>item.id===row.id);
    if(!old||old.cost!==row.cost||!row.cost)continue;
    const fields=current.fullCost?['paid','expected','grant']:current.fundingFirst?['expected','grant']:['covered','expected'];
    for(const field of fields) {
      if(old[field]==null||row[field]==null)continue;
      const from=allocationFraction(old,field),to=allocationFraction(row,field);
      if(from!==to)transitions.push({id:row.id,field,from,to});
    }
  }
  return transitions;
}
