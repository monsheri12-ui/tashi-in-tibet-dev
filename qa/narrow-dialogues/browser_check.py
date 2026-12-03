"""Touch-browser checks on the two public game URLs, using disposable contexts."""
import json,os,re,time,traceback,subprocess,tempfile
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
dest=Path('dialogue-results');dest.mkdir(exist_ok=True)
engine=os.environ['DIALOGUE_ENGINE'];ed=os.environ['DIALOGUE_EDITION'];preview=os.getenv('DIALOGUE_PREVIEW')=='1'
site='https://monsheri12-ui.github.io/tashi-in-tibet'+('-dev' if ed=='developer' else '')+'/'
entry=site if ed=='developer' else 'https://foxsaywawa.tilda.ws/tashi-in-tibet'
hook=(root/'lab-hook.js').read_text().replace('/*RESET*/',(root/'reset.js').read_text()).encode()
output=[];faults=[]
def record(name,fn):
 try:v=fn();output.append(dict(name=name,passed=True,result=v));print('PASS',name,flush=True)
 except Exception as err:
  output.append(dict(name=name,passed=False,error=str(err)[:650],trace=traceback.format_exc()[-1100:]));print('FAIL',name,str(err)[:190],flush=True)
  try:page.screenshot(path=dest/(name+'-failure.png'),timeout=4000)
  except Exception:pass
 (dest/'results.json').write_text(json.dumps({'engine':engine,'edition':ed,'preview':preview,'origin':entry,'cases':output,'pageErrors':faults},ensure_ascii=False))
def verify(ok,msg):
 if not ok:raise AssertionError(msg)
def shot(name):page.screenshot(path=dest/(name+'.png'),timeout=12000)
def js(expr,*a):return frame.evaluate(expr,*a)
def settled():frame.wait_for_timeout(170)
def hit(selector):
 return js("""s=>{const b=document.querySelector(s);if(!b)return false;const r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.y>=0&&r.bottom<=Math.min(innerHeight,document.querySelector('#game-app').hidden?innerHeight:document.querySelector('#game-app').getBoundingClientRect().bottom)+1&&r.width>=1&&r.height>=1&&hit&&b.contains(hit);}""",selector)
def btn(s):return frame.locator(s).first
def tap(s):
 verify(hit(s),'Button clipped or covered '+s);btn(s).tap(timeout=4000)
def inside(q,parent):
 return js("""([q,p])=>{const a=document.querySelector(q).getBoundingClientRect(),b=document.querySelector(p).getBoundingClientRect();return a.width>0&&a.height>0&&a.x>=b.x-1&&a.y>=b.y-1&&a.right<=b.right+1&&a.bottom<=b.bottom+1}""",[q,parent])
def handler(route):
 url=urlparse(route.request.url);name=url.path.rsplit('/',1)[-1]
 if name=='game-29.js' or preview and name in {'game-08.js','game-09.js','game-16.js','journey-layout.css'}:
  response=route.fetch(timeout=100000);data=response.body()
  if name=='game-29.js':
   where=data.rindex(b'})();');data=data[:where]+hook+b'\n'+data[where:]
  else:
   rel='assets/'+('js/' if name.endswith('.js') else '')+name
   with tempfile.TemporaryDirectory() as temp:
    target=Path(temp)/rel;target.parent.mkdir(parents=True);target.write_bytes(data)
    subprocess.run(['git','apply','--unidiff-zero','--whitespace=nowarn','--include='+rel,str(root/'preview.patch')],cwd=temp,check=True);data=target.read_bytes()
  route.fulfill(response=response,body=data)
 else:route.continue_()
def start():
 global frame
 page.goto(entry,wait_until='domcontentloaded',timeout=110000)
 if ed=='main':
  page.locator('iframe[src*="tashi-in-tibet"]').first.wait_for(state='attached',timeout=70000)
  inner=page.locator('iframe[src*="tashi-in-tibet"]').first.element_handle();frame=inner.content_frame()
 else:frame=page.main_frame
 frame.wait_for_function("() => !!window.narrowQA && !document.documentElement.hasAttribute('data-boot')",timeout=110000)
 if ed=='main':
  btn('#start-button').wait_for(state='visible');shot('menu-354');verify(inside('#welcome-fox','.welcome-hero'),'Welcome fox cropped');tap('#start-button')
 else:
  frame.wait_for_function("() => document.body.dataset.developerBuild==='separate'",timeout=50000)
  if not js("document.body.classList.contains('dev-catalog-closed')"):btn('#dev-catalog-toggle').tap()
 settled();verify(inside('#mascot','.brand-mark'),'HUD fox cropped')
 actual=js("document.querySelector('link[href*=journey-layout]').href");expect=('dev-1.0.6.' if ed=='developer' else '1.0.8.')+('13' if preview else '14')
 verify(expect in actual,actual);return {'entry':page.url,'frame':frame.url,'style':actual}
