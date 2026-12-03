from pathlib import Path
from playwright.sync_api import sync_playwright
from driver import OUT,URL,until
class WebKit:
    def __init__(self,device,width=390,height=844):
        self.name='webkit-'+str(width);self.pw=sync_playwright().start()
        self.browser=self.pw.webkit.launch()
        self.context=self.browser.new_context(**{**self.pw.devices['iPhone 13'],'viewport':{'width':width,'height':height},'screen':{'width':width,'height':height},'device_scale_factor':2})
        self.page=self.context.new_page();self.frame=None
        OUT.mkdir(exist_ok=True)
    def entry(self):
        self.page.goto(URL,wait_until='domcontentloaded',timeout=90000)
        el=self.page.locator('#tashi-tilda iframe');el.wait_for(state='attached')
        self.top=el.evaluate("""e=>({url:location.href,src:e.src,viewport:[innerWidth,innerHeight],iframe:Object.values(e.getBoundingClientRect().toJSON()).slice(0,4),overflow:document.documentElement.scrollWidth-innerWidth})""")
        self.frame=el.element_handle().content_frame();self.frame.locator('html:not([data-boot]) #start-button').wait_for(state='visible',timeout=150000)
        self.game=self.js("""return {url:location.href,version:document.querySelector('link[href*="book-style.css"]').getAttribute('href'),agent:navigator.userAgent,size:[innerWidth,innerHeight],touch:navigator.maxTouchPoints,engine:arguments[0]}""",self.browser.version)
        assert self.game['url']==self.top['src']=='https://monsheri12-ui.github.io/tashi-in-tibet/'
        print('EMBED',self.name,self.game,flush=True)
    def js(self,script,*args):
        return self.frame.evaluate('args=>(function(){'+script+'}).apply(null,args)',list(args))
    def asyncjs(self,script,*args):
        return self.frame.evaluate('args=>new Promise(resolve=>(function(){'+script+'}).apply(null,[...args,resolve]))',list(args))
    def tap(self,css):
        self.frame.locator(css).filter(visible=True).first.tap(timeout=13000)
    def shot(self,name):
        path=OUT/(self.name+'-'+name+'.png');self.page.screenshot(path=str(path));return path.name
    def close(self):
        self.browser.close();self.pw.stop()
