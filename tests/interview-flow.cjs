/* Run with Node 20+ after installing the app's Python dependencies.
   Two separate session cookies, production HTTP handlers and real frontend
   functions with a simulated document. Never reads the project's .env. */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const {spawn}=require('node:child_process'),assert=require('node:assert/strict');
const {once}=require('node:events');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'credence-qa-'));
const base=path.resolve(__dirname,'..');
for(const d of ['backend','frontend'])fs.cpSync(path.join(base,d),path.join(tmp,d),{recursive:true,filter:f=>!f.includes('__pycache__')&&!f.includes('.db')&&!f.endsWith('.env')});
const srv=spawn(process.env.PYTHON||(process.platform==='win32'?'py':'python3'),['-u','-c',
 "import server; httpd=server.ExclusiveServer(('127.0.0.1',0),server.Handler); print(httpd.server_port,flush=True); httpd.serve_forever()"],
 {cwd:path.join(tmp,'backend'),env:{...process.env,DATABASE_URL:'',REQUIRE_EMAIL_VERIFICATION:'false',CREDENCE_DB_MODE:'sqlite',CREDENCE_ASSESSOR_IDS:'',SMTP_HOST:'',PUBLIC_ORIGIN:''}});
let stderr='';srv.stderr.on('data',x=>stderr+=x);
let origin;
const scripts=[];
async function client(role){
 const nodes={},headers={},history=[];
 function node(id){
  if(nodes[id])return nodes[id];
  const classes=new Set();
  return nodes[id]={innerHTML:'',textContent:'',style:{},dataset:{},value:'',
   classList:{contains:x=>classes.has(x),add:(...x)=>x.forEach(k=>classes.add(k)),remove:(...x)=>x.forEach(k=>classes.delete(k)),toggle(x,b){if(b===undefined)b=!classes.has(x);b?classes.add(x):classes.delete(x)}},
   addEventListener(){},setAttribute(){},removeAttribute(){},querySelector(){return null},focus(){}};
 }
 async function transport(url,options={}){
  assert.ok(url.startsWith('/api/'));history.push(url);
  const response=await fetch(origin+url,{...options,headers:{...options.headers,...headers}});
  const cookie=response.headers.get('set-cookie');
  if(cookie)headers.cookie=cookie.split(';')[0];
  return response;
 }
 const context=vm.createContext({crypto:require("node:crypto"),console,URL,TextEncoder,fetch:transport,localStorage:{},document:{body:node('body'),getElementById:node,querySelector:()=>null,addEventListener(){}},window:{scrollTo(){},addEventListener(){}},setTimeout(){},clearTimeout(){},
 FormData:class{constructor(form){this.f=form.fields}get(k){return this.f[k]}getAll(k){return this.f[k]}[Symbol.iterator](){return Object.entries(this.f)[Symbol.iterator]()}}});
 const run=code=>vm.runInContext(code,context);
 for(const script of scripts)await run(script);
 assert.match(node('root').innerHTML,/Meet through/);
 assert.match(node('root').innerHTML,/class="kinetic"/);assert.doesNotMatch(node('root').innerHTML,/Example profile|Aarya Shah/);
 await run(`api('register',{name:'Test ${role}',email:'${role}@example.test',role:'${role}',password:'temporary-password-123'})`);
 history.length=0;await run('load()');
 assert.deepEqual(history,['/api/workspace']);
 assert.match(node('root').innerHTML,/sidebar-footer.*Connected/);
 assert.doesNotMatch(node('root').innerHTML,/class="version"|Connected\s*V[0-9]/);
 assert.match(node('content').innerHTML,/Home Feed/);
 const clickCheck=el=>{
  for(const [,code] of node(el).innerHTML.matchAll(/on(?:click|change|input)="([^"]+)"/g))new Function(code);
 };
 clickCheck('content');clickCheck('root');
 return {run,node,clickCheck,context}
}
async function main(){
 const port=await Promise.race([once(srv.stdout,'data').then(([p])=>Number(p.toString().trim())),once(srv,'exit').then(()=>{throw Error(stderr)})]);
 assert.ok(Number.isInteger(port)&&port>0);
 origin='http://127.0.0.1:'+port;
 const html=await (await fetch(origin+'/')).text();
 for(const [,file] of html.matchAll(/<script src="([^"]+)"/g)){
  const r=await fetch(origin+'/'+file);assert.equal(r.status,200);scripts.push(await r.text());
 }
 assert.equal(scripts.length,8);
 for(const [,file] of html.matchAll(/rel="stylesheet" href="([^"]+)"/g)){
  const r=await fetch(origin+'/'+file);assert.equal(r.status,200);
  const css=await r.text();assert.equal(css.split('{').length,css.split('}').length);assert.match(css,/prefers-reduced-motion/);
 }
 const a=await client('recruiter'),b=await client('builder');
 a.run("newSprint()");assert.match(a.node('modal').innerHTML,/Estimated close/);a.clickCheck('modal');
 assert.match(a.run("deadlineText(clock()+48*3600,720)"),/30 days/);
 await a.run("save('sprint',{benchmark:'web',criteria:'Form validation | 300\\nClarity | 100',title:'Build a REST service',domain:'Engineering',difficulty:'Advanced',capacity:'12',duration_hours:72,description:'Build a working service for a practical use case.',deliverables:'Repository, README, tests.'})");
 const sid=a.run('sprintData[0].id');assert.ok(sid);
 await b.run("save('join',{target:"+sid+"})");
 await b.run("save('submission',{title:'My service',url:'https://example.test/repo',description:'Service with full tests',page_html:'<html lang=en><title>Test</title><meta name=viewport content=width=device-width><form><input name=email type=email aria-label=Email required><button>Send</button></form></html>',answer0:sprintData[0].data.assessment.n*3,answer1:20,sprint_id:"+sid+"})");
 await a.run("load()");const id=a.run('recruiterSubmissions()[0].id');
 a.run("pipelineView=true;selectForCompare("+id+")");
 assert.match(a.run("inboxRows(recruiterSubmissions())"),/My service/);
 a.run("pipelineView=false;compareSet.clear()");
 await a.run('openSubmission('+id+')');
 assert.match(a.node('modal').innerHTML,/Schedule interview/);a.clickCheck('modal');
 assert.match(a.node('modal').innerHTML,/Score submission/);
 assert.match(a.node('modal').innerHTML,/600 \/ 600/);
 a.run('grade31('+id+')');
 assert.match(a.node('modal').innerHTML,/Form validation/);
 a.run('confirm=()=>true');
 const grade=a.node('form');
 grade.fields={points0:'220',points1:'85',reason0:'Covers invalid email',reason1:'Clear labels for users'};
 grade.querySelector=()=>a.node('grade-submit');
 await grade.onsubmit({preventDefault(){},target:grade});
 assert.match(a.node('modal').innerHTML,/905 \/ 1,000/);
 await b.run('openSubmission('+id+')');
 assert.match(b.node('modal').innerHTML,/Clear labels for users/);
 assert.doesNotMatch(b.node('modal').innerHTML,/Score submission/);
 console.log('PASS V31 HTML, 600 + 305, recruiter publishing and builder scorecard');
 a.run('offerTimes('+id+')');a.clickCheck('modal');
 const start=(Math.ceil(Date.now()/60000)+2880)*60;
 const slots=[start,start+3600].map(t=>a.run('localDateTime(asDate('+t+'))'));
 const form=a.node('offer-form');
 form.fields={slot:slots,mode:'Video',duration:'45',location:'https://example.test/video',message:'Discuss your approach <tag>.'};
 form.querySelector=()=>a.node('send');
 await form.onsubmit({preventDefault(){}});
 assert.equal(a.run('meetings[0]?.status'),'Invited',a.node('toast').textContent);
 assert.match(a.node('content').innerHTML,/Awaiting reply/);
 await b.run('load()');assert.match(b.node('content').innerHTML,/View interview/);
 b.run("go('Notifications')");assert.match(b.node('content').innerHTML,/Invitation/);
 b.run("go('Interviews')");b.clickCheck('content');
 assert.match(b.node('content').innerHTML,/Respond/);
 b.run("pickDay(dayKey(asDate(meetings[0].slots[0])))");assert.match(b.node('content').innerHTML,/Test recruiter/);
 await b.run('showInterview('+id+')');b.clickCheck('modal');
 assert.match(b.node('modal').innerHTML,/&lt;tag&gt;/);
 assert.match(b.node('modal').innerHTML,/Confirm time/);
 assert.equal(b.run('unreadMeetings()'),0);
 b.node('modal').querySelector=sel=>sel.includes('selected-time')?{value:String(start+3600)}:null;
 await b.run("acceptMeeting("+id+",$('confirm'))");
 assert.equal(b.run('meetings[0].chosen'),start+3600);
 await a.run('syncSchedule()');assert.equal(a.run('unreadMeetings()'),1);
 await a.run('showInterview('+id+')');a.clickCheck('modal');
 assert.match(a.node('modal').innerHTML,/Save to calendar/);
 const ics=a.run("calendarText({...meetings[0],title:'á'.repeat(70)+'\\nLOCATION:invalid'})");
 assert.ok(!ics.includes('\r\nLOCATION:invalid'));
 assert.ok(ics.split('\r\n').every(l=>Buffer.byteLength(l)<=75));
 const utc=t=>new Date(t*1000).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
 assert.ok(ics.includes('DTSTART:'+utc(start+3600)));
 assert.ok(ics.includes('DTEND:'+utc(start+6300)));
 assert.equal(b.run("interviewStatus({...meetings[0],chosen:1})"),'Past');
 await b.run('showInterview('+id+')');b.run("meetingNote("+id+",'request')");
 assert.match(b.node('modal').innerHTML,/releases your confirmed time/);
 const note=b.node('form');note.fields={body:'Next week, at the same time in IST.'};note.querySelector=()=>b.node('save');
 await note.onsubmit({target:note,preventDefault(){}});
 await a.run('syncSchedule()');assert.equal(a.run('meetings[0].status'),'New times requested');
 assert.match(a.node('content').innerHTML,/Review request/);
 b.run("go('Overview');changePeriod(14)");assert.match(b.node('activity-panel').innerHTML,/days-14/);
 const rid=a.run('user.id'),bid=b.run('user.id');
 await a.run('load()');await b.run('load()');
 a.run("go('Messages');pickRecipient()");assert.match(a.node('recipient-matches').innerHTML,/Test builder/);
 await a.run("connectionAction("+bid+",'request',$('requestBtn'))");
 await b.run("syncMail(true)");assert.equal(b.run('invites().length'),1);
 await b.run("connectionAction("+rid+",'accept',$('acceptBtn'))");
 await a.run("syncMail(true)");a.run('openChat('+bid+')');a.clickCheck('content');
 assert.match(a.node('content').innerHTML,/Write a message/);
 const send=async(client,id,body)=>{
  client.node('chat-text').value=body;
  await client.run("sendChat({preventDefault(){},target:{querySelector(){return $('sendBtn')}}},"+id+")");
  assert.equal(client.node('chat-text').value,'',client.node('toast').textContent)
 };
 const first=send(a,bid,'Welcome <friend>');
 assert.match(a.node('chat-log').innerHTML,/Sending…/);
 await first;assert.match(a.node('chat-log').innerHTML,/Sent/);
 assert.doesNotMatch(a.node('chat-log').innerHTML,/Seen/);
 await b.run("syncMail(true)");assert.equal(b.run('messagesWaiting()'),1);
 b.run('openChat('+rid+')');await b.run('fetchChat()');
 assert.match(b.node('chat-log').innerHTML,/Welcome &lt;friend&gt;/);
 b.run("root.inert=false;document.hasFocus=()=>false;Object.assign($('chat-log'),{clientHeight:240,scrollHeight:440,scrollTop:200})");
 await b.run("markRead()");await a.run("syncMail(true)");
 assert.doesNotMatch(a.node('chat-log').innerHTML,/Seen/);
 b.run("document.hasFocus=()=>true;$('chat-log').scrollTop=0");
 await b.run("markRead()");await a.run("syncMail(true)");
 assert.doesNotMatch(a.node('chat-log').innerHTML,/Seen/);
 b.run("$('chat-log').scrollTop=200");
 await b.run("markRead()");await a.run("syncMail(true)");
 assert.match(a.node('chat-log').innerHTML,/Seen/);
 console.log('PASS immediate Sending, Sent, no false read when unfocused or scrolled up, Seen after visible read');
 a.node('chat-text').value='Still typing';
 await send(b,rid,'A reply');await a.run('syncMail(true)');
 assert.match(a.node('chat-log').innerHTML,/A reply/);
 assert.equal(a.node('chat-text').value,'Still typing');
 await Promise.all([send(a,bid,'Queued one'),send(a,bid,'Queued two')]);
 await b.run('syncMail(true)');
 assert.match(b.node('chat-log').innerHTML,/Queued one.*Queued two/s);
 b.run("go('Home Feed');root.inert=false");
 await a.run("api('community',{kind:'post',achievement:'My new role <launch>',body:'First day',images:[]})");
 await b.run("pullFeed()");
 assert.match(b.node('content').innerHTML,/My new role &lt;launch&gt;/);
 b.run("switchStream('Achievements')");
 assert.match(b.node('content').innerHTML,/First day/);
 const postId=b.run("all('post')[0].id");
 const initial=b.run("flipLike("+postId+")");
 assert.equal(b.run("likesFor("+postId+").active"),true);
 b.run("flipLike("+postId+")");b.run("flipLike("+postId+")");
 await initial;
 await a.run("go('Home Feed');root.inert=false;pullFeed()");
 assert.equal(a.run("likesFor("+postId+").count"),1);
 await b.run("chooseReaction("+postId+",'Insightful')");
 await a.run("syncDiscussion("+postId+")");
 assert.equal(a.run("all('reaction')[0].data.reaction"),'Insightful');
 await b.run("flipLike("+postId+")");await a.run("pullFeed()");
 assert.equal(a.run("likesFor("+postId+").count"),0);
 const postNote=async(client,ref,message)=>{
   client.run("changeDiscussion("+postId+",'"+(ref?'reply':'open')+"',"+ref+")");
   client.node('draft-'+postId+'-'+ref).value=message;
   await client.run("submitNote({preventDefault(){},target:{querySelector(){return $('postBtn')}}},"+postId+","+ref+")");
 };
 await postNote(b,0,'Congratulations <tag>');await a.run('pullFeed()');
 const parent=a.run("all('comment')[0].id");
 await postNote(a,parent,'Thank you!');
 await b.run('pullFeed()');
 const thread=b.run("discussion("+postId+")");
 assert.match(thread,/Congratulations &lt;tag&gt;/);assert.match(thread,/Thank you!/);assert.match(thread,/subnote/);
 b.run("changeDiscussion("+postId+",'fold',"+parent+")");
 assert.doesNotMatch(b.run("discussion("+postId+")"),/Thank you!/);
 await a.run("flipLike("+postId+","+parent+")");
 await b.run('pullFeed()');
 assert.equal(b.run("likesFor("+postId+","+parent+").count"),1);
 assert.equal(b.run("likesFor("+postId+").count"),0);
 b.clickCheck('content');
 console.log('PASS animated landing, immediate Like, rapid toggles, persisted unlike, inline comments, escaped text, replies and independent comment likes');
 console.log('PASS queued messages and two-account achievement feed refresh');
 console.log('PASS two-account connection request, acceptance, message delivery, reply, escaped content and composer preservation');
 console.log('PASS two HTTP sessions, one-request sign-in hydration, sprint preview, candidate project, invitation, calendar filtering, notifications, acceptance, UTC export, new time request and dashboard controls.');
}
main().catch(e=>{console.error(stderr,e);process.exitCode=1}).finally(async()=>{
 if(srv.exitCode==null&&srv.pid){const done=once(srv,'exit');srv.kill();await done}
 fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3})
});
