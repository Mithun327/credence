const fs=require('fs'),vm=require('vm'),assert=require('assert');
const nodes=new Map(),classes=new Set();
function node(id){if(!nodes.has(id))nodes.set(id,{dataset:{},style:{},setAttribute(){},removeAttribute(){},innerHTML:'',textContent:'',value:'',classList:{add(){},remove(){},toggle(){},contains(){return false}},addEventListener(){},focus(){},querySelector(){return null}});return nodes.get(id)}
const context=vm.createContext({console,TextEncoder,URL,document:{getElementById:node,body:{classList:{add(x){classes.add(x)},remove(x){classes.delete(x)},toggle(x,v){if(v===undefined)v=!classes.has(x);v?classes.add(x):classes.delete(x)},contains(x){return classes.has(x)}}},addEventListener(){},querySelector(){return null},title:''},localStorage:{},window:{addEventListener(){},scrollTo(){}},setTimeout(){},clearTimeout(){},confirm(){return true}});
for(const file of ['app.js','evidence.js','interviews.js','community.js','messages.js','hub.js','admin.js','workspace.js']){let code=fs.readFileSync(require('path').join(__dirname,'../frontend',file),'utf8').replace(/\nload\(\);\n/,'\n');vm.runInContext(code,context)}
const evaljs=s=>vm.runInContext(s,context);
evaljs('landing()');assert(node('root').innerHTML.includes('Meet through'));assert(node('root').innerHTML.includes('Account recovery'));
const fixture={id:1,name:'Mithun <Test>',email:'builder@example.test',role:'builder',email_verified:true,email_enabled:true,email_required:false,assessor:false};
const now=Math.floor(Date.now()/1000);
const records=[{id:1,uid:1,kind:'submission',name:'Mithun <Test>',created:now,data:{title:'Example project',description:'Evidence',url:'https://example.com'}},{id:2,uid:2,kind:'post',name:'Recruiter',created:now,data:{body:'Hello <script>'}},{id:3,uid:2,kind:'sprint',name:'Recruiter',created:now,data:{title:'Challenge',description:'Sprint test'}},{id:4,uid:2,kind:'job',name:'Recruiter',created:now,data:{title:'Internship',description:'Job test'}},{id:5,uid:1,kind:'public',name:'Mithun <Test>',created:now,data:{title:'Portfolio',description:'Project'}},{id:6,uid:1,kind:'verification',name:'Mithun <Test>',created:now,data:{status:'Approved',receipt:'abc',notes:'Reviewed'}},{id:7,uid:1,kind:'bio',name:'Mithun <Test>',created:now,data:{headline:'Builder',skills:'Python, JS'}}];
evaljs('user = '+JSON.stringify(fixture)+'; records = '+JSON.stringify(records)+'; people = [{id:2,name:"Recruiter",role:"recruiter"}];scoreData={total:137,approved:1,parts:[{label:"Technical depth",points:137,max:250,note:"Test"}]};rankings=[{id:1,name:"Builder",score:137}];');
const pages=evaljs('navOrder.flatMap(g=>g.slice(1))');
assert.equal(new Set(pages).size,20);
for(const role of ['builder','recruiter']) {
 evaljs('user.role='+JSON.stringify(role)+';user.assessor=false;'+(role==='recruiter'?'scoreData=null;':''));
 for(const page of pages){evaljs('go('+JSON.stringify(page)+')');const shell=node('root').innerHTML,content=node('content').innerHTML;assert((shell+content).includes('aria-current="page"'),page);assert(content.includes('<h1>'+page+'</h1>'),page);assert(content.includes('page-body'),page);assert(!content.includes('undefined'),page+' undefined');assert(!content.includes('[object Object]'),page);if(page==='Home Feed')assert(content.includes('&lt;script&gt;'));if(page==='Overview'&&role==='builder'){assert(content.includes('137'));assert(content.includes('/ 1,000'));}if(role==='recruiter'&&page==='My Projects')assert(!content.includes('newPortfolio()'));}
 console.log('PASS '+role+' '+pages.length+' pages');
}
evaljs('openSearch();searchWorkspace("credence")');assert(node('search-results').innerHTML.includes('Credence Score'));evaljs('searchWorkspace("recruiter")');assert(node('search-results').innerHTML.includes('Recruiter'));evaljs('findMember(2)');assert(node('content').innerHTML.includes('Member profile'));evaljs('filterPeople("Recruiter")');assert(node('directory').innerHTML.includes('Recruiter'));evaljs('setTheme(false)');assert(classes.has('light'));evaljs('setTheme(true)');assert(!classes.has('light'));console.log('PASS landing, search, member results, themes, escaping, navigation and score render checks');
evaljs('user.role="builder"; sprintData=[{id:42,uid:2,name:"Hiring Team",created:1,data:{title:"Build a service",domain:"Engineering",difficulty:"Advanced",description:"Real challenge",deliverables:"Tests and README",capacity:10,deadline:Math.floor(Date.now()/1000)+172800},participants:2,submissions:0,joined:false,submitted:false,open:true}];go("Explore Sprints")');
assert(node('content').innerHTML.includes('Build a service'));assert(node('content').innerHTML.includes('Join sprint'));assert(node('content').innerHTML.includes('2 participants / 10'));
evaljs('sprintDetail(42)');assert(node('modal').innerHTML.includes('Tests and README'));assert(node('modal').innerHTML.includes('Join sprint'));
evaljs('sprintData[0].joined=true;go("My Sprints");sprintDetail(42)');assert(node('modal').innerHTML.includes('Submit work'));
evaljs('sprintData[0].open=false;sprintDetail(42)');assert(node('modal').innerHTML.includes('Deadline passed'));assert(!node('modal').innerHTML.includes('Submit work'));
evaljs('user.role="recruiter";user.id=2;sprintData[0].open=true;go("Overview");go("My Sprints");sprintDetail(42)');assert(node('modal').innerHTML.includes('Candidate submissions'));
console.log('PASS sprint cards, deadline states, join/submit affordances and recruiter detail');
evaljs('newSprint()');assert(node('modal').innerHTML.includes('Duration in hours'));assert(node('modal').innerHTML.includes('name="duration_hours"'));assert(node('modal').innerHTML.includes('max="720"'));assert(node('modal').innerHTML.includes('value="48"'));
evaljs('sprintDetail(42)');assert(node('modal').innerHTML.includes('Extend deadline'));assert(node('modal').innerHTML.includes('Change participant limit'));assert(node('modal').innerHTML.includes('View participants'));
evaljs('records.push({id:100,uid:1,kind:"submission",name:"Test Builder",created:1700000000,data:{title:"API service",description:"Working proof",url:"https://example.test/repo",demo_url:"https://example.test/demo",sprint_id:42}},{id:101,uid:2,kind:"recruitment",created:1700000000,data:{target:100,stage:"Shortlisted",notes:"Private notes"}});inboxSprint="All";go("Submissions")');
assert(node('content').innerHTML.includes('Candidate inbox'));assert(node('content').innerHTML.includes('Test Builder'));assert(node('content').innerHTML.includes('Shortlisted'));assert(node('content').innerHTML.includes('openSubmission(100)'));assert(!node('content').innerHTML.includes('Private notes'));
evaljs('showSubmission({id:100,uid:1,name:"Test Builder",created:1700000000,data:{title:"API service",description:"<script>bad</script>",url:"https://example.test/repo",demo_url:"https://example.test/demo",documentation_url:"https://example.test/docs"},sprint:{id:42,title:"Build a service"},profile:{headline:"Developer",skills:"Python"},is_owner:true,is_builder:false,can_inspect_evidence:true,shared:true,evidence:[{data:{path:"demo.py",syntax:"Parse passed",lines:2,code:"<b>unsafe</b>",questions:["Explain design"]},answers:["Written answer"]}],hiring:{stage:"Shortlisted",feedback:"Good work",notes:"Private feedback",updated:1700000000}})');
assert(node('modal').innerHTML.includes('Open repository / project'));assert(node('modal').innerHTML.includes('Open live demo'));assert(node('modal').innerHTML.includes('Open documentation'));assert(node('modal').innerHTML.includes('Written answer'));assert(node('modal').innerHTML.includes('&lt;b&gt;unsafe&lt;/b&gt;'));assert(!node('modal').innerHTML.includes('<script>bad</script>'));assert(node('modal').innerHTML.includes('Private feedback'));
evaljs('editDecision(100)');assert(node('modal').innerHTML.includes('Private recruiter notes'));assert(node('modal').innerHTML.includes('Interview'));
assert.equal(evaljs('safeLink("javascript:alert(1)","Bad")'),'');
node('form').elements={sprint_id:node('picker')};
node('form').querySelector=()=>({before(){}});
vm.runInContext("document.createElement=()=>document.getElementById('auto-fields')",context);
evaljs('user.id=1;user.role="builder";newSubmission(42)');assert(node('modal').innerHTML.includes('Live demo URL'));assert(node('modal').innerHTML.includes('Keep private (assessors only)'));
console.log('PASS custom duration/limits, management controls, recruiter inbox, evidence inspector, hiring decision inputs and safe project links');
evaljs('user.id=1;user.role="builder";people=[{id:1,name:"Builder",role:"builder"},{id:2,name:"Recruiter",role:"recruiter"}];records.push({id:202,uid:2,kind:"post",name:"Recruiter",created:1700000000,data:{body:"Sample <photo>",photos:["abc","def"]}},{id:203,uid:2,kind:"portrait",name:"Recruiter",data:{photos:["xyz"]}},{id:204,uid:2,kind:"bio",data:{headline:"Talent Lead",location:"Mumbai"}});go("Home Feed")');
assert(node('content').innerHTML.includes('Sample &lt;photo&gt;'));assert(node('content').innerHTML.includes('/api/photo/abc'));
evaljs("switchStream('Following')");assert(!node('content').innerHTML.includes('Sample &lt;photo&gt;'));
evaljs('records.push({uid:1,kind:"follow",data:{target:2}});render(false)');assert(node('content').innerHTML.includes('Sample &lt;photo&gt;'));
evaljs("filterPeople('Mumbai')");assert(node('directory').innerHTML.includes('Talent Lead'));
evaljs("visit(2);changeProfileTab('Photos')");assert(node('content').innerHTML.includes('/api/photo/def'));assert(!node('content').innerHTML.includes('Edit profile'));
evaljs("lightbox(202,1)");assert(node('modal').innerHTML.includes('/api/photo/def'));
evaljs("go('My Profile');editBio()");assert(node('modal').innerHTML.includes('Current company or college'));
assert(evaljs("standing(1,[{id:2,score:110},{id:1,score:105},{id:3,score:105}])").includes('#2 '));
assert(evaljs("standing(1,[])").includes('Unranked'));
console.log('PASS member directory, profile access, photo album, following feed, rankings with ties, unranked state');
for(const role of ['builder','recruiter']){
 evaljs('user.role='+JSON.stringify(role)+';go("Home Feed");openAccount()');
 const shell=node('root').innerHTML,account=node('modal').innerHTML;
 const sidebar=shell.split('</aside>')[0],header=shell.split('<header class="top">')[1].split('</header>')[0],dock=shell.split('class="mobile-dock"')[1];
 assert.equal((sidebar.match(/data-page=/g)||[]).length,8);
 assert(sidebar.includes('Reputation'));
 for(const p of ['Home Feed','My Network','Opportunities','Messages']){
  assert(header.includes('data-jump="'+p+'"')&&dock.includes('data-jump="'+p+'"'));
  assert(!sidebar.includes('data-page="'+p+'"'));
 }
 for(const p of ['Settings','Help & Support','My Profile'])assert(account.includes("go('"+p+"')"));
 for(const p of pages){
  evaljs('go('+JSON.stringify(p)+')');
  assert((shell+account+node('content').innerHTML).includes("go('"+p+"')"),p);
  for(const [,code] of (node('content').innerHTML+node('root').innerHTML).matchAll(/onclick="([^"]+)"/g))new Function(code);
 }
}
console.log('PASS 8 sidebar links, top and mobile shortcuts, account options, all destinations and inline click syntax');

