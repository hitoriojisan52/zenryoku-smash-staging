'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url');
const {prepareProductionA48Sources,activeMarker,rollbackMarker}=require('../scripts/app-native-production-menu-a48-sync-candidate.cjs');
const {preparePublicSources}=require('../scripts/app-native-miniapp-public-auth-offline.cjs');
const {publicBindingPlan,initialReleaseConnectionPlan,offlineEntryReleaseConnectionPlan}=require('../scripts/app-native-production-normal-package.cjs');
const {proposedBindings}=require('../scripts/app-native-production-1121.cjs');
const root=path.resolve(__dirname,'..'), read=p=>fs.readFileSync(path.join(root,p),'utf8'),rev='f'.repeat(40),at='2026-12-16T15:00:00.000Z';
const input={revision:rev,accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:'https://zenryoku-smash-app-prd.zensuma.workers.dev',loginChannelId:'2012934945',messagingChannelId:'2012596717',fullLiffId:'2012934945-MPGHJQwN',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']},legacyLine:{messagingChannelId:'2012596717',providerId:'2005805063',botBasicId:'@983lkprz',source:'confirmed-old-gas-official-account',approval:'20261202-legacy-official-account-only'}};
(async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'zs-production-v4-sync-'));
 try{
  const original=preparePublicSources(input,read,at),g=prepareProductionA48Sources(input,read,at,true),rollback=prepareProductionA48Sources(input,read,at,false);
  for(const built of [g,rollback]){
   for(const key of ['worker','auth','runtimeIdentity','tabs','messagingAlias','navigation','entryNative'])assert.equal(built[key],original[key],key);
   for(const key of ['releaseAllowed','deploymentAllowed','publicationAllowed'])assert.equal(built[key],false);
   assert.match(built.messaging,/stageCatalogEpoch:v4\?productionCatalogEpoch\(env\):null/);
   assert.doesNotMatch(built.messaging,/syncStageV4Menu|stage-rich-menu-v4-sync|stageA48CatalogActive/);
  }
  assert.throws(()=>prepareProductionA48Sources({...input,fullLiffId:'2012771887-50YzlwL5'},read,at,true));
  assert.throws(()=>prepareProductionA48Sources(input,read,at));
  const d=path.join(temp,'app-native');fs.cpSync(path.join(root,'d1-staging/app-native'),d,{recursive:true});
  const put=(n,s)=>fs.writeFileSync(path.join(d,n),s),imp=n=>import(pathToFileURL(path.join(d,n)).href);
  put('runtime-identity.mjs',g.runtimeIdentity);put('production-rich-menu-tabs.generated.mjs',g.tabs);
  put('production-rich-menu.generated.mjs',g.menus);put('production-line-messaging.generated.mjs',g.messaging);put('line-messaging.mjs',g.messagingAlias);
  put('rollback.mjs',rollback.menus);put('tournament-entry-menu-sync.mjs',g.a48EpochSource);
  const v=await imp('production-rich-menu.generated.mjs'),old=await imp('rollback.mjs'),{v4Catalog}=await imp('rich-menu-v4.mjs');
  const bot='U'+'f'.repeat(32);
  const env={...Object.fromEntries(publicBindingPlan(input).bindings.filter(x=>x.type==='plain_text').map(x=>[x.name,x.text])),...initialReleaseConnectionPlan(input,{messagingBotId:bot,linkedBotId:bot}).desiredPlain,...offlineEntryReleaseConnectionPlan(input,{messagingBotId:bot,linkedBotId:bot}).entryFlags,...proposedBindings(at),APP_NATIVE_BFF_DB:{},APP_NATIVE_MEMBER_ENABLED:'true',ZS_APP_PRODUCTION_RELEASE_ENABLED:'true',ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED:'true',APP_NATIVE_MESSAGING_SECRET:'c'.repeat(32),APP_NATIVE_LINE_CHANNEL_SECRET:'d'.repeat(32)};
  assert.equal(v.productionV4Enabled(env),true);assert.equal(v.productionV4CatalogActive(env),true);assert.equal(old.productionV4CatalogActive(env),true);assert.equal(v.productionA48CatalogActive(env),true);assert.equal(old.productionA48CatalogActive(env),false);assert.equal(v.productionCatalogEpoch(env),2);assert.equal(old.productionCatalogEpoch(env),1);
  for(const patch of [{ZS_APP_PRODUCTION_MINIAPP_LINK_ENABLED:'false'},{APP_NATIVE_MY_SMASH_MEMBER_PUBLIC_ENABLED:'false'},{ZS_APP_PRODUCTION_CRON_ENABLED:'false'},{LINE_LOGIN_CHANNEL_ID:'2012771887'},{APP_NATIVE_MESSAGING_CHANNEL_ID:'2012782629'},{ZS_APP_PRODUCTION_REVISION:'1'.repeat(40)}])assert.equal(v.productionV4CatalogActive({...env,...patch}),false);
  assert(v.productionV4Postback('zs-prd-v16:idle'));assert(!v.productionV4Postback('zs-v16:idle'));assert(v.productionV4Postback('zs-prd-v18:idle'));assert(!v.productionV4Postback('zs-v18:idle'));
  const menus=[],aliases=[],images=new Map(),ids={};let n=0;const png=new Uint8Array(128);png.set([137,80,78,71,13,10,26,10]);const dv=new DataView(png.buffer);dv.setUint32(16,1200);dv.setUint32(20,810);
  const add=(definition,alias)=>{const id='richmenu-'+(++n).toString(16).padStart(32,'0');menus.push({...definition,richMenuId:id});aliases.push({richMenuAliasId:alias,richMenuId:id});images.set(id,png);return id};
  const registration=add(v.productionMenuDefinitions().registration,v.registrationAlias);
  for(const ver of [12,14,15]){ids[ver]={};for(const [k,def] of Object.entries(v.productionMenuDefinitions(ver).tabs))ids[ver][k]=add(def,v.tabAlias(k,ver));}
  for(const tournament of [false,true]){const c=v4Catalog({environment:'production',full:input.fullLiffId,tournament,profilePublic:true,gachaPublic:true});ids[c.version]={};for(const [k,def] of Object.entries(c.definitions))ids[c.version][k]=add(def,c.aliases[k]);assert(Object.values(c.definitions).flatMap(d=>d.areas).some(a=>a.action.uri==='https://miniapp.line.me/2013279512-kzr4aCR2'));assert(!JSON.stringify(c.definitions).includes('2013279510-9W7sLmMY'));}
  const {a48Catalog}=await imp('rich-menu-a48.mjs');
  for(const tournament of [false,true]){const c=a48Catalog({environment:'production',full:input.fullLiffId,tournament,profilePublic:true,gachaPublic:true});ids[c.version]={};for(const [k,def] of Object.entries(c.definitions))ids[c.version][k]=add(def,c.aliases[k]);assert(Object.values(c.definitions).flatMap(d=>d.areas).some(a=>a.action.uri==='https://miniapp.line.me/2013279512-kzr4aCR2'));assert(!JSON.stringify(c.definitions).includes('2013279510-9W7sLmMY'));}
  assert.equal(menus.length,145);assert.equal(aliases.length,145);
  let role='admin',hidden=true,opened=false,linked=ids[14]['admin-h-admin'],writes=0,linkReads=0,failAck=false,listReads=0,aliasReads=0;
  const subject='U'+'a'.repeat(32);
  const db={prepare(sql){return{bind(){return{first:async()=>sql.includes('AS role')?{role}:sql.includes(' AS authorized')?{authorized:+hidden}:{member_id:'fake'}}}}}};
  const fake=async(url,o)=>{const p=url.split('/v2/bot')[1];if(p==='/richmenu/list'&&o.method==='GET'){listReads++;return Response.json({richmenus:menus});}if(p==='/richmenu/alias/list'&&o.method==='GET'){aliasReads++;return Response.json({aliases});}if(p.endsWith('/content')&&o.method==='GET'){const b=images.get(p.split('/')[2]);return b?new Response(b):new Response('',{status:404});}if(p==='/user/'+subject+'/richmenu'&&o.method==='GET'){linkReads++;return linked?Response.json({richMenuId:linked}):new Response('',{status:404});}if(p.startsWith('/user/'+subject+'/richmenu/')&&o.method==='POST'){writes++;linked=p.split('/').at(-1);if(failAck)throw Error('unknown');return Response.json({});}throw Error('unexpected '+p);};
  const opts={v4Active:true,a48Active:true,smashEnabled:true,smashMemberPublic:true,preserveTab:true,entryMenuState:async()=>opened,linkedOnly:true,requireEntryReady:true,requireRev4Ready:true};
  const run=(o=opts,f=fake,m=v)=>m.syncMenu('fake',db,subject,f,null,false,null,o);
  assert.equal(await run(),'linked');assert.equal(linked,ids[18]['admin-h-admin']);assert.equal(listReads,1);assert.equal(aliasReads,1);
  assert.equal(await run(),'unchanged');opened=true;assert.equal(await run(),'linked');assert.equal(linked,ids[19]['admin-h-admin']);
  role='manager';assert.equal(await run(),'linked');assert.equal(linked,ids[19]['manager-h-member-0']);
  role='member';assert.equal(await run(),'linked');assert.equal(linked,ids[19]['member-h-member-0']);
  role='registration';assert.equal(await run(),'linked');assert.equal(linked,registration);
  role='admin';hidden=false;opened=false;assert.equal(await run(),'linked');assert.equal(linked,ids[18]['admin-n-member-0']);
  assert.equal(await run({...opts,a48Active:false},fake,old),'linked');assert.equal(linked,ids[16]['admin-n-member-0']);
  assert.equal(await run(),'linked');linked=null;let before=writes;assert.equal(await run(),'unlinked');assert.equal(writes,before);
  assert.equal(await run({...opts,linkedOnly:false}),'linked');assert.equal(linked,ids[14]['admin-n-member-0']);
  linked='richmenu-'+'e'.repeat(32);before=writes;assert.equal(await run(),'preserved_unknown');assert.equal(writes,before);
  linked=ids[14]['admin-n-admin'];const missing=aliases.pop();await assert.rejects(run());assert.equal(writes,before);aliases.push(missing);
  const img=images.get(ids[18]['admin-n-admin']);images.delete(ids[18]['admin-n-admin']);await assert.rejects(run());assert.equal(writes,before);images.set(ids[18]['admin-n-admin'],img);
  let ticks=0;assert.equal(await run({...opts,entryMenuState:async()=>++ticks!==1}),'changed_during_sync');assert.equal(writes,before);
  linkReads=0;assert.equal(await run(opts,async(u,o)=>{if(u.endsWith('/user/'+subject+'/richmenu')&&linkReads===1)linked=ids[14]['admin-n-member-0'];return fake(u,o)}),'changed_during_sync');assert.equal(writes,before);
  linked=ids[14]['admin-n-admin'];failAck=true;await assert.rejects(run());assert.equal(writes,before+1);failAck=false;assert.equal(await run(),'unchanged');assert.equal(writes,before+1);
  // Candidate and rollback both recognize the full 145-menu inventory.
  // A missing alias, foreign ID, or wrong A48 definition stops before writes.
  const previousWrites=writes;const invalid=menus.at(-1);menus[menus.length-1]={...invalid,name:invalid.name+'-invalid'};await assert.rejects(run());assert.equal(writes,previousWrites);menus[menus.length-1]=invalid;
  await assert.rejects(run(opts,fake,old));assert.equal(writes,previousWrites);
  assert(g.menus.includes(activeMarker));assert(rollback.menus.includes(rollbackMarker));assert(!g.menus.includes(rollbackMarker));
  assert(g.a48EpochSource.includes('const LEGACY_TWO_EPOCH_GENERATION=false'));assert(!g.a48EpochSource.includes('PRODUCTION_NORMAL_RUNTIME'));
  if(process.argv.includes('--bundle')){
   for(const active of [true,false]){
    const dir=path.join(temp,active?'bundle':'rollbackBundle');fs.mkdirSync(dir);
    const pack=require('../scripts/app-native-production-normal-package.cjs').materializeProductionA48CandidateBundle({input,root,dir,runtimeDir:process.env.ZS_OFFLINE_RUNTIME_DIR,builtAt:'2026-12-24T01:00:00.000Z',pdfDist:process.env.ZS_RECEIPT_PDF_DIST},at,active);
    assert.equal(pack.main,'d1-staging/app-native/production-menu-a48.offline-candidate.mjs');assert.equal(pack.deploymentAllowed,false);assert.equal(pack.publicationAllowed,false);assert.equal(pack.a48Active,active);assert(pack.modules[pack.main].includes(active?activeMarker:rollbackMarker));assert(pack.modules[pack.main].includes('2013279512-kzr4aCR2'));assert(pack.bytes>0);
    const pk=require('../scripts/app-native-production-normal-package.cjs'),policy=require('../scripts/app-native-production-menu-v4-release-policy.cjs'),mode=active?'retain-a48':'retain-a48-v4';
    const connectedDir=path.join(temp,active?'connected':'connectedRollback');fs.mkdirSync(connectedDir);
    const connected=pk.materializeMiniappRetainBundle({input,root,dir:connectedDir,runtimeDir:process.env.ZS_OFFLINE_RUNTIME_DIR,builtAt:'2026-12-24T01:00:00.000Z',pdfDist:process.env.ZS_RECEIPT_PDF_DIST},at,mode);
    assert.equal(connected.main,pk.entry1121ModuleName);assert.equal(connected.miniappLinkTransition,mode);assert.equal(policy.modeFromCode(connected.modules[connected.main]),mode);assert.equal(connected.digest,pack.digest);assert.equal(connected.pdf.digest,pack.pdf.digest);assert.equal(connected.deploymentAllowed,false);

   }
  }
  console.log('PASS A48 production offline connection and V4 rollback, exact 145 inventory, roles, hidden, tournament, stale changes, unlinked, unknown, no remote calls');
 }finally{fs.rmSync(temp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
