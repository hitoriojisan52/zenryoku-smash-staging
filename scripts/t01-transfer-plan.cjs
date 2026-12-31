'use strict';
// Pure synthetic plan. No credentials/network/deployment. Old semantic cases
// remain the source of truth, expanded into bounded request evidence.
const {createHash}=require('node:crypto'),load=require('./t01-stage-load-evidence.cjs');
const CHUNK=87381,MAX=3145728;
const sha=b=>createHash('sha256').update(b).digest('hex');
const fail=x=>{throw Error('T01_TRANSFER_PLAN_'+x)};
function file(raw,kind,name=null,replaceVersion=null,splitCount=null){
 if(typeof raw!=='string')fail('RAW');const bytes=Buffer.from(raw,'base64');if(bytes.toString('base64')!==raw||!bytes.length)fail('RAW');
 return {bytes,kind,name,replaceVersion,splitCount};
}
function expandWrite(action){
 const body=structuredClone(action.body),files=[],refs=[];
 if(action.route==='tournament'){
  if(body.attachments)for(const a of body.attachments){files.push(file(a.fileBase64,a.kind==='template'?'original':a.kind,a.name,a.replaceVersion));delete a.fileBase64;refs.push(x=>a.fileRef=x);}
  if(body.originals)for(const k of Object.keys(body.originals)){files.push(file(body.originals[k],k==='template'?'original':k));refs.push(x=>body.originals[k]=x);}
  if(body.registration?.templateBase64){files.push(file(body.registration.templateBase64,'original'));delete body.registration.templateBase64;refs.push(x=>body.registration.templateRef=x);}
 }else if(action.route==='document-save'){
  const key=Object.hasOwn(body,'templateBase64')?'templateBase64':'fileBase64';if(Object.hasOwn(body,key)){
   files.push(file(body[key],body.mode==='guidance-original'?'guidance':body.mode==='copy'?'copy':'original',null,null,body.splitCount??null));delete body[key];refs.push(x=>body[key==='templateBase64'?'templateRef':'fileRef']=x);
  }
 }
 if(!files.length)return {name:action.name,prepare:[],final:{...action,body},negative:null};
 const uploadId=body.operationId,purpose=action.route==='tournament'?'tournament':({'original':'document-original','guidance-original':'document-guidance','copy':'document-copy','registration-layout':'document-layout'})[body.mode];if(!purpose)fail('PURPOSE');
 const meta=files.map((f,i)=>({fileNo:i,kind:f.kind,name:f.name,replaceVersion:f.replaceVersion,splitCount:f.splitCount,sizeBytes:f.bytes.length,contentHash:sha(f.bytes)}));
 const begin={name:action.name+'-begin',route:'upload-begin',body:{uploadId,tournamentId:body.tournamentId,expectedVersion:body.expectedVersion,purpose,files:meta},expected:200};
 const invalid=meta.length>6||meta.some(f=>f.sizeBytes>(f.kind==='guidance'?2097152:1048576))||meta.reduce((n,f)=>n+f.sizeBytes,0)>MAX;
 if(invalid)return {name:action.name,prepare:[],final:null,negative:{...begin,expected:400}};
 const prepare=[begin];
 for(const [i,f] of files.entries()){
  for(let j=0;j<Math.ceil(f.bytes.length/CHUNK);j++){
   const b=f.bytes.subarray(j*CHUNK,(j+1)*CHUNK),digest=sha(b);prepare.push({name:action.name+'-chunk-'+i+'-'+j,route:'upload-chunk',body:{uploadId,fileNo:i,chunkNo:j,data:b.toString('base64')},expected:200,digest});
  }
  for(let j=0;j<Math.ceil(f.bytes.length/CHUNK);j++){
   const b=f.bytes.subarray(j*CHUNK,(j+1)*CHUNK);prepare.push({name:action.name+'-verify-'+i+'-'+j,route:'upload-verify',body:{uploadId,fileNo:i,chunkNo:j},expected:200,digest:sha(b)});
  }
  prepare.push({name:action.name+'-seal-'+i,route:'upload-seal',body:{uploadId,fileNo:i},expected:200,digest:meta[i].contentHash,sizeBytes:f.bytes.length});
  refs[i]({uploadId,fileNo:i,contentHash:meta[i].contentHash});
 }
 body.uploadId=uploadId;
 return {name:action.name,prepare,final:{...action,body},negative:null};
}
function expandRead(action,bytes){
 if(!(bytes instanceof Buffer)||!bytes.length)fail('READ_BYTES');
 const mode=action.route==='list'?'public-guidance':action.body.mode==='guidance-original'?'guidance':action.body.mode;
 if(!['guidance','original','copy','public-guidance'].includes(mode))fail('READ_MODE');
 const key={mode,tournamentId:action.body.tournamentId,version:action.body.version},role=action.role??'admin',digest=sha(bytes),chunkCount=Math.ceil(bytes.length/CHUNK);
 const steps=[{name:action.name+'-manifest',route:'document-manifest',role,body:key,expected:200,digest,sizeBytes:bytes.length,chunkCount}];
 for(let n=0;n<chunkCount;n++){const b=bytes.subarray(n*CHUNK,(n+1)*CHUNK);steps.push({name:action.name+'-chunk-'+n,route:'document-chunk',role,body:{...key,chunkNo:n},expected:200,digest,sizeBytes:b.length,chunkDigest:sha(b)});}
 return {name:action.name,read:steps,digest,sizeBytes:bytes.length};
}
function fixedPlan({fixtureId,year,splitProof},f=load.fixture()){
 const p=load.peakPlan({fixtureId,year,pins:{origin:load.ORIGIN},isolated:true,noOutboundLine:true},f);
 const splitId=fixtureId+'-split',base={...p.actions[0].body,tournamentId:splitId,operationId:fixtureId+'-split-seed'};delete base.attachments;
 const addSeed=[{name:'split-seed',route:'tournament',body:base},
  {name:'split-original',route:'document-save',body:{mode:'original',operationId:fixtureId+'-split-original',expectedVersion:0,tournamentId:splitId,fileBase64:f.xl.toString('base64')}},
  {name:'split-layout',route:'document-save',body:{mode:'registration-layout',operationId:fixtureId+'-split-layout',expectedVersion:0,tournamentId:splitId,tournamentVersion:1,reviewed:true,layout:{version:1,templateHash:f.manifest.xl,rows:[{sheet:'Fixture',cell:'A1',categoryId:'MS',source:'player|1|name',step:1,capacity:1,required:true}],common:[]},templateBase64:f.xl.toString('base64')}}];
 const seeds=addSeed.map(expandWrite);
 for(let i=0;i<2;i++)seeds.push({name:'split-apply-'+i,prepare:[],final:{name:'split-apply-'+i,route:'application',body:{operationId:fixtureId+'-split-apply-'+i,applicationId:splitId+'-app-'+i,tournamentId:splitId,expectedVersion:0,ownerMemberId:'T01-MEMBER',categoryId:'MS',action:'approve',rank:null,players:[{memberId:null,name:'架空選手'+i,affiliation:'架空所属',gender:'male',consent:true}],reason:'',memo:'',ackExternalDuplicate:false}},negative:null});
 seeds.push({name:'split-export',prepare:[],final:{name:'split-export',route:'export',body:{tournamentId:splitId,associationYear:year}},negative:null});
 const readBytes={'pdf-max-read':f.pdfMax,'pdf-max-member-read':f.pdfMax,'xlsx-max-read':f.xl,'split-zip-max-read':f.zip,...Object.fromEntries(f.six.map((b,i)=>['six-max-read-'+(i+1),b]))};
 const convert=a=>Object.hasOwn(readBytes,a.name)?expandRead(a,readBytes[a.name]):expandWrite(a);
 const actions=p.actions.map(convert),split=splitProof?p.split(splitProof).map(convert):null,race=p.concurrent.map(expandWrite);
 // fixed maximum includes a legal synthetic snapshot hash placeholder only
 // for offline budget sizing. Execution must supply the actual read witness.
 const boundSplit=split??p.split({tournamentId:splitId,fictional:true,splitCount:2,originalVersion:1,registrationVersion:1,originalHash:f.manifest.xl,snapshotHash:'0'.repeat(64)}).map(convert);
 const count=x=>x.read?.length??((x.prepare?.length??0)+(x.final?1:0)+(x.negative?1:0));
 const calls=6+[...seeds,...actions,...boundSplit,...race].reduce((n,x)=>n+count(x),0);
 const all=[...seeds,...actions,...boundSplit,...race].flatMap(x=>x.read??[...(x.prepare??[]),...(x.final?[x.final]:[]),...(x.negative?[x.negative]:[])]);
 const maxBody=Math.max(...all.map(x=>Buffer.byteLength(JSON.stringify(x.body))));
 const transferBytes=all.filter(x=>x.route==='upload-chunk').reduce((n,x)=>n+Buffer.from(x.body.data,'base64').length,0);
 if(maxBody>120000||calls>600)fail('BOUND');
 return {fixtureId,year,seeds,actions,split,race,calls,maxBody,transferBytes,requiresActualSplitProof:!splitProof};
}
module.exports={CHUNK,expandWrite,expandRead,fixedPlan};
