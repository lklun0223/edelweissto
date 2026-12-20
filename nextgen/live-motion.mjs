import {move,permitsMotion,replaceMotion,stopMotion} from './interaction.mjs';

const indicators=new WeakMap();
/** A persistent surface travels between real controls; it is never a data source. */
export function selectionIndicator(host,target,className='workie-selection-indicator') {
  if(!host||!target||!host.isConnected)return;
  let indicator=indicators.get(host);
  if(!indicator){indicator=document.createElement('span');indicator.className=className;indicator.setAttribute('aria-hidden','true');host.prepend(indicator);indicators.set(host,indicator);}
  const bounds=host.getBoundingClientRect(),box=target.getBoundingClientRect();
  if(!box.width||!box.height)return;
  const from=indicator.dataset.ready?{transform:getComputedStyle(indicator).transform,width:getComputedStyle(indicator).width,height:getComputedStyle(indicator).height}:null;
  const next={transform:`translate(${box.left-bounds.left+host.scrollLeft}px,${box.top-bounds.top+host.scrollTop}px)`,width:box.width+'px',height:box.height+'px'};
  if(indicator.style.transform===next.transform&&indicator.style.width===next.width&&indicator.style.height===next.height)return;
  stopMotion(indicator,'indicator');Object.assign(indicator.style,next);indicator.dataset.ready='true';
  if(from)move(indicator,'indicator',[from,next]);
}

/** Read/Edit/Create retain their title and monetary anchors through the change. */
export function morphSurface(node,change,focus) {
  const selectors=['[data-motion-anchor=title]','[data-motion-anchor=money]'];
  const anchors=selectors.map(selector=>node.querySelector(selector)?.getBoundingClientRect());
  stopMotion(node,'morph');change();
  selectors.forEach((selector,i)=>{
    const target=node.querySelector(selector),old=anchors[i];if(!target||!old||!old.width)return;
    const next=target.getBoundingClientRect();
    move(target,'morph',[{translate:`${old.left-next.left}px ${old.top-next.top}px`,scale:Math.min(1.15,old.width/Math.max(1,next.width))+'',transformOrigin:'left top'},{translate:'none',scale:'1',transformOrigin:'left top'}]);
  });
  for(const child of node.children)if(!child.querySelector('[data-motion-anchor]'))replaceMotion(child);
  focus?.()?.focus({preventScroll:true});
}

export function workspaceArrival(content,direction=1) {
  move(content,'navigate',[{translate:direction*20+'px 0',opacity:.62},{translate:'none',opacity:1}]);
  const heading=document.querySelector('#ng-page-title');
  move(heading,'navigate',[{translate:direction*14+'px 0'},{translate:'none'}]);
}
export function landingArrival(surface) {
  if(!permitsMotion())return;
  move(surface,'landing',[{translate:'0 18px',scale:'.986'},{translate:'none',scale:'1'}]);
  const brand=surface.querySelector('.ng-landing-brand h1');
  move(brand,'landing',[{translate:'0 28px',clipPath:'inset(100% 0 0)'},{translate:'none',clipPath:'inset(0)'}]);
  move(surface.querySelector('.ng-landing-brand p'),'cascade',[{translate:'0 14px',opacity:.3},{translate:'none',opacity:1}],{delay:110});
  surface.querySelectorAll('.ng-landing-actions>.ng-button').forEach((button,i)=>
    move(button,'cascade',[{translate:'0 22px',scale:'.97'},{translate:'none',scale:'1'}],{delay:170+i*100}));
}
export function waterfallArrival(instrument) {
  instrument.querySelectorAll('.v3-chart-block,.v3-structure-block').forEach(block=>
    move(block,'waterfall',[{translate:'0 6px'},{translate:'none'}]));
}

/** Connect the compact entry sheet to the full dialog without cropping its content. */
export function dialogTransform(dialog,from) {
  const to=dialog.getBoundingClientRect();
  const scale=Math.max(.90,Math.min(1,from.width/to.width,from.height/to.height));
  const offset=Math.max(-10,Math.min(10,from.top+from.height/2-to.top-to.height/2));
  move(dialog,'morph',[
    {translate:`0 ${offset}px`,scale:String(scale)},
    {translate:'none',scale:'1'},
  ]);
}
