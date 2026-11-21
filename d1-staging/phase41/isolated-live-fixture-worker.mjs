/**
 * Phase41 TEMPORARY, independently-named Worker only. Never imported by the
 * existing LIFF/GAS/47-route Worker. Every identity below is synthetic.
 * Ownership marker: ZENRYOKU_P41_EPHEMERAL_NATIVE_20261122
 */
import {handlePhase39Setup} from '../phase39/initialization-api.mjs';
import {handlePhase41SetupResult} from './operation-result-api.mjs';

export const OWNER_MARKER='ZENRYOKU_P41_EPHEMERAL_NATIVE_20261122';
const hex = bytes => [...bytes].map(x=>x.toString(16).padStart(2,'0')).join('');
const denied=(status,error)=>new Response(JSON.stringify({error}),{
  status,headers:{'content-type':'application/json','cache-control':'no-store',
    'x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-p41-owner-marker':OWNER_MARKER}
});
function equal(a,b){
  if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;
  let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
async function sign(data,key){
  const bytes=new TextEncoder(),k=await crypto.subtle.importKey('raw',bytes.encode(key),
    {name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex(new Uint8Array(await crypto.subtle.sign('HMAC',k,bytes.encode(data))));
}
async function syntheticVerify(token,channel,env){
  // Only a separate *secret-gated* ephemeral Worker may accept these synthetic
  // signatures; no access token or unverified raw sub is ever trusted.
  if(env.PHASE41_ISOLATED_FIXTURE!=='true'||
     typeof env.PHASE41_PILOT_IDENTITY_KEY!=='string'||
     env.PHASE41_PILOT_IDENTITY_KEY.length<32)throw Error('disabled');
  const parts=token.split('.');
  if(parts.length!==4||parts[0]!=='p41'||
     !/^[0-9]{10}$/.test(parts[1])||
     !/^U[a-f0-9]{32}$/.test(parts[2])||
     !/^[a-f0-9]{64}$/.test(parts[3]))throw Error('token');
  const exp=Number(parts[1]);
  if(!Number.isSafeInteger(exp)||exp<=Math.floor(Date.now()/1000)||
     exp>Math.floor(Date.now()/1000)+300)throw Error('expired');
  if(!equal(parts[3],await sign(parts.slice(0,3).join('.'),env.PHASE41_PILOT_IDENTITY_KEY)))
    throw Error('bad signature');
  return {iss:'https://access.line.me',aud:channel,exp,sub:parts[2]};
}
export default {
  async fetch(request,env){
    // No user-supplied path, headers or parameters can enable the fixture.
    if(env.PHASE41_ISOLATED_FIXTURE!=='true'||!env.P41_FRESH_DB||
       typeof env.PHASE41_PILOT_RUN_KEY!=='string'||
       env.PHASE41_PILOT_RUN_KEY.length<32)return denied(503,'disabled');
    const expected='Bearer '+env.PHASE41_PILOT_RUN_KEY;
    if(!equal(request.headers.get('x-p41-fixture-authorization')||'',expected))
      return denied(401,'unauthorized');
    let url;try{url=new URL(request.url)}catch{return denied(400,'invalid_url')}
    if(url.search||url.hash)return denied(404,'not_found');
    const verifyIdToken=(token,channel)=>syntheticVerify(token,channel,env);
    const options={db:env.P41_FRESH_DB,verifyIdToken};
    if(url.pathname==='/d1-pilot/setup/result')
      return handlePhase41SetupResult(request,env,options);
    if(url.pathname==='/d1-pilot/setup/admin'||url.pathname==='/d1-pilot/setup/opening')
      return handlePhase39Setup(request,env,options);
    return denied(404,'not_found');
  }
};
