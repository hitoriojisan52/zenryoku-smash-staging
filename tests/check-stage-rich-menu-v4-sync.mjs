import assert from 'node:assert/strict';
import {STAGE_LIFF,menuDefinitions,registrationSkyDefinition,registrationSkyAlias,tabbedDefinitions,tabAlias} from '../d1-staging/app-native/rich-menu.mjs';
import {v4Catalog} from '../d1-staging/app-native/rich-menu-v4.mjs';
import {stageV4Enabled,stageV4CatalogActive,stageV4Postback,syncStageV4Menu} from '../d1-staging/app-native/stage-rich-menu-v4-sync.mjs';
const tall='2012771887-Abcdefghi',token='test',user='U'+'a'.repeat(32),roles=['member','manager','admin'];
const env={LINE_LOGIN_CHANNEL_ID:'2012771887',APP_NATIVE_BFF_ORIGIN:'https://zenryoku-smash-app-native-business-stage.fixture.workers.dev',APP_NATIVE_LIFF_ID:STAGE_LIFF,APP_NATIVE_MESSAGING_CHANNEL_ID:'2012782629',APP_NATIVE_MESSAGING_BOT_ID:'U'+'b'.repeat(32),APP_NATIVE_MESSAGING_SECRET:'b'.repeat(32),APP_NATIVE_LINE_CHANNEL_SECRET:'a'.repeat(32),ZS_APP_STAGE_MESSAGING_ENABLED:'true',ZS_APP_STAGE_AUTH_ONLY:'true',ZS_APP_STAGE_SETUP_ONLY:'true',APP_NATIVE_BUSINESS_ENABLED:'false',APP_NATIVE_BFF_ENABLED:'true',ZS_APP_STAGE_CRON_ENABLED:'true',ZS_APP_STAGE_MEMBER_ENABLED:'true',APP_NATIVE_LIFF_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'true',APP_NATIVE_MY_SMASH_MEMBER_PUBLIC_ENABLED:'true',APP_NATIVE_MY_SMASH_ENABLED:'true',APP_NATIVE_MY_SMASH_STORE_ENABLED:'true',APP_NATIVE_MY_SMASH_IMAGE_ENABLED:'true',APP_NATIVE_MY_SMASH_MANAGED_ENABLED:'true',APP_NATIVE_MY_SMASH_MUTATIONS_ENABLED:'true',APP_NATIVE_MY_SMASH_VALIDATION_ONLY:'true'};
assert(stageV4Enabled(env));assert(stageV4CatalogActive(env));assert(!stageV4Enabled({...env,ZS_APP_PRODUCTION_RELEASE_ENABLED:'true'}));assert(!stageV4Enabled({...env,APP_NATIVE_MESSAGING_CHANNEL_ID:'2012596717'}));assert(!stageV4Enabled({...env,APP_NATIVE_BFF_ORIGIN:'https://zenryoku-smash-app-prd.zensuma.workers.dev'}));assert(!stageV4Enabled({...env,ZS_APP_STAGE_CRON_ENABLED:'false'}));assert(!stageV4Enabled({...env,APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'false'}));assert(stageV4Enabled({...env,APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'false'},true));assert(!stageV4CatalogActive({...env,APP_NATIVE_MY_SMASH_MEMBER_PUBLIC_ENABLED:'false'}));for(const data of ['zs-v16:admin-h-admin','zs-v17:idle','zs-v16:member-h-member-4'])assert(stageV4Postback(data));for(const data of ['zs-prd-v16:idle','zs-v15:idle','zs-v16:unknown'])assert(!stageV4Postback(data));
const menus=[],aliases=[],images=new Map(),ids={};let n=0;const png=new Uint8Array(128);png.set([137,80,78,71,13,10,26,10]);const p=new DataView(png.buffer);p.setUint32(16,1200);p.setUint32(20,810);
const add=(d,alias)=>{const id='richmenu-'+(++n).toString(16).padStart(32,'0');menus.push({...d,richMenuId:id});images.set(id,png);if(alias)aliases.push({richMenuAliasId:alias,richMenuId:id});return id;};
for(const d of Object.values(menuDefinitions()))add(d);const registration=add(registrationSkyDefinition(),registrationSkyAlias);
for(const v of [10,11,12,14,15]){ids[v]={};for(const [k,d] of Object.entries(tabbedDefinitions(STAGE_LIFF,tall,v)))ids[v][k]=add(d,tabAlias(k,v));}
for(const tournament of [false,true]){const c=v4Catalog({environment:'stage',full:STAGE_LIFF,tournament,profilePublic:true,gachaPublic:true});ids[c.version]={};for(const [k,d] of Object.entries(c.definitions))ids[c.version][k]=add(d,c.aliases[k]);}
let role='admin',hidden=true,opened=false,linked=ids[14]['admin-h-admin'],writes=0,failAck=false,linkReads=0;
const db={prepare(sql){return{bind(){return {first:async()=>sql.includes('AS role')?{role}:sql.includes(' AS authorized')?{authorized:+hidden}:{member_id:'fake'}}}}}};
const fake=async(url,o)=>{const path=url.split('/v2/bot')[1];if(path==='/richmenu/list')return Response.json({richmenus:menus});if(path==='/richmenu/alias/list')return Response.json({aliases});if(path.endsWith('/content')){const b=images.get(path.split('/')[2]);return b?new Response(b):new Response('',{status:404});}if(path==='/user/'+user+'/richmenu'){linkReads++;return linked?Response.json({richMenuId:linked}):new Response('',{status:404});}if(path.startsWith('/user/'+user+'/richmenu/')&&o.method==='POST'){writes++;linked=path.split('/').at(-1);if(failAck)throw Error('unknown');return Response.json({});}throw Error('unexpected');};
const opts={v4Active:true,smashEnabled:true,smashMemberPublic:true,preserveTab:true,entryMenuState:async()=>opened,linkedOnly:true};const run=(o=opts,f=fake)=>syncStageV4Menu(token,db,user,f,false,tall,o);
assert.equal(await run(),'linked');assert.equal(linked,ids[16]['admin-h-admin']);assert.equal(await run(),'unchanged');opened=true;assert.equal(await run(),'linked');assert.equal(linked,ids[17]['admin-h-admin']);role='manager';assert.equal(await run(),'linked');assert.equal(linked,ids[17]['manager-h-member-0']);role='member';assert.equal(await run(),'linked');assert.equal(linked,ids[17]['member-h-member-0']);role='registration';assert.equal(await run(),'linked');assert.equal(linked,registration);role='admin';hidden=false;opened=false;assert.equal(await run(),'linked');assert.equal(linked,ids[16]['admin-n-member-0']);
// A disabled public feature returns a recognized V4-linked user to verified V14.
assert.equal(await run({...opts,smashMemberPublic:false}),'linked');assert.equal(linked,ids[14]['admin-n-member-0']);
assert.equal(await run(),'linked');assert.equal(await run({...opts,v4Active:false}),'linked');assert.equal(linked,ids[14]['admin-n-member-0']);
linked=null;let before=writes;assert.equal(await run(),'unlinked');assert.equal(writes,before);assert.equal(await run({...opts,linkedOnly:false}),'linked');assert.equal(linked,ids[16]['admin-n-member-0']);
linked='richmenu-'+'f'.repeat(32);before=writes;assert.equal(await run(),'preserved_unknown');assert.equal(writes,before);linked=ids[14]['admin-n-admin'];
const missing=aliases.pop();await assert.rejects(run());assert.equal(writes,before);aliases.push(missing);const target=ids[16]['admin-n-admin'],img=images.get(target);images.delete(target);await assert.rejects(run());assert.equal(writes,before);images.set(target,img);
let times=0;assert.equal(await run({...opts,entryMenuState:async()=>++times!==1}),'changed_during_sync');assert.equal(writes,before);
linkReads=0;const race=async(u,o)=>{if(u.endsWith('/user/'+user+'/richmenu')&&linkReads===1)linked=ids[14]['admin-n-member-0'];return fake(u,o);};assert.equal(await run(opts,race),'changed_during_sync');assert.equal(writes,before);
linked=ids[14]['admin-n-admin'];failAck=true;await assert.rejects(run());assert.equal(writes,before+1);failAck=false;assert.equal(await run(),'unchanged');assert.equal(writes,before+1);
// A completely empty V4 inventory preserves the former V14/V15 logic, and
// absent catalogs use only the already retrieved immutable list/aliases.
const v4menus=menus.splice(menus.findIndex(x=>/^ZS-D1-STAGE-v(?:16|17)-/.test(x.name))),v4aliases=aliases.splice(aliases.findIndex(x=>/^zs-v(?:16|17)-/.test(x.richMenuAliasId)));
linked=ids[12]['admin-n-admin'];before=writes;let listReads=0,aliasReads=0;
const counted=async(u,o)=>{if(u.endsWith('/richmenu/list'))listReads++;if(u.endsWith('/richmenu/alias/list'))aliasReads++;return fake(u,o);};
assert.equal(await run(opts,counted),'linked');assert.equal(linked,ids[14]['admin-n-admin']);assert.equal(writes,before+1);assert.equal(listReads,1);assert.equal(aliasReads,1);
menus.push(v4menus[0]);before=writes;await assert.rejects(run());assert.equal(writes,before);
menus.pop();aliases.push(v4aliases[0]);await assert.rejects(run());assert.equal(writes,before);aliases.pop();menus.push(...v4menus);aliases.push(...v4aliases);
console.log('PASS stage-only V4 sync: identity, paired definitions, all roles, tournament states, feature fallback, existing/unknown/null, stale role/link, image/alias refusal, one POST and readback');
// #1249: partial recognized new entries do not interrupt old V4; activation
// is separately guarded and only a complete exact pair can receive a link.
const {a48Catalog}=await import('../d1-staging/app-native/rich-menu-a48.mjs');
const {stageA48CatalogActive,stageA48BridgeReady,stageCatalogEpoch}=await import('../d1-staging/app-native/stage-rich-menu-v4-sync.mjs');
assert.equal(stageA48CatalogActive(env),true);assert.equal(stageA48BridgeReady(env),false);assert.equal(stageA48CatalogActive({...env,ZS_APP_STAGE_CRON_ENABLED:"false"}),false);assert.equal(stageA48CatalogActive({...env,APP_NATIVE_BFF_ORIGIN:"https://zenryoku-smash-app-prd.zensuma.workers.dev"}),false);assert.equal(stageA48CatalogActive({...env,ZS_APP_PRODUCTION_RELEASE_ENABLED:"true"}),false);assert.equal(stageA48CatalogActive({...env,APP_NATIVE_MY_SMASH_MEMBER_PUBLIC_ENABLED:"false"}),false);assert.equal(stageCatalogEpoch(env),2);
const cand={...opts,a48Active:stageA48CatalogActive(env)};const partial=a48Catalog({environment:'stage',full:STAGE_LIFF,tournament:false,profilePublic:true,gachaPublic:true});
const [key,def]=Object.entries(partial.definitions)[0];const id=add(def);
linked=ids[16]['admin-n-admin'];before=writes;assert.equal(await run(),'unchanged');assert.equal(writes,before);await assert.rejects(run(cand));assert.equal(writes,before);
menus.pop();images.delete(id);
for(const tournament of [false,true]){const c=a48Catalog({environment:'stage',full:STAGE_LIFF,tournament,profilePublic:true,gachaPublic:true});ids[c.version]={};for(const [k,d] of Object.entries(c.definitions))ids[c.version][k]=add(d,c.aliases[k]);}
assert.equal(await run(cand),'linked');assert.equal(linked,ids[18]['admin-n-admin']);assert.equal(await run(cand),'unchanged');
opened=true;assert.equal(await run(cand),'linked');assert.equal(linked,ids[19]['admin-n-admin']);
role='member';hidden=true;assert.equal(await run(cand),'linked');assert.equal(linked,ids[19]['member-h-member-0']);
linked=ids[17]['member-h-member-4'];assert.equal(await run(cand),'linked');assert.equal(linked,ids[19]['member-h-member-0']);
assert.equal(await run(opts),'linked');assert.equal(linked,ids[17]['member-h-member-0']);
linked=null;before=writes;assert.equal(await run(cand),'unlinked');assert.equal(writes,before);
linked='richmenu-'+'f'.repeat(32);assert.equal(await run(cand),'preserved_unknown');assert.equal(writes,before);
linked=ids[17]['member-h-member-0'];const missingA48=aliases.pop();await assert.rejects(run(cand));assert.equal(writes,before);aliases.push(missingA48);
assert(stageV4Postback('zs-v19:admin-h-member-0'));assert(!stageV4Postback('zs-v19:admin-h-member-4'));
console.log('PASS A48 inactive compatibility, exact paired activation, V4 rollback, no old hidden-step reachability and safe unknown/unlinked');
