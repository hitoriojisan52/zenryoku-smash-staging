// The generated D1 member screen calls this closure. No new public asset or
// standalone roster: retain the existing cards, rights and notification actions.
function createEntryMemberUI(){
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
 const add=(p,...ns)=>(p.append(...ns),p),field=(label,n)=>{n.setAttribute('aria-label',label);return add(el('label',label,'dialog-label'),n)};
 const input=(type,value='')=>{const n=el('input',undefined,'dialog-input');n.type=type;n.value=value??'';return n};
 const select=(opts,v)=>{const n=el('select',undefined,'dialog-select');for(const [k,t] of opts){const o=el('option',t);o.value=k;n.append(o)}n.value=v??'';return n};
 const button=(label,fn,locked=false)=>{const b=el('button',label,'btn-blue');b.type='button';b.disabled=locked;b.addEventListener('click',fn);return b};
 const actions=(...ns)=>add(el('div',undefined,'modal-actions entry-member-actions'),...ns);
 const normalize=x=>String(x??'').normalize('NFKC').replace(/\s/g,'').toLowerCase();
 const role={admin:'管理者',duty:'当番担当',member:'メンバー'};
 const pendingKey=id=>'entry-candidate-'+id;
 function journal(id){try{const p=JSON.parse(sessionStorage.getItem(pendingKey(id))??'null');return {available:!p||typeof p.operationId==='string'&&typeof p.kind==='string',pending:p}}catch{return {available:false,pending:null}}}
 const value=(data,id)=>data.members.find(m=>m.memberId===id)?.entryProfile;
 let context=null;
 function start(snapshot,members,mutate,refresh,api){
  const previous=context?.members===members?context:null;
  const keep=previous?{search:previous.search?.value??'',open:new Set([...members.querySelectorAll('details[data-entry-member]')].filter(n=>n.open).map(n=>n.dataset.entryMember)),ranks:new Set([...members.querySelectorAll('details[data-entry-ranks]')].filter(n=>n.open).map(n=>n.dataset.entryRanks)),sections:new Set([...members.querySelectorAll('details[data-entry-section]')].filter(n=>n.open).map(n=>n.dataset.entrySection)),scroll:members.closest('dialog')?.scrollTop??0}:null;
  if(!snapshot.entryNotice){context=null;return}
  const j=journal(snapshot.actorMemberId);context={snapshot,members,mutate,refresh,api,keep,j,search:input('search',keep?.search??'')};
 }
 function run(kind,payload,title,verify){const c=context;if(!c||c.snapshot.readOnly||!c.j.available||c.j.pending)return;return c.mutate('/api/tournament-entry/'+kind,{...payload,operationId:'entry-'+crypto.randomUUID()},title,verify)}
 function toggle(label,id,p){const c=context;const b=button(p.enabled?'ON':'OFF',async()=>{if(b.disabled)return;b.disabled=true;try{await run('notice',{memberId:id,expectedVersion:p.version,enabled:!p.enabled},'大会申請通知の設定',data=>{const v=id===null?data.entryNotice:value(data,id)?.entryNotice;return v?.version===p.version+1&&v.enabled===!p.enabled})}finally{if(b.isConnected)b.disabled=locked(c)}},locked(c));b.className=p.enabled?'btn-blue':'btn-outline';b.setAttribute('aria-pressed',String(p.enabled));b.setAttribute('aria-label',label+' '+(p.enabled?'ON':'OFF'));const row=add(el('div',undefined,'native-notice-toggle'),el('span',label),b);row.dataset.entryNotice=id===null?'global':'member';return row}
 const locked=c=>!!(c.snapshot.readOnly||!c.j.available||c.j.pending);
 function card(m,frame){const c=context;if(!c)return frame.card;
  const wrapper=el('details',undefined,'sky-access-section');wrapper.dataset.entryMember=m.memberId;wrapper.dataset.entrySearch=normalize(m.name+' '+m.nameKana);wrapper.open=c.keep?.open.has(m.memberId)??false;
  const summary=el('summary',undefined,'entry-member-summary'),name=el('span',m.name+'　'+(m.nameKana||'')+'　'+(role[m.role]??'')+(m.active?'':'（停止中）'),'entry-member-name');summary.append(name);
  const edit=frame.actions&&[...frame.actions.querySelectorAll('button')].find(b=>b.textContent.trim()==='修正');if(edit){edit.addEventListener('click',ev=>{ev.preventDefault();ev.stopPropagation()});summary.append(edit)}
  add(wrapper,summary,frame.card);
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
 function finish(){document.querySelectorAll('[data-entry-notice=global]').forEach(n=>n.remove());document.querySelectorAll('[data-entry-notice-fallback]').forEach(n=>n.remove());const c=context;if(!c)return;const {members,search,keep,j,snapshot}=c;search.placeholder='氏名・カナで検索';search.setAttribute('aria-label','氏名・カナで検索');const tools=add(el('div'),search);const globalToggle=toggle('大会申請通知',null,snapshot.entryNotice),adminSection=document.getElementById('d1AdminNoticeSettings'),adminControl=document.getElementById('d1AdminNoticeControl');if(adminSection&&adminControl){adminSection.hidden=false;const visitor=[...adminControl.querySelectorAll('.native-notice-toggle')].find(n=>n.firstElementChild?.textContent==='ビジター申請通知');if(visitor)visitor.after(globalToggle);else adminControl.insertBefore(globalToggle,adminControl.querySelector('p'));}else{const section=add(el('section',undefined,'sky-access-section'),el('h3','管理者通知設定'),globalToggle);section.dataset.entryNoticeFallback='1';members.after(section);}
  if(!j.available)tools.append(el('p','保存結果管理を利用できません。大会用情報の保存は停止しています。','stage-system-message stage-system-message--warning'));
  else if(j.pending){const status=el('p','大会機能の保存結果が未確認です。再送せず結果照会してください。','stage-system-message stage-system-message--warning');tools.append(status,actions(button('大会機能の結果照会',async ev=>{const b=ev.currentTarget;b.disabled=true;try{const r=await c.api('/api/tournament-entry/lookup',j.pending);if(r?.found===true){status.textContent='保存済みを確認しました。';await c.refresh(false)}else status.textContent='保存結果を確認できません。再操作しないでください。'}catch{status.textContent='保存結果を確認できません。再操作しないでください。'}finally{if(b.isConnected)b.disabled=false}})))}
  members.prepend(tools);const filter=()=>{const v=normalize(search.value);for(const n of members.querySelectorAll(':scope > details[data-entry-member]'))n.hidden=!n.dataset.entrySearch.includes(v)};search.addEventListener('input',filter);filter();if(keep&&members.closest('dialog'))members.closest('dialog').scrollTop=keep.scroll;
  const refreshButton=document.getElementById('memberAccessRefresh'),closeButton=document.getElementById('memberAccessClose');if(refreshButton&&closeButton&&refreshButton.nextElementSibling!==closeButton)closeButton.before(refreshButton);
  const title=document.getElementById('memberAccessTitle');if(title){for(const n of title.childNodes)if(n.nodeType===3)n.textContent=n.textContent.replace('権限・通知設定','利用者情報')}
 }
 return {start,card,finish};
}
module.exports={createEntryMemberUI};
