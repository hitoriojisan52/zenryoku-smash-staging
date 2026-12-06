'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
(async()=>{
 const {renderSharedRolePage,renderSharedRoleClosePage}=await import('../d1-staging/app-native/shared-role-screen-candidate.mjs');
 const nonce='fixtureNonce0123456789',html=renderSharedRolePage(nonce);
 assert.match(html,/data-sky-theme="premium-sport"/);assert.match(html,/data-sky-icon="access"/);assert.match(html,/d1-sky-premium\.css/);assert.match(html,/d1-ui-interaction\.js/);assert.match(html,/🔄 更新/);assert.match(html,/✕ 閉じる/);assert.match(html,/stage-message-region/);
 assert.match(html,/entry=sharedRoleClose/);assert.doesNotMatch(html,/static\.line-scdn\.net/);const closePage=renderSharedRoleClosePage(nonce,'1234567890-FixtureId',false);assert.match(closePage,/liff\.closeWindow/);assert.doesNotMatch(closePage,/shared-role\/|パスフレーズ|entry=management/);assert.throws(()=>renderSharedRolePage('"><script>'),/invalid_nonce/);
 const script=html.match(/<script nonce="[^"]+">([\s\S]+)<\/script>/)[1];
 assert.doesNotMatch(script,/localStorage|sessionStorage|document\.cookie|console\./);
 const run=async(initial)=>{
  let role=initial.role,configured=initial.configured,fail=false,readFail=false,setupAvailable=initial.setupAvailable,authFail=false,denied=false,afterConfirmAuthFail=false,expired=false;const requests=[],els={},docHandlers={},windowHandlers={};let offset=0,timer,releasePin,pinHold=false,releaseStatus,statusHold=false,pinUnknown=false,pinCommitted=false,pinOp=null,readPinDenied=false,active=true;
  for(const m of html.matchAll(/id="([^"]+)"/g))els[m[1]]={value:'',hidden:true,disabled:false,textContent:'',className:'',dataset:{},events:{},addEventListener(name,fn){this.events[name]=fn}};
  const fixtureFetch=async(url,options)=>{
   assert.match(url,/^\/d1-app\/v1\/(auth\/session|shared-role\/[a-z-]+)$/);assert.equal(options.cache,'no-store');assert.equal(options.credentials,'same-origin');
   const body=options.body?JSON.parse(options.body):undefined;requests.push({url,body,method:options.method});
   const answer=(data,error)=>({ok:!error,status:error==='unauthorized'?401:['forbidden','forbidden_csrf','shared_role_reauth_required','credential_mismatch'].includes(error)?403:error?503:200,json:async()=>error?{ok:false,error}:{ok:true,data}});
   const op=url.split('/').pop();
   if(op==='session')return authFail?answer(null,'unauthorized'):answer({authenticated:true,active,sharedRoleAvailable:active,csrfToken:'fixture-csrf',expiresAt:Math.floor(Date.now()/1000)+(expired?-1:3600)});
   assert.equal(options.method,'POST');assert.equal(options.headers['x-csrf-token'],'fixture-csrf');
   if(op==='status'){if(statusHold){statusHold=false;await new Promise(resolve=>{releaseStatus=resolve})}return authFail?answer(null,'unauthorized'):readFail?answer(null,'unavailable'):answer({configured,role,setupAvailable,proofExpiresAt:Math.floor(Date.now()/1000)+300,...(body?.pinOperationId?{pinChangeState:pinCommitted&&body.pinOperationId===pinOp?'committed':'unknown',...(pinCommitted&&body.pinOperationId===pinOp?{pinChangeVersion:2}:{})}:{})})}
   if(authFail)return answer(null,'unauthorized');
   if(op==='begin')return answer({request:{from:role,to:body.to,expiresAt:Date.now()+180000},tag:'fixture-tag'});
   if(op==='confirm'){if(fail)return answer(null,'result_unknown');if(denied)return answer(null,'credential_mismatch');role=body.request.to;if(afterConfirmAuthFail)authFail=true;return answer({changed:true,role})}
   if(op==='setup'){configured=true;setupAvailable=false;return answer({configured:true})}
   if(op==='pin-status'){if(readPinDenied)return answer(null,'forbidden');if(pinHold)await new Promise(resolve=>{releasePin=resolve});return answer({current:'01020304',version:1})}
   if(op==='pin-change'){pinOp=body.operationId;if(pinUnknown)return answer(null,'result_unknown');return answer({changed:true,version:2})}
   throw Error('unexpected');
  };
  const doc={hidden:false,getElementById:id=>els[id],addEventListener:(name,fn)=>docHandlers[name]=fn};
  vm.runInNewContext(script,{document:doc,window:{addEventListener:(name,fn)=>windowHandlers[name]=fn},fetch:fixtureFetch,AbortSignal,crypto,Date:class extends Date{static now(){return Date.now()+offset}},setTimeout:fn=>{timer=fn;return 1},clearTimeout:()=>{timer=undefined}});
  const idle=()=>new Promise(resolve=>setImmediate(resolve));await idle();
  const click=async id=>{await els[id].events.click();await idle()};
  const target=async value=>{els.target.value=value;els.target.events.change();await click('begin')};
  return {els,requests,click,target,fail:()=>{fail=true},readFail:()=>{readFail=true},authFail:()=>{authFail=true},restore:()=>{authFail=false;denied=false;expired=false},denied:()=>{denied=true},afterConfirmAuthFail:()=>{afterConfirmAuthFail=true},expire:()=>{expired=true},expireLocally:()=>{offset+=301000;const fn=timer;assert.equal(typeof fn,'function');fn()},holdPin:()=>{pinHold=true},releasePin:()=>{assert.equal(typeof releasePin,'function');releasePin()},holdStatus:()=>{statusHold=true},releaseStatus:()=>{assert.equal(typeof releaseStatus,'function');releaseStatus()},pinUnknown:()=>{pinUnknown=true},pinCommitted:()=>{pinCommitted=true},loseDeveloper:()=>{role='member';readPinDenied=true},inactive:()=>{active=false},idle,doc,docHandlers,windowHandlers};
 };
 let f=await run({configured:true,setupAvailable:false,role:'member'});
 assert.equal(f.els.role.textContent,'メンバー');assert.equal(f.els.message.className,'message neutral');assert.equal(f.els.switcher.hidden,false);assert.equal(f.els.begin.disabled,true);assert.equal(f.els.pinManager.hidden,true);
 await f.target('developer');assert.equal(f.els.challenge.hidden,false);assert.equal(f.els.summary.textContent,'メンバー → 開発者');
 f.els.secret.value='01020304';await f.click('confirm');assert.equal(f.els.secret.value,'');assert.equal(f.els.role.textContent,'開発者');assert.equal(f.els.pinManager.hidden,false);
 await f.click('showPin');assert.equal(f.els.currentPin.value,'01020304');f.doc.hidden=true;f.docHandlers.visibilitychange();assert.equal(f.els.currentPin.value,'');
 f.doc.hidden=false;f.els.newPin.value='12345678';f.els.newConfirm.value='12345678';f.els.rotateMaster.value='fictional-master';await f.click('pinSave');assert.equal(f.els.rotateMaster.value,'');
 await f.target('member');f.els.secret.value='01020304';f.fail();await f.click('confirm');assert.equal(f.els.switcher.hidden,true);assert.match(f.els.message.textContent,/再送せず/);
 const before=f.requests.filter(x=>x.url.endsWith('/confirm')).length;await f.click('refresh');assert.equal(f.requests.filter(x=>x.url.endsWith('/confirm')).length,before);
 f=await run({configured:true,setupAvailable:false,role:'member'});await f.target('developer');f.els.secret.value='01020304';f.readFail();await f.click('confirm');assert.match(f.els.message.textContent,/権限切替は完了しましたが/);assert.equal(f.els.switcher.hidden,true);assert.equal(f.requests.filter(x=>x.url.endsWith('/confirm')).length,1);
 f=await run({configured:false,setupAvailable:true,role:'admin'});assert.equal(f.els.setup.hidden,false);assert.equal(f.els.switcher.hidden,true);f.els.pin.value='01020304';f.els.pinConfirm.value='01020304';f.els.master.value='fictional-master';f.els.masterConfirm.value='wrong';await f.click('setupSave');assert.equal(f.requests.filter(x=>x.url.endsWith('/setup')).length,0);f.els.masterConfirm.value='fictional-master';await f.click('setupSave');assert.equal(f.els.setup.hidden,true);assert.equal(f.els.master.value,'');
 f=await run({configured:true,setupAvailable:false,role:'member'});await f.target('developer');f.els.secret.value='01020304';f.authFail();await f.click('confirm');assert.equal(f.els.switcher.hidden,true);assert.equal(f.els.challenge.hidden,true);assert.equal(f.els.secret.value,'');assert.equal(f.els.begin.disabled,true);assert.equal(f.els.role.textContent,'本人認証が必要');assert.match(f.els.message.textContent,/本人認証を更新/);assert.equal(f.els.reauth.className,'button primary');const n=f.requests.filter(x=>x.url.endsWith('/confirm')).length;f.restore();await f.click('refresh');assert.equal(f.els.switcher.hidden,false);assert.equal(f.requests.filter(x=>x.url.endsWith('/confirm')).length,n);
 f=await run({configured:true,setupAvailable:false,role:'member'});await f.target('developer');f.els.secret.value='01020304';f.denied();await f.click('confirm');assert.equal(f.els.switcher.hidden,false);assert.match(f.els.message.textContent,/パスフレーズが一致しません/);assert.equal(f.els.reauth.className,'button');
 f=await run({configured:true,setupAvailable:false,role:'member'});await f.target('developer');f.els.secret.value='01020304';f.afterConfirmAuthFail();await f.click('confirm');assert.equal(f.els.switcher.hidden,true);assert.match(f.els.message.textContent,/権限切替は完了しましたが.*本人認証を更新.*再送/);assert.equal(f.requests.filter(x=>x.url.endsWith('/confirm')).length,1);
 f=await run({configured:true,setupAvailable:false,role:'member'});f.expire();await f.click('refresh');assert.equal(f.els.switcher.hidden,true);assert.equal(f.els.role.textContent,'本人認証が必要');
 f=await run({configured:true,setupAvailable:false,role:'developer'});f.holdPin();const pending=f.click('showPin');await f.idle();f.expireLocally();assert.equal(f.els.pinManager.hidden,true);assert.equal(f.els.currentPin.value,'');f.releasePin();await pending;assert.equal(f.els.currentPin.value,'');assert.equal(f.els.currentPin.hidden,true);assert.match(f.els.message.textContent,/本人認証を更新/);
 f=await run({configured:true,setupAvailable:false,role:'developer'});f.holdStatus();const refreshPending=f.click('refresh');await f.idle();f.windowHandlers.pagehide();f.windowHandlers.pageshow({persisted:true});f.releaseStatus();await refreshPending;await f.idle();assert.equal(f.els.role.textContent,'開発者');assert.equal(f.els.pinManager.hidden,false);assert.equal(f.requests.filter(x=>x.url.endsWith('/status')).length,3);
 f=await run({configured:true,setupAvailable:false,role:'developer'});f.pinUnknown();f.els.newPin.value='12345678';f.els.newConfirm.value='12345678';f.els.rotateMaster.value='fictional-master';await f.click('pinSave');await f.click('refresh');assert.equal(f.els.pinSave.disabled,true);assert.match(f.els.message.textContent,/変更完了が確認できるまで/);await f.target('member');f.els.secret.value='01020304';await f.click('confirm');assert.match(f.els.message.textContent,/変更完了が確認できるまで/);await f.target('developer');f.els.secret.value='01020304';await f.click('confirm');assert.equal(f.els.pinSave.disabled,true);f.pinCommitted();await f.click('refresh');assert.equal(f.els.pinSave.disabled,false);assert.match(f.els.message.textContent,/変更完了を確認/);assert.equal(f.requests.filter(x=>x.url.endsWith('/pin-change')).length,1);
 f=await run({configured:true,setupAvailable:false,role:'developer'});f.loseDeveloper();await f.click('showPin');assert.equal(f.els.pinManager.hidden,true);assert.equal(f.els.role.textContent,'メンバー');assert.match(f.els.message.textContent,/権限または利用資格が変わりました/);
 f=await run({configured:true,setupAvailable:false,role:'member'});f.inactive();await f.click('refresh');assert.equal(f.els.switcher.hidden,true);assert.match(f.els.message.textContent,/利用資格/);
 f=await run({configured:true,setupAvailable:false,role:'member'});await f.target('developer');f.doc.hidden=true;f.docHandlers.visibilitychange();f.doc.hidden=false;f.docHandlers.visibilitychange();assert.equal(f.els.challenge.hidden,true);assert.match(f.els.message.textContent,/選択し直して/);
 console.log('GEN205 proof deadline, BFCache queued refresh, exact late PIN receipt, role/eligibility refresh, background guidance PASS');
 console.log('GEN204 expiry during delayed PIN response: no disclosure PASS');
 console.log('GEN204 reauth UI: 401, confirmed write + lost session, 403 credential/permission, expired session, recovery without replay PASS');
 console.log('GEN158 role screen offline DOM fixture: setup/4-role selection/fresh LIFF link/PIN display and clear/no secret URL/no retry on unknown PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
