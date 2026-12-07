'use strict';
// Private fixture-only artifact, not the ordinary stage or production bundle.
// Build with the existing pinned toolchain, without credentials or upload.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const {NAME,DBNAME}=require('./shared-role-isolated-fixture.cjs');
const cls='SharedCredentialObjectCandidate',scope='zs-shared-isolated-v1',tag='isolated-shared-role-sqlite-v1';
const dummyDb='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const secretNames=Object.freeze(['ISOLATED_GATE_KEY','ISOLATED_AUTH_KEY','ISOLATED_AUDIT_KEY','SHARED_ROLE_SERVICE_KEY','SHARED_CREDENTIAL_PEPPER']);
const stop=x=>{throw Error('SHARED_ISOLATED_PACKAGE_NO_GO_'+x)};
function materializeIsolatedBundle({root,dir,runtimeDir,revision,access=null,httpsOrigin=null}){
 if(![root,dir,runtimeDir].every(x=>typeof x==='string'&&path.isAbsolute(x))||path.resolve(root)!==path.resolve(__dirname,'..')||!/^[a-f0-9]{40}$/.test(revision||''))stop('SCOPE');
 const base=path.join(root,'d1-staging/app-native'),entry=path.join(dir,'entry.mjs'),out=path.join(dir,'out'),conf=path.join(dir,'wrangler.json');
 if(access!==null&&(!access||Object.keys(access).sort().join(',')!=='audience,origin'||!/^https:\/\/zenryoku-smash-shared-role-isolated\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.workers\.dev$/.test(access.origin||'')||!(/^[a-f0-9]{64}$/).test(access.audience||'')))stop('ACCESS_CONFIG');
 if(httpsOrigin!==null&&(access!==null||typeof httpsOrigin!=='string'||!/^https:\/\/zenryoku-smash-shared-role-isolated\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.workers\.dev$/.test(httpsOrigin)))stop('HTTPS_CONFIG');
 const factory=httpsOrigin!==null?'createLimitedHttpsHandler':access===null?'createIsolatedHandler':'createAccessHandler',file=access===null&&httpsOrigin===null?'shared-role-isolated-worker.mjs':'shared-role-isolated-access.mjs';
 const options=httpsOrigin!==null?{origin:httpsOrigin}:access;
 fs.writeFileSync(entry,'import {'+factory+'} from '+JSON.stringify(path.join(base,file))+';\nexport {SharedCredentialObjectCandidate} from '+JSON.stringify(path.join(base,'shared-role-credential-object-candidate.mjs'))+';\nexport default '+factory+'('+JSON.stringify(revision)+(options===null?'':','+JSON.stringify(options))+');\n');
 const config={name:NAME,main:entry,compatibility_date:'2026-11-24',workers_dev:false,preview_urls:false,observability:{enabled:false},d1_databases:[{binding:'ISOLATED_DB',database_name:DBNAME,database_id:dummyDb}],durable_objects:{bindings:[{name:'SHARED_CREDENTIAL_OBJECT',class_name:cls}]},migrations:[{tag,new_sqlite_classes:[cls]}],vars:{ISOLATED_REVISION:revision,SHARED_CREDENTIAL_SCOPE:scope}};
 if(httpsOrigin!==null)config.vars.ISOLATED_HTTPS_WINDOW='closed';
 fs.writeFileSync(conf,JSON.stringify(config));
 const run=spawnSync(path.join(runtimeDir,'node_modules','.bin','wrangler'),['deploy','--dry-run','--config',conf,'--outdir',out],{cwd:root,env:{PATH:process.env.PATH||'',HOME:dir,CI:'true',WRANGLER_SEND_METRICS:'false'},encoding:'utf8',timeout:120000,maxBuffer:2*1024*1024});
 if(run.error||run.status!==0)stop('OFFLINE_BUILD');
 const files=fs.readdirSync(out).filter(p=>/\.(?:js|mjs)$/.test(p));if(files.length!==1)stop('MODULE_COUNT');
 const source=fs.readFileSync(path.join(out,files[0]),'utf8'),bytes=Buffer.byteLength(source);
 if(!bytes||bytes>64*1024*1024||!source.includes(cls)||!source.includes(revision)||!source.includes('ZS_SHARED_ROLE_ISOLATED_20261206'))stop('BUNDLE');
 return {source,bytes,digest:crypto.createHash('sha256').update(source).digest('hex'),revision,config,secretNames,fixtureOnly:true,accessProtectedCandidate:access!==null,limitedHttpsCandidate:httpsOrigin!==null,deploymentAllowed:false};
}
module.exports={materializeIsolatedBundle,secretNames,cls,scope,dummyDb};
