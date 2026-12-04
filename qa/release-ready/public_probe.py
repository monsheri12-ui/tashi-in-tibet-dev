"""Repeat collection of cold-start timing and persistence on the public game."""
import json
import os
from pathlib import Path
from time import perf_counter

from playwright.sync_api import sync_playwright

phase = os.environ["READY_PHASE"]
engine = os.environ["READY_ENGINE"]
target = os.environ["READY_EDITION"]
site = "https://foxsaywawa.tilda.ws/tashi-in-tibet" if target == "main" else "https://monsheri12-ui.github.io/tashi-in-tibet-dev/"
output = Path("ready-results")
output.mkdir(exist_ok=True)
key = "tibetan-fox-working-week-v1"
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
    if target == "main":
        root=page.locator('iframe[src*="tashi-in-tibet"]').first
        root.wait_for(state="attached",timeout=80000)
        frame=root.element_handle().content_frame()
        frame.locator("html:not([data-boot]) #start-button").wait_for(state="visible",timeout=130000)
    else:
        frame=page.main_frame
        frame.wait_for_function("()=>!document.documentElement.hasAttribute('data-boot')&&document.body.dataset.developerBuild==='separate'",timeout=130000)
    ms = round((perf_counter()-started)*1000)
    href=frame.locator('link[href*="journey-layout"]').get_attribute("href")
    assert href.endswith(".14" if phase=="baseline" else ".15"),href
    return page, frame, page_errors, ms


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
            perf["firstAnswerMilliseconds"]=round(milliseconds+(perf_counter()-perf["intraStart"])*1000) if "intraStart" in perf else game.evaluate("Math.round(performance.now())")
        return {"menuMilliseconds":milliseconds,**perf,"url":game.url}


def storage(mode):
    with context() as profile:
        if mode in ("denied","quota"):
            profile.add_init_script("""(()=>{
              const old={get:Storage.prototype.getItem,set:Storage.prototype.setItem,remove:Storage.prototype.removeItem};
              function progress(key){return String(key).startsWith('tibetan-fox-working-week-v1')}
              const mode=MODE;
              if(mode==='denied')Storage.prototype.getItem=function(key){if(progress(key))throw new DOMException('Test origin denied','SecurityError');return old.get.call(this,key)};
              Storage.prototype.setItem=function(key,value){if(progress(key))throw new DOMException('Test origin denied',mode==='quota'?'QuotaExceededError':'SecurityError');return old.set.call(this,key,value)};
            })()""".replace("MODE",json.dumps(mode)))
        page,game,errors,_=enter(profile)
        if target=="developer":
            assert mode=="denied"
            assert game.locator("#game-save-warning").is_visible()
            assert not errors,errors
            return {"display":game.locator("#game-save-warning").inner_text()}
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
            game.wait_for_function("()=>!document.documentElement.hasAttribute('data-boot')",timeout=110000)
            game.locator("#start-button").tap()
        else:
            game.locator("#game-save-warning").tap()
            with page.expect_download(timeout=12000) as event:
                game.locator("#menu-export").tap()
            contents=event.value.path().read_bytes()
            exported=json.loads(contents)
            assert exported["prologueDraft"]["step"]==1 and exported["prologueDraft"]["choice"]==1
            page.reload(wait_until="domcontentloaded")
            game.wait_for_function("()=>!document.documentElement.hasAttribute('data-boot')",timeout=110000)
            game.locator("#import-file").set_input_files({"name":"week-backup.json","mimeType":"application/json","buffer":contents})
            game.get_by_role("button",name="Продолжить",exact=True).first.wait_for(state="visible")
            game.locator("#start-button").tap()
            assert game.locator("#game-save-warning").is_visible()
        assert game.locator(".prologue-progress").inner_text()=="2 / 6"
        assert game.locator("#intro-next").is_enabled()
        assert not errors,errors
        return {"step":2,"answered":True,"roundTrip":mode!="normal"}


with sync_playwright() as pw:
    browser = (pw.chromium if engine=="chromium" else pw.webkit).launch()
    if engine=="chromium":
        run("cold-3.6mbps",cold)
    if phase=="final":
        for allowed in (["normal","denied","quota"] if target=="main" else ["denied"]):
            run("storage-"+allowed,lambda mode=allowed:storage(mode))
    browser.close()
raise SystemExit(0 if all(row["ok"] for row in results["cases"]) else 1)
