'use strict';
// Shared offline input for the existing staging and production Worker builds.
// No environment selection, deployment, credential or release authority here.
function prepareBuildAssets(root){
 const {legacyAssets}=require('./app-native-legacy-assets.cjs');
 const {prepareNrDelivery}=require('./my-smash-nr-delivery.cjs');
 return prepareNrDelivery(root,legacyAssets(root));
}
function buildAssetDeclarations(assets,initialOverrides,nrImageEtags,buildInfo){
 return 'const legacyAssets='+JSON.stringify(assets)+';\nconst nrInitialAssetOverrides='+JSON.stringify(initialOverrides)+';\nconst nrImageEtags='+JSON.stringify(nrImageEtags)+';\nconst buildInfo='+JSON.stringify(buildInfo)+';\n';
}
module.exports={prepareBuildAssets,buildAssetDeclarations};
