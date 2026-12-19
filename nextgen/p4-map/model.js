export const places = {
  vie: {name:'Vienna', local:'Wien', lon:16.37208, lat:48.20849, zone:'Europe/Vienna'},
  gdn: {name:'Gdańsk', lon:18.64912, lat:54.35227, zone:'Europe/Warsaw'},
  krk: {name:'Kraków', lon:19.93658, lat:50.06143, zone:'Europe/Warsaw'},
  zak: {name:'Zakopane', lon:19.94885, lat:49.29899, zone:'Europe/Warsaw'},
  brz: {name:'Brno', lon:16.60796, lat:49.19522, zone:'Europe/Prague'},
  bts: {name:'Bratislava', lon:17.10674, lat:48.14816, zone:'Europe/Bratislava'},
  hkg: {name:'Hong Kong', local:'香港', lon:114.17469, lat:22.27832, zone:'Asia/Hong_Kong'},
};
export const knownMapPlace=key=>Number.isFinite(places[key]?.lat)&&Number.isFinite(places[key]?.lon);
export const modeLabels = {stay:'Stay', flight:'Flight', train:'Train', bus:'Coach', walk:'Walk', unknown:'Mode pending',car:'Car',ferry:'Ferry'};

export function schedule(trip) {
  let cursor = Date.parse(trip.start), hasGap=false;
  let stayed = 0, transit = 0, untimed = 0;
  const stages = trip.stages.map(stage => {
    const start = Object.hasOwn(stage,'sampleStart') ? stage.sampleStart :
      stage.minutes===null||!Number.isFinite(cursor)?null:cursor;
    const end = Object.hasOwn(stage,'explicitEnd')?stage.explicitEnd:start !== null && stage.minutes !== null ? start + stage.minutes * 60_000 : null;
    if(stage.cancelled)return {...stage,start,end};
    if(start!==null&&Number.isFinite(cursor)&&start>cursor)hasGap=true;
    if (stage.minutes === null) untimed++;
    else if (stage.mode === 'stay') stayed += stage.minutes;
    else transit += stage.minutes;
    cursor = end ?? NaN;
    return {...stage, start, end};
  });
  return {stages, stayed, transit, total:stayed + transit, untimed,hasGap};
}

export function duration(minutes) {
  if (minutes === null) return 'Time unknown';
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  return [hours ? hours + 'h' : '', rest || !hours ? rest + 'm' : ''].filter(Boolean).join(' ');
}
const timeFormats = new Map();
export function localTime(moment, place, withZone = false, locale = 'en-GB') {
  const zone=places[place]?.zone;
  if(!Number.isFinite(moment)||Math.abs(moment)>8.64e15||!zone)return 'Time unknown';
  const key=[locale,zone,withZone].join('|');
  if(!timeFormats.has(key)){
    try{
      timeFormats.set(key,new Intl.DateTimeFormat(locale,{
        timeZone:zone,day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23',
        ...(withZone?{timeZoneName:'shortOffset'}:{}),
      }));
    }catch(error){
      if(error instanceof RangeError)return 'Time unknown';
      throw error;
    }
  }
  return timeFormats.get(key).format(moment);
}

export const stageName = stage => stage.mode === 'stay' ?
  places[!knownMapPlace(stage.to)&&knownMapPlace(stage.from)?stage.from:stage.to].name :
  places[stage.from].name + ' → ' + places[stage.to].name;

export function routePoints(stage) {
  const {lon:a,lat:b}=places[stage.from], {lon:c,lat:d}=places[stage.to];
  if(stage.geometry)return stage.geometry;
  if(stage.persisted)return [];
  if (stage.mode !== 'flight') return [[a,b],[c,d]];
  const radians=Math.PI/180;
  const vector=(lon,lat)=>[Math.cos(lat)*Math.cos(lon),Math.cos(lat)*Math.sin(lon),Math.sin(lat)];
  const from=vector(a*radians,b*radians),to=vector(c*radians,d*radians);
  const angle=Math.acos(Math.max(-1, Math.min(1,from.reduce((sum,x,i)=>sum+x*to[i],0))));
  if (angle < 1e-9) return [[a,b],[c,d]];
  return Array.from({length:65},(_,index)=>{
    const t=index/64, first=Math.sin((1-t)*angle)/Math.sin(angle), last=Math.sin(t*angle)/Math.sin(angle);
    const [x,y,z]=from.map((point,i)=>point*first+to[i]*last);
    return [Math.atan2(y,x)/radians,Math.atan2(z,Math.hypot(x,y))/radians];
  });
}
