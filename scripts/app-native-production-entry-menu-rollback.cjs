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
module.exports={entryRollbackCatalogDigest,createOfflineEntryMenuRollback};
