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
