const $=id=>document.getElementById(id),root=$('root');let scoreData=null,rankings=[],user,records=[],sprintData=[],page='Home Feed',shellKey='',rankLoading=false,rankLoaded=false,sprintFilter='All',sprintQuery='',inboxStage='All',inboxSprint='All',inboxQuery='',modalVersion=0,currentDetail=null;const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const logo='<div class="logo"><img class="mark" src="credence.svg" alt=""><span>Credence</span></div>';const groups=[['DISCOVER','Home Feed','My Network','My Profile','My Projects'],['WORKSPACE','Overview','Explore Sprints','My Sprints','Submissions','Verification'],['YOUR CREDENCE','Proof Passport','Credence Score','My Achievements','Leaderboard'],['CAREER','Interviews','Opportunities','Saved Jobs','Messages'],['ACCOUNT','Notifications','Settings','Help & Support']];const paths=['M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z','M12 2a10 10 0 1 0 0 20a10 10 0 0 0 0-20 M16 8l-3 5-5 3 3-5z','M3 7l9-5 9 5-9 5z M3 12l9 5 9-5 M3 17l9 5 9-5','M12 16V3 M7 8l5-5 5 5 M3 16v5h18v-5','M12 2l9 4v6c0 5-9 10-9 10S3 17 3 12V6z M8 12l3 3 5-6','M5 12a7 7 0 0 1 14 0 M8 20v-8a4 4 0 0 1 8 0v8 M12 11v11','M12 2a6 6 0 1 0 0 12a6 6 0 0 0 0-12 M8 13l-2 9 6-3 6 3-2-9','M7 3h10v8a5 5 0 0 1-10 0z M7 5H3v4a4 4 0 0 0 4 4 M17 5h4v4a4 4 0 0 1-4 4 M12 16v5 M7 21h10','M3 7h18v14H3z M8 7V3h8v4 M3 12h18','M6 3h12v19l-6-5-6 5z','M3 3h18v14H9l-6 5z','M5 17h14l-2-4V11a5 5 0 0 0-10 0v5z M10 21h4','M12 3v3 M12 18v3 M3 12h3 M18 12h3 M12 6a6 6 0 1 0 0 12a6 6 0 0 0 0-12','M12 2a10 10 0 1 0 0 20a10 10 0 0 0 0-20 M9 8a3 3 0 1 1 4 3l-1 3 M12 17h.01'];paths.push('M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18 M8 15l3 3 5-5','M3 4h18v16H3z M7 8h5 M7 12h10 M7 16h8','M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2 M12 3a4 4 0 1 0 .01 8A4 4 0 0 0 12 3');
const icons=paths.map(d=>`<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`);const theme=()=>setTheme(document.body.classList.contains('light'));document.body.classList.toggle('light',localStorage.theme==='light');async function api(path,data){
 const options=data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{};
 if(user&&(path==='submit_build'||path==='retry_build'||path==='challenge_grade'||path==='talent'||path.startsWith('admin/')||path==='hub'||path==='activity'||path==='moderation'||path==='presence'||path==='inbox'||path.startsWith('inbox/')||path.startsWith('thread/')))options.headers={...options.headers,'X-Credence-Account':String(user.id)};
 const r=await fetch('/api/'+path,options);
 const j=await r.json().catch(()=>{throw Error("Server unavailable. Check your connection and retry.")});
 if(!r.ok){const error=Error(j.error||'Request failed');error.status=r.status;throw error}return j}let toastTimer;function toast(t){$('toast').textContent=t;$('toast').classList.remove('hidden');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.add('hidden'),3500)}let modalTimer;function showModal(){captureFocus();modalVersion++;clearTimeout(modalTimer);const m=$('modal');m.classList.remove('closing','hidden');document.body.classList.add('dialog-open');focusDialog(m,modalVersion)}function closeModal(){modalVersion++;currentDetail=null;const m=$('modal');if(m.classList.contains('hidden'))return;clearTimeout(modalTimer);m.classList.add('closing');modalTimer=setTimeout(()=>{m.classList.add('hidden');m.classList.remove('closing');document.body.classList.remove('dialog-open');m.innerHTML='';restoreFocus()},minimalMotion()?0:150)}function fieldHTML(key,label,type,opts){
 if(type==='suite32')return editor32(opts);
 if(type==='criteria')return `<fieldset id="criteria-area" ${opts.hidden?'hidden disabled':''}>${editor31(opts.value)}</fieldset>`;
 const options=opts||{}, required=options.optional?'':'required',value=options.value??'';
 const attributes=type==='number'?`min="${options.min??0}" max="${options.max??100}" step="1"`:type==='password'&&/new password|12–128/i.test(label)?'minlength="12" maxlength="128"':'';
 return `<label>${esc(label)}${type==='select'?`<select name="${key}" ${key==='benchmark'?'onchange="changeTrack32(this)"':''}>${opts.map(v=>Array.isArray(v)?`<option value="${esc(v[0])}">${esc(v[1])}</option>`:`<option>${esc(v)}</option>`).join('')}</select>`:type==='textarea'?`<textarea ${required} name="${key}">${esc(value)}</textarea>`:`<input ${required} name="${key}" type="${type||'text'}" ${attributes} value="${esc(value)}">`}</label>`
}
function form(title,fields,submit,config={}){$('modal').innerHTML=`<div class="panel"><header><h2>${esc(title)}</h2><button class="secondary" id="close" aria-label="Close dialog">×</button></header>${config.intro?`<p class="form-intro">${esc(config.intro)}</p>`:''}<form id="form">${fields.map(([key,label,type,opts])=>fieldHTML(key,label,type,opts)+(config.deadline&&key===config.deadline.key?deadlineControl(config.deadline,opts.value):'')).join('')}${config.recovery?'<p class="recovery-error" role="alert"></p>':''}<button type="submit">${esc(config.label||'Continue')}</button></form>${config.links?`<div class="recovery-links">${config.links}</div>`:''}</div>`;showModal();$('close').onclick=closeModal;$('form').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button[type=submit]');const original=b.textContent;b.disabled=true;b.textContent=title==='Welcome back'?'Signing in…':title.startsWith('Create your')?'Creating account…':'Saving…';const version=modalVersion;try{suite32(e.target);await submit(Object.fromEntries(new FormData(e.target)),version);if(version===modalVersion)closeModal()}catch(err){if(version!==modalVersion)return;const box=config.recovery&&e.target.querySelector('.recovery-error');if(box)box.textContent=err.message;else toast(err.message)}finally{b.disabled=false;b.textContent=original}}}
function prefill(fields){for(const [key,value] of Object.entries(fields)){const el=$('form')?.querySelector('[name='+key+']');if(el)el.value=String(value??'')}}
function auth(register,role='builder'){form(register?'Create your '+role+' account':'Welcome back',[...(register?[['name','Full name']]:[]),['email','Email','email'],['password',register?'Password (12–128 characters)':'Password','password']],async d=>{await api(register?'register':'login',{...d,role});await load();if(register&&user?.email_enabled&&!user.email_verified){
 try{await api('verify_request',{});verifyEmail();toast('Check your inbox for the verification code.')}
 catch{toast('Account created. Retry email verification from Settings.')}
}},{label:register?'Create account':'Sign in',links:register?'':`<button type="button" onclick="recovery(formEmail())">Forgot password?</button>`});googleButton(register?role:'')}
function landing(){grouped.clear();groupedSource=null;resetMail([]);clearDiscussion();
 communitySeq++;
 meetings=[];scheduleRead++;records=[];sprintData=[];people=[];rankings=[];scoreData=null;currentDetail=null;
 document.body.classList.remove('workspace-open');shellKey='';
 document.title='Credence — Work speaks.';
 root.innerHTML=`<div class="landing" id="top">
 <div class="kinetic">
 <canvas aria-hidden="true"></canvas>
 <header class="site-nav"><a class="brand-link" href="#top" aria-label="Credence home">${logo}</a><nav class="site-links"><a href="#method">How it works</a><a href="#builders">Builders</a><a href="#companies">Recruiters</a></nav><div class="actions"><button class="icon-btn secondary theme-button" onclick="theme()" aria-label="Toggle theme">◐</button><button class="secondary" onclick="auth(false)">Sign in</button><button class="site-start" onclick="auth(true,'builder')">Get started <span>↗</span></button></div></header>
 <a class="scroll262" href="#method">Scroll to explore <span>↓</span></a>
 <section class="landing-hero">
 <div class="hero-message"><div class="hero-kicker"><b></b> For builders and recruiters</div><h1>Meet through<br>your <em>work.</em></h1><p>Share your projects, meet other builders and take on real challenges from teams that are hiring.</p><div class="hero-ctas"><button onclick="auth(true,'builder')">Create profile ↗</button><button class="secondary" onclick="auth(true,'recruiter')">Recruit talent ↗</button></div></div>
 </section>
 </div>
 <main class="landing-main">
 <div class="landing-strip"><strong>From project to professional reputation.</strong><span>Projects</span><i></i><span>Evidence</span><i></i><span>Opportunity</span></div>
 <section class="method" id="method"><div class="method-intro"><h2>How the work<br><em>speaks.</em></h2></div><div class="method-steps"><article><span>01</span><div><h3>Choose a challenge</h3><p>Take on a sprint from a hiring team or bring a project you’ve already built.</p></div>${icons[2]}</article><article><span>02</span><div><h3>Explain your decisions</h3><p>Walk through your code in a timed interview. Your first answer shapes the follow-up.</p></div>${icons[4]}</article><article><span>03</span><div><h3>Share your proof</h3><p>Build a proof passport and discover relevant professional opportunities.</p></div>${icons[8]}</article></div></section>
 <section class="audiences"><article id="builders"><div class="audience-icon">${icons[3]}</div><h2>For builders</h2><p>Put your skills, portfolio and verified work at the centre of your professional profile.</p><button onclick="auth(true,'builder')">Create builder account ↗</button></article><article id="companies"><div class="audience-icon">${icons[8]}</div><h2>For recruiters</h2><p>Publish challenges, discover candidates and evaluate demonstrated skills with evidence.</p><button class="secondary" onclick="auth(true,'recruiter')">Create recruiter account ↗</button></article></section>
 <footer class="site-footer">${logo}<span>Work speaks.</span><div class="actions"><button class="quiet" onclick="recovery()">Account recovery</button><button class="quiet" onclick="auth(false)">Sign in ↗</button></div></footer>
 </main></div>`;
 studioArt.mount();
}
// Records are replaced on sync or prepended after an acknowledged write.
let groupedSource,groupedLength;
const grouped=new Map();
function all(kind){
 if(groupedSource!==records||groupedLength!==records.length){
  grouped.clear();groupedSource=records;groupedLength=records.length;
  for(const row of records){
   if(!grouped.has(row.kind))grouped.set(row.kind,[]);
   grouped.get(row.kind).push(row)
  }
 }
 return (grouped.get(kind)||[]).slice()
}
const own=k=>all(k).filter(r=>r.uid===user.id);let writePending=false;
async function save(kind,data){
 if(writePending)throw Error('Please wait for the current update.');
 writePending=true;document.body.classList.add('saving');
 try{await api('records',{kind,data});communitySeq++;const jobs=[api('records').then(r=>records=r)];if(kind==='follow')jobs.push(api('people').then(r=>people=r));if(['sprint','join','submission'].includes(kind))jobs.push(api('sprints').then(r=>sprintData=r));if(kind==='review'){rankLoaded=false;jobs.push(refreshScores())}await Promise.all(jobs);render(false);toast(kind==='join'?'Sprint joined':kind==='sprint'?'Sprint published':kind==='submission'?'Submission saved':'Saved successfully')}
 finally{writePending=false;document.body.classList.remove('saving')}
}function create(kind,title,fields){form(title,fields,d=>save(kind,d))}function action(kind,id){const r=records.find(x=>x.id===id);if(!r)return;save(kind,{target:id,title:r.data.title||'Untitled'}).catch(e=>toast(e.message))}function review(id){if(!user.assessor){toast('Only operator-authorised assessor accounts can review evidence.');return}form('Evidence assessment',[['status','Decision','select',['Approved','Needs revision']],['difficulty','Demonstrated difficulty','select',['Beginner','Intermediate','Advanced','Expert','Exceptional']],...['depth','problem','quality','originality','impact','defence','consistency'].map(k=>[k,({depth:'Technical depth',problem:'Problem solving',quality:'Code quality',originality:'Originality',impact:'Real-world impact',defence:'Technical defence',consistency:'Professional consistency'})[k]+' (0–100)','number']),['notes','Evidence, tests and defence observations (minimum 30 characters)','textarea']],d=>save('review',{...d,target:id}))}
function rows(rs,buttons=()=>'',empty='Your records will appear here as you use Credence.'){
 if(!rs.length)return `<div class="empty-state"><span class="empty-icon">${icons[3]}</span><h3>No records yet</h3><p>${esc(empty)}</p></div>`;
 return `<div class="record-list">${rs.map(r=>{const d=r.data||{},title=d.title||d.status||d.subject||d.name||r.kind;return `<article class="item"><div class="record-icon">${iconForRecord(r.kind)}</div><div class="record-main"><strong>${esc(title)}</strong><p>${esc(d.description||d.notes||d.body||d.url||'')}</p><small>${esc(r.name||'')} · ${new Date(r.created*1000).toLocaleDateString()}</small>${d.receipt?`<p class="receipt">Receipt: ${esc(d.receipt)}</p>`:''}</div><div class="actions">${buttons(r)}</div></article>`}).join('')}</div>`;
}
function iconForRecord(kind){return icons[({sprint:2,join:2,submission:3,verification:4,review:4,job:8,public:2,post:10,comment:10,saved:9})[kind]??0]}
function btn(label,call){return `<button onclick="${call}">${label}</button>`}
const navIcons={'Admin dashboard':0,'Interviews':14,'Home Feed':15,'My Network':5,'My Profile':16,'My Projects':2,'Overview':0,'Explore Sprints':1,'My Sprints':2,'Submissions':3,'Verification':4,'Proof Passport':5,'Credence Score':7,'My Achievements':6,'Leaderboard':7,'Opportunities':8,'Saved Jobs':9,'Messages':10,'Notifications':11,'Settings':12,'Help & Support':13};
const navOrder=[['WORKSPACE','Home Feed','Overview','My Network','My Profile','My Projects'],...groups.slice(1,2).map(g=>['BUILD & VERIFY',...g.slice(2)]),...groups.slice(2)];
const pageHints={'Admin dashboard':'Membership, activity and review decisions','Interviews':'Invitations, confirmed times and replies in your time zone.','Overview':'Your work, evidence and recent activity.','Home Feed':'Updates from the Credence community.','My Network':'Discover and follow other professionals.','My Profile':'Manage the professional profile others discover.','My Projects':'Collect the projects you want to showcase.','Explore Sprints':'Find practical challenges published by recruiters.','My Sprints':'Track your joined or published challenges.','Submissions':'Manage work submitted for assessment.','Verification':'Source evidence, technical defence and review decisions.','Proof Passport':'Your portfolio and verified evidence.','Credence Score':'A breakdown of your assessed work, out of 1,000.','My Achievements':'Milestones earned through actual work.','Leaderboard':'Explore builders with eligible assessed scores.','Opportunities':'Explore opportunities posted by recruiters.','Saved Jobs':'Manage your opportunity shortlist.','Messages':'Private conversations with your connections.','Notifications':'Review updates on evidence assessments.','Settings':'Profile, email, appearance and account security.','Help & Support':'Create and track support requests.'};
// Keep the full page catalog for search. Each destination has one primary home.
const mainLinks=[['Home Feed','Feed'],['My Network','Network'],['Opportunities','Jobs'],['Messages','Messages']];
const workLinks=[['WORKSPACE','Overview','My Projects','Credence Score'],['SPRINTS','Explore Sprints','My Sprints','Submissions','Verification'],['HIRING','Interviews']];
const proofPages=['Credence Score','Proof Passport','My Achievements','Leaderboard'];
const jobPages=['Opportunities','Saved Jobs'];
const accountPages=['My Profile','Settings','Help & Support'];
function primaryPage(p){
 if(proofPages.includes(p))return proofPages[0];
 if(jobPages.includes(p))return jobPages[0];
 return p
}
function topLinks(){
 return `<nav class="top-links" aria-label="Community">${mainLinks.map(([p,label])=>`<button data-jump="${p}" onclick="go('${p}')" ${page===p?'aria-current="page"':''}>${icons[navIcons[p]]}${label}</button>`).join('')}</nav>`
}
function pageTabs(){
 const pages=proofPages.includes(page)?proofPages:jobPages.includes(page)?jobPages:null;
 if(!pages)return '';
 return `<nav class="page-tabs" aria-label="Related pages">${pages.map(p=>`<button onclick="go('${p}')" ${p===page?'aria-current="page"':''}>${p}</button>`).join('')}</nav>`
}
function compactSidebar(){
 const app=document.querySelector('.app');
 const compact=app.classList.toggle('compact');
 localStorage.compactNav=compact?'yes':'no';
 const button=$('rail-toggle');
 button.setAttribute('aria-pressed',String(compact));
 button.title=compact?'Expand sidebar':'Collapse sidebar';
}
function render(animate=true){
 document.body.classList.add('workspace-open');document.title=page+' · Credence';
 const recruiter=user.role==='recruiter',nav=workLinks.map(g=>`<div class="nav-section"><div class="group">${g[0]}</div>${g.slice(1).map(p=>`<button aria-label="${p==='Credence Score'?'Reputation':p}" title="${p==='Credence Score'?'Reputation':p}" ${page===p?'aria-current="page"':''} data-page="${p}" class="nav-item ${primaryPage(page)===p?'active':''}" onclick="go('${p}')">${icons[navIcons[p]]} <span>${p==='Credence Score'?'Reputation':p}</span>${p==='Interviews'?'<span id="interview-count" class="nav-count hidden"></span>':''}</button>`).join('')}</div>`).join('');
 const key=JSON.stringify([user.id,user.name,user.role]);
 const mounted=document.querySelector('.app');
 if(!mounted||shellKey!==key){shellKey=key;root.innerHTML=`<div class="app ${localStorage.compactNav==='yes'?'compact':''}"><aside id="sidebar" aria-label="Workspace navigation"><div class="sidebar-brand">${logo}<button class="secondary close-nav" onclick="toggleNav()" aria-label="Close navigation">×</button></div><nav>${nav}</nav><div class="sidebar-footer"><span class="status-dot"></span> Connected</div></aside><button class="nav-backdrop" onclick="toggleNav()" aria-label="Close navigation"></button><main class="workspace-main"><header class="top"><div class="top-left"><button class="secondary menu-toggle" onclick="toggleNav()" aria-label="Open navigation">☰</button><button id="rail-toggle" class="quiet" onclick="compactSidebar()" aria-label="Compact sidebar" title="${localStorage.compactNav==='yes'?'Expand':'Collapse'} sidebar" aria-pressed="${localStorage.compactNav==='yes'}"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2.5" y="4" width="19" height="16" rx="2"/><path d="M9 4v16"/></svg></button><button class="home29 quiet" onclick="go('Home Feed')" aria-label="Credence home"><img src="credence.svg" width="25" height="25" alt="">Credence</button><strong id="crumb-current">${page}</strong>${topLinks()}</div><div class="actions top-actions"><button class="search-trigger secondary" onclick="openSearch()" aria-label="Search workspace"><span>⌕</span><span class="search-label">Search workspace</span><kbd>Ctrl K</kbd></button><button class="icon-btn secondary" onclick="go('Notifications')" id="updates-bell" data-jump="Notifications" ${page==='Notifications'?'aria-current="page"':''} aria-label="Notifications">${icons[11]}</button><button class="top-user" ${accountPages.includes(page)?'aria-current="page"':''} onclick="openAccount()" aria-label="Account menu">${face(user.id,user.name)}</button></div></header><div class="content" id="content"></div></main>${mobileDock()}</div>`;} else {
  slideActive(mounted);
  mounted.classList.remove('nav-open');
  mounted.querySelectorAll('.nav-item').forEach(n=>{const selected=n.dataset.page===page;n.classList.toggle('active',n.dataset.page===primaryPage(page));if(selected)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current')});
  $('crumb-current').textContent=page;
 }
 let body='',action='';
 switch(page){
 case 'Home Feed':body=feed();break;
 case 'My Network':body=network();break;
 case 'My Profile':body=profilePage();break;
 case 'My Projects':action=recruiter?'':btn('Add project +','newPortfolio()');body=rows(own('public'),()=>'',recruiter?'Portfolio project creation is available to builder accounts.':'Add a portfolio project to start showcasing your work.');break;
 case 'Overview':body=overview(recruiter);action=`<button class="secondary agenda-shortcut" onclick="go('Interviews')">${icons[14]} Interviews</button>`;break;
 case 'Interviews':body=schedulePage();action=`<button class="secondary" onclick="syncSchedule(this)">Refresh ↻</button>`;break;
 case 'Explore Sprints':action=recruiter?btn('Publish sprint +','newSprint()'):'';body=sprintPage(false);break;
 case 'My Sprints':body=sprintPage(true);action=btn(recruiter?'Publish sprint +':'Explore sprints',recruiter?'newSprint()':"go('Explore Sprints')");break;
 case 'Submissions':action=recruiter?btn('Refresh inbox ↻','refreshInbox(this)'):btn('New submission +','newSubmission()')+btn('Refresh ↻','refreshInbox(this)');body=submissionPage(recruiter);break;
 case 'Verification':body=technicalPage(recruiter)+verification(recruiter);break;
 case 'Proof Passport':body=`<section class="panel passport"><div class="passport-top"><img class="mark" src="credence.svg" alt=""><span>PROOF PASSPORT</span></div><h2>${esc(user.name)}</h2><p>Reviewed evidence and portfolio records.</p><div class="passport-meta"><span>${own('public').length} projects</span><span>${own('verification').filter(r=>r.data.status==='Approved').length} approved reviews</span></div></section><section class="panel"><h3>Review history</h3>${rows(own('verification'))}</section><section class="panel"><h3>Portfolio</h3>${rows(own('public'))}</section>`;action=recruiter?'':btn('Add portfolio project +','newPortfolio()');break;
 case 'My Achievements':body=achievements();break;
 case 'Credence Score':body=scorePage();action=recruiter?'':btn('Refresh score ↻','refreshOwnScore()');break;
 case 'Leaderboard':body=rankPage();action=btn('Refresh rankings ↻','loadRankings(true)');break;
 case 'Opportunities':action=recruiter?btn('Post opportunity +','newJob()'):'';body=rows(all('job'),r=>recruiter?'':(own('saved').some(x=>x.data.target===r.id)?'<span class="state-label">Saved</span>':btn('Save',`action('saved',${r.id})`))+(own('application').some(x=>x.data.target===r.id)?'<span class="state-label">Applied</span>':btn('Apply',`action('application',${r.id})`)),'No opportunities have been posted yet.');break;
 case 'Saved Jobs':body=rows(own('saved'),()=>'', 'Save an opportunity to keep it in your shortlist.');action=btn('Browse opportunities',"go('Opportunities')");break;
 case 'Messages':action=btn('New message +','pickRecipient()');body=mailPage();break;
 case 'Admin dashboard':body=user.admin?'<section id="admin-view" aria-live="polite"><div class="loading-line"></div></section>':'';break;
 case 'Notifications':body=noticeHtml();action=btn('Refresh','refreshActivity()');break;
 case 'Settings':body=settingsPage();break;
 case 'Help & Support':action=btn('Create support ticket +','newTicket()');body=rows(own('ticket'),()=>'', 'Create a ticket if you need support.');break;
 }
 if(['Home Feed','My Profile','My Network'].includes(page))action=`<button class="secondary" onclick="refreshCommunity(this)">Refresh ↻</button>`;
 const header=`<div class="page-heading"><div><h1>${page==='My Profile'&&memberId&&memberId!==user.id?'Member profile':page}</h1><p>${['Home Feed','My Profile','Messages'].includes(page)?'':recruiter&&page==='Submissions'?'Inspect candidate projects, manage hiring stages and share feedback.':recruiter&&page==='My Sprints'?'Manage challenge deadlines, enrollment and participants.':pageHints[page]||''}</p></div><div class="actions">${action}</div></div>`;
 const direct=['Admin dashboard','Messages','Interviews','Notifications','Overview','Home Feed','My Network','My Profile','Proof Passport','Credence Score','Verification','My Achievements','Leaderboard','Explore Sprints','My Sprints','Submissions'];
 const content=$('content');content.classList.toggle('motion-enter',animate);content.innerHTML=header+pageTabs()+(user.email_required&&!user.email_verified?`<div class="notice verify-notice"><div><strong>Verify your email to participate</strong><p>Request and enter your verification code in Settings.</p></div><button onclick="go('Settings')">Open Settings</button></div>`:'')+`<div class="page-body ${direct.includes(page)?'':'feature-body panel'}">${body}</div>`;
 updateScheduleCounts();updateDock();preserveHeading(animate);marketRead();mailMounted();if(page==='Admin dashboard'&&user.admin)fetchAdmin();if(page==='My Profile')loadProof();
}
function toggleNav(){document.querySelector('.app')?.classList.toggle('nav-open')}
function openAccount(){
 $('modal').innerHTML=`<div class="panel account-dialog"><header><div class="person">${face(user.id,user.name)}<div><strong>${esc(user.name)}</strong><small>${esc(user.email)}</small></div></div><button class="secondary" onclick="closeModal()" aria-label="Close">×</button></header>${(user.admin?[...accountPages,'Admin dashboard']:accountPages).map(p=>`<button class="account-option" onclick="closeModal();go('${p}')">${icons[navIcons[p]]} ${p} <span>↗</span></button>`).join('')}<button class="account-option" onclick="closeModal();theme()">Toggle appearance <span>◐</span></button><button class="account-option danger" onclick="closeModal();logout()">Sign out <span>↗</span></button></div>`; showModal();
}
function openSearch(){
 $('modal').innerHTML=`<div class="panel search-dialog"><header><h3>Search workspace</h3><button class="secondary" onclick="closeModal()" aria-label="Close">Esc</button></header><input id="global-search" type="search" placeholder="People, companies, projects, jobs and sprints…" oninput="searchWorkspace(this.value)" autocomplete="off" /><div id="search-results"></div></div>`;
 showModal();searchWorkspace('');$('global-search').focus();
}
function searchWorkspace(q){
 q=q.trim().toLowerCase();const pages=navOrder.flatMap(g=>g.slice(1)).filter(p=>p.toLowerCase().includes(q)).slice(0,12);const members=q?people.filter(p=>p.id!==user.id&&[p.name,bio(p.id).headline,bio(p.id).skills].join(" ").toLowerCase().includes(q)).slice(0,6):[];
 $('search-results').innerHTML=pages.map(p=>`<button class="search-result" onclick="closeModal();go('${p}')">${icons[navIcons[p]]}<span>${p}</span><small>Page ↗</small></button>`).join('')+members.map(p=>`<button class="search-result" onclick="findMember(${p.id})">${avatar(p.name)}<span>${esc(p.name)}</span><small>Member ↗</small></button>`).join('')+globalHits(q)||'<p class="empty-state">No matches found.</p>';
}
function findMember(id){const person=people.find(p=>p.id===id);if(!person)return;closeModal();visit(id)}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeModal();document.querySelector('.app')?.classList.remove('nav-open')}if(user&&!document.body.classList.contains('dialog-open')&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openSearch()}});

