"""Actual candidate HTML in mobile Chromium; no network, DB or LINE. Capture the
real registration request. Server contract validation is separate."""
from pathlib import Path
import json, re, hashlib, base64, os, time
capacity=os.environ.get("T01_CAPACITY_TEST")=="1"
width=int(os.environ.get("T01_TEST_WIDTH","390"))
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parents[1]
html=(root/'d1-staging/app-native/tournament-entry-candidate.html').read_text()
html=html.replace('<script src="d1-tournament-entry-transfer.js"></script>','<script>'+(root/'d1-staging/app-native/d1-tournament-entry-transfer.js').read_text()+'</script>')
# Use the exact existing shared date formatter in the offline HTML fixture.
html=html.replace('<script src="date-format.js"></script>','<script>'+(root/'date-format.js').read_text()+'</script>')
html=html.replace('<!-- FIXTURE TOOLBAR -->','<select id="fixture-role"><option value="admin">管理者</option></select>')
html,n=re.subn(r'async function call\(route,body,\{pdfBinary=false\}=\{\}\)\{[^\n]*\}',"async function call(route,body){const v=await window.fixtureDispatch(route,body);if(!v.ok)throw Object.assign(Error(v.code),v);return v.data}",html);assert n==1
html=html.replace('<script src="https://static.line-scdn.net/liff/edge/2/sdk.js" async></script>','').replace('<script src="d1-ui-interaction.js"></script>','')
# Embed the real common CSS; the fixture does not access a live asset server.
for name,path in [('style.css',root/'style.css'),('stage-ui.css',root/'stage-ui.css'),('d1-sky-premium.css',root/'d1-staging/app-native/d1-sky-premium.css')]:
    anchor='<link rel="stylesheet" href="'+name+'">';assert html.count(anchor)==1
    html=html.replace(anchor,'<style>'+path.read_text()+'</style>')
