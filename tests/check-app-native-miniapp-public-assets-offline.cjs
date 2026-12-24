'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const {candidateMenuAssets,candidateChildAssets}=require('../scripts/app-native-miniapp-public-assets-offline.cjs');
const root=path.resolve(__dirname,'..'), app=path.join(root,'d1-staging/app-native');
const projected=candidateMenuAssets(root), script=projected['miniapp-menu.js'];
assert.equal(Object.keys(projected).length,6);
new vm.Script(script);
assert.match(script,/2013279512-kzr4aCR2/);
assert.doesNotMatch(script,/LINE_PROOF|LOCAL_SESSION|ホーム画面に追加/);
assert.match(script,/if\(!consentAttempted&&await offerProfileConsent\(rev,sdk\)\)return/);
const assets=require('../scripts/app-native-legacy-assets.cjs').legacyAssets(root);
assets['ordinary-unrelated.js']='unchanged';
const result=candidateChildAssets(assets);
assert.equal(result['ordinary-unrelated.js'],'unchanged');
assert.match(result['match.js'],/SMMiniMenuReturn/);assert.match(result['live.js'],/dialog\[open\]/);assert.match(result['tournament-entry.html'],/SMMiniMenuReturn/);
for(const [name,s] of Object.entries(result))if(name.endsWith('.js')&&assets[name]!==s)new vm.Script(s);
assert.ok(!assets['d1-attendance.js'].includes('SMMiniMenuReturn'));
assert.match(result['attendance.html'],/d1-attendance\.js\?v=[a-f0-9]{64}/);
assert.throws(()=>candidateChildAssets({...assets,'d1-attendance.js':''}),/SOURCE_DRIFT/);
const origin='https://example.invalid', home='/d1-app/miniapp-menu', child='/d1-app/liff/attendance.html', now=Date.now();
function exercise({ref='',marker=null,search='',state=null,page=child,file='d1-attendance.js'}={}){
 const nav=[], storage=new Map(marker?[['zs-miniapp-nav-v1',JSON.stringify(marker)]]:[]);
 const w={location:{origin,pathname:page,search,replace:p=>nav.push(p)},document:{referrer:ref,querySelector:()=>null},history:{state,replaceState(s){this.state=s}},sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}};
 const start=result[file].indexOf(';(function(w)');
 vm.runInNewContext(result[file].slice(start),{window:w,URL,Date});
 const returned=w.SMMiniMenuReturn();return {returned,nav};
}
assert.deepEqual(exercise(),{returned:false,nav:[]});
const marker={source:home,target:child,openedAt:now,until:now+60_000,practiceId:'PR-SYNTHETIC01'};
assert.deepEqual(exercise({marker,search:'?liff.hback=1&practiceId=PR-SYNTHETIC01'}),{returned:true,nav:[home]});
assert.deepEqual(exercise({marker:{...marker,openedAt:now-40_000},search:'?practiceId=PR-SYNTHETIC01'}),{returned:true,nav:[home]});
assert.deepEqual(exercise({marker:{...marker,openedAt:now-40_000},ref:'https://other.invalid'+home}),{returned:false,nav:[]});
assert.deepEqual(exercise({marker:{...marker,until:now-1},ref:origin+home}),{returned:false,nav:[]});
for(const [page,search,file] of [['/d1-app/liff/live.html','?screen=ledger','live.js'],['/d1-app/liff/match.html','','match.js'],['/d1-app/liff/match-view.html','','match.js']]){
 assert.deepEqual(exercise({page,search,file,ref:origin+home,marker:{...marker,target:page+search}}),{returned:true,nav:[home]});
 assert.deepEqual(exercise({page,search,file}),{returned:false,nav:[]});
}
const profile='/d1-app/liff/my-smash.html', gacha='/d1-app/liff/my-smash-gacha.html';
const gachaLink=result['my-smash.html'].match(/<a\b[^>]*href="\/d1-app\/liff\/my-smash-gacha\.html"[^>]*>/);
assert.ok(gachaLink,'MySmash contains the existing local Gacha entry');
assert.doesNotMatch(assets['my-smash.html'],/referrerpolicy="same-origin"/);
assert.throws(()=>candidateChildAssets({...assets,"my-smash.html":""}),/SOURCE_DRIFT/);
function nestedRoundTrip(sameOrigin){
 const nav=[], storage=new Map([['zs-miniapp-nav-v1',JSON.stringify({...marker,target:profile,openedAt:now-40_000,until:now+60_000})]]);
 function open(page,file,referrer){
  const w={location:{origin,pathname:page,search:'',replace:p=>nav.push(p)},document:{referrer,querySelector:()=>null},history:{state:null,replaceState(s){this.state=s}},sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}};
  vm.runInNewContext(result[file].slice(result[file].indexOf(';(function(w)')),{window:w,URL,Date});
  return w;
 }
 // Model the production document's no-referrer default and the link-level exception.
 const g=open(gacha,'d1-my-smash-gacha.js',sameOrigin&&gachaLink[0].includes('referrerpolicy="same-origin"')?origin+profile:'');
 const gachaReturned=g.SMMiniMenuReturn();
 const p=open(profile,'d1-my-smash.js','');
 const profileReturned=p.SMMiniMenuReturn();
 return {gachaReturned,profileReturned,nav};
}
assert.deepEqual(nestedRoundTrip(true),{gachaReturned:true,profileReturned:true,nav:[profile,home]});
assert.deepEqual(nestedRoundTrip(false),{gachaReturned:false,profileReturned:false,nav:[]});
console.log('PASS: published asset candidate only; consent, attendance focus, ordinary fallback and Gacha round trip after 30s');
