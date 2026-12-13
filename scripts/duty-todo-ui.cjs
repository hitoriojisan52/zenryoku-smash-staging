'use strict';
function dutyTodoSnapshot(s){
 if(!['admin','duty'].includes(s.actor?.role)||s.actor?.collectionAvailable!==true||s.homeAccessDenied)return null;
 const v=s.overview,l=v?.ledger,rows=v?.participants;
 const mark=(state,text)=>({state,text}),unavailable=(state,text)=>({cards:Array.from({length:4},()=>mark(state,text)),summary:text,max:4,value:null});
 if(s.homeReadFailed||s.paymentNeedsRefresh)return unavailable('unknown','要確認');
 if(!v?.practice||!l)return null;
 if(s.pending?.size)return unavailable('processing','処理中');
 if(!Array.isArray(rows)||rows.some(p=>!p||typeof p.attending!=='boolean'||typeof p.collectionCompleted!=='boolean')||!['open','confirmed'].includes(l.status)||!Number.isSafeInteger(l.expense)||l.expense<0)return unavailable('unknown','要確認');
 const closed=l.status==='confirmed',people=rows.filter(p=>p.attending),paid=people.filter(p=>p.collectionCompleted).length,n=people.length,count=n+'名中'+paid+'名';
 const finish=(ok,detail,naDetail)=>ok?mark('done',detail):closed?mark('na',naDetail||'対象外'):mark('pending',detail),unknown=()=>mark('unknown','要確認');
 const cards=[
  n===0?mark('na','対象外'):finish(paid===n,count,count+'・対象外'),
  l.expense>0||l.expenseRecorded===true?mark('done',l.expense.toLocaleString('ja-JP')+'円'):l.expenseRecorded===false?finish(false,'未入力'):unknown(),
  l.todoEvidenceUnavailable===true||l.receiptCheckPending===true||s.todoReceiptUncertain===v.practice.practiceId?unknown():l.receiptFileId?mark('done','登録済み'):l.receiptCheckPending===false?finish(false,'未登録'):unknown(),
  closed?mark('done','確定済み'):mark('pending','未確定')
 ];
 if(cards.some(c=>c.state==='unknown'))return {cards,summary:'要確認',max:4,value:null};
 const max=cards.filter(c=>c.state!=='na').length,value=cards.filter(c=>c.state==='done').length;
 return {cards,summary:value+'/'+max+' 完了',max,value};
}
function renderDutyTodo(root,s,snapshot){
 if(!root||typeof root.querySelector!=='function')return;
 const view=snapshot(s);root.hidden=!view;if(!view)return;
 const set=(el,t)=>{if(el&&el.textContent!==t)el.textContent=t;};
 set(root.querySelector('.native-duty-todo-summary'),view.summary);
 const progress=root.querySelector('progress');if(progress){progress.max=view.max||1;if(view.value===null)progress.removeAttribute('value');else if(progress.value!==view.value)progress.value=view.value;}
 root.querySelectorAll('.native-duty-todo-tile').forEach((tile,i)=>{
  const c=view.cards[i];if(!c)return;
  tile.dataset.state=c.state;
  set(tile.querySelector('.native-duty-todo-mark'),({done:'✓',pending:'○',na:'−',unknown:'!',processing:'…'})[c.state]);
  set(tile.querySelector('.native-duty-todo-value'),c.text);
  const label=tile.querySelector('.native-duty-todo-label')?.textContent||'';
  tile.setAttribute('aria-label',label+'：'+({done:'完了',pending:'未完了',na:'対象外',unknown:'要確認',processing:'処理中'})[c.state]+' '+c.text);
 });
}
module.exports={dutyTodoSnapshot,renderDutyTodo,markup:"<section id=\"d1DutyTodo\" class=\"native-duty-todo\" aria-label=\"当番TODO\" hidden><div class=\"native-duty-todo-header\"><strong>当番TODO</strong><progress max=\"4\" aria-label=\"当番業務の達成度\"></progress><output class=\"native-duty-todo-summary\" aria-live=\"polite\">確認中</output></div><div class=\"native-duty-todo-grid\"><div class=\"native-duty-todo-tile\" role=\"group\" data-state=\"unknown\"><span class=\"native-duty-todo-label\">参加費を集金</span><span class=\"native-duty-todo-detail\"><span class=\"native-duty-todo-mark\" aria-hidden=\"true\">!</span><span class=\"native-duty-todo-value\">要確認</span></span></div><div class=\"native-duty-todo-tile\" role=\"group\" data-state=\"unknown\"><span class=\"native-duty-todo-label\">支出の記載</span><span class=\"native-duty-todo-detail\"><span class=\"native-duty-todo-mark\" aria-hidden=\"true\">!</span><span class=\"native-duty-todo-value\">要確認</span></span></div><div class=\"native-duty-todo-tile\" role=\"group\" data-state=\"unknown\"><span class=\"native-duty-todo-label\">領収書のアップロード</span><span class=\"native-duty-todo-detail\"><span class=\"native-duty-todo-mark\" aria-hidden=\"true\">!</span><span class=\"native-duty-todo-value\">要確認</span></span></div><div class=\"native-duty-todo-tile\" role=\"group\" data-state=\"unknown\"><span class=\"native-duty-todo-label\">収支の確定</span><span class=\"native-duty-todo-detail\"><span class=\"native-duty-todo-mark\" aria-hidden=\"true\">!</span><span class=\"native-duty-todo-value\">要確認</span></span></div></div></section>"};
