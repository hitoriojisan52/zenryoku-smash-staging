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
        html,n=re.subn(r'async function call\(route,body\)\{.*?return v.data\}',"async function call(route,body){const v=await window.fixtureDispatch(route,fixture.value,body);if(!v.ok)throw Object.assign(Error(v.code),v);return v.data}",html)
        assert n==1
        # about:blank has no persistent origin storage; supply test-only in-memory storage.
        html=html.replace('<script type="module">','<script>const fixtureStore=new Map();Object.defineProperty(window,"sessionStorage",{value:{getItem:k=>fixtureStore.get(k)??null,setItem:(k,v)=>fixtureStore.set(k,v),removeItem:k=>fixtureStore.delete(k)}});if(!crypto.randomUUID)Object.defineProperty(crypto,"randomUUID",{value:()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("")});</script><script type="module">')
        page.set_content(html)
        expect(page.get_by_text('市民バドミントン大会（架空）')).to_be_visible()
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
        page.get_by_role('button',name='利用者情報').click();expect(page.get_by_role('heading',name='利用者情報')).to_be_visible();page.get_by_placeholder('氏名・カナで検索').fill('カクウハナコ');d=page.locator('details[data-member=member]');d.locator('summary').click();d.get_by_label('協会登録状況').select_option('registered');d.get_by_role('button',name='大会用情報を保存').click();expect(page.get_by_role('status')).to_contain_text('保存しました');expect(page.get_by_placeholder('氏名・カナで検索')).to_have_value('カクウハナコ');expect(page.locator('details[data-member=member]')).to_have_attribute('open','');expect(page.locator('details[data-member=member]').get_by_label('協会登録状況')).to_have_value('registered')
        if os.environ.get('ENTRY_SCREENSHOTS'):page.screenshot(path='/mnt/data/tournament-entry-profile-preview.png',full_page=True)
        assert not errors, errors
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        browser.close()
    print('PASS: mobile candidate UI via real candidate SQL/API: external consent, member submission, pending privacy, admin approval, association correction, profile filter and expansion retained')
finally:
    server.terminate();server.wait(timeout=5)
