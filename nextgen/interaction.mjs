export const actionIcons=Object.freeze({
  budget:'Plus',payment:'Banknote',subsidy:'BadgePercent',expense:'ReceiptText',
  income:'CircleArrowDown',trip:'MapPinPlus',export:'Share2',import:'ClipboardPaste',
  history:'History',calendar:'CalendarDays',students:'UsersRound',timer:'Timer',
  appearance:'Palette',dates:'CalendarRange',backup:'ArchiveRestore',rates:'ArrowLeftRight',
  sync:'RefreshCw',migration:'Database',transfer:'ArrowDownUp',funds:'Wallet',
});

export const permitsMotion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
const curveByRole={flip:'move',slide:'arrive',morph:'move',reflow:'move',expand:'arrive',
  indicator:'move',press:'move',theme:'arrive',cascade:'arrive',
  hover:'move',enter:'arrive',exit:'leave',reorder:'move',navigate:'arrive',number:'arrive',progress:'arrive',replace:'arrive',landing:'arrive',waterfall:'arrive'};
const motions=new WeakMap();
function timing(role) {
  const style=getComputedStyle(document.documentElement);
  return {duration:parseFloat(style.getPropertyValue('--workie-time-'+role)),
    easing:style.getPropertyValue('--workie-curve-'+curveByRole[role]).trim()};
}
export function stopMotion(node,role) {
  motions.get(node)?.get(role)?.cancel();
}
export function move(node,role,frames,{delay=0,duration,easing}={}) {
  if(!node)return;
  stopMotion(node,role);
  if(!permitsMotion()||!node.isConnected)return;
  let active=motions.get(node);
  if(!active){active=new Map();motions.set(node,active);}
  const defaults=timing(role);
  const animation=node.animate(frames,{...defaults,duration:duration??defaults.duration,easing:easing??defaults.easing,delay,fill:delay?'backwards':'none'});
  animation.id='workie-'+role;
  active.set(role,animation);
  animation.finished.catch(()=>{}).finally(()=>{if(active.get(role)===animation)active.delete(role);});
  return animation;
}
export const replaceMotion=node=>move(node,'replace',[{opacity:.72,translate:'0 3px'},{opacity:1,translate:'none'}]);
export const slideMotion=(node,direction)=>move(node,'slide',[
  {translate:direction*40+'px 0',clipPath:'inset(0 0 0 3%)'},{translate:'none',clipPath:'inset(0)'},
]);

export function installControlMotion(doc) {
  const selector=':is(#nextgen-workspace,#ng-editor,.ng-workie-surface,#ng-mobile-navigation) button:not(:disabled)';
  let pressed;
  doc.addEventListener('keydown',event=>{
    if(!['Enter',' '].includes(event.key)||!event.target.matches(selector)||event.repeat)return;
    pressed=event.target;pressed.dataset.keyPress='';
  });
  const release=()=>{if(pressed)delete pressed.dataset.keyPress;pressed=null;};
  doc.addEventListener('keyup',release);
  doc.addEventListener('focusout',release);

  if(CSS.supports('interpolate-size: allow-keywords')&&CSS.supports('selector(details::details-content)'))return;
  doc.documentElement.dataset.workieDetailsFallback='';
  const pending=new WeakMap();
  doc.addEventListener('click',event=>{
    const summary=event.target.closest('summary');
    if(!summary?.closest('#nextgen-workspace,#ng-editor,.ng-workie-surface')||
      event.target.closest('button,a,input')||!permitsMotion())return;
    const details=summary.parentElement,before=details.getBoundingClientRect().height;
    const open=!(pending.get(details)?.open??details.open);
    event.preventDefault();
    stopMotion(details,'expand');
    details.open=false;
    const closed=details.getBoundingClientRect().height;
    details.open=true;
    summary.setAttribute('aria-expanded',String(open));
    const next={open};
    pending.set(details,next);
    const finish=()=>{
      if(pending.get(details)!==next)return;
      pending.delete(details);details.open=open;summary.removeAttribute('aria-expanded');
    };
    requestAnimationFrame(()=>{
      if(pending.get(details)!==next)return;
      const target=open?details.getBoundingClientRect().height:closed;
      const animation=move(details,'expand',[{height:before+'px',overflow:'clip'},{height:target+'px',overflow:'clip'}]);
      if(animation)void animation.finished.then(finish,()=>{});else finish();
    });
  });
}

