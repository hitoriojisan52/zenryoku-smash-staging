/** Dedicated new business validation Worker. Auth-only until separate approval. */
import {handleAppNativeWorker} from './auth-bff.mjs';
const NAME='zenryoku-smash-app-native-business-stage';
const MARK='ZS_APP_NATIVE_BUSINESS_STAGE_20261124';
const P='/d1-app/v1/';
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{
 'content-type':'application/json; charset=utf-8','cache-control':'no-store',
 'x-content-type-options':'nosniff','referrer-policy':'no-referrer'}});
export async function handleBusinessStage(req,env,options={}){
 try{
  const u=new URL(req.url);
  if(u.protocol!=='https:'||!u.hostname.startsWith(NAME+'.')||
     !u.hostname.endsWith('.workers.dev')||u.origin!==env.APP_NATIVE_BFF_ORIGIN||
     env.APP_NATIVE_BFF_ENABLED!=='true'||env.APP_NATIVE_BUSINESS_ENABLED!=='false'||
     env.ZS_APP_NATIVE_SYNTHETIC_ONLY==='true'||!env.APP_NATIVE_BFF_DB||
     env.APP_NATIVE_DB||env.ZS_APP_STAGE_AUTH_ONLY!=='true')
   return reply(503,{ok:false,error:'unavailable'});
  const marker=await env.APP_NATIVE_BFF_DB.prepare(
   'SELECT marker FROM zs_app_business_stage_guard WHERE marker=? AND auth_only=1').bind(MARK).first();
  if(marker?.marker!==MARK)return reply(503,{ok:false,error:'unavailable'});
  if(u.pathname===P+'health'&&req.method==='GET'&&!u.search){
   return reply(200,{ok:true,service:'business-stage-auth-only',d1:true,businessEnabled:false});
  }
  // Explicit allowlist: business routes are not mounted, even if the flag drifts.
  if(!['/d1-app/',P+'auth/start',P+'auth/callback',P+'auth/session',P+'auth/logout'].includes(u.pathname))
   return reply(404,{ok:false,error:'not_found'});
  return await handleAppNativeWorker(req,env,options);
 }catch{return reply(503,{ok:false,error:'unavailable'});}
}
export default {fetch:(req,env)=>handleBusinessStage(req,env)};
