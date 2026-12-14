import {emptyLedger} from './ledger.mjs';
import {saveSundaySavings,saveWeeklyIncomeTotal} from './weekly-settlement.mjs';
import {places,schedule} from './p4-map/model.js';

const stage = (id, mode, from, to, minutes, status, note) => ({id, mode, from, to, minutes, status, note});
export const fixtures = {
  poland: {
    name:'Baltic to the Tatras', description:'Gdańsk · Kraków · Zakopane', start:'2027-03-26T08:10:00+01:00',
    startNote:'Long weekend itinerary', budget:680, spent:240,
    stages:[
      stage('out','flight','vie','gdn',240,'Booked','Includes the airport time allowance. Keep the boarding pass and rail connection offline.'),
      stage('gdn','stay','gdn','gdn',3360,'Booked','Stay near the Motława. Save Saturday morning for the shipyard and the waterfront.'),
      stage('rail','train','gdn','krk',300,'Estimated','Reserve a seat for the long transfer. Allow time to pick up lunch at the station.'),
      stage('krk','stay','krk','krk',2700,'Booked','Early check-in in Kazimierz. Keep the afternoon open for Wawel and the river.'),
      stage('coach','bus','krk','zak',180,'Estimated','Board near the main station. Allow extra time for mountain traffic.'),
      stage('zak','stay','zak','zak',2940,'Planned','Keep the ridge walk weather-dependent. On a wet day, choose the town and valley route.'),
      stage('home','bus','zak','vie',360,'Estimated','Reserve a flexible coach fare and revisit the connection once the timetable is published.'),
    ],
  },
  danube: {
    name:'A Danube weekend', description:'Brno · Bratislava', start:'2026-11-13T17:25:00+01:00',
    startNote:'Two-city weekend', budget:275, spent:86,
    stages:[
      stage('out','train','vie','brz',92,'Completed','Seat reservation saved with the ticket.'),
      stage('brz','stay','brz','brz',1098,'Completed','Saturday morning at the market.'),
      stage('coach','bus','brz','bts',105,'Estimated','Confirm the departure stop before leaving the hotel.'),
      stage('bts','stay','bts','bts',1275,'Planned','Walk the river in the morning. Leave the afternoon flexible.'),
      stage('home','unknown','bts','vie',null,'Times unknown','Return operator and timetable are still open.'),
    ],
  },
};
export const sampleDate='2026-12-07';
export const itineraries=structuredClone({
  poland:fixtures.poland, danube:fixtures.danube,
});
export const tripPlanningExamples=Object.freeze({
  brno:{tentativeDate:true,approximate:'About one day',purpose:'A possible day trip for the market and architecture. Travel times are open.',
    next:'Compare the rail options before choosing a departure.'},
  lakes:{approximate:'About two days',candidates:['Hallstatt','Bad Ischl'],
    next:'Choose which towns to visit and compare rail and coach estimates.'},
  poland:{approved:true},
});
const confirmedTimes={poland:new Set(['out']),danube:new Set(['out','brz'])};
for(const [id,itinerary] of Object.entries(itineraries)){
  const baseline=schedule(itinerary);
  itinerary.stages.forEach((stage,index)=>{
    stage.sampleStart=stage.minutes===null?null:baseline.stages[index].start;
    stage.timeState=stage.minutes===null?'Unknown':confirmedTimes[id].has(stage.id)?'Confirmed':
      stage.status==='Planned'?'Tentative':'Estimated';
  });
}
const row=(id,entity,description,data)=>({id,entity,revision:1,data:{description,currency:'HKD',...data}});
const item=(id,description,category,amount,data={})=>row(id,'budget_item',description,{category,amount,priority:'MEDIUM',due_date:null,...data});
const trip=(id,description,destination,start_date,end_date,data={})=>row(id,'trip',description,{destination,start_date,end_date,status:'PLANNED',...data});
const cost=(id,trip_id,description,category,amount,data={})=>row(id,'trip_budget_item',description,{trip_id,category,amount,priority:'MEDIUM',due_date:null,...data});
const booking=(id,budget_item_id,description,amount,data={})=>row(id,'expense',description,{budget_item_id,amount,date:'2026-11-25',type:'SPECIAL',
  weekly_balance_effect:'BUDGET_ONLY',...data});
