"""Check the actual public embed and the pets from disposable browser profiles."""
import json
import os
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

HERE=Path(__file__).resolve().parent
(HERE/"fixtures").mkdir(exist_ok=True)
from server import Handler, ThreadingHTTPServer


class Server(ThreadingHTTPServer):
    request_queue_size=128


edition=os.environ.get("VISUAL_EDITION","main")
developer=edition=="dev"
folder="game-developer" if developer else "game"
version="dev-1.0.6.18" if developer else "1.0.8.18"
address="https://monsheri12-ui.github.io/tashi-in-tibet"+("-dev" if developer else "")+"/"
landing=address if developer else "https://foxsaywawa.tilda.ws/tashi-in-tibet"
reports=HERE/"frames"
reports.mkdir(exist_ok=True)
server=Server(("127.0.0.1",0),Handler)
Thread(target=server.serve_forever,daemon=True).start()

public={}
animal={}
try:
    with sync_playwright() as playwright:
        browser=playwright.chromium.launch()
        public_context=browser.new_context(viewport={"width":390,"height":844},locale="ru-RU",
            is_mobile=True,has_touch=True,device_scale_factor=1)
        page=public_context.new_page()
        errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        try:
            page.goto(landing,wait_until="domcontentloaded",timeout=35000)
            root=page if developer else page.frame_locator(f'iframe[src^="{address}"]').first
            root.locator(f'link[href="assets/journey-layout.css?v={version}"]').wait_for(state="attached",timeout=35000)
            root.locator("html:not([data-boot])").wait_for(state="attached",timeout=85000)
            if developer:
                root.locator("body[data-developer-build=separate] #game-app").wait_for(state="visible",timeout=70000)
            else:
                root.locator("#start-button").click(timeout=25000)
                root.locator("#game-app").wait_for(state="visible",timeout=20000)
            root.locator("#canvas").wait_for(state="visible",timeout=20000)
            game=page.main_frame if developer else next(frame for frame in page.frames if frame.url.startswith(address))
            game.wait_for_function("""() => {
              const scene=document.querySelector('#canvas');
              if(!scene?.width||!scene.height)return false;
              const thumb=document.createElement('canvas');
              thumb.width=26;thumb.height=18;
              const g=thumb.getContext('2d',{willReadFrequently:true});
              g.drawImage(scene,0,0,26,18);
              const pixels=g.getImageData(0,0,26,18).data,colours=new Set();
              for(let i=0;i<pixels.length;i+=4){
                if(pixels[i+3]>200)colours.add((pixels[i]>>3)*1024+(pixels[i+1]>>3)*32+(pixels[i+2]>>3));
              }
              return colours.size>85;
            }""",timeout=45000)
            page.screenshot(path=reports/"published-mobile.png")
            public={"ok":True,"landing":landing,"game":address,"version":version,"errors":errors,"scenePainted":True}
        except Exception as error:
            public={"ok":False,"landing":landing,"game":address,"version":version,"error":str(error),"errors":errors}
        public_context.close()

        fixture=browser.new_context(viewport={"width":1280,"height":820},locale="ru-RU")
        page=fixture.new_page()
        slot=f"http://127.0.0.1:{server.server_port}/visual.html?suite=animals&edition={edition}"
        page.goto(slot,wait_until="domcontentloaded",timeout=30000)
        page.locator("#visual-audit-progress[data-done=true]").wait_for(timeout=120000)
        path=reports/f"tested-{folder}-animals-1280-supported"/"done.json"
        animal=json.loads(path.read_bytes())
        fixture.close()
        browser.close()
finally:
    (reports/"published-mobile.json").write_text(json.dumps(public,ensure_ascii=False,indent=2))
    server.shutdown()

assert public.get("ok"),public
assert "drink" in animal.get("data",{}).get("dog",[]),animal
assert len(animal["data"]["cat"])==7,animal
print(edition,version,"public mobile launch, dog drinking and seven cat poses verified",flush=True)
