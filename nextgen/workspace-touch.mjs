export function touchRow(row,reveal){
  let start,timer,suppressUntil=0;
  const stop=()=>{clearTimeout(timer);start=null;};
  const revealOnce=()=>{
    suppressUntil=performance.now()+450;
    stop();reveal();
  };
  row.addEventListener('pointerdown',event=>{
    stop();
    if(event.pointerType!=='touch'||!event.isPrimary)return;
    start={x:event.clientX,y:event.clientY};
    timer=setTimeout(revealOnce,520);
  });
  row.addEventListener('pointermove',event=>{
    if(!start)return;
    const x=event.clientX-start.x,y=event.clientY-start.y;
    if(Math.abs(y)>12&&Math.abs(y)>=Math.abs(x)){stop();return;}
    if(Math.abs(x)>8||Math.abs(y)>8)clearTimeout(timer);
    if(x<-55&&-x>Math.abs(y)*1.6)revealOnce();
  });
  row.addEventListener('pointercancel',stop);
  row.addEventListener('pointerup',stop);
  row.addEventListener('click',event=>{
    if(event.detail&&performance.now()<suppressUntil){event.preventDefault();event.stopImmediatePropagation();}
  },true);
  row.addEventListener('contextmenu',event=>{
    if(performance.now()<suppressUntil||start){event.preventDefault();}
  });
}

export function sheetGrip(handle,sheet,close){
  let start=null;
  const finish=event=>{
    if(start===null)return;
    const distance=event.clientY-start;
    start=null;sheet.style.removeProperty('--workie-sheet-pull');
    if(event.type==='pointerup'&&distance>68)close();
  };
  handle.addEventListener('pointerdown',event=>{
    if(event.pointerType!=='touch'||!event.isPrimary)return;
    start=event.clientY;handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove',event=>{
    if(start!==null)sheet.style.setProperty('--workie-sheet-pull',Math.max(0,Math.min(145,event.clientY-start))+'px');
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(name,finish);
}

export function reorderHandle(handle,list,index,change){
  let target=null;
  const reset=()=>{
    list.querySelector('[data-drop-target]')?.removeAttribute('data-drop-target');target=null;
  };
  handle.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.button!==0)return;
    event.preventDefault();target=index;handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove',event=>{
    if(target===null)return;
    const rows=[...list.children];
    const match=rows.findIndex(item=>{
      const rect=item.getBoundingClientRect();
      return event.clientY>=rect.top&&event.clientY<=rect.bottom;
    });
    if(match<0||match===target)return;
    reset();target=match;rows[match].setAttribute('data-drop-target','');
  });
  handle.addEventListener('pointerup',()=>{
    const next=target;reset();if(next!==null&&next!==index)change(next);
  });
  handle.addEventListener('pointercancel',reset);
  handle.addEventListener('lostpointercapture',reset);
}
