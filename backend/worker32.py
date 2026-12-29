"""Private beta worker. Only vetted fixtures should be used on a developer PC."""
import base64,hashlib,json,secrets,subprocess,threading,time,sys
from storage import db
import lab32
IMAGE='credence-lab:32'
class Unavailable(Exception):pass

def remove(name):
    subprocess.run(['docker','rm','-f',name],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=15)

def command(name,network='none'):
    return ['docker','run','--pull=never','--rm','-i','--name',name,'--network',network,'--user','10001:10001','--cap-drop=ALL','--security-opt=no-new-privileges','--read-only','--tmpfs','/tmp:rw,exec,nosuid,nodev,size=256m,mode=1777','--pids-limit','160','--memory','768m','--memory-swap','768m','--cpus','1','--log-driver','none',IMAGE]

def invoke(info,limit,network='none'):
    name='cr32-'+secrets.token_hex(10)
    proc=subprocess.Popen(command(name,network),stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
    output=bytearray()
    def collect():
        output.extend(proc.stdout.read(65537))
        if len(output)>65536:proc.kill()
    reader=threading.Thread(target=collect,daemon=True);reader.start()
    def send():
        try:proc.stdin.write(json.dumps(info).encode());proc.stdin.close()
        except OSError:pass
    threading.Thread(target=send,daemon=True).start()
    try:
        try:proc.wait(timeout=limit)
        except subprocess.TimeoutExpired:
            proc.kill();proc.wait();remove(name)
            if info['mode']=='probe':raise Unavailable()
            return None,'Time limit exceeded'
        reader.join(3)
        if reader.is_alive():raise Unavailable()
        if len(output)>65536:remove(name);return None,'Output limit exceeded'
        if proc.returncode in (125,126,127) or (info['mode']!='program' and proc.returncode):raise Unavailable()
        if proc.returncode:return None,'Build or runtime failure'
        return bytes(output),''
    finally:
        if proc.poll() is None:proc.kill();remove(name)

def api(source,t):
    name='cr32-'+secrets.token_hex(10)
    p=subprocess.Popen(command(name),stdin=subprocess.PIPE,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    def send():
        try:p.communicate(json.dumps(dict(source,mode='server')).encode())
        except OSError:pass
    thread=threading.Thread(target=send,daemon=True);thread.start()
    try:
        for _ in range(25):
            if p.poll() is not None:
                if p.returncode in (125,126,127):raise Unavailable()
                return False,'Server stopped before test'
            r=subprocess.run(['docker','inspect','-f','{{.State.Running}}',name],capture_output=True,timeout=6)
            if r.stdout.strip()==b'true':break
            time.sleep(.15)
        else:raise Unavailable()
        raw,msg=invoke(dict(mode='probe',test=t),15,'container:'+name)
        if msg:raise Unavailable()
        return json.loads(raw)
    finally:
        remove(name)
        if p.poll() is None:p.kill()
        thread.join(2)

def evaluate(job):
    mode=job['plan']['mode']
    source=dict(payload=job['payload'],ext=job['score']['ext'])
    if hashlib.sha256(base64.b64decode(source['payload'])).hexdigest()!=job['score']['digest']:raise Unavailable()
    results=[]
    for test in job['plan']['tests']:
        for width in ([390,1440] if mode=='browser' else [0]):
            start=time.monotonic()
            if mode=='program':
                raw,msg=invoke(dict(source,mode=mode,stdin=test['stdin']),50 if source['ext'] in ('go','cpp','java','c') else 8)
                passed=False
                if raw is not None:
                    normalize=lambda s:s.replace(b'\r\n',b'\n').rstrip(b'\n')
                    passed=normalize(raw)==normalize(test['stdout'].encode())
                    msg='Output matched' if passed else 'Output mismatch'
            elif mode=='browser':
                raw,msg=invoke(dict(source,mode=mode,width=width,test=test),40)
                passed,msg=json.loads(raw) if raw else (False,msg)
            elif mode=='api':passed,msg=api(source,test)
            else:raise Unavailable()
            results.append(dict(label=test['name']+(f' · {width}px' if width else ''),passed=passed,note=msg,ms=round((time.monotonic()-start)*1000)))
    return results

def main():
    import release
    if not release.lab_enabled():raise SystemExit('Runnable execution is restricted to trusted local practice. Do not use this worker for public uploads.')
    subprocess.run(['docker','image','inspect',IMAGE],stdout=subprocess.DEVNULL,check=True,timeout=15)
    print('Credence test worker ready. Press Ctrl+C to stop.',flush=True)
    while True:
        try:
            with db() as c:job=lab32.claim(c)
        except Exception as e:
            if '--once' in sys.argv:raise
            print('Queue unavailable. Check the server and database.',type(e).__name__,flush=True)
            time.sleep(15);continue
        if not job:
            if '--once' in sys.argv:return
            time.sleep(5);continue
        issue='';checks=[]
        try:checks=evaluate(job)
        except Exception as e:
            print('Worker error:',type(e).__name__,flush=True)
            issue='Test infrastructure unavailable. No points awarded or deducted.'
        with db() as c:lab32.complete(c,job,checks,issue)
        print('Submission',job['id'],issue or 'tested',flush=True)
        if '--once' in sys.argv:return
if __name__=='__main__':main()
