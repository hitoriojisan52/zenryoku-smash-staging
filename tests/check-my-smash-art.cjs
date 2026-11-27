'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
module.exports=async function(assets){
 const d=require('../scripts/app-native-business-stage.cjs'),window={};
 vm.runInNewContext(assets['d1-my-smash-art.js'],{window,document:{createElement:()=>({})}});
 const keys=d.smashCatalogExpected().map(x=>x[5]).concat(Array.from({length:24},(_,i)=>'S'+String(i+1).padStart(2,'0')));
 const art=keys.map(k=>window.SMD1MySmashArt.source(k));assert.equal(art.length,61);assert.equal(new Set(art).size,61);assert.ok(art.slice(0,37).every(x=>x.startsWith('data:image/svg+xml,')&&!/<script|onload=|https?:\/\/(?!www.w3.org)/i.test(decodeURIComponent(x))));
 const samples=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../d1-staging/app-native/d1-my-smash-sample-v1.json'),'utf8'));
 for(let i=1;i<=24;i++){const id='S'+String(i).padStart(2,'0'),name='smash-sample-v1-'+id+'.webp',b=Buffer.from(assets[name],'base64');assert.equal(art[36+i],'/d1-app/liff/'+name);assert.equal(b.length,samples[id].bytes);assert.equal(require('node:crypto').createHash('sha256').update(b).digest('hex'),samples[id].sha256);}
 const nr=require('../scripts/my-smash-nr-art.cjs'),nrAssets=nr.loadNrArt(path.resolve(__dirname,'..')),delivery=nr.loadNrArtworkUpdates(path.resolve(__dirname,'..'),nrAssets);
 assert.equal(nr.ids.length,80);assert.equal(nr.ids.filter(id=>id.startsWith('N-')).length,50);
 assert.equal(nr.ids.filter(id=>id.startsWith('R-')).map(id=>nr.approvedReference(id).pattern).join(''),'111211122122212121222222212222');
 for(const id of nr.ids){assert.equal(window.SMD1MySmashArt.source('NR2-'+id),'/d1-app/liff/smash-nr-v2-'+id+'.webp');const name='smash-nr-v2-'+id+'.webp';assert.equal(assets[name],delivery.assets[name]);}
 for(const id of ['N-00','N-51','R-00','R-31','N-1','R-01/../x'])assert.equal(window.SMD1MySmashArt.source('NR2-'+id),null);
 assert.equal(nr.approvedReference('N-20').reference,'my_smash_nr_art_N01_N20.zip');assert.equal(nr.approvedReference('N-21').pattern,2);
 assert.equal(nr.approvedReference('R-26').row,5);assert.equal(nr.approvedReference('R-26').column,2);
 assert.ok(!nr.webp320(Buffer.from('RIFFfakeWEBP')));
 // Metadata-only drafts never expose any v2 binaries; full manifests must be complete.
 assert.equal(Object.keys(nrAssets).length,80);
 const release=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../d1-staging/app-native/my-smash-nr-catalog-v2-art-manifest.json'),'utf8'));
 assert.equal(release.status,'verified_provisional_assets');
 assert.deepEqual([release.approvedCount,release.provisionalCandidateCount,release.placeholderCount,release.finalRemaining],[41,5,34,39]);
 assert.deepEqual(release.items.filter(x=>x.status==='approved').map(x=>x.artKey),[...Array.from({length:29},(_,i)=>'NR2-N-'+String(i+1).padStart(2,'0')),...Array.from({length:12},(_,i)=>'NR2-R-'+String(i+1).padStart(2,'0'))]);
 assert.deepEqual(release.items.filter(x=>x.status==='provisional_candidate').map(x=>x.artKey),['NR2-N-33','NR2-N-34','NR2-N-35','NR2-N-36','NR2-N-38']);
 assert.equal(new Set(release.items.map(x=>x.sha256)).size,80);
 for(const v of release.items)assert.ok(nr.webp320(Buffer.from(nrAssets['smash-nr-v2-'+v.artKey.slice(4)+'.webp'],'base64')));
 const approved=nr.approvedOriginalHashes,workRoot=path.resolve(__dirname,'../d1-staging/app-native/art/nr-v2-work/approved-originals');
 assert.equal(Object.keys(approved).length,20);
 for(const [id,sha] of Object.entries(approved)){const b=fs.readFileSync(path.join(workRoot,id+'.webp'));assert.ok(nr.webp320(b));assert.equal(require('node:crypto').createHash('sha256').update(b).digest('hex'),sha);}
 // Test artwork-only replacement with synthetic selection metadata in a disposable directory.
 const os=require('node:os'),crypto=require('node:crypto'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'nr-art-update-'));
 try{
  const base=path.join(tmp,'d1-staging/app-native'),dir=path.join(base,'art/nr-v2-updates');
  fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(base,'my-smash-nr-catalog-v2-art-manifest.json'),JSON.stringify(release));
  const data=Buffer.from('UklGRsoAAABXRUJQVlA4TL4AAAAvP8FPAA9wK+kTIt+Ke/7jAW5r220bKJccgaNwNHE0jsIRVDpSAaADlH5lR/R/AsZfoenFdFCKF0bQVDmPhi4XUGNyEQ02N6DG5S5o6HMP1Iy5BIciM8KmkjxuOingwUgRN1Ya8OCkC2566YGHUUrAKYTxwDh20WDZsCWGRQ0dC1tSMb8lBaMjQ2ICWCGMB6Zifks6FrbEsKjBsmFLHLto6NlDw8iSioKIRpUdUdBhiKIOR3TRMRIlJSaO/4QC','base64');
  const sha256=crypto.createHash('sha256').update(data).digest('hex'),gitBlob=crypto.createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex'),v={artKey:'NR2-N-30',status:'approved',width:320,height:320,bytes:data.length,sha256,sourceHead:'a'.repeat(40),selection:{cardId:'N-30',status:'approved_selected',bytes:data.length,sha256,gitBlob}};
  const save=items=>fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({status:'approved_artwork_updates',items}));
  fs.writeFileSync(path.join(dir,'N-30.webp'),data);save([v]);
  const changed=nr.loadNrArtworkUpdates(tmp,nrAssets),name='smash-nr-v2-N-30.webp';
  assert.equal(changed.assets[name],data.toString('base64'));assert.equal(changed.initialOverrides[name],nrAssets[name]);assert.equal(Object.keys(changed.assets).length,80);
  assert.deepEqual({...changed.assets,...changed.initialOverrides},nrAssets);
  save([{...v,artKey:'NR2-N-01',selection:{...v.selection,cardId:'N-01'}}]);assert.throws(()=>nr.loadNrArtworkUpdates(tmp,nrAssets),/approval mismatch/);
  save([{...v,selection:{...v.selection,status:'generated_candidate'}}]);assert.throws(()=>nr.loadNrArtworkUpdates(tmp,nrAssets),/approval mismatch/);
  save([{...v,sha256:'b'.repeat(64),selection:{...v.selection,sha256:'b'.repeat(64)}}]);assert.throws(()=>nr.loadNrArtworkUpdates(tmp,nrAssets),/byte mismatch/);
  save([v,v]);assert.throws(()=>nr.loadNrArtworkUpdates(tmp,nrAssets),/approval mismatch/);
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
 assert.deepEqual({...delivery.assets,...delivery.initialOverrides},nrAssets);
 // Test only the HTTP delivery verifier with fictional response bytes.
 const fixtures=Object.fromEntries(nr.ids.map(id=>['smash-nr-v2-'+id+'.webp',Buffer.from(id).toString('base64')]));
 const seen=new Set(),fakeFetch=async url=>{const name=url.split('/').pop();seen.add(name);return new Response(Buffer.from(fixtures[name],'base64'),{headers:{'content-type':'image/webp'}});};
 assert.equal(await nr.verifyNrDelivery('https://example.invalid',{},()=>{throw Error('unexpected request');}),0);
 assert.equal(await nr.verifyNrDelivery('https://example.invalid',fixtures,fakeFetch),80);assert.equal(seen.size,80);
 await assert.rejects(nr.verifyNrDelivery('https://example.invalid',{'smash-nr-v2-N-01.webp':fixtures['smash-nr-v2-N-01.webp']},fakeFetch),/Incomplete/);
 await assert.rejects(nr.verifyNrDelivery('https://example.invalid',fixtures,async()=>new Response('wrong',{headers:{'content-type':'image/webp'}})),/mismatch/);
 assert.equal(window.SMD1MySmashArt.source('javascript:alert(1)'),null);assert.equal(window.SMD1MySmashArt.source('S25'),null);
 const db=new DatabaseSync(':memory:');try{db.exec('PRAGMA foreign_keys=ON');for(const p of ['d1-staging/app-native/my-smash-candidate.sql','d1-staging/app-native/my-smash-store-candidate.sql','d1-staging/app-native/my-smash-catalog-candidate.sql'])db.exec(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'));
 assert.deepEqual(db.prepare(d.smashCatalogWitnessSql()).all().map(x=>[x.card_id,x.rarity,x.owner_member_id,x.enabled,x.display_name,x.art_key]),d.smashCatalogExpected());assert.deepEqual({...db.prepare(d.smashStorePreviewWitnessSql()).get()},{epoch:1,paused:1,control:1,n:0});
 const norm=x=>x.replace(/\s+/g,'').replace(/;$/,'');const actual=db.prepare("SELECT sql FROM sqlite_master WHERE (name LIKE 'app_smash_%' OR name LIKE 'tr_smash_%') AND type IN ('table','index','trigger')").all().map(x=>norm(x.sql));assert.ok(d.smashStoreDefinitions().every(x=>actual.includes(norm(x))));
 }finally{db.close();}
 console.log('My Smash static preview: 37 seeded cards, 24 sample images, exact DDL/catalog witness, no tickets or user data PASS');
};
