'use strict';
// Fixed historical stop verification; no provider calls or credential handling.
const crypto=require('node:crypto'),path=require('node:path');
const dir=path.resolve(__dirname,'..');
const nine=require(dir+'/t01-transfer-business-tenth/ninth-stop-proof.cjs'),p=require(dir+'/t01-transfer-business-tenth/t01-transfer-cold-provider.cjs'),seed=require(dir+'/t01-transfer-business-tenth/seed-session.cjs'),first=require(dir+'/t01-transfer-retained/old-stop-proof.cjs'),plan=require(dir+'/t01-transfer-business-tenth/fresh-pdf-plan.cjs'),load=require(dir+'/../candidate/scripts/t01-stage-load-evidence.cjs');
const TEN=Object.freeze({main:'0663be1b57635dda5228a4ba6eb92038f9cdc2e1',workflow:475023586,permit:8238811746,start:Date.parse('2026-12-31T00:07:12Z'),end:Date.parse('2026-12-31T00:22:12Z'),run:52867347048,offline:163663838089,job:163664405553,version:'0cbdf5c6-719d-4687-89fb-7ab04296acde',deployment:'2fe050bf-e5d8-4b83-8c88-24c40fd605e5',bundle:p.PINNED_BUNDLE,seedIntent:Date.parse('2026-12-31T00:08:30.277Z'),seedAck:Date.parse('2026-12-31T00:08:30.630Z'),begin:Date.parse('2026-12-31T00:08:39.436Z'),response:Date.parse('2026-12-31T00:08:40.221Z'),oldWitness:'46b917c480dfaa5b97071acb7a7e1cb657e69cc5d30a627502387ddaca9eda4e',newWitness:'918546039a378e379b2e21e6f7a5fc0c08847ea41bbeae189c624a3faefe610e',plan:'09d19b829645bf333f8fca95d19f02e333fb6fca4d0d34be74358403a41bc018',trace:'674a9b95a94e4905',canary:'53e144f34e3f38e7',logSha:'1867374302814dd508e013fb1a0a7ed7b4bf1caf819eaf8b959c6fad5d2894c7'});
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),fail=x=>{throw Error('T01_TEN_PROOF_'+x)},hex=x=>/^[a-f0-9]{64}$/.test(x??''),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function verifyLog(log){
 const lines=log.split(/\r?\n/).filter(x=>/^\S+ T01_SMOKE_PROVIDER /.test(x));
 if(lines.length!==71||sha(lines.join('\n')+'\n')!==TEN.logSha)fail('LOG_PIN');
 const last=JSON.parse(lines.at(-1).split(' T01_SMOKE_PROVIDER ')[1]);if(last.phase!=='SMOKE_STOP'||last.retryAllowed!==false||last.dispatches!==1||last.observed!==0)fail('STOP');
 return true;
}
const prior=Object.freeze([...nine.prior,{version:TEN.version,deployment:TEN.deployment}]),window=p.telemetryQuery(TEN.start,TEN.end);
const entries=[{path:'/d1-app/v1/__t01_version_canary',method:'GET',trace:TEN.canary,status:403,cpu:1,wall:1},{path:'/d1-app/v1/tournament-entry/upload-begin',method:'POST',trace:TEN.trace,status:200,cpu:21,wall:631}];
function verifyTelemetry(t){
 if(t?.run?.accountId!==p.ACCOUNT||t.run.dry!==true||t.run.status!=='COMPLETED'||t.statistics?.abr_level!==undefined&&t.statistics.abr_level!==1||t.events?.count!==2||t.events.events?.length!==2)fail('TELEMETRY');
 for(const c of entries){const a=t.events.events.filter(x=>x.$workers?.event?.request?.headers?.['x-zs-t01-trace']===c.trace);if(a.length!==1)fail('TRACE_COUNT');const x=a[0],w=x.$workers,q=w.event.request;if(x.dataset!=='cloudflare-workers'||x.$metadata?.service!==p.NAME||x.$metadata?.type!=='cf-worker-event'||w.scriptName!==p.NAME||w.scriptVersion?.id!==TEN.version||w.eventType!=='fetch'||w.outcome!=='ok'||w.truncated===true||w.preview||q.url!==p.ORIGIN+c.path||q.method!==c.method||w.event.response?.status!==c.status||w.cpuTimeMs!==c.cpu||w.wallTimeMs!==c.wall)fail('TRACE');}
 return true;
}
function verifyVersion(v,now){
 const ex=v?.bindings?.find(x=>x.name==='T01_EXPIRES')?.text,src=Buffer.from(v?.modules?.[0]?.content_base64??'','base64');if(!/^\d{13}$/.test(ex??'')||Number(ex)<TEN.start||Number(ex)>TEN.end||now<TEN.end||Number(ex)>=now||sha(src)!==TEN.bundle)fail('VERSION');
 p.verifyVersion(v,TEN.version,p.bindings(first.OLD.database,{T01_GATE:'not-read',T01_AUTH:'not-read',T01_AUDIT:'not-read'},Number(ex)),src);return true;
}
function verifyHistory(x,newVersion){const h=require(dir+'/t01-provider-execution.cjs'),hist=prior.slice().reverse();if(newVersion){if(prior.some(v=>v.version===newVersion))fail('NEW_VERSION');const id=h.verifyDeployment({deployments:[x?.deployments?.[0]]},newVersion);hist.unshift({version:newVersion,deployment:id});}return h.verifyFixedDeploymentHistory(x,hist);}
function verifyInventory(x,newVersion){return require(dir+'/t01-transfer-history/second-stop-proof.cjs').verifyVersionInventory(x,[...prior.map(v=>v.version),...(newVersion?[newVersion]:[])]);}
const q=(sql,...params)=>({sql,params:params.map(String)}),low=Math.floor(TEN.seedIntent/1000)-8,high=Math.ceil(TEN.seedIntent/1000)+2,ids={app_auth_browsers:'browser_hash',app_liff_challenges:'browser_hash',app_liff_sessions:'session_hash',app_session_windows:'session_hash'};
const oldPdf=plan.freshPdfBase({fixtureId:first.OLD.fixtureId,year:2027},load.fixture()).actions[0].prepare[0].body;
const fresh=seed.keys.map(t=>q('SELECT '+seed.cols[t].map(c=>'a.'+c).join(',')+' FROM '+t+' a WHERE a.'+ids[t]+' IN (SELECT '+ids[t]+' FROM app_session_windows WHERE started_at BETWEEN CAST(? AS INTEGER) AND CAST(? AS INTEGER)) LIMIT 2',low,high));
const rowsPlan=Object.freeze([...nine.rowsPlan,...fresh,q('SELECT upload_id,actor_member_id,target_id,purpose,expected_version,manifest_hash,created_at,expires_at,state FROM app_entry_upload_sets WHERE upload_id=? LIMIT 2',oldPdf.uploadId),q('SELECT upload_id,file_no,kind,name,replace_version,split_count,size_bytes,expected_hash,chunk_count FROM app_entry_upload_files WHERE upload_id=? LIMIT 2',oldPdf.uploadId)]);
const emptyPlan=Object.freeze([...nine.emptyPlan,...['app_entry_upload_chunks','app_entry_upload_proofs','app_entry_upload_seals'].map(t=>q('SELECT COUNT(*) n FROM '+t+' WHERE upload_id=?',oldPdf.uploadId))]);
const counts=Object.freeze(Object.fromEntries(Object.entries(nine.counts).map(([k,v])=>[k,v+(seed.keys.includes(k)||['app_entry_upload_sets','app_entry_upload_files'].includes(k)?1:0)])));
function tenthSeed(rows,actual){
 if(rows.length!==4||rows.some(x=>x?.length!==1))fail('SEED_ROWS');
 const r=Object.fromEntries(seed.keys.map((t,i)=>[t,Object.fromEntries(seed.cols[t].map(k=>[k,rows[i][0][k]]))])),[b,c,s,w]=seed.keys.map(t=>r[t]);
 if(seed.keys.some((t,i)=>Object.keys(rows[i][0]).sort().join()!==seed.cols[t].slice().sort().join())||![b.browser_hash,c.challenge_hash,s.session_hash,s.access_hash,s.csrf_hash,w.subject_fingerprint].every(hex)||c.browser_hash!==b.browser_hash||s.browser_hash!==b.browser_hash||s.challenge_hash!==c.challenge_hash||w.browser_hash!==b.browser_hash||w.session_hash!==s.session_hash||b.revoked_at!==null||s.revoked_at!==null||w.source!=='liff'||s.member_binding!=='T01-ADMIN'||typeof s.subject_ciphertext!=='string'||s.subject_ciphertext.length<16||s.subject_ciphertext.length>1024||!Number.isSafeInteger(w.started_at)||w.started_at<low||w.started_at>high||!Number.isSafeInteger(c.claimed_at)||c.claimed_at>c.completed_at||c.completed_at!==w.started_at||!Number.isSafeInteger(w.last_used_at)||w.last_used_at<Math.floor(TEN.begin/1000)-2||w.last_used_at>Math.ceil(TEN.response/1000)+2||b.expires_at!==w.started_at+3196800||!Number.isSafeInteger(s.expires_at)||s.expires_at<w.started_at+497||s.expires_at>w.started_at+502)fail('SEED_SHAPE');
 const current=sha(JSON.stringify(r));let matches=0;for(let at=w.started_at;at<=high;at++){if(sha(JSON.stringify({...r,app_session_windows:{...w,last_used_at:at}}))===TEN.newWitness)matches++;}if(actual&&matches!==1)fail('SEED_WITNESS');return current;
}
function upload(rows,state){
 if(rows.length!==2||rows.some(x=>x?.length!==1)||!['open','expired'].includes(state))fail('UPLOAD_ROWS');
 const u=rows[0][0],f=rows[1][0],m=oldPdf.files[0];
 if(u.upload_id!==oldPdf.uploadId||u.actor_member_id!=='T01-ADMIN'||u.target_id!==oldPdf.tournamentId||u.purpose!==oldPdf.purpose||u.expected_version!==oldPdf.expectedVersion||!hex(u.manifest_hash)||!Number.isSafeInteger(u.created_at)||u.created_at<Math.floor(TEN.begin/1000)-2||u.created_at>Math.ceil(TEN.response/1000)+2||u.expires_at!==u.created_at+900||u.state!==state||f.upload_id!==u.upload_id||f.file_no!==m.fileNo||f.kind!==m.kind||f.name!==m.name||f.replace_version!==m.replaceVersion||f.split_count!==m.splitCount||f.size_bytes!==m.sizeBytes||f.expected_hash!==m.contentHash||f.chunk_count!==Math.ceil(m.sizeBytes/87381))fail('UPLOAD');
 return {tenthUploadId:u.upload_id,tenthExpiresAt:u.expires_at,tenthUpload:sha(JSON.stringify([{...u,state:'open'},f])),tenthSnapshotDigest:plan.snapshotDigest(u,f)};
}
function verifyBaseline(result,actual=true){
 const c=result[0],n=nine.rowsPlan.length;if(result.length!==1+n+6||c?.length!==1||Object.keys(c[0]).length!==first.businessTables.length||first.businessTables.some((t,i)=>c[0]['n'+i]!==counts[t]))fail('BASELINE');
 const rows=result.slice(1,1+n),copy=rows.map(x=>x.map(y=>({...y})));const idx=nine.rowsPlan.findIndex(x=>x.params.includes(nine.oldPdf.uploadId)&&x.sql.includes('FROM app_entry_upload_sets WHERE upload_id=?'));if(idx<0||copy[idx]?.[0]?.state!=='expired')fail('NINTH_STATE');copy[idx][0].state='open';
 const former=nine.verifyBaseline([[Object.fromEntries(first.businessTables.map((t,i)=>['n'+i,nine.counts[t]]))],...copy],actual);
 if(actual&&sha(JSON.stringify(former))!==TEN.oldWitness)fail('OLD_WITNESS');nine.verifyPreserved([...rows,...nine.emptyPlan.map(()=>[{n:0}])],former,'expired');
 return {...former,tenthSeedSha256:tenthSeed(result.slice(1+n,5+n),actual),...upload(result.slice(5+n),'open')};
}

