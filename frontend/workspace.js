/* Workspace state, interactions and dashboard. */
let activityWindow=7, focusOrigin=null, lastPage='', sessionLoad=0;
const minimalMotion=()=>localStorage.motion==='reduced'||Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
document.body.classList.toggle('reduce-motion',localStorage.motion==='reduced');
function motionSetting(){
 return `<div class="setting-row"><div><h3>Motion</h3><p>Reduce transitions on this browser. Your device’s reduced motion preference takes priority.</p></div><button class="secondary" aria-pressed="${localStorage.motion==='reduced'}" onclick="toggleMotion(this)">${localStorage.motion==='reduced'?'Use device setting':'Reduce motion'}</button></div>`
}
function toggleMotion(button){
 const reduce=localStorage.motion!=='reduced';
 localStorage.motion=reduce?'reduced':'system';
 document.body.classList.toggle('reduce-motion',reduce);
 button.textContent=reduce?'Use device setting':'Reduce motion';
 button.setAttribute('aria-pressed',String(reduce))
}
function captureFocus(){
 if(!document.body.classList.contains('dialog-open'))focusOrigin=document.activeElement;
 root.inert=true;
}
function focusDialog(modal,version){
 const panel=modal.querySelector('.panel');
 if(!panel)return;
 panel.scrollTop=0;
 const heading=panel.querySelector('h2,h3');
 modal.setAttribute('aria-label',heading?.textContent||'Credence dialog');
 setTimeout(()=>{
  if(version!==modalVersion||modal.contains(document.activeElement))return;
  const target=panel.querySelector('input:not([type=hidden]),textarea,select')||panel.querySelector('button');
  target?.focus({preventScroll:true})
 },0);
}
function restoreFocus(){
 root.inert=false;
 const target=focusOrigin?.isConnected?focusOrigin:document.querySelector('#content h1');
 target?.focus({preventScroll:true});focusOrigin=null;
}
document.addEventListener('keydown',e=>{
 if(e.key!=='Tab'||!document.body.classList.contains('dialog-open'))return;
 const nodes=Array.from($('modal').querySelectorAll('a[href],button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled)')).filter(n=>n.getClientRects().length);
 if(!nodes.length)return;
 const first=nodes[0],last=nodes[nodes.length-1];
 if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
 else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
});
function preserveHeading(animate){
 const heading=document.querySelector('#content h1');
 if(heading){
  heading.tabIndex=-1;
  if(animate&&lastPage!==page&&!root.inert)heading.focus({preventScroll:true});
 }
 lastPage=page;
}
function mobileDock(){
 return `<nav class="mobile-dock" aria-label="Quick navigation">${mainLinks.map(([p,l])=>`<button data-jump="${p}" onclick="go('${p}')">${icons[navIcons[p]]}${l}</button>`).join('')}<button onclick="toggleNav()" aria-label="All workspace pages"><svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 5h16M2 10h16M2 15h16"/></svg>More</button></nav>`
}
function updateDock(){
 const account=document.querySelector('.top-user');
 if(account){if(accountPages.includes(page))account.setAttribute('aria-current','page');else account.removeAttribute('aria-current')}

 document.querySelectorAll?.('[data-jump]').forEach(b=>{
  b.classList.toggle('section-on',b.dataset.jump===primaryPage(page));if(b.dataset.jump===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')
 });
}
function slideActive(app){
 const a=app.querySelector('.nav-item.active'),b=app.querySelector(`.nav-item[data-page="${primaryPage(page)}"]`);
 if(!a||!b||a===b||minimalMotion()||!b.animate||window.innerWidth<=900)return;
 const delta=a.getBoundingClientRect().top-b.getBoundingClientRect().top;
 if(Math.abs(delta)>360)return;
 const marker=document.createElement('i');marker.className='nav-trace';b.appendChild(marker);
 const animation=marker.animate([{transform:`translateY(${delta}px)`,opacity:.65},{transform:'translateY(0)',opacity:1}],{duration:235,easing:'cubic-bezier(.22,.8,.22,1)'});
 animation.onfinish=animation.oncancel=()=>marker.remove();
}
function updateInbox(){
 // Keep active search, focus, cursor, and open filters intact when fresh records arrive.
 const current=$('inbox-results');
 if(user.role!=='recruiter'||!current){render(false);return}
 const template=document.createElement('template');template.innerHTML=submissionPage(true);
 for(const selector of ['.inbox-metrics','#due28','#inbox-results','#inbox-sprint']){
  const el=document.querySelector(selector), next=template.content.querySelector(selector);
  if(el&&next&&el.innerHTML!==next.innerHTML)el.innerHTML=next.innerHTML
 }
}
async function load(){
 const seq=++sessionLoad;
 try{
  const data=await api('workspace');
  if(seq!==sessionLoad)return;
  resetMail(data.inbox);alerts=data.alerts||[];companies=data.companies||[];activityTime=Date.now();user=data.user;records=data.records;people=data.people;sprintData=data.sprints;scoreData=data.score;
  meetings=data.interviews;mostRecentSync=Date.now();scheduleRead++;
  scheduleDay='';scheduleFilter='Upcoming';monthCursor=new Date();
  rankings=[];rankLoaded=false;rankLoading=false;inboxStage='All';inboxSprint='All';inboxQuery='';
  memberId=0;stream='For you';profileTab='Posts';limit=10;page='Home Feed';render();startEvents();
 }catch(e){
  if(seq!==sessionLoad)return;
  user=null;
  if(e.status===401){landing();return}
  root.innerHTML=`<main class="boot"><div class="panel"><h2>Workspace unavailable</h2><p>Check the connection and try again.</p><button onclick="this.disabled=true;load()">Retry</button></div></main>`;
  toast(e.message||'Could not load your workspace.')
 }
}
function checkUpdates(){
 if(user&&typeof fetch==='function'&&!document.hidden&&!root.inert&&Date.now()-mostRecentSync>20000)syncSchedule(null,true);
}
window.addEventListener('focus',checkUpdates);
document.addEventListener('visibilitychange',checkUpdates);
if(typeof setInterval==='function')setInterval(checkUpdates,60000);

function activityHTML(){
 const days=Array.from({length:activityWindow},(_,i)=>{
  const d=new Date();d.setDate(d.getDate()+i+1-activityWindow);
  return {key:dayKey(d),label:activityWindow===7?d.toLocaleDateString(undefined,{weekday:'short'}):d.getDate(),title:d.toLocaleDateString(),n:0};
 });
 const buckets=new Map(days.map(d=>[d.key,d]));
 for(const r of records){
  if(r.uid!==user.id)continue;
  const bucket=buckets.get(dayKey(asDate(r.created)));if(bucket)bucket.n++;
 }
 const max=Math.max(1,...days.map(d=>d.n)),total=days.reduce((n,d)=>n+d.n,0);
 return `<header><h3>Activity</h3><div class="period-toggle" aria-label="Activity period">${[7,14].map(n=>`<button aria-pressed="${activityWindow===n}" onclick="changePeriod(${n})">${n} days</button>`).join('')}</div></header>
 <div class="activity-total"><strong>${total}</strong><span>${total===1?'action':'actions'} · ${days.filter(d=>d.n).length} active days</span></div>
 <div class="activity-bars days-${activityWindow}">${days.map((d,i)=>`<div title="${esc(d.title)} · ${d.n} actions" class="${i===days.length-1?'current-day':''}"><span>${d.n||''}</span><i style="--bar:${d.n/max*100}%;--sequence:${i}" data-zero="${!d.n}"></i><small>${esc(d.label)}</small></div>`).join('')}
 ${!total?'<div class="no-activity">Your next action will appear here.</div>':''}</div>`
}
function changePeriod(n){
 if(n===activityWindow)return;
 activityWindow=n;
 const el=$('activity-panel');el.innerHTML=activityHTML();el.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
}
function overview(recruiter){
 const list=recruiter?recruiterSubmissions():own('submission');
 const joined=recruiter?own('sprint').length:new Set(own('join').map(r=>r.data.target)).size;
 const stages=new Map();
 if(recruiter)for(const r of own('recruitment'))if(!stages.has(r.data.target))stages.set(r.data.target,r.data.stage);
 const pending=recruiter?list.filter(r=>(stages.get(r.id)||'New')==='New').length:0;
 const selected=recruiter?list.filter(r=>stages.get(r.id)==='Shortlisted').length:own('verification').filter(r=>r.data.status==='Approved').length;
 const upcoming=meetings.filter(m=>interviewStatus(m)==='Confirmed').length;
 const mine=records.filter(r=>r.uid===user.id);
 const steps=recruiter?[[joined,'Publish a sprint','My Sprints'],[list.length,'Inspect submissions','Submissions'],[meetings.length,'Schedule an interview',list.length?'Submissions':'Interviews']]:[[joined,'Join a sprint','Explore Sprints'],[list.length,'Submit a project','Submissions'],[selected,'Complete evidence review','Verification']];
 const metrics=[[recruiter?'Published sprints':'Joined sprints',joined,'My Sprints',2],[recruiter?'Shortlisted':'Submissions',recruiter?selected:list.length,'Submissions',recruiter?6:3],[recruiter?'Confirmed interviews':'Approved reviews',recruiter?upcoming:selected,recruiter?'Interviews':'Verification',recruiter?14:4]];
 const focus=recruiter?pending?`${pending} new ${pending===1?'submission needs':'submissions need'} your review.`:'Publish a challenge or check your candidate inbox.':sprintData.some(s=>s.joined&&isOpen(s)&&!s.submitted)?'Your active sprint is ready to continue.':'Find a challenge and show how you solve it.';
 const score=scoreData?.total||0;
 return `<div class="overview-top"><section class="welcome">
 <div><small>${new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})}</small>
 <h2>Welcome back, ${esc(user.name.split(' ')[0])}.</h2><p>${esc(focus)}</p>
 <button onclick="${recruiter?'newSprint()':"go('Explore Sprints')"}">${recruiter?'Publish a sprint':'Explore sprints'} <span>↗</span></button></div>
 <div class="blueprint" aria-hidden="true"><i></i><i></i><i></i><svg viewBox="0 0 160 120" fill="none"><path d="M50 32 16 60l34 28M110 32l34 28-34 28" stroke="currentColor" stroke-width="10" stroke-linejoin="round"/><path d="M92 12 68 108" stroke="#f34a71" stroke-width="10"/></svg></div></section>
 <section class="score-card"><div class="score-card-head"><strong>${recruiter?'Candidate inbox':'Credence score'}</strong><span>${icons[recruiter?8:4]}</span></div>
 ${recruiter?`<div class="score-value">${list.length}<small>${list.length===1?'submission':'submissions'}</small></div><p>${pending} new · ${selected} shortlisted</p>`:`<div class="score-value">${score}<small>/ 1,000</small></div>
 <div class="score-track"><i style="width:${score/10}%"></i></div><p>${scoreData?.approved||0} eligible assessed projects · provisional</p>`}
 <button class="card-link" onclick="${recruiter?'openCandidates()':"go('Credence Score')"}">${recruiter?'Review submissions':'View score breakdown'} <span>↗</span></button></section></div>
 ${overviewMeeting()}${recruiter?'':activeSprintOverview()}
 <section class="metrics" aria-label="Workspace metrics">${metrics.map(([l,n,p,icon])=>`<button class="metric" onclick="${recruiter&&p==='Submissions'?"openCandidates('Shortlisted')":`go('${p}')`}"><span>${icons[icon]}${l}</span><strong>${n}</strong><span class="metric-link">↗</span></button>`).join('')}</section>
 <div class="work-grid"><section class="panel activity" id="activity-panel">${activityHTML()}</section>
 <section class="panel next-step"><header><h3>Next steps</h3><small>${steps.filter(s=>s[0]).length} of 3</small></header>${steps.map(([n,label,target])=>`<button class="step-row" onclick="go('${target}')"><span class="step-check ${n?'done':''}">${n?'✓':''}</span><span>${label}</span><span>↗</span></button>`).join('')}</section>
 <section class="panel recent"><header><h3>Recent activity</h3><button class="quiet" onclick="go('Notifications')">Notifications ↗</button></header>${rows(mine.slice(0,5),()=>'', 'Your work will appear here as you build.')}</section>
 <section class="panel quick-links"><header><h3>Quick links</h3></header>${(recruiter?['Explore Sprints','Interviews','Opportunities']:['My Projects','Proof Passport','Saved Jobs','My Network']).map(p=>`<button class="step-row" onclick="go('${p}')">${icons[navIcons[p]]}<span>${p}</span><span>↗</span></button>`).join('')}</section></div>`
}
function openCandidates(stage='All'){
 inboxQuery='';inboxStage=stage;inboxSprint='All';go('Submissions');
}
function deadlineText(start,hours,now=clock()){
 if(!Number.isInteger(hours)||hours<1||hours>720)return 'Enter a whole number from 1 to 720.';
 const end=Math.max(start,now)+hours*3600;
 if(end>now+720*3600)return 'Choose a deadline within the next 30 days.';
 return 'Estimated close · '+relativeDate(end)+' · '+hourMinute(end)+' ('+zoneName()+')';
}
function deadlineControl(config,value){
 const start=config.start;
 return `<div class="deadline-control" data-origin="${start}" data-key="${config.key}">
 <div>${[[6,'6h'],[24,'1 day'],[48,'2 days'],[72,'3 days'],[168,'1 week']].map(([n,label])=>`<button type="button" data-hours="${n}" aria-pressed="${Number(value)===n}" onclick="chooseHours(this)">${label}</button>`).join('')}</div>
 <output aria-live="polite">${esc(deadlineText(start,Number(value)))}</output></div>`
}
function chooseHours(button){
 const area=button.closest('.deadline-control'),field=button.form.elements.namedItem(area.dataset.key);
 field.value=button.dataset.hours;updateDeadline(area,Number(field.value));
}
function updateDeadline(area,n){
 area.querySelectorAll('[data-hours]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.hours)===n)));
 area.querySelector('output').textContent=deadlineText(Number(area.dataset.origin),n)
}
document.addEventListener('input',event=>{
 const field=event.target;
 if(!['duration_hours','hours'].includes(field.name))return;
 const area=field.form?.querySelector('.deadline-control');
 if(area)updateDeadline(area,Number(field.value));
});
load();
