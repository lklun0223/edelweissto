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
export function move(node,role,frames,{delay=0,duration,easing,paused=false}={}) {
  if(!node)return;
  stopMotion(node,role);
  if(!permitsMotion()||!node.isConnected||typeof node.animate!=='function')return;
  let active=motions.get(node);
  if(!active){active=new Map();motions.set(node,active);}
  const defaults=timing(role);
  const animation=node.animate(frames,{...defaults,duration:duration??defaults.duration,easing:easing??defaults.easing,delay,fill:delay?'backwards':'none'});
  if(paused){animation.pause();animation.currentTime=0;}
  animation.id='workie-'+role;
  active.set(role,animation);
  animation.finished.catch(()=>{}).finally(()=>{if(active.get(role)===animation)active.delete(role);});
  return animation;
}
export const replaceMotion=node=>move(node,'replace',[{opacity:.72,translate:'0 3px'},{opacity:1,translate:'none'}]);
export const slideMotion=(node,direction)=>move(node,'slide',[
  {translate:direction*10+'px 0'},{translate:'none'},
]);

export function positionActionPopup(trigger,panel){
  const rect=trigger.getBoundingClientRect(),win=trigger.ownerDocument.defaultView;
  const viewport=win.visualViewport;
  const edge=8,gap=5,left=(viewport?.offsetLeft??0)+edge,top=(viewport?.offsetTop??0)+edge;
  const right=left+(viewport?.width??trigger.ownerDocument.documentElement.clientWidth)-2*edge;
  const bottom=top+(viewport?.height??trigger.ownerDocument.documentElement.clientHeight)-2*edge;
  if(rect.bottom<=top||rect.top>=bottom)return false;
  const maxWidth=Math.max(0,right-left);
  const minWidth=Math.min(maxWidth,160);
  panel.style.maxInlineSize=maxWidth+'px';
  panel.style.minInlineSize=minWidth+'px';
  const height=panel.scrollHeight+panel.offsetHeight-panel.clientHeight;
  const below=Math.max(0,bottom-rect.bottom-gap),above=Math.max(0,rect.top-top-gap);
  const flip=Math.max(height,44)>below&&above>below;
  panel.style.maxBlockSize=(flip?above:below)+'px';
  const width=Math.max(panel.offsetWidth,minWidth);
  const aligned=panel.dataset.align==='start'?rect.left:rect.right-width;
  const x=Math.min(Math.max(left,aligned),right-width);
  const y=flip?Math.max(top,rect.top-gap-panel.offsetHeight):Math.min(bottom-panel.offsetHeight,rect.bottom+gap);
  panel.style.setProperty('--menu-left',x+'px');
  panel.style.setProperty('--menu-top',y+'px');
  panel.style.left=x+'px';
  panel.style.top=y+'px';
  return true;
}

export function installControlMotion(doc) {
  const selector=':is(#nextgen-workspace,#ng-editor,.ng-workie-surface,.ng-search-dialog,#ng-mobile-navigation) :is(button,summary):not(:disabled)';
  let pressed;
  doc.addEventListener('keydown',event=>{
    if(!['Enter',' '].includes(event.key)||!event.target.matches(selector)||event.repeat)return;
    pressed=event.target;pressed.dataset.keyPress='';
  });
  const release=()=>{if(pressed)delete pressed.dataset.keyPress;pressed=null;};
  doc.addEventListener('keyup',release);
  doc.addEventListener('focusout',release);
  const opened=()=>doc.querySelectorAll('details[data-action-menu][open]');
  const position=(menu,panel)=>{
    if(!positionActionPopup(menu.querySelector('summary'),panel))menu.open=false;
  };
  doc.addEventListener('toggle',event=>{
    const menu=event.target;
    if(!menu.matches?.('details[data-action-menu]'))return;
    const panel=menu.querySelector(':scope > [popover]');
    if(!panel?.showPopover)return;
    if(menu.open&&menu.isConnected){
      if(!panel.matches(':popover-open'))panel.showPopover();
      position(menu,panel);
      doc.defaultView.requestAnimationFrame(()=>{if(menu.open&&panel.matches(':popover-open'))position(menu,panel);});
    }
    else if(panel.matches(':popover-open'))panel.hidePopover();
  },true);
  const reposition=event=>{
    for(const menu of opened()){
      const panel=menu.querySelector(':scope > [popover]:popover-open');
      if(panel&&(!(event.target instanceof doc.defaultView.Node)||!panel.contains(event.target)))position(menu,panel);
    }
  };
  doc.addEventListener('scroll',reposition,true);
  doc.defaultView.addEventListener('resize',reposition);
  doc.defaultView.visualViewport?.addEventListener('resize',reposition);
  doc.defaultView.visualViewport?.addEventListener('scroll',reposition);

  doc.addEventListener('pointerdown',event=>{
    for(const menu of opened())if(!menu.contains(event.target))menu.open=false;
  });

  doc.addEventListener('keydown',event=>{
    const menu=event.target.closest('details[data-action-menu]');
    if(!menu)return;
    const trigger=menu.querySelector('summary');
    if(event.key==='Escape'&&menu.open){
      event.preventDefault();event.stopPropagation();
      menu.open=false;trigger.focus({preventScroll:true});
      return;
    }
    const navigation=['ArrowDown','ArrowUp','Home','End'];
    if(!navigation.includes(event.key)||event.target.matches('select,input,textarea'))return;
    const panel=menu.querySelector(':scope > [popover]');
    if(!panel)return;
    const items=[...panel.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled)')];
    if(!items.length)return;
    event.preventDefault();
    if(!menu.open){
      menu.open=true;
      panel.showPopover();
      position(menu,panel);
    }
    const index=items.indexOf(event.target),last=items.length-1;
    const next=event.key==='Home'?0:event.key==='End'?last:event.key==='ArrowUp'?
      index<=0?last:index-1:index>=last?0:index+1;
    items[next].focus();
  },true);
  doc.addEventListener('click',event=>{
    const command=event.target.closest('details[data-action-menu] button:not(:disabled)');
    if(!command)return;
    const parentDialog=command.closest('dialog'),menu=command.closest('details[data-action-menu]');
    queueMicrotask(()=>{
      const front=[...doc.querySelectorAll('dialog[open]')].at(-1)??null;
      if(front===parentDialog){
        menu.open=false;
        if(menu.contains(doc.activeElement))menu.querySelector('summary').focus({preventScroll:true});
      }
    });
  });


  if(CSS.supports('interpolate-size: allow-keywords')&&CSS.supports('selector(details::details-content)'))return;
  doc.documentElement.dataset.workieDetailsFallback='';
  const pending=new WeakMap();
  doc.addEventListener('click',event=>{
    const summary=event.target.closest('summary');
    if(!summary?.closest('#nextgen-workspace,#ng-editor,.ng-workie-surface')||summary.parentElement.hasAttribute('data-action-menu')||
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
