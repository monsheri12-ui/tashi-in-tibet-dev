import json,sys,time,traceback,os
if os.getenv("WEATHER_PREVIEW"):
    os.environ["WEATHER_URL"]="http://127.0.0.1:8383/"
    from preview import serve
    preview_server=serve()
from pathlib import Path
from driver import Browser,OUT,until

device=sys.argv[1]
if device=='webkit':
    from webkit import WebKit as Browser
watch=Path(__file__).with_name('watch.js').read_text()
cases=[]
reference_saves={}
def record(browser,name,fn):
    item={'case':name,'browser':browser.name}
    cases.append(item)
    try:
        item['result']=fn();item['status']='passed'
    except Exception as err:
        item.update(status='failed',error=str(err),trace=traceback.format_exc()[-1000:])
        try:
            item['debug']=browser.js("""return {visible:[...document.querySelectorAll('button')].filter(e=>e.offsetHeight).map(e=>[e.id,e.dataset.object||e.dataset.action||e.dataset.travelAction,e.textContent.trim().slice(0,32)]).slice(-65),page:document.body.className,task:document.querySelector('#game-shell')?.dataset.taskType,activity:document.querySelector('#challenge')?.innerText?.slice(0,400),scene:GameWorld.frame()?.scene,notice:document.querySelector('#toast')?.textContent,foot:document.querySelector('#feedback')?.innerText}""")
            browser.shot(name+'-failure')
        except Exception: pass
    if name.startswith('start-') and item['status']=='passed' and os.getenv('WEATHER_EXPECT') and not item['result']['child']['version'].endswith(os.environ['WEATHER_EXPECT']):
        item.update(status='failed',error='Wrong public release '+item['result']['child']['version'])
    print('CASE',name,item['status'],item.get('error',''),flush=True)
    (OUT/(device+'-results.json')).write_text(json.dumps(cases,ensure_ascii=False,indent=2))
    return item

def open_game(b):
    b.entry();b.js(watch)
    b.js("""window.mobilePointerLog=[];document.addEventListener('pointerup',e=>window.mobilePointerLog.push({trusted:e.isTrusted,type:e.pointerType,to:e.target.closest('button')?.id||e.target.tagName}),true)""")
    if os.getenv('WEATHER_EDITION')=='developer':
        until(lambda:b.js("return document.body.dataset.developerBuild==='separate'&&document.body.classList.contains('in-game')"),90)
        return {'parent':b.top,'child':b.game,'catalog':True}
    startup={}
    for language in ('ru','en','ru'):
        choice='[data-start-language='+language+']'
        if b.js("return document.querySelector(arguments[0]).getAttribute('aria-pressed')!=='true'",choice):
            b.tap(choice)
        until(lambda:b.js("return document.querySelector(arguments[0]).getAttribute('aria-pressed')==='true'",choice),5)
        time.sleep(.35)
        g=b.js("""const elements=[...document.querySelectorAll('#welcome .welcome-content button,#welcome .welcome-sounds label')].filter(e=>e.getBoundingClientRect().height);return {scroll:document.scrollingElement.scrollTop,viewport:[innerWidth,innerHeight],items:elements.map(e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {id:e.id||e.dataset.startMode||e.dataset.startLanguage||e.textContent.trim(),y:r.y,b:r.bottom,x:r.x,r:r.right,hit:e.contains(hit)}})}""")
        startup[language]=g
        b.shot('welcome-'+language)
        if any(i['y']<-.9 or i['x']<-.9 or i['r']>g['viewport'][0]+1 or i['b']>min(g['viewport'][1],b.top['viewport'][1])+1 or not i['hit'] for i in g['items']):
            raise ValueError('Start controls outside viewport '+str(g))
    b.tap('#welcome-guide-open');until(lambda:b.js("return !!document.querySelector('#welcome-guide[open]')"),3)
    b.tap('#welcome-guide-close')
    if os.getenv('WEATHER_WELCOME_ONLY'):return {'parent':b.top,'child':b.game,'welcome':startup}
    if b.js("return document.querySelector('#cat-sound-toggle').checked"): b.tap('label:has(#cat-sound-toggle)')
    b.tap('#start-button')
    until(lambda:b.js("return document.body.classList.contains('in-game')"),15)
    return {'parent':b.top,'child':b.game,'welcome':startup,'pointer':b.js('return window.mobilePointerLog')}

