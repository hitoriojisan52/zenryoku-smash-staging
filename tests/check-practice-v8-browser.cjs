'use strict';
// Layout only: representative fictional data against built and shared CSS.
// The menu/attendance/parking interaction contracts are tested separately.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
module.exports=async assets=>{
 const bin=[process.env.CHROME_PATH,process.env.CHROME_BIN,'google-chrome','chromium','chromium-browser'].filter(Boolean).find(x=>cp.spawnSync('which',[x]).status===0);assert.ok(bin,'Chromium required');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'practice-v8-'));
 try{
  const styles=['style.css','stage-ui.css','d1-schedule-master.css','d1-attendance.css','d1-sky-premium.css'];
  for(const f of styles){assert.equal(typeof assets[f],'string',f);fs.writeFileSync(path.join(dir,f),assets[f]);}
  const file=path.join(dir,'fixture.html'),long='長い備考・会場名を途中で折り返して確認します。'.repeat(12);
  fs.writeFileSync(file,'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles.map(f=>'<link rel="stylesheet" href="'+f+'">').join('')+`
   <body class="stage-ui attendance-page" data-sky-theme="premium-sport">
   <main class="attendance-shell">
    <section class="attendance-card"><button class="attendance-card-header">
      <span class="attendance-card-info"><strong class="attendance-date">📅 2027/01/30(土)</strong><span class="attendance-detail">🕒 09:00～12:00</span><span class="attendance-detail">📍架空体育館</span><span class="attendance-parking-badge">駐車場要調整</span><span class="attendance-detail">${long}</span></span>
      <span class="attendance-card-response"><span class="attendance-badge attend">参加</span><span class="participant-card-category">メンバー</span><small class="participation-fee">(800円)</small></span><span class="attendance-chevron">⌄</span>
    </button></section>
    <section class="schedule-card"><div class="schedule-card-detail"><span>${long}</span><button class="btn-outline schedule-card-parking">駐車場管理</button><div class="schedule-card-lock native-notice-toggle schedule-inline-toggle"><span>参加者ロック</span><button aria-pressed="true">ON</button></div></div><div class="schedule-card-actions"><button>修正</button><button>削除</button><button>確定</button></div></section>
   </main>
   <output id="result">PENDING</output><script>
   window.addEventListener('load',()=>{
    const box=s=>document.querySelector(s).getBoundingClientRect(),info=box('.attendance-card-info'),resp=box('.attendance-card-response');
    const c=box('.participant-card-category'),f=box('.participation-fee'),actions=[...document.querySelectorAll('.schedule-card-actions button')].map(x=>x.getBoundingClientRect());
    const p=box('.schedule-card-parking'),l=box('.schedule-card-lock');
    const good=Math.abs(info.top-resp.top)<2&&info.right<=resp.left&&f.top>=c.bottom&&p.bottom<=l.top+1&&actions.every(x=>Math.abs(actions[0].top-x.top)<2&&x.right<=innerWidth)&&document.documentElement.scrollWidth<=innerWidth;
    document.querySelector('#result').textContent=good?'PASS':JSON.stringify({info,resp,c,f,p,l,actions,width:document.documentElement.scrollWidth});
   });</script>`);
  for(const width of [320,360,390,680])await require('./exact-browser-fixture.cjs')({bin,file,width,height:850,profile:path.join(dir,'profile'+width),resultId:'result',expected:'PASS'});
  console.log('V8 practice card and attendance: common CSS on 320/360/390/680px');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
};
