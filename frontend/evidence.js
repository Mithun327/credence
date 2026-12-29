function audit26(ev,timing){
 const repo=ev.repository,h=repo?.history
 return `<div class="audit26">
 <strong>${esc(ev.path)}</strong><p>${esc(ev.syntax)} · ${ev.lines} lines${ev.functions!=null?' · '+ev.functions+' functions':''}</p>
 ${ev.todos!=null?`<small>${ev.todos} TODO/FIXME markers · ${ev.long_lines} lines over 120 characters</small>`:''}
 ${repo?`<div class="stats26">${[[repo.files.length,'Files sampled'],[repo.test_files??'—','Test paths'],[h?.commits??'—','Recent commits'],[h?.days??'—','Active dates']].map(([n,l])=>`<div><strong>${n}</strong><small>${l}</small></div>`).join('')}</div>
 <details><summary>Commit ${esc(repo.commit.slice(0,8))} · ${repo.eligible_files} eligible files${repo.tree_truncated?' (partial tree)':''}</summary>
 <p>${h?esc(h.accounts+' linked accounts · '+h.top.map(([name,n])=>name+' ('+n+')').join(', ')):'Commit history unavailable'}</p>
 ${repo.files.map(f=>`<p>${esc(f.path)} · ${esc(f.syntax)}</p>`).join('')}</details>`:'<p>Manually attached · repository history unavailable</p>'}
 <p>${ev.duplicate?'Source overlap detected. Check for shared starter code before drawing conclusions.':'No matching source found at intake.'}</p>
 ${timing?.elapsed?`<strong>${esc(timing.source)} · Attempt ${timing.attempt}</strong><p>Response times · ${timing.elapsed.map(n=>n+'s').join(' / ')}</p>`:''}</div>`
}
function technicalPage(recruiter){
 if(recruiter&&!user.assessor)return `<section class="panel"><h3>Candidate evidence</h3><p>Open a submission to read evidence a builder has shared with you.</p>${btn('Open candidate inbox',"go('Submissions')")}</section>`
 const subs=recruiter?all('submission'):own('submission')
 return `<section class="panel"><small>TECHNICAL VERIFICATION</small><h2>Evidence lab</h2>
 <p>${recruiter?'Review the source and interview together.':'Import a public GitHub project or attach one source file. Answer a rotating opening question and a follow-up based on your response. You have three minutes each.'} Only an authorised review can award points. Source matches and commit counts cannot prove authorship.</p>
 ${subs.map(r=>{
 const ev=all('technical').find(x=>x.data.target===r.id),d=ev&&all('defence').find(x=>x.data.evidence===ev.id)
 return `<article class="case26"><small>${d?'Ready for review':ev?'Interview pending':'Awaiting source'}</small><h3>${esc(r.data.title)}</h3>
 ${ev?audit26(ev.data,d?.data):''}
 <div class="actions">${ev?btn(d?'View answers':'Inspect source',`inspectEvidence(${ev.id})`):''}
 ${recruiter?btn('Assess',`review(${r.id})`):(ev&&!d?btn('Open interview',`defend(${r.id},${ev.id})`):'')+
 `<button class="secondary" onclick="importGitHub(${r.id},this)">Import GitHub</button><button class="secondary" onclick="attachSource(${r.id})">Attach source</button>`}</div></article>`
 }).join('')||'<p>No submissions yet.</p>'}${!recruiter?btn('Go to submissions',"go('Submissions')"):''}</section>`
}
function inspectEvidence(id){
 const ev=records.find(r=>r.id===id).data,d=all('defence').find(r=>r.data.evidence===id)?.data
 $('modal').innerHTML=`<section class="panel session26"><header><h2>Source evidence</h2><button onclick="closeModal()">Close</button></header>
 ${audit26(ev,d)}<details ${d?'':'open'}><summary>Source text</summary><pre>${esc(ev.code)}</pre></details>
 ${(d?.questions||ev.questions||[]).map((q,i)=>`${d?.angles?`<small>${esc(d.angles[i])} · ${esc(d.sources[i])}</small>`:""}<h3>${esc(q)}</h3><p style="white-space:pre-wrap">${esc(d?.answers[i]||'Not answered')}</p>`).join('')}</section>`;showModal()
}
function defend(target,evidence){
 const ev=records.find(r=>r.id===evidence).data
 $('modal').innerHTML=`<section class="panel session26"><header><h2>Technical interview</h2><button class="secondary" onclick="closeModal()">Close</button></header><div id="round26"></div></section>`;showModal()
 const area=$('round26'),version=modalVersion
 let timer
 const current=()=>version===modalVersion&&area.isConnected
 function intro(expired){
  area.innerHTML=`<small>${esc(ev.path)}</small><h3>${expired?'Time expired':'Adaptive interview · 3 minutes each'}</h3>
  <p>${expired?'Restarting replaces unfinished answers. The attempt number stays visible to reviewers.':'The timer continues if you close this window. Reopen to resume. Only submitted answers are saved. Both answers go to review together.'}</p>
  <p>Your first answer shapes the second question. A local model, if enabled, receives a short excerpt. Leave out secrets and personal details.</p>
  <button>${expired?'Restart interview':'Start or resume'}</button>`
  area.querySelector('button').onclick=()=>send({action:'start',restart:expired})
 }
 async function send(data){
  const button=area.querySelector('button')
  button.disabled=true;const label=button.textContent;button.textContent=data.action==='start'?'Preparing…':area.querySelector('progress')&&label==='Next question'?'Preparing follow-up…':'Submitting…'
  try{
   const s=await api('defence',{target,evidence,...data})
   if(!current())return
   clearInterval(timer)
   if(s.done){closeModal();toast('Interview submitted for review');records=await api('records');render(false);return}
   if(s.expired){intro(true);return}
   area.innerHTML=`<div class="clock26"><small>${esc(s.source)} · Attempt ${s.attempt}</small><strong></strong></div><progress max="180"></progress>
    <small>0${s.number} / 02 · ${s.number===1?"OPENING":"FOLLOW-UP"} · ${esc(s.angle)}</small><h3>${esc(s.question)}</h3>
    <details><summary>${esc(ev.path)}</summary><pre>${esc(ev.code)}</pre></details>
    <textarea aria-label="Your answer" maxlength="4000" rows="6" placeholder="Explain your reasoning…"></textarea>
    <div class="clock26"><small>20–4,000 characters</small><button>${s.number===1?'Next question':'Submit interview'}</button></div>`
   const input=area.querySelector('textarea'),next=area.querySelector('button'),end=Date.now()+s.remaining*1000
   input.focus()
   next.onclick=()=>input.value.trim().length<20?toast('Write at least 20 characters.'):send({action:'answer',answer:input.value,version:s.version})
   function tick(){
    if(!current()){clearInterval(timer);return}
    const t=Math.max(0,Math.ceil((end-Date.now())/1000))
    area.querySelector('strong').textContent=Math.floor(t/60)+':'+String(t%60).padStart(2,'0')
    area.querySelector('progress').value=t
    if(!t&&!next.disabled){clearInterval(timer);intro(true)}
   }
   timer=setInterval(tick,250);tick()
  }catch(e){button.disabled=false;button.textContent=label;toast(e.message)}
 }
 intro(false)
}
