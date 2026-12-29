"""Run security/integration checks on a disposable local database, NEVER on Supabase."""
import contextlib
import hashlib
import json
import os
import pathlib
import shutil
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

def run():
    with tempfile.TemporaryDirectory() as tmp:
        root=pathlib.Path(tmp)
        base=pathlib.Path(__file__).resolve().parent
        shutil.copytree(base, root/'backend',ignore=shutil.ignore_patterns('*.db*','__pycache__'))
        shutil.copytree(base.parent/'frontend',root/'frontend')
        dbpath=root/'backend/credence.db'
        salt='12'*16
        old=hashlib.pbkdf2_hmac('sha256',b'legacy-password',bytes.fromhex(salt),300000).hex()
        with sqlite3.connect(dbpath) as c:
            c.executescript('CREATE TABLE users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,name TEXT,role TEXT,salt TEXT,pw TEXT); CREATE TABLE sessions(token TEXT PRIMARY KEY,uid INTEGER,expires INTEGER); CREATE TABLE records(id INTEGER PRIMARY KEY,uid INTEGER,kind TEXT,data TEXT,created INTEGER);')
            c.execute("INSERT INTO users VALUES(1,?,?,?,?,?)",('legacy@example.test','Legacy Builder','builder',salt,old))
            c.execute("INSERT INTO records VALUES(1,1,'post',?,0)",(json.dumps({'body':'Old V10 post'}),))
        with socket.socket() as sock:
            sock.bind(('127.0.0.1',0)); port=sock.getsockname()[1]
        outbox=root/'outbox.json'
        # Test-only fake delivery. No real emails or external requests.
        runner=root/'backend/test_runner.py'
        runner.write_text(f"import server,json,pathlib\nserver.send_token=lambda to,purpose,token:pathlib.Path({str(outbox)!r}).write_text(json.dumps([to,purpose,token]))\nserver.ExclusiveServer(('127.0.0.1',{port}),server.Handler).serve_forever()\n")
        env={k:v for k,v in os.environ.items() if k not in ('DATABASE_URL','PUBLIC_ORIGIN','CREDENCE_ASSESSOR_IDS','SMTP_PASSWORD','SMTP_USER')}
        env.update(GOOGLE_CLIENT_ID='',CREDENCE_ADMIN_IDS='2',CREDENCE_DB_MODE='sqlite',REQUIRE_EMAIL_VERIFICATION='true',SMTP_HOST='test.invalid',SMTP_FROM='test@example.test',CREDENCE_ASSESSOR_IDS='3')
        process=subprocess.Popen([sys.executable,str(runner)],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        def req(path,data=None,cookie=None,expected=200,origin=None):
            headers={'Content-Type':'application/json'}
            if cookie:headers['Cookie']=cookie
            if origin:headers['Origin']=origin
            request=urllib.request.Request(f'http://127.0.0.1:{port}/api/{path}',data=None if data is None else json.dumps(data).encode(),headers=headers)
            try:r=urllib.request.urlopen(request,timeout=8)
            except urllib.error.HTTPError as e:r=e
            with r:
                result=json.load(r);assert r.status==expected,(path,r.status,result)
                return result,r.headers.get('Set-Cookie','').split(';')[0]
        def login(email,password,expected=200):
            return req('login',{'email':email,'password':password},expected=expected)[1]
        try:
            for _ in range(120):
                if process.poll() is not None: raise RuntimeError('Test server failed to start')
                try:
                    req('health');break
                except (OSError,urllib.error.URLError):time.sleep(.05)
            else:raise RuntimeError('Test server did not become ready')
            print('PASS: isolated startup')
            oldcookie=login('legacy@example.test','legacy-password')
            assert any(r['data'].get('body')=='Old V10 post' for r in req('records',cookie=oldcookie)[0])
            with sqlite3.connect(dbpath) as c:
                assert c.execute('SELECT pw FROM users WHERE id=1').fetchone()[0].startswith('pbkdf2_sha256$600000$')
                assert all(x[0].startswith('v11:') and x[0]!=oldcookie[4:] for x in c.execute('SELECT token FROM sessions'))
            print('PASS: legacy login, data retention, password upgrade, hashed session')
            req('register',{'name':'Test','email':'builder@example.test','role':'builder','password':'short'},expected=400)
            _,cookie=req('register',{'name':'Test','email':'builder@example.test','role':'builder','password':'test-password-123'})
            req('records',{'kind':'post','data':{'body':'Blocked until verified'}},cookie,403)
            req('verify_request',{},cookie)
            token=json.loads(outbox.read_text())[2]
            req('verify_email',{'code':'0'*32},cookie,400)
            req('verify_email',{'code':token},cookie)
            req('verify_email',{'code':token},cookie,400)
            assert req('me',cookie=cookie)[0]['email_verified']
            req('records',{'kind':'post','data':{'body':'V11 post'}},cookie)
            assert any(x['data'].get('body')=='V11 post' for x in req('records',cookie=cookie)[0])
            req('records',{'kind':'review','data':{}},cookie,400)
            req('records',{'kind':'post','data':{'body':'bad origin'}},cookie,403,origin='https://evil.invalid')
            print('PASS: new registration, verification gate, one-time codes, record writes, role checks and origin checks')
            req('records',{'kind':'submission','data':{'title':'Test code','url':'https://github.com/example/test','description':'Test evidence'}},cookie)
            sub=next(r for r in req('records',cookie=cookie)[0] if r['kind']=='submission')
            req('technical',{'target':sub['id'],'path':'test.py','code':'def test_func(value):\n    return value + 1\n'},cookie)
            evidence=next(r for r in req('records',cookie=cookie)[0] if r['kind']=='technical')
            def complete(target,eid):
                base={'target':target,'evidence':eid}
                req('defence',dict(base,answers=['A test-only written answer.']*3),cookie,400)
                one=req('defence',dict(base,action='start'),cookie)[0]
                assert one['number']==1 and 'questions' not in one
                assert req('defence',dict(base,action='start'),cookie)[0]['version']==one['version']
                first=dict(base,action='answer',version=one['version'],answer='I check the return value against a known input.')
                req('defence',dict(first,answer='short'),cookie,400)
                two=req('defence',first,cookie)[0]
                assert two['number']==2 and one['version']!=two['version']
                assert two['angle']=='Output contract'
                resumed=req('defence',dict(base,action='start'),cookie)[0]
                assert resumed['question']==two['question'] and resumed['remaining']<=two['remaining']
                req('defence',first,cookie,409)
                assert req('defence',dict(first,version=two['version'],answer='A missing parameter should be handled explicitly.'),cookie)[0]['done']
            complete(sub['id'],evidence['id'])
            print('PASS interview resume, server version checks and replay rejection')
            _,reviewer=req('register',{'name':'Reviewer','email':'reviewer@example.test','role':'recruiter','password':'reviewer-password-123'})
            req('verify_request',{},reviewer)
            req('verify_email',{'code':json.loads(outbox.read_text())[2]},reviewer)
            assert req('me',cookie=reviewer)[0]['assessor']
            assert req('google_options')[0]=={'registration':'open'}
            req('google',{},expected=503,origin=f'http://127.0.0.1:{port}')
            company=dict(name='Harbour',location='Mumbai',website='https://example.test',about='Test company page')
            req('hub',dict(action='company',**company),cookie,403)
            req('hub',dict(action='company',**company),reviewer)
            req('hub',dict(action='verify'),reviewer)
            req('moderation',cookie=reviewer,expected=403)
            assert req('moderation',cookie=cookie)[0]['companies'][0]['status']=='Pending'
            approval=dict(action='Verified',target=3,**company)
            req('hub',approval,reviewer,403)
            req('hub',approval,cookie)
            assert req('activity',cookie=cookie)[0]['companies'][0]['status']=='Verified'
            assert req('activity',cookie=reviewer)[0]['alerts'][0]['kind']=='review'
            req('hub',dict(action='company',**company),reviewer)
            assert req('activity',cookie=reviewer)[0]['companies'][0]['status']=='Unverified'
            req('hub',approval,cookie,400)
            req('hub',dict(action='report',target=1,reason='Test safety review'),reviewer)
            report=req('moderation',cookie=cookie)[0]['reports'][0]
            assert 'reports' not in req('workspace',cookie=reviewer)[0]
            req('hub',dict(action='suspend',target=report['id']),cookie)
            req('me',cookie=oldcookie,expected=401)
            login('legacy@example.test','legacy-password',403)
            req('hub',dict(action='restore',target=1),cookie)
            oldcookie=login('legacy@example.test','legacy-password')
            req('admin/30',expected=401)
            req('admin/30',cookie=reviewer,expected=403)
            req('admin/300',cookie=cookie,expected=400)
            req('admin/30.xlsx',expected=401)
            req('admin/30.xlsx',cookie=reviewer,expected=403)
            req('admin/8.xlsx',cookie=cookie,expected=400)
            import zipfile,io
            for span in (7,30,90):
                book_request=urllib.request.Request(f'http://127.0.0.1:{port}/api/admin/{span}.xlsx',headers={'Cookie':cookie})
                with urllib.request.urlopen(book_request,timeout=10) as response:
                    assert 'spreadsheetml' in response.headers['Content-Type']
                    with zipfile.ZipFile(io.BytesIO(response.read())) as book:
                        assert book.testzip() is None
                        assert len([n for n in book.namelist() if n.startswith('xl/charts/chart') and n.endswith('.xml')])==2
                        assert f'A4:I{span+4}'.encode() in book.read('xl/worksheets/sheet2.xml')
                        assert b'example.test' not in book.read('xl/sharedStrings.xml')
                dash=req('admin/'+str(span),cookie=cookie)[0]
                assert len(dash['series'])==span
                assert dash['current']['signup']==2 and dash['counts']['builders']==2
                assert dash['series'][0]['signup'] is None
                assert dash['current']['submission']==1
                assert [h['action'] for h in dash['history']]==['restore','suspend','Verified']
                assert 'example.test' not in json.dumps(dash) and 'Test safety review' not in json.dumps(dash)
            print('PASS private dashboard, date ranges, registration history, review trail and totals')
            print('PASS company verification, role isolation, private reports, suspension, restoration')
            import io,base64
            from PIL import Image
            buf=io.BytesIO()
            Image.new('RGB',(12,9),'blue').save(buf,'PNG')
            photo=base64.b64encode(buf.getvalue()).decode()
            req('community',{'kind':'post','images':['bad']},cookie,400)
            req('community',{'kind':'post','images':[photo]*5},cookie,400)
            def event_stream(account):
                request=urllib.request.Request(f'http://127.0.0.1:{port}/api/events',headers={'Cookie':account})
                stream=urllib.request.urlopen(request,timeout=4)
                assert stream.readline().startswith(b'retry:') and stream.readline()==b'data: ready\n'
                stream.readline()
                return stream
            req('events',expected=401)
            req('feed',expected=401)
            req('community',{'kind':'post','achievement':'a'*141},cookie,400)
            with event_stream(reviewer) as events:
                req('community',{'kind':'post','images':[photo]*4,'body':'Four photos','achievement':'Won my first hackathon'},cookie)
                assert events.readline()==b'data: feed\n'
            feed=req('feed',cookie=reviewer)[0]
            assert feed[0]['data']['achievement']=='Won my first hackathon' and len(feed[0]['data']['photos'])==4
            assert all(x['kind'] in ('post','comment','reaction','bio','portrait','banner') for x in feed)
            print('PASS: live second-account feed event, achievement with four photos and feed privacy')
            req('community',{'kind':'portrait','images':[photo]},cookie)
            req('community',{'kind':'banner','images':[photo]},cookie)
            data=req('workspace',cookie=reviewer)[0]['records']
            post=next(r for r in data if r['data'].get('body')=='Four photos')
            assert len(post['data']['photos'])==4
            assert any(r['kind']=='portrait' for r in data) and any(r['kind']=='banner' for r in data)
            key=post['data']['photos'][0]
            req('records',{'kind':'public','data':{'title':'Sample project','url':'https://example.test','description':'Project summary'}},cookie)
            portfolio=next(x for x in req('records',cookie=cookie)[0] if x['kind']=='public')
            req('community',dict(kind='post',project=portfolio['id']),reviewer,400)
            req('community',dict(kind='post',project=portfolio['id']),cookie)
            project_post=req('feed',cookie=reviewer)[0][0]
            assert project_post['data']['project']['title']=='Sample project'
            req('community',dict(kind='remove',target=project_post['id']),cookie)
            req('photo/'+key,expected=401)
            image_req=urllib.request.Request(f'http://127.0.0.1:{port}/api/photo/'+key,headers={'Cookie':reviewer})
            with urllib.request.urlopen(image_req) as image:
                assert image.headers['Content-Type']=='image/jpeg'
                assert Image.open(io.BytesIO(image.read())).size==(12,9)
            for kind in ('bookmark','reaction','comment'):
                req('records',{'kind':kind,'data':{'target':post['id'],'body':'Looks good'}},reviewer)
            assert not any(r['kind']=='bookmark' for r in req('records',cookie=cookie)[0])
            req('records',{'kind':'follow','data':{'target':post['uid']}},reviewer)
            assert next(x for x in req('people',cookie=cookie)[0] if x['id']==post['uid'])['followers']==1
            react=dict(action='like',target=post['id'],liked=True)
            req('social',react,expected=401)
            with event_stream(cookie) as events:
                first_like=req('social',react,reviewer)[0]['record']
                messages={events.readline().strip() for _ in range(3)}
                assert f"data: discussion:{post['id']}".encode() in messages and b'data: activity' in messages
            alert=req('activity',cookie=cookie)[0]['alerts'][0]
            assert alert['kind']=='reaction' and not alert['seen']
            req('hub',dict(action='read',target=alert['id']),reviewer)
            assert not req('activity',cookie=cookie)[0]['alerts'][0]['seen']
            req('hub',dict(action='read',target=alert['id']),cookie)
            assert req('activity',cookie=cookie)[0]['alerts'][0]['seen']
            req('social',dict(react,reaction='Invalid'),reviewer,400)
            changed=req('social',dict(react,reaction='Celebrate'),reviewer)[0]['record']
            assert changed['id']==first_like['id']
            thread_rows=req('discussion/'+str(post['id']),cookie=cookie)[0]
            assert next(r for r in thread_rows if r['id']==changed['id'])['data']['reaction']=='Celebrate'
            assert all(r['data']['target']==post['id'] for r in thread_rows)
            assert req('social',react,reviewer)[0]['record']['id']==first_like['id']
            req('social',dict(react,liked='true'),reviewer,400)
            req('social',dict(action='comment',target=post['id'],body='   '),reviewer,400)
            parent=req('social',dict(action='comment',target=post['id'],body='Great'),reviewer)[0]['record']
            reply=req('social',dict(action='comment',target=post['id'],body='Thanks',comment=parent['id']),cookie)[0]['record']
            assert reply['data']['parent']==parent['id']
            req('social',dict(react,comment=reply['id']),cookie)
            other_post=next(r['id'] for r in data if r['kind']=='post' and r['id']!=post['id'])
            req('social',dict(react,target=other_post,comment=reply['id']),cookie,404)
            print('PASS: idempotent likes, nested replies, validation and cross-post isolation')
            delete={'kind':'remove','target':post['id']}
            req('community',delete,reviewer,404)
            req('community',delete,cookie)
            req('photo/'+key,cookie=reviewer,expected=404)
            assert not any(r['kind'] in ('bookmark','comment','reaction') and r['data']['target']==post['id'] for r in req('records',cookie=reviewer)[0])
            print('PASS: photo validation, portrait, cover, multi-photo post, authenticated JPEG, private bookmark, follower totals, owner-only delete and cleanup')
            builder_id=req('me',cookie=cookie)[0]['id']
            recruiter_id=req('me',cookie=reviewer)[0]['id']
            def chat_call(who,action,expected=200,**kw):
                peer=recruiter_id if who==cookie else builder_id
                return req('inbox',dict(peer=peer,action=action,**kw),who,expected)[0]
            req('inbox',expected=401)
            req('thread/'+str(builder_id),expected=401)
            req('inbox',{'peer':builder_id,'action':'request'},cookie,400)
            msg=dict(body='Private test <message>',nonce='test-id-0001')
            chat_call(cookie,'send',403,**msg)
            assert chat_call(cookie,'request')[0]['state']=='sent'
            chat_call(cookie,'accept',409)
            chat_call(reviewer,'send',403,**msg)
            chat_call(reviewer,'decline')
            chat_call(cookie,'request')
            assert chat_call(cookie,'withdraw')==[]
            chat_call(cookie,'request')
            assert req('workspace',cookie=reviewer)[0]['inbox'][0]['state']=='received'
            assert chat_call(reviewer,'accept')[0]['state']=='connected'
            chat_call(cookie,'send',400,body='   ',nonce='blank-test')
            chat_call(cookie,'send',400,body='x'*4001,nonce='large-test')
            with event_stream(reviewer) as events:
                assert req('presence',dict(peer=recruiter_id,typing=True),cookie)[0]['online']
                assert events.readline()==f'data: typing:{builder_id}\n'.encode()
                assert events.readline()==b'\n'
                ack=chat_call(cookie,'send',fast=True,**msg)
                assert events.readline()==b'data: chat\n'
            assert ack['body']==msg['body'] and ack['sender']==builder_id
            assert chat_call(cookie,'send',fast=True,**msg)['id']==ack['id'] and ack['previous']==0
            assert req('inbox',cookie=cookie)[0][0]['seen']==0
            thread='thread/'+str(builder_id)
            assert len(req(thread,cookie=reviewer)[0]['items'])==1
            assert req(thread,cookie=oldcookie)[0]['items']==[]
            assert req('inbox',cookie=oldcookie)[0]==[]
            assert msg['body'] not in str(req('records',cookie=cookie)[0])
            first_chat=req('inbox',cookie=reviewer)[0][0]
            assert first_chat['unread']==1
            chat_call(cookie,'send',body='Another message',nonce='test-id-0002')
            stale=chat_call(reviewer,'read',last=first_chat['last'])[0]
            assert stale['unread']==2
            assert req('inbox',cookie=cookie)[0][0]['seen']==0
            with event_stream(cookie) as events:
                assert chat_call(reviewer,'read',last=stale['last'])[0]['unread']==0
                assert events.readline()==b'data: chat\n'
            synced=req('inbox/'+str(recruiter_id)+'/0',cookie=cookie)[0]
            assert synced['rows'][0]['seen']==stale['last'] and len(synced['thread']['items'])==2
            assert req('inbox/'+str(recruiter_id)+'/'+str(stale['last']),cookie=cookie)[0]['thread'] is None
            assert req('inbox',cookie=reviewer)[0][0]['seen']==0
            print('PASS: live message and receipt events, fast acknowledgment, read cursor, stale read rejection and thread cache')
            for i in range(50):
                chat_call(reviewer,'send',body='Page '+str(i),nonce='reply-id-'+str(i))
            page1=req(thread,cookie=reviewer)[0]
            page2=req(thread+'/'+str(page1['items'][0]['id']),cookie=reviewer)[0]
            assert len(page1['items'])==50 and page1['more'] and len(page2['items'])==2
            assert page2['items'][0]['body']==msg['body']
            assert chat_call(reviewer,'block')[0]['state']=='blocked'
            chat_call(cookie,'send',403,**msg)
            chat_call(cookie,'request',409)
            chat_call(cookie,'unblock',409)
            chat_call(reviewer,'unblock')
            chat_call(cookie,'request')
            chat_call(reviewer,'accept')
            chat_call(cookie,'disconnect')
            chat_call(reviewer,'send',403,**msg)
            print('PASS: reciprocal chat, connection rules, stale read protection, duplicate suppression, pagination, third-party privacy, disconnect and block')
            req('presence',dict(peer=recruiter_id,typing=True),cookie,403)
            fields={k:80 for k in ('depth','problem','quality','originality','impact','defence','consistency')}
            req('records',{'kind':'review','data':{'target':sub['id'],'status':'Approved','difficulty':'Advanced','notes':'Test rubric review for the test evidence.',**fields}},reviewer)
            path='strengths/'+str(sub['uid'])
            assert req(path,cookie=reviewer)[0]==[]
            req('records',{'kind':'bio','data':{'show_strengths':'yes'}},cookie)
            assert len(req(path,cookie=reviewer)[0])==7
            req('records',{'kind':'bio','data':{'show_strengths':'no'}},cookie)
            assert req(path,cookie=reviewer)[0]==[]
            print('PASS V31 reaction switch, thread event, connection-only typing, opt-in skills')
            snapshot=req('score',cookie=cookie)[0]
            assert snapshot['total']>0 and len(snapshot['strengths'])==7
            assert snapshot['history'][-1]['total']==snapshot['total']==snapshot['history'][-1]['delta']
            print('PASS private score timeline and eligible skills')
            assert req('leaderboard',cookie=reviewer)[0]==[{'id':sub['uid'],'name':'Test','score':req('score',cookie=cookie)[0]['total']}]
            print('PASS: technical evidence, written defence, authorised review, nonzero score')

            challenge={'title':'Build a REST service','domain':'Engineering','difficulty':'Advanced','capacity':'10','description':'Build a working service for a practical use case.','deliverables':'Repository, README, tests and technical explanation.'}
            req('records',{'kind':'sprint','data':challenge},cookie,400)
            req('records',{'kind':'sprint','data':dict(challenge,capacity='0')},reviewer,400)
            req('records',{'kind':'sprint','data':dict(challenge,criteria='Bad total | 99')},reviewer,400)
            req('records',{'kind':'sprint','data':dict(challenge,criteria='Same | 200\nsame | 200')},reviewer,400)
            req('records',{'kind':'sprint','data':challenge},reviewer)
            sprint=next(r for r in req('sprints',cookie=cookie)[0] if r['data']['title']==challenge['title'])
            sid=sprint['id']
            assert sprint['data']['deadline']-int(time.time()) in range(172790,172801)
            assert sprint['participants']==0 and sprint['open']
            work={'title':'My sprint project','url':'https://github.com/example/sprint','description':'Working implementation and tests','sprint_id':sid}
            work.update({'answer'+str(i):'9999999' for i in range(11)})
            req('records',{'kind':'submission','data':work},cookie,403)
            req('records',{'kind':'join','data':{'target':999999}},cookie,404)
            # Simultaneous requests must not create duplicate membership.
            from concurrent.futures import ThreadPoolExecutor
            def concurrent_join(_):
                try:
                    req('records',{'kind':'join','data':{'target':sid}},cookie)
                    return 200
                except AssertionError as exc:return exc.args[0][1]
            with ThreadPoolExecutor(max_workers=2) as pool:
                assert sorted(pool.map(concurrent_join,range(2)))==[200,409]
            req('records',{'kind':'join','data':{'target':sid}},cookie,409)
            req('records',{'kind':'submission','data':dict(work,url='javascript:alert(1)')},cookie,400)
            req('records',{'kind':'submission','data':work},cookie)
            req('records',{'kind':'submission','data':work},cookie,409)
            summary=next(r for r in req('sprints',cookie=cookie)[0] if r['id']==sid)
            assert summary['participants']==1 and summary['submissions']==1 and summary['joined'] and summary['submitted']
            assert any(r['kind']=='submission' and r['data'].get('sprint_id')==sid for r in req('records',cookie=reviewer)[0])
            _,other=req('register',{'name':'Other recruiter','email':'other@example.test','role':'recruiter','password':'other-password-123'})
            req('verify_request',{},other);req('verify_email',{'code':json.loads(outbox.read_text())[2]},other)
            assert not any(r['kind']=='submission' for r in req('records',cookie=other)[0])
            req('records',{'kind':'sprint','data':dict(challenge,duration_hours='721')},other,400)
            req('records',{'kind':'sprint','data':dict(challenge,title='Own recruiter challenge',duration_hours='6',capacity='3')},other)
            own_sprint=next(r for r in req('sprints',cookie=cookie)[0] if r['data']['title']=='Own recruiter challenge')
            ownid=own_sprint['id']
            assert 21590<=own_sprint['data']['deadline']-int(time.time())<=21600
            assert own_sprint['data']['capacity']==3
            req('sprint_manage',{'target':ownid,'action':'capacity','capacity':8},reviewer,403)
            req('sprint_manage',{'target':ownid,'action':'capacity','capacity':8},cookie,403)
            req('sprint_manage',{'target':ownid,'action':'edit','title':'Edited recruiter challenge','description':challenge['description'],'deliverables':challenge['deliverables'],'domain':challenge['domain'],'difficulty':challenge['difficulty']},other)
            req('sprint_manage',{'target':ownid,'action':'extend','hours':2},other)
            assert next(r for r in req('sprints',cookie=cookie)[0] if r['id']==ownid)['data']['deadline']==own_sprint['data']['deadline']+7200
            req('sprint_manage',{'target':ownid,'action':'pause'},other)
            req('records',{'kind':'join','data':{'target':ownid}},cookie,409)
            req('sprint_manage',{'target':ownid,'action':'resume'},other)
            req('records',{'kind':'join','data':{'target':ownid}},cookie)
            req('sprint_manage',{'target':ownid,'action':'edit','title':'Changed after join','description':challenge['description'],'deliverables':challenge['deliverables'],'domain':challenge['domain'],'difficulty':challenge['difficulty']},other,409)
            req('sprint_manage',{'target':ownid,'action':'capacity','capacity':5},other)
            req('sprint_manage',{'target':ownid,'action':'pause'},other)
            req('records',{'kind':'submission','data':dict(work,sprint_id=ownid,demo_url='https://example.test/demo',documentation_url='https://example.test/docs',share_evidence='no')},cookie)
            linked=next(r for r in req('records',cookie=other)[0] if r['kind']=='submission')
            linked_id=linked['id']
            assert linked['data']['challenge']['auto']==50
            assert 'total' not in linked['data']['challenge']
            before=req('score',cookie=cookie)[0]['total']
            grade=dict(target=linked_id,marks=[dict(points=x,reason='Documented with a working example.') for x in [180,80,70]],auto=600,total=1000)
            req('challenge_grade',grade,cookie,403)
            req('challenge_grade',grade,reviewer,403)
            req('challenge_grade',dict(grade,marks=[]),other,400)
            for bad in [-1,201,True,2.5]:
                req('challenge_grade',dict(grade,marks=[dict(grade['marks'][0],points=bad)]+grade['marks'][1:]),other,400)
            req('challenge_grade',dict(grade,marks=[dict(grade['marks'][0],reason='x')]+grade['marks'][1:]),other,400)
            assert req('challenge_grade',grade,other)[0]['total']==380
            req('challenge_grade',grade,other,409)
            for who in (cookie,other):
                scored=req('submission_detail/'+str(linked_id),cookie=who)[0]['data']['challenge']
                assert scored['total']==380 and scored['review'][1]['points']==80
            assert 'challenge' not in req('submission_detail/'+str(linked_id),cookie=reviewer)[0]['data']
            assert req('score',cookie=cookie)[0]['total']==before
            print('PASS V31 owner-only marks, limits, reason, duplicate prevention, score isolation and access')
            assert linked['data']['demo_url']=='https://example.test/demo'
            assert linked['data']['documentation_url']=='https://example.test/docs'
            assert len([r for r in req('records',cookie=other)[0] if r['kind']=='submission'])==1
            req('sprint_participants/'+str(ownid),cookie=cookie,expected=403)
            req('sprint_participants/'+str(ownid),cookie=reviewer,expected=403)
            roster=req('sprint_participants/'+str(ownid),cookie=other)[0]
            assert len(roster)==1 and roster[0]['name']=='Test' and roster[0]['submission_id']==linked_id
            req('technical',{'target':linked_id,'path':'test.py','code':'def test_linked(value):\n    return value + 10\n'},cookie)
            ev=next(r for r in req('records',cookie=cookie)[0] if r['kind']=='technical' and r['data']['target']==linked_id)
            req('defence',dict(target=linked_id,evidence=ev['id'],action='start'),other,403)
            complete(linked_id,ev['id'])
            hidden=req('submission_detail/'+str(linked_id),cookie=other)[0]
            assert hidden['name']=='Test' and not hidden['can_inspect_evidence'] and hidden['evidence']==[]
            assert not any(r['kind']=='technical' for r in req('records',cookie=other)[0])
            req('share_evidence',{'target':linked_id,'share':True},other,403)
            req('share_evidence',{'target':linked_id,'share':True},cookie)
            shared=req('submission_detail/'+str(linked_id),cookie=other)[0]
            assert shared['can_inspect_evidence'] and shared['evidence'][0]['data']['code'].startswith('def test_linked') and len(shared['evidence'][0]['answers'])==2
            req('share_evidence',{'target':linked_id,'share':False},cookie)
            assert req('submission_detail/'+str(linked_id),cookie=other)[0]['evidence']==[]
            assert req('submission_detail/'+str(linked_id),cookie=reviewer)[0]['evidence'] # assessor permission remains
            before=req('score',cookie=cookie)[0]['total']
            req('talent',cookie=cookie,expected=403)
            req('talent',{'target':sub['uid'],'save':True},cookie,403)
            req('talent',dict(action='search',after=-1),other,400)
            result=req('talent',dict(action='search',scope='My applicants'),other)[0]
            assert sub['uid'] in [x['id'] for x in result['items']]
            assert len(result['items'])<=18
            print('PASS recruiter paged applicant filter')
            def find_saved(actor):
                return next(r for r in req('talent',cookie=actor)[0] if r['id']==sub['uid'])
            req('talent',{'target':sub['uid'],'save':True},other)
            assert find_saved(other)['saved'] and not find_saved(reviewer)['saved']
            assert find_saved(other)['strengths']==[] and 'email' not in find_saved(other)
            req('talent',{'target':sub['uid'],'save':False},other)
            assert not find_saved(other)['saved']
            print('PASS recruiter-only discovery, opt-in privacy and saved candidate isolation')
            decision={'target':linked_id,'follow_up':'2027-01-05','stage':'Shortlisted','feedback':'Strong practical implementation','notes':'Private shortlist discussion'}
            req('recruitment',decision,reviewer,403)
            req('recruitment',decision,cookie,403)
            req('recruitment',dict(decision,stage='Fake'),other,400)
            req('recruitment',dict(decision,follow_up='2027-02-29'),other,400)
            req('recruitment',decision,other)
            req('records',{'kind':'review','data':{'target':linked_id,'status':'Approved','difficulty':'Advanced','notes':'Attempt to grant points without assessor access.',**fields}},other,403)
            own_item=req('submission_detail/'+str(linked_id),cookie=other)[0]
            assert own_item['hiring']['notes']=='Private shortlist discussion'
            candidate=req('submission_detail/'+str(linked_id),cookie=cookie)[0]
            assert own_item['hiring']['follow_up']=='2027-01-05'
            assert 'follow_up' not in candidate['hiring'] and 'trail' not in candidate['hiring']
            assert candidate['hiring']['stage']=='Shortlisted' and candidate['hiring']['feedback']=='Strong practical implementation' and 'notes' not in candidate['hiring']
            assert req('submission_detail/'+str(linked_id),cookie=reviewer)[0]['hiring'] is None
            assert not any(r['kind']=='recruitment' for r in req('records',cookie=cookie)[0])
            assert req('score',cookie=cookie)[0]['total']==before
            req('recruitment',dict(decision,stage='Interview'),other)
            assert [v['stage'] for v in req('submission_detail/'+str(linked_id),cookie=other)[0]['hiring']['trail']]==['New','Shortlisted','Interview']
            print('PASS private follow-ups and stage timeline')
            assert req('sprint_participants/'+str(ownid),cookie=other)[0][0]['stage']=='Interview'
            assert req('submission_detail/'+str(linked_id),cookie=cookie)[0]['hiring']['stage']=='Interview'
            req('submission_detail/'+str(sub['id']),cookie=other,expected=404)
            print('PASS: custom hours, capacity, edits, extensions, pause/resume, owner roster, project links, consent-controlled source/defence, hiring feedback/privacy and unchanged score')
            req('records',{'kind':'sprint','data':dict(challenge,title='Expired challenge')},reviewer)
            expired=next(r for r in req('sprints',cookie=cookie)[0] if r['data']['title']=='Expired challenge')
            req('records',{'kind':'join','data':{'target':expired['id']}},cookie)
            with sqlite3.connect(dbpath) as c:
                d=expired['data'];d['deadline']=int(time.time())-1
                c.execute('UPDATE records SET data=? WHERE id=?',(json.dumps(d),expired['id']))
            req('records',{'kind':'submission','data':dict(work,sprint_id=expired['id'])},cookie,409)
            _,second_builder=req('register',{'name':'Second builder','email':'second-builder@example.test','role':'builder','password':'second-builder-password'})
            req('verify_request',{},second_builder);req('verify_email',{'code':json.loads(outbox.read_text())[2]},second_builder)
            req('records',{'kind':'join','data':{'target':expired['id']}},second_builder,409)
            req('records',{'kind':'join','data':{'target':ownid}},second_builder,409)
            req('submission_detail/'+str(linked_id),cookie=second_builder,expected=404)
            req('sprint_manage',{'target':ownid,'action':'resume'},other)
            req('records',{'kind':'join','data':{'target':ownid}},second_builder)
            req('sprint_manage',{'target':ownid,'action':'capacity','capacity':1},other,409)
            # Fill the remaining seats with historical memberships in the isolated fixture.
            with sqlite3.connect(dbpath) as c:
                for i in range(9):
                    c.execute('INSERT INTO records(uid,kind,data,created) VALUES(?,?,?,?)',(100+i,'join',json.dumps({'target':sid,'title':challenge['title']}),int(time.time())))
            req('records',{'kind':'join','data':{'target':sid}},second_builder,409)
            assert next(r for r in req('sprints',cookie=cookie)[0] if r['id']==sid)['participants']==10
            assert not next(r for r in req('sprints',cookie=cookie)[0] if r['id']==expired['id'])['open']
            # Legacy sprints retain original open-ended status and data.
            with sqlite3.connect(dbpath) as c:
                c.execute('INSERT INTO records(uid,kind,data,created) VALUES(?,?,?,?)',(3,'sprint',json.dumps({'title':'Legacy','description':'Old sprint'}),int(time.time())))
            assert next(r for r in req('sprints',cookie=cookie)[0] if r['data']['title']=='Legacy')['open']
            print('PASS: sprint publication, 48-hour deadline, concurrent duplicate joins, capacity and deadline gates, linked submissions, ownership-scoped recruiter visibility, legacy compatibility')

            # V15. Exercise the real HTTP boundary using a private sprint owner and a separate assessor.
            for account in (cookie, other, reviewer, second_builder):
                workspace=req('workspace',cookie=account)[0]
                assert workspace['records']==req('records',cookie=account)[0]
                assert workspace['user']==req('me',cookie=account)[0]
                assert workspace['interviews']==[]
                assert workspace['score']==req('score',cookie=account)[0]
            req('workspace',expected=401)
            req('interviews',expected=401)
            base=(int(time.time())//60+3600)*60
            offer={'action':'propose','target':linked_id,'revision':0,'mode':'Video',
                   'location':'https://meet.example.test/room','duration':45,
                   'message':'Please bring a demo.','slots':[base,base+7200]}
            req('interviews',offer,reviewer,404)
            req('interviews',offer,cookie,403)
            req('interviews',dict(offer,slots=[base,base+60]),other,400)
            req('interviews',dict(offer,slots=[1]),other,400)
            req('interviews',dict(offer,slots=[base+i*3600 for i in range(4)]),other,400)
            req('interviews',dict(offer,location='javascript:void(0)'),other,400)
            req('interviews',dict(offer,duration=-5),other,400)
            req('interviews',dict(offer,target=sub['id']),other,404)
            sent=req('interviews',offer,other)[0][0]
            assert sent['host'] and not sent['unread'] and sent['status']=='Invited' and sent['revision']==1
            req('interviews',offer,other,409)
            assert not req('interviews',cookie=reviewer)[0] and not req('interviews',cookie=second_builder)[0]
            item=req('workspace',cookie=cookie)[0]['interviews'][0]
            assert item['person']=='Other recruiter' and item['unread'] and not item['host']
            assert 'Private shortlist discussion' not in json.dumps(item)
            assert 'meet.example.test' not in json.dumps(req('records',cookie=reviewer)[0])
            def response(action,rev,**kwargs):
                return dict(target=linked_id,action=action,revision=rev,**kwargs)
            req('interviews',response('read',1),other)
            assert req('interviews',cookie=cookie)[0][0]['unread']
            req('interviews',response('read',1),cookie)
            assert not req('interviews',cookie=cookie)[0][0]['unread']
            req('interviews',response('accept',1,chosen=base),other,403)
            req('interviews',response('accept',1,chosen=base+200),cookie,400)
            req('interviews',response('accept',1,chosen=base),second_builder,404)
            req('interviews',response('request',1,response=''),cookie,400)
            req('interviews',response('request',1,response='Friday morning works better.'),cookie)
            assert req('interviews',cookie=other)[0][0]['status']=='New times requested'
            req('interviews',response('accept',1,chosen=base),cookie,409)
            req('interviews',dict(offer,revision=2),other)
            confirmed=req('interviews',response('accept',3,chosen=base),cookie)[0][0]
            assert confirmed['chosen']==base and confirmed['status']=='Confirmed'
            req('interviews',dict(offer,revision=4),other,409)
            req('interviews',response('cancel',4),cookie,403)
            req('records',{'kind':'submission','data':dict(work,sprint_id=ownid)},second_builder)
            sub2=next(r for r in req('records',cookie=second_builder)[0] if r['kind']=='submission')
            req('interviews',dict(offer,target=sub2['id'],slots=[base+60]),other,409)
            first=next(r for r in req('records',cookie=cookie)[0] if r['kind']=='submission' and r['data'].get('sprint_id')==sid)
            req('interviews',dict(offer,target=first['id']),reviewer)
            req('interviews',dict(response('accept',1,chosen=base),target=first['id']),cookie,409)
            req('interviews',dict(response('decline',1,response='Unavailable'),target=first['id']),cookie)
            assert req('interviews',cookie=reviewer)[0][0]['status']=='Declined'
            req('interviews',response('cancel',4,message='Rescheduling'),other)
            assert req('interviews',cookie=other)[0][0]['status']=='Cancelled'
            req('interviews',dict(offer,revision=5,mode='In person',location='Studio 2'),other)
            req('interviews',dict(offer,target=sub2['id']),other)
            def simultaneous(args):
                who,id_,rev=args
                try:
                    req('interviews',dict(action='accept',target=id_,revision=rev,chosen=base),who)
                    return 200
                except AssertionError as exc:return exc.args[0][1]
            with ThreadPoolExecutor(max_workers=2) as pool:
                assert sorted(pool.map(simultaneous,[(cookie,linked_id,6),(second_builder,sub2['id'],1)]))==[200,409]
            assert len([x for x in req('interviews',cookie=other)[0] if x['status']=='Confirmed'])==1
            assert req('score',cookie=cookie)[0]['total']==before
            print('PASS: workspace snapshot, participant privacy, time validation, accept/decline, cancellation, rebooking, stale responses and concurrent overlaps')

            second=login('builder@example.test','test-password-123')
            req('logout',{},cookie)
            req('me',cookie=cookie,expected=401)
            req('me',cookie=second)
            req('password',{'current':'test-password-123','password':'new-password-123'},second)
            req('me',cookie=second,expected=401)
            login('builder@example.test','test-password-123',401)
            cookie=login('builder@example.test','new-password-123')
            req('reset_request',{'email':'builder@example.test'})
            first_code=json.loads(outbox.read_text())[2]
            req('reset_request',{'email':'builder@example.test'})
            token=json.loads(outbox.read_text())[2]
            assert token!=first_code
            req('reset',{'email':'builder@example.test','code':first_code,'password':'reset-password-123'},expected=400)
            req('reset',{'email':'legacy@example.test','code':token,'password':'reset-password-123'},expected=400)
            req('reset',{'email':'builder@example.test','code':token,'password':'reset-password-123'})
            req('reset',{'email':'builder@example.test','code':token,'password':'reset-password-123'},expected=400)
            req('me',cookie=cookie,expected=401)
            cookie=login('builder@example.test','reset-password-123')
            second=login('builder@example.test','reset-password-123')
            req('logout_all',{},cookie)
            req('me',cookie=second,expected=401)
            print('PASS: per-device logout, password changes, reset, all-session revocation')
            for _ in range(6): login('unknown@example.test','wrong-password',401)
            login('unknown@example.test','wrong-password',429)
            print('PASS: rate limiter')
            print('V31 social actions, messaging, community, interview and recruiter workflow and security smoke test passed (local database + simulated email delivery).')
        finally:
            process.terminate();process.wait(timeout=10)
if __name__=='__main__':run()
