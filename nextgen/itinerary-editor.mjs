import {translate} from './i18n.mjs';
import {instantFromLocal,localInput} from './itinerary.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function itineraryForm(data,costs,adding,language){
  const t=key=>esc(translate(key,language));
  const input=(key,label,type='text',value=data[key]??'')=>'<label>'+t(label)+'<input name="'+key+'" type="'+type+'" value="'+esc(value)+'"'+(type==='number'?' step="any"':'')+'></label>';
  const select=(key,label,values,value=data[key])=>'<label>'+t(label)+'<select name="'+key+'">'+values.map(([id,name])=>'<option value="'+id+'"'+(id===value?' selected':'')+'>'+t(name)+'</option>').join('')+'</select></label>';
  const text=(key,label)=>'<label>'+t(label)+'<textarea name="'+key+'" rows="2">'+esc(data[key])+'</textarea></label>';
  const location=(prefix,label)=>'<fieldset><legend>'+t(label)+'</legend>'+input(prefix+'_location','Location / airport / station')+input(prefix+'_country','Country')+
    input(prefix+'_local','Local date and time','datetime-local',localInput(data[prefix+'_at'],data[prefix+'_zone']))+
    input(prefix+'_date','Date if time is unknown','date',data[prefix+'_date']??'')+input(prefix+'_zone','Time zone, e.g. Europe/Vienna')+'</fieldset>';
  return '<form class="p4-itinerary-form"><h3>'+t(adding?'Add stage':'Edit stage')+'</h3><div class="p4-stage-fields">'+
    input('description','Stage name')+select('mode','Stage type',[['unknown','Transport · mode pending'],['flight','Flight'],['train','Train'],['bus','Coach'],['walk','Walk'],['car','Car'],['ferry','Ferry'],['stay','Destination stay']])+input('sequence','Order','number')+
    location('departure','Departure / stay begins')+location('arrival','Arrival / stay ends')+
    input('duration_minutes','Known or estimated duration · minutes','number')+
    select('timing','Times',[['UNKNOWN','Unknown'],['ESTIMATE','Estimated'],['CONFIRMED','Confirmed']])+
    select('planning_status','Planning decision',[['PROPOSED','Proposed'],['APPROVED','Approved by me']])+
    select('booking_status','Booking',[['UNVERIFIED','Not verified'],['PLANNED','Not booked'],['CONFIRMED','Verified booking'],['CANCELLED','Cancelled'],['COMPLETED','Completed']])+
    input('operator','Operator')+input('service_number','Flight / train / service number')+
    '<label>'+t('Linked planned cost')+'<select name="budget_item_id"><option value="">'+t('None')+'</option>'+costs.map(row=>'<option value="'+esc(row.id)+'"'+(row.id===data.budget_item_id?' selected':'')+'>'+esc(row.data.description)+'</option>').join('')+'</select></label>'+
    text('accommodation','Accommodation')+text('transfer','Transfer information')+text('note','Operational Notes')+text('source','Booking or research source')+
    '<details><summary>'+t('Map locations')+'</summary>'+['departure','arrival'].map(prefix=>input(prefix+'_lat',(prefix==='departure'?'Departure':'Arrival')+' latitude','number')+input(prefix+'_lon',(prefix==='departure'?'Departure':'Arrival')+' longitude','number')).join('')+(data.route_geometry?'<label><input type="checkbox" name="remove_route">'+t('Remove saved route geometry')+'</label>':'')+'</details></div>'+
    '<p role="alert"></p><footer>'+ '<button type="button" class="p4-btn" data-act="cancel-stage">'+t('Cancel')+'</button><button type="submit" class="p4-btn p4-emphasis">'+t('Save stage')+'</button></footer></form>';
}
export function readItineraryForm(form,original={}){
  const fields=Object.fromEntries(new FormData(form)),data={...original};
  for(const key of ['description','mode','timing','planning_status','booking_status','operator','service_number','accommodation','transfer','note','source']){
    const value=fields[key].trim();data[key]=value||(['operator','service_number'].includes(key)?null:value);
  }
  data.sequence=Number(fields.sequence);
  data.duration_minutes=fields.duration_minutes===''?null:Number(fields.duration_minutes);
  data.budget_item_id=fields.budget_item_id||null;
  for(const prefix of ['departure','arrival']){
    data[prefix+'_location']=fields[prefix+'_location'].trim();
    if(!data[prefix+'_location'])data[prefix+'_location']=null;
    data[prefix+'_country']=fields[prefix+'_country']?.trim()||null;
    data[prefix+'_zone']=fields[prefix+'_zone'].trim()||null;
    data[prefix+'_at']=data[prefix+'_zone']===original[prefix+'_zone']&&fields[prefix+'_local']===localInput(original[prefix+'_at'],original[prefix+'_zone'])?
      original[prefix+'_at']??null:instantFromLocal(fields[prefix+'_local'],data[prefix+'_zone']);
    data[prefix+'_date']=fields[prefix+'_local']?.slice(0,10)||fields[prefix+'_date']||null;
    for(const part of ['lat','lon'])data[prefix+'_'+part]=fields[prefix+'_'+part]===''?null:Number(fields[prefix+'_'+part]);
  }
  if(original.route_geometry&&fields.remove_route)data.route_geometry=null;
  return data;
}
