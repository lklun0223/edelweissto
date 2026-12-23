export function touchRow(row,reveal,{hold=true}={}){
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
    if(hold)timer=setTimeout(revealOnce,520);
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

export function reorderRows(group,commit){
  const rows=()=>[...group.children].filter(row=>row.hasAttribute('data-reorder-id'));
  const origin=target=>target.closest('[data-reorder-id]')?.parentElement===group&&
    !target.closest('[data-scenario-trip],.p4-cost-actions')?target.closest('[data-reorder-id]'):null;
  let drag,timer,suppressedRow,suppressUntil=0;
  const reset=()=>{
    clearTimeout(timer);
    drag?.row.removeAttribute('data-moving');
    drag?.target?.removeAttribute('data-drop-target');
    drag=null;
  };
  const activate=()=>{
    if(!drag)return;
    drag.active=true;drag.row.setAttribute('data-moving','');
  };
  const begin=(row,x,y,touch)=>{reset();drag={row,x,y,touch};if(touch)timer=setTimeout(activate,520);};
  const update=(x,y)=>{
    if(!drag)return;
    if(!drag.active&&Math.hypot(x-drag.x,y-drag.y)>7){
      if(drag.touch){reset();return;}
      activate();
    }
    if(!drag.active)return;
    const target=rows().find(row=>{
      const {top,bottom}=row.getBoundingClientRect();
      return y>=top&&y<=bottom;
    })??drag.target;
    if(target===drag.target)return;
    drag.target?.removeAttribute('data-drop-target');
    drag.target=target;
    if(target!==drag.row)target?.setAttribute('data-drop-target','');
  };
  const move=(row,target)=>{
    const list=rows(),next=list.indexOf(target);
    if(next<0||target===row)return;
    list.splice(list.indexOf(row),1);
    list.splice(next,0,row);
    void commit(list.map(item=>item.dataset.reorderId),row.dataset.reorderId);
  };
  const finish=()=>{
    const current=drag;
    reset();
    if(!current?.active)return;
    suppressedRow=current.row;
    suppressUntil=performance.now()+400;
    if(current.target)move(current.row,current.target);
  };
  group.addEventListener('pointerdown',event=>{
    const row=origin(event.target);
    if(event.pointerType==='mouse'&&event.button===0&&row)begin(row,event.clientX,event.clientY,false);
  });
  group.addEventListener('pointermove',event=>{
    if(drag?.touch||event.pointerType!=='mouse')return;
    if(!(event.buttons&1)){reset();return;}
    update(event.clientX,event.clientY);
    if(drag?.active)event.preventDefault();
  });
  group.addEventListener('pointerup',event=>{if(!drag?.touch&&event.pointerType==='mouse')finish();});
  group.addEventListener('pointerleave',()=>{if(drag&&!drag.touch)reset();});
  group.addEventListener('touchstart',event=>{
    const row=origin(event.target),point=event.touches[0];
    if(event.touches.length===1&&row)begin(row,point.clientX,point.clientY,true);
    else reset();
  },{passive:true});
  group.addEventListener('touchmove',event=>{
    if(!drag?.touch)return;
    if(drag.active&&event.cancelable)event.preventDefault();
    const point=event.touches[0];if(point)update(point.clientX,point.clientY);
  },{passive:false});
  group.addEventListener('touchend',finish);
  group.addEventListener('touchcancel',reset);
  group.addEventListener('contextmenu',event=>{if(drag?.touch)event.preventDefault();});
  group.addEventListener('click',event=>{
    if(event.detail&&suppressedRow?.contains(event.target)&&performance.now()<suppressUntil){
      event.preventDefault();event.stopImmediatePropagation();
    }
  },true);
  group.addEventListener('keydown',event=>{
    if(!event.altKey||!['ArrowUp','ArrowDown'].includes(event.key))return;
    const row=origin(event.target);
    if(!row)return;
    event.preventDefault();
    const list=rows();
    const target=list[list.indexOf(row)+(event.key==='ArrowUp'?-1:1)];
    if(target)move(row,target);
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