// After the new diagnostic, all previously accepted records must match the
// independently verified preimage. The only allowed managed transition is
// the tenth upload's expired open set; no old payload/proof/seal may appear.
function verifyPreserved(rows,base,preimage,state){
 if(!Array.isArray(rows)||rows.length!==rowsPlan.length+emptyPlan.length||!Array.isArray(preimage)||preimage.length!==rows.length||!['open','expired'].includes(state))fail('PRESERVED_SHAPE');
 if(rows.slice(rowsPlan.length).some(x=>!same(x,[{n:0}])))fail('PRESERVED_EMPTY');
 const idx=rowsPlan.findIndex(x=>x.params.includes(oldPdf.uploadId)&&x.sql.includes('FROM app_entry_upload_sets WHERE upload_id=?'));
 if(idx<0||preimage[idx]?.length!==1||preimage[idx][0].state!=='open')fail('PRESERVED_TENTH');
 const expected=preimage.map((r,i)=>i===idx?[{...r[0],state}]:r);
 if(!same(rows,expected)||!base||!same(upload(rows.slice(idx,idx+2),state),{tenthUploadId:base.tenthUploadId,tenthExpiresAt:base.tenthExpiresAt,tenthUpload:base.tenthUpload,tenthSnapshotDigest:base.tenthSnapshotDigest}))fail('PRESERVED_CHANGED');
 return true;
}
module.exports={verifyPreserved,TEN,prior,window,verifyTelemetry,verifyVersion,verifyHistory,verifyInventory,verifyLog,counts,countsPlan:nine.countsPlan,rowsPlan,emptyPlan,verifyBaseline,oldPdf};
