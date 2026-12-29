"""Read-only app data backup. Does not back up unrelated Supabase tables or active sessions."""
import datetime
import json
import os
from pathlib import Path
from storage import db, MODE, SCHEMA

def main():
    if MODE != 'postgres':
        raise SystemExit('Cloud backup requires CREDENCE_DB_MODE=postgres.')
    tables = {}
    with db() as c:
        # Combine existing table reads within one snapshot, after the adapter's schema check.
        c.commit()
        c.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
        for table in ('users','records','account_security','interviews','photos','connections','direct_messages','message_reads'):
            present=c.execute('SELECT to_regclass(?) AS relation',(SCHEMA+'.'+table,)).fetchone()['relation']
            if present:
                tables[table]=[dict(r) for r in c.execute(f'SELECT * FROM {table}').fetchall()]
    base=Path(os.environ.get('LOCALAPPDATA') or Path.home())/'Credence'/'backups'
    base.mkdir(parents=True,exist_ok=True)
    stamp=datetime.datetime.now().strftime('%Y%m%d-%H%M%S-%f')
    path=base/f'credence-cloud-{stamp}.json'
    fd=os.open(path,os.O_CREAT|os.O_WRONLY|os.O_EXCL,0o600)
    with os.fdopen(fd,'w',encoding='utf-8') as f:
        json.dump({'schema':SCHEMA,'tables':tables},f,ensure_ascii=False)
    print('Backup saved privately:',path)
    print('Contains private user records and password hashes. Do not share or commit it.')
if __name__=='__main__':main()
