// Readiness reflects only records Workie can verify.
export const preparationGroups=[
  {id:'admission',title:'Admission and university',groups:['UNIVERSITY','COURSES'],achievement:'University checklist complete'},
  {id:'essentials',title:'Essential preparation',groups:['VISA','HOUSING','INSURANCE'],achievement:'Essential checklist complete'},
  {id:'departure',title:'Departure preparation',groups:['ARRIVAL','PACKING'],achievement:'Departure checklist complete',chapter:true},
];
const acknowledgementKey='workie-journey-acknowledgements-v1';
const effectsKey='workie-journey-celebrations';
export const milestones={
  J01:'A Little Closer',J02:'Ready for Takeoff',J03:'And So It Begins',
  J04:'Hallo, Wien!',J05:'A Home Away from Home',J06:'Beyond Vienna',J07:'What a Journey',
};
export const journeyThresholds=[25,50,75,100];
export const tripMotifs=['route','rail','city','mountain','water'];
const emptyJourney=()=>({target:null,acknowledged:[],events:[]});
export const journeySettings=settings=>settings.exchange_journey??emptyJourney();
const eligibleTasks=(records,groups)=>records.filter(row=>row.entity==='task'&&!row.data.trip_id&&groups.includes(row.data.group));
const complete=rows=>rows.length>0&&rows.every(row=>row.data.done);
const atThreshold=(balance,target,threshold)=>Number.isSafeInteger(balance)&&balance>=Math.ceil(target*threshold/100);
export const journeyTimeline=settings=>[...journeySettings(settings).events].sort((a,b)=>a.date.localeCompare(b.date));

export function setJourneyTarget(settings,target,balance) {
  if(target!==null&&(!Number.isSafeInteger(target)||target<=0||target>100000000000))throw Error('Enter a positive HKD savings target.');
  const current=journeySettings(settings);
  if(current.target===target)return;
  settings.exchange_journey={...current,target,acknowledged:target?
    journeyThresholds.filter(marker=>atThreshold(balance,target,marker)):[]};
}

// This is called before the ordinary ledger commit. Its return value is presented only after that commit.
export function recordJourneyChange(previous,next,{date,beforeSunday,afterSunday,intent,tripId,motif}) {
  const stored=journeySettings(next.settings);
  const journey={...stored,events:[...stored.events],acknowledged:[...stored.acknowledged]};
  const added=[];
  const append=(kind,detail={},id=kind)=>{
    if(journey.events.some(row=>row.id===id))return;
    const entry={kind,id,date,...detail};journey.events.push(entry);added.push(entry);
  };
  const has=kind=>journey.events.some(row=>row.kind===kind);
  if(has('J07'))return [];
  if(intent==='savings'&&stored.target&&afterSunday&&
    (beforeSunday?.balance??0)<afterSunday.balance){
    const crossed=journeyThresholds.filter(marker=>!journey.acknowledged.includes(marker)&&
      !atThreshold(beforeSunday?.balance,stored.target,marker)&&atThreshold(afterSunday.balance,stored.target,marker));
    for(const threshold of crossed){
      journey.acknowledged.push(threshold);
      append('J01',{threshold,balance:afterSunday.balance,target:stored.target,date:afterSunday.end},
        'J01:'+stored.target+':'+threshold);
    }
  }
  if(intent==='task'){
    const changed=groups=>{
      const old=eligibleTasks(previous.records,groups),updated=eligibleTasks(next.records,groups);
      return !complete(old)&&complete(updated)&&old.some(row=>!row.data.done&&updated.some(item=>item.id===row.id&&item.data.done))?updated.length:0;
    };
    const essentials=changed(['VISA','HOUSING','INSURANCE']);
    if(essentials)append('J02',{count:essentials});
    const settling=changed(['ARRIVAL']);
    if(settling&&has('J04'))append('J05',{count:settling});
  }
  if(intent==='departure'&&date===next.settings.departure_date&&!has('J07'))append('J03');
  if(intent==='arrival'&&!has('J04')&&!has('J07')){
    append('J04');
    const settling=eligibleTasks(next.records,['ARRIVAL']);
    if(complete(settling))append('J05',{count:settling.length});
  }
  if(intent==='trip'&&!has('J07')){
    const trip=next.records.find(row=>row.id===tripId&&row.entity==='trip');
    if(trip&&trip.data.status!=='CANCELLED')append('J06',{
      tripId,name:trip.data.destination?.trim()||trip.data.description,
      motif:tripMotifs.includes(motif)?motif:'route',
    },'J06:'+trip.id);
  }
  if(intent==='completion'&&has('J04')&&!has('J07'))append('J07');
  if(added.length)next.settings.exchange_journey=journey;
  return added;
}

