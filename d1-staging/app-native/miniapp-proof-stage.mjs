import {inspectIdentity} from './miniapp-proof.mjs';
import {effectiveDutySql} from './effective-role.mjs';
import {PRODUCTION_NORMAL_RUNTIME} from './runtime-identity.mjs';

const ORIGIN='https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev';
const CHANNEL='2013279510';
const LIFF='2013279510-9W7sLmMY';
export const MINI_APP_PROOF_PATH='/d1-app/miniapp-proof';
const CSP="default-src 'none'; script-src 'self' https://static.line-scdn.net; style-src 'self'; connect-src 'self' https://api.line.me https://liff.line.me https://miniapp.line.me https://access.line.me; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const out=(status,body,type='application/json')=>new Response(typeof body==='string'?body:JSON.stringify(body),{status,headers:{
 'content-type':type+'; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',
 'referrer-policy':'no-referrer','content-security-policy':CSP
}});
const base=MINI_APP_PROOF_PATH;
const html=`<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>全力☆スマッシュ検証</title><link rel="stylesheet" href="${base}/theme.css"><link rel="stylesheet" href="${base}/layout.css">
<script defer src="https://static.line-scdn.net/liff/edge/2/sdk.js"></script><script defer src="${base}/app.js"></script>
<body data-sky-theme="premium-sport"><main class="container"><header class="app-header"><small>検証環境・LINEミニアプリ</small><h1>全力☆スマッシュ検証</h1></header>
<section aria-label="検証結果"><dl><dt>LINE認証</dt><dd id="auth" aria-live="polite">確認中</dd><dt>起動環境</dt><dd id="runtime">確認中</dd><dt>会員・権限照合</dt><dd id="member">確認中</dd></dl>
<p>この画面からログイン操作を開始したり、会員情報を更新したりしません。</p><button type="button" id="shortcut" hidden>ホーム画面に追加</button><p id="shortcut-status" role="status"></p></section></main></body></html>`;
const layout=`*{box-sizing:border-box}body{min-height:100vh;margin:0;font:16px/1.55 system-ui,sans-serif}main{max-width:32rem;margin:auto;padding:1.1rem}section{margin-top:1rem;padding:1rem;border:1px solid var(--sky-border);border-radius:12px;background:var(--sky-card);overflow-wrap:anywhere}h1{font-size:var(--sky-screen-title-size);margin:.25rem 0}dt{font-weight:700}dd{margin:0 0 .9rem}button{min-height:44px;padding:.5rem .8rem;border:1px solid var(--sky-border);border-radius:8px;background:var(--sky-action);color:white;font:inherit}`;
const browser=String.raw`
async function observeLaunch(liff, liffId, inspect){
 if(!liff||!/^\d{5,20}-[A-Za-z0-9]+$/.test(liffId??'')||typeof inspect!=='function')return {state:'unavailable'};
 try{
   // Do not launch a login flow: it would conceal the outcome being measured.
   await liff.init({liffId,withLoginOnExternalBrowser:false});
   const environment=liff.isInClient()?'LINE内':'外部ブラウザ';
   const idToken=liff.isLoggedIn()?liff.getIDToken():null;
   if(!idToken)return {state:'login_required',environment};
   try{return {...await inspect(idToken),environment};}
   catch{return {state:'unavailable',environment};}
 }catch{return {state:'unavailable'};}
}
(async()=>{
 const el=id=>document.getElementById(id);
 const result=await observeLaunch(window.liff,LIFF, async idToken=>{
   const response=await fetch(base+'/inspect',{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',
    headers:{'content-type':'application/json'},body:JSON.stringify({idToken}),signal:AbortSignal.timeout(15000)});
   return response.ok?response.json():{state:'unavailable'};
 });
 const verified=['identity_verified','matched','no_match'].includes(result.state);
 el('auth').textContent=verified?'LINE認証を確認':result.state==='login_required'?'ログイン操作なしでは認証できませんでした':result.state==='not_authenticated'?'LINE認証を確認できませんでした':result.state==='verification_timeout'?'LINE認証の確認が時間切れになりました':'確認できませんでした';
 el('runtime').textContent=result.environment||'不明';
 const labels={member:'メンバー',duty:'当番担当',admin:'管理者'};
 el('member').textContent=result.state==='matched'?result.member.name+'（'+(labels[result.member.role]||'不明')+'）':result.state==='no_match'?'検証用の有効な会員に一致しませんでした':verified?'未実施（照合対象未設定）':'未実施';
 if(verified&&typeof window.liff?.createShortcutOnHomeScreen==='function'){
   el('shortcut').hidden=false;
   el('shortcut').addEventListener('click',async()=>{
     try {await window.liff.createShortcutOnHomeScreen({url:'https://miniapp.line.me/'+LIFF});el('shortcut-status').textContent='追加されたかホーム画面で確認してください。';}
     catch{el('shortcut-status').textContent='追加できませんでした。LINEのメニューに追加項目があれば、そちらから試してください。';}
   });
 }
})().catch(()=>{document.getElementById('auth').textContent='確認できませんでした';});
`;
const script=`const LIFF=${JSON.stringify(LIFF)},base=${JSON.stringify(base)};\n${browser}`;