function go(p){
 if(p==='Admin dashboard'&&!user.admin)return;
 if(p!==page&&page==='Admin dashboard')resetAdmin();
 if(p!==page)mailVersion++;
 if(p==='My Profile'&&page!=='My Profile')rankLoaded=false;
 if(p==='My Profile'&&memberId){memberId=0;profileTab='Posts';if(page===p){render();window.scrollTo({top:0});return}}
 if(p!==page){memberId=0;profileTab='Posts';limit=10}
 if(!pageHints[p])return;if(p===page&&document.querySelector('.app')){document.querySelector('.app')?.classList.remove('nav-open');if(!root.inert)window.scrollTo({top:0,behavior:minimalMotion()?'instant':'smooth'});return}page=p;if(p==='Notifications')refreshActivity();sprintQuery='';sprintFilter='All';window.scrollTo({top:0,behavior:'instant'});if(p==='Leaderboard'&&!rankLoaded&&typeof fetch==='function'){loadRankings();return}render(true);if(['Interviews','Notifications','Overview'].includes(p)&&typeof fetch==='function'&&Date.now()-mostRecentSync>3000)syncSchedule(null,true);if(typeof fetch==='function'&&p==='Submissions')refreshInbox(null,true);else if(typeof fetch==='function'&&p==='My Sprints'&&user.role==='recruiter')refreshSprintWorkspace(null,true)}function newSprint(){form('Publish a sprint',[['title','Sprint title'],['domain','Domain','select',SPRINT_DOMAINS],['difficulty','Difficulty','select',['Beginner','Intermediate','Advanced','Expert']],['duration_hours','Duration in hours (1–720)','number',{min:1,max:720,value:48}],['capacity','Maximum participants (1–500)','number',{min:1,max:500,value:25}],['description','Challenge brief','textarea'],['deliverables','Required deliverables','textarea'],...criteria31()],async d=>{await save('sprint',d);go('My Sprints')},{deadline:{key:'duration_hours',start:0},intro:'The clock starts when you publish. You can extend the deadline later.',label:'Publish challenge'})}
