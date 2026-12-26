import {translate} from '../i18n.mjs';
import {geography} from './assets/geography.js';
import {places, stageName, routePoints, duration} from './model.js';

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

const intersects=(a,b)=>a.left<b.right+4&&a.right>b.left-4&&a.top<b.bottom+3&&a.bottom>b.top-3;
function separateMarkers(points,width,height){
  const placed=[];
  for(const [x,y] of points){
    const candidates=[[x,y]];
    for(let radius=30;radius<=150;radius+=28)for(let i=0;i<16;i++){
      const angle=i*Math.PI/8;
      candidates.push([x+radius*Math.cos(angle),y+radius*Math.sin(angle)]);
    }
    const inside=([a,b])=>a>=15&&b>=28&&a<=width-15&&b<=height-34;
    const distinct=([a,b])=>placed.every(([c,d])=>Math.hypot(a-c,b-d)>=28);
    let point=candidates.find(candidate=>inside(candidate)&&distinct(candidate));
    if(!point){
      const free=[];
      for(let b=28;b<=height-34;b+=30)for(let a=15;a<=width-15;a+=30)if(distinct([a,b]))free.push([a,b]);
      point=free.sort(([a,b],[c,d])=>Math.hypot(a-x,b-y)-Math.hypot(c-x,d-y))[0];
    }
    placed.push(point??[x,y]);
  }
  return placed;
}

