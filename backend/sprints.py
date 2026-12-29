"""Sprint domain rules. Existing records remain the source of truth."""
import json
import time
from urllib.parse import urlsplit
from storage import MODE

DOMAINS = ('Engineering','AI systems','Product design','Growth & strategy','Data & finance')
DIFFICULTIES = ('Beginner','Intermediate','Advanced','Expert')
MAX_CAPACITY = 500
MAX_DURATION_HOURS = 720
DEFAULT_DURATION_HOURS = 48

class SprintError(ValueError):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status=status

def text(data,key,minimum,maximum):
    value=data.get(key)
    if not isinstance(value,str) or not minimum<=len(value.strip())<=maximum:
        raise SprintError(f"{key.capitalize()} must be {minimum}–{maximum} characters.")
    return value.strip()

def identifier(value):
    if isinstance(value,bool):return None
    if isinstance(value,int):return value if 0<value<2**63 else None
    if isinstance(value,str) and value.isascii() and value.isdigit() and len(value)<20:
        n=int(value);return n if 0<n<2**63 else None
    return None

def duration_hours(value):
    n=identifier(value)
    if not n or n>MAX_DURATION_HOURS:raise SprintError('Duration must be a whole number from 1 to 720 hours.')
    return n

def capacity_value(value):
    n=identifier(value)
    if not n or n>MAX_CAPACITY:raise SprintError('Participant limit must be between 1 and 500.')
    return n

def publish(data,now=None):
    domain=data.get('domain'); difficulty=data.get('difficulty')
    capacity=capacity_value(data.get('capacity'))
    duration=duration_hours(data.get('duration_hours',DEFAULT_DURATION_HOURS))
    if domain not in DOMAINS:raise SprintError('Select a valid sprint domain.')
    if difficulty not in DIFFICULTIES:raise SprintError('Select a valid difficulty.')
    import challenge31
    return dict(assessment=challenge31.configure(data),title=text(data,'title',3,120),description=text(data,'description',20,5000),
                deliverables=text(data,'deliverables',10,3000),domain=domain,difficulty=difficulty,
                capacity=capacity,deadline=int(time.time() if now is None else now)+duration*3600,
                duration_hours=duration,enrollment_closed=False,format_version=2)

def deadline(data):
    # V12 challenges had no end date. Preserve their original open-ended behavior.
    return identifier(data.get('deadline'))

def active(data,now=None):
    end=deadline(data)
    return end is None or end>int(time.time() if now is None else now)

def read_json(row):
    value=json.loads(row['data'])
    return value if isinstance(value,dict) else {}

def lock(c, target):
    # All V13 writes for a sprint serialize on the same row/SQLite write transaction.
    if MODE=='sqlite':
        c.execute('BEGIN IMMEDIATE')
    row=c.execute("SELECT * FROM records WHERE id=? AND kind='sprint'"+(' FOR UPDATE' if MODE=='postgres' else ''),(target,)).fetchone()
    if not row:raise SprintError('Sprint not found.',404)
    return row,read_json(row)

def members(c,target):
    return {r['uid'] for r in c.execute("SELECT uid,data FROM records WHERE kind='join'") if identifier(read_json(r).get('target'))==target}

def assessment_available(s):
    import release
    return (s.get('assessment') or {}).get('version')!=32 or release.lab_enabled()

def join(c,u,data):
    target=identifier(data.get('target'))
    if not target:raise SprintError('Select a sprint.')
    _,s=lock(c,target)
    if not assessment_available(s):raise SprintError('Runnable assessments are paused in this deployment.',503)
    joined=members(c,target)
    if u['id'] in joined:raise SprintError('You have already joined this sprint.',409)
    if not active(s):raise SprintError('This sprint has ended.',409)
    if s.get('enrollment_closed') is True:raise SprintError('Enrollment is paused for this sprint.',409)
    capacity=identifier(s.get('capacity'))
    if capacity and len(joined)>=capacity:raise SprintError('This sprint is full.',409)
    return {'target':target,'title':s.get('title','Sprint')}

def project_url(data,key,required=False):
    raw=data.get(key)
    if not required and raw in (None,''):return None
    url=text(data,key,8,2048)
    try:
        parsed=urlsplit(url)
        valid=parsed.scheme in ('http','https') and parsed.hostname and parsed.username is None and parsed.password is None and not any(ch.isspace() or ord(ch)<32 for ch in url)
    except ValueError:valid=False
    if not valid:raise SprintError('Enter a valid HTTP or HTTPS project URL.')
    return url