function newSubmission(target=null){const choices=sprintData.filter(r=>r.joined&&!r.submitted&&isOpen(r)&&r.assessment_available!==false);const options=[['','Independent project'],...choices.map(r=>[r.id,r.data.title])];form('Submit your work',[['sprint_id','Link to a sprint (optional)','select',options],['title','Project title'],['url','Repository / project URL','url'],['demo_url','Live demo URL (optional)','url',{optional:true}],['documentation_url','Documentation URL (optional)','url',{optional:true}],['description','Evidence and approach (at least 10 characters)','textarea'],['share_evidence','Source and written defence access for this sprint recruiter','select',[['no','Keep private (assessors only)'],['yes','Share with this sprint’s recruiter']]]],async d=>{await submit32(d);go('Submissions')},{intro:'The project links and description are visible to the challenge recruiter. Choose whether they can also see your source evidence and technical defence. Never submit secrets.',label:'Submit project'});if(target)prefill({sprint_id:target});attach31()}
function newPortfolio(){create('public','Portfolio project',[['title','Project title'],['url','Project URL','url'],['description','Description','textarea']])}function newJob(){create('job','Post opportunity',[['title','Job title'],['description','Requirements and compensation','textarea']])}function newMessage(){create('message','Message draft',[['subject','Subject'],['body','Message','textarea']])}function newTicket(){create('ticket','Support ticket',[['subject','Subject'],['body','Describe the issue','textarea']])}async function logout(){try{await api('logout',{});user=null;landing()}catch(e){toast(e.message)}}
const SPRINT_DOMAINS=['Engineering','AI systems','Product design','Growth & strategy','Data & finance'];
function isOpen(r){return r.open!==false&&(!r.data.deadline||r.data.deadline>Date.now()/1000)}
function sprintStatus(r){if(r.assessment_available===false)return 'Testing paused';if(!isOpen(r))return 'Ended';if(r.data.enrollment_closed)return 'Enrollment paused';if(r.data.capacity&&r.participants>=r.data.capacity)return 'Full';return 'Open'}
function timeLeft(r){if(!r.data.deadline)return 'No deadline · legacy sprint';const mins=Math.max(0,Math.ceil((r.data.deadline-Date.now()/1000)/60));if(!mins)return 'Deadline passed';return mins>=60?Math.floor(mins/60)+'h '+mins%60+'m remaining':mins+'m remaining'}
function formatDeadline(r){return r.data.deadline?new Date(r.data.deadline*1000).toLocaleString():'No deadline'}
function sprintCandidates(r){return all('submission').filter(s=>Number(s.data.sprint_id)===r.id)}
function sprintCard(r){
 const mine=user.role==='recruiter'?r.uid===user.id:r.joined,phase=sprintStatus(r),d=r.data,domain=d.domain||'General',capacity=d.capacity||null;
 return `<article class="sprint-card panel"><div class="sprint-card-head"><span class="domain-label">${esc(domain)}</span><span class="sprint-status ${phase==='Open'?'open':''}">${phase}</span></div><h3>${esc(d.title||'Sprint')}</h3><p class="sprint-brief">${esc(d.description||'')}</p><div class="sprint-meta"><span>${esc(d.difficulty||'Not specified')}</span><span>${esc(r.name||'Recruiter')}</span></div><div class="sprint-capacity"><span>${r.participants??0} participant${r.participants===1?'':'s'}${capacity?' / '+capacity:''}</span><span data-sprint-timer="${r.id}">${esc(timeLeft(r))}</span></div>${capacity?`<div class="capacity-track"><i style="width:${Math.min(100,(r.participants||0)/capacity*100)}%"></i></div>`:''}<footer><button class="secondary" onclick="sprintDetail(${r.id})"> ${user.role==='recruiter'&&mine?'Manage sprint':'View challenge'} <span>↗</span></button>${user.role==='builder'&&!r.joined&&phase==='Open'?btn('Join sprint',`joinSprint(${r.id},this)`):mine?`<span class="sprint-membership">${user.role==='recruiter'?'Your sprint':r.submitted?'Submitted':'Joined'}</span>`:''}</footer></article>`;
}
function sprintPage(mine){
 const list=sprintData.filter(r=>!mine||(user.role==='recruiter'?r.uid===user.id:r.joined));
 return `<section class="sprint-toolbar panel"><div class="sprint-tabs" aria-label="Filter sprint status">${['All','Active','Ended'].map(x=>`<button class="${sprintFilter===x?'selected':''}" aria-pressed="${sprintFilter===x}" onclick="setSprintFilter('${x}')">${x}</button>`).join('')}</div><div class="sprint-search"><input id="sprint-search" type="search" aria-label="Search challenges" placeholder="Search title or domain…" value="${esc(sprintQuery)}" oninput="setSprintQuery(this.value)"></div><button class="secondary" onclick="refreshSprintWorkspace(this)" aria-label="Refresh challenges">↻ Refresh</button></section><div id="sprint-results" class="sprint-grid">${filteredSprints(list)}</div>`;
}
function filteredSprints(rs){
 const q=sprintQuery.trim().toLowerCase(),list=rs.filter(r=>(sprintFilter==='All'||(sprintFilter==='Active'?isOpen(r):!isOpen(r)))&&(!q||[r.data.title,r.data.description,r.data.domain,r.name].join(' ').toLowerCase().includes(q)));
 return list.length?list.map(sprintCard).join(''):`<div class="panel sprint-empty"><span class="empty-icon">${icons[1]}</span><h3>${page==='My Sprints'&&!rs.length?'No sprints yet':sprintData.length?'No matching challenges':'No challenges published yet'}</h3><p>${page==='My Sprints'&&!rs.length?(user.role==='recruiter'?'Publish a challenge to manage its participants.':'Explore and join an open challenge to get started.'):sprintData.length?'Try a different search or filter.':user.role==='recruiter'?'Publish your first practical challenge.':'Recruiter-published challenges will appear here.'}</p>${user.role==='recruiter'&&!sprintData.length?btn('Publish a sprint','newSprint()'):''}</div>`;
}
async function refreshSprintWorkspace(button=null,silent=false){
 if(writePending){if(!silent)toast('Please wait for the current update.');return}
 writePending=true;const scope=page,uid=user.id;if(button){button.disabled=true;button.textContent='Refreshing…'}
 try{const [newSprints,newRecords]=await Promise.all([api('sprints'),api('records')]);if(user?.id!==uid)return;sprintData=newSprints;records=newRecords;if(page===scope&&['Explore Sprints','My Sprints'].includes(page))renderSprintResults();if(!silent)toast('Challenges refreshed')}catch(e){if(user?.id===uid)toast(e.message)}finally{writePending=false;if(button){button.disabled=false;button.textContent='↻ Refresh'}}
}
function setSprintQuery(q){sprintQuery=q;renderSprintResults()}
function setSprintFilter(f){sprintFilter=f;document.querySelectorAll('.sprint-tabs button').forEach(b=>{b.classList.toggle('selected',b.textContent===f);b.setAttribute('aria-pressed',String(b.textContent===f))});renderSprintResults()}
function renderSprintResults(){const list=sprintData.filter(r=>page!=='My Sprints'||(user.role==='recruiter'?r.uid===user.id:r.joined));$('sprint-results').innerHTML=filteredSprints(list)}
async function joinSprint(id,button){if(button){button.disabled=true;button.textContent='Joining…'}try{await save('join',{target:id});closeModal();go('My Sprints')}catch(e){toast(e.message)}finally{if(button){button.disabled=false;button.textContent='Join sprint'}}}
function sprintDetail(id){
 const r=sprintData.find(x=>x.id===id);if(!r)return;
 const d=r.data,phase=sprintStatus(r),ownSprint=user.role==='recruiter'&&r.uid===user.id;
 const sub=own('submission').find(x=>Number(x.data.sprint_id)===id);
 $('modal').innerHTML=`<div class="panel sprint-detail wide-dialog"><header><div><span class="domain-label">${esc(d.domain||'General')}</span><h2>${esc(d.title||'Sprint')}</h2></div><button class="secondary" onclick="closeModal()" aria-label="Close challenge">×</button></header><div class="detail-meta"><div><small>Status</small><strong>${phase}</strong></div><div><small>Difficulty</small><strong>${esc(d.difficulty||'Not specified')}</strong></div><div><small>Participants</small><strong>${r.participants||0}${d.capacity?' / '+d.capacity:''}</strong></div></div><p class="detail-countdown" data-sprint-timer="${r.id}" data-detail="true">${esc(timeLeft(r))} · ${esc(formatDeadline(r))}</p><h3>Challenge brief</h3><p class="detail-copy">${esc(d.description||'No brief provided.')}</p><h3>Deliverables</h3><p class="detail-copy">${esc(d.deliverables||'Refer to the original challenge brief.')}</p>${brief31(d.assessment)}<div class="detail-host"><small>Published by</small><strong>${esc(r.name)}</strong></div>${ownSprint?`<section class="manage-section"><h3>Manage challenge</h3><div class="manage-actions"><button class="secondary" onclick="extendSprint(${id})">${isOpen(r)?'Extend deadline':'Reopen deadline'}</button><button class="secondary" onclick="changeCapacity(${id})">Change participant limit</button><button class="secondary" onclick="enrollment(${id})">${d.enrollment_closed?'Resume enrollment':'Pause enrollment'}</button>${!r.participants&&isOpen(r)?`<button class="secondary" onclick="editSprint(${id})">Edit challenge</button>`:''}</div><p>${r.participants?'Requirements are locked after a participant joins. Pausing enrollment does not block current participants from submitting.':'Edit the brief before a participant joins.'}</p><div class="candidate-summary"><div><small>Participants</small><strong>${r.participants||0}</strong></div><div><small>Submitted</small><strong>${r.submissions||0}</strong></div><div><small>Awaiting submission</small><strong>${Math.max(0,(r.participants||0)-(r.submissions||0))}</strong></div></div><div class="actions"><button class="secondary" onclick="openRoster(${id})">View participants ↗</button><button onclick="openSprintInbox(${id})">Candidate submissions (${r.submissions||0}) ↗</button></div>${sprintCandidates(r).length?`<div class="compact-candidates">${sprintCandidates(r).slice(0,4).map(s=>`<button class="candidate-preview" onclick="openSubmission(${s.id})">${avatar(s.name)}<span><strong>${esc(s.name)}</strong><small>${esc(s.data.title)}</small></span><span class="sprint-membership">${esc(hiringStage(s))}</span><span>↗</span></button>`).join('')}</div>`:''}</section>`:''}<div class="actions">${user.role==='builder'?(r.submitted||sub?btn('View submission',sub?`openSubmission(${sub.id})`:"closeModal();go('Submissions')"):r.joined?(r.assessment_available===false?'<span class="state-label">Runnable testing paused</span>':isOpen(r)?btn('Submit work',`newSubmission(${id})`):'<span class="state-label">Deadline passed</span>'):phase==='Open'?btn('Join sprint',`joinSprint(${id},this)`):'<span class="state-label">Joining unavailable</span>'):''}<button class="secondary" onclick="closeModal()">Done</button></div></div>`;showModal();
}
async function manageSprint(id,action,data={}){
 if(writePending)throw Error('Please wait for the current update.');writePending=true;
 try{await api('sprint_manage',{target:id,action,...data});[sprintData,records]=await Promise.all([api('sprints'),api('records')]);render(false);toast('Challenge updated')}finally{writePending=false}
}
function extendSprint(id){const r=sprintData.find(x=>x.id===id);if(!r)return;form(isOpen(r)?'Extend deadline':'Reopen submission deadline',[['hours','Additional hours (1–720)','number',{min:1,max:720,value:24}]],d=>manageSprint(id,'extend',d),{deadline:{key:'hours',start:Number(r.data.deadline)||0},intro:r.data.deadline&&isOpen(r)?'Additional hours are added to the current deadline. Existing participants keep their work.':'A new deadline begins from now. Existing submissions are kept. Enrollment stays in its previous open or paused state.',label:'Update deadline'})}
function changeCapacity(id){const r=sprintData.find(x=>x.id===id);if(!r)return;form('Change participant limit',[['capacity','Maximum participants (1–500)','number',{min:Math.max(1,r.participants||0),max:500,value:r.data.capacity||Math.max(25,r.participants||0)}]],d=>manageSprint(id,'capacity',d),{intro:'The participant limit cannot be lower than the current number of participants.',label:'Save limit'})}
async function enrollment(id){const r=sprintData.find(x=>x.id===id);if(!r)return;const action=r.data.enrollment_closed?'resume':'pause';if(!confirm(action==='pause'?'Pause new enrollments? Current participants can still submit until the deadline.':'Allow new participants to join again?'))return;try{await manageSprint(id,action);sprintDetail(id)}catch(e){toast(e.message)}}
function editSprint(id){const r=sprintData.find(x=>x.id===id);if(!r)return;form('Edit challenge',[['title','Sprint title'],['domain','Domain','select',SPRINT_DOMAINS],['difficulty','Difficulty','select',['Beginner','Intermediate','Advanced','Expert']],['description','Challenge brief','textarea'],['deliverables','Required deliverables','textarea'],...criteria31(r.data.assessment,true)],d=>manageSprint(id,'edit',d),{intro:'Changes are permitted only before the first participant joins.',label:'Save challenge'});prefill(r.data)}
function modalLoading(title){$('modal').innerHTML=`<div class="panel"><header><h2>${esc(title)}</h2><button class="secondary" onclick="closeModal()">×</button></header><div class="loading-line"></div><p>Loading current records…</p></div>`;showModal();return modalVersion}
async function openRoster(id){const version=modalLoading('Sprint participants');try{const list=await api('sprint_participants/'+id);if(version!==modalVersion)return;const r=sprintData.find(x=>x.id===id);$('modal').innerHTML=`<div class="panel wide-dialog"><header><div><h2>Participants (${list.length})</h2><p>${esc(r?.data.title||'Sprint')}</p></div><button class="secondary" onclick="closeModal()">×</button></header><div class="roster-list">${list.length?list.map(p=>`<div class="roster-row">${avatar(p.name)}<div><strong>${esc(p.name)}</strong><small>${esc(p.stage)}</small></div>${p.submission_id?btn('View submission ↗',`openSubmission(${p.submission_id})`):'<span class="state-label">Working</span>'}</div>`).join(''):'<p>No participants yet.</p>'}</div><div class="actions"><button class="secondary" onclick="sprintDetail(${id})">Back to challenge</button><button class="secondary" onclick="openRoster(${id})">Refresh ↻</button></div></div>`;showModal()}catch(e){if(version===modalVersion){closeModal();toast(e.message)}}}
function openSprintInbox(id){closeModal();inboxSprint=String(id);inboxStage='All';inboxQuery='';const same=page==='Submissions';go('Submissions');render(false);if(same&&typeof fetch==='function')refreshInbox(null,true)}
function submissionState(r){
 const review=own(user.role==='recruiter'?'review':'verification').find(x=>x.data.target===r.id);
 const evidence=all('technical').find(x=>x.data.target===r.id);
 const defended=evidence&&all('defence').some(x=>x.data.evidence===evidence.id);
 return review?.data.status||(!evidence?'Evidence required':!defended?'Defence pending':'Awaiting assessment')
}
const HIRING_STAGES=['New','Reviewing','Shortlisted','Interview','Selected','Not selected'];
function recruiterSubmissions(){const owned=new Set(sprintData.filter(r=>r.uid===user.id).map(r=>r.id));return all('submission').filter(r=>owned.has(Number(r.data.sprint_id)))}
function hiringStage(r){return own('recruitment').find(x=>x.data.target===r.id)?.data.stage||'New'}
function stageClass(stage){return stage==='Shortlisted'||stage==='Selected'?'positive':stage==='Not selected'?'closed':stage==='Interview'?'interview':''}
function stageLabel(stage){return `<span class="hiring-stage ${stageClass(stage)}">${esc(stage)}</span>`}
function safeLink(url,label){if(typeof url!=='string'||!/^https?:\/\/[^\s]+$/i.test(url))return '';try{if(typeof URL==='function'){const u=new URL(url);if(u.username||u.password||!u.hostname)return ''}}catch{return ''}return `<a class="external-project" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} <span>↗</span></a>`}
function submissionPage(recruiter){
 if(recruiter){
 const list=recruiterSubmissions(),sprints=sprintData.filter(r=>r.uid===user.id);
 return `<section class="inbox-metrics">${[['All',list.length,'All submissions'],['New',list.filter(r=>hiringStage(r)==='New').length,'New submissions'],['Shortlisted',list.filter(r=>hiringStage(r)==='Shortlisted').length,'Shortlisted'],['Interview',list.filter(r=>hiringStage(r)==='Interview').length,'Interview stage']].map(([stage,count,label])=>`<button class="panel inbox-metric" onclick="setInboxStage('${stage}')"><small>${label}</small><strong>${count}</strong></button>`).join('')}</section><section class="panel inbox-panel"><header><div><h3>Candidate inbox</h3><p>Choose a challenge to sort completed scores highest first.</p></div><button onclick="findTalent28()">Find talent ↗</button></header>${due28(list)}<div class="inbox-controls"><label>Search candidate or project<input id="inbox-search" type="search" value="${esc(inboxQuery)}" placeholder="Search submissions…" oninput="setInboxQuery(this.value)"></label><label>Challenge<select id="inbox-sprint" onchange="setInboxSprint(this.value)"><option value="All">All challenges</option>${sprints.map(r=>`<option value="${r.id}" ${inboxSprint===String(r.id)?'selected':''}>${esc(r.data.title)}</option>`).join('')}</select></label><label>Hiring stage<select id="inbox-stage" onchange="setInboxStage(this.value)">${['All',...HIRING_STAGES].map(stage=>`<option ${inboxStage===stage?'selected':''}>${stage}</option>`).join('')}</select></label></div><div id="inbox-results">${inboxRows(list)}</div></section>${user.assessor?`<section class="panel notice"><strong>Authorised assessment queue</strong><p>Assessment of other projects is available in Verification, separate from your hiring inbox.</p>${btn('Open assessment queue',"go('Verification')")}</section>`:''}`;
 }
 const list=own('submission');
 return `<section class="panel submission-list"><header><h3>Submitted work</h3><span class="period">${list.length} project${list.length===1?'':'s'}</span></header>${list.length?list.map(r=>{const sprint=sprintData.find(x=>x.id===Number(r.data.sprint_id));return `<article class="submission-row"><div class="record-icon">${icons[3]}</div><div><h3>${esc(r.data.title)}</h3><p>${esc(r.data.description||'')}</p><small>${sprint?esc(sprint.data.title):'Independent project'} · ${new Date(r.created*1000).toLocaleDateString()}</small><div class="project-links">${safeLink(r.data.url,'Project / repository')}${safeLink(r.data.demo_url,'Live demo')}${safeLink(r.data.documentation_url,'Documentation')}</div></div><div class="submission-actions">${badge31(r)}<span class="sprint-membership">${esc((r.data.challenge?'Reputation · ':'')+submissionState(r))}</span>${btn('View submission ↗',`openSubmission(${r.id})`)}<button class="secondary" onclick="go('Verification')">Evidence & defence</button></div></article>`}).join(''):`<div class="empty-state"><span class="empty-icon">${icons[3]}</span><h3>No submissions yet</h3><p>Submit a project or join a sprint to begin.</p></div>`}</section>`
}
let pipelineView=false;
const compareSet=new Set();
function selectForCompare(id){
 if(compareSet.has(id))compareSet.delete(id);
 else if(compareSet.size<3)compareSet.add(id);
 else return toast('Choose up to three submissions.');
 redrawInbox()
}
function comparison(){
 const list=recruiterSubmissions().filter(r=>compareSet.has(r.id));
 if(list.length<2)return toast('Choose at least two submissions.');
 $('modal').innerHTML=`<div class="panel wide-dialog"><header><h2>Compare submissions</h2><button class="secondary" aria-label="Close" onclick="closeModal()">×</button></header>
 <div class="comparison">${list.map(r=>`<article>${face(r.uid,r.name)}<h3>${esc(r.name)}</h3><p>${esc(bio(r.uid).headline||'Builder')}</p>${stageLabel(hiringStage(r))}
 <small>Challenge</small>${esc(sprintData.find(x=>x.id===Number(r.data.sprint_id))?.data.title)}
 <small>Project</small><strong>${esc(r.data.title)}</strong><p>${esc(r.data.description)}</p>
 <small>Follow-up</small>${esc(own("recruitment").find(x=>x.data.target===r.id)?.data.follow_up||"None scheduled")}<small>Listed skills</small>${esc(bio(r.uid).skills||'None listed')}
 <div class="project-links">${safeLink(r.data.url,'Project')}${safeLink(r.data.demo_url,'Demo')}${safeLink(r.data.documentation_url,'Docs')}</div>
 <button onclick="openSubmission(${r.id})">Inspect submission ↗</button></article>`).join('')}</div></div>`;
 showModal()
}
function compareButton(r){
 return `<button class="secondary compare-pick" onclick="selectForCompare(${r.id})" aria-pressed="${compareSet.has(r.id)}">${compareSet.has(r.id)?'✓ Added':'+ Compare'}</button>`
}
function pipeline(list){
 return `<div class="pipeline">${HIRING_STAGES.map(stage=>{
 const group=list.filter(x=>hiringStage(x)===stage);
 return `<section><h4>${stageLabel(stage)} ${group.length}</h4>${group.map(r=>`<article><strong>${esc(r.name)}</strong><p>${esc(r.data.title)}</p><small>${esc(sprintData.find(x=>x.id===Number(r.data.sprint_id))?.data.title)}</small><div class="actions">${compareButton(r)}<button onclick="openSubmission(${r.id})">Inspect ↗</button></div></article>`).join('')||'<small>No submissions</small>'}</section>`
 }).join('')}</div>`
}
function inboxRows(list){
 const q=inboxQuery.toLowerCase().trim(),filtered=list.filter(r=>(inboxSprint==='All'||String(r.data.sprint_id)===inboxSprint)&&(inboxStage==='All'||hiringStage(r)===inboxStage)&&(!q||[r.name,r.data.title,r.data.description,sprintData.find(s=>s.id===Number(r.data.sprint_id))?.data.title].join(' ').toLowerCase().includes(q)));
 if(inboxSprint!=='All')filtered.sort((a,b)=>(b.data.challenge?.total??-1)-(a.data.challenge?.total??-1));
 for(const id of compareSet)if(!list.some(r=>r.id===id))compareSet.delete(id);
 const tools=`<div class="pipeline-tools"><button class="secondary" aria-pressed="${pipelineView}" onclick="pipelineView=!pipelineView;redrawInbox()">${pipelineView?'List view':'Pipeline view'}</button>
 ${compareSet.size?'<button class="quiet" onclick="compareSet.clear();redrawInbox()">Clear</button>':''}
 <button onclick="comparison()" ${compareSet.size<2?'disabled':''}>Compare (${compareSet.size}/3)</button></div>`;
 if(filtered.length&&pipelineView)return tools+pipeline(filtered);
 return tools+(filtered.length?`<div class="inbox-table"><div class="inbox-table-head"><span>Candidate / project</span><span>Challenge</span><span>Stage</span><span></span></div>${filtered.map(r=>{const sprint=sprintData.find(s=>s.id===Number(r.data.sprint_id));return `<article class="inbox-row"><div class="inbox-person">${avatar(r.name)}<div><strong>${esc(r.name||'Builder')}</strong><span>${esc(r.data.title)}</span><small>${new Date(r.created*1000).toLocaleDateString()}</small></div></div><div class="inbox-challenge">${esc(sprint?.data.title||'Sprint')}${badge31(r)}</div><div class="pick-stage">${stageLabel(hiringStage(r))}${compareButton(r)}</div><button onclick="openSubmission(${r.id})">Inspect ↗</button></article>`}).join('')}</div>`:`<div class="empty-state"><span class="empty-icon">${icons[3]}</span><h3>${list.length?'No matching submissions':'No candidate submissions yet'}</h3><p>${list.length?'Change your filters to see other candidates.':'Students’ work will appear here after they submit to one of your challenges. Refresh to fetch new submissions.'}</p></div>`)
}
function redrawInbox(){const root=$('inbox-results');if(root)root.innerHTML=inboxRows(recruiterSubmissions())}
function setInboxQuery(q){inboxQuery=q;redrawInbox()}
function setInboxSprint(id){inboxSprint=id;redrawInbox()}
function setInboxStage(stage){inboxStage=stage;const el=$('inbox-stage');if(el)el.value=stage;redrawInbox()}
async function refreshInbox(button=null,silent=false){
 if(writePending)return;writePending=true;const uid=user.id,original=button?.textContent;
 if(button){button.disabled=true;button.textContent='Refreshing…'}
 try{const [newRecords,newSprints]=await Promise.all([api('records'),api('sprints')]);if(user?.id!==uid)return;const changed=JSON.stringify([records,sprintData])!==JSON.stringify([newRecords,newSprints]);records=newRecords;sprintData=newSprints;if(page==='Submissions'&&changed)updateInbox();if(!silent)toast('Submissions refreshed')}catch(e){if(user?.id===uid)toast(e.message)}finally{if(button){button.disabled=false;button.textContent=original}writePending=false}
}
async function openSubmission(id){
 const version=modalLoading('Project submission');try{const item=await api('submission_detail/'+id);if(version!==modalVersion)return;showSubmission(item)}catch(e){if(version===modalVersion){closeModal();toast(e.message)}}
}
function showSubmission(item){
 const d=item.data,h=item.hiring,profile=item.profile||{},sections=(item.evidence||[]).map(e=>{const ev=e.data||{};return `<div class="evidence-inspector"><div class="evidence-meta"><strong>${esc(ev.path||'Source file')}</strong><span>${esc(ev.syntax||'Source attached')} · ${esc(ev.lines??0)} lines</span></div>${ev.repository?`<p>Imported commit: ${esc(ev.repository.commit||'')} · ${ev.repository.files?.length||0} inspected files</p>`:''}${ev.sha256?`<details><summary>Evidence hash</summary><code>${esc(ev.sha256)}</code></details>`:''}<details open><summary>Source evidence (read-only)</summary><pre>${esc(ev.code||'No source text available.')}</pre></details>${audit26(ev,ev.timing)}<h4>Technical interview</h4>${(ev.questions||[]).map((q,i)=>`<div class="defence-answer"><strong>${esc(q)}</strong><p>${esc(e.answers?.[i]||'Not answered yet')}</p></div>`).join('')}</div>`}).join('');
 $('modal').innerHTML=`<div class="panel wide-dialog submission-inspector"><header><div><span class="domain-label">${esc(item.sprint?.title||'Independent project')}</span><h2>${esc(d.title)}</h2></div><button class="secondary" onclick="closeModal()" aria-label="Close submission">×</button></header><div class="candidate-identity">${avatar(item.name)}<div><strong>${esc(item.name)}</strong><p>${esc(profile.headline||'Builder')} · Submitted ${new Date(item.created*1000).toLocaleString()}</p></div>${h?stageLabel(h.stage):item.is_owner?stageLabel('New'):''}</div>${profile.skills||profile.education?`<div class="candidate-profile">${profile.skills?`<p><strong>Skills:</strong> ${esc(profile.skills)}</p>`:''}${profile.education?`<p><strong>Education / experience:</strong> ${esc(profile.education)}</p>`:''}</div>`:''}<h3>Submitted project</h3><p class="detail-copy">${esc(d.description||'')}</p><div class="project-links">${safeLink(d.url,'Open repository / project')}${safeLink(d.demo_url,'Open live demo')}${safeLink(d.documentation_url,'Open documentation')}</div><h3>Source evidence & technical defence</h3>${item.can_inspect_evidence?(sections||'<p>No source evidence or defence attached yet.</p>'):'<p>This builder has not shared private source evidence or written defence with the challenge recruiter. Project links remain available.</p>'}${item.is_builder&&item.sprint?`<div class="share-control"><div><strong>Evidence access</strong><p>${item.shared?'Your sprint recruiter can inspect attached source and written defence.':'Source and defence are private to you and authorised assessors.'}</p></div><button class="secondary" onclick="changeSharing(${item.id},${!item.shared})">${item.shared?'Stop sharing':'Share evidence with recruiter'}</button></div>`:''}${score31(item)}${showInterviewLink(item)}${item.is_owner?`<section class="manage-section"><h3>Hiring decision</h3><div class="decision-info">${stageLabel(h?.stage||'New')}<p>Hiring status and candidate feedback are visible to the builder. Private notes are visible only to you. This does not change the Credence Score.</p></div>${h?.feedback?`<p><strong>Candidate feedback:</strong> ${esc(h.feedback)}</p>`:''}${trail28(h)}${h?.notes?`<p><strong>Private notes:</strong> ${esc(h.notes)}</p>`:''}<div class="actions"><button onclick="editDecision(${item.id})">Update hiring stage & feedback</button>${user.assessor?btn('Rubric assessment',`review(${item.id})`):''}</div></section>`:item.is_builder&&h?`<section class="manage-section"><h3>Recruiter update</h3>${stageLabel(h.stage)}<p>${esc(h.feedback||'No feedback provided yet.')}</p><small>Updated ${new Date(h.updated*1000).toLocaleString()}</small></section>`:''}<div class="actions"><button class="secondary" onclick="openSubmission(${item.id})">Refresh ↻</button><button class="secondary" onclick="closeModal()">Done</button></div></div>`;showModal();currentDetail=item;
}
function editDecision(id){const item=currentDetail;if(!item||item.id!==id||!item.is_owner)return;const h=item.hiring||{};form('Update hiring decision',[['stage','Hiring stage','select',HIRING_STAGES],['feedback','Feedback visible to candidate (optional)','textarea',{optional:true,value:h.feedback||''}],['follow_up','Private follow-up date','date',{optional:true,value:h.follow_up||''}],['notes','Private recruiter notes (optional)','textarea',{optional:true,value:h.notes||''}]],async d=>{await api('recruitment',{target:id,...d});records=await api('records');render(false);toast('Hiring decision saved')},{intro:'This is a recruiting decision, not a Credence Score assessment. The candidate can view the status and feedback; notes stay private.',label:'Save hiring decision'});prefill({stage:h.stage||'New'})}
async function changeSharing(id,share){if(share&&!confirm('Allow the recruiter who published this sprint to read your attached source code and written technical defence? Do not share confidential material.'))return;if(!share&&!confirm('Stop new access to your evidence? Previously viewed or copied material cannot be retracted.'))return;try{await api('share_evidence',{target:id,share});toast(share?'Evidence sharing enabled':'Evidence sharing disabled');await openSubmission(id)}catch(e){toast(e.message)}}
function updateSprintTimers(){
 if(!user)return;
 let expired=false;
 for(const r of sprintData){if(r.open!==false&&r.data.deadline&&r.data.deadline<=Date.now()/1000){r.open=false;expired=true}}
 // No network polling and no full page repaint for a simple countdown.
 document.querySelectorAll('[data-sprint-timer]').forEach(el=>{const r=sprintData.find(x=>x.id===Number(el.dataset.sprintTimer));if(r)el.textContent=timeLeft(r)+(el.dataset.detail?' · '+formatDeadline(r):'')})
 if(expired&&['Explore Sprints','My Sprints'].includes(page))renderSprintResults();
}
if(typeof setInterval==='function')setInterval(updateSprintTimers,15000);
function activeSprintOverview(){
 const r=sprintData.find(x=>x.joined&&!x.submitted&&isOpen(x));if(!r)return '';
 return `<section class="panel continue-sprint"><div><small>Active sprint · <span data-sprint-timer="${r.id}">${esc(timeLeft(r))}</span></small><h3>${esc(r.data.title)}</h3></div><button class="secondary" onclick="sprintDetail(${r.id})">Continue challenge ↗</button></section>`
}

