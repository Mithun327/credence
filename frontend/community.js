/* Member journal and portfolio. Only public profile records are shown here. */
let memberId=0,stream='For you',profileTab='Posts',limit=10,communitySeq=0;
const member=id=>id===user.id?{...user,...people.find(p=>p.id===id)}:people.find(p=>p.id===id);
const by=(kind,id)=>all(kind).filter(r=>r.uid===id);
const bio=id=>by('bio',id)[0]?.data||{};
const hasAction=(kind,id)=>own(kind).some(r=>Number(r.data.target)===id);
const imageUrl=key=>'/api/photo/'+encodeURIComponent(key);
const photoKey=(kind,id)=>by(kind,id)[0]?.data.photos?.[0];
function face(id,name){
 const photo=photoKey('portrait',id);
 return photo?`<img class="avatar" loading="lazy" src="${imageUrl(photo)}" alt="${esc(name)}">`:avatar(name)
}
function cover(id){
 const photo=photoKey('banner',id);
 return `<div class="coast"><img style="object-position:50% ${bio(id).crop==='top'?15:bio(id).crop==="bottom"?85:50}%" src="${photo?imageUrl(photo):'harbour.svg'}" alt=""></div>`
}
function memberButton(id,name){
 return `<button class="identity" onclick="visit(${id})">${face(id,name)}<span><strong>${esc(name)} ${badge(id)}</strong><small>${esc(bio(id).headline||member(id)?.role||'Member')}</small></span></button>`
}
function follow(id){
 return id===user.id?'':`<button class="quiet follow" onclick="socialToggle('follow',${id})">${hasAction('follow',id)?'Following':'+ Follow'}</button>`
}
function personCard(p){return `<div class="member-line">${memberButton(p.id,p.name)}${follow(p.id)}</div>`}
function visit(id){
 if(!member(id))return;
 memberId=id;profileTab='Posts';limit=10;page='My Profile';
 window.scrollTo({top:0,behavior:'instant'});render()
}
function discovery27(){
 const profiles=new Map(),states=new Map(mailRows.map(r=>[r.id,r.state]))
 for(const r of all('bio'))if(!profiles.has(r.uid))profiles.set(r.uid,r.data)
 const follows=new Set(own('follow').map(r=>Number(r.data.target)))
 const norm=v=>String(v||'').trim().toLowerCase()
 const skills=b=>String(b.skills||'').split(',').map(norm).filter(x=>x.length>1).slice(0,30)
 const mine=profiles.get(user.id)||{},topics=skills(mine)
 const allowed=id=>!['blocked','unavailable'].includes(states.get(id))
 function affinity(id,post){
  const other=profiles.get(id)||{},hits=[]
  if(id===user.id)return {points:0,reason:'Your update'}
  const body=post?norm([post.body,post.achievement,post.project?.title,post.project?.description].join(' ')):''
  const tokens=new Set(body.match(/[a-z0-9][a-z0-9+#.-]*/g)?.map(x=>x.replace(/[.-]+$/,''))||[])
  const topic=topics.find(x=>x.includes(' ')?body.includes(x):tokens.has(x))
  if(topic)hits.push([6,'Matches your skill · '+topic])
  const common=skills(other).find(x=>topics.includes(x))
  if(common)hits.push([4,'Shared skill · '+common])
  if(states.get(id)==='connected')hits.push([4,'In your network'])
  if(follows.has(id))hits.push([3,'You follow this person'])
  if(norm(mine.company)&&norm(mine.company)===norm(other.company))hits.push([3,'Also at '+mine.company])
  if(norm(mine.location)&&norm(mine.location)===norm(other.location))hits.push([1,'Also in '+mine.location])
  return {points:hits.reduce((n,v)=>n+v[0],0),reason:hits[0]?.[1]||''}
 }
 return {allowed,follows,affinity}
}
function suggestions(){
 const {allowed,follows,affinity}=discovery27()
 const others=people.filter(p=>p.id!==user.id&&allowed(p.id)&&!follows.has(p.id))
  .map(p=>({p,...affinity(p.id)})).sort((a,b)=>b.points-a.points).slice(0,4)
 return `<section class="paper discoveries"><h3>People to follow</h3>${others.map(({p,reason})=>`<div class="match27">${personCard(p)}${reason?`<small>${esc(reason)}</small>`:''}</div>`).join('')||'<p>Find colleagues and collaborators in your network.</p>'}${page==='My Network'?'':'<button class="quiet" onclick="go(\'My Network\')">See directory →</button>'}</section>`
}
function stream27(){
 const {allowed,follows,affinity}=discovery27(),posts=all('post').filter(r=>allowed(r.uid))
 if(stream==='Latest')return posts
 if(stream==='Following')return posts.filter(r=>follows.has(r.uid))
 if(stream==='Achievements')return posts.filter(r=>r.data.achievement)
 if(stream==='Saved')return posts.filter(r=>hasAction('bookmark',r.id))
 const now=Date.now()/1000
 return posts.map(r=>{
  const {points,reason}=affinity(r.uid,r.data)
  const days=Math.max(0,now-r.created)/86400
  return {...r,reason27:reason||'Community post',weight27:points-2*Math.log2(1+days)}
 }).sort((a,b)=>b.weight27-a.weight27||b.id-a.id)
}
function switchStream(t){stream=t;limit=10;render(true)}
function tabs(list,current,call){
 return `<div class="journal-tabs">${list.map(t=>`<button aria-pressed="${current===t}" onclick="${call}('${t}')">${t}</button>`).join('')}</div>`
}
let feedLoading=false,lastFeedSync=0;
async function pullFeed(){
 if(!user||feedLoading||document.hidden||page!=='Home Feed'||typeof fetch!=='function')return;
 if(root.inert||writePending||discussionBusy()){feedDirty=true;return}
 const session=mailSession,seq=communitySeq;feedLoading=true;feedDirty=false;lastFeedSync=Date.now();
 try{
  const incoming=await api('feed');
  if(session!==mailSession)return;
  if(seq!==communitySeq||writePending||root.inert||discussionBusy()){feedDirty=true;return}
  const social=new Set(['post','comment','reaction','portrait','banner','bio']);
  const previous=records.filter(r=>social.has(r.kind));
  if(JSON.stringify(previous)===JSON.stringify(incoming))return;
  records=records.filter(r=>!social.has(r.kind)).concat(incoming).sort((a,b)=>b.id-a.id);
  if(page!=='Home Feed')return;
  const anchor=Array.from(document.querySelectorAll?.('.dispatch[data-post]')||[]).find(el=>el.getBoundingClientRect().bottom>90);
  const top=anchor?.getBoundingClientRect().top,key=anchor?.dataset.post;
  render(false);
  if(key&&window.scrollY>180){
   const next=document.querySelector(`[data-post="${key}"]`);
   if(next)window.scrollBy({top:next.getBoundingClientRect().top-top,behavior:'instant'})
  }
 }catch{lastFeedSync=Date.now()-20000}
 finally{if(session===mailSession)feedLoading=false}
}
const threadReads=new Map();
async function syncDiscussion(id){
 if(!Number.isSafeInteger(id)||!user)return;
 if(page!=='Home Feed'||discussionBusy()||document.hidden||root.inert||writePending||feedLoading){feedDirty=true;return}
 if(!$('social-'+id)){feedDirty=true;return}
 const session=mailSession,seq=communitySeq,key={};
 threadReads.set(id,key);
 try{
  const rows=await api('discussion/'+id);
  if(session!==mailSession||threadReads.get(id)!==key)return;
  if(seq!==communitySeq||discussionBusy()||page!=='Home Feed'||feedLoading||writePending){feedDirty=true;return}
  const inThread=r=>['comment','reaction'].includes(r.kind)&&r.data.target===id;
  if(JSON.stringify(rows)===JSON.stringify(records.filter(inThread)))return;
  records=records.filter(r=>!inThread(r)).concat(rows).sort((a,b)=>b.id-a.id);
  drawDiscussion(id)
 }catch{feedDirty=true}finally{if(threadReads.get(id)===key)threadReads.delete(id)}
}
function opener(){
 return `<section class="paper post-studio"><div class="start-post">${face(user.id,user.name)}<button onclick="compose()">What are you working on?</button></div>
 <div class="studio-actions"><button onclick="compose('post',true)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m4 19 5-5 3 3 5-6 4 5"/></svg> Photo</button>
 <button onclick="compose('post',false,true)">${icons[7]} Celebrate</button><button onclick="compose()">${icons[15]} Write post</button></div></section>`
}
function feed(){
 const p=member(user.id),b=bio(p.id);
 const posts=stream27();
 return `<div class="journal"><div class="column">${overviewMeeting()}${opener()}${tabs(['For you','Latest','Following','Achievements','Saved'],stream,'switchStream')}${stream==='For you'?explore27():''}${postList(posts)}</div>
 <div class="column side-notes"><section class="paper mini-profile">${cover(p.id)}<button onclick="visit(${p.id})">${face(p.id,p.name)}<strong>${esc(p.name)}</strong></button><p>${esc(b.headline||p.role)}</p><div class="byline">${p.followers||0} followers · ${own('follow').length} following</div><button class="quiet" onclick="visit(${p.id})">View profile →</button></section>
 ${marketPanel(p)}${suggestions()}</div></div>`
}
function postList(posts){
 if(!posts.length&&page==='Home Feed'&&stream==='Achievements')return `<section class="paper blank-page"><h3>No achievements shared yet</h3><p>Share a project launch, graduation or new role.</p><button onclick="compose('post',false,true)">Celebrate an achievement →</button></section>`;
 if(!posts.length)return `<section class="paper blank-page"><h3>${page==='My Profile'?'No posts yet':stream==='Saved'?'No saved posts':stream==='Following'?'Your following feed is empty':'No posts yet'}</h3><p>${page==='My Profile'?'Published updates will appear here.':stream==='Saved'?'Use Save on a post to return to it here.':stream==='Following'?'Follow someone to see their updates here.':'Share a photo of your work or a short project update.'}</p></section>`;
 return posts.slice(0,limit).map(postCard).join('')+(posts.length>limit?btn('Show more','limit+=10;render(false)'):'')
}
function gallery(r){
 const photos=r.data.photos||[];
 return photos.length?`<div class="album count-${photos.length}">${photos.map((k,i)=>`<button onclick="lightbox(${r.id},${i})"><img loading="lazy" src="${imageUrl(k)}" alt="Photo ${i+1} by ${esc(r.name)}"></button>`).join('')}</div>`:''
}
function lightbox(id,i){
 const r=records.find(x=>x.id===id),keys=r.data.photos;
 $('modal').innerHTML=`<div class="panel wide-dialog viewer"><header><strong>${esc(r.name)} · ${i+1} / ${keys.length}</strong><button class="secondary" onclick="closeModal()">Close</button></header><img src="${imageUrl(keys[i])}" alt="Photo ${i+1}">${keys.length>1?`<div class="actions">${btn('← Previous',`lightbox(${id},${(i+keys.length-1)%keys.length})`)}${btn('Next →',`lightbox(${id},${(i+1)%keys.length})`)}</div>`:''}<p>${esc(r.data.body)}</p></div>`;showModal()
}
function postCard(r){
 return `<article class="paper dispatch" data-post="${r.id}">${r.reason27?`<small class="reason27">${esc(r.reason27)}</small>`:""}<header>${memberButton(r.uid,r.name)}${r.uid===user.id?`<button class="quiet" onclick="removePublic(${r.id})">Delete</button>`:follow(r.uid)}</header>
 <time>${esc(asDate(r.created).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}))}</time>
 ${r.data.achievement?`<div class="success-title"><small>${icons[7]} Achievement</small><h3>${esc(r.data.achievement)}</h3></div>`:''}
 ${r.data.body?`<p>${esc(r.data.body)}</p>`:''}${gallery(r)}
 ${r.data.project?`<section class="feature-project"><small>Portfolio project</small><h3>${esc(r.data.project.title)}</h3><p>${esc(r.data.project.description)}</p>${safeLink(r.data.project.url,'Explore project')}</section>`:''}
 <div id="social-${r.id}" class="discussion">${discussion(r.id)}</div></article>`
}
function changeProfileTab(t){profileTab=t;limit=10;render(true)}
function profilePage(){
 const p=member(memberId||user.id)||member(user.id),id=p.id,me=id===user.id,b=bio(id),posts=by('post',id);
 const details=[['About',b.about],['Experience',b.experience],['Education',b.education]].filter(x=>x[1]);
 return `<div class="journal"><div class="column">
 <section class="paper dossier">${cover(id)}${me?'<button class="edit-cover" onclick="compose(\'banner\')">Edit cover</button>':''}
 <div class="bio-pad"><div class="bio-toolbar"><button class="headshot" aria-label="Profile photo" onclick="${me?"compose('portrait')":photoKey('portrait',id)?`lightbox(${by('portrait',id)[0].id},0)`:'void 0'}" ${!me&&!photoKey('portrait',id)?'disabled':''}>${face(id,p.name)}</button>${me?`<div class="actions"><button class="quiet" onclick="compose('portrait')">Edit photo</button>${btn('Edit profile','editBio()')}</div>`:`<div class="actions">${follow(id)}${connectButton(id)}</div>`}</div>
 <h2>${esc(p.name)} ${badge(id)}</h2>${firm(id)?hit(firm(id).name,'Company',`companyPage(${id})`):''}${safety(id)}<p class="headline">${esc(b.headline||p.role)}</p><div class="byline">${[b.company,b.location].filter(Boolean).map(esc).join(' · ')}</div>
 <div class="bio-meta">${p.followers||0} followers · ${posts.length} posts ${safeLink(b.website,'Website')}</div>
 ${profileProof(id,me,b)}${details.map(([k,v])=>`<div class="detail-section"><h3>${k}</h3><p>${esc(v)}</p></div>`).join('')}
 ${b.skills?`<div class="detail-section"><h3>Skills</h3><div class="skill-list">${String(b.skills).split(',').filter(Boolean).map(x=>`<span>${esc(x.trim())}</span>`).join('')}</div></div>`:''}
 </div></section>${me?opener():''}
 ${tabs(['Posts','Photos','Projects'],profileTab,'changeProfileTab')}
 ${profileTab==='Photos'?`<div class="photo-wall">${posts.filter(r=>r.data.photos?.length).map(gallery).join('')||'<p>No photos posted yet.</p>'}</div>`:profileTab==='Projects'?`<section class="paper portfolio">${me&&p.role==='builder'?btn('Add project','newPortfolio()'):''}${by('public',id).map(r=>`<h3>${esc(r.data.title)}</h3><p>${esc(r.data.description)}</p>${safeLink(r.data.url,'Open project')}`).join('')||'<p>No public projects yet.</p>'}</section>`:postList(posts)}
 </div><div class="column side-notes">${marketPanel(p)}${suggestions()}</div></div>`
}
function profileProof(id,me,b){
 const featured=by('public',id).find(x=>String(x.id)===b.featured);
 return (featured?`<section class="feature-project"><small>Featured project</small><h3>${esc(featured.data.title)}</h3><p>${esc(featured.data.description)}</p>${safeLink(featured.data.url,'View project')}</section>`:'')+
 (b.show_strengths==='yes'?`<div class="proof-skills" id="proof-${id}"></div>`:'')
}
async function loadProof(){
 const id=memberId||user.id,el=$('proof-'+id);
 if(!el||bio(id).show_strengths!=='yes'||typeof fetch!=='function')return;
 try{
  const names=await api('strengths/'+id);
  if(el!==$('proof-'+id))return;
  el.innerHTML=names.length?`<h3>Verified skills</h3><small>Rated 80 or higher out of 100 on approved work</small><div class="skill-list">${names.map(n=>`<span>✓ ${esc(n)}</span>`).join('')}</div>`:id===user.id?'<small>Verified skills appear here after an eligible assessment scores 80 or higher in a category.</small>':''
 }catch{el.textContent='Could not load verified skills.'}
}
function editBio(){
 const b=bio(user.id);
 form('Edit profile',[['headline','Professional headline'],['company','Current company or college'],['location','City or region'],['website','Portfolio URL','url'],['about','About','textarea'],['experience','Experience','textarea'],['education','Education','textarea'],['skills','Skills, separated by commas']].map(([k,label,type])=>[k,label,type,{optional:true,value:b[k]||''}]).concat([
 ['crop','Cover position','select',[['center','Center'],['top','Top'],['bottom','Bottom']]],
 ...(user.role==='builder'?[
 ['featured','Featured project','select',[['none','No featured project'],...by('public',user.id).map(r=>[String(r.id),r.data.title])]],
 ['show_strengths','Show verified skills to members','select',[['no','No'],['yes','Yes']]]]:[])
 ]),d=>save('bio',{...d,featured:d.featured==='none'?'':d.featured||''}),{label:'Save profile',intro:'Visible to all signed-in members.'});prefill({crop:b.crop||'center',featured:b.featured||'none',show_strengths:b.show_strengths||'no'})
}
function marketPanel(p){
 if(p.role!=='builder')return '';
 return `<section class="paper market"><h3>Market position</h3><div id="standing" data-member="${p.id}">${rankLoaded?standing(p.id,rankings):'<p>Checking Credence rankings…</p>'}</div><button class="quiet" onclick="go('Leaderboard')">Full leaderboard →</button></section>`
}
function standing(id,list){
 const row=list.find(r=>r.id===id);
 if(!row)return '<strong>Unranked</strong><p>Ranking starts after an authorised review earns a positive score.</p>';
 const membership=bio(id),normal=x=>String(x||'').trim().toLowerCase();
 const peers=['location','company'].map(key=>{
  const value=normal(membership[key]);if(!value)return '';
  const ids=new Set(matching262(key,value));
  const group=list.filter(r=>ids.has(r.id));
  if(group.length<2)return '';
  const rank=1+group.filter(r=>r.score>row.score).length;
  return `<div class="comparison">${esc(membership[key])} · #${rank} of ${group.length}<p>Based on self-reported ${key==='location'?'location':'company or college'}.</p></div>`
 }).join('');
 const higher=list.filter(r=>r.score>row.score).length,below=list.filter(r=>r.score<row.score).length;
 return `<strong>#${higher+1} <small>of ${list.length}</small></strong><div>${row.score} / 1,000 points</div><p>${list.length>1?`Ahead of ${below} of ${list.length-1} other scored builders. `:''}Credence members only. Equal scores share rank.</p>${peers}`
}
async function marketRead(){
 const el=$('standing');if(!el?.dataset.member||rankLoaded||!user)return;
 const uid=user.id;
 try{
  const list=await api('leaderboard');if(user?.id!==uid)return;
  rankings=list;rankLoaded=true;
  const current=$('standing');if(current)current.innerHTML=standing(Number(current.dataset.member),list)
 }catch{el.innerHTML='<button onclick="marketRead()">Retry ranking</button>'}
}
async function refreshCommunity(button){
 const uid=user.id,seq=++communitySeq;button.disabled=true;
 try{
  const data=await api('workspace');if(user?.id!==uid||seq!==communitySeq)return;
  mailRows=data.inbox||[];records=data.records;people=data.people;scoreData=data.score;sprintData=data.sprints;rankLoaded=false;shellKey='';render(false);toast('Updated')
 }catch(e){toast(e.message)}finally{button.disabled=false}
}
function compose(kind='post',choose=false,celebrate=false){
 const post=kind==='post',previous=post?null:by(kind,user.id)[0];
 $('modal').innerHTML=`<div class="panel photo-editor"><header><h2>${celebrate?'Celebrate an achievement':post?'Create post':kind==='banner'?'Cover photo':'Profile photo'}</h2><button class="quiet" onclick="closeModal()">Close</button></header>
 <p>Visible to all signed-in members. ${post?'Add up to four photos.':kind==='banner'?'Wide photos work best.':'A square photo works best.'}</p>
 <form id="publish-photo">
 ${celebrate?'<label>What are you celebrating?<input name="achievement" required maxlength="140" placeholder="I landed my first internship"></label>':''}
 ${post?`<textarea name="caption" aria-label="Post text" maxlength="5000" placeholder="${celebrate?'Tell people how you got there or thank someone who helped…':'What would you like to share?'}"></textarea>`:''}
 ${post&&own('public').length?`<label>Attach a portfolio project<select name="project"><option value="">None</option>${own('public').map(r=>`<option value="${r.id}">${esc(r.data.title)}</option>`).join('')}</select></label>`:''}
 <label>Photos · JPG, PNG or WebP<input type="file" id="filepick" accept="image/jpeg,image/png,image/webp" ${post?'multiple':'required'}></label>
 <div id="previews"></div><button type="submit">${post?'Publish post':'Save photo'}</button></form>
 ${previous?`<button class="quiet" onclick="removePublic(${previous.id})">Remove photo</button>`:''}</div>`;
 showModal();const picker=$('filepick'),formEl=$('publish-photo'),version=modalVersion;
 picker.onchange=()=>{
  if(picker.files.length>4){picker.value='';toast('Choose up to four photos.')}
  $('previews').replaceChildren();
  for(const f of picker.files){
   const img=new Image(),src=URL.createObjectURL(f);img.onload=img.onerror=()=>URL.revokeObjectURL(src);img.src=src;$('previews').append(img)
  }
 };
 if(choose)picker.click();
 formEl.onsubmit=async e=>{
  e.preventDefault();const button=formEl.querySelector('button');button.disabled=true;button.textContent='Saving…';
  try{
   const images=[];for(const f of picker.files)images.push(await compressPhoto(f));
   if(modalVersion!==version)return;
   const achievement=formEl.elements.achievement?.value.trim()||'';
   if(celebrate&&!achievement)throw Error('Enter your achievement.');
   await publishCommunity({kind,achievement,project:formEl.elements.project?.value||'',body:formEl.elements.caption?.value||'',images},version)
  }catch(e){toast(e.message)}finally{button.disabled=false;button.textContent=post?'Publish post':'Save photo'}
 }
}
async function compressPhoto(file){
 if(file.size>15000000||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose JPG, PNG or WebP under 15 MB.');
 const bitmap=await createImageBitmap(file);
 const canvas=document.createElement('canvas'),ratio=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
 canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
 const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 return canvas.toDataURL('image/jpeg',.86).split(',')[1]
}
async function publishCommunity(data,version){
 const uid=user.id;communitySeq++;
 await api('community',data);if(user?.id!==uid)return;
 if(version===modalVersion&&document.body.classList.contains('dialog-open'))closeModal();
 if(data.kind==='post'){profileTab='Posts';stream='Latest'}
 shellKey='';
 try{const list=await api('records');if(user?.id!==uid)return;records=list;render(false);toast(data.kind==='remove'?'Removed':'Published')}
 catch{toast('Saved. Refresh to see the update.')}
}
function removePublic(target){
 if(confirm('Permanently remove this item and its associated photos and comments?'))publishCommunity({kind:'remove',target},modalVersion).catch(e=>toast(e.message))
}

// Reactions update only the pressed button and its count.
const likeJobs=new Map(),discussions=new Map();
function clearDiscussion(){likeJobs.clear();discussions.clear()}
function discussionBusy(){return likeJobs.size||document.activeElement?.closest?.('.discussion')||[...discussions.values()].some(s=>s.busy)}
function discussionState(id){
 if(!discussions.has(id))discussions.set(id,{open:false,reply:0,drafts:{},folded:new Set(),newest:true,limit:5,busy:false});
 return discussions.get(id)
}
function likesFor(id,comment=0){
 const rows=all('reaction').filter(x=>x.data.target===id&&(x.data.comment||0)===comment);
 const ownRow=rows.find(x=>x.uid===user.id),mine=!!ownRow,job=likeJobs.get(id+'-'+comment),active=job?.wanted??mine;
 const choice=job?.choice||ownRow?.data.reaction||'Like';
 return {choice,active,count:rows.length+Number(active)-Number(mine)}
}
function paintLike(id,comment){
 const key=id+'-'+comment,b=$('heart-'+key),n=$('count-'+key),s=likesFor(id,comment);
 if(b){b.setAttribute('aria-pressed',String(s.active));const label=b.querySelector('span');if(label)label.textContent=reactionLabel(s)}
 if(n)n.textContent=s.count||'';
}
const choices=['Like','Celebrate','Insightful','Support'];
function reactionLabel(s){return !s.active?'Like':choices.slice(1).includes(s.choice)?s.choice:'Liked'}
function chooseReaction(id,choice){
 const menu=$('react-'+id);if(menu)menu.open=false;
 return flipLike(id,0,choice)
}
function reactionMenu(id){
 const totals=Object.fromEntries(choices.map(v=>[v,0]));
 for(const r of all('reaction'))if(r.data.target===id&&!r.data.comment)totals[choices.includes(r.data.reaction)?r.data.reaction:'Like']++;
 return `<details id="react-${id}" class="reactions"><summary aria-label="Choose reaction" title="Choose reaction">⌄</summary><div>${choices.map((v,i)=>`<button onclick="chooseReaction(${id},'${v}')"><i>${['♥','👏','💡','🫶'][i]}</i>${v}<small>${totals[v]||''}</small></button>`).join('')}</div></details>`
}
function flipLike(id,comment=0,choice=''){
 const key=id+'-'+comment,job=likeJobs.get(key);
 if(job){job.wanted=choice?true:!job.wanted;job.choice=choice||'Like';paintLike(id,comment);return job.promise}
 const target={choice:choice||'Like',wanted:choice?true:!likesFor(id,comment).active};
 likeJobs.set(key,target);paintLike(id,comment);
 target.promise=commitLike(id,comment,key,target);return target.promise
}
async function commitLike(id,comment,key,job){
 try{
  for(;;){
   const liked=job.wanted,reaction=job.choice;
   const {record}=await api('social',{action:'like',target:id,comment,liked,reaction});
   if(likeJobs.get(key)!==job)return;
   communitySeq++;
   records=records.filter(r=>!(r.kind==='reaction'&&r.uid===user.id&&r.data.target===id&&(r.data.comment||0)===comment));
   if(record)records.unshift(record);
   if(liked===job.wanted&&reaction===job.choice)break;
  }
 }catch(err){if(likeJobs.get(key)===job){toast('Could not save your like. '+err.message);feedDirty=true}}
 finally{if(likeJobs.get(key)===job){likeJobs.delete(key);paintLike(id,comment);if(!comment&&$('react-'+id))$('react-'+id).outerHTML=reactionMenu(id)}}
}
function likeControl(id,ref=0){
 const {active,count,choice}=likesFor(id,ref),key=id+'-'+ref;
 return `<button id="heart-${key}" class="heart-control" onclick="flipLike(${id},${ref})" aria-pressed="${active}">${ref?'':`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21 3.8 13C-2 6.9 6 0 12 6.5 18 0 26 6.9 20.2 13Z"/></svg>`}<span>${esc(reactionLabel({active,choice}))}</span><b id="count-${key}">${count||''}</b></button>`
}
function changeDiscussion(id,op,ref=0){
 const state=discussionState(id);
 if(op==='open')state.open=!state.open;
 if(op==='reply')state.reply=ref;
 if(op==='sort')state.newest=!state.newest;
 if(op==='fold'){if(state.folded.has(ref))state.folded.delete(ref);else state.folded.add(ref)}
 if(op==='more')state.limit+=10;
 drawDiscussion(id);
 if((op==='open'&&state.open)||op==='reply')$('draft-'+id+'-'+state.reply)?.focus()
}
function drawDiscussion(id){const el=$('social-'+id);if(el)el.innerHTML=discussion(id)}
function commentBox(id,ref){
 const state=discussionState(id);
 return `<form class="inline-compose" onsubmit="return submitNote(event,${id},${ref})">${face(user.id,user.name)}
 <div><textarea id="draft-${id}-${ref}" maxlength="5000" rows="1" required aria-label="${ref?'Write reply':'Write comment'}" placeholder="${ref?'Write a reply…':'Add a comment…'}" oninput="discussionState(${id}).drafts[${ref}]=this.value;this.style.height='auto';this.style.height=Math.min(156,this.scrollHeight)+'px'" onkeydown="if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)){event.preventDefault();this.form.requestSubmit()}">${esc(state.drafts[ref]||'')}</textarea>
 <div>${ref?`<button type="button" onclick="changeDiscussion(${id},'reply',0)">Cancel</button>`:''}<button type="submit" ${state.busy?'disabled':''}>${ref?'Reply':'Post'}</button></div></div></form>`
}
async function submitNote(event,id,ref){
 event.preventDefault();
 const state=discussionState(id),field=$('draft-'+id+'-'+ref),body=field.value.trim();
 if(!body||state.busy)return;
 state.busy=true;const button=event.target.querySelector('[type=submit]');button.disabled=true;button.textContent='Posting…';field.readOnly=true;
 try{
  const {record}=await api('social',{action:'comment',target:id,comment:ref,body});
  if(discussions.get(id)!==state)return;
  communitySeq++;records.unshift(record);delete state.drafts[ref];state.reply=0;if(!ref)state.newest=true;
  else state.folded.delete(record.data.parent);
 }catch(err){if(discussions.get(id)===state)toast(err.message)}
 finally{state.busy=false;if(discussions.get(id)===state)drawDiscussion(id)}
}
function noteRow(post,x,list){
 const state=discussionState(post.id),parent=list.find(y=>y.id===x.data.reply_to);
 return `<div class="note-row ${x.data.parent?'subnote':''}">
 <button class="note-face" aria-label="View ${esc(x.name)}" onclick="visit(${x.uid})">${face(x.uid,x.name)}</button>
 <div><div class="note-copy"><div><button onclick="visit(${x.uid})">${esc(x.name)}</button>${post.uid===x.uid?'<small>Author</small>':''}<time>${esc(mailDate(x.created))}</time></div>
 <small>${esc(bio(x.uid).headline||member(x.uid)?.role||'Member')}</small>
 <p>${parent&&parent.id!==x.data.parent?`<strong>@${esc(parent.name)}</strong> `:''}${esc(x.data.body)}</p></div>
 <div class="note-actions">${likeControl(post.id,x.id)}<button onclick="changeDiscussion(${post.id},'reply',${x.id})">Reply</button></div>
 ${state.reply===x.id?commentBox(post.id,x.id):''}</div></div>`
}
function replyBranch(post,x,list,state){
 const replies=list.filter(y=>y.data.parent===x.id&&y.id!==x.id);
 if(!replies.length)return '';
 const folded=state.folded.has(x.id);
 return `<div class="branch"><button class="fold" aria-expanded="${!folded}" onclick="changeDiscussion(${post.id},'fold',${x.id})">${folded?'Show':'Hide'} ${replies.length} ${replies.length===1?'reply':'replies'}</button>${folded?'':replies.map(y=>noteRow(post,y,list)).join('')}</div>`
}
function discussion(id){
 const state=discussionState(id),post=records.find(r=>r.kind==='post'&&r.id===id);if(!post)return '';
 const list=all('comment').filter(x=>x.data.target===id).sort((a,b)=>a.id-b.id);
 const roots=list.filter(x=>!x.data.parent||!list.some(y=>y.id===x.data.parent&&!y.data.parent));
 if(state.newest)roots.reverse();
 const saved=hasAction('bookmark',id);
 return `<div class="story-controls"><div class="react-pair">${likeControl(id)}${reactionMenu(id)}</div><button aria-expanded="${state.open}" onclick="changeDiscussion(${id},'open')">${icons[10]} Comment ${list.length||''}</button>
 <button aria-pressed="${saved}" onclick="socialToggle('bookmark',${id})">${icons[9]} ${saved?'Saved':'Save'}</button></div>
 ${state.open?`<section class="conversation">${commentBox(id,0)}
 ${roots.length>1?`<button class="note-sort" onclick="changeDiscussion(${id},'sort')">${state.newest?'Newest first ↓':'Oldest first ↑'}</button>`:''}
 ${roots.slice(0,state.limit).map(x=>`<div class="note-group">${noteRow(post,x,list)}${replyBranch(post,x,list,state)}</div>`).join('')}
 ${roots.length>state.limit?`<button class="note-sort" onclick="changeDiscussion(${id},'more')">Show more comments</button>`:''}</section>`:''}`
}


// Full-bleed artwork. One projection for the metal mark and the surrounding light trails.
const studioArt=(()=>{
 const tau=2*Math.PI,{sin,cos}=Math;
 function bevel(points){
  const directions=points.map(([x,y],i)=>{
   const [a,b]=points[(i+1)%points.length],len=Math.hypot(a-x,b-y);
   return [(a-x)/len,(b-y)/len]
  });
  return [[0,-18],[0,12],[.6,15],[2,17],[4,18],[5,18.2]].map(([inset,z])=>{
   const ring=[];
   points.forEach(([x,y],i)=>{
    const [a,b]=directions[(i+points.length-1)%points.length],[c,d]=directions[i];
    const f=inset/(1+a*c+b*d);
    const u=x-(b+d)*f,v=y+(a+c)*f;
    const radius=(a*d-b*c>0?7-inset:4+inset);
    for(let j=0;j<=5;j++){
     const t=j/5;
     ring.push([u+radius*(c*t*t-a*(1-t)**2),v+radius*(d*t*t-b*(1-t)**2),z])
    }
   });
   return ring
  })
 }
 const left=[[-212,0],[-99,-105],[-66,-68],[-141,0],[-66,68],[-99,105]];
 const model=[bevel(left),bevel(left.map(([x,y])=>[-x,-y])),bevel([[19,-151],[76,-151],[-19,151],[-76,151]])];
 const silver=['#a3beef','#fafcff','#92add9','#edf8ff','#6d82aa','#fcffff','#c0d4ff','#578aff'];
 const ruby=['#761630','#ec5274','#ffb3c6','#dc315a','#7f1035','#fd5377','#faa2bd','#b32250'];
 const edge=['#0a1647','#254dce','#7698ff','#e2efff','#4056ac','#0b1b59','#2e65ff'];
 const wine=['#490322','#b11a48','#ff7893','#ffe0e7','#da2e60','#60092e','#cb2555'];
 function gradient(c,a,b,palette){
  const g=c.createLinearGradient(...a,...b);palette.forEach((color,i)=>g.addColorStop(i/(palette.length-1),color));return g
 }
 function paint(c,w,h,time,px=0,py=0,light=false,intro=1,travel=0){
  c.clearRect(0,0,w,h);
  const mobile=w<=800,unit=mobile?Math.min(w*.78,385,h*.46):Math.min(w*.365,610,h*.68),
   cx=mobile?w*.5:w*.5+Math.min(w*.243,350),cy=mobile?h-unit*.45-40:h*.526;
  const sc=unit/440;
  function bloom(x,y,r,rgb,opacity){
   const g=c.createRadialGradient(x,y,0,x,y,r);
   g.addColorStop(0,'rgba('+rgb+','+opacity+')');g.addColorStop(1,'rgba('+rgb+',0)');
   c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
  }
  c.save();
  bloom(cx,cy,unit*1.18,light?'123,169,255':'17,52,143',light?.27:.42);
  bloom(cx+unit*.36,cy-unit*.24,unit*.58,light?'244,176,194':'129,25,68',.18);
  bloom(cx-unit*.23,cy+unit*.17,unit*.54,'25,82,255',light?.19:.33);
  // Two families of cubic splines share an undulating focal point.
  const flow=sin(time*.44),sway=cos(time*.32);
  for(let group=0;group<2;group++){
   const grad=c.createLinearGradient(0,0,w,0);
   const pal=group?['#a62858','#92244c','#ec5777','#ffc3ce','#91385f']:['#2957ff','#1436a1','#386dff','#b9e8ff','#2357ff'];
   [0,.3,.55,.78,1].forEach((p,i)=>grad.addColorStop(p,pal[i]));
   c.strokeStyle=grad;
   const n=group?28:52;
   for(let i=0;i<n;i++){
    const f=i/(n-1),k=(1-cos(f*Math.PI))*.5,t=time*.39+group*2.1+f*1.4;
    const start=mobile?cy+unit*(.15+group*.2):h*(group?.84:.74);
    const endY=cy+unit*(group?.43:-.34);
    const joinY=cy+unit*((group?-.06:.12)+.08*sin(t)+.24*(k-.5)+.023*py);
    const bend=cx-unit*(.25-.08*sway);
    c.beginPath();
    c.moveTo(-.08*w,start+unit*(.36*k+.085*sin(t)));
    c.bezierCurveTo(w*.15,start+unit*(-.11+.16*k+.09*sway),
       bend-unit*.47,cy+unit*(.87-.48*k+.08*sin(t)),bend,joinY);
    c.bezierCurveTo(bend+unit*.44,joinY-unit*(.62-.34*k+.1*sin(t)),
       cx+unit*(.27+.14*flow),endY+unit*(.95*k-.41+.12*cos(t)+px*.04),
       w*1.15,endY+unit*(.46*k-.28+.17*flow));
    c.globalAlpha=(group?.34:.51)*(.62+.38*cos(t+i*.25))*(light?.73:1);
    c.lineWidth=(i%9===0?1.45:.78);c.stroke()
   }
  }
  c.globalAlpha=1;
  // Sparse moving highlights, kept out of the copy column.
  for(let i=0;i<55;i++){
   const angle=i*2.39996+time*.013,r=unit*(.34+.55*((i*73)%101)/101);
   const x=cx+r*cos(angle),y=cy+r*sin(angle)*.8;
   if(!mobile&&x<w*.46)continue;
   c.fillStyle=light?'#2057ce':i%7?'#b2ccff':'#ff739a';
   c.globalAlpha=.38+.28*sin(i*16+time*.74);
   c.beginPath();c.arc(x,y,i%7===0?1.48:.84,0,tau);c.fill()
  }
  c.restore();
  // Camera projection and individually lit side walls, rounded bevels and faces.
  c.save();c.translate(cx,cy+sc*7*sin(time*.72)+travel*h*.24);c.scale(sc,sc);
  c.globalAlpha=intro;
  const yaw=travel*.88-.29+.13*sin(time*.53)+px*.19,pitch=.23+.09*cos(time*.47)-py*.13;
  const roll=travel*.86-.14+.045*sin(time*.45)+.035*px;
  function project([u,v,z]){
   const x=cos(yaw)*u+sin(yaw)*z,depth=cos(yaw)*z-sin(yaw)*u;
   const y=cos(pitch)*v-sin(pitch)*depth;
   const q=910/(910-depth*cos(pitch)-sin(pitch)*v);
   return [(x*cos(roll)-y*sin(roll))*q,(x*sin(roll)+y*cos(roll))*q]
  }
  function path(pts,fill,stroke=fill,width=.65){
   c.beginPath();c.moveTo(...pts[0]);for(let j=1;j<pts.length;j++)c.lineTo(...pts[j]);c.closePath();
   c.fillStyle=fill;c.fill();c.strokeStyle=stroke;c.lineWidth=width;c.stroke()
  }
  c.lineJoin='round';
  model.forEach((rings,index)=>{
   const red=index===2,dir=index===0?-1:1;
   const gap=red?0:dir*(travel*118+9+7*sin(time*.64)+62*(1-intro));
   const projected=rings.map(r=>r.map(([x,y,z])=>project([x+gap,y+(red?110*travel-85*(1-intro):0),z+(red?9:0)])));
   const offset=26*sin(time*.7)+px*29;
   const wall=gradient(c,[0,-154],[22,168],red?wine:edge);
   path(projected[0],wall);
   for(let k=1;k<projected.length;k++){
    const back=projected[k-1],front=projected[k];
    for(let i=0;i<front.length;i++){
     const j=(i+1)%front.length,a=front[i],b=front[j];
     const normal=Math.atan2(b[1]-a[1],b[0]-a[0]);
     const coeff=.5+.5*cos(normal-.38+k*.84+time*.25);
     const palette=red?wine:edge;
     const material=k===1?wall:palette[Math.round(coeff*5)];
     path([a,b,back[j],back[i]],material)
    }
   }
   const shine=gradient(c,[-55+offset,-145+offset],[69+offset,132+offset],red?ruby:silver);
   path(projected.at(-1),shine,red?'#ffd5dd':'#e9f6ff',.95)
  });
  c.restore()
 }
 let stop;
 function mount(){
  if(stop)stop();
  const canvas=document.querySelector('.kinetic canvas');
  if(!canvas?.getContext)return;
  const c=canvas.getContext('2d');if(!c)return;
  const parent=canvas.parentElement,reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
  const unmountStory=stage262(parent,reduce);
  let w,h,px=0,py=0,mx=0,my=0,frame,prev=0,t=0,visible=true;
  function draw(now){
   frame=null;
   if(!canvas.isConnected){stop();return}
   const still=reduce.matches||document.body.classList.contains('reduce-motion');
   if(!visible||document.hidden)return;
   const delta=Math.min(.06,(now-prev)/1000);prev=now;
   if(!still)t+=delta;
   const ease=1-Math.exp(-delta*5);
   px+=(mx-px)*ease;py+=(my-py)*ease;
   paint(c,w,h,still?1.2:t,still?0:px,still?0:py,document.body.classList.contains('light'),still?1:1-Math.pow(1-Math.min(1,t/.94),4),still?0:Number(parent.style.getPropertyValue("--travel")));
   if(!still)run()
  }
  function run(){if(frame==null)frame=requestAnimationFrame(draw)}
  function resize(){
   w=parent.clientWidth;h=parent.clientHeight;
   const scale=Math.min(window.devicePixelRatio||1,1.65,Math.sqrt(3300000/(w*h||1)));
   canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);c.setTransform(scale,0,0,scale,0,0);run()
  }
  function track(e){if(e.pointerType==='mouse'){mx=e.clientX/window.innerWidth*2-1;my=e.clientY/window.innerHeight*2-1}}
  function center(){mx=0;my=0}
  function check(){if(!canvas.isConnected)stop();else run()}
  const size=new ResizeObserver(resize),view=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;run()});
  const changes=new MutationObserver(check);
  changes.observe(document.body,{attributes:true,attributeFilter:['class']});
  changes.observe(root,{childList:true});
  size.observe(parent);view.observe(parent);resize();
  parent.addEventListener('pointermove',track);parent.addEventListener('pointerleave',center);
  document.addEventListener('visibilitychange',run);reduce.addEventListener('change',run);
  stop=()=>{unmountStory();cancelAnimationFrame(frame);size.disconnect();view.disconnect();changes.disconnect();
   parent.removeEventListener('pointermove',track);parent.removeEventListener('pointerleave',center);
   document.removeEventListener('visibilitychange',run);reduce.removeEventListener('change',run)}
 }
 return {paint,mount}
})();

// A single projection follows the three chapters. No scroll interception.
function stage262(parent,reduce){
 const page=parent.closest('.landing'),method=page.querySelector('.method'),intro=method.querySelector('.method-intro')
 const steps=[...method.querySelectorAll('article')],cards=[...page.querySelectorAll('.audiences article')]
 const canvas=document.createElement('canvas'),c=canvas.getContext('2d')
 canvas.setAttribute('aria-hidden','true');intro.append(canvas)
 const clamp=x=>Math.max(0,Math.min(1,x)),tau=2*Math.PI,{sin,cos}=Math
 const paint=makeProjection27(canvas,c)
 let frame=0,last=-1,theme,stopped=false
 function sync(){
  frame=0;if(stopped||!page.isConnected)return
  const still=reduce.matches||document.body.classList.contains('reduce-motion')
  page.classList.toggle('journey',!still)
  const vh=innerHeight,box=method.getBoundingClientRect(),hero=parent.getBoundingClientRect()
  const light=document.body.classList.contains('light')
  const travel=still?0:clamp(-hero.top/hero.height)
  parent.style.setProperty('--travel',travel)
  const active=box.bottom>=0&&box.top<=vh
  if(active){
   const mobile=innerWidth<=800, compact=mobile&&vh<620; const p=still?1:compact?clamp((vh*.8-box.top)/(vh*.82)):mobile?clamp((vh*.3-box.top)/(box.height-vh*.55)):clamp((vh*.5-box.top)/box.height*1.5-.25)
   const scale=Math.min(devicePixelRatio||1,2),w=Math.round(canvas.clientWidth*scale),h=Math.round(canvas.clientHeight*scale)
   if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h;last=-1}
   if(p!==last||theme!==light){paint(p,light);last=p;theme=light}
   steps.forEach((node,i)=>node.style.setProperty('--lit',still?1:clamp(1-Math.abs(p*2-i))))
  }
  cards.forEach((card,i)=>card.style.setProperty('--in',still?1:clamp((vh-card.getBoundingClientRect().top+32-i*12)/Math.min(230,vh*.36))))
 }
 function queue(){if(!frame&&!stopped)frame=requestAnimationFrame(sync)}
 const observer=new MutationObserver(queue);observer.observe(document.body,{attributes:true,attributeFilter:['class']})
 window.addEventListener('scroll',queue,{passive:true});window.addEventListener('resize',queue);reduce.addEventListener('change',queue)
 sync()
 return ()=>{stopped=true;cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('scroll',queue);window.removeEventListener('resize',queue);reduce.removeEventListener('change',queue)}
}

