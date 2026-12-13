'use strict';
// Production-only offline generation. Stage modules, resources and old links are untouched.
function prepareFullMenu(target,tabsSource,messagingSource,version=10){
 const fail=()=>{throw Error('PRODUCTION_PREPARATION_NO_GO_MENU_SOURCE_DRIFT')};
 const replace=(s,a,b,n=1)=>{if(typeof s!=='string'||s.split(a).length!==n+1)fail();return s.split(a).join(b)};
 if(![10,12].includes(version))fail();
 const literal=JSON.stringify,full=target.fullLiffId;
 let tabs=replace(tabsSource,"if(![7,8,9,10,11,12,13,14,15].includes(version))throw Error('RICH_MENU_NO_GO');","if(version!=="+version+"||tall!==null||full!=="+literal(full)+")throw Error('RICH_MENU_NO_GO');");
 // V13/V14/V15 are staging-only. Remove the exact candidate blocks from fixed closed production builds.
 tabs=replace(tabs,"  // V13 is the new open catalog candidate. Do not change already provisioned V11/V12 IDs.\n  // REV4 uses new immutable catalogs: V14 closed, V15 open. Never modify V12/V13.\n  if(version>=14&&tab==='admin')body=[body[0],body[1],u(0,480,400,330,'利用者情報','access'),u(400,480,400,330,'大会管理','tournamentEntry&view=manage'),u(800,480,400,330,'その他管理機能','adminManagement')];\n  if(version===13||version===15){body=[u(0,150,1200,120,'大会エントリー','tournamentEntry'),...body.map(t=>({...t,bounds:{...t.bounds,y:t.bounds.y===150?270:540,height:270}}))];}\n",'');
 const oldGuard=tabs.split('\n').find(l=>l.includes("full===tall||full.split"));
 if(!oldGuard||!oldGuard.includes("RICH_MENU_NO_GO"))fail();
 tabs=replace(tabs,oldGuard," // Exact Full-only target checked above; historical Tall generation is unavailable.");
 tabs=replace(tabs,"tile(0,480,800,330,'参加者一覧',{type:'uri',uri:'https://liff.line.me/'+tall})","u(0,480,800,330,'参加者一覧','participants')");
 // The current V10 layout is shared; use a separate namespace on the reused bot.
 tabs=replace(tabs,"'zs-v'","'zs-prd-v'",4);
 tabs=replace(tabs,"'ZS-D1-STAGE-v'","'ZS-D1-PRD-v'");
 tabs=replace(tabs,"version=7","version="+version,4);
 const config=literal({origin:target.origin,revision:target.revision,login:target.loginChannelId,full,messaging:target.messagingChannelId});
 const menus=[
 "import {menuApi,desiredMenu,linkedMenu,same} from './rich-menu.mjs';",
 "import {mayDiscoverMySmash} from './my-smash-read.mjs';",
 "import {tabbedDefinitions,tabbedAliasMatches,tabKey,tabbedAllowed} from './production-rich-menu-tabs.generated.mjs';",
 "export {tabbedTiles,tabbedImageKey,tabAlias} from './production-rich-menu-tabs.generated.mjs';",
 "const TARGET=Object.freeze("+config+");",
 "const fail=()=>{throw Error('PRODUCTION_RICH_MENU_NO_GO')};",
 "const idOk=id=>typeof id==='string'&&/^richmenu-[a-f0-9]{32}$/i.test(id);",
 "const subjectOk=s=>typeof s==='string'&&/^U[0-9a-f]{32}$/i.test(s);",
 "export const participantTallId=()=>null;",
 "export function productionMessagingReady(env){",
 " return env?.ZS_APP_PRODUCTION_MESSAGING_ENABLED==='true'&&env.ZS_APP_PRODUCTION_REVISION===TARGET.revision&&env.APP_NATIVE_BFF_ORIGIN===TARGET.origin&&env.LINE_LOGIN_CHANNEL_ID===TARGET.login&&env.APP_NATIVE_LIFF_ID===TARGET.full&&env.APP_NATIVE_MESSAGING_CHANNEL_ID===TARGET.messaging&&env.APP_NATIVE_PARTICIPANT_TALL_LIFF_ID===undefined&&env.APP_NATIVE_LIFF_ENABLED==='true'&&env.APP_NATIVE_BFF_ENABLED==='true'&&env.APP_NATIVE_BUSINESS_ENABLED==='true'&&env.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED!=='true'&&env.APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED!=='true'&&subjectOk(env.APP_NATIVE_MESSAGING_BOT_ID)&&/^[a-f0-9]{32}$/i.test(env.APP_NATIVE_MESSAGING_SECRET||'')&&env.APP_NATIVE_MESSAGING_SECRET!==env.APP_NATIVE_LINE_CHANNEL_SECRET;",
 "}",
 "export const menuReady=env=>productionMessagingReady(env)&&env.ZS_APP_PRODUCTION_MENU_ENABLED==='true'&&env.APP_NATIVE_MEMBER_ENABLED==='true';",
 "export const registrationAlias='zs-prd-sky-registration';",
 "export function productionMenuDefinitions(){",
 " const registration={size:{width:1200,height:810},selected:true,name:'ZS-D1-PRD-sky-registration',chatBarText:'メニュー',areas:[{bounds:{x:0,y:0,width:1200,height:810},action:{type:'uri',uri:'https://liff.line.me/'+TARGET.full+'?entry=registration'}}]};",
 " return {registration,tabs:tabbedDefinitions(TARGET.full,null,"+version+")};",
 "}",
 "export async function discoverProductionCatalog(token,fetcher=fetch){",
 " const defs=productionMenuDefinitions(),expected=new Map([['registration',defs.registration],...Object.entries(defs.tabs)].map(([key,d])=>[d.name,{key,d}]));",
 " const v=await menuApi(token,'/richmenu/list',{fetcher});",
 " if(!Array.isArray(v?.richmenus)||v.richmenus.length>1000)fail();",
 " const found={},ids=new Set();",
 " for(const record of v.richmenus){const e=expected.get(record?.name);if(!e)continue;const {richMenuId,...body}=record;if(Object.hasOwn(found,e.key)||!idOk(richMenuId)||ids.has(richMenuId)||!same(body,e.d))fail();found[e.key]=richMenuId;ids.add(richMenuId);}",
 " if(Object.keys(found).length!==expected.size||!found.registration)fail();",
 " const {registration,...tabs}=found,aliases=(await menuApi(token,'/richmenu/alias/list',{fetcher}))?.aliases;",
 " if(!tabbedAliasMatches(tabs,aliases,"+version+")||!aliases.some(a=>a.richMenuAliasId===registrationAlias&&a.richMenuId===registration))fail();",
 " return {registration,tabs,ids:[...ids]};",
 "}",
 "async function imageReady(token,id,fetcher){const b=await menuApi(token,'/richmenu/'+id+'/content',{fetcher,missing:true});if(!b||b.length<100||[137,80,78,71,13,10,26,10].some((v,i)=>b[i]!==v))fail();const d=new DataView(b.buffer,b.byteOffset,b.byteLength);if(d.getUint32(16)!==1200||d.getUint32(20)!==810)fail();}",
 "// Only the fixed candidate production catalog. Never link old/unknown menus or fall back to historical Tall/V7.",
 "export async function syncMenu(token,db,sub,fetcher=fetch,known=null,pinAuthorityEnabled=false,tallId=null,{smashEnabled=false,smashMemberPublic=false,preserveTab=false,entryMenuState=null,linkedOnly=false,requireEntryReady=false}={}){",
 " if(!subjectOk(sub)||known!==null||tallId!==null||entryMenuState!==null||requireEntryReady)fail();",
 " const catalog=await discoverProductionCatalog(token,fetcher),current=await linkedMenu(token,sub,fetcher);",
 " if(current!==null&&!catalog.ids.includes(current)){if(linkedOnly)return 'preserved_unknown';fail();}",
 " if(linkedOnly&&current===null)return 'unlinked';",
 " const role=await desiredMenu(db,sub,pinAuthorityEnabled),hidden=!!(role!=='registration'&&smashEnabled&&await mayDiscoverMySmash(db,sub,smashMemberPublic));",
 " const currentKey=Object.entries(catalog.tabs).find(([,id])=>id===current)?.[0];",
 " const wanted=role==='registration'?catalog.registration:catalog.tabs[preserveTab&&tabbedAllowed(currentKey,role,hidden)?currentKey:tabKey(role,hidden)];",
 " if(!idOk(wanted))fail();await imageReady(token,wanted,fetcher);",
 " const stable=async()=>await desiredMenu(db,sub,pinAuthorityEnabled)===role&&(!smashEnabled||role==='registration'||await mayDiscoverMySmash(db,sub,smashMemberPublic)===hidden);",
 " if(!await stable())return 'changed_during_sync';if(current===wanted)return 'unchanged';",
 " await menuApi(token,'/user/'+sub+'/richmenu/'+wanted,{method:'POST',fetcher});",
 " if(await linkedMenu(token,sub,fetcher)!==wanted)fail();",
 " return await stable()?'linked':'changed_during_sync';",
 "}"
 ].join('\n')+'\n';
 let messaging=replace(messagingSource,"import {menuReady,syncMenu,participantTallId} from './rich-menu.mjs';","import {menuReady,syncMenu,participantTallId,productionMessagingReady} from './production-rich-menu.generated.mjs';");
 const start="export function messagingReady(env){",end="\n// A single read snapshot";
 const a=messaging.indexOf(start),b=messaging.indexOf(end,a);
 if(a<0||b<=a||messaging.split(start).length!==2||messaging.split(end).length!==2)fail();
 messaging=messaging.slice(0,a)+"export const messagingReady=productionMessagingReady;\n"+messaging.slice(b);
 messaging=replace(messaging,"2012771887-50YzlwL5",full,4);
 messaging=replace(messaging,"(participantTallId(env)||'"+full+"?entry=participants')","'"+full+"?entry=participants'");
 messaging=replace(messaging,"^zs-v(?:[789]|10|11|12|13|14|15):","^zs-prd-v"+version+":");
 if(messaging.includes('2012771887-50YzlwL5')||tabs.includes("'https://liff.line.me/'+tall"))fail();
 return Object.freeze({tabs,menus,messaging});
}
// GEN49: prepare the new production catalog additively on the reused bot.
// No CLI, credentials or default fetch. The eventual real caller must bind
// assertScope/fetcher to a separate approved, bounded production operation.
// The existing legacy menu, aliases, default and webhook are never written.
// Fixed public identifiers of the existing Version 8 source. A LINE-only
// candidate does not need fabricated CF, D1, GAS or receipt identifiers.
const productionLineMenuTarget=Object.freeze({revision:'bedbc67e635d4c30c442a9744777e0e9e0295eaa',origin:'https://zenryoku-smash-app-prd.zensuma.workers.dev',loginChannelId:'2012934945',fullLiffId:'2012934945-MPGHJQwN',messagingChannelId:'2012596717',legacyLine:Object.freeze({botBasicId:'@983lkprz'})});
async function prepareProductionMenuCandidate(input,options){
 return prepareMenuCatalog(require('./app-native-production-target.cjs').validateProductionTarget(input),options);
}
async function prepareProductionLineMenuCandidate(options){
 return prepareMenuCatalog(productionLineMenuTarget,options);
}
// Offline candidate only. No token acquisition, old 403 exception, or existing
// live workflow entrypoint. Each version has its own fixed 24-item boundary.
async function prepareProductionEntryLineMenuCandidate(version,options){
 if(![14,15].includes(version)||!options||options.inspectOnly!==undefined||options.allowDefaultUnobservable!==undefined)throw Error('PRODUCTION_ENTRY_MENU_PREPARATION_NO_GO');
 return prepareMenuCatalog(productionLineMenuTarget,options,version);
}
async function prepareOfflineEntryMenuRegistration(input,version,options){
 if(![14,15].includes(version)||!options||options.connect!==undefined||options.inspectOnly!==undefined||options.allowDefaultUnobservable!==undefined)throw Error('PRODUCTION_ENTRY_MENU_PREPARATION_NO_GO');
 return prepareMenuCatalog(require('./app-native-production-target.cjs').validateProductionTarget(input),options,version);
}
async function prepareMenuCatalog(target,{menus,tabs,token,linkedBotId,connect,fetcher,assertScope,renderMenu,inspectOnly=false,allowDefaultUnobservable=false,reportStage=()=>{}}={},version=12){
 const rev4=version!==12,menuCount=rev4?24:25,imageCount=rev4?6:7;
 const fail=()=>{throw Error('PRODUCTION_MENU_PREPARATION_NO_GO')};
 if(!target.legacyLine||typeof fetcher!=='function'||typeof assertScope!=='function'||typeof reportStage!=='function'||typeof inspectOnly!=='boolean'||typeof allowDefaultUnobservable!=='boolean'||inspectOnly&&allowDefaultUnobservable||(connect!==undefined&&(typeof connect!=='function'||token!==undefined||linkedBotId!==undefined)))fail();
 reportStage('local_render');
 const m=await import('../d1-staging/app-native/rich-menu.mjs');
 const {renderSky,checkPng}=require('./app-native-rich-menu-deploy.cjs'),sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
 const defs=menus.productionMenuDefinitions(version),tiles=tabs.tabbedTiles(target.fullLiffId,null,version),entries=[...(rev4?[]:[['registration',defs.registration]]),...Object.entries(defs.tabs)],names=new Set(entries.map(([,v])=>v.name)),aliasFor=k=>k==='registration'?menus.registrationAlias:tabs.tabAlias(k,version),aliases=new Set(entries.map(([k])=>aliasFor(k)));
 if(entries.length!==menuCount||names.size!==menuCount||aliases.size!==menuCount||!rev4&&(!names.has('ZS-D1-PRD-sky-registration')||!aliases.has('zs-prd-sky-registration'))||entries.some(([k,d])=>k!=='registration'&&!d.name.startsWith('ZS-D1-PRD-v'+version+'-')||d.areas.some(a=>a.action.type==='uri'&&!a.action.uri.startsWith('https://liff.line.me/'+target.fullLiffId+'?entry=')))||[...aliases].some(x=>!/^zs-prd-[a-z0-9_-]{1,25}$/.test(x)))fail();
 const images=new Map(),groups=new Map(),render=renderMenu??renderSky;
 for(const [k] of entries){
  const group=k==='registration'?'registration':tabs.tabbedImageKey(k);
  if(k!=='registration'&&group==='registration')fail();
  groups.set(k,group);
  if(!images.has(group)){const b=render(k==='registration'?m.legacyTiles.registration.map(t=>({...t,action:defs.registration.areas[0].action})):tiles[k]);checkPng(b);images.set(group,Buffer.from(b));}
 }
 if(images.size!==imageCount)fail();
 // All local artwork is verified before the production token or any LINE call.
 reportStage('connection');
 if(connect!==undefined){const c=await connect();token=c?.token;linkedBotId=c?.linkedBotId;}
 if(typeof token!=='string'||!/^\S{30,500}$/.test(token)||!/^U[0-9a-f]{32}$/i.test(linkedBotId||''))fail();
 const {createLineMenuTransport,createOfflineEntryMenuTransport}=require('./app-native-production-line-menu-transport.cjs');
 const transportOptions={fetcher,token,inspectOnly,allowDefaultUnobservable,entries:entries.map(([k,definition])=>({definition,alias:aliasFor(k)}))};
 const boundedFetch=rev4?createOfflineEntryMenuTransport(transportOptions,version):createLineMenuTransport(transportOptions);
 let calls=0,mutationCount=0;
 const api=async(path,o={})=>{
  if(inspectOnly&&o.method!==undefined&&o.method!=='GET'||await assertScope()!==true||++calls>(inspectOnly?39:120))fail();
  if(o.method==='POST')mutationCount++;
  // LINE documents 403 on this exact GET when another channel owns the
  // default. Retain it as unobservable, never as absent. The separately
  // authorized GEN58 additive path still has no default/link write access.
  if((inspectOnly||allowDefaultUnobservable)&&path==='/user/all/richmenu'&&o.method===undefined){
   const r=await boundedFetch('https://api.line.me/v2/bot/user/all/richmenu',{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)});
   if(r.status===403)return {state:'unobservable_403',value:null};
   if(r.status===404)return {state:'not_set',value:null};
   if(r.status!==200)fail();
   return {state:'api_set',value:await r.json()};
  }
  return m.menuApi(token,path,{...o,fetcher:boundedFetch});
 };
 const menuId=v=>typeof v==='string'&&/^richmenu-[a-f0-9]{32}$/.test(v),sort=(a,k)=>a.slice().sort((x,y)=>x[k].localeCompare(y[k]));
 const snapshot=async()=>{
  reportStage('snapshot_bot');const bot=await api('/info');
  if(bot?.userId!==linkedBotId||bot.basicId!==target.legacyLine.botBasicId)fail();
  reportStage('snapshot_webhook');const webhook=await api('/channel/webhook/endpoint',{missing:true});
  if(webhook!==null&&(typeof webhook?.endpoint!=='string'||!webhook.endpoint.startsWith('https://')||typeof webhook.active!=='boolean'))fail();
  reportStage('snapshot_menus');const records=(await api('/richmenu/list'))?.richmenus;
  if(!Array.isArray(records)||records.length>1000||records.some(r=>!menuId(r?.richMenuId)||typeof r.name!=='string')||new Set(records.map(r=>r.richMenuId)).size!==records.length)fail();
  reportStage('snapshot_aliases');const links=(await api('/richmenu/alias/list'))?.aliases;
  if(!Array.isArray(links)||links.length>1000||links.some(r=>typeof r?.richMenuAliasId!=='string'||!menuId(r.richMenuId))||new Set(links.map(r=>r.richMenuAliasId)).size!==links.length)fail();
  reportStage('snapshot_default');const observed=await api('/user/all/richmenu',{missing:true});
  const typedDefault=inspectOnly||allowDefaultUnobservable;
  const defaultMenu=typedDefault?observed.value:observed,defaultState=typedDefault?observed.state:observed===null?'not_set':'api_set';
  if(defaultState==='api_set'&&!menuId(defaultMenu?.richMenuId)||defaultState!=='api_set'&&defaultMenu!==null)fail();
  return {bot:{userId:bot.userId,basicId:bot.basicId},webhook,records:sort(records,'richMenuId'),links:sort(links,'richMenuAliasId'),defaultMenu,defaultState};
 };
 reportStage('initial_snapshot');
 const prior=await snapshot(),current=prior.records.filter(r=>names.has(r.name)),currentAliases=prior.links.filter(r=>aliases.has(r.richMenuAliasId)),created=new Map();
 const entryEvidence=()=>rev4?{catalogDigest:sha(Buffer.from(JSON.stringify(entries.map(([k,definition])=>[definition,created.get(k),aliasFor(k),sha(images.get(groups.get(k)))])))),imageGroupDigests:Object.fromEntries([...images].map(([k,v])=>[k,sha(v)]))}:{};
 if(rev4){
  if(prior.webhook?.active!==true||prior.webhook.endpoint!==target.origin+'/d1-app/v1/line/webhook'||prior.defaultState!=='api_set')fail();
  // Existing production V12 and registration must be present and exact.
  // The sibling may be absent or complete, never partially provisioned.
  // Refuse unknown reserved names/aliases, foreign aliases into the target,
  // and a target/sibling default. No old unobservable-403 permission is used.
  const allNames=new Set(),allAliases=new Set();
  for(const v of [12,14,15]){
   const d=menus.productionMenuDefinitions(v),expected=[...(v===12?[['registration',d.registration]]:[]),...Object.entries(d.tabs)],pairs=expected.map(([k,definition])=>({definition,alias:k==='registration'?menus.registrationAlias:tabs.tabAlias(k,v)}));
   for(const x of pairs){if(allNames.has(x.definition.name)||allAliases.has(x.alias))fail();allNames.add(x.definition.name);allAliases.add(x.alias);}
   const ns=new Set(pairs.map(x=>x.definition.name)),as=new Set(pairs.map(x=>x.alias)),rs=prior.records.filter(x=>ns.has(x.name)),ls=prior.links.filter(x=>as.has(x.richMenuAliasId));
   if(v!==12&&!rs.length&&!ls.length)continue;
   if(rs.length!==pairs.length||ls.length!==pairs.length)fail();
   for(const x of pairs){
    const records=rs.filter(a=>a.name===x.definition.name);
    if(records.length!==1)fail();
    const {richMenuId,...definition}=records[0];
    if(!m.same(definition,x.definition)||!ls.some(a=>a.richMenuAliasId===x.alias&&a.richMenuId===richMenuId))fail();
    if(v!==12&&(prior.defaultMenu?.richMenuId===richMenuId||prior.links.some(a=>a.richMenuId===richMenuId&&a.richMenuAliasId!==x.alias)))fail();
   }
  }
  if(prior.records.some(x=>x.name.startsWith('ZS-D1-PRD-')&&!allNames.has(x.name))||prior.links.some(x=>x.richMenuAliasId.startsWith('zs-prd-')&&!allAliases.has(x.richMenuAliasId)))fail();
 }
 if(inspectOnly){
  reportStage('inspect_existing');
  const reservedRecords=prior.records.filter(r=>r.name.startsWith('ZS-D1-PRD-')),reservedAliases=prior.links.filter(r=>r.richMenuAliasId.startsWith('zs-prd-')),candidateIds=new Set(reservedRecords.map(r=>r.richMenuId));
  const foreignLinks=prior.links.filter(a=>candidateIds.has(a.richMenuId)&&!aliases.has(a.richMenuAliasId)).length;
  const defaultCandidate=prior.defaultState==='unobservable_403'?null:prior.defaultMenu!==null&&candidateIds.has(prior.defaultMenu.richMenuId);
  let state='partial_or_conflicting',verifiedImages=0;
  if(reservedRecords.length===0&&reservedAliases.length===0)state='absent';
  else if(current.length===25&&currentAliases.length===25&&reservedRecords.length===25&&reservedAliases.length===25&&!foreignLinks&&!defaultCandidate){
   const pairs=entries.map(([k,d])=>({k,d,r:current.filter(x=>x.name===d.name),alias:k==='registration'?menus.registrationAlias:tabs.tabAlias(k,12)}));
   if(pairs.every(({d,r,alias})=>r.length===1&&m.same(Object.fromEntries(Object.entries(r[0]).filter(([key])=>key!=='richMenuId')),d)&&currentAliases.some(a=>a.richMenuAliasId===alias&&a.richMenuId===r[0].richMenuId))){
    for(const {k,r} of pairs){const bytes=await api('/richmenu/'+r[0].richMenuId+'/content');if(sha(bytes)===sha(images.get(groups.get(k))))verifiedImages++;}
    if(verifiedImages===25)state=defaultCandidate===null?'complete_catalog_default_unverified':'complete_verified';
   }
  }
  if(!m.same(prior,await snapshot())||mutationCount!==0)fail();
  // Current snapshot only; no historical assertion about old users or webhook.
  return {inspectionState:state,candidateMenus:current.length,candidateAliases:currentAliases.length,reservedMenus:reservedRecords.length,reservedAliases:reservedAliases.length,foreignLinks,defaultCandidate,defaultState:prior.defaultState,verifiedImages,stableDuringInspection:true,calls,mutationCount:0,publicationAllowed:false,remoteAuthorized:false,retryAllowed:false};
 }
 // #18 proved an empty reserved namespace. Do not create or reuse if that
 // premise or the exact default observation has changed before the first POST.
 if(allowDefaultUnobservable&&(prior.defaultState!=='unobservable_403'||prior.records.some(r=>r.name.startsWith('ZS-D1-PRD-'))||prior.links.some(a=>a.richMenuAliasId.startsWith('zs-prd-'))))fail();
 if(current.length||currentAliases.length){
  reportStage('reconcile_existing');
  // A complete matching catalog is reusable. Partial/colliding state is
  // evidence for reconciliation, not permission to retry creation.
  if(current.length!==menuCount||currentAliases.length!==menuCount)fail();
  for(const [k,d] of entries){
   const r=current.filter(x=>x.name===d.name),alias=aliasFor(k);
   if(r.length!==1)fail();const {richMenuId,...body}=r[0];
   if(!m.same(body,d)||!currentAliases.some(a=>a.richMenuAliasId===alias&&a.richMenuId===richMenuId)||sha(await api('/richmenu/'+richMenuId+'/content'))!==sha(images.get(groups.get(k))))fail();
   created.set(k,richMenuId);
  }
  if(!m.same(prior,await snapshot()))fail();
  return {created:0,reused:menuCount,aliasesCreated:0,images:imageCount,linked:0,defaultChanged:false,webhookChanged:false,calls,mutationCount,publicationAllowed:false,remoteAuthorized:false,...entryEvidence()};
 }
 if(prior.records.length+menuCount>1000||prior.links.length+menuCount>1000)fail();
 reportStage('create_and_image');
 for(const [k,d] of entries){
  const id=(await api('/richmenu',{method:'POST',body:d}))?.richMenuId;
  if(!menuId(id)||prior.records.some(r=>r.richMenuId===id)||[...created.values()].includes(id))fail();
  created.set(k,id);const bytes=images.get(groups.get(k));
  await api('/richmenu/'+id+'/content',{method:'POST',bytes});
  if(sha(await api('/richmenu/'+id+'/content'))!==sha(bytes))fail();
 }
 reportStage('verify_created');
 const newRecords=entries.map(([k,d])=>({...d,richMenuId:created.get(k)}));
 if(!m.same({...prior,records:sort([...prior.records,...newRecords],'richMenuId')},await snapshot()))fail();
 const newAliases=entries.map(([k])=>({richMenuAliasId:aliasFor(k),richMenuId:created.get(k)}));
 reportStage('create_aliases');
 for(const body of newAliases)await api('/richmenu/alias',{method:'POST',body});
 reportStage('verify_final');
 const final=await snapshot();
 if(!m.same({...prior,records:sort([...prior.records,...newRecords],'richMenuId'),links:sort([...prior.links,...newAliases],'richMenuAliasId')},final))fail();
 return {created:menuCount,reused:0,aliasesCreated:menuCount,images:imageCount,linked:0,defaultChanged:false,webhookChanged:false,calls,mutationCount,publicationAllowed:false,remoteAuthorized:false,...entryEvidence(),...(allowDefaultUnobservable?{defaultState:final.defaultState,defaultIdentityVerified:false,defaultWriteAttempts:0}: {})};
}
module.exports={prepareFullMenu,prepareProductionMenuCandidate,prepareProductionLineMenuCandidate,prepareProductionEntryLineMenuCandidate,prepareOfflineEntryMenuRegistration,productionLineMenuTarget};
