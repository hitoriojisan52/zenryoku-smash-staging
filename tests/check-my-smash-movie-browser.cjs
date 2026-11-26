'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const root=path.join(__dirname,'../d1-staging/app-native'),profile=fs.mkdtempSync(path.join(os.tmpdir(),'smash-b-movie-'));
const names=['d1-my-smash-movie.js','d1-my-smash-movie-data.js'];
const assets=Object.fromEntries(names.map(n=>['/'+n,fs.readFileSync(path.join(root,n))]));
const page='<!doctype html><meta charset="utf-8"><video id="smashMovieUR" muted playsinline preload="auto" hidden></video><video id="smashMovieLR" muted playsinline preload="auto" hidden></video><script src="/d1-my-smash-movie.js"></script><script src="/runner.js"></script>';
const runner="window.movie=SMD1MySmashMovie.create(document);window.runMovie=r=>new Promise(resolve=>{const start=performance.now();setTimeout(()=>resolve({ok:false,timeout:true}),8000);if(!movie.start(r,()=>{const v=document.getElementById('smashMovie'+r);resolve({ok:true,time:v.currentTime,width:v.videoWidth,elapsed:performance.now()-start});},()=>resolve({ok:false})))resolve({ok:false,ready:false});});";
let requests=0;const server=http.createServer((req,res)=>{const n=new URL(req.url,'http://127.0.0.1').pathname;res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; media-src data:");if(n==='/'){res.setHeader('content-type','text/html');return res.end(page);}if(n==='/runner.js'){res.setHeader('content-type','text/javascript');return res.end(runner);}if(assets[n]){if(n.endsWith('data.js'))requests++;res.setHeader('content-type','text/javascript');return res.end(assets[n]);}res.writeHead(404).end();});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(f,ms=15000){const start=Date.now();while(Date.now()-start<ms){const v=await f();if(v)return v;await delay(100);}throw Error('MOVIE_BROWSER_TIMEOUT');}
(async()=>{let chrome,ws;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 chrome=cp.spawn(process.env.CHROME_PATH||'google-chrome',['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--autoplay-policy=no-user-gesture-required','--remote-debugging-port=0','--user-data-dir='+profile,'http://127.0.0.1:'+server.address().port+'/'],{stdio:['ignore','ignore','pipe']});chrome.stderr.resume();
 const port=await until(()=>{try{return fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0];}catch{return null;}});
 const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();ws=new WebSocket(targets.find(x=>x.type==='page').webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
 let seq=0;const pending=new Map();ws.onmessage=e=>{const v=JSON.parse(e.data);if(pending.has(v.id)){pending.get(v.id)(v);pending.delete(v.id);}};
 async function ev(expression){const id=++seq,r=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true}}));});if(r.error||r.result?.exceptionDetails)throw Error('MOVIE_EVALUATE');return r.result.result.value;}
 await until(()=>ev("!!window.movie&&movie.ready('UR')&&movie.ready('LR')"));
 for(const r of ['UR','LR']){const actual=await ev("runMovie('"+r+"')");assert.equal(actual.ok,true);assert.equal(actual.width,320);const target=r==='UR'?48/24:65/24;assert.ok(Math.abs(actual.time-target)<.30,JSON.stringify(actual));await ev("movie.stop()");await until(()=>ev("movie.ready('"+r+"')"));}
 assert.equal(requests,1);console.log('My Smash B real Chromium: both H264 clips preloaded, impact frame callback, CSP data-only, no additional movie download PASS');
 }finally{ws?.close();if(chrome&&chrome.exitCode===null&&chrome.signalCode===null){const exited=new Promise(resolve=>chrome.once('exit',resolve));chrome.kill();await Promise.race([exited,delay(3000)]);}server.close();fs.rmSync(profile,{recursive:true,force:true,maxRetries:10,retryDelay:150});}})().catch(e=>{console.error(e);process.exitCode=1;});
