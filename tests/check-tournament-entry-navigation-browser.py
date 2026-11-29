"""Offline DOM fixture, real candidate screen and nonce script/style CSP.
No LINE/Worker calls or real clipboard contents; fixture supplies API responses and the URL query (browser network is prohibited)."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import json
root=Path(__file__).resolve().parents[1]
html=(root/'d1-staging/app-native/tournament-entry-candidate.html').read_text()
nonce='abcdefghijklmnopqrstuvwxyz123456'
html=html.replace('<style>','<style nonce="'+nonce+'">').replace('<script type="module">','<script type="module" nonce="'+nonce+'">').replace('<body>','<body data-liff-id="1234567890-Abcd1234">')
origin='https://tournament-entry.invalid'; path='/d1-app/liff/tournament-entry.html'
category={'id':'single','name':'シングルス','playerCount':1,'genderRule':'any','ranks':[],'fields':[],'fee':None,'rankKind':'singles'}
def event(i,name):
    return {'tournamentId':i,'name':name,'eventDate':'2027-01-10','venue':'架空会場','accepting':True,'recruitmentOpen':True,'recruitmentDeadline':None,'associationDeadline':None,'version':1,'categories':[category],'pendingCount':0,'approved':[],'applications':[]}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for target,admin in [('?tournamentId=alpha',False),('?tournamentId=unknown',False),('?view=profiles',True),('?tournamentId=alpha',True)]:
        page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
        calls=[]; errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
        def respond(u):
            calls.append(u)
            if u.endswith('/auth/session'):data={'authenticated':True,'active':True,'admin':admin,'memberId':'fixture','csrfToken':'fixture-csrf','tournamentEntryAvailable':True}
            elif u.endswith('/list'):data={'isAdmin':admin,'actorMemberId':'fixture','availableMembers':[{'memberId':'fixture','name':'架空選手'}],'tournaments':[event('alpha','対象大会'),event('beta','別大会')]}
            elif u.endswith('/profiles'):data={'members':[]}
            else:raise AssertionError(u)
            return {'ok':True,'data':data}
        page.expose_function('respond',respond)
        shim='<script nonce="'+nonce+'">Object.defineProperty(navigator,"clipboard",{value:{writeText:async s=>{window.copied=s}}});const store=new Map();Object.defineProperty(window,"sessionStorage",{value:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}});window.fetch=async url=>({ok:true,status:200,redirected:false,json:()=>window.respond(url)});</script>'
        fixture=html.replace('<style nonce=', f"""<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-{nonce}'; style-src 'nonce-{nonce}'; connect-src 'self'"> <style nonce=""",1)
        assert fixture.count('new URLSearchParams(location.search)')==1
        fixture=fixture.replace('new URLSearchParams(location.search)','new URLSearchParams('+json.dumps(target)+')').replace('<script type="module" nonce=',shim+'<script type="module" nonce=',1)
        page.set_content(fixture)
        if target=='?view=profiles':
            expect(page.get_by_role('heading',name='利用者情報')).to_be_visible()
            expect(page.get_by_role('link',name='✕ 閉じる')).to_have_attribute('href','/d1-app/liff/live.html#manage')
            assert any(u.endswith('/profiles') for u in calls)
        elif target=='?tournamentId=unknown':
            expect(page.get_by_text('対象大会は現在閲覧できません。')).to_be_visible()
            expect(page.get_by_text('別大会',exact=True)).to_have_count(0)
        else:
            expect(page.get_by_text('対象大会',exact=True)).to_be_visible()
            expect(page.get_by_text('別大会',exact=True)).to_have_count(0)
            if admin:
                page.get_by_role('button',name='募集リンクをコピー').click()
                expect(page.get_by_role('status')).to_contain_text('募集リンクをコピーしました')
                assert page.evaluate('window.copied')=='https://liff.line.me/1234567890-Abcd1234?entry=tournamentEntry&tournamentId=alpha'
            page.get_by_role('button',name='大会一覧').click();expect(page.get_by_text('別大会',exact=True)).to_be_visible()
        assert not errors,errors
        assert all(u.startswith('/d1-app/v1/') for u in calls)
        page.close()
    browser.close()
print('PASS candidate DOM with nonce CSP and injected query: targeted tournament, inaccessible target, admin profile entry, recruitment link copy, return to full list')
