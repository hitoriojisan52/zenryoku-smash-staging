// The generated D1 member screen calls this closure. No new public asset or
// standalone roster: retain the existing cards, rights and notification actions.
function createEntryMemberUI(friendshipLabel){
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
 const add=(p,...ns)=>(p.append(...ns),p),field=(label,n)=>{n.setAttribute('aria-label',label);return add(el('label',label,'dialog-label'),n)};
 const input=(type,value='')=>{const n=el('input',undefined,'dialog-input');n.type=type;n.value=value??'';return n};
 const select=(opts,v)=>{const n=el('select',undefined,'dialog-select');for(const [k,t] of opts){const o=el('option',t);o.value=k;n.append(o)}n.value=v??'';return n};
 const button=(label,fn,locked=false)=>{const b=el('button',label,'btn-blue');b.type='button';b.disabled=locked;b.addEventListener('click',fn);return b};
 const actions=(...ns)=>add(el('div',undefined,'modal-actions entry-member-actions'),...ns);
 const normalize=x=>String(x??'').normalize('NFKC').replace(/\s/g,'').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
 const kanaGroups=[['あ','あいうえおぁぃぅぇぉゔ'],['か','かきくけこがぎぐげごゕゖ'],['さ','さしすせそざじずぜぞ'],['た','たちつてとだぢづでどっ'],['な','なにぬねの'],['は','はひふへほばびぶべぼぱぴぷぺぽ'],['ま','まみむめも'],['や','やゆよゃゅょ'],['ら','らりるれろ'],['わ','わをんゎ']];
 const kanaGroup=k=>kanaGroups.find(([,chars])=>normalize(k)&&chars.includes(normalize(k)[0]))?.[0]??'他';
 const compare=(a,b)=>Number(a.dataset.entryGroup==='他')-Number(b.dataset.entryGroup==='他')||a.dataset.entryKana.localeCompare(b.dataset.entryKana,'ja')||a.dataset.entryName.localeCompare(b.dataset.entryName,'ja');
 const role={admin:'管理者',duty:'当番担当',member:'メンバー'};
 const pendingKey=id=>'entry-candidate-'+id;
 function journal(id){try{const p=JSON.parse(sessionStorage.getItem(pendingKey(id))??'null');return {available:!p||typeof p.operationId==='string'&&typeof p.kind==='string',pending:p}}catch{return {available:false,pending:null}}}
 const value=(data,id)=>data.members.find(m=>m.memberId===id)?.entryProfile;
 let context=null;
 function start(snapshot,members,mutate,refresh,api){
  const previous=context?.members===members&&context.actorMemberId===snapshot.actorMemberId&&context.search?.isConnected?context:null;
  context?.observer?.disconnect();
  const keep=previous?{search:previous.search?.value??'',group:previous.group??'全',open:new Set([...members.querySelectorAll('details[data-entry-member]')].filter(n=>n.open).map(n=>n.dataset.entryMember)),ranks:new Set([...members.querySelectorAll('details[data-entry-ranks]')].filter(n=>n.open).map(n=>n.dataset.entryRanks)),sections:new Set([...members.querySelectorAll('details[data-entry-section]')].filter(n=>n.open).map(n=>n.dataset.entrySection)),scroll:members.closest('dialog')?.scrollTop??0}:null;
  const j=snapshot.entryNotice?journal(snapshot.actorMemberId):null;context={actorMemberId:snapshot.actorMemberId,snapshot,members,mutate,refresh,api,keep,j,group:keep?.group??'全',search:input('search',keep?.search??'')};
 }
 function run(kind,payload,title,verify){const c=context;if(!c?.snapshot.entryNotice||c.snapshot.readOnly||!c.j?.available||c.j.pending)return;return c.mutate('/api/tournament-entry/'+kind,{...payload,operationId:'entry-'+crypto.randomUUID()},title,verify)}
 function toggle(label,id,p){const c=context;const b=button(p.enabled?'ON':'OFF',async()=>{if(b.disabled)return;b.disabled=true;try{await run('notice',{memberId:id,expectedVersion:p.version,enabled:!p.enabled},'大会申請通知の設定',data=>{const v=id===null?data.entryNotice:value(data,id)?.entryNotice;return v?.version===p.version+1&&v.enabled===!p.enabled})}finally{if(b.isConnected)b.disabled=locked(c)}},locked(c));b.className=p.enabled?'btn-blue':'btn-outline';b.setAttribute('aria-pressed',String(p.enabled));b.setAttribute('aria-label',label+' '+(p.enabled?'ON':'OFF'));const row=add(el('div',undefined,'native-notice-toggle'),el('span',label),b);row.dataset.entryNotice=id===null?'global':'member';return row}
 const locked=c=>!!(c.snapshot.readOnly||!c.j.available||c.j.pending);
 function card(m,frame){const c=context;if(!c)return frame.card;
  const wrapper=el('details',undefined,'sky-access-section');wrapper.dataset.entryMember=m.memberId;wrapper.dataset.entryName=normalize(m.name);wrapper.dataset.entryKana=normalize(m.nameKana);wrapper.dataset.entryGroup=kanaGroup(m.nameKana);wrapper.open=c.keep?.open.has(m.memberId)??false;
  const summary=el('summary',undefined,'entry-member-summary'),name=el('span',undefined,'entry-member-name');
  name.append(el('strong',m.name||'名前なし'),el('small',m.nameKana||'カナ未登録','entry-member-kana'));
  const roleLabel=el('span',(role[m.role]??m.role??'')+(m.active?'':'（停止中）'),'entry-member-role');
  const meta=el('span',undefined,'entry-member-meta');meta.append(roleLabel);
  if(typeof friendshipLabel==='function'){const state=friendshipLabel(m.lineFriendship,null,true);meta.append(el('span',state.label,'attendance-badge '+state.cls));}
  summary.append(name,meta);
  const edit=frame.actions&&[...frame.actions.querySelectorAll('button')].find(b=>b.textContent.trim()==='修正');if(edit&&c.snapshot.entryNotice){edit.addEventListener('click',ev=>{ev.preventDefault();ev.stopPropagation()});summary.append(edit)}
  add(wrapper,summary,frame.card);
  if(!c.snapshot.entryNotice)return wrapper;
  const fold=(key,label)=>{const d=el('details',undefined,'sky-access-section');d.dataset.entrySection=m.memberId+':'+key;d.open=c.keep?.sections.has(d.dataset.entrySection)??false;d.append(el('summary',label));return d};
  const p=m.entryProfile;if(!p)return wrapper;
  const box=fold('profile','大会用利用者情報');box.classList.add('entry-member-fields');const g=select([['','未設定'],['male','男性'],['female','女性']],p.gender),birth=input('date',p.birthDate);
  add(box,el('p',p.age===null?'現在年齢：未設定':'現在年齢：'+p.age+'歳'),field('性別',g),field('生年月日',birth),el('p','生年月日は管理者のみ閲覧・編集できます。','native-entry-description'),actions(button('大会用情報を保存',()=>{const gender=g.value||null,birthDate=birth.value||null;run('profile',{memberId:m.memberId,expectedVersion:p.version,gender,birthDate},'大会用情報の保存',data=>{const v=value(data,m.memberId);return v?.version===p.version+1&&v.gender===gender&&v.birthDate===birthDate})},locked(c))));
  const ranks=el('details');ranks.dataset.entryRanks=m.memberId;ranks.open=c.keep?.ranks.has(m.memberId)??false;ranks.append(el('summary','個人ランク（S・D）'));
  for(const [kind,label] of [['singles','シングルス'],['doubles','ダブルス']]){const r=p.ranks[kind],rank=input('text',r.rank),reason=input('text');rank.maxLength=50;reason.maxLength=300;reason.required=true;const group=el('fieldset');add(group,el('legend',label),el('p','現在：'+(r.rank??'未設定')),el('p',r.source==='tournament'?r.tournamentName+'（'+r.eventDate+'）':r.source==='manual'?'管理者による設定':'根拠大会なし'),...(r.reason?[el('p','理由：'+r.reason)]:[]),field('個人ランク（空欄で未設定）',rank),field('変更理由（必須）',reason),actions(button(label+'ランク保存',()=>{if(!reason.value.trim()){reason.reportValidity();return}const v=rank.value.trim()||null;run('rank',{memberId:m.memberId,rankKind:kind,rank:v,reason:reason.value,basis:r.basis},label+'ランクの保存',data=>{const x=value(data,m.memberId)?.ranks?.[kind];return x?.basis.manualVersion===r.basis.manualVersion+1&&x.rank===v})},locked(c))));ranks.append(group)}
  if(p.entryNotice&&m.active&&m.role==='admin'){const t=toggle('大会申請通知',m.memberId,p.entryNotice),visitor=[...frame.details.querySelectorAll('.native-notice-toggle')].find(n=>n.firstElementChild?.textContent==='ビジター申請通知');if(visitor)visitor.after(t);else frame.details.append(t)}
  const memberNotice=fold('memberNotice','利用者用通知設定'),adminNotice=fold('adminNotice','管理者用通知設定');for(const row of [...frame.details.querySelectorAll('.native-notice-toggle')]){(row.firstElementChild?.textContent==='個別フォロー通知'?memberNotice:adminNotice).append(row)}
  frame.details.append(box,ranks);if(memberNotice.childElementCount>1)frame.details.append(memberNotice);if(adminNotice.childElementCount>1)frame.details.append(adminNotice);return wrapper;
 }
 function roster(c){
  const {members,search,keep}=c;search.placeholder='氏名・フリガナで検索';search.setAttribute('aria-label','氏名・フリガナで検索');
  const cards=[...members.querySelectorAll(':scope > details[data-entry-member]')].sort(compare);
  for(const n of cards)members.append(n);
  const count=el('span',undefined,'member-roster-count');count.setAttribute('role','status');count.setAttribute('aria-live','polite');
  const empty=el('p','該当する利用者はいません。','access-help member-roster-empty');empty.hidden=true;members.append(empty);
  const clear=button('クリア',()=>{search.value='';c.group='全';filter(true)});clear.className='btn-outline';
  const line=add(el('div',undefined,'member-roster-search'),search,clear),tabs=el('div',undefined,'member-roster-kana');
  tabs.setAttribute('role','group');tabs.setAttribute('aria-label','五十音で絞り込む');
  const buttons=new Map();for(const g of ['全',...kanaGroups.map(([key])=>key),'他']){
   const b=button(g,()=>{c.group=g;filter(true)});b.className='btn-outline';b.setAttribute('aria-label',g==='全'?'全件':g==='他'?'カナ未登録・その他':g+'行');if(g==='他')b.title='カナ未登録・その他';tabs.append(b);buttons.set(g,b);
  }
  const controls=add(el('div',undefined,'member-roster-tools'),line,tabs,count);members.prepend(controls);
  const dialog=members.closest('dialog'),header=dialog?.querySelector('.stage-dialog-toolbar');
  const offset=()=>{const h=header?.getBoundingClientRect().height??0;controls.style.setProperty('--member-roster-top',h+'px');members.style.scrollMarginTop=h+'px'};
  offset();if(header&&typeof ResizeObserver==='function'){c.observer=new ResizeObserver(offset);c.observer.observe(header)}
  function filter(scroll=false){const q=normalize(search.value);let n=0;
   for(const card of cards){const show=(c.group==='全'||card.dataset.entryGroup===c.group)&&(!q||card.dataset.entryName.includes(q)||card.dataset.entryKana.includes(q));card.hidden=!show;if(show)n++}
   for(const [g,b] of buttons)b.setAttribute('aria-pressed',String(g===c.group));
   count.textContent=n===cards.length?'全'+cards.length+'名':n+' / '+cards.length+'名';empty.hidden=n!==0;
   if(scroll)members.scrollIntoView?.({block:'start'});
  }
  search.addEventListener('input',()=>filter(true));filter();
  if(keep&&dialog)dialog.scrollTop=keep.scroll;
  return controls;
 }
 function finish(){document.querySelectorAll('[data-entry-notice=global]').forEach(n=>n.remove());document.querySelectorAll('[data-entry-notice-fallback]').forEach(n=>n.remove());const c=context;if(!c)return;const {members,j,snapshot}=c;const controls=roster(c);if(!snapshot.entryNotice)return;const tools=el('div');const globalToggle=toggle('大会申請通知',null,snapshot.entryNotice),adminSection=document.getElementById('d1AdminNoticeSettings'),adminControl=document.getElementById('d1AdminNoticeControl');if(adminSection&&adminControl){adminSection.hidden=false;const visitor=[...adminControl.querySelectorAll('.native-notice-toggle')].find(n=>n.firstElementChild?.textContent==='ビジター申請通知');if(visitor)visitor.after(globalToggle);else adminControl.insertBefore(globalToggle,adminControl.querySelector('p'));}else{const section=add(el('section',undefined,'sky-access-section'),el('h3','管理者通知設定'),globalToggle);section.dataset.entryNoticeFallback='1';members.after(section);}
  if(!j.available)tools.append(el('p','保存結果管理を利用できません。大会用情報の保存は停止しています。','stage-system-message stage-system-message--warning'));
  else if(j.pending){const status=el('p','大会機能の保存結果が未確認です。再送せず結果照会してください。','stage-system-message stage-system-message--warning');tools.append(status,actions(button('大会機能の結果照会',async ev=>{const b=ev.currentTarget;b.disabled=true;try{const r=await c.api('/api/tournament-entry/lookup',j.pending);if(r?.found===true){status.textContent='保存済みを確認しました。';await c.refresh(false)}else status.textContent='保存結果を確認できません。再操作しないでください。'}catch{status.textContent='保存結果を確認できません。再操作しないでください。'}finally{if(b.isConnected)b.disabled=false}})))}
  if(tools.childElementCount)controls.after(tools);
  const refreshButton=document.getElementById('memberAccessRefresh'),closeButton=document.getElementById('memberAccessClose');if(refreshButton&&closeButton&&refreshButton.nextElementSibling!==closeButton)closeButton.before(refreshButton);
  const title=document.getElementById('memberAccessTitle');if(title){for(const n of title.childNodes)if(n.nodeType===3)n.textContent=n.textContent.replace('権限・通知設定','利用者情報')}
 }
 return {start,card,finish};
}
module.exports={createEntryMemberUI};
