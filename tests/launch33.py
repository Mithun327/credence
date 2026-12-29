"""Tests release gates without running user code or touching external data."""
import os, sys, shutil, tempfile, threading, json, urllib.request, urllib.error, base64
from pathlib import Path
root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    shutil.copytree(root/'backend', Path(tmp)/'backend',ignore=shutil.ignore_patterns('*.db*','__pycache__','.env*'))
    shutil.copytree(root/'frontend', Path(tmp)/'frontend')
    sys.path.insert(0, str(Path(tmp)/'backend'))
    os.environ.update(CREDENCE_ENV='local', CREDENCE_DB_MODE='sqlite', DATABASE_URL='', CREDENCE_SIGNUPS='open', REQUIRE_EMAIL_VERIFICATION='false', CREDENCE_LAB_ENABLED='true', SMTP_HOST='')
    import server, release
    from storage import db
    http=server.ExclusiveServer(('127.0.0.1',0), server.Handler)
    threading.Thread(target=http.serve_forever, daemon=True).start()
    base='http://127.0.0.1:%d/api/'%http.server_port
    def req(path, data=None, cookie='', expected=200):
        r=urllib.request.Request(base+path, data=None if data is None else json.dumps(data).encode(), headers={'Content-Type':'application/json','Cookie':cookie})
        try:response=urllib.request.urlopen(r,timeout=10)
        except urllib.error.HTTPError as exc:response=exc
        with response:
            result=json.load(response)
            assert response.status==expected,(path,response.status,result)
            return result,response.headers.get('Set-Cookie','').split(';')[0]
    try:
        def account(role):
            return req('register',dict(name=role,email=role+'@example.test',role=role,password='LaunchTest123!'))[1]
        recruiter,builder=account('recruiter'),account('builder')
        plan=dict(title='Review work',domain='Engineering',description='Build the requested prototype.',deliverables='Working project and documentation',capacity=10,difficulty='Beginner',benchmark='program',suite=json.dumps([dict(name='Add',stdin='2 3',stdout='5')]),criteria='Quality | 400')
        def publish(plan,expected=200):
            return req('records',dict(kind='sprint',data=plan),recruiter,expected)[0]
        publish(plan)
        runnable=req('sprints',cookie=builder)[0][0]['id']
        os.environ['CREDENCE_LAB_ENABLED']='false'
        assert req('health')[0]['runnable_assessments'] is False
        assert req('workspace',cookie=builder)[0]['user']['runnable_assessments'] is False
        assert req('sprints',cookie=builder)[0][0]['assessment_available'] is False
        publish(plan,503)
        req('records',dict(kind='join',data=dict(target=runnable)),builder,503)
        req('submit_build',dict(sprint_id=runnable,filename='sum.py',artifact=base64.b64encode(b'print(5)').decode()),builder,503)
        req('retry_build',dict(target=runnable),recruiter,503)
        with db() as c: assert c.execute('SELECT COUNT(*) AS n FROM lab32').fetchone()['n']==0
        publish(dict(plan,title='Manual review',benchmark='manual'))
        manual=req('sprints',cookie=builder)[0][0]
        assert manual['data']['assessment'] is None
        req('records',dict(kind='join',data=dict(target=manual['id'])),builder)
        req('records',dict(kind='submission',data=dict(title='Demo project',description='Evidence and documentation.',url='https://example.test/project',sprint_id=manual['id'])),builder)
        rec=next(r for r in req('records',cookie=builder)[0] if r['kind']=='submission')
        assert 'challenge' not in rec['data']
        assert req('submission_detail/'+str(rec['id']),cookie=recruiter)[0]['data']['title']=='Demo project'
        os.environ['CREDENCE_ENV']='production'
        assert not release.lab_enabled()
        os.environ['CREDENCE_LAB_ENABLED']='true'
        assert not release.lab_enabled()
        try:release.validate()
        except RuntimeError as exc:assert 'Runnable execution' in str(exc)
        else:raise AssertionError('Production execution flag accepted')
        print('PASS V33: release capabilities, disabled publish/join/upload/retry, zero queued payloads, manual review submission and recruiter access, production safety gate')
    finally:http.shutdown()
