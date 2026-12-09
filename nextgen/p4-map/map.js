import {geography} from './assets/geography.js';
import {places, modeLabels, stageName, routePoints, duration} from './model.js';

const svgNS='http://www.w3.org/2000/svg';
const svg=(name,attrs={},children=[])=>{
  const node=document.createElementNS(svgNS,name);
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
  for(const child of children)node.append(child);
  return node;
};
const countryLabels=[
  ['POLAND',21.7,52.75],['GERMANY',12.65,51.6],['CZECHIA',15.65,49.52],['AUSTRIA',12.65,47.74],
  ['SLOVAKIA',22.3,48.43],['HUNGARY',19.45,47.40],['LITHUANIA',23.9,55.19],['UKRAINE',26.55,50.4],
  ['ITALY',12.02,45.32],['SLOVENIA',14.9,46.12],['RUSSIA',70.5,60.3],['MONGOLIA',103,47],
  ['CHINA',108,35],['INDIA',80.5,22.9],['KAZAKHSTAN',66.5,48.2],['TÜRKIYE',34.1,39.3],
];
const contextCities=[['Berlin',13.405,52.52],['Warszawa',21.012,52.229],['Praha',14.418,50.076],
  ['Wrocław',17.038,51.107],['Budapest',19.040,47.498],['Linz',14.286,48.307]];
const physical=[['Baltic Sea',17.1,55.2],['Adriatic Sea',14.1,43.7],['Tatras',21.0,49.05],
  ['Alps',12.8,46.9],['Mediterranean Sea',19.2,35.5],['Indian Ocean',77.8,10.2]];
const markerOffsets={vie:[-12,2,'end'],gdn:[13,1,'start'],krk:[15,-9,'start'],zak:[14,19,'start'],
  brz:[12,-8,'start'],bts:[14,16,'start'],hkg:[-13,23,'end']};
const highlighted=new Set(['POL','AUT','CZE','SVK']);
const motion=matchMedia('(prefers-reduced-motion: reduce)');

function label(text,x,y,attributes={}) {
  return svg('text',{x,y,...attributes},[text]);
}
function projectFor(stages,width,height,view) {
  const connections=stages.filter(stage=>stage.mode!=='stay').flatMap(routePoints);
  const all=[...connections,...stages.flatMap(stage=>[stage.from,stage.to].map(key=>[places[key].lon,places[key].lat]))];
  const [minX,maxX]=[Math.min,Math.max].map(fn=>fn(...all.map(point=>point[0])));
  const [minY,maxY]=[Math.min,Math.max].map(fn=>fn(...all.map(point=>point[1])));
  const spreadX=maxX-minX,spreadY=maxY-minY;
  const middle=[(maxX+minX)/2,(maxY+minY)/2];
  const cosine=Math.cos(middle[1]*Math.PI/180);
  const narrow=width<575, atlas=!narrow&&view==='a', world=view==='milestone';
  const padX=world?(narrow?116:250):narrow?148:205;
  const padY=world?(narrow?118:135):narrow?122:105;
  const horizontal=atlas ? width*.62 : width;
  const scale=Math.min((horizontal-padX)/Math.max(.8,spreadX*cosine),
    (height-padY)/Math.max(1.05,spreadY));
  const centerX=width*(atlas?.63:.5);
  return ([x,y])=>[centerX+(x-middle[0])*cosine*scale,height*(narrow?.47:.49)-(y-middle[1])*scale];
}

