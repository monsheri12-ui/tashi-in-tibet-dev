const params=new URLSearchParams(location.search);
const frame=document.querySelector('iframe'),screen=document.querySelector('output');
const build=params.get('build')==='before'?'before':'tested';
const run=params.get('run')||('week-'+build);
const stay=params.get('resume')==='1';
const weeks=Number(params.get('weeks')||'4');
const key='tibetan-fox-working-week-v1';
const trace={build,run,weeks,days:[],steps:[],reloads:[],resolved:[],attempted:[],boundaries:[],formats:[],assignments:{}};
const reloadedWeeks=new Set();
let reloadedIntro=false,controlsChanged=0,previousStatus='',lastUpload=0;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const doc=()=>frame.contentDocument;
const win=()=>frame.contentWindow;
const observe=()=>win().tashiReleaseReadback();
const source=()=>'/'+build+'/game/index.html?learn=1';
const live=el=>el&&!el.disabled&&!!el.getClientRects().length&&!el.closest('[hidden]');
const elements=sel=>Array.from(doc().querySelectorAll(sel)).filter(live);
const first=sel=>elements(sel)[0];
const attr=(name,value)=>'['+name+'="'+CSS.escape(String(value))+'"]';
const TAP=async selector=>{
 const button=first(selector);if(!button)return false;
 if(button.closest('#hotspots')){
  const bounds=button.getBoundingClientRect();
  button.dispatchEvent(new (win().MouseEvent)('click',{
   bubbles:true,cancelable:true,detail:1,clientX:bounds.x+bounds.width/2,clientY:bounds.y+bounds.height/2
  }));
 }else button.click();
 await wait(12);return true;
};
const inspectButtons=()=>elements('.street-walk-view button,.vehicle-ride-view button,#challenge button,#challenge input,#challenge select,#dialogue-actions button,#modal[open] button')
 .slice(0,65).map(e=>({tag:e.tagName,id:e.id,attrs:Object.fromEntries([...e.attributes].filter(a=>a.name.startsWith('data-')).map(a=>[a.name,a.value])),text:e.textContent.trim().slice(0,85)}));
