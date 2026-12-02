'use strict';
// Chromium fixture using the exact closure serialized into the generated D1 asset.
// No API credentials, HTTP requests, or live member data.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
module.exports=async function(assets){
 const source=require('../scripts/tournament-entry-member-ui.cjs').createEntryMemberUI.toString();
 assert.ok(assets['live-access-v2.js'].includes('const entryMemberUI=('+source+')()'));
 assert.ok(assets['live.html'].includes('id="memberAccessMembers"'));
 const css=['style.css','live-access-v2.css','stage-ui.css','d1-sky-premium.css'].map(k=>assets[k]).join('\n');
 const fixture=String.raw`
 const ui=createEntryMemberUI(),members=document.getElementById('memberAccessMembers'),dialog=members.closest('dialog');
 const check=(v,m)=>{if(!v)throw Error(m)},q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
 let calls=0;const snapshot={actorMemberId:'admin',members:Array.from({length:50},(_,i)=>({memberId:'test'+i,name:'架空'+i,nameKana:i===49?'':i%2?'サトウ'+i:'アオキ'+i,role:i===0?'admin':'member',active:true})).reverse()};
 function render(){ui.start(snapshot,members,()=>calls++,()=>calls++,()=>calls++);members.replaceChildren();for(const m of snapshot.members){const card=document.createElement('div'),details=document.createElement('div'),actions=document.createElement('div'),button=document.createElement('button');button.textContent='修正';button.disabled=m.memberId==='test0';button.onclick=()=>calls++;actions.append(button);card.append(details,actions);members.append(ui.card(m,{card,details,actions}))}ui.finish()}
 const tab=name=>all('.member-roster-kana button').find(b=>b.getAttribute('aria-label')===name),search=v=>{q('input[type=search]').value=v;q('input[type=search]').dispatchEvent(new Event('input'))},count=()=>q('.member-roster-count').textContent,card=i=>q('[data-entry-member=test'+i+']'),clear=()=>all('.member-roster-search button').find(b=>b.textContent==='クリア').click();
 try{
  dialog.showModal();render();check(count()==='全50名'&&all('[data-entry-member][open]').length===0,'50 initial collapsed');
  check(q('[data-entry-member]').dataset.entryMember==='test0','kana sort');check(!all('[data-entry-notice],[data-entry-section],[data-entry-ranks]').length,'tournament suspended');
  dialog.scrollTop=1000;const top=q('.member-roster-tools').getBoundingClientRect(),header=q('.stage-dialog-toolbar').getBoundingClientRect();check(Math.abs(top.top-header.bottom)<3,'sticky below toolbar');
  check(q('.member-roster-kana').scrollWidth<=q('.member-roster-kana').clientWidth+1,'filter width');
  tab('さ行').click();check(count()==='24 / 50名'&&tab('さ行').getAttribute('aria-pressed')==='true','kana group');
  search('さとう１');check(!card(1).hidden&&card(2).hidden,'hiragana plus NFKC');card(1).querySelector('summary').click();render();check(card(1).open&&q('input[type=search]').value==='さとう１'&&tab('さ行').getAttribute('aria-pressed')==='true','refresh retention');
  search('ｻﾄｳ１');check(!card(1).hidden,'half-width');search('不存在');check(count()==='0 / 50名'&&!q('.member-roster-empty').hidden,'empty');
  clear();check(count()==='全50名'&&tab('全件').getAttribute('aria-pressed')==='true','clear');card(0).querySelector('summary').click();check(card(0).querySelector('button').disabled,'existing disabled control');
  tab('カナ未登録・その他').click();search('架空４９');check(count()==='1 / 50名'&&!card(49).hidden,'unknown kana and kanji');
  snapshot.actorMemberId='other-admin';render();check(count()==='全50名'&&!q('input[type=search]').value&&!all('[data-entry-member][open]').length,'actor reset');check(calls===0,'no extra requests');
  document.getElementById('testResult').textContent='ROSTER_PASS';
 }catch(e){document.getElementById('testResult').textContent='FAIL: '+e.message}
 `;
 const html='<!doctype html><meta charset="utf-8"><style>'+css+'</style><body class="stage-ui access-v2-active" data-sky-theme="premium-sport"><dialog id="memberAccessDialog" class="stage-has-toolbar" style="height:600px;overflow:auto"><div class="stage-dialog-toolbar"><h2>利用者情報</h2></div><div style="height:180px">登録申請</div><details class="sky-access-section" open><summary>利用者一覧</summary><div id="memberAccessMembers"></div></details><div style="height:800px">管理者通知設定</div></dialog><pre id="testResult">PENDING</pre><script>'+source+'\n'+fixture+'</script>';
 const bin=[process.env.CHROME_PATH,process.env.CHROME_BIN,'google-chrome','chromium','chromium-browser'].filter(Boolean).find(x=>cp.spawnSync('which',[x]).status===0);assert.ok(bin,'Chromium required');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'member-roster-'));try{const file=path.join(dir,'fixture.html');fs.writeFileSync(file,html);for(const width of [360,400,600]){const run=cp.spawnSync(bin,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-gpu','--window-size='+width+',800','--user-data-dir='+path.join(dir,'chrome-'+width),'--dump-dom','--virtual-time-budget=1500','file://'+file],{encoding:'utf8',timeout:30000,maxBuffer:8*1024*1024});assert.equal(run.status,0,run.error?.message||run.stderr?.slice(-800));assert.match(run.stdout,/<pre id="testResult">ROSTER_PASS<\/pre>/,run.stdout.match(/<pre id="testResult">[^<]*<\/pre>/)?.[0]||'missing result');}}finally{fs.rmSync(dir,{recursive:true,force:true})}
 console.log('Member roster Chromium: 50 users, filter/clear, kana/kanji, retained state, sticky, disabled controls, tournament suspended, no API calls PASS');
};
