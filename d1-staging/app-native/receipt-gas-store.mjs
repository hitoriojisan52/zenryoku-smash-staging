/** Worker-side client for the isolated receipt-only GAS service.
 * Explicitly bound deployment, domain-separated HMAC and bounded redirects.
 * Never forwards LINE cookies, user identity, D1 credentials, or arbitrary URLs.
 */
const TE=new TextEncoder();
const HEX=/^[a-f0-9]{64}$/;
const fail=()=>{throw Error('receipt_store_unavailable');};
const enc=v=>Array.from(new Uint8Array(v),x=>x.toString(16).padStart(2,'0')).join('');
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&a.split('').reduce((n,x,i)=>n|(x.charCodeAt(0)^b.charCodeAt(i)),0)===0;
async function boundedText(res,max){
 if(!res.body)fail();
 const rd=res.body.getReader();let n=0,parts=[];
 try{while(true){const a=await rd.read();if(a.done)break;n+=a.value.length;if(n>max){await rd.cancel();fail();}parts.push(a.value);}}finally{rd.releaseLock();}
 const bytes=new Uint8Array(n);let at=0;for(const p of parts){bytes.set(p,at);at+=p.length;}
 return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
export function createReceiptGasStore({url,key,fetcher=fetch,clock=()=>Date.now()}={}){
 let u;try{u=new URL(url);}catch{fail();}
 if(u.origin!=='https://script.google.com'||!/^\/macros\/s\/[A-Za-z0-9_-]{30,180}\/exec$/.test(u.pathname)||u.search||u.hash||u.username||u.password||!HEX.test(key||''))fail();
 let signing;
 const sign=async (domain,body)=>{signing??=crypto.subtle.importKey('raw',TE.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);return enc(await crypto.subtle.sign('HMAC',await signing,TE.encode(domain+'\n'+body)));};
 async function call(action,payload){
  const nonce=enc(crypto.getRandomValues(new Uint8Array(32))),at=Math.floor(clock()/1000);
  const body=JSON.stringify({v:1,action,at,nonce,payload}),mac=await sign('zs-receipt-request-v1',body);
  const envelopeBody=action==='bootstrap'?JSON.stringify({bootstrapKey:key,nonce}):JSON.stringify({body,mac});
  // Apps Script ContentService returns a one-time googleusercontent URL.
  // Only GET that exact service host and never forward signed request or headers.
  const signal=AbortSignal.timeout(20000);
  let res=await fetcher(u.href,{method:'POST',redirect:'manual',cache:'no-store',headers:{'content-type':'application/json'},body:envelopeBody,signal});
  if(res.status===302||res.status===303){
   let red;try{red=new URL(res.headers.get('location'));}catch{fail();}
   if(red.origin!=='https://script.googleusercontent.com'||red.pathname!=='/macros/echo'||!red.search||red.hash||red.username||red.password)fail();
   res=await fetcher(red.href,{method:'GET',redirect:'manual',cache:'no-store',signal});
  }
  if(res.status!==200||res.redirected)fail();
  let envelope,v;try{envelope=JSON.parse(await boundedText(res,4200000));if(!HEX.test(envelope.mac||'')||typeof envelope.body!=='string'||!same(envelope.mac,await sign('zs-receipt-response-v1',envelope.body)))fail();v=JSON.parse(envelope.body);}catch{fail();}
  if(v?.v!==1||v.nonce!==nonce||v.action!==action||!v.data||typeof v.data!=='object'||Array.isArray(v.data))fail();
   if(v.ok===false&&['RECEIPT_SHARING','RECEIPT_TARGET','RECEIPT_PERMISSION','RECEIPT_CHECK'].includes(v.data.reason)){const e=Error('receipt_store_unavailable');e.receiptReason=v.data.reason;throw e;}
   if(v.ok!==true)fail();
  return v.data;
 }
 async function verifyNoSaveProof(request,proof){
  if(!request||!/^RV2-[a-f0-9]{64}$/.test(request.marker||'')||!HEX.test(request.requestHash||'')||!proof||Object.keys(proof).length!==6||proof.protocol!==2||proof.status!=='not_saved'||proof.marker!==request.marker||proof.requestHash!==request.requestHash||!['RECEIPT_SHARING','RECEIPT_TARGET','RECEIPT_PERMISSION'].includes(proof.reason)||!HEX.test(proof.proofMac||''))return false;
  return same(proof.proofMac,await sign('zs-receipt-no-save-v2',JSON.stringify([2,request.marker,request.requestHash,proof.reason])));
 }
 async function verifyStoredProof(request,proof){
  if(!request||!/^RV2-[a-f0-9]{64}$/.test(request.marker||'')||!HEX.test(request.requestHash||'')||!proof||Object.keys(proof).length!==7||proof.protocol!==2||proof.status!=='stored'||proof.marker!==request.marker||proof.requestHash!==request.requestHash||!HEX.test(proof.proofMac||''))return false;
  const m=proof.meta,f=proof.verifiedFile;
  if(!m||Object.keys(m).length!==4||typeof m.fileName!=='string'||typeof m.mimeType!=='string'||!Number.isSafeInteger(m.size)||m.size<5||m.size>1500000||!HEX.test(m.sha256||'')||!f||typeof f.fileId!=='string'||!/^[A-Za-z0-9_-]{10,180}$/.test(f.fileId)||f.marker!==request.marker||f.folderVerified!==true||f.fileName!==m.fileName||f.mimeType!==m.mimeType||typeof f.base64!=='string')return false;
  return same(proof.proofMac,await sign('zs-receipt-stored-v2',JSON.stringify([2,request.marker,request.requestHash,f.fileId,m])));
 }
 async function verifyLegacyCloseProof(request,proof){
  if(!request||!HEX.test(request.marker||'')||!HEX.test(request.requestHash||'')||!proof||Object.keys(proof).length!==6||proof.protocol!==1||proof.status!=='closed_unknown'||proof.marker!==request.marker||proof.requestHash!==request.requestHash||proof.reason!=='ADMIN_CLOSE_NO_FILE_OBSERVED'||!HEX.test(proof.proofMac||''))return false;
  return same(proof.proofMac,await sign('zs-receipt-legacy-close-v1',JSON.stringify([1,request.marker,request.requestHash,proof.reason])));
 }
 return Object.freeze({verifyLegacyCloseProof,closeLegacy:p=>call('close-legacy',p),probeClose:()=>call('probe-close',{}),verifyStoredProof,probeV2:()=>call('probe-v2',{}),createV2:p=>call('create-v2',p),observeV2:p=>call('recovery-proof-v2',p),verifyNoSaveProof,bootstrap:()=>call('bootstrap',{}),probe:()=>call('probe',{}),create:p=>call('create',p),read:p=>call('read',p),find:p=>call('find',p),trashCheck:p=>call('trash-check',p),trash:p=>call('trash',p),trashState:p=>call('trash-state',p)});
}
