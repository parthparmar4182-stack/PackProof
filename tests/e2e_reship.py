"""End-to-end browser test (Playwright + Chrome fake camera).
Run:  node tests/devserver.js <order-sheet-export> &   then   python3 tests/e2e_reship.py"""
import asyncio, json, urllib.request, os
from playwright.async_api import async_playwright
SH=os.path.join(os.path.dirname(__file__),'shots','r_'); os.makedirs(os.path.dirname(SH),exist_ok=True)
BASE='http://localhost:8765/n/'
def ctl(o):
    r=urllib.request.Request('http://localhost:8765/ctl',data=json.dumps(o).encode(),method='POST'); return json.loads(urllib.request.urlopen(r).read())
async def route_api(route):
    body=route.request.post_data or ''
    r=urllib.request.Request('http://localhost:8765/api',data=body.encode(),method='POST')
    txt=await asyncio.to_thread(lambda: urllib.request.urlopen(r).read().decode())
    await route.fulfill(status=200,headers={'content-type':'application/json'},body=txt)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
        ctx=await b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True,permissions=['camera','notifications'])
        await ctx.route('https://script.google.com/**',route_api)
        pg=await ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e: errs.append(str(e)))
        pg.on('console',lambda m: errs.append('console: '+m.text) if m.type=='error' else None)
        async def shot(n,full=False): await pg.screenshot(path=SH+n+'.png',full_page=full)
        await pg.goto(BASE); await pg.wait_for_selector('#scr-setup.active',timeout=9000); await pg.wait_for_timeout(1000)
        print('fonts', await pg.evaluate("document.fonts.ready.then(()=>[document.fonts.check('800 20px Montserrat'),document.fonts.check('400 15px \"DM Sans\"')])"), flush=True)
        await shot('01_setup')
        await pg.fill('#scr-setup input.inp >> nth=0','Rahul Kumar')
        await pg.fill('#scr-setup input[placeholder="4 digit PIN"]','1234'); await pg.fill('#scr-setup input[placeholder="PIN dobara"]','1234')
        await pg.click('#scr-setup .btn-p'); await pg.wait_for_selector('#scr-home.active',timeout=9000); await pg.wait_for_timeout(3500)
        if await pg.locator('#sheet.show').count(): await pg.click('#sheet .btn-g'); await pg.wait_for_timeout(500)
        await shot('02_home'); await shot('02b_home_full',True)
        print('short on home?', await pg.evaluate("document.body.innerText.includes('short')"), flush=True)
        # admin sets reship folder
        ctl({'eval':"DriveApp._Folder('Reship Photos (Rahul)', 'root', 'RESHIPFOLDER0000000000000000x').id"})
        await pg.click('#home-body .hero .glassbtn'); await pg.wait_for_timeout(600)
        await pg.click('#ad-body .menu button >> nth=2'); await pg.wait_for_timeout(1800)
        await pg.fill('#sc-body input[placeholder="Reship photos ka Drive folder link"]','https://drive.google.com/drive/folders/RESHIPFOLDER0000000000000000x')
        await pg.click('#sc-body .btn-p'); await pg.wait_for_timeout(1500); await shot('03_settings_reship',True)
        await pg.evaluate("document.querySelector('#scr-sheetcfg .top .ib').click()"); await pg.wait_for_timeout(400)
        await pg.evaluate("document.querySelector('#scr-admin .top .ib').click()"); await pg.wait_for_timeout(600)
        # reship from home tile
        await pg.click('#home-body .rsact'); await pg.wait_for_selector('#scr-reship.active'); await pg.wait_for_timeout(500)
        await pg.locator('#scr-reship .docbox input').type('7468'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(2500)
        await shot('04_reship_form',True)
        await pg.click('#rs-body .chips >> nth=0 >> .chip >> nth=0')
        await pg.click('#rs-body .chips >> nth=1 >> text=DTDC'); await pg.fill('#rs-body input[placeholder^="Purana AWB"]','D7788')
        await pg.click('#rs-body .chips >> nth=2 >> text=Bluedart'); await pg.fill('#rs-body input[placeholder^="Naya AWB"]','BD1122')
        await pg.fill('#rs-body textarea','Customer ne complain kiya, parcel nahi mila')
        await pg.click('#rs-body .capbig'); await pg.wait_for_timeout(1500)
        await pg.click('#cam-shut'); await pg.wait_for_timeout(1500); await pg.click('#cam-shut'); await pg.wait_for_timeout(1500)
        await shot('05_reship_cam')
        await pg.click('#cam-done'); await pg.wait_for_timeout(900); await shot('06_reship_ready',True)
        await pg.click('#rs-body .btn-p'); await pg.wait_for_timeout(12000); await shot('07_after_submit',True)
        await pg.click('#scr-reship .top .ib >> nth=1'); await pg.wait_for_timeout(1800); await shot('08_reship_history')
        res=ctl({'eval':"JSON.stringify({files:Object.values(_drive.files).filter(f=>!f.trashed&&/^R/.test(f.name)).map(f=>[f.name,_drive.folders[f.parent].name,_drive.folders[_drive.folders[f.parent].parent].name,_drive.folders[_drive.folders[_drive.folders[f.parent].parent].parent].name]), rows: SpreadsheetApp.openById(_props.PP_RESHIP_LOG_SHEET_ID).getSheetByName('Reship')._rows})"})
        print('SERVER', res, flush=True)
        await pg.click('#sheetbg',position={'x':200,'y':60}); await pg.wait_for_timeout(400)
        # capture seg shows Box | Bill | Reship
        await pg.click('#bnav button[data-go=capture]'); await pg.wait_for_timeout(1200); await shot('09_capture_seg')
        await pg.click('#bnav button[data-go=home]'); await pg.wait_for_timeout(400)
        await pg.click('#home-ov .ovcard'); await pg.wait_for_timeout(2500); await shot('10_overview',True)
        print('short in overview?', await pg.evaluate("/short/i.test(document.getElementById('ov-body').innerText)"), flush=True)
        # dark + english reship
        await pg.click('#bnav button[data-go=home]'); await pg.wait_for_timeout(300)
        await pg.click('#theme-btn'); await pg.wait_for_timeout(300)
        await pg.click('#home-body .hero .av-ring'); await pg.wait_for_timeout(500)
        await pg.click('#pf-body .langsw button >> text=English'); await pg.wait_for_timeout(4000)
        await pg.click('#home-body .rsact'); await pg.wait_for_timeout(1500); await shot('11_en_dark_reship',True)
        print('ERRORS', errs, flush=True)
        await b.close()
asyncio.run(main())
