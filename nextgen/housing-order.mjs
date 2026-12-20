import {reorderHandle} from './workspace-touch.mjs';
import {prepareBatch} from './ledger.mjs';
import {translate} from './i18n.mjs';

// Stable sort preserves the existing order of legacy rows and ties.
export function housingOrder(rows){
  const rank=row=>row.data.display_order??Infinity;
  return [...rows].sort((a,b)=>rank(a)-rank(b));
}

export function housingOrderOperations(rows){
  return rows.flatMap((row,index)=>row.data.display_order===index+1?[]:[{
    op:'UPDATE',entity:row.entity,record_id:row.id,expected_revision:row.revision,
    changes:{display_order:index+1},
  }]);
}

export function housingOrderEditor(ledger,rows,save){
  return orderEditor(ledger,housingOrder(rows),save,{
    title:'Housing order',reason:'Update housing order',operations:housingOrderOperations,
  });
}
export function orderEditor(ledger,rows,save,{title,reason,operations}){

  const t=label=>translate(label,ledger.settings.language);
  const make=(tag,text='')=>{
    const node=document.createElement(tag);
    node.textContent=text;
    return node;
  };
  const box=make('details'),list=make('ol'),error=make('p');
  box.className='workie-housing-order';
  error.role='alert';
  const original=rows,order=[...rows];
  const submit=make('button',t('Save order'));
  submit.type='button';
  submit.className='ng-button primary';
  const draw=()=>{
    submit.disabled=order.every((row,index)=>row===original[index]);
    list.replaceChildren(...order.map((row,index)=>{
      const item=make('li');
      const grip=make('span','⠿');
      grip.className='workie-order-grip';grip.setAttribute('aria-hidden','true');
      item.append(grip,make('span',row.data.description));
      const change=next=>{
        order.splice(index,1);
        order.splice(next,0,row);
        draw();
        list.children[next].querySelector('button:not(:disabled)')?.focus();
      };
      reorderHandle(grip,list,index,change);
      for(const offset of [-1,1]){
        const move=make('button',offset===1?'↓':'↑');
        move.type='button';
        move.className='ng-button tertiary';
        move.setAttribute('aria-label',t(offset===1?'Move down':'Move up')+' · '+row.data.description);
        move.disabled=!order[index+offset];
        move.onclick=()=>change(index+offset);
        item.append(move);
      }
      return item;
    }));
  };
  submit.onclick=async()=>{
    const proposal=operations(order);
    for(const control of box.querySelectorAll('button'))control.disabled=true;
    try{
      const batch={protocol:'workie-transfer',version:1,batch_id:crypto.randomUUID(),operations:proposal};
      const {next}=await prepareBatch(ledger,JSON.stringify(batch));
      await save(next,reason);
    }catch(issue){error.textContent=issue.message;draw();}
  };
  box.append(make('summary',t(title)),list,submit,error);
  draw();
  return box;
}