def seed(b,kind):
    meta=b.js('return mobileWeatherTest.seed(arguments[0],arguments[1])',kind,reference_saves.get(kind))
    time.sleep(.7)
    return meta

def clock(b):
    if os.getenv('WEATHER_EDITION')=='developer':
        if b.js("return document.body.classList.contains('dev-catalog-closed')"): b.tap('#dev-catalog-toggle')
        if b.js("return document.querySelector('#dev-auto').checked"): b.tap('label.dev-auto')
        b.js("const t=DATA.days[0].tasks.find(t=>t.type==='clock'),a=document.querySelector('#dev-action');a.value=t.id;a.dispatchEvent(new Event('change',{bubbles:true}));")
        b.tap('#dev-task')
        if not b.js("return document.body.classList.contains('dev-catalog-closed')"): b.tap('#dev-catalog-toggle')
    else:seed(b,'clock')
    until(lambda:b.js("return !!document.querySelector('.clock-options button')"),10)
    time.sleep(.5)
    geom=b.js('return mobileWeatherTest.bounds()')
    b.shot('clock')
    (OUT/(b.name+'-clock-geometry.json')).write_text(json.dumps(geom,ensure_ascii=False,indent=2))
    tree=b.js("return [...document.querySelector('#challenge').children].map(e=>[e.tagName,e.className,e.offsetHeight,e.textContent.slice(0,50)])")
    answer=b.js("""return [...document.querySelectorAll('.clock-options button,#check')].filter(e=>e.getBoundingClientRect().height).map(e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {button:e.id||e.dataset.option,hit:!!hit&&e.contains(hit),bottom:r.bottom}})""")
    until(lambda:b.js("return document.fonts.status==='loaded'&&!document.querySelector('#scene-toast')?.classList.contains('show')"),10)
    time.sleep(.35)
    before=b.js('return mobileWeatherTest.bounds()');b.shot('clock-ready')
    # Exercise both real controls below the scene and verify their states.
    b.tap('#reading-help-toggle')
    until(lambda:b.js("return document.querySelector('#reading-help-toggle').getAttribute('aria-expanded')==='true'"),3)
    b.tap('#reading-help-toggle');time.sleep(.25)
    b.tap('#scene-zoom')
    until(lambda:b.js("return document.querySelector('#scene-viewport').classList.contains('is-zoomed')"),3)
    b.tap('#scene-zoom');time.sleep(.3)
    b.tap('.clock-options [data-option="0"]')
    until(lambda:b.js("return !!document.querySelector('.clock-options .chosen')"),4)
    time.sleep(.35)
    b.tap('#check')
    until(lambda:b.js("return !!document.querySelector('#next')?.offsetHeight"),4)
    if not all(x['hit'] and x['bottom']<=min(geom['size'][1],b.top['viewport'][1])+1 for x in answer): raise ValueError('Clock controls clipped: '+str(answer)+' '+str(tree))
    hero=geom['hero'];room=geom['boxes']['#scene-viewport']
    if hero['x']<room['x']-1 or hero['x']+hero['w']>room['r']+1 or hero['y']<room['y']-1 or hero['y']+hero['h']>room['b']+1:raise ValueError('Tashi is cropped '+str(hero))
    if geom['overflow']>1 or geom['boxes']['#scene-zoom']['y']<room['b']-1: raise ValueError('Scene overlay or horizontal overflow')
    return {'geometry':geom,'reachable':answer,'content':tree,'ready':before,'answered':b.js("return {feedback:document.querySelector('#feedback')?.innerText||'',next:!!document.querySelector('#next')?.offsetHeight,pointer:window.mobilePointerLog.slice(-3)}")}

