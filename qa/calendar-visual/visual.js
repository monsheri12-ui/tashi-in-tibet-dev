const params=new URLSearchParams(location.search);
const edition=params.get('edition')==='dev'?'game-developer':'game';
const build=params.get('build')==='before'?'before':'tested';
const suite=params.get('suite')||'seasons';
const run=[build,edition,suite,params.get('width')||'1280',params.get('mode')||'supported'].join('-');
const iframe=document.querySelector('iframe'),output=document.querySelector('output');
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const view=()=>iframe.contentWindow;
const doc=()=>iframe.contentDocument;

async function until(check, timeout=30000) {
  const start=performance.now();
  for (;;) {
    if (check()) return;
    if (performance.now()-start>timeout) throw Error('Истекло ожидание · '+output.textContent);
    await pause(60);
  }
}

async function save(id, record) {
  const body=JSON.stringify(record);
  for(let attempt=0; attempt<4; attempt++){
    try{
      const reply=await fetch('/record/'+run+'/'+id,{method:'POST',body});
      if(reply.ok)return;
    }catch{}
    await pause(100+attempt*100);
  }
  throw Error('Отчёт не записался · '+id);
}

function capture() {
  const viewport=doc().querySelector('#scene-viewport').getBoundingClientRect();
  const art=document.createElement('canvas');
  if(viewport.width<20||viewport.height<20) throw Error('Игровое поле не видно');
  art.width=Math.min(700,Math.round(viewport.width));
  art.height=Math.round(art.width*viewport.height/viewport.width);
  const ctx=art.getContext('2d',{willReadFrequently:true});
  const ratio=art.width/viewport.width;
  ctx.scale(ratio,ratio);
  ctx.fillStyle='#f1e4cb';
  ctx.fillRect(0,0,viewport.width,viewport.height);
  for (const id of ['world-backdrop','canvas','world-weather']) {
    const layer=doc().getElementById(id);
    if(!layer?.width||!layer.getClientRects().length)continue;
    const box=layer.getBoundingClientRect();
    ctx.drawImage(layer,box.left-viewport.left,box.top-viewport.top,box.width,box.height);
  }
  const rgba=ctx.getImageData(0,0,art.width,art.height).data;
  let low=255, high=0, sum=0, count=0;
  for(let i=0;i<rgba.length;i+=96){
    const level=(rgba[i]+rgba[i+1]+rgba[i+2])/3;
    low=Math.min(low,level);
    high=Math.max(high,level);
    sum+=level;
    count++;
  }
  return {image:art.toDataURL('image/jpeg',.83),luminance:[Math.round(low),Math.round(high),Math.round(sum/count)],
    viewport:[viewport.width,viewport.height]};
}

async function scenery(qa) {
  const seasons={autumn:'2026-10-05',winter:'2027-01-15',spring:'2027-04-15',summer:'2027-07-15'};
  const groups=params.get('only')?.split(',');
  const locations=groups?qa.locations.filter(row=>groups.includes(row.id)):qa.locations;
  const errors=[],records=[];
  for (const [season,date] of Object.entries(seasons)) {
    for (const row of locations) {
      const label=season+'-'+row.id;
      output.textContent=label;
      try {
        const rendered=qa.set(row,date,840);
        await until(()=>qa.ready(),10000);
        await pause(150);
        const sample=capture(), frame=qa.snapshot().frame;
        if(sample.luminance[1]-sample.luminance[0]<35) throw Error('Почти одноцветный кадр');
        records.push({label,rendered,frame,viewport:sample.viewport});
        await save(label,{row,rendered,frame,...sample});
      } catch(error) {
        errors.push({label,message:String(error)});
      }
    }
  }
  return {total:records.length,locations:locations.length,errors,records};
}

async function weather(qa) {
  const out=[];
  const scenes=['busstop','park','home'];
  const dates=['2026-10-05','2027-01-15','2027-04-15','2027-07-15'];
  for (const date of dates) {
    for (const scene of scenes) {
      for (const minute of [440,840,1110]) {
        const row=qa.locations.find(row=>row.id===scene);
        const id=[scene,date,minute].join('-');
        output.textContent=id;
        const settings=qa.set(row,date,minute);
        await until(()=>qa.ready());
        await pause(180);
        const sample=capture();
        const state=qa.snapshot();
        await save(id,{...sample,settings,state});
        out.push({id,condition:settings.condition,caption:state.visibleCondition,overflow:state.horizontalOverflow});
      }
    }
  }
  const a=qa.set(qa.locations.find(row=>row.id==='busstop'),'2026-10-05',440);
  await until(()=>qa.ready());
  const fog1=capture();
  await pause(930);
  const fog2=capture();
  const fogMoves=fog1.image!==fog2.image;
  const samples=[];
  for (const [condition,{date,minute}] of Object.entries(qa.weatherSamples())) {
    const row=qa.locations.find(row=>row.id==='busstop');
    qa.set(row,date,minute);
    await until(()=>qa.ready());
    await pause(170);
    const first=capture(), state=qa.snapshot();
    await save('weather-'+condition,{...first,state,condition,date,minute});
    await pause(650);
    const second=capture();
    samples.push({condition,date,minute,label:state.visibleCondition,moves:first.image!==second.image});
  }
  return {out,fogMoves,expectedFog:a.condition==='fog',samples};
}

