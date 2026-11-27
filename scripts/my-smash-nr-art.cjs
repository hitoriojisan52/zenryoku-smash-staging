'use strict';
// Public non-personal artwork only. A metadata-only draft ships no N/R v2 files.
// Marking the manifest verified requires inspecting the approved originals; hashes
// and source labels are integrity checks, not proof of visual equivalence.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const patterns='111211122122212121222222212222';
const ids=Object.freeze(['N','R'].flatMap(r=>Array.from({length:r==='N'?50:30},(_,i)=>r+'-'+String(i+1).padStart(2,'0'))));
function approvedReference(id){
 if(!ids.includes(id))return null;
 const n=Number(id.slice(2));
 if(id[0]==='N')return n<=20?{reference:'my_smash_nr_art_N01_N20.zip',sourceCard:id}:{reference:'ポップアニメ_badminton技カード30選.png',sourceCard:id,pattern:2};
 return {reference:'R-pattern-'+patterns[n-1]+'.png',sourceCard:id,pattern:Number(patterns[n-1]),row:Math.floor((n-1)/6)+1,column:(n-1)%6+1};
}
// Canonical opaque, non-animated 320px WebP, no ancillary chunks/metadata.
// VP8 and VP8L are accepted; normalize RGB during preparation.
function webp320(b){
 if(!Buffer.isBuffer(b)||b.length<26||b.length>60000||b.toString('ascii',0,4)!=='RIFF'||b.readUInt32LE(4)!==b.length-8||b.toString('ascii',8,12)!=='WEBP')return false;
 const type=b.toString('ascii',12,16),n=b.readUInt32LE(16);
 if(20+n+(n%2)!==b.length)return false;
 if(type==='VP8 ')return n>=10&&(b[20]&1)===0&&b[23]===0x9d&&b[24]===1&&b[25]===0x2a&&(b.readUInt16LE(26)&0x3fff)===320&&(b.readUInt16LE(28)&0x3fff)===320;
 if(type==='VP8L'&&n>=5&&b[20]===0x2f){const x=b.readUInt32LE(21);return (x&0x3fff)===319&&((x>>>14)&0x3fff)===319&&(x>>>28)===0;}
 return false;
}
function loadNrArt(root){
 const base=path.join(root,'d1-staging/app-native'),dir=path.join(base,'art','nr-v2'),manifestPath=path.join(base,'my-smash-nr-catalog-v2-art-manifest.json');
 const m=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
 if(m.status==='candidate_metadata_only'&&m.binaryFilesCommitted===false){
  if(fs.existsSync(dir)&&fs.readdirSync(dir).length)throw Error('N/R v2 partial binaries must not ship');
  return {};
 }
 if(m.status!=='verified_assets'||m.binaryFilesCommitted!==true||m.remaining!==0||!Array.isArray(m.items)||m.items.length!==80)throw Error('N/R v2 full verified asset manifest required');
 const files=fs.readdirSync(dir).sort(),expected=ids.map(x=>x+'.webp').sort();
 if(files.length!==expected.length||files.some((x,i)=>x!==expected[i]))throw Error('N/R v2 asset set mismatch');
 const entries=new Map(m.items.map(x=>[x.artKey,x])),hashes=new Set(),assets={};
 if(entries.size!==80)throw Error('N/R v2 duplicate art keys');
 for(const id of ids){
  const key='NR2-'+id,v=entries.get(key),ref=approvedReference(id),b=fs.readFileSync(path.join(dir,id+'.webp'));
  if(!v||!Object.keys(ref).every(k=>v[k]===ref[k])||v.width!==320||v.height!==320||!webp320(b)||v.bytes!==b.length||v.sha256!==crypto.createHash('sha256').update(b).digest('hex')||hashes.has(v.sha256))throw Error('N/R v2 artwork mismatch: '+id);
  hashes.add(v.sha256);assets['smash-nr-v2-'+id+'.webp']=b.toString('base64');
 }
 return assets;
}
module.exports={ids,approvedReference,webp320,loadNrArt};
