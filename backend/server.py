import gzip, challenge31, lab32
import defense26
from technical import inspect, import_repo
import os, sqlite3, json, secrets, hashlib, hmac, time, socket, logging
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from itertools import groupby
ROOT=Path(__file__).resolve().parent
DB=ROOT/'credence.db'
from storage import db, URL, MODE, SCHEMA
import analytics24, hub, updates, chat, sprints, recruitment, interviews, community, base64
from security import create_code, email_address, password_policy, hash_password, verify_password, session_key, token_digest, is_legacy_hash, email_enabled, email_required, send_token, limiter
import release
release.validate()
INTEGRITY_ERRORS=(sqlite3.IntegrityError,)
DB_FAILURES=()
if URL:
 import psycopg
 from psycopg_pool import PoolTimeout
 DB_FAILURES=(psycopg.OperationalError,PoolTimeout)
 INTEGRITY_ERRORS+=(psycopg.IntegrityError,)
with db() as c:
 c.executescript('CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,name TEXT,role TEXT,salt TEXT,pw TEXT); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER,expires INTEGER); CREATE TABLE IF NOT EXISTS records(id INTEGER PRIMARY KEY,uid INTEGER,kind TEXT,data TEXT,created INTEGER);')
with db() as c:
 c.executescript('CREATE INDEX IF NOT EXISTS records_uid_kind ON records(uid,kind); CREATE INDEX IF NOT EXISTS records_kind ON records(kind); CREATE INDEX IF NOT EXISTS sessions_uid ON sessions(uid);')
# Additive schema migration: old users and records are preserved.
with db() as c:
 c.executescript("CREATE TABLE IF NOT EXISTS account_security(uid BIGINT PRIMARY KEY, verified INTEGER NOT NULL DEFAULT 0); CREATE TABLE IF NOT EXISTS auth_codes(uid BIGINT NOT NULL, purpose TEXT NOT NULL, digest TEXT NOT NULL, expires BIGINT NOT NULL, PRIMARY KEY(uid,purpose));")
 c.execute('CREATE TABLE IF NOT EXISTS talent_saves(recruiter BIGINT REFERENCES users(id),builder BIGINT REFERENCES users(id),PRIMARY KEY(recruiter,builder))')
 c.execute('CREATE INDEX IF NOT EXISTS users_role_id29 ON users(role,id)')
 c.execute('CREATE INDEX IF NOT EXISTS records_member29 ON records(uid,kind,id)')
 lab32.ensure(c)
 defense26.create(c)
 interviews.create_schema(c)
 chat.create(c)
 hub.create(c)
 analytics24.create(c)
 c.execute("CREATE TABLE IF NOT EXISTS photos(token TEXT PRIMARY KEY,uid BIGINT REFERENCES users(id),jpeg TEXT NOT NULL)")
 c.execute("DELETE FROM sessions WHERE token NOT LIKE ?",("v11:%",))
 if MODE=="postgres":
  c.execute("REVOKE ALL ON SCHEMA credence_v10 FROM PUBLIC, anon, authenticated")
  for table in ("lab32","users","records","sessions","account_security","auth_codes","interviews","photos","talent_saves","challenges26","connections","direct_messages","message_reads",*hub.TABLES,"admin_events","analytics_start"):
   c.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
   c.execute(f"REVOKE ALL ON TABLE {table} FROM PUBLIC, anon, authenticated")
  c.execute("REVOKE ALL ON ALL SEQUENCES IN SCHEMA credence_v10 FROM PUBLIC, anon, authenticated")
if email_required() and not email_enabled():
 raise RuntimeError("Email verification is required but SMTP is not configured.")
def verified(c,uid):
 row=c.execute("SELECT verified FROM account_security WHERE uid=?",(uid,)).fetchone()
 return bool(row and row["verified"])
def trusted_assessor(c,u):
 return u["role"]=="recruiter" and (not email_required() or verified(c,u["id"])) and str(u["id"]) in {x.strip() for x in os.getenv("CREDENCE_ASSESSOR_IDS","").split(",") if x.strip()}
def issue_code(c,uid,email,purpose):
 token=create_code(c,uid,purpose)
 send_token(email,purpose,token)
 c.commit()
def consume_code(c,uid,purpose,code):
 if not isinstance(code,str) or len(code.strip())!=32:return False
 row=c.execute("DELETE FROM auth_codes WHERE uid=? AND purpose=? AND digest=? AND expires>? RETURNING uid",(uid,purpose,token_digest(code.strip().lower()),int(time.time()))).fetchone()
 return row is not None
RUBRIC={'depth':('Technical depth',250),'problem':('Problem solving',200),'quality':('Code quality and architecture',150),'originality':('Originality',150),'impact':('Real-world impact',100),'defence':('Technical defence',100),'consistency':('Professional consistency',50)}
LEVELS={'Beginner':(0.10,99),'Intermediate':(0.35,349),'Advanced':(0.65,649),'Expert':(0.85,799),'Exceptional':(1,1000)}
def score(c,uid):
 rows=c.execute("SELECT * FROM records WHERE uid=? AND kind IN ('submission','verification') ORDER BY id",(uid,)).fetchall()
 result=evaluate_score(rows)
 result['strengths']=evaluate_score(rows,True)
 # Reconstruct recent review outcomes under the same rubric used for ranking.
 reviews=[i for i,r in enumerate(rows) if r['kind']=='verification'][-12:]
 titles={r['id']:json.loads(r['data']).get('title','Project') for r in rows if r['kind']=='submission'}
 history=[]
 if reviews:
  last=evaluate_score(rows[:reviews[0]])['total']
  for i in reviews:
   row=rows[i]; review=json.loads(row['data'])
   total=result['total'] if i==reviews[-1] else evaluate_score(rows[:i+1])['total']
   history.append(dict(created=row['created'],title=titles.get(review.get('target'),'Project'),
                       status=review.get('status','Reviewed'),total=total,delta=total-last))
   last=total
 result['history']=history
 return result

