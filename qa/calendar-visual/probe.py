"""Drive the visual suites in a clean Chromium context on the test server."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
from threading import Thread
from collections import Counter

from playwright.async_api import async_playwright

import build
from server import Handler, ThreadingHTTPServer, public_asset

HERE = Path(__file__).resolve().parent
BASE = HERE / "fixtures" / "before"
TESTED = HERE / "fixtures" / "tested"
CHANGED = ["index.html", "assets/journey-layout.css",
    *[f"assets/js/game-{name}.js" for name in ("00","08","09","19","29")]]


def provision(job):
    edition, asset = job
    path = BASE / edition / asset
    path.parent.mkdir(exist_ok=True,parents=True)
    path.write_bytes(public_asset(edition,asset))


with ThreadPoolExecutor(10) as pool:
    list(pool.map(provision, [(folder,asset) for folder in ("game","game-developer") for asset in CHANGED]))
build.BASE,build.CANDIDATE=BASE,TESTED
build.build()

from server import BUILDS
BUILDS.update({"before":BASE,"tested":TESTED})
class Server(ThreadingHTTPServer):
    request_queue_size=128

server=Server(("127.0.0.1",0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
kind=os.environ["VISUAL_SUITE"]
edition=os.environ["VISUAL_EDITION"]
context_errors=[]


async def suite(browser, name, width, height, version="tested", mode="supported"):
    profile=await browser.new_context(viewport={"width":width,"height":height+25}, locale="ru-RU")
    page=await profile.new_page()
    page.on("pageerror", lambda error:context_errors.append([name,width,str(error)]))
    address=f"http://127.0.0.1:{server.server_port}/visual.html"
    params=f"?suite={name}&edition={edition}&width={width}&height={height}&build={version}&mode={mode}"
    await page.goto(address+params,wait_until="domcontentloaded")
    await page.locator("#visual-audit-progress[data-done=true]").wait_for(timeout=880_000)
    folder="game-developer" if edition=="dev" else "game"
    report=HERE/"frames"/f"{version}-{folder}-{name}-{width}-{mode}"
    if name=="transport":
        await page.screenshot(path=report/"layout.png",full_page=True)
    result=json.loads((report/"done.json").read_bytes())
    print(name,width,version, mode,"done",result.get("error"),flush=True)
    await profile.close()
    assert not result.get("error"),result
    assert not result["messages"],(name,result["messages"][:5])
    data=result["data"]
    if name=="seasons":
        assert not data["errors"] and data["total"]==4*data["locations"],data["errors"]
    elif name=="weather":
        assert len(data["samples"])==10 and data["expectedFog"] and data["fogMoves"],data
        assert all(sample["label"] for sample in data["samples"]),data["samples"]
        assert all(row["caption"] is None for row in data["out"] if row["id"].startswith("home-")),data["out"]
    elif name=="motions":
        assert data["pathStart"]!=data["pathEnd"] and data["petStationary"],data
        assert data["cinemaTickets"]==1 and data["cinemaFrames"]>=3 and data["dogAction"],data
    elif version=="tested":
        for stage in data:
            cards=stage["controls"]
            assert Counter(card["mode"] for card in cards)==Counter(["walk","bus","taxi","bike"]),stage
            assert all(card["fits"] and card["asset"][0]>0 for card in cards),stage
            assert {card["mode"] for card in cards if card["disabled"]}==(
                {"taxi","bus"} if stage["wallet"]==0 else {"taxi"} if stage["wallet"]==10 else set()),stage
            assert stage["horizontalOverflow"]<=1,stage
    return result


async def run():
    async with async_playwright() as playwright:
        browser=await playwright.chromium.launch()
        if kind=="season":
            result=await suite(browser,"seasons",1280,800)
            print("Season results",result["data"]["total"],result["data"]["errors"],flush=True)
        else:
            slots=asyncio.Semaphore(3)
            async def run_case(*args, **kwargs):
                async with slots:
                    return await suite(browser,*args,**kwargs)
            jobs=[run_case("transport",390,844,"before"),
                run_case("transport",320,568),
                run_case("transport",390,844),
                run_case("transport",390,844,mode="immersed"),
                run_case("transport",768,1024),
                run_case("transport",1280,800),
                run_case("transport",1440,900),
                run_case("weather",390,844),
                run_case("motions",1280,800)]
            for result in await asyncio.gather(*jobs, return_exceptions=True):
                if isinstance(result,BaseException):
                    context_errors.append(str(result))
        await browser.close()
        assert not context_errors,context_errors[:10]


try:
    asyncio.run(run())
finally:
    (HERE/"frames"/"browser-errors.json").write_text(json.dumps(context_errors,ensure_ascii=False))
    server.shutdown()