def submission(c,u,data,upload=False):
    result={'title':text(data,'title',3,120),'description':text(data,'description',10,5000),'url':project_url(data,'url',True)}
    for field in ('demo_url','documentation_url'):
        url=project_url(data,field)
        if url:result[field]=url
    raw=data.get('sprint_id')
    if raw in (None,''):
        if upload:raise SprintError('Select a sprint.')
        return result
    target=identifier(raw)
    if not target:raise SprintError('Select a valid sprint.')
    _,s=lock(c,target)
    if u['id'] not in members(c,target):raise SprintError('Join the sprint before submitting.',403)
    if not active(s):raise SprintError('The submission deadline has passed.',409)
    if any(identifier(read_json(r).get('sprint_id'))==target for r in c.execute("SELECT data FROM records WHERE kind='submission' AND uid=?",(u['id'],))):
        raise SprintError('You already submitted work for this sprint. Add evidence in Verification.',409)
    result['sprint_id']=target
    if (s.get('assessment') or {}).get('version')==32:
        if not assessment_available(s):raise SprintError('Runnable assessments are paused in this deployment.',503)
        import lab32
        if not upload:raise SprintError('Attach your build to this submission.')
        result['challenge']=lab32.intake(s,data)
    elif upload:raise SprintError('Select a runnable sprint.')
    elif s.get('assessment'):
        import challenge31
        result['challenge']=challenge31.automatic(s,data)
    # Explicit student consent for the sprint owner's access to source/defence.
    share=data.get('share_evidence','no')
    if share not in ('yes','no'):raise SprintError('Select an evidence sharing preference.')
    result['share_evidence']=share=='yes'
    return result

def summaries(c,uid):
    rows=c.execute("SELECT records.*,users.name FROM records JOIN users ON records.uid=users.id WHERE kind='sprint' ORDER BY records.id DESC").fetchall()
    joined={};submitted={}
    for r in c.execute("SELECT id,uid,kind,data FROM records WHERE kind IN ('join','submission')"):
        d=read_json(r);target=identifier(d.get('target' if r['kind']=='join' else 'sprint_id'))
        if target is None:continue
        bucket=joined if r['kind']=='join' else submitted
        bucket.setdefault(target,set()).add(r['uid'])
    return [{'id':r['id'],'uid':r['uid'],'name':r['name'],'created':r['created'],
             'data':read_json(r),'participants':len(joined.get(r['id'],set())),
             'submissions':len(submitted.get(r['id'],set())),
             'joined':uid in joined.get(r['id'],set()),'submitted':uid in submitted.get(r['id'],set()),
             'open':active(read_json(r)),'assessment_available':assessment_available(read_json(r))} for r in rows]


def manage(c,u,data):
    target=identifier(data.get('target'))
    if not target:raise SprintError('Select a sprint.')
    row,current=lock(c,target)
    if u['role']!='recruiter' or u['id']!=row['uid']:raise SprintError('Only the sprint owner can manage it.',403)
    action=data.get('action')
    now=int(time.time());joined=members(c,target)
    if action=='edit':
        if joined:raise SprintError('Challenge requirements cannot change after someone joins. You can extend the deadline or change capacity.',409)
        if not active(current,now):raise SprintError('Extend the expired sprint before editing it.',409)
        domain=data.get('domain');difficulty=data.get('difficulty')
        if domain not in DOMAINS or difficulty not in DIFFICULTIES:raise SprintError('Select a valid domain and difficulty.')
        import challenge31
        if 'criteria' in data or 'benchmark' in data:current['assessment']=challenge31.configure(data)
        current.update(title=text(data,'title',3,120),description=text(data,'description',20,5000),
                       deliverables=text(data,'deliverables',10,3000),domain=domain,difficulty=difficulty)
    elif action=='capacity':
        capacity=capacity_value(data.get('capacity'))
        if capacity<len(joined):raise SprintError('Capacity cannot be lower than the current participant count.',409)
        current['capacity']=capacity
    elif action in ('pause','resume'):
        if action=='resume' and not active(current,now):raise SprintError('Extend the deadline before reopening enrollment.',409)
        current['enrollment_closed']=action=='pause'
    elif action=='extend':
        hours=duration_hours(data.get('hours'))
        old=deadline(current)
        new=max(old or now,now)+hours*3600
        if new>now+MAX_DURATION_HOURS*3600:raise SprintError('Deadline cannot be more than 30 days in the future.')
        current['deadline']=new
        current['last_deadline_change']=now
    else:raise SprintError('Select a valid sprint management action.')
    current['updated']=now
    c.execute("UPDATE records SET data=? WHERE id=?",(json.dumps(current),target))
    return {'ok':True,'deadline':current.get('deadline')}