def evaluate_score(rows,skills=False):
 submissions={r['id']:json.loads(r['data']) for r in rows if r['kind']=='submission'}
 latest={}
 for r in rows:
  if r['kind']=='verification':
   d=json.loads(r['data']);latest[d.get('target')]=d
 evidence={}
 for target,d in latest.items():
  if target not in submissions or d.get('status')!='Approved' or d.get('rubric_version')!=2:continue
  rubric=d['rubric']; level=d['difficulty']; factor,cap=LEVELS[level]
  if rubric['defence']<60 or rubric['originality']<60 or rubric['depth']<50:continue
  url=submissions[target].get('url','').strip().lower().rstrip('/').removesuffix('.git')
  if not url:continue
  vals={k:round(m*rubric[k]/100*factor) for k,(_,m) in RUBRIC.items()}
  candidate=(sum(vals.values()),vals,cap,rubric)
  if url not in evidence or candidate[0]>evidence[url][0]:evidence[url]=candidate
 # Best demonstrated evidence per category, not additive project counts.
 if skills:
  return [label for k,(label,_) in RUBRIC.items() if any(v[3][k]>=80 for v in evidence.values())]
 parts=[{'label':label,'points':max((v[1][k] for v in evidence.values()),default=0),'max':m,'note':'Best eligible assessed evidence; repeated submissions do not stack.'} for k,(label,m) in RUBRIC.items()]
 cap=max((v[2] for v in evidence.values()),default=0)
 # High ranks require independent validation, not self-registered recruiter approval.
 cap=min(cap,799)
 raw=sum(p['points'] for p in parts)
 if raw>cap:
  for p in parts:p['points']=p['points']*cap//raw
 return {'total':sum(p['points'] for p in parts),'max':1000,'parts':parts,'approved':len(evidence),'provisional':True,'cap':cap}
def leaderboard(c,shared=None):
 # Stream ordered groups through the same evaluator as the private score page.
 # Builders with no verification cannot rank, so skip their projects.
 rows=c.execute("""SELECT r.id, r.uid, r.kind, r.data, u.name FROM records r
                   JOIN users u ON u.id=r.uid AND u.role='builder'
                   WHERE r.kind IN ('submission','verification')
                   AND EXISTS (SELECT 1 FROM records v WHERE v.uid=r.uid AND v.kind='verification')
                   ORDER BY r.uid,r.id""")
 entries=[]
 for uid,group in groupby(rows,lambda row:row['uid']):
  items=list(group)
  total=evaluate_score(items)['total']
  if shared is not None and uid in shared:shared[uid]=evaluate_score(items,True)
  if total>0:entries.append({'id':uid,'name':items[0]['name'],'score':total})
 return sorted(entries,key=lambda item:(-item['score'],item['id']))

def talent29(c,uid,filters):
 # Bounded keyset scan. Do not fetch unrelated builders' projects or source.
 cursor=filters.get('after',0)
 minimum=filters.get('minimum',0)
 if type(cursor)!=int or not 0<=cursor<2**63 or type(minimum)!=int or not 0<=minimum<=1000:
  raise sprints.SprintError('Invalid search bounds.')
 scope=filters.get('scope','Everyone')
 if scope not in ('Everyone','Saved','My applicants','Shared strengths'):raise sprints.SprintError('Unknown filter.')
 def text(key):
  value=filters.get(key,'')
  if not isinstance(value,str) or len(value)>180:raise sprints.SprintError('Search terms must be under 181 characters.')
  return value.strip().casefold()
 query=text('query').replace(',',' ').split()
 location=text('location')
 extra=" AND s.builder IS NOT NULL" if scope=='Saved' else ""
 params=[uid,cursor,uid,uid]
 if scope=='My applicants':
  extra=""" AND EXISTS (SELECT 1 FROM records a JOIN records t ON t.id=json_extract(a.data,'$.sprint_id')
                        WHERE a.uid=u.id AND a.kind='submission' AND t.kind='sprint' AND t.uid=?)"""
  if MODE=='postgres':
   extra=extra.replace("t.id=json_extract(a.data,'$.sprint_id')","t.id::text=(a.data::jsonb->>'sprint_id')")
  params.append(uid)
 rows=c.execute("""SELECT u.id,u.name,b.data,s.builder FROM users u
  LEFT JOIN records b ON b.id=(SELECT MAX(id) FROM records WHERE uid=u.id AND kind='bio')
  LEFT JOIN talent_saves s ON s.builder=u.id AND s.recruiter=?
  WHERE u.role='builder' AND u.id>? AND NOT EXISTS (SELECT 1 FROM suspensions WHERE uid=u.id)
  AND NOT EXISTS (SELECT 1 FROM connections WHERE state='blocked' AND ((lo=? AND hi=u.id) OR (hi=? AND lo=u.id)))"""
  +extra+" ORDER BY u.id LIMIT 97",tuple(params)).fetchall()
 result=[]
 for offset in range(0,min(96,len(rows)),24):
  batch=rows[offset:offset+24]
  profiles={}
  for row in batch:
   b=json.loads(row['data'] or '{}')
   if location not in str(b.get('location','')).casefold():continue
   if scope=='Shared strengths' and b.get('show_strengths')!='yes':continue
   profiles[row['id']]=b
  if not profiles:continue
  history={}
  marks=','.join('?' for _ in profiles)
  for item in c.execute("SELECT uid,id,kind,data FROM records WHERE uid IN ("+marks+") AND kind IN ('submission','verification') ORDER BY uid,id",tuple(profiles)):
   history.setdefault(item['uid'],[]).append(item)
  for n,row in enumerate(batch):
   mid=row['id']
   if mid not in profiles:continue
   b=profiles[mid]
   items=history.get(mid,[])
   score_value=evaluate_score(items)['total'] if items else 0
   if score_value<minimum:continue
   shared=evaluate_score(items,True) if items and b.get('show_strengths')=='yes' else []
   if scope=='Shared strengths' and not shared:continue
   data={k:str(b.get(k) or '') for k in ('headline','company','location','skills')}
   words=' '.join([row['name'],data['headline'],data['company'],data['skills'],*shared]).casefold()
   if not all(t in words for t in query):continue
   result.append(dict(id=mid,name=row['name'],saved=row['builder'] is not None,score=score_value,strengths=shared,**data))
   if len(result)==18:return dict(items=result,after=mid if offset+n+1<len(rows) else None)
 return dict(items=result,after=rows[95]['id'] if len(rows)>96 else None)

