"""Real Chromium check of the read-only dashboard using synthetic API responses."""
from pathlib import Path
import re
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent/'d1-staging/app-native'
html=re.search(r'<dialog id="d1SystemStatusDialog".*?</dialog>',(root/'d1-management-dialogs.html').read_text(),re.S).group()
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':360,'height':720})
    page.set_content('<body class="stage-ui" data-sky-theme="premium-sport"><button id="d1SystemStatusOpen" hidden disabled>open</button>'+html+'</body>')
    page.add_style_tag(content=(root/'d1-management-extension.css').read_text())
    page.add_style_tag(content=(root/'d1-sky-premium.css').read_text())
    page.evaluate('''() => {window.calls=0;window.mode='ok';window.SMDate={dateTimeJst:x=>x};window.SMD1Transport={call:async()=>{calls++;if(mode==='fail')throw Error();if(mode==='pending')return await new Promise(resolve=>window.resolveStatus=resolve);return {checkedAt:'2026-11-30T00:00:00.000Z',items:[{key:'worker',label:'Worker応答',state:'healthy',reason:'応答確認'},{key:'database',label:'D1設定',state:'configured',reason:'設定確認'},{key:'entryMenu',label:'大会自動同期',state:'stopped',reason:'意図的停止'},{key:'gacha',label:'ガチャ',state:'warning',reason:'条件不成立'},{key:'application',label:'利用申請通知',state:'error',reason:'通知失敗'},{key:'rejoin',label:'退会者の再加入',state:'excluded',reason:'対象外'}]};}}}''')
    page.add_script_tag(content=(root/'d1-audit-ui.js').read_text())
    page.evaluate('SMD1SystemStatusUI.setup({developerAvailable:false})')
    assert not page.locator('#d1SystemStatusOpen').is_visible()
    page.evaluate('SMD1SystemStatusUI.setup({developerAvailable:true})')
    page.locator('#d1SystemStatusOpen').click()
    page.locator('.native-system-overview').wait_for()
    assert page.locator('#d1SystemStatusList details').count()==4
    assert page.locator('#d1SystemStatusList details[open]').count()==0
    assert page.locator('#d1SystemStatusMessage').evaluate("x=>x.classList.contains('stage-system-message--error')")
    assert page.locator('.native-system-metric.is-error .native-system-metric-value').inner_text()=='2'
    assert page.locator('#d1SystemStatusList').get_by_text('退会者の再加入').count()==0
    metrics=page.locator('.native-system-overview .native-system-metric')
    assert metrics.count()==3
    assert metrics.locator('.native-system-metric-label').all_text_contents()==['有効','停止','要確認']
    assert metrics.locator('.native-system-metric-value').all_text_contents()==['2','1','2']
    assert page.locator('.native-system-overview').evaluate('(x)=>getComputedStyle(x).gridTemplateColumns.split(" ").length')==3
    assert metrics.evaluate_all('(xs)=>xs.every(x=>x.scrollWidth<=x.clientWidth+1)')
    page.set_viewport_size({'width':320,'height':720})
    assert page.locator('.native-system-overview').evaluate('(x)=>getComputedStyle(x).gridTemplateColumns.split(" ").length')==3
    assert metrics.evaluate_all('(xs)=>xs.every(x=>x.scrollWidth<=x.clientWidth+1)')
    page.set_viewport_size({'width':360,'height':720})
    base=page.locator('details').filter(has_text='システム基盤')
    assert base.locator('summary .native-system-state').inner_text()=='有効'
    assert base.locator('article .native-system-state').all_text_contents()==['正常','設定有効']
    stopped=page.locator('details').filter(has_text='大会エントリー')
    assert not stopped.evaluate('(x)=>x.open')
    stopped.locator('summary').click()
    assert stopped.evaluate('(x)=>x.open') and stopped.get_by_text('意図的停止').is_visible()
    warning=page.locator('details').filter(has_text='マイ☆スマッシュ')
    assert warning.locator('summary .native-system-state').inner_text()=='要確認'
    assert not warning.get_by_text('条件不成立').is_visible()
    warning.locator('summary').click()
    assert warning.get_by_text('条件不成立').is_visible()
    assert page.evaluate('calls')==1
    page.locator('#d1SystemStatusRefresh').click()
    page.locator('.native-system-overview').wait_for()
    assert page.locator('#d1SystemStatusList details[open]').count()==0
    page.locator('#d1SystemStatusClose').click()
    page.wait_for_function("document.querySelector('#d1SystemStatusList').children.length===0")
    page.locator('#d1SystemStatusOpen').click()
    page.locator('.native-system-overview').wait_for()
    assert page.locator('#d1SystemStatusList details[open]').count()==0
    assert page.evaluate('document.querySelector("#d1SystemStatusDialog").scrollWidth<=document.querySelector("#d1SystemStatusDialog").clientWidth+1')
    page.evaluate("mode='fail'")
    page.locator('#d1SystemStatusRefresh').click()
    page.get_by_text('システム稼働状況を取得できませんでした。').wait_for()
    assert page.locator('#d1SystemStatusList details').count()==0
    assert page.locator('#d1SystemStatusRefresh').is_enabled()
    page.evaluate("mode='pending'")
    page.locator('#d1SystemStatusRefresh').click()
    assert page.locator('#d1SystemStatusRefresh').is_disabled()
    page.locator('#d1SystemStatusClose').click()
    page.evaluate("resolveStatus({checkedAt:'2026-11-30T00:00:00.000Z',items:[{key:'worker',label:'late',state:'healthy',reason:'late'}]})")
    page.wait_for_timeout(50)
    assert page.locator('#d1SystemStatusList details').count()==0
    assert page.evaluate('calls')==5
    browser.close()
print('Developer dashboard real Chromium: collapsed initial/refresh/reopen (including warning/error), grouped details, state count, no excluded display, one-shot update, failure/retry, close and stale-response fence PASS')
