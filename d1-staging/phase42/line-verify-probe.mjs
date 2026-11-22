/**
 * Phase42: optional read-only LINE ID-token probe on the ALREADY OWNED,
 * dedicated Phase41 worker ONLY. Never imported by the 47 GAS_ONLY business Worker.
 * No D1, no account creation, no auth persistence, no names/IDs/tokens in responses.
 * This is NOT a reusable login service, and does NOT validate OIDC login nonce.
 */
export const P42_OWNER = 'ZENRYOKU_P41_EPHEMERAL_NATIVE_20261122';
const ORIGIN='https://hitoriojisan52.github.io';
const WORKER='zenryoku-smash-d1-phase41-setup-worker-stage';
const VERIFY='https://api.line.me/oauth2/v2.1/verify';
const utf=new TextEncoder();
const hex=arr=>Array.from(arr,b=>b.toString(16).padStart(2,'0')).join('');
const validSub=sub=>typeof sub==='string'&&/^U[a-f0-9]{32}$/i.test(sub);
const equal=(a,b)=>a.length===b.length&&a.reduce((v,c,i)=>v|(c^b[i]),0)===0;
const stamp=()=>Math.floor(Date.now()/1000);
const common={
  'content-type':'application/json; charset=utf-8','cache-control':'no-store',
  'pragma':'no-cache','x-content-type-options':'nosniff',
  'referrer-policy':'no-referrer','x-frame-options':'DENY',
  'content-security-policy':"default-src 'none'; frame-ancestors 'none'",
  'vary':'Origin'
};
function reply(status,body,cors=false){
  return new Response(JSON.stringify(body),{status,headers:{
    ...common,...(cors?{'access-control-allow-origin':ORIGIN}:{})
  }});
}
function allowed(request,env,now){
  let url;
  try{url=new URL(request.url)}catch{return false}
  const exp=Number(env.P42_EXPIRES_AT);
  return url.protocol==='https:'&&url.hostname.startsWith(WORKER+'.')&&
    url.hostname.endsWith('.workers.dev')&&!url.search&&!url.hash&&
    request.headers.get('origin')===ORIGIN&&
    env.P42_ENABLED==='true'&&
    typeof env.P42_CHANNEL_ID==='string'&&/^\d{9,15}$/.test(env.P42_CHANNEL_ID)&&
    typeof env.P42_CHALLENGE_KEY==='string'&&env.P42_CHALLENGE_KEY.length>=32&&
    Number.isSafeInteger(exp)&&exp>now&&exp<=now+3600;
}
async function hmac(key,msg){
  const raw=await crypto.subtle.importKey('raw',utf.encode(key),
    {name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex(new Uint8Array(await crypto.subtle.sign('HMAC',raw,utf.encode(msg))));
}
async function newChallenge(env,now){
  const n=hex(crypto.getRandomValues(new Uint8Array(16)));
  const base='p42.'+(now+90)+'.'+n;
  return base+'.'+await hmac(env.P42_CHALLENGE_KEY,base+'|'+ORIGIN);
}
async function challengeValid(challenge,env,now){
  if(typeof challenge!=='string'||!/^(p42\.\d{10}\.[0-9a-f]{32})\.[0-9a-f]{64}$/.test(challenge))return false;
  const [prefix,expiry,random,signature]=challenge.split('.');
  const expires=Number(expiry),base=[prefix,expiry,random].join('.');
  if(!Number.isSafeInteger(expires)||expires<=now||expires>now+90)return false;
  const expected=await hmac(env.P42_CHALLENGE_KEY,base+'|'+ORIGIN);
  return equal(utf.encode(expected),utf.encode(signature));
}
async function emptyPostBody(request){
  // Cloudflare workerd can surface an empty POST as a NON-NULL body stream
  // (Content-Length: 0). Check actual bytes, not stream object presence.
  const header=request.headers.get('content-length');
  if(header!==null && (!/^\d{1,6}$/.test(header)||Number(header)!==0))
    return false;
  if(!request.body)return true;
  let reader;
  try{
    reader=request.body.getReader();
    // Reject any nonempty chunk and avoid accepting endless empty chunks.
    for(let i=0;i<4;i++){
      const {done,value}=await reader.read();
      if(done)return true;
      if(value?.byteLength>0)return false;
    }
    return false;
  }catch{return false}
  finally{try{reader?.releaseLock()}catch{}}
}
async function readJson(request){
  const rawLen=Number(request.headers.get('content-length')||0);
  if(rawLen>12000)throw Error('large');
  const reader=request.body?.getReader();
  if(!reader)throw Error('missing');
  const chunks=[];let len=0;
  for(;;){
    const {value,done}=await reader.read();if(done)break;
    len+=value.length;
    if(len>12000){await reader.cancel().catch(()=>{});throw Error('large')}
    chunks.push(value);
  }
  const combined=new Uint8Array(len);let i=0;
  for(const c of chunks){combined.set(c,i);i+=c.length}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(combined));
}
export async function handleP42LineProbe(request,env,options={}){
  const now=typeof options.now==='number'?options.now:stamp();
  let url;
  try{url=new URL(request.url)}catch{return reply(404,{ok:false})}
  // Require both a uniquely named isolated Worker and a live one-hour gate.
  if(!allowed(request,env,now))return reply(503,{ok:false,error:'disabled'});
  if(!['/p42/challenge','/p42/verify'].includes(url.pathname))
    return reply(404,{ok:false},true);
  if(request.method==='OPTIONS'){
    return new Response(null,{status:204,headers:{
      ...common,'access-control-allow-origin':ORIGIN,
      'access-control-allow-methods':'POST, OPTIONS',
      'access-control-allow-headers':'content-type',
      'access-control-max-age':'0'
    }});
  }
  if(request.method!=='POST')return reply(405,{ok:false},true);
  if(request.headers.get('content-type')!=='application/json')
    return reply(415,{ok:false},true);
  if(url.pathname==='/p42/challenge'){
    if(!await emptyPostBody(request))return reply(400,{ok:false},true);
    return reply(200,{challenge:await newChallenge(env,now)},true);
  }
  let body;
  try{body=await readJson(request)}catch{return reply(400,{ok:false},true)}
  if(!body||Array.isArray(body)||typeof body!=='object'||
    Object.keys(body).sort().join(',')!=='challenge,idToken')
    return reply(400,{ok:false},true);
  if(!await challengeValid(body.challenge,env,now))
    return reply(403,{ok:false},true);
  const token=body.idToken;
  if(typeof token!=='string'||token.length<40||token.length>8192||
    !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))
    return reply(401,{ok:false},true);
  let response;
  try{
    const fetcher=options.fetcher||fetch;
    response=await fetcher(VERIFY,{method:'POST',redirect:'manual',
      headers:{'content-type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({id_token:token,client_id:env.P42_CHANNEL_ID}),
      signal:AbortSignal.timeout(8000)});
    if(!response.ok)return reply(401,{ok:false},true);
    const claims=await response.json();
    if(claims?.iss!=='https://access.line.me'||
      claims.aud!==env.P42_CHANNEL_ID||
      !validSub(claims.sub)||
      !Number.isSafeInteger(claims.exp)||claims.exp<=now)
      return reply(401,{ok:false},true);
    // No PII (sub/name/email/picture), JWT, nonce, or provider payload returned.
    // The signed challenge prevents casual cross-origin calls, NOT token replay
    // or proof of the original OIDC authorization nonce.
    return reply(200,{ok:true,verified:true,nonceVerified:false},true);
  }catch{return reply(503,{ok:false},true)}
}
export default {fetch:handleP42LineProbe};
