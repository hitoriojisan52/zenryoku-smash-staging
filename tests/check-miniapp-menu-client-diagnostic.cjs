'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.resolve(__dirname,'../d1-staging/app-native/miniapp-menu.js'),'utf8');
function element(){return {textContent:'',children:[],append(...v){this.children.push(...v)},replaceChildren(){this.children=[]},setAttribute(){},addEventListener(){}};}
module.exports=async function(){
 async function run(failure){
  const cells=new Map(),document={getElementById(id){if(!cells.has(id))cells.set(id,element());return cells.get(id);},createElement:element};
  const sdk={init:async()=>{if(failure==='sdk')throw Error('private-sdk-detail');},isLoggedIn:()=>failure!=='login',getIDToken:()=>failure==='credentials'?null:'private-id-token',getAccessToken:()=> 'private-access-token'};
  const window={liff:sdk,addEventListener(){}};
  const fetch=async url=>{const phase=url.split('/').at(-1);if(failure===phase)return {ok:false,status:401,json:async()=>({error:'private-body'})};return {ok:true,json:async()=>({ok:true,data:phase==='challenge'?{challenge:'private-challenge'}:{entries:[],state:'denied'}})};};
  vm.runInNewContext(source,{window,document,history:{},fetch,setTimeout,clearTimeout,AbortSignal,URL});
  await new Promise(r=>setImmediate(r));return document.getElementById('miniappNotice').textContent;
 }
 for(const [mock,expected] of [['sdk','LINE接続'],['login','LINEログイン状態'],['credentials','LINEの認証情報'],['challenge','認証セッションの開始 / 401'],['exchange','LINE本人確認 / 401'],['context','会員・権限の確認 / 401']]){
  const displayed=await run(mock);assert.equal(displayed,'確認できなかった箇所：'+expected);assert.doesNotMatch(displayed,/private-|token/i);
 }
 console.log('Mini App: six diagnostic stages, only public fixed text/status, no credential disclosure');
};
if(require.main===module)module.exports().catch(e=>{console.error(e);process.exitCode=1});
