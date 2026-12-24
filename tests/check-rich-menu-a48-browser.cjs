'use strict';
// Actual renderer HTML; exact 1200×810 browser viewport with local fictional data.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const fixture=require('./exact-browser-fixture.cjs'),{renderA48}=require('../scripts/app-native-rich-menu-a48.cjs');
module.exports=async()=>{
 const {a48Catalog}=await import('../d1-staging/app-native/rich-menu-a48.mjs');
 const bin=[process.env.CHROME_PATH,process.env.CHROME_BIN,'google-chrome','chromium','chromium-browser'].filter(Boolean).find(x=>cp.spawnSync('which',[x]).status===0);
 assert.ok(bin,'Chromium required');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'a48-layout-'));
 try{
  let i=0;
  for(const [tournament,p,g,key] of [[true,true,true,'member-h-member-0'],[false,true,true,'member-h-member-0'],[false,false,false,'member-n-member-0'],[true,true,true,'manager-h-member-0'],[true,true,true,'manager-h-manager'],[false,true,false,'admin-h-admin']]){
   const c=a48Catalog({environment:'stage',full:'2012771887-50YzlwL5',tournament,profilePublic:p,gachaPublic:g}),tiles=c.tiles[key],html=renderA48(tiles);
   const inspect=`<pre id="result" hidden>PENDING</pre><script>document.fonts.ready.then(()=>{try{const expected=${JSON.stringify(tiles)},actual=[...document.querySelectorAll('.tile')];if(actual.length!==expected.length)throw Error('tile count');
   const cs=e=>getComputedStyle(e),rect=e=>e.getBoundingClientRect(),eq=(a,b)=>Math.abs(a-b)<1,inside=(a,b)=>a.left>=b.left-1&&a.top>=b.top-1&&a.right<=b.right+1&&a.bottom<=b.bottom+1;
   if(innerWidth!==1200||innerHeight!==810)throw Error('viewport');
   actual.forEach((el,i)=>{const t=expected[i],b=rect(el),p=rect(el.querySelector('.panel'));for(const [x,y] of [[b.x,t.bounds.x],[b.y,t.bounds.y],[b.width,t.bounds.width],[b.height,t.bounds.height]])if(!eq(x,y))throw Error('geometry '+t.label);
    for(const child of el.querySelectorAll('.art,.label,.brand-copy,.go,.extra-copy,.event-copy'))if(!inside(rect(child),p))throw Error('clipped '+t.label+' '+child.className);
    if(t.ordinaryArt){const a=el.querySelector('.art'),label=el.querySelector('.label');if(!eq(rect(a).width,t.ordinaryArt)||!eq(parseFloat(cs(label).fontSize),t.ordinaryLabel))throw Error('size '+t.label);}
    if(t.kind==='brand'){const art=el.querySelector('.art'),name=el.querySelector('.brand-name'),sub=el.querySelector('.brand-sub'),go=el.querySelector('.go');if(name.textContent!=='全力☆スマッシュ アプリ'||sub.textContent!=='総合メニュー'||cs(name).fontSize!=='48px'||cs(sub).fontSize!=='22px'||cs(go).fontSize!=='49px'||!eq(rect(art).width,70)||rect(name).bottom>rect(sub).top+1)throw Error('A48 brand');}
   });document.getElementById('result').textContent='A48_PASS';}catch(e){document.getElementById('result').textContent='FAIL '+e.message}})</script>`;
   const file=path.join(dir,'case'+(++i)+'.html');fs.writeFileSync(file,html+inspect);await fixture({bin,file,width:1200,height:810,profile:path.join(dir,'profile-'+i),resultId:'result',expected:'A48_PASS'});
  }
  console.log('#1249 actual A48 renderer browser: geometry, header 48px, icon sizes, containment in six representative layouts PASS');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
};
if(require.main===module)module.exports().catch(e=>{console.error(e);process.exitCode=1});
