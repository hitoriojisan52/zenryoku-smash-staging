'use strict';
const assert=require('node:assert/strict');
const {renderV4}=require('../scripts/app-native-rich-menu-v4.cjs');
module.exports=async()=>{
 const {v4Catalog,v4Selection,v4AliasesMatch}=await import('../d1-staging/app-native/rich-menu-v4.mjs');
 const envs=[['stage','2012771887-50YzlwL5','2013279510-9W7sLmMY'],['production','2012934945-MPGHJQwN','2013279512-kzr4aCR2']];
 for(const [environment,full,mini] of envs)for(const tournament of [false,true])for(const [profilePublic,gachaPublic] of [[false,false],[true,false],[true,true]]){
  const c=v4Catalog({environment,full,tournament,profilePublic,gachaPublic});
  assert.equal(Object.keys(c.tiles).length,24);const ids={},aliases=[];let index=0;
  for(const [key,tiles] of Object.entries(c.tiles)){
   assert.equal(tiles[0].action.uri,'https://miniapp.line.me/'+mini);
   assert.equal(tiles[0].bounds.height,160);
   const [role,hidden,tab]=key.split('-');
   const roleTabs=tiles.filter(t=>t.tab);assert.equal(roleTabs.length,{member:1,manager:2,admin:3}[role]);
   assert.equal(roleTabs.filter(t=>t.selected).length,1);assert.ok(roleTabs.every(t=>t.bounds.y===160&&t.bounds.height===100));
   const labels=tiles.map(t=>t.label);
   assert.equal(labels.includes('大会エントリー'),tournament);
   assert.equal(labels.includes('マイ☆スマッシュ'),tab==='member'&&hidden==='h'&&profilePublic);
   assert.equal(labels.includes('全力ガチャ'),tab==='member'&&hidden==='h'&&gachaPublic);
   assert.equal(tiles.reduce((sum,t)=>sum+t.bounds.width*t.bounds.height,0),1200*810);
   assert.deepEqual(c.definitions[key].areas,tiles.map(({bounds,action})=>({bounds,action})));
   assert.ok(c.aliases[key].length<=32);
   for(let i=0;i<tiles.length;i++){
    const {bounds:a,action}=tiles[i];assert.ok(a.x>=0&&a.y>=0&&a.width>0&&a.height>0&&a.x+a.width<=1200&&a.y+a.height<=810);
    for(const {bounds:b} of tiles.slice(i+1))assert.ok(a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y);
    if(action.type==='richmenuswitch')assert.ok(Object.values(c.aliases).includes(action.richMenuAliasId)&&action.richMenuAliasId.includes(role+'-'+hidden+'-'));
    if(action.type==='uri'&&i!==0)assert.ok(action.uri.startsWith('https://liff.line.me/'+full+'?entry='));
   }
   if(tab==='manager')assert.ok(['集金管理','全体収支管理表','立替精算','参加者管理','対戦表操作','その他管理機能'].every(l=>labels.includes(l)));
   if(tab==='admin')assert.ok(['練習日程マスタ','ビジター管理','利用者情報','大会管理','その他管理機能'].every(l=>labels.includes(l)));
   if(hidden==='h'&&tab==='member'&&key.endsWith('-4'))assert.equal(roleTabs[0].action.uri,'https://liff.line.me/'+full+'?entry=mySmash');
   if(!profilePublic&&tab==='member')assert.ok(!labels.includes('マイ☆スマッシュ'));
   ids[key]='richmenu-'+(++index).toString(16).padStart(32,'0');aliases.push({richMenuId:ids[key],richMenuAliasId:c.aliases[key]});
  }
  assert.equal(v4Selection(c,{role:'member',hidden:false,previous:'admin-h-admin'}),'member-n-member-0');
  assert.equal(v4Selection(c,{role:'admin',hidden:true,previous:'admin-h-manager'}),'admin-h-manager');
  assert.ok(v4AliasesMatch(c,ids,aliases));assert.ok(!v4AliasesMatch(c,ids,aliases.slice(1)));assert.ok(!v4AliasesMatch(c,ids,[...aliases,aliases[0]]));
  if(profilePublic&&gachaPublic)for(const key of ['member-h-member-0','manager-h-manager','admin-h-admin']){
   const html=renderV4(c.tiles[key]);assert.match(html,/font-size:28px/);assert.match(html,/font-size:61px/);assert.match(html,/class="brand-sub">総合メニュー/);
   if(key==='member-h-member-0')assert.ok(html.includes('v4-profile')&&html.includes('v4-gacha'));
  }
 }
 assert.throws(()=>v4Catalog({environment:'production',full:envs[0][1],tournament:false,profilePublic:true,gachaPublic:true}));
 assert.throws(()=>v4Catalog({environment:'stage',full:envs[0][1],tournament:false,profilePublic:false,gachaPublic:true}));
 assert.throws(()=>v4Catalog({environment:'toString',tournament:false,profilePublic:false,gachaPublic:false}));
 await require('./check-rich-menu-a48.cjs')();
 console.log('#1221 V4 immutable catalogs: 288 definitions, complete geometry, env-specific URI, role and reward gates, five-tap, alias and rollback selection PASS');
};
if(require.main===module)module.exports().catch(e=>{console.error(e);process.exitCode=1});
