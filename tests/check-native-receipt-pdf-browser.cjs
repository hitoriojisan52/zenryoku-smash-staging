'use strict';
// Actual headless Chromium + real pinned PDF.js library + same-origin CSP.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const {loadPdfAssets,PREFIX}=require('../scripts/native-receipt-pdf-assets.cjs');
const assets=loadPdfAssets(),viewer=fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/native-receipt-preview.js'),'utf8');
function fixture(){
 const parts=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << >> /Contents 5 0 R >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << >> /Contents 6 0 R >>'];
 for(const body of ['1 0 0 rg 10 10 180 180 re f','0 0 1 rg 10 10 180 180 re f'])parts.push('<< /Length '+body.length+' >>\nstream\n'+body+'\nendstream');
 let s='%PDF-1.4\n',offsets=[0];for(let i=0;i<parts.length;i++){offsets.push(s.length);s+=(i+1)+' 0 obj\n'+parts[i]+'\nendobj\n';}const x=s.length;
 s+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF\n';
 return Buffer.from(s);
}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(f,ms=20000){const start=Date.now();while(Date.now()-start<ms){const v=await f();if(v)return v;await delay(100);}throw Error('PDF_BROWSER_TIMEOUT');}
(async()=>{
 const html='<!doctype html><meta charset="utf-8"><div id="receiptPdfStatus"></div><div id="receiptPreviewPdf"><button id="receiptPdfPrev"></button><span id="receiptPdfPage"></span><button id="receiptPdfNext"></button><div id="receiptPdfCanvas"></div></div><script src="/viewer.js"></script><script src="/run.js"></script>';
 const runner='window.testState="loading";fetch("/fixture.pdf").then(r=>r.arrayBuffer()).then(b=>SMReceiptPdf.open(new Uint8Array(b))).then(()=>{window.testState="done";}).catch(()=>{window.testState="failed";});';
 const server=http.createServer((req,res)=>{
  const n=req.url.slice('/d1-app/'.length);
  res.setHeader('content-security-policy',"default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; worker-src 'self'; font-src 'self' blob: data:; img-src 'self' data: blob:");
  if(req.url==='/'){res.setHeader('content-type','text/html');return res.end(html);}
  if(req.url==='/viewer.js'||req.url==='/run.js'){res.setHeader('content-type','text/javascript');return res.end(req.url==='/viewer.js'?viewer:runner);}
  if(req.url==='/fixture.pdf'){res.setHeader('content-type','application/pdf');return res.end(fixture());}
  if(Object.hasOwn(assets,n)){const a=assets[n];res.setHeader('content-type',typeof a==='string'?'text/javascript':a.type);res.setHeader('content-security-policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self'");return res.end(typeof a==='string'?a:Buffer.from(a.base64,'base64'));}
  res.statusCode=404;res.end();
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const profile=fs.mkdtempSync(path.join(os.tmpdir(),'zs-pdf-browser-'));
 const chrome=cp.spawn(process.env.CHROME_PATH||'google-chrome',['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'http://127.0.0.1:'+server.address().port+'/'],{stdio:['ignore','ignore','pipe']});
 let port,stderr='';chrome.stderr.on('data',s=>{stderr+=s.toString();const m=/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(stderr);if(m)port=Number(m[1]);});let ws;
 try{
  await until(()=>port);const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  ws=new WebSocket(targets.find(x=>x.type==='page').webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  let seq=0;const pending=new Map();ws.onmessage=e=>{const v=JSON.parse(e.data);if(v.id&&pending.has(v.id)){pending.get(v.id)(v);pending.delete(v.id);}};
  async function evalInPage(expression){const id=++seq;const result=await new Promise(r=>{pending.set(id,r);ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true}}));});if(result.error||result.result?.exceptionDetails)throw Error('BROWSER_EVALUATION');return result.result.result.value;}
  await until(()=>evalInPage('window.testState==="done"||window.testState==="failed"'));
  const state=()=>evalInPage('(()=>{const c=document.querySelector("#receiptPdfCanvas canvas");return {label:document.querySelector("#receiptPdfPage").textContent,status:document.querySelector("#receiptPdfStatus").textContent,pixel:c?Array.from(c.getContext("2d").getImageData(Math.floor(c.width/2),Math.floor(c.height/2),1,1).data):null};})()');
  const a=await state();assert.equal(a.label,'1 / 2',JSON.stringify(a));assert.ok(a.pixel[0]>240&&a.pixel[2]<20);assert.equal(a.status,'');
  await evalInPage('document.querySelector("#receiptPdfNext").click()');await until(async()=>((await state()).label==='2 / 2'));
  const b=await state();assert.ok(b.pixel[2]>240&&b.pixel[0]<20);
  await evalInPage('SMReceiptPdf.clear()');assert.equal((await state()).pixel,null);
  console.log('Actual Chromium PDF.js two-page canvas, colors, navigation and close: PASS');
 }finally{if(ws)ws.close();chrome.kill('SIGKILL');server.close();await delay(300);fs.rmSync(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