def lesson(id):js("id=>narrowQA.start(id,'immersed')",id);settled()
def npc(id):js("id=>narrowQA.npc(id,'immersed')",id);settled()
def geo():
 return js("""()=>{const rect=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.right,r.bottom]},vp=rect(document.querySelector('#scene-viewport')),wr=rect(document.querySelector('#world')),f=narrowQA.frame().hero,w=wr[2]-wr[0],h=wr[3]-wr[1],hero=[wr[0]+f.x*w,wr[1]+f.y*h,wr[0]+(f.x+f.width)*w,wr[1]+(f.y+f.height)*h];return {hero,vp,visible:hero[0]>=vp[0]-1&&hero[1]>=vp[1]-1&&hero[2]<=vp[2]+1&&hero[3]<=vp[3]+1,width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,dock:rect(document.querySelector('#dialogue-dock'))}}""")
def playfield():
 g=geo();verify(g['visible'] and g['vp'][3]<=g['dock'][1]+1 and g['overflow']<=1,g);return g
def reach(sel):
 for attempt in range(2):
  if hit(sel):return
  arrow='#answer-previous' if attempt==0 else '#answer-more'
  for n in range(65):
   if hit(sel):return
   if not btn(arrow).is_visible() or not btn(arrow).is_enabled():break
   tap(arrow);frame.wait_for_timeout(18)
 raise AssertionError('No whole actionable page for '+sel)
def solve_film():
 js("narrowQA.film()");settled();g=playfield();choose=js("narrowQA.profile().correct[0]");wrong=js("()=>Array.from(document.querySelectorAll('[data-option]')).map(b=>+b.dataset.option).find(i=>!narrowQA.profile().correct.includes(i))")
 verify(hit('#answer-confirm'),'Check unavailable');reach('[data-option="'+str(wrong)+'"]');tap('[data-option="'+str(wrong)+'"]');tap('#answer-confirm');settled();verify(not js('narrowQA.profile().passed'),'Wrong answer passed')
 reach('[data-option="'+str(choose)+'"]');tap('[data-option="'+str(choose)+'"]');tap('#answer-confirm');settled();verify(js('narrowQA.profile().passed'),'Correct answer failed');return g
def bowl(size):
 page.set_viewport_size({'width':size[0],'height':size[1]});lesson('d1-clock');js("narrowQA.need('water')");btn('#pet-request').wait_for(state='visible',timeout=4000);settled()
 verify(hit('#pet-request'),'Bowl unreachable');g=playfield();below=js("(()=>{const s=document.querySelector('#scene-viewport').getBoundingClientRect().bottom;return ['#scene-zoom','#pet-request','#reading-help-toggle'].every(k=>document.querySelector(k).getBoundingClientRect().top>=s-1)})()");verify(below,'Toolbar overlays artwork')
 target=btn('#hotspots [data-object=usha]');target.focus();settled();verify(js("document.querySelector('#scene-caption-line #object-tooltip')?.hidden===false"),'Object caption not in strip')
 verify(js("document.querySelector('#object-tooltip').getBoundingClientRect().top>=document.querySelector('#scene-viewport').getBoundingClientRect().bottom-1"),'Speech covers canvas');shot('bowl-caption-'+str(size[0]))
 btn('#scene-zoom').focus();verify(not js("document.querySelector('#scene-zoom').hasAttribute('title')"),'Native duplicate');tap('#scene-zoom');settled();playfield();tap('#scene-zoom');settled()
 for i in range(4):verify(hit('[data-option="'+str(i)+'"]'),'Clock answer clipped '+str(i))
 verify(hit('#check'),'Clock submit clipped');tap('#pet-request');settled();verify(js("narrowQA.profile().panel==='usha'"),'Bowl failed to open the dog dialogue')
 lesson('d6-11');settled();verify(not btn('#pet-request').is_visible(),'Water request followed to the bus stop');return g
def story(id):
 npc(id);g=playfield()
 if btn('#modal[data-page-dialogue]').is_visible():
  top=js("document.querySelector('#modal').getBoundingClientRect().top");verify(top>=g['vp'][3]-2,'Dialogue covers scene')
 if btn('#answer-confirm').is_visible():verify(hit('#answer-confirm'),'Unreachable primary')
 if btn('#question-page').is_visible():
  tap('#question-page');settled();tap('#question-page');settled()
 shot('dialogue-'+id);return g
