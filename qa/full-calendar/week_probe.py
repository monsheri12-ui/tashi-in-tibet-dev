"""Exercise the production story from an isolated profile on a local test origin."""
import json
import base64
import gzip
import os
from pathlib import Path
from shutil import copyfile
from threading import Thread
from time import monotonic, sleep
from hashlib import sha256
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

from qa_server import Handler, ThreadingHTTPServer, here


site='https://monsheri12-ui.github.io/tashi-in-tibet/'
developer='https://monsheri12-ui.github.io/tashi-in-tibet-dev/'
tilda='https://foxsaywawa.tilda.ws/tashi-in-tibet'
weeks=int(os.environ.get('CALENDAR_WEEKS','6'))
output=Path('calendar-results')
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

published={}
for edition,url in [('main',site),('developer',developer),('tilda',tilda)]:
    with urlopen(url,timeout=35) as page:
        body=page.read()
    needle={'main':b'journey-layout.css?v=1.0.8.17','developer':b'journey-layout.css?v=dev-1.0.6.17','tilda':site.encode()}[edition]
    assert needle in body,(edition,url)
    published[edition]={'url':url,'htmlSha256':sha256(body).hexdigest()}
(output/'published.json').write_text(json.dumps(published,indent=2))

server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
record=here/'fresh-week.json'
checkpoint=here/'checkpoint-profile.txt'
resuming=checkpoint.is_file()
if resuming:
    copyfile(here/'checkpoint-trace.json',record)
trace={}
errors=[]
try:
    with sync_playwright() as p:
        browser=p.chromium.launch()
        profile=browser.new_context(viewport={'width':1280,'height':850},locale='ru-RU',reduced_motion='reduce')
        if resuming:
            raw=gzip.decompress(base64.b64decode(checkpoint.read_bytes())).decode()
            profile.add_init_script(
                "if (location.pathname.startsWith('/tested/game/')) {"
                "const key = 'tibetan-fox-working-week-v1';"
                f"if (!localStorage.getItem(key)) localStorage.setItem(key,{json.dumps(raw)});"
                "}"
            )
        page=profile.new_page()
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(f'http://127.0.0.1:{server.server_port}/week.html?run=fresh-week&weeks={weeks}&resume={int(resuming)}',
            wait_until='domcontentloaded')
        deadline=monotonic()+(3000 if resuming else 5040)
        last_day_count=-1
        while monotonic()<deadline:
            if record.exists():
                trace=json.loads(record.read_bytes())
                count=len(trace.get('days',[]))
                if count!=last_day_count:
                    print('Completed days',count,trace.get('days',[])[-1:],flush=True)
                    last_day_count=count
                if trace.get('ok') or trace.get('error'):
                    break
            page.wait_for_timeout(700)
        page.screenshot(path=output/'story.png')
        game=page.frames[-1]
        save=game.evaluate("localStorage.getItem('tibetan-fox-working-week-v1')")
        if save:
            (output/'test-profile.json').write_text(save)
        browser.close()
finally:
    if record.exists():
        copyfile(record,output/'fresh-week.json')
    (output/'story-errors.json').write_text(json.dumps(errors,ensure_ascii=False))
    (output/'story-environment.json').write_text(json.dumps({'browser':'Chromium','viewport':[1280,850],
        'animationClockSpeed':32,'freshProfile':not resuming,'resumedFromPreviousRun':resuming}))
    server.shutdown()

assert trace.get('ok') and trace['final']['week']==weeks+1,trace.get('error') or trace.get('steps',[])[-1:]
assert [(day['week'],day['day']) for day in trace['days']]==[(week,day) for week in range(1,weeks+1) for day in range(1,8)],trace['days']
assert len(trace['reloads'])==weeks+2 and trace['clockError']=='rejected',trace.get('reloads')
assert not errors,errors