function settingsPage(){return `${hubSettings()}${motionSetting()}<div class="setting-row"><div><h3>Profile</h3><p>${esc(user.name)} · ${esc(user.role)}</p><p>${esc(user.email)}</p></div>${btn('Edit name','editName()')}</div><div class="setting-row"><div><h3>Email ownership</h3><p>${user.email_verified?'Verified email address':user.email_enabled?'Not verified. Request a one-time code.':'Unverified · email delivery is not configured.'}</p></div>${user.email_verified?'':user.email_enabled?'<div class="actions">'+btn('Send code','requestVerify()')+btn('Enter code','verifyEmail()')+'</div>':''}</div><div class="setting-row"><div><h3>Appearance</h3><p>Choose light or dark mode. Saved on this browser.</p></div><div class="actions">${btn('Light','setTheme(false)')}${btn('Dark','setTheme(true)')}</div></div><div class="setting-row"><div><h3>Security</h3><p>Change your password (12–128 characters). This signs out every active session.</p></div>${btn('Change password','changePassword()')}</div><div class="setting-row"><div><h3>Sessions</h3><p>Sign out of this device or revoke every session.</p></div><div class="actions"><button class="secondary" onclick="logout()">Sign out</button><button class="rose-action" onclick="logoutAll()">Sign out everywhere</button></div></div>`}
async function requestVerify(){try{const r=await api('verify_request',{});toast(r.message)}catch(e){toast(e.message)}}
function verifyEmail(){form('Verify email',[['code','One-time code from email']],async d=>{await api('verify_email',d);user=await api('me');render();toast('Email verified')})}
async function logoutAll(){if(!confirm('Sign out of every Credence session?'))return;try{await api('logout_all',{});user=null;landing();toast('All sessions signed out')}catch(e){toast(e.message)}}
function formEmail(){return $('form')?.querySelector('[name=email]')?.value.trim()||''}
function backToLogin(email){auth(false);prefill({email})}
function recovery(email=''){
 form('Forgot password?',[['email','Account email','email']],async(d,version)=>{
  const result=await api('reset_request',{email:d.email.trim()});
  if(version===modalVersion)completeReset(d.email.trim(),result.message)
 },{recovery:true,label:'Email reset code',intro:'Enter the email you used to sign up. Your reset code will work for 20 minutes.',
 links:`<button type="button" onclick="completeReset(formEmail())">I have a code</button><button type="button" onclick="backToLogin(formEmail())">Back to sign in</button>`});
 prefill({email})
}
function completeReset(email='',notice=''){
 form('Choose a new password',[['email','Account email','email'],['code','One-time code'],['password','New password (12–128 characters)','password'],['confirm','Confirm new password','password']],async(d,version)=>{
  if(d.password!==d.confirm)throw Error('Passwords do not match. Enter the same password twice.');
  const code=d.code.trim();
  if(!/^[0-9a-f]{32}$/i.test(code))throw Error('Paste the full 32-character code.');
  await api('reset',{email:d.email.trim(),code,password:d.password});
  if(version!==modalVersion)return;
  backToLogin(d.email.trim());toast('Password changed. Sign in again on each device.')
 },{recovery:true,label:'Reset password',intro:(notice?notice+' ':'')+'Use the latest code within 20 minutes. Changing your password signs you out on all devices.',
 links:`<button type="button" onclick="recovery(formEmail())">Request a new code</button><button type="button" onclick="backToLogin(formEmail())">Back to sign in</button>`});
 prefill({email});
 for(const [key,value] of [['code','one-time-code'],['password','new-password'],['confirm','new-password']]){
  const input=$('form')?.querySelector('[name='+key+']');
  if(input){input.autocomplete=value;if(key==='code')input.spellcheck=false}
 }
}
function setTheme(dark){document.body.classList.add('theme-transition');document.body.classList.toggle('light',!dark);localStorage.theme=dark?'dark':'light';setTimeout(()=>document.body.classList.remove('theme-transition'),350)}
function editName(){form('Edit profile',[['name','Display name']],async d=>{await api('profile',d);user=await api('me');render();toast('Profile updated')})}
function changePassword(){form('Change password',[['current','Current password','password'],['password','New password','password']],async d=>{await api('password',d);user=null;landing();toast('Password updated. Sign in again.')})}
function achievements(){const a=[['First sprint','Join or publish a sprint',own(user.role==='builder'?'join':'sprint').length],['First submission','Submit your first project',own('submission').length],['Verified work','Receive an approved review',own('verification').filter(r=>r.data.status==='Approved').length]];return `<div class="feature-grid">${a.map(([t,d,n])=>`<div class="panel"><span class="rose">${icons[6]}</span><h3>${t}</h3><p>${d}</p><strong>${n?'Unlocked':'Locked'}</strong></div>`).join('')}</div>`}
function verification(recruiter){const r=own(recruiter?'review':'verification');return `<div class="feature-grid"><div class="panel"><small>Approved reviews</small><p><strong>${r.filter(x=>x.data.status==='Approved').length}</strong></p></div><div class="panel"><small>Needs revision</small><p><strong>${r.filter(x=>x.data.status==='Needs revision').length}</strong></p></div></div><h3>Review history</h3>${rows(r,()=>'',recruiter?'Review a submission to get started.':'Submit a project and wait for a recruiter review.')}${btn(recruiter?'Review submissions':'Go to submissions',"go('Submissions')")}`}

