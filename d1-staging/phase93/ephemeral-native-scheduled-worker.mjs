/**
 * Phase93 ONLY: isolated RUN-ID Worker scheduled() + native D1 atomic trigger
 * lab. Not imported by cloudflare-worker/ and never deployed to existing Worker.
 * Binds only P93_NEW_DB, created during this exact GitHub Actions run.
 * All rows/IDs/ledger are SYN- fictional. No LINE, OIDC, users or production.
 */
export const P93_OWNER='ZS_P93_DISPOSABLE_ONLY_20261123';
const ok=(status,data)=>new Response(JSON.stringify(data),{status,headers:{
 'content-type':'application/json; charset=utf-8','cache-control':'no-store, private',
 'x-content-type-options':'nosniff','referrer-policy':'no-referrer',
 'x-p93-owner':P93_OWNER
}});
function validEnv(env){
 return env?.P93_OWNER===P93_OWNER&&
   /^\d{8,15}-[1-9]\d{0,2}$/.test(env?.P93_RUN_MARK||'')&&
   /^[a-f0-9]{64}$/.test(env?.P93_AUTH_HASH||'')&&
   env?.P93_NEW_DB&&typeof env.P93_NEW_DB.prepare==='function';
}
function todayJST(ms=Date.now()){
 const dt=new Date(ms);
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{
  timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'
 }).formatToParts(dt).map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day;
}
function endJST(day){
 const y=Number(day.slice(0,4)),m=Number(day.slice(5,7)),d=Number(day.slice(8));
 return new Date(Date.UTC(y,m+(d>=25?1:0),0)).toISOString().slice(0,10);
}
function isCivilDay(s){
 return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&
   new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
}
function onlyOwn(id,env){
 return typeof id==='string'&&
  new RegExp('^SYN-P93-'+env.P93_RUN_MARK+'-(NOV|DEC|MANUAL|RACE|FAIL|LOCK|LATE)$').test(id);
}
async function authorize(request,env){
 const got=request.headers.get('x-p93-probe-key');
 if(typeof got!=='string'||!/^[A-Za-z0-9_-]{40,90}$/.test(got))return false;
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(got));
 const hex=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
 if(hex.length!==env.P93_AUTH_HASH.length)return false;
 let different=0;for(let i=0;i<hex.length;i++)
   different|=hex.charCodeAt(i)^env.P93_AUTH_HASH.charCodeAt(i);
 return different===0;
}
async function release(db,env,{id,expectedVersion,mode,asOf,operationId}){
 if(!onlyOwn(id,env)||!isCivilDay(asOf)||
    !Number.isSafeInteger(expectedVersion)||expectedVersion<0||
    !['auto','manual'].includes(mode)||
    typeof operationId!=='string'||
    !operationId.startsWith('SYN-P93-'+env.P93_RUN_MARK+'-')||
    operationId.length>100) return {ok:false,code:'REJECTED_SYN_INPUT'};
 const actor=mode==='auto'?'SYN-SCHEDULER':'SYN-ADMIN';
 const prior=await db.prepare(
   'SELECT practice_id,actor FROM z_p93_audit WHERE operation_id=?'
 ).bind(operationId).first();
 if(prior){
   if(prior.practice_id!==id||prior.actor!==actor)
     return {ok:false,code:'OP_ID_REUSE'};
   return {ok:true,replayed:true};
 }
 const row=await db.prepare(
   'SELECT day,enabled,version FROM z_p93_practice WHERE practice_id=?'
 ).bind(id).first();
 if(!row)return {ok:false,code:'NOT_FOUND'};
 if(row.enabled===1)return {ok:true,alreadyPublished:true};
 if(row.version!==expectedVersion)return {ok:false,code:'VERSION_CONFLICT'};
 if(row.day<asOf||(mode==='auto'&&row.day>endJST(asOf)))
   return {ok:false,code:'OUTSIDE_WINDOW'};
 try{
  // ONE native SQLite UPDATE. Its triggers insert a P-row and audit.
  // Any audit constraint failure aborts the entire UPDATE, including ledger,
  // so there is no public enabled=true on partial success.
  const changed=await db.prepare(
   'UPDATE z_p93_practice SET enabled=1,version=version+1,'+
   'release_operation=?,release_actor=? WHERE practice_id=? AND enabled=0 AND version=?'
  ).bind(operationId,mode==='auto'?'SYN-SCHEDULER':'SYN-ADMIN',id,expectedVersion).run();
  if(changed.meta?.changes===1)return {ok:true,published:true};
  return {ok:false,code:'VERSION_CONFLICT'};
 }catch(_){
  // No raw SQL errors, IDs or tokens in HTTP responses or logs.
  return {ok:false,code:'TRANSACTION_ABORT'};
 }
}
async function due(env,asOf,kind){
 const db=env.P93_NEW_DB;
 const list=await db.prepare(
   'SELECT practice_id,version FROM z_p93_practice WHERE enabled=0 AND day>=? AND day<=? ORDER BY day,practice_id'
 ).bind(asOf,endJST(asOf)).all();
 let success=0,blocked=0;
 for(const x of list.results||[]){
  const v=await release(db,env,{id:x.practice_id,expectedVersion:x.version,
    asOf,mode:'auto',operationId:'SYN-P93-'+env.P93_RUN_MARK+'-AUTO-'+x.practice_id.split('-').at(-1)});
  if(v.published)success++;else blocked++;
 }
 if(kind==='scheduled'){
  // ONLY native Cloudflare scheduled() may create this real-Cron marker.
  const tick='SYN-P93-'+env.P93_RUN_MARK+'-TICK';
  await db.prepare(
   'INSERT OR IGNORE INTO z_p93_tick(tick_id,day,applied,blocked,source) VALUES(?,?,?,?,?)'
  ).bind(tick,asOf,success,blocked,'scheduled').run();
 }
 return {ok:true,attempted:(list.results||[]).length,published:success,blocked};
}
export default {
 async fetch(request,env){
  if(!validEnv(env))return ok(404,{ok:false,code:'DISABLED'});
  if(!await authorize(request,env))return ok(404,{ok:false,code:'NOT_FOUND'});
  let url;try{url=new URL(request.url);}catch{return ok(400,{ok:false,code:'BAD_URL'});}
  if(url.search||url.hash)return ok(404,{ok:false,code:'NOT_FOUND'});
  if(request.method==='GET'&&url.pathname==='/p93/status'){
   const counts=await env.P93_NEW_DB.prepare(
    "SELECT (SELECT COUNT(*) FROM z_p93_practice WHERE enabled=1) AS released,"+
    "(SELECT COUNT(*) FROM z_p93_ledger WHERE kind='practice') AS ledger,"+
    "(SELECT COUNT(*) FROM z_p93_audit) AS audit,"+
    "(SELECT COUNT(*) FROM z_p93_tick WHERE source='scheduled') AS cron"
   ).first();
   return ok(200,{ok:true,fictional:true,...counts});
  }
  if(request.method==='GET'&&url.pathname==='/p93/line'){
   const day=todayJST();
   const d=await env.P93_NEW_DB.prepare(
      'SELECT practice_id AS practiceId,day AS date,place,enabled FROM z_p93_practice '+
      'WHERE day>=? ORDER BY day,practice_id'
   ).bind(day).all();
   return ok(200,{ok:true,fictional:true,dates:(d.results||[]).map(x=>({
     date:x.date,place:x.place,reception:x.enabled===1?'open':'before_open'
   }))});
  }
  if(request.method==='POST'&&url.pathname==='/p93/manual'){
   let payload;
   try{payload=await request.json();}catch{return ok(400,{ok:false,code:'BAD_JSON'});}
   if(!payload||Object.keys(payload).sort().join(',')!==
      'asOf,expectedVersion,id,mode,operationId,syntheticRole')
     return ok(400,{ok:false,code:'BAD_KEYS'});
   if(payload.syntheticRole!=='SYN-ADMIN'||payload.mode!=='manual')
     return ok(403,{ok:false,code:'NO_VERIFIED_ADMIN'});
   const answer=await release(env.P93_NEW_DB,env,payload);
   return ok(answer.ok?200:409,answer);
  }
  if(request.method==='POST'&&url.pathname==='/p93/auto-probe'){
   let payload;
   try{payload=await request.json();}catch{return ok(400,{ok:false,code:'BAD_JSON'});}
   if(!payload||Object.keys(payload).sort().join(',')!==
      'asOf,expectedVersion,id,mode,operationId')
     return ok(400,{ok:false,code:'BAD_KEYS'});
   if(payload.mode!=='auto')return ok(403,{ok:false,code:'NO_SCHEDULER'});
   const answer=await release(env.P93_NEW_DB,env,payload);
   return ok(answer.ok?200:409,answer);
  }
  return ok(404,{ok:false,code:'NOT_FOUND'});
 },
 async scheduled(_controller,env,ctx){
  if(!validEnv(env))return;
  const task=due(env,todayJST(),'scheduled').catch(()=>{});
  ctx.waitUntil(task);
 }
};