def overlays(b):
    b.tap('#personal-bag');until(lambda:b.js("return !!document.querySelector('#inventory-close')?.offsetHeight"),5)
    bag=b.js("""const r=document.querySelector('#scene-viewport').getBoundingClientRect(),dock=document.querySelector('#dialogue-dock').getBoundingClientRect(),c=document.querySelector('#inventory-close'),a=c.getBoundingClientRect();return {sceneBottom:r.bottom,panelTop:dock.y,geometry:[a.top,a.bottom],width:document.documentElement.scrollWidth,visible:innerWidth}""")
    if bag['panelTop']<bag['sceneBottom']-1 or bag['width']>bag['visible']+1:raise ValueError(str(bag))
    b.tap('#inventory-close')
    b.tap('#menu-open');until(lambda:b.js("return !!document.querySelector('#modal[open]')?.offsetHeight"),5)
    menu=b.js("""const m=document.querySelector('#modal'),r=m.getBoundingClientRect(),c=document.querySelector('#modal-close'),a=c?.getBoundingClientRect(),hit=a&&document.elementFromPoint(a.x+a.width/2,a.y+a.height/2);return {x:r.x,y:r.y,r:r.right,b:r.bottom,close:!!(c&&c.contains(hit)),height:innerHeight,width:innerWidth}""")
    if menu['x']< -1 or menu['r']>menu['width']+1 or menu['b']>menu['height']+1 or not menu['close']:raise ValueError(str(menu))
    b.tap('#modal-close');until(lambda:b.js("return !document.querySelector('#modal[open]')"),4)
    measurements={'bag':bag,'menu':menu}
    return measurements

def snapshot(b,label):
    time.sleep(.5)
    state=b.js('return {w:mobileWeatherTest.weather(),scene:GameWorld.frame().scene,geom:mobileWeatherTest.bounds()}')
    state['audio']=[]
    for _ in range(5):
        state['audio'].append(b.js('return mobileWeatherTest.sound()'));time.sleep(.09)
    state['movement']=b.asyncjs('const done=arguments[arguments.length-1];mobileWeatherTest.motion().then(done);')
    if b.name.startswith('chrome-') and not os.getenv('WEATHER_PREVIEW'):
        import base64,wave
        clip=b.asyncjs("const done=arguments[arguments.length-1];mobileWeatherTest.sample(1.7).then(done).catch(()=>done(null))")
        if clip:
            file=OUT/(b.name+'-'+label+'.wav')
            with wave.open(str(file),'wb') as stream:
                stream.setparams((1,2,clip['rate'],0,'NONE','not compressed'));stream.writeframes(base64.b64decode(clip['pcm']))
            state['audioFile']=file.name
    b.shot(label)
    return state

def freeze(b):
    return b.js('return {sound:mobileWeatherTest.sound(),n:mobileWeatherTest.events.length,modal:document.querySelector("dialog[open]")?.id||null}')

