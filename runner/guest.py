"""Container entrypoint. No host mounts or credentials. One disposable case."""
import base64,io,json,os,sys,subprocess,time,zipfile,http.client
from pathlib import Path
from urllib.parse import urlsplit,unquote

FILES={'py':'main.py','js':'main.js','cpp':'main.cpp','c':'main.c','java':'Main.java','go':'main.go','rb':'main.rb','php':'main.php'}
BUILD={'c':['gcc','main.c','-o','solution'],'cpp':['g++','-std=c++17','main.cpp','-o','solution'],'java':['javac','-J-Xmx128m','Main.java'],'go':['go','build','-o','solution','main.go']}
EXEC={'py':['python','-B','main.py'],'js':['node','main.js'],'java':['java','-Xmx128m','Main'],'rb':['ruby','main.rb'],'php':['php','main.php']}
def program(ext,raw,stdin):
    Path(FILES[ext]).write_bytes(raw)
    if ext in BUILD:
        if subprocess.run(BUILD[ext],stdin=subprocess.DEVNULL,timeout=38).returncode:sys.exit(42)
    Path('input.txt').write_bytes(stdin.encode())
    with open('input.txt','rb') as f:os.dup2(f.fileno(),0)
    args=EXEC.get(ext,['./solution'])
    os.execvp(args[0],args)

def assets(ext,raw):
    if ext=='html':return {'index.html':raw}
    files={};total=0
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        if len(z.infolist())>200:raise ValueError()
        for entry in z.infolist():
            if entry.is_dir():continue
            name=entry.filename
            if name.startswith('/') or '\\' in name or '..' in name.split('/') or name in files:raise ValueError()
            total+=entry.file_size
            if total>6000000:raise ValueError()
            files[name]=z.read(entry)
    if 'index.html' not in files:raise ValueError()
    return files

def browser(ext,raw,t,width):
    from playwright.sync_api import sync_playwright,Error
    from mimetypes import guess_type
    try:files=assets(ext,raw)
    except Exception:return False,'Invalid site archive or missing root index.html'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,args=['--disable-dev-shm-usage'])
        ctx=browser.new_context(viewport={'width':width,'height':850},service_workers='block',accept_downloads=False)
        def serve(route):
            u=urlsplit(route.request.url)
            path=unquote(u.path.lstrip('/') or 'index.html')
            if u.netloc!='site.test' or path not in files:return route.abort()
            route.fulfill(body=files[path],content_type=guess_type(path)[0] or 'application/octet-stream')
        ctx.route('**/*',serve)
        page=ctx.new_page();page.set_default_timeout(2500)
        errors=[];page.on('pageerror',lambda _: errors.append(True))
        step='Load page'
        try:
            page.goto('https://site.test/',wait_until='domcontentloaded',timeout=5000)
            for i,line in enumerate(t['steps'].splitlines()):
                step='Action '+str(i+1)
                parts=line.split(' ',2)
                if parts[0]=='reload':page.reload(wait_until='domcontentloaded')
                elif parts[0]=='fill':page.locator(parts[1]).fill(parts[2])
                else:page.locator(parts[1]).click()
            step='Expected text'
            page.get_by_text(t['expect'],exact=True).first.wait_for(state='visible')
            step='Horizontal layout'
            if page.evaluate('document.documentElement.scrollWidth > window.innerWidth + 2'):return False,'Page overflows horizontally'
            if errors:return False,'Unhandled page error'
            return True,'Visible result, no overflow or uncaught page error observed'
        except Error:return False,step+' failed or timed out'
        finally:browser.close()

def probe(t):
    for _ in range(50):
        try:
            conn=http.client.HTTPConnection('127.0.0.1',8080,timeout=3)
            conn.connect();break
        except OSError:time.sleep(.1)
    else:return False,'Server did not open port 8080'
    try:
        conn.request(t['method'],t['path'],t['body'].encode(),{'Content-Type':'application/json'})
        response=conn.getresponse()
        if str(response.status)!=t['status']:return False,'HTTP '+str(response.status)
        data=response.read(65537)
        if len(data)>65536:return False,'Response exceeds 64 KiB'
        canonical=lambda v:json.dumps(json.loads(v),sort_keys=True)
        if canonical(data)!=canonical(t['json']):return False,'JSON mismatch'
        return True,'HTTP status and JSON matched'
    except (OSError,http.client.HTTPException,ValueError,RecursionError):return False,'Invalid response or timeout'
    finally:conn.close()

if __name__=='__main__':
    info=json.load(sys.stdin)
    raw=base64.b64decode(info.get('payload',''))
    mode=info['mode']
    if mode=='program':program(info['ext'],raw,info['stdin'])
    if mode=='server':
        Path(FILES[info['ext']]).write_bytes(raw)
        os.environ['PORT']='8080'
        args=EXEC[info['ext']]
        os.execvp(args[0],args)
    result=probe(info['test']) if mode=='probe' else browser(info['ext'],raw,info['test'],info['width'])
    print(json.dumps(result))
