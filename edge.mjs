// Same-origin API gateway. Only the frontend directory is served as assets.
function error(message,status=503){
  return Response.json({error:message},{status,headers:{'Cache-Control':'no-store'}});
}
export default {
 async fetch(request,env,ctx){
  const u=new URL(request.url);
  if(!u.pathname.startsWith('/api/'))return error('Not found',404);
  if(!['GET','POST'].includes(request.method))return error('Method unavailable',405);
  if(request.method==='POST' && request.headers.get('origin')!==u.origin)return error('Invalid origin',403);
  const anonymous=request.method==='GET' && u.pathname==='/api/workspace' &&
    !/(?:^|;\s*)sid=[^;]+/.test(request.headers.get('cookie')||'');
  const base=env.API_ORIGIN;
  const configured=/^https:\/\/[a-z0-9-]+\.up\.railway\.app$/.test(base);
  if(anonymous){
    if(configured)ctx.waitUntil(fetch(base+'/api/health',{redirect:'manual'}).then(r=>r.body?.cancel()).catch(()=>{}));
    return error('Sign in required',401);
  }
  if(!configured)return error('Beta server setup is incomplete.');
  const headers=new Headers();
  for(const key of ['cookie','content-type','origin','x-credence-account','accept','last-event-id']){
    if(request.headers.has(key))headers.set(key,request.headers.get(key));
  }
  try{
    let body;
    if(request.method==="POST"){
      const limit=u.pathname==="/api/community"?11500000:u.pathname==='/api/submit_build'?1550000:100000;
      const size=Number(request.headers.get("content-length"));
      if(!(size>0 && size<limit))return error("Invalid upload size",413);
      body=await request.arrayBuffer();
      if(body.byteLength!==size)return error("Incomplete request",400);
    }
    const res=await fetch(base+u.pathname+u.search,{method:request.method,headers,body,redirect:'manual',cache:'no-store'});
    if((res.status>=300 && res.status<400)||res.status>=502){
      await res.body?.cancel();
      return error(request.method==='POST'?'Connection interrupted. Check whether your change was saved before retrying.':'Server is starting or unavailable. Please retry shortly.');
    }
    const out=new Response(res.body,res);
    out.headers.set('Cache-Control','private, no-store');
    return out;
  }catch{
    return error(request.method==='POST'?'Check whether your change was saved before retrying.':'Server unavailable. Please retry shortly.');
  }
 }
}
