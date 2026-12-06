'use strict';
// Production-only offline generation. Stage modules, resources and old links are untouched.
function prepareFullMenu(target,tabsSource,messagingSource){
 const fail=()=>{throw Error('PRODUCTION_PREPARATION_NO_GO_MENU_SOURCE_DRIFT')};
 const replace=(s,a,b,n=1)=>{if(typeof s!=='string'||s.split(a).length!==n+1)fail();return s.split(a).join(b)};
 const literal=JSON.stringify,full=target.fullLiffId;
 let tabs=replace(tabsSource,"if(![7,8,9,10,11,12].includes(version))throw Error('RICH_MENU_NO_GO');","if(version!==10||tall!==null||full!=="+literal(full)+")throw Error('RICH_MENU_NO_GO');");
 const oldGuard=tabs.split('\n').find(l=>l.includes("full===tall||full.split"));
 if(!oldGuard||!oldGuard.includes("RICH_MENU_NO_GO"))fail();
 tabs=replace(tabs,oldGuard," // Exact Full-only target checked above; historical Tall generation is unavailable.");
 tabs=replace(tabs,"tile(0,480,800,330,'参加者一覧',{type:'uri',uri:'https://liff.line.me/'+tall})","u(0,480,800,330,'参加者一覧','participants')");
 // The current V10 layout is shared; use a separate namespace on the reused bot.
 tabs=replace(tabs,"'zs-v'","'zs-prd-v'",4);
 tabs=replace(tabs,"'ZS-D1-STAGE-v'","'ZS-D1-PRD-v'");
 tabs=replace(tabs,"version=7","version=10",4);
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
 " return {registration,tabs:tabbedDefinitions(TARGET.full,null,10)};",
 "}",
 "export async function discoverProductionCatalog(token,fetcher=fetch){",
 " const defs=productionMenuDefinitions(),expected=new Map([['registration',defs.registration],...Object.entries(defs.tabs)].map(([key,d])=>[d.name,{key,d}]));",
 " const v=await menuApi(token,'/richmenu/list',{fetcher});",
 " if(!Array.isArray(v?.richmenus)||v.richmenus.length>1000)fail();",
 " const found={},ids=new Set();",
 " for(const record of v.richmenus){const e=expected.get(record?.name);if(!e)continue;const {richMenuId,...body}=record;if(Object.hasOwn(found,e.key)||!idOk(richMenuId)||ids.has(richMenuId)||!same(body,e.d))fail();found[e.key]=richMenuId;ids.add(richMenuId);}",
 " if(Object.keys(found).length!==expected.size||!found.registration)fail();",
 " const {registration,...tabs}=found,aliases=(await menuApi(token,'/richmenu/alias/list',{fetcher}))?.aliases;",
 " if(!tabbedAliasMatches(tabs,aliases,10)||!aliases.some(a=>a.richMenuAliasId===registrationAlias&&a.richMenuId===registration))fail();",
 " return {registration,tabs,ids:[...ids]};",
 "}",
 "async function imageReady(token,id,fetcher){const b=await menuApi(token,'/richmenu/'+id+'/content',{fetcher,missing:true});if(!b||b.length<100||[137,80,78,71,13,10,26,10].some((v,i)=>b[i]!==v))fail();const d=new DataView(b.buffer,b.byteOffset,b.byteLength);if(d.getUint32(16)!==1200||d.getUint32(20)!==810)fail();}",
 "// Only current approved production V10. Never link old/unknown menus or fall back to historical Tall/V7.",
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
 messaging=replace(messaging," const shared=env?.APP_NATIVE_SHARED_ROLE_ENABLED==='true';"," if(env?.APP_NATIVE_SHARED_ROLE_ENABLED==='true')return response(503);\n const shared=env?.APP_NATIVE_SHARED_ROLE_ENABLED==='true';");
 messaging=replace(messaging,"(participantTallId(env)||'"+full+"?entry=participants')","'"+full+"?entry=participants'");
 messaging=replace(messaging,"^zs-v(?:[789]|10|11|12):","^zs-prd-v10:");
 if(messaging.includes('2012771887-50YzlwL5')||tabs.includes("'https://liff.line.me/'+tall"))fail();
 return Object.freeze({tabs,menus,messaging});
}
module.exports={prepareFullMenu};
