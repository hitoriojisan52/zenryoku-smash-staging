/**
 * Phase101: isolated first-run screen/UI model, SYNTHETIC and OFFLINE ONLY.
 * Not imported into Worker, LIFF, Pages, GAS or deployed app.
 * The injected fixture adapter is NOT an authenticated API. A future real BFF
 * must enforce LINE/OIDC + origin/CSRF + current roles + native D1 transactions.
 * There is intentionally NO fetch, browser storage, cookie, timer or endpoint.
 */
import {createPhase46RecoveryTicket, observePhase46Lookup}
  from '../phase46/unknown-result-recovery-offline.mjs';

const OP=/^[A-Za-z0-9_-]{12,80}$/;
const UUID='[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
const MEMBER=new RegExp('^M-'+UUID+'$');
const OPENING=new RegExp('^OPENING-'+UUID+'$');
const dateOk=s=>{
  if(typeof s!=='string'|| !/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
  const epoch=Date.parse(s+'T00:00:00Z');
  return Number.isFinite(epoch)&&new Date(epoch).toISOString().slice(0,10)===s;
};
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,x=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[x]));
const line=(tone,text,spinner=false)=>Object.freeze({tone,text,spinner});
const initial=()=>({
  phase:'needs_refresh',busy:false,setupState:null,operationId:null,
  pending:null,ticket:null,fields:{displayName:'',nameKana:'',openingDate:'',amountYen:''},
  message:line('warning','初期設定の状態を確認してください。実サービスには接続していません。')
});
function parseState(result){
  if(!result||Array.isArray(result)||typeof result!=='object')return null;
  if(result.state==='uninitialized'&&result.generation===0)return {state:result.state,generation:0};
  if(result.state==='admin_ready'&&result.generation===1)return {state:result.state,generation:1};
  if(result.state==='ready'&&result.generation===2)return {state:result.state,generation:2};
  return null;
}
function parseInput(phase,f){
  if(phase==='edit_admin'){
    if(typeof f.displayName!=='string'||!f.displayName.trim()||
       f.displayName.length>80||typeof f.nameKana!=='string'||
       !f.nameKana.trim()||f.nameKana.length>80||
       !/^[ァ-ヶー　 ]+$/.test(f.nameKana))
      return null;
    return {operation:'setup.admin',expectedGeneration:0,
      displayName:f.displayName,nameKana:f.nameKana};
  }
  if(phase==='edit_opening'){
    if(!dateOk(f.openingDate)||typeof f.amountYen!=='string'||
       !/^(0|[1-9][0-9]*)$/.test(f.amountYen))return null;
    const amountYen=Number(f.amountYen);
    if(!Number.isSafeInteger(amountYen)||amountYen<0)return null;
    return {operation:'setup.opening',expectedGeneration:1,
      openingDate:f.openingDate,amountYen};
  }
  return null;
}
function validWriteReply(p,response){
  if(!response||![200,201].includes(response.httpStatus)||
     !response.body||typeof response.body!=='object')return false;
  const body=response.body;
  if(body.operationId!==p.operationId)return false;
  if(p.operation==='setup.admin')
    return body.state==='admin_ready'&&body.generation===1&&MEMBER.test(body.memberId||'');
  return body.state==='ready'&&body.generation===2&&
    OPENING.test(body.openingRowId||'')&&
    body.openingDate===p.openingDate&&body.amountYen===p.amountYen;
}
export function createPhase101OfflineFirstRunScreen({offlineOnly,fixtureOrigin,adapter,newOperationId}={}){
  if(offlineOnly!==true||fixtureOrigin!=='https://setup.fixture.invalid'||
     !adapter||typeof adapter.readOnlyStatus!=='function'||
     typeof adapter.simulateWrite!=='function'||
     typeof adapter.readOnlyLookup!=='function'||typeof newOperationId!=='function')
    throw new Error('phase101_offline_fixture_only');
  let s=initial();
  const view=()=>Object.freeze({
    ...s,fields:Object.freeze({...s.fields}),
    canRefresh:!s.busy&&['needs_refresh','saved_requires_refresh','lookup_committed','post_write_recheck','blocked'].includes(s.phase),
    canEdit:!s.busy&&['edit_admin','edit_opening'].includes(s.phase),
    canPrepare:!s.busy&&['edit_admin','edit_opening'].includes(s.phase),
    canConfirm:!s.busy&&['confirm_admin','confirm_opening'].includes(s.phase),
    canCancel:!s.busy&&['confirm_admin','confirm_opening'].includes(s.phase),
    canLookup:!s.busy&&s.phase==='result_unknown'&&!!s.ticket,
    canRetryWrite:false,canForceReset:false
  });
  const begin=text=>{s={...s,busy:true,message:line('info',text,true)};};
  const finish=(patch,message)=>{
    s={...s,...patch,busy:false,message};return view();
  };
  return Object.freeze({
    view,
    setField(field,value){
      if(s.busy||!['edit_admin','edit_opening'].includes(s.phase)||
         !Object.hasOwn(s.fields,field)||typeof value!=='string'||value.length>160)
        return view();
      const allowed=s.phase==='edit_admin'?['displayName','nameKana']:['openingDate','amountYen'];
      if(!allowed.includes(field))return view();
      s={...s,fields:{...s.fields,[field]:value}};
      return view();
    },
    async refresh(){
      if(!view().canRefresh)return view();
      // A previously acknowledged write (POST or audit lookup) must never be
      // rolled back by an older/stale read into a newly writable form.
      const afterWrite=['saved_requires_refresh','lookup_committed',
        'post_write_recheck'].includes(s.phase);
      const requiredGeneration=afterWrite?s.pending?.expectedGeneration+1:null;
      const keepRechecking=(message,tone='warning')=>finish({
        phase:'post_write_recheck',setupState:null
      },line(tone,message));
      begin('初期設定の状態を確認しています…');
      try{
        const state=parseState(await adapter.readOnlyStatus());
        if(!state){
          if(afterWrite)return keepRechecking(
            '保存後の状態を検証できません。新規保存せず、状態確認だけを再試行してください。','error');
          return finish({phase:'blocked',setupState:null},
            line('error','初期設定の状態を検証できません。管理者確認が必要です。'));
        }
        if(afterWrite&&(!Number.isSafeInteger(requiredGeneration)||
            state.generation<requiredGeneration))
          return keepRechecking(
            '保存済み操作より古い状態です。新規保存せず、状態確認だけを再試行してください。');
        const phase=state.state==='ready'?'done':
          state.state==='admin_ready'?'edit_opening':'edit_admin';
        return finish({phase,setupState:state,operationId:null,pending:null,ticket:null,
          fields:{displayName:'',nameKana:'',openingDate:'',amountYen:''}},
          line(state.state==='ready'?'success':'warning',
            state.state==='ready'?'初期設定は完了しています。':'必要項目を入力して確認してください。'));
      }catch{
        if(afterWrite)return keepRechecking(
          '保存後の状態を取得できません。新規保存せず、状態確認だけを再試行してください。','error');
        return finish({phase:'blocked',setupState:null},
          line('error','状態を取得できません。保存操作はできません。'));
      }
    },
    prepare(){
      if(!view().canPrepare)return view();
      const p=parseInput(s.phase,s.fields);
      if(!p){s={...s,message:line('error',
        s.phase==='edit_opening'?'開始日と0以上の整数円を明示入力してください。':
          '氏名と全角カタカナの氏名カナを入力してください。')};return view();}
      const next=s.phase==='edit_admin'?'confirm_admin':'confirm_opening';
      s={...s,phase:next,pending:Object.freeze(p),
        message:line('warning','入力内容を確認し、明示的に確定してください。')};
      return view();
    },
    cancel(){
      if(!view().canCancel)return view();
      s={...s,pending:null,phase:s.phase==='confirm_admin'?'edit_admin':'edit_opening',
        message:line('warning','内容を確認してから確定してください。')};
      return view();
    },
    async confirm(){
      if(!view().canConfirm)return view();
      const input=s.pending;
      let operationId;
      try{operationId=newOperationId();}catch{}
      if(typeof operationId!=='string'||!OP.test(operationId))
        return finish({phase:'blocked',pending:null},
          line('error','操作の識別情報が作れません。保存は行っていません。'));
      const intent=Object.freeze({...input,operationId});
      // Lock synchronously BEFORE first asynchronous write.
      begin('初期設定の保存結果を確認しています…');
      s={...s,phase:'writing',operationId,pending:intent};
      let result;
      try{result=await adapter.simulateWrite(Object.freeze({...intent}));}
      catch{result=null;}
      if(validWriteReply(intent,result))
        return finish({phase:'saved_requires_refresh',ticket:null},
          line('success','保存応答を確認しました。最新状態を再取得してください。'));
      const ticket=createPhase46RecoveryTicket({
        operation:intent.operation,operationId,expectedGeneration:intent.expectedGeneration,
        ...(intent.operation==='setup.opening'?
          {openingDate:intent.openingDate,amountYen:intent.amountYen}:{})
      });
      return finish({phase:'result_unknown',ticket},
        line('warning','保存結果は不明です。再送せず同じ操作IDで読み取り照合してください。'));
    },
    async lookup(){
      if(!view().canLookup)return view();
      const ticket=s.ticket;
      begin('同じ操作の監査結果を照合しています…');
      let response;
      try{response=await adapter.readOnlyLookup(Object.freeze({
        operation:ticket.operation,operationId:ticket.operationId}));}
      catch{response={transportFailure:true};}
      const outcome=observePhase46Lookup(ticket,response);
      if(outcome.phase==='committed')
        return finish({phase:'lookup_committed',ticket:outcome},
          line('success','同じ操作の監査確定を確認しました。最新状態を再取得してください。'));
      if(outcome.phase==='lookup_only')
        return finish({phase:'result_unknown',ticket:outcome},
          line('warning','未確定です。新しい操作を発行せず、後から同じ操作を照合してください。'));
      return finish({phase:'manual_review',ticket:outcome},
        line('error','安全に確定できません。手動監査が必要です。再登録は禁止です。'));
    }
  });
}
export function renderPhase101OfflineSetupHtml(view){
  const esc=escapeHtml, v=view||{}, f=v.fields||{};
  const admin=['edit_admin','confirm_admin'].includes(v.phase);
  const opening=['edit_opening','confirm_opening'].includes(v.phase);
  const isConfirm=['confirm_admin','confirm_opening'].includes(v.phase);
  const disabled=ok=>ok?'':' disabled aria-disabled="true"';
  const field=(name,title,type='text')=>'<label>'+esc(title)+
    '<input type="'+type+'" data-field="'+name+'" value="'+esc(f[name])+'"'+
    disabled(v.canEdit&&!isConfirm)+' autocomplete="off"></label>';
  const msg=v.message||line('warning','未確認');
  const tone=['info','success','warning','error'].includes(msg.tone)?msg.tone:'error';
  const stateLabel=v.phase==='done'?'完了':v.phase==='manual_review'?'手動監査が必要':
    v.phase==='result_unknown'?'保存結果不明':v.phase==='post_write_recheck'?'保存後の状態再確認':v.phase==='writing'?'保存中':
    v.phase==='blocked'?'利用不可':'検証中';
  return '<main lang="ja" aria-label="初期設定（架空検証）" class="phase101-setup">'+
    '<h1>初期設定（架空検証）</h1>'+
    '<p>この画面は独立したオフライン候補です。LINE・D1・既存業務には接続しません。</p>'+
    '<p>状態：<strong>'+esc(stateLabel)+'</strong></p>'+
    '<div class="system-message system-message--'+tone+'" role="status" aria-live="polite">'+
    (msg.spinner?'<span class="spinner" aria-hidden="true"></span>':'')+esc(msg.text)+'</div>'+
    (admin?'<section><h2>初期管理者</h2>'+field('displayName','氏名')+
      field('nameKana','氏名カナ（全角カタカナ）')+'</section>':'')+
    (opening?'<section><h2>初期残高</h2>'+
      '<p>日付と金額は自動設定しません。0円の場合も明示入力してください。</p>'+
      field('openingDate','開始日','date')+field('amountYen','開始残高（円）','text')+
      '</section>':'')+
    (isConfirm?'<p class="phase101-preview">確定対象：'+esc(v.pending?.operation)+
      (opening?'／'+esc(v.pending?.openingDate)+'／'+esc(v.pending?.amountYen)+'円':'')+
      '</p>':'')+
    '<div class="phase101-actions">'+
    '<button data-action="refresh"'+disabled(v.canRefresh)+'>状態確認</button>'+
    '<button data-action="prepare"'+disabled(v.canPrepare)+'>内容を確認</button>'+
    '<button data-action="confirm"'+disabled(v.canConfirm)+'>確定</button>'+
    '<button data-action="cancel"'+disabled(v.canCancel)+'>戻る</button>'+
    '<button data-action="lookup"'+disabled(v.canLookup)+'>同じ操作を照合</button>'+
    '</div><p>結果不明時の再送・新操作ID発行・初期残高の自動0円登録はできません。</p></main>';
}
export function mountPhase101OfflineSetupScreen(root,screen){
  if(!root||typeof root.addEventListener!=='function'||
     typeof root.removeEventListener!=='function'||
     !screen||typeof screen.view!=='function')throw new Error('fixture_root_required');
  let mounted=true;
  const paint=()=>{if(mounted)root.innerHTML=renderPhase101OfflineSetupHtml(screen.view());};
  async function click(event){
    const el=event?.target?.closest?.('[data-action]');
    const action=el?.dataset?.action;
    if(!el||el.disabled||!['refresh','prepare','confirm','cancel','lookup'].includes(action))return;
    const result=screen[action]();
    paint(); // show blue spinner before fixture async promise resolves
    await result;
    paint();
  }
  function change(event){
    const field=event?.target?.dataset?.field;
    if(!field)return;
    screen.setField(field,event.target.value);paint();
  }
  root.addEventListener('click',click);
  root.addEventListener('change',change);
  paint();
  return Object.freeze({unmount(){
    mounted=false;
    root.removeEventListener('click',click);
    root.removeEventListener('change',change);
    root.innerHTML='';
  }});
}
