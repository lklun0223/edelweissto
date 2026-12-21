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

export function workspaceTransitions({content,heading,masthead,navigation,onFinish,onError}) {
  const doc=content.ownerDocument,html=doc.documentElement,win=doc.defaultView;
  const motion=win.matchMedia('(prefers-reduced-motion: reduce)');
  const regions=[content,heading];
  let active=null;
  const offsets=['--workie-page-top','--workie-page-bottom','--workie-page-old-top','--workie-heading-old-top'];
  const clear=run=>{
    if(active!==run)return;
    active=null;
    delete html.dataset.workiePageTransition;
    delete html.dataset.workiePageFallback;
    for(const property of offsets)html.style.removeProperty(property);
  };
  function commit(run){
    if(active!==run||run.committed)return;
    run.committed=true;
    run.reveal=run.update(true);
  }
  function reveal(run){
    const play=run.reveal;
    run.reveal=null;
    play?.();
  }
  function cancel({finish=false}={}){
    const run=active;
    if(!run)return;
    try{if(finish)commit(run);}
    catch(error){onError(error);}
    finally{
      clear(run);
      run.native?.skipTransition();
      for(const animation of run.animations)animation.cancel();
      reveal(run);
      if(finish)onFinish();
    }
  }
  function chromeInsets(){
    const top=Math.max(0,masthead.getBoundingClientRect().bottom);
    const dock=navigation.getBoundingClientRect();
    const bottom=dock.height&&dock.top>=top?Math.max(0,win.innerHeight-dock.top):0;
    return [top,bottom];
  }
  function startNative(run,direction){
    const previousTop=regions.map(region=>region.getBoundingClientRect().top);
    const previousInsets=chromeInsets();
    html.dataset.workiePageTransition=direction>0?'forward':'backward';
    run.native=doc.startViewTransition(()=>{
      if(active!==run)return;
      commit(run);
      const nextInsets=chromeInsets();
      [...nextInsets.map((inset,i)=>Math.max(inset,previousInsets[i])),
        ...regions.map((region,i)=>previousTop[i]-region.getBoundingClientRect().top)]
        .forEach((value,i)=>html.style.setProperty(offsets[i],value+'px'));
    });
    // Skipping capture still runs the update. Only an update failure is a navigation error.
    void run.native.ready.then(()=>{if(active===run)reveal(run);},()=>{});
    void run.native.updateCallbackDone.catch(onError);
    void run.native.finished.catch(()=>{}).then(()=>end(run));
  }
  function end(run){
    if(active!==run)return;
    clear(run);
    reveal(run);
    onFinish();
  }
  async function fallback(run,direction){
    const style=win.getComputedStyle(html);
    const duration=parseFloat(style.getPropertyValue('--workie-time-navigate'));
    const travel=parseFloat(style.getPropertyValue('--workie-page-travel'))*direction;
    const easing=style.getPropertyValue('--workie-curve-move').trim();
    const phase=(id,frames,fraction)=>{
      run.animations=regions.map(region=>{
        const animation=region.animate(frames,{duration:duration*fraction,easing,fill:'both'});
        animation.id=id;
        return animation;
      });
      return Promise.all(run.animations.map(animation=>animation.finished));
    };
    html.dataset.workiePageFallback='';
    try{
      // Keep the outgoing page live until it has visibly moved, then swap at partial opacity.
      await phase('workie-page-out',[{opacity:1,transform:'none'},{opacity:.4,transform:`translateX(${-travel}px)`}],.45);
      if(active!==run)return;
      for(const animation of run.animations)animation.cancel();
      commit(run);
      const incoming=phase('workie-page-in',[
        {opacity:.4,transform:`translateX(${travel}px)`,clipPath:direction>0?'inset(0 0 0 4%)':'inset(0 4% 0 0)'},
        {opacity:1,transform:'none',clipPath:'inset(0)'},
      ],.55);
      reveal(run);
      await incoming;
    }catch(error){
      if(active!==run)return;
      if(error.name!=='AbortError')onError(error);
      try{commit(run);}catch(updateError){onError(updateError);}
    }finally{
      for(const animation of run.animations)animation.cancel();
      end(run);
    }
  }
  motion.addEventListener('change',()=>{if(motion.matches)cancel({finish:true});});
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)cancel({finish:true});});
  return {
    get running(){return active!==null;},
    cancel,
    start(update,direction) {
      if(!direction||motion.matches||doc.hidden){update(false)?.();return;}
      const run={update,committed:false,animations:[],native:null,reveal:null};
      active=run;
      if(typeof doc.startViewTransition==='function'&&CSS.supports('view-transition-name:workie-page')){
        try{startNative(run,direction);return;}
        catch{delete html.dataset.workiePageTransition;}
      }
      if(typeof content.animate==='function')void fallback(run,direction);
      else {commit(run);end(run);}
    },
  };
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
export function waterfallArrival(instrument,{paused=false}={}) {
  const animate=(column,selector,role,frames,delay)=>move(column.querySelector(selector),role,frames,{delay,paused});
  const columns=[...instrument.querySelectorAll('.v3-chart-category')];
  return [
    ...columns.flatMap((column,index)=>{
      const delay=index*45;
      return [
        animate(column,'.v3-chart-block,.v3-structure-block','waterfall',
          [{clipPath:'inset(100% 0 0)',translate:'0 12px'},{clipPath:'inset(0)',translate:'none'}],delay),
        animate(column,'.v3-chart-link','cascade',[{opacity:0},{opacity:.72}],85+delay),
        animate(column,'.v3-chart-caption','cascade',[{translate:'0 8px',opacity:.3},{translate:'none',opacity:1}],100+delay),
      ];
    }),
    move(instrument.querySelector('.v3-insight'),'morph',
      [{translate:'0 16px',clipPath:'inset(0 0 20% 0)',opacity:.35},{translate:'none',clipPath:'inset(0)',opacity:1}],
      {delay:190,paused}),
  ].filter(Boolean);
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
