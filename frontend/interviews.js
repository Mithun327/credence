/* Private scheduling. Dates use the browser's local time for input and display.
   The API and calendar export use UTC. */
let meetings = [], scheduleFilter = 'Upcoming', scheduleDay = '', monthCursor = new Date();
let inFlightSchedule = 0, scheduleWrite = false, scheduleRead = 0, mostRecentSync = 0;

const clock = () => Math.floor(Date.now()/1000);
const interviewFor = id => meetings.find(m=>m.target===id);
const zoneName = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local time';
const asDate = sec => new Date(sec*1000);
const relativeDate = sec => asDate(sec).toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short',year:'numeric'});
const hourMinute = sec => asDate(sec).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
function interviewTime(start,minutes){
 const end=start+minutes*60;
 const nextDay=asDate(start).toDateString()!==asDate(end).toDateString();
 return relativeDate(start)+' · '+hourMinute(start)+' – '+(nextDay?relativeDate(end)+' · ':'')+hourMinute(end);
}
const dayKey = date => [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
const localDateTime = date => dayKey(date)+'T'+String(date.getHours()).padStart(2,'0')+':'+String(date.getMinutes()).padStart(2,'0');
const datesOffered = m => m.chosen?[m.chosen]:m.slots;
const unreadMeetings = () => meetings.filter(m=>m.unread).length;

function interviewStatus(m){
 if(m.status==='Confirmed'&&m.chosen+m.duration*60<=clock())return 'Past';
 if(m.status==='Invited'&&!m.slots.some(t=>t>clock()))return 'Expired';
 return m.status;
}
function activeInterview(m){
 return ['Confirmed','Invited','New times requested'].includes(interviewStatus(m));
}
function nextInterviewTime(m){
 return m.chosen || m.slots.find(t=>t>clock()) || m.slots[m.slots.length-1];
}
function statusText(m){
 const status=interviewStatus(m);
 if(status==='Invited')return m.host?'Awaiting reply':'Invitation';
 if(status==='New times requested')return m.host?'New times requested':'Awaiting new times';
 return status;
}
function interviewLabel(m){
 const cls=interviewStatus(m)==='Confirmed'?'positive':activeInterview(m)?'interview':'closed';
 return `<span class="hiring-stage ${cls}">${esc(statusText(m))}</span>`;
}
function showInterviewLink(item){
 if(!item.sprint||(!item.is_owner&&!item.is_builder))return '';
 const session=interviewFor(item.id);
 if(!session&&!item.is_owner)return '';
 return `<section class="schedule-link"><div>${icons[14]}<strong>Interview</strong> ${session?interviewLabel(session):''}</div>
 <button onclick="${session?'showInterview('+item.id+')':'offerTimes('+item.id+')'}">${session?'View interview':'Schedule interview'} ↗</button></section>`;
}
function noticeHtml(){
 const list=meetings.slice().sort((a,b)=>Number(b.unread)-Number(a.unread)||b.updated-a.updated);
 return `${activityPanel()}<section class="panel notices"><header><h3>Interview updates</h3><button class="quiet" onclick="go('Interviews')">View schedule ↗</button></header>
 ${list.map(m=>`<button class="event-note" onclick="showInterview(${m.target})">${avatar(m.person)}<span><strong>${esc(m.person)} · ${esc(statusText(m))}</strong><small>${esc(m.title)} · ${esc(relativeDate(m.updated))}</small></span>${m.unread?'<i class="unread-dot" aria-label="Unread"></i>':''}<span>↗</span></button>`).join('')||'<p>Your interview invitations and replies will appear here.</p>'}</section>
 <section class="panel"><h3>Assessment updates</h3>${rows(own('verification'),()=>'', 'Assessment decisions will appear here.')}</section>`;
}
function scheduleCalendar(){
 const y=monthCursor.getFullYear(),m=monthCursor.getMonth();
 const first=(new Date(y,m,1).getDay()+6)%7, days=new Date(y,m+1,0).getDate();
 const today=dayKey(new Date());
 const counts=new Map();
 meetings.forEach(meeting=>{
  if(!['Invited','Confirmed','Past'].includes(interviewStatus(meeting)))return;
  for(const time of datesOffered(meeting)){
   if(!meeting.chosen&&time<=clock())continue;
   const k=dayKey(asDate(time));counts.set(k,(counts.get(k)||0)+1);
  }
 });
 const cells=Array.from({length:first+days},(_,index)=>{
  const day=index-first+1;
  if(day<=0)return '<span></span>';
  const date=new Date(y,m,day),key=dayKey(date),n=counts.get(key)||0;
  return `<button class="${today===key?'today ':''}${n?'marked ':''}" aria-pressed="${scheduleDay===key}" aria-label="${esc(date.toLocaleDateString())}, ${n} time slots" onclick="pickDay('${key}')">${day}</button>`
 }).join('');
 return `<section class="panel planner"><header><button class="quiet" aria-label="Previous month" onclick="changeMonth(-1)">‹</button><strong>${esc(monthCursor.toLocaleDateString(undefined,{month:'long',year:'numeric'}))}</strong><button class="quiet" aria-label="Next month" onclick="changeMonth(1)">›</button></header>
 <div class="month-grid">${['M','T','W','T','F','S','S'].map(d=>'<small>'+d+'</small>').join('')}${cells}</div>
 <footer><small>Local time · ${esc(zoneName())}</small><button class="quiet" onclick="changeMonth(0)">Today</button></footer></section>`
}
function pickDay(key){
 scheduleDay=scheduleDay===key?'':key;
 if(!scheduleDay)scheduleFilter='Upcoming';
 else scheduleFilter='All';
 render(false);
}
function changeMonth(delta){
 monthCursor=delta===0?new Date():new Date(monthCursor.getFullYear(),monthCursor.getMonth()+delta,1);
 if(!delta){scheduleDay=dayKey(monthCursor);scheduleFilter='All'}
 else if(scheduleDay){scheduleDay='';scheduleFilter='Upcoming'}
 render(false);
}
function chooseScheduleFilter(f){scheduleDay='';scheduleFilter=f;render(false)}
function meetingCard(m){
 const t=scheduleDay?datesOffered(m).find(v=>(m.chosen||v>clock())&&dayKey(asDate(v))===scheduleDay):nextInterviewTime(m);
 const date=asDate(t),status=interviewStatus(m);
 const count=m.slots.filter(v=>v>clock()).length;
 const time=m.chosen?interviewTime(t,m.duration):status==='Invited'?count+' proposed time'+(count===1?'':'s')+' · '+m.duration+' min':relativeDate(m.updated);
 return `<article class="meeting-row"><div class="date-stamp"><small>${esc(date.toLocaleDateString(undefined,{month:'short'}))}</small><strong>${date.getDate()}</strong></div>
 <div class="meeting-description"><div>${m.unread?'<i class="unread-dot" aria-label="Unread"></i>':''}<strong>${esc(m.person)}</strong>${interviewLabel(m)}</div><span>${esc(m.title)}</span>
 <small>${esc(time)} · ${esc(m.mode)}</small></div>
 <button class="${m.unread?'':'secondary'}" onclick="showInterview(${m.target})">${status==='Invited'&&!m.host?'Respond':status==='New times requested'&&m.host?'Review request':'Details'} ↗</button></article>`;
}
function schedulePage(){
 const recruiter=user.role==='recruiter';
 const list=meetings.filter(m=>scheduleDay?['Invited','Confirmed','Past'].includes(interviewStatus(m))&&datesOffered(m).some(t=>(m.chosen||t>clock())&&dayKey(asDate(t))===scheduleDay):
 (scheduleFilter==='Upcoming'?activeInterview(m):scheduleFilter==='History'?!activeInterview(m):scheduleFilter==='Unread'?m.unread:true))
 .sort((a,b)=>scheduleFilter==='Upcoming'?nextInterviewTime(a)-nextInterviewTime(b):b.updated-a.updated);
 return `<div class="meeting-layout"><section class="panel meetings"><div class="agenda-head"><div class="schedule-filters">
 ${['Upcoming','Unread','History','All'].map(f=>`<button aria-pressed="${!scheduleDay&&scheduleFilter===f}" onclick="chooseScheduleFilter('${f}')">${f}${f==='Unread'&&unreadMeetings()?' ('+unreadMeetings()+')':''}</button>`).join('')}</div></div>
 ${scheduleDay?`<button class="day-filter" onclick="pickDay('${scheduleDay}')">${esc(new Date(scheduleDay+'T12:00:00').toLocaleDateString(undefined,{dateStyle:'medium'}))} ×</button>`:''}
 ${list.map(meetingCard).join('')||`<div class="empty-state agenda-empty"><span class="empty-icon">${icons[14]}</span><h3>${scheduleDay?'No meetings on this date':scheduleFilter==='Unread'?'You’re all caught up':scheduleFilter==='History'?'No past interviews':'No scheduled interviews'}</h3>
 <p>${scheduleDay?'Choose another day or clear the date.':recruiter?'Open a candidate’s submission to propose an interview.':'When a recruiter offers interview times, you can choose one here.'}</p>
 ${scheduleDay?btn('Clear date',`pickDay('${scheduleDay}')`):btn(recruiter?'Candidate inbox':'View submissions',"go('Submissions')")}</div>`}</section>
 <div class="agenda-side">${scheduleCalendar()}<section class="panel agenda-note"><h3>Availability</h3><p>Credence checks for conflicts with confirmed interviews. Your external calendars stay separate.</p></section></div></div>`;
}
function overviewMeeting(){
 const list=meetings.filter(activeInterview).sort((a,b)=>Number(b.unread)-Number(a.unread)||nextInterviewTime(a)-nextInterviewTime(b));
 const m=list[0];
 if(!m)return '';
 return `<section class="panel next-meeting"><span class="slot-icon">${icons[14]}</span><div><small>${esc(statusText(m))} · ${esc(m.title)}</small><strong>${esc(m.person)} ${m.chosen?' · '+esc(interviewTime(m.chosen,m.duration)):''}</strong></div><button onclick="showInterview(${m.target})">View interview ↗</button></section>`
}
let agendaSignature='';
function signature(data){
 return dayKey(new Date())+'-'+data.map(m=>[interviewStatus(m),m.slots.filter(t=>t>clock()).length].join('/')).join(',');
}
function updateScheduleCounts(){
 agendaSignature=signature(meetings);
 const unread=unreadMeetings(),n=$('interview-count');
 if(n){n.textContent=String(unread);n.classList.toggle('hidden',!unread)}
 const bell=$('updates-bell');
 const total=unread+alerts.filter(a=>!a.seen).length;
 if(bell){bell.classList.toggle('has-news',total>0);bell.setAttribute('aria-label',total?'Notifications, '+total+' unread updates':'Notifications')}
}
async function syncSchedule(button=null,silent=false){
 if(!user||scheduleWrite||inFlightSchedule&&silent)return;
 const seq=++scheduleRead,uid=user.id;inFlightSchedule=seq;
 if(button)button.disabled=true;
 try{
  const data=await api('interviews');
  if(seq!==scheduleRead||uid!==user?.id)return;
  const changed=JSON.stringify(data)!==JSON.stringify(meetings)||agendaSignature!==signature(data);
  meetings=data;mostRecentSync=Date.now();
  if((changed||!silent) && ['Interviews','Notifications','Overview'].includes(page))render(false);
  updateScheduleCounts();
  if(!silent)toast('Interviews updated');
 }catch(err){
  if(uid!==user?.id)return;
  if(err.status===401){user=null;closeModal();landing();toast('Session ended. Please sign in again.')}
  else if(!silent)toast(err.message)
 }
 finally{if(seq===inFlightSchedule)inFlightSchedule=0;if(button)button.disabled=false}
}
async function writeSchedule(action,id,revision,extra={}){
 if(scheduleWrite)throw Error('An update is still saving.');
 const uid=user.id;
 scheduleWrite=true;scheduleRead++;
 try{
  const data=await api('interviews',{action,target:id,revision,...extra});
  if(uid!==user?.id)return false;
  meetings=data;mostRecentSync=Date.now();
  updateScheduleCounts();
  if(['Interviews','Overview','Notifications'].includes(page))render(false);
  return true
 }finally{scheduleWrite=false}
}
function offerTimes(id){
 const sub=all('submission').find(r=>r.id===id)||(currentDetail?.id===id?currentDetail:null),prior=interviewFor(id);
 if(!sub&&!prior){toast('Refresh the submission inbox first.');return}
 const person=sub?.name||prior?.person||'Candidate',title=sub?.data.title||prior?.title||'Project';
 const revision=prior?.revision||0;
 $('modal').innerHTML=`<div class="panel interview-dialog"><header><h2>Schedule interview</h2><button class="secondary" aria-label="Close dialog" onclick="closeModal()">×</button></header>
 <div class="person">${avatar(person)}<div><strong>${esc(person)}</strong><small>${esc(title)}</small></div></div>
 ${prior?.response?`<blockquote>${esc(prior.response)}</blockquote>`:''}
 <form id="offer-form"><fieldset><legend>Proposed times · ${esc(zoneName())}</legend><p>Offer up to three times. The candidate sees them in their local time.</p>
 <div id="slot-fields"><label>First choice<input type="datetime-local" name="slot" required min="${localDateTime(new Date())}"></label></div>
 <button class="quiet" type="button" id="add-time" onclick="addTime()">+ Add another time</button></fieldset>
 <div class="interview-fields"><label>Length<select name="duration">${[15,30,45,60,90,120].map(n=>`<option value="${n}" ${n===(prior?.duration||30)?'selected':''}>${n} minutes</option>`).join('')}</select></label>
 <label>Format<select name="mode" onchange="placeLabel(this.value)"><option>Video</option><option ${prior?.mode==='In person'?'selected':''}>In person</option></select></label></div>
 <label><span id="location-label">${prior?.mode==='In person'?'Meeting address':'Video meeting link (HTTPS)'}</span><input required maxlength="1500" type="${prior?.mode==='In person'?'text':'url'}" name="location" value="${esc(prior?.location||'')}"></label>
 <label>Message for candidate (optional)<textarea name="message" rows="2" maxlength="1000" placeholder="What should they prepare?">${esc(prior?.message||'')}</textarea></label>
 <p class="form-hint">Delivered in Credence. Sending new times replaces the previous invitation. Hiring stage stays unchanged.</p>
 <button type="submit">Send invitation ↗</button></form></div>`;
 showModal();
 const formEl=$('offer-form');
 formEl.onsubmit=async event=>{
  event.preventDefault();const fields=new FormData(formEl);
  const slots=fields.getAll('slot').map(value=>{
   const date=new Date(value);
   return Number.isFinite(date.getTime())&&localDateTime(date)===value?Math.floor(date.getTime()/1000):0
  });
  if(slots.some(t=>t<=clock())){toast('Choose a valid future time.');return}
  await performInterviewAction(formEl.querySelector('[type=submit]'),'propose',id,revision,{
   slots,duration:Number(fields.get('duration')),mode:fields.get('mode'),location:fields.get('location'),message:fields.get('message')
  },'Invitation sent in Credence');
 };
}
function addTime(){
 const area=$('slot-fields');
 if(area.children.length>=3)return;
 area.insertAdjacentHTML('beforeend',`<div class="time-field"><label>Alternative time<input name="slot" type="datetime-local" required min="${localDateTime(new Date())}"></label><button type="button" class="secondary" aria-label="Remove time" onclick="this.parentNode.remove();$('add-time').hidden=false">×</button></div>`);
 $('add-time').hidden=area.children.length>=3;
}
function placeLabel(mode){
 $('location-label').textContent=mode==='Video'?'Video meeting link (HTTPS)':'Meeting address';
 const input=$('offer-form').elements.namedItem('location');input.value='';input.type=mode==='Video'?'url':'text'
}
async function performInterviewAction(button,action,id,revision,extra,success){
 const previous=button.textContent,version=modalVersion;
 button.disabled=true;button.textContent='Saving…';
 try{
  if(await writeSchedule(action,id,revision,extra)){
   if(version===modalVersion){closeModal();scheduleDay='';scheduleFilter=['decline','cancel'].includes(action)?'History':'Upcoming';if(page==='Interviews')render(false);else go('Interviews')}
   toast(success)
  }
 }catch(err){toast(err.message);if(err.status===409)syncSchedule(null,true)}
 finally{button.disabled=false;button.textContent=previous}
}
function showInterview(id){
 const m=interviewFor(id);
 if(!m){toast('Refresh Interviews to see the latest update.');return}
 const status=interviewStatus(m),available=m.slots.filter(t=>t>clock());
 const canPropose=m.host&&status!=='Confirmed',canCancel=m.host&&['Invited','New times requested','Confirmed'].includes(m.status)&&(!m.chosen||m.chosen>clock());
 const message=m.host?'Your invitation':'Recruiter’s message';
 $('modal').innerHTML=`<div class="panel interview-dialog"><header><h2>Interview details</h2><button class="secondary" onclick="closeModal()" aria-label="Close dialog">×</button></header>
 <div class="person">${avatar(m.person)}<div><strong>${esc(m.person)}</strong><small>${esc(m.title)}</small></div>${interviewLabel(m)}</div>
 <div class="meeting-info"><strong>${esc(m.mode)} · ${m.duration} min</strong><small>${esc(zoneName())}</small></div>
 ${m.message?`<h3>${message}</h3><blockquote>${esc(m.message)}</blockquote>`:''}
 ${m.response?`<h3>${m.host?'Candidate reply':'Your reply'}</h3><blockquote>${esc(m.response)}</blockquote>`:''}
 ${m.cancellation?`<p>Cancellation note · ${esc(m.cancellation)}</p>`:''}
 ${status==='Confirmed'||status==='Past'?`<div class="confirmed-time">${icons[14]}<strong>${esc(interviewTime(m.chosen,m.duration))}</strong></div>`:''}
 ${['Invited','Confirmed','Past'].includes(status)?(m.mode==='Video'?safeLink(m.location,'Open meeting link'):`<p>Meeting address · ${esc(m.location)}</p>`):''}
 ${status==='Invited'?`<fieldset class="time-options"><legend>${m.host?'Proposed times':'Choose a time'}</legend>${available.map((t,i)=>`<label>${m.host?'':`<input type="radio" name="selected-time" value="${t}" ${i===0?'checked':''}>`}${esc(interviewTime(t,m.duration))}</label>`).join('')}</fieldset>`:''}
 ${status==='Expired'?'<p>The proposed times have passed.</p>':''}
 ${!m.host&&status==='Invited'?'<label>Reply (optional)<textarea id="slot-reply" maxlength="1000" rows="2"></textarea></label>':''}
 <div class="actions">
 ${!m.host&&status==='Invited'?`<button onclick="acceptMeeting(${id},this)">Confirm time</button><button class="secondary" onclick="meetingNote(${id},'decline')">Decline</button>`:''}
 ${!m.host&&(['Invited','Expired'].includes(status)||(status==='Confirmed'&&m.chosen>clock()))?`<button class="secondary" onclick="meetingNote(${id},'request')">Request new times</button>`:''}
 ${canPropose?`<button onclick="offerTimes(${id})">${status==='Invited'?'Replace times':'Propose new times'}</button>`:''}
 ${status==='Confirmed'?`<button class="secondary" onclick="downloadMeeting(${id})">Save to calendar ↓</button>`:''}
 ${canCancel?`<button class="secondary danger" onclick="meetingNote(${id},'cancel')">Cancel interview</button>`:''}
 <button class="quiet" onclick="openSubmission(${id})">View project ↗</button></div></div>`;
 showModal();
 $('modal').dataset.interviewRevision=String(m.revision);
 if(m.unread)return markInterviewRead(m);
}
async function markInterviewRead(m){
 const uid=user?.id;
 try{
  await api('interviews',{action:'read',target:m.target,revision:m.revision});
  const current=interviewFor(m.target);
  if(user?.id===uid&&current?.revision===m.revision){
   current.unread=false;updateScheduleCounts();
   if(['Notifications','Interviews'].includes(page))render(false);
  }
 }catch(err){if(err.status===409)syncSchedule(null,true)}
}
function acceptMeeting(id,button){
 const chosen=Number($('modal').querySelector('input[name=selected-time]:checked')?.value);
 if(!chosen){toast('Choose an available time first.');return}
 return performInterviewAction(button,'accept',id,Number($('modal').dataset.interviewRevision),{chosen,response:$('slot-reply')?.value||''},'Interview confirmed');
}
function meetingNote(id,action){
 const revision=Number($('modal').dataset.interviewRevision),current=interviewFor(id);
 const request=action==='request',cancel=action==='cancel';
 const label=request?'Request new times':cancel?'Cancel interview':'Decline invitation';
 form(label,[['body',request?'When are you available? Include your time zone.':'Note (optional)','textarea',{optional:!request,value:$('slot-reply')?.value||''}]],async d=>{
  if(await writeSchedule(action,id,revision,{[cancel?'message':'response']:d.body})){
   scheduleDay='';scheduleFilter=request?'Upcoming':'History';
   if(page==='Interviews')render(false);else go('Interviews');
   toast(request?'Request sent':cancel?'Interview cancelled':'Invitation declined')
  }
 },{label,intro:request&&current.chosen?'This releases your confirmed time. The recruiter will see your request in Credence.':'The other participant will see your response in Credence.'});
}
function calendarText(m){
 const fmt=t=>asDate(t).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
 const quote=s=>String(s).replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/([,;])/g,'\\$1');
 const fold=line=>{
  let result='',length=0;
  for(const c of line){
   const n=new TextEncoder().encode(c).length;
   if(length+n>75){result+='\r\n ';length=1}
   result+=c;length+=n
  }return result;
 };
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Credence//Interviews//EN','BEGIN:VEVENT',
 'UID:credence-'+m.target+'-'+m.chosen+'@credence.local','SEQUENCE:'+m.revision,'DTSTAMP:'+fmt(clock()),
 'DTSTART:'+fmt(m.chosen),'DTEND:'+fmt(m.chosen+60*m.duration),'SUMMARY:'+quote('Interview with '+m.person),
 'DESCRIPTION:'+quote(m.title),'LOCATION:'+quote(m.location),'END:VEVENT','END:VCALENDAR',''].map(fold).join('\r\n')
}
function downloadMeeting(id){
 const m=interviewFor(id);if(!m||interviewStatus(m)!=='Confirmed')return;
 const url=URL.createObjectURL(new Blob([calendarText(m)],{type:'text/calendar;charset=utf-8'}));
 const link=document.createElement('a');link.href=url;link.download='credence-interview-'+id+'.ics';document.body.appendChild(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1500);toast('Calendar file created. Later changes require a new export.');
}
