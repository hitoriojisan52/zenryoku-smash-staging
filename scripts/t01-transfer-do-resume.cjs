'use strict';
// Recovery of the actual V6 stop: no replay of the authenticated XLSX write,
// confirmed XLSX read, over-limit rejection, or any prior completed segment.
const {createHash}=require('node:crypto');
const p=require('./t01-transfer-do-plan.cjs'),runner=require('./t01-transfer-do-segment-runner.cjs');
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v),same=(a,b)=>stable(a)===stable(b),hash=x=>createHash('sha256').update(x).digest('hex');
const fail=x=>{throw Error('T01_DO_RESUME_'+x+'_NO_RETRY')};
const V6=Object.freeze({run:52908629270,main:'b3b6565c3263d82ac0b268fab12a7582d0e4d482',permit:8245283375,offline:163800424556,execute:163800815016,partlySent:61,priorPassed:354,priorPaired:47,witness:'535f9bb8a42a67263165c0b34e0df0905d28197efa3c4de7510064a7dd21ec53',versions:[
 {version:'f7463392-5da2-4dcf-8412-e74b85d42d76',deployment:'94aaf9e0-d989-414e-8a3c-0a90d35fcf71',expiry:1798695846852},
 {version:'06a2d15b-74ce-451d-828c-ade133326cf8',deployment:'4bbd5127-1990-4b6d-bdbe-f1f1d5c535ba',expiry:1798696746563},
 {version:'98f4621b-05db-45f6-ade9-4fdf3d0091e6',deployment:'340f1b4e-2204-464c-b7a3-cbcc8cb957fb',expiry:1798697646611},
 {version:'87157a9e-6e7a-41e5-8288-de1c74d3008a',expiry:1798698547509}]});
const oid=p.FIXTURE+'-xlsx-max-save',digest='fe61e0a27995ff288a0cda070e4769d67bb5b3d9a0d5121609914a4713418587',size=1048576,chunk=87381,part=262143;
const archivePlan={sql:'SELECT part_no,data FROM app_entry_capacity_parts WHERE operation_id=? ORDER BY part_no',params:[oid]};
const fields={documents:'operation_id',versions:'operation_id',parts:'operation_id',uploads:'upload_id',uploadFiles:'upload_id',uploadSeals:'upload_id'};
function proveResume(snapshot,prior,archive,{productionTimes=true}={}){
 runner.checkedSnapshot(snapshot,p.FIXTURE,p.FIXTURE_REVISION);
 const current=Object.fromEntries(Object.entries(snapshot).map(([k,v])=>[k,v.filter(x=>!fields[k]||x[fields[k]]!==oid)]));
 if(hash(stable(current))!==prior)fail('PREIMAGE');
 const selected=k=>snapshot[k].filter(x=>x[fields[k]]===oid),doc=selected('documents'),version=selected('versions'),parts=selected('parts'),u=selected('uploads'),f=selected('uploadFiles'),seal=selected('uploadSeals');
 const n=Math.ceil(size/part);if([doc,version,u,f,seal].some(v=>v.length!==1)||parts.length!==n)fail('COUNT');
 let j;try{j=JSON.parse(doc[0].response_json)}catch{fail('RECEIPT');}
 if(!same(j,{operationId:oid,mode:'original',version:1,tournamentId:p.FIXTURE,contentHash:digest,sizeBytes:size,_entryWriteVersion:2})||!same(version[0],{kind:'original',tournament_id:p.FIXTURE,version:1,operation_id:oid,content_hash:digest,size_bytes:size,part_count:n})||!same(f[0],{upload_id:oid,file_no:0,kind:'original',size_bytes:size,expected_hash:digest,chunk_count:Math.ceil(size/chunk)})||!same(seal[0],{upload_id:oid,file_no:0,content_hash:digest}))fail('RECEIPT');
 const x=u[0];if(x.actor_member_id!=='T01-ADMIN'||x.target_id!==p.FIXTURE||x.purpose!=='document-original'||x.expected_version!==0||x.state!=='committed'||!/^[a-f0-9]{64}$/.test(x.manifest_hash)||!Number.isSafeInteger(x.created_at)||x.expires_at!==x.created_at+900||(productionTimes&&(x.created_at*1000<1798697650000||x.created_at*1000>1798698200000)))fail('UPLOAD');
 if(snapshot.uploadChunks.some(x=>x.upload_id===oid)||snapshot.uploadProofs.some(x=>x.upload_id===oid)||!Array.isArray(archive)||archive.length!==n)fail('STAGING');
 const bytes=[];for(let i=0;i<n;i++){const z=archive[i],b=Buffer.from(z.data??'','base64'),len=Math.min(part,size-i*part);if(z.part_no!==i||typeof z.data!=='string'||b.toString('base64')!==z.data||b.length!==len||!same(parts[i],{operation_id:oid,part_no:i,n:z.data.length}))fail('ARCHIVE');bytes.push(b);}
 if(hash(Buffer.concat(bytes))!==digest)fail('ARCHIVE_SHA');
 return hash(stable(snapshot));
}
module.exports={V6,archivePlan,proveResume};
