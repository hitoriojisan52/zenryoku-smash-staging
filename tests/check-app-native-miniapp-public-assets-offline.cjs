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
 const id=w.SMMiniTakePractice(),returned=w.SMMiniMenuReturn();return {id,returned,nav};
}
assert.deepEqual(exercise(),{id:'',returned:false,nav:[]});
const marker={source:home,target:child,openedAt:now,until:now+60_000,practiceId:'TEST'};
assert.deepEqual(exercise({marker,search:'?liff.hback=1'}),{id:'TEST',returned:true,nav:[home]});
assert.deepEqual(exercise({marker:{...marker,openedAt:now-40_000},ref:'https://other.invalid'+home}),{id:'',returned:false,nav:[]});
assert.deepEqual(exercise({marker:{...marker,until:now-1},ref:origin+home}),{id:'',returned:false,nav:[]});
for(const [page,search,file] of [['/d1-app/liff/live.html','?screen=ledger','live.js'],['/d1-app/liff/match.html','','match.js'],['/d1-app/liff/match-view.html','','match.js']]){
 assert.deepEqual(exercise({page,search,file,ref:origin+home,marker:{...marker,target:page+search}}),{id:'',returned:true,nav:[home]});
 assert.deepEqual(exercise({page,search,file}),{id:'',returned:false,nav:[]});
}
console.log('PASS: published asset candidate only; safe profile consent; attendance focus, bounded same-tab return and ordinary fallback');
