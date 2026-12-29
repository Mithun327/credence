"""Owner-scoped recruiting workflow. Hiring decisions are not score assessments."""
import json
import time
from datetime import date
import sprints

STAGES=('New','Reviewing','Shortlisted','Interview','Selected','Not selected')

def submission_row(c,target):
    target=sprints.identifier(target)
    if target is None:raise sprints.SprintError('Submission not found.',404)
    r=c.execute("SELECT records.*,users.name FROM records JOIN users ON users.id=records.uid WHERE records.id=? AND kind='submission'",(target,)).fetchone()
    if not r:raise sprints.SprintError('Submission not found.',404)
    return r,sprints.read_json(r)

def sprint_row(c,target):
    target=sprints.identifier(target)
    if target is None:return None
    return c.execute("SELECT records.*,users.name FROM records JOIN users ON users.id=records.uid WHERE records.id=? AND kind='sprint'",(target,)).fetchone()

def owns_sprint(u,row):
    return bool(row and u['role']=='recruiter' and row['uid']==u['id'])

def target_records(c,kind,uid,target,key='target'):
    # Rows use their existing JSON storage. Limit to one candidate and record kind.
    return [r for r in c.execute("SELECT * FROM records WHERE kind=? AND uid=? ORDER BY id DESC",(kind,uid)) if sprints.identifier(sprints.read_json(r).get(key))==target]

def latest_decision(c,sprint,submission):
    if not sprint:return None
    rows=target_records(c,'recruitment',sprint['uid'],submission['id'])
    return rows[0] if rows else None

def shared(c,r,d):
    preferences=target_records(c,'sharing',r['uid'],r['id'])
    if preferences:return sprints.read_json(preferences[0]).get('share') is True
    return d.get('share_evidence') is True

def put_record(c,kind,uid,target,values):
    old=target_records(c,kind,uid,target)
    now=int(time.time())
    if old:c.execute("UPDATE records SET data=?,created=? WHERE id=?",(json.dumps(values),now,old[0]['id']))
    else:c.execute("INSERT INTO records(uid,kind,data,created) VALUES(?,?,?,?)",(uid,kind,json.dumps(values),now))

def decision(c,u,data):
    r,d=submission_row(c,data.get('target'))
    sid=sprints.identifier(d.get('sprint_id'))
    if not sid:raise sprints.SprintError('Independent projects do not have a challenge hiring pipeline.',403)
    sprint,_=sprints.lock(c,sid)
    if not owns_sprint(u,sprint):raise sprints.SprintError('Only the challenge owner can update hiring decisions.',403)
    stage=data.get('stage')
    if stage not in STAGES:raise sprints.SprintError('Select a valid hiring stage.')
    def optional(key):
        v=data.get(key,'')
        if not isinstance(v,str) or len(v)>4000:raise sprints.SprintError('Feedback and notes must be at most 4,000 characters.')
        return v.strip()
    values={'target':r['id'],'sprint_id':sid,'stage':stage,'feedback':optional('feedback'),'notes':optional('notes')}
    previous=latest_decision(c,sprint,r)
    old=sprints.read_json(previous) if previous else {}
    follow=data.get('follow_up',old.get('follow_up',''))
    if follow:
        try:
            if date.fromisoformat(follow).isoformat()!=follow:raise ValueError()
        except (TypeError,ValueError):raise sprints.SprintError('Choose a valid follow-up date.')
    if not isinstance(follow,str):raise sprints.SprintError('Invalid date.')
    trail=old.get('trail',[{'stage':old.get('stage','New'),'at':previous['created'] if previous else r['created']}])
    if stage!=trail[-1]['stage']:trail.append({'stage':stage,'at':int(time.time())})
    values.update(follow_up=follow,trail=trail[-50:])
    put_record(c,'recruitment',u['id'],r['id'],values)
    return {'ok':True,'notify':stage!=old.get('stage','New') or values['feedback']!=old.get('feedback','')}

def sharing(c,u,data):
    r,d=submission_row(c,data.get('target'))
    if u['role']!='builder' or r['uid']!=u['id']:raise sprints.SprintError('Only the submitting builder can change sharing.',403)
    sid=sprints.identifier(d.get('sprint_id'))
    if not sid:raise sprints.SprintError('Only linked sprint submissions have a challenge recruiter.')
    sprints.lock(c,sid)
    share=data.get('share')
    if not isinstance(share,bool):raise sprints.SprintError('Choose whether to share evidence.')
    put_record(c,'sharing',u['id'],r['id'],{'target':r['id'],'share':share})
    return {'ok':True}