async function boundedJson(req){
 const reader=req.body?.getReader();
 if(!reader)return null;
 const chunks=[];let length=0;
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   length+=value.byteLength;
   if(length>12400){await reader.cancel();return null;}
   chunks.push(value);
  }
  const buffer=new Uint8Array(length);let offset=0;
  for(const c of chunks){buffer.set(c,offset);offset+=c.byteLength;}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer));
 }catch{return null;}finally{reader.releaseLock();}
}
// One-subject permit: sha256:issuedUnix:expiresUnix. Legacy bare
// hashes, future/expired windows and permits longer than 30 min never read D1.
function testerPermit(value,now=Math.floor(Date.now()/1000)){
 if(typeof value!=='string')return null;
 const m=/^([a-f0-9]{64}):([1-9][0-9]{9}):([1-9][0-9]{9})$/.exec(value);
 if(!m||m[0]!==value)return null;
 const issued=Number(m[2]),expires=Number(m[3]);
 return issued<=now&&now<expires&&expires-issued<=1800?m[1]:null;
}
export async function handleMiniAppProof(req,{db,testerWindow,pinAuthority=false,theme,fetchImpl}={}){
 const u=new URL(req.url);
 if(PRODUCTION_NORMAL_RUNTIME||u.origin!==ORIGIN)return out(404,{state:'unavailable'});
 if(req.method==='GET'&&u.pathname===base)return out(200,html,'text/html');
 if(req.method==='GET'&&!u.search){
  if(u.pathname===base+'/app.js')return out(200,script,'text/javascript');
  if(u.pathname===base+'/layout.css')return out(200,layout,'text/css');
  if(u.pathname===base+'/theme.css'&&typeof theme==='string')return out(200,theme,'text/css');
 }
 if(u.pathname!==base+'/inspect'||req.method!=='POST'||u.search)return out(404,{state:'unavailable'});
 if(req.headers.get('origin')!==ORIGIN||req.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()!=='application/json')return out(403,{state:'unavailable'});
 const data=await boundedJson(req);
 if(!data||Object.keys(data).length!==1||typeof data.idToken!=='string')return out(400,{state:'not_authenticated'});
 const lookup=!db||!testerPermit(testerWindow)?undefined:async sub=>{
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sub)));
  const hash=Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('');
  if(hash!==testerPermit(testerWindow))return undefined;
  const m=await db.prepare('SELECT m.display_name,m.is_admin,CASE WHEN '+effectiveDutySql(pinAuthority===true)+' THEN 1 ELSE 0 END AS duty FROM members m WHERE m.line_user_id=? AND m.active=1').bind(sub).first();
  return m?{active:true,name:m.display_name,role:m.is_admin===1?'admin':m.duty===1?'duty':'member'}:null;
 };
 const result=await inspectIdentity({idToken:data.idToken,channelId:CHANNEL,fetchImpl,lookup});
 return out(200,result);
}

// The production entry builder never imports this module.
export function probeStageRequest(req,env,options){
 const {pathname}=new URL(req.url);
 if(pathname!==base&&!pathname.startsWith(base+'/'))return null;
 return handleMiniAppProof(req,{...options,db:env.APP_NATIVE_BFF_DB,testerWindow:env.ZS_APP_MINIAPP_PROOF_TESTER_SHA256});
}
