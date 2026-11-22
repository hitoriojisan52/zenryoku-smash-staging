/**
 * Phase48 offline-only interactive UI model + safely escaped HTML view.
 * No implicit network transport, login, storage, operationId or write action.
 * A separately authorized server broker is REQUIRED; this never mounts in LIFF.
 */
const OPERATIONS=['setup.admin','setup.opening'];
const LABELS={'setup.admin':'初期管理者','setup.opening':'初期残高'};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const line=(tone,text,spinner=false)=>Object.freeze({tone,text,spinner});
const errorText=status=>status===401?'認証が有効ではありません。':
  status===403?'現在の権限では監査できません。':
  status===404?'対象の監査記録が見つかりません。':
  status===409?'状態が更新されたか、監査できない状態です。':
  '監査状態を確認できません。手動で確認してください。';
const empty=(operation='setup.opening')=>({
  operation,phase:'idle',caseInfo:null,inspection:null,acknowledgement:null,
  busy:false,message:line('warning','監査対象の結果は未確定です。再登録・再送信はできません。')
});
export function createPhase48OfflineScreen({broker,makeRequest}={}){
  if(!broker||typeof makeRequest!=='function'||
     !['openCase','inspectOnce','acknowledgeReview'].every(k=>typeof broker[k]==='function'))
    throw new Error('offline_screen_requires_broker');
  let s=empty(),busy=false;
  const view=()=>{
    const p=s.phase;
    return Object.freeze({...s,
      canOpen:!busy,canInspect:!busy&&!!s.caseInfo&&p==='case',
      canAcknowledge:!busy&&p==='inspected'&&!!s.inspection,
      canClose:!busy,canRetryWrite:false,canCreateOperationId:false});
  };
  const start=(text)=>{
    busy=true;s={...s,busy:true,message:line('info',text,true)};
  };
  const finish=(patch)=>{
    busy=false;s={...s,...patch,busy:false};
    return view();
  };
  const doAction=async(message,operation,fn,onSuccess)=>{
    if(busy)return view(); // disable duplicate taps without issuing a second request
    start(message);
    try{
      const r=await fn(makeRequest(),operation);
      return finish(onSuccess(r));
    }catch(e){
      return finish({phase:'error',caseInfo:null,inspection:null,acknowledgement:null,
        message:line('error',errorText(e?.status))});
    }
  };
  return Object.freeze({
    view,
    selectOperation(operation){
      if(busy||!OPERATIONS.includes(operation))return view();
      s=empty(operation);return view();
    },
    async open(){
      const operation=s.operation;
      return doAction('監査対象を読み込んでいます…',operation,
        r=>broker.openCase(r,{operation}),
        r=>({phase:'case',caseInfo:r,inspection:null,acknowledgement:null,
          message:line('warning','未確定の操作です。監査照合は明示操作で1回だけ行います。')}));
    },
    async inspect(){
      if(busy||s.phase!=='case'||!s.caseInfo)return view();
      const operation=s.operation,caseRef=s.caseInfo.caseRef;
      return doAction('同じ操作の監査履歴を参照しています…',operation,
        r=>broker.inspectOnce(r,{operation,caseRef}),
        r=>({phase:'inspected',inspection:r,
          message:line(r.finding==='audit_confirmed'?'success':'warning',
            r.finding==='audit_confirmed'?
              '監査記録で確定を確認しました。業務操作の再実行は許可されません。':
              '監査では確定を確認できません。失敗と断定せず手動確認を継続してください。')}));
    },
    async acknowledge(){
      if(busy||s.phase!=='inspected'||!s.caseInfo||!s.inspection)return view();
      const operation=s.operation,caseRef=s.caseInfo.caseRef,
        inspectionRef=s.inspection.inspectionRef;
      return doAction('監査確認の記録を保存しています…',operation,
        r=>broker.acknowledgeReview(r,{operation,caseRef,inspectionRef,confirm:true}),
        r=>({phase:'recorded',acknowledgement:r,
          message:line('success','確認記録を保存しました。業務のロック解除・再書込みは行っていません。')}));
    },
    close(){
      if(busy)return view();
      s=empty(s.operation);return view();
    }
  });
}
export function renderPhase48OfflineMarkup(view){
  const allowed=OPERATIONS.includes(view?.operation)?view.operation:'setup.opening';
  const message=view?.message||line('warning','未確定');
  const tones=new Set(['info','success','warning','error']);
  const tone=tones.has(message.tone)?message.tone:'error';
  const disabled=ok=>ok?'':' disabled aria-disabled="true"';
  const options=OPERATIONS.map(op=>
    '<option value="'+op+'"'+(allowed===op?' selected':'')+'>'+LABELS[op]+'</option>').join('');
  const visibleCase=view?.caseInfo?.caseRef||'—';
  const status=view?.phase==='recorded'?'確認記録済み':
    view?.phase==='inspected'?'監査照合済み':view?.phase==='case'?'要手動監査':'未確認';
  return '<main class="audit-p48" lang="ja" aria-label="手動監査復旧（架空）">'+
    '<h1>手動監査復旧</h1><p>検証専用・架空データ。結果不明の操作を再送・再登録しません。</p>'+
    '<label for="audit-operation">監査対象</label>'+
    '<select id="audit-operation"'+disabled(!view?.busy)+'>'+options+'</select>'+
    '<p>監査ケース：<strong>'+esc(visibleCase)+'</strong></p>'+
    '<p>状況：<strong>'+esc(status)+'</strong></p>'+
    '<div role="status" aria-live="polite" class="system-message system-message--'+tone+'">'+
      (message.spinner?'<span class="spinner" aria-hidden="true"></span>':'')+
      esc(message.text)+'</div>'+
    '<div class="audit-actions">'+
      '<button type="button" data-action="open"'+disabled(view?.canOpen)+'>対象を表示</button>'+
      '<button type="button" data-action="inspect"'+disabled(view?.canInspect)+'>監査を参照（1回）</button>'+
      '<button type="button" data-action="acknowledge"'+disabled(view?.canAcknowledge)+'>確認結果を記録</button>'+
      '<button type="button" data-action="close"'+disabled(view?.canClose)+'>閉じる</button>'+
    '</div><p class="audit-warning">この画面から初期設定を再実行・承認・解除することはできません。</p></main>';
}


/** Explicitly mount ONLY to an injected local fixture root, never the live app. */
export function mountPhase48OfflineScreen(root,screen){
  if(!root||typeof root.addEventListener!=='function'||
     typeof root.removeEventListener!=='function'||
     typeof screen?.view!=='function')throw new Error('fixture_root_required');
  let mounted=true;
  const paint=()=>{if(mounted)root.innerHTML=renderPhase48OfflineMarkup(screen.view());};
  async function click(event){
    const target=event?.target?.closest?.('[data-action]');
    const action=target?.dataset?.action;
    if(!target||target.disabled||!['open','inspect','acknowledge','close'].includes(action))
      return;
    if(typeof screen[action]!=='function')return;
    const pending=screen[action]();
    paint(); // loading state + spinner rendered before the promise finishes
    await pending;
    paint();
  }
  function change(event){
    if(event?.target?.id!=='audit-operation')return;
    screen.selectOperation(event.target.value);paint();
  }
  root.addEventListener('click',click);
  root.addEventListener('change',change);
  paint();
  return Object.freeze({unmount(){
    mounted=false;root.removeEventListener('click',click);
    root.removeEventListener('change',change);root.innerHTML='';
  }});
}