def talent28(c,uid):
 return talent29(c,uid,{})['items']

def profile(c,u):
 return dict(u)|{'admin':hub.admin(u['id']),'google_enabled':bool(hub.google_id()),'linked':bool(c.execute('SELECT uid FROM identities WHERE uid=?',(u['id'],)).fetchone()),'email_verified':verified(c,u['id']),'email_enabled':email_enabled(),
                 'email_required':email_required(),'assessor':trusted_assessor(c,u),'runnable_assessments':release.lab_enabled()}

def people(c):
 counts={}
 for row in c.execute("SELECT data FROM records WHERE kind='follow'"):
  target=sprints.identifier(json.loads(row['data']).get('target'))
  counts[target]=counts.get(target,0)+1
 return [dict(r)|{'followers':counts.get(r['id'],0)} for r in c.execute("SELECT id,name,role FROM users ORDER BY name")]

def visible_records(c,u,can_assess=None):
 if can_assess is None:can_assess=trusted_assessor(c,u)
 extra=""
 if can_assess:extra=" OR kind IN ('submission','technical','defence')"
 elif u['role']=='recruiter':extra=" OR kind='submission'"
 rows=c.execute("""SELECT records.*,users.name FROM records JOIN users ON users.id=records.uid
                 WHERE uid=? OR kind IN ('sprint','job','public','post','comment','reaction','bio','portrait','banner')"""
                + extra + " ORDER BY records.id DESC",(u['id'],)).fetchall()
 own_sprints={r['id'] for r in rows if r['kind']=='sprint' and r['uid']==u['id']}
 result=[]
 for r in rows:
  data=json.loads(r['data'])
  if r['uid']!=u['id'] and not can_assess:
   if r['kind'] in ('technical','defence'):continue
   if r['kind']=='submission' and sprints.identifier(data.get('sprint_id')) not in own_sprints:continue
  if r['kind']=='submission' and r['uid']!=u['id'] and sprints.identifier(data.get('sprint_id')) not in own_sprints:data.pop('challenge',None)
  result.append(dict(r)|{'data':data})
 return result

def secure():
 return '; Secure' if os.environ.get('PUBLIC_ORIGIN','').startswith('https://') else ''
