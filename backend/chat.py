"""Direct messages: the signed-in account is always one side of a pair."""
import time
from storage import MODE
from sprints import SprintError, identifier

def create(c):
    c.executescript("""
        CREATE TABLE IF NOT EXISTS connections(
          lo BIGINT REFERENCES users(id), hi BIGINT REFERENCES users(id),
          actor BIGINT NOT NULL, state TEXT NOT NULL, updated BIGINT NOT NULL,
          last_id BIGINT DEFAULT 0, low_unread INTEGER DEFAULT 0, high_unread INTEGER DEFAULT 0,
          PRIMARY KEY(lo,hi), CHECK(lo<hi));
        CREATE INDEX IF NOT EXISTS connections_hi ON connections(hi);
        CREATE TABLE IF NOT EXISTS direct_messages(
          id INTEGER PRIMARY KEY, lo BIGINT NOT NULL, hi BIGINT NOT NULL,
          sender BIGINT NOT NULL, body TEXT NOT NULL, sent BIGINT NOT NULL,
          nonce TEXT NOT NULL, UNIQUE(sender,nonce), FOREIGN KEY(lo,hi) REFERENCES connections(lo,hi));
        CREATE TABLE IF NOT EXISTS message_reads(
          reader BIGINT REFERENCES users(id), peer BIGINT REFERENCES users(id),
          through_id BIGINT NOT NULL, PRIMARY KEY(reader,peer));
        CREATE INDEX IF NOT EXISTS dm_pair ON direct_messages(lo,hi,id);
    """)

def pair(uid,peer):
    peer=identifier(peer)
    if not peer or peer==uid:raise SprintError('Choose another member.')
    return tuple(sorted((uid,peer)))

def relation(r,uid):
    if r['state']=='pending':return 'sent' if r['actor']==uid else 'received'
    if r['state']=='blocked' and r['actor']!=uid:return 'unavailable'
    return r['state']

def inbox(c,uid):
    rows=c.execute("""SELECT p.*, COALESCE(seen.through_id,0) AS seen, u.id AS peer, u.name, u.role, m.sender, substr(m.body,1,120) AS preview
        FROM connections p JOIN users u ON u.id=CASE WHEN p.lo=? THEN p.hi ELSE p.lo END
        LEFT JOIN direct_messages m ON m.id=p.last_id
        LEFT JOIN message_reads seen ON seen.reader=u.id AND seen.peer=?
        WHERE (p.lo=? OR p.hi=?) AND (p.state<>'none' OR p.last_id>0)
        ORDER BY p.updated DESC,p.last_id DESC,u.id""",(uid,uid,uid,uid))
    return [dict(id=r['peer'],name=r['name'],role=r['role'],state=relation(r,uid),updated=r['updated'],
                 last=r['last_id'],seen=r['seen'],preview=r['preview'] or '',mine=r['sender']==uid,
                 unread=r['low_unread' if uid==r['lo'] else 'high_unread']) for r in rows]

def fetch(c,uid,peer,before=None):
    keys=pair(uid,peer)
    sql='SELECT id,sender,body,sent FROM direct_messages WHERE lo=? AND hi=?'
    if before:
        if not identifier(before):raise SprintError('Invalid cursor.')
        sql+=' AND id<?'
        keys+= (identifier(before),)
    rows=c.execute(sql+' ORDER BY id DESC LIMIT 51',keys).fetchall()
    return {'items':[dict(x) for x in reversed(rows[:50])],'more':len(rows)>50}

def change(c,uid,d):
    keys=pair(uid,d.get('peer'))
    lo,hi=keys
    actor=d.get('action')
    now=int(time.time())
    if MODE=='sqlite':c.execute('BEGIN IMMEDIATE')
    lock=' FOR UPDATE' if MODE=='postgres' else ''
    if actor in ('request','block'):
        if not c.execute('SELECT id FROM users WHERE id=?',(hi if uid==lo else lo,)).fetchone():
            raise SprintError('Member unavailable.',404)
        c.execute("""INSERT INTO connections(lo,hi,actor,state,updated) VALUES(?,?,?,'none',?)
                     ON CONFLICT(lo,hi) DO NOTHING""",(*keys,uid,now))
    row=c.execute('SELECT * FROM connections WHERE lo=? AND hi=?'+lock,keys).fetchone()
    if not row:raise SprintError('Connect with this member first.',403)
    status=relation(row,uid)
    if actor=='read':
        field='low_unread' if uid==lo else 'high_unread'
        if status=='connected' and row[field] and row['last_id']==identifier(d.get('last')):
            c.execute('''INSERT INTO message_reads(reader,peer,through_id) VALUES(?,?,?)
                         ON CONFLICT(reader,peer) DO UPDATE SET through_id=excluded.through_id''',
                      (uid,hi if uid==lo else lo,row['last_id']))
            c.execute(f'UPDATE connections SET {field}=0 WHERE lo=? AND hi=?',keys)
        return
    if actor=='send':
        if status!='connected':raise SprintError('An accepted connection is required.',403)
        body=d.get('body')
        nonce=d.get('nonce')
        if not isinstance(body,str) or not 1<=len(body.strip())<=4000 or '\x00' in body:
            raise SprintError('Enter a message up to 4,000 characters.')
        if not isinstance(nonce,str) or not 8<=len(nonce)<=80 or not nonce.isascii() or not nonce.replace('-','').isalnum():
            raise SprintError('Invalid message reference.')
        mid=c.execute("""INSERT INTO direct_messages(lo,hi,sender,body,sent,nonce)
            VALUES(?,?,?,?,?,?) ON CONFLICT(sender,nonce) DO NOTHING RETURNING id""",
            (*keys,uid,body.strip(),now,nonce)).fetchone()
        if not mid:
            old=c.execute('SELECT id,lo,hi,body,sent FROM direct_messages WHERE sender=? AND nonce=?',(uid,nonce)).fetchone()
            if (old['lo'],old['hi'],old['body'])!=(*keys,body.strip()):raise SprintError('Message reference conflict.',409)
            return dict(id=old['id'],sender=uid,body=old['body'],sent=old['sent'])
        low,high=row['low_unread']+int(uid==hi),row['high_unread']+int(uid==lo)
        c.execute("""UPDATE connections SET updated=?,last_id=?,low_unread=?,high_unread=?
                     WHERE lo=? AND hi=?""",(now,mid['id'],low,high,*keys))
        return dict(id=mid['id'],sender=uid,body=body.strip(),sent=now,previous=row['last_id'])
    transitions={'request':('none','pending'),'withdraw':('sent','none'),
        'accept':('received','connected'),'decline':('received','none'),
        'disconnect':('connected','none'),'unblock':('blocked','none')}
    if actor=='block' and status not in ('blocked','unavailable'):new='blocked'
    elif actor in transitions and transitions[actor][0]==status:new=transitions[actor][1]
    else:raise SprintError('This connection has changed. Refresh your inbox.',409)
    c.execute('UPDATE connections SET actor=?,state=?,updated=?,low_unread=0,high_unread=0 WHERE lo=? AND hi=?',
              (uid,new,now,*keys))

