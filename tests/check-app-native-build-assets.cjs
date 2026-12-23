'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
const {buildAssetDeclarations}=require('../scripts/app-native-build-assets.cjs');
const assets={'live.html':'日本語\n"quoted"','image.webp':'YWJj','d1-live-transport.js':'location.origin!=="https://fixture.invalid"'};
const initialOverrides={'image.webp':'b2xk'},tags={'image.webp':'"digest"'};
for(const buildInfo of [null,{revision:'a'.repeat(40),builtAt:'2026-12-07T00:00:00.000Z'}]){
 const oldStage='const legacyAssets='+JSON.stringify(assets)+';\nconst nrInitialAssetOverrides='+JSON.stringify(initialOverrides)+';\nconst nrImageEtags='+JSON.stringify(tags)+';\nconst buildInfo='+JSON.stringify(buildInfo)+';\n';
 const oldProduction='const legacyAssets='+JSON.stringify(assets)+';\nconst nrInitialAssetOverrides='+JSON.stringify(initialOverrides)+';\nconst nrImageEtags='+JSON.stringify(tags)+';\nconst buildInfo='+JSON.stringify(buildInfo)+';\n';
 const actual=buildAssetDeclarations(assets,initialOverrides,tags,buildInfo);
 assert.equal(actual,oldStage);assert.equal(actual,oldProduction);
 assert.equal(vm.runInNewContext(actual+'JSON.stringify({legacyAssets,nrInitialAssetOverrides,nrImageEtags,buildInfo})'),JSON.stringify({legacyAssets:assets,nrInitialAssetOverrides:initialOverrides,nrImageEtags:tags,buildInfo}));
}
console.log('D-mode shared build asset declarations: both legacy byte contracts and fixture values PASS');

const path=require('node:path'),fs=require('node:fs');
const {stageMenuAssets,stageLinkOnlyMenuAssets}=require('../scripts/app-native-miniapp-menu-stage.cjs');
const root=path.resolve(__dirname,'..'),source=stageMenuAssets(root),link=stageLinkOnlyMenuAssets(root);
const script=link['miniapp-menu.js'], css=link['miniapp-menu.css'];
assert.deepEqual(Object.keys(source),Object.keys(link));
for(const name of Object.keys(source).filter(n=>!['miniapp-menu.js','miniapp-menu.css'].includes(n)))assert.equal(link[name],source[name],name);
new vm.Script(script);
assert.match(source['miniapp-menu.js'],/createShortcutOnHomeScreen/);
assert.doesNotMatch(script,/ホーム画面に追加|createShortcutOnHomeScreen|2013279511|2013279512/);
assert.match(script,/liffId:'2013279510-9W7sLmMY'/);
assert.match(script,/actions.append\(share\);/);
assert.match(css,/#app \.v8-menu-actions\{display:grid;grid-template-columns:minmax\(0,1fr\)/);
for(const marker of ["request('challenge',{})","request('exchange',{challenge,idToken,accessToken})","request('launch',{entry:id})"])assert.ok(script.includes(marker),marker);
assert.match(fs.readFileSync(path.join(root,'scripts/app-native-business-stage.cjs'),'utf8'),/const miniMenuAssets=miniMenuStage\.stageLinkOnlyMenuAssets\(ROOT\);/);
const share=script.slice(script.indexOf(' async function shareMenu'),script.indexOf(' function practiceCard'));
assert.ok(share.startsWith(' async function shareMenu'));
let calls=0,notice='';
const url=script.match(/menuUrl='([^']+)'/)[1], official=script.match(/officialLineUrl='([^']+)'/)[1];
assert.equal(official,'https://lin.ee/sakOg0H');assert.doesNotMatch(script,/9nA6uR8/);
function invoke(available){
 return vm.runInNewContext('let shareBusy=false;const menuUrl='+JSON.stringify(url)+',officialLineUrl='+JSON.stringify(official)+';'+share+'shareMenu()',{
  window:{liff:{isApiAvailable:()=>available,shareTargetPicker:msg=>{
   calls++;
   assert.equal(msg[0].contents.size,'mega');
   // The real attendance/tournament message headers are the canonical design.
   for(const filename of ['d1-local-ui.js','tournament-entry-candidate.html']){
    const existing=fs.readFileSync(path.join(root,'d1-staging/app-native',filename),'utf8');
    const header=existing.match(/header:(\{type:'box',layout:'vertical',backgroundColor:'#102B49'[^\n]+\}),\n\s+body:/);
    assert.ok(header,filename);
    assert.equal(JSON.stringify(msg[0].contents.header),JSON.stringify(vm.runInNewContext('('+header[1]+')')),filename);
   }
   assert.equal(msg[0].contents.footer.contents[0].action.uri,'https://miniapp.line.me/2013279510-9W7sLmMY');
   assert.equal(msg[0].contents.body.contents[0].text,'総合メニュー');
   assert.equal(msg[0].contents.body.contents[1].text,'全力☆スマッシュの総合メニューを開けます。');
   assert.equal(msg[0].contents.footer.contents[0].action.label,'総合メニューを開く');
   assert.equal(msg[0].contents.footer.contents.length,2);
   assert.equal(msg[0].contents.footer.contents[1].action.label,'公式LINEはこちら');
   assert.equal(msg[0].contents.footer.contents[1].action.uri,'https://lin.ee/sakOg0H');
  }}},notice:text=>{notice=text;}
 });
}
(async()=>{
 await invoke(true);assert.equal(calls,1);
 await invoke(false);assert.equal(calls,1);assert.match(notice,/ご利用いただけません/);
 await require('./check-rich-menu-v4.cjs')();
 await import('./check-rich-menu-v4-publication.mjs');
 await require('./check-rich-menu-v4-registration.cjs')();
 console.log('#1170 staging link-only menu: Developing ID, one share button, ordinary stage gates retained; no LINE calls');
})().catch(e=>{console.error(e);process.exitCode=1});
