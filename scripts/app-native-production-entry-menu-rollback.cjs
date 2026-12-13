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
const compactReaders=new WeakMap(),linkWitnesses=new WeakMap();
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
   const readState=compactReaders.get(db);
   await check();const initial=readState?await readState(pin):null;if(readState?!initial:!await member())fail('MEMBER');
   const bot=await get('/info'),hook=await get('/channel/webhook/endpoint');
   if(bot?.userId!==pin.botId||bot.basicId!==target.legacyLine?.botBasicId||hook?.active!==true||hook.endpoint!==target.origin+'/d1-app/v1/line/webhook')fail('IDENTITY');
   const c=await menus.discoverProductionCatalog(token,bounded,{rev4:true});
   if(entryRollbackCatalogDigest(c)!==pin.catalogDigest)fail('CATALOG_PIN');
   const d=await get('/user/all/richmenu');if(d?.richMenuId!==c.registration)fail('DEFAULT');
   const current=await linkedMenu(token,sub,bounded);
   const newKey=[14,15].flatMap(v=>Object.entries(c.catalogs[v])).find(([,id])=>id===current)?.[0];
   const result=status=>{const v=Object.freeze({status,lineCalls:calls,postAttempts:posts,remoteAuthorized:false,deploymentAllowed:false,retryAllowed:false,rosterVerified:false});
    if(status!=='changed_during_sync')linkWitnesses.set(v,status==='restored'?wanted:current);return v;};
   if(!newKey)return result(current===null?'unlinked':c.ids.includes(current)?'prior_link_preserved':'preserved_unknown');
   const role=readState?initial.role:await desiredMenu(db,sub,pin.pinAuthorityEnabled),hidden=readState?initial.hidden===1:role!=='registration'&&pin.smashEnabled&&await mayDiscoverMySmash(db,sub,pin.smashMemberPublic);
   wanted=role==='registration'?c.registration:c.catalogs[12][tabs.tabbedAllowed(newKey,role,!!hidden)?newKey:tabs.tabKey(role,!!hidden)];
   if(!menuId(wanted)||!(wanted===c.registration||Object.values(c.catalogs[12]).includes(wanted)))fail('DESTINATION');
   const png=await get('/richmenu/'+wanted+'/content');
   if(!png||png.length<100||[137,80,78,71,13,10,26,10].some((v,i)=>png[i]!==v)||new DataView(png.buffer,png.byteOffset,png.byteLength).getUint32(16)!==1200||new DataView(png.buffer,png.byteOffset,png.byteLength).getUint32(20)!==810)fail('IMAGE');
   const unchanged=async()=>{if(readState){const v=await readState(pin);return !!v&&v.role===role&&(v.hidden===1)===hidden}return await member()&&await desiredMenu(db,sub,pin.pinAuthorityEnabled)===role&&(!pin.smashEnabled||role==='registration'||await mayDiscoverMySmash(db,sub,pin.smashMemberPublic)===hidden)};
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
 const chunk=scope.chunkStart!==undefined||scope.chunkCount!==undefined;
 if(chunk&&(!compactReaders.has(db)||!Number.isSafeInteger(scope.chunkStart)||!Number.isSafeInteger(scope.chunkCount)||scope.chunkStart<0||scope.chunkCount<1||scope.chunkCount>19||scope.chunkStart+scope.chunkCount>scope.rosterCount))fail('ROSTER_CHUNK');
 const excluded=new Set(scope.excludedMemberIds??[]);
 if(scope.excludedMemberIds!==undefined&&(!chunk||!Array.isArray(scope.excludedMemberIds)||excluded.size!==scope.excludedMemberIds.length||excluded.size>100||[...excluded].some(v=>typeof v!=='string'||!v||v.length>100)))fail('ROSTER_SCOPE');
 const pin=Object.freeze({...scope}),api='https://api.line.me/v2/bot',globalPaths=['/info','/channel/webhook/endpoint','/richmenu/list','/richmenu/alias/list','/user/all/richmenu'].map(p=>api+p);
 let claimed=false,terminal=false,calls=0,posts=0,processed=0,started=null;
 const counts={restored:0,prior_link_preserved:0,unlinked:0,preserved_unknown:0};
 const cache=new Map(),subjects=new Set(),destinations=new Set(),selectedSubjects=new Set(),expectedLinks=new Map(),attemptedSubjects=new Set();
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
  if(!(o.method==='GET'&&(globalPaths.includes(u)||user&&!user[2]&&subjects.has(user[1])||image&&destinations.has(image[1]))||o.method==='POST'&&user&&selectedSubjects.has(user[1])&&!attemptedSubjects.has(user[1])&&destinations.has(user[2])))fail('ROSTER_HTTP');
  if(cached&&o.method==='GET'&&globalPaths.includes(u)&&cache.has(u))return cache.get(u).clone();
  if(++calls>(chunk?10+pin.rosterCount+5*pin.chunkCount:10+6*pin.rosterCount)||o.method==='POST'&&++posts>(chunk?pin.chunkCount:pin.rosterCount))fail('ROSTER_BUDGET');
  if(o.method==='POST')attemptedSubjects.add(user[1]); // consume before dispatch even if ACK is lost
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
   const selected=(chunk?people.slice(pin.chunkStart,pin.chunkStart+pin.chunkCount):people).filter(row=>!excluded.has(row.member_id));
   for(const row of selected)selectedSubjects.add(row.line_user_id);
   for(const row of selected){
    await check();
    const run=createOfflineEntryMenuRollback({input,menus,tabs,db,token,scope:{...pin,memberId:row.member_id,subject:row.line_user_id},assertScope:check,fetcher:(u,o)=>network(u,o,{cached:true})});
    const v=await run();
    if(!Object.hasOwn(counts,v.status)||!linkWitnesses.has(v))fail('ROSTER_RACE');
    expectedLinks.set(row.line_user_id,linkWitnesses.get(v));
    counts[v.status]++;processed++;
   }
   // Full final read of known subjects, not just successfully changed ones.
   // Client tab changes or concurrent role changes cannot be called success.
   let remaining=0;
   for(const row of people){
    const link=await linkedMenu(token,row.line_user_id,(u,o)=>network(u,o));
    if(expectedLinks.has(row.line_user_id)&&expectedLinks.get(row.line_user_id)!==link)fail('ROSTER_LINK_CHANGED');
    if(rev4.has(link)){if(!chunk||selectedSubjects.has(row.line_user_id))fail('ROSTER_REMAINS');remaining++}
   }
   await snapshot(false);await roster();await check();
   const unresolved=people.filter(row=>excluded.has(row.member_id)).length,complete=remaining===0&&unresolved===0;
   return Object.freeze({state:complete?'known-roster-reconciled':'known-roster-partially-reconciled',rosterVerified:complete,rosterCount:people.length,...(chunk?{chunkStart:pin.chunkStart,chunkCount:pin.chunkCount,remainingKnownLinks:remaining,newApprovalRequired:!complete,...(excluded.size?{unknownSyncSubjects:unresolved}:{})}:{}),counts:Object.freeze({...counts}),lineCalls:calls,postAttempts:posts,unknownLinksPreserved:counts.preserved_unknown,unregisteredSubjectsVerified:false,providerQuiescenceVerified:false,remoteAuthorized:false,deploymentAllowed:false,retryAllowed:false});
  }catch(e){terminal=true;report({stage:posts?'partial-result-requires-reconciliation':'pre-mutation-stop',processed,counts:{...counts},lineCalls:calls,postAttempts:posts,retryAllowed:false});throw e;}
 };
}

