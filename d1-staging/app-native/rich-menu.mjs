import {effectiveDutySql} from './effective-role.mjs';
import {mayDiscoverMySmash} from './my-smash-read.mjs';
import {tabbedDefinitions,tabbedTiles,tabbedAliasMatches,tabKey,tabbedAllowed} from './rich-menu-tabs.mjs';
export {tabbedDefinitions,tabbedTiles,tabbedAliasMatches,tabKey,tabAlias,tabbedImageKey} from './rich-menu-tabs.mjs';
/** Dedicated D1 validation bot, per-user navigation only. No business writes.
 * The fixed menu definitions are shared by provisioning and runtime. */
export const STAGE_CHANNEL='2012782629',STAGE_LIFF='2012771887-50YzlwL5';
const subject=x=>typeof x==='string'&&/^U[0-9a-f]{32}$/i.test(x);
const menuId=x=>typeof x==='string'&&/^richmenu-[0-9a-f]{32}$/i.test(x);
const fail=()=>{throw Error('RICH_MENU_NO_GO');};
const size={width:1200,height:810};
const uri=entry=>({type:'uri',uri:'https://liff.line.me/'+STAGE_LIFF+'?entry='+entry});
const message=text=>({type:'message',text});
const entry=(x,y,width,height,label,action)=>({bounds:{x,y,width,height},label,action});
const common=(h)=>[
 entry(0,0,600,h,'参加連絡',uri('attendance')),
 entry(600,0,600,h,'日程確認',message('日程確認')),
 entry(0,h,600,h,'参加者一覧',message('参加者一覧')),
 entry(600,h,600,h,'対戦表',uri('match'))];
export const legacyTiles={
 registration:[entry(0,0,1200,810,'新規登録',uri('registration'))],
 member:common(405),
 manager:[...common(270),entry(0,540,1200,270,'運用管理ツール',uri('management'))]
};
const revised=h=>[
 entry(0,0,800,h,'参加連絡',uri('attendance')),
 entry(800,0,400,h,'ビジター申請',uri('visitor')),
 entry(0,h,400,h,'参加者一覧',message('参加者一覧')),
 entry(400,h,400,h,'日程確認',message('日程確認')),
 entry(800,h,400,h,'対戦表',uri('match'))];