function addContext(layer,data,project,width,height,world,tripCities) {
  const coordinate=point=>project(point).map(value=>value.toFixed(1)).join(' ');
  const shape=(path,closed=false)=>'M'+path.map(coordinate).join('L')+(closed?'Z':'');
  const degree=world?15:3;
  const grid=[];
  for(let x=-180;x<=180;x+=degree)grid.push([[x,-80],[x,80]]);
  for(let y=-75;y<=75;y+=degree)grid.push([[-180,y],[180,y]]);
  layer.append(svg('path',{d:grid.map(line=>shape(line)).join(''),class:'graticule'}));
  for(const [code,rings] of data.countries)layer.append(svg('path',{d:rings.map(ring=>shape(ring,true)).join(''),
    class:highlighted.has(code)?'country country-focus':'country','fill-rule':'evenodd'}));
  if(data.rivers.length)layer.append(svg('path',{d:data.rivers.map(line=>shape(line)).join(''),class:'rivers'}));
  layer.append(svg('path',{d:data.lakes.map(([,rings])=>rings.map(ring=>shape(ring,true)).join('')).join(''),class:'lakes','fill-rule':'evenodd'}));
  const onMap=(x,y)=>x>28&&x<width-34&&y>24&&y<height-(width<575?62:24);
  const clearOfRoute=(x,y,margin)=>tripCities.every(([a,b])=>Math.hypot(a-x,b-y)>margin&&
    (Math.abs(y-b)>36||Math.abs(x-a)>(width<575?98:70)));
  const placeNames=world?new Set(['RUSSIA','MONGOLIA','CHINA','INDIA','KAZAKHSTAN','TÜRKIYE','UKRAINE']):null;
  for(const [name,lon,lat] of countryLabels){
    const [x,y]=project([lon,lat]);
    if((!placeNames||placeNames.has(name))&&onMap(x,y)&&clearOfRoute(x,y,width<575?64:50))
      layer.append(label(name,x,y,{class:'country-label','text-anchor':'middle'}));
  }
  for(const [name,lon,lat] of physical){
    const [x,y]=project([lon,lat]);
    if((!world||name.endsWith(' Sea')||name.endsWith(' Ocean'))&&onMap(x,y)&&clearOfRoute(x,y,49))
      layer.append(label(name,x,y,{class:'physical-label','text-anchor':'middle'}));
  }
  if(!world)for(const [name,lon,lat] of contextCities){
    const [x,y]=project([lon,lat]);
    if(onMap(x,y)&&clearOfRoute(x,y,width<575?48:65))layer.append(
      svg('circle',{cx:x,cy:y,r:2,class:'context-dot'}),label(name,x+6,y+3,{class:'context-label'}));
  }
}

function interactive(node,id,name,select) {
  node.setAttribute('tabindex','0');
  node.setAttribute('role','button');
  node.setAttribute('aria-label',name);
  node.dataset.stage=id;
  node.addEventListener('click',()=>select(id));
  node.addEventListener('keydown',event=>{
    if(event.key==='Enter'||event.key===' ') {
      event.preventDefault();
      select(id);
    }
  });
}

