"""Exercise the production story from an isolated profile on a local test origin."""
import json
import os
from pathlib import Path
from shutil import copyfile
from threading import Thread
from time import monotonic, sleep
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

from qa_server import Handler, ThreadingHTTPServer, here


site='https://monsheri12-ui.github.io/tashi-in-tibet/'
output=Path('ready-results')
output.mkdir(exist_ok=True)
os.environ['READY_WEEK_PUBLIC']='1'
deadline=monotonic()+425
while monotonic()<deadline:
    try:
        with urlopen(site,timeout=15) as page:
            if b'journey-layout.css?v=1.0.8.17' in page.read():
                break
    except OSError:
        pass
    sleep(10)
else:
    raise RuntimeError('Expected production build is still unavailable')

server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
record=here/'fresh-week.json'
trace={}
errors=[]
try:
    with sync_playwright() as p:
        browser=p.chromium.launch()
        profile=browser.new_context(viewport={'width':1280,'height':850},locale='ru-RU',reduced_motion='reduce')
        # Run the same game code and controls with a faster animation clock.
        # The simulation's game minute still advances only through game actions.
        profile.add_init_script('''(()=>{
          if(!location.pathname.startsWith('/tested/'))return;
          const speed=8,realNow=performance.now.bind(performance),realFrame=requestAnimationFrame;
          Object.defineProperty(performance,'now',{value:()=>realNow()*speed});
          window.requestAnimationFrame=callback=>realFrame(time=>callback(time*speed));
        })()''')
        page=profile.new_page()
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(f'http://127.0.0.1:{server.server_port}/week.html?run=fresh-week',wait_until='domcontentloaded')
        deadline=monotonic()+915
        last_day_count=-1
        while monotonic()<deadline:
            if record.exists():
                trace=json.loads(record.read_bytes())
                count=len(trace.get('days',[]))
                if count!=last_day_count:
                    print('Completed days',trace.get('days'),flush=True)
                    last_day_count=count
                if trace.get('ok') or trace.get('error'):
                    break
            page.wait_for_timeout(700)
        page.screenshot(path=output/'story.png')
        browser.close()
finally:
    if record.exists():
        copyfile(record,output/'fresh-week.json')
    (output/'story-errors.json').write_text(json.dumps(errors,ensure_ascii=False))
    (output/'story-environment.json').write_text(json.dumps({'browser':'Chromium','viewport':[1280,850],'animationClockSpeed':8,'freshProfile':True}))
    server.shutdown()

assert trace.get('ok') and trace['final']['week']==1,trace.get('error') or trace.get('steps',[])[-1:]
assert [day['day'] for day in trace['days']]==list(range(1,8)),trace['days']
assert len(trace['reloads'])==2 and trace['clockError']=='rejected',trace.get('reloads')
assert not errors,errors
