// ZS_PHASE124_NEW_ISOLATED_NATIVE_ONLY_20261123
// Do not import or deploy in ANY business Worker. Synthetic one-run D1 only.
// No LINE, GAS, real users, opening balance, endpoints or credentials.
export const MARKER='ZS_PHASE124_NEW_ISOLATED_NATIVE_ONLY_20261123';
const SYN='SYN_P124_FICTIONAL_D1_ONLY';
const OP='SYN-P124-NATIVE-CAS-ONE';
const dead=()=>new Response('fixture_disabled',{status:503,headers:{
  'cache-control':'no-store','x-zs-p124':MARKER
}});
function reply(body,status=200){
  return new Response(JSON.stringify(body),{status,headers:{
    'content-type':'application/json; charset=utf-8','cache-control':'no-store'
  }});
}
function fixture(req,env) {
  // No authorized real API paths, never enable CORS or expose a public
  // general purpose SQL endpoint. A random ephemeral test key is generated
  // by the GitHub runner and never printed or committed.
  if(env?.P124_SYN_PROBE_MODE!==SYN ||
     !env?.P124_RUN_DB ||
     typeof env.P124_RUN_DB.batch!=='function' ||
     typeof env.P124_RUN_DB.withSession!=='function' ||
     typeof env.P124_RUN_DB.prepare!=='function' ||
     typeof env.P124_RUN_PROBE_KEY!=='string' ||
     env.P124_RUN_PROBE_KEY.length<43 ||
     req.headers.get('x-zs-p124-probe')!==env.P124_RUN_PROBE_KEY)return false;
  return true;
}
async function readonly(db,bookmark){
  const session=bookmark ? db.withSession(bookmark) : db.withSession('first-primary');
  const row=await session.prepare('SELECT version FROM p124_state WHERE id=1').first();
  const audit=await session.prepare('SELECT COUNT(*) AS n FROM p124_audit').first();
  const guard=await session.prepare('SELECT COUNT(*) AS n FROM p124_guard').first();
  const stamp=session.getBookmark();
  if(!row||!Number.isSafeInteger(row.version)||
    !Number.isSafeInteger(audit?.n)||!Number.isSafeInteger(guard?.n) ||
    typeof stamp!=='string'||!stamp.length)throw Error('SYN_P124_READ_INCOMPLETE');
  return {status:'synthetic_read_only',version:row.version,auditCount:audit.n,
    guardCount:guard.n,bookmark:stamp,writeAllowed:false,retryAllowed:false,
    primaryProofRequested:!bookmark};
}
async function runBatch(db,mode) {
  const session=db.withSession('first-primary');
  const update=session.prepare('UPDATE p124_state SET version=version+1 WHERE id=1 AND version=0');
  const guard=mode==='fault'
    ? session.prepare("INSERT INTO p124_guard(op,changed) VALUES('SYN-P124-FAULT',0)")
    : session.prepare("INSERT INTO p124_guard(op,changed) VALUES(?,changes())").bind(OP);
  const audit=session.prepare("INSERT INTO p124_audit(op,version) SELECT ?,version FROM p124_state WHERE id=1").bind(OP);
  // The deliberately failed CHECK in fault mode must roll back UPDATE.
  // In race mode the 0-row UPDATE causes CHECK(changed=1) rollback.
  await session.batch([update,guard,audit]);
  const bookmark=session.getBookmark();
  if(typeof bookmark!=='string'||!bookmark.length)throw Error('SYN_P124_BOOKMARK_MISSING');
  return {status:'synthetic_committed',bookmark};
}
export default {
  async fetch(request,env){
    if(!fixture(request,env))return dead();
    const url=new URL(request.url);
    if(url.pathname==='/__p124/read'&&request.method==='GET'){
      if([...url.searchParams.keys()].some(k=>k!=='bookmark') ||
        url.searchParams.getAll('bookmark').length>1)return dead();
      const bookmark=url.searchParams.get('bookmark');
      if(bookmark!==null &&
        (bookmark.length<10||bookmark.length>512||
         !/^[A-Za-z0-9:_-]+$/.test(bookmark)))return dead();
      try{return reply(await readonly(env.P124_RUN_DB,bookmark));}
      catch{return reply({status:'manual_review',writeAllowed:false,retryAllowed:false},409);}
    }
    if(url.pathname==='/__p124/fault'&&request.method==='POST'&&url.search===''){
      try{
        await runBatch(env.P124_RUN_DB,'fault');
        // A deliberately invalid constraint must never commit.
        return reply({status:'unsafe_fault_succeeded'},500);
      }catch{return reply({status:'synthetic_fault_rolled_back'},409);}
    }
    if(url.pathname==='/__p124/cas'&&request.method==='POST'&&url.search===''){
      try{return reply(await runBatch(env.P124_RUN_DB,'cas'));}
      catch{return reply({status:'synthetic_conflict_or_failure'},409);}
    }
    return dead();
  }
};