async function upload(){
 const data=JSON.stringify(trace);
 try{
  const response=await fetch('/report/'+run,{method:'POST',body:data});
  if(!response.ok)throw Error('HTTP '+response.status);
 }catch(error){
  trace.reportErrors=(trace.reportErrors||0)+1;
  try{await fetch('/report/'+run,{method:'POST',body:JSON.stringify(trace)});}catch{}
 }
}
async function ready(){
 for(let i=0;i<1050;i++){if(win().tashiReleaseReadback&&!doc().documentElement?.hasAttribute('data-boot')&&first('#start-button'))return;await wait(100);}
 throw Error('Игра не загрузилась');
}
async function start(){
 frame.src=source();
 await ready();
 await TAP('[data-start-mode=supported]');await TAP('#start-button');
}
const ignore=new Set(['back','cancel','return-home','directory','map']);
async function travel(snapshot){
 const walking=snapshot.walking,ride=snapshot.ride;
 if(walking){
  if(walking.animating){await wait(16);return true;}
  if(walking.complete&&await TAP('.street-walk-door'))return true;
  return TAP(attr('data-street-move',walking.complete?'right':['forward','right','right','left'][walking.turn]));
 }
 if(ride){
  if(ride.animating||ride.motion&&!ride.atStop){await wait(18);return true;}
  if(ride.mode==='bus'){
   if(ride.atStop)return TAP(attr('data-vehicle',ride.stop===ride.destination?'exit':'continue'));
   if(ride.question?.phase==='sentence')return TAP('[data-vehicle=sentence]'+attr('data-spatial-value',ride.question.relation));
   if(ride.question?.phase==='point')return TAP(attr('data-spatial-target',ride.question.target));
   await wait(18);return true;
  }
  if(ride.complete)return TAP('[data-vehicle=exit]');
  return TAP(attr('data-vehicle',['straight','right','back','left'][ride.turn]));
 }
 if(await TAP('#wait-until'))return true;
 const trip=snapshot.trip;
 const mode=trip?.destination==='office'?(snapshot.wallet>=10?'bus':'walk'):
  snapshot.wallet>260&&['bank','grocery','post','pharmacy','clothes','cafe'].includes(trip?.destination)?'taxi':'walk';
 if(await TAP('[data-travel-action=mode]'+attr('data-travel-value',mode)))return true;
 if(await TAP('[data-travel-action=mode][data-travel-value=walk]'))return true;
 for(const action of ['ride','exit','enter','arrive','continue','walk','board','wait','start','navigate','nav-continue','advance','to-stop','to-building','board-refresh']){
  if(action==='board'&&await TAP('[data-travel-action=board][data-travel-value=bus]'))return true;
  if(await TAP(attr('data-travel-action',action)))return true;
 }
 if(trip){
  if(trip.stage==='wait'&&await TAP('#hotspots [data-object=bench]'))return true;
  if(trip.stage==='ride'&&trip.mode==='bus'){
   await TAP('#hotspots [data-object=bus]');
   await wait(140);
   return true;
  }
  const direction=trip.directionIndex===0?'straight':trip.directionIndex===1?snapshot.turn:'destination';
  if(await TAP('[data-travel-action=direction]'+attr('data-travel-value',direction)))return true;
  const route=trip.board?.find(r=>r.destination===trip.destination);
  if(route&&await TAP('[data-travel-action=route]'+attr('data-travel-value',route.id)))return true;
  if(trip.eta&&await TAP('[data-travel-action=eta]'+attr('data-travel-value',trip.eta.minutes)))return true;
  if(await TAP('[data-travel-action=consent][data-travel-value=accept]'))return true;
  const candidates=[trip.destination,trip.to,trip.route?.to,trip.arrival,trip.stop,trip.target].filter(v=>typeof v==='string');
  for(const id of candidates){if(await TAP(attr('data-travel-action','alight')+attr('data-travel-value',id)))return true;}
  if(['board','eta','consent'].includes(trip.stage)&&!snapshot.panel?.config?.boardOpen){
   if(await TAP('#hotspots [data-object=timetable],#hotspots [data-object=routeboard]'))return true;
  }
 }
 const marked=elements('[data-travel-action]').find(e=>e.classList.contains('primary')&&!ignore.has(e.dataset.travelAction)&&e.dataset.travelAction!=='alight');
 if(marked){marked.click();await wait(25);return true;}
 return false;
}
async function dress(p){
 for(const selector of ['#prep-look','#prep-sky','#prep-temperature','#prep-finish']){
  if(await TAP(selector))return true;
 }
 if(p.stage==='clothes'){
  const c=p.conditions,outfit=p.branch?.outfit;
  if(c.temperature<19&&!outfit?.garment?.length){
   if(await TAP(attr('data-prep-item',c.temperature<=7?'coat':'jacket')))return true;
  }
  if(c.raining&&!outfit?.garment?.includes('raincoat')&&await TAP('[data-prep-item=raincoat]'))return true;
  return TAP('#prep-language');
 }
 if(p.stage==='language'){
  const spec=p.languageSpec;
  if(spec?.format==='assembly'){
   for(let i=p.parts.length;i<spec.assemblyTokens.length;i++)await TAP(attr('data-prep-part',i));
  }else if(!await TAP(attr('data-prep-choice',spec?.phraseId)))return false;
  return TAP('#prep-check');
 }
 return false;
}
async function solve(s){
 const task=s.task;
 if(first('#modal[open]')){
  if(await TAP('#modal-close'))return true;
 }
 if(await TAP('#wait-until'))return true;
 if(s.panel?.kind==='office-work'){
  for(const action of ['accept','work'])if(await TAP(attr('data-office-action',action)))return true;
  if(await TAP('[data-office-action=report]'+attr('data-office-value',s.office.assignment?.reportCorrect??'handoff')))return true;
  for(const action of ['call','finish','continue','lunch-skip'])if(await TAP(attr('data-office-action',action)))return true;
  return false;
 }
 if(s.panel?.kind==='online-meeting')return TAP(attr('data-meeting-answer',s.meetingCorrect));
 if(s.panel?.kind==='computer'){
  const view=s.panel.config.computerView;
  if(view.quiz)return TAP('[data-computer-action=answer]'+attr('data-value',view.quiz.correct[0]));
  if(await TAP('[data-computer-action=restore],[data-computer-action=power]'))return true;
  const mail=s.officeMailAction??(task?.app==='mail'&&!s.dayRequired.some(t=>t.id===task.id&&t.done)?task.action:null);
  if(['read','write','send'].includes(mail)){
   if(view.tab!=='mail')return TAP('[data-computer-action=tab][data-value=mail]');
   if(!view.message)return TAP('[data-computer-action=letter][data-value^="boss:"]');
   if(mail!=='read')return TAP(attr('data-computer-action',mail==='write'?'reply':'send'));
  }
  if(task?.type==='computer'&&['plan','meeting'].includes(task.app)){
   if(await TAP('[data-computer-action=work-app]'+attr('data-value',task.app)))return true;
  }
  if(s.office?.canReport&&await TAP('#computer-work'))return true;
 }
 if(s.panel?.kind==='weather-observe')return dress(s.panel.config);
 if(s.panel?.kind==='travel'){
  if(await travel(s))return true;
  return false;
 }
 if(s.panel?.kind==='object'){
  const actions=s.panel.config.actions;
  const need=s.cat.hungry?'feed':s.cat.thirsty?'water':null;
  const action=actions?.find(t=>need&&t.catAction===need)||
   actions?.find(t=>Object.keys(s.house).some(k=>s.house[k]&&t.houseChange?.[k+'On']===false||k==='window'&&s.house.window&&t.houseChange?.windowOpen===false));
  if(action&&await TAP(attr('data-object-task',action.id)))return true;
 }
 if(s.panel?.kind==='time-wait')return TAP('#wait-until');
 if(s.panel){
  if(await TAP('#panel-back'))return true;
  return false;
 }
 if(s.passed&&await TAP('#next,#answer-confirm[data-action=next]'))return true;
 if(await TAP('#day-next,#answer-confirm[data-action=day-next]')){
  const next=observe();
  const nextDay=(s.day+1)%7,nextWeek=s.week+(nextDay===0?1:0);
  if(next.day!==nextDay||next.week!==nextWeek)throw Error('Кнопка итогов не открыла следующий день');
  if(Date.parse(next.date)-Date.parse(s.date)!==86400000)throw Error('Игровой календарь пропустил дату');
  trace.days.push({week:s.week+1,day:s.day+1,date:s.date,completed:s.dayRequired.filter(t=>t.done).length,skipped:s.dayRequired.filter(t=>t.skipped).map(t=>t.id),required:s.dayRequired.length,season:s.season});
  if(nextDay===0){
   if(s.historyLength+1!==next.historyLength)throw Error('Итоги недели не попали в историю');
   if(next.dayRequired.some(t=>t.done||t.skipped))throw Error('Задания прошлого понедельника остались отмечены');
   if(s.salaryIds.join()!==next.salaryIds.join())throw Error('Недельная зарплата дублирована при переходе');
   trace.boundaries.push({week:next.week+1,date:next.date,cursor:next.cursor,history:next.historyLength,salaries:next.salaryIds});
  }
  await upload();
  return true;
 }
 if(!task)return false;
 if(task.bedtime&&!s.passed){
  const target=Object.keys(s.house).find(k=>s.house[k]);
  if(target&&await TAP('#hotspots '+attr('data-object',target)))return true;
  if((s.cat.hungry||s.cat.thirsty)&&s.cat.requestTarget){
   if(await TAP(attr('data-cat-need',s.cat.requestTarget)))return true;
   if(await TAP('#hotspots '+attr('data-object',s.cat.requestTarget)))return true;
  }
 }
 if(task.interactFirst&&!task.actionPicked&&task.target){
  if(await TAP('#challenge '+attr('data-object',task.target)))return true;
  if(await TAP('#hotspots '+attr('data-object',task.target)))return true;
 }
 if(first('[data-closed-gap]')){
  const match=elements('[data-closed-gap]').find(e=>e.dataset.closedGap===task.gapCorrect);
  if(match){match.click();await wait(25);}
  else if(Number.isInteger(task.correct))await TAP(attr('data-closed-gap',task.correct));
 }else if(task.meaning){
  for(const q of task.meaning) {
   if(!await TAP(attr('data-daily-meaning',q.id)+attr('value',q.correct)))return false;
  }
 }else if(task.type==='wardrobe'){
  const step=task.wardrobe?.step;
  if(step==='choose')return TAP('[data-wardrobe-outfit="0"]');
  if(!await TAP(attr('data-wardrobe-answer',step==='translate'?task.wardrobe.choice:0)))return false;
 }else if(task.type==='computer'){
  if(!s.pcOpen)return TAP('#pc-open');
  if(s.pcApp!==task.app)return TAP(attr('data-pc-app',task.app));
  if(task.compose&&s.mailTemplate!==task.mailCorrect)return TAP(attr('data-mail-template',task.mailCorrect));
  if(s.pcAction!==task.action)return TAP(attr('data-pc-action',task.action));
 }else if(task.type==='plan'){
  for(const [i,value] of task.plan.entries()){
   const select=first(attr('data-plan',i));if(!select)return false;
   select.value=value;select.dispatchEvent(new (win().Event)('change',{bubbles:true}));
  }
 }else if(first('[data-option]')){
  let option=task.correct;
  if(task.id==='d0-clock'&&!trace.clockError){
   trace.clockError=true;option=elements('[data-option]').map(e=>Number(e.dataset.option)).find(n=>!observe().task.correctOptions?.includes(n)&&n!==option);
  }
  await TAP(attr('data-option',option));
 }else if(task.type==='routeboard'){
  if(!await TAP(attr('data-route',task.route)))return false;
 }else if(task.type==='walkroute'){
  for(const d of task.steps||[])await TAP(attr('data-walk',d));
 }else if(task.type==='object'&&task.target){
  return TAP('#hotspots '+attr('data-object',task.target));
 }else if(first('[data-pick]')&&task.tiles){
  for(const id of task.tiles.slice(task.chosenTiles.length))if(!await TAP(attr('data-pick',id)))return false;
 }else if(await TAP('[data-choice], [data-branch-choice]')){
  return true;
 }else{return false;}
 if(await TAP('#check,#answer-confirm[data-action=check]')){
  const after=observe();
  if(task.id==='d0-clock'&&trace.clockError===true){
   if(after.passed)throw Error('Wrong clock answer was accepted');
   trace.clockError='rejected';
  }
  if(!after.passed)trace.attempted.push({week:s.week+1,id:task.id,passed:false,panel:after.panel?.kind,interacted:!!task.actionPicked});
  if(after.passed&&!trace.resolved.includes(task.id))trace.resolved.push(task.id);
  return true;
 }
 return false;
}
async function begin(){
 if(!stay&&localStorage.getItem(key))throw Error('Проверка без исходного сохранения уже выполнялась на этом адресе');
 if(stay){
  const saved=await fetch('/report/'+run).then(r=>r.ok?r.json():null).catch(()=>null);
  if(saved){
   Object.assign(trace,saved);for(const row of trace.reloads)if(Number.isInteger(row.week))reloadedWeeks.add(row.week);
   reloadedIntro=trace.reloads.some(r=>r.intro);
   for(const field of ['error','current','controls','text','notice','ok','final'])delete trace[field];
  }
 }
 await start();
 if(params.has('manual')){screen.textContent='Тестовый профиль открыт';return;}
 for(let n=0;n<165000;n++){
  const s=observe();
  if(s.recovery)throw Error('Запись обычного профиля отклонила проверку: '+s.recovery.issue);
  if(!s.intro){
   const draft=s.prologue;
   if(!draft)throw Error('Пролог не открылся');
   if(draft.step===1&&draft.correct&&!reloadedIntro){
    reloadedIntro=true;await start();
    const after=observe().prologue;
    if(after?.step!==draft.step||after?.chosen!==draft.chosen||!after?.correct)throw Error('Ответ пролога пропал после перезагрузки');
    trace.reloads.push({intro:after.step+1});continue;
   }
   if(draft.correct){if(!await TAP('#intro-next'))throw Error('Следующий шаг пролога недоступен');}
   else{
    if(!await TAP(attr('data-prologue-choice',draft.step))||!await TAP('#intro-check'))throw Error('Ответ пролога недоступен');
   }
   continue;
  }
  if(!s.stored)throw Error('Новые данные игры не записываются');
  const format=s.task?.format;if(format&&!trace.formats.includes(format))trace.formats.push(format);
  const office=s.office?.assignment;
  if(office)trace.assignments[s.week+1+'-'+(s.day+1)]=office.id;
  const atBoundary=s.week>0&&s.day===0&&s.cursor===0;
  const midWeek=s.week===0&&s.day===3;
  if((atBoundary||midWeek)&&!s.panel&&!s.passed&&!reloadedWeeks.has(s.week)){
   reloadedWeeks.add(s.week);const before={week:s.week,day:s.day,cursor:s.cursor,task:s.task?.id,done:s.done,date:s.date,history:s.historyLength,salaries:s.salaryIds};
   await start();const after=observe();
   if(after.recovery)throw Error('Сохранение на границе недели отклонено: '+after.recovery.issue);
   if(after.week!==before.week||after.date!==before.date||after.day!==before.day||after.cursor!==before.cursor||after.done!==before.done||after.historyLength!==before.history||after.salaryIds.join()!==before.salaries.join())throw Error('Ход недели после перезапуска изменился');
   trace.reloads.push(before);await upload();continue;
  }
  if(s.week>=weeks&&s.day===0&&reloadedWeeks.has(s.week)){trace.ok=true;trace.final={week:s.week+1,day:s.day+1,date:s.date,task:s.task?.id};break;}
  const text=[s.week,s.day,s.cursor,s.task?.id,s.passed,s.panel?.kind,s.panel?.stage,s.trip?.stage,s.minute,s.place,
   s.walking&&[s.walking.x,s.walking.y,s.walking.heading].join('/'),s.ride&&[s.ride.pathIndex,s.ride.atStop,s.ride.question?.phase].join('/')].join(' ');
  const pcView=s.panel?.config?.computerView;
  const viewKey=pcView?[s.computer.on,pcView.tab,pcView.quiz?.kind,pcView.message,pcView.status].join('/'):'';
  const status=text+' '+viewKey;
  screen.textContent=status;
  if(status!==previousStatus){
   previousStatus=status;controlsChanged=0;
   trace.steps.push({text:status});if(trace.steps.length>85)trace.steps.shift();
   if(performance.now()-lastUpload>=2400){lastUpload=performance.now();await upload();}
  }else if(++controlsChanged>80)throw Error('Повторяющееся состояние '+status);
  if(!await solve(s))await wait(120);
 }
 if(!trace.ok)throw Error('Лимит шагов недели');
}
begin().catch(error=>{trace.error=String(error);if(win().tashiReleaseReadback){trace.current=observe();trace.controls=inspectButtons();trace.text=doc().querySelector('#challenge')?.innerText?.slice(0,850);trace.notice=doc().querySelector('#scene-toast.show')?.textContent;}screen.textContent=trace.error;})
 .finally(async()=>{screen.textContent=trace.ok?'Следующая неделя открылась':screen.textContent;await upload()});
