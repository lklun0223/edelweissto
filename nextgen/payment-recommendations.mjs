export const recommendationField='recommended_payment_methods';
export const recommendationTitle='Recommended payment methods';
const shortLabel=/^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .&+'’\-]*$/u;
const fullCardName=/\b(?:credit card|debit card|global wallet)\b|信用卡|扣賬卡/iu;
export const recommendationHint='Use short names like Citi GW, WeWa, Revolut or Cash.';

export const recommendationRules=
  'recommended_payment_methods is an optional ordered array of distinct short payment-method abbreviations. '+
  'Use recognizable short names (Citi GW, WeWa, Revolut, Cash), or the user’s own abbreviation. Preserve brand spelling. '+
  'Each label has at most 18 characters and three words. Exclude full card names, issuer descriptions, sentences and payment strategies. '+
  'Include recommendations only when the user requests them or supplies supporting context. Multiple labels are allowed. '+
  'On UPDATE use the existing record ID and revision, send the complete ordered list to replace it, or [] to explicitly clear it. '+
  'Omit the field to leave saved recommendations unchanged. Recommendations never record or select an actual payment method.';

function labelIsShort(label){
  return typeof label==='string'&&label===label.trim()&&[...label].length<=18&&
    label.split(/ +/).length<=3&&shortLabel.test(label)&&!fullCardName.test(label);
}

export function recommendationError(labels){
  if(!Array.isArray(labels)||!labels.every(labelIsShort))
    return 'Use short names with at most 18 characters and three words each.';
  if(new Set(labels.map(label=>label.normalize('NFKC').toLowerCase().replace(/ +/g,' '))).size!==labels.length)
    return 'Use each recommended payment method only once.';
  return '';
}

// Stored and transferred data already pass validation. Keep invalid labels out of the UI if a record bypasses it.
export const recommendationLabels=value=>Array.isArray(value)?value.filter(labelIsShort):[];

export function recommendationEditor(values,tr){
  const make=(tag,className,text)=>{
    const node=document.createElement(tag);
    if(className)node.className=className;
    if(text)node.textContent=tr(text);
    return node;
  };
  const field=make('fieldset','workie-recommendation-editor');
  const rows=make('div','workie-recommendation-rows');
  const control=(name,onClick,visible=name)=>{
    const button=make('button','ng-button',visible);
    button.type='button';
    button.setAttribute('aria-label',tr(name));
    button.addEventListener('click',onClick);
    return button;
  };
  const add=control('Add payment recommendation',()=>append('').focus(),'Add method');
  function update(){
    const order=[...rows.children];
    order.forEach((row,index)=>{
      row.querySelector('input').setAttribute('aria-label',tr('Payment abbreviation')+' '+(index+1));
      row.querySelector('[data-move-up]').disabled=index===0;
      row.querySelector('[data-move-down]').disabled=index===order.length-1;
    });
  }
  function changed(){
    update();
    field.dispatchEvent(new Event('input',{bubbles:true}));
  }
  function append(value,notify=true){
    const row=make('div','workie-recommendation-row');
    const input=make('input');
    input.value=value;
    input.required=true;
    input.maxLength=18;
    input.autocomplete='off';
    input.dataset.recommendation='';
    const up=control('Move up',()=>{rows.insertBefore(row,row.previousElementSibling);changed();input.focus();},'↑');
    const down=control('Move down',()=>{rows.insertBefore(row.nextElementSibling,row);changed();input.focus();},'↓');
    up.dataset.moveUp='';
    down.dataset.moveDown='';
    const remove=control('Remove method',()=>{
      const neighbour=row.nextElementSibling??row.previousElementSibling;
      row.remove();
      changed();
      (neighbour?.querySelector('input')??add).focus();
    });
    row.append(input,up,down,remove);
    rows.append(row);
    if(notify)changed();
    return input;
  }
  field.append(make('legend','',recommendationTitle),make('small','',recommendationHint),rows,add);
  for(const value of recommendationLabels(values))append(value,false);
  update();
  return field;
}

export function readPaymentRecommendations(form,previous,tr){
  const values=[...form.querySelectorAll('[data-recommendation]')].map(input=>input.value.trim().replace(/ +/g,' '));
  const error=recommendationError(values);
  if(error)throw Error(tr(error));
  return values.length||Array.isArray(previous)?values:undefined;
}
