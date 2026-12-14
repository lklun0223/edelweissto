import {stageZeroLedger} from './p4-fixture.mjs';
import {prepareAIImport,today} from './ledger.mjs';
import {planningModel,travelFunding} from './product-finance.mjs';
import {valuationLedger} from './rates.mjs';
import {sundayHistory} from './weekly-settlement.mjs';

const fixture=[
  {key:'poland-trip',group:'poland',verb:'Update',title:'Trip details',type:'Trip',
    compare:[['Trip notes','Keep coach reservations flexible.','Add a rail check-in reminder and keep coach reservations flexible.']]},
  {key:'poland-rail',group:'poland',verb:'Update',title:'Gdańsk to Kraków',type:'Itinerary stage · Train',
    compare:[['Departure · 28 Mar, Europe/Warsaw','21:10','21:30 · Estimated'],
      ['Arrival · 29 Mar, Europe/Warsaw','02:10','02:10 · Unchanged']]},
  {key:'poland-cost',group:'poland',verb:'Update',title:'Flights, rail and coach',type:'Planned expenditure',
    compare:[['Planned amount','HKD 3,175.00','HKD 3,355.00']]},
  {key:'moravia-trip',group:'moravia',verb:'Add',title:'Trip details',type:'Trip',
    detail:'Vienna · Brno · Olomouc · 7–9 May 2027'},
  {key:'moravia-train',group:'moravia',verb:'Add',title:'Vienna to Brno',type:'Itinerary stage · Train',depends:'moravia-trip',
    detail:'7 May, 17:10–18:42 · Local times · Estimated'},
  {key:'moravia-stay',group:'moravia',verb:'Add',title:'Stay in Brno',type:'Itinerary stage · Stay',depends:'moravia-trip',
    detail:'7–8 May · Check-in and departure times pending'},
  {key:'moravia-coach',group:'moravia',verb:'Add',title:'Brno to Olomouc',type:'Itinerary stage · Coach',depends:'moravia-trip',
    detail:'8 May · Times pending · Simplified connection'},
  {key:'moravia-cost',group:'moravia',verb:'Add',title:'Rail and coach allowance',type:'Planned expenditure',depends:'moravia-trip',
    detail:'HKD 740.00 · Transport'},
];

function sampleProjection(current,selection) {
  const {records}=current;
  const trip=records.find(row=>row.id==='poland');
  const cost=records.find(row=>row.id==='poland-transport');
  const updates= {
    'poland-trip':{op:'UPDATE',entity:'trip',record_id:trip.id,expected_revision:trip.revision,
      changes:{note:trip.data.note+' Add a rail check-in reminder.'}},
    'poland-cost':{op:'UPDATE',entity:'trip_budget_item',record_id:cost.id,expected_revision:cost.revision,
      changes:{amount:3355}},
    'moravia-trip':{op:'ADD',entity:'trip',local_ref:'moravia',
      data:{description:'Moravian rail weekend',destination:'Vienna · Brno · Olomouc',start_date:'2027-05-07',end_date:'2027-05-09',status:'PLANNED'}},
    'moravia-cost':{op:'ADD',entity:'trip_budget_item',
      data:{description:'Rail and coach allowance',trip_id:'$ref:moravia',amount:740,currency:'HKD',category:'TRANSPORT',priority:'MEDIUM'}},
  };
  const operations=fixture.filter(row=>selection.has(row.key)&&updates[row.key]).map(row=>updates[row.key]);
  // Stage cards illustrate the review only. The existing Workie contract can validate and
  // project ordinary trip and planned expenditure records, without persisting either.
  if(!operations.length)return Promise.resolve({next:current});
  return prepareAIImport(current,JSON.stringify({protocol:'workie-transfer',version:1,
    batch_id:'0fda45c3-1936-4356-8ca6-22671446cdad',operations}));
}

function position(ledger){
  const model=planningModel(ledger,sundayHistory(ledger.settings).at(-1),today(),valuationLedger(ledger));
  const funding=travelFunding(model,ledger.records.filter(row=>row.entity==='trip'));
  return {remaining:funding.tripsOutstanding,cash:model.available};
}

