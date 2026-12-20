'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.resolve(__dirname,'../d1-staging/app-native/miniapp-menu.js'),'utf8');
function element(){return {textContent:'',children:[],append(...v){this.children.push(...v)},replaceChildren(){this.children=[]},setAttribute(){},addEventListener(){}};}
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
 console.log('Mini App: fixed diagnostic stages and public status only; denied/new/pending regression passes');
};
if(require.main===module)module.exports().catch(e=>{console.error(e);process.exitCode=1});
