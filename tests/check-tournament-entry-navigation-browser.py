"""Offline DOM fixture, real candidate screen and nonce script/style CSP.
No LINE/Worker calls or real clipboard contents; fixture supplies API responses and the URL query (browser network is prohibited)."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import json, subprocess
root=Path(__file__).resolve().parents[1]
nonce='abcdefghijklmnopqrstuvwxyz123456'
# Use the actual production nonce/body adapter, not a second copy of its markup contract.
html=subprocess.check_output(['node','--input-type=module','-e',"import fs from 'node:fs';import {entryPageHtml} from './d1-staging/app-native/tournament-entry-navigation.mjs';process.stdout.write(entryPageHtml(fs.readFileSync('d1-staging/app-native/tournament-entry-candidate.html','utf8'),process.argv[1],'1234567890-Abcd1234'))",nonce],cwd=root,text=True)
origin='https://tournament-entry.invalid'; path='/d1-app/liff/tournament-entry.html'
category={'id':'single','name':'シングルス','playerCount':1,'genderRule':'any','ranks':[],'fields':[],'fee':{'mode':'notice','text':'1人800円','externalRegistrationYear':None},'rankKind':'singles'}
def event(i,name):
    return {'tournamentId':i,'name':name,'eventDate':'2027-01-10','venue':'架空会場','accepting':True,'recruitmentOpen':True,'recruitmentDeadline':None,'associationDeadline':None,'eligibilityNotice':'市内在住・在勤（架空）','guidanceUrl':'https://ichikawabad.cloudfree.jp/fixture.pdf','version':1,'categories':[category],'pendingCount':0,'approved':[],'applications':[]}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for target,admin in [('?tournamentId=alpha',False),('?tournamentId=unknown',False),('?returnTo=smash&tournamentId=alpha',False),('?returnTo=smash&tournamentId=alpha',True),('?tournamentId=alpha',True)]:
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
        fixture=html.replace('<style nonce=', f"""<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-{nonce}'; style-src 'self' 'nonce-{nonce}'; connect-src 'self'"> <style nonce=""",1)
        assert fixture.count('new URLSearchParams(location.search)')==1
        fixture=fixture.replace('new URLSearchParams(location.search)','new URLSearchParams('+json.dumps(target)+')').replace('<script type="module" nonce=',shim+'<script type="module" nonce=',1)
        # The container forbids navigation even to an intercepted origin. Embed the
        # actual shared stylesheet source under the same nonce for DOM/CSS tests.
        # Live relative stylesheet serving is separately checked by deployment.
        for name,file in [('style.css',root/'style.css'),('stage-ui.css',root/'stage-ui.css'),('d1-sky-premium.css',root/'d1-staging/app-native/d1-sky-premium.css')]:
            anchor='<link rel="stylesheet" href="'+name+'">'
            assert fixture.count(anchor)==1
            fixture=fixture.replace(anchor,'<style nonce="'+nonce+'">'+file.read_text()+'</style>')
        fixture=fixture.replace('<script src="https://static.line-scdn.net/liff/edge/2/sdk.js" async></script>','')
        # Intercept only the fixed navigation side effect; the real handler and
        # query-dependent branch run in the browser. This fixture cannot navigate.
        target_call="location.replace('/d1-app/liff/my-smash.html')"
        assert fixture.count(target_call)==1
        fixture=fixture.replace(target_call,"window.closedBy.push('smash')")
        page.set_content(fixture)
        assert page.locator('body').get_attribute('data-sky-theme')=='premium-sport'
        assert page.evaluate("getComputedStyle(document.body).getPropertyValue('--sky-blue').trim()")=='#1565a8'
        assert page.locator('.app-header h1').evaluate("(e)=>[getComputedStyle(e).fontSize,getComputedStyle(e).lineHeight]")==['20px','26px']
        assert page.evaluate("getComputedStyle(document.querySelector('.app-header')).backgroundColor")=='rgb(240, 250, 255)'
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert page.locator('.header-btns').evaluate('n=>[...n.children].map(x=>x.id)')==['entryRegister','entryRefresh','entryClose']
        expect(page.get_by_role('tab',name='大会一覧')).to_have_attribute('aria-selected','true')
        assert page.get_by_role('button',name='利用者情報').count()==0

        assert page.locator('#entryClose').get_attribute('href') is None
        expect(page.locator('#entryClose')).to_be_enabled()
        if target=='?tournamentId=unknown':
            expect(page.get_by_text('対象大会は現在閲覧できません。')).to_be_visible()
            expect(page.get_by_text('別大会',exact=True)).to_have_count(0)
        else:
            expect(page.get_by_text('対象大会',exact=True)).to_be_visible()
            expect(page.get_by_text('別大会',exact=True)).to_have_count(0)
            if admin:
                assert page.locator('#app article .entry-actions').first.evaluate("n=>getComputedStyle(n).justifyContent")=='flex-end'
                page.get_by_role('button',name='募集案内をコピー').click()
                expect(page.get_by_role('status')).to_contain_text('募集案内をコピーしました')
                assert page.evaluate('window.copied').endswith('https://liff.line.me/1234567890-Abcd1234?entry=tournamentEntry&tournamentId=alpha')
                assert '参加費：1人800円' in page.evaluate('window.copied')
                assert '参加資格：市内在住・在勤（架空）' in page.evaluate('window.copied')
                assert '大会要項：https://ichikawabad.cloudfree.jp/fixture.pdf' in page.evaluate('window.copied')
                assert '対象大会' in page.evaluate('window.copied')
                page.get_by_role('button',name='募集設定',exact=True).click()
                assert page.evaluate('document.querySelector(".form .entry-heading").getBoundingClientRect().top>=document.querySelector(".app-header").getBoundingClientRect().bottom')
                page.evaluate('''()=>{const f=document.querySelector('.form');const d=document.createElement('details');d.open=true;const s=document.createElement('summary');s.textContent='長い要項';d.append(s);for(let i=0;i<100;i++){const p=document.createElement('p');p.textContent='注意事項を必ず確認してください。'.repeat(5);d.append(p)}f.prepend(d)}''')
                bottom=page.locator('.form').get_by_role('button',name='保存',exact=True);bottom.scroll_into_view_if_needed();assert page.evaluate('window.scrollY>0');expect(bottom).to_be_in_viewport();page.evaluate('window.scrollTo(0,0)');expect(page.locator('#entryClose')).to_be_in_viewport()
                page.locator('.form').get_by_role('button',name='✕ 閉じる',exact=True).click()
            page.get_by_role('tab',name='大会一覧').click();expect(page.get_by_text('別大会',exact=True)).to_be_visible()
        previous_url=page.url
        page.evaluate('''(mode)=>{window.closedBy=[];window.close=()=>window.closedBy.push('browser');window.liff={isInClient:()=>mode!=='external',closeWindow:()=>{if(mode==='failure')throw Error('SDK failure');window.closedBy.push('liff')}}}''', 'failure' if target=='?tournamentId=unknown' else 'liff' if admin or 'returnTo=smash' in target else 'external')
        page.locator('#entryClose').click()
        if 'returnTo=smash' in target:
            expect(page.locator('.entry-shell')).to_be_visible()
            expect(page.locator('#entryClosed')).to_be_hidden()
            assert page.evaluate('window.closedBy')==['smash']
        else:
            expect(page.locator('.entry-shell')).to_be_hidden()
            expect(page.locator('#entryClosed')).to_be_visible()
            assert page.evaluate('window.closedBy')==(['liff'] if admin and target!='?tournamentId=unknown' else ['browser'])
        assert page.url==previous_url
        assert not errors,errors
        assert all(u.startswith('/d1-app/v1/') for u in calls)
        page.close()
    browser.close()
print('PASS candidate DOM with nonce CSP and injected query: targeted tournament, inaccessible target, admin profile entry, recruitment link copy, return to full list, fixed My Smash return, LINE close and browser fallback without navigation')