export function mountItineraryReviewSample({h,button,amount,setStage,back,close}) {
  const current=stageZeroLedger();
  const prior=position(current);
  const selected=new Set(fixture.map(row=>row.key));
  const boxes=new Map(), articles=new Map();
  let revision=0;
  const status=h('span',{class:'p4-import-status',role:'status'});
  const balance=h('dl',{class:'p4-import-totals'});
  const error=h('p',{class:'p4-import-error',role:'alert'});
  const confirm=button('Confirm sample selection',finish,'primary');
  const heading=(name,body)=>h('div',{class:'ng-ai-heading'},h('h3',{tabindex:'-1'},name),h('p',{class:'ng-caption'},body));
  const selectionBar=h('div',{class:'p4-import-selection'},status,h('span',{},'Sample · no records saved'));
  const groups=h('div',{class:'p4-import-groups'});
  for(const [id,title,summary] of [
    ['poland','Baltic to the Tatras','Existing trip · Gdańsk, Kraków and Zakopane'],
    ['moravia','Moravian rail weekend','New trip · Vienna, Brno and Olomouc'],
  ]) {
    const group=h('section',{class:'p4-import-group','aria-label':title},
      h('header',{},h('h4',{},title),h('p',{},summary),
        id==='moravia'?h('p',{},'Stages and costs require this new trip.'):null));
    for(const row of fixture.filter(row=>row.group===id)) {
      const select=h('input',{type:'checkbox',checked:true,'data-sample-change':row.key});
      boxes.set(row.key,select);
      select.addEventListener('change',()=>{
        if(select.checked)selected.add(row.key);
        else{
          selected.delete(row.key);
          for(const item of fixture)if(item.depends===row.key)selected.delete(item.key);
        }
        void update();
      });
      const label=h('label',{},select,h('span',{},h('strong',{},row.title),h('small',{},row.type)),
        h('span',{class:'ng-change-badge','data-operation':row.verb.toUpperCase()},row.verb));
      const content=h('div',{class:'p4-import-card-detail'},
        row.detail?h('p',{},row.detail):null,
        ...(row.compare??[]).map(([name,before,after])=>h('div',{class:'p4-import-compare'},
          h('span',{},name),h('div',{},h('small',{},'Before'),h('b',{},before)),
          h('div',{},h('small',{},'After'),h('b',{},after)))),
        row.depends?h('p',{class:'p4-import-dependency',hidden:true},'Select the new trip to include this change.'):null);
      const article=h('article',{class:'p4-import-card','data-change':row.key},label,content);
      articles.set(row.key,article);
      group.append(article);
    }
    groups.append(group);
  }
  const summary=h('section',{class:'p4-import-impact','aria-label':'Financial impact'},
    h('h4',{},'Financial impact'),balance,
    h('p',{},'Planning changes only. No payment records are included.'));
  const review=h('section',{class:'p4-itinerary-review'},
    heading('Review itinerary changes','Review trip details, journey stages and planned costs before confirming.'),
    selectionBar,summary,groups,error);
  function finish(){
    const count=selected.size;
    setStage('done',h('section',{class:'p4-itinerary-review'},
      heading('Sample review complete',count+' '+(count===1?'change was':'changes were')+' selected. Your ledger keeps its existing records.')),
      [button('Done',()=>void close(),'primary')]);
  }
  async function update(){
    const token=++revision;
    for(const row of fixture){
      const blocked=Boolean(row.depends&&!selected.has(row.depends));
      const active=selected.has(row.key);
      const box=boxes.get(row.key);
      box.checked=active;
      box.disabled=blocked;
      const article=articles.get(row.key);
      article.toggleAttribute('data-excluded',!active);
      article.toggleAttribute('data-blocked',blocked);
      const dependency=article.querySelector('.p4-import-dependency');
      if(dependency)dependency.hidden=!blocked;
    }
    status.textContent=selected.size+' of '+fixture.length+' selected';
    confirm.textContent='Confirm '+selected.size+' sample '+(selected.size===1?'change':'changes');
    confirm.disabled=true;
    error.textContent='';
    try {
      const {next}=await sampleProjection(current,new Set(selected));
      if(token!==revision||!review.isConnected)return;
      const after=position(next);
      balance.replaceChildren(
        h('div',{},h('dt',{},'Trip obligations'),h('dd',{},amount(prior.remaining,'HKD'),' → ',amount(after.remaining,'HKD'))),
        h('div',{},h('dt',{},'Available cash'),h('dd',{},prior.cash===after.cash?'No change':amount(after.cash,'HKD'))));
      confirm.disabled=!selected.size;
    } catch(issue) {
      if(token===revision)error.textContent=issue.message;
    }
  }
  setStage('review',review,[button('Back to paste',back),confirm]);
  void update();
}
