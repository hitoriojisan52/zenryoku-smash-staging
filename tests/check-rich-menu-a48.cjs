'use strict';
const assert=require('node:assert/strict');
const {renderA48}=require('../scripts/app-native-rich-menu-a48.cjs');
module.exports=async()=>{
 const {a48Catalog,a48Selection}=await import('../d1-staging/app-native/rich-menu-a48.mjs');
 const {v4Catalog}=await import('../d1-staging/app-native/rich-menu-v4.mjs');
 let count=0;
 for(const [environment,full] of [['stage','2012771887-50YzlwL5'],['production','2012934945-MPGHJQwN']])for(const tournament of [false,true])for(const [profilePublic,gachaPublic] of [[false,false],[true,false],[true,true]]){
  const input={environment,full,tournament,profilePublic,gachaPublic},old=v4Catalog(input),c=a48Catalog(input);
  assert.equal(c.version,tournament?19:18);assert.equal(Object.keys(c.tiles).length,12);
  for(const [key,tiles] of Object.entries(c.tiles)){
   count++;const member=key.startsWith('member-'),[role,hidden,tab]=key.split('-');
   assert.deepEqual(c.definitions[key].areas,tiles.map(({bounds,action})=>({bounds,action})));
   assert.equal(tiles[0].bounds.height,128);assert.equal(tiles[0].action.uri,old.tiles[key][0].action.uri);
   assert.equal(tiles.filter(t=>t.tab).length,member?0:role==='manager'?2:3);
   assert.ok(tiles.filter(t=>t.tab).every(t=>t.bounds.y===128&&t.bounds.height===96));
   assert.equal(tiles.some(t=>t.kind==='event'),tournament);
   const expected=old.tiles[key].filter(t=>!(member&&t.tab));
   assert.deepEqual(tiles.map(t=>t.label),expected.map(t=>t.label));
   assert.equal(tiles.reduce((n,t)=>n+t.bounds.width*t.bounds.height,0),1200*810);
   for(let i=0;i<tiles.length;i++){
    const t=tiles[i],a=t.bounds;assert.ok(a.x>=0&&a.y>=0&&a.width>0&&a.height>0&&a.x+a.width<=1200&&a.y+a.height<=810);
    for(const b of tiles.slice(i+1).map(x=>x.bounds))assert.ok(a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y);
    if(t.kind&&t.kind!=='brand')assert.equal(a.height,96);
    if(t.tab&&t.selected)assert.equal(t.action.type,'postback');
    if(t.action.type==='richmenuswitch')assert.ok(Object.values(c.aliases).includes(t.action.richMenuAliasId));
    if(!t.tab&&t.action.type==='uri')assert.equal(t.action.uri,expected[i].action.uri);
    if(t.ordinaryArt){const b=expected[i].bounds;let size=b.width>=600?104:86;if(b.height===230)size=148;if(b.y===490)size=116;if(b.y===545)size=76;assert.equal(t.ordinaryArt,size+(member?32:0));}
   }
   assert.equal(a48Selection(c,{role,hidden:hidden==='h',previous:role+'-'+hidden+'-member-4'}),role+'-'+hidden+'-member-0');
   const html=renderA48(tiles);assert.match(html,/スマッシュ アプリ/);assert.match(html,/font-size:48px/);assert.doesNotMatch(html,/募集中の大会を確認/);
  }
 }
 const {inspectA48,planA48Registration,selectA48}=await import('../d1-staging/app-native/rich-menu-a48-publication.mjs');
 const args={environment:'stage',full:'2012771887-50YzlwL5',profilePublic:true,gachaPublic:true,menus:[],aliases:[],defaultId:null};
 assert.equal(planA48Registration({...args,tournament:false}).entries.length,12);
 let n=0;
 for(const tournament of [false,true]){
  const c=a48Catalog({...args,tournament});
  for(const [k,d] of Object.entries(c.definitions)){const id='richmenu-'+(++n).toString(16).padStart(32,'0');args.menus.push({...d,richMenuId:id});args.aliases.push({richMenuId:id,richMenuAliasId:c.aliases[k]});}
 }
 const r=inspectA48(args);assert.equal(r.pairReady,true);assert.equal(r.known.size,24);
 assert.equal(planA48Registration({...args,tournament:false}).mode,'verify_existing');
 assert.throws(()=>planA48Registration({...args,tournament:false,aliases:args.aliases.slice(1)}));
 assert.throws(()=>inspectA48({...args,menus:[...args.menus,{...args.menus[0],richMenuId:'richmenu-'+('f'.repeat(32))}]}));
 const prior='richmenu-'+('a'.repeat(32));const sel={enabled:true,tournament:true,role:'member',hidden:true,current:prior,priorIds:[prior],previous:'member-h-member-4'};
 assert.equal(selectA48(r,sel).key,'member-h-member-0');assert.equal(selectA48(r,{...sel,enabled:false}).action,'existing_verified_catalog');
 assert.equal(selectA48(r,{...sel,current:null}).action,'preserve');
 assert.throws(()=>selectA48(inspectA48({...args,aliases:args.aliases.slice(1)}),sel));
 console.log('#1249 A48 offline: '+count+' variants; bounds, routes, tabs, no hidden five-tap, immutable old catalog PASS');
};
if(require.main===module)module.exports().catch(e=>{console.error(e);process.exitCode=1});
