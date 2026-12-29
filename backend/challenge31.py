"""Challenge-only scores. No remote fetch, source execution or reputation writes."""
import json, secrets, time, hashlib
from html.parser import HTMLParser
import sprints as sp

def configure(data, previous=None):
    # Evidence-only challenges use the ordinary hiring workflow, with no
    # numeric automated score or claim of verification.
    if data.get('benchmark')=='manual':return None
    raw=data.get('criteria')
    if raw is None and previous:return previous
    raw=raw if raw is not None else 'Required features | 200\nUsability | 100\nProject explanation | 100'
    if not isinstance(raw,str) or len(raw)>1500:raise sp.SprintError('Check the review criteria.')
    rows=[]
    for line in raw.splitlines():
        if not line.strip():continue
        label,_,points=line.rpartition('|')
        label=label.strip(); points=points.strip()
        if not (2<=len(label)<=80 and '|' not in label and points.isascii() and points.isdigit() and len(points)<=3 and int(points)>0):
            raise sp.SprintError('Use one criterion per line, e.g. Checkout flow | 100.')
        rows.append(dict(label=label,max=int(points)))
    if not 1<=len(rows)<=8 or len({r['label'].casefold() for r in rows})!=len(rows) or sum(r['max'] for r in rows)!=400:
        raise sp.SprintError('Use 1–8 unique criteria totalling 400 points.')
    mode=data.get('benchmark','case')
    import lab32
    if mode in lab32.MODES:
        import release
        if not release.lab_enabled():raise sp.SprintError('Runnable assessments are not available in this deployment. Choose evidence review.',503)
        return lab32.plan(data,rows)
    if mode not in ('case','web'):raise sp.SprintError('Choose an assessment.')
    n=secrets.randbelow(31)+12 if mode=='web' else secrets.randbelow(1000000000)
    brief,items=questions(mode,n,data['domain'])
    return dict(mode=mode,criteria=rows,n=n,brief=brief,questions=[q for q,a in items])

