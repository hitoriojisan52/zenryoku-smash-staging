'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
const {installReturn}=require('../scripts/app-native-miniapp-menu-stage.cjs');
const home='/d1-app/miniapp-menu',dest='/d1-app/liff/live.html?screen=ledger';
function browser({ref=home,origin='https://stage.example',target=dest,until=Date.now()+1000,state=null,search='?screen=ledger'}={}){
 const marker=JSON.stringify({target,until}),replaced=[];
 const w={location:{origin,pathname:'/d1-app/liff/live.html',search,replace:v=>replaced.push(v)},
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

for(const search of ['?liff.hback=2&screen=ledger','?screen=ledger&liff.hback=2']){
 const first=browser({search});assert.equal(first.w.SMMiniMenuReturn(),true);
 assert.deepEqual(first.replaced,[home]);
}
for(const search of ['?screen=ledger&liff.hback=2&liff.hback=3','?screen=ledger&liff.hback=no','?screen=ledger&liff.hback=2&']){
 assert.equal(browser({search}).w.SMMiniMenuReturn(),false);
}

const profile='/d1-app/liff/my-smash.html',gacha='/d1-app/liff/my-smash-gacha.html';
function pathBrowser({path=gacha,search='',ref='',rootTarget=null,initial={},state=null,line=true}={}){
 const storage={...initial},replaced=[],closed=[];
 if(rootTarget)storage['zs-miniapp-nav-v1']=JSON.stringify({target:rootTarget,until:Date.now()+10000});
 const status={hidden:true};
 const w={location:{origin:'https://stage.example',pathname:path,search,replace:x=>replaced.push(x)},
 document:{referrer:ref.startsWith('/')?'https://stage.example'+ref:ref,getElementById:id=>id==='smashStandaloneClosed'?status:null},
 history:{state,replaceState(v){this.state=v}},
 sessionStorage:{getItem(k){return storage[k]},setItem(k,v){storage[k]=v},removeItem(k){delete storage[k]}},
 liff:{isInClient:()=>line,closeWindow:()=>closed.push('line')},close:()=>closed.push('browser')};
 vm.runInNewContext(installReturn,{window:w,URL,Date});return {w,replaced,closed,storage,status};
}
const direct=pathBrowser({ref:home,rootTarget:gacha});
direct.w.SMMiniMenuClose();assert.deepEqual(direct.replaced,[home]);assert.deepEqual(direct.closed,[]);
const nested=pathBrowser({ref:profile+'?liff.hback=2',search:'?liff.hback=3',rootTarget:profile});
nested.w.SMMiniMenuClose();assert.deepEqual(nested.replaced,[profile]);
const parent=pathBrowser({path:profile,initial:nested.storage});
assert.equal(parent.w.SMMiniMenuReturn(),true);assert.deepEqual(parent.replaced,[home]);
const directProfile=pathBrowser({ref:profile});directProfile.w.SMMiniMenuClose();
assert.deepEqual(directProfile.replaced,[profile]);assert.equal(pathBrowser({path:profile,initial:directProfile.storage}).w.SMMiniMenuReturn(),false);
const refresh=pathBrowser({state:{zsMiniAppNested:gacha}});refresh.w.SMMiniMenuClose();assert.deepEqual(refresh.replaced,[profile]);
for(const ref of ['', 'https://elsewhere.example'+profile,profile+'?extra=yes']){
 const entry=pathBrowser({ref});entry.w.SMMiniMenuClose();assert.deepEqual(entry.replaced,[]);assert.deepEqual(entry.closed,['line']);
}
const external=pathBrowser({line:false});external.w.SMMiniMenuClose();assert.deepEqual(external.closed,['browser']);assert.equal(external.status.hidden,false);
const built=require('../scripts/app-native-legacy-assets.cjs').legacyAssets(require('node:path').resolve(__dirname,'..'));
const stage=require('../scripts/app-native-miniapp-menu-stage.cjs').stageMenuLegacy(built);
assert.match(stage['my-smash.html'],/referrerpolicy="same-origin" href="\/d1-app\/liff\/my-smash-gacha.html"/);
assert.match(stage['my-smash-gacha.html'],/static\.line-scdn\.net\/liff\/edge\/2\/sdk\.js/);
assert.doesNotMatch(built['my-smash-gacha.html'],/static\.line-scdn\.net\/liff\/edge\/2\/sdk\.js/);
assert.match(stage['d1-my-smash.css'],/reward-profile\.svg/);assert.match(stage['d1-my-smash.css'],/reward-gacha\.svg/);
assert.match(stage['my-smash-gacha.html'],/d1-my-smash\.css\?v=[a-f0-9]{64}/);
assert.doesNotMatch(stage['d1-my-smash-gacha.js'],/window\.location\.replace\('\/d1-app\/liff\/my-smash\.html'\)/);
console.log('Stage close: direct menu, nested profile, back chain, reload, invalid/external entry, native close and exact header assets PASS');