export const menuTiles={
 registration:legacyTiles.registration,
 member:revised(405),
 manager:[...revised(270),entry(0,540,1200,270,'運用管理ツール',uri('management'))]
};
export const menuDefinitions=(legacy=false)=>Object.fromEntries(Object.entries(legacy?legacyTiles:menuTiles).map(([role,tiles])=>[role,{
 size:{...size},selected:true,name:'ZS-D1-STAGE-'+(legacy||role==='registration'?'v1':'v2')+'-'+role,chatBarText:'メニュー',
 areas:tiles.map(({bounds,action})=>({bounds:{...bounds},action:{...action}}))
}]));
// Separate image revision for the unchanged full-area registration entry.
export const registrationSkyAlias='zs-sky-registration';
export const registrationSkyDefinition=()=>({...menuDefinitions(true).registration,name:'ZS-D1-STAGE-sky-registration'});
// V3 adds one administrator-only menu; v1/v2 definitions stay byte-for-byte unchanged.
export const adminTiles=[
 entry(0,0,800,202,'参加連絡',uri('attendance')),
 entry(800,0,400,202,'ビジター申請',uri('visitor')),
 entry(0,202,400,203,'参加者一覧',message('参加者一覧')),
 entry(400,202,400,203,'日程確認',message('日程確認')),
 entry(800,202,400,203,'対戦表',uri('match')),
 entry(0,405,1200,202,'運用管理ツール',uri('management')),
 entry(0,607,800,203,'練習日程マスタ',uri('scheduleMaster')),
 entry(800,607,400,203,'ビジター管理',uri('visitorAdmin'))
];
export const adminDefinition=()=>({size:{...size},selected:true,name:'ZS-D1-STAGE-v3-admin',chatBarText:'メニュー',areas:adminTiles.map(({bounds,action})=>({bounds:{...bounds},action:{...action}}))});
// V4 changes only participant-list navigation; preserve older definitions for safe discovery.
export const directDefinitions=()=>Object.fromEntries(Object.entries({member:menuDefinitions().member,manager:menuDefinitions().manager,admin:adminDefinition()}).map(([role,d])=>[role,{...d,name:'ZS-D1-STAGE-v4-'+role,areas:d.areas.map(a=>({...a,action:a.action.type==='message'&&a.action.text==='参加者一覧'?uri('participants'):a.action}))}]));
export const tallIdOk=(id,full=STAGE_LIFF)=>typeof id==='string'&&typeof full==='string'&&/^\d{5,20}-[A-Za-z0-9]{6,40}$/.test(id)&&/^\d{5,20}-[A-Za-z0-9]{6,40}$/.test(full)&&id.split('-')[0]===full.split('-')[0]&&id!==full;
export const participantTallId=env=>env?.APP_NATIVE_LIFF_ENABLED==='true'&&tallIdOk(env.APP_NATIVE_PARTICIPANT_TALL_LIFF_ID,env.APP_NATIVE_LIFF_ID)&&env.LINE_LOGIN_CHANNEL_ID===env.APP_NATIVE_LIFF_ID.split('-')[0]?env.APP_NATIVE_PARTICIPANT_TALL_LIFF_ID:null;
export const tallDefinitions=id=>{
 if(!tallIdOk(id))fail();
 return Object.fromEntries(Object.entries(directDefinitions()).map(([role,d])=>[role,{...d,name:'ZS-D1-STAGE-v5-'+role,areas:d.areas.map(a=>({...a,action:a.action.uri===uri('participants').uri?{type:'uri',uri:'https://liff.line.me/'+id}:a.action}))}]));
};
// V6 preserves all other tiles and Tall roster navigation. Only management
// roles receive the direct management tile; the view-only match tile remains.
export function expandedTiles(tallId){
 if(!tallIdOk(tallId))fail();
 const base={member:menuTiles.member,manager:menuTiles.manager,admin:adminTiles};
 return Object.fromEntries(Object.entries(base).map(([role,tiles])=>[role,tiles.flatMap(t=>{
  if(t.label==='日程確認')return [];
  if(t.label==='参加者一覧')return [{...t,bounds:{...t.bounds,width:800},action:{type:'uri',uri:'https://liff.line.me/'+tallId}}];
  if(t.label==='運用管理ツール')return [{...t,bounds:{...t.bounds,width:800}},entry(800,t.bounds.y,400,t.bounds.height,'対戦表操作',uri('matchManage'))];
  return [t];
 })]));
}
export const expandedDefinitions=tallId=>Object.fromEntries(Object.entries(expandedTiles(tallId)).map(([role,tiles])=>[role,{size:{...size},selected:true,name:'ZS-D1-STAGE-v6-'+role,chatBarText:'メニュー',areas:tiles.map(({bounds,action})=>({bounds:{...bounds},action:{...action}}))}]));
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
export const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
export function menuReady(env){
 return env?.ZS_APP_STAGE_MESSAGING_ENABLED==='true'&&env.APP_NATIVE_MESSAGING_CHANNEL_ID===STAGE_CHANNEL&&env.APP_NATIVE_LIFF_ID===STAGE_LIFF&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'&&subject(env.APP_NATIVE_MESSAGING_BOT_ID)&&/^[a-f0-9]{32}$/i.test(env.APP_NATIVE_MESSAGING_SECRET||'')&&env.APP_NATIVE_MESSAGING_SECRET!==env.APP_NATIVE_LINE_CHANNEL_SECRET&&env.LINE_LOGIN_CHANNEL_ID===STAGE_LIFF.split('-')[0];
}
export async function menuApi(token,path,{method='GET',body,bytes,fetcher=fetch,missing=false}={}){
 const image=path.endsWith('/content');
 const url=(image?'https://api-data.line.me':'https://api.line.me')+'/v2/bot'+path;
 let res;try{res=await fetcher(url,{method,redirect:'manual',headers:{authorization:'Bearer '+token,...(bytes?{'content-type':'image/png'}:body?{'content-type':'application/json'}:{})},...(bytes?{body:bytes}:body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(8000)});}catch{fail();}
 if(res.redirected)fail();
 if(missing&&method==='GET'&&res.status===404)return null;
 if(!res.ok)fail();
 if(image&&method==='GET'){const b=new Uint8Array(await res.arrayBuffer());if(b.length>1000000)fail();return b;}
 if(method!=='GET'&&!(method==='POST'&&path==='/richmenu'))return true;
 try{return await res.json();}catch{fail();}
}
// Both versions are recognized during migration. Only complete new
// definitions are eligible for assignment; unknown names are never linked.
export async function discoverCatalog(token,fetcher=fetch,{exclusive=false,tallId=null}={}){
 const v=await menuApi(token,'/richmenu/list',{fetcher});
 if(!Array.isArray(v?.richmenus)||v.richmenus.length>1000)fail();
 const defs=menuDefinitions(),oldDefs=menuDefinitions(true);
 const tall=tallId?tallDefinitions(tallId):{},expanded=tallId?expandedDefinitions(tallId):{};
 const tabbed=tallId?tabbedDefinitions(STAGE_LIFF,tallId):{},tabbedV8=tallId?tabbedDefinitions(STAGE_LIFF,tallId,8):{},tabbedV9=tallId?tabbedDefinitions(STAGE_LIFF,tallId,9):{};
 const tabbedV10=tallId?tabbedDefinitions(STAGE_LIFF,tallId,10):{},tabbedV11=tallId?tabbedDefinitions(STAGE_LIFF,tallId,11):{};
 const tabbedV12=tallId?tabbedDefinitions(STAGE_LIFF,tallId,12):{},tabbedV13=tallId?tabbedDefinitions(STAGE_LIFF,tallId,13):{};
 const tabbedV14=tallId?tabbedDefinitions(STAGE_LIFF,tallId,14):{},tabbedV15=tallId?tabbedDefinitions(STAGE_LIFF,tallId,15):{};
 const expected=new Map([['registration',registrationSkyDefinition()],...Object.entries(tabbedV15),...Object.entries(tabbedV14),...Object.entries(tabbedV13),...Object.entries(tabbedV12),...Object.entries(tabbedV11),...Object.entries(tabbedV10),...Object.entries(tabbedV9),...Object.entries(tabbedV8),...Object.entries(tabbed),...Object.entries(oldDefs),...Object.entries(defs),['admin',adminDefinition()],...Object.entries(directDefinitions()),...Object.entries(tall),...Object.entries(expanded)].map(([role,d])=>[d.name,{role,d}]));
 const byName={};
 for(const m of v.richmenus){
  const e=expected.get(m?.name);
  if(!e){if(exclusive)fail();continue;}
  if(Object.hasOwn(byName,m.name)||!menuId(m.richMenuId))fail();
  const {richMenuId,...rest}=m;if(!same(rest,e.d)||Object.values(byName).includes(richMenuId))fail();
  byName[m.name]=richMenuId;
 }
 const collect=d=>Object.fromEntries(Object.entries(d).filter(([,v])=>Object.hasOwn(byName,v.name)).map(([k,v])=>[k,byName[v.name]]));
 return {legacy:collect(oldDefs),current:collect(defs),admin:byName[adminDefinition().name]||null,direct:collect(directDefinitions()),tall:collect(tall),expanded:collect(expanded),tabbed:collect(tabbed),tabbedV8:collect(tabbedV8),tabbedV9:collect(tabbedV9),tabbedV10:collect(tabbedV10),tabbedV11:collect(tabbedV11),tabbedV12:collect(tabbedV12),tabbedV13:collect(tabbedV13),tabbedV14:collect(tabbedV14),tabbedV15:collect(tabbedV15),registrationSky:byName[registrationSkyDefinition().name]||null,ids:Object.values(byName)};
}
export async function discoverMenus(token,fetcher=fetch,{exclusive=false,allowPartial=false}={}){
 const c=await discoverCatalog(token,fetcher,{exclusive});
 if(Object.keys(c.current).length===3)return c.current;
 if(Object.keys(c.legacy).length===3)return c.legacy;
 if(allowPartial&&c.ids.length===0)return {};
 fail();
}
export async function desiredMenu(db,sub,pinAuthorityEnabled=false){
 if(!subject(sub))fail();
 const row=await db.prepare("SELECT CASE WHEN m.active<>1 THEN 'registration' WHEN m.is_admin=1 THEN 'admin' WHEN "+effectiveDutySql(pinAuthorityEnabled)+" THEN 'manager' ELSE 'member' END AS role FROM members m WHERE m.line_user_id=?").bind(sub).first();
 const role=row?.role||'registration';
 if(role!=='admin'&&!Object.hasOwn(menuTiles,role))fail();
 return role;
}
export async function linkedMenu(token,sub,fetcher=fetch){
 if(!subject(sub))fail();
 const v=await menuApi(token,'/user/'+sub+'/richmenu',{fetcher,missing:true});
 if(v===null)return null;
 if(!menuId(v.richMenuId))fail();
 return v.richMenuId;
}
// No delete, default, bulk, broadcast, or unrelated menu replacement.
// Read current role immediately before writing, then verify observed result.
// An ambiguous write is never retried in the same invocation.
export async function syncMenu(token,db,sub,fetcher=fetch,known=null,pinAuthorityEnabled=false,tallId=null,{smashEnabled=false,smashMemberPublic=false,preserveTab=false,entryMenuState=null,linkedOnly=false,requireEntryReady=false,requireRev4Ready=false}={}){
 const catalog=await discoverCatalog(token,fetcher,{tallId});
 const ids=Object.keys(catalog.current).length===3?catalog.current:catalog.legacy;
 if(Object.keys(ids).length!==3||Object.values(ids).some(x=>!menuId(x))||(known&&!same(known,ids)))fail();
 const current=await linkedMenu(token,sub,fetcher);
 if(current!==null&&!catalog.ids.includes(current)){if(linkedOnly)return 'preserved_unknown';fail();}
 if(linkedOnly&&current===null)return 'unlinked';
 const expectedCount=tallId?Object.keys(tabbedDefinitions(STAGE_LIFF,tallId)).length:0;
 const fullV7=expectedCount>0&&Object.keys(catalog.tabbed).length===expectedCount,fullV8=expectedCount>0&&Object.keys(catalog.tabbedV8).length===expectedCount,fullV9=expectedCount>0&&Object.keys(catalog.tabbedV9).length===expectedCount;
 const fullV10=expectedCount>0&&Object.keys(catalog.tabbedV10).length===expectedCount,fullV11=expectedCount>0&&Object.keys(catalog.tabbedV11).length===expectedCount;
 const fullV12=expectedCount>0&&Object.keys(catalog.tabbedV12).length===expectedCount,fullV13=expectedCount>0&&Object.keys(catalog.tabbedV13).length===expectedCount;
 const fullV14=expectedCount>0&&Object.keys(catalog.tabbedV14).length===expectedCount,fullV15=expectedCount>0&&Object.keys(catalog.tabbedV15).length===expectedCount;
 const aliases=fullV7||fullV8||fullV9||fullV10||fullV11||fullV12||fullV13||fullV14||fullV15||catalog.registrationSky?(await menuApi(token,'/richmenu/alias/list',{fetcher}))?.aliases:null;
 const entryMode=typeof entryMenuState==='function'?await entryMenuState():null;
 if(entryMode!==null&&typeof entryMode!=='boolean')fail();
 // Complete, verified catalogs allow the renamed closed menu without enabling
 // recruitment. The open menu still requires the independent entry switch.
 const catalogReady=fullV10&&fullV11&&tabbedAliasMatches(catalog.tabbedV10,aliases,10)&&tabbedAliasMatches(catalog.tabbedV11,aliases,11);
 // An absent V13 preserves the existing V11 migration path. Once V13 exists,
 // never activate an incomplete catalog; closed V12 remains recoverable.
 const bandReady=catalogReady&&fullV13&&tabbedAliasMatches(catalog.tabbedV13,aliases,13);
 if(entryMode===true&&Object.keys(catalog.tabbedV13).length&&!bandReady)fail();
 const entryReady=entryMode!==null&&catalogReady;
 if(requireEntryReady&&!entryReady)fail();
 // V12 only refreshes the closed catalog. Never enable tournament entry here.
 const attendanceReady=catalogReady&&fullV12&&tabbedAliasMatches(catalog.tabbedV12,aliases,12);
 // REV4 is eligible only after both complete, separately approved catalogs exist
 // and the existing entry feature supplies the explicit recruitment state.
 const rev4Ready=entryReady&&fullV14&&fullV15&&tabbedAliasMatches(catalog.tabbedV14,aliases,14)&&tabbedAliasMatches(catalog.tabbedV15,aliases,15);
 const currentRev4=Object.values(catalog.tabbedV14).includes(current)||Object.values(catalog.tabbedV15).includes(current);
 if(requireRev4Ready&&!rev4Ready||currentRev4&&entryMode!==null&&!rev4Ready)fail();
 const selectedTabs=rev4Ready?(entryMode===true?catalog.tabbedV15:catalog.tabbedV14):catalogReady?(entryMode===true?(bandReady?catalog.tabbedV13:catalog.tabbedV11):attendanceReady?catalog.tabbedV12:catalog.tabbedV10):fullV9&&tabbedAliasMatches(catalog.tabbedV9,aliases,9)?catalog.tabbedV9:fullV8&&tabbedAliasMatches(catalog.tabbedV8,aliases,8)?catalog.tabbedV8:fullV7&&tabbedAliasMatches(catalog.tabbed,aliases)?catalog.tabbed:null;
 const readyTabs=selectedTabs!==null;
 const resolve=role=>role!=='registration'&&Object.keys(catalog.expanded).length===3?catalog.expanded[role]:role!=='registration'&&Object.keys(catalog.tall).length===3?catalog.tall[role]:role!=='registration'&&Object.keys(catalog.direct).length===3?catalog.direct[role]:role==='admin'?(Object.keys(catalog.current).length===3&&catalog.admin?catalog.admin:ids.manager):ids[role];
 const role=await desiredMenu(db,sub,pinAuthorityEnabled);
 const hidden=!!(readyTabs&&role!=='registration'&&smashEnabled&&await mayDiscoverMySmash(db,sub,smashMemberPublic));
 const currentKey=(catalogReady||Object.values(catalog.tabbedV10).includes(current)||Object.values(catalog.tabbedV11).includes(current)||Object.values(catalog.tabbedV12).includes(current)||Object.values(catalog.tabbedV13).includes(current)||currentRev4?[catalog.tabbedV15,catalog.tabbedV14,catalog.tabbedV13,catalog.tabbedV12,catalog.tabbedV11,catalog.tabbedV10,catalog.tabbedV9,catalog.tabbedV8,catalog.tabbed]:[selectedTabs||{}]).flatMap(d=>Object.entries(d)).find(([,v])=>v===current)?.[0];
 let wanted=readyTabs&&role!=='registration'?(preserveTab&&tabbedAllowed(currentKey,role,hidden)?selectedTabs[currentKey]:selectedTabs[tabKey(role,hidden)]):resolve(role);
 // New registration image is selectable only after the dedicated verified alias exists.
 if(role==='registration'&&catalog.registrationSky&&Array.isArray(aliases)&&aliases.filter(a=>a?.richMenuAliasId===registrationSkyAlias).length===1&&aliases.some(a=>a.richMenuAliasId===registrationSkyAlias&&a.richMenuId===catalog.registrationSky)){
  const b=await menuApi(token,'/richmenu/'+catalog.registrationSky+'/content',{fetcher,missing:true});
  if(b&&b.length>=100&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v)){
   const d=new DataView(b.buffer,b.byteOffset,b.byteLength);if(d.getUint32(16)===size.width&&d.getUint32(20)===size.height)wanted=catalog.registrationSky;
  }
 }
 // A prior partial external activation must not link a definition with no image.
 if(wanted===catalog.admin||Object.values(catalog.direct).includes(wanted)||Object.values(catalog.tall).includes(wanted)||Object.values(catalog.expanded).includes(wanted)||Object.values(catalog.tabbed).includes(wanted)||Object.values(catalog.tabbedV8).includes(wanted)||Object.values(catalog.tabbedV9).includes(wanted)||Object.values(catalog.tabbedV10).includes(wanted)||Object.values(catalog.tabbedV11).includes(wanted)||Object.values(catalog.tabbedV12).includes(wanted)||Object.values(catalog.tabbedV13).includes(wanted)||Object.values(catalog.tabbedV14).includes(wanted)||Object.values(catalog.tabbedV15).includes(wanted)){
  const bytes=await menuApi(token,'/richmenu/'+wanted+'/content',{fetcher,missing:true});
  if(!bytes||bytes.length<100||[137,80,78,71,13,10,26,10].some((v,i)=>bytes[i]!==v))fail();
  const png=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(png.getUint32(16)!==size.width||png.getUint32(20)!==size.height)fail();
 }
 if(!menuId(wanted))fail();
 if(typeof entryMenuState==='function'&&(await entryMenuState()!==entryMode||await desiredMenu(db,sub,pinAuthorityEnabled)!==role))return 'changed_during_sync';
 if(current===wanted)return 'unchanged';
 if(catalogReady&&entryMode===null&&(await desiredMenu(db,sub,pinAuthorityEnabled)!==role||role!=='registration'&&smashEnabled&&await mayDiscoverMySmash(db,sub,smashMemberPublic)!==hidden))return 'changed_during_sync';
 // REV4 may also be reconciled by a scheduled worker. A changed observed
 // current link is not safe to overwrite from the earlier read.
 if(requireRev4Ready&&await linkedMenu(token,sub,fetcher)!==current)return 'changed_during_sync';
 await menuApi(token,'/user/'+sub+'/richmenu/'+wanted,{method:'POST',fetcher});
 if(await linkedMenu(token,sub,fetcher)!==wanted)fail();
 if(typeof entryMenuState==='function'&&await entryMenuState()!==entryMode||await desiredMenu(db,sub,pinAuthorityEnabled)!==role||readyTabs&&role!=='registration'&&smashEnabled&&await mayDiscoverMySmash(db,sub,smashMemberPublic)!==hidden)return 'changed_during_sync';
 return 'linked';
}
