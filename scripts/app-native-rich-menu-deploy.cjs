'use strict';
// This script is called only from the existing approved stage deployment.
// Render fixed, local HTML to PNG, without user data or external images.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process'),crypto=require('node:crypto');
const noGo=()=>{throw Error('ZS_APP_STAGE_NO_GO_RICH_MENU');};
function render(tiles,theme='legacy'){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-menu-'));
 try{
  const fonts=cp.spawnSync('fc-list',[':lang=ja','family'],{encoding:'utf8',timeout:5000});
  if(fonts.status!==0||!fonts.stdout.includes('Noto Sans CJK')){if(theme==='v4')throw Error('V4_RENDER_FONT');noGo();}
  const tabbed=tiles.some(t=>t.tab===true);
 const html=theme==='a48'?require('./app-native-rich-menu-a48.cjs').renderA48(tiles):theme==='v4'?require('./app-native-rich-menu-v4.cjs').renderV4(tiles):theme==='sky'?require('./sky-premium-art.cjs').skyMenuHtml(tiles):'<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}html,body{width:1200px;height:810px;margin:0;overflow:hidden;background:#fff;font-family:"Noto Sans CJK JP",sans-serif}.tile{position:absolute;display:flex;align-items:center;justify-content:center;flex-direction:column;border:4px solid #fff;background:#e7f3ec;color:#173c29;font-size:46px;font-weight:700;letter-spacing:1px}.tile.manager{background:#e6eef9;color:#23446e} .small{font-size:27px;font-weight:500;margin-top:15px;color:#426052}.tile.v7{background:#23445e;color:white;font-size:38px;border-color:#152f46}.tile.v7 .small{color:#e4edf3}.tile.v7.tab{background:#304c63;font-size:34px;border-width:4px}.tile.v7.tab.selected{background:#eac76c;color:#182d40}</style>'+tiles.map(t=>'<div class="tile'+(tabbed?' v7'+(t.tab?' tab'+(t.selected?' selected':''):''):(t.label==='運用管理ツール'?' manager':''))+'" style="left:'+t.bounds.x+'px;top:'+t.bounds.y+'px;width:'+t.bounds.width+'px;height:'+t.bounds.height+'px">'+t.label+(t.tab?'':'<span class="small">全力☆スマッシュ</span>')+'</div>').join('');
  const input=path.join(dir,'menu.html'),output=path.join(dir,'menu.png');
  fs.writeFileSync(input,html);
  const proc=cp.spawnSync(process.env.CHROME_PATH||'google-chrome',['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=1','--window-size=1200,810','--user-data-dir='+path.join(dir,'profile'),'--screenshot='+output,'file://'+input],{timeout:30000,encoding:'utf8',env:{PATH:process.env.PATH,HOME:process.env.HOME}});
  if(proc.status!==0||!fs.existsSync(output)){if(theme==='v4')throw Error(proc.error?.code==='ETIMEDOUT'?'V4_RENDER_TIMEOUT':proc.error?.code==='ENOENT'?'V4_RENDER_BINARY':'V4_RENDER_EXIT');noGo();}
  const bytes=fs.readFileSync(output);try{checkPng(bytes);}catch(e){if(theme==='v4')throw Error('V4_RENDER_PNG_CONTRACT');throw e;}return bytes;
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
function checkPng(b){
 if(!Buffer.isBuffer(b)||b.length<100||b.length>1000000||b.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||b.readUInt32BE(16)!==1200||b.readUInt32BE(20)!==810)noGo();
}
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
async function provision(c,proof,liffId,admin,fetcher=fetch,renderMenu=render){
 const m=await import('../d1-staging/app-native/rich-menu.mjs');
 if(c.messaging?.channel!==m.STAGE_CHANNEL||liffId!==m.STAGE_LIFF||proof?.prior?.active!==true||proof.prior.endpoint!==c.origin+'/d1-app/v1/line/webhook'||!/^U[0-9a-f]{32}$/i.test(admin||''))noGo();
 const token=proof.token,defs=m.menuDefinitions(true),opts={fetcher};
 // A default menu would also be visible to non-friends; do not set one.
 // Any existing API menu or user assignment blocks first provisioning.
 if(Object.keys(await m.discoverMenus(token,fetcher,{exclusive:true,allowPartial:true})).length!==0)noGo();
 if(await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null||await m.linkedMenu(token,admin,fetcher)!==null)noGo();
 const images=Object.fromEntries(Object.entries(m.legacyTiles).map(([k,tiles])=>{const b=renderMenu(tiles);checkPng(b);return [k,b];}));
 const created={};
 for(const [role,def] of Object.entries(defs)){
  const v=await m.menuApi(token,'/richmenu',{...opts,method:'POST',body:def});
  if(!/^richmenu-[0-9a-f]{32}$/i.test(v?.richMenuId||'')||Object.values(created).includes(v.richMenuId))noGo();
  created[role]=v.richMenuId;
  await m.menuApi(token,'/richmenu/'+v.richMenuId+'/content',{...opts,method:'POST',bytes:images[role]});
  const actual=await m.menuApi(token,'/richmenu/'+v.richMenuId+'/content',opts);
  if(sha(actual)!==sha(images[role]))noGo();
 }
 const found=await m.discoverMenus(token,fetcher,{exclusive:true});
 if(!m.same(created,found)||await m.linkedMenu(token,admin,fetcher)!==null||await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 await m.menuApi(token,'/user/'+admin+'/richmenu/'+found.manager,{...opts,method:'POST'});
 if(await m.linkedMenu(token,admin,fetcher)!==found.manager)noGo();
 // No subject, channel token, or menu identifier written to logs.
 return {created:3,images:3,initialLinked:1,defaultSet:false};
}
// One-time v2 preparation. No relinking until both images are verified
// and the new Worker is live. Refuse any partial previous attempt.
async function prepareV2(c,proof,liffId,rows,fetcher=fetch,renderMenu=render){
 const m=await import('../d1-staging/app-native/rich-menu.mjs');
 if(c.messaging?.channel!==m.STAGE_CHANNEL||liffId!==m.STAGE_LIFF||proof?.prior?.active!==true||proof.prior.endpoint!==c.origin+'/d1-app/v1/line/webhook')noGo();
 const token=proof.token,opts={fetcher},catalog=await m.discoverCatalog(token,fetcher,{exclusive:true});
 if(Object.keys(catalog.legacy).length!==3||catalog.ids.length!==3||Object.keys(catalog.current).length!==1)noGo();
 if(await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 validateRows(rows);
 for(const row of rows){const id=await m.linkedMenu(token,row.sub,fetcher);if(id!==null&&!catalog.ids.includes(id))noGo();}
 const defs=m.menuDefinitions(),roles=['member','manager'];
 const imgs=Object.fromEntries(roles.map(role=>{const b=renderMenu(m.menuTiles[role]);checkPng(b);return [role,b];}));
 const created={};
 for(const role of roles){
  const v=await m.menuApi(token,'/richmenu',{...opts,method:'POST',body:defs[role]});
  if(!/^richmenu-[0-9a-f]{32}$/i.test(v?.richMenuId||'')||catalog.ids.includes(v.richMenuId)||Object.values(created).includes(v.richMenuId))noGo();
  created[role]=v.richMenuId;
  await m.menuApi(token,'/richmenu/'+v.richMenuId+'/content',{...opts,method:'POST',bytes:imgs[role]});
  if(sha(await m.menuApi(token,'/richmenu/'+v.richMenuId+'/content',opts))!==sha(imgs[role]))noGo();
 }
 const ready=await m.discoverCatalog(token,fetcher,{exclusive:true});
 if(ready.ids.length!==5||!m.same(ready.legacy,catalog.legacy)||!m.same(ready.current,{registration:catalog.legacy.registration,...created}))noGo();
 return ready;
}
function validateRows(rows,roles=['member','manager']){
 if(!Array.isArray(rows)||rows.length<1||rows.length>100||new Set(rows.map(x=>x.sub)).size!==rows.length||rows.some(x=>!/^U[0-9a-f]{32}$/i.test(x.sub||'')||!roles.includes(x.role)))noGo();
}
async function linkV2(proof,prepared,readRows,fetcher=fetch){
 const m=await import('../d1-staging/app-native/rich-menu.mjs'),token=proof.token,opts={fetcher};
 const found=await m.discoverCatalog(token,fetcher,{exclusive:true});
 if(!m.same(found.current,prepared.current)||!m.same(found.legacy,prepared.legacy)||found.ids.length!==5||await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 const rows=readRows();validateRows(rows);
 let linked=0,unchanged=0;
 for(const row of rows){
  const fresh=readRows();validateRows(fresh);if(!m.same(rows,fresh))noGo();
  const current=await m.linkedMenu(token,row.sub,fetcher);
  if(current!==null&&!found.ids.includes(current))noGo();
  const wanted=found.current[row.role];
  if(current===wanted)unchanged++;
  else{await m.menuApi(token,'/user/'+row.sub+'/richmenu/'+wanted,{...opts,method:'POST'});linked++;}
  if(await m.linkedMenu(token,row.sub,fetcher)!==wanted)noGo();
 }
 if(!m.same(rows,readRows())||await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 return {created:2,images:2,linked,unchanged,legacyRetained:true,defaultSet:false};
}
// V3 prepares exactly one new administrator menu, without touching v1/v2.
async function prepareV3(c,proof,liffId,rows,fetcher=fetch,renderMenu=render){
 const m=await import('../d1-staging/app-native/rich-menu.mjs');
 if(c.messaging?.channel!==m.STAGE_CHANNEL||liffId!==m.STAGE_LIFF||proof?.prior?.active!==true||proof.prior.endpoint!==c.origin+'/d1-app/v1/line/webhook')noGo();
 const token=proof.token,opts={fetcher},catalog=await m.discoverCatalog(token,fetcher,{exclusive:true});
 if(catalog.ids.length!==5||Object.keys(catalog.legacy).length!==3||Object.keys(catalog.current).length!==3||catalog.admin!==null)noGo();
 if(await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 validateRows(rows,['member','manager','admin']);if(!rows.some(x=>x.role==='admin'))noGo();
 for(const row of rows){const id=await m.linkedMenu(token,row.sub,fetcher);if(id!==null&&!catalog.ids.includes(id))noGo();}
 const bytes=renderMenu(m.adminTiles);checkPng(bytes);
 const v=await m.menuApi(token,'/richmenu',{...opts,method:'POST',body:m.adminDefinition()});
 if(!/^richmenu-[0-9a-f]{32}$/i.test(v?.richMenuId||'')||catalog.ids.includes(v.richMenuId))noGo();
 await m.menuApi(token,'/richmenu/'+v.richMenuId+'/content',{...opts,method:'POST',bytes});
 if(sha(await m.menuApi(token,'/richmenu/'+v.richMenuId+'/content',opts))!==sha(bytes))noGo();
 const found=await m.discoverCatalog(token,fetcher,{exclusive:true});
 if(found.ids.length!==6||found.admin!==v.richMenuId||!m.same(found.legacy,catalog.legacy)||!m.same(found.current,catalog.current))noGo();
 return {catalog:found,imageSha:sha(bytes)};
}
async function linkV3(proof,prepared,readRows,fetcher=fetch){
 const m=await import('../d1-staging/app-native/rich-menu.mjs'),token=proof.token,opts={fetcher};
 const found=await m.discoverCatalog(token,fetcher,{exclusive:true});
 if(!m.same(found,prepared.catalog)||found.ids.length!==6||!found.admin||await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 if(sha(await m.menuApi(token,'/richmenu/'+found.admin+'/content',opts))!==prepared.imageSha)noGo();
 const rows=readRows(),roles=['member','manager','admin'];validateRows(rows,roles);
 if(!rows.some(x=>x.role==='admin'))noGo();
 let linked=0,unchanged=0,nonAdmin=0;
 for(const row of rows){
  const fresh=readRows();validateRows(fresh,roles);if(!m.same(rows,fresh))noGo();
  const current=await m.linkedMenu(token,row.sub,fetcher);
  if(current!==null&&!found.ids.includes(current))noGo();
  if(row.role!=='admin'){if(current===found.admin)noGo();nonAdmin++;continue;}
  if(current===found.admin)unchanged++;
  else{await m.menuApi(token,'/user/'+row.sub+'/richmenu/'+found.admin,{...opts,method:'POST'});linked++;}
  if(await m.linkedMenu(token,row.sub,fetcher)!==found.admin)noGo();
 }
 if(!m.same(rows,readRows())||await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 return {created:1,images:1,linked,unchanged,nonAdminUnchanged:nonAdmin,legacyRetained:true,defaultSet:false};
}
// V4 reuses the exact existing PNGs and changes only one action per role.
async function prepareV4(c,proof,liffId,rows,fetcher=fetch){
 const m=await import('../d1-staging/app-native/rich-menu.mjs'),roles=['member','manager','admin'];
 if(c.messaging?.channel!==m.STAGE_CHANNEL||liffId!==m.STAGE_LIFF||proof?.prior?.active!==true||proof.prior.endpoint!==c.origin+'/d1-app/v1/line/webhook')noGo();
 const token=proof.token,opts={fetcher},catalog=await m.discoverCatalog(token,fetcher,{exclusive:true});
 if(catalog.ids.length!==6||Object.keys(catalog.legacy).length!==3||Object.keys(catalog.current).length!==3||!catalog.admin||Object.keys(catalog.direct).length)noGo();
 if(await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 validateRows(rows,roles);
 for(const row of rows){const id=await m.linkedMenu(token,row.sub,fetcher);if(id!==null&&!catalog.ids.includes(id))noGo();}
 const images={},hashes={},created={};
 for(const role of roles){images[role]=Buffer.from(await m.menuApi(token,'/richmenu/'+(role==='admin'?catalog.admin:catalog.current[role])+'/content',opts));checkPng(images[role]);hashes[role]=sha(images[role]);}
 for(const [role,def] of Object.entries(m.directDefinitions())){
  const v=await m.menuApi(token,'/richmenu',{...opts,method:'POST',body:def});
  if(!/^richmenu-[0-9a-f]{32}$/.test(v?.richMenuId||'')||catalog.ids.includes(v.richMenuId)||Object.values(created).includes(v.richMenuId))noGo();
  created[role]=v.richMenuId;
  await m.menuApi(token,'/richmenu/'+v.richMenuId+'/content',{...opts,method:'POST',bytes:images[role]});
  if(sha(await m.menuApi(token,'/richmenu/'+v.richMenuId+'/content',opts))!==hashes[role])noGo();
 }
 const found=await m.discoverCatalog(token,fetcher,{exclusive:true});
 if(found.ids.length!==9||!m.same(found.direct,created)||!m.same(found.legacy,catalog.legacy)||!m.same(found.current,catalog.current)||found.admin!==catalog.admin)noGo();
 return {catalog:found,hashes};
}
async function linkV4(proof,prepared,readRows,fetcher=fetch){
 const m=await import('../d1-staging/app-native/rich-menu.mjs'),token=proof.token,roles=['member','manager','admin'],opts={fetcher};
 const found=await m.discoverCatalog(token,fetcher,{exclusive:true});
 if(!m.same(found,prepared.catalog)||found.ids.length!==9||await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 for(const role of roles)if(sha(await m.menuApi(token,'/richmenu/'+found.direct[role]+'/content',opts))!==prepared.hashes[role])noGo();
 const rows=readRows();validateRows(rows,roles);let linked=0,unchanged=0;
 for(const row of rows){
  if(!m.same(rows,readRows()))noGo();
  const current=await m.linkedMenu(token,row.sub,fetcher),wanted=found.direct[row.role];
  if(current!==null&&!found.ids.includes(current))noGo();
  if(current===wanted)unchanged++;
  else{await m.menuApi(token,'/user/'+row.sub+'/richmenu/'+wanted,{...opts,method:'POST'});linked++;}
  if(await m.linkedMenu(token,row.sub,fetcher)!==wanted)noGo();
 }
 if(!m.same(rows,readRows())||await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 return {created:3,images:3,linked,unchanged,legacyRetained:true,defaultSet:false};
}
// V5 is an exact copy of V4 except the roster URI. Do not delete or update
// any earlier definition or image; no default/bulk operation.
async function prepareV5(c,proof,full,tallId,rows,fetcher=fetch){
 const m=await import('../d1-staging/app-native/rich-menu.mjs'),roles=['member','manager','admin'];
 if(c.messaging?.channel!==m.STAGE_CHANNEL||full!==m.STAGE_LIFF||!m.tallIdOk(tallId)||proof?.prior?.active!==true||proof.prior.endpoint!==c.origin+'/d1-app/v1/line/webhook')noGo();
 const token=proof.token,opts={fetcher},catalog=await m.discoverCatalog(token,fetcher,{exclusive:true,tallId});
 if(catalog.ids.length!==9||Object.keys(catalog.legacy).length!==3||Object.keys(catalog.current).length!==3||!catalog.admin||Object.keys(catalog.direct).length!==3||Object.keys(catalog.tall).length)noGo();
 if(await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 validateRows(rows,roles);
 for(const row of rows){const id=await m.linkedMenu(token,row.sub,fetcher);if(id!==null&&!catalog.ids.includes(id))noGo();}
 const images={},hashes={},created={};
 for(const role of roles){images[role]=Buffer.from(await m.menuApi(token,'/richmenu/'+catalog.direct[role]+'/content',opts));checkPng(images[role]);hashes[role]=sha(images[role]);}
 for(const [role,def] of Object.entries(m.tallDefinitions(tallId))){
  const v=await m.menuApi(token,'/richmenu',{...opts,method:'POST',body:def});
  if(!/^richmenu-[0-9a-f]{32}$/.test(v?.richMenuId||'')||catalog.ids.includes(v.richMenuId)||Object.values(created).includes(v.richMenuId))noGo();
  created[role]=v.richMenuId;
  await m.menuApi(token,'/richmenu/'+v.richMenuId+'/content',{...opts,method:'POST',bytes:images[role]});
  if(sha(await m.menuApi(token,'/richmenu/'+v.richMenuId+'/content',opts))!==hashes[role])noGo();
 }
 const found=await m.discoverCatalog(token,fetcher,{exclusive:true,tallId});
 if(found.ids.length!==12||!m.same(found.tall,created)||!m.same(found.direct,catalog.direct)||!m.same(found.legacy,catalog.legacy)||!m.same(found.current,catalog.current)||found.admin!==catalog.admin)noGo();
 return {catalog:found,hashes,tallId};
}
async function linkV5(proof,prepared,readRows,fetcher=fetch){
 const m=await import('../d1-staging/app-native/rich-menu.mjs'),token=proof.token,roles=['member','manager','admin'],opts={fetcher};
 const found=await m.discoverCatalog(token,fetcher,{exclusive:true,tallId:prepared.tallId});
 if(!m.same(found,prepared.catalog)||found.ids.length!==12||await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 for(const role of roles)if(sha(await m.menuApi(token,'/richmenu/'+found.tall[role]+'/content',opts))!==prepared.hashes[role])noGo();
 const rows=readRows();validateRows(rows,roles);let linked=0,unchanged=0;
 for(const row of rows){
  if(!m.same(rows,readRows()))noGo();
  const current=await m.linkedMenu(token,row.sub,fetcher),wanted=found.tall[row.role];
  if(current!==null&&!found.ids.includes(current))noGo();
  if(current===wanted)unchanged++;else{await m.menuApi(token,'/user/'+row.sub+'/richmenu/'+wanted,{...opts,method:'POST'});linked++;}
  if(await m.linkedMenu(token,row.sub,fetcher)!==wanted)noGo();
 }
 if(!m.same(rows,readRows())||await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 return {created:3,images:3,linked,unchanged,legacyRetained:true,defaultSet:false};
}
// V6 is a new fixed catalog. Never overwrite/delete old menus or change default.
async function prepareV6(c,proof,full,tallId,rows,fetcher=fetch,renderMenu=render){
 const m=await import('../d1-staging/app-native/rich-menu.mjs'),roles=['member','manager','admin'];
 if(c.messaging?.channel!==m.STAGE_CHANNEL||full!==m.STAGE_LIFF||!m.tallIdOk(tallId)||proof?.prior?.active!==true||proof.prior.endpoint!==c.origin+'/d1-app/v1/line/webhook')noGo();
 const token=proof.token,opts={fetcher},catalog=await m.discoverCatalog(token,fetcher,{exclusive:true,tallId});
 if(catalog.ids.length!==12||Object.keys(catalog.legacy).length!==3||Object.keys(catalog.current).length!==3||!catalog.admin||Object.keys(catalog.direct).length!==3||Object.keys(catalog.tall).length!==3||Object.keys(catalog.expanded).length)noGo();
 if(await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 validateRows(rows,roles);
 for(const row of rows){const id=await m.linkedMenu(token,row.sub,fetcher);if(id!==null&&!catalog.ids.includes(id))noGo();}
 const tiles=m.expandedTiles(tallId),images={},hashes={},created={};
 for(const role of roles){images[role]=renderMenu(tiles[role]);checkPng(images[role]);hashes[role]=sha(images[role]);}
 for(const [role,def] of Object.entries(m.expandedDefinitions(tallId))){
  const v=await m.menuApi(token,'/richmenu',{...opts,method:'POST',body:def});
  if(!/^richmenu-[0-9a-f]{32}$/.test(v?.richMenuId||'')||catalog.ids.includes(v.richMenuId)||Object.values(created).includes(v.richMenuId))noGo();
  created[role]=v.richMenuId;
  await m.menuApi(token,'/richmenu/'+v.richMenuId+'/content',{...opts,method:'POST',bytes:images[role]});
  if(sha(await m.menuApi(token,'/richmenu/'+v.richMenuId+'/content',opts))!==hashes[role])noGo();
 }
 const found=await m.discoverCatalog(token,fetcher,{exclusive:true,tallId});
 if(found.ids.length!==15||!m.same(found.expanded,created)||!m.same(found.direct,catalog.direct)||!m.same(found.tall,catalog.tall)||!m.same(found.legacy,catalog.legacy)||!m.same(found.current,catalog.current)||found.admin!==catalog.admin)noGo();
 return {catalog:found,hashes,tallId};
}
async function linkV6(proof,prepared,readRows,fetcher=fetch){
 const m=await import('../d1-staging/app-native/rich-menu.mjs'),token=proof.token,roles=['member','manager','admin'],opts={fetcher};
 const found=await m.discoverCatalog(token,fetcher,{exclusive:true,tallId:prepared.tallId});
 if(!m.same(found,prepared.catalog)||found.ids.length!==15||await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 for(const role of roles)if(sha(await m.menuApi(token,'/richmenu/'+found.expanded[role]+'/content',opts))!==prepared.hashes[role])noGo();
 const rows=readRows();validateRows(rows,roles);let linked=0,unchanged=0;
 for(const row of rows){
  if(!m.same(rows,readRows()))noGo();
  const current=await m.linkedMenu(token,row.sub,fetcher),wanted=found.expanded[row.role];
  if(current!==null&&!found.ids.includes(current))noGo();
  if(current===wanted)unchanged++;else{await m.menuApi(token,'/user/'+row.sub+'/richmenu/'+wanted,{...opts,method:'POST'});linked++;}
  if(await m.linkedMenu(token,row.sub,fetcher)!==wanted)noGo();
 }
 if(!m.same(rows,readRows())||await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 return {created:3,images:3,linked,unchanged,legacyRetained:true,defaultSet:false};
}
async function prepareTabbed(c,proof,full,tallId,rows,fetcher=fetch,renderMenu=render,version=7){
 if(![7,8,9].includes(version))noGo();const field=version===9?'tabbedV9':version===8?'tabbedV8':'tabbed';
 const m=await import('../d1-staging/app-native/rich-menu.mjs');
 if(c.messaging?.channel!==m.STAGE_CHANNEL||full!==m.STAGE_LIFF||!m.tallIdOk(tallId)||proof?.prior?.active!==true||proof.prior.endpoint!==c.origin+'/d1-app/v1/line/webhook')noGo();
 validateRows(rows,['member','manager','admin']);if(rows.some(x=>typeof x.hidden!=='boolean')||version===9&&rows.length!==1)noGo();
 const token=proof.token,opts={fetcher},prior=await m.discoverCatalog(token,fetcher,{exclusive:true,tallId});
 if(prior.ids.length!==(version===9?63:version===8?39:15)||Object.keys(prior.expanded).length!==3||Object.keys(prior[field]).length||await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 const aliases=(await m.menuApi(token,'/richmenu/alias/list',opts))?.aliases;if(!Array.isArray(aliases)||aliases.length!==(version===9?48:version===8?24:0)||version>=8&&(!m.tabbedAliasMatches(prior.tabbed,aliases)||Object.keys(prior.tabbed).length!==24)||version===9&&(!m.tabbedAliasMatches(prior.tabbedV8,aliases,8)||Object.keys(prior.tabbedV8).length!==24))noGo();
 for(const row of rows){const id=await m.linkedMenu(token,row.sub,fetcher);if(id!==null&&!prior.ids.includes(id)||version===9&&!Object.values(prior.tabbedV8).includes(id))noGo();}
 const defs=m.tabbedDefinitions(full,tallId,version),tiles=m.tabbedTiles(full,tallId,version),created={},images={},hashes={};
 for(const key of Object.keys(defs)){const imageKey=m.tabbedImageKey(key);if(!images[imageKey]){const b=renderMenu(tiles[key]);checkPng(b);images[imageKey]=b;}hashes[key]=sha(images[imageKey]);}
 for(const [key,def] of Object.entries(defs)){const v=await m.menuApi(token,'/richmenu',{...opts,method:'POST',body:def});if(!/^richmenu-[0-9a-f]{32}$/.test(v?.richMenuId||'')||prior.ids.includes(v.richMenuId)||Object.values(created).includes(v.richMenuId))noGo();created[key]=v.richMenuId;await m.menuApi(token,'/richmenu/'+v.richMenuId+'/content',{...opts,method:'POST',bytes:images[m.tabbedImageKey(key)]});if(sha(await m.menuApi(token,'/richmenu/'+v.richMenuId+'/content',opts))!==hashes[key])noGo();}
 const found=await m.discoverCatalog(token,fetcher,{exclusive:true,tallId});if(!m.same(found[field],created)||found.ids.length!==prior.ids.length+Object.keys(defs).length||prior.ids.some(id=>!found.ids.includes(id))||version===9&&!m.same({...found,tabbedV9:{},ids:prior.ids},prior))noGo();
 for(const [key,id] of Object.entries(created))await m.menuApi(token,'/richmenu/alias',{...opts,method:'POST',body:{richMenuAliasId:m.tabAlias(key,version),richMenuId:id}});
 const actual=(await m.menuApi(token,'/richmenu/alias/list',opts))?.aliases;if(actual?.length!==aliases.length+Object.keys(created).length||!m.tabbedAliasMatches(created,actual,version)||version>=8&&!m.tabbedAliasMatches(prior.tabbed,actual)||version===9&&!m.tabbedAliasMatches(prior.tabbedV8,actual,8))noGo();
 return {catalog:found,hashes,tallId,version,...(version===9?{rows:rows.map(x=>({...x}))}:{})};
}
async function linkTabbed(proof,prepared,readRows,fetcher=fetch){
 const version=prepared.version;if(![7,8,9].includes(version))noGo();const field=version===9?'tabbedV9':version===8?'tabbedV8':'tabbed';
 const m=await import('../d1-staging/app-native/rich-menu.mjs'),token=proof.token,opts={fetcher};
 const found=await m.discoverCatalog(token,fetcher,{exclusive:true,tallId:prepared.tallId});
 if(!m.same(found,prepared.catalog)||!m.tabbedAliasMatches(found[field],(await m.menuApi(token,'/richmenu/alias/list',opts))?.aliases,version)||await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 for(const [key,id] of Object.entries(found[field]))if(sha(await m.menuApi(token,'/richmenu/'+id+'/content',opts))!==prepared.hashes[key])noGo();
 const rows=readRows();validateRows(rows,['member','manager','admin']);if(rows.some(x=>typeof x.hidden!=='boolean')||version===9&&(rows.length!==1||!m.same(rows,prepared.rows)))noGo();let linked=0,unchanged=0;
 for(const row of rows){if(!m.same(rows,readRows()))noGo();const current=await m.linkedMenu(token,row.sub,fetcher),wanted=found[field][m.tabKey(row.role,row.hidden)];if(!wanted||current!==null&&!found.ids.includes(current))noGo();if(current===wanted)unchanged++;else{await m.menuApi(token,'/user/'+row.sub+'/richmenu/'+wanted,{...opts,method:'POST'});linked++;}if(await m.linkedMenu(token,row.sub,fetcher)!==wanted)noGo();}
 if(!m.same(rows,readRows())||await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();return {created:Object.keys(found[field]).length,aliases:Object.keys(found[field]).length,linked,unchanged,legacyRetained:true,defaultSet:false};
}
const prepareV7=(c,p,f,t,r,fetcher=fetch,renderMenu=render)=>prepareTabbed(c,p,f,t,r,fetcher,renderMenu,7);
const prepareV8=(c,p,f,t,r,fetcher=fetch,renderMenu=render)=>prepareTabbed(c,p,f,t,r,fetcher,renderMenu,8);
const linkV7=(p,x,r,fetcher=fetch)=>{if(x.version!==7)noGo();return linkTabbed(p,x,r,fetcher);};
const linkV8=(p,x,r,fetcher=fetch)=>{if(x.version!==8)noGo();return linkTabbed(p,x,r,fetcher);};
const renderSky=tiles=>render(tiles,'sky');
const renderV4Menu=tiles=>render(tiles,'v4');
const renderA48Menu=tiles=>render(tiles,'a48');
const prepareV9=(c,p,f,t,r,fetcher=fetch,renderMenu=renderSky)=>prepareTabbed(c,p,f,t,r,fetcher,renderMenu,9);
const linkV9=(p,x,r,fetcher=fetch)=>{if(x.version!==9)noGo();return linkTabbed(p,x,r,fetcher);};
// One independent image definition: old registration/menu assets and every user assignment remain untouched.
async function provisionRegistrationSky(c,proof,full,tallId,fetcher=fetch,renderMenu=renderSky){
 const m=await import('../d1-staging/app-native/rich-menu.mjs');
 if(c.messaging?.channel!==m.STAGE_CHANNEL||full!==m.STAGE_LIFF||!m.tallIdOk(tallId)||proof?.prior?.active!==true||proof.prior.endpoint!==c.origin+'/d1-app/v1/line/webhook')noGo();
 const token=proof.token,opts={fetcher},prior=await m.discoverCatalog(token,fetcher,{exclusive:true,tallId});
 const aliases=(await m.menuApi(token,'/richmenu/alias/list',opts))?.aliases;
 const hasV9=Object.keys(prior.tabbedV9).length===24;
 if(prior.registrationSky||prior.ids.length!==(hasV9?87:63)||Object.keys(prior.current).length!==3||Object.keys(prior.tabbed).length!==24||Object.keys(prior.tabbedV8).length!==24||(!hasV9&&Object.keys(prior.tabbedV9).length)||!Array.isArray(aliases)||aliases.length!==(hasV9?72:48)||!m.tabbedAliasMatches(prior.tabbed,aliases)||!m.tabbedAliasMatches(prior.tabbedV8,aliases,8)||hasV9&&!m.tabbedAliasMatches(prior.tabbedV9,aliases,9)||await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 const oldImage=await m.menuApi(token,'/richmenu/'+prior.legacy.registration+'/content',opts);checkPng(Buffer.from(oldImage));
 const bytes=renderMenu(m.legacyTiles.registration);checkPng(bytes);if(sha(bytes)===sha(oldImage))noGo();
 const v=await m.menuApi(token,'/richmenu',{...opts,method:'POST',body:m.registrationSkyDefinition()});const id=v?.richMenuId;
 if(!/^richmenu-[0-9a-f]{32}$/.test(id||'')||prior.ids.includes(id))noGo();
 await m.menuApi(token,'/richmenu/'+id+'/content',{...opts,method:'POST',bytes});
 if(sha(await m.menuApi(token,'/richmenu/'+id+'/content',opts))!==sha(bytes))noGo();
 const found=await m.discoverCatalog(token,fetcher,{exclusive:true,tallId});
 if(found.registrationSky!==id||found.ids.length!==prior.ids.length+1||!m.same({...found,registrationSky:null,ids:found.ids.filter(x=>x!==id)},{...prior,ids:prior.ids})||sha(await m.menuApi(token,'/richmenu/'+prior.legacy.registration+'/content',opts))!==sha(oldImage)||!m.same((await m.menuApi(token,'/richmenu/alias/list',opts))?.aliases,aliases)||await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 // Publish the readiness alias last. Never retry an ambiguous external write.
 await m.menuApi(token,'/richmenu/alias',{...opts,method:'POST',body:{richMenuAliasId:m.registrationSkyAlias,richMenuId:id}});
 const actual=(await m.menuApi(token,'/richmenu/alias/list',opts))?.aliases;
 if(!Array.isArray(actual)||actual.length!==aliases.length+1||!m.same(actual.filter(a=>a.richMenuAliasId!==m.registrationSkyAlias),aliases)||!actual.some(a=>a.richMenuAliasId===m.registrationSkyAlias&&a.richMenuId===id)||await m.menuApi(token,'/user/all/richmenu',{fetcher,missing:true})!==null)noGo();
 return {created:1,images:1,aliases:1,legacyRetained:true,defaultSet:false,linked:0,imageSha:sha(bytes)};
}
function menuRenameGuard(env,mode,key,value){
 if(!env[key])return false;
 if(env[key]!==value||env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||mode!=='update-schedule'||!/^[0-9a-f]{40}$/.test(env.GITHUB_SHA||'')||!/^\d+$/.test(env.GITHUB_RUN_ID||''))noGo();
 const config=new Set([key,'ZS_APP_STAGE_MODE','ZS_APP_STAGE_ACCOUNT_ID','ZS_APP_STAGE_DB_ID','ZS_APP_STAGE_ORIGIN','ZS_APP_STAGE_LINE_CHANNEL_ID','ZS_APP_STAGE_READY','ZS_APP_STAGE_WORKER_TOKEN','ZS_APP_STAGE_D1_TOKEN','ZS_APP_STAGE_ANALYTICS_TOKEN','ZS_APP_STAGE_LINE_SECRET','ZS_APP_STAGE_KEY_SEED','ZS_APP_STAGE_SETUP_APPROVAL','ZS_APP_STAGE_MESSAGING_CHANNEL_ID','ZS_APP_STAGE_MESSAGING_SECRET']);
 if(key==='ZS_APP_STAGE_ATTENDANCE_MENU_V12')config.add('ZS_APP_STAGE_ATTENDANCE_RESUME_PROOF');
 for(const [k,v] of Object.entries(env))if(k.startsWith('ZS_APP_STAGE_')&&v&&!config.has(k)&&!(k==='ZS_APP_STAGE_SETUP_ACTIVATION'&&v==='20261124-schedule-test-approved'))noGo();
 return true;
}
function renameRequest(env,mode){return menuRenameGuard(env,mode,'ZS_APP_STAGE_RICH_MENU_RENAME','20261130-menu-rename-approved');}
// #898: the first permit ended at the ordinary quota gate, before any
// Worker or LINE mutation. Retire it; permit exactly one fresh main revision.
const ATTENDANCE_MENU_MARKER='approved-attendance-menu-resume-20261204';
const ATTENDANCE_MENU_PARENT='8fce01d4fea40ed317c374c29d6c077c29a8a87d';
const ATTENDANCE_MENU_SUBJECT=ATTENDANCE_MENU_MARKER+': #898 V12 pre-action recovery';
const attendanceSource=Object.freeze({run:47234140621,job:144709616569,workflow:428600337,head:ATTENDANCE_MENU_PARENT});
const attendanceRepo='hitoriojisan52/zenryoku-smash-staging',attendanceWorkflow='.github/workflows/app-native-business-stage.yml';
const attendanceProofValue=env=>env.GITHUB_SHA+':'+env.GITHUB_RUN_ID+':'+attendanceSource.run;
function attendanceScope(env,mode){
 if(!menuRenameGuard(env,mode,'ZS_APP_STAGE_ATTENDANCE_MENU_V12',ATTENDANCE_MENU_MARKER))return false;
 if(env.GITHUB_WORKFLOW_REF!==attendanceRepo+'/'+attendanceWorkflow+'@refs/heads/main'||env.GITHUB_SHA===attendanceSource.head||env.GITHUB_RUN_ID===String(attendanceSource.run))noGo();
 return true;
}
function attendanceRenameRequest(env,mode,commitText='',now=new Date()){
 if(!attendanceScope(env,mode))return false;
 const split=commitText.indexOf('\n\n'),header=split>=0?commitText.slice(0,split):'',subject=split>=0?commitText.slice(split+2).split('\n')[0]:'';
 if(header.split('\n').filter(l=>l.startsWith('parent ')).join('\n')!=='parent '+ATTENDANCE_MENU_PARENT||subject!==ATTENDANCE_MENU_SUBJECT||now.toISOString().slice(0,10)!=='2026-12-04'||env.ZS_APP_STAGE_ATTENDANCE_RESUME_PROOF!==attendanceProofValue(env))noGo();
 return true;
}
function verifiedAttendanceStop(run,jobs){
 const src=attendanceSource;
 if(run?.id!==src.run||run.head_sha!==src.head||run.workflow_id!==src.workflow||run.path!==attendanceWorkflow||run.repository?.full_name!==attendanceRepo||run.head_branch!=='main'||run.event!=='push'||run.run_attempt!==1||run.status!=='completed'||run.conclusion!=='failure')noGo();
 const expected={'offline-safety':'success','quota-preflight':'skipped','receipt-discovery-key':'skipped','receipt-discovery':'skipped','manual-new-business-stage-only':'failure'};
 if(!Array.isArray(jobs?.jobs)||jobs.total_count!==5||jobs.jobs.length!==5||new Set(jobs.jobs.map(j=>j?.name)).size!==5||jobs.jobs.some(j=>!j||!Object.hasOwn(expected,j.name)||j.run_id!==src.run||j.status!=='completed'||j.conclusion!==expected[j.name]))noGo();
 const job=jobs.jobs.find(j=>j.name==='manual-new-business-stage-only');
 if(job.id!==src.job||!Array.isArray(job.steps))noGo();
 const step=(name,result)=>{const found=job.steps.filter(x=>x.name===name);if(found.length!==1||found[0].status!=='completed'||found[0].conclusion!==result||!Number.isSafeInteger(found[0].number))noGo();return found[0].number;};
 if(!(step('Verify current main before any remote action','success')<step('Verify current D1 daily reserve before ordinary stage update','failure')&&step('Verify current D1 daily reserve before ordinary stage update','failure')<step('Dedicated approved stage action','skipped')))noGo();
 return true;
}
async function verifyAttendanceResume(env,{fetcher=fetch,token=env.GH_TOKEN}={}){
 if(!attendanceScope(env,env.ZS_APP_STAGE_MODE)||env.ZS_APP_STAGE_ATTENDANCE_RESUME_PROOF||typeof token!=='string'||!/^\S{20,500}$/.test(token))noGo();
 const base='https://api.github.com/repos/'+attendanceRepo+'/actions/runs';
 async function get(suffix){
  let r;try{r=await fetcher(base+suffix,{method:'GET',redirect:'error',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});if(!r?.ok||r.redirected||r.headers?.get('link'))noGo();return await r.json();}catch{noGo();}
 }
 const list=await get('?branch=main&head_sha='+env.GITHUB_SHA+'&per_page=100');
 if(!Array.isArray(list?.workflow_runs)||list.total_count!==list.workflow_runs.length||list.total_count>100)noGo();
 const current=list.workflow_runs.filter(x=>x?.path===attendanceWorkflow&&['push','workflow_dispatch'].includes(x.event));
 if(current.length!==1||String(current[0].id)!==env.GITHUB_RUN_ID||current[0].event!=='push'||current[0].workflow_id!==attendanceSource.workflow||current[0].head_sha!==env.GITHUB_SHA||current[0].repository?.full_name!==attendanceRepo||current[0].head_branch!=='main'||current[0].run_attempt!==1||current[0].status!=='in_progress'||current[0].conclusion!==null)noGo();
 const run=await get('/'+attendanceSource.run),jobs=await get('/'+attendanceSource.run+'/jobs?filter=latest&per_page=100');
 verifiedAttendanceStop(run,jobs);
 return attendanceProofValue(env);
}
// Preparation only, separately approved. Do not relink users or modify old
// aliases/default. A partial provider write must be inspected, never blindly rerun.
async function prepareEntryMenuPair(c,proof,full,tallId,versions,{approved=false,fetcher=fetch,renderMenu=renderSky,assertMain}={}){
 const rev4=versions[0]===14;const target=rev4?/^zs-v(?:14|15)-/:/^zs-v(?:10|11)-/;
 const m=await import('../d1-staging/app-native/rich-menu.mjs');
 if(!approved||c.messaging?.channel!==m.STAGE_CHANNEL||full!==m.STAGE_LIFF||!m.tallIdOk(tallId)||proof?.prior?.active!==true||proof.prior.endpoint!==c.origin+'/d1-app/v1/line/webhook')noGo();
 if(rev4){if(typeof assertMain!=='function'||!/^https:\/\/zenryoku-smash-app-native-business-stage\.[a-z0-9.-]+\.workers\.dev$/.test(c.origin||''))noGo();await assertMain();}
 const token=proof.token,opts={fetcher},prior=await m.discoverCatalog(token,fetcher,{exclusive:true,tallId});
 if((rev4?Object.keys(prior.tabbedV10).length!==24||Object.keys(prior.tabbedV11).length!==24||Object.keys(prior.tabbedV12).length!==24:Object.keys(prior.tabbedV9).length!==24)||versions.some(v=>Object.keys(prior['tabbedV'+v]).length)||await m.menuApi(token,'/user/all/richmenu',{...opts,missing:true})!==null)noGo();
 const aliases=(await m.menuApi(token,'/richmenu/alias/list',opts))?.aliases;
 if(!Array.isArray(aliases)||!(rev4?[10,11,12,...(Object.keys(prior.tabbedV13).length?[13]:[])]:[9]).every(v=>m.tabbedAliasMatches(prior['tabbedV'+v],aliases,v))||prior.ids.length+48>1000||aliases.length+48>1000||aliases.some(a=>target.test(a.richMenuAliasId)))noGo();
 const images={},defs={},hashes={},created={};
 for(const version of versions){
  const tiles=m.tabbedTiles(full,tallId,version);defs[version]=m.tabbedDefinitions(full,tallId,version);created[version]={};
  for(const key of Object.keys(defs[version])){const k=version+':'+m.tabbedImageKey(key);if(!images[k]){images[k]=renderMenu(tiles[key]);checkPng(images[k]);}hashes[version+':'+key]=sha(images[k]);}
 }
 if(rev4)await assertMain();
 for(const version of versions)for(const [key,def] of Object.entries(defs[version])){
  const v=await m.menuApi(token,'/richmenu',{...opts,method:'POST',body:def});
  if(!/^richmenu-[0-9a-f]{32}$/.test(v?.richMenuId||'')||prior.ids.includes(v.richMenuId)||Object.values(created).some(d=>Object.values(d).includes(v.richMenuId)))noGo();
  created[version][key]=v.richMenuId;await m.menuApi(token,'/richmenu/'+v.richMenuId+'/content',{...opts,method:'POST',bytes:images[version+':'+m.tabbedImageKey(key)]});
  if(sha(await m.menuApi(token,'/richmenu/'+v.richMenuId+'/content',opts))!==hashes[version+':'+key])noGo();
 }
 const found=await m.discoverCatalog(token,fetcher,{exclusive:true,tallId});
 const oldCatalog={...found,...Object.fromEntries(versions.map(v=>['tabbedV'+v,{}])),ids:found.ids.filter(id=>prior.ids.includes(id))};const ordered=(a,key)=>a.slice().sort((x,y)=>x[key].localeCompare(y[key]));const canonical=c=>({...c,ids:c.ids.slice().sort()});
 if(!versions.every(v=>m.same(found['tabbedV'+v],created[v]))||!m.same(canonical(oldCatalog),canonical(prior))||found.ids.length!==prior.ids.length+48)noGo();
 if(rev4){const beforeAliases=(await m.menuApi(token,'/richmenu/alias/list',opts))?.aliases;if(!Array.isArray(beforeAliases)||!m.same(ordered(beforeAliases,'richMenuAliasId'),ordered(aliases,'richMenuAliasId'))||await m.menuApi(token,'/user/all/richmenu',{...opts,missing:true})!==null)noGo();await assertMain();}
 for(const version of versions)for(const [key,id] of Object.entries(created[version]))await m.menuApi(token,'/richmenu/alias',{...opts,method:'POST',body:{richMenuAliasId:m.tabAlias(key,version),richMenuId:id}});
 const actual=(await m.menuApi(token,'/richmenu/alias/list',opts))?.aliases;
 if(!Array.isArray(actual)||actual.length!==aliases.length+48||!m.same(ordered(actual.filter(a=>!target.test(a.richMenuAliasId)),'richMenuAliasId'),ordered(aliases,'richMenuAliasId'))||!versions.every(v=>m.tabbedAliasMatches(created[v],actual,v)))noGo();
 if(rev4&&await m.menuApi(token,'/user/all/richmenu',{...opts,missing:true})!==null)noGo();
 return {created:48,images:Object.keys(images).length,linked:0,defaultSet:false};
}
// Fixed catalog versions only. Ordinary deployment never prepares REV4;
// the first-main-push permit below is limited to preparation, not activation.
const prepareEntryMenus=(c,p,f,t,o)=>prepareEntryMenuPair(c,p,f,t,[10,11],o);
const prepareEntryRev4Menus=(c,p,f,t,o)=>prepareEntryMenuPair(c,p,f,t,[14,15],o);
// Fixed first-main-push preparation only. Never a reusable dispatch or retry.
// A separate fixed-target execution decision is required before this merge subject.
const ENTRY_REV4_MENU_MARKER='approved-entry-rev4-menu-20261213';
const ENTRY_REV4_MENU_PARENT='396708542c23ec2cf5b4c7a3ab82b9163ed767b5';
const ENTRY_REV4_MENU_SUBJECT=ENTRY_REV4_MENU_MARKER+': #731 V14/V15 preparation only';
function entryRev4MenuRequest(env,mode,commitText='',now=new Date()){
 if(!menuRenameGuard(env,mode,'ZS_APP_STAGE_ENTRY_REV4_MENU',ENTRY_REV4_MENU_MARKER))return false;
 if(env.GITHUB_WORKFLOW_REF!=='hitoriojisan52/zenryoku-smash-staging/.github/workflows/app-native-business-stage.yml@refs/heads/main'||env.GITHUB_SHA===ENTRY_REV4_MENU_PARENT||env.ZS_RECEIPT_RECOVERY_DIAGNOSE)noGo();
 const split=commitText.indexOf('\n\n'),header=split>=0?commitText.slice(0,split):'',subject=split>=0?commitText.slice(split+2).split('\n')[0]:'';
 if(header.split('\n').filter(l=>l.startsWith('parent ')).join('\n')!=='parent '+ENTRY_REV4_MENU_PARENT||subject!==ENTRY_REV4_MENU_SUBJECT||now.toISOString().slice(0,10)!=='2026-12-13')noGo();
 return true;
}
// The next separately approved activation is bound to the successfully
// completed preparation revision and run. No reusable dispatch or retry.
const ENTRY_REV4_SYNC_MARKER='approved-entry-rev4-sync-20261213';
const ENTRY_REV4_SYNC_PARENT='b38b46b865c49ac55e6150aa1bc5e27ed9fcbb1d';
const ENTRY_REV4_PREP_SHA='1f0f85694f4ccee23a0cfab34cea86ddb6b9d9f1';
const ENTRY_REV4_SYNC_SUBJECT=ENTRY_REV4_SYNC_MARKER+': #731 stage menu synchronization only';
const ENTRY_REV4_PREP_RUN=49069106516;
const ENTRY_REV4_PREP_JOB=150938744042;
function entryRev4SyncRequest(env,mode,commitText='',now=new Date()){
 if(!menuRenameGuard(env,mode,'ZS_APP_STAGE_ENTRY_REV4_SYNC',ENTRY_REV4_SYNC_MARKER))return false;
 if(env.GITHUB_WORKFLOW_REF!=='hitoriojisan52/zenryoku-smash-staging/.github/workflows/app-native-business-stage.yml@refs/heads/main'||env.GITHUB_SHA===ENTRY_REV4_SYNC_PARENT||env.GITHUB_RUN_ID===String(ENTRY_REV4_PREP_RUN)||env.ZS_RECEIPT_RECOVERY_DIAGNOSE)noGo();
 const split=commitText.indexOf('\n\n'),header=split>=0?commitText.slice(0,split):'',subject=split>=0?commitText.slice(split+2).split('\n')[0]:'';
 if(header.split('\n').filter(l=>l.startsWith('parent ')).join('\n')!=='parent '+ENTRY_REV4_SYNC_PARENT||subject!==ENTRY_REV4_SYNC_SUBJECT||now.toISOString().slice(0,10)!=='2026-12-13')noGo();
 return true;
}
function verifyRev4PreparationOutcome(run,jobs){
 if(run?.id!==ENTRY_REV4_PREP_RUN||run.head_sha!==ENTRY_REV4_PREP_SHA||run.repository?.full_name!=='hitoriojisan52/zenryoku-smash-staging'||run.path!=='.github/workflows/app-native-business-stage.yml'||run.event!=='push'||run.head_branch!=='main'||run.run_attempt!==1||run.status!=='completed'||run.conclusion!=='success')noGo();
 const expected={'offline-safety':'success','shared-role-current-inspection':'skipped','quota-preflight':'skipped','receipt-discovery':'skipped','receipt-discovery-key':'skipped','manual-new-business-stage-only':'success'};
 if(!Array.isArray(jobs?.jobs)||jobs.total_count!==6||jobs.jobs.length!==6||new Set(jobs.jobs.map(j=>j.name)).size!==6||jobs.jobs.some(j=>j.run_id!==ENTRY_REV4_PREP_RUN||j.status!=='completed'||!Object.hasOwn(expected,j.name)||j.conclusion!==expected[j.name]))noGo();
 const job=jobs.jobs.find(j=>j.id===ENTRY_REV4_PREP_JOB&&j.name==='manual-new-business-stage-only');
 for(const name of ['Verify current main before any remote action','Verify current D1 daily reserve before ordinary stage update','Dedicated approved stage action'])if(job?.steps?.filter(x=>x.name===name&&x.status==='completed'&&x.conclusion==='success').length!==1)noGo();
 return true;
}
async function verifyRev4PreparationRun(token,fetcher=fetch){
 if(typeof token!=='string'||!/^\S{20,500}$/.test(token))noGo();
 const root='https://api.github.com/repos/hitoriojisan52/zenryoku-smash-staging/actions/runs/'+ENTRY_REV4_PREP_RUN;
 async function get(suffix){let r;try{r=await fetcher(root+suffix,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});if(!r?.ok||r.redirected||r.headers?.get('link')||r.headers?.get('retry-after'))noGo();return await r.json();}catch{noGo();}}
 return verifyRev4PreparationOutcome(await get(''),await get('/jobs?filter=latest&per_page=100'));
}
// Read-only confirmation of the complete, unchanged prepared pair; no
// provider mutation and no assignment. Exact image bytes are checked again
// before activation, using the same 12 generated images as preparation.
async function verifyEntryRev4Prepared(c,proof,full,tallId,{fetcher=fetch,renderMenu=renderSky,assertMain}={}){
 const m=await import('../d1-staging/app-native/rich-menu.mjs');
 if(typeof assertMain!=='function'||c.messaging?.channel!==m.STAGE_CHANNEL||full!==m.STAGE_LIFF||!m.tallIdOk(tallId)||!/^https:\/\/zenryoku-smash-app-native-business-stage\.[a-z0-9.-]+\.workers\.dev$/.test(c.origin||'')||proof?.prior?.active!==true||proof.prior.endpoint!==c.origin+'/d1-app/v1/line/webhook')noGo();
 await assertMain();
 const token=proof.token,opts={fetcher},catalog=await m.discoverCatalog(token,fetcher,{exclusive:true,tallId}),aliases=(await m.menuApi(token,'/richmenu/alias/list',opts))?.aliases;
 const versions=[10,11,12,...(Object.keys(catalog.tabbedV13).length?[13]:[]),14,15];
 if(!Array.isArray(aliases)||new Set(aliases.map(a=>a.richMenuAliasId)).size!==aliases.length||!versions.every(v=>Object.keys(catalog['tabbedV'+v]).length===24&&m.tabbedAliasMatches(catalog['tabbedV'+v],aliases,v))||await m.menuApi(token,'/user/all/richmenu',{...opts,missing:true})!==null)noGo();
 const hashes=new Map();let images=0;
 for(const v of [14,15]){
  const tiles=m.tabbedTiles(full,tallId,v);
  for(const [key,id] of Object.entries(catalog['tabbedV'+v])){
   const k=v+':'+m.tabbedImageKey(key);
   if(!hashes.has(k)){const bytes=renderMenu(tiles[key]);checkPng(bytes);hashes.set(k,sha(bytes));}
   if(sha(await m.menuApi(token,'/richmenu/'+id+'/content',opts))!==hashes.get(k))noGo();
   images++;
  }
 }
 if(images!==48||hashes.size!==12)noGo();
 await assertMain();
 return {definitions:48,images:48,imageKinds:12,aliases:48,defaultSet:false,linked:0};
}
// One-shot read-only inspection after an uncertain menu registration. No user
// lookups, D1, provider menu writes, or retries. Report fixed keys/counts only.
async function readRenameCatalog(token,fetcher=fetch){
 const m=await import('../d1-staging/app-native/rich-menu.mjs'),opts={fetcher};
 // V9-V11 do not use the Tall URI (the V8+ roster opens Full LIFF).
 const tall='2012771887-InspectOnly',defs=Object.fromEntries([9,10,11].map(v=>[v,m.tabbedDefinitions(m.STAGE_LIFF,tall,v)]));
 const list=(await m.menuApi(token,'/richmenu/list',opts))?.richmenus;
 const aliases=(await m.menuApi(token,'/richmenu/alias/list',opts))?.aliases;
 const defaultMenu=await m.menuApi(token,'/user/all/richmenu',{...opts,missing:true});
 if(!Array.isArray(list)||list.length>1000||!Array.isArray(aliases)||aliases.length>1000||list.some(x=>!/^richmenu-[0-9a-f]{32}$/.test(x?.richMenuId||''))||new Set(list.map(x=>x.richMenuId)).size!==list.length||aliases.some(x=>typeof x?.richMenuAliasId!=='string')||new Set(aliases.map(x=>x.richMenuAliasId)).size!==aliases.length)noGo();
 const result={totalMenus:list.length,totalAliases:aliases.length,defaultPresent:defaultMenu!==null,versions:{},imageReadStopped:false},pending=[];
 for(const v of [9,10,11]){
  const detail={definitions:0,exact:0,aliases:0,matchedAliases:0,images:0,missingImages:0,invalidImages:0,imageGroupsDiffer:0,mismatchedKeys:[],missingKeys:[],unmatchedAliasKeys:[],unknownNames:0,unknownAliases:0};
  const expectedNames=new Set(Object.values(defs[v]).map(d=>d.name)),expectedAliases=new Set(Object.keys(defs[v]).map(k=>m.tabAlias(k,v)));
  detail.unknownNames=list.filter(x=>typeof x.name==='string'&&x.name.startsWith('ZS-D1-STAGE-v'+v+'-')&&!expectedNames.has(x.name)).length;
  detail.unknownAliases=aliases.filter(x=>x.richMenuAliasId.startsWith('zs-v'+v+'-')&&!expectedAliases.has(x.richMenuAliasId)).length;
  for(const [key,def] of Object.entries(defs[v])){
   const matches=list.filter(x=>x.name===def.name),alias=aliases.find(a=>a.richMenuAliasId===m.tabAlias(key,v));
   if(alias)detail.aliases++;
   if(matches.length!==1){(matches.length?detail.mismatchedKeys:detail.missingKeys).push(key);if(alias)detail.unmatchedAliasKeys.push(key);continue;}
   detail.definitions++;
   const {richMenuId,...actual}=matches[0],exact=m.same(actual,def);
   if(exact)detail.exact++;else detail.mismatchedKeys.push(key);
   if(alias?.richMenuId===richMenuId)detail.matchedAliases++;else detail.unmatchedAliasKeys.push(key);
   if(v!==9&&exact)pending.push({v,key,id:richMenuId});
  }
  result.versions[v]=detail;
 }
 const groupHashes=new Map(),badGroups=new Set();
 for(const {v,key,id} of pending){
  const d=result.versions[v];let bytes;
  try{bytes=await m.menuApi(token,'/richmenu/'+id+'/content',{...opts,missing:true});}catch{result.imageReadStopped=true;break;}
  if(bytes===null){d.missingImages++;continue;}
  try{checkPng(Buffer.from(bytes));}catch{d.invalidImages++;continue;}
  d.images++;const group=v+':'+m.tabbedImageKey(key),hash=sha(bytes);
  if(groupHashes.has(group)&&groupHashes.get(group)!==hash&&!badGroups.has(group)){badGroups.add(group);d.imageGroupsDiffer++;}
  if(!groupHashes.has(group))groupHashes.set(group,hash);
 }
 return {result,list,aliases,pending};
}
async function inspectRenameCatalog(token,fetcher=fetch){return (await readRenameCatalog(token,fetcher)).result;}
// The failed registration left exactly 48 complete definitions/images and no
// new aliases. Resume only that observed state, never create menus or images.
async function recoverRenameAliases(token,fetcher=fetch,{approved=false,report=()=>{}}={}){
 if(!approved)noGo();
 const m=await import('../d1-staging/app-native/rich-menu.mjs'),opts={fetcher};
 const before=await readRenameCatalog(token,fetcher),r=before.result;
 const exact=v=>{const d=r.versions[v];return d.definitions===24&&d.exact===24&&d.unknownNames===0&&d.unknownAliases===0&&d.mismatchedKeys.length===0&&d.missingKeys.length===0;};
 const newReady=v=>{const d=r.versions[v];return exact(v)&&d.aliases===0&&d.images===24&&d.missingImages===0&&d.invalidImages===0&&d.imageGroupsDiffer===0;};
 if(r.totalMenus!==136||r.totalAliases!==73||r.defaultPresent||r.imageReadStopped||!exact(9)||r.versions[9].matchedAliases!==24||!newReady(10)||!newReady(11)||before.pending.length!==48)noGo();
 const aliases=before.pending.map(({v,key,id})=>({richMenuAliasId:m.tabAlias(key,v),richMenuId:id}));
 if(new Set(aliases.map(a=>a.richMenuAliasId)).size!==48||new Set(aliases.map(a=>a.richMenuId)).size!==48||aliases.some(a=>!/^[a-z0-9_-]{1,32}$/.test(a.richMenuAliasId)))noGo();
 const ordered=(a,key)=>Array.isArray(a)?a.slice().sort((x,y)=>x[key].localeCompare(y[key])):null;
 const witness=async expected=>{
  const current=(await m.menuApi(token,'/richmenu/list',opts))?.richmenus;
  const actual=(await m.menuApi(token,'/richmenu/alias/list',opts))?.aliases;
  const defaultMenu=await m.menuApi(token,'/user/all/richmenu',{...opts,missing:true});
  if(defaultMenu!==null||!m.same(ordered(current,'richMenuId'),ordered(before.list,'richMenuId'))||!m.same(ordered(actual,'richMenuAliasId'),ordered(expected,'richMenuAliasId')))noGo();
 };
 // Compare inventories by ID, not provider response order.
 await witness(before.aliases);report({phase:'preflight',accepted:0});
 let accepted=0;
 for(const alias of aliases){
  // Exactly one attempt per absent alias. On uncertain response stop; don't retry.
  await m.menuApi(token,'/richmenu/alias',{...opts,method:'POST',body:alias});accepted++;
  report({phase:'alias',accepted});
 }
 await witness([...before.aliases,...aliases]);
 return {createdAliases:accepted,menusReused:48,imagesReused:48,oldAliasesRetained:73,defaultSet:false,linked:0};
}
async function inspectRenameMain(env,fetcher=fetch,report=()=>{}){
 const recover=env.ZS_MENU_RENAME_RECOVERY==='approved-menu-rename-alias-recovery-20261130';
 if(recover&&env.ZS_MENU_RENAME_INSPECT||!recover&&env.ZS_MENU_RENAME_RECOVERY)noGo();
 if(env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||!recover&&env.ZS_MENU_RENAME_INSPECT!=='approved-menu-rename-inspect-20261130'||env.ZS_APP_STAGE_MESSAGING_CHANNEL_ID!=='2012782629'||!/^https:\/\/zenryoku-smash-app-native-business-stage\.[a-z0-9.-]+\.workers\.dev$/.test(env.ZS_APP_STAGE_ORIGIN||'')||!/^[a-f0-9]{32}$/i.test(env.ZS_APP_STAGE_MESSAGING_SECRET||''))noGo();
 const c={origin:env.ZS_APP_STAGE_ORIGIN,messaging:{channel:env.ZS_APP_STAGE_MESSAGING_CHANNEL_ID,secret:env.ZS_APP_STAGE_MESSAGING_SECRET}};
 const deadline=AbortSignal.timeout(recover?300000:150000);let calls=0;
 const bounded=async(url,o)=>{
  const u=new URL(url);
  const tokenRequest=url==='https://api.line.me/oauth2/v3/token'&&o.method==='POST';
  const read=o.method==='GET'&&(u.origin==='https://api.line.me'&&['/v2/bot/info','/v2/bot/channel/webhook/endpoint','/v2/bot/richmenu/list','/v2/bot/richmenu/alias/list','/v2/bot/user/all/richmenu'].includes(u.pathname)||u.origin==='https://api-data.line.me'&&/^\/v2\/bot\/richmenu\/richmenu-[0-9a-f]{32}\/content$/.test(u.pathname))&&!u.search&&!u.hash;
  let aliasWrite=false;
  if(recover&&url==='https://api.line.me/v2/bot/richmenu/alias'&&o.method==='POST'){
   const body=JSON.parse(o.body);
   aliasWrite=Object.keys(body).length===2&&/^zs-v(?:10|11)-[a-z0-9-]{1,24}$/.test(body.richMenuAliasId||'')&&/^richmenu-[0-9a-f]{32}$/.test(body.richMenuId||'');
  }
  if(!tokenRequest&&!read&&!aliasWrite||++calls>(recover?108:54)||deadline.aborted)noGo();
  const res=await fetcher(url,{...o,signal:AbortSignal.any([deadline,o.signal])});
  if(aliasWrite&&!res.ok)report({phase:'provider_rejected',status:res.status});
  return res;
 };
 const proof=await require('./app-native-messaging-deploy.cjs').preflight(c,null,bounded);
 if(proof.prior?.active!==true||proof.prior.endpoint!==c.origin+'/d1-app/v1/line/webhook')noGo();
 return recover?recoverRenameAliases(proof.token,bounded,{approved:true,report}):inspectRenameCatalog(proof.token,bounded);
}
if(require.main===module){
 const recovery=!!process.env.ZS_MENU_RENAME_RECOVERY,tag=recovery?'ZS_MENU_RENAME_ALIAS_RECOVERY':'ZS_MENU_RENAME_INSPECT';
 inspectRenameMain(process.env,fetch,p=>console.log(tag+'_PROGRESS: '+JSON.stringify(p))).then(r=>console.log(tag+'_RESULT: '+JSON.stringify(r))).catch(()=>{console.error(tag+'_UNCONFIRMED');process.exitCode=1;});
}
// #898: closed catalog only. Caller must hold the new one-use main permit,
// ordinary quota gate and existing shared stage lock. Never replay a partial write.
async function prepareAttendanceMenus(c,proof,full,tallId,{approved=false,fetcher=fetch,renderMenu=renderSky,assertMain}={}){
 const m=await import('../d1-staging/app-native/rich-menu.mjs');
 if(!approved||typeof assertMain!=='function'||c.messaging?.channel!==m.STAGE_CHANNEL||full!==m.STAGE_LIFF||!m.tallIdOk(tallId)||!/^https:\/\/zenryoku-smash-app-native-business-stage\.[a-z0-9.-]+\.workers\.dev$/.test(c.origin||'')||proof?.prior?.active!==true||proof.prior.endpoint!==c.origin+'/d1-app/v1/line/webhook')noGo();
 const token=proof.token,opts={fetcher},prior=await m.discoverCatalog(token,fetcher,{exclusive:true,tallId});
 const aliases=(await m.menuApi(token,'/richmenu/alias/list',opts))?.aliases;
 const ordered=(rows,key)=>rows.slice().sort((a,b)=>a[key].localeCompare(b[key]));
 if(Object.keys(prior.tabbedV10).length!==24||Object.keys(prior.tabbedV11).length!==24||Object.keys(prior.tabbedV12).length||!m.tabbedAliasMatches(prior.tabbedV10,aliases,10)||!m.tabbedAliasMatches(prior.tabbedV11,aliases,11)||prior.ids.length+24>1000||aliases.length+24>1000||aliases.some(a=>a.richMenuAliasId.startsWith('zs-v12-'))||await m.menuApi(token,'/user/all/richmenu',{...opts,missing:true})!==null)noGo();
 const tiles=m.tabbedTiles(full,tallId,12),defs=m.tabbedDefinitions(full,tallId,12),images={},created={};
 if(Object.keys(defs).length!==24)noGo();
 for(const key of Object.keys(defs)){
  const group=m.tabbedImageKey(key);
  if(!images[group]){images[group]=renderMenu(tiles[key]);checkPng(images[group]);}
 }
 if(Object.keys(images).length!==6)noGo();
 // Verify the unchanged provider inventory again immediately before any write.
 const sameCatalog=(a,b)=>m.same({...a,ids:a.ids.slice().sort()},{...b,ids:b.ids.slice().sort()});
 const readAliases=async()=>{const rows=(await m.menuApi(token,'/richmenu/alias/list',opts))?.aliases;if(!Array.isArray(rows)||rows.some(a=>typeof a?.richMenuAliasId!=='string')||new Set(rows.map(a=>a.richMenuAliasId)).size!==rows.length)noGo();return rows;};
 if(!sameCatalog(await m.discoverCatalog(token,fetcher,{exclusive:true,tallId}),prior)||!m.same(ordered(await readAliases(),'richMenuAliasId'),ordered(aliases,'richMenuAliasId'))||await m.menuApi(token,'/user/all/richmenu',{...opts,missing:true})!==null)noGo();
 await assertMain();
 for(const [key,def] of Object.entries(defs)){
  const v=await m.menuApi(token,'/richmenu',{...opts,method:'POST',body:def});
  if(!/^richmenu-[0-9a-f]{32}$/.test(v?.richMenuId||'')||prior.ids.includes(v.richMenuId)||Object.values(created).includes(v.richMenuId))noGo();
  created[key]=v.richMenuId;
  const bytes=images[m.tabbedImageKey(key)];
  await m.menuApi(token,'/richmenu/'+v.richMenuId+'/content',{...opts,method:'POST',bytes});
  if(sha(await m.menuApi(token,'/richmenu/'+v.richMenuId+'/content',opts))!==sha(bytes))noGo();
 }
 const found=await m.discoverCatalog(token,fetcher,{exclusive:true,tallId});
 if(!m.same(found.tabbedV12,created)||found.ids.length!==prior.ids.length+24||!sameCatalog({...found,tabbedV12:{},ids:found.ids.filter(id=>prior.ids.includes(id))},prior)||!m.same(ordered(await readAliases(),'richMenuAliasId'),ordered(aliases,'richMenuAliasId'))||await m.menuApi(token,'/user/all/richmenu',{...opts,missing:true})!==null)noGo();
 // Only create absent aliases, one attempt each. No retry, default or user links.
 const added=Object.entries(created).map(([key,id])=>({richMenuAliasId:m.tabAlias(key,12),richMenuId:id}));
 if(added.some(a=>!/^[a-z0-9_-]{1,32}$/.test(a.richMenuAliasId)))noGo();
 await assertMain();
 for(const alias of added)await m.menuApi(token,'/richmenu/alias',{...opts,method:'POST',body:alias});
 const actual=await readAliases();
 if(!m.same(ordered(actual,'richMenuAliasId'),ordered([...aliases,...added],'richMenuAliasId'))||!m.tabbedAliasMatches(created,actual,12)||await m.menuApi(token,'/user/all/richmenu',{...opts,missing:true})!==null)noGo();
 return {created:24,images:6,aliases:24,linked:0,defaultSet:false};
}
module.exports={ATTENDANCE_MENU_MARKER,attendanceRenameRequest,verifiedAttendanceStop,verifyAttendanceResume,prepareAttendanceMenus,recoverRenameAliases,inspectRenameCatalog,inspectRenameMain,renameRequest,prepareEntryMenus,prepareEntryRev4Menus,ENTRY_REV4_MENU_MARKER,entryRev4MenuRequest,ENTRY_REV4_SYNC_MARKER,entryRev4SyncRequest,verifyRev4PreparationOutcome,verifyRev4PreparationRun,verifyEntryRev4Prepared,provisionRegistrationSky,renderSky,renderV4Menu,renderA48Menu,prepareV9,linkV9,prepareV8,linkV8,prepareV7,linkV7,prepareV6,linkV6,render,provision,prepareV2,linkV2,prepareV3,linkV3,prepareV4,linkV4,prepareV5,linkV5,checkPng};