function markerLabelPosition(x,y,textWidth,width,height,used) {
  for(const [dx,dy,anchor] of [
    [19,4,'start'],[-19,4,'end'],[19,-11,'start'],[-19,-11,'end'],[0,-21,'middle'],
    [0,28,'middle'],[19,21,'start'],[-19,21,'end'],[0,-36,'middle'],[0,43,'middle'],
    [0,-51,'middle'],[0,58,'middle'],
  ]){
    const left=x+dx-(anchor==='end'?textWidth:anchor==='middle'?textWidth/2:0);
    const box={left,right:left+textWidth,top:y+dy-12,bottom:y+dy+4};
    if(box.left<6||box.right>width-6||box.top<26||box.bottom>height-30||used.some(other=>intersects(box,other)))continue;
    used.push(box);
    return [dx,dy,anchor];
  }
  return null;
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

export function mountMap(frame,stages,{view,select,finish,language}) {
  const world=view==='milestone',t=key=>translate(key,language);
  const scene=svg('svg',{class:'cartography',role:'group','aria-label':world?'Hong Kong to Vienna route map':t('Geographic map of trip stages')});
  frame.prepend(scene);
  const connections=stages.filter(stage=>stage.mode!=='stay'&&(stage.from!==stage.to||stage.geometry?.length>1));
  const verified=stage=>!stage.persisted||Boolean(stage.geometry?.length);
  const cities=[...new Set(stages.flatMap(stage=>[stage.from,stage.to]))];
  const placesByPoint=new Map();
  for(const id of cities){
    const {lat,lon}=places[id];
    const key=world?id:lat.toFixed(4)+':'+lon.toFixed(4);
    if(!placesByPoint.has(key))placesByPoint.set(key,[]);
    placesByPoint.get(key).push(id);
  }
  let state=stages, selected, routeNodes=[],cityNodes=[],position,raf=0, dimension='',playing=false;

  let width=0,height=0,zoom=1,panX=0,panY=0,touch=null;
  const navigation=document.createElement('div');
  navigation.className='p4-map-navigation';
  const tools=new Map();
  function bounds(){
    const w=width/zoom,h=height/zoom;
    panX=Math.max(0,Math.min(width-w,panX));panY=Math.max(0,Math.min(height-h,panY));
    scene.setAttribute('viewBox',[panX,panY,w,h].join(' '));
    scene.toggleAttribute('data-zoomed',zoom>1);
    if(!world){tools.get('Zoom in').disabled=zoom>=3;tools.get('Zoom out').disabled=zoom<=1;}
  }
  function zoomAt(scale,x=width/2,y=height/2){
    const next=Math.max(1,Math.min(3,scale));
    panX+=x/zoom-x/next;panY+=y/zoom-y/next;zoom=next;
    bounds();
  }
  const touchMetrics=list=>{
    const [a,b]=list;
    return b?{x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}:
      {x:a.clientX,y:a.clientY,d:0};
  };
  if(!world){
    for(const [name,mark,activate] of [
      ['Zoom out','−',()=>zoomAt(zoom/1.35)],['Zoom in','+',()=>zoomAt(zoom*1.35)],
      ['Reset map','↺',()=>zoomAt(1)],
    ]){
      const button=document.createElement('button');
      button.type='button';button.textContent=mark;button.setAttribute('aria-label',t(name));button.title=t(name);
      button.onclick=activate;tools.set(name,button);navigation.append(button);
    }
    frame.append(navigation);
    scene.setAttribute('tabindex','0');
    scene.addEventListener('keydown',event=>{
      if(event.target!==scene)return;
      const offset={ArrowLeft:[-32,0],ArrowRight:[32,0],ArrowUp:[0,-32],ArrowDown:[0,32]}[event.key];
      if(!offset||zoom<=1)return;
      event.preventDefault();panX+=offset[0]/zoom;panY+=offset[1]/zoom;bounds();
    });
    scene.addEventListener('touchstart',event=>{
      if(event.touches.length===2||zoom>1){touch=touchMetrics(event.touches);if(event.touches.length===2)event.preventDefault();}
    },{passive:false});
    scene.addEventListener('touchmove',event=>{
      if(!touch||!event.touches.length)return;
      const next=touchMetrics(event.touches);
      if(!next.d&&zoom<=1){touch=null;return;}
      event.preventDefault();
      if(next.d&&touch.d){
        const rect=frame.getBoundingClientRect();
        zoomAt(zoom*next.d/touch.d,touch.x-rect.left,touch.y-rect.top);
      }
      panX-=(next.x-touch.x)/zoom;panY-=(next.y-touch.y)/zoom;
      touch=next;bounds();
    },{passive:false});
    for(const name of ['touchend','touchcancel'])scene.addEventListener(name,()=>{touch=null;});
  }

  function render(){
    const rect=frame.getBoundingClientRect(),key=[rect.width,rect.height].join(':');
    if(rect.width<100||rect.height<100||key===dimension)return;
    width=rect.width;height=rect.height;
    dimension=key;
    if(playing)stop();
    bounds();
    const project=projectFor(state,width,height,view);
    const back=svg('g',{'aria-hidden':'true'});
    addContext(back,geography[world||state.some(row=>[row.from,row.to].some(key=>places[key].lon>35||places[key].lon< -25||places[key].lat<35))?'eurasia':'europe'],project,width,height,world,cities.map(id=>project([places[id].lon,places[id].lat])));
    const routeLayer=svg('g',{'aria-label':t('Connections')});
    routeNodes=connections.flatMap(stage=>{
      const real=verified(stage);
      const points=(real?routePoints(stage):[stage.from,stage.to].map(id=>[places[id].lon,places[id].lat])).map(project);
      if(points.length<2)return [];
      const d='M'+points.map(point=>point.map(value=>value.toFixed(2)).join(' ')).join('L');
      const group=svg('g',{class:'route','data-mode':stage.mode,'data-route-kind':world?'journey':real?'verified':'planned'});
      const visible=svg('path',{d,class:real?'route-line':'route-planned'});
      const ink=real?svg('path',{d,class:'route-ink','aria-hidden':'true'}):null;
      const hit=svg('path',{d,class:'route-hit','aria-hidden':'true'});
      if(!world)interactive(group,stage.id,t(real?'Saved route':'Planned connection')+' · '+stageName(stage),select);
      group.append(visible,...(ink?[ink]:[]),hit);
      routeLayer.append(group);
      return [{stage,group,visible,ink,length:0}];
    });
    const leaders=svg('g',{'aria-hidden':'true'});
    const markers=svg('g',{'aria-label':t('Destinations')});
    const pointGroups=[...placesByPoint.values()];
    const points=pointGroups.map(([id])=>project([places[id].lon,places[id].lat]));
    const markerPoints=world?points:separateMarkers(points,width,height);
    const labels=world?[]:markerPoints.map(([x,y])=>({left:x-13,right:x+13,top:y-12,bottom:y+12}));
    scene.replaceChildren(back,routeLayer,leaders,markers);
    cityNodes=pointGroups.map((ids,index)=>{
      const mapName=id=>places[id].mapLabel??places[id].name;
      const id=ids.reduce((best,next)=>mapName(next).length<mapName(best).length?next:best);
      const city=places[id], [x,y]=markerPoints[index], [ax,ay]=points[index];
      const subtitle=world?(id==='hkg'?'DEPARTURE':'ARRIVAL'):'';
      const name=mapName(id),limit=width<575?20:36;
      const visibleName=name.length>limit?name.slice(0,limit-1)+'…':name;
      const g=svg('g',{class:'marker','data-city':id,transform:'translate('+x+' '+y+')'});
      const text=label(visibleName,0,0,{class:'marker-label'});
      g.append(svg('circle',{r:world?21:13,class:'marker-hit'}),svg('circle',{r:13,class:'marker-ring'}),
        svg('circle',{r:world?5:10.5,class:'marker-dot'}),text,svg('title',{},[city.name]));
      if(!world){
        const number=index+1;
        g.append(label(String(number),0,0,{class:'marker-number','text-anchor':'middle','aria-hidden':'true'}));
        if(Math.hypot(x-ax,y-ay)>1)leaders.append(svg('path',{
          class:'marker-leader',d:'M'+ax+' '+ay+'L'+x+' '+y,
        }));
        const preferred=state.find(row=>ids.includes(row.to))??state.find(row=>ids.includes(row.from));
        if(preferred)interactive(g,preferred.id,number+' · '+city.name,()=>select(g.dataset.stage));
      }
      markers.append(g);
      const offset=world&&markerOffsets[id]?markerOffsets[id]:
        markerLabelPosition(x,y,text.getComputedTextLength(),width,height,labels);
      if(offset){
        const [dx,dy,anchor]=offset;
        text.setAttribute('x',dx);text.setAttribute('y',dy);text.setAttribute('text-anchor',anchor);
        if(subtitle)g.append(label(subtitle,dx,dy+17,{'text-anchor':anchor,class:'marker-sub'}));
      }else text.setAttribute('visibility','hidden');
      return {ids,g};
    });
    position=svg('circle',{class:'position',r:4,visibility:'hidden','aria-hidden':'true'});
    scene.append(position);
    for(const route of routeNodes)route.length=route.visible.getTotalLength();
    update(state,selected);
    if(!frame.dataset.arrived){frame.dataset.arrived='true';replay();}
  }
  function update(next,active){
    state=next;
    selected=active;
    const relevant=next.find(stage=>stage.id===active);
    for(const route of routeNodes)route.group.setAttribute('aria-pressed', String(route.stage.id===active));
    for(const {ids,g} of cityNodes){
      const related=relevant&&(ids.includes(relevant.from)||ids.includes(relevant.to));
      g.dataset.related=String(Boolean(related));
      if(!world){
        const stage=related?relevant:next.find(row=>ids.includes(row.to))??next.find(row=>ids.includes(row.from));
        if(stage)g.dataset.stage=stage.id;
        g.setAttribute('aria-pressed',String(Boolean(related)));
      }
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
      ink?.removeAttribute('stroke-dasharray');
      ink?.removeAttribute('stroke-dashoffset');
    }
    for(const {g} of cityNodes)g.removeAttribute('data-reached');
    if(completed||wasPlaying)finish?.();
  }
  function replay(){
    stop();
    if(motion.matches){stop({completed:true});return;}
    const replayable=routeNodes.filter(route=>route.ink&&route.length>0);
    if(!replayable.length)return;
    const start=performance.now();
    const drawDuration=parseFloat(getComputedStyle(frame).getPropertyValue('--workie-time-route-draw'))||850;
    const length=replayable.reduce((sum,route)=>sum+route.length,0);
    playing=true;const skip=frame.querySelector('[data-act=skip]');if(skip)skip.disabled=false;
    frame.dataset.drawing='true';
    const step=now=>{
      const progress=Math.min(1,(now-start)/drawDuration);
      let remaining=progress*length;
      const reached=new Set([replayable[0].stage.from]);
      let moving=false;
      for(const {length,group,visible,ink,stage} of replayable){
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
      for(const {g,ids} of cityNodes)g.dataset.reached=String(ids.some(id=>reached.has(id)));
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
    resize.disconnect();navigation.remove();
    motion.removeEventListener('change',reduce);
    cancelAnimationFrame(raf);
  }};
}
