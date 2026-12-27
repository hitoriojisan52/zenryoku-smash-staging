/* Developer read-only inventory and ticket history. Lazy, bounded, no local cache. */
(function(){
 'use strict';
 if(document.body?.dataset?.smashAdmin!=='true'||document.body?.dataset?.smashStore!=='true')return;
 const $=id=>document.getElementById(id),details=$('smashAuditDetails'),mode=$('smashAuditMode'),target=$('smashAuditTarget'),rows=$('smashAuditRows'),notice=$('smashAuditStatus'),more=$('smashAuditMore'),refresh=$('smashAuditRefresh');
 const labels={first_card:'初回登録',practice:'練習参加',duty:'当番',shuttle:'シャトル担当',practice_bonus:'練習参加ボーナス',practice_adjust:'練習参加訂正',duty_adjust:'当番訂正',shuttle_adjust:'シャトル担当訂正',practice_bonus_adjust:'練習参加ボーナス訂正',visitor_adjust:'ビジター招致訂正',visitor:'ビジター招致',tournament:'大会当番実績',manual:'開発者付与',draw:'ガチャ',exchange:'重複交換'};
 const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 let viewer=null,generation=0,busy=false,next=null,loaded=false,choices=[];
 const search=$('smashAuditSearch'),norm=s=>String(s??'').normalize('NFKC').replace(/\s/gu,'').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).toLocaleLowerCase('ja');
 const status=(k,m)=>{notice.className='stage-system-message stage-system-message--'+k;notice.textContent=m;notice.hidden=!m;};
 function controls(){mode.disabled=target.disabled=refresh.disabled=busy||!viewer;search.disabled=busy||!viewer||!choices.length;more.hidden=next===null;more.disabled=busy||!viewer;}
 function fillOptions(selected){const term=norm(search.value);target.replaceChildren();const o=el('option','すべて');o.value='';target.append(o);for(const c of choices){if(c.id!==selected&&![(c.rarity?c.rarity+' ':'')+c.name,c.nameKana].some(v=>norm(v).includes(term)))continue;const opt=el('option',(c.rarity?c.rarity+' ':'')+c.name);opt.value=c.id;target.append(opt);}target.value=choices.some(c=>c.id===selected)?selected:'';}
 function resetOptions(){choices=[];search.value='';fillOptions('');}
 function close(){generation++;viewer=null;busy=false;next=null;loaded=false;rows.replaceChildren();resetOptions();status('neutral','');controls();}
 function setup(k){if(!/^[a-f0-9]{64}$/.test(k||''))return;if(k!==viewer){close();viewer=k;mode.value='member';}controls();if(details.open&&!loaded)load();}
 function validate(v,query){return v&&v.mode===query.mode&&v.target===query.target&&v.offset===query.offset&&Array.isArray(v.rows)&&v.rows.length<=50&&(v.nextOffset===null||v.nextOffset===query.offset+50)&&(!query.offset?Array.isArray(v.choices)&&v.choices.length<=1000:v.choices===null)&&v.rows.every(x=>typeof x.memberName==='string'&&(query.mode==='history'?typeof x.kind==='string'&&Number.isSafeInteger(x.delta)&&typeof x.at==='string':typeof x.cardName==='string'&&['N','R','SR','UR','LR'].includes(x.rarity)&&Number.isSafeInteger(x.quantity)&&x.quantity>0));}
 function render(v,query){if(query.offset===0){rows.replaceChildren();resetOptions();if(v.choices.some(c=>typeof c.id!=='string'||typeof c.name!=='string'))throw Error();choices=v.choices;fillOptions(query.target);}
  for(const x of v.rows){const line=el('div');line.className='smash-line';const text=query.mode==='history'?x.memberName+' ／ '+(window.SMDate?.dateTimeJst?.(x.at)||x.at.slice(0,10))+' '+(labels[x.kind]||x.kind)+(x.reason?' ／ '+x.reason:'')+(x.actor?' ／ '+x.actor:''):query.mode==='card'?x.rarity+' '+x.cardName+' ／ '+x.memberName:x.memberName+' ／ '+x.rarity+' '+x.cardName;line.append(el('span',text),el('span',query.mode==='history'?(x.delta>0?'+':'')+x.delta+'枚':x.quantity+'枚'));rows.append(line);}
  if(query.offset===0&&!v.rows.length)rows.append(el('p',query.mode==='history'?'チケット履歴はありません。':'所持カードはありません。'));next=v.nextOffset;loaded=true;
 }
 async function load(append=false){if(!viewer||busy||append&&next===null)return;const g=++generation,query={mode:mode.value,target:target.value,offset:append?next:0};busy=true;next=null;if(!append)rows.replaceChildren();controls();status('processing','読み込んでいます…');try{const v=await window.SMD1Transport.call('/api/my-smash/admin/inventory',{viewerKey:viewer,...query});if(g!==generation||!viewer)return;if(!validate(v,query))throw Error();render(v,query);status('neutral','');}catch{if(g===generation){rows.replaceChildren();resetOptions();loaded=false;status('error','所持状況・履歴を取得できませんでした。更新してください。');}}finally{if(g===generation){busy=false;controls();}}}
 details.addEventListener('toggle',()=>{if(details.open&&viewer&&!loaded)load();});
 search.addEventListener('input',()=>{if(!search.disabled)fillOptions(target.value);});
 mode.addEventListener('change',()=>{resetOptions();load();});target.addEventListener('change',()=>load());refresh.addEventListener('click',()=>load());more.addEventListener('click',()=>load(true));
 window.SMD1MySmashAudit={setup,close};close();
})();
