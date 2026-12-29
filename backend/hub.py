import analytics24
import os,time,secrets,hmac
from security import email_address,hash_password,token_digest
from sprints import SprintError,identifier

TABLES=('identities','google_challenges','companies','reports','alerts','suspensions')
def create(c):
    c.executescript("""
    CREATE TABLE IF NOT EXISTS identities(subject TEXT PRIMARY KEY,uid BIGINT UNIQUE REFERENCES users(id));
    CREATE TABLE IF NOT EXISTS google_challenges(digest TEXT PRIMARY KEY,expires BIGINT);
    CREATE TABLE IF NOT EXISTS companies(uid BIGINT PRIMARY KEY REFERENCES users(id),name TEXT,website TEXT,about TEXT,location TEXT,status TEXT);
    CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY,uid BIGINT REFERENCES users(id),target BIGINT REFERENCES users(id),reason TEXT,created BIGINT,status TEXT);
    CREATE TABLE IF NOT EXISTS suspensions(uid BIGINT PRIMARY KEY REFERENCES users(id));
    CREATE TABLE IF NOT EXISTS alerts(id INTEGER PRIMARY KEY,uid BIGINT REFERENCES users(id),actor BIGINT REFERENCES users(id),kind TEXT,target BIGINT,created BIGINT,seen INTEGER DEFAULT 0);
    CREATE INDEX IF NOT EXISTS alerts_user ON alerts(uid,id);
    CREATE INDEX IF NOT EXISTS challenge_expiry ON google_challenges(expires);
    """)
def admin(uid):
    return str(uid) in {x.strip() for x in os.getenv('CREDENCE_ADMIN_IDS','').split(',')}
def active(c,uid):
    if c.execute('SELECT uid FROM suspensions WHERE uid=?',(uid,)).fetchone():
        raise SprintError('Account suspended. Contact the administrator.',403)
def google_id():
    return os.getenv('GOOGLE_CLIENT_ID','').strip()
def challenge(c):
    nonce=secrets.token_urlsafe(32)
    now=int(time.time())
    c.execute('DELETE FROM google_challenges WHERE expires<=?',(now,))
    c.execute('INSERT INTO google_challenges VALUES(?,?)',(token_digest(nonce),now+600))
    c.commit()
    return {'client':google_id(),'nonce':nonce}
def validate(token):
    try:
        from google.oauth2 import id_token
        from google.auth.transport.requests import Request
        return id_token.verify_oauth2_token(token,Request(),google_id())
    except ValueError:raise SprintError('Google sign-in failed.',401)
    except Exception:raise SprintError('Google unavailable. Try again later.',503)
def google(c,d,cookie,current):
    if not google_id():raise SprintError('Google sign-in is disabled.',503)
    token=d.get('credential')
    if len(cookie)!=43 or not isinstance(token,str) or not 32<=len(token)<=12000:raise SprintError('Restart Google sign-in.',401)
    claim=validate(token)
    if not hmac.compare_digest(cookie,claim.get('nonce','')) or claim.get('email_verified') is not True or not claim.get('sub'):
        raise SprintError('Verified Google account required.',401)
    email=email_address(claim['email'])
    if not email.endswith('@gmail.com') and not claim.get('hd'):
        raise SprintError('Use Gmail or a managed Google Workspace account, or sign in with email.',403)
    if not c.execute('DELETE FROM google_challenges WHERE digest=? AND expires>? RETURNING digest',(token_digest(cookie),int(time.time()))).fetchone():
        raise SprintError('Sign-in expired. Reopen this dialog.',401)
    c.commit()
    sub=claim['sub']
    known=c.execute('SELECT uid FROM identities WHERE subject=?',(sub,)).fetchone()
    if d.get('link'):
        if not current or current['email']!=email or known:raise SprintError('Use a matching, unlinked Google account.',403)
        uid=current['id']
    elif known:
        active(c,known['uid'])
        return known['uid']
    else:
        if c.execute('SELECT id FROM users WHERE email=?',(email,)).fetchone():
            raise SprintError('Sign in with your password first and link Google in Settings.',409)
        import release
        if release.signups()=='closed' or (release.signups()=='google_beta' and email not in release.invited()):
            raise SprintError('New accounts are limited to invited beta members.',403)
        role=d.get('role')
        if role not in ('builder','recruiter'):raise SprintError('Use Get started to choose a role first.')
        salt,pw=hash_password(secrets.token_urlsafe(48))
        uid=c.execute('INSERT INTO users(email,name,role,salt,pw) VALUES(?,?,?,?,?) RETURNING id',
                      (email,(claim.get('name') or 'Member')[:80],role,salt,pw)).fetchone()['id']
        analytics24.log(c,uid,'signup',uid)
    c.execute('INSERT INTO identities(subject,uid) VALUES(?,?)',(sub,uid))
    c.execute('INSERT INTO account_security(uid,verified) VALUES(?,1) ON CONFLICT(uid) DO UPDATE SET verified=1',(uid,))
    return uid
def companies(c):
    return [dict(x) for x in c.execute("SELECT * FROM companies WHERE uid NOT IN (SELECT uid FROM suspensions) ORDER BY name")]
def alerts(c,uid):
    return [dict(x) for x in c.execute("""SELECT a.*,u.name FROM alerts a JOIN users u ON a.actor=u.id
        WHERE a.uid=? ORDER BY a.id DESC LIMIT 80""",(uid,))]
