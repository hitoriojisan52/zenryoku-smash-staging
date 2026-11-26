/* B: locally preloaded, silent pre-rendered clips. All decisions are cosmetic.
 * First frame of final cut is the landing; the real result appears on that frame. */
(function(w){
 'use strict';
 const version='66903f5fb1650561abe3d627c3efc62f8c8da77e';
 const plans=Object.freeze({UR:Object.freeze({impact:48/24,duration:76/24}),LR:Object.freeze({impact:65/24,duration:97/24})});
 function create(doc,notify=()=>{}){
  const videos={UR:doc.getElementById('smashMovieUR'),LR:doc.getElementById('smashMovieLR')};
  if(!videos.UR||!videos.LR||typeof w.requestAnimationFrame!=='function'||typeof videos.UR.play!=='function')return null;
  let generation=0,active=null,ticket=null,kind=null,prepared=false;
  const reduced=()=>!!w.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const ready=r=>!!plans[r]&&!!videos[r]&&videos[r].readyState>=2&&!videos[r].seeking&&!videos[r].error&&Number.isFinite(videos[r].duration)&&Math.abs(videos[r].duration-plans[r].duration)<.15&&videos[r].currentTime<.08;
  function prepare(){
   if(prepared||reduced())return;const data=w.SMD1MySmashMovieData;if(!data)return;prepared=true;
   for(const r of ['UR','LR']){
    const v=videos[r],src=data[r];if(typeof src!=='string'||!src.startsWith('data:video/mp4;base64,')||src.length>350000)continue;
    try{v.muted=true;v.defaultMuted=true;v.playsInline=true;v.preload='auto';v.src=src;v.load();}catch{}
   }notify();
  }
  for(const v of Object.values(videos))for(const e of ['loadeddata','canplay','error','seeked'])v.addEventListener(e,notify);
  if(!reduced()){
   if(w.SMD1MySmashMovieData)prepare();
   else{const script=doc.createElement('script');script.async=true;script.src='d1-my-smash-movie-data.js?v='+version;script.addEventListener('load',prepare,{once:true});script.addEventListener('error',notify,{once:true});doc.head.append(script);}
  }
  function cancelWatch(){if(ticket!==null){if(kind==='video')active?.cancelVideoFrameCallback?.(ticket);else w.cancelAnimationFrame(ticket);ticket=null;}}
  function stop(){
   generation++;cancelWatch();active=null;
   for(const v of Object.values(videos)){try{v.pause();if(v.currentTime>0)v.currentTime=0;}catch{}v.hidden=true;}
  }
  function start(r,impact,failed){
   if(reduced()||!ready(r))return false;
   stop();const v=videos[r],p=plans[r],g=generation;active=v;v.hidden=false;let settled=false;
   function fail(){if(g!==generation||settled)return;settled=true;stop();failed();}
   function arrive(){if(g!==generation||settled)return;settled=true;cancelWatch();impact();}
   function schedule(){if(g!==generation||settled)return;if(typeof v.requestVideoFrameCallback==='function'){kind='video';ticket=v.requestVideoFrameCallback((_,m)=>{ticket=null;check(m.mediaTime);});}else{kind='raf';ticket=w.requestAnimationFrame(()=>{ticket=null;check(v.currentTime);});}}
   function check(t){if(g!==generation||settled)return;if(v.error){fail();return;}if(t>=p.impact-.0005){arrive();return;}if(v.ended){fail();return;}schedule();}
   try{const playing=v.play();if(playing?.catch)playing.catch(fail);schedule();}catch{stop();return false;}
   return true;
  }
  return {ready,start,stop,plans,version};
 }
 w.SMD1MySmashMovie=Object.freeze({create,plans,version});
})(window);
