"""Same-origin candidate transport, mocked session and response; no LINE or live Worker."""
from pathlib import Path
import re
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parents[1]
html=(root/'d1-staging/app-native/tournament-entry-candidate.html').read_text()
# No external SDK or stylesheet fetch; this tests the real same-origin transport.
html=re.sub(r'<script src="https://static\.line-scdn\.net/[^"]+" async></script>', '', html)
html=re.sub(r'<link rel="stylesheet" href="[^"]+">', '', html)
# The fixture only supplies responses; production transport and UI are unmodified.
shim='''<script>
const storage=new Map();Object.defineProperty(window,'sessionStorage',{value:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}});
if(!crypto.randomUUID)Object.defineProperty(crypto,'randomUUID',{value:()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')});
window.requests=[];window.fetch=async(url,opts)=>{window.requests.push({url,method:opts.method,headers:opts.headers,body:opts.body,credentials:opts.credentials,redirect:opts.redirect,cache:opts.cache});const r=await window.respond(url,opts.body??null);return {ok:r.status===200,status:r.status,redirected:false,json:async()=>r.value}};
</script>'''
base={'authenticated':True,'active':True,'memberId':'synthetic-member','csrfToken':'synthetic-csrf','tournamentEntryAvailable':True}
event={'tournamentId':'cup1','name':'架空大会','eventDate':'2027-01-10','venue':'架空会場','accepting':True,'recruitmentOpen':True,'recruitmentDeadline':None,'associationDeadline':None,'version':1,'categories':[{'id':'single','name':'シングルス','playerCount':1,'genderRule':'any','ranks':[],'fields':[],'fee':None,'rankKind':'singles','options':[{'rankKey':'','eventDate':'2027-01-10','venue':'架空会場','recruitmentDeadline':None,'associationDeadlineAt':None,'accepting':True}]}],'pendingCount':0,'approved':[],'applications':[]}
state={'isAdmin':False,'actorMemberId':'synthetic-member','availableMembers':[{'memberId':'synthetic-member','name':'架空会員'}],'tournaments':[event]}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for scenario in ['active','inactive','disabled','mismatched','unauthorized','storage']:
        page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
        page.set_default_timeout(5000);expect.set_options(timeout=5000)
        page.route('**/*',lambda route:route.abort())
        seen=[]
        def respond(url,body):
            seen.append((url,body))
            if url.endswith('/auth/session'):
                if scenario=='unauthorized':return {'status':401,'value':{'ok':False,'error':'unauthorized'}}
                data=dict(base)
                if scenario=='inactive':data['active']=False
                if scenario=='disabled':data['tournamentEntryAvailable']=False
                return {'status':200,'value':{'ok':True,'data':data}}
            if url.endswith('/list'):
                data=dict(state)
                if scenario=='mismatched':data['actorMemberId']='other-member'
                return {'status':200,'value':{'ok':True,'data':data}}
            if url.endswith('/application'):return {'status':503,'value':{'ok':False,'error':'unavailable'}}
            if url.endswith('/lookup'):return {'status':200,'value':{'ok':True,'data':{'found':False}}}
            raise AssertionError(url)
        page.expose_function('respond',respond)
        page.set_content(html.replace('<script type="module">',shim+('<script>sessionStorage.setItem=()=>{throw Error("storage")}</script>' if scenario=='storage' else '')+'<script type="module">'))
        if scenario in ['active','storage']:
            expect(page.get_by_text('架空大会')).to_be_visible()
            page.get_by_role('button',name='＋ エントリー').click()
            page.get_by_role('button',name='申請する').click()
            if scenario=='storage':
                expect(page.get_by_role('status')).to_contain_text('送信しませんでした')
                assert not any(u.endswith('/application') for u,_ in seen)
            else:
                expect(page.get_by_role('status')).to_contain_text('保存結果不明')
                expect(page.get_by_role('button',name='申請する')).to_be_disabled()
                page.get_by_role('button',name='結果照会').click();expect(page.get_by_role('status')).to_contain_text('保存結果不明')
                assert sum(u.endswith('/application') for u,_ in seen)==1
                assert sum(u.endswith('/lookup') for u,_ in seen)==1
            req=page.evaluate('window.requests')
            assert req[0]['method']=='GET' and req[0]['headers']=={'x-zs-request':'1'}
            for r in req[1:]:
                assert r['headers']['x-csrf-token']=='synthetic-csrf' and r['headers']['x-zs-request']=='1' and r['credentials']=='same-origin' and r['redirect']=='error' and r['cache']=='no-store'
                assert r['url'].startswith('/d1-app/v1/tournament-entry/')
            assert page.locator('#fixture-role').count()==0
        else:
            expect(page.get_by_role('status')).to_contain_text('現在利用できません' if scenario=='disabled' else '利用登録・承認状況')
            assert page.get_by_text('架空大会').count()==0
            assert len(seen)==(2 if scenario=='mismatched' else 1)
        page.close()
    browser.close()
print('PASS real candidate transport: session/availability gates, CSRF and same-origin, member mismatch, 503 outcome-unknown lock/lookup, storage failure prevents send')
