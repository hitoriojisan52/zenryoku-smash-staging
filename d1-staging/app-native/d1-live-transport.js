/* Dedicated same-origin D1 adapter for the original live.js. Never loaded by GAS/Pages. */
(function(w){
 'use strict';
 if(location.protocol!=='https:'||!location.hostname.startsWith('zenryoku-smash-app-native-business-stage.')||!location.hostname.endsWith('.workers.dev')||!['/d1-app/live.html','/d1-app/liff/live.html'].includes(location.pathname))return;
 const key='zs-schedule-pending-v1';let csrf='';
 const error=(message,code,status)=>Object.assign(new Error(message),{code,status});
 const unknown=()=>error('保存結果が不明です。再登録せず「更新」で同じ操作を照合してください。','D1_OPERATION_UNKNOWN');
 const validId=x=>typeof x==='string'&&/^PR-[A-Za-z0-9_-]{8,96}$/.test(x);
 const validOp=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(x);
 function journal(){
  const raw=localStorage.getItem(key);if(raw===null)return null;const p=JSON.parse(raw);
  if(!p||!validId(p.practiceId)||!validOp(p.operationId)||!['add','confirm','edit','delete'].includes(p.action)||(p.action==='add'?Object.keys(p).length!==3:Object.keys(p).length!==4||!Number.isSafeInteger(p.expectedVersion)||p.expectedVersion<1))throw unknown();
  return p;
 }
 const pending=()=>{try{return !!journal();}catch{return true;}};
 const same=(a,b)=>a&&b&&a.action===b.action&&a.practiceId===b.practiceId&&a.operationId===b.operationId&&a.expectedVersion===b.expectedVersion;
 function clear(p){if(!same(journal(),p))throw unknown();localStorage.removeItem(key);}
 function receipt(v,p){return v&&v.practiceId===p.practiceId&&v.action===p.action&&v.version===(p.action==='add'?1:p.expectedVersion+1)&&(p.action!=='confirm'||v.ledgerCreated===true)&&(p.action!=='delete'||v.archived===true);}
 async function request(path,body){
  const headers={'x-zs-request':'1'};if(body!==undefined){headers['content-type']='application/json';headers['x-csrf-token']=csrf;}
  const res=await fetch('/d1-app/v1/'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers,signal:AbortSignal.timeout(15000),...(body===undefined?{}:{body:JSON.stringify(body)})});
  let v;try{v=await res.json();}catch{throw unknown();}
  if(!res.ok||v?.ok!==true)throw error(res.status===401?'LINE本人認証の有効期限を確認してください。認証画面に戻ってください。':'操作を完了できませんでした。最新の状態を確認してください。',v?.error,res.status);
  return v.data;
 }
 async function actor(){const v=await request('auth/session');if(v?.authenticated!==true||v.active!==true||v.admin!==true||typeof v.csrfToken!=='string'||!v.csrfToken)throw error('現在有効な管理者のLINE認証が必要です。','forbidden',403);csrf=v.csrfToken;return {role:'admin',scheduleDeleteAvailable:v.scheduleDeleteAvailable===true,memberManagementAvailable:v.memberManagementAvailable===true};}
 async function list(){
  await actor();const p=journal();
  if(p){const {action,...body}=p;const q=await request('schedule/lookup-'+action,body);if(q?.status!=='committed'||!receipt(q.result,p))throw unknown();}
  const v=await request('schedule/list',{});if(!Array.isArray(v?.schedules)||v.schedules.some(x=>!validId(x.practiceId)||typeof x.date!=='string'||typeof x.enabled!=='boolean'||!Number.isSafeInteger(x.version)))throw error('日程の取得結果を確認できません。','D1_READ_INVALID');
  if(p)clear(p);return v;
 }
 async function change(body){
  if(pending())throw unknown();
  const {action,operationId,practiceId,expectedVersion,...fields}=body;
  if(!['add','confirm','edit','delete'].includes(action)||!validId(practiceId)||!validOp(operationId)||(action!=='add'&&(!Number.isSafeInteger(expectedVersion)||expectedVersion<1))||(action==='confirm'&&Object.keys(fields).length)||(action==='delete'&&(Object.keys(fields).length!==1||typeof fields.previewToken!=='string'||!/^[a-f0-9]{64}$/.test(fields.previewToken))))throw error('未接続の操作です。','D1_UNSUPPORTED');
  const a=await actor();if(action==='delete'&&!a.scheduleDeleteAvailable)throw error('この機能はD1移行中です。','D1_UNSUPPORTED');const p={action,operationId,practiceId,...(action!=='add'?{expectedVersion}:{})};
  if(journal())throw unknown();localStorage.setItem(key,JSON.stringify(p));
  try{
   const v=await request('schedule/'+action,{operationId,practiceId,...(action!=='add'?{expectedVersion}:{}),...(action!=='confirm'?fields:{})});
   if(!receipt(v,p))throw unknown();return v;
  }catch(e){
   if([400,401,403,404,409].includes(e?.status)&&['invalid_input','unauthorized','forbidden','forbidden_csrf','forbidden_origin','not_found','conflict','setup_incomplete'].includes(e?.code)){clear(p);throw e;}
   throw unknown();
  }
 }
 const memberKey='zs-member-pending-v1';
 function memberJournal(){const raw=localStorage.getItem(memberKey);if(raw===null)return null;try{const p=JSON.parse(raw);if(!['decide','edit','role','withdraw'].includes(p.action)||!validOp(p.operationId)||typeof p.targetId!=='string'||!/^[A-Za-z0-9_-]{3,100}$/.test(p.targetId)||Object.keys(p).length!==3)throw Error();return p;}catch{throw error('保存結果が不明です。更新で確認してください。','D1_OPERATION_UNKNOWN',503);}}
 function memberReceipt(v,p){return v?.operationId===p.operationId&&v?.action==='member.manage.'+p.action&&v?.targetId===p.targetId;}
 async function memberList(){await actor();const p=memberJournal();if(p){const q=await request('member/manage/lookup',p);if(q?.status!=='committed'||!memberReceipt(q.result,p))throw error('変更結果が不明です。再操作せず管理者に確認してください。','D1_OPERATION_UNKNOWN',503);}
 const v=await request('member/manage/list',{});if(!Array.isArray(v?.members)||!Array.isArray(v?.pending))throw error('利用者情報の取得結果を確認できません。','D1_READ_INVALID',503);if(p){const current=memberJournal();if(!current||!memberReceipt({operationId:current.operationId,action:'member.manage.'+current.action,targetId:current.targetId},p))throw error('変更結果を確認できません。','D1_OPERATION_UNKNOWN',503);localStorage.removeItem(memberKey);}return v;}
 async function memberChange(action,body){const a=await actor();if(!a.memberManagementAvailable)throw error('この機能はD1移行中です。','D1_UNSUPPORTED',403);if(memberJournal())throw error('変更結果が不明です。更新で確認してください。','D1_OPERATION_UNKNOWN',503);
 const p={action,targetId:action==='decide'?body.requestId:body.memberId,operationId:body.operationId};if(!validOp(p.operationId)||typeof p.targetId!=='string'||!/^[A-Za-z0-9_-]{3,100}$/.test(p.targetId))throw error('入力を確認してください。','invalid_input',400);
 localStorage.setItem(memberKey,JSON.stringify(p));
 try{const v=await request('member/manage/'+action,body);if(!memberReceipt(v,p))throw error('結果不明','D1_OPERATION_UNKNOWN',503);return v;}
 catch(e){if([400,401,403,404,409].includes(e?.status)&&['invalid_input','unauthorized','forbidden','forbidden_csrf','forbidden_origin','not_found','conflict'].includes(e?.code)){localStorage.removeItem(memberKey);throw e;}throw error('変更結果が不明です。再操作せず更新で確認してください。','D1_OPERATION_UNKNOWN',503);}}
 async function call(path,body={}){
  if(path==='/api/session')return actor();
  if(path==='/api/schedule/list')return list();
  if(path==='/api/member/manage/list')return memberList();
  if(/^\/api\/member\/manage\/(decide|edit|role|withdraw)$/.test(path))return memberChange(path.split('/').pop(),body);
  if(path==='/api/schedule/change')return change(body);
  if(path==='/api/schedule/delete-preview'){if(pending())throw unknown();const a=await actor();if(!a.scheduleDeleteAvailable)throw error('この機能はD1移行中です。','D1_UNSUPPORTED');return request('schedule/delete-preview',body);}
  throw error('この機能はD1移行中です。','D1_UNSUPPORTED');
 }
 w.SMD1Transport=Object.freeze({call,pending});
})(window);
