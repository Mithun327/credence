"""No database needed. Run only trusted, bundled examples through Docker."""
import base64, hashlib, os, sys, json
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'backend'))
os.environ.update(CREDENCE_DB_MODE='sqlite',DATABASE_URL='')
import worker32,lab32

def check(mode,ext,raw,tests,expected):
    plan=lab32.plan(dict(benchmark=mode,suite=json.dumps(tests)),[])
    job=dict(plan=plan,score=dict(ext=ext,digest=hashlib.sha256(raw).hexdigest()),payload=base64.b64encode(raw).decode())
    got=worker32.evaluate(job)
    if [r['passed'] for r in got]!=expected:raise RuntimeError(str(got))
    print('PASS',mode,ext,flush=True)

examples=root/'examples'
sources={'py':(examples/'sum.py').read_bytes(),'js':(examples/'sum.js').read_bytes(),
 'c':b'#include <stdio.h>\nint main(){int a,b;scanf("%d%d",&a,&b);printf("%d",a+b);return 0;}',
 'cpp':b'#include <iostream>\nint main(){int a,b;std::cin>>a>>b;std::cout<<a+b;}',
 'go':b'package main\nimport "fmt"\nfunc main(){var a,b int;fmt.Scan(&a,&b);fmt.Print(a+b)}',
 'java':b'import java.util.Scanner;public class Main{public static void main(String[] a){Scanner s=new Scanner(System.in);System.out.println(s.nextInt()+s.nextInt());}}',
 'rb':b'puts STDIN.read.split.map(&:to_i).sum',
 'php':b'<?php echo array_sum(explode(" ",trim(stream_get_contents(STDIN))));'}
if __name__=='__main__':
    for ext,raw in sources.items():
        check('program',ext,raw,[dict(name='Add',stdin='2 3',stdout='5')],[True])
    check('program','py',sources['py'],[dict(name='Wrong expected',stdin='8 4',stdout='2')],[False])
    check('api','py',(examples/'api.py').read_bytes(),[
        dict(name='Read status',method='GET',path='/status',body='',status='200',json='{"ready":true}'),
        dict(name='Create item',method='POST',path='/items',body='{"name":"Pen"}',status='201',json='{"saved":"Pen"}')],[True,True])
    check('browser','html',(examples/'cart.html').read_bytes(),[
        dict(name='Add',steps='click #add',expect='Cart: 1'),
        dict(name='Reset',steps='click #add\nclick #reset',expect='Cart: 0'),
        dict(name='Negative control',steps='click #add',expect='Cart: 98')],[True,True,True,True,False,False])
    print('Docker self-test passed.')
