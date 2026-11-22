'use strict';
/** Actual unmodified GAS matchCommit_ under a SYN-only, in-process fake Spreadsheet.
 * No Google, Sheets, real D1, Worker, network, source migration or production access.
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const {compileActualGAS} = require('../phase88/actual-gas-matchload-offline.cjs');

const SOURCE = path.resolve(__dirname,'../../gas-staging/コード.gs');
const start='function matchCommit_(ss,practiceId,state,operationId,member,action)';
const end='function matchCreationFingerprint_(payload)';
function extraction() {
 const source=fs.readFileSync(SOURCE,'utf8');
 const i=source.indexOf(start),j=source.indexOf(end,i+start.length);
 if (i<0||j<0||source.indexOf(start,i+1)!==-1) throw Error('REAL_GAS_MATCH_COMMIT_NOT_FOUND_OR_DUPLICATE');
 return source.slice(i,j);
}
const ACTUAL_COMMIT=extraction();
const hash=text=>crypto.createHash('sha256').update(text,'utf8').digest('hex');
function clone(v){return JSON.parse(JSON.stringify(v));}

function fixture({failure='',existing=true}={}) {
 const PID='SYN-P89';
 const oldJson=JSON.stringify({sessionVersion:1,settingsVersion:1,payload:'SYN-OLD'});
 const tables={
   '試合版管理':existing?[['SYN-OLD-REV',PID,'ready',oldJson,hash(oldJson),'SYN-OLD-OP','SYN-TIME',1,1]]:[],
   '試合セッション':existing?[[PID,'SYN-OLD-REV',1,1,'SYN-TIME']]:[],
   '試合操作履歴':existing?[['SYN-OLD-OP',PID,'SYN-ACTOR','generate',1,'SYN-TIME','SYN-OLD-REV']]:[],
 };
 const calls=[],errors=[];
 let flushCount=0;
 function check(phase) { if(failure===phase) throw Object.assign(new Error('SYN_INJECTED_'+phase),{phase}); }
 const sheet=(name)=>({
   getLastRow(){return 1+tables[name].length;},
   appendRow(values) {
     const phase=name==='試合操作履歴'?'audit-append':'session-append';
     calls.push(phase);check(phase);tables[name].push(clone(values));return this;
   },
   getRange(first,col,n,cols){
     const phase= name==='試合版管理' ?
       (col===1&&cols===9? 'staging-write': 'ready-write') :
       (col===3&&cols===3?'session-metadata-write':
        col===2&&cols===undefined?'pointer-write':'unexpected-range');
     if(!Number.isInteger(first)||first<2||!Number.isInteger(n)||n<1) throw Error('FICTIONAL_RANGE_INVALID');
     return {
       setValues(values) {
         calls.push(phase);check(phase);
         if(values.length!==n||values.some(v=>!Array.isArray(v)||v.length!==cols))
           throw Error('FICTIONAL_SETVALUES_WIDTH');
         values.forEach((v,i)=>{
           const idx=first-2+i;
           if(idx>tables[name].length) throw Error('FICTIONAL_GAP');
           if(!tables[name][idx]) tables[name][idx]=[];
           for(let k=0;k<cols;k++) tables[name][idx][col-1+k]=v[k];
         });
       },
       getValues() {
         calls.push('readback');check('readback');
         return Array.from({length:n},(_,i)=>Array.from({length:cols},(_,j)=>
           tables[name][first-2+i]?.[col-1+j]??''));
       },
       setValue(value) {
         calls.push(phase);check(phase);
         if(n!==1) throw Error('FICTIONAL_SETVALUE_HEIGHT');
         tables[name][first-2][col-1]=value;
       },
     };
   },
 });
 const ctx=vm.createContext({
   MATCH_CHUNK_CHARS:30000,MATCH_MAX_CHUNKS:30,
   Utilities:{
     DigestAlgorithm:{SHA_256:'SHA_256'},
     getUuid:()=> 'SYN-NEW-REV',
     computeDigest(algorithm, text) {
       if(algorithm!=='SHA_256'||typeof text!=='string')throw Error('UNEXPECTED_DIGEST');
       return [...crypto.createHash('sha256').update(text,'utf8').digest()].map(x=>x>127?x-256:x);
     },
   },
   SpreadsheetApp:{
     flush() {
       flushCount+=1;
       const phase=['after-staging-flush','after-ready-flush',
                    'before-pointer-flush','after-pointer-flush'][flushCount-1]||'extra-flush';
       calls.push(phase);check(phase);
     },
   },
   now_:()=> 'SYN-TIME',
   str_:v=>String(v===null||v===undefined?'':v).trim(),
   matchFindSession_(ss,pid){
     const matches=tables['試合セッション'].map((v,i)=>({v,i}))
       .filter(x=>x.v[0]===pid);
     if(matches.length>1) throw Object.assign(new Error('STORAGE_INCOMPLETE'),{code:'STORAGE_INCOMPLETE'});
     return matches.length?{row:matches[0].i+2,revId:matches[0].v[1]}:null;
   },
   matchHash_:text=>hash(text),
   fail_:(code)=>{throw Object.assign(new Error(code),{code});},
   console:{error:(...args)=>{errors.push(args.map(String).join(' ').slice(0,160));}},
 });
 vm.runInContext(ACTUAL_COMMIT,ctx,{timeout:1000});
 const commit=(state={sessionVersion:2,settingsVersion:1,payload:'SYN-NEW'})=>{
   if(!state||typeof state!=='object'||typeof state.payload!=='string'||
      !state.payload.startsWith('SYN-')) throw Error('FICTIONAL_STATE_ONLY');
   try{
     ctx.matchCommit_({getSheetByName(name) {
       if(!tables[name])throw Error('FICTIONAL_UNKNOWN_TAB');
       return sheet(name);
     }},PID,state,'SYN-OP',{memberId:'SYN-ACTOR'},'advance');
     return {ok:true};
   }catch(error){return {ok:false,code:error.code||error.phase||'SYN_FAILURE'};}
 };
 const snapshot=()=>clone(tables);
 const report=()=>({
   fictional_only:true,real_go:false,delete_go:false,restore_go:false,
   pii_access:false,active_revision:tables['試合セッション'][0]?.[1]||null,
   staged_count:tables['試合版管理'].filter(r=>r[2]==='staging').length,
   ready_count:tables['試合版管理'].filter(r=>r[2]==='ready').length,
   audit_count:tables['試合操作履歴'].length,
   error_logged:errors.length>0,steps:calls.slice(),
 });
 return {commit,snapshot,report,errors};
}
module.exports={fixture,ACTUAL_COMMIT,hash};