const note='The ticket covers the outbound and return flights. Download the baggage and seat confirmation before departure. Keep the airline receipt and card statement together for the exchange reimbursement.';
export function stageZeroLedger(){
  const ledger=emptyLedger();
  Object.assign(ledger.settings,{theme:'dark',language:'en',departure_date:'2027-02-21',history_setup_complete:true});
  const flight=item('flight','Hong Kong–Vienna return flight','TRANSPORT',5000,{currency:'CNY',completed_on:'2026-11-25',note});
  flight.budgetBaseline={amount:6500,currency:'HKD',at:'2026-11-01'};
  ledger.records=[
    flight,
    booking('flight-pay','flight','Airline card payment',4498,{currency:'CNY',note:'Card statement settlement is still pending.'}),
    item('pass','Vienna Youth Annual Pass','TRANSPORT',2648.52,{due_date:'2027-02-17'}),
    item('airport','Airport transfers · 機場接送','TRANSPORT',340),
    item('residence','Spring term student residence','HOUSING',34600,{due_date:'2027-01-12',note:'Four months at the student residence.'}),
    booking('residence-pay','residence','Residence reservation',6400,{date:'2026-11-24'}),
    item('meals','Groceries and campus meals','FOOD',7800),
    item('culture','Concerts and museum programme','LEISURE',2850),
    item('insurance','Exchange insurance · 交流保險','OTHERS',2125),
    item('visa','Residence permit and paperwork','OTHERS',935),
    trip('poland','Baltic to the Tatras','Gdańsk · Kraków · Zakopane','2027-03-26','2027-04-02',{status:'CONFIRMED',
      note:'Save the rail connection and support numbers offline. The ridge walk is weather-dependent. Keep coach reservations flexible.'}),
    trip('danube','A Danube weekend','Brno · Bratislava','2026-11-13','2026-11-15',{note:'Return transport still needs a confirmed timetable.'}),
    trip('brno','A day in Brno','Brno','2027-04-10','2027-04-10'),
    trip('lakes','Salzkammergut lakes','Hallstatt · Bad Ischl',null,null,{note:'Compare rail and coach options once spring timetables open.'}),
    trip('zurich','Zürich architecture weekend','Zürich','2027-05-04','2027-05-06',{status:'CANCELLED'}),
    cost('poland-transport','poland','Flights, rail and coach','TRANSPORT',3175),
    booking('poland-flight','poland-transport','Gdańsk flight booking',935,{date:'2026-11-28'}),
    cost('poland-bed','poland','Guesthouses and mountain lodge','HOUSING',3520),
    booking('poland-hotel','poland-bed','Gdańsk guesthouse deposit',1100,{date:'2026-11-27'}),
    cost('poland-outings','poland','Meals, museum and ridge walk','FOOD',1680),
    cost('danube-rides','danube','Rail and coach','TRANSPORT',980),
    booking('danube-pay','danube-rides','Brno train tickets',360,{date:'2026-11-04'}),
    cost('danube-bed','danube','Guesthouse','HOUSING',860),
    cost('brno-rail','brno','Return train and local transit','TRANSPORT',420),
    cost('lakes-plan','lakes','Lake district travel allowance','TRANSPORT',1150),
    row('grant','grant','Exchange mobility award',{amount:57000,status:'已批核等待發放',expected_date:'2027-01-15'}),
    row('cny-reference','fx_quote','Sample historical CNY rate',{currency:'CNY',date:'2026-11-25',rate:5298.64/4498,source:'Synthetic historical quote'}),
    row('eur-reference','fx_quote','Sample planning EUR rate',{currency:'EUR',date:'2026-11-25',rate:8.53,source:'Synthetic planning quote'}),
  ];
  // Explicit sample workspace only: persist the synthetic stages through the same schema.
  for(const [trip_id,itinerary] of Object.entries(itineraries))for(const [sequence,stage] of schedule(itinerary).stages.entries()){
    const from=places[stage.from],to=places[stage.to];
    ledger.records.push({id:'sample-itinerary:'+trip_id+':'+stage.id,entity:'itinerary_stage',revision:1,data:{
      description:stage.mode==='stay'?'Stay in '+to.name:from.name+' to '+to.name,trip_id,sequence,mode:stage.mode,
      departure_location:from.name,arrival_location:to.name,departure_zone:from.zone,arrival_zone:to.zone,
      departure_at:stage.start===null?null:new Date(stage.start).toISOString(),arrival_at:stage.end===null?null:new Date(stage.end).toISOString(),
      departure_lat:from.lat,departure_lon:from.lon,arrival_lat:to.lat,arrival_lon:to.lon,duration_minutes:stage.minutes,
      timing:stage.timeState==='Confirmed'?'CONFIRMED':stage.minutes===null?'UNKNOWN':'ESTIMATE',planning_status:'APPROVED',
      booking_status:stage.status==='Booked'?'CONFIRMED':stage.status==='Completed'?'COMPLETED':'PLANNED',note:stage.note,source:'Synthetic sample itinerary'}});
  }
  saveSundaySavings(ledger.settings,'2026-11-22',108900);
  saveSundaySavings(ledger.settings,'2026-11-29',189200);
  saveSundaySavings(ledger.settings,'2026-12-06',231900);
  saveWeeklyIncomeTotal(ledger,'2026-12-06',133000,sampleDate);
  return ledger;
}
