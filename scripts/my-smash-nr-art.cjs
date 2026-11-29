'use strict';
// Public non-personal artwork only. A metadata-only draft ships no N/R v2 files.
// Marking the manifest verified requires inspecting the approved originals; hashes
// and source labels are integrity checks, not proof of visual equivalence.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const patterns='111211122122212121222222212222';
const ids=Object.freeze(['N','R'].flatMap(r=>Array.from({length:r==='N'?50:30},(_,i)=>r+'-'+String(i+1).padStart(2,'0'))));
// SHA-256 pins from the user-approved N01–20 original ZIP; no re-encoding.
const approvedOriginalHashes=Object.freeze({
 "N-01": "94cdb7e213150b6450785196a702501a46cb40d06f0f8521b1ee2ab3fcbfa9b7",
 "N-02": "9d8b40c42148aaf8f9cd3b143849134b1beebc0b8e7a687300a1a75c116ab785",
 "N-03": "87e2fec79e95a3eb77f67f282034607458e82127745cccc1ee3284f0eef7c3b0",
 "N-04": "07b29b75037316227ff07b83833ee3b3161cdc5cb110db62751f1043a0182339",
 "N-05": "e2760a5e543a09d69e0f1c97643a43f6044b012735d5938158bc2b8913d1577b",
 "N-06": "93d049e160ba20f84a0be63671c9cc83f71d57261e23954c4bfa809fef136f3e",
 "N-07": "cf719680e75fcd33ce91b30456ad37ecfdc3b8d0ca7e0a6e8d4da33a98bd35bb",
 "N-08": "18e17cfbf984fb1f19d2336b1c3959a3582c872296c3f7597a748dfd9e636a48",
 "N-09": "84b530578ad81c07a42ad8388cf4f96739161f352f83846dabf6ec72cc40d5df",
 "N-10": "71d33894cf6bbd741ede32f77637d296c58be998fa46971715ece2e268b498ac",
 "N-11": "fc4b19b8372cc054a87332c152b6f624edfc7584805ce757978cf6db29e15d08",
 "N-12": "1a0af6b3a8e682f0d2b69e534c5a05594919098febda1929395dc91081ecfb02",
 "N-13": "035997bb00530668a7d91632f704df952bbe2a95a0a3901fbccc982ae8573c6f",
 "N-14": "50837b3020c651919bcd069ba37a0ea1f4b84ba0b61c784d26db12b0b196a19a",
 "N-15": "83bb62a6069e75395a82f9d4a0a3691710a8d02286af9e84d2b39f55536efa73",
 "N-16": "1208048562a0b2ed74d79c2c1351bd75caecd2c6c8e80d307be65d25bccfb474",
 "N-17": "cb0a42392e213b4a5628e72ea3f56af3c68f1927f356340bfe0a36e166d76310",
 "N-18": "94076d0b5e6a94b90587a9a97034d3bfc9db2620a8d22d060db3eca4003fc9c9",
 "N-19": "255b62405b91bc7f3b53a0b43866e12cbb089f4488b1bd58e6b81387b425963f",
 "N-20": "90edba2ce0e76527a0c51083f64e60186c72de049ed7cc575ed15410d03c7b7c"
});
function approvedReference(id){
 if(!ids.includes(id))return null;
 const n=Number(id.slice(2));
 if(id[0]==='N')return n<=20?{reference:'my_smash_nr_art_N01_N20.zip',sourceCard:id}:{reference:'ポップアニメ_badminton技カード30選.png',sourceCard:id,pattern:2};
 return {reference:'R-pattern-'+patterns[n-1]+'.png',sourceCard:id,pattern:Number(patterns[n-1]),row:Math.floor((n-1)/6)+1,column:(n-1)%6+1};
}
// Canonical opaque, non-animated 320px WebP, no ancillary chunks/metadata.
// VP8 and VP8L are accepted; normalize RGB during preparation.
function webpSquare(b,size){
 if(size!==320&&size!==240)return false;
 if(!Buffer.isBuffer(b)||b.length<26||b.length>60000||b.toString('ascii',0,4)!=='RIFF'||b.readUInt32LE(4)!==b.length-8||b.toString('ascii',8,12)!=='WEBP')return false;
 const type=b.toString('ascii',12,16),n=b.readUInt32LE(16);
 if(20+n+(n%2)!==b.length)return false;
 if(type==='VP8 ')return n>=10&&(b[20]&1)===0&&b[23]===0x9d&&b[24]===1&&b[25]===0x2a&&(b.readUInt16LE(26)&0x3fff)===size&&(b.readUInt16LE(28)&0x3fff)===size;
 if(type==='VP8L'&&n>=5&&b[20]===0x2f){const x=b.readUInt32LE(21);return (x&0x3fff)===size-1&&((x>>>14)&0x3fff)===size-1&&(x>>>28)===0;}
 return false;
}
const webp320=b=>webpSquare(b,320);
function loadNrArt(root){
 const base=path.join(root,'d1-staging/app-native'),dir=path.join(base,'art','nr-v2'),manifestPath=path.join(base,'my-smash-nr-catalog-v2-art-manifest.json');
 const m=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
 if(m.status==='candidate_metadata_only'&&m.binaryFilesCommitted===false){
  if(fs.existsSync(dir)&&fs.readdirSync(dir).length)throw Error('N/R v2 partial binaries must not ship');
  return {};
 }
 const provisional=m.status==='verified_provisional_assets';
 if(!['verified_assets','verified_provisional_assets'].includes(m.status)||m.binaryFilesCommitted!==true||m.remaining!==0||!Array.isArray(m.items)||m.items.length!==80)throw Error('N/R v2 full verified asset manifest required');
 // Provisional is a complete, byte-verified release, not a final artwork approval.
 // Only the explicitly selected originals or aligned working candidates qualify.
 let work=null,rSelections=null;
 if(provisional){
  const counts={approved:0,provisional_candidate:0,provisional_placeholder:0};
  for(const x of m.items){if(!Object.hasOwn(counts,x.status))throw Error('N/R v2 unknown artwork status');counts[x.status]++;}
  if(m.approvedCount!==counts.approved||m.provisionalCandidateCount!==counts.provisional_candidate||m.placeholderCount!==counts.provisional_placeholder||m.finalRemaining!==80-counts.approved||!counts.approved||!m.finalRemaining)throw Error('N/R v2 provisional counts mismatch');
  work=new Map(JSON.parse(fs.readFileSync(path.join(base,'art','nr-v2-work','manifest.json'),'utf8')).items.map(x=>[x.cardId,x]));
  rSelections=new Map(JSON.parse(fs.readFileSync(path.join(base,'art','nr-v2-work','r-selection.json'),'utf8')).items.map(x=>[x.cardId,x]));
 }
 const files=fs.readdirSync(dir).sort(),expected=ids.map(x=>x+'.webp').sort();
 if(files.length!==expected.length||files.some((x,i)=>x!==expected[i]))throw Error('N/R v2 asset set mismatch');
 const entries=new Map(m.items.map(x=>[x.artKey,x])),hashes=new Set(),assets={};
 if(entries.size!==80)throw Error('N/R v2 duplicate art keys');
 for(const id of ids){
  const key='NR2-'+id,v=entries.get(key),ref=approvedReference(id),b=fs.readFileSync(path.join(dir,id+'.webp'));
  if(!v||!Object.keys(ref).every(k=>v[k]===ref[k])||v.width!==320||v.height!==320||!webp320(b)||v.bytes!==b.length||v.sha256!==crypto.createHash('sha256').update(b).digest('hex')||hashes.has(v.sha256))throw Error('N/R v2 artwork mismatch: '+id);
  if(Object.hasOwn(approvedOriginalHashes,id)&&v.sha256!==approvedOriginalHashes[id])throw Error('Approved N/R original changed: '+id);
  if(provisional){
   const w=work.get(id),approved=!!w&&['approved_original','approved_selected'].includes(w.status),aligned=w?.compositionReview?.status==='reference_aligned_candidate_not_final';
   if(approved&&v.status!=='approved'||v.status==='approved'&&!approved||v.status==='provisional_candidate'&&!aligned)throw Error('N/R v2 approval provenance mismatch: '+id);
   if(v.status!=='provisional_placeholder'&&(w.sha256!==v.sha256||w.filename!==v.source||!fs.readFileSync(path.join(base,'art','nr-v2-work',w.filename)).equals(b)))throw Error('N/R v2 working original mismatch: '+id);
   if(v.status==='provisional_placeholder'&&v.source!=='neutral shuttle placeholder (temporary)')throw Error('N/R v2 placeholder provenance mismatch: '+id);
   if(id.startsWith('R-')&&v.status==='approved'){
    const s=rSelections.get(id),blob=crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
    if(!s||s.status!=='user_selected_webp_registered_working_branch'||s.deliveryFilename!==id+'.webp'||s.pattern!==ref.pattern||s.width!==320||s.height!==320||s.bytes!==b.length||s.sha256!==v.sha256||s.gitBlob!==blob||s.gitBlobExpected!==blob||w.gitBlob!==blob||w.sourceHead!==m.rSelectionHead)throw Error('N/R R selection provenance mismatch: '+id);
   }
  }
  hashes.add(v.sha256);assets['smash-nr-v2-'+id+'.webp']=b.toString('base64');
 }
 return assets;
}
// The initial 80-file release is immutable audit evidence. Later artwork-only
// releases may replace provisional IDs, never the already selected originals.
// No catalog, inventory, ticket, or initial refresh receipt is rewritten.
function loadNrArtworkUpdates(root,initial=loadNrArt(root)){
 const base=path.join(root,'d1-staging/app-native'),dir=path.join(base,'art','nr-v2-updates');
 if(!fs.existsSync(dir))return {assets:initial,initialOverrides:{}};
 const release=JSON.parse(fs.readFileSync(path.join(base,'my-smash-nr-catalog-v2-art-manifest.json'),'utf8')),m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));
 if(release.status!=='verified_provisional_assets'||Object.keys(initial).length!==80||m.status!=='approved_artwork_updates'||!Array.isArray(m.items)||m.items.length<1||m.items.length>release.finalRemaining)throw Error('N/R artwork update manifest invalid');
 const original=new Map(release.items.map(x=>[x.artKey,x])),seen=new Set(),assets={...initial},initialOverrides={};
 const expected=['manifest.json'];
 for(const v of m.items){
  const id=typeof v.artKey==='string'?v.artKey.slice(4):'',prior=original.get(v.artKey),s=v.selection;
  if(!prior||!['provisional_candidate','provisional_placeholder'].includes(prior.status)||!ids.includes(id)||seen.has(id)||v.status!=='approved'||v.width!==320||v.height!==320||!/^[0-9a-f]{40}$/.test(v.sourceHead||'')||!s||s.cardId!==id||!['approved_selected','approved_original','user_selected_webp_registered_working_branch'].includes(s.status)||s.sha256!==v.sha256)throw Error('N/R artwork update approval mismatch: '+id);
  const filename=id+'.webp',b=fs.readFileSync(path.join(dir,filename)),hash=crypto.createHash('sha256').update(b).digest('hex'),blob=crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
  if(!webp320(b)||v.bytes!==b.length||s.bytes!==b.length||v.sha256!==hash||(s.gitBlob||s.gitBlobExpected)!==blob)throw Error('N/R artwork update byte mismatch: '+id);
  const name='smash-nr-v2-'+id+'.webp';initialOverrides[name]=initial[name];assets[name]=b.toString('base64');seen.add(id);expected.push(filename);
 }
 const files=fs.readdirSync(dir).sort();expected.sort();
 if(files.length!==expected.length||files.some((x,i)=>x!==expected[i])||new Set(Object.values(assets)).size!==80)throw Error('N/R artwork update asset set mismatch');
 return {assets,initialOverrides};
}
// Post-deployment exact-byte witness. No user data or writes; only versioned
// fixed art. Bounded parallelism keeps the verification within normal deploy time.
async function verifyNrDelivery(origin,assets,fetchImpl=fetch){
 const names=ids.map(id=>'smash-nr-v2-'+id+'.webp'),present=names.filter(name=>Object.hasOwn(assets,name));
 if(!present.length)return 0;
 if(present.length!==80)throw Error('Incomplete N/R v2 delivery set');
 for(let i=0;i<names.length;i+=8)await Promise.all(names.slice(i,i+8).map(async name=>{
  const res=await fetchImpl(origin+'/d1-app/liff/'+name,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});
  if(res.status!==200||res.headers.get('content-type')!=='image/webp'||Buffer.from(await res.arrayBuffer()).toString('base64')!==assets[name])throw Error('N/R v2 delivery mismatch: '+name);
 }));
 return names.length;
}
module.exports={ids,approvedReference,approvedOriginalHashes,webp320,webpSquare,loadNrArt,loadNrArtworkUpdates,verifyNrDelivery};
