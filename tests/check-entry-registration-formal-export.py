"""Actual registration/approval/export/archive API via local SQLite + Chromium.
Workbook path is external, never commit the source workbook or player data.
"""
import base64, hashlib, json, os, subprocess, sys, io, zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
raw=Path(sys.argv[1]).read_bytes();digest=hashlib.sha256(raw).hexdigest()
source=(root/'d1-staging/app-native/d1-tournament-entry-export.js').read_text()
common_ui=(root/'d1-staging/app-native/d1-ui-interaction.js').read_text()
proc=subprocess.Popen(['node',str(root/'tests/tournament-entry-browser-fixture.cjs')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
assert proc.stdout.readline().strip()=='fixture ready'
def call(route,body,role='admin'):
    proc.stdin.write(json.dumps({'route':route,'role':role,'body':body},ensure_ascii=False)+'\n');proc.stdin.flush();return json.loads(proc.stdout.readline())
def ok(route,body,role='admin'):
    r=call(route,body,role);assert r['ok'],r;return r['data']
field=lambda id,label,scope:dict(id=id,label=label,scope=scope,type='text',required=False,maxLength=80,choices=[])
note=field('note','備考','player');team=field('trio','トリオ名','team')
tka=dict(id='entry-tka-role',label='出場順（TKA）',scope='player',type='choice',required=True,maxLength=1,choices=['T','K','A'])
cs=[dict(id='ld',name='女子ダブルス',playerCount=2,genderRule='female',ranks=['3部'],fields=[note]),dict(id='td',name='男子トリダブ',playerCount=3,genderRule='male',ranks=[],fields=[team,note,tka]),dict(id='ms',name='男子シングルス',playerCount=1,genderRule='male',ranks=['3部'],fields=[note])]
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox']);page=browser.new_page(accept_downloads=True,viewport={'width':390,'height':844});page.set_default_timeout(7000)
        page.route('**/*',lambda r:r.abort());page.set_content('<body class="entry-page"><main></main></body>');page.expose_function('fixtureDigest',lambda v:list(hashlib.sha256(base64.b64decode(v)).digest()));page.evaluate("Object.defineProperty(crypto,'subtle',{value:{digest:async(alg,bytes)=>{let raw='';const a=new Uint8Array(bytes);for(let i=0;i<a.length;i+=8192)raw+=String.fromCharCode(...a.subarray(i,i+8192));return Uint8Array.from(await fixtureDigest(btoa(raw))).buffer}}});")
        page.expose_function('archiveApi',lambda route,body:call(route,body));page.add_script_tag(content=common_ui)
        config=page.evaluate('''async ({source,raw,cs,hash})=>{const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));window.xlsx=await import(url);URL.revokeObjectURL(url);window.original=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));const t=await xlsx.openTemplate(original),candidate=xlsx.registrationMappingCandidates(t,cs);return {version:1,templateHash:hash,rows:candidate.rows.map(({sheet,cell,categoryId,source,step,capacity,required})=>({sheet,cell,categoryId,source,step,capacity,required})),common:candidate.layout.common.map(c=>({key:c.key,sheet:c.sheet,cell:c.preferred}))}}''',dict(source=source,raw=base64.b64encode(raw).decode(),cs=cs,hash=digest))
        b=dict(operationId='formal-registration-001',tournamentId='formal-cup',expectedVersion=0,name='架空の大会',eventDate='2027-01-09',venue='架空体育館',recruitmentOpen=False,recruitmentDeadline='2026-12-01T14:59:00.000Z',associationDeadline='2026-12-10',associationDeadlineAt='2026-12-10T14:59:00.000Z',categories=cs,originals={'template':base64.b64encode(raw).decode()},registration={'reviewed':True,'layout':config})
        saved=ok('tournament',b);assert saved['version']==1 and saved['registrationLayout']['templateHash']==digest
        t=next(x for x in ok('list',{})['tournaments'] if x['tournamentId']=='formal-cup');assert not t['recruitmentOpen']
        assert not call('document-read',{'mode':'registration-layout','tournamentId':'formal-cup'},'member')['ok']
        saved_layout=ok('document-read',{'mode':'registration-layout','tournamentId':'formal-cup'})['settings'];assert saved_layout['rows']==config['rows']
        counts={'ld':7,'td':5,'ms':13}
        # Approvals use the production application path. All external names are
        # unique synthetic values; no real participants or records are used.
        for c in cs:
            for i in range(counts[c['id']]):
                prefix=f"{c['id']}-{i:02}"
                ps=[dict(memberId=None,name=f'架空{prefix}-{j+1}',affiliation='架空所属',gender=c['genderRule'],consent=True) for j in range(c['playerCount'])]
                answers=dict(team={'trio':f'架空組{i+1}'} if c['id']=='td' else {},players=[{'note':'架空備考',**({'entry-tka-role':['A','T','K'][j]} if c['id']=='td' else {})} for j in range(c['playerCount'])])
                ok('application',dict(operationId='formal-approval-'+prefix,applicationId='formal-'+prefix,tournamentId='formal-cup',expectedVersion=0,ownerMemberId='member',categoryId=c['id'],action='approve',rank=c['ranks'][0] if c['ranks'] else None,players=ps,reason='',memo='',ackExternalDuplicate=False,answers=answers))
        snapshot=ok('export',{'tournamentId':'formal-cup','associationYear':2027});assert len(snapshot['applications'])==25
        results=page.evaluate('''async ({t,s,l})=>{const originalTemplate=await xlsx.openTemplate(original),check=(b,msg)=>{if(!b)throw Error(msg)},p=await xlsx.prepareRegisteredEntryExport(originalTemplate,original,t.categories,s,l);check(p.expanded,'not expanded');const maps=[...p.mappings,...p.common.map(m=>({...m,value:{clubName:'架空クラブ',contactName:'架空責任者',phone:'000-0000-0000'}[m.key]}))];const plan=xlsx.planExport(p.template,s,maps);check(!plan.errors.length,plan.errors.join(' / '));check(plan.writes.some(w=>w.ref==='I24'&&w.value==='架空td-00-2'),'TKA');check(plan.writes.some(w=>w.ref==='O36'&&w.value==='架空ms-12-1'),'expanded singles');let refusals=0;for(const [bytes,cats,settings] of [[new Uint8Array([1]),t.categories,l],[original,t.categories.map((c,i)=>i?c:{...c,name:'changed'}),l],[original,t.categories,{...l,rows:l.rows.map((m,i)=>i?m:{...m,cell:'A23'})}]]){try{await xlsx.prepareRegisteredEntryExport(originalTemplate,bytes,cats,s,settings)}catch{refusals++}}check(refusals===3,'invalid mapping accepted');return {count:plan.writes.length,capacities:p.capacities,refusals}}''',dict(t=t,s=snapshot,l=saved_layout));print('PASS registered approved output:',results)
        page.evaluate('''t=>{const call=async(route,body)=>{const r=await archiveApi(route,body);if(!r.ok)throw Object.assign(Error(r.code),{code:r.code});return r.data};window.mount=()=>xlsx.openEntryExport({parent:document.querySelector('main'),tournament:t,call,save:async(body,after)=>{await call('document-save',{...body,operationId:'formal-save-'+crypto.getRandomValues(new Uint32Array(4)).join('-')});await after()}});mount()}''',t)
        page.get_by_role('button',name='承認済み情報・原本を読み込む').click();page.get_by_text('登録済み設定で入力枠を拡張しました。',exact=False).wait_for()
        for placeholder,val in [('クラブ名','架空クラブ'),('連絡責任者名','架空責任者'),('電話番号','000-0000-0000')]:page.get_by_placeholder(placeholder,exact=True).fill(val)
        assert page.get_by_role('button',name='＋ 入力項目追加').is_disabled();page.get_by_role('button',name='入力先・不足項目を確認').click();assert page.get_by_role('button',name='Excelをダウンロード').is_enabled()
        with page.expect_download() as d:page.get_by_role('button',name='Excelをダウンロード').click()
        output=Path(d.value.path()).read_bytes();assert output!=raw
        with zipfile.ZipFile(io.BytesIO(output)) as z:assert z.testzip() is None
        page.get_by_role('button',name='提出用ファイルを保存').click();page.locator('#d1SharedConfirm button.btn-green').click();page.get_by_text('提出用ファイルを保存しました。',exact=False).wait_for();copy=ok('document-read',{'mode':'copy','tournamentId':'formal-cup','version':1});assert base64.b64decode(copy['fileBase64'])==output
        page.get_by_text('詳細設定・原本の変更・入力位置の補正',exact=True).click() if not page.locator('details').first.evaluate('(e)=>e.open') else None
        page.get_by_role('button',name='大会の転記設定を修正').click()
        page.get_by_label('転記位置・入力枠・共通項目を確認しました').check()
        page.get_by_role('button',name='転記設定を保存').click()
        page.get_by_text('変更後の転記設定を確認し、架空Excelを検証してください。').wait_for()
        page.get_by_role('button',name='架空Excelを検証').click();page.get_by_text('架空Excelの転記を検証しました。').wait_for()
        page.get_by_role('button',name='転記設定を保存').click();page.locator('#d1SharedConfirm button.btn-green').click()
        page.get_by_text('登録済み設定で入力枠を拡張しました。',exact=False).wait_for()
        edited=ok('document-read',{'mode':'registration-layout','tournamentId':'formal-cup'});assert edited['version']==2 and edited['settings']['rows']==saved_layout['rows']
        assert base64.b64decode(ok('document-read',{'mode':'copy','tournamentId':'formal-cup','version':1})['fileBase64'])==output
        assert not call('document-save',{'mode':'copy','operationId':'formal-stale-copy-01','expectedVersion':1,'tournamentId':'formal-cup','associationYear':2027,'snapshotHash':'0'*64,'fileBase64':base64.b64encode(output).decode(),'registrationVersion':1})['ok']
        print('PASS registration mapping re-edit UI, explicit review and sample test, version 2, preserved previous copy, stale copy refused')
        assert hashlib.sha256(Path(sys.argv[1]).read_bytes()).hexdigest()==digest
        browser.close();print('PASS registered layout + 25 approved entries + browser download + exact D1 archive; original unchanged')
finally:
    proc.terminate();proc.wait(timeout=5)
