import {move,permitsMotion,stopMotion} from './interaction.mjs';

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
  const before=node.getBoundingClientRect();
  const anchors=selectors.map(selector=>node.querySelector(selector)?.getBoundingClientRect());
  stopMotion(node,'morph');change();
  const after=node.getBoundingClientRect();
  if(before.height&&after.height)move(node,'morph',[
    {height:before.height+'px',overflow:'clip'},{height:after.height+'px',overflow:'clip'}]);
  selectors.forEach((selector,i)=>{
    const target=node.querySelector(selector),old=anchors[i];if(!target||!old||!old.width)return;
    const next=target.getBoundingClientRect();
    move(target,'morph',[{translate:`${old.left-next.left}px ${old.top-next.top}px`,scale:Math.min(1.15,old.width/Math.max(1,next.width))+'',transformOrigin:'left top'},{translate:'none',scale:'1',transformOrigin:'left top'}]);
  });
  for(const [i,child] of [...node.children].entries())if(!child.querySelector('[data-motion-anchor]'))
    move(child,'morph',[{translate:'0 12px',clipPath:'inset(0 0 12% 0)'},{translate:'none',clipPath:'inset(0)'}],{delay:Math.min(i*25,75)});
  focus?.()?.focus({preventScroll:true});
}

export function workspaceArrival(content,direction=1) {
  move(content,'navigate',[{translate:direction*42+'px 0',clipPath:direction>0?'inset(0 0 0 4%)':'inset(0 4% 0 0)'},{translate:'none',clipPath:'inset(0)'}]);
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
  instrument.querySelectorAll('.v3-chart-block,.v3-structure-block').forEach((block,i)=>
    move(block,'waterfall',[{clipPath:'inset(100% 0 0)',translate:'0 12px'},{clipPath:'inset(0)',translate:'none'}],{delay:i*45}));
  instrument.querySelectorAll('.v3-chart-caption').forEach((caption,i)=>
    move(caption,'cascade',[{translate:'0 8px',opacity:.3},{translate:'none',opacity:1}],{delay:100+i*45}));
  move(instrument.querySelector('.v3-insight'),'morph',[{translate:'0 16px',clipPath:'inset(0 0 20% 0)'},{translate:'none',clipPath:'inset(0)'}],{delay:190});
}
