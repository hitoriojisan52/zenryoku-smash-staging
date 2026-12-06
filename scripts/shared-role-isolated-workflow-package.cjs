'use strict';
// Builds one Worker module from the exact verified original fixture bundle.
// No Cloudflare token, no uploads. The old remote-proxy artifact is retained
// for regression only and is never an input to a live deployment of Workflows.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),zlib=require('node:zlib');
const {REVISION}=require('./shared-role-isolated-workflow-engine.cjs');
const digest=x=>crypto.createHash('sha256').update(x).digest('hex');
async function build({artifact,runtimeDir}){
 if(artifact?.revision!==REVISION||artifact.bundle?.revision!==REVISION||typeof artifact.bundle?.source!=='string'||digest(artifact.bundle.source)!==artifact.bundle.digest)throw Error('WORKFLOW_BUNDLE_INPUT');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-workflow-bundle-'));
 try{
  for(const name of ['shared-role-isolated-workflow-entry.mjs','shared-role-isolated-workflow-engine.cjs','shared-role-isolated-scenario-core.cjs'])fs.copyFileSync(path.join(__dirname,name),path.join(dir,name),fs.constants.COPYFILE_EXCL);
  fs.writeFileSync(path.join(dir,'isolated-reviewed-bundle.mjs'),artifact.bundle.source,{flag:'wx'});
  const esbuild=require(require.resolve('esbuild',{paths:[runtimeDir]}));
  const result=await esbuild.build({absWorkingDir:dir,entryPoints:['shared-role-isolated-workflow-entry.mjs'],bundle:true,format:'esm',platform:'browser',target:'es2022',write:false,external:['cloudflare:workers','cloudflare:workflows'],legalComments:'none',logLevel:'silent',metafile:true});
  if(result.outputFiles.length!==1||!result.metafile)throw Error('WORKFLOW_BUNDLE_OUTPUT');
  const imports=Object.values(result.metafile.outputs).flatMap(x=>x.imports??[]);
  if(imports.some(x=>!x.external||!['cloudflare:workers','cloudflare:workflows'].includes(x.path)))throw Error('WORKFLOW_BUNDLE_IMPORT');
  const source=result.outputFiles[0].text;
  if(!source.includes(REVISION)||!source.includes('SharedRoleIsolatedWorkflow')||!source.includes('SharedCredentialObjectCandidate')||zlib.gzipSync(source).length>=3*1024*1024)throw Error('WORKFLOW_BUNDLE_SIZE');
  return {revision:REVISION,originalDigest:artifact.bundle.digest,source,digest:digest(source)};
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
module.exports={build};
if(require.main===module){(async()=>{
 const [artifactPath,runtimeDir,out]=process.argv.slice(2);
 const a=JSON.parse(fs.readFileSync(artifactPath,'utf8'));
 const bundle=await build({artifact:a,runtimeDir});
 const b=await build({artifact:a,runtimeDir});
 if(bundle.digest!==b.digest)throw Error('WORKFLOW_BUNDLE_NONDETERMINISTIC');
 const raw=Buffer.from(JSON.stringify(bundle));fs.writeFileSync(out,raw,{flag:'wx'});
 console.log('GEN197_WORKFLOW_BUNDLE '+JSON.stringify({originalDigest:bundle.originalDigest,bundleDigest:bundle.digest,bytes:raw.length}));
})().catch(()=>{console.error('GEN197_WORKFLOW_BUNDLE_FAILED');process.exitCode=1})}
