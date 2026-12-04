/* Existing authenticated foreground requests only: no new fetch, timer,
 * storage, identity or tracking of notifications/background polling. */
(function(w){
 'use strict';
 const d=w.document;
 if(!d||typeof d.addEventListener!=='function')return;
 const visible=()=>d.visibilityState==='visible'&&d.prerendering!==true;
 let latest=visible()?Date.now():0,next=0,inFlight=false;
 const note=e=>{if(e.isTrusted&&visible())latest=Date.now();};
 for(const type of ['pointerdown','keydown','touchstart','visibilitychange'])d.addEventListener(type,note,{capture:true,passive:true});
 w.SMD1AccessSignal=Object.freeze({claim(){
  const now=Date.now();
  if(!visible()||!latest||now-latest>60000||now<latest||now<next||inFlight)return null;
  inFlight=true;let done=false;
  return ok=>{if(done)return;done=true;inFlight=false;if(ok)next=Date.now()+300000;};
 }});
})(window);