export function validateJourney(settings) {
  const state=settings.exchange_journey;
  if(state===undefined)return;
  const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
    Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
  const integer=(value,max)=>Number.isSafeInteger(value)&&value>0&&value<=max;
  const validEvent=row=>row&&Object.hasOwn(milestones,row.kind)&&typeof row.id==='string'&&row.id.length<=210&&validDate(row.date)&&
    (row.kind==='J06'?typeof row.tripId==='string'&&row.id==='J06:'+row.tripId&&
      typeof row.name==='string'&&row.name.trim()&&row.name.length<=240&&tripMotifs.includes(row.motif):
      row.kind==='J01'?journeyThresholds.includes(row.threshold)&&integer(row.target,100000000000)&&
        Number.isSafeInteger(row.balance)&&atThreshold(row.balance,row.target,row.threshold)&&row.id==='J01:'+row.target+':'+row.threshold:
        row.id===row.kind&&(!['J02','J05'].includes(row.kind)||integer(row.count,1000000)));
  if(!state||state.target!==null&&!integer(state.target,100000000000)||
    !Array.isArray(state.acknowledged)||new Set(state.acknowledged).size!==state.acknowledged.length||
    !state.acknowledged.every(marker=>journeyThresholds.includes(marker))||
    !Array.isArray(state.events)||!state.events.every(validEvent)||new Set(state.events.map(row=>row.id)).size!==state.events.length)
    throw Error('Exchange journey information is invalid.');
}

export function exchangeProgress(records,sundays) {
  const tasks=records.filter(row=>row.entity==='task'&&!row.data.trip_id);
  const stages=preparationGroups.map(group=>{
    const entries=tasks.filter(row=>group.groups.includes(row.data.group));
    const done=entries.filter(row=>row.data.done).length;
    return {...group,entries,done,complete:entries.length>0&&done===entries.length};
  });
  return {tasks,stages,achievements:[
    {id:'sunday-balance',title:'First Sunday balance',criterion:'Record a Sunday balance in Workie.',complete:sundays.length>0},
    ...stages.map(stage=>({id:stage.id,title:stage.achievement,criterion:stage.title,complete:stage.complete,chapter:stage.chapter})),
  ]};
}
export function acknowledgeProgress(storage,before,after,eligible) {
  const completed=after.achievements.filter(row=>row.complete);
  const previouslyComplete=new Set(before.achievements.filter(row=>row.complete).map(row=>row.id));
  try {
    const stored=JSON.parse(storage.getItem(acknowledgementKey)??'[]');
    const ids=new Set(Array.isArray(stored)?stored:[]);
    const crossing=completed.filter(row=>eligible.has(row.id)&&!ids.has(row.id)&&!previouslyComplete.has(row.id));
    for(const row of completed)ids.add(row.id);
    for(const id of previouslyComplete)ids.add(id);
    if(ids.size||!Array.isArray(stored))storage.setItem(acknowledgementKey,JSON.stringify([...ids]));
    return crossing.sort((first,second)=>Number(Boolean(second.chapter))-Number(Boolean(first.chapter)));
  }catch{return [];}
}
export function celebrationsEnabled(storage) {
  try{return storage.getItem(effectsKey)!=='off';}catch{return false;}
}
export function setCelebrations(storage,enabled) {
  storage.setItem(effectsKey,enabled?'on':'off');
}
