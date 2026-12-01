"""Chromium mobile viewport + actual candidate API via synthetic SQLite fixture."""
import os, subprocess, json, re, base64, io, zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parents[1]
server=subprocess.Popen(['node','--no-warnings',str(root/'tests/tournament-entry-browser-fixture.cjs')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
try:
    assert 'fixture ready' in server.stdout.readline()
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True,locale="ja-JP")
        errors=[];page.on('pageerror',lambda err:errors.append(str(err)))
        page.set_default_timeout(5000);expect.set_options(timeout=5000);page.on("pageerror",lambda err:print("PAGE ERROR",err,flush=True))
        # No browser network: replace only the fixture transport and use the actual SQL/API over stdio.
        def dispatch(route,role,body):
            server.stdin.write(json.dumps({'route':route,'role':role,'body':body},ensure_ascii=False)+'\n');server.stdin.flush()
            return json.loads(server.stdout.readline())
        page.expose_function('fixtureDispatch',dispatch)
        import hashlib
        page.expose_function('fixtureDigest',lambda v:list(hashlib.sha256(base64.b64decode(v)).digest()))
        html=(root/'d1-staging/app-native/tournament-entry-candidate.html').read_text()
        html=html.replace('<!-- FIXTURE TOOLBAR -->','<div class="demo">架空データ・検証専用　<select id="fixture-role" aria-label="検証用役割"><option value="member">一般会員（架空花子）</option><option value="admin">管理者</option><option value="partner">パートナー（架空太郎）</option><option value="other">別の会員</option></select></div>')
        html,n=re.subn(r'async function call\(route,body\)\{[^\n]*\}',"async function call(route,body){const v=await window.fixtureDispatch(route,fixture.value,body);if(!v.ok)throw Object.assign(Error(v.code),v);return v.data}",html)
        assert n==1
        # about:blank has no persistent origin storage; supply test-only in-memory storage.
        html=html.replace('<script type="module">','<script>const fixtureStore=new Map();Object.defineProperty(window,"sessionStorage",{value:{getItem:k=>fixtureStore.get(k)??null,setItem:(k,v)=>fixtureStore.set(k,v),removeItem:k=>fixtureStore.delete(k)}});if(!crypto.subtle)Object.defineProperty(crypto,"subtle",{value:{digest:async(alg,bytes)=>{let raw="";const a=new Uint8Array(bytes);for(let i=0;i<a.length;i+=8192)raw+=String.fromCharCode(...a.subarray(i,i+8192));return Uint8Array.from(await fixtureDigest(btoa(raw))).buffer}}});if(!crypto.randomUUID)Object.defineProperty(crypto,"randomUUID",{value:()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("")});</script><script type="module">')
        # No external SDK or stylesheet fetch in this offline business regression.
        html=html.replace('<script src="https://static.line-scdn.net/liff/edge/2/sdk.js" async></script>','')
        html=re.sub(r'<link rel="stylesheet" href="[^"]+">','',html)
        html=html.replace('<script src="d1-ui-interaction.js"></script>','<script>'+(root/'d1-staging/app-native/d1-ui-interaction.js').read_text()+'</script>')
        excel=(root/'d1-staging/app-native/d1-tournament-entry-export.js').read_text()
        # Inject one controlled failure only in the offline browser, then run the real exporter.
        signature='export async function previewRegistrationExport(template,categories,rows,common,counts,blocks=null){'
        assert excel.count(signature)==1
        excel=excel.replace(signature,signature+"if(window.fixtureFailNextExcel){window.fixtureFailNextExcel=false;throw Error('fixture failure');}").encode()
        docs=(root/'d1-staging/app-native/d1-tournament-entry-documents.js').read_text().replace("import('./d1-tournament-entry-export.js')","import('data:text/javascript;base64,"+base64.b64encode(excel).decode()+"')").encode()
        html=html.replace("import('./d1-tournament-entry-documents.js')", "import('data:text/javascript;base64,"+base64.b64encode(docs).decode()+"')")
        page.set_content(html)
        def go_species(form,deadline,association=None):
            if association:form.get_by_label('協会締切',exact=True).fill(association)
            form.get_by_label('募集締切（日本時間）',exact=True).fill(deadline)
            expect(form.get_by_label('協会締切より前の募集締切を確認しました')).to_have_count(0)
            form.get_by_role('button',name='次へ').click()
            expect(form.get_by_text('STEP 2 / 4　種目設定',exact=True)).to_be_visible()
        def register(form,name,excel=False,open_recruitment=False):
            form.get_by_role('button',name='次へ').click();expect(form.get_by_text('STEP 3 / 4　申請書転記設定',exact=True)).to_be_visible()
            if excel:form.get_by_label('転記位置・入力枠・共通項目を確認しました').check()
            else:form.get_by_label('今回はExcel転記設定を行わない').check()
            form.get_by_role('button',name='次へ').click();expect(form.get_by_text('STEP 4 / 4　確認',exact=True)).to_be_visible()
            if excel:
                expect(form.get_by_text('登録内容を確認してください。',exact=True)).to_be_visible();form.get_by_text('Excel転記結果',exact=True).click();expect(form.get_by_text('各種目枠数超過',exact=False).first).to_be_visible();form.get_by_role('button',name='転記プレビュー',exact=True).first.click();expect(form.get_by_text('印刷はExcelで確認',exact=False)).to_be_visible();expect(form.locator('.wizard-preview-box table').first).to_be_visible()
            form.get_by_label('登録内容を確認しました').check();form.get_by_role('button',name='大会登録',exact=True).click();expect(page.locator('#message')).to_contain_text('保存しました')
            events=dispatch('list','admin',{})['data']['tournaments'];t=next(t for t in events if t['name']==name);assert not t['recruitmentOpen']
            if open_recruitment:
                event=page.locator('article').filter(has=page.get_by_role('heading',name=name,exact=True));event.get_by_role('button',name='募集設定').click();form=page.locator('.form');form.get_by_label('募集開始').check();form.get_by_role('button',name='保存',exact=True).click();expect(page.locator('#message')).to_contain_text('保存しました')
            return t
        expect(page.get_by_text('市民バドミントン大会（架空）')).to_be_visible()
        assert page.get_by_text('生年月日').count()==0
        assert page.get_by_role('button',name='利用者情報').count()==0
        assert page.locator('body').get_attribute('data-sky-theme')=='premium-sport'
        page.get_by_role('button',name='＋ エントリー').click()
        form=page.locator('.form');form.locator('select').nth(1).select_option('3部')
        form.locator('fieldset').nth(1).get_by_label('選手を選択').select_option('external')
        form.locator('fieldset').nth(1).get_by_label('氏名',exact=True).fill('架空外部選手')
        form.locator('fieldset').nth(1).get_by_label('所属',exact=True).fill('サンプルクラブ')
        form.locator('fieldset').nth(1).locator('select').nth(1).select_option('male')
        consent=form.locator('fieldset').nth(1).get_by_label('本人から大会申込・氏名共有の了承を得た')
        consent.check()
        if os.environ.get('ENTRY_SCREENSHOTS'):
            page.evaluate('window.scrollTo(0,0)');page.screenshot(path='/mnt/data/tournament-entry-application-preview.png',full_page=True)
        consent.uncheck()
        form.get_by_role('button',name='申請する').click();expect(page.locator('#message')).to_contain_text('了承')
        consent.check()
        form.get_by_role('button',name='申請する').click();expect(page.locator('#message')).to_contain_text('保存しました')
        expect(page.get_by_text('承認待ち',exact=True)).to_be_visible()
        page.locator('#fixture-role').select_option('other');expect(page.get_by_text('承認済み 0件 ／ 承認待ち 1件')).to_be_visible();expect(page.get_by_text('架空外部選手')).to_have_count(0)
        page.locator('#fixture-role').select_option('admin');expect(page.get_by_role('button',name='詳細・審査')).to_be_visible()
        page.get_by_role('button',name='詳細・審査').click();form=page.locator('.form');form.locator('select').nth(2).select_option('2部')
        form.get_by_role('button',name='承認',exact=True).click();expect(page.locator('#message')).to_contain_text('保存しました')
        expect(page.get_by_text('希望 3部 ／ 承認 2部 ／ 最終 2部')).to_be_visible()
        page.get_by_role('button',name='詳細・審査').click();form=page.locator('.form');form.locator('select').nth(2).select_option('3部');form.get_by_label('審査・修正理由').fill('協会審査により3部へ');form.get_by_role('button',name='修正保存').click();expect(page.locator('#message')).to_contain_text('保存しました');expect(page.get_by_text('理由：協会審査により3部へ')).to_be_visible()
        if os.environ.get('ENTRY_SCREENSHOTS'):page.screenshot(path='/mnt/data/tournament-entry-review-preview.png',full_page=True)
        assert page.get_by_role('button',name='利用者情報').count()==0
        page.get_by_role('tab',name='大会一覧').click();page.get_by_role('button',name='＋ 大会登録').click();form=page.locator('.form');form.get_by_label('大会名').fill('固有項目テスト大会');form.get_by_label('開催日',exact=True).fill('2027-02-01');form.get_by_label('会場',exact=True).fill('架空体育館');go_species(form,'2027-01-28T17:00','2027-01-31T17:00');form.get_by_label('複数種目への参加を許可').check();form.get_by_label('種目名').fill('シングルス');form.get_by_label('選手数').fill('1');form.get_by_label('ランク（、区切り）').fill('2部、3部');form.get_by_role('button',name='戻る').click();form.get_by_text('要項PDFの手動選択・原文確認',exact=True).click();form.get_by_text('原文確認・文字の貼り付け').click();form.get_by_label('抽出した文字・手入力').fill('【大会名称】固有項目テスト大会\n【日程】2027年2月1日 シングルス2部 <架空体育館>\n2027年2月3日 シングルス3部 <別会場>\n【申込期間】令和9年1月1日 09:00～1月31日 17:00必着');form.get_by_role('button',name='文字から候補を抽出').click();expect(form.get_by_label('募集締切（日本時間）',exact=True)).to_have_value('2027-01-28T17:00');form.get_by_text('大会要項リンク・詳細',exact=True).click();form.get_by_label('大会要項PDFリンク（協会HP）').fill('https://ichikawabad.cloudfree.jp/fixture.pdf');go_species(form,'2027-01-28T17:00');candidate=form.get_by_text('個別日程候補：2027年2月3日 シングルス3部 <別会場>',exact=True).locator('..');candidate.get_by_role('button',name='種目・ランクに割り当て').click();candidate.get_by_label('割当先の種目').select_option(label='シングルス');candidate.get_by_label('割当先のランク').select_option('3部');candidate.get_by_role('button',name='日程候補を追加').click();expect(form.get_by_label('対象ランク')).to_have_value('3部');expect(form.get_by_label('個別開催日')).to_have_value('2027-02-03');expect(form.get_by_label('個別会場')).to_have_value('別会場');form.get_by_role('button',name='次へ').click();expect(page.get_by_text('複数開催日の割当と確認が必要です。',exact=True)).to_be_visible();form.get_by_label('要項の複数開催日を種目・ランク別に割り当てたことを確認済み').check();expect(form.get_by_label('個人ランクへの反映')).to_have_count(0);expect(form.get_by_role('heading',name='追加項目')).to_be_visible();form.get_by_role('button',name='＋ 項目追加').click();form.get_by_label('項目名').fill('学校名');form.get_by_label('最大文字数').fill('6');form.get_by_label('必須').check();assert form.get_by_label('参加費（案内文）').count()==0;assert form.get_by_label('参加資格（要項を確認）').count()==0;register(form,'固有項目テスト大会',open_recruitment=True)
        page.locator('#fixture-role').select_option('member');event=page.locator('article').filter(has=page.get_by_role('heading',name='固有項目テスト大会'));assert event.get_by_text('参加資格：',exact=False).count()==0;expect(event.get_by_role('link',name='大会要項を開く')).to_have_attribute('href','https://ichikawabad.cloudfree.jp/fixture.pdf');event.get_by_role('button',name='＋ エントリー').click();form=page.locator('.form');form.get_by_label('希望・出場ランク').select_option('3部');expect(form.get_by_text('別会場',exact=False)).to_be_visible();expect(form.get_by_text('複数種目に参加する場合は大会要項・開催時間を確認してください。')).to_be_visible();assert form.get_by_text('参加費：',exact=False).count()==0;form.get_by_role('button',name='申請する').click();expect(page.locator('#message')).to_contain_text('必須項目');form.get_by_label('学校名（必須）').fill('架空学校');form.get_by_role('button',name='申請する').click();expect(page.locator('#message')).to_contain_text('保存しました');assert event.get_by_text('参加費：',exact=False).count()==0;assert event.get_by_text('参加費：未確定').count()==0;assert event.get_by_text('参加費：800円',exact=True).count()==0
        if os.environ.get('ENTRY_SCREENSHOTS'):page.screenshot(path='/mnt/data/tournament-entry-fields-preview.png',full_page=True)
        page.get_by_role('tab',name='大会履歴',exact=True).click();expect(page.get_by_text('対象の大会履歴はありません。')).to_be_visible();expect(page.get_by_role('button',name='利用者・大会履歴検索')).to_have_count(0)
        page.locator('#fixture-role').select_option('admin');page.get_by_role('tab',name='大会履歴',exact=True).click();page.get_by_role('button',name='利用者・大会履歴検索').click();assert page.locator('#app input[type=date],#app input[type=number]').count()==0;assert page.locator('#app label').all_text_contents() and len(page.locator('#app label').all())==6;page.get_by_label('氏名・カナ',exact=True).fill('カクウハナコ');page.get_by_role('button',name='検索',exact=True).click();expect(page.get_by_text('架空花子（0大会）')).to_be_visible();page.get_by_text('架空花子（0大会）').click();expect(page.get_by_text('対象の大会履歴はありません。')).to_be_visible()
        page.get_by_role('tab',name='大会一覧').click();page.get_by_role('button',name='＋ 大会登録').click();form=page.locator('.form');form.get_by_label('大会名').fill('原本同時登録テスト');form.get_by_label('開催日',exact=True).fill('2027-03-01');form.get_by_label('会場',exact=True).fill('架空体育館');form.get_by_text('要項PDFの手動選択・原文確認',exact=True).click()
        pdf=b'%PDF-1.7\n'+b'A'*(1048576-16)+b'\n%%EOF\n';assert len(pdf)==1048576;form.get_by_label('要項PDFを選択（自動解析）').set_input_files({'name':'over.pdf','mimeType':'application/pdf','buffer':pdf+b' '});expect(form.get_by_text('要項PDF：1MB超過（保存不可）')).to_be_visible();expect(form.get_by_label('要項PDFを登録と同時に保存')).to_have_count(0);form.get_by_label('要項PDFを選択（自動解析）').set_input_files({'name':'fixture.pdf','mimeType':'application/pdf','buffer':pdf});expect(form.get_by_text('✓ 要項PDF：登録時に自動保存',exact=True)).to_be_visible();expect(form.get_by_label('要項PDFを登録と同時に保存')).to_have_count(0)
        x=io.BytesIO();ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
        with zipfile.ZipFile(x,'w',compression=zipfile.ZIP_DEFLATED) as z:
            z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>');z.writestr('xl/workbook.xml',f'<workbook xmlns="{ns}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="男子シングルス" sheetId="1" r:id="rId1"/></sheets></workbook>');z.writestr('xl/_rels/workbook.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');z.writestr('xl/worksheets/sheet1.xml',f'<worksheet xmlns="{ns}"><dimension ref="A1:B6"/><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>男子シングルス</t></is></c><c r="B1" s="1"/></row><row r="2"><c r="B2" t="inlineStr"><is><t>氏名</t></is></c></row><row r="3"><c r="A3" s="1"/><c r="B3" s="1"/></row><row r="4"><c r="A4" s="1"/><c r="B4" s="1"/></row><row r="5"><c r="A5" s="1"/><c r="B5" s="2"/></row><row r="6"><c r="A6" t="inlineStr"><is><t>架空の固定情報</t></is></c></row></sheetData><mergeCells count="1"><mergeCell ref="A1:B1"/></mergeCells></worksheet>')
        excel=x.getvalue();form.get_by_text('Excel申込書の手動選択',exact=True).click();form.locator('input[accept=".xlsx,.xls"]').set_input_files({'name':'fixture.xlsx','mimeType':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','buffer':excel});expect(form.get_by_text('✓ Excel申込書：登録時に自動保存',exact=True)).to_be_visible();expect(form.get_by_label('Excel申込書を登録と同時に保存')).to_have_count(0);go_species(form,'2027-02-20T17:00','2027-02-25T17:00');form.get_by_label('種目区分').select_option('MS');register(form,'原本同時登録テスト',excel=True)
        events=dispatch('list','admin',{})['data']['tournaments'];tid=next(t['tournamentId'] for t in events if t['name']=='原本同時登録テスト');saved=dispatch('document-read','admin',{'mode':'guidance-original','tournamentId':tid,'version':1});assert saved['ok'] and base64.b64decode(saved['data']['fileBase64'])==pdf
        saved=dispatch('document-read','admin',{'mode':'original','tournamentId':tid,'version':1});assert saved['ok'] and base64.b64decode(saved['data']['fileBase64'])==excel
        print('PASS browser: selected PDF/XLSX archived together with new tournament and verified exact bytes')
        # New custom mixed-team settings and normal trio preset through the same browser/API.
        page.get_by_role('button',name='＋ 大会登録').click();form=page.locator('.form');form.get_by_label('大会名').fill('架空混成団体戦');form.get_by_label('開催日',exact=True).fill('2027-04-01');form.get_by_label('会場',exact=True).fill('架空体育館');go_species(form,'2027-03-20T17:00','2027-03-25T17:00');form.get_by_label('種目名').fill('混成団体戦');form.get_by_label('選手数').fill('4');form.get_by_label('男子人数',exact=True).fill('2');form.get_by_label('女子人数',exact=True).fill('2');expect(form.get_by_label('性別条件')).to_be_disabled();form.get_by_label('個人戦シングルスランク候補（、区切り）').fill('2部、3部、未設定');register(form,'架空混成団体戦',open_recruitment=True)
        page.locator('#fixture-role').select_option('member');event=page.locator('article').filter(has=page.get_by_role('heading',name='架空混成団体戦',exact=True));event.get_by_role('button',name='＋ エントリー').click();form=page.locator('.form');expect(form.get_by_text('男女構成：男子2人・女子2人',exact=False)).to_be_visible();players=form.get_by_label('選手を選択');expect(players).to_have_count(4);players.nth(1).select_option('partner');players.nth(2).select_option('other');players.nth(3).select_option('external');form.get_by_label('氏名',exact=True).last.fill('架空団体外部');form.get_by_label('所属',exact=True).last.fill('架空クラブ');form.get_by_label('性別').last.select_option('male');form.get_by_label('本人から大会申込・氏名共有の了承を得た').last.check();ranks=form.get_by_label('個人戦シングルスランク（必須）');expect(ranks).to_have_count(4)
        for i in range(4):ranks.nth(i).select_option('2部')
        form.get_by_role('button',name='申請する').click();expect(page.locator('#message')).to_contain_text('性別条件');form.get_by_label('性別').last.select_option('female');form.get_by_role('button',name='申請する').click();expect(page.locator('#message')).to_contain_text('保存しました')
        page.locator('#fixture-role').select_option('admin');page.get_by_role('button',name='＋ 大会登録').click();form=page.locator('.form');form.get_by_label('大会名').fill('架空トリダブ大会');form.get_by_label('開催日',exact=True).fill('2027-04-02');form.get_by_label('会場',exact=True).fill('架空体育館');go_species(form,'2027-03-20T17:00','2027-03-25T17:00');form.get_by_label('種目区分').select_option('TD-AF');expect(form.get_by_label('選手数')).not_to_be_visible();register(form,'架空トリダブ大会',open_recruitment=True)
        page.locator('#fixture-role').select_option('member');event=page.locator('article').filter(has=page.get_by_role('heading',name='架空トリダブ大会',exact=True));event.get_by_role('button',name='＋ エントリー').click();form=page.locator('.form');form.get_by_label('選手を選択').nth(1).select_option('partner');form.get_by_label('選手を選択').nth(2).select_option('other');roles=form.get_by_label('出場順（TKA）（必須）');expect(roles).to_have_count(3);roles.nth(0).select_option('T');roles.nth(1).select_option('T');roles.nth(2).select_option('A');form.get_by_role('button',name='申請する').click();expect(page.locator('#message')).to_contain_text('T・K・A');roles.nth(1).select_option('K');form.get_by_role('button',name='申請する').click();expect(page.locator('#message')).to_contain_text('保存しました')
        print('PASS browser: custom team registration, gender refusal, declared ranks and TKA duplicate refusal, successful member requests')
        # Actual original is optional, never bundled into CI or sent to an external service.
        # This exercises the complete wizard rather than only the Excel module.
        if os.environ.get('ENTRY_REAL_ORIGINAL'):
            page.locator('#fixture-role').select_option('admin');page.get_by_role('tab',name='大会一覧').click();page.get_by_role('button',name='＋ 大会登録').click();form=page.locator('.form');
            expect(form.locator('.entry-progress [aria-current=step]')).to_have_text('1大会概要');form.get_by_label('大会名').fill('架空1月9日大会');form.get_by_label('開催日',exact=True).fill('2027-01-09');form.get_by_label('会場',exact=True).fill('架空体育館');form.get_by_text('Excel申込書の手動選択',exact=True).click();form.locator('input[accept=".xlsx,.xls"]').set_input_files(os.environ['ENTRY_REAL_ORIGINAL']);expect(form.get_by_text('✓ Excel申込書：登録時に自動保存',exact=True)).to_be_visible();expect(form.get_by_label('Excel申込書を登録と同時に保存')).to_have_count(0);go_species(form,'2027-01-02T17:00','2027-01-05T17:00');
            expect(form.locator('.entry-progress [aria-current=step]')).to_have_text('2種目設定');assert set(form.get_by_label('種目名').evaluate_all('(xs)=>xs.map(x=>x.value)'))=={'女子ダブルス','男子トリダブ','男子シングルス'};assert form.get_by_label('外部選手の協会登録確認年度（必要な場合のみ）').count()==0;
            assert form.get_by_label('項目名').evaluate_all('(xs)=>xs.map(x=>x.value)').count('備考')>=1;assert all('備 考' not in v for v in form.get_by_label('項目名').evaluate_all('(xs)=>xs.map(x=>x.value)'));
            expect(form.locator('[data-field-review]')).to_have_count(0);expect(form.get_by_text('自動追加',exact=True).first).to_be_visible()
            # Rank choices in the original are empty; actual PDF is normally the source.
            for i in range(form.get_by_label('種目名').count()):
                name=form.get_by_label('種目名').nth(i).input_value()
                if name!='男子トリダブ':form.get_by_label('ランク（、区切り）').nth(i).fill('1部、2部、3部、4部、5部')
            if os.environ.get('ENTRY_SCREENSHOTS'):form.screenshot(path='/mnt/data/cp84-step2.png')
            form.get_by_role('button',name='次へ').click();expect(form.get_by_text('STEP 3 / 4　申請書転記設定',exact=True)).to_be_visible();assert form.locator('.wizard-sheet table').count()>=3
            first=form.locator('.wizard-card .wizard-sheet table').first;assert first.locator('tr').nth(1).locator('th').first.inner_text()=='22';target=first.locator('button').first;cell=target.get_attribute('aria-label');target.click();expect(first.locator('[data-active=true]')).to_be_in_viewport();first.locator('button[aria-label='+json.dumps(cell,ensure_ascii=False)+']').click();expect(form.get_by_label('転記位置・入力枠・共通項目を確認しました')).not_to_be_checked();first.locator('..').locator('..').locator('..').get_by_text('転記項目の詳細・セル番号',exact=True).click();detail=first.locator('..').locator('..').locator('..').locator('details');detail.get_by_role('button',name=cell.split(' ')[-1],exact=True).first.click();expect(first.locator('[data-active=true]')).to_be_in_viewport();first.locator('button[aria-label='+json.dumps(cell,ensure_ascii=False)+']').click();form.get_by_label('転記位置・入力枠・共通項目を確認しました').scroll_into_view_if_needed();page.screenshot(path='/mnt/data/cp84-mapping-before-confirm.png');form.get_by_label('転記位置・入力枠・共通項目を確認しました').check();expect(form.get_by_label('転記位置・入力枠・共通項目を確認しました')).to_be_checked();
            if os.environ.get('ENTRY_SCREENSHOTS'):page.screenshot(path='/mnt/data/cp84-step3.png',full_page=False)
            page.evaluate('window.fixtureFailNextExcel=true');form.get_by_role('button',name='次へ').click();expect(form.get_by_text('STEP 4 / 4　確認',exact=True)).to_be_visible();register_button=form.get_by_role('button',name='大会登録',exact=True);expect(register_button).to_be_disabled();form.get_by_label('登録内容を確認しました').check();expect(form.get_by_text('Excel検証に失敗しました。転記設定を修正するか再検証してください。',exact=True)).to_be_visible();expect(register_button).to_be_disabled();form.get_by_role('button',name='Excel再検証').click();expect(register_button).to_be_enabled();expect(form.get_by_role('button',name='Excel再検証')).to_be_hidden();expect(form.get_by_text('各種目枠数超過',exact=False).first).to_be_visible();form.get_by_role('button',name='転記プレビュー',exact=True).first.click();expect(form.locator('.wizard-preview-box table').first).to_be_visible();assert '架空選手' in form.locator('.wizard-preview-box').first.inner_text();
            if os.environ.get('ENTRY_SCREENSHOTS'):page.screenshot(path='/mnt/data/cp84-step4.png',full_page=False)
            form.get_by_role('button',name='✕ 閉じる').click();expect(page.locator('#d1SharedConfirm')).to_be_visible();page.locator('#d1SharedConfirm').get_by_role('button',name='キャンセル').click();expect(form).to_be_visible();form.get_by_role('button',name='✕ 閉じる').click();page.locator('#d1SharedConfirm').get_by_role('button',name='閉じる',exact=True).click();expect(form).to_have_count(0);print('PASS actual original wizard: graphical progress, automatic species/normalized notes, direct cell taps, actual output preview and cancellation')
        # Misregistration deletion from the actual UI; archived original stays available to administrator.
        page.locator('#fixture-role').select_option('admin');page.get_by_role('tab',name='大会一覧').click();event=page.locator('article').filter(has=page.get_by_role('heading',name='原本同時登録テスト',exact=True));delete=event.get_by_role('button',name='大会削除');expect(delete).to_be_enabled();delete.click();expect(page.locator('#d1SharedConfirm')).to_be_visible();page.locator('#d1SharedConfirm').get_by_role('button',name='キャンセル').click();expect(event).to_be_visible();delete.click();page.locator('#d1SharedConfirm').get_by_role('button',name='削除',exact=True).click();expect(event).to_have_count(0);assert dispatch('document-read','admin',{'mode':'original','tournamentId':tid,'version':1})['ok'];print('PASS deletion UI: cancel/confirm and preserved original')
        assert not errors, errors
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        browser.close()
    print('PASS: mobile candidate UI via real candidate SQL/API: external consent, member submission, pending privacy, admin approval, association correction, category settings, required field validation and fee')
finally:
    server.terminate();server.wait(timeout=5)
