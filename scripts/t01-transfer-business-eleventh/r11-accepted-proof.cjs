'use strict';
// Exact prior successful schema and version ACK, no application dispatch.
// Cloudflare deployments list defaults to 10. Always request page 1/100 and
// verify the complete retained identities, not a truncated prefix.
const crypto=require('node:crypto'),ten=require('./tenth-stop-proof.cjs'),p=require('../t01-transfer-business-tenth/t01-transfer-cold-provider.cjs'),first=require('../t01-transfer-retained/old-stop-proof.cjs'),h=require('../t01-provider-execution.cjs'),second=require('../t01-transfer-history/second-stop-proof.cjs');
const R11=Object.freeze({run:52886101651,offline:163726543970,job:163727032181,workflow:475120101,permit:8241772867,main:'d8980baf05097e5a90ecaddb93c27c089d569f02',version:'e09178ca-9aa3-4a61-be7e-e2489a3e1873',bundle:'276c77045811f684a0360423a7d4bf41b602efe8a43be9ca08a81043379a9022',start:Date.parse('2026-12-31T02:27:22Z'),end:Date.parse('2026-12-31T02:42:22Z'),witness:'80da941bb8e7d5c5d9473d8f4e524d0d6f140a1193552011f96b07dc8ba25270',plan:'d1f26b156403fb1b68133281c0ebd86cf2a08d1eed68a01edb7b1abc4ce83947',logSha:'c0c256b0a86658be83b4c103fbf3427c6beb4436f06faf37f68ebe49f7ce4be3'});
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),fail=x=>{throw Error('T01_R11_ACCEPTED_'+x)},window=p.telemetryQuery(R11.start,R11.end);
function verifyLog(log){const ls=log.split(/\r?\n/),lines=ls.filter(x=>/^\S+ T01_R11_MIGRATION /.test(x));
 if(lines.length!==32||sha(lines.join('\n')+'\n')!==R11.logSha||ls.filter(x=>/^\S+ T01_PROVIDER_FIXED_DEPLOYMENT_HISTORY$/.test(x)).length!==1)fail('LOG_PIN');
 const last=JSON.parse(lines.at(-1).split(' T01_R11_MIGRATION ')[1]);if(last.phase!=='VERSION_ACK'||last.version!==R11.version)fail('ACK_PIN');return true;}
function deploymentPage(response,expected){const rows=response?.result?.deployments,i=response?.result_info;
 if(response?.success!==true||!Array.isArray(rows)||rows.length!==expected||expected<1||expected>=100||i!=null&&(typeof i!=='object'||Array.isArray(i)||i.page!==undefined&&i.page!==1||i.per_page!==undefined&&i.per_page!==100||i.count!==undefined&&i.count!==expected||i.total_count!==undefined&&i.total_count!==expected||i.total_pages!==undefined&&i.total_pages!==1))fail('DEPLOYMENT_PAGE');return response.result;}
function verifyAcceptedHistory(response){const result=deploymentPage(response,11),id=h.verifyDeployment({deployments:[result.deployments[0]]},R11.version);
 h.verifyFixedDeploymentHistory(result,[{version:R11.version,deployment:id},...ten.prior.slice().reverse()]);return id;}
function verifyHistory(response,acceptedDeployment,newVersion){const expected=[{version:R11.version,deployment:acceptedDeployment},...ten.prior.slice().reverse()],r=deploymentPage(response,newVersion?12:11);
 if(newVersion){if(expected.some(x=>x.version===newVersion))fail('DUPLICATE_VERSION');const id=h.verifyDeployment({deployments:[r.deployments[0]]},newVersion);expected.unshift({version:newVersion,deployment:id});}
 return h.verifyFixedDeploymentHistory(r,expected);}
function verifyInventory(x,newVersion){return second.verifyVersionInventory(x,[...ten.prior.map(v=>v.version),R11.version,...(newVersion?[newVersion]:[])]);}
function verifyVersion(v,now){const ex=v?.bindings?.find(x=>x.name==='T01_EXPIRES')?.text,src=Buffer.from(v?.modules?.[0]?.content_base64??'','base64');if(!/^\d{13}$/.test(ex??'')||Number(ex)<R11.start||Number(ex)>R11.end||now<R11.end||Number(ex)>=now||sha(src)!==R11.bundle)fail('VERSION');
 p.verifyVersion(v,R11.version,p.bindings(first.OLD.database,{T01_GATE:'not-read',T01_AUTH:'not-read',T01_AUDIT:'not-read'},Number(ex)),src);return true;}
function verifyNoTraffic(t){if(t?.run?.accountId!==p.ACCOUNT||t.run.dry!==true||t.run.status!=='COMPLETED'||t.statistics?.abr_level!==undefined&&t.statistics.abr_level!==1||t.events?.count!==0||!Array.isArray(t.events.events)||t.events.events.length!==0)fail('TRAFFIC');return true;}
function verifyRetainedBaseline(baselineRows,emptyRows,actual=true){if(!Array.isArray(emptyRows)||emptyRows.length!==ten.emptyPlan.length||emptyRows.some(x=>x?.length!==1||x[0].n!==0))fail('EMPTY');const base=ten.verifyBaseline(baselineRows,actual);if(actual&&sha(JSON.stringify(base))!==R11.witness)fail('PREIMAGE');return base;}
module.exports={R11,window,verifyLog,verifyAcceptedHistory,verifyHistory,verifyInventory,verifyVersion,verifyNoTraffic,verifyRetainedBaseline,priorVersionIds:[...ten.prior.map(v=>v.version),R11.version]};