export function mountMap(frame,stages,{view,select,finish}) {
  const world=view==='milestone';
  const scene=svg('svg',{class:'cartography',role:'group','aria-label':world?'Hong Kong to Vienna route map':'Geographic map of trip stages'});
  frame.prepend(scene);
  const routes=stages.filter(stage=>stage.mode!=='stay');
  const cities=[...new Set(stages.flatMap(stage=>[stage.from,stage.to]))];
  let state=stages, selected, routeNodes=[],cityNodes=[],position,raf=0, dimension='',playing=false;

  function render(){
    const {width,height}=frame.getBoundingClientRect(), key=[width,height].join(':');
    if(width<100||height<100||key===dimension)return;
    dimension=key;
    if(playing)stop();
    scene.setAttribute('viewBox','0 0 '+width+' '+height);
    const project=projectFor(state,width,height,view);
    const back=svg('g',{'aria-hidden':'true'});
    addContext(back,geography[world||state.some(row=>[row.from,row.to].some(key=>places[key].lon>35||places[key].lon< -25||places[key].lat<35))?'eurasia':'europe'],project,width,height,world,cities.map(id=>project([places[id].lon,places[id].lat])));
    const routeLayer=svg('g',{'aria-label':'Connections'});
    routeNodes=routes.map(stage=>{
      const points=routePoints(stage).map(project);
      const d='M'+points.map(point=>point.map(value=>value.toFixed(2)).join(' ')).join('L');
      const group=svg('g',{class:'route','data-mode':stage.mode});
      const visible=svg('path',{d,class:'route-line'});
      const ink=svg('path',{d,class:'route-ink','aria-hidden':'true'});
      const hit=svg('path',{d,class:'route-hit','aria-hidden':'true'});
      if(!world)interactive(group,stage.id,modeLabels[stage.mode]+': '+stageName(stage),select);
      group.append(visible,ink,hit);
      routeLayer.append(group);
      return {stage,group,visible,ink,length:0};
    });
    const markers=svg('g',{'aria-label':'Destinations'});
    cityNodes=cities.map(id=>{
      const part=state.find(row=>row.mode==='stay'&&row.to===id)??state.find(row=>row.from===id||row.to===id);
      const city=places[id], [x,y]=project([city.lon,city.lat]);
      const [dx,dy,anchor]=markerOffsets[id]??[12,0,'start'];
      const g=svg('g',{class:'marker','data-city':id,transform:'translate('+x+' '+y+')'});
      const stay=part?.mode==='stay';
      const sub=label(world?(id==='hkg'?'DEPARTURE':'ARRIVAL'):part?.mapPointOnly?'Known location':stay?duration(part.minutes)+' stay':'Route endpoint',
        dx,dy+17,{'text-anchor':anchor,class:'marker-sub'});
      g.append(svg('circle',{r:21,class:'marker-hit'}),svg('circle',{r:13,class:'marker-ring'}),
        svg('circle',{r:5,class:'marker-dot'}),label(city.name,dx,dy,{'text-anchor':anchor,class:'marker-label'}),sub);
      if(!world&&part)interactive(g,part.id,(part.mapPointOnly?'Known location · ':stay?'Stay in ':'Route endpoint · ')+city.name,select);
      markers.append(g);
      return {id,g,sub,part};
    });
    position=svg('circle',{class:'position',r:4,visibility:'hidden','aria-hidden':'true'});
    scene.replaceChildren(back,routeLayer,markers,position);
    for(const route of routeNodes)route.length=route.visible.getTotalLength();
    update(state,selected);
    if(!frame.dataset.arrived){frame.dataset.arrived='true';replay();}
  }
  function update(next,active){
    state=next;
    selected=active;
    const relevant=next.find(stage=>stage.id===active);
    for(const route of routeNodes)route.group.setAttribute('aria-pressed', String(route.stage.id===active));
    for(const {id,g,part,sub} of cityNodes){
      const own=part&&next.find(stage=>stage.id===part.id);
      const related=relevant&&(relevant.from===id||relevant.to===id);
      g.dataset.related=String(Boolean(related));
      if(!world)g.setAttribute('aria-pressed',String(own?.id===active));
      if(!world&&own?.mode==='stay')sub.textContent=own.mapPointOnly?'Known location':duration(own.minutes)+' stay';
    }
  }
  function stop({completed=false}={}){
    cancelAnimationFrame(raf);
    const wasPlaying=playing;
    playing=false;
    frame.dataset.drawing='false';
    position?.setAttribute('visibility','hidden');
    for(const {group,ink} of routeNodes) {
      group.removeAttribute('data-traced');
      ink.removeAttribute('stroke-dasharray');
      ink.removeAttribute('stroke-dashoffset');
    }
    for(const {g} of cityNodes)g.removeAttribute('data-reached');
    if(completed||wasPlaying)finish?.();
  }
  function replay(){
    stop();
    if(motion.matches){stop({completed:true});return;}
    if(routeNodes.length===0)return;
    const start=performance.now();
    const length=routeNodes.reduce((sum,route)=>sum+route.length,0);
    playing=true;const skip=frame.querySelector('[data-act=skip]');if(skip)skip.disabled=false;
    frame.dataset.drawing='true';
    const step=now=>{
      const progress=Math.min(1,(now-start)/(world?4400:3000));
      let remaining=progress*length;
      const reached=new Set([routes[0].from]);
      let moving=false;
      for(const {length,group,visible,ink,stage} of routeNodes){
        const drawn=Math.max(0,Math.min(length,remaining));
        group.dataset.traced=String(drawn>0);
        ink.setAttribute('stroke-dasharray',length+' '+length);
        ink.setAttribute('stroke-dashoffset',length-drawn);
        if(remaining>=length)reached.add(stage.to);
        if(!moving&&remaining>=0&&remaining<length) {
          const point=visible.getPointAtLength(drawn);
          position.setAttribute('cx',point.x);
          position.setAttribute('cy',point.y);
          position.setAttribute('visibility','visible');
          moving=true;
        }
        remaining-=length;
      }
      for(const {g,id} of cityNodes)g.dataset.reached=String(reached.has(id));
      if(progress<1)raf=requestAnimationFrame(step);
      else stop({completed:true});
    };
    raf=requestAnimationFrame(step);
  }
  const resize=new ResizeObserver(render);
  resize.observe(frame);
  const reduce=event=>{if(event.matches&&playing)stop({completed:true});};
  motion.addEventListener('change',reduce);
  return {update,replay,skip:()=>stop({completed:true}),destroy(){
    resize.disconnect();
    motion.removeEventListener('change',reduce);
    cancelAnimationFrame(raf);
  }};
}
