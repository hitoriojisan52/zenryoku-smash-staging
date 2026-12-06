'use strict';
// Secret-free artifact construction from exactly the reviewed draft head.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const revision='b32284049b6507fe6909f29d224b99ca45aed1c6';
(async()=>{
 const [root,dir,runtimeDir,dest]=process.argv.slice(2).map(x=>path.resolve(x));
 if(execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim()!==revision)throw Error('CANDIDATE_SHA');
 fs.mkdirSync(dir,{recursive:true});
 const fixture=await require(path.join(root,'scripts/shared-role-isolated-initialize.cjs')).prepare(root,revision);
 const built=require(path.join(root,'scripts/shared-role-isolated-package.cjs')).materializeIsolatedBundle({root,dir,runtimeDir,revision});
 const bytes=Buffer.from(JSON.stringify({revision,fixture,bundle:{source:built.source,digest:built.digest,revision}}));
 const digest=crypto.createHash('sha256').update(bytes).digest('hex');
 fs.writeFileSync(dest,bytes,{flag:'wx'});
 fs.appendFileSync(process.env.GITHUB_OUTPUT,'digest='+digest+'\n');
 console.log('ISOLATED_ARTIFACT '+JSON.stringify({revision,digest,bytes:bytes.length,fixtureDigest:fixture.bodyDigest,bundleDigest:built.digest,statements:fixture.statements}));
})().catch(()=>{console.error('ISOLATED_ARTIFACT_BUILD_FAILED');process.exitCode=1});
