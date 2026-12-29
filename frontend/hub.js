let companies=[],alerts=[],reviewData=null,activityRead=0,activityTime=0,googleScript;
const firm=id=>companies.find(x=>x.uid===id);
const badge=id=>firm(id)?.status==='Verified'?'<span class="trust-badge" title="Recruiter checked by Credence">✓ Verified recruiter</span>':'';
async function googleButton(role,link=false){
 if(typeof fetch!=='function'||typeof window.location==='undefined')return;
 const version=modalVersion;
 try{
  const options=await api('google_options');
  if(version!==modalVersion)return;
  if(role&&!link&&['closed','google_beta'].includes(options.registration)){
   const closed=options.registration==='closed'
   const form=$('form')
   if(form){
    form.hidden=true;form.style.display='none'
    form.insertAdjacentHTML('afterend','<p class="beta30">'+(closed?'New registrations are closed.':'Private beta · Continue with your invited Google account.')+'</p><button class="quiet" onclick="auth(false)">Already a member? Sign in →</button>')
   }
   if(closed)return
  }
  if(!options.client)return;
  const slot=document.createElement('div');slot.className='google-slot';
  $('modal').querySelector('.panel').append(slot);
  if(!googleScript)googleScript=new Promise((resolve,reject)=>{
   const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.onload=resolve;s.onerror=()=>{googleScript=null;reject(Error('Google sign-in could not load.'))};document.head.append(s)
  });
  await googleScript;
  if(version!==modalVersion)return;
  google.accounts.id.initialize({client_id:options.client,nonce:options.nonce,auto_select:false,callback:async res=>{
   if(version!==modalVersion)return;
   try{
    await api('google',{role,link,credential:res.credential});
    closeModal();await load();if(link){go('Settings');toast('Google account linked.')}
   }catch(e){toast(e.message);if(version===modalVersion){slot.remove();googleButton(role,link)}}
  }});
  google.accounts.id.renderButton(slot,{type:'standard',size:'large',theme:'outline',text:'continue_with',shape:'pill'})
 }catch(e){if(version===modalVersion)toast(e.message)}
}
function hubDialog(title,body){
 $('modal').innerHTML=`<div class="panel wide-dialog hub-view"><header><h2>${esc(title)}</h2><button class="secondary" aria-label="Close" onclick="closeModal()">×</button></header>${body}</div>`;
 showModal()
}
function linkGoogle(){hubDialog('Link Google','<p>Select the Google account with the same email address as your Credence account.</p>');googleButton('',true)}
function hubSettings(){
 const f=firm(user.id);
 return `<div class="setting-row"><div><h3>Account ID · ${user.id}</h3><p>${user.linked?'Google account connected':'Password sign-in'}</p></div>${user.google_enabled&&!user.linked?btn('Link Google','linkGoogle()'):''}</div>
 ${user.role==='recruiter'?`<div class="setting-row"><div><h3>${esc(f?.name||'Company page')} ${badge(user.id)}</h3><p>${esc(f?.status||'Publish your company and current opportunities.')}</p></div><div class="actions">${btn(f?'Edit company':'Create company','editCompany()')}${f?btn('View page','companyPage(user.id)'):''}${f&&['Unverified','Declined'].includes(f.status)?btn('Request verification',"manageHub('verify')"):''}</div></div>`:''}
 ${user.admin?`<div class="setting-row"><div><h3>Review queue</h3><p>Recruiter verification and member safety</p></div><div class="actions">${btn('Admin dashboard',"go('Admin dashboard')")}${btn('Review requests','reviewQueue()')}</div></div>`:''}`
}
async function refreshActivity(){
 if(!user||typeof fetch==='undefined'||document.hidden)return;
 const n=++activityRead,session=mailSession;
 try{
  const r=await api('activity');
  if(session!==mailSession||n!==activityRead)return;
  activityTime=Date.now();companies=r.companies;alerts=r.alerts;updateScheduleCounts();
  if(page==='Notifications'&&!root.inert)render(false)
 }catch{activityTime=Date.now()-35000}
}
async function manageHub(action,target,fields={}){
 try{
  if(['suspend','restore','Verified','Declined'].includes(action)&&!confirm('Confirm this review decision?'))return;
  await api('hub',{...fields,action,target});
  await refreshActivity();
  if(['dismiss','suspend','restore','Verified','Declined'].includes(action)){if(page==='Admin dashboard')fetchAdmin();return reviewQueue()}
  if(action!=='read')render(false);if(action==='verify')toast('Verification requested.')
 }catch(e){toast(e.message)}
}
function editCompany(){
 const f=firm(user.id)||{};
 form('Company page',[['name','Company name'],['location','Location'],['website','Company website (HTTPS)','url'],['about','About the company (10–1,600 characters)','textarea']],async d=>{
  await api('hub',{action:'company',...d});await refreshActivity();render(false)
 },{intro:'Visible to all members. Editing the page resets verification.',label:'Publish page'});prefill(f)
}
function companyPage(id){
 const f=firm(id);if(!f)return toast('Refresh the workspace to see this company.');
 const staff=people.filter(p=>p.id!==id&&bio(p.id).company?.trim().toLowerCase()===f.name.trim().toLowerCase());
 hubDialog(f.name,`<div class="company-cover" aria-hidden="true"><b>${esc(f.name.slice(0,1).toUpperCase())}</b></div><section class="company-intro">${badge(id)||'Unverified recruiter'}<p>${esc(f.location)}</p><p>${esc(f.about)}</p>${safeLink(f.website,'Company website')}</section>
 <h3>Recruiter</h3>${hit(member(id)?.name||'Profile','Profile',`findMember(${id})`)}
 <h3>Members who list this company</h3>${staff.map(p=>hit(p.name,'Self-reported',`findMember(${p.id})`)).join('')||'<p>No other members listed.</p>'}
 <h3>Opportunities</h3>${all('job').filter(r=>r.uid===id).map(r=>hit(r.data.title,'Job',`discover(${r.id})`)).concat(sprintData.filter(r=>r.uid===id).map(r=>hit(r.data.title,'Sprint',`sprintDetail(${r.id})`))).join('')||'<p>No jobs or sprints yet.</p>'}`)
}
function reportMember(target){
 form('Report member',[['reason','What happened? (10–1,000 characters)','textarea']],async d=>{
  await api('hub',{action:'report',target,reason:d.reason});toast('Report sent to the review queue.')
 },{label:'Submit report',intro:'Only administrators can review this report.'})
}
function safety(id){
 if(id===user.id)return '';
 return `<div class="member-safety"><button onclick="reportMember(${id})">Report member</button>${['blocked','unavailable'].includes(contact(id)?.state)?'':`<button onclick="connectionAction(${id},'block',this)">Block messages</button>`}</div>`
}
async function reviewQueue(){
 const v=modalLoading('Review queue');
 try{
  const data=await api('moderation');if(v!==modalVersion)return;reviewData=data;
  hubDialog('Review queue',`<h3>Recruiter checks</h3><p>Confirm company affiliation independently before approving.</p>
  ${data.companies.map((f,i)=>`<article><strong>${esc(f.name)} · ${esc(f.status)}</strong><p>${esc(f.email)} · ${esc(f.location)}</p><p>${esc(f.about)}</p>${safeLink(f.website,f.website)}<div class="actions">${f.status==='Pending'?btn('Approve',`manageHub('Verified',${f.uid},reviewData.companies[${i}])`):''}${btn(f.status==='Pending'?'Decline':'Revoke',`manageHub('Declined',${f.uid},reviewData.companies[${i}])`)}</div></article>`).join('')||'<p>Queue clear.</p>'}
  <h3>Open reports</h3>${data.reports.map(r=>`<article><strong>${esc(r.name)} · #${r.target}</strong><p>${esc(r.reason)}</p><div class="actions">${btn('Profile',`findMember(${r.target})`)}${btn('Dismiss',`manageHub('dismiss',${r.id})`)}${btn('Suspend',`manageHub('suspend',${r.id})`)}</div></article>`).join('')||'<p>No reports.</p>'}
  <h3>Suspended</h3>${data.suspended.map(r=>hit(r.name,'Restore',`manageHub('restore',${r.id})`)).join('')||'<p>No suspended accounts.</p>'}`)
 }catch(e){if(v===modalVersion){closeModal();toast(e.message)}}
}
function hit(title,label,call){return `<button class="search-result" onclick="${call}"><span>${esc(title)}</span><small>${esc(label)} ↗</small></button>`}
function globalHits(q){
 if(!q)return '';
 const matches=(...v)=>v.join(' ').toLowerCase().includes(q);
 return companies.filter(f=>matches(f.name,f.location,f.about)).slice(0,8).map(f=>hit(f.name,'Company',`companyPage(${f.uid})`)).join('')+
 ['public','job'].map(k=>all(k).filter(r=>matches(r.data.title,r.data.description,r.name,firm(r.uid)?.name)).slice(0,8).map(r=>hit(r.data.title,k==='public'?'Project':'Job',`discover(${r.id})`)).join('')).join('')+
 sprintData.filter(r=>matches(r.data.title,r.data.domain,r.data.description)).slice(0,8).map(r=>hit(r.data.title,'Sprint',`sprintDetail(${r.id})`)).join('')
}
function discover(id){
 const r=records.find(r=>r.id===id&&['job','public'].includes(r.kind));if(!r)return;
 hubDialog(r.data.title,`<p>${esc(r.data.description)}</p>${safeLink(r.data.url,'Open project')}${hit(r.name,'Profile',`findMember(${r.uid})`)}${firm(r.uid)?hit(firm(r.uid).name,'Company',`companyPage(${r.uid})`):''}${r.kind==='job'?btn('View opportunities',"closeModal();go('Opportunities')"):''}`)
}
function activityPanel(){
 const labels={request:'sent a connection request',accept:'accepted your connection request',reaction:'reacted to your work',comment:'commented on your post',reply:'replied to your comment',challenge_grade:'published your challenge score',hiring:'updated your hiring stage',review:'reviewed your company'};
 return `<section class="panel notices"><header><h3>Network activity</h3>${alerts.some(a=>!a.seen)?btn('Mark all read',`manageHub('seen',${alerts[0].id})`):''}</header>
 ${alerts.map(a=>`<button class="event-note" onclick="openAlert(${a.id})">${avatar(a.name)}<span><strong>${esc(a.name)} ${labels[a.kind]}</strong><small>${esc(relativeDate(a.created))}</small></span>${!a.seen?'<i class="unread-dot" aria-label="Unread"></i>':''}<span>↗</span></button>`).join('')||'<p>Reactions, comments, connections and hiring updates will appear here.</p>'}</section>`
}
async function openAlert(id){
 const a=alerts.find(r=>r.id===id);if(!a)return;
 if(!a.seen)manageHub('read',id);
 if(a.kind==='review')return go('Settings');
 if(a.kind==='hiring'||a.kind==='challenge_grade')return openSubmission(a.target);
 if(['request','accept'].includes(a.kind))return openChat(a.actor);
 const v=modalLoading('Discussion'),session=mailSession;
 try{
  const feed=await api('feed');if(session!==mailSession||v!==modalVersion)return;
  const post=feed.find(x=>x.id===a.target&&x.kind==='post');if(!post)throw Error('This post is no longer available.');
  const match=r=>r.id===post.id||(['comment','reaction'].includes(r.kind)&&r.data.target===post.id);
  records=records.filter(r=>!match(r)).concat(feed.filter(match)).sort((a,b)=>b.id-a.id);
  closeModal();page='Home Feed';stream='Latest';limit=Math.max(10,all('post').findIndex(r=>r.id===post.id)+1);
  discussionState(post.id).open=true;render(false);$('social-'+post.id)?.scrollIntoView?.({block:'center'})
 }catch(e){if(v===modalVersion){closeModal();toast(e.message)}}
}
function companyDirectory(){
 if(!companies.length&&user.role!=='recruiter')return '';
 return `<section class="panel hub-view"><header><h3>Companies</h3>${user.role==='recruiter'?btn('Manage company',"go('Settings')"):''}</header>
 ${companies.slice(0,6).map(f=>hit(f.name,f.status==='Verified'?'Verified recruiter':f.location,`companyPage(${f.uid})`)).join('')||'<p>Publish your first company page in Settings.</p>'}
 ${companies.length>6?btn('See all companies','allCompanies()'):''}</section>`
}
function allCompanies(){hubDialog('Companies',companies.map(f=>hit(f.name,f.location,`companyPage(${f.uid})`)).join(''))}
