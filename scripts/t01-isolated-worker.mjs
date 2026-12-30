// Test-only entry point. Never import into the ordinary stage/production bundle.
// No outward network, scheduled handler, real credentials or public route.
import {handleAppNativeBff} from '../d1-staging/app-native/auth-bff.mjs';
export const ORIGIN='https://t01-capacity-isolated.invalid', NAME='zenryoku-smash-t01-capacity-isolated';
export const CHANNEL='1234567890', SUBJECTS=Object.freeze({admin:'U'+'a'.repeat(32),member:'U'+'b'.repeat(32)});
export const FIXTURE_ID=/^t01-fiction-[a-z0-9]{12}$/;
const keys=['T01_DB','T01_GATE','T01_AUTH','T01_AUDIT','T01_FIXTURE','T01_EXPIRES','T01_REVISION'];
const routes=new Map([['auth/liff/challenge','POST'],['auth/liff/exchange','POST'],['auth/session','GET'],...['tournament','document-save','document-read','list','application','export'].map(x=>['tournament-entry/'+x,'POST'])]);
const error=(status=403)=>Response.json({ok:false,error:'isolated_refused'},{status,headers:{'cache-control':'no-store'}});
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const same=(a,b)=>{if(typeof a!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;};
export const credentials=role=>({idToken:'fictional.'+role+'.signature',accessToken:'fictional-t01-'+role+'-access-only'});
export function provider(clock){
 return async(url,opts)=>{
  const u=new URL(url),now=Math.floor(clock().getTime()/1000);
  if(u.origin!=='https://api.line.me'||opts.redirect!=='manual')return error();
  for(const [role,subject] of Object.entries(SUBJECTS)){
   const p=credentials(role);
   if(u.pathname==='/oauth2/v2.1/verify'&&opts.method==='POST'&&!u.search&&opts.body?.get('id_token')===p.idToken&&opts.body?.get('client_id')===CHANNEL)return Response.json({iss:'https://access.line.me',aud:CHANNEL,sub:subject,iat:now-1,exp:now+600});
   if(u.pathname==='/oauth2/v2.1/verify'&&opts.method==='GET'&&u.searchParams.get('access_token')===p.accessToken)return Response.json({client_id:CHANNEL,expires_in:500,scope:'openid profile'});
   if(u.pathname==='/v2/profile'&&opts.method==='GET'&&!u.search&&new Headers(opts.headers).get('authorization')==='Bearer '+p.accessToken)return Response.json({userId:subject});
  }
  return error();
 };
}
async function boundedBody(req,max){
 const reader=req.body?.getReader();if(!reader)throw Error('body');
 let n=0;const chunks=[];
 try{for(;;){const {value,done}=await reader.read();if(done)break;n+=value.byteLength;if(n>max)throw Error('size');chunks.push(value);}}
 catch(e){void reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
 const data=new Uint8Array(n);let i=0;for(const c of chunks){data.set(c,i);i+=c.byteLength;}return data;
}
const scoped=(route,b,id)=>{
 if(!b||Array.isArray(b)||typeof b!=='object')return false;
 if(route==='auth/liff/challenge')return Object.keys(b).length===0;
 if(route==='auth/liff/exchange')return Object.keys(b).length===3&&Object.keys(SUBJECTS).some(role=>{const p=credentials(role);return b.idToken===p.idToken&&b.accessToken===p.accessToken;});
 const targets=[id,id+'-six',id+'-over',id+'-split',id+'-race'];
 if(!targets.includes(b.tournamentId))return false;
 const fixed={
  'tournament-entry/tournament':{'pdf-max-save':id,'pdf-publish':id,'pdf-plus-one':id,'six-max-save':id+'-six','six-plus-one':id+'-over','split-seed':id+'-split','concurrent-a':id+'-race','concurrent-b':id+'-race'},
  'tournament-entry/document-save':{'xlsx-max-save':id,'xlsx-plus-one':id,'split-original':id+'-split','split-layout':id+'-split','split-zip-max-save':id+'-split','split-zip-plus-one':id+'-split'},
  'tournament-entry/application':{'split-apply-0':id+'-split','split-apply-1':id+'-split'}
 };
 if(Object.hasOwn(fixed,route)&&!(typeof b.operationId==='string'&&b.operationId.startsWith(id+'-')&&Object.hasOwn(fixed[route],b.operationId.slice(id.length+1))&&fixed[route][b.operationId.slice(id.length+1)]===b.tournamentId))return false;
 if(route==='tournament-entry/list')return b.mode==='public-document'&&b.kind==='guidance';
 if(route==='tournament-entry/application')return b.tournamentId===id+'-split'&&[id+'-split-app-0',id+'-split-app-1'].includes(b.applicationId)&&b.ownerMemberId==='T01-MEMBER'&&b.action==='approve'&&b.players?.length===1&&b.players[0]?.memberId===null;
 return true;
};
export async function isolatedFetch(req,env,{clock=()=>new Date()}={}){
 try{
  const now=clock().getTime(),u=new URL(req.url),route=u.pathname.slice('/d1-app/v1/'.length);
  if(Object.keys(env).length!==keys.length||keys.some(k=>!Object.hasOwn(env,k))||!hex(env.T01_GATE)||!hex(env.T01_AUTH)||!hex(env.T01_AUDIT)||new Set([env.T01_GATE,env.T01_AUTH,env.T01_AUDIT]).size!==3||!FIXTURE_ID.test(env.T01_FIXTURE)||!/^\d{13}$/.test(env.T01_EXPIRES)||Number(env.T01_EXPIRES)<=now||Number(env.T01_EXPIRES)>now+900000||!/^[a-f0-9]{40}$/.test(env.T01_REVISION)||u.origin!==ORIGIN||u.search||u.hash||u.pathname!=='/d1-app/v1/'+route||routes.get(route)!==req.method||!same(req.headers.get('authorization'),'Bearer '+env.T01_GATE)||!/^[a-f0-9]{16}$/.test(req.headers.get('x-zs-t01-trace')??''))return error();
  // Fail before auth/business SQL when a wrong binding lacks the fixture marker.
  const marker=await env.T01_DB.prepare('SELECT fixture_id,revision FROM t01_isolated_fixture WHERE singleton=1').first();
  if(marker?.fixture_id!==env.T01_FIXTURE||marker.revision!==env.T01_REVISION)return error();
  let bytes;
  if(req.method==='POST'){bytes=await boundedBody(req,4600000);if(!scoped(route,JSON.parse(new TextDecoder().decode(bytes)),env.T01_FIXTURE))return error();}
  else if(req.body)return error();
  const h=new Headers();for(const k of ['origin','sec-fetch-site','x-zs-request','content-type','cookie','x-csrf-token'])if(req.headers.has(k))h.set(k,req.headers.get(k));
  const target=new Request(req.url,{method:req.method,headers:h,...(bytes?{body:bytes}:{})});
  const fake=provider(clock);
  const result=await handleAppNativeBff(target,{
   APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'true',APP_NATIVE_BFF_DB:env.T01_DB,APP_NATIVE_BFF_ORIGIN:ORIGIN,
   LINE_LOGIN_CHANNEL_ID:CHANNEL,APP_NATIVE_LINE_CHANNEL_SECRET:'T01-fictional-not-a-secret',
   APP_NATIVE_AUTH_KEY_HEX:env.T01_AUTH,APP_NATIVE_AUDIT_HMAC_KEY:env.T01_AUDIT,
   APP_NATIVE_LIFF_ENABLED:'true',APP_NATIVE_LIFF_ID:CHANNEL+'-T01FakeOnly',ZS_APP_STAGE_SCHEDULE_UI:'true',
   APP_NATIVE_LONG_SESSION_ENABLED:'true',APP_NATIVE_MEMBER_ENABLED:'true',APP_NATIVE_PARTICIPATION_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true'
  },{clock,fetchImpl:fake,receiptFetchImpl:async()=>error()});
  if(!result)return error(503);
  const response=new Response(result.body,result);response.headers.set('x-zs-t01-trace',req.headers.get('x-zs-t01-trace'));return response;
 }catch{return error(503);}
}
export default {fetch:(req,env)=>isolatedFetch(req,env)};