def roster(c,u,target):
    sprint=sprint_row(c,target)
    if not sprint:raise sprints.SprintError('Sprint not found.',404)
    if not owns_sprint(u,sprint):raise sprints.SprintError('Only the challenge owner can view participants.',403)
    ids=sprints.members(c,sprint['id'])
    names={r['id']:r['name'] for r in c.execute("SELECT id,name FROM users WHERE role='builder'") if r['id'] in ids}
    submissions={}
    for r in c.execute("SELECT id,uid,data,created FROM records WHERE kind='submission' ORDER BY id DESC"):
        d=sprints.read_json(r)
        if sprints.identifier(d.get('sprint_id'))==sprint['id'] and r['uid'] not in submissions:submissions[r['uid']]=r
    decisions={}
    for r in c.execute("SELECT data FROM records WHERE kind='recruitment' AND uid=? ORDER BY id DESC",(u['id'],)):
        d=sprints.read_json(r)
        if sprints.identifier(d.get('sprint_id'))==sprint['id']:decisions.setdefault(sprints.identifier(d.get('target')),d.get('stage','New'))
    return [{'id':uid,'name':names[uid],'submission_id':submissions[uid]['id'] if uid in submissions else None,
             'stage':decisions.get(submissions[uid]['id'],'New') if uid in submissions else 'Not submitted'}
            for uid in sorted(names,key=lambda n:names[n].casefold())]

def detail(c,u,target,assessor=False):
    r,d=submission_row(c,target)
    sprint=sprint_row(c,d.get('sprint_id'))
    builder=r['uid']==u['id']
    owner=owns_sprint(u,sprint)
    if not (builder or owner or assessor):raise sprints.SprintError('Submission not found.',404)
    if not (owner or builder):d.pop('challenge',None)
    consent=shared(c,r,d) if sprint else False
    # Grant code and defence access only to builder, authorised assessor, or the
    # specific challenge owner when the builder has affirmatively shared it.
    evidence_allowed=builder or assessor or (owner and consent)
    evidence=[]
    if evidence_allowed:
        latest=target_records(c,'technical',r['uid'],r['id'])
        # Return latest evidence only; older records stay in the existing evidence lab.
        if latest:
            e=latest[0];ev=sprints.read_json(e)
            defence=target_records(c,'defence',r['uid'],e['id'],'evidence')
            if defence:
                details=sprints.read_json(defence[0])
                ev['questions']=details.get('questions',ev.get('questions',[]))
                ev['timing']={k:details.get(k) for k in ('elapsed','source','attempt')}
            evidence=[{'id':e['id'],'data':ev,'answers':sprints.read_json(defence[0]).get('answers',[]) if defence else []}]
    decision_row=latest_decision(c,sprint,r)
    hiring=None
    if decision_row and (owner or builder):
        dd=sprints.read_json(decision_row)
        hiring={'stage':dd.get('stage','New'),'feedback':dd.get('feedback',''),'updated':decision_row['created']}
        if owner:hiring.update(notes=dd.get('notes',''),follow_up=dd.get('follow_up',''),trail=dd.get('trail',[]))
    # Authorised assessors may inspect evidence across accounts but never private
    # hiring notes of a different company.
    bio=c.execute("SELECT data FROM records WHERE uid=? AND kind='bio' ORDER BY id DESC LIMIT 1",(r['uid'],)).fetchone()
    profile=sprints.read_json(bio) if bio else {}
    return {'id':r['id'],'uid':r['uid'],'name':r['name'],'created':r['created'],'data':d,
            'sprint':{'id':sprint['id'],'title':sprints.read_json(sprint).get('title','Sprint'),'recruiter':sprint['name'],'assessment':sprints.read_json(sprint).get('assessment')} if sprint else None,
            'profile':{k:profile.get(k,'') for k in ('headline','skills','education')},
            'is_owner':owner,'is_builder':builder,'shared':consent,'can_inspect_evidence':evidence_allowed,
            'evidence':evidence,'hiring':hiring}
