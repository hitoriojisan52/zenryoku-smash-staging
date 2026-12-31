'use strict';
// #1170: build isolated draft source. No production generator invokes this.
function once(s,a,b){
 if(typeof s!=='string'||!s.includes(a)||s.indexOf(a)!==s.lastIndexOf(a))throw Error('MINIAPP_PUBLIC_SOURCE_DRIFT');
 return s.replace(a,()=>b);
}
function authCandidate(source){
 let s=once(source,"const MENU_ROOT='/d1-app/miniapp-menu';",[
 "import {PUBLIC_MENU_CHANNEL,publicMenuEnabled,publicMenuRequest,publicMenuActiveMember} from './miniapp-public-surface.generated.mjs';",
 "const MENU_ROOT='/d1-app/miniapp-menu';",
 "const publicMenuAllowed=(req,env,adapter)=>PRODUCTION_NORMAL_RUNTIME&&adapter?.MENU_CHANNEL===PUBLIC_MENU_CHANNEL&&publicMenuRequest(req,env,{production:PRODUCTION_NORMAL_RUNTIME,releaseReady:adapter.publicReleaseReady});",
 "const publicMenuNavigation=(env,origin,adapter)=>PRODUCTION_NORMAL_RUNTIME&&adapter?.MENU_CHANNEL===PUBLIC_MENU_CHANNEL&&publicMenuEnabled(env,origin,{production:PRODUCTION_NORMAL_RUNTIME,releaseReady:adapter.publicReleaseReady});",
 "const liffChallengeScope=(mini,challenge)=>mini==='published'?'miniapp-published:'+PUBLIC_MENU_CHANNEL+':'+challenge:mini?'miniapp:'+challenge:challenge;"
 ].join('\n'));
 s=once(s,"digest(mini?'miniapp:'+challenge:challenge)","digest(liffChallengeScope(mini,challenge))");
 s=once(s,"miniChannel=null,markProofCheck,isolatedBody){","miniChannel=null,markProofCheck,isolatedBody,published=false){\n if(published&&miniChannel!==PUBLIC_MENU_CHANNEL)deny(404,'not_found');");
 s=once(s,"digest(mini?'miniapp:'+b.challenge:b.challenge)","digest(liffChallengeScope(published?'published':mini,b.challenge))");
 s=once(s,' const accessKey=await crypto.subtle.importKey',' let publishedBinding=null;\n if(published){\n  const eligible=await one(c,"SELECT member_id FROM members WHERE line_user_id=? AND active=1",proof.subject);\n  if(!eligible?.member_id)deny(403,\'forbidden\');\n  publishedBinding=eligible.member_id;\n }\n const accessKey=await crypto.subtle.importKey');
 s=once(s,') THEN 1 ELSE json_extract(\'LIFF_EXCHANGE_DENIED\',\'$.ok\') END AS authorized";',')"+(published?" AND EXISTS(SELECT 1 FROM members WHERE line_user_id=? AND active=1 AND member_id=?)":"")+" THEN 1 ELSE json_extract(\'LIFF_EXCHANGE_DENIED\',\'$.ok\') END AS authorized";');
 s=once(s,'stmt(c,guard,ch,bh,at,at,accessHash,bh),','stmt(c,guard,ch,bh,at,at,accessHash,bh,...(published?[proof.subject,publishedBinding]:[])),');
 s=once(s,'async function miniMenuActor(req,c,env,clock,miniMenu){','async function miniMenuActor(req,c,env,clock,miniMenu,published=false){');
 s=once(s,'const actor=await session(req,c,clock,false,true);\n if(actor.source', 'const actor=await session(req,c,clock,false,!published);\n if(actor.source');
 s=once(s,' if(!m){\n  const r=await readMemberStatus',' if(published&&!publicMenuActiveMember(m,actor.memberBinding))deny(403,\'forbidden\');\n if(!m){\n  const r=await readMemberStatus');
 s=once(s,"if(PRODUCTION_NORMAL_RUNTIME||!miniMenu?.menuEnabled(env,c.origin)||!c.liffId||!c.membersEnabled||c.url.search)deny(404,'not_found');","const published=PRODUCTION_NORMAL_RUNTIME;\n   if((published?!publicMenuAllowed(req,env,miniMenu):!miniMenu?.menuEnabled(env,c.origin))||!c.liffId||!c.membersEnabled||c.url.search)deny(404,'not_found');");
 s=once(s,"if(kind==='challenge')return await startLiff(req,c,clock,true);","if(kind==='challenge')return await startLiff(req,c,clock,published?'published':true);\n    if(published)return await exchangeLiff(req,c,clock,fetchImpl,env,waitUntil,PUBLIC_MENU_CHANNEL,undefined,undefined,true);");
 s=once(s,"const {entries,actor}=await miniMenuActor(req,c,env,clock,miniMenu);","const {entries,actor}=await miniMenuActor(req,c,env,clock,miniMenu,published);");
 s=once(s,"const {actor,...context}=await miniMenuActor(req,c,env,clock,miniMenu);","const {actor,...context}=await miniMenuActor(req,c,env,clock,miniMenu,published);");
 s=once(s,"if(PRODUCTION_NORMAL_RUNTIME||!miniMenu?.menuEnabled(env,c.origin)||!c.liffId||!c.membersEnabled||req.method!=='GET')deny(404,'not_found');","if((PRODUCTION_NORMAL_RUNTIME?!publicMenuAllowed(req,env,miniMenu):!miniMenu?.menuEnabled(env,c.origin))||!c.liffId||!c.membersEnabled||req.method!=='GET')deny(404,'not_found');");
 s=once(s,"if(!PRODUCTION_NORMAL_RUNTIME&&req.method==='GET'&&url.search&&options.miniMenu?.menuEnabled(env,url.origin)){","if(req.method==='GET'&&url.search&&(PRODUCTION_NORMAL_RUNTIME?publicMenuNavigation(env,url.origin,options.miniMenu):options.miniMenu?.menuEnabled(env,url.origin))){");
 s=once(s,"renderDeveloperRoleScreen(n,!PRODUCTION_NORMAL_RUNTIME&&options.miniMenu?.menuEnabled(env,c.origin)===true)","renderDeveloperRoleScreen(n,PRODUCTION_NORMAL_RUNTIME?publicMenuNavigation(env,c.origin,options.miniMenu):options.miniMenu?.menuEnabled(env,c.origin)===true)");
 return s;
}
function workerCandidate(source){
 if(source.includes('miniapp-public-surface.generated.mjs'))throw Error('MINIAPP_PUBLIC_SOURCE_DRIFT');
 const s=once(source,"  if(!auth.includes(u.pathname)&&!menuRoute&&!sampleRoute","  const publicMenuRoute=PRODUCTION_NORMAL_RUNTIME&&liffOnly&&options.miniMenu?.MENU_CHANNEL===PUBLIC_MENU_CHANNEL&&publicMenuRequest(req,env,{production:PRODUCTION_NORMAL_RUNTIME,releaseReady:options.miniMenu.publicReleaseReady});\n  if(!auth.includes(u.pathname)&&!menuRoute&&!publicMenuRoute&&!sampleRoute");
 return "import {PUBLIC_MENU_CHANNEL,publicMenuRequest} from './miniapp-public-surface.generated.mjs';\n"+s;
}
function preparePublicSources(input,read,activationAt){
 const {prepareOffline1121Sources}=require('./app-native-production-1121.cjs');
 const prefix='d1-staging/app-native/';
 const auth=authCandidate(read(prefix+'auth-bff.mjs'));
 const worker=workerCandidate(read(prefix+'business-stage-worker.mjs'));
 const built=prepareOffline1121Sources(input,p=>p===prefix+'auth-bff.mjs'?auth:p===prefix+'business-stage-worker.mjs'?worker:read(p),activationAt);
 const first='async function miniMenuActor(req,c,env,clock,miniMenu,published=false){', end='export async function handleAppNativeBff(';
 const i=auth.indexOf(first),j=auth.indexOf(end);
 if(i<0||j<=i||built.releaseAllowed!==false||built.deploymentAllowed!==false||!built.worker.includes('const publicMenuRoute=')||!built.auth.includes('const publicMenuAllowed=')||built.auth.includes(first))throw Error('MINIAPP_PUBLIC_SOURCE_DRIFT');
 // The normal generator drops the slice containing stage setup plus this
 // helper. Restore only the bounded menu actor, never setup/provisioning.
 const actor=auth.slice(i,j);
 if(!actor.includes('publicMenuActiveMember')||actor.includes('provisionApprovedStage'))throw Error('MINIAPP_PUBLIC_SOURCE_DRIFT');
 return Object.freeze({...built,auth:once(built.auth,end,actor+end)});
}
module.exports={authCandidate,workerCandidate,preparePublicSources};
