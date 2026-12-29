"""Run on a disposable database. Standard tests never execute uploaded programs."""
import base64, json, os, sys, tempfile, shutil, threading, urllib.request, urllib.error, uuid
from pathlib import Path
root=Path(__file__).resolve().parents[1]

def run():
 import server, lab32
 from storage import db
 http=server.ExclusiveServer(('127.0.0.1',0),server.Handler)
 threading.Thread(target=http.serve_forever,daemon=True).start()
 def req(who,path,data=None,status=200):
    request=urllib.request.Request('http://127.0.0.1:%d/api/'%http.server_port+path,headers={'Content-Type':'application/json','Cookie':who},data=json.dumps(data).encode() if data else None)
    try:resp=urllib.request.urlopen(request,timeout=10)
    except urllib.error.HTTPError as ex:resp=ex
    with resp:
        result=json.load(resp)
        assert resp.status==status,(resp.status,status,path,result)
        return resp.headers['Set-Cookie'].split(';')[0] if path=='register' else result
 def account(role):
    return req('','register',dict(name='Lab Test',role=role,email=uuid.uuid4().hex+'@example.test',password='Example-Test-32!'))
 recruiter=account('recruiter');builder=account('builder');other=account('recruiter')
 tests=[dict(name='Add',stdin='2 3',stdout='5'),dict(name='Subtract',stdin='4 -1',stdout='3')]
 plan=dict(title='Sum numbers',domain='Engineering',description='Produce the sum of two integers',deliverables='Single runnable source file',capacity=10,difficulty='Beginner',benchmark='program',suite=json.dumps(tests),criteria='Correctness | 400')
 def publish(data,status=200):req(recruiter,'records',dict(kind='sprint',data=data),status)
 publish(dict(plan,suite='[]'),400)
 publish(plan)
 sid=req(recruiter,'sprints')[0]['id']
 req(builder,'records',dict(kind='join',data=dict(target=sid)))
 work=dict(title='My addition script',description='Reads integers then prints the sum',url='https://example.test/source',sprint_id=sid,artifact=base64.b64encode((root/'examples/sum.py').read_bytes()).decode(),filename='sum.py',challenge={'auto':600})
 req(builder,'records',dict(kind='submission',data=work),400)
 req(builder,'submit_build',dict(work,filename='sum.exe'),400)
 req(builder,'submit_build',dict(work,artifact='!'),400)
 sub=req(builder,'submit_build',work)['id']
 req(builder,'submit_build',work,409)
 path='submission_detail/'+str(sub)
 pending=req(recruiter,path)
 assert pending['data']['challenge']['state']=='queued' and work['artifact'] not in json.dumps(pending)
 req(other,path,status=404)
 grade=dict(target=sub,marks=[dict(points=280,reason='Handled one of two cases')])
 req(recruiter,'challenge_grade',grade,409)
 with db() as c:job=lab32.claim(c)
 assert job['id']==sub and job['payload']==work['artifact']
 with db() as c:assert not lab32.claim(c)
 with db() as c:assert lab32.complete(c,job,[],'Runner offline')
 req(other,'retry_build',dict(target=sub),403)
 req(recruiter,'retry_build',dict(target=sub))
 with db() as c:new=lab32.claim(c)
 checks=[dict(label='Add',passed=True,note='Output matched',ms=23),dict(label='Subtract',passed=False,note='Output mismatch',ms=26)]
 with db() as c:assert not lab32.complete(c,job,checks)
 with db() as c:assert lab32.complete(c,new,checks)
 with db() as c:assert c.execute('SELECT payload FROM lab32 WHERE submission=?',(sub,)).fetchone()['payload']==''
 req(recruiter,'retry_build',dict(target=sub),400)
 assert req(recruiter,'challenge_grade',grade)['total']==580
 assert req(builder,path)['data']['challenge']['total']==580
 assert req(builder,'score')['total']==0
 http.shutdown()
 print('PASS V32 API upload, pending state, mocked worker lease/retry, privacy, purge, score and reputation')
if __name__=='__main__':
 with tempfile.TemporaryDirectory() as tmp:
    shutil.copytree(root/'backend',Path(tmp)/'backend',ignore=shutil.ignore_patterns('*.db*','__pycache__','.env*'))
    sys.path.insert(0,str(Path(tmp)/'backend'))
    os.environ.update(CREDENCE_ENV='local',CREDENCE_DB_MODE='sqlite',DATABASE_URL='',CREDENCE_SIGNUPS='open',REQUIRE_EMAIL_VERIFICATION='false',SMTP_HOST='')
    run()