function makeProjection27(canvas,c){
 const tau=2*Math.PI,{sin,cos}=Math,clamp=x=>Math.max(0,Math.min(1,x))
 const points=Array.from({length:1152},(_,i)=>{
  const j=i%192,k=i%6,u=(j%16)/7.5-1,v=Math.floor(j/16)/5.5-1,f=k%2?1:-1
  const a=i/1152,b=a*tau*2.25+i%2*Math.PI,r=Math.sqrt(1-(2*a-1)**2),lon=i*2.399963
  const cube=k<2?[f,u,v]:k<4?[u,f,v]:[u,v,f]
  return [cube.map(x=>x*.72),[.71*cos(b),2.38*a-1.19,.71*sin(b)],[r*cos(lon),2*a-1,r*sin(lon)]]
 })
 function paint(p,light){
  const w=canvas.width,h=canvas.height
  if(!w||!h)return
  c.clearRect(0,0,w,h);c.save();c.translate(w/2,h/2);c.scale(h/3.2,h/3.2)
  const yaw=p*4.8+.56,pitch=.38*cos(p*tau),turn=clamp(2*p),second=clamp(2*p-1)
  const glow=c.createRadialGradient(0,0,.05,0,0,1.52)
  glow.addColorStop(0,light?'#4073ff24':'#275bff46');glow.addColorStop(1,'#376dff00')
  c.fillStyle=glow;c.fillRect(-1.6,-1.6,3.2,3.2)
  c.rotate(-.12-.25*sin(p*Math.PI))
  const palette=light?['#214bb8','#103484','#bd1846']:['#487fff','#cae3ff','#ff507a']
  points.forEach(([a,b,d],i)=>{
   const [x,y,z]=a.map((n,j)=>n+(b[j]-n)*turn+(d[j]-b[j])*second)
   const X=x*cos(yaw)-z*sin(yaw),Z=x*sin(yaw)+z*cos(yaw),Y=y*cos(pitch)-Z*sin(pitch)
   const depth=Z*cos(pitch)+y*sin(pitch),q=4/(4-depth)
   c.globalAlpha=clamp(.63+depth*.43);c.fillStyle=palette[i%19===0?2:depth>.54?1:0]
   c.beginPath();c.arc(X*q,Y*q,(i%19===0?.023:.013)*q,0,tau);c.fill()
  })
  c.rotate(p*2.8-.25);c.globalAlpha=.7;c.lineWidth=.005;c.strokeStyle=palette[2]
  c.beginPath();c.ellipse(0,0,1.53,.51,0,.12,Math.PI+.72);c.stroke()
  c.fillStyle=palette[2];c.beginPath();c.arc(1.53*cos(.12),.51*sin(.12),.034,0,tau);c.fill();c.restore()
 }
 return paint
}

function explore27(){
 const hasSkills=String(bio(user.id).skills||'').trim()
 return `<section class="focus27"><div><strong>${hasSkills?'Your work, your network':'Shape your feed'}</strong>
 <p>${hasSkills?'Recent posts and shared interests shape your feed.':'Add skills to find more relevant posts and people.'}</p>
 <button class="quiet" onclick="editBio()">${hasSkills?'Edit skills':'Add skills'} ↗</button></div></section>`
}