def questions(mode,n,domain):
    if mode=='web':
        return ('Submit one static HTML page containing a form. Checks cover a named field, submit control, input labels, document title and language, viewport, script loading, required fields and input constraints. No scripts are run. Then answer two questions.',[
            (f'{n} users each load 3 uncached assets. How many asset requests?',3*n),
            (f'{n} forms arrive per minute. The server accepts {n-5} per minute. How many are queued after 4 minutes, starting empty?',20)])
    unit={'Engineering':'API requests','AI systems':'model predictions','Product design':'usability test sessions','Growth & strategy':'campaign visits','Data & finance':'payment records'}[domain]
    # Identical event log for everyone in a sprint. Keep the first entry per ID.
    import random
    rng=random.Random(n)
    rows=[(i,'AB'[i%2],rng.choice(('ok','ok','failed','invalid')),rng.randint(60,920)) for i in range(1,17)]
    rows[0]=(1,'B','ok',480)
    rows[1]=(2,'A','failed',510)
    rows[2]=(3,'B','invalid',90)
    rows += [(i,'AB'[i%2],'ok',120) for i in rng.sample(range(1,17),4)]
    entries=list(dict((r[0],r) for r in reversed(rows)).values())
    valid=[r for r in entries if r[2]!='invalid']
    ok=[r for r in valid if r[2]=='ok']
    times=sorted(r[3] for r in valid)
    log='\n'.join(', '.join(map(str,row)) for row in rows)
    return (f'Analyse this log of {unit}. Keep only the first occurrence of each ID. Exclude invalid entries from valid totals. All times are milliseconds.\nID, Group, Result, Time\n'+log,[
        ('How many unique IDs?',len(entries)),('How many valid entries?',len(valid)),('How many valid successes?',len(ok)),
        ('How many duplicate rows were dropped?',len(rows)-len(entries)),('How many unique invalid entries?',len(entries)-len(valid)),
        ('Slowest valid time in ms?',max(times)),('90th percentile of valid times in ms (nearest rank, round rank up)?',times[(9*len(times)-1)//10]),
        ('How many valid entries failed?',len(valid)-len(ok)),
        ('How many valid failures took over 500 ms?',sum(r[2]=='failed' and r[3]>500 for r in valid)),
        ('Success rate for group A among valid A entries, rounded down to a whole percent?',100*sum(r[1]=='A' for r in ok)//sum(r[1]=='A' for r in valid)),
        ('How many group B successes finished in 500 ms or less?',sum(r[1]=='B' and r[3]<=500 for r in ok))])

class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags=[];self.inside=False;self.fields=[];self.submit=False;self.title=False;self.in_title=False
    def handle_starttag(self,tag,attrs):
        d={k:v or '' for k,v in attrs}
        self.tags.append((tag,d))
        if tag=='form':self.inside=True
        if tag=='title':self.in_title=True
        kind=d.get('type','').lower()
        if not self.inside or 'disabled' in d:return
        if (tag=='button' and kind in ('','submit')) or (tag=='input' and kind=='submit'):self.submit=True
        if tag in ('input','select','textarea') and kind not in ('submit','hidden','reset','button'):
            self.fields.append(d)
    def handle_data(self,text):
        if self.in_title and text.strip():self.title=True
    def handle_endtag(self,tag):
        if tag=='form':self.inside=False
        if tag=='title':self.in_title=False
    def checks(self):
        tags=self.tags;fields=self.fields
        labels={d.get('for') for t,d in tags if t=='label' and d.get('for')}
        return [
          ('Named form field',any(d.get('name') for d in fields)),
          ('Submit control in a form',self.submit),
          ('Fields linked to labels or aria-label',bool(fields) and all(d.get('id') in labels or d.get('aria-label') for d in fields)),
          ('Nonempty page title',self.title),
          ('Document language',any(t=='html' and d.get('lang') for t,d in tags)),
          ('Device-width viewport',any(t=='meta' and d.get('name')=='viewport' and 'width=device-width' in d.get('content','').replace(' ','') for t,d in tags)),
          ('No blocking external scripts',all('async' in d or 'defer' in d or d.get('type')=='module' for t,d in tags if t=='script' and 'src' in d)),
          ('Required field',any('required' in d for d in fields)),
          ('Input type or constraint',any(d.get('type') in ('email','url','number') or any(d.get(k) for k in ('pattern','min','max','minlength','maxlength')) for d in fields))]

def automatic(s,data):
    plan=s['assessment'];web=plan['mode']=='web'
    _,items=questions(plan['mode'],plan['n'],s['domain'])
    checks=[];result={}
    if web:
        html=sp.text(data,'page_html',30,30000)
        page=Page()
        try:page.feed(html);page.close()
        except (ValueError,AssertionError):raise sp.SprintError('Check the HTML and try again.')
        if not page.fields:raise sp.SprintError('Include a form with an enabled input in your HTML.')
        checks=page.checks()
        result['digest']=hashlib.sha256(html.encode()).hexdigest()
    for i,(q,key) in enumerate(items):
        a=str(data.get('answer'+str(i),'')).strip()
        if not (a.isascii() and a.isdigit() and len(a)<=7):raise sp.SprintError('Complete each benchmark question with a whole number.')
        checks.append((q,int(a)==key))
    checks.append(('Valid submission fields, project URL format and deadline',True))
    result['checks']=[dict(label=q,points=50 if ok else 0) for q,ok in checks]
    result['auto']=sum(x['points'] for x in result['checks'])
    return result

def grade(c,u,data):
    import recruitment as rec
    r,d=rec.submission_row(c,data.get('target'))
    sid=sp.identifier(d.get('sprint_id'))
    if not sid or u['role']!='recruiter' or u['id']==r['uid']:raise sp.SprintError('Only the sprint owner can grade.',403)
    owner,s=sp.lock(c,sid)
    if owner['uid']!=u['id']:raise sp.SprintError('Only the sprint owner can grade.',403)
    r,d=rec.submission_row(c,r['id'])
    score=d.get('challenge')
    if not score or not s.get('assessment'):raise sp.SprintError('This submission has no challenge rubric.',409)
    if 'auto' not in score:raise sp.SprintError('Wait for completed tests.',409)
    if 'review' in score:raise sp.SprintError('Already scored. Refresh to see the result.',409)
    marks=data.get('marks');criteria=s['assessment']['criteria']
    if not isinstance(marks,list) or len(marks)!=len(criteria):raise sp.SprintError('Score every criterion.')
    rows=[]
    for spec,mark in zip(criteria,marks):
        if not isinstance(mark,dict) or type(mark.get('points'))!=int or not 0<=mark['points']<=spec['max']:
            raise sp.SprintError('Enter whole marks within each limit.')
        rows.append(dict(**spec,points=mark['points'],reason=sp.text(mark,'reason',10,500)))
    score.update(review=rows,reviewer=u['id'],graded=int(time.time()),total=score['auto']+sum(m['points'] for m in rows))
    c.execute("UPDATE records SET data=? WHERE id=? AND kind='submission'",(json.dumps(d),r['id']))
    return {'ok':True,'total':score['total']}
