'use strict';
// Exact CSS viewport; desktop headless --window-size can clamp below 500px.
// Only allowlisted temporary fictional fixture files are served on loopback.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),http=require('node:http');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,limit=20000){const end=Date.now()+limit;while(Date.now()<end){const v=await fn();if(v)return v;await sleep(50);}throw Error('fixture deadline');}
module.exports=async function({bin,file,width,height,profile,resultId,expected}){
 const allowed=new Set([path.basename(file),...fs.readdirSync(path.dirname(file)).filter(n=>n.endsWith('.css'))]);
 const server=http.createServer((req,res)=>{const name=req.url.slice(1);if(req.method!=='GET'||!allowed.has(name)){res.statusCode=404;return res.end();}res.setHeader('content-type',name.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8');res.end(fs.readFileSync(path.join(path.dirname(file),name)));});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const chrome=cp.spawn(bin,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-gpu','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','ignore']});
 let ws,spawnError;chrome.once('error',e=>{spawnError=e;});const pending=new Map();let seq=0;
 try{
  const port=await until(()=>{if(spawnError)throw spawnError;if(chrome.exitCode!==null)throw Error('Chromium exited');try{return Number(fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0])||false;}catch{return false;}});
  const target=await until(async()=>{try{const rows=await (await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(1000)})).json();return rows.find(x=>x.type==='page'&&x.webSocketDebuggerUrl);}catch{return false;}});
  ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  ws.onmessage=e=>{const v=JSON.parse(e.data);if(pending.has(v.id)){pending.get(v.id)(v);pending.delete(v.id);}};
  async function command(method,params={}){const id=++seq;let timer;try{const v=await new Promise((resolve,reject)=>{pending.set(id,resolve);timer=setTimeout(()=>reject(Error(method+' timeout')),10000);ws.send(JSON.stringify({id,method,params}));});assert.ok(!v.error,JSON.stringify(v.error));return v.result;}finally{clearTimeout(timer);pending.delete(id);}}
  await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  const url='http://127.0.0.1:'+server.address().port+'/'+path.basename(file);const nav=await command('Page.navigate',{url});assert.ok(!nav.errorText,nav.errorText);
  const expression='(()=>{const e=document.getElementById('+JSON.stringify(resultId)+');return {url:location.href,width:innerWidth,height:innerHeight,status:e?.textContent};})()';
  const result=await until(async()=>{const v=await command('Runtime.evaluate',{expression,returnByValue:true});if(v.exceptionDetails)throw Error('fixture evaluation');const x=v.result.value;return x?.url===url&&x.status&&x.status!=='PENDING'?x:false;});
  assert.equal(result.width,width,'actual fixture viewport');assert.equal(result.height,height,'actual fixture height');assert.equal(result.status,expected,JSON.stringify(result));return result;
 }finally{
  // Ask the dedicated fictional browser to flush its profile before removing it.
  // A dead/failed browser must not delay teardown; retain a bounded hard-stop.
  const exited=()=>chrome.exitCode!==null||chrome.signalCode!==null||!!spawnError;
  if(!exited()&&ws?.readyState===WebSocket.OPEN){try{ws.send(JSON.stringify({id:++seq,method:'Browser.close'}));}catch{}}
  if(!exited())try{await until(exited,1500);}catch{}
  if(!exited()){chrome.kill('SIGKILL');await until(exited,2000).catch(()=>{});}
  if(ws)ws.close();server.close();
 }
};
