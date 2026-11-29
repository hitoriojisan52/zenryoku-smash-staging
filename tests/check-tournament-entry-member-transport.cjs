const assert=require('node:assert/strict');const vm=require('node:vm');const {entryMemberTransportSource}=require('../scripts/tournament-entry-member-transport.cjs');
(async()=>{
 const store=new Map(),calls=[];let cap=true,mode='ok',canStore=true,member='admin';
 const c=vm.createContext({location:{pathname:'/d1-app/liff/live.html'},sessionStorage:{getItem:k=>store.get(k)??null,setItem(k,v){if(!canStore)throw Error();store.set(k,v)},removeItem:k=>store.delete(k)},actor:async()=>({tournamentEntryAvailable:cap,memberId:member}),error:(message,code,status)=>Object.assign(Error(message),{code,status}),unknown:()=>Object.assign(Error('unknown'),{code:'result_unknown',status:503}),request:async(path,body)=>{calls.push(path);if(mode==='unknown')throw Error('lost');if(mode==='conflict')throw Object.assign(Error('stale'),{status:409,code:'conflict'});if(path.endsWith('/lookup'))return mode==='absent'?{found:false}:{found:true,result:{operationId:body.operationId}};return {operationId:body.operationId}}});
 const call=vm.runInContext(entryMemberTransportSource()+'\nentryMemberCall',c),path='/api/tournament-entry/profile',lookup='/api/tournament-entry/lookup',b={operationId:'entry-12345678-1234-1234-1234-123456789abc'};
 cap=false;await assert.rejects(call(path,b),e=>e.code==='forbidden');cap=true;assert.equal(calls.length,0);
 canStore=false;await assert.rejects(call(path,b),e=>e.code==='D1_UNSUPPORTED');canStore=true;assert.equal(calls.length,0);
 await call(path,b);assert.equal(store.size,0);mode='conflict';await assert.rejects(call(path,b),e=>e.code==='conflict');assert.equal(store.size,0);
 mode='unknown';await assert.rejects(call(path,b),e=>e.code==='result_unknown');assert.equal(store.size,1);const p=JSON.parse(store.get('entry-candidate-admin'));assert.deepEqual(p,{kind:'profile',operationId:b.operationId});await assert.rejects(call(path,b));assert.equal(calls.length,3);
 mode='absent';assert.equal((await call(lookup,p)).found,false);assert.equal(store.size,1);mode='ok';assert.equal((await call(lookup,p)).found,true);assert.equal(store.size,0);assert.equal(calls.length,5);
 c.location.pathname='/d1-app/liff/access.html';await call(path,b);assert.equal(calls.length,6);c.location.pathname='/d1-app/liff/my-smash.html';await assert.rejects(call(path,b),e=>e.code==='forbidden');assert.equal(calls.length,6);
 console.log('PASS integrated transport: capability, storage failure, receipt, known conflict, unknown lock, no replay, matching lookup, scope');
})().catch(e=>{console.error(e);process.exit(1)});