html=html.replace('<script type="module">','<script>const store=new Map();Object.defineProperty(window,"sessionStorage",{value:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}});if(!crypto.randomUUID)Object.defineProperty(crypto,"randomUUID",{value:()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("")});window.confirm=()=>true;</script><script type="module">')
requests=[];errors=[];transfers={}
# A future date, relative to local time, but no actual association calls.
def dispatch(route,body):
    requests.append((route,body))
    if route=='list': return {'ok':True,'data':{'isAdmin':True,'actorMemberId':'fixture','availableMembers':[],'tournaments':[],**({'documentCapacityV2':True,'documentUploadV1':True} if capacity else {})}}
    if route=='association-list':return {'ok':True,'data':{'events':[{'title':'架空候補','dates':['2099-01-09','2099-01-10'],'venue':'架空会場','token':'fictional'}],'warnings':[]}}
    if route=='association-detail':return {'ok':True,'data':{'event':{'title':'架空候補','dates':['2099-01-09','2099-01-10'],'venue':'架空会場'},'files':[],'warnings':[]}}
    if route=='upload-begin':
        assert capacity and body['uploadId'] not in transfers
        transfers[body['uploadId']]={'manifest':body,'chunks':{},'verified':set(),'sealed':set()}
        return {'ok':True,'data':{'uploadId':body['uploadId'],'manifestHash':'a'*64,'expiresAt':int(time.time())+900,'files':[{'fileNo':f['fileNo'],'chunkCount':(f['sizeBytes']+87380)//87381,'chunkBytes':87381} for f in body['files']]}}
    if route in ('upload-chunk','upload-verify','upload-seal'):
        t=transfers[body['uploadId']]; i=body['fileNo']; f=t['manifest']['files'][i]
        if route=='upload-chunk':
            k=(i,body['chunkNo']);assert k not in t['chunks']; d=base64.b64decode(body['data'],validate=True);t['chunks'][k]=d
            return {'ok':True,'data':{'uploadId':body['uploadId'],'fileNo':i,'chunkNo':k[1],'digest':hashlib.sha256(d).hexdigest(),'existing':False}}
        if route=='upload-verify':
            k=(i,body['chunkNo']);assert k in t['chunks'] and k not in t['verified'] and (k[1]==0 or (i,k[1]-1) in t['verified']);t['verified'].add(k)
            return {'ok':True,'data':{'uploadId':body['uploadId'],'fileNo':i,'chunkNo':k[1],'digest':hashlib.sha256(t['chunks'][k]).hexdigest(),'verified':True,'existing':False}}
        count=(f['sizeBytes']+87380)//87381;assert all((i,n) in t['verified'] for n in range(count));d=b''.join(t['chunks'][(i,n)] for n in range(count))
        assert hashlib.sha256(d).hexdigest()==f['contentHash'] and len(d)==f['sizeBytes'];t['sealed'].add(i)
        return {'ok':True,'data':{'uploadId':body['uploadId'],'fileNo':i,'contentHash':f['contentHash'],'sizeBytes':len(d),'sealed':True}}
    if route=='tournament':return {'ok':True,'data':{'version':1}}
    raise AssertionError(route)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':width,'height':844},is_mobile=True,has_touch=True,locale='ja-JP',timezone_id='America/Los_Angeles')
    page.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html',body=html) if route.request.url=='https://fixture.invalid/' else route.abort());page.on('pageerror',lambda err:errors.append(str(err)));page.set_default_timeout(15000);page.expose_function('fixtureDispatch',dispatch)
    page.goto('https://fixture.invalid/');expect(page.locator('#tabs')).to_be_visible();assert page.evaluate("SMDate.date('2027-01-09')")== '2027/01/09(土)';assert page.evaluate("SMDate.dateTimeJst('2027-01-09T15:00:00Z')")== '2027/01/10(日) 00:00';page.get_by_role('tab',name='大会管理').click();page.locator('#entryRegister').click();w=page.locator('.simple-entry-wizard');expect(w).to_be_visible()
    assert w.locator('[data-category]').count()==10
    expect(w.get_by_text('STEP 1 / 4',exact=False)).to_be_visible()
    w.get_by_role('button',name='協会HPから候補を取得').click();expect(w.get_by_text('架空候補',exact=True)).to_be_visible();w.get_by_role('button',name='要項・種目を取得').click();expect(w.get_by_text('種目未取得（手入力）')).to_be_visible();expect(w.get_by_text('複数開催日：',exact=False)).to_be_visible();w.get_by_role('button',name='選択',exact=True).click()
    expect(w.get_by_label('大会名',exact=True)).to_have_value('架空候補');w.get_by_label('大会名',exact=True).fill('架空大会')
    page.evaluate('window.discardPrompts=0;window.confirm=()=>{window.discardPrompts++;return false}')
    before_refresh=len(requests)
    for target in [page.locator('#entryRefresh'),page.get_by_role('tab',name='大会エントリー',include_hidden=True),page.locator('#entryClose')]:
        target.evaluate('(e)=>e.click()');expect(w.get_by_label('大会名',exact=True)).to_have_value('架空大会')
    assert page.evaluate('window.discardPrompts')>=3 and len(requests)==before_refresh,(page.evaluate('window.discardPrompts'),len(requests),before_refresh)
    page.evaluate('window.confirm=()=>true')
    for id in ['MD','TD-XM','TEAM']:w.locator('[data-category="'+id+'"]').click()
    w.locator('[data-category="LS"]').click();expect(w.locator('[data-category="LS"]')).to_have_attribute('aria-pressed','false');expect(w.get_by_text('最大3種目まで選択できます。')).to_be_visible()
    w.get_by_role('button',name='次へ',exact=True).click();expect(w.get_by_text('STEP 2 / 4',exact=False)).to_be_visible()
    for id,day,venue in [('MD','2099-01-09','架空A'),('TD-XM','2099-01-10','架空B'),('チーム','2099-01-11','架空C')]:
        w.locator('.entry-tabs').get_by_role('button',name={'MD':'男子ダブルス','TD-XM':'トリダブ(XM)','チーム':'チーム'}[id],exact=True).click();w.locator('input[type=date]').fill(day);w.get_by_label('会場',exact=True).fill(venue)
        if id=='TD-XM':w.get_by_label('ランク',exact=True).check();w.get_by_label('年齢',exact=True).check();w.get_by_label('チーム名',exact=True).check();w.get_by_label('備考',exact=True).check();expect(w.get_by_label('ランク上限（1部～）')).to_have_value('5')
        if id=='チーム':w.get_by_label('選手人数').fill('6')
    w.locator('.entry-tabs').get_by_role('button',name='男子ダブルス',exact=True).click();expect(w.get_by_label('会場',exact=True)).to_have_value('架空A')
    assert w.locator('input[type=date]').is_visible()
    w.get_by_role('button',name='次へ',exact=True).click();expect(w.get_by_text('STEP 3 / 4',exact=False)).to_be_visible();w.get_by_label('協会申込締切',exact=True).fill('2098-12-25T23:59');expect(w.get_by_label('クラブ内募集締切',exact=True)).to_have_value('2098-12-25T23:59');w.get_by_label('クラブ内募集締切',exact=True).fill('2098-12-24T23:59');w.get_by_label('協会申込締切',exact=True).fill('2098-12-26T23:59');expect(w.get_by_label('クラブ内募集締切',exact=True)).to_have_value('2098-12-24T23:59')
    # Use the real shared dialog for the attachment edit, after the earlier discard fixture.
    page.add_script_tag(content=(root/'d1-staging/app-native/d1-ui-interaction.js').read_text())
    raw_pdf=(b'%PDF-1.4\n'+b'X'*(2097152-16)+b'\n%%EOF\n') if capacity else b'%PDF-1.4\nfictional\n%%EOF';raw_xlsx=b'PK\x03\x04fictional workbook'
    w.get_by_label('大会資料を追加').set_input_files([dict(name='旧資料.pdf',mimeType='application/pdf',buffer=raw_pdf),dict(name='申込.xlsx',mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer=raw_xlsx)])
    expect(w.get_by_text('資料 0 / 6件')).to_be_visible();expect(w.get_by_label('大会資料を追加')).to_have_attribute('accept','.pdf,application/pdf')
    if capacity:
        assert len(raw_pdf)==2097152
        w.get_by_label('大会資料を追加').set_input_files(dict(name='超過.pdf',mimeType='application/pdf',buffer=raw_pdf+b' '));expect(w.get_by_text('資料 0 / 6件')).to_be_visible();expect(w.get_by_text('今回追加する容量は合計3MBまでです。',exact=False)).to_be_visible()
    w.get_by_label('大会資料を追加').set_input_files(dict(name='旧資料.pdf',mimeType='application/pdf',buffer=raw_pdf));expect(w.get_by_text('資料 1 / 6件')).to_be_visible()
    w.get_by_role('button',name='名称変更').first.click();dialog=page.locator('#d1SharedConfirm');expect(dialog).to_be_visible();dialog.get_by_label('ファイル名').fill('誤拡張子.xlsx');dialog.get_by_role('button',name='変更',exact=True).click();expect(dialog).to_be_visible();dialog.get_by_label('ファイル名').fill('新資料.pdf');dialog.get_by_role('button',name='変更',exact=True).click();expect(dialog).to_have_count(0);expect(w.get_by_text('新資料.pdf',exact=True)).to_be_visible()
    if capacity:
        second_pdf=b'%PDF-1.4\n'+b'Y'*(1048576-16)+b'\n%%EOF\n';assert len(second_pdf)==1048576
        w.get_by_label('大会資料を追加').set_input_files(dict(name='合計超過.pdf',mimeType='application/pdf',buffer=second_pdf+b' '));expect(w.get_by_text('資料 1 / 6件')).to_be_visible()
        w.get_by_label('大会資料を追加').set_input_files(dict(name='追加資料.pdf',mimeType='application/pdf',buffer=second_pdf));expect(w.get_by_text('資料 2 / 6件')).to_be_visible()
    w.get_by_label('共通案内（任意）').fill('架空案内');w.get_by_role('button',name='次へ',exact=True).click();expect(w.get_by_text('STEP 4 / 4',exact=False)).to_be_visible();assert w.get_by_text('登録内容に不備はありません').count()==0;assert w.get_by_text('登録内容を確認しました').count()==0;assert w.get_by_text('申請書転記設定').count()==0;expect(w.get_by_text('新資料.pdf',exact=False)).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');expect(w.get_by_role('button',name='登録',exact=True)).to_be_enabled();expect(w.get_by_role('button',name='登録',exact=True)).to_have_class('btn-green');assert w.get_by_role('button',name='修正',exact=True).count()==3;assert w.get_by_role('button',name='修正',exact=True).evaluate_all("(bs)=>bs.every(b=>b.classList.contains('btn-outline'))")
    w.get_by_role('button',name='登録',exact=True).click();expect(dialog).to_be_visible();expect(dialog.get_by_text('大会登録の確認')).to_be_visible();assert not [b for r,b in requests if r=='tournament'];dialog.get_by_role('button',name='キャンセル').click();expect(dialog).to_have_count(0);expect(w.get_by_text('新資料.pdf',exact=False)).to_be_visible();assert not [b for r,b in requests if r=='tournament'];w.get_by_role('button',name='登録',exact=True).click();dialog.get_by_role('button',name='登録',exact=True).click();expect(w).to_have_count(0)
    browser.close()
assert not errors,errors
saved=[b for r,b in requests if r=='tournament'];assert len(saved)==1;body=saved[0];assert body['registration']=={'mode':'simple-v1','reviewed':True,'layout':None,'skipExcel':True};assert not body['recruitmentOpen'];assert not body['multipleCategoriesAllowed'];assert [c['id'] for c in body['categories']]==['MD','TD-XM','TEAM'];assert body['eventDate']=='2099-01-09';assert body['venue']=='架空A';assert [s['eventDate'] for s in body['scheduleOverrides']]==['2099-01-09','2099-01-10','2099-01-11'];assert len(body['categories'][1]['ranks'])==5;assert body['categories'][2]['playerCount']==6;assert {x['id'] for x in body['categories'][1]['fields']}=={'entry-age','entry-team-name','entry-note','entry-tka-role'};assert body['eligibilityNotice']=='架空案内';assert body['recruitmentDeadline']=='2098-12-24T14:59:00.000Z';assert len([r for r,b in requests if r=='association-list'])==1;assert len([r for r,b in requests if r=='association-detail'])==1
if capacity:
    t=transfers[body['uploadId']]; assert body['uploadId']==body['operationId'] and t['sealed']=={0,1}
    assert all('fileBase64' not in x and x['fileRef']['uploadId']==body['uploadId'] for x in body['attachments'])
    def restored(x):
        i=x['fileRef']['fileNo']; f=t['manifest']['files'][i]; data=b''.join(t['chunks'][(i,n)] for n in range((f['sizeBytes']+87380)//87381)); assert hashlib.sha256(data).hexdigest()==x['fileRef']['contentHash'];return data
    assert [(x['kind'],x['name'],restored(x)) for x in body['attachments']]==[('guidance','新資料.pdf',raw_pdf),('guidance','追加資料.pdf',second_pdf)]
else:
    assert [(x['kind'],x['name'],base64.b64decode(x['fileBase64'])) for x in body['attachments']]==[('guidance','新資料.pdf',raw_pdf)]
print('PASS: real HTML, 10 presets, 3 limit, source candidate, multi-day unresolved, independent settings, deadline preservation, no forced mapping/checkbox, closed draft payload, mobile width and field contrast')

