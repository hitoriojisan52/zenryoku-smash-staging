"""Chromium mobile viewport + actual candidate API via synthetic SQLite fixture."""
import os, subprocess, json, re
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
        html=(root/'d1-staging/app-native/tournament-entry-candidate.html').read_text()
        html=html.replace('<!-- FIXTURE TOOLBAR -->','<div class="demo">架空データ・検証専用　<select id="fixture-role" aria-label="検証用役割"><option value="member">一般会員（架空花子）</option><option value="admin">管理者</option><option value="partner">パートナー（架空太郎）</option><option value="other">別の会員</option></select></div>')
        html,n=re.subn(r'async function call\(route,body\)\{[^\n]*\}',"async function call(route,body){const v=await window.fixtureDispatch(route,fixture.value,body);if(!v.ok)throw Object.assign(Error(v.code),v);return v.data}",html)
        assert n==1
        # about:blank has no persistent origin storage; supply test-only in-memory storage.
        html=html.replace('<script type="module">','<script>const fixtureStore=new Map();Object.defineProperty(window,"sessionStorage",{value:{getItem:k=>fixtureStore.get(k)??null,setItem:(k,v)=>fixtureStore.set(k,v),removeItem:k=>fixtureStore.delete(k)}});if(!crypto.randomUUID)Object.defineProperty(crypto,"randomUUID",{value:()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("")});</script><script type="module">')
        page.set_content(html)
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
        form.get_by_role('button',name='申請する').click();expect(page.get_by_role('status')).to_contain_text('了承')
        consent.check()
        form.get_by_role('button',name='申請する').click();expect(page.get_by_role('status')).to_contain_text('保存しました')
        expect(page.get_by_text('承認待ち',exact=True)).to_be_visible()
        page.locator('#fixture-role').select_option('other');expect(page.get_by_text('承認済み 0件 ／ 承認待ち 1件')).to_be_visible();expect(page.get_by_text('架空外部選手')).to_have_count(0)
        page.locator('#fixture-role').select_option('admin');expect(page.get_by_role('button',name='詳細・審査')).to_be_visible()
        page.get_by_role('button',name='詳細・審査').click();form=page.locator('.form');form.locator('select').nth(2).select_option('2部')
        form.get_by_role('button',name='承認',exact=True).click();expect(page.get_by_role('status')).to_contain_text('保存しました')
        expect(page.get_by_text('希望 3部 ／ 承認 2部 ／ 最終 2部')).to_be_visible()
        page.get_by_role('button',name='詳細・審査').click();form=page.locator('.form');form.locator('select').nth(2).select_option('3部');form.get_by_label('審査・修正理由').fill('協会審査により3部へ');form.get_by_role('button',name='修正保存').click();expect(page.get_by_role('status')).to_contain_text('保存しました');expect(page.get_by_text('理由：協会審査により3部へ')).to_be_visible()
        if os.environ.get('ENTRY_SCREENSHOTS'):page.screenshot(path='/mnt/data/tournament-entry-review-preview.png',full_page=True)
        page.get_by_role('button',name='利用者情報').click();expect(page.get_by_role('heading',name='利用者情報')).to_be_visible();page.get_by_placeholder('氏名・カナで検索').fill('カクウハナコ');d=page.locator('details[data-member=member]');d.locator(':scope > summary').click();d.get_by_label('協会登録状況').select_option('registered');d.get_by_role('button',name='大会用情報を保存').click();expect(page.get_by_role('status')).to_contain_text('保存しました');expect(page.get_by_placeholder('氏名・カナで検索')).to_have_value('カクウハナコ');expect(page.locator('details[data-member=member]')).to_have_attribute('open','');expect(page.locator('details[data-member=member]').get_by_label('協会登録状況')).to_have_value('registered')
        if os.environ.get('ENTRY_SCREENSHOTS'):page.screenshot(path='/mnt/data/tournament-entry-profile-preview.png',full_page=True)
        d=page.locator('details[data-member=member]');d.get_by_text('個人ランク（S・D）',exact=True).click();rank=d.locator('fieldset').first
        rank.get_by_label('個人ランク（空欄で未設定）').fill('2部');rank.get_by_label('変更理由（必須）').fill('初期設定');rank.get_by_role('button',name='シングルスランク保存').click();expect(page.get_by_role('status')).to_contain_text('保存しました');expect(page.get_by_text('現在：2部',exact=True)).to_be_visible()
        # Global and per-admin controls use the same guarded receipt flow.
        g=page.locator('article').filter(has_text='大会申請通知（共通）');expect(g).to_contain_text('ON');g.get_by_role('button',name='大会申請通知（共通） ON').click();expect(g).to_contain_text('OFF');expect(page.get_by_placeholder('氏名・カナで検索')).to_have_value('カクウハナコ');expect(page.locator('details[data-member=member]')).to_have_attribute('open','');
        page.get_by_placeholder('氏名・カナで検索').fill('ケンショウカンリシャ');a=page.locator('details[data-member=admin]');a.locator(':scope > summary').click();expect(a.get_by_role('button',name='大会申請通知（個別） OFF')).to_be_visible();a.get_by_role('button',name='大会申請通知（個別） OFF').click();expect(a.get_by_role('button',name='大会申請通知（個別） ON')).to_be_visible();
        page.get_by_role('button',name='大会一覧').click();page.get_by_role('button',name='＋ 大会登録').click();form=page.locator('.form');form.get_by_label('大会名').fill('固有項目テスト大会');form.get_by_label('開催日').fill('2027-02-01');form.get_by_label('会場').fill('架空体育館');form.get_by_label('募集開始').check();form.get_by_label('種目名').fill('シングルス');form.get_by_label('選手数').fill('1');form.get_by_label('ランク（、区切り）').fill('2部、3部');form.get_by_text('個人ランク・大会固有項目・参加費',exact=True).click();form.get_by_label('個人ランクへの反映').select_option('singles');form.get_by_role('button',name='＋ 入力項目追加').click();form.get_by_label('項目名').fill('学校名');form.get_by_label('最大文字数').fill('6');form.get_by_label('必須').check();form.get_by_label('参加費設定').select_option('fixed');form.get_by_label('参加費（円）').fill('800');form.get_by_role('button',name='保存',exact=True).click();expect(page.get_by_role('status')).to_contain_text('保存しました');expect(page.get_by_text('固有項目テスト大会',exact=True)).to_be_visible()
        page.locator('#fixture-role').select_option('member');event=page.locator('article').filter(has=page.get_by_role('heading',name='固有項目テスト大会'));event.get_by_role('button',name='＋ エントリー').click();form=page.locator('.form');form.get_by_label('希望・出場ランク').select_option('3部');expect(form.get_by_text('参加費：800円')).to_be_visible();form.get_by_role('button',name='申請する').click();expect(page.get_by_role('status')).to_contain_text('必須項目');form.get_by_label('学校名（必須）').fill('架空学校');form.get_by_role('button',name='申請する').click();expect(page.get_by_role('status')).to_contain_text('保存しました');expect(event.get_by_text('参加費：800円')).to_be_visible()
        if os.environ.get('ENTRY_SCREENSHOTS'):page.screenshot(path='/mnt/data/tournament-entry-fields-preview.png',full_page=True)
        page.get_by_role('button',name='大会履歴',exact=True).click();expect(page.get_by_text('対象の大会履歴はありません。')).to_be_visible();expect(page.get_by_role('button',name='利用者・大会履歴検索')).to_have_count(0)
        page.locator('#fixture-role').select_option('admin');page.get_by_role('button',name='大会履歴',exact=True).click();page.get_by_role('button',name='利用者・大会履歴検索').click();page.get_by_label('氏名・カナ',exact=True).fill('カクウハナコ');page.get_by_role('button',name='検索',exact=True).click();expect(page.get_by_text('架空花子（0大会）')).to_be_visible();page.get_by_text('架空花子（0大会）').click();expect(page.get_by_text('対象の大会履歴はありません。')).to_be_visible()
        assert not errors, errors
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        browser.close()
    print('PASS: mobile candidate UI via real candidate SQL/API: external consent, member submission, pending privacy, admin approval, association correction, profile filter and expansion retained, manual rank, category settings, required field validation and fee')
finally:
    server.terminate();server.wait(timeout=5)