evaljs(`user.role='recruiter';sprintData=[{id:121,uid:user.id,data:{title:'App challenge'}}];
records=[{id:221,uid:2,kind:'submission',name:'Test <One>',data:{title:'Design',description:'Prototype',sprint_id:121}},{id:222,uid:3,kind:'submission',name:'Other',data:{title:'Build',description:'MVP',sprint_id:121}},{id:223,uid:4,kind:'submission',name:'Hidden',data:{sprint_id:999}}];
compareSet.add(221);compareSet.add(222);compareSet.add(223);comparison()`);
assert.match(node('modal').innerHTML,/Test &lt;One&gt;/);
assert.match(node('modal').innerHTML,/Other/);
assert.doesNotMatch(node('modal').innerHTML,/Hidden/);
evaljs(`user.role='builder';records=[{kind:'public',uid:user.id,id:221,data:{title:'Design',description:'Prototype'}},{kind:'bio',uid:user.id,id:222,data:{featured:'221',crop:'top'}}];memberId=0;editBio()`);
assert.match(node('modal').innerHTML,/Show verified skills/);
assert.match(evaljs('profilePage()'),/Featured project/);
assert.match(evaljs('cover(user.id)'),/50% 15%/);
console.log('PASS scoped comparison, portfolio feature and cover position');
const home=node('root');
evaljs('landing()');
assert.match(home.innerHTML,/class="kinetic">\s*<canvas aria-hidden="true"><\/canvas>\s*<header/);
assert.doesNotMatch(home.innerHTML,/toggleBrand|pause|Example profile/i);
function trails(w,h,t,light){
 const curves=[];
 const ctx=new Proxy({}, {get(_,key){
  if(String(key).includes('Gradient'))return ()=>({addColorStop(){}});
  return (...args)=>{
   for(const n of args)if(typeof n==='number')assert(Number.isFinite(n));
   if(key==='bezierCurveTo')curves.push(args);
  };
 }});
 evaljs('studioArt.paint')(ctx,w,h,t,.35,-.24,light);
 assert(curves.some(a=>a[4]>w));
 assert(curves.some(a=>a[0]<w*.2));
 return curves;
}
for(const [w,h] of [[320,720],[390,810],[800,948],[801,690],[1440,850],[2560,940]])
 for(const light of [true,false])assert.notDeepEqual(trails(w,h,1,light),trails(w,h,4,light));
