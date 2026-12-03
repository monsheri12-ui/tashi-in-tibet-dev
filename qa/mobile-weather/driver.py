import base64,json,os,shutil,subprocess,time
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError

BASE='http://localhost:4457'
ELEMENT='element-6066-11e4-a52e-4f735466cecf'
OUT=Path('mobile-weather-results')
EDITION=os.getenv('WEATHER_EDITION','main')
URL=os.getenv('WEATHER_URL','https://monsheri12-ui.github.io/tashi-in-tibet-dev/' if EDITION=='developer' else 'https://foxsaywawa.tilda.ws/tashi-in-tibet')

def request(method,url,body=None,timeout=120):
    payload=json.dumps(body).encode() if body is not None else None
    req=Request(BASE+url,data=payload,method=method,headers={'Content-Type':'application/json'})
    try:
        with urlopen(req,timeout=timeout) as result:
            return json.load(result)['value']
    except HTTPError as err:
        raise RuntimeError(err.read().decode()[:1300]) from err

def until(fn,limit=40):
    start=time.monotonic()
    while True:
        try:
            value=fn()
            if value:
                return value
        except Exception as err:
            last=str(err)
        if time.monotonic()-start>limit:
            raise TimeoutError('Browser condition not met. '+locals().get('last',''))
        time.sleep(.15)

class Browser:
    def __init__(self,device,width=390,height=844):
        self.device=device
        self.name=device+('-'+str(width) if device=='chrome' else '')
        self.session=None
        OUT.mkdir(exist_ok=True)
        if device=='chrome':
            print('Chrome:',subprocess.check_output(['google-chrome','--version'],text=True).strip(),flush=True)
            binary=shutil.which('chromedriver') or os.path.join(os.environ.get('CHROMEWEBDRIVER',''),'chromedriver')
            command=[binary,'--port=4457']
            ua='Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36'
            options={'args':['--headless=new','--no-sandbox','--disable-dev-shm-usage','--touch-events=enabled','--user-agent='+ua,'--window-size='+str(max(900,width))+','+str(max(950,height))],
                     'mobileEmulation':{'deviceMetrics':{'width':width,'height':height,'pixelRatio':2,'touch':True,'mobile':True},'clientHints':{'platform':'Android','mobile':True},'userAgent':ua}}
            caps={'browserName':'chrome','goog:chromeOptions':options}
        else:
            command=['/usr/bin/safaridriver','-p','4457']
            caps={'browserName':'Safari','platformName':'iOS','safari:useSimulator':True,'safari:deviceUDID':os.environ['WEATHER_SIM_UDID']}
        self.proc=subprocess.Popen(command,stdout=open(OUT/(self.name+'-driver.log'),'w'),stderr=subprocess.STDOUT)
        try:
            until(lambda:request('GET','/status',timeout=3),65)
            caps['pageLoadStrategy']='eager'
            response=request('POST','/session',{'capabilities':{'alwaysMatch':caps}},150)
            self.session=response['sessionId']
            self.capabilities=response['capabilities']
            print('SESSION',self.name,self.capabilities.get('browserVersion'),self.capabilities.get('safari:deviceName'),flush=True)
        except Exception:
            print('Driver process',self.proc.poll(),(OUT/(self.name+'-driver.log')).read_text()[-900:],flush=True)
            self.close()
            raise
    def do(self,method,path,body=None):
        return request(method,'/session/'+self.session+path,body)
    def js(self,script,*args):
        return self.do('POST','/execute/sync',{'script':script,'args':list(args)})
    def asyncjs(self,script,*args):
        return self.do('POST','/execute/async',{'script':script,'args':list(args)})
    def entry(self):
        self.do('POST','/timeouts',{'script':65000,'pageLoad':100000,'implicit':0})
        self.do('POST','/url',{'url':URL})
        if EDITION=='developer':
            self.top=self.js("return {url:location.href,src:location.href,viewport:[innerWidth,innerHeight],overflow:document.documentElement.scrollWidth-innerWidth}")
        else:
            frame=until(lambda:self.js("return document.querySelector('#tashi-tilda iframe')"),75)
            self.top=self.js("const r=arguments[0].getBoundingClientRect();return {url:location.href,src:arguments[0].src,viewport:[innerWidth,innerHeight],iframe:[r.x,r.y,r.width,r.height],overflow:document.documentElement.scrollWidth-innerWidth}",frame)
            assert self.top['src'] in ['https://monsheri12-ui.github.io/tashi-in-tibet/','http://127.0.0.1:8383/game/']
            self.do('POST','/frame',{'id':frame})
        first_ready="document.body.dataset.developerBuild==='separate'" if EDITION=='developer' else "document.querySelector('#start-button')?.getBoundingClientRect().height>0"
        until(lambda:self.js("return !document.documentElement.hasAttribute('data-boot')&&("+first_ready+")"),145)
        self.game=self.js("return {url:location.href,version:document.querySelector('link[href*=\"book-style.css\"]').getAttribute('href'),agent:navigator.userAgent,size:[innerWidth,innerHeight],touch:navigator.maxTouchPoints}")
        assert self.game['url']==self.top['src']
        print('EMBED',self.name,self.top,self.game,flush=True)
    def element(self,css):
        return self.js("return document.querySelector(arguments[0])",css)
    def tap(self,css):
        def target():
            return self.js("""const e=[...document.querySelectorAll(arguments[0])].find(b=>b.getBoundingClientRect().height);if(!e)return null;e.scrollIntoView({block:'nearest',inline:'nearest'});const r=e.getBoundingClientRect();const x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);const hit=document.elementFromPoint(x,y);return e.contains(hit)?{x,y,element:e}:null""",css)
        pt=until(target,12)
        if self.device=='chrome' and self.top['viewport'][0]>=900:
            self.do('POST','/element/'+pt['element'][ELEMENT]+'/click',{})
            return
        if self.device=='chrome':
            self.do('POST','/actions',{'actions':[{'type':'pointer','id':'touch','parameters':{'pointerType':'touch'},'actions':[{'type':'pointerMove','duration':0,'origin':'viewport','x':pt['x'],'y':pt['y']},{'type':'pointerDown','button':0},{'type':'pause','duration':40},{'type':'pointerUp','button':0}]}]})
            self.do('DELETE','/actions')
        else:
            self.do('POST','/element/'+pt['element'][ELEMENT]+'/click',{})
    def shot(self,name):
        file=OUT/(self.name+'-'+name+'.png')
        file.write_bytes(base64.b64decode(self.do('GET','/screenshot')))
        return file.name
    def close(self):
        try:
            if self.session:
                self.do('DELETE','')
        finally:
            self.proc.terminate()
            self.proc.wait(timeout=12)
