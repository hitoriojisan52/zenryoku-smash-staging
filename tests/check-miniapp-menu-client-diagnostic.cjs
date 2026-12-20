'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.resolve(__dirname,'../d1-staging/app-native/miniapp-menu.js'),'utf8');
function element(){return {textContent:'',children:[],append(...v){this.children.push(...v)},replaceChildren(...v){this.children=v},setAttribute(){},addEventListener(){}};}
module.exports=async function(){
 async function run(failure,state='denied',detail){
  const cells=new Map(),document={getElementById(id){if(!cells.has(id))cells.set(id,element());return cells.get(id);},createElement:element};
  const sdk={init:async()=>{if(failure==='sdk')throw Error('private-sdk-detail');},isLoggedIn:()=>failure!=='login',getIDToken:()=>failure==='credentials'?null:'private-id-token',getAccessToken:()=> 'private-access-token'};
  const window={liff:sdk,addEventListener(){}};
  const fetch=async url=>{const phase=url.split('/').at(-1);if(failure===phase)return {ok:false,status:401,json:async()=>({error:'private-body',detail})};return {ok:true,json:async()=>({ok:true,data:phase==='challenge'?{challenge:'private-challenge'}:{entries:state==='denied'?[]:['registration'],state}})};};
  vm.runInNewContext(source,{window,document,history:{},fetch,setTimeout,clearTimeout,AbortSignal,URL});
  await new Promise(r=>setImmediate(r));return {notice:document.getElementById('miniappNotice').textContent,title:document.getElementById('homeContent').children[0]?.children[0]?.textContent};
 }
 for(const [mock,expected] of [['sdk','LINE接続'],['login','LINEログイン状態'],['credentials','LINEの認証情報'],['challenge','認証セッションの開始 / 401'],['exchange','LINE本人確認 / 401'],['context','会員・権限の確認 / 401']]){
  const {notice:displayed}=await run(mock);assert.equal(displayed,'確認できなかった箇所：'+expected);assert.doesNotMatch(displayed,/private-|token/i);
 }
 for(const [detail,suffix] of [['LINE_PROOF','（LINEの認証情報の検証）'],['LOCAL_SESSION','（アプリの認証セッション）'],['unexpected-private-value','']]){
  assert.equal((await run('exchange','denied',detail)).notice,'確認できなかった箇所：LINE本人確認 / 401'+suffix);
  assert.equal((await run('context','denied',detail)).notice,'確認できなかった箇所：会員・権限の確認 / 401');
 }
 assert.deepEqual(await run(null),{notice:'確認できなかった箇所：会員・権限の確認',title:'LINE認証または利用権限を確認できません'});
 assert.deepEqual(await run(null,'new'),{notice:'',title:'利用登録をお願いします'});
 assert.deepEqual(await run(null,'pending'),{notice:'',title:'利用申請を受け付けました'});
 // A LINE-native permission request happens only after an explicit click and
 // only for the exact known scopes. Positive consent still needs server auth.
 async function consent({scopes=['profile','openid'],inClient=true,initial='prompt',after='granted',first='LINE_PROOF',reject=false}={}){
  const ids=new Map(),events=new Map(),make=()=>({...element(),addEventListener(n,fn){events.set(this,n==='click'?fn:undefined);}});
  const document={getElementById(id){if(!ids.has(id))ids.set(id,make());return ids.get(id);},createElement:make};
  let grants=0,queries=0,exchanges=0,memberships=0,challenges=0;
  const sdk={init:async()=>{},isLoggedIn:()=>true,isInClient:()=>inClient,getContext:()=>({scope:scopes}),
   getIDToken:()=> 'fictional-id',getAccessToken:()=> 'fictional-access',
   permission:{query:async n=>{assert.equal(n,'profile');queries++;return {state:grants?after:initial};},
    requestAll:async()=>{grants++;if(reject)throw Error('private-grant-response');}}};
  const fetch=async url=>{const phase=url.split('/').at(-1);
   if(phase==='challenge')challenges++;
   if(phase==='exchange'&&++exchanges===1)return {ok:false,status:401,json:async()=>({detail:first})};
   if(phase==='context')memberships++;
   return {ok:true,json:async()=>({ok:true,data:phase==='challenge'?{challenge:'fictional-challenge'}:{entries:['registration'],state:'pending'}})};
  };
  vm.runInNewContext(source,{window:{liff:sdk,addEventListener(){}},document,history:{},fetch,setTimeout,clearTimeout,AbortSignal,URL});
  await new Promise(r=>setImmediate(r));
  const panel=ids.get('homeContent'),allow=panel.children[0]?.children.find(e=>e.textContent==='LINEで許可を確認する');
  assert.equal(grants,0);assert.equal(memberships,0);
  if(allow){const fn=events.get(allow);await Promise.all([fn(),fn()]);}
  return {shown:!!allow,grants,queries,exchanges,challenges,memberships,notice:ids.get('miniappNotice').textContent};
 }
 assert.deepEqual(await consent(),{shown:true,grants:1,queries:2,exchanges:2,challenges:2,memberships:1,notice:''});
 for(const opt of [{initial:'granted'},{initial:'unavailable'},{scopes:['profile','openid','email']},{inClient:false},{first:'LOCAL_SESSION'}]){
  const result=await consent(opt);assert.equal(result.shown,false);assert.equal(result.grants,0);assert.equal(result.memberships,0);
 }
 for(const opt of [{reject:true},{after:'prompt'}]){
  const result=await consent(opt);assert.equal(result.shown,true);assert.equal(result.grants,1);assert.equal(result.memberships,0);
  assert.match(result.notice,/LINEの許可を確認できませんでした/);assert.doesNotMatch(result.notice,/private-grant/);
 }
 console.log('Mini App: fixed diagnostic stages and public status only; denied/new/pending regression passes');
};
if(require.main===module)module.exports().catch(e=>{console.error(e);process.exitCode=1});
