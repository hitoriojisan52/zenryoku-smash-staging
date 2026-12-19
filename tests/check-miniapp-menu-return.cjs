'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
const {installReturn}=require('../scripts/app-native-miniapp-menu-stage.cjs');
const home='/d1-app/miniapp-menu',dest='/d1-app/liff/live.html?screen=ledger';
function browser({ref=home,origin='https://stage.example',target=dest,until=Date.now()+1000,state=null}={}){
 const marker=JSON.stringify({target,until}),replaced=[];
 const w={location:{origin,pathname:'/d1-app/liff/live.html',search:'?screen=ledger',replace:v=>replaced.push(v)},
 document:{referrer:ref.startsWith('/')?origin+ref:ref},history:{state,replaceState(s){this.state=s}},
 sessionStorage:{x:marker,getItem(){return this.x},removeItem(){this.x=null}}};
 vm.runInNewContext(installReturn,{window:w,Date,URL});
 return {w,replaced};
}
let {w,replaced}=browser();assert.equal(w.SMMiniMenuReturn(),true);assert.deepEqual(replaced,[home]);assert.equal(w.SMMiniMenuReturn(),false);
for(const opts of [{ref:'https://other.example'+home},{ref:''},{target:'/d1-app/liff/access.html'},{until:Date.now()-1}]){
 const bad=browser(opts);assert.equal(bad.w.SMMiniMenuReturn(),false);assert.deepEqual(bad.replaced,[]);
}
let fresh=browser({ref:'',state:{zsMiniAppTarget:dest}});assert.equal(fresh.w.SMMiniMenuReturn(),true);
console.log('Mini App return: exact origin/path, refresh, expiry, one-time marker passed');