class Handler(SimpleHTTPRequestHandler):
 def list_directory(self,path):
  self.send_error(404)
 def setup(self):
  super().setup()
  if release.production():self.connection.settimeout(30)
 def login_session(self,c,uid):
  hub.active(c,uid)
  token=secrets.token_hex(32)
  c.execute('DELETE FROM sessions WHERE expires<=?',(int(time.time()),))
  c.execute('INSERT INTO sessions VALUES(?,?,?)',(session_key(token),uid,int(time.time()+86400*7)))
  c.commit()
  return self.reply({'ok':True},cookie=f'sid={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800'+secure())
 def __init__(self,*a,**k): super().__init__(*a,directory=str(ROOT.parent/'frontend'),**k)
 def end_headers(self):
  self.response_started=True
  self.send_header('Permissions-Policy','camera=(), microphone=(), geolocation=()')
  if release.production():self.send_header('Strict-Transport-Security','max-age=86400')
  self.send_header("X-Frame-Options","DENY");self.send_header("Referrer-Policy","strict-origin-when-cross-origin");self.send_header("X-Content-Type-Options","nosniff")
  self.send_header('Cache-Control','public, max-age=604800' if self.path.startswith('/fonts/') and self.path.endswith('.woff') else 'no-store');self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/client; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; img-src 'self' data: blob:; connect-src 'self' https://accounts.google.com/gsi/; frame-src https://accounts.google.com/gsi/; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");super().end_headers()
 def reply(self,data,status=200,cookie=None):
  raw=json.dumps(data,separators=(',',':')).encode()
  self.send_response(status)
  self.send_header('Content-Type','application/json')
  self.send_header('Vary','Accept-Encoding')
  # Only compress bulk lists. Leave authentication, recovery and token responses alone.
  bulk=self.path in ('/api/workspace','/api/people','/api/records','/api/feed','/api/talent','/api/leaderboard','/api/sprints')
  accepts=any(x.strip().lower()=='gzip' for x in self.headers.get('Accept-Encoding','').split(','))
  if bulk and accepts and len(raw)>=2048:
   raw=gzip.compress(raw,compresslevel=3)
   self.send_header('Content-Encoding','gzip')
  self.send_header('Content-Length',str(len(raw)))
  if cookie:self.send_header('Set-Cookie',cookie)
  self.end_headers(); self.wfile.write(raw)
 def user(self,c):
  token=next((v.strip()[4:] for v in self.headers.get('Cookie','').split(';') if v.strip().startswith('sid=')),''); return c.execute('SELECT users.id,name,email,role FROM users JOIN sessions ON users.id=sessions.uid WHERE token=? AND expires>? AND users.id NOT IN (SELECT uid FROM suspensions)',(session_key(token),int(time.time()))).fetchone() if token and len(token)==64 else None
 def unavailable(self,write=False):
  self.close_connection=True
  if getattr(self,'response_started',False):return
  reason=('Connection lost. Check whether the change was saved before trying again.'
          if write else 'Database temporarily unavailable. Please retry in a few seconds.')
  return self.reply({'error':reason},503)
 def do_GET(self):
  self.response_started=False
  for attempt in range(2):
   try:return self.read_request_data()
   except DB_FAILURES as exc:
    logging.warning('Database read interrupted (%s).',type(exc).__name__)
    if self.response_started or attempt or isinstance(exc,PoolTimeout):
     return self.unavailable()
    # The failed lease has exited. Recheck authentication on a fresh lease.
    time.sleep(.12)
 def read_request_data(self):
  if self.path=='/api/google_options':
   if not hub.google_id():return self.reply({'registration':release.signups()})
   if not limiter.allow((release.client_ip(self),'nonce'),40,300):return self.reply({'error':'Please wait.'},429)
   with db() as c:options=hub.challenge(c)
   return self.reply(dict(options,registration=release.signups()),cookie='gchallenge='+options['nonce']+'; HttpOnly; SameSite=Strict; Path=/api/google; Max-Age=600'+secure())
  if self.path=='/api/health':
   with db() as c: c.execute('SELECT 1').fetchone()
   if release.production():return self.reply({'ok':True,'version':'V33','runnable_assessments':release.lab_enabled()})
   return self.reply({'version':'V33','runnable_assessments':release.lab_enabled(),'database':MODE,'schema':SCHEMA if MODE=='postgres' else 'local','email_enabled':email_enabled()})
  if not self.path.startswith('/api/'): return super().do_GET()
  if self.path=='/api/events':
   with db() as c: account=self.user(c)
   if not account:return self.reply({'error':'Sign in required'},401)
   return updates.stream(self,account['id'])
  if not self.headers.get('Cookie'):return self.reply({'error':'Sign in required'},401)
  with db() as c:
   u=self.user(c)
   if not u:return self.reply({'error':'Sign in required'},401)
   if self.headers.get('X-Credence-Account',str(u['id']))!=str(u['id']):return self.reply({'error':'Account changed. Reload Credence.'},401)
   if self.path=='/api/activity':return self.reply({'alerts':hub.alerts(c,u['id']),'companies':hub.companies(c)})
   if self.path.startswith('/api/admin/'):
    if not hub.admin(u['id']):return self.reply({'error':'Administrator access required.'},403)
    period=self.path.removeprefix('/api/admin/')
    export=period.endswith('.xlsx')
    if export:period=period[:-5]
    if period not in ('7','30','90'):return self.reply({'error':'Choose 7, 30 or 90 days.'},400)
    snapshot=analytics24.summary(c,int(period))
    if export:
     from excel_report import workbook
     data=workbook(snapshot)
     self.send_response(200)
     self.send_header('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
     self.send_header('Content-Disposition',f'attachment; filename="credence-{period}d.xlsx"')
     self.send_header('Content-Length',str(len(data)))
     self.end_headers()
     return self.wfile.write(data)
    return self.reply(snapshot)
   if self.path=='/api/moderation':
    if not hub.admin(u['id']):return self.reply({'error':'Access denied.'},403)
    return self.reply(hub.queue(c,u['id']))
   if self.path.startswith('/api/sprint_participants/') or self.path.startswith('/api/submission_detail/'):
    try:
     target=self.path.rsplit('/',1)[-1]
     if self.path.startswith('/api/sprint_participants/'):return self.reply(recruitment.roster(c,u,target))
     return self.reply(recruitment.detail(c,u,target,trusted_assessor(c,u)))
    except sprints.SprintError as exc:return self.reply({'error':str(exc)},exc.status)
   if self.path.startswith('/api/photo/'):
    key=self.path.split('/')[-1]
    item=c.execute('SELECT jpeg FROM photos WHERE token=?',(key,)).fetchone()
    if not item:return self.reply({'error':'Unavailable'},404)
    raw=base64.b64decode(item['jpeg'])
    self.send_response(200);self.send_header('Content-Type','image/jpeg');self.send_header('Content-Length',str(len(raw)))
    self.send_header('Cross-Origin-Resource-Policy','same-origin');self.end_headers();self.wfile.write(raw);return
   if self.path=='/api/sprints':
    return self.reply(sprints.summaries(c,u['id']))
   if self.path=='/api/score':
    return self.reply(score(c,u['id']) if u['role']=='builder' else None)
   if self.path=='/api/leaderboard':return self.reply(leaderboard(c))
   if self.path=='/api/interviews':return self.reply(interviews.schedule(c,u['id']))
   if self.path.startswith('/api/inbox/'):
    parts=self.path.split('/')
    peer=sprints.identifier(parts[3])
    if not peer or peer==u['id'] or len(parts)!=5:return self.reply({'error':'Invalid conversation'},400)
    rows=chat.inbox(c,u['id'])
    last=next((r['last'] for r in rows if r['id']==peer),0)
    thread=chat.fetch(c,u['id'],peer) if str(last)!=parts[4] else None
    return self.reply({'rows':rows,'thread':thread})
   if self.path=='/api/inbox':return self.reply(chat.inbox(c,u['id']))
   if self.path.startswith('/api/thread/'):
    parts=self.path.split('/')
    try:return self.reply(chat.fetch(c,u['id'],parts[3],parts[4] if len(parts)>4 else None))
    except sprints.SprintError as exc:return self.reply({'error':str(exc)},exc.status)
   if self.path=='/api/talent':
    if u['role']!='recruiter':return self.reply({'error':'Recruiter access required'},403)
    return self.reply(talent28(c,u['id']))
   if self.path.startswith('/api/strengths/'):
    uid=sprints.identifier(self.path.split('/')[-1])
    if not uid:return self.reply({'error':'Invalid member'},400)
    b=c.execute("SELECT data FROM records WHERE uid=? AND kind='bio' ORDER BY id DESC LIMIT 1",(uid,)).fetchone()
    if not b or json.loads(b['data']).get('show_strengths')!='yes':return self.reply([])
    rows=c.execute("SELECT * FROM records WHERE uid=? AND kind IN ('submission','verification') ORDER BY id",(uid,)).fetchall()
    return self.reply(evaluate_score(rows,True))
   if self.path.startswith('/api/discussion/'):
    target=sprints.identifier(self.path.split('/')[-1])
    if not target:return self.reply({'error':'Invalid post'},400)
    rows=c.execute("""SELECT r.*,u.name FROM records r JOIN users u ON u.id=r.uid
        WHERE kind IN ('comment','reaction') AND json_extract(data,"$.target")=? ORDER BY r.id DESC""",(target,))
    return self.reply([dict(r)|{'data':json.loads(r['data'])} for r in rows])
   if self.path=='/api/feed':
    rows=c.execute("SELECT r.*,u.name FROM records r JOIN users u ON u.id=r.uid WHERE kind IN ('post','comment','reaction','portrait','banner','bio') ORDER BY r.id DESC")
    return self.reply([dict(r)|{'data':json.loads(r['data'])} for r in rows])
   if self.path=='/api/people':return self.reply(people(c))
   if self.path=='/api/me':return self.reply(profile(c,u))
   if self.path=='/api/records':return self.reply(visible_records(c,u))
   if self.path=='/api/workspace':
    account=profile(c,u)
    records=visible_records(c,u,account['assessor'])
    return self.reply({'user':account,'companies':hub.companies(c),'alerts':hub.alerts(c,u['id']),'inbox':chat.inbox(c,u['id']),'records':records,'people':people(c),
                       'sprints':sprints.summaries(c,u['id']),'interviews':interviews.schedule(c,u['id']),
                       'score':score(c,u['id']) if u['role']=='builder' else None})
   return self.reply({'error':'Not found'},404)
 def do_POST(self):
  self.response_started=False
  if release.production() and (self.headers.get('Origin')!=os.environ['PUBLIC_ORIGIN'] or self.headers.get_content_type()!='application/json'):
   return self.reply({'error':'Use the secure Credence site to continue.'},403)
  if self.headers.get('Origin') and self.headers['Origin']!=os.environ.get('PUBLIC_ORIGIN','http://'+self.headers.get('Host','')):return self.reply({'error':'Invalid origin'},403)
  try:
   n=int(self.headers.get('Content-Length',0));  
   if not 0<n<(11500000 if self.path=='/api/community' else 1550000 if self.path=='/api/submit_build' else 100000):return self.reply({'error':'Upload too large.'},413)
   d=json.loads(self.rfile.read(n))
   with db() as c:
    if self.path=='/api/google':
     if not self.headers.get('Origin') or not limiter.allow((release.client_ip(self),'google'),20,300):return self.reply({'error':'Google sign-in unavailable.'},403)
     cookie=next((v.strip().split('=',1)[1] for v in self.headers.get('Cookie','').split(';') if v.strip().startswith('gchallenge=')),'')
     uid=hub.google(c,d,cookie,self.user(c))
     return self.login_session(c,uid)
    if self.path in ('/api/register','/api/login','/api/reset_request','/api/reset'):
     if not limiter.allow((release.client_ip(self),self.path),20,300):return self.reply({'error':'Too many attempts. Wait five minutes.'},429)
     email=email_address(d['email'])
     if not limiter.allow((email,self.path),6,300):return self.reply({'error':'Too many attempts. Wait five minutes.'},429)
     if self.path=='/api/reset_request':
      if not email_enabled():return self.reply({'error':'Email recovery is unavailable. Contact the site administrator for a private reset code.'},503)
      row=c.execute("SELECT id,email FROM users WHERE email=?",(email,)).fetchone()
      if row:
       try: issue_code(c,row['id'],row['email'],'reset')
       except Exception:
        c.rollback();logging.warning("Password reset delivery failed")
      return self.reply({'ok':True,'message':'If an account exists, a reset code will be sent.'})
     if self.path=='/api/reset':
      # Accept a valid single-use code from email or the private operator tool.
      password_policy(d['password'])
      row=c.execute("SELECT id FROM users WHERE email=?",(email,)).fetchone()
      if not row or not consume_code(c,row['id'],'reset',d['code']):return self.reply({'error':'Invalid or expired code.'},400)
      salt,digest=hash_password(d['password'])
      c.execute("UPDATE users SET salt=?,pw=? WHERE id=?",(salt,digest,row['id']))
      c.execute("DELETE FROM sessions WHERE uid=?",(row['id'],))
      c.execute("DELETE FROM auth_codes WHERE uid=?",(row['id'],))
      c.commit();return self.reply({'ok':True})
     password=d['password']
     if self.path.endswith('register'):
      if release.signups()!='open':return self.reply({'error':'Password registration is closed during this beta.'},403)
      password_policy(password)
      name=d['name'].strip()
      assert 0<len(name)<=80 and d['role'] in ['builder','recruiter']
      salt,digest=hash_password(password)
      c.execute('INSERT INTO users(email,name,role,salt,pw) VALUES(?,?,?,?,?)',(email,name,d['role'],salt,digest))
     u=c.execute('SELECT * FROM users WHERE email=?',(email,)).fetchone()
     if self.path=='/api/register':analytics24.log(c,u['id'],'signup',u['id'])
     # Dummy hash for missing users to reduce timing differences.
     if not u:
      verify_password(password,'00'*16,'pbkdf2_sha256$600000$'+'00'*32)
      return self.reply({'error':'Invalid credentials'},401)
     if not verify_password(password,u['salt'],u['pw']):return self.reply({'error':'Invalid credentials'},401)
     if is_legacy_hash(u['pw']):
      salt,digest=hash_password(password)
      c.execute('UPDATE users SET salt=?,pw=? WHERE id=?',(salt,digest,u['id']))
     return self.login_session(c,u['id'])
    u=self.user(c)
    if not u:return self.reply({'error':'Sign in required'},401)
    if self.headers.get('X-Credence-Account',str(u['id']))!=str(u['id']):return self.reply({'error':'Account changed. Reload Credence.'},401)
    if self.path in ('/api/logout','/api/logout_all'):
     if self.path.endswith('_all'):c.execute('DELETE FROM sessions WHERE uid=?',(u['id'],))
     else:
      t=next((v.strip()[4:] for v in self.headers.get('Cookie','').split(';') if v.strip().startswith('sid=')),'')
      c.execute('DELETE FROM sessions WHERE uid=? AND token=?',(u['id'],session_key(t)))
     c.commit();return self.reply({'ok':True},cookie='sid=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict')
    if self.path in ('/api/verify_request','/api/verify_email'):
     if not email_enabled():return self.reply({'error':'Email delivery is not configured.'},503)
     if not limiter.allow((u['id'],self.path),5,300):return self.reply({'error':'Too many attempts. Wait five minutes.'},429)
     if self.path=='/api/verify_request':
      if verified(c,u['id']):return self.reply({'ok':True,'message':'Email already verified.'})
      try:issue_code(c,u['id'],u['email'],'verify')
      except Exception:
       c.rollback();return self.reply({'error':'Email delivery failed. Check SMTP configuration.'},503)
      return self.reply({'ok':True,'message':'Verification code sent.'})
     if not consume_code(c,u['id'],'verify',d['code']):return self.reply({'error':'Invalid or expired code.'},400)
     c.execute("INSERT INTO account_security(uid,verified) VALUES(?,1) ON CONFLICT(uid) DO UPDATE SET verified=1",(u['id'],))
     c.commit();return self.reply({'ok':True})
    if email_required() and not verified(c,u['id']) and self.path not in ('/api/password','/api/profile'):
     return self.reply({'error':'Verify your email in Settings before using this feature.'},403)
    if self.path=='/api/hub':
     if not limiter.allow((u['id'],'hub'),50,300):return self.reply({'error':'Please wait before trying again.'},429)
     if d.get('action')=='report' and not limiter.allow((u['id'],'report'),6,3600):return self.reply({'error':'Report limit reached.'},429)
     recipient=hub.manage(c,u,d)
     c.commit()
     if recipient:updates.notify('activity',recipient)
     return self.reply({'ok':True})
    if self.path=='/api/presence':
     if not limiter.allow((u['id'],'presence'),90,60):return self.reply({'error':'Slow down.'},429)
     lo,hi=chat.pair(u['id'],d.get('peer'))
     if not c.execute("SELECT lo FROM connections WHERE lo=? AND hi=? AND state='connected'",(lo,hi)).fetchone():
      return self.reply({'error':'Connection required.'},403)
     peer=hi if lo==u['id'] else lo
     if d.get('typing') is True:updates.notify('typing:'+str(u['id']),peer)
     return self.reply({'online':updates.online(peer)})
    if self.path=='/api/inbox':
     if d.get('action')=='request' and not limiter.allow((u['id'],'connect'),25,3600):return self.reply({'error':'Please wait before requesting more connections.'},429)
     if d.get('action')=='send' and not limiter.allow((u['id'],'send'),80,60):return self.reply({'error':'Please wait before sending more messages.'},429)
     saved=chat.change(c,u['id'],d)
     if d.get('action') in ('request','accept'):hub.alert(c,u['id'],int(d['peer']),d['action'],u['id'])
     c.commit()
     updates.notify('chat',u['id'],int(d['peer']))
     if d.get('fast') and d.get('action')=='send':return self.reply(saved)
     if d.get('fast') and d.get('action')=='read':return self.reply({'ok':True})
     return self.reply(chat.inbox(c,u['id']))
    if self.path=='/api/social':
     if not limiter.allow((u['id'],'social'),120,60):return self.reply({'error':'Wait a moment before trying again.'},429)
     record=community.interact(c,u,d)
     recipient=hub.social(c,u['id'],record)
     c.commit()
     updates.notify('discussion:'+str(int(d['target'])))
     if recipient:updates.notify('activity',recipient)
     return self.reply({'record':record})
    if self.path=='/api/community':
     if not limiter.allow((u['id'],'media'),30,300):return self.reply({'error':'Please wait before posting again.'},429)
     community.change(c,u,d);c.commit()
     if d.get('kind') in ('post','remove'):updates.notify('feed')
     return self.reply({'ok':True})
    if self.path=='/api/interviews':
     interviews.change(c,u,d)
     c.commit()
     return self.reply(interviews.schedule(c,u['id']))
    if self.path=='/api/talent':
     if u['role']!='recruiter':return self.reply({'error':'Recruiter access required'},403)
     if d.get('action')=='search':return self.reply(talent29(c,u['id'],d))
     target=sprints.identifier(d.get('target'))
     if not target or not isinstance(d.get('save'),bool):return self.reply({'error':'Invalid selection'},400)
     if d['save']:
      if not c.execute("SELECT id FROM users WHERE id=? AND role='builder' AND NOT EXISTS (SELECT 1 FROM suspensions WHERE uid=?) AND NOT EXISTS (SELECT 1 FROM connections WHERE lo=? AND hi=? AND state='blocked')",(target,target,min(target,u['id']),max(target,u['id']))).fetchone():return self.reply({'error':'Builder unavailable'},404)
      c.execute('INSERT INTO talent_saves(recruiter,builder) VALUES(?,?) ON CONFLICT DO NOTHING',(u['id'],target))
     else:c.execute('DELETE FROM talent_saves WHERE recruiter=? AND builder=?',(u['id'],target))
     c.commit()
     return self.reply({'ok':True})
    if self.path=='/api/retry_build':
     if not release.lab_enabled():return self.reply({'error':'Runnable assessments are paused in this deployment.'},503)
     result=lab32.retry(c,u,d.get('target'))
     c.commit()
     return self.reply(result)
    if self.path=='/api/submit_build':
     if not release.lab_enabled():return self.reply({'error':'Runnable assessments are paused in this deployment.'},503)
     if u['role']!='builder':return self.reply({'error':'Builder access required'},403)
     if not limiter.allow((u['id'],'build'),15,3600):return self.reply({'error':'Build submission limit reached.'},429)
     data=sprints.submission(c,u,d,upload=True)
     row=c.execute('INSERT INTO records(uid,kind,data,created) VALUES(?,?,?,?) RETURNING id',(u['id'],'submission',json.dumps(data),int(time.time()))).fetchone()
     c.execute('INSERT INTO lab32(submission,payload,state,updated) VALUES(?,?,?,?)',(row['id'],d['artifact'],'queued',int(time.time())))
     c.commit()
     return self.reply({'ok':True,'id':row['id']})
    if self.path=='/api/challenge_grade':
     result=challenge31.grade(c,u,d)
     sub,_=recruitment.submission_row(c,d['target'])
     recipient=hub.alert(c,u['id'],sub['uid'],'challenge_grade',sub['id'])
     c.commit()
     if recipient:updates.notify('activity',recipient)
     return self.reply(result)
    if self.path in ('/api/sprint_manage','/api/recruitment','/api/share_evidence'):
     fn={'/api/sprint_manage':sprints.manage,'/api/recruitment':recruitment.decision,'/api/share_evidence':recruitment.sharing}[self.path]
     result=fn(c,u,d)
     recipient=None
     if self.path=='/api/recruitment' and result.pop('notify',True):
      sub,_=recruitment.submission_row(c,d['target'])
      recipient=hub.alert(c,u['id'],sub['uid'],'hiring',sub['id'])
     c.commit()
     if recipient:updates.notify('activity',recipient)
     return self.reply(result)
    if self.path=='/api/profile':
     name=d['name'].strip(); assert 0<len(name)<=80; c.execute('UPDATE users SET name=? WHERE id=?',(name,u['id']));c.commit();return self.reply({'ok':True})
    if self.path=='/api/password':
     if not limiter.allow((u['id'],'password'),5,300):return self.reply({'error':'Too many attempts. Wait five minutes.'},429)
     old=c.execute('SELECT salt,pw FROM users WHERE id=?',(u['id'],)).fetchone()
     password_policy(d['password'])
     if not verify_password(d['current'],old['salt'],old['pw']):return self.reply({'error':'Incorrect current password'},400)
     salt,digest=hash_password(d['password']);c.execute('UPDATE users SET salt=?,pw=? WHERE id=?',(salt,digest,u['id']))
     c.execute('DELETE FROM sessions WHERE uid=?',(u['id'],))
     c.execute('DELETE FROM auth_codes WHERE uid=?',(u['id'],))
     c.commit();return self.reply({'ok':True},cookie='sid=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict')
    if self.path in ('/api/technical','/api/defence','/api/import_repo'):
     if u['role']!='builder':return self.reply({'error':'Builder account required'},403)
     target=int(d['target']); sub=c.execute("SELECT * FROM records WHERE id=? AND uid=? AND kind='submission'",(target,u['id'])).fetchone()
     if not sub:return self.reply({'error':'Submission not found'},404)
     if self.path=='/api/defence':
      if not limiter.allow((u['id'],'challenge'),30,300):return self.reply({'error':'Too many attempts. Wait five minutes.'},429)
      result=defense26.run(c,u['id'],d)
      c.commit()
      return self.reply(result)
     if not limiter.allow((u['id'],'source'),12,300):return self.reply({'error':'Too many imports. Wait five minutes.'},429)
     url=json.loads(sub['data']).get('url','')
     if self.path=='/api/import_repo':
      try: report=import_repo(url)
      except ValueError as e: return self.reply({'error':str(e)},400)
     else:
      report=inspect({'url':url,'path':d['path'],'code':d['code']})
      report['code']=d['code']
     kind='technical'
     report['target']=target
     def prints(item):
      return {item['fingerprint']}|{f['fingerprint'] for f in item.get('repository',{}).get('files',[]) if 'fingerprint' in f}
     fingerprints=prints(report)
     report['duplicate']=any(fingerprints.intersection(prints(json.loads(r['data']))) for r in c.execute("SELECT data FROM records WHERE kind='technical' AND uid<>?",(u['id'],)))
     c.execute('INSERT INTO records(uid,kind,data,created) VALUES(?,?,?,?)',(u['id'],kind,json.dumps(report),int(time.time())));c.commit();return self.reply({'ok':True})
    if self.path=='/api/records':
     kind=d['kind']; data=d['data']
     if not isinstance(data,dict):return self.reply({'error':'Invalid record.'},400)
     allowed=['join','submission','saved','application','public','ticket','message','settings'] if u['role']=='builder' else ['sprint','job','review','ticket','message','settings'];allowed += ['post','comment','reaction','bio','follow','bookmark']
     if kind not in allowed:return self.reply({'error':'This record type is unavailable.'},400)
     if kind=='sprint':data=sprints.publish(data)
     if kind=='join':data=sprints.join(c,u,data)
     if kind=='submission':data=sprints.submission(c,u,data)
     if kind in ['comment','reaction','bookmark']:
      assert c.execute("SELECT id FROM records WHERE id=? AND kind='post'",(int(data['target']),)).fetchone()
     if kind=='follow':
      assert int(data['target'])!=u['id'] and c.execute('SELECT id FROM users WHERE id=?',(int(data['target']),)).fetchone()
     if kind in ['follow','reaction','bookmark']:
      existing=c.execute('SELECT id FROM records WHERE uid=? AND kind=? AND json_extract(data,"$.target")=?',(u['id'],kind,int(data['target']))).fetchone()
      if existing:
       c.execute('DELETE FROM records WHERE id=?',(existing['id'],));c.commit();return self.reply({'ok':True})
     if kind=='post':data={'body':data.get('body')}
     if kind=='bio' and data.get('featured'):
      if not c.execute("SELECT id FROM records WHERE id=? AND uid=? AND kind='public'",(sprints.identifier(data['featured']),u['id'])).fetchone():
       return self.reply({'error':'Choose a project from your portfolio.'},400)
     if kind=='bio' and any(not isinstance(v,str) or len(v)>5000 for v in data.values()):raise sprints.SprintError('Check profile fields.')
     if kind=='bio':c.execute("DELETE FROM records WHERE uid=? AND kind='bio'",(u['id'],))
     if kind in ['post','comment']:assert isinstance(data.get('body'),str) and 0<len(data['body'].strip())<=5000
     if kind=='review':
      target=int(data['target']); r=c.execute("SELECT * FROM records WHERE id=? AND kind='submission'",(target,)).fetchone();assert r and r['uid']!=u['id']
      # Only locally authorised assessors can create scoring evidence.
      if not trusted_assessor(c,u):return self.reply({'error':'This recruiter is not an authorised assessor.'},403)
      if data['status']=='Approved':
       ev=c.execute("SELECT * FROM records WHERE uid=? AND kind='technical' AND json_extract(data,'$.target')=? ORDER BY id DESC LIMIT 1",(r['uid'],target)).fetchone()
       if not ev or not c.execute("SELECT id FROM records WHERE uid=? AND kind='defence' AND json_extract(data,'$.evidence')=?",(r['uid'],ev['id'])).fetchone():return self.reply({'error':'Source evidence and written defence required before approval'},400)
      assert data['status'] in ['Approved','Needs revision'] and data['difficulty'] in LEVELS
      rubric={k:int(data[k]) for k in RUBRIC};assert all(0<=v<=100 for v in rubric.values())
      assert len(data['notes'].strip())>=30
      data={'target':target,'status':data['status'],'difficulty':data['difficulty'],'notes':data['notes'],'rubric':rubric,'rubric_version':2,'reviewer':u['id']}
      data['receipt']=hashlib.sha256((r['data']+json.dumps(data,sort_keys=True)+str(time.time())).encode()).hexdigest()
      c.execute('INSERT INTO records(uid,kind,data,created) VALUES(?,?,?,?)',(r['uid'],'verification',json.dumps(data),int(time.time())))
     c.execute('INSERT INTO records(uid,kind,data,created) VALUES(?,?,?,?)',(u['id'],kind,json.dumps(data),int(time.time())));c.commit();return self.reply({'ok':True})
    return self.reply({'error':'Not found'},404)
  except sprints.SprintError as exc:return self.reply({'error':str(exc)},exc.status)
  except DB_FAILURES as exc:
   logging.warning('Database write interrupted (%s). No automatic replay.',type(exc).__name__)
   return self.unavailable(write=True)
  except INTEGRITY_ERRORS:return self.reply({'error':'Account already exists'},409)
  except (ValueError,KeyError,TypeError,AssertionError):return self.reply({'error':'Invalid request. Check the form and password requirements.'},400)
  except Exception as exc:
   logging.error('Request failed: %s',type(exc).__name__);return self.reply({'error':'Server operation failed. Check the server terminal.'},500)
class ExclusiveServer(ThreadingHTTPServer):
 allow_reuse_address=os.name!="nt"
 def server_bind(self):
  if hasattr(socket,'SO_EXCLUSIVEADDRUSE'):
   self.socket.setsockopt(socket.SOL_SOCKET,socket.SO_EXCLUSIVEADDRUSE,1)
  super().server_bind()
if __name__=='__main__':
 host=os.environ.get('HOST','127.0.0.1');port=int(os.environ.get('PORT','8000'))
 try:
  httpd=ExclusiveServer((host,port),Handler)
 except OSError:
  raise SystemExit("Port already in use. Stop the old Credence server or choose a different PORT.")
 print(f"Credence V32 | Database: {MODE} | Schema: {SCHEMA if MODE=='postgres' else 'local'} | http://{host}:{port}",flush=True)
 print("Email delivery: "+("enabled" if email_enabled() else "not configured"),flush=True)
 httpd.serve_forever()
