'use strict';
// Run separately in a pinned runtime with native codec enabled. Existing
// Node22 runtime test covers the fallback; no remote access or D1.
const assert=require('node:assert/strict'),{createHash}=require('node:crypto'),load=require('../scripts/t01-stage-load-evidence.cjs');
(async()=>{
 assert.equal(typeof Uint8Array.fromBase64,'function','native codec coverage is required');
 assert.equal(Uint8Array.fromBase64('YQ==',{lastChunkHandling:'strict'})[0],97);
 const {guidanceBytes,submissionBytes,preparedSubmissionBytes}=await import('../d1-staging/app-native/tournament-entry-originals.mjs');
 const f=load.fixture(),hash=b=>createHash('sha256').update(b).digest('hex'),alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
 for(const [bytes,over,decode] of [[f.pdfMax,f.pdfOver,guidanceBytes],[f.xl,f.xlOver,submissionBytes],[f.zip,f.zipOver,x=>preparedSubmissionBytes(x,2)]]){
  const raw=bytes.toString('base64');assert.equal(hash(decode(raw)),hash(bytes));assert.throws(()=>decode(over.toString('base64')),/invalid_input/);
  for(const c of [' ','\t','\n','\r','\f','-','_','\u00a0','%', '='])assert.throws(()=>decode(raw.slice(0,4)+c+raw.slice(5)),/invalid_input/);
  if(raw.endsWith('=')){const idx=raw.endsWith('==')?raw.length-3:raw.length-2,i=alphabet.indexOf(raw[idx]);assert.throws(()=>decode(raw.slice(0,idx)+alphabet[i+1]+raw.slice(idx+1)),/invalid_input/);}
 }
 console.log('Native strict Base64 maximal PDF/XLSX/split-ZIP, over-limit and malformed bytes/PAD PASS.');
})().catch(e=>{console.error(e);process.exitCode=1});