def alert(c,actor,uid,kind,target):
    if not uid or actor==uid:return
    if c.execute("SELECT lo FROM connections WHERE lo=? AND hi=? AND state='blocked'",tuple(sorted((actor,uid)))).fetchone():return
    c.execute("INSERT INTO alerts(uid,actor,kind,target,created) VALUES(?,?,?,?,?)",(uid,actor,kind,target,int(time.time())))
    return uid
def social(c,actor,record):
    if not record:return
    data=record['data']
    ref=data.get('reply_to') or data.get('comment') or data['target']
    row=c.execute('SELECT uid FROM records WHERE id=?',(ref,)).fetchone()
    if not row:return
    if record['kind']=='reaction':
        if c.execute("SELECT id FROM alerts WHERE actor=? AND target=? AND kind='reaction' AND created>?",(actor,data['target'],int(time.time())-120)).fetchone():return
        kind='reaction'
    else:kind='reply' if data.get('reply_to') else 'comment'
    return alert(c,actor,row['uid'],kind,data['target'])
def queue(c,uid):
    if not admin(uid):raise SprintError('Administrator access required.',403)
    return {'reports':[dict(x) for x in c.execute("SELECT r.*,u.name FROM reports r JOIN users u ON u.id=r.target WHERE r.status='Open' ORDER BY r.id DESC")],
            'companies':[dict(x) for x in c.execute("SELECT c.*,u.email FROM companies c JOIN users u ON u.id=c.uid WHERE status IN ('Pending','Verified') ORDER BY status")],
            'suspended':[dict(x) for x in c.execute('SELECT u.id,u.name FROM users u JOIN suspensions s ON s.uid=u.id')]}
def manage(c,u,d):
    from urllib.parse import urlsplit
    action=d.get('action')
    uid=u['id']
    target=identifier(d.get('target'))
    def field(k,n,minimum=1):
        x=d.get(k,'')
        if not isinstance(x,str) or not minimum<=len(x.strip())<=n or chr(0) in x:raise SprintError('Check '+k+' length.')
        return x.strip()
    if action=='read':
        c.execute('UPDATE alerts SET seen=1 WHERE uid=? AND id=?',(uid,target))
    elif action=='seen':
        c.execute('UPDATE alerts SET seen=1 WHERE uid=? AND id<=?',(uid,target))
    elif action=='company':
        if u['role']!='recruiter':raise SprintError('Recruiter access required.',403)
        website=field('website',300)
        url=urlsplit(website)
        if url.scheme!='https' or not url.hostname or url.username or url.password:raise SprintError('Use an HTTPS company website.')
        c.execute("""INSERT INTO companies(uid,name,website,about,location,status) VALUES(?,?,?,?,?,'Unverified')
         ON CONFLICT(uid) DO UPDATE SET name=excluded.name,website=excluded.website,about=excluded.about,location=excluded.location,status='Unverified'""",
         (uid,field('name',100),website,field('about',1600,10),field('location',100)))
    elif action=='verify':
        if not c.execute('SELECT uid FROM account_security WHERE uid=? AND verified=1',(uid,)).fetchone():raise SprintError('Verify your email in Settings first.',403)
        if not c.execute("UPDATE companies SET status='Pending' WHERE uid=? AND status IN ('Unverified','Declined') RETURNING uid",(uid,)).fetchone():raise SprintError('Save your company page first.')
    elif action=='report':
        if not target or uid==target or not c.execute('SELECT id FROM users WHERE id=?',(target,)).fetchone():raise SprintError('Choose another member.')
        c.execute("INSERT INTO reports(uid,target,reason,created,status) VALUES(?,?,?,?,'Open')",(uid,target,field('reason',1000,10),int(time.time())))
    else:
        if not admin(uid) or not target:raise SprintError('Administrator access required.',403)
        if action in ('Verified','Declined'):
            if target==uid:raise SprintError('Another administrator must review your request.',403)
            if not c.execute("UPDATE companies SET status=? WHERE uid=? AND status IN ('Pending','Verified') AND name=? AND website=? AND about=? AND location=? RETURNING uid",
                (action,target,d.get('name'),d.get('website'),d.get('about'),d.get('location'))).fetchone():raise SprintError('Refresh the review queue.')
            analytics24.log(c,uid,action,target)
            return alert(c,uid,target,'review',target)
        elif action=='restore':
            if not c.execute('DELETE FROM suspensions WHERE uid=? RETURNING uid',(target,)).fetchone():raise SprintError('Account already active.')
            analytics24.log(c,uid,action,target)
        elif action in ('dismiss','suspend'):
            row=c.execute("UPDATE reports SET status=? WHERE id=? AND status='Open' RETURNING target",(action,target)).fetchone()
            if not row:raise SprintError('Report already closed.')
            analytics24.log(c,uid,action,row['target'])
            if action=='suspend':
                if admin(row['target']):raise SprintError('Administrators require operator review.',403)
                c.execute('INSERT INTO suspensions(uid) VALUES(?) ON CONFLICT(uid) DO NOTHING',(row['target'],))
                c.execute('DELETE FROM sessions WHERE uid=?',(row['target'],))
        else:raise SprintError('Unknown action.')

