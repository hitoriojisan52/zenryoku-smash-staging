'use strict';
// Only a server key bootstrap and signed capability probe; no receipt file ops.
const {receiptKey}=require('./app-native-production-receipt.cjs');
const fail=code=>{throw Error('PRODUCTION_RECEIPT_'+code)};
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
async function connectReceipt({store,mode,report=()=>{}}){
 if(!['connect','inspect'].includes(mode))fail('MODE');
 if(mode==='connect'){
  report('PRODUCTION_RECEIPT_BOOTSTRAP_INTENT');
  let b;try{b=await store.bootstrap()}catch{fail('BOOTSTRAP_RESULT_UNKNOWN_NO_RETRY')}
  if(!exact(b,['ready'])||b.ready!==true)fail('BOOTSTRAP_RESULT_UNKNOWN_NO_RETRY');
  report('PRODUCTION_RECEIPT_BOOTSTRAP_VERIFIED');
 }
 let p;try{p=await store.probe()}catch{fail('PROBE_FAILED_NO_RETRY')}
 if(!exact(p,['ready','storage','revision','trashSupported'])||p.ready!==true||p.storage!=='approved-receipt-folder'||p.revision!=='receipt-management-v3'||p.trashSupported!==true)fail('PROBE_NOT_READY');
 report('PRODUCTION_RECEIPT_SIGNED_PROBE_VERIFIED');
 return true;
}
async function main(){
 const fs=require('node:fs'),id=fs.readFileSync(process.argv[2],'utf8').trim(),mode=process.argv[3];
 if(!/^[A-Za-z0-9_-]{30,180}$/.test(id))fail('TARGET');
 const {createReceiptGasStore}=await import('../d1-staging/app-native/receipt-gas-store.mjs');
 const store=createReceiptGasStore({url:'https://script.google.com/macros/s/'+id+'/exec',key:receiptKey(process.env.ZS_APP_PROD_KEY_SEED)});
 await connectReceipt({store,mode,report:s=>console.log(s)});
}
if(require.main===module)main().catch(e=>{console.error(/^PRODUCTION_RECEIPT_[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_RECEIPT_CONNECT_NO_GO');process.exitCode=1});
module.exports={connectReceipt};