let people=[];
const avatar=n=>`<span class="avatar">${esc(String(n||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase())}</span>`;
function socialToggle(kind,target){save(kind,{target}).catch(e=>toast(e.message))}
function network(){return `${connectionPanel()}${suggestions()}${companyDirectory()}<section class="panel"><h3>Professional directory</h3><p>${own('follow').length} following</p><input id="directory-search" placeholder="Search names, skills, colleges or cities" oninput="filterPeople(this.value)"><div id="directory">${people.filter(x=>x.id!==user.id).map(networkPerson).join('')||'<p>No other members yet.</p>'}</div></section>`}
function filterPeople(q){$('directory').innerHTML=people.filter(x=>x.id!==user.id&&[x.name,x.role,...Object.values(bio(x.id))].join(' ').toLowerCase().includes(q.toLowerCase())).map(networkPerson).join('')||'<p>No matching members.</p>'}
async function refreshScores(){scoreData=await api('score')}
async function refreshOwnScore(){
 if(writePending)return;writePending=true;
 try{await refreshScores();records=await api('records');if(page==='Credence Score')render(false);toast('Score refreshed')}catch(e){toast(e.message)}finally{writePending=false}
}
async function loadRankings(force=false){
 if(rankLoading){render(false);return}if(rankLoaded&&!force){render();return}
 rankLoading=true;render(!force);const uid=user.id;
 try{const result=await api('leaderboard');if(user?.id===uid){rankings=result;rankLoaded=true}}catch(e){toast(e.message)}finally{if(user?.id===uid){rankLoading=false;if(page==='Leaderboard')render(false)}}
}
function scoreRing(){const n=scoreData?.total||0;return `<div class="orbit-ring" style="--progress:${n/10}%"><div><small>CREDENCE SCORE</small><strong>${n}</strong><small>OUT OF 1,000</small></div></div>`}
function scorePage(){if(!scoreData)return '<div class="panel">Scores apply to builder accounts. Explore the leaderboard to discover talent.</div>';return `<section class="panel score-summary"><div>${scoreRing()}</div><div><small>PROVISIONAL SCORE</small><h2>Assessed evidence</h2><p>Only authorised rubric assessments count. Repeated projects do not stack. Weak defence or originality earns no points. Scores above 799 require independent validation, not yet available.</p>${btn('Submit work',"go('Submissions')")}</div></section>${scoreStory262()}<section class="panel"><h3>Score breakdown</h3>${scoreData.parts.map(p=>`<div class="score-factor"><header><strong>${esc(p.label)}</strong><span>${p.points} / ${p.max}</span></header><div class="score-track"><i style="width:${p.points/p.max*100}%"></i></div><small>${esc(p.note)}</small></div>`).join('')}</section>`}

