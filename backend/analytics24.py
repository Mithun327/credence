"""Administrator-only aggregate activity and review history. All dates are UTC."""
import time
from datetime import datetime,timezone

def create(c):
    c.executescript("""
        CREATE TABLE IF NOT EXISTS admin_events(
          id INTEGER PRIMARY KEY, actor BIGINT, action TEXT NOT NULL,
          target BIGINT, created BIGINT NOT NULL);
        CREATE INDEX IF NOT EXISTS admin_events_time ON admin_events(created);
        CREATE INDEX IF NOT EXISTS records_activity_time ON records(created,kind);
        CREATE TABLE IF NOT EXISTS analytics_start(id INTEGER PRIMARY KEY, started BIGINT NOT NULL);
    """)
    c.execute("INSERT INTO analytics_start(id,started) VALUES(1,?) ON CONFLICT(id) DO NOTHING",(int(time.time()),))

def log(c,actor,action,target):
    c.execute("INSERT INTO admin_events(actor,action,target,created) VALUES(?,?,?,?)",
              (actor,action,target,int(time.time())))

def summary(c,days):
    if days not in (7,30,90):raise ValueError('Invalid range')
    now=int(time.time())
    today=now//86400
    first=today-days+1
    start=c.execute("SELECT started FROM analytics_start WHERE id=1").fetchone()['started']
    keys=('signup','post','comment','sprint','join','submission','job','public')
    series=[dict(day=datetime.fromtimestamp(i*86400,timezone.utc).date().isoformat(),
                 **{k:None if k=='signup' and i<start//86400 else 0 for k in keys})
            for i in range(first-days,today+1)]
    lower=(first-days)*86400
    for r in c.execute("""SELECT created/86400 AS bucket,kind,COUNT(*) AS n FROM records
        WHERE created BETWEEN ? AND ? AND kind IN ('post','comment','sprint','join','submission','job','public')
        GROUP BY 1,2""",(lower,now)):
        series[r['bucket']-first+days][r['kind']]=r['n']
    for r in c.execute("""SELECT created/86400 AS bucket,COUNT(*) AS n FROM admin_events
        WHERE action='signup' AND created BETWEEN ? AND ? GROUP BY 1""",(lower,now)):
        series[r['bucket']-first+days]['signup']=r['n']
    def totals(rows):
        return {k:sum(x[k] or 0 for x in rows) for k in keys}
    counts=dict(c.execute("""SELECT
        (SELECT COUNT(*) FROM users WHERE role='builder') AS builders,
        (SELECT COUNT(*) FROM users WHERE role='recruiter') AS recruiters,
        (SELECT COUNT(*) FROM companies WHERE status='Pending') AS pending,
        (SELECT COUNT(*) FROM companies WHERE status='Verified') AS verified,
        (SELECT COUNT(*) FROM reports WHERE status='Open') AS reports,
        (SELECT COUNT(*) FROM suspensions) AS suspended,
        (SELECT COUNT(*) FROM connections WHERE state='connected') AS connections""").fetchone())
    current,previous=totals(series[days:]),totals(series[:days])
    if start>lower:previous['signup']=None
    history=[dict(x) for x in c.execute("""SELECT e.id,e.created,e.actor,e.action,e.target,
        a.name AS reviewer,m.name AS member FROM admin_events e
        LEFT JOIN users a ON e.actor=a.id LEFT JOIN users m ON e.target=m.id
        WHERE action<>'signup' AND e.created BETWEEN ? AND ? ORDER BY e.id DESC LIMIT 50""",(first*86400,now))]
    return dict(now=now,start=start,days=days,counts=counts,series=series[days:],
                current=current,previous=previous,history=history)

