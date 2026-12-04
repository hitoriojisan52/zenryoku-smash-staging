/* Foreground-only latest access. Reuse authenticated session requests. A
 * trusted gesture/foreground return may schedule one fallback, never polling. */
(function(w){
 'use strict';
 const d=w.document;
 if(!d||typeof d.addEventListener!=='function')return;
 const visible=()=>d.visibilityState==='visible'&&d.prerendering!==true;
 let latest=visible()?Date.now():0,next=0,inFlight=false,sender=null,timer=null;
 const eligible=()=>{const now=Date.now();return visible()&&latest>0&&now>=latest&&now-latest<=60000&&now>=next&&!inFlight;};
 const cancel=()=>{if(timer!==null){w.clearTimeout(timer);timer=null;}};
 const note=e=>{
  if(!e.isTrusted)return;
  if(!visible()){cancel();return;}
  latest=Date.now();
  if(!sender||!eligible()||timer!==null)return;
  timer=w.setTimeout(()=>{timer=null;if(sender&&eligible())try{Promise.resolve(sender()).catch(()=>{});}catch{}},350);
 };
 for(const type of ['pointerdown','keydown','touchstart','wheel','visibilitychange'])d.addEventListener(type,note,{capture:true,passive:true});
 w.SMD1AccessSignal=Object.freeze({configure(send){sender=typeof send==='function'?send:null;if(!sender)cancel();},claim(){
  if(!eligible())return null;
  cancel();inFlight=true;let done=false;
  return ok=>{if(done)return;done=true;inFlight=false;next=Date.now()+(ok?300000:30000);};
 }});
})(window);
