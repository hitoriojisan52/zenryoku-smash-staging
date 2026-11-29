'use strict';
const path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const {ids,loadNrArt,loadNrArtworkUpdates,webpSquare}=require('./my-smash-nr-art.cjs');
const keys=ids.map(id=>'smash-nr-v2-'+id+'.webp');
const sum=values=>Object.values(values).reduce((n,v)=>n+Buffer.from(v,'base64').length,0);
const webp240=b=>webpSquare(b,240);
function encode240(images,python=process.env.ZS_NR_ART_PYTHON||'python3'){
 const run=spawnSync(python,[path.join(__dirname,'my-smash-nr-delivery.py')],{input:JSON.stringify(images),encoding:'utf8',timeout:90000,maxBuffer:12*1024*1024,env:{PATH:process.env.PATH||'',PYTHONNOUSERSITE:'1'}});
 if(run.error||run.status!==0)throw Error('N/R delivery encoder failed: '+String(run.stderr||run.error||'').slice(0,500));
 const out=JSON.parse(run.stdout),names=Object.keys(images).sort();
 if(!out||Array.isArray(out)||JSON.stringify(Object.keys(out).sort())!==JSON.stringify(names))throw Error('N/R delivery encoder keys mismatch');
 const hashes=new Set();
 for(const name of names){const b=Buffer.from(out[name],'base64');if(!webp240(b)||b.toString('base64')!==out[name])throw Error('N/R delivery WebP mismatch: '+name);hashes.add(crypto.createHash('sha256').update(b).digest('hex'));}
 if(hashes.size!==names.length||sum(out)>=sum(images))throw Error('N/R delivery must be unique and smaller');
 return out;
}
// Preserve the initial 320px bytes for the immutable refresh receipt/replay.
// A full final overlay is mandatory: never optimize before the one-time refresh.
function prepareNrDelivery(root,legacy){
 const initial=loadNrArt(root),work=loadNrArtworkUpdates(root,initial);
 for(const [k,v] of Object.entries(work.assets))if(legacy[k]!==v)throw Error('N/R verified build source mismatch: '+k);
 if(Object.keys(work.initialOverrides).length===0)return {assets:legacy,initialOverrides:{},optimized:false};
 const manifest=require('node:fs').readFileSync(path.join(root,'d1-staging/app-native/my-smash-nr-catalog-v2-art-manifest.json'),'utf8'),release=JSON.parse(manifest);
 if(Object.keys(initial).length!==80||Object.keys(work.initialOverrides).length!==release.finalRemaining)return {assets:legacy,initialOverrides:work.initialOverrides,optimized:false};
 if(keys.some(k=>!initial[k]||!work.assets[k]))throw Error('N/R incomplete source');
 const optimized=encode240(work.assets);
 return {assets:{...legacy,...optimized},initialOverrides:initial,optimized:true,beforeBytes:sum(work.assets),afterBytes:sum(optimized)};
}
// Content tags for the actual public delivery bytes, never the audit snapshot.
function nrDeliveryEtags(assets){
 return Object.fromEntries(keys.filter(k=>Object.hasOwn(assets,k)).map(k=>[k,'"'+crypto.createHash('sha256').update(Buffer.from(assets[k],'base64')).digest('hex')+'"']));
}
module.exports={prepareNrDelivery,encode240,webp240,nrDeliveryEtags};
