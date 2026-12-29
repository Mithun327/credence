"""Copy a stopped SQLite installation into an empty PostgreSQL database."""
import sys, sqlite3
from storage import db, URL
if not URL: raise SystemExit('Set DATABASE_URL first')
if len(sys.argv)!=2: raise SystemExit('Usage: py backend/migrate.py path-to-credence.db')
from pathlib import Path
p=Path(sys.argv[1]); assert p.is_file(), 'Source database not found'
import server
src=sqlite3.connect(f'{p.resolve().as_uri()}?mode=ro',uri=True)
with db() as dst:
 for table in ('users','records','sessions'):
  if dst.execute(f'SELECT COUNT(*) AS n FROM {table}').fetchone()['n']: raise SystemExit('Destination must be empty')
 for table,cols in [('users','id,email,name,role,salt,pw'),('records','id,uid,kind,data,created')]:
  rows=src.execute(f'SELECT {cols} FROM {table}').fetchall()
  for row in rows: dst.execute(f'INSERT INTO {table}({cols}) VALUES({",".join("?" for _ in row)})',row)
  dst.execute(f"SELECT setval(pg_get_serial_sequence('{table}','id'), COALESCE(MAX(id),1), MAX(id) IS NOT NULL) FROM {table}")
  assert dst.execute(f'SELECT COUNT(*) AS n FROM {table}').fetchone()['n']==len(rows)
 print('Migration complete. Existing sessions intentionally not copied.')