async function technicalSave(path,data){await api(path,data);records=await api('records');render(false);toast('Evidence saved')}
function attachSource(target){form('Attach source evidence',[['path','Repository file path'],['code','Paste source code (20–40,000 characters)','textarea']],d=>technicalSave('technical',{...d,target}))}
document.getElementById('modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal()});

async function importGitHub(target,button){button.disabled=true;button.textContent="Importing…";try{await technicalSave("import_repo",{target})}catch(e){toast(e.message||"Import failed")}finally{button.disabled=false;button.textContent="Import GitHub"}}

function scoreStory262(){
 const rows=scoreData.history||[],skills=scoreData.strengths||[],last=rows.at(-1)
 const sign=n=>n>0?'+'+n:String(n)
 const points=rows.map((r,i)=>[12+576*i/Math.max(1,rows.length-1),109-100*r.total/1000])
 return `<section class="panel growth262"><h3>Score history</h3>
 ${last?`<p>Latest review · <strong>${sign(last.delta)} points</strong> · ${esc(last.title)}</p>
 ${points.length>1?`<svg viewBox="0 0 600 122" role="img" aria-label="Score over the last ${rows.length} reviews, from zero to one thousand"><path d="M12 9H588 M12 59H588 M12 109H588" stroke="var(--line)"/><polyline points="${points.map(x=>x.join(',')).join(' ')}" fill="none" stroke="#507aff" stroke-width="3"/>${points.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="5" fill="${i===points.length-1?'#eb5379':'#507aff'}"><title>${rows[i].total} points</title></circle>`).join('')}</svg>`:''}
 <details><summary>Recent reviews (${rows.length})</summary><p>Recalculated under current scoring rules.</p>
 ${[...rows].reverse().map(r=>`<div class="review262"><div><strong>${esc(r.title)}</strong><br><small>${new Date(r.created*1000).toLocaleDateString()} · ${esc(r.status)}</small></div><span>${sign(r.delta)} → ${r.total}</span></div>`).join('')}</details>`:'<p>Your first authorised assessment will start your score history.</p>'}
 <h3>Verified strengths</h3><p>Areas rated at least 80 out of 100 on eligible work, before difficulty weighting.</p>
 <div class="tags262">${skills.map(s=>`<span>${esc(s)}</span>`).join('')||'<small>No qualifying ratings yet.</small>'}</div></section>`
}
function matching262(key,value){
 const seen=new Set(),ids=[]
 for(const r of all('bio')){
  if(seen.has(r.uid))continue
  seen.add(r.uid)
  if(String(r.data[key]||'').trim().toLowerCase()===value)ids.push(r.uid)
 }
 return ids
}
function rankPage(scope='global'){
 if(rankLoading)return '<section class="panel"><div class="loading-line"></div><p>Loading current assessed rankings…</p></section>'
 const profile=bio(user.id),labels={global:'All builders',location:'My city or region',company:'My company or college'}
 const value=String(profile[scope]||'').trim(),peers=new Set(value?matching262(scope,value.toLowerCase()):[])
 const list=scope==='global'?rankings:rankings.filter(r=>peers.has(r.id))
 let rank=0
 return `<section class="panel" id="board262"><h3>Builder rankings</h3>
 <div class="actions">${Object.entries(labels).map(([k,label])=>`<button aria-pressed="${k===scope}" class="${k===scope?'':'secondary'}" onclick="document.getElementById('board262').outerHTML=rankPage('${k}')">${label}</button>`).join('')}</div>
 <p>${scope==='global'?'All scored Credence members':value?esc(value)+' · Self-reported profile matches':'Add this detail to your profile to see your group.'} · Equal scores share rank.</p>
 ${list.map((r,i)=>{if(!i||list[i-1].score!==r.score)rank=i+1
 return `<div class="item ${r.id===user.id?'mine262':''}"><strong>#${rank} <button class="quiet" onclick="visit(${r.id})">${esc(r.name)}${r.id===user.id?' (you)':''}</button></strong><span>${r.score} / 1,000</span></div>`}).join('')||'<p>No positive scores in this group yet.</p>'}</section>`
}

function trail28(h){
 if(!h)return ''
 return `<div class="trail28">${h.follow_up?'<p>Private follow-up · '+esc(h.follow_up)+'</p>':''}
 ${h.trail?.length?`<details><summary>Stage history (${h.trail.length})</summary>${h.trail.map(t=>`<p>${esc(t.stage)} · ${new Date(t.at*1000).toLocaleString()}</p>`).join('')}</details>`:''}</div>`
}
function due28(list){
 const today=new Date(),key=new Date(today-today.getTimezoneOffset()*60000).toISOString().slice(0,10)
 const subs=new Map(list.map(r=>[r.id,r]))
 const dates=own('recruitment').map(r=>r.data).filter(d=>d.follow_up&&subs.has(d.target)).sort((a,b)=>a.follow_up.localeCompare(b.follow_up))
 return `<div id="due28">${dates.length?`<details><summary>Follow-ups · ${dates.filter(r=>r.follow_up<=key).length} due now · ${dates.length} scheduled</summary>
 ${dates.map(d=>`<button class="quiet" onclick="openSubmission(${d.target})">${d.follow_up<key?'Overdue · ':d.follow_up===key?'Today · ':''}${esc(d.follow_up)} · ${esc(subs.get(d.target).name)} · ${esc(subs.get(d.target).data.title)} ↗</button>`).join('')}</details>`:''}</div>`
}
async function findTalent28(){
 const uid=user.id
 let pool=[],after=null,serial=0,timer,comparing=false,busy=false
 const selected=new Map()
 const modal=$('modal')
 modal.innerHTML=`<section class="panel talent28"><header><h2>Find talent</h2><button class="secondary" onclick="closeModal()" aria-label="Close">×</button></header>
 <p>Search builder profiles. Only strengths shared by the builder appear here. Saves are private to you.</p>
 <div class="filters28"><label>Skills, name or organisation<input type="search" id="query28" placeholder="Python, design, college…"></label>
 <label>Location<input type="search" id="city28" placeholder="City or region"></label>
 <label>Minimum score<input type="number" min="0" max="1000" id="min28" placeholder="0"></label>
 <label>Show<select id="scope28"><option>Everyone</option><option>Saved</option><option>Shared strengths</option><option>My applicants</option></select></label></div>
 <div class="tools28"><small id="found28" aria-live="polite"></small><button id="clear28" class="quiet">Reset</button><button id="compare28"></button></div>
 <div id="cards28"></div></section>`
 showModal()
 const panel=modal.querySelector('.talent28')
 function current(){return panel.isConnected&&user?.id===uid&&!modal.classList.contains('hidden')}
 function search(reset=true,delay=0,hops=0){
  clearTimeout(timer)
  const ticket=++serial
  if(reset){pool=[];after=null}
  busy=true;draw()
  timer=setTimeout(async()=>{
   if(!current())return
   try{
    const page=await api('talent',{action:'search',query:$('query28').value,location:$('city28').value,
       minimum:Number($('min28').value),scope:$('scope28').value,after:after||0})
    if(!current()||ticket!==serial)return
    for(const row of page.items){if(selected.has(row.id))selected.set(row.id,row);pool.push(row)}
    after=page.after
    if(after&&!page.items.length&&hops<4&&!comparing){search(false,50,hops+1);return}
    busy=false;draw()
   }catch(err){
    if(!current()||ticket!==serial)return
    busy=false;draw();$('found28').textContent=err.message
    $('cards28').insertAdjacentHTML('beforeend','<button data-more="yes">Retry</button>')
   }
  },delay)
 }
 function draw(){
  const rows=comparing?[...selected.values()]:pool
  $('found28').textContent=(busy?'Searching…':rows.length+' shown')+' · '+selected.size+' selected'
  $('compare28').textContent=comparing?'Back to results':'Compare ('+selected.size+'/3)'
  $('compare28').disabled=!comparing&&selected.size<2
  modal.querySelector('.filters28').hidden=comparing
  $('cards28').innerHTML=rows.map(p=>`<article><h3>${esc(p.name)}</h3><p>${esc([p.headline,p.company,p.location].filter(Boolean).join(' · ')||'Builder')}</p>
  <strong>${p.score?p.score+' / 1,000':'Unranked'}</strong>
  <small>Listed skills</small>${esc(p.skills||'None listed')}
  <small>Shared strengths</small>${esc(p.strengths.join(' · ')||'None shared')}
  <footer><button class="secondary" data-save="${p.id}" aria-pressed="${p.saved}">${p.saved?'✓ Saved':'Save'}</button>
  ${comparing?'':`<button class="secondary" data-pick="${p.id}" aria-pressed="${selected.has(p.id)}">${selected.has(p.id)?'Remove':'+ Compare'}</button>`}
  <button class="quiet" data-visit="${p.id}">Profile ↗</button></footer></article>`).join('')||
  (busy?'':after?'<p>No matches in this batch. Continue searching more profiles.</p>':'<p>No builders match these filters.</p>')
  if(!comparing&&after&&!busy)$('cards28').insertAdjacentHTML('beforeend','<button data-more="yes">Show more</button>')
 }
 modal.querySelector('.filters28').oninput=()=>search(true,220)
 $('clear28').onclick=()=>{selected.clear();comparing=false;for(const id of ['query28','city28','min28'])$(id).value='';$('scope28').selectedIndex=0;search()}
 $('compare28').onclick=()=>{comparing=!comparing;draw()}
 $('cards28').onclick=async e=>{
  const button=e.target.closest('button');if(!button||user?.id!==uid)return
  const {pick,visit:profile,save,more}=button.dataset
  if(more){search(false);return}
  if(profile){
   if(!member(+profile)){try{const fresh=await api('people');if(user?.id!==uid||!button.isConnected)return;people=fresh}catch(e){toast(e.message);return}}
   closeModal();visit(+profile);return
  }
  if(pick){
   if(!selected.delete(+pick)){if(selected.size>=3){toast('Compare up to three builders.');return}selected.set(+pick,pool.find(r=>r.id===+pick))}
   draw()
  }
  if(save){
   const p=selected.get(+save)||pool.find(x=>x.id===+save)
   if(p.busy)return
   p.busy=true;button.disabled=true
   try{await api('talent',{target:p.id,save:!p.saved});p.saved=!p.saved
    if(current()&&$('scope28').value==='Saved'&&!p.saved)pool=pool.filter(r=>r.id!==p.id)
   }
   catch(e){toast(e.message)}
   finally{p.busy=false;if(modal.querySelector('.talent28')===panel&&user?.id===uid)draw()}
  }
 }
 search()
}

// V31 • sprint scores stay separate from verified reputation.
function criteria31(plan,editing=false){
 const rows=plan?.criteria.map(x=>x.label+' | '+x.max).join('\n')??'Required features | 200\nUsability | 100\nProject explanation | 100';
 const running=user?.runnable_assessments!==false;
 const manual=['manual','Evidence review · no automated score'];
 const tracks=running?[['browser','Interactive website'],['program','Program · input and output'],['api','JSON API'],manual]:[manual];
 tracks.push(['case','Numerical exercise · limited assessment'],['web','Static HTML checks · no script execution']);
 const selected=plan?.mode||(editing?'manual':tracks[0][0]);
 tracks.sort((a,b)=>Number(b[0]===selected)-Number(a[0]===selected));
 const actual=tracks[0][0];
 return [['benchmark','Assessment method', 'select',tracks],['suite','Tests','suite32',presets32[actual]?(plan?.version===32?plan:{mode:actual,version:32}):{mode:actual}],['criteria','Review criteria','criteria',{value:rows,hidden:actual==='manual'}]]
}
function brief31(p){
 if(!p)return '';
 if(p.version===32)return spec32(p);
 return `<section class="c31"><h3>Challenge scoring · 1,000</h3><strong>Credence · 600</strong><p class="case31">${esc(p.brief)}</p><p>11 checks worth 50 each, plus 50 for a valid on-time submission. ${p.mode==='web'?'Static checks cannot verify live behaviour, speed or ownership.':'The exercise measures numerical reasoning, not project quality.'}</p><strong>Recruiter · 400</strong>${p.criteria.map(x=>`<div class="c31row"><span>${esc(x.label)}</span><b>${x.max}</b></div>`).join('')}</section>`
}
function attach31(){
 const f=$('form'),sel=f.elements.sprint_id,area=document.createElement('div');
 f.querySelector('button[type=submit]').before(area);
 function draw(){
  const p=sprintData.find(r=>r.id===Number(sel.value))?.data.assessment;
  if(!p){area.innerHTML='';return}
  if(p.version===32){area.innerHTML=upload32(p);return}
  area.innerHTML=brief31(p)+(p.mode==='web'?fieldHTML('page_html','HTML source · paste up to 30,000 characters. Remove secrets. Only a digest and check results are retained.','textarea'):'')+
   p.questions.map((q,i)=>fieldHTML('answer'+i,q,'number',{min:0,max:9999999})).join('')+'<p>One submission per sprint. Check your answers before submitting.</p>'
 }
 sel.addEventListener('change',draw);draw()
}
function badge31(r){
 const g=r.data.challenge;
 if(g&&status32(g))return '<strong class="c31badge">'+status32(g)+'</strong>';
 return g?`<strong class="c31badge">${g.total==null?g.auto+' / 600 · Review pending':g.total+' / 1,000'}</strong>`:''
}
function score31(item){
 const g=item.data.challenge,p=item.sprint?.assessment;
 if(!g||!p)return '';
 const done=g.total!=null;
 if(status32(g))return report32(item,g,p);
 return `<section class="c31"><small>CHALLENGE SCORE</small><h2>${done?g.total+' / 1,000':'Review pending'}</h2>
 <div class="c31bar"><i style="width:${g.auto/10}%"></i><i style="width:${done?(g.total-g.auto)/10:0}%"></i></div>
 ${p.version===32?`<strong>Credence · ${g.auto} / 600</strong>${report32(item,g,p)}`:`<details><summary>Credence · ${g.auto} / 600</summary>
 <p>${p.mode==='web'?'Static HTML checks and two numerical answers. No live tests or ownership checks.':'Numerical exercise and submission checks. No evaluation of the running project.'}</p>
 ${g.checks.map(x=>`<div class="c31row"><span>${esc(x.label)}</span><b>${x.points} / 50</b></div>`).join('')}
 ${g.digest?`<small>HTML SHA-256 · ${esc(g.digest)}</small>`:''}</details>`}
 <h3>Recruiter · ${done?(g.total-g.auto)+' / 400':'Awaiting review'}</h3>
 ${(g.review||p.criteria).map(x=>`<div class="c31row"><span>${esc(x.label)}</span><b>${done?x.points+' / ':''}${x.max}</b></div>${done?`<p>${esc(x.reason)}</p>`:''}`).join('')}
 <p>Only this sprint is affected. Permanent reputation stays separate.</p>
 ${item.is_owner&&!done?btn('Score submission','grade31('+item.id+')'):''}</section>`
}
function grade31(id){
 const item=currentDetail;
 if(!item?.is_owner||item.id!==id||item.data.challenge.review)return;
 const rows=item.sprint.assessment.criteria;
 form('Score submission',rows.flatMap((r,i)=>[['points'+i,r.label+' (0–'+r.max+')','number',{min:0,max:r.max}],['reason'+i,'Reason visible to the builder (10–500 characters)','textarea']]),async d=>{
  const marks=rows.map((r,i)=>({points:Number(d['points'+i]),reason:d['reason'+i]}));
  if(!confirm('Publish '+marks.reduce((n,x)=>n+x.points,0)+' / 400? This review is final.'))throw Error('Review still open. No marks published.');
  const result=await api('challenge_grade',{target:id,marks});
  toast('Score published · '+result.total+' / 1,000');
  await openSubmission(id);
  try{records=await api('records');if(page==='Submissions')render(false)}catch{toast('Review saved. Refresh the inbox for updated scores.')}
 },{intro:item.name+' · '+item.data.title+' · Credence '+item.data.challenge.auto+'/600. Your review is worth 400 points.',label:'Publish score'})
}

function row31(label='',max=''){
 return `<div class="criterion31"><input required maxlength="80" minlength="2" aria-label="Criterion" placeholder="e.g. Checkout flow" value="${esc(label)}" pattern="[^|]+"><input aria-label="Maximum points" type="number" min="1" max="400" step="1" required value="${esc(String(max))}"><button class="secondary" type="button" aria-label="Remove criterion" onclick="remove31(this)">×</button></div>`
}
function editor31(raw){
 const rows=raw.split('\n').map(line=>line.split(' | '));
 return `<section class="rubric31" oninput="sync31(this)"><div class="c31row"><strong>Recruiter criteria</strong><b aria-live="polite">400 / 400</b></div>
 <p>Define what you’ll review. Criteria lock when the first builder joins.</p>
 <input type="hidden" name="criteria" value="${esc(raw)}">
 <div class="items31">${rows.map(([k,v])=>row31(k,v)).join('')}</div>
 <button type="button" class="secondary" onclick="add31(this)">+ Add criterion</button></section>`
}
function sync31(box){
 const rows=[...box.querySelectorAll('.criterion31')].map(r=>[...r.querySelectorAll('input')].map(x=>x.value.trim()));
 const sum=rows.reduce((t,r)=>t+Number(r[1]),0);
 box.querySelector('b').textContent=sum+' / 400';
 box.querySelector('.items31 input').setCustomValidity(sum===400?'':'Allocate exactly 400 points.');
 box.querySelector('[name=criteria]').value=rows.map(r=>r.join(' | ')).join('\n');
 box.querySelector('button:last-child[onclick^="add31"]').disabled=rows.length>=8
}
function add31(button){
 const box=button.closest('.rubric31'),list=box.querySelector('.items31');
 list.insertAdjacentHTML('beforeend',row31());sync31(box);list.lastElementChild.querySelector('input').focus()
}
function remove31(button){
 const box=button.closest('.rubric31');
 if(box.querySelectorAll('.criterion31').length<=1)return toast('Keep at least one criterion.');
 button.closest('.criterion31').remove();sync31(box)
}

// V32 • declarative checks. Neither applicant nor recruiter supplies a shell command.
const presets32={
 browser:[{name:'Add a product',steps:'click #add',expect:'Cart: 1'},{name:'Reset the cart',steps:'click #add\nclick #reset',expect:'Cart: 0'}],
 program:[{name:'Two integers',stdin:'2 3',stdout:'5'},{name:'Negative input',stdin:'-7 4',stdout:'-3'}],
 api:[{name:'Read status',method:'GET',path:'/status',body:'',status:'200',json:'{"ready":true}'},{name:'Create item',method:'POST',path:'/items',body:'{"name":"Pen"}',status:'201',json:'{"saved":"Pen"}'}]
};
const guides32={
 browser:'Upload a self-contained HTML file or a built website ZIP with index.html at the root. Each flow starts fresh at 390 and 1440 px. Use click #id, fill #id value or reload, one action per line. The exact expected text must be visible without horizontal overflow or uncaught page errors.',
 program:'One UTF-8 source file. Read standard input and print the expected output. Each test starts fresh. Trailing newlines are ignored. Supported formats include Python, JavaScript, C, C++, Go, Java (Main), Ruby and PHP.',
 api:'One standalone Python or Node.js file using standard libraries. Listen on port 8080. Each test starts a new server. Both HTTP status and JSON content must match. Use sample data only.'
};
function testRow32(t){
 const labels={name:'Test name',steps:'Actions',expect:'Expected visible text',stdin:'Standard input',stdout:'Expected output',method:'Method',path:'Path',body:'Request JSON',status:'Expected status',json:'Expected JSON'};
 return `<fieldset class="test32"><legend>Test case</legend>${Object.keys(t).map(k=>`<label>${labels[k]}${k==='method'?'<select data-key="method">'+['GET','POST','PUT','PATCH','DELETE'].map(x=>'<option '+(x===t.method?'selected':'')+'>'+x+'</option>').join('')+'</select>':['steps','stdin','stdout','body','json'].includes(k)?`<textarea maxlength="2000" data-key="${k}">${esc(t[k])}</textarea>`:`<input required maxlength="${k==='name'?80:2000}" data-key="${k}" value="${esc(t[k])}">`}</label>`).join('')}<button type="button" class="quiet" onclick="removeTest32(this)">Remove test</button></fieldset>`
}
function limitedTrack32(mode){
 const msg={manual:'Review the project links, evidence and written defense in the candidate inbox. No automated test score is generated.',case:'A limited numerical exercise, not a test of application functionality.',web:'Static HTML structural checks only. JavaScript and remote sites are not executed.'}[mode];
 return '<div id="suite32"><p>'+esc(msg||'')+'</p><input name="suite" type="hidden"><div class="cases32"></div></div>';
}
function editor32(plan){
 const mode=plan?.mode||'browser';
 if(!presets32[mode])return limitedTrack32(mode);
 return `<div id="suite32"><input name="suite" type="hidden"><p>${guides32[mode]}</p><div class="cases32">${(plan?.tests||presets32[mode]).map(testRow32).join('')}</div><button type="button" class="secondary" onclick="addTest32()">+ Add test</button><p>Replace these examples with your requirements. All cases are public. The 600 points are divided across the checks. Runs are offline, up to 1 MiB per upload.</p></div>`
}
function changeTrack32(sel){
 const box=$('suite32');if(!box)return;
 const mode=sel.value;
 const criteria=$('criteria-area');if(criteria){criteria.hidden=mode==='manual';criteria.disabled=criteria.hidden}
 if(!presets32[mode]){box.outerHTML=limitedTrack32(mode);return}
 box.outerHTML=editor32({mode,version:32})
}
function addTest32(){
 const list=$('suite32').querySelector('.cases32');
 if(list.children.length>=12)return toast('Up to 12 tests.');
 const mode=$('form').elements.benchmark.value;
 const item={...presets32[mode][0],name:''};
 list.insertAdjacentHTML('beforeend',testRow32(item));list.lastElementChild.querySelector('input').focus()
}
function removeTest32(button){
 const el=button.closest('fieldset');
 if(el.parentElement.children.length===1)return toast('Keep one test.');
 el.remove()
}
function suite32(form){
 const list=form.querySelectorAll?.('.test32');
 if(!list?.length)return;
 form.elements.suite.value=JSON.stringify(Array.from(list,el=>Object.fromEntries(Array.from(el.querySelectorAll('[data-key]'),input=>[input.dataset.key,input.value]))))
}
function spec32(p){
 return `<section class="c31"><h3>Automated tests · 600</h3><p>${guides32[p.mode]}</p>${p.tests.map(t=>`<details><summary>${esc(t.name)}</summary><pre>${esc(Object.entries(t).slice(1).map(([k,v])=>k+' → '+v).join('\n'))}</pre></details>`).join('')}<h3>Recruiter · 400</h3>${p.criteria.map(x=>`<div class="c31row"><span>${esc(x.label)}</span><b>${x.max}</b></div>`).join('')}</section>`
}
function upload32(p){
 const accept={browser:'.html,.zip',api:'.py,.js',program:'.py,.js,.c,.cpp,.java,.go,.rb,.php'}[p.mode];
 return spec32(p)+`<label>Runnable file · 1 MiB maximum<input id="artifact32" type="file" accept="${accept}" required></label><p>Upload code you can share. Remove all secrets. The worker receives this file for offline testing. Your recruiter can review the project link separately.</p>`
}
async function submit32(d){
 const file=$('artifact32')?.files[0];
 if(!file)return save('submission',d);
 if(!file.size||file.size>1048576)throw Error('Choose a file up to 1 MiB.');
 const b=new Uint8Array(await file.arrayBuffer());let text='';
 for(let i=0;i<b.length;i+=8192)text+=String.fromCharCode(...b.subarray(i,i+8192));
 const reply=await api('submit_build',{...d,filename:file.name,artifact:btoa(text)});
 try{[records,sprintData]=await Promise.all([api('records'),api('sprints')]);render(false)}catch{toast('Upload saved. Refresh to update your list.');return}
 toast('Queued for testing');return reply
}
function status32(g){
 return ({queued:'Queued for testing',running:'Tests running',unassessed:'Unassessed'})[g.state]
}
async function retry32(id){
 try{await api('retry_build',{target:id});await openSubmission(id)}catch(e){toast(e.message)}
}
function report32(item,g,p){
 const pending=status32(g);
 if(pending&&user?.runnable_assessments===false)return `<section class="c31"><small>TEST REPORT</small><h2>Runnable testing paused</h2><p>No score has been issued. Existing evidence is retained; the public deployment does not execute submitted code.</p></section>`;
 if(pending)return `<section class="c31"><small>TEST REPORT</small><h2>${pending}</h2><p>${esc(g.filename)} · ${esc(g.issue||'Refresh after the test worker processes this upload. No score until testing finishes.')}</p>${item.is_owner&&g.issue&&!g.issue.includes('limit reached')?btn('Retry tests','retry32('+item.id+')'):''}<button class="secondary" onclick="openSubmission(${item.id})">Refresh results</button></section>`;
 return `<section class="c31"><small>TEST REPORT · ${esc(g.filename)}</small><h2>${g.checks.filter(x=>x.passed).length} of ${g.checks.length} checks passed</h2><p>Elapsed times include environment setup. Only the uploaded build and listed scenarios were tested.</p>${g.checks.map(x=>`<div class="c31row"><span><strong>${esc(x.label)}</strong><br>${esc(x.note)} · ${x.ms} ms</span><b>${x.passed?'Pass':'Fail'} · ${x.points}/${x.max}</b></div>`).join('')}<details><summary>Build fingerprint and test plan</summary><small>${esc(g.digest)}</small>${spec32(p)}</details></section>`
}
