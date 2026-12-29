let dashboard=null,adminRead=0,adminMetric='post',adminPeriod=30;
const metrics={submission:'Submissions',signup:'New accounts',post:'Posts',comment:'Comments',sprint:'Sprints published',join:'Sprint joins',job:'Jobs posted',public:'Portfolio projects'};
const auditActions={Verified:'Approved recruiter',Declined:'Declined or revoked verification',suspend:'Suspended account',restore:'Restored access',dismiss:'Dismissed report about'};
function resetAdmin(){adminRead++;dashboard=null;adminMetric='post';adminPeriod=30}
async function fetchAdmin(days=adminPeriod){
 if(!user?.admin||page!=='Admin dashboard')return;
 const el=$('admin-view'),v=++adminRead;
 if(!el)return;
 el.setAttribute('aria-busy','true');
 try{
  const data=await api('admin/'+days);
  if(v!==adminRead||page!=='Admin dashboard'||!user?.admin)return;
  adminPeriod=days;dashboard=data;paintAdmin()
 }catch(e){
  if(v!==adminRead)return;
  dashboard=null;el.innerHTML=`<section class="panel"><p>${esc(e.message)}</p>${btn('Retry','fetchAdmin()')}</section>`
 }finally{if(v===adminRead)el.setAttribute('aria-busy','false')}
}
function adminDay(day){return new Date(day+'T00:00:00Z').toLocaleDateString(undefined,{month:'short',day:'numeric',timeZone:'UTC'})}
function inspectDay(i){
 const point=dashboard?.series[i],label=$('admin-point');
 if(!point||!label)return;
 const cursor=$('a-cursor');
 if(cursor){cursor.style.left=((i+.5)*100/dashboard.days)+'%';cursor.style.bottom=point[adminMetric]===null?'0':(point[adminMetric]*100/Number(cursor.dataset.peak))+'%';cursor.hidden=point[adminMetric]===null}
 label.textContent=adminDay(point.day)+' · '+(point[adminMetric]??'Not tracked');
}
let chartType='line';
function trend(series,key,top){
 const values=series.map((r,i)=>r[key]===null?null:[(i+.5)*1000/series.length,200-r[key]*200/top]).filter(Boolean);
 if(!values.length)return '';
 const path='M'+values.map(pt=>pt.join(',')).join(' L');
 return `<svg class="a-trend" viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="blue-tide" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#467dff" stop-opacity=".52"/><stop offset="1" stop-color="#467dff" stop-opacity=".02"/></linearGradient></defs>
 <path class="a-fill" d="${path} L${values.at(-1)[0]},200 L${values[0][0]},200 Z" fill="url(#blue-tide)"/>
 <path class="a-stroke" pathLength="1" d="${path}" vector-effect="non-scaling-stroke" fill="none" stroke="#5284ff" stroke-width="3" stroke-linejoin="round"/></svg>`
}
function plotAdmin(key){
 if(!dashboard||!Object.hasOwn(metrics,key))return;
 adminMetric=key;
 const {series,current,previous,start,days}=dashboard,top=Math.max(1,...series.map(r=>r[key]||0));
 const diff=current[key]-previous[key],delta=previous[key]===null?'Tracking since '+new Date(start*1000).toLocaleDateString(undefined,{timeZone:'UTC'}):(diff>0?'+':'')+diff+' vs previous '+days+' days';
 $('admin-chart').innerHTML=`<div class="a-row"><div><strong class="a-number">${current[key].toLocaleString()}</strong> <small>${esc(delta)}</small></div><output id="admin-point"></output></div>
 <div class="a-bars ${chartType}" style="--days:${days}" role="group" aria-label="Daily ${metrics[key]}">
 ${chartType==='line'?trend(series,key,top):''}
 <em id="a-cursor" data-peak="${top}"></em>
 ${series.map((r,i)=>`<button style="--sequence:${i/series.length}" type="button" aria-label="${r.day} · ${r[key]??'Not tracked'}" onfocus="inspectDay(${i})" onpointerenter="inspectDay(${i})" onclick="inspectDay(${i})"><i style="height:${100*(r[key]||0)/top}%" class="${r[key]===null?'missing':r[key]?'':'zero'}"></i></button>`).join('')}
 ${!current[key]?'<span>No recorded activity for this period</span>':''}</div>
 <div class="a-row"><small>${adminDay(series[0].day)}</small><small>Daily · UTC</small><small>${adminDay(series.at(-1).day)}</small></div>`;
 inspectDay(series.length-1);
 const field=$('admin-chart').querySelector('.a-bars');
 if(field)field.onpointermove=e=>{const box=field.getBoundingClientRect();inspectDay(Math.max(0,Math.min(series.length-1,Math.floor((e.clientX-box.left)*series.length/box.width))))}
}
function paintAdmin(){
 const {counts:c,days,history,now}=dashboard,total=c.builders+c.recruiters;
 const members=[['Builders',c.builders],['Recruiters',c.recruiters]];
 $('admin-view').innerHTML=`<div class="a-row a-tools"><div class="a-period">${[7,30,90].map(n=>`<button aria-pressed="${n===days}" onclick="fetchAdmin(${n})">${n} days</button>`).join('')}</div>
 <div class="actions"><button class="secondary" onclick="fetchAdmin()">Refresh</button><button class="secondary" onclick="downloadActivity()">Export CSV</button><button onclick="downloadExcel(this)">Export Excel ↓</button></div></div>
 <div class="a-metrics">${[['Members',total,5],['Connections',c.connections,15],['Verified recruiters',c.verified,4],['Suspended accounts',c.suspended,16]].map(([label,n,icon],i)=>`<div style="--order:${i}"><div class="a-row"><small>${label}</small>${icons[icon]}</div><strong class="a-number" data-end="${n}">${n.toLocaleString()}</strong></div>`).join('')}</div>
 <div class="a-main"><section class="panel"><div class="a-row"><h3>Activity</h3><div class="a-mode">${['line','bars'].map(t=>`<button title="${t==='line'?'Line':'Bar'} chart" aria-label="${t==='line'?'Line':'Bar'} chart" aria-pressed="${t===chartType}" onclick="switchChart('${t}',this)"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2"><path d="${t==='line'?'M1 15 7 8 12 11 19 3':'M4 17V9 M10 17V3 M16 17V6'}"/></svg></button>`).join('')}</div><select aria-label="Activity metric" onchange="plotAdmin(this.value)">${Object.entries(metrics).map(([k,v])=>`<option value="${k}" ${adminMetric===k?'selected':''}>${v}</option>`).join('')}</select></div><div id="admin-chart"></div></section>
 <section class="panel a-split"><h3>Membership</h3><div class="a-breakdown"><div class="a-ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" fill="none" stroke="${total?'#d7476c':'var(--line)'}" stroke-width="11"/><circle class="ring-fill" cx="60" cy="60" r="50" fill="none" stroke="#497bff" stroke-width="11" pathLength="100" stroke-dasharray="${100*c.builders/(total||1)} 100"/></svg><b>${total?Math.round(100*c.builders/total)+'%':'—'}<small>Builders</small></b></div><div>
 ${members.map(([label,n])=>`<div class="a-row"><span>${label}</span><strong>${n.toLocaleString()}</strong></div>`).join('')}</div></div>
 <div class="a-queue"><h3>Review queue</h3><div class="a-row"><span>Recruiter requests</span><strong>${c.pending}</strong></div><div class="a-row"><span>Open reports</span><strong>${c.reports}</strong></div><button class="secondary" onclick="reviewQueue()">Manage reviews ↗</button></div></section></div>
 <section class="panel"><div class="a-row"><h3>Review history</h3><small>Latest 50 decisions · ${days} days</small></div>
 ${history.map(h=>`<article class="audit-item"><div><b>${esc(auditActions[h.action])}</b> · ${esc(h.member)} #${h.target}<small>By ${esc(h.reviewer)} #${h.actor}</small></div><time>${esc(new Date(h.created*1000).toLocaleString())}</time></article>`).join('')||'<p>No review decisions in this period.</p>'}</section>
 <small>Updated ${esc(new Date(now*1000).toLocaleTimeString())} · Totals show current counts. Activity includes today so far and excludes deleted records.</small>`;
 plotAdmin(adminMetric);
 if(!minimalMotion()&&typeof requestAnimationFrame==='function'){
  const numbers=$('admin-view').querySelectorAll('[data-end]'),start=performance.now();
  function count(t){
   const progress=1-Math.pow(1-Math.min(1,(t-start)/520),3);
   numbers.forEach(el=>{if(el.isConnected)el.textContent=Math.round(progress*Number(el.dataset.end)).toLocaleString()});
   if(progress<1&&!minimalMotion())requestAnimationFrame(count);
   else numbers.forEach(el=>el.textContent=Number(el.dataset.end).toLocaleString())
  }
  requestAnimationFrame(count)
 }
}
function switchChart(type,button){
 chartType=type;for(const el of button.parentElement.children)el.setAttribute('aria-pressed',String(el===button));plotAdmin(adminMetric)
}
async function downloadExcel(button){
 if(!user?.admin||!dashboard)return;
 const id=user.id,days=dashboard.days,session=mailSession;
 button.disabled=true;button.textContent='Preparing…';
 try{
  const response=await fetch('/api/admin/'+days+'.xlsx',{headers:{'X-Credence-Account':String(id)}});
  if(!response.ok)throw Error('Could not export. Refresh and try again.');
  const blob=await response.blob();
  if(session!==mailSession||user?.id!==id)return;
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='Credence-'+days+'d.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
 }catch(e){toast(e.message)}
 finally{button.disabled=false;button.textContent='Export Excel ↓'}
}
function downloadActivity(){
 if(!dashboard||!user?.admin)return;
 const keys=Object.keys(metrics);
 const lines=[['date_utc',...keys].join(','),...dashboard.series.map(r=>[r.day,...keys.map(k=>r[k])].join(','))];
 const url=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/csv'}));
 const a=document.createElement('a');a.href=url;a.download='credence-activity-'+dashboard.series.at(-1).day+'-'+dashboard.days+'d.csv';a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000)
}
