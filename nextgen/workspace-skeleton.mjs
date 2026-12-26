export const missingAmountLabel='No saved amount';
export function unrecordedValue(h,tr){
  return h('span',{class:'ng-skeleton-line ng-unrecorded',role:'img','aria-label':tr(missingAmountLabel),title:tr(missingAmountLabel)});
}

// Placeholders describe pending regions. Callers own the request and replace the
// placeholder on completion, so cached/local content never waits for animation.
export function workspaceSkeleton(h,layout,label){
  const line=(width,height)=>h('i',{class:'ng-skeleton-line',style:'--skeleton-width:'+width+';--skeleton-height:'+height});
  const rows=(count=3)=>Array.from({length:count},(_,index)=>
    h('div',{class:'ng-skeleton-row'},h('div',{},line(['62%','73%','54%'][index%3],'.74rem'),line('34%','.53rem')),
      line('3.2rem','.72rem')));
  const panel=(className,...children)=>h('div',{class:'ng-skeleton-panel '+className},...children);
  const figures=(count)=>h('div',{class:'ng-skeleton-figures'},...Array.from({length:count},()=>h('div',{},line('65%','.54rem'),line('80%','1.25rem'))));
  const chart=()=>h('div',{class:'ng-skeleton-chart'},...[19,57,23,19,15,33,6].map((height,index)=>
    h('i',{style:'--height:'+height+'%;--base:'+index*7+'%'})));
  const positionRow=(support=false)=>h('div',{class:'ng-skeleton-metric'},
    h('div',{class:'ng-skeleton-row'},line('64%','.85rem'),line('7rem','1.85rem')),
    support?h('div',{class:'ng-skeleton-help'},line('35%','.62rem'),line('4.7rem','.7rem')):null);
  const layouts={
    home:()=>[panel('ng-skeleton-position',line('9rem','1.2rem'),positionRow(true),
        h('div',{class:'ng-skeleton-period'},line('85%','.8rem')),
        h('div',{class:'ng-skeleton-position-figures'},positionRow(true),positionRow(),positionRow(),positionRow(),positionRow(true))),
      panel('ng-skeleton-waterfall',h('div',{class:'ng-skeleton-row'},line('9rem','1.2rem'),line('4.8rem','1.45rem')),
        line('26%','.67rem'),line('75%','.72rem'),line('47%','.65rem'),chart(),figures(3))],
    records:()=>[panel('ng-skeleton-board',figures(3),figures(3)),
      panel('ng-skeleton-list',line('6.5rem','.8rem'),...rows(5)),panel('ng-skeleton-detail',line('52%','1.45rem'),...rows(3))],
    prep:()=>[panel('',line('7.5rem','.86rem'),...rows(4)),panel('',line('6rem','.85rem'),chart())],
    settings:()=>[panel('',...rows(5)),panel('ng-skeleton-detail',line('44%','1.25rem'),...rows(3))],
    rates:()=>[line('9rem','.78rem')],
    map:()=>[line('25%','1rem'),line('54%','1rem'),line('37%','1rem')],
    'rate-history':()=>[h('div',{class:'ng-skeleton-trend'},
      h('div',{class:'ng-skeleton-axis'},line('2rem','.6rem'),line('2rem','.6rem'),line('2rem','.6rem')),
      h('div',{},h('div',{class:'ng-skeleton-trace'},h('i',{})),figures(3))),
      line('8rem','.72rem'),line('100%','.35rem')],
    review:()=>[panel('',...rows(2))],
    recovery:()=>rows(),
  };
  return h('div',{class:'ng-skeleton','data-layout':layout,role:'status'},
    h('span',{class:'ng-screen-reader'},label),
    h('div',{class:'ng-skeleton-geometry','aria-hidden':'true'},...(layouts[layout]??layouts.recovery)()));
}