// D1 REST adapter for recovery only. Exact existing read statements and
// parameter shapes, no arbitrary SQL, writes, retries or logging identities.
// A caught discovery read failure is still terminal for the outer operation.
async function createEntryRollbackReadDb({query,assertScope,maxQueries=60,maxRowsRead=2048,report=()=>{},compact=false}={}){
 if(typeof compact!=='boolean'||typeof query!=='function'||typeof assertScope!=='function'||typeof report!=='function'||!Number.isSafeInteger(maxQueries)||maxQueries<1||maxQueries>60||!Number.isSafeInteger(maxRowsRead)||maxRowsRead<1||maxRowsRead>2048)fail('DB_SCOPE');
 const {effectiveDutySql}=await import('../d1-staging/app-native/effective-role.mjs'),{mySmashPublicationScopeSql,mySmashMemberScopeSql}=await import('../d1-staging/app-native/my-smash-read.mjs');
 const roleSql=v=>"SELECT CASE WHEN m.active<>1 THEN 'registration' WHEN m.is_admin=1 THEN 'admin' WHEN "+effectiveDutySql(v)+" THEN 'manager' ELSE 'member' END AS role FROM members m WHERE m.line_user_id=?";
 const discoverySql=v=>"SELECT EXISTS(SELECT 1 FROM members m JOIN app_smash_publication p ON p.singleton_key='smash' WHERE m.member_id=? AND m.line_user_id=? AND m.active=1 AND "+(v?mySmashMemberScopeSql:mySmashPublicationScopeSql)+") AS authorized";
 const stateSql=(duty,smash,publicMember)=>"SELECT CASE WHEN m.active<>1 THEN 'registration' WHEN m.is_admin=1 THEN 'admin' WHEN "+effectiveDutySql(duty)+" THEN 'manager' ELSE 'member' END AS role, "+(smash?"CASE WHEN m.active=1 AND EXISTS(SELECT 1 FROM app_smash_publication p WHERE p.singleton_key='smash' AND "+(publicMember?mySmashMemberScopeSql:mySmashPublicationScopeSql)+") THEN 1 ELSE 0 END":"0")+" AS hidden FROM members m WHERE m.member_id=? AND m.line_user_id=?";
 const states=new Set([false,true].flatMap(d=>[false,true].flatMap(sm=>[false,true].map(p=>stateSql(d,sm,p)))));
 const memberSql='SELECT 1 AS ok FROM members WHERE member_id=? AND line_user_id=?',activeSql='SELECT member_id FROM members WHERE line_user_id=? AND active=1';
 const memberId=s=>typeof s==='string'&&s.length>0&&s.length<=100, exact=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
 const roles=new Set(['registration','admin','manager','member']);
 let calls=0,rowsRead=0,terminal=false,busy=false,roster=null;
 const check=async()=>{if(terminal||await assertScope()!==true){terminal=true;fail('DB_AUTHORITY')}return true};
 const run=async(sql,args,all)=>{
  if(busy||terminal)fail('DB_TERMINAL');busy=true;
  try{
   await check();
   const rosterRead=sql===rosterSql,member=sql===memberSql,active=sql===activeSql,role=[roleSql(false),roleSql(true)].includes(sql),discovery=[discoverySql(false),discoverySql(true)].includes(sql),state=compact&&states.has(sql);
   if(rosterRead?(!all||args.length!==0):all||!(member||active||role||discovery||state)||!roster||((member||discovery||state)?args.length!==2||!memberId(args[0])||!subjectOk(args[1])||roster.get(args[1])!==args[0]:args.length!==1||!subjectOk(args[0])||!roster.has(args[0])))fail('DB_SQL_SCOPE');
   if(++calls>maxQueries)fail('DB_BUDGET');
   const b=await query(Object.freeze({sql,params:Object.freeze(args.slice())})),r=b?.result?.[0],rows=r?.results,n=r?.meta?.rows_read,w=r?.meta?.rows_written;
   if(b?.success!==true||!Array.isArray(b.errors)||b.errors.length||!Array.isArray(b.result)||b.result.length!==1||r?.success!==true||!Array.isArray(rows)||!Number.isSafeInteger(n)||n<rows.length||n>maxRowsRead||w!==0||rowsRead+n>maxRowsRead||rows.length>(rosterRead?100:1))fail('DB_READBACK');
   rowsRead+=n;
   if(rosterRead){
    const digest=entryRollbackRosterDigest(rows),map=new Map(rows.map(row=>[row.line_user_id,row.member_id]));
    if(roster&&([...roster].some(([sub,id])=>map.get(sub)!==id)||roster.size!==map.size))fail('DB_ROSTER_CHANGED');
    roster=map;report({stage:'roster-read',count:rows.length,digest,queryCalls:calls,rowsRead});
   }else if(rows.some(row=>member?!exact(row,['ok'])||row.ok!==1:active?!exact(row,['member_id'])||row.member_id!==roster.get(args[0]):role?!exact(row,['role'])||!roles.has(row.role):state?!exact(row,['role','hidden'])||!roles.has(row.role)||![0,1].includes(row.hidden)||row.role==='registration'&&row.hidden!==0:!exact(row,['authorized'])||![0,1].includes(row.authorized)))fail('DB_READBACK');
   await check();
   return all?{success:true,results:rows}:rows[0]??null;
  }catch(e){terminal=true;throw e}finally{busy=false}
 };
 const db=Object.freeze({prepare(sql){return Object.freeze({bind(...args){return Object.freeze({first:()=>run(sql,args,false),all:()=>run(sql,args,true)})}})}});
 if(compact)compactReaders.set(db,pin=>run(stateSql(pin.pinAuthorityEnabled,pin.smashEnabled,pin.smashMemberPublic),[pin.memberId,pin.subject],false));
 return Object.freeze({db,assertHealthy:check,stats:()=>Object.freeze({queryCalls:calls,rowsRead,rowsWritten:0,terminal})});
}

