'use strict';
// Exact generated native HTML, CSS and controllers, fictional data only.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
module.exports=async function(assets){
 const css=['style.css','stage-ui.css','registration.css','d1-visitor.css','d1-sky-premium.css'].map(k=>assets[k]).join('\n');
 const body=assets['visitor-admin.html'].match(/<body[\s\S]*?<\/body>/)[0].replace(/<script\b[\s\S]*?<\/script>/g,'').replace('</body>','');
 const fixture=String.raw`
 const $=id=>document.getElementById(id),check=(v,m)=>{if(!v)throw Error(m)};
 let writes=0,rows=[];
 const practice={practiceId:'PR-FICTIONAL-1267',date:'2099-01-01',place:'架空会場',startTime:'09:00',endTime:'11:00',hours:2};
 window.SMStageUX={run:async(_label,fn)=>fn(),showError:async e=>{throw e;}};
 const api=async(p,b)=>{if(p==='/api/visitor/admin-list')return {requests:rows,practices:[practice],confirmedPracticeIds:[],directAdd:{inviterName:'架空管理者',practiceIds:[practice.practiceId]}};if(p==='/api/visitor/admin-add'){writes++;check(!('contactNote' in b)&&!('inviter' in b),'no notification/user inviter');const data={...b,status:'approved',version:1,date:practice.date,place:practice.place,attending:true,requestedAt:'2026-12-27T00:00:00Z',requestedByName:'架空管理者'};rows=[data];return data;}throw Error('unexpected API');};
 (async()=>{try{
  SMVisitor.setup({api,actor:{role:'admin',memberId:'M-FICTIONAL'}});
  await SMVisitor.loadAdmin();
  check(!$('visitorAdminAddSection').open,'initial collapsed');
  check($('visitorAdminAddPractice').value==='','initial no date');
  $('visitorAdminAddSection').open=true;
  $('visitorAdminAddPractice').value=practice.practiceId;
  $('visitorAdminAddName').value='架空新人';$('visitorAdminAddKana').value='カクウ';$('visitorAdminAddMemo').value='架空備考';
  $('visitorAdminAddForm').dispatchEvent(new Event('submit',{cancelable:true}));
  check($('visitorAdminAddConfirm').open,'confirm dialog');check($('visitorAdminAddText').textContent.includes('架空管理者')&&$('visitorAdminAddText').textContent.includes('LINE通知は送信しません'),'confirmation details');
  $('visitorAdminAddBack').click();check(writes===0&&!$('visitorAdminAddConfirm').open,'cancel');
  $('visitorAdminAddForm').dispatchEvent(new Event('submit',{cancelable:true}));
  const d=$('visitorAdminAddConfirm').getBoundingClientRect();check(d.left>=0&&d.right<=innerWidth+1,'dialog width');
  $('visitorAdminAddSave').click();
  for(let i=0;i<10&&$('visitorAdminAddSection').open;i++)await new Promise(r=>setTimeout(r,10));
  check(writes===1&&!$('visitorAdminAddSection').open&&!$('visitorAdminAddName').value,'committed/reset');
  check($('visitorAdminCards').textContent.includes('架空新人'),'approved visible');
  check(document.documentElement.scrollWidth<=innerWidth+1,'no horizontal overflow');
  $('testResult').textContent='VISITOR_1267_PASS';
 }catch(e){$('testResult').textContent='FAIL: '+e.message;}})();
 `;
 const html='<!doctype html><meta charset="utf-8"><style>'+css+'</style>'+body+'<pre id="testResult">PENDING</pre><script>'+assets['date-format.js']+'</script><script>'+assets['d1-local-ui.js']+'</script><script>'+assets['d1-visitor-admin-review.js']+'</script><script>'+fixture+'</script></body>';
 assert.ok(html.includes('visitorAdminAddForm'));
 const bin=[process.env.CHROME_PATH,process.env.CHROME_BIN,'google-chrome','chromium','chromium-browser'].filter(Boolean).find(x=>cp.spawnSync('which',[x]).status===0);assert.ok(bin,'Chromium required');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'visitor1267-'));try{const file=path.join(dir,'fixture.html');fs.writeFileSync(file,html);for(const width of [320,390])await require('./exact-browser-fixture.cjs')({bin,file,width,height:800,profile:path.join(dir,'chrome-'+width),resultId:'testResult',expected:'VISITOR_1267_PASS'});}finally{fs.rmSync(dir,{recursive:true,force:true});}
 console.log('#1267 visitor actual generated SKY UI 320/390 CSS px: initial collapsed, confirmation/cancel/commit, no overflow PASS');
};
