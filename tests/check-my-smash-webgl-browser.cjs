'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),zlib=require('node:zlib');
const js=fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/d1-my-smash-court.js'),'utf8');
const logo=fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/d1-my-smash-uniform-logo.js'),'utf8');
const preview=fs.readFileSync(path.join(__dirname,'../previews/my-smash-a-preview.html'),'utf8');
assert.ok(preview.includes('<script>'+js+'</script>'),'preview must use exact current renderer');
assert.ok(preview.includes('<script>'+logo+'</script>'),'preview must use supplied logo');
assert.ok(preview.includes("connect-src 'none'"),'preview blocks network');
assert.ok(zlib.gzipSync(js).length+zlib.gzipSync(logo).length<500*1024);
console.log('A assets gzip bytes:',zlib.gzipSync(js).length+zlib.gzipSync(logo).length);
const hasRig=/const RIG_DATA=\{/.test(js);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'smash-gl-'));
try{
 fs.writeFileSync(path.join(dir,'court.js'),js);
 fs.writeFileSync(path.join(dir,'index.html'),'<!doctype html><meta charset="utf-8"><canvas id="c"></canvas><pre id="status">PENDING</pre><script src="court.js"></script><script src="test.js"></script>');
 fs.writeFileSync(path.join(dir,'test.js'),"try{const api=SMD1MySmashCourt,c=document.getElementById('c'),r=api.create(c);if(!r.prepare())throw Error('GPU unavailable');const signatures=new Set(),started=performance.now();for(const rarity of ['N','R','SR','UR','LR']){r.reset();if(!r.still(rarity,'waiting',0)||r.mode()!=='webgl2')throw Error('waiting');if("+hasRig+"&&r.model()!=='skinned-45')throw Error('rig fallback');for(const t of [0,api.shots[rarity].wind,api.shots[rarity].wind+api.shots[rarity].flight,api.duration(rarity)]){if(!r.still(rarity,'shot',t)||r.mode()!=='webgl2')throw Error('gpu '+rarity);if("+hasRig+"&&r.model()!=='skinned-45')throw Error('rig draw fallback '+rarity);if(t===api.shots[rarity].wind){const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let hash=2166136261;for(let i=0;i<pixels.length;i+=16)hash=Math.imul(hash^pixels[i]^pixels[i+1]*257,16777619);signatures.add(hash);}}}if(signatures.size!==5)throw Error('identical shot frames');const elapsed=Math.round(performance.now()-started);document.body.dataset.renderMs=String(elapsed);const data=c.getContext('2d').getImageData(0,90,c.width,c.height-180).data;let lit=0;for(let i=0;i<data.length;i+=4)if(data[i]>65||data[i+1]>65||data[i+2]>65)lit++;if(lit<4000)throw Error('empty render '+lit);r.reset();const native=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:native.call(this,type,...args);};const fallback=api.create(document.createElement('canvas'));if(fallback.prepare()||!fallback.still('LR','waiting',0)||fallback.mode()!=='canvas2d')throw Error('fallback');HTMLCanvasElement.prototype.getContext=native;document.getElementById('status').textContent='GPU_PASS';}catch(e){document.getElementById('status').textContent='GPU_FAIL '+e.message;}");
 const candidates=[process.env.CHROME_BIN,'google-chrome','chromium','chromium-browser'].filter(Boolean);let result;
 for(const bin of candidates){result=cp.spawnSync(bin,['--headless','--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+path.join(dir,'index.html')],{encoding:'utf8',timeout:45000,maxBuffer:2*1024*1024});if(!result.error||result.error.code!=='ENOENT')break;}
 assert.equal(result?.status,0,result?.error?.message||result?.stderr?.slice(-2000));assert.match(result.stdout,/<pre id="status">GPU_PASS<\/pre>/,result.stdout.slice(-1000));
 console.log('My Smash real Chromium WebGL2, five distinct shot frames, nonblank pixels, gzip budget PASS; model='+ (hasRig?'skinned-45':'procedural') +'; headless render ms='+(/data-render-ms="(\d+)"/.exec(result.stdout)?.[1]||'unknown'));
}finally{fs.rmSync(dir,{recursive:true,force:true});}
