'use strict';
// #731 offline-only, single-member V14/V15 -> V12 recovery contract.
// No CLI, token acquisition, default fetch, bulk/default/webhook mutation,
// D1 write, or live entrypoint. The eventual separately approved executor
// must prove exclusive publication/sync suspension and the current fixed
// catalog, roster, revision and grant. A callback is not itself authority.
const {createHash}=require('node:crypto');
const {validateProductionTarget}=require('./app-native-production-target.cjs');
const fail=c=>{throw Error('PRODUCTION_ENTRY_ROLLBACK_NO_GO_'+c)};
const menuId=s=>typeof s==='string'&&/^richmenu-[a-f0-9]{32}$/.test(s);
const digestOk=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const subjectOk=s=>typeof s==='string'&&/^U[a-f0-9]{32}$/i.test(s);
const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
function entryRollbackCatalogDigest(c){
 if(!c||!menuId(c.registration)||!c.catalogs||Object.keys(c.catalogs).sort().join(',')!=='12,14,15')fail('CATALOG');
 const ids=[c.registration];
 for(const v of [12,14,15]){
  const a=Object.values(c.catalogs[v]||{});
  if(a.length!==24||!a.every(menuId))fail('CATALOG');
  ids.push(...a);
 }
 if(new Set(ids).size!==73||!Array.isArray(c.ids)||c.ids.length!==73||!c.ids.every(x=>ids.includes(x))||new Set(c.ids).size!==73)fail('CATALOG');
 return createHash('sha256').update(JSON.stringify(stable({registration:c.registration,catalogs:c.catalogs}))).digest('hex');
}
function createOfflineEntryMenuRollback({input,menus,tabs,db,token,scope,assertScope,fetcher,report=()=>{}}={}){
 const target=validateProductionTarget(input);
 if(!scope||scope.revision!==target.revision||!digestOk(scope.catalogDigest)||!digestOk(scope.activeVersionHash)||!subjectOk(scope.subject)||typeof scope.memberId!=='string'||!scope.memberId||scope.memberId.length>100||!subjectOk(scope.botId)||typeof scope.smashEnabled!=='boolean'||typeof scope.smashMemberPublic!=='boolean'||typeof scope.pinAuthorityEnabled!=='boolean'||typeof assertScope!=='function'||typeof fetcher!=='function'||typeof report!=='function'||typeof token!=='string'||!/^\S{30,500}$/.test(token)||!db||!menus||!tabs)fail('SCOPE');
 const pin=Object.freeze({...scope}),sub=pin.subject;
 let claimed=false,calls=0,posts=0,terminal=false,wanted=null;
 const check=async()=>{if(terminal||await assertScope(pin)!==true){terminal=true;fail('AUTHORITY')}};
 const api='https://api.line.me/v2/bot',data='https://api-data.line.me/v2/bot',link='/user/'+sub+'/richmenu';
 const bounded=async(u,o)=>{
  try{
   await check();
   if(++calls>10||o.redirect!=='manual'||o.headers?.authorization!=='Bearer '+token||o.body!==undefined)fail('HTTP_SCOPE');
   const get=o.method==='GET',post=o.method==='POST';
   if(get){
    if(![api+'/info',api+'/channel/webhook/endpoint',api+'/richmenu/list',api+'/richmenu/alias/list',api+'/user/all/richmenu',api+link,...(wanted?[data+'/richmenu/'+wanted+'/content']:[])].includes(u))fail('HTTP_SCOPE');
   }else if(!post||!wanted||u!==api+link+'/'+wanted||++posts!==1)fail('HTTP_SCOPE');
   const r=await fetcher(u,o);
   if(r?.redirected!==false||typeof r.headers?.get!=='function'||r.headers.get('retry-after')!==null||!(r.status===200&&r.ok===true||get&&u===api+link&&r.status===404))fail('HTTP');
   if(post){const ack=await r.clone().text();if(ack.length>1024||!['','{}'].includes(ack.trim()))fail('ACK');}
   return r;
  }catch(e){terminal=true;throw e;}
 };
 return async()=>{
  if(claimed)fail('REPLAY');claimed=true;
  try{
   const {menuApi,desiredMenu,linkedMenu}=await import('../d1-staging/app-native/rich-menu.mjs');
   const {mayDiscoverMySmash}=await import('../d1-staging/app-native/my-smash-read.mjs');
   const get=p=>menuApi(token,p,{fetcher:bounded});
   const member=async()=>!!await db.prepare('SELECT 1 AS ok FROM members WHERE member_id=? AND line_user_id=?').bind(pin.memberId,sub).first();
   await check();if(!await member())fail('MEMBER');
   const bot=await get('/info'),hook=await get('/channel/webhook/endpoint');
   if(bot?.userId!==pin.botId||bot.basicId!==target.legacyLine?.botBasicId||hook?.active!==true||hook.endpoint!==target.origin+'/d1-app/v1/line/webhook')fail('IDENTITY');
   const c=await menus.discoverProductionCatalog(token,bounded,{rev4:true});
   if(entryRollbackCatalogDigest(c)!==pin.catalogDigest)fail('CATALOG_PIN');
   const d=await get('/user/all/richmenu');if(d?.richMenuId!==c.registration)fail('DEFAULT');
   const current=await linkedMenu(token,sub,bounded);
   const newKey=[14,15].flatMap(v=>Object.entries(c.catalogs[v])).find(([,id])=>id===current)?.[0];
   const result=status=>Object.freeze({status,lineCalls:calls,postAttempts:posts,remoteAuthorized:false,deploymentAllowed:false,retryAllowed:false,rosterVerified:false});
   if(!newKey)return result(current===null?'unlinked':c.ids.includes(current)?'prior_link_preserved':'preserved_unknown');
   const role=await desiredMenu(db,sub,pin.pinAuthorityEnabled),hidden=role!=='registration'&&pin.smashEnabled&&await mayDiscoverMySmash(db,sub,pin.smashMemberPublic);
   wanted=role==='registration'?c.registration:c.catalogs[12][tabs.tabbedAllowed(newKey,role,!!hidden)?newKey:tabs.tabKey(role,!!hidden)];
   if(!menuId(wanted)||!(wanted===c.registration||Object.values(c.catalogs[12]).includes(wanted)))fail('DESTINATION');
   const png=await get('/richmenu/'+wanted+'/content');
   if(!png||png.length<100||[137,80,78,71,13,10,26,10].some((v,i)=>png[i]!==v)||new DataView(png.buffer,png.byteOffset,png.byteLength).getUint32(16)!==1200||new DataView(png.buffer,png.byteOffset,png.byteLength).getUint32(20)!==810)fail('IMAGE');
   const unchanged=async()=>await member()&&await desiredMenu(db,sub,pin.pinAuthorityEnabled)===role&&(!pin.smashEnabled||role==='registration'||await mayDiscoverMySmash(db,sub,pin.smashMemberPublic)===hidden);
   if(!await unchanged()||await linkedMenu(token,sub,bounded)!==current)return result('changed_during_sync');
   await check();await menuApi(token,link+'/'+wanted,{method:'POST',fetcher:bounded});
   if(await linkedMenu(token,sub,bounded)!==wanted||!await unchanged())fail('READBACK');
   await check();return result('restored');
  }catch(e){terminal=true;report({stage:posts?'result_requires_reconciliation':'pre_mutation_stop',lineCalls:calls,postAttempts:posts,retryAllowed:false});throw e;}
 };
}
// Include inactive members: old REV4 links may remain after withdrawal.
// No follower enumeration, personal data logging, D1 writes or live grant.
// A fixed roster digest and freshly observed OLD runtime are prerequisites,
// not authority. An authorized transport must independently check them.
const rosterSql='SELECT member_id,line_user_id FROM members ORDER BY member_id LIMIT 101';
function entryRollbackRosterDigest(rows){
 if(!Array.isArray(rows)||rows.length>100||rows.some(r=>!r||typeof r.member_id!=='string'||!r.member_id||r.member_id.length>100||!subjectOk(r.line_user_id))||new Set(rows.map(r=>r.member_id)).size!==rows.length||new Set(rows.map(r=>r.line_user_id)).size!==rows.length)fail('ROSTER');
 return createHash('sha256').update(JSON.stringify(rows.map(r=>[r.member_id,r.line_user_id]))).digest('hex');
}
function createOfflineEntryRosterRollback({input,menus,tabs,db,token,scope,assertScope,fetcher,clock=Date.now,report=()=>{}}={}){
 const target=validateProductionTarget(input);
 if(!scope||scope.revision!==target.revision||!digestOk(scope.rosterDigest)||!digestOk(scope.catalogDigest)||!digestOk(scope.activeVersionHash)||!digestOk(scope.activeDeploymentHash)||!subjectOk(scope.botId)||!Number.isSafeInteger(scope.quiescentSince)||scope.quiescentSince<0||!Number.isSafeInteger(scope.rosterCount)||scope.rosterCount<0||scope.rosterCount>100||typeof scope.smashEnabled!=='boolean'||typeof scope.smashMemberPublic!=='boolean'||typeof scope.pinAuthorityEnabled!=='boolean'||typeof assertScope!=='function'||typeof fetcher!=='function'||typeof report!=='function'||typeof clock!=='function'||typeof token!=='string'||!/^\S{30,500}$/.test(token)||!db||!menus||!tabs)fail('ROSTER_SCOPE');
 const pin=Object.freeze({...scope}),api='https://api.line.me/v2/bot',globalPaths=['/info','/channel/webhook/endpoint','/richmenu/list','/richmenu/alias/list','/user/all/richmenu'].map(p=>api+p);
 let claimed=false,terminal=false,calls=0,posts=0,processed=0,started=null;
 const counts={restored:0,prior_link_preserved:0,unlinked:0,preserved_unknown:0};
 const cache=new Map(),subjects=new Set(),destinations=new Set();
 const check=async()=>{
  const n=clock();
  // Old runtime and both original schedules observed; no old REV4 request
  // or outstanding sync lease permitted by the external proof. 60s is
  // the existing scheduler lease, not a proof of provider-side completion.
  if(terminal||!Number.isSafeInteger(n)||n<pin.quiescentSince+60000||n<started||n-started>300000||await assertScope(pin)!==true){terminal=true;fail('ROSTER_AUTHORITY')}
  return true;
 };
 const roster=async()=>{
  await check();const r=await db.prepare(rosterSql).bind().all();
  if(r?.success!==true||entryRollbackRosterDigest(r.results)!==pin.rosterDigest||r.results.length!==pin.rosterCount)fail('ROSTER_CHANGED');
  return r.results.map(r=>Object.freeze({member_id:r.member_id,line_user_id:r.line_user_id}));
 };
 const network=async(u,o,{cached=false}={})=>{
  await check();
  if(o?.redirect!=='manual'||o.headers?.authorization!=='Bearer '+token||o.body!==undefined)fail('ROSTER_HTTP');
  const user=/^https:\/\/api\.line\.me\/v2\/bot\/user\/(U[a-f0-9]{32})\/richmenu(?:\/(richmenu-[a-f0-9]{32}))?$/i.exec(u),image=/^https:\/\/api-data\.line\.me\/v2\/bot\/richmenu\/(richmenu-[a-f0-9]{32})\/content$/.exec(u);
  if(!(o.method==='GET'&&(globalPaths.includes(u)||user&&!user[2]&&subjects.has(user[1])||image&&destinations.has(image[1]))||o.method==='POST'&&user&&subjects.has(user[1])&&destinations.has(user[2])))fail('ROSTER_HTTP');
  if(cached&&o.method==='GET'&&globalPaths.includes(u)&&cache.has(u))return cache.get(u).clone();
  if(++calls>10+6*pin.rosterCount||o.method==='POST'&&++posts>pin.rosterCount)fail('ROSTER_BUDGET');
  const r=await fetcher(u,o);
  if(r?.redirected!==false||r.headers?.get('retry-after')!==null||!(r.status===200&&r.ok===true||o.method==='GET'&&/^https:\/\/api\.line\.me\/v2\/bot\/user\/U[a-f0-9]{32}\/richmenu$/i.test(u)&&r.status===404))fail('ROSTER_HTTP');
  if(cached&&o.method==='GET'&&globalPaths.includes(u))cache.set(u,r.clone());
  return r;
 };
 return async()=>{
  if(claimed)fail('ROSTER_REPLAY');claimed=true;started=clock();
  try{
   const {menuApi,linkedMenu}=await import('../d1-staging/app-native/rich-menu.mjs');
   const people=await roster();for(const row of people)subjects.add(row.line_user_id);
   const snapshot=async(cached)=>{
    const transport=(u,o)=>network(u,o,{cached}),get=p=>menuApi(token,p,{fetcher:transport});
    const bot=await get('/info'),hook=await get('/channel/webhook/endpoint'),c=await menus.discoverProductionCatalog(token,transport,{rev4:true}),d=await get('/user/all/richmenu');
    if(bot?.userId!==pin.botId||bot.basicId!==target.legacyLine?.botBasicId||hook?.active!==true||hook.endpoint!==target.origin+'/d1-app/v1/line/webhook'||entryRollbackCatalogDigest(c)!==pin.catalogDigest||d?.richMenuId!==c.registration)fail('ROSTER_CATALOG');
    return c;
   };
   const c=await snapshot(true),rev4=new Set([...Object.values(c.catalogs[14]),...Object.values(c.catalogs[15])]);
   for(const id of [c.registration,...Object.values(c.catalogs[12])])destinations.add(id);
   for(const row of people){
    await check();
    const run=createOfflineEntryMenuRollback({input,menus,tabs,db,token,scope:{...pin,memberId:row.member_id,subject:row.line_user_id},assertScope:check,fetcher:(u,o)=>network(u,o,{cached:true})});
    const v=await run();
    if(!Object.hasOwn(counts,v.status))fail('ROSTER_RACE');
    counts[v.status]++;processed++;
   }
   // Full final read of known subjects, not just successfully changed ones.
   // Client tab changes or concurrent role changes cannot be called success.
   for(const row of people){
    const link=await linkedMenu(token,row.line_user_id,(u,o)=>network(u,o));
    if(rev4.has(link))fail('ROSTER_REMAINS');
   }
   await snapshot(false);await roster();await check();
   return Object.freeze({state:'known-roster-reconciled',rosterVerified:true,rosterCount:people.length,counts:Object.freeze({...counts}),lineCalls:calls,postAttempts:posts,unknownLinksPreserved:counts.preserved_unknown,unregisteredSubjectsVerified:false,providerQuiescenceVerified:false,remoteAuthorized:false,deploymentAllowed:false,retryAllowed:false});
  }catch(e){terminal=true;report({stage:posts?'partial-result-requires-reconciliation':'pre-mutation-stop',processed,counts:{...counts},lineCalls:calls,postAttempts:posts,retryAllowed:false});throw e;}
 };
}
module.exports={entryRollbackCatalogDigest,createOfflineEntryMenuRollback,entryRollbackRosterDigest,createOfflineEntryRosterRollback,rosterSql};