def weather(b,kind):
    meta=seed(b,kind)
    until(lambda:b.js("return !!document.querySelector('[data-travel-action=enter]')?.offsetHeight"),7)
    out={'fixture':meta,'street':snapshot(b,kind+'-street')}
    def checkpoint(): (OUT/(b.name+'-'+kind+'.json')).write_text(json.dumps(out,ensure_ascii=False,indent=2))
    checkpoint()
    primary=out['street']['geom']['buttons']
    entry=b.js("const e=document.querySelector('[data-travel-action=enter]'),r=e.getBoundingClientRect();return {y:r.y,b:r.bottom,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}")
    out['entryButton']=entry
    if entry['y']<0 or entry['b']>out['street']['geom']['size'][1]+1 or not entry['hit']:raise ValueError('Entrance needs scrolling '+str(primary))
    b.tap('[data-travel-action=enter]')
    until(lambda:b.js("return GameWorld.frame().scene==='home'"),12)
    out['home']=snapshot(b,kind+'-home');checkpoint()
    b.tap('#hotspots [data-object=door]')
    until(lambda:b.js("return [...document.querySelectorAll('[data-option]')].some(e=>e.offsetHeight)"),10)
    if b.js("return !!document.querySelector('.reply-pager button:first-child:not(:disabled)')?.offsetHeight"): b.tap('.reply-pager button:first-child:not(:disabled)')
    for _ in range(6):
        if b.js("return !!document.querySelector('[data-option=\"0\"]')?.offsetHeight"):break
        if b.js("return !!document.querySelector('.reply-pager button:last-child:not(:disabled)')?.offsetHeight"):
            b.tap('.reply-pager button:last-child:not(:disabled)');time.sleep(.15)
        else: break
    b.tap('[data-option="0"]');b.tap('#check')
    until(lambda:b.js("return !!document.querySelector('#next')?.offsetHeight"),6)
    b.tap('#next')
    until(lambda:b.js("return !!document.querySelector('#hotspots [data-object=map-district-travel]')"),12)
    b.tap('#hotspots [data-object=map-district-travel]');b.tap('#hotspots [data-object=place-street]')
    until(lambda:b.js("return GameWorld.frame().scene==='street'"),12)
    out['streetAgain']=snapshot(b,kind+'-outside-again');checkpoint()
    if kind=='thunderstorm':
        for when in ['scheduled','playing']:
            pattern='v.when-v.now>.16' if when=='scheduled' else 'v.now>v.when+.18&&v.now<v.when+v.duration-.45'
            t=until(lambda:b.js('return mobileWeatherTest.sound().thunder.find(v=>'+pattern+')||null'),48)
            b.tap('#menu-open');time.sleep(.32)
            row={'voice':t,'menu':freeze(b)}
            time.sleep(.9);row['later']=freeze(b)
            row['stops']=b.js("return mobileWeatherTest.events.filter(e=>e.id===arguments[0]&&e.action==='stop')",t['id'])
            out[when]=row;checkpoint();b.shot(kind+'-menu-'+when)
            b.tap('#menu-continue')
    for side in ('street','home','streetAgain'):
        measurement=out[side]
        if measurement['w']['condition']!=kind or not measurement['movement']['changed']:raise ValueError(side+' weather motion or condition '+str(measurement['movement'])+' '+str(measurement['w']))
    def mean(side):return sum(x['rms'] for x in out[side]['audio'])/len(out[side]['audio'])
    if min(mean('street'),mean('streetAgain'))<=0 or mean('home')>=max(mean('street'),mean('streetAgain'))*.75:raise ValueError('Unexpected weather levels')
    if kind=='thunderstorm':
        for k in ('scheduled','playing'):
            if not out[k]['stops'] or out[k]['later']['sound']['rms']>.0001:raise ValueError('Thunder still playing in menu '+k)
    out['touch']=b.js('return window.mobilePointerLog.slice(-12)')
    return out

sizes=[(354,489),(320,568),(390,844),(568,320),(768,1024),(1280,800),(1440,900)] if device=='chrome' else [(354,489),(390,844)]
if os.getenv('WEATHER_ONLY'):
    sizes=sizes[:1]
if os.getenv('WEATHER_EDITION')=='developer':
    # The catalogue immediately creates a synthetic preview. Import genuine
    # player-format saves from an independent normal session into the catalogue.
    import driver as fixture_driver
    target_edition,target_url=fixture_driver.EDITION,fixture_driver.URL
    session=None
    try:
        fixture_driver.EDITION='main';fixture_driver.URL='https://foxsaywawa.tilda.ws/tashi-in-tibet'
        session=Browser(device,354,489);session.entry();session.js(watch)
        session.tap('#start-button')
        until(lambda:session.js("return document.body.classList.contains('in-game')"),15)
        for condition in ('rain','hail','thunderstorm'):
            reference_saves[condition]=session.js("const f=mobileWeatherTest.fixture(arguments[0]);window.foxWeek.validate(structuredClone(f.s));return f",condition)
    finally:
        if session:session.close()
        fixture_driver.EDITION,fixture_driver.URL=target_edition,target_url
for i,(width,height) in enumerate(sizes):
    b=None
    try:
        b=Browser(device,width,height)
        if record(b,'start-'+str(width),lambda:open_game(b))['status']=='passed' and not os.getenv('WEATHER_WELCOME_ONLY'):
            if not os.getenv('WEATHER_ONLY'):
                record(b,'clock-'+str(width),lambda:clock(b))
                if i==0: record(b,'bag-and-menu',lambda:overlays(b))
            if i==0:
                for kind in ['rain','hail','thunderstorm']:
                    record(b,kind,lambda k=kind:weather(b,k))
    except Exception as err:
        print(traceback.format_exc(),flush=True)
        cases.append({'case':'session','size':[width,height],'error':str(err),'status':'failed'})
    finally:
        if b:b.close()
        OUT.mkdir(exist_ok=True)
        (OUT/(device+'-results.json')).write_text(json.dumps(cases,ensure_ascii=False,indent=2))
if any(c.get('status')!='passed' for c in cases): sys.exit(1)
