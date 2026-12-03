/* Browser-side observations. The game retains its own renderer, clock, audio
   destination, route handlers, and language validation throughout the test. */
(() => {
  if (window.mobileWeatherTest) return;
  const q = s => document.querySelector(s);
  const meters = [], events = [], voices = new Map();
  let initial, last, serial = 0;
  const getWeather = GameWeather.context;
  GameWeather.context = function (state, ...args) {
    if (!initial) initial = JSON.parse(JSON.stringify(state));
    return getWeather.call(this, state, ...args);
  };
  const wet = GameWeather.wetness;
  GameWeather.wetness = function (state, ...args) {
    if (!initial) initial = JSON.parse(JSON.stringify(state));
    return wet.call(this, state, ...args);
  };
  const present = GameWeatherAudio.present;
  GameWeatherAudio.present = function (owner,scene,view,c,f) {
    last={owner,scene,view,condition:c.condition,frame:f,flash:GameStorm.flash(f)};
    return present.apply(this, arguments);
  };
  const connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(dest,...other) {
    const result=connect.call(this,dest,...other);
    if(dest===this.context.destination && this.context.constructor.name!=='OfflineAudioContext'){
      const meter=this.context.createAnalyser();
      meter.fftSize=2048;
      connect.call(this,meter); meters.push(meter);
    }
    return result;
  };
  const start=AudioBufferSourceNode.prototype.start,stop=AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.start=function(when,...rest) {
    const result=when===undefined?start.call(this):start.call(this,when,...rest);
    const id=++serial,time=this.context.currentTime;
    voices.set(this,{id,when:when||time,duration:this.buffer?.duration,loop:this.loop});
    events.push({id,action:'start',when:when||time,time,duration:this.buffer?.duration,loop:this.loop});
    return result;
  };
  AudioBufferSourceNode.prototype.stop=function(...args) {
    const v=voices.get(this);
    if(v) {events.push({...v,action:'stop',time:this.context.currentTime});voices.delete(this);}
    return stop.apply(this,args);
  };
  function sound(){
    let energy=0;
    for(const m of meters){const a=new Float32Array(m.fftSize);m.getFloatTimeDomainData(a);energy+=a.reduce((s,x)=>s+x*x,0)/a.length;}
    const thunder=[];
    for(const [node,v] of voices){const now=node.context.currentTime;if(!v.loop&&v.duration>=3.9&&now<v.when+v.duration)thunder.push({...v,now});}
    return {rms:Math.sqrt(energy),thunder,contexts:[...new Set(meters.map(m=>m.context.state))]};
  }
  function rect(el){
    if(!el)return null;
    const r=el.getBoundingClientRect();
    if(!r.width||!r.height)return null;
    return {x:r.x,y:r.y,w:r.width,h:r.height,r:r.right,b:r.bottom};
  }
  function bounds(){
    const selectors=['.game-hud','#personal-bag','#menu-open','#scene-viewport','#scene-zoom','#world','#reading-dial','.clock-question','#panel-objective','#dialogue-dock','.dialogue-bar','#dialogue-scroll','#challenge','#check','#next','#modal[open]','#modal-close','#menu-continue','#reading-help-toggle'];
    const boxes=Object.fromEntries(selectors.map(s=>[s,rect(q(s))]));
    const buttons=[...document.querySelectorAll('.clock-options button:not([hidden]),#challenge button[data-travel-action],#dialogue-actions [data-travel-action]')].map(el=>({text:el.textContent.trim().slice(0,49),...rect(el)})).filter(e=>e.w);
    const wf=GameWorld.frame(),world=rect(q('#world')),hero=wf.hero;
    const projected=world?{x:world.x+hero.x*world.w,y:world.y+hero.y*world.h,w:hero.width*world.w,h:hero.height*world.h}:null;
    const sc=q('#dialogue-scroll');
    return {size:[innerWidth,innerHeight],visible:[visualViewport?.width,visualViewport?.height],overflow:document.documentElement.scrollWidth-innerWidth,scene:wf.scene,task:q('#game-shell').dataset.taskType,boxes,buttons,hero:projected,scroll:[sc.scrollTop,sc.clientHeight,sc.scrollHeight],zoomHost:q('#scene-zoom').parentElement.parentElement.className,dialog:q('dialog[open]')?.id||null,lang:document.documentElement.className};
  }
  function fresh(){
    if(initial)return JSON.parse(JSON.stringify(initial));
    try{const save=JSON.parse(localStorage.getItem('tibetan-fox-working-week-v1'));if(save?.pacing)return save;}catch{}
    throw Error('No initialized game state');
  }
  function fixture(kind){
    const s=fresh();s.introSeen=true;s.prologueRevision=2;s.day=0;s.visit=null;s.pausedVisit=null;
    s.immersion=kind==='clock'?'immersed':'supported';
    s.cursors.fill(0);s.cursors[0]=kind==='clock'?1:3;
    s.done=DATA.days[0].tasks.slice(0,s.cursors[0]).map(t=>t.id);s.skipped=[];
    s.lifestyle.completed=s.done.slice();s.lifestyle.skipped=[];
    s.pacing=GameDaytime.create(DATA);s.travel=GameTravel.create(kind==='clock'?'home':'street');
    if(kind==='clock')return {s,meta:{kind}};
    const at={rain:825,hail:905,thunderstorm:855}[kind];s.pacing.days[0].minute=at;
    let c;
    for(s.lifestyle.week=0;s.lifestyle.week<5200;s.lifestyle.week++){
      c=getWeather.call(GameWeather,s,DATA);
      if(c.condition===kind&&GameWeather.forDate(c.calendarDate,at+3).condition===kind)break;
    }
    if(c.condition!==kind)throw Error('No natural date for '+kind);
    GameWeather.record(s.weatherScene,c,{gear:c.thermalGear,umbrella:c.raining});
    // Build a normal, restorable save on the pavement outside Tashi's home.
    GameTravel.begin(s.travel,DATA,'home',at-35,{kind:'location'});
    const t=s.travel.trip;
    GameTravel.act(s.travel,DATA,'mode','walk',at-35);
    while(t.stage==='directions') GameTravel.act(s.travel,DATA,'direction',['straight',GameTravel.route(DATA,t.origin,t.destination).direction,'destination'][t.directionIndex],at-35);
    GameTravel.act(s.travel,DATA,'walk','',at-35);
    if(t.stage!=='enter')throw Error('Invalid entrance fixture '+t.stage);
    return {s,meta:{kind,date:c.calendarDate,time:c.worldTime,stage:t.stage}};
  }
  function seed(kind,prepared){
    const {s,meta}=prepared||fixture(kind),input=q('#import-file'),transfer=new DataTransfer();
    window.foxWeek.validate(JSON.parse(JSON.stringify(s)));
    transfer.items.add(new File([JSON.stringify(s)],'mobile-test.json',{type:'application/json'}));
    input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));
    return meta;
  }
  function pixels(){
    const main=q('#canvas'),out=q('#world-weather'),home=GameWorld.frame().scene==='home';
    const fieldVisible=!!out?.getClientRects().length&&out.parentElement.hasAttribute('data-extended-room');
    const cv=home||!fieldVisible?main:out;
    if(!cv?.width||!cv.height)return null;
    // Check the painted glass inside the house, away from all animated actors.
    const tmp=document.createElement('canvas');tmp.width=190;tmp.height=100;
    const g=tmp.getContext('2d',{willReadFrequently:true});
    if(home)g.drawImage(cv,cv.width*.24,cv.height*.075,cv.width*.15,cv.height*.23,0,0,190,100);
    else if(fieldVisible)g.drawImage(cv,0,0,190,100);
    // In a street that fills the viewport the particles are drawn on the
    // primary canvas. Use the static upper facade, outside the NPC paths.
    else g.drawImage(cv,cv.width*.60,cv.height*.04,cv.width*.34,cv.height*.27,0,0,190,100);
    return g.getImageData(0,0,190,100).data;
  }
  async function motion(){
    const a=pixels();await new Promise(r=>setTimeout(r,450));const b=pixels();if(!a||!b)return {changed:0,ink:0};
    let changed=0,ink=0;for(let i=0;i<a.length;i+=4){if(Math.max(...[0,1,2,3].map(k=>Math.abs(a[i+k]-b[i+k])))>2)changed++;if(a[i+3]>2)ink++;}
    return {changed,ink,surface:q('#world-weather')?.getClientRects().length?'extended':GameWorld.frame().scene==='home'?'window':'main'};
  }
  async function sample(seconds){
    const ctx=meters.find(m=>m.context.state==='running')?.context;
    if(!ctx)return null;
    const count=Math.round(seconds*ctx.sampleRate),pcm=new Int16Array(count);
    const processor=ctx.createScriptProcessor(2048,1,1),sink=ctx.createGain();sink.gain.value=0;
    const inputs=meters.filter(m=>m.context===ctx);
    inputs.forEach(m=>connect.call(m,processor));connect.call(processor,sink);connect.call(sink,ctx.destination);
    try{
      await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error('Audio capture timed out')),seconds*1000+4000);let offset=0;
        processor.onaudioprocess=event=>{
          const a=event.inputBuffer.getChannelData(0);
          for(let i=0;i<a.length&&offset<count;i++)pcm[offset++]=Math.max(-32768,Math.min(32767,Math.round(a[i]*32768)));
          if(offset===count){clearTimeout(timeout);resolve();}
        };
      });
    }finally{processor.onaudioprocess=null;inputs.forEach(m=>m.disconnect(processor));processor.disconnect();sink.disconnect();}
    const bytes=new Uint8Array(pcm.buffer);let string='';
    for(let i=0;i<bytes.length;i+=8192)string+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return {rate:ctx.sampleRate,pcm:btoa(string)};
  }
  const taps=[];
  document.addEventListener('click',ev=>{if(ev.isTrusted)taps.push((ev.target.closest('button')?.id||ev.target.closest('button')?.dataset.object||ev.target.tagName));},true);
  window.mobileWeatherTest={seed,fixture,bounds,sound,events,taps,motion,sample,weather:()=>last};
})();
