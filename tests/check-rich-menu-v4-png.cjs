'use strict';
// Test the actual provider-ready PNG renderer, not a browser layout surrogate
// or a fake PNG header. No external provider/LINE/CF/DB access.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {renderV4Menu,checkPng}=require('../scripts/app-native-rich-menu-deploy.cjs'),{renderV4}=require('../scripts/app-native-rich-menu-v4.cjs');
(async()=>{
 const {v4Catalog}=await import('../d1-staging/app-native/rich-menu-v4.mjs');
 const cache=new Map(),sizes=[];
 // Include all supported feature variants and tournament states. Identical
 // HTML is rendered exactly once; current fixture has 24 unique images.
 for(const tournament of [false,true])for(const [profilePublic,gachaPublic] of [[true,true],[true,false],[false,false]]){
  const c=v4Catalog({environment:'stage',full:'2012771887-50YzlwL5',tournament,profilePublic,gachaPublic});
  for(const [key,tiles] of Object.entries(c.tiles)){
   const digest=crypto.createHash('sha256').update(renderV4(tiles)).digest('hex');
   if(cache.has(digest))continue;
   console.log('V4_PNG_RENDER_START '+JSON.stringify({version:c.version,profilePublic,gachaPublic,key}));
   const start=Date.now(),png=renderV4Menu(tiles);checkPng(png);if(process.env.ZS_V4_STRICT_PIXEL_PREFLIGHT==='true')assert.equal(require('../scripts/app-native-stage-v4-strict-pixels.cjs').exactPixels(png,png),'MATCH');cache.set(digest,true);sizes.push(png.length);
   console.log('V4_PNG_RENDER_OK '+JSON.stringify({bytes:png.length,ms:Date.now()-start}));
  }
 }
 assert.equal(cache.size,24);console.log('V4_PNG_RENDER_RESULT '+JSON.stringify({unique:cache.size,maxBytes:Math.max(...sizes),width:1200,height:810,providerAccess:false}));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
