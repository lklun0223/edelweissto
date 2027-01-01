import {selectionIndicator,morphSurface} from './live-motion.mjs';
import {replaceMotion} from './interaction.mjs';
import {allocationFraction} from './allocation-view.mjs';
import {refundableMetrics} from './product-finance.mjs';

// The funding instrument projects the existing allocation view onto a
// cumulative financial scale. Accounting and reconciliation stay upstream.
export function fundingInstrument({h,button,chart,amount,tr,selected,onSelect,onOpenCategory,onReviewPlan,coverageValue,empty=false,prerequisite=null}) {
  const columns=h('div',{class:'v3-chart-columns',role:'group','aria-label':tr('Funding categories')});
  const detail=h('div',{class:'v3-insight','aria-live':'polite','aria-atomic':'true'});
  const controls=[];
  let current=null;
  const known=chart.drawable&&chart.total>0&&!empty;
  const percentage=chart.coverage==null?null:new Intl.NumberFormat(
    document.querySelector('#nextgen-workspace')?.lang||document.documentElement.lang||undefined,
    {style:'percent',maximumFractionDigits:1}).formatToParts(chart.coverage/100);
  const coverageParts=chart.gross===0||!percentage?
    [{type:'literal',value:tr(chart.gross===0?'No planned costs':'Coverage unavailable')}]:percentage;
  const metrics=row=>[
    ['Estimated total cost',row.cost],['Already paid',row.paid],['Still to pay',row.target],
    ['Allocated funding',row.expected],['Unfunded',row.gap],
  ];
  const value=([label,cents])=>h('div',{},h('dt',{},tr(label)),h('dd',{'data-cents':cents??''},cents===null?h('span',{class:'workie-missing-value','aria-label':tr('Calculation needs input')},'—'):amount(cents)));
  if(empty){
    const columns=h('div',{class:'v3-chart-columns v3-structure-columns'},...chart.rows.map(row=>
      h('div',{class:'v3-chart-category','data-category':row.id},h('span',{class:'v3-chart-slot','aria-hidden':'true'},
        h('span',{class:'v3-structure-block'})),h('span',{class:'v3-chart-caption'},h('b',{},row.label),h('span',{},tr(row.name))))));
    return h('section',{class:'v3-instrument','data-state':'empty','aria-labelledby':'v3-instrument-title'},
      h('header',{class:'v3-instrument-head'},h('h2',{id:'v3-instrument-title'},tr('Funding waterfall')),
        h('p',{class:'v3-instrument-target'},h('span',{},tr('Funding coverage')),
          h('span',{class:'workie-missing-value','aria-label':tr('Coverage unavailable')},'—'))),
      h('div',{class:'v3-chart-plot','data-chart-known':'false'},columns),
      h('div',{class:'workie-section-next'},h('p',{class:'ng-caption'},tr('Add planned costs to see how your funds cover them.')),
        button(tr('Open Budget'),onReviewPlan)));
  }
  function inspect(row,{animate=false}={}) {
    if(current?.id===row.id)return;
    current=row;
    onSelect(row.id);
    controls.forEach((control,index)=>control.setAttribute('aria-pressed',String(chart.rows[index].id===row.id)));
    const readout=h('div',{class:'v3-insight-values'},
      h('p',{class:'v3-insight-name'},h('span',{'aria-hidden':'true'},row.label),tr(row.name),
        row.next?h('small',{},tr('Next threshold')):null),
      h('dl',{},...metrics(row).map(value)),
      row.id==='REFUNDABLE'&&chart.refundMetrics?
        h('dl',{class:'v3-refundable-metrics'},...refundableMetrics.map(([label,key])=>value([label,chart.refundMetrics[key]]))):null);
    const draw=()=>detail.replaceChildren(readout,button(tr(row.id==='TRIPS'?'Open Trips':row.id==='REFUNDABLE'?'Open refundable records':'Open budget category'),()=>onOpenCategory(row.id)));
    if(animate)morphSurface(detail,draw);else draw();
    const selectedControl=controls[chart.rows.indexOf(row)];
    if(columns.isConnected)selectionIndicator(columns,selectedControl,'v3-category-indicator');
    else requestAnimationFrame(()=>selectionIndicator(columns,selectedControl,'v3-category-indicator'));
  }
  for(const [index,row] of chart.rows.entries()) {
    const fill=(field,style)=>h('span',{class:'v3-chart-fill v3-chart-'+style,'data-allocation':row.id+'-'+field,
      style:'height:'+allocationFraction(row,field)*100+'%'});
    const control=h('button',{class:'v3-chart-category',type:'button','data-category':row.id,'aria-pressed':'false',
      'aria-label':tr(row.name)+'. '+tr('Estimated total cost')+' '+amount(row.cost)+'. '+tr('Still to pay')+' '+amount(row.target),
      onclick:()=>inspect(row,{animate:true}),
      onkeydown:event=>{
        const indexByKey={ArrowLeft:index-1,ArrowRight:index+1,ArrowUp:index-1,ArrowDown:index+1,Home:0,End:chart.rows.length-1};
        if(indexByKey[event.key]===undefined)return;
        event.preventDefault();
        const choice=Math.max(0,Math.min(controls.length-1,indexByKey[event.key]));
        controls[choice].focus();
        inspect(chart.rows[choice],{animate:true});
      }},
      h('span',{class:'v3-chart-slot','aria-hidden':'true',style:'--floor:'+row.start+'%;--height:'+row.width+'%;--rim:'+(row.start+row.width)+'%'},
        row.cost===0?h('span',{class:'v3-chart-zero'},amount(0)):known&&row.cost!==null&&row.width>0?h('span',{class:'v3-chart-block',
          'data-known':String(row.gap!==null),'data-unfunded':String(row.gap>0)},
          fill('expected','allocated'),fill('paid','paid')):
          row.cost===null?h('span',{class:'v3-structure-block','aria-hidden':'true'}):null,
        known&&index<chart.rows.length-1?h('span',{class:'v3-chart-link'}):null),
      h('span',{class:'v3-chart-caption','aria-hidden':'true'},h('b',{},row.label),h('span',{},tr(row.name))));
    controls.push(control);
    columns.append(control);
  }
  inspect(chart.rows.find(row=>row.id===selected)||chart.rows.find(row=>row.next)||chart.rows[0]);
  const data=h('details',{class:'v3-chart-data'},
    h('summary',{},tr('Funding data')),
    h('div',{class:'v3-chart-table'},h('table',{class:'ng-table'},
      h('caption',{},tr('Sequential budget allocation')),
      h('thead',{},h('tr',{},...['Category',...metrics(chart.rows[0]).map(([label])=>label)].map(x=>h('th',{scope:'col'},tr(x))))),
      h('tbody',{},...chart.rows.map(row=>h('tr',{},h('th',{scope:'row'},row.label+' '+tr(row.name)),
        ...metrics(row).map(([,cents])=>h('td',{},amount(cents)))))))));
  return h('section',{class:'v3-instrument','aria-labelledby':'v3-instrument-title'},
    h('header',{class:'v3-instrument-head'},h('div',{},
      h('h2',{id:'v3-instrument-title'},tr('Funding waterfall'))),
      h('p',{class:'v3-instrument-target'},h('span',{},tr('Funding coverage')),
        chart.coverage===null&&chart.gross!==0?h('span',{class:'workie-missing-value','aria-label':tr('Coverage needs input')},'—'):
          h('strong',{'data-coverage':chart.coverage},coverageValue?.(coverageParts)??coverageParts.map(part=>part.value).join('')))),
    !coverageValue&&chart.coverage>100?h('p',{class:'ng-caption'},tr('Funding surplus')+' · '+amount(chart.expectedFunding-chart.gross)):null,
    known?h('details',{class:'v3-coverage-explanation'},h('summary',{},tr('How coverage is calculated')),
      h('p',{},tr('Expected funding divided by the full estimated cost of Budget and included Trips, including recorded payments.')),
      h('p',{},amount(chart.expectedFunding)+' ÷ '+amount(chart.gross)+' × 100%'),
      h('p',{},tr('Recorded payments consume the funding plan once; only the remaining funding is allocated to unpaid costs.'))):null,
    chart.available<0?h('p',{class:'ng-caption'},tr('A cash deficit reduces the planned funding available.')):null,
    h('p',{class:'ng-caption'},tr('Paid costs and remaining funding are shown on the same total-budget scale.')),
    h('div',{class:'v3-chart-legend'},...['Already paid','Allocated funding','Unfunded'].map((label,index)=>
      h('span',{},h('i',{'aria-hidden':'true','data-swatch':String([3,0,2][index])}),tr(label)))),
    h('div',{class:'v3-chart-plot','data-chart-known':String(known)},columns,
      !known&&chart.total!==0&&!prerequisite?h('p',{class:'v3-chart-empty'},tr(chart.complete?'Add planned costs to see the waterfall.':'Complete the planned costs to calculate coverage.')):null),
    chart.partial&&!prerequisite?h('p',{class:'ng-caption'},tr('Some costs cannot be plotted. Review missing amounts, exchange rates, categories or net refunds.'),
      ' ',button(tr('Review budget'),onReviewPlan)):null,
    chart.hasNetRefunds?h('p',{class:'ng-caption'},tr('Net refunds reduce column heights. Select a category to see its recorded amounts.')):null,
    detail,data);
}