def restore():
 page.set_viewport_size({'width':390,'height':844});lesson('everyday-film-choice-choose');target='[data-option="0"]';reach(target);tap(target);value=js('narrowQA.profile().choice')
 page.set_viewport_size({'width':1280,'height':800});settled();verify(not btn('#answer-pages').is_visible(),'Mobile footer on desktop');verify(js('narrowQA.profile().choice')==value,'Selection changed')
 page.set_viewport_size({'width':320,'height':568})
 until=time.monotonic()+3
 while time.monotonic()<until and not (hit('#answer-confirm') and hit('#answer-more')):frame.wait_for_timeout(65)
 verify(js('narrowQA.profile().choice')==value,'Selected option changed after rotation')
 if not (hit('#answer-confirm') and hit('#answer-more')):
  raise AssertionError(js("""()=>({window:[innerWidth,innerHeight],app:document.querySelector('#game-app').getBoundingClientRect().toJSON(),reader:document.querySelector('#game-shell').hasAttribute('data-page-reader'),scroll:[document.querySelector('#dialogue-scroll').clientHeight,document.querySelector('#dialogue-scroll').scrollHeight],footer:['#answer-confirm','#answer-more','#answer-pages'].map(s=>{const el=document.querySelector(s),r=el.getBoundingClientRect();return [s,el.hidden,r.y,r.bottom,document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.id]})})"""))
 reach('[data-option="1"]');verify(js('narrowQA.profile().choice')==value,'Paging changed selection');return value
def public_start():
 global page,frame
 plain=browser.new_context(viewport={'width':354,'height':489},is_mobile=True,has_touch=True,device_scale_factor=2,locale='ru-RU')
 page=plain.new_page();page.on('pageerror',lambda e:faults.append(str(e)))
 page.goto(entry,wait_until='domcontentloaded',timeout=110000)
 if ed=='main':
  target=page.locator('iframe[src*="tashi-in-tibet"]').first;target.wait_for(state='attached',timeout=70000)
  frame=target.element_handle().content_frame()
 else:frame=page.main_frame
 frame.wait_for_function("()=>!document.documentElement.hasAttribute('data-boot')&&document.querySelector('#game-app')",timeout=110000)
 verify(js("typeof narrowQA==='undefined'"),'Fixture present in public build')
 if ed=='main':
  btn('#start-button').wait_for(state='visible');verify(inside('#welcome-fox','.welcome-hero'),'Welcome illustration is clipped');tap('#start-button')
 else:
  frame.wait_for_function("()=>document.body.dataset.developerBuild==='separate'",timeout=55000)
  if not js("document.body.classList.contains('dev-catalog-closed')"):btn('#dev-catalog-toggle').tap()
 btn('#menu-open').wait_for(state='visible');settled();verify(inside('#mascot','.brand-mark'),'Game logo is clipped')
 tap('#menu-open');btn('#modal[open]').wait_for(state='visible');tap('#modal-close');btn('#modal[open]').wait_for(state='hidden')
 verify(js("document.querySelector('#scene-viewport').getBoundingClientRect().height>0"),'No scene after closing menu')
 shot('public-entry');return {'frame':frame.url,'ordinaryLaunch':True,'style':js("document.querySelector('link[href*=journey-layout]').href")}
with sync_playwright() as pw:
 browser=(pw.chromium if engine=='chrome' else pw.webkit).launch(args=['--no-sandbox'] if engine=='chrome' else [])
 context=browser.new_context(viewport={'width':354,'height':489},is_mobile=True,has_touch=True,device_scale_factor=2,locale='ru-RU')
 context.route('**/*',handler);page=context.new_page();page.on('pageerror',lambda e:faults.append(str(e)))
 record('launch',start)
 if output[0]['passed']:
  for size in [(354,489),(320,568),(390,844),(568,320)]:record('bowl-'+str(size[0]),lambda size=size:bowl(size))
  page.set_viewport_size({'width':354,'height':489});record('wrong-and-correct',solve_film)
  for name in ['school-topic','resident-reply','regional-story','cinema-shows','shop-bookstore','doctor-question','police-question','phrase-quiz']:record(name,lambda name=name:story(name))
  record('keep-selection-on-resize',restore)
 if not preview:record('public-start-and-menu',public_start)
 browser.close()
raise SystemExit(1 if any(not r['passed'] for r in output) or faults else 0)
