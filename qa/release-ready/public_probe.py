"""Repeat collection of cold-start timing and persistence on the public game."""
import json
import os
from pathlib import Path
from time import monotonic, perf_counter, sleep
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

phase = os.environ["READY_PHASE"]
engine = os.environ["READY_ENGINE"]
target = os.environ["READY_EDITION"]
version = "dev-1.0.6.17" if target=='developer' else '1.0.8.17'
site = "https://foxsaywawa.tilda.ws/tashi-in-tibet" if target == "main" else "https://monsheri12-ui.github.io/tashi-in-tibet-dev/"
game_site = f"https://monsheri12-ui.github.io/tashi-in-tibet{'-dev' if target=='developer' else ''}/"
output = Path("ready-results")
output.mkdir(exist_ok=True)
key = "tibetan-fox-working-week-v1"
storage_prefix = key if target == 'main' else 'tashi-independent-developer-preview-v1'
results = {"phase":phase,"engine":engine,"target":target,"cases":[]}


def run(name, scenario):
    try:
        result = scenario()
        results["cases"].append({"name":name,"ok":True,"result":result})
        print("PASS", name, result, flush=True)
    except Exception as error:
        results["cases"].append({"name":name,"ok":False,"error":str(error)[:950]})
        print("FAIL", name, str(error)[:400], flush=True)
    (output/"results.json").write_text(json.dumps(results,ensure_ascii=False,indent=2))


def enter(context, net=False):
    page = context.new_page()
    page_errors = []
    page.on("pageerror", lambda error: page_errors.append(str(error)))
    if net:
        session = context.new_cdp_session(page)
        session.send("Network.enable")
        session.send("Network.setCacheDisabled",{"cacheDisabled":True})
        session.send("Network.emulateNetworkConditions",{
            "offline":False,"latency":150,"downloadThroughput":450000,
            "uploadThroughput":112500,"connectionType":"cellular3g"
        })
    started = perf_counter()
    page.goto(site,wait_until="domcontentloaded",timeout=115000)
    frame = mount(page)
    ms = round((perf_counter()-started)*1000)
    href=frame.locator('link[href*="journey-layout"]').get_attribute("href")
    assert href.endswith(".14" if phase=="baseline" else version),href
    return page, frame, page_errors, ms


def mount(page):
    if target == "main":
        root=page.locator('iframe[src*="tashi-in-tibet"]').first
        root.wait_for(state="attached",timeout=80000)
        frame=root.element_handle().content_frame()
        frame.locator("html:not([data-boot]) #start-button").wait_for(state="visible",timeout=130000)
    else:
        frame=page.main_frame
        frame.wait_for_function("()=>!document.documentElement.hasAttribute('data-boot')&&document.body.dataset.developerBuild==='separate'",timeout=130000)
    return frame


def context():
    return browser.new_context(viewport={"width":354,"height":489},is_mobile=True,
                               has_touch=True,device_scale_factor=2,locale="ru-RU",accept_downloads=True)


def cold():
    with context() as profile:
        page,game,errors,milliseconds=enter(profile,net=True)
        perf=game.evaluate("""()=>{const rows=performance.getEntriesByType('resource'),
          scripts=rows.filter(x=>/\/assets\/js\/game-\d+\.js/.test(x.name));
          const bytes=items=>items.reduce((s,r)=>s+r.encodedBodySize,0);
          return {navigationMs:Math.round(performance.now()),scripts:new Set(scripts.map(x=>x.name)).size,
           encodedScripts:bytes(scripts),masks:rows.filter(x=>x.name.includes('/assets/coloring/')).length,resourceBytes:bytes(rows)};
        }""")
        assert not errors,errors
        assert perf["masks"]==0,perf
        page.screenshot(path=output/"cold-menu.png")
        if target=="main":
            game.locator("#start-button").tap()
            game.locator("[data-prologue-choice]").first.wait_for(state="visible",timeout=18000)
            perf["firstAnswerMilliseconds"]=game.evaluate("Math.round(performance.now())")
        return {"menuMilliseconds":milliseconds,**perf,"url":game.url}


