/* Native-only PDF canvas renderer. No PDF plugin, no external viewer,
 * no document URL, no persistent document cache and no interactive PDF actions. */
(function(w){
 'use strict';
 const $=id=>document.getElementById(id),box=$('receiptPreviewPdf'),statusBox=$('receiptPdfStatus'),
 pageBox=$('receiptPdfCanvas'),prev=$('receiptPdfPrev'),next=$('receiptPdfNext'),counter=$('receiptPdfPage');
 const base='/d1-app/receipt-pdf-6.5.438/';
 let gen=0,load=null,doc=null,render=null,page=1,working=false,library=null;
 function status(text,kind){
  statusBox.textContent=text;statusBox.hidden=!text;
  statusBox.className='stage-system-message stage-system-message--'+kind;
 }
 function buttons(){prev.disabled=working||!doc||page<=1;next.disabled=working||!doc||page>=doc.numPages;}
 function clear(){
  ++gen;const r=render,l=load;render=null;load=null;doc=null;working=false;page=1;
  if(r)try{r.cancel();}catch{}
  if(l)Promise.resolve(l.destroy()).catch(()=>{});
  for(const c of pageBox.querySelectorAll('canvas')){c.width=0;c.height=0;}
  pageBox.replaceChildren();box.hidden=true;counter.textContent='';buttons();status('','neutral');
 }
 async function draw(epoch,target){
  if(epoch!==gen||!doc||working)return;
  const active=doc;working=true;buttons();status('PDFを表示しています…','processing');
  let canvas=null;
  try{
   const p=await active.getPage(target);if(epoch!==gen)return;
   const one=p.getViewport({scale:1}),width=Math.max(240,Math.min(660,box.clientWidth||pageBox.clientWidth||window.innerWidth-40));
   const scale=Math.min(width/one.width*Math.min(2,window.devicePixelRatio||1),Math.sqrt(3500000/(one.width*one.height)),4096/Math.max(one.width,one.height));
   if(!Number.isFinite(scale)||scale<=0)throw Error('page');
   const viewport=p.getViewport({scale});canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.ceil(viewport.width));canvas.height=Math.max(1,Math.ceil(viewport.height));
   canvas.style.width=Math.min(width,viewport.width)+'px';canvas.setAttribute('aria-label','領収書 '+target+' ページ');
   const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('canvas');
   const task=p.render({canvas,canvasContext:ctx,viewport,background:'rgb(255,255,255)'});
   render=task;await task.promise;if(epoch!==gen)return;
   for(const old of pageBox.querySelectorAll('canvas')){old.width=0;old.height=0;}
   pageBox.replaceChildren(canvas);canvas=null;page=target;counter.textContent=page+' / '+active.numPages;status('','neutral');
  }catch(e){if(epoch===gen)status('PDFを表示できませんでした。破損・パスワード保護などをご確認ください。','error');}
  finally{if(canvas){canvas.width=0;canvas.height=0;}if(epoch===gen){working=false;render=null;buttons();}}
 }
 async function open(bytes){
  clear();const epoch=gen;box.hidden=false;status('PDFを読み込んでいます…','processing');
  try{
   if(!(bytes instanceof Uint8Array)||bytes.length<5||bytes.length>1500000)throw Error('bytes');
   library??=import(base+'build/pdf.mjs').catch(e=>{library=null;throw e;});
   const pdf=await library;if(epoch!==gen)return;
   pdf.GlobalWorkerOptions.workerSrc=base+'build/pdf.worker.mjs';
   const loading=pdf.getDocument({data:bytes,cMapUrl:base+'web/cmaps/',cMapPacked:true,standardFontDataUrl:base+'web/standard_fonts/',wasmUrl:base+'web/wasm/',iccUrl:base+'web/iccs/',enableXfa:false,isEvalSupported:false,isOffscreenCanvasSupported:false,canvasMaxAreaInBytes:32*1024*1024,stopAtErrors:true});
   load=loading;const v=await loading.promise;if(epoch!==gen)return;
   if(!Number.isSafeInteger(v.numPages)||v.numPages<1)throw Error('pages');
   doc=v;await draw(epoch,1);
  }catch(e){if(epoch===gen){clear();status('PDFを表示できませんでした。破損・パスワード保護などをご確認ください。','error');}}
 }
 prev.addEventListener('click',()=>{if(!working&&doc&&page>1)void draw(gen,page-1);});
 next.addEventListener('click',()=>{if(!working&&doc&&page<doc.numPages)void draw(gen,page+1);});
 w.SMReceiptPdf=Object.freeze({open,clear,status});
})(window);