async function transport(qa) {
  const stages=[];
  for (const wallet of [1000,10,0]) {
    const model=qa.travel(wallet);
    const frameDoc=doc();
    const exit=frameDoc.querySelector('[data-travel-action=exit]');
    if(exit)exit.click();
    await until(()=>frameDoc.querySelectorAll('.travel-modes button').length===4);
    await pause(160);
    const report=qa.snapshot();
    stages.push({wallet,model,...report});
    await save('transport-'+wallet,{wallet,model,...report,...capture()});
  }
  return stages;
}

async function motions(qa) {
  const frames=[];
  const date='2026-10-05';
  const setScene=async (scene, minute=840)=>{
    qa.set(qa.locations.find(row=>row.id===scene),date,minute);
    await until(()=>qa.ready());
    await pause(160);
  };
  const photo=async id=>{
    const shot=capture(), pose=qa.snapshot();
    await save(id,{...shot,pose});
    frames.push({id,hero:pose.frame.hero,location:pose.frame.scene});
    return shot.image;
  };
  await setScene('home');
  const petBefore=qa.petState();
  const pathStart=qa.snapshot().frame.hero;
  await photo('walk-before');
  qa.approach('plant');
  await pause(275);
  await photo('walk-in-motion');
  await pause(1900);
  await photo('walk-after');
  const pathEnd=qa.snapshot().frame.hero;
  const petStationary=qa.petState().serial===petBefore.serial;
  await setScene('bathroom');
  await photo('bathroom-standing');
  if (qa.hotspots().includes('sink')) qa.approach('sink');
  await pause(1200);
  await photo('bathroom-near-sink');
  await setScene('cinema',870);
  await photo('cinema-before');
  qa.cashier();
  await until(()=>doc().querySelector('[data-cinema-request]'));
  doc().querySelector('[data-cinema-request]').click();
  await until(()=>doc().querySelector('[data-cinema-show]:not(:disabled)'));
  doc().querySelector('[data-cinema-show]:not(:disabled)').click();
  await until(()=>doc().querySelector('[data-cinema-receipt]'));
  const cinema=[];
  for(const delay of [200,380,400,450,520,450]){
    await pause(delay);
    cinema.push(await photo('ticket-'+cinema.length));
  }
  const cinemaTickets=qa.cinemaTickets();
  await setScene('home');
  await photo('usha-before');
  qa.openUsha();
  const dog=doc().querySelector('[data-usha-action=water]');
  let dogAction=false;
  if(dog){
    dog.click();
    const answer=qa.ushaAnswer();
    const button=doc().querySelector('[data-usha-option="'+CSS.escape(answer||'')+'"]');
    if(button){
      button.click();
      dogAction=true;
      for(const delay of [210,470,620,720]){
        await pause(delay);
        await photo('usha-'+frames.length);
      }
    }
  }
  return {frames,pathStart,pathEnd,petStationary,cinemaTickets,cinemaFrames:new Set(cinema).size,dogAction};
}

async function animals(qa) {
  const room=qa.locations.find(place=>place.id==='home');
  qa.set(room,'2026-10-05',510);
  await until(()=>qa.ready());
  qa.expectDrinking();
  await until(()=>qa.petState().activity==='drink',10000);
  const dog=[];
  for (const delay of [250,900,850,850,650]) {
    await pause(delay);
    const pet=qa.petState(),shot=capture();
    await save('drink-'+dog.length,{pet,...shot});
    dog.push(pet.activity);
  }
  const cat=[];
  for (const previewCatFrame of [0,500,960,1100,1818,1857,1900]) {
    qa.set(room,'2026-10-05',510,{previewCatFrame});
    await pause(240);
    const picture=capture();
    await save('cat-'+previewCatFrame,{previewCatFrame,...picture});
    cat.push(previewCatFrame);
  }
  return {dog,cat};
}

async function runSuite() {
  const messages=[];
  let data,error;
  try {
    iframe.width=params.get('width')||1280;
    iframe.height=params.get('height')||800;
    iframe.src='/'+build+'/'+edition+'/index.html?visual=1';
    await until(()=>view().seasonAudit&&!doc().documentElement.hasAttribute('data-boot'),90000);
    if(edition==='game-developer') await until(()=>doc().body.dataset.developerBuild==='separate',90000);
    view().addEventListener('error',event=>messages.push(event.message));
    const qa=view().seasonAudit;
    await qa.assets();
    qa.prepare(params.get('mode')||'supported');
    data=await ({seasons:scenery,weather,transport,motions,animals}[suite])(qa);
  } catch(failure) {
    error=failure.stack||String(failure);
  }
  const result={build,edition,suite,viewport:[+iframe.width,+iframe.height],data,error,messages};
  await save('done',result);
  output.textContent=error?'Проверка остановилась':'Снимки и результаты сохранены';
  output.dataset.done='true';
}
runSuite();