def storage(mode):
    with context() as profile:
        if mode in ("denied","quota"):
            profile.add_init_script("""(()=>{
              const old={get:Storage.prototype.getItem,set:Storage.prototype.setItem,remove:Storage.prototype.removeItem};
              function progress(key){return String(key).startsWith(PREFIX)}
              const mode=MODE;
              if(mode==='denied')Storage.prototype.getItem=function(key){if(progress(key))throw new DOMException('Test origin denied','SecurityError');return old.get.call(this,key)};
              Storage.prototype.setItem=function(key,value){if(progress(key))throw new DOMException('Test origin denied',mode==='quota'?'QuotaExceededError':'SecurityError');return old.set.call(this,key,value)};
            })()""".replace("MODE",json.dumps(mode)).replace("PREFIX",json.dumps(storage_prefix)))
        page,game,errors,_=enter(profile)
        if target=="developer":
            warning=game.locator('#game-save-warning')
            assert warning.is_visible()==(mode=='denied'),warning.inner_text()
            if mode=='denied':
                page.screenshot(path=output/'preview-save-warning.png')
            assert not errors,errors
            return {'warningVisible':warning.is_visible(),'display':warning.inner_text()}
        warning=game.locator("#welcome-save-note")
        assert warning.get_attribute("role")==("status" if mode=="normal" else "alert"),warning.inner_text()
        if mode!="normal":
            assert "Экспорт" in warning.inner_text()
            page.screenshot(path=output/("welcome-"+mode+".png"))
            game.locator("[data-start-language=en]").tap()
            assert "Export" in warning.inner_text(),warning.inner_text()
            game.locator("[data-start-language=ru]").tap()
            assert game.locator("#welcome-save-import").is_visible()
        game.locator("[data-start-mode=supported]").tap()
        game.locator("#start-button").tap()
        game.locator("[data-prologue-choice='0']").tap()
        game.locator("#intro-check").tap()
        game.locator("#intro-next").tap()
        game.locator("[data-prologue-choice='1']").tap()
        game.locator("#intro-check").tap()
        assert game.locator(".prologue-progress").inner_text()=="2 / 6"
        if mode=="normal":
            assert game.evaluate("(key)=>!localStorage.getItem(key+'-write-probe')",key)
            page.reload(wait_until="domcontentloaded")
            game=mount(page)
            game.locator("#start-button").tap()
        else:
            game.locator("#game-save-warning").tap()
            with page.expect_download(timeout=12000) as event:
                game.locator("#menu-export").tap()
            contents=event.value.path().read_bytes()
            exported=json.loads(contents)
            assert exported["prologueDraft"]["step"]==1 and exported["prologueDraft"]["choice"]==1
            page.reload(wait_until="domcontentloaded")
            game=mount(page)
            game.locator("#import-file").set_input_files({"name":"week-backup.json","mimeType":"application/json","buffer":contents})
            game.get_by_role("button",name="Продолжить",exact=True).first.wait_for(state="visible")
            game.locator("#start-button").tap()
            assert game.locator("#game-save-warning").is_visible()
        assert game.locator(".prologue-progress").inner_text()=="2 / 6"
        assert game.locator("#intro-next").is_enabled()
        assert not errors,errors
        return {"step":2,"answered":True,"roundTrip":mode!="normal"}


def corrupted():
    original = '{"version":2,"fixture":"invalid incomplete save"}'
    with context() as profile:
        profile.add_init_script("""(()=>{const key=KEY;if(!localStorage.getItem(key))localStorage.setItem(key,ORIGINAL)})()"""
                                .replace('KEY',json.dumps(key)).replace('ORIGINAL',json.dumps(original)))
        page,game,errors,_=enter(profile)
        assert game.locator('#recovery-download').is_visible()
        page.screenshot(path=output/'save-recovery.png')
        with page.expect_download(timeout=12000) as event:
            game.locator('#recovery-download').tap()
        assert event.value.path().read_text()==original
        game.locator('#recovery-continue').tap()
        game.locator('#start-button').tap()
        game.locator('[data-prologue-choice="0"]').tap()
        game.locator('#intro-check').tap()
        stored=game.evaluate('(key)=>[localStorage.getItem(key),localStorage.getItem(key+"-unreadable")]',key)
        assert stored==[original,original],stored
        assert not errors,errors
        return {'originalPreserved':True,'downloadMatches':True}


def older_assembly_result():
    with context() as profile:
        page,game,errors,_=enter(profile)
        game.locator('#start-button').tap()
        game.locator('[data-prologue-choice="0"]').tap()
        game.locator('#intro-check').tap()
        game.evaluate('''(key)=>{
          const save=JSON.parse(localStorage.getItem(key));
          save.phraseResults={
            'explore-d1-04|null':{tries:2,correct:1,lastOk:true},
            'explore-d1-04|ru-bo':{tries:1,correct:0,lastOk:false}
          };
          localStorage.setItem(key,JSON.stringify(save));
        }''',key)
        page.reload(wait_until='domcontentloaded')
        game=mount(page)
        assert game.locator('#welcome-save-note').get_attribute('role')=='status'
        game.locator('#start-button').tap()
        game.locator('#intro-next').wait_for(state='visible')
        assert game.locator('#intro-next').is_enabled()
        corrected=game.evaluate('''(key)=>({
           before:JSON.parse(localStorage.getItem(key+'-before-repair')).phraseResults,
           after:JSON.parse(localStorage.getItem(key)).phraseResults
        })''',key)
        assert corrected['before']['explore-d1-04|null']['tries']==2
        assert corrected['after']=={'explore-d1-04|ru-bo':{'tries':3,'correct':1,'lastOk':False}},corrected
        assert not errors,errors
        return {'originalBackedUp':True,'retainedAttempts':3,'retainedCorrect':1,'answeredPrologueRestored':True}


def wait_for_publication():
    until=monotonic()+660
    while monotonic()<until:
        try:
            with urlopen(game_site,timeout=14) as response:
                if ('journey-layout.css?v='+version+'"').encode() in response.read():
                    return
        except OSError:
            pass
        sleep(9)
    raise RuntimeError('Production did not reach the expected build')


if phase=='final':
    wait_for_publication()
with sync_playwright() as pw:
    browser = (pw.chromium if engine=="chromium" else pw.webkit).launch()
    if engine=="chromium":
        run("cold-3.6mbps",cold)
    if phase=="final":
        for allowed in (["normal","denied","quota"] if target=="main" else ["normal","denied"]):
            run("storage-"+allowed,lambda mode=allowed:storage(mode))
        if target=='main':
            run('storage-corrupted',corrupted)
            run('storage-older-assembly',older_assembly_result)
            if engine=='chromium':
                run('cold-3.6mbps-repeat',cold)
    browser.close()
raise SystemExit(0 if all(row["ok"] for row in results["cases"]) else 1)
