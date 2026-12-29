"""Private storage for member-visible, re-encoded photographs."""
import base64, io, json, secrets, time
from PIL import Image, ImageOps
from sprints import SprintError,identifier
from storage import MODE

def clean_image(raw,kind):
    try:
        if not isinstance(raw,str) or len(raw)>2800000:raise ValueError
        with Image.open(io.BytesIO(base64.b64decode(raw,validate=True)),formats=['JPEG','PNG','WEBP']) as image:
            if image.width*image.height>12000000 or getattr(image,'is_animated',False):raise ValueError
            image=ImageOps.exif_transpose(image).convert('RGB')
            image.thumbnail({'portrait':(512,512),'banner':(1600,900)}.get(kind,(1600,1600)),Image.Resampling.LANCZOS)
            buf=io.BytesIO()
            image.save(buf,'JPEG',quality=84)
            return base64.b64encode(buf.getvalue()).decode('ascii')
    except (ValueError,TypeError,OSError,SyntaxError,Image.DecompressionBombError,OverflowError):
        raise SprintError('Choose a smaller JPG, PNG or WebP photo.')

def remove(c,row):
    for key in json.loads(row['data']).get('photos',[]):
        if isinstance(key,str):
            c.execute('DELETE FROM photos WHERE token=? AND uid=?',(key,row['uid']))
    if row['kind']=='post':
        for kind in ('comment','reaction','bookmark'):
            c.execute('DELETE FROM records WHERE kind=? AND json_extract(data,"$.target")=?',(kind,row['id']))
    c.execute('DELETE FROM records WHERE id=?',(row['id'],))

def change(c,user,d):
    uid=user['id']
    kind=d.get('kind')
    if kind not in ('post','portrait','banner','remove'):raise SprintError('Invalid action.')
    photos=d.get('images',[])
    if not isinstance(photos,list) or len(photos)>(4 if kind=='post' else 1):raise SprintError('Check photo count.')
    body=d.get('body','')
    if not isinstance(body,str) or len(body)>5000:raise SprintError('Keep posts under 5,000 characters.')
    achievement=d.get('achievement','')
    if not isinstance(achievement,str) or len(achievement)>140 or chr(0) in achievement:raise SprintError('Use an achievement title up to 140 characters.')
    achievement=achievement.strip() if kind=='post' else ''
    images=[clean_image(x,kind) for x in photos]
    if MODE=='sqlite':c.execute('BEGIN IMMEDIATE')
    else:c.execute('SELECT id FROM users WHERE id=? FOR UPDATE',(uid,)).fetchone()
    if kind=='remove':
        row=c.execute("SELECT * FROM records WHERE id=? AND uid=? AND kind IN ('post','portrait','banner')",(identifier(d.get('target')),uid)).fetchone()
        if not row:raise SprintError('Item unavailable.',404)
        remove(c,row)
        return
    project=None
    if kind=='post' and d.get('project'):
        row=c.execute("SELECT data FROM records WHERE id=? AND uid=? AND kind='public'",(identifier(d['project']),uid)).fetchone()
        if not row:raise SprintError('Choose your own portfolio project.')
        source=json.loads(row['data'])
        project={k:str(source.get(k,''))[:limit] for k,limit in [('title',180),('description',400),('url',2048)]}
    if not project and not images and (kind!='post' or not (body.strip() or achievement)):raise SprintError('Add a photo or text.')
    if kind!='post':
        for row in c.execute('SELECT * FROM records WHERE uid=? AND kind=?',(uid,kind)).fetchall():remove(c,row)
    keys=[]
    for image in images:
        keys.append(secrets.token_hex(20))
        c.execute('INSERT INTO photos(token,uid,jpeg) VALUES(?,?,?)',(keys[-1],uid,image))
    data={'photos':keys,'achievement':achievement,'body':body.strip() if kind=='post' else ''}
    if project:data['project']=project
    c.execute('INSERT INTO records(uid,kind,data,created) VALUES(?,?,?,?)',(uid,kind,json.dumps(data),int(time.time())))


def interact(c,user,d):
    """Serialize writes to one post and return only the changed record."""
    uid=user['id']
    target=identifier(d.get('target'))
    ref=identifier(d.get('comment')) if d.get('comment') else None
    if not target or (d.get('comment') and not ref):raise SprintError('Invalid target.')
    if MODE=='sqlite':c.execute('BEGIN IMMEDIATE')
    lock=' FOR UPDATE' if MODE=='postgres' else ''
    if not c.execute("SELECT id FROM records WHERE kind='post' AND id=?"+lock,(target,)).fetchone():
        raise SprintError('This post is no longer available.',404)
    data={'target':target}
    if ref:
        row=c.execute("SELECT data FROM records WHERE kind='comment' AND id=?",(ref,)).fetchone()
        parent=json.loads(row['data']) if row else {}
        if parent.get('target')!=target:raise SprintError('Comment unavailable.',404)
    if d.get('action')=='like':
        if type(d.get('liked')) is not bool:raise SprintError('Choose a reaction.')
        kind='reaction'
        if ref:data['comment']=ref
        existing=c.execute("""SELECT id,data,created FROM records WHERE kind='reaction'
            AND uid=? AND json_extract(data,"$.target")=? ORDER BY id""",(uid,target)).fetchall()
        matches=[r for r in existing if (json.loads(r['data']).get('comment') or None)==ref]
        for r in (matches[1:] if d['liked'] else matches):
            c.execute('DELETE FROM records WHERE id=?',(r['id'],))
        if not d['liked']:return None
        choice=d.get('reaction','Like')
        if choice not in ('Like','Celebrate','Insightful','Support'):raise SprintError('Choose a reaction.')
        if choice!='Like':data['reaction']=choice
        if matches and json.loads(matches[0]['data'])!=data:
            c.execute("UPDATE records SET data=? WHERE id=?",(json.dumps(data),matches[0]['id']))
        if matches:return dict(id=matches[0]['id'],created=matches[0]['created'],uid=uid,kind=kind,data=data,name=user['name'])
    elif d.get('action')=='comment':
        kind='comment'
        body=d.get('body')
        if not isinstance(body,str) or not 1<=len(body.strip())<=5000 or chr(0) in body:raise SprintError('Write between 1 and 5,000 characters.')
        data['body']=body.strip()
        if ref:
            data['parent']=identifier(parent.get('parent')) or ref
            data['reply_to']=ref
    else:raise SprintError('Invalid action.')
    now=int(time.time())
    rid=c.execute('INSERT INTO records(uid,kind,data,created) VALUES(?,?,?,?) RETURNING id',(uid,kind,json.dumps(data),now)).fetchone()['id']
    return dict(id=rid,uid=uid,kind=kind,data=data,created=now,name=user['name'])
