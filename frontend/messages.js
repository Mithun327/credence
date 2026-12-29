/* V18 private conversations. Scope async responses to the current session and peer. */
let mailRows=[],mailPeer=0,mailFilter='Inbox',mailQuery='',mailVersion=0,mailSession=0;
let mailItems=[],mailMore=false,mailBusy=false,mailPoll=false,mailLast=0,mailEpoch=0;
const unsent=new Map(),outbox=new Map(),recentChats=new Map();
let sendQueue=Promise.resolve(),events=null,needSync=false,mailCursor=0,feedDirty=false;
let presenceStamp=0,presenceVersion=0,lastKeyAt=0,typingUntil=0,livePeer=0,isOnline=false;
function paintPresence(){
 const el=$('presence-'+mailPeer);
 if(!el||page!=='Messages'||livePeer!==mailPeer||contact(mailPeer)?.state!=='connected')return;
 const typing=Date.now()<typingUntil;
 el.textContent=typing?'Typing…':isOnline?'Online':'';
 el.classList.toggle('typing',typing)
}
function receivedTyping(id){
 if(page!=='Messages'||mailPeer!==id||contact(id)?.state!=='connected')return;
 livePeer=id;typingUntil=Date.now()+3600;paintPresence();setTimeout(paintPresence,3650)
}
async function presence(typing=false){
 if(!user||document.hidden||page!=='Messages'||!mailPeer||contact(mailPeer)?.state!=='connected'||typeof EventSource==='undefined')return;
 const id=mailPeer,now=Date.now();
 if(livePeer!==id){livePeer=id;isOnline=false;typingUntil=lastKeyAt=presenceStamp=0}
 paintPresence();
 if(typing?now-lastKeyAt<1800:now-presenceStamp<15000)return;
 presenceStamp=now;if(typing)lastKeyAt=now;
 const version=++presenceVersion;
 try{
  const data=await api('presence',{peer:id,typing});
  if(version===presenceVersion&&id===mailPeer){isOnline=data.online;paintPresence()}
 }catch{if(version===presenceVersion){isOnline=false;paintPresence()}}
}
function startEvents(){
 if(typeof EventSource==='undefined'||!user||events)return;
 const source=new EventSource('/api/events'),session=mailSession;
 events=source;
 source.onmessage=e=>{
  if(session!==mailSession||events!==source)return;
  if(e.data==="activity"||e.data==="chat"&&page==="Notifications")refreshActivity();
  if(e.data.startsWith('discussion:')){syncDiscussion(Number(e.data.slice(11)));return}
  if(e.data.startsWith('typing:')){receivedTyping(Number(e.data.slice(7)));return}
  if(e.data==='chat'&&page==='Messages')paintPresence()
  if(e.data==='chat'||e.data==='ready')requestSync();
  if(e.data==='feed'||e.data==='ready'){feedDirty=true;pullFeed()}
 }
}
function requestSync(){
 if(document.hidden||mailPoll||mailBusy||[...outbox.values()].some(x=>x.inflight)){needSync=true;return}
 needSync=false;syncMail()
}
function cacheChat(){
 if(!mailPeer)return;
 recentChats.set(mailPeer,{items:mailItems.slice(-50),more:mailMore||mailItems.length>50});
 if(recentChats.size>20)recentChats.delete(recentChats.keys().next().value)
}
function pendingFor(id){return [...outbox.values()].filter(m=>m.peer===id)}
function receipt(m){
 if(m.failed)return 'Unconfirmed';
 if(m.pending)return 'Sending…';
 return m.id<=(contact(mailPeer)?.seen||0)?'Seen':'Sent'
}
function resetMail(rows){
 resetAdmin();
 alerts=[];companies=[];reviewData=null;activityRead++;
 presenceVersion++;presenceStamp=lastKeyAt=typingUntil=livePeer=0;isOnline=false;compareSet.clear();pipelineView=false;
 mailRows=rows||[];mailPeer=0;mailItems=[];mailFilter='Inbox';mailQuery='';
 mailVersion++;mailSession++;mailEpoch++;mailLast=Date.now();mailBusy=false;mailPoll=false;
 unsent.clear();outbox.clear();recentChats.clear();mailCursor=0;sendQueue=Promise.resolve();
 events?.close();events=null;needSync=false;feedDirty=false;reading=0;feedLoading=false;lastFeedSync=0
}
const contact=id=>mailRows.find(x=>x.id===id);
const chatName=id=>contact(id)?.name||member(id)?.name||'Member';
const messagesWaiting=()=>mailRows.reduce((sum,r)=>sum+r.unread,0);
const invites=()=>mailRows.filter(r=>r.state==='received');
function mailBadges(){
 for(const [link,n] of [['Messages',messagesWaiting()],['My Network',invites().length]]){
  document.querySelectorAll?.('[data-jump="'+link+'"]').forEach(button=>{
   button.classList.toggle('mail-count',n>0);button.dataset.count=n>99?'99+':String(n);
   button.setAttribute('aria-label',link+(n?', '+n+' unread':''))
  })
 }
}
function networkPerson(p){return `<div class="member-line connect-line">${memberButton(p.id,p.name)}<div class="actions">${follow(p.id)}${connectButton(p.id)}</div></div>`}
function connectionPanel(){
 const pending=invites(),linked=mailRows.filter(r=>r.state==='connected');
 return `<section class="panel relationships"><header><h3>Connections · ${linked.length}</h3><button class="secondary" onclick="pickRecipient()">New message</button></header>
 ${pending.length?`<h3>Requests · ${pending.length}</h3>${pending.map(r=>`<div class="member-line connect-line">${memberButton(r.id,r.name)}${requestActions(r)}</div>`).join('')}`:''}
 ${linked.length?`<div class="contact-strip">${linked.map(r=>`<button class="secondary" onclick="openChat(${r.id})">${face(r.id,r.name)}${esc(r.name)}</button>`).join('')}</div>`:'<p>Connect with a member to start a private conversation.</p>'}</section>`
}
function connectButton(id){
 const state=contact(id)?.state||'none';
 if(state==='connected')return btn('Message',`openChat(${id})`);
 if(state==='received')return btn('Review request',`openChat(${id})`);
 if(state==='unavailable')return '';
 const [action,label]=state==='sent'?['withdraw','Withdraw']:state==='blocked'?['unblock','Unblock']:['request','Connect'];
 return `<button class="secondary" onclick="connectionAction(${id},'${action}',this)">${label}</button>`
}
function requestActions(r){
 return `<div class="actions"><button onclick="connectionAction(${r.id},'accept',this)">Accept</button><button class="secondary" onclick="connectionAction(${r.id},'decline',this)">Decline</button></div>`
}
async function connectionAction(peer,action,button){
 if(mailBusy)return;
 if(['block','disconnect'].includes(action)&&!confirm('Stop messages with '+chatName(peer)+'? Your existing conversation will remain visible.'))return;
 const session=mailSession;mailBusy=true;mailEpoch++;button.disabled=true;
 try{
  const rows=await api('inbox',{action,peer});if(session!==mailSession)return;
  mailRows=rows;mailLast=Date.now();
  if(['decline','withdraw','block','disconnect'].includes(action)){unsent.delete(peer);typingUntil=0}
  if(!contact(mailPeer))mailPeer=0;
  if(action==='accept'&&page==='Messages'){mailFilter='Inbox';mailPeer=peer}
  if(action==='request'&&page==='Messages'){mailFilter='Requests';mailPeer=peer}
  if(['Messages','My Network','My Profile'].includes(page))render(false);
  mailBadges();toast(({request:'Connection request sent',accept:'Connected',withdraw:'Request withdrawn',decline:'Request declined',block:'Blocked',unblock:'Unblocked',disconnect:'Connection removed'})[action])
 }catch(e){toast(e.message)}
 finally{if(session===mailSession)mailBusy=false;button.disabled=false}
}
function pickRecipient(){
 $('modal').innerHTML=`<section class="panel receiver"><header><h2>New message</h2><button class="secondary" onclick="closeModal()">Close</button></header><input type="search" id="recipient" placeholder="Search people by name or role" oninput="recipientMatches(this.value)"><div id="recipient-matches"></div></section>`;
 showModal();recipientMatches('');$('recipient').focus();
 const version=modalVersion,session=mailSession;
 if(typeof fetch==='function')api('people').then(rows=>{
  if(session!==mailSession||version!==modalVersion||!$('recipient'))return;
  people=rows;recipientMatches($('recipient').value)
 }).catch(()=>toast('Showing the last available member list.'))
}
function recipientMatches(q){
 const matches=people.filter(p=>p.id!==user.id&&[p.name,p.role,bio(p.id).headline].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
 .sort((a,b)=>Number(contact(b.id)?.state==='connected')-Number(contact(a.id)?.state==='connected')).slice(0,30);
 $('recipient-matches').innerHTML=matches.map(p=>{
  const status=contact(p.id)?.state;
  return `<button class="recipient-row" onclick="closeModal();openChat(${p.id})">${face(p.id,p.name)}<span><strong>${esc(p.name)}</strong><small>${esc(bio(p.id).headline||p.role)}</small></span><small>${({connected:'Message',sent:'Pending',received:'Review',blocked:'Blocked',unavailable:'Unavailable'})[status]||'Connect'} →</small></button>`
 }).join('')||'<p>No matching members.</p>'
}
function openChat(id){
 if(!id||id===user.id)return;
 mailPeer=id;mailQuery='';mailFilter=['received','sent'].includes(contact(id)?.state)?'Requests':'Inbox';
 if(page==='Messages'){render(false);$('chat-room')?.classList.add('thread-enter')}else go('Messages')
}
function filterMail(value){
 mailFilter=value;mailPeer=0;mailQuery='';render(false)
}
function mailDate(sec){
 const date=asDate(sec);
 return dayKey(date)===dayKey(new Date())?hourMinute(sec):date.toLocaleDateString(undefined,{month:'short',day:'numeric'})
}
function mailList(){
 const q=mailQuery.trim().toLowerCase();
 const rows=mailRows.filter(r=>{
  if(mailFilter==='Unread'&&!r.unread)return false;
  if(mailFilter==='Requests'&&!['sent','received'].includes(r.state))return false;
  if(mailFilter==='Inbox'&&!r.last&&!['connected','blocked'].includes(r.state))return false;
  return (r.name+' '+r.preview).toLowerCase().includes(q)
 });
 if(rows.length)return rows.map(r=>{
  const queued=pendingFor(r.id).at(-1);
  const preview=queued?(queued.failed?'Unconfirmed · ':'Sending · ')+queued.body:r.state==='received'?'Wants to connect':r.state==='sent'?'Request sent':r.state==='blocked'?'Blocked':r.last?(r.mine?(r.seen>=r.last?'Seen · ':'Sent · '):'')+r.preview:'Start a conversation';
  return `<button class="thread-link" aria-pressed="${mailPeer===r.id}" onclick="openChat(${r.id})">${face(r.id,r.name)}<span><strong>${esc(r.name)}</strong><small>${esc(preview)}</small></span><span><time>${esc(mailDate(r.updated))}</time>${r.unread?`<b>${r.unread}</b>`:''}</span></button>`
 }).join('');
 if(q||mailFilter!=='Inbox')return `<p class="mail-none">${q?'No conversations found.':mailFilter==='Requests'?'No pending requests.':'You’re all caught up.'}</p>`;
 const members=people.filter(p=>p.id!==user.id&&!contact(p.id)).slice(0,6);
 return members.length?`<div class="mail-suggest">People you can connect with</div>${members.map(p=>`<button class="thread-link" onclick="openChat(${p.id})">${face(p.id,p.name)}<span><strong>${esc(p.name)}</strong><small>${esc(bio(p.id).headline||p.role)}</small></span><span>＋</span></button>`).join('')}`:'<p class="mail-none">New conversations will appear here.</p>'
}
function mailPage(){
 return `<section class="mail-shell ${mailPeer?'show-chat':''}"><div class="mail-rail"><div class="mail-tools"><input type="search" placeholder="Search conversations" aria-label="Search conversations" value="${esc(mailQuery)}" oninput="mailQuery=this.value;$('threads').innerHTML=mailList()">
 <div class="mail-tabs">${['Inbox','Unread','Requests'].map(f=>`<button aria-pressed="${mailFilter===f}" onclick="filterMail('${f}')">${f}${f==='Requests'?'<span id="request-n"></span>':''}</button>`).join('')}</div></div>
 <div id="threads">${mailList()}</div>
 <footer><button class="quiet" onclick="oldDrafts()">${icons[9]} Drafts · ${own('message').length}</button><button class="quiet" id="mail-sync" onclick="syncMail(true)">Refresh ↻</button></footer></div>
 <div id="chat-room">${chatFrame()}</div></section>`
}
function oldDrafts(){
 $('modal').innerHTML=`<div class="panel"><header><h2>Private drafts</h2><button class="secondary" onclick="closeModal()">Close</button></header><p>Only you can see these. Copy a draft into a conversation to send it.</p>${own('message').map(r=>`<div class="detail-section"><h3>${esc(r.data.subject)}</h3><p>${esc(r.data.body)}</p></div>`).join('')||'<p>No saved drafts.</p>'}<button onclick="newMessage()">New draft</button></div>`;showModal()
}
function chatFrame(){
 if(!mailPeer)return `<div class="mail-welcome"><div class="bubble-art" aria-hidden="true"><i>•••</i><i>✓</i></div><h2>${invites().length?'Requests to review':'Your conversations'}</h2>
 <p>${invites().length?'Choose which members can message you.':'Select a conversation or start one with a connection.'}</p>
 ${invites().length?btn('View requests', "filterMail('Requests')"):btn('Start a conversation','pickRecipient()')}</div>`;
 const id=mailPeer,r=contact(id),state=r?.state||'none',name=chatName(id);
 const connected=state==='connected';
 return `<header class="chat-head"><button class="quiet mail-back" onclick="filterMail(mailFilter)" aria-label="Back to inbox">←</button>${memberButton(id,name)}${connected?`<small role="status" class="presence" id="presence-${id}"></small>`:''}
 ${state!=='unavailable'?`<details class="chat-menu"><summary aria-label="Conversation options">•••</summary><div><button onclick="visit(${id})">View profile</button>
 ${connected?`<button onclick="connectionAction(${id},'disconnect',this)">Remove connection</button>`:''}
 <button onclick="connectionAction(${id},'${state==='blocked'?'unblock':'block'}',this)">${state==='blocked'?'Unblock':'Block messages'}</button></div></details>`:''}</header>
 <div id="chat-log" role="log" aria-label="Messages with ${esc(name)}"><p class="mail-none">Loading conversation…</p></div>
 ${connected?`<form id="chat-send" onsubmit="sendChat(event,${id})"><textarea id="chat-text" rows="1" maxlength="4000" aria-label="Write a message" placeholder="Write a message…" oninput="rememberText(this,${id})" onkeydown="if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();this.form.requestSubmit()}">${esc(unsent.get(id)||'')}</textarea><button type="submit" aria-label="Send message" title="Send message"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 3l18 9-18 9 4-9zM7 12h14"/></svg></button></form>`:
 `<div class="connection-gate"><p>${({sent:'Waiting for this member to accept.',received:'Accept this request to start chatting.',blocked:'You blocked this member.',unavailable:'Messaging is unavailable.'})[state]||'Connect before sending a private message.'}</p>${state==='received'?requestActions(r):connectButton(id)}</div>`}`
}
function rememberText(field,id){
 if(field.value.trim())presence(true);unsent.set(id,field.value);field.style.height='auto';field.style.height=Math.min(130,field.scrollHeight)+'px'
}
function renderLog(mode='end'){
 const log=$('chat-log');if(!log)return;
 const before=log.querySelectorAll?.('.dm')?.length||0;
 const anchor=log.scrollHeight-log.scrollTop,near=anchor-log.clientHeight<90;
 let day='';
 const bubbles=mailItems.concat(pendingFor(mailPeer)).map(m=>{
  const own=m.sender===user.id,key=dayKey(asDate(m.sent)),label=day!==key?`<div class="day-label">${key===dayKey(new Date())?'Today':esc(relativeDate(m.sent))}</div>`:'';day=key;
  return `${label}<div class="dm ${own?'outbound':''}"><div>${esc(m.body)}</div><time>${esc(hourMinute(m.sent))}${own?` · <span class="dm-status" data-result="${receipt(m)}">${receipt(m)}</span>`:''}${m.failed?` <button class="quiet" onclick="resend('${m.nonce}')">Retry</button> <button class="quiet" onclick="discard('${m.nonce}')">Dismiss</button>`:''}</time></div>`
 }).join('');
 log.innerHTML=(mailMore?'<button class="quiet older" onclick="olderChat(this)">Earlier messages ↑</button>':'')+(bubbles||`<div class="chat-intro">${face(mailPeer,chatName(mailPeer))}<strong>${esc(chatName(mailPeer))}</strong><small>${esc(bio(mailPeer).headline||member(mailPeer)?.role||contact(mailPeer)?.role||'Member')}</small><button class="quiet" onclick="visit(${mailPeer})">View profile →</button></div>`);
 if(mode==='older')log.scrollTop=log.scrollHeight-anchor;
 else if(mode==='end'||near)log.scrollTop=log.scrollHeight;
 if(mode==='update'&&log.querySelectorAll?.('.dm')?.length>before)log.querySelector('.dm:last-child')?.classList.add('new-bubble');
 log.onscroll=markRead;markRead()
}
let reading=0;
async function markRead(){
 const r=contact(mailPeer),log=$('chat-log');
 if(!r?.unread||r.state!=='connected'||reading||page!=='Messages'||document.hidden||document.hasFocus?.()===false||root.inert||!log||!log.clientHeight||log.scrollHeight-log.scrollTop-log.clientHeight>6||mailItems.at(-1)?.id!==r.last)return;
 const bounds=log.getBoundingClientRect?.();
 if(bounds&&(bounds.bottom>window.innerHeight+2||bounds.bottom<1))return;
 const session=mailSession;reading=r.id;
 try{
  await api('inbox',{action:'read',peer:r.id,last:r.last,fast:true});
  if(mailSession===session&&contact(r.id)?.last===r.last){contact(r.id).unread=0;paintMailList()}
 }catch{}finally{if(session===mailSession)reading=0}
}
async function fetchChat(mode='end'){
 const id=mailPeer,v=++mailVersion;if(!id||page!=='Messages')return;
 try{
  const data=await api('thread/'+id);
  if(v!==mailVersion||page!=='Messages'||id!==mailPeer)return;
  mergeThread(data,mode);
 }catch(e){if(v===mailVersion&&$('chat-log'))$('chat-log').innerHTML='<button class="secondary" onclick="fetchChat()">Retry conversation</button>'}
}
async function olderChat(b){
 const v=mailVersion;b.disabled=true;
 try{const data=await api('thread/'+mailPeer+'/'+mailItems[0].id);if(v!==mailVersion)return;
 mailItems=data.items.concat(mailItems);mailMore=data.more;renderLog('older')}catch(e){toast(e.message)}finally{b.disabled=false}
}
function mergeThread(data,mode){
 const latest=data.items.at(-1)?.id||0;
 mailCursor=latest;
 const overlap=data.items.length&&mailItems.some(m=>m.id===data.items[0].id);
 const retain=overlap?mailItems:mailItems.filter(m=>m.id>latest);
 const union=new Map(retain.concat(data.items).map(m=>[m.id,m]));
 mailItems=[...union.values()].sort((a,b)=>a.id-b.id);
 mailMore=overlap?mailMore&&data.more:data.more;
 cacheChat();renderLog(mode)
}
function sendChat(event,id){
 event.preventDefault();
 if(id!==mailPeer||contact(id)?.state!=='connected')return;
 const field=$('chat-text'),body=field.value.trim();
 if(!body){field.focus();return}
 const nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
 outbox.set(nonce,{body,nonce,peer:id,sender:user.id,sent:clock(),pending:true});
 unsent.delete(id);field.value='';field.style.height='auto';field.focus();
 return resend(nonce)
}
function discard(nonce){outbox.delete(nonce);paintMailList();renderLog('update')}
function resend(nonce){
 const m=outbox.get(nonce),session=mailSession;
 if(!m||m.inflight)return;
 m.inflight=true;m.failed=false;mailEpoch++;renderLog('end');paintMailList();
 sendQueue=sendQueue.then(async()=>{
  if(session!==mailSession)return;
  const id=m.peer;
  try{
   const saved=await api('inbox',{action:'send',peer:id,body:m.body,nonce,fast:true});
   if(session!==mailSession)return;
   outbox.delete(nonce);
   const r=contact(id);
   if(r&&r.last<saved.id){
    Object.assign(r,{last:saved.id,mine:true,updated:saved.sent,preview:saved.body.slice(0,120)});
    mailRows=[r,...mailRows.filter(x=>x!==r)]
   }
   if(page==='Messages'&&mailPeer===id){
    if(saved.previous===mailCursor)mailCursor=saved.id;
    if(!mailItems.some(x=>x.id===saved.id))mailItems.push(saved);
    mailItems.sort((a,b)=>a.id-b.id);cacheChat();renderLog('update')
   }else recentChats.delete(id);
  }catch(err){
   if(session!==mailSession)return;
   m.failed=true;m.inflight=false;toast('Message not confirmed. '+err.message);
   if(page==='Messages'&&mailPeer===id)renderLog('update')
  }finally{
   if(session===mailSession){paintMailList();if(needSync)requestSync()}
  }
 });
 return sendQueue
}
function paintMailList(){
 mailBadges();if(page!=='Messages')return;
 const list=$('threads'),n=$('request-n');
 if(list)list.innerHTML=mailList();
 if(n)n.textContent=invites().length?' '+invites().length:''
}
async function syncMail(force=false){
 if(!user||mailPoll||mailBusy||document.hidden||typeof fetch!=='function')return;
 if([...outbox.values()].some(x=>x.inflight)){needSync=true;return}
 const epoch=mailEpoch,session=mailSession;mailPoll=true;
 try{
  const active=page==='Messages'?mailPeer:0,version=mailVersion;
  const result=await api(active?'inbox/'+active+'/'+(force?'refresh':mailCursor):'inbox');
  const data=active?result.rows:result;
  if(epoch!==mailEpoch||session!==mailSession)return;
  const before=contact(mailPeer),changed=JSON.stringify(mailRows)!==JSON.stringify(data);
  mailRows=data;mailLast=Date.now();if(changed&&page!=="Notifications")refreshActivity();
  for(const p of data)if(!member(p.id))people.push({id:p.id,name:p.name,role:p.role});
  if(changed||force||result.thread){
   paintMailList();
   if(page==='Messages'&&mailPeer){
    const after=contact(mailPeer);
    if(after?.last!==before?.last&&after?.sender===mailPeer){typingUntil=0;paintPresence()}
    if(after?.state!==before?.state){$('chat-room').innerHTML=chatFrame();await fetchChat()}
    else if(active===mailPeer&&version===mailVersion&&result.thread)mergeThread(result.thread,'update');
    else if(before?.seen!==after?.seen)renderLog('update');
    else if(before?.last!==after?.last&&mailItems.at(-1)?.id!==after?.last)await fetchChat('update')
   }
   if(page==='My Profile'&&memberId&&!root.inert)render(false);
   if(page==='My Network'&&!root.inert&&!$('directory-search')?.value)render(false)
  }
  if($('mail-sync'))$('mail-sync').textContent='Refresh ↻';
  if(force)toast('Inbox updated')
 }catch(e){
  if(session!==mailSession)return;
  if(e.status===401){user=null;closeModal();landing();toast('Session changed. Sign in again.');return}
  mailLast=Date.now();
  if($('mail-sync'))$('mail-sync').textContent='Offline · Retry';
  if(force)toast(e.message)
 }
 finally{if(session===mailSession){mailPoll=false;if(needSync&&!document.hidden)requestSync()}}
}
function mailMounted(){
 presence();
 if(page==='Home Feed'&&feedDirty)pullFeed();
 mailBadges();
 if(page==='Messages'){
  paintMailList();mailItems=[];mailMore=false;mailCursor=0;
  if(mailPeer){
   const cache=recentChats.get(mailPeer);
   if(cache){mailItems=cache.items.slice();mailMore=cache.more}
   if(cache||pendingFor(mailPeer).length||!contact(mailPeer)?.last)renderLog();
   if(contact(mailPeer)?.last)fetchChat(cache?'update':'end')
  }
 }
 if(['Messages','My Network'].includes(page)&&Date.now()-mailLast>2500)syncMail()
}
if(typeof setInterval==='function')setInterval(()=>{
 if(!user||document.hidden)return;
 if(page==='Messages'){markRead();presence()}
 if(needSync)requestSync();
 if(Date.now()-activityTime>45000){activityTime=Date.now();refreshActivity()}
 if(page==='Home Feed'&&(feedDirty||Date.now()-lastFeedSync>30000))pullFeed();
 if(Date.now()-mailLast>(page==='Messages'?(events?.readyState===1?20000:1800):page==='My Network'?12000:45000))syncMail()
},2000);
function resumeLive(){
 if(!user||document.hidden)return;
 if(page==='Messages'){markRead();requestSync()}
 if(page==='Home Feed')pullFeed()
}
window.addEventListener('focus',resumeLive);
document.addEventListener('visibilitychange',resumeLive);
window.addEventListener('scroll',()=>{if(user&&page==='Messages')markRead()},{passive:true});