export function resizePanel(node,previousHeight) {
  stopMotion(node,'expand');
  if(!permitsMotion()||!node.isConnected)return;
  const height=node.getBoundingClientRect().height;
  if(Math.abs(previousHeight-height)<2||Math.max(previousHeight,height)>innerHeight*.75)return;
  return move(node,'expand',[{height:previousHeight+'px',overflow:'clip'},{height:height+'px',overflow:'clip'}]);
}

const activeNumbers=new WeakMap();
export const displayedNumbers=node=>activeNumbers.get(node)?.values;
export function tweenNumbers(node,from,to,draw) {
  const previous=activeNumbers.get(node);
  if(previous)cancelAnimationFrame(previous.frame);
  if(!permitsMotion()||!from) {
    activeNumbers.delete(node);draw(to);return;
  }
  from=previous?.values??from;
  const time=performance.now(),duration=timing('number').duration,state={frame:0,values:from};
  const step=now=>{
    if(!node.isConnected){activeNumbers.delete(node);return;}
    const progress=permitsMotion()?Math.max(0,Math.min(1,(now-time)/duration)):1,eased=1-(1-progress)**3;
    state.values=Object.fromEntries(Object.entries(to).map(([key,value])=>[
      key,Number.isFinite(value)&&Number.isFinite(from[key])?
        Math.round(from[key]+(value-from[key])*eased):value,
    ]));
    draw(state.values);
    if(progress<1)state.frame=requestAnimationFrame(step);
    else activeNumbers.delete(node);
  };
  activeNumbers.set(node,state);
  draw(from);
  state.frame=requestAnimationFrame(step);
}

export function adaptiveChrome(doc,win) {
  const body=doc.body;
  const html=doc.documentElement;
  const masthead=doc.querySelector('#nextgen-workspace > .ng-masthead');
  const title=doc.getElementById('ng-page-title');
  const dock=doc.getElementById('ng-mobile-navigation');
  let frame=0;
  const viewport=win.visualViewport;
  let restingWidth=0,restingHeight=0;
  function update() {
    frame=0;
    const header=masthead?.getBoundingClientRect();
    const titleBox=title?.getBoundingClientRect();
    const dockBox=dock?.getBoundingClientRect();
    const dockSize=dockBox?.height??0;
    const focused=doc.activeElement?.matches('input:not([type=checkbox]):not([type=radio]), select, textarea, [contenteditable=true]');
    if(!focused||win.innerWidth!==restingWidth) {
      restingWidth=win.innerWidth;restingHeight=win.innerHeight;
    }
    const keyboard=focused&&viewport&&viewport.scale<=1.05&&
      Math.max(restingHeight-win.innerHeight,win.innerHeight-viewport.height-viewport.offsetTop)>90;
    const obscured=viewport&&viewport.scale<=1.05&&!keyboard?
      Math.max(0,win.innerHeight-viewport.height-viewport.offsetTop):0;
    const stuck=win.scrollY>8;
    body.toggleAttribute('data-workie-keyboard',Boolean(keyboard));
    body.toggleAttribute('data-workie-stuck',stuck);
    const chromeBottom=Math.max(header?.bottom??0,win.innerWidth>=1181?dockBox?.bottom??0:0);
    body.toggleAttribute('data-workie-compact',Boolean(stuck&&titleBox&&titleBox.top<=chromeBottom));
    html.style.setProperty('--workie-header-height',(header?.height??0)+'px');
    html.style.setProperty('--workie-dock-height',dockSize+'px');
    html.style.setProperty('--workie-viewport-bottom',obscured+'px');
  }
  function queue() {
    if(!frame)frame=win.requestAnimationFrame(update);
  }
  win.addEventListener('scroll',queue,{passive:true});
  win.addEventListener('resize',queue,{passive:true});
  viewport?.addEventListener('resize',queue,{passive:true});
  viewport?.addEventListener('scroll',queue,{passive:true});
  doc.addEventListener('focusin',queue);
  doc.addEventListener('focusout',queue);
  if(typeof win.ResizeObserver==='function') {
    const observer=new win.ResizeObserver(queue);
    for(const node of [masthead,title,dock])if(node)observer.observe(node);
  }
  queue();
  return ()=>{
    body.removeAttribute('data-workie-compact');
    body.removeAttribute('data-workie-stuck');
    queue();
  };
}
