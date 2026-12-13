// Actual stage-only catalog discovery and sync code, synthetic LINE transport.
import assert from 'node:assert/strict';
import {syncMenu,menuDefinitions,STAGE_LIFF,tabbedDefinitions,tabAlias} from '../d1-staging/app-native/rich-menu.mjs';
const full=STAGE_LIFF,tall=full.split('-')[0]+'-TallTest',sub='U'+'a'.repeat(32),records=[],aliases=[],images=new Map(),ids={},png=new Uint8Array(128);
// The runtime checks the signature and geometry. No actual image/provider call.
png.set([137,80,78,71,13,10,26,10]);const dv=new DataView(png.buffer);dv.setUint32(16,1200);dv.setUint32(20,810);
let serial=0;function add(def){const id='richmenu-'+(++serial).toString(16).padStart(32,'0');records.push({...def,richMenuId:id});images.set(id,png);return id}
for(const d of Object.values(menuDefinitions()))add(d);
function addVersion(v){ids[v]={};for(const [k,d] of Object.entries(tabbedDefinitions(full,tall,v))){const id=add(d);ids[v][k]=id;aliases.push({richMenuAliasId:tabAlias(k,v),richMenuId:id})}}
for(const v of [10,11,12])addVersion(v);
let linked=ids[12]['admin-n-admin'],writes=0,role='admin';
const resp=(value,status=200)=>({ok:status>=200&&status<300,status,redirected:false,json:async()=>value,arrayBuffer:async()=>value.buffer});
const fake=async(url,opt)=>{const path=url.split('/v2/bot')[1];if(path==='/richmenu/list')return resp({richmenus:records});if(path==='/richmenu/alias/list')return resp({aliases});if(path.endsWith('/content')){const b=images.get(path.split('/')[2]);return b?resp(b):resp({},404)}if(path==='/user/'+sub+'/richmenu')return linked?resp({richMenuId:linked}):resp({},404);if(path.startsWith('/user/'+sub+'/richmenu/')&&opt.method==='POST'){linked=path.split('/').at(-1);writes++;return resp({})}throw Error(path)};
const db={prepare(){return {bind(){return {first:async()=>({role})}}}}};let opened=true;const options={entryMenuState:async()=>opened,preserveTab:true,requireEntryReady:true,linkedOnly:true};const run=(o=options)=>syncMenu('fictional',db,sub,fake,null,false,tall,o);
assert.equal(await run(),'linked');assert.equal(linked,ids[11]['admin-n-admin']);
addVersion(13);assert.equal(await run(),'linked');assert.equal(linked,ids[13]['admin-n-admin']);assert.equal(await run(),'unchanged');
opened=false;assert.equal(await run(),'linked');assert.equal(linked,ids[12]['admin-n-admin']);
opened=true;const missing=aliases.pop();let before=writes;await assert.rejects(run(),/RICH_MENU_NO_GO/);assert.equal(writes,before);aliases.push(missing);
const target=ids[13]['admin-n-admin'],img=images.get(target);images.delete(target);await assert.rejects(run(),/RICH_MENU_NO_GO/);assert.equal(writes,before);images.set(target,img);
let count=0;assert.equal(await run({...options,entryMenuState:async()=>++count===1}),'changed_during_sync');assert.equal(writes,before);
assert.equal(await run(),'linked');assert.equal(linked,target);
console.log('PASS V13 synthetic sync: legacy, V13 selection, normal menu restore, role/tab preservation, no partial/invalid image/race write, idempotence, recovery');

 // A new catalog is never selected when its paired open/closed catalog is absent.
 const strictRev4={...options,requireRev4Ready:true};before=writes;await assert.rejects(run(strictRev4),/RICH_MENU_NO_GO/);assert.equal(writes,before);
 addVersion(14);assert.equal(await run(),'unchanged');assert.equal(linked,target);await assert.rejects(run(strictRev4),/RICH_MENU_NO_GO/);assert.equal(writes,before);
 addVersion(15);assert.equal(await run(strictRev4),'linked');assert.equal(linked,ids[15]['admin-n-admin']);
 assert.equal(await run(),'unchanged');opened=false;assert.equal(await run(),'linked');assert.equal(linked,ids[14]['admin-n-admin']);
 role='member';assert.equal(await run(),'linked');assert.equal(linked,ids[14]['member-n-member-0']);
 role='admin';opened=true;assert.equal(await run(),'linked');assert.equal(linked,ids[15]['admin-n-member-0']);
 const oldLinked=linked;let linkReads=0;opened=false;before=writes;const raceFetch=async(url,o)=>{if(url.endsWith('/user/'+sub+'/richmenu')&&o.method==='GET'&&++linkReads===2)linked=ids[12]['admin-n-member-0'];return fake(url,o);};assert.equal(await syncMenu('fictional',db,sub,raceFetch,null,false,tall,strictRev4),'changed_during_sync');assert.equal(writes,before);linked=oldLinked;opened=true;
 const missingRev4=aliases.pop();before=writes;await assert.rejects(run(),/RICH_MENU_NO_GO/);assert.equal(writes,before);aliases.push(missingRev4);
 const rev4Target=ids[15]['admin-n-member-0'],rev4Img=images.get(rev4Target);images.delete(rev4Target);await assert.rejects(run(),/RICH_MENU_NO_GO/);assert.equal(writes,before);images.set(rev4Target,rev4Img);
 // A null recruitment state does not activate the new candidates.
 assert.equal(await run({...options,entryMenuState:null,requireEntryReady:false}),'linked');assert.equal(linked,ids[12]['admin-n-member-0']);
 console.log('PASS REV4 synthetic sync: paired catalogs, closed/open, role/tab, partial aliases/image refusal, old-gate fallback');
