// Offline geometry regression; existing catalogs remain deployable unchanged.
import assert from 'node:assert/strict';
import {tabbedTiles,tabbedDefinitions,tabAlias,tabKey} from '../d1-staging/app-native/rich-menu-tabs.mjs';
const full='1234567890-FullTest',tall='1234567890-TallTest',tiles=tabbedTiles(full,tall,13),normal=tabbedTiles(full,tall,12);
assert.equal(Object.keys(tiles).length,24);
for(const [key,list] of Object.entries(tiles)){
 const bands=list.filter(t=>t.label==='大会エントリー');assert.equal(bands.length,1);
 assert.deepEqual(bands[0].bounds,{x:0,y:150,width:1200,height:120});
 assert.equal(bands[0].action.uri,'https://liff.line.me/'+full+'?entry=tournamentEntry');
 assert.equal(list.reduce((n,t)=>n+t.bounds.width*t.bounds.height,0),1200*810);
 for(const [i,t] of list.entries()){const a=t.bounds;assert(a.x>=0&&a.y>=0&&a.x+a.width<=1200&&a.y+a.height<=810);for(const u of list.slice(0,i)){const b=u.bounds;assert(a.x>=b.x+b.width||b.x>=a.x+a.width||a.y>=b.y+b.height||b.y>=a.y+a.height);}}
 assert.deepEqual(list.filter(t=>!t.tab&&t.label!=='大会エントリー').map(t=>[t.label,t.action]),normal[key].filter(t=>!t.tab).map(t=>[t.label,t.action]));
 assert.deepEqual(list.filter(t=>t.tab).map(t=>[t.label,t.bounds,t.selected]),normal[key].filter(t=>t.tab).map(t=>[t.label,t.bounds,t.selected]));
}
const hidden=tiles[tabKey('admin',true,'member',4)];assert(hidden.find(t=>t.tab&&t.selected).action.uri.endsWith('?entry=mySmash'));
assert.equal(tabAlias(tabKey('admin',false,'admin'),13),'zs-v13-admin-n-admin');
assert.equal(Object.keys(tabbedDefinitions(full,tall,13)).length,24);
console.log('PASS #731 open menu: 24 layouts, full-width constant band, no overlap, existing actions and five-tap navigation');

const closed4=tabbedTiles(full,tall,14),open4=tabbedTiles(full,tall,15);
for(const [version,menus] of [[14,closed4],[15,open4]]) {
 assert.equal(Object.keys(menus).length,24);
 for(const [key,list] of Object.entries(menus)){
  const manage=list.filter(t=>t.label==='大会管理'),isAdmin=key.endsWith('-admin');
  assert.equal(manage.length,+isAdmin);assert.equal(list.filter(t=>t.label==='大会エントリー').length,+(version===15));
  if(isAdmin){assert.deepEqual(manage[0].bounds,{x:400,y:version===15?540:480,width:400,height:version===15?270:330});assert.equal(manage[0].action.uri,'https://liff.line.me/'+full+'?entry=tournamentEntry&view=manage');}
  const previous=(version===15?tiles:normal)[key];
  assert.deepEqual(list.filter(t=>!t.tab&&t.label!=='大会管理').map(t=>[t.label,t.action]),previous.filter(t=>!t.tab).map(t=>[t.label,t.action]));
  assert.equal(list.reduce((n,t)=>n+t.bounds.width*t.bounds.height,0),1200*810);
  for(const [i,t] of list.entries()){const a=t.bounds;assert(a.x>=0&&a.y>=0&&a.x+a.width<=1200&&a.y+a.height<=810);for(const u of list.slice(0,i)){const b=u.bounds;assert(a.x>=b.x+b.width||b.x>=a.x+a.width||a.y>=b.y+b.height||b.y>=a.y+a.height);}}
 }
}
assert.equal(tabAlias(tabKey('admin',false,'admin'),14),'zs-v14-admin-n-admin');
assert.equal(tabAlias(tabKey('admin',false,'admin'),15),'zs-v15-admin-n-admin');
console.log('PASS REV4 V14/V15 immutable layouts: 48 variants, admin management always, entry band only while open, no overlap, old actions unchanged');
