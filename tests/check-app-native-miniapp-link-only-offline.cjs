'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {projectLinkOnlyMenu}=require('../scripts/app-native-miniapp-link-only-offline.cjs');
const read=name=>fs.readFileSync(path.join(__dirname,'../d1-staging/app-native',name),'utf8');
const source={script:read('miniapp-menu.js'),css:read('miniapp-menu.css')};
const result=projectLinkOnlyMenu(source);
new vm.Script(result.script);
assert.match(source.script,/ホーム画面に追加/);
assert.match(source.css,/minmax\(0,3fr\) minmax\(0,1fr\)/);
assert.doesNotMatch(result.script,/ホーム画面に追加|createShortcutOnHomeScreen|2013279510|2013279511/);
assert.match(result.script,/liffId:'2013279512-kzr4aCR2'/);
assert.match(result.script,/actions.append\(share\);/);
assert.match(result.css,/#app \.v8-menu-actions\{display:grid;grid-template-columns:minmax\(0,1fr\)/);
assert.match(result.script,/credentials:'same-origin'/);
assert.match(result.script,/request\('exchange',\{challenge,idToken,accessToken\}\)/);
assert.match(result.script,/request\('launch',\{entry:id\}\)/);
for(const input of [{...source,script:source.script+'\n'+source.script},{...source,script:source.script.replace('actions.append(shortcut,share);','actions.append(share);')},{...source,css:''}])
 assert.throws(()=>projectLinkOnlyMenu(input),/MINIAPP_LINK_/);
const src=result.script;
const share=src.slice(src.indexOf(' async function shareMenu'),src.indexOf(' function practiceCard'));
let messages,calls=0, notice='';
const menuUrl=src.match(/menuUrl='([^']+)'/)[1], officialLineUrl=src.match(/officialLineUrl='([^']+)'/)[1];
assert.equal(officialLineUrl,'https://lin.ee/9nA6uR8');assert.doesNotMatch(src,/sakOg0H/);
assert.equal(menuUrl,'https://miniapp.line.me/2013279512-kzr4aCR2');
function exercise(available){
 return vm.runInNewContext("let shareBusy=false; const menuUrl="+JSON.stringify(menuUrl)+",officialLineUrl="+JSON.stringify(officialLineUrl)+";"+share+'shareMenu()',{
  window:{liff:{isApiAvailable:()=>available,shareTargetPicker:m=>{calls++;messages=m;}}},notice:x=>{notice=x;}
 });
}
(async()=>{
 await exercise(true);
 assert.equal(calls,1);
 assert.equal(messages[0].contents.footer.contents[0].action.uri,menuUrl);
 assert.equal(messages[0].contents.size,'mega');
 assert.equal(messages[0].contents.header.backgroundColor,'#102B49');
 assert.equal(messages[0].contents.header.paddingAll,'16px');
 assert.equal(messages[0].contents.header.contents[0].text,'ZENRYOKU SMASH');
 assert.equal(messages[0].contents.header.contents[1].text,'🏸 全力☆スマッシュ');
 assert.notEqual(messages[0].contents.footer.contents[0].action.uri,'https://miniapp.line.me/2013279510-9W7sLmMY');

 assert.equal(messages[0].contents.body.contents[0].text,'総合メニュー');
 assert.equal(messages[0].contents.body.contents[1].text,'全力☆スマッシュの総合メニューを開けます。');
 assert.equal(messages[0].contents.footer.contents[0].action.label,'総合メニューを開く');
 assert.equal(messages[0].contents.footer.contents.length,2);
 assert.equal(messages[0].contents.footer.contents[1].action.label,'公式LINEはこちら');
 assert.equal(messages[0].contents.footer.contents[1].action.uri,'https://lin.ee/9nA6uR8');
 await exercise(false);assert.equal(calls,1);assert.match(notice,/ご利用いただけません/);
 console.log('#1170 offline projection: fixed public URL and ID, no shortcut, unchanged auth/navigation, share mock, fail-closed source drift');
})().catch(e=>{console.error(e);process.exitCode=1});
