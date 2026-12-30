// Diagnostic-only module. No application import, no outbound network,
// no business operation, no scheduled handler. Same isolation predicate
// decomposed into fixed reasons. Only fixed codes go to Workers Logs.
const ORIGIN='https://t01-capacity-isolated.invalid';
const ROUTE='/__t01_guard_diagnostic_v1';
const codes=Object.freeze(['ENV_COUNT','ENV_KEYSET','SECRET_FORMAT','SECRET_DISTINCT','FIXTURE_ID','EXPIRY_FORMAT','EXPIRED','EXPIRY_FUTURE','REVISION_FORMAT','URL_ORIGIN','URL_QUERY','ROUTE_METHOD','AUTH_MISSING','AUTH_FORMAT','AUTH_MISMATCH','TRACE_MISSING','TRACE_FORMAT','MARKER_MISSING','MARKER_MISMATCH','BODY_SCOPE','EXCEPTION','PASS']);
const keys=['T01_DB','T01_GATE','T01_AUTH','T01_AUDIT','T01_FIXTURE','T01_EXPIRES','T01_REVISION'];
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const same=(a,b)=>{if(typeof a!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;};
async function classify(req,env,clock=()=>new Date()){
 try{
  const now=clock().getTime(),u=new URL(req.url);
  if(Object.keys(env).length!==keys.length)return 'ENV_COUNT';
  if(keys.some(k=>!Object.hasOwn(env,k)))return 'ENV_KEYSET';
  if(![env.T01_GATE,env.T01_AUTH,env.T01_AUDIT].every(hex))return 'SECRET_FORMAT';
  if(new Set([env.T01_GATE,env.T01_AUTH,env.T01_AUDIT]).size!==3)return 'SECRET_DISTINCT';
  if(!/^t01-fiction-[a-z0-9]{12}$/.test(env.T01_FIXTURE))return 'FIXTURE_ID';
  if(!/^\d{13}$/.test(env.T01_EXPIRES))return 'EXPIRY_FORMAT';
  if(Number(env.T01_EXPIRES)<=now)return 'EXPIRED';
  if(Number(env.T01_EXPIRES)>now+900000)return 'EXPIRY_FUTURE';
  if(!/^[a-f0-9]{40}$/.test(env.T01_REVISION))return 'REVISION_FORMAT';
  if(u.origin!==ORIGIN)return 'URL_ORIGIN';
  if(u.search||u.hash)return 'URL_QUERY';
  if(u.pathname!==ROUTE||req.method!=='POST')return 'ROUTE_METHOD';
  const auth=req.headers.get('authorization'),trace=req.headers.get('x-zs-t01-trace');
  if(!auth)return 'AUTH_MISSING';
  if(!/^Bearer [a-f0-9]{64}$/.test(auth))return 'AUTH_FORMAT';
  if(!same(auth,'Bearer '+env.T01_GATE))return 'AUTH_MISMATCH';
  if(!trace)return 'TRACE_MISSING';
  if(!/^[a-f0-9]{16}$/.test(trace))return 'TRACE_FORMAT';
  const marker=await env.T01_DB.prepare('SELECT fixture_id,revision FROM t01_isolated_fixture WHERE singleton=1').first();
  if(!marker)return 'MARKER_MISSING';
  if(marker.fixture_id!==env.T01_FIXTURE||marker.revision!==env.T01_REVISION)return 'MARKER_MISMATCH';
  // Same empty-object challenge condition; bounded diagnostic body read.
  const reader=req.body?.getReader();if(!reader)return 'BODY_SCOPE';let n=0;const chunks=[];
  try{for(;;){const {value,done}=await reader.read();if(done)break;n+=value.byteLength;if(n>64){void reader.cancel().catch(()=>{});return 'BODY_SCOPE';}chunks.push(value);}}
  finally{reader.releaseLock();}
  const bytes=new Uint8Array(n);let k=0;for(const x of chunks){bytes.set(x,k);k+=x.byteLength;}
  let b;try{b=JSON.parse(new TextDecoder().decode(bytes));}catch{return 'BODY_SCOPE';}
  if(!b||Array.isArray(b)||typeof b!=='object'||Object.keys(b).length!==0)return 'BODY_SCOPE';
  return 'PASS';
 }catch{return 'EXCEPTION';}
}
export default {async fetch(req,env){
 const code=await classify(req,env);
 // No names/values, no URL, no body, no headers, no hashes, no identifiers.
 console.log({t01GuardDiagnostic:code});
 return code==='PASS'?new Response(null,{status:204,headers:{'cache-control':'no-store'}}):Response.json({ok:false,error:'isolated_refused'},{status:403,headers:{'cache-control':'no-store'}});
}};
