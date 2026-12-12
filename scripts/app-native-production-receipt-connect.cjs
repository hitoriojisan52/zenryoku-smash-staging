'use strict';
// Only a server key bootstrap and signed capability probe; no receipt file ops.
const {receiptKey}=require('./app-native-production-receipt.cjs');
const fail=code=>{throw Error('PRODUCTION_RECEIPT_'+code)};
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
async function connectReceipt({store,mode,report=()=>{}}){
 if(!['connect','inspect','inspect-v2'].includes(mode))fail('MODE');
 if(mode==='connect'){
  report('PRODUCTION_RECEIPT_BOOTSTRAP_INTENT');
  let b;try{b=await store.bootstrap()}catch{fail('BOOTSTRAP_RESULT_UNKNOWN_NO_RETRY')}
  if(!exact(b,['ready'])||b.ready!==true)fail('BOOTSTRAP_RESULT_UNKNOWN_NO_RETRY');
  report('PRODUCTION_RECEIPT_BOOTSTRAP_VERIFIED');
 }
 let p;try{p=await store.probe()}catch{fail('PROBE_FAILED_NO_RETRY')}
 if(!exact(p,['ready','storage','revision','trashSupported'])||p.ready!==true||p.storage!=='approved-receipt-folder'||p.revision!=='receipt-management-v3'||p.trashSupported!==true)fail('PROBE_NOT_READY');
 report('PRODUCTION_RECEIPT_SIGNED_PROBE_VERIFIED');
 if(mode==='inspect-v2'){
  let v;try{v=await store.probeV2()}catch{fail('PROBE_V2_FAILED_NO_RETRY')}
  if(!exact(v,['ready','protocol'])||v.ready!==true||v.protocol!==2)fail('PROBE_V2_NOT_READY');
  report('PRODUCTION_RECEIPT_SIGNED_V2_VERIFIED');
  let z;try{z=await store.probeClose()}catch{fail('PROBE_CLOSE_FAILED_NO_RETRY')}
  if(!exact(z,['ready','protocol','permanentFence'])||z.ready!==true||z.protocol!==1||z.permanentFence!==true)fail('PROBE_CLOSE_NOT_READY');
  report('PRODUCTION_RECEIPT_SIGNED_CLOSE_VERIFIED');
 }
 return true;
}
// #1094: the normal Worker package and the real signed helper must agree.
 // Existing full receipt/management flags remain enabled; a mixed generation
 // is not an approved production profile.
function requiredReceiptProbeMode(bindings){
 if(!Array.isArray(bindings))fail('COMPATIBILITY_BINDINGS');
 const value=name=>{
  const rows=bindings.filter(b=>b?.name===name);
  if(rows.length!==1||rows[0].type!=='plain_text'||!['true','false'].includes(rows[0].text))fail('COMPATIBILITY_BINDINGS');
  return rows[0].text==='true';
 };
 if(!value('ZS_APP_STAGE_RECEIPT_ENABLED')||!value('APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED'))fail('COMPATIBILITY_PROFILE');
 const v=['APP_NATIVE_RECEIPT_RECOVERY_V2','APP_NATIVE_RECEIPT_LEGACY_CLOSE_ENABLED','APP_NATIVE_RECEIPT_OPTIONAL_ENABLED'].map(value);
 // The current production profile explicitly requires all three capabilities.
 // Do not allow a missing/disabled flag to weaken the check.
 if(!v.every(x=>x===true))fail('COMPATIBILITY_PROFILE');
 return 'inspect-v2';
}
async function verifyReceiptCompatibility({bindings,store,report=()=>{}}={}){
 const mode=requiredReceiptProbeMode(bindings);
 if(await connectReceipt({store,mode,report})!==true)fail('COMPATIBILITY');
 return true;
}
async function verifyNormalReceiptCompatibility({input,seed,report=()=>{}}={}){
 // Called only after authenticated, pinned production metadata has succeeded.
 // Independently preserve the existing receipt deployment commitment.
 const {validateProductionTarget}=require('./app-native-production-target.cjs');
 const {digest}=require('./app-native-production-protected.cjs');
 const t=validateProductionTarget(input);
 if(digest('receiptDeploymentIds',t.receiptDeploymentId)!=='ae007da9b6e5fa1f25b384b851f4d330e47707e657866f6361e6b0e4f7da7433')fail('COMPATIBILITY_TARGET');
 const {publicBindingPlan}=require('./app-native-production-normal-package.cjs');
 const bindings=publicBindingPlan(input,{lastAccessSchemaVerified:true}).bindings;
 const url=bindings.filter(b=>b?.name==='APP_NATIVE_RECEIPT_GAS_URL');
 if(url.length!==1||url[0].type!=='plain_text'||url[0].text!==t.receiptUrl)fail('COMPATIBILITY_TARGET');
 const {createReceiptGasStore}=await import('../d1-staging/app-native/receipt-gas-store.mjs');
 const store=createReceiptGasStore({url:t.receiptUrl,key:receiptKey(seed)});
 return verifyReceiptCompatibility({bindings,store,report});
}
async function main(){
 const fs=require('node:fs'),id=fs.readFileSync(process.argv[2],'utf8').trim(),mode=process.argv[3];
 if(!/^[A-Za-z0-9_-]{30,180}$/.test(id))fail('TARGET');
 const {createReceiptGasStore}=await import('../d1-staging/app-native/receipt-gas-store.mjs');
 const store=createReceiptGasStore({url:'https://script.google.com/macros/s/'+id+'/exec',key:receiptKey(process.env.ZS_APP_PROD_KEY_SEED)});
 await connectReceipt({store,mode,report:s=>console.log(s)});
}
if(require.main===module)main().catch(e=>{console.error(/^PRODUCTION_RECEIPT_[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_RECEIPT_CONNECT_NO_GO');process.exitCode=1});
module.exports={connectReceipt,requiredReceiptProbeMode,verifyReceiptCompatibility,verifyNormalReceiptCompatibility};
