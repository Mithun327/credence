"""Only validation, queue and score persistence. Never run student code here."""
import base64, hashlib, json, re, secrets, time
from sprints import SprintError,lock
LANGS=('py','js','cpp','c','go','java','rb','php')
MODES=('program','browser','api')
def ensure(c):
    c.execute("""CREATE TABLE IF NOT EXISTS lab32(
      submission BIGINT PRIMARY KEY REFERENCES records(id), payload TEXT NOT NULL,
      state TEXT NOT NULL, lease TEXT, updated BIGINT NOT NULL, attempts INTEGER DEFAULT 0)""")
    c.execute('CREATE INDEX IF NOT EXISTS lab32_state ON lab32(state,updated)')

def need(ok,why):
    if not ok:raise SprintError(why)

def plan(data,criteria):
    mode=data['benchmark']
    try:tests=json.loads(data['suite'])
    except (ValueError,TypeError,KeyError,RecursionError):raise SprintError('Check your test plan JSON.')
    need(type(tests)==list and 1<=len(tests)<=12,'Add 1 to 12 tests.')
    names=set()
    for t in tests:
        need(type(t)==dict and all(isinstance(v,str) and len(v)<=2000 and '\x00' not in v for v in t.values()),'Each test must contain only short text fields.')
        name=t.get('name','').strip()
        need(1<=len(name)<=80 and name.casefold() not in names,'Give each test a unique name.')
        names.add(name.casefold())
        if mode=='program':
            need(set(t)=={'name','stdin','stdout'},'Each program test requires name, stdin and stdout.')
        if mode=='api':
            need(set(t)=={'name','method','path','body','status','json'} and t['method'] in ('GET','POST','PUT','PATCH','DELETE') and re.fullmatch(r'/[A-Za-z0-9_./?&=%+-]{0,250}',t['path']) and not t['path'].startswith('//') and re.fullmatch('[245][0-9]{2}',t['status']),'Check the method, local path, body, status and expected JSON.')
            try:
                json.loads(t['json'])
                if t['body']:json.loads(t['body'])
            except (ValueError,RecursionError):raise SprintError('Invalid API JSON.')
        if mode=='browser':
            need(set(t)=={'name','steps','expect'} and t['expect'].strip(),'Each flow needs a name, steps and visible expected text.')
            lines=t['steps'].splitlines()
            need(len(lines)<=10,'Use at most ten actions per flow.')
            for line in lines:
                need(re.fullmatch(r'(click #[a-zA-Z][\w-]{0,60}|fill #[a-zA-Z][\w-]{0,60} .{1,200}|reload)',line),'Actions must be click #id, fill #id value or reload.')
    need(len(json.dumps(tests))<=18000,'Shorten your test plan.')
    return dict(mode=mode,criteria=criteria,tests=tests,version=32)

def intake(s,data):
    mode=s['assessment']['mode']
    name=data.get('filename','')
    need(isinstance(name,str) and 0<len(name)<=130 and name.isprintable(),'Choose a file.')
    ext=name.rsplit('.',1)[-1].lower()
    allowed={'program':LANGS,'browser':('html','zip'),'api':('py','js')}
    need(ext in allowed[mode],'Wrong file type for this sprint.')
    try:raw=base64.b64decode(data.get('artifact',''),validate=True)
    except (ValueError,TypeError):raise SprintError('Unreadable upload.')
    need(0<len(raw)<=1048576,'Upload a file up to 1 MiB.')
    if ext!='zip':
        try:raw.decode('utf8')
        except UnicodeError:raise SprintError('Save your source as UTF-8.')
        need(b'\0' not in raw,'Use plain text source.')
    else:need(raw.startswith(b'PK\x03\x04'),'Select a ZIP of the built site.')
    return dict(state='queued',filename=name,ext=ext,digest=hashlib.sha256(raw).hexdigest())

def claim(c):
    now=int(time.time())
    from storage import MODE
    if MODE=='sqlite':c.execute('BEGIN IMMEDIATE')
    suffix=' FOR UPDATE SKIP LOCKED' if MODE=='postgres' else ''
    row=c.execute("SELECT * FROM lab32 WHERE state='queued' OR (state='running' AND updated<?) ORDER BY updated LIMIT 1"+suffix,(now-1200,)).fetchone()
    if not row:return
    token=secrets.token_hex(16)
    c.execute("UPDATE lab32 SET state='running',lease=?,updated=?,attempts=attempts+1 WHERE submission=?",(token,now,row['submission']))
    from recruitment import submission_row,sprint_row
    r,d=submission_row(c,row['submission'])
    s=json.loads(sprint_row(c,d['sprint_id'])['data'])
    d['challenge']['state']='running'
    c.execute("UPDATE records SET data=? WHERE id=?",(json.dumps(d),r['id']))
    c.commit()
    return dict(id=r['id'],token=token,payload=row['payload'],score=d['challenge'],plan=s['assessment'],attempt=row['attempts']+1)

def complete(c,job,checks,issue=''):
    from recruitment import submission_row
    r,d=submission_row(c,job['id'])
    sprint,_=lock(c,d['sprint_id'])
    row=c.execute('SELECT lease,state FROM lab32 WHERE submission=?',(r['id'],)).fetchone()
    if not row or row['state']!='running' or row['lease']!=job['token']:return False
    r,d=submission_row(c,job['id'])
    g=d['challenge']
    if issue:
        g.update(state='unassessed',issue=issue)
        if job['attempt']>=3:g['issue']+=' Retry limit reached.'
    else:
        count=len(job['plan']['tests'])*(2 if job['plan']['mode']=='browser' else 1)
        need(len(checks)==count and all(type(x['passed']) is bool for x in checks),'Incomplete test run.')
        for i,test in enumerate(checks):
            test['max']=600//count+int(i<600%count)
            test['points']=test['max'] if test['passed'] else 0
        g.update(state='tested',checks=checks,auto=sum(x['points'] for x in checks))
        g.pop('issue',None)
    now=int(time.time());g['tested']=now
    c.execute('UPDATE records SET data=? WHERE id=?',(json.dumps(d),r['id']))
    c.execute("UPDATE lab32 SET state=?,lease=NULL,updated=?,payload=CASE WHEN ?=1 THEN '' ELSE payload END WHERE submission=?",(g['state'],now,int(not issue or job['attempt']>=3),r['id']))
    c.commit()
    return True

def retry(c,u,target):
    from recruitment import submission_row
    r,d=submission_row(c,target)
    sid=d.get('sprint_id')
    need(sid and d.get('challenge'),'No challenge.')
    owner,_=lock(c,sid)
    if u['id']!=owner['uid']:raise SprintError('Only the sprint owner may retry.',403)
    r,d=submission_row(c,r['id'])
    old=c.execute("SELECT * FROM lab32 WHERE submission=?",(r['id'],)).fetchone()
    need(old and old['state']=='unassessed' and old['payload'] and old['attempts']<3,'Only infrastructure failures with attempts remaining can be retried.')
    c.execute("UPDATE lab32 SET state='queued',updated=? WHERE submission=?",(int(time.time()),r['id']))
    d['challenge'].update(state='queued')
    d['challenge'].pop('issue',None)
    c.execute('UPDATE records SET data=? WHERE id=?',(json.dumps(d),r['id']))
    return {'ok':True}
