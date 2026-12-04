'use strict';
// Chromium fixture using the exact closure serialized into the generated D1 asset.
// No API credentials, HTTP requests, or live member data.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
module.exports=async function(assets){
 const source=require('../scripts/tournament-entry-member-ui.cjs').createEntryMemberUI.toString();
 const labelSource=require('../scripts/line-friendship-ui.cjs').lineFriendshipLabel.toString();
 assert.ok(assets['live-access-v2.js'].includes('const entryMemberUI=('+source+')(('+labelSource+'))'));
 const badgeRules=assets['d1-attendance.css'].match(/^\.attendance-badge(?:\.(?:attend|undecided|absent))?\{[^}]+\}$/gm)||[];
 assert.equal(badgeRules.length,4);for(const rule of badgeRules)assert.ok(assets['d1-sky-premium.css'].includes('body[data-sky-theme] #memberAccessDialog '+rule));
 assert.ok(assets['live.html'].includes('id="memberAccessMembers"'));
 const css=['style.css','live-access-v2.css','stage-ui.css','d1-sky-premium.css'].map(k=>assets[k]).join('\n');
 const fixture=String.raw`
 const ui=createEntryMemberUI(lineFriendshipLabel),members=document.getElementById('memberAccessMembers'),dialog=members.closest('dialog');
 const check=(v,m)=>{if(!v)throw Error(m)},q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
 let calls=0;const snapshot={actorMemberId:'admin',members:Array.from({length:50},(_,i)=>({memberId:'test'+i,name:i===10?'架空の長い名前長い名前長い名前長い名前':'架空'+i,nameKana:i===49?'':i%2?'サトウ'+i:'アオキ'+i,role:i===0?'admin':i===10?'duty':'member',active:true,lineFriendship:i<4?{status:['following','not_following_or_blocked','blocked','unknown'][i]}:undefined})).reverse()};
 function render(){ui.start(snapshot,members,()=>calls++,()=>calls++,()=>calls++);members.replaceChildren();for(const m of snapshot.members){const card=document.createElement('div'),details=document.createElement('div'),actions=document.createElement('div'),button=document.createElement('button');button.textContent='修正';button.disabled=m.memberId==='test0';button.onclick=()=>calls++;actions.append(button);card.append(details,actions);members.append(ui.card(m,{card,details,actions}))}ui.finish()}
 const tab=name=>all('.member-roster-kana button').find(b=>b.getAttribute('aria-label')===name),search=v=>{q('input[type=search]').value=v;q('input[type=search]').dispatchEvent(new Event('input'))},count=()=>q('.member-roster-count').textContent,card=i=>q('[data-entry-member=test'+i+']'),clear=()=>all('.member-roster-search button').find(b=>b.textContent==='クリア').click();
 try{
  dialog.showModal();render();check(count()==='全50名'&&all('[data-entry-member][open]').length===0,'50 initial collapsed');
  check(q('[data-entry-member]').dataset.entryMember==='test0','kana sort');
  const chip=i=>card(i).querySelector('summary .attendance-badge');
  for(const [i,label,cls] of [[0,'公式フォロー済','attend'],[1,'公式未フォロー','absent'],[2,'公式未フォロー','absent'],[3,'不明','undecided'],[4,'不明','undecided']]){const n=chip(i),ref=q('#reference-'+cls);check(n.textContent===label&&n.classList.contains(cls)&&n.getBoundingClientRect().width>0,'collapsed status '+i);for(const prop of ['color','backgroundColor','borderRadius','fontSize','fontWeight','padding'])check(getComputedStyle(n)[prop]===getComputedStyle(ref)[prop],'attendance badge parity '+cls+' '+prop);}
  const bounds=card(10).querySelector('summary').getBoundingClientRect(),person=card(10).querySelector('.entry-member-name').getBoundingClientRect(),meta=card(10).querySelector('.entry-member-meta').getBoundingClientRect();check(person.right<=meta.left+1&&meta.right<=bounds.right&&Math.abs(meta.right-card(0).querySelector('.entry-member-meta').getBoundingClientRect().right)<2,'long name and aligned right status');check(!all('[data-entry-notice],[data-entry-section],[data-entry-ranks]').length,'tournament suspended');
  dialog.scrollTop=1000;const top=q('.member-roster-tools').getBoundingClientRect(),header=q('.stage-dialog-toolbar').getBoundingClientRect();check(Math.abs(top.top-header.bottom)<3,'sticky below toolbar');
  check(q('.member-roster-kana').scrollWidth<=q('.member-roster-kana').clientWidth+1,'filter width');
  tab('さ行').click();check(count()==='24 / 50名'&&tab('さ行').getAttribute('aria-pressed')==='true','kana group');
  search('さとう１');check(!card(1).hidden&&card(2).hidden,'hiragana plus NFKC');card(1).querySelector('summary').click();render();check(card(1).open&&q('input[type=search]').value==='さとう１'&&tab('さ行').getAttribute('aria-pressed')==='true','refresh retention');check(chip(1).textContent==='公式未フォロー','expanded status');snapshot.members.find(m=>m.memberId==='test1').lineFriendship={status:'following'};render();check(card(1).open&&chip(1).textContent==='公式フォロー済','refresh updates status');
  search('ｻﾄｳ１');check(!card(1).hidden,'half-width');search('不存在');check(count()==='0 / 50名'&&!q('.member-roster-empty').hidden,'empty');
  clear();check(count()==='全50名'&&tab('全件').getAttribute('aria-pressed')==='true','clear');card(0).querySelector('summary').click();check(card(0).querySelector('button').disabled,'existing disabled control');
  tab('カナ未登録・その他').click();search('架空４９');check(count()==='1 / 50名'&&!card(49).hidden,'unknown kana and kanji');
  snapshot.actorMemberId='other-admin';render();check(count()==='全50名'&&!q('input[type=search]').value&&!all('[data-entry-member][open]').length,'actor reset');check(calls===0,'no extra requests');
  document.getElementById('testResult').textContent='ROSTER_PASS';
 }catch(e){document.getElementById('testResult').textContent='FAIL: '+e.message}
 `;
 const html='<!doctype html><meta charset="utf-8"><style>'+css+'\n'+badgeRules.join('\n')+'</style><body class="stage-ui access-v2-active" data-sky-theme="premium-sport"><dialog id="memberAccessDialog" class="stage-has-toolbar" style="height:600px;overflow:auto"><div class="stage-dialog-toolbar"><h2>利用者情報</h2></div><div style="height:180px">登録申請</div><details class="sky-access-section" open><summary>利用者一覧</summary><div id="memberAccessMembers"></div></details><div style="height:800px">管理者通知設定</div></dialog><div style="position:fixed;left:-10000px"><span id="reference-attend" class="attendance-badge attend">参加</span><span id="reference-absent" class="attendance-badge absent">欠席</span><span id="reference-undecided" class="attendance-badge undecided">未定</span></div><pre id="testResult">PENDING</pre><script>'+source+'\n'+labelSource+'\n'+fixture+'</script>';
 const bin=[process.env.CHROME_PATH,process.env.CHROME_BIN,'google-chrome','chromium','chromium-browser'].filter(Boolean).find(x=>cp.spawnSync('which',[x]).status===0);assert.ok(bin,'Chromium required');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'member-roster-'));try{const file=path.join(dir,'fixture.html');fs.writeFileSync(file,html);for(const width of [360,400,600,680]){await require('./exact-browser-fixture.cjs')({bin,file,width,height:800,profile:path.join(dir,'chrome-'+width),resultId:'testResult',expected:'ROSTER_PASS'});}}finally{fs.rmSync(dir,{recursive:true,force:true})}
 console.log('Member roster Chromium exact CSS viewport 360/400/600/680px: 50 users, three friendship states, attendance badge parity, expanded and refreshed status, long name alignment, filter/clear, kana/kanji, retained state, sticky, disabled controls, tournament suspended, no API calls PASS');
};
