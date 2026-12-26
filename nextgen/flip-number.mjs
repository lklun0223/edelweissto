import {move,permitsMotion} from './interaction.mjs';

function positions(parts) {
  const characters=parts.flatMap(({type,value})=>Array.from(value,glyph=>({type,glyph})));
  let whole=characters.filter(character=>character.type==='integer').length;
  let fraction=0;
  return characters.map(character=>({...character,key:character.type==='integer'?'i'+--whole:
    character.type==='fraction'?'f'+fraction++:null}));
}

/** Consume Intl.NumberFormat parts without parsing or rounding the model's value. */
export function flipNumber(initialParts,{live=false,currencyContext=false}={}) {
  const span=className=>Object.assign(document.createElement('span'),{className});
  const element=span('ng-flip-number');
  const spoken=span('ng-flip-spoken');
  if(live){
    spoken.setAttribute('aria-live','polite');
    spoken.setAttribute('aria-atomic','true');
  }
  const tiles=span('ng-flip-tiles');
  tiles.setAttribute('aria-hidden','true');
  element.append(spoken,tiles);
  const preference=matchMedia('(prefers-reduced-motion: reduce)');
  let previous=new Map(),current,active=[];
  const face=(glyph,className)=>{
    const face=span('ng-flip-face '+className);
    const ink=span('ng-flip-ink');ink.textContent=glyph;
    face.append(ink);return face;
  };
  const pending=[];
  function finish() {
    for(const animation of active)animation.cancel();
    active=[];
    for(const overlay of pending)overlay.remove();
    pending.length=0;
    tiles.style.minInlineSize='';
    delete element.dataset.flipping;
    delete element.dataset.flipMode;
    preference.removeEventListener('change',onPreference);
  }
  function onPreference(event) {
    if(event.matches)finish();
  }
  function set(parts,{animate=true}={}) {
    const text=parts.map(part=>part.value).join('');
    if(text===current)return;
    const width=tiles.getBoundingClientRect().width;
    finish();
    current=text;
    spoken.textContent=text;
    // The surrounding board identifies the visual currency. Keep the original
    // formatted currency and sign in the single spoken value above.
    const visualParts=currencyContext?parts.filter(part=>part.type!=='currency'&&
      !(part.type==='literal'&&!part.value.trim())):parts;
    const characters=positions(visualParts);
    const shouldAnimate=animate&&element.isConnected&&permitsMotion()&&typeof element.animate==='function';
    const folded=[];
    element.dataset.length=String(characters.length);
    tiles.replaceChildren(...characters.map(({glyph,key,type})=>{
      const tile=span(key===null?'ng-flip-literal':'ng-flip-digit');
      tile.dataset.flipType=type;
      tile.textContent=glyph;
      const old=previous.get(key);
      if(shouldAnimate&&key!==null&&old!==glyph) {
        const oldBottom=face(old??'','ng-flip-bottom');
        const departure=face(old??'','ng-flip-top');
        const arrival=face(glyph,'ng-flip-bottom');
        tile.append(oldBottom,departure,arrival);
        pending.push(oldBottom,departure,arrival);
        folded.push({oldBottom,departure,arrival});
      }
      return tile;
    }));
    previous=new Map(characters.filter(character=>character.key!==null).map(({key,glyph})=>[key,glyph]));
    if(!folded.length)return;
    if(width)tiles.style.minInlineSize=width+'px';
    element.dataset.flipping='';element.dataset.flipMode='update';
    preference.addEventListener('change',onPreference);
    for(const {oldBottom,departure,arrival} of folded) {
      active.push(move(departure,'flip',[{transform:'rotateX(0deg)'},{transform:'rotateX(-90deg)',offset:.5},
        {transform:'rotateX(-90deg)'}]));
      active.push(move(oldBottom,'flip',[{opacity:1},{opacity:1,offset:.499},{opacity:0,offset:.5},{opacity:0}]));
      active.push(move(arrival,'flip',[{transform:'rotateX(90deg)'},{transform:'rotateX(90deg)',offset:.5},
        {transform:'rotateX(0deg)'}]));
    }
    const group=active;
    Promise.allSettled(group.map(animation=>animation?.finished)).then(()=>{if(active===group)finish();});
  }
  function reveal({delay=0,paused=false}={}) {
    if(!element.isConnected||!permitsMotion()||typeof element.animate!=='function')return [];
    finish();element.dataset.flipping='';element.dataset.flipMode='entrance';
    preference.addEventListener('change',onPreference);
    let index=0;
    for(const tile of tiles.querySelectorAll('.ng-flip-digit')) {
      const glyph=tile.textContent,oldBottom=face('','ng-flip-bottom'),departure=face('','ng-flip-top'),arrival=face(glyph,'ng-flip-bottom');
      tile.append(oldBottom,departure,arrival);pending.push(oldBottom,departure,arrival);
      const wait=delay+index++*12;
      const digitAnimations=[
        move(departure,'flip',[{transform:'rotateX(0deg)'},{transform:'rotateX(-90deg)',offset:.5},{transform:'rotateX(-90deg)'}],{delay:wait,paused}),
        move(oldBottom,'flip',[{opacity:1},{opacity:1,offset:.499},{opacity:0,offset:.5},{opacity:0}],{delay:wait,paused}),
        move(arrival,'flip',[{transform:'rotateX(90deg)'},{transform:'rotateX(90deg)',offset:.5},{transform:'rotateX(0deg)'}],{delay:wait,paused}),
      ];
      active.push(...digitAnimations);
      // Each flap settles independently; completed blank faces must not reset
      // while later metrics are still revealing.
      void Promise.allSettled(digitAnimations.map(animation=>animation?.finished)).then(()=>{
        oldBottom.remove();departure.remove();arrival.remove();
      });
    }
    const group=active;Promise.allSettled(group.map(animation=>animation?.finished)).then(()=>{if(active===group)finish();});
    return group;
  }
  set(initialParts,{animate:false});
  return {element,set,reveal};
}
