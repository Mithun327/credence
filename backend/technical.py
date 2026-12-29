"""Local evidence intake; never executes submitted code or treats heuristics as proof."""
import ast, hashlib, re
from urllib.parse import urlsplit

def inspect(data):
    code=data.get('code',''); url=data.get('url',''); path=data.get('path','').strip()
    if not isinstance(code,str) or not 20<=len(code)<=40000 or not path or len(path)>200: raise ValueError('Invalid source evidence')
    u=urlsplit(url)
    if u.scheme!='https' or u.netloc.lower()!='github.com' or not re.fullmatch(r'/[\w.-]+/[\w.-]+/?',u.path) or u.query or u.fragment: raise ValueError('Use a GitHub repository URL')
    normalized=' '.join(code.split())
    report={'url':url,'path':path,'sha256':hashlib.sha256(code.encode()).hexdigest(),'fingerprint':hashlib.sha256(normalized.encode()).hexdigest(),'lines':len(code.splitlines()),'syntax':'Not checked for this language','functions':None}
    if path.endswith('.py'):
        try:
            tree=ast.parse(code); funcs=[n.name for n in ast.walk(tree) if isinstance(n,(ast.FunctionDef,ast.AsyncFunctionDef))]; report['syntax']='Python parse passed'; report['functions']=len(funcs)
        except (SyntaxError,ValueError,RecursionError): report['syntax']='Python parse failed'
    symbol=re.search(r'\b(?:function|class|func|fn|def|const)\s+([a-zA-Z_]\w*)',code)
    report['symbol']=symbol.group(1)[:80] if symbol else None
    report['long_lines']=sum(len(line)>120 for line in code.splitlines())
    report['todos']=len(re.findall(r'\b(?:TODO|FIXME)\b',code))
    return report

# Bounded public GitHub API import. No execution or arbitrary URL fetching.
def import_repo(url):
    import json, base64, urllib.request, urllib.error, os
    from urllib.parse import quote
    u=urlsplit(url)
    if u.scheme!='https' or u.netloc!='github.com' or u.query or u.fragment or not re.fullmatch(r'/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/?',u.path): raise ValueError('Use a public GitHub repository URL')
    owner,repo=u.path.strip('/').split('/'); repo=repo.removesuffix('.git')
    if owner in ('.','..') or repo in ('','.','..'): raise ValueError('Invalid repository')
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self,*args,**kwargs): return None
    opener=urllib.request.build_opener(NoRedirect())
    def get(path):
        headers={'User-Agent':'Credence-V26','Accept':'application/vnd.github+json'}
        token=os.environ.get('CREDENCE_GITHUB_TOKEN')
        if token: headers['Authorization']='Bearer '+token
        try:
            with opener.open(urllib.request.Request('https://api.github.com'+path,headers=headers),timeout=10) as r:
                raw=r.read(4000001)
            if len(raw)>4000000: raise ValueError('GitHub response too large')
            return json.loads(raw)
        except (OSError,urllib.error.URLError) as e: raise ValueError('GitHub import failed; check public access, connection or rate limit') from e
    root='/repos/'+quote(owner,safe='')+'/'+quote(repo,safe='')
    meta=get(root)
    if meta.get('private'): raise ValueError('Only public repositories supported')
    commit=get(root+'/commits/'+quote(meta['default_branch'],safe=''))['sha']
    tree=get(root+'/git/trees/'+commit+'?recursive=1')
    files=[x for x in tree['tree'] if x.get('type')=='blob' and 20<=x.get('size',0)<=40000 and x['path'].endswith(('.py','.js','.ts','.tsx','.jsx','.java','.cpp','.c','.go','.rs')) and not any(p in ('node_modules','vendor','dist','build','.venv') for p in x['path'].split('/'))]
    files.sort(key=lambda x:(x['path'].count('/'),x['path']))
    reports=[]; sources=[]
    for f in files[:5]:
        blob=get(root+'/git/blobs/'+f['sha']); code=base64.b64decode(blob['content']).decode('utf-8',errors='replace')
        if len(code)<20: continue
        report=inspect({'url':url,'path':f['path'],'code':code}); reports.append(report); sources.append(code)
    if not reports: raise ValueError('No supported source files found')
    result=dict(reports[0]); result['code']=sources[0]; result['repository']={'commit':commit,'files':[{k:r[k] for k in ('path','lines','syntax','functions','sha256','fingerprint')} for r in reports],'eligible_files':len(files),'tree_truncated':bool(tree.get('truncated'))}
    result['repository']['test_files']=sum(bool(re.search(r'(^|/)(tests?/|test_)|[._](test|spec)\.',f['path'],re.I)) for f in files)
    try:
        history=get(root+'/commits?sha='+quote(commit,safe='')+'&per_page=30')
        counts={}
        days=set()
        for item in history:
            author=(item.get('author') or {}).get('login')
            if author:counts[author]=counts.get(author,0)+1
            date=item['commit']['author']['date'][:10]
            days.add(date)
        result['repository']['history']=dict(commits=len(history),days=len(days),accounts=len(counts),top=sorted(counts.items(),key=lambda x:-x[1])[:3])
    except (ValueError,KeyError,TypeError,AttributeError):
        result['repository']['history']=None
    return result