console.log('PASS full-width motion, both themes, six screen sizes and no playback button');

evaljs("auth(false)");assert.match(node('modal').innerHTML,/Forgot password/);
evaljs("recovery()");assert.match(node('modal').innerHTML,/I have a code/);
evaljs("completeReset()");assert.match(node('modal').innerHTML,/Confirm new password/);
assert.match(node('root').innerHTML,/credence.svg/);
console.log('PASS reset entry points, confirmation and shared logo');
evaljs('newSprint()');
assert(node('modal').innerHTML.includes('Interactive website'));
assert(node('modal').innerHTML.includes('click #add'));
assert(evaljs("spec32({mode:'api',tests:presets32.api,criteria:[]})").includes('Read status'));
assert(evaljs("upload32({mode:'browser',tests:presets32.browser,criteria:[]})").includes('.html,.zip'));
assert(evaljs("badge31({data:{challenge:{state:'queued'}}})").includes('Queued for testing'));
assert(!evaljs("score31({sprint:{assessment:{version:32}},data:{challenge:{state:'running',filename:'x.py'}},is_owner:true})").includes('Score submission'));
assert(evaljs("score31({sprint:{assessment:{mode:'program',tests:presets32.program,criteria:[],version:32}},data:{challenge:{state:'tested',checks:[{label:'<x>',passed:true,points:600,max:600,note:'Matched',ms:2}],auto:600}},is_owner:true})").includes('&lt;x&gt;'));
console.log('PASS V32 recruiter templates, upload inputs, pending and completed reports');

evaljs("user.role='recruiter';user.runnable_assessments=false;newSprint()");
assert.match(node('modal').innerHTML,/Evidence review · no automated score/);
assert.doesNotMatch(node('modal').innerHTML,/Interactive website|Program · input and output|JSON API/);
assert.match(node('modal').innerHTML,/id="criteria-area" hidden disabled/);
assert.equal(evaljs("sprintStatus({assessment_available:false,data:{},open:true})"),"Testing paused");
console.log('PASS V33 public assessment choices and visible paused status');