// Compose the existing roster executor with strict REST reads. No new
// provider credential or write route; the outer runner must prove old code,
// stopped sync and a fresh separate grant before supplying transports.
async function createEntryRosterRecoveryWithReadDb({query,maxQueries,maxRowsRead,assertScope,report=()=>{},...options}={}){
 if(typeof assertScope!=='function'||Object.hasOwn(options,'db'))fail('DB_SCOPE');
 const chunk=options.scope?.chunkStart!==undefined||options.scope?.chunkCount!==undefined;
 if(chunk&&(!Number.isSafeInteger(options.scope.chunkCount)||2+3*options.scope.chunkCount>(maxQueries??60)))fail('DB_BUDGET');
 const db=await createEntryRollbackReadDb({query,maxQueries,maxRowsRead,assertScope:()=>assertScope(options.scope),report,compact:chunk});
 const run=createOfflineEntryRosterRollback({...options,db:db.db,assertScope:async pin=>await db.assertHealthy()===true&&await assertScope(pin)===true,report});
 return async()=>{const result=await run();await db.assertHealthy();return Object.freeze({...result,...db.stats()})};
}

module.exports={entryRollbackCatalogDigest,createOfflineEntryMenuRollback,entryRollbackRosterDigest,createOfflineEntryRosterRollback,createEntryRollbackReadDb,createEntryRosterRecoveryWithReadDb,rosterSql};
