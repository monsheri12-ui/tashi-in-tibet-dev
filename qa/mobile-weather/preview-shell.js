/* Narrative presentation only. Progress and answer checking belong to the game. */
const GameShell=(()=>{
 const $=id=>document.getElementById(id),tr=s=>typeof GameLocale==='undefined'?s:GameLocale.text(s);
 const app=$('game-app'),shell=$('game-shell'),stage=$('scene-stage'),viewport=$('scene-viewport'),mat=$('world-mat'),world=$('world');
 const dock=$('dialogue-dock'),scroll=$('dialogue-scroll'),actions=$('dialogue-actions');
 const clamp=(n,min,max)=>Math.max(min,Math.min(Math.max(min,max),n));
 const propTypes=new Set(['newspaper','calendar','clock','wardrobe','foodorder','phonebook','computer','honorifics','routeboard','plan','personalplan','journal','budget','transport','summary','phone','planner','radio']);
 const mobileQuery=matchMedia('(max-width:600px)');
 const toolbar=dock.querySelector('.dialogue-bar'),sceneTools=stage.querySelector('.scene-tools');
 const guideRow=$('world-guide').parentElement,studyTools=$('study-tools'),story=$('scene-story');
 const location=$('scene-top'),priceList=$('scene-price-list'),notice=$('scene-toast');
 const extraPanel=document.createElement('div');extraPanel.id='reading-support';extraPanel.hidden=true;
 const help=document.createElement('button');help.type='button';help.id='reading-help-toggle';
 help.setAttribute('aria-controls','reading-support');help.setAttribute('aria-expanded','false');
 const instrument=document.createElement('div');instrument.id='reading-dial';
 let clockOwner=null,clockFace=null,manualCamera=false,readingSizeKey='',closedReserve=0;
 function setReadingHelp(open){
  help.setAttribute('aria-expanded',String(open));shell.toggleAttribute('data-reading-help',open);extraPanel.hidden=!open;
 }
 help.onclick=()=>{
  const open=extraPanel.hidden;setReadingHelp(open);
  requestAnimationFrame(()=>{
   if(open){
    const first=shell.hasAttribute('data-reading-task')?(scroll.querySelector('.clock-guide')||scroll.querySelector('#retry')||extraPanel):extraPanel;
    scroll.scrollTop+=first.getBoundingClientRect().top-scroll.getBoundingClientRect().top-5;
   }
   else scroll.scrollTop=0;
  });
 };
 // The same controls stay mounted when a task, person or object changes.
 toolbar.prepend(instrument);toolbar.append(sceneTools,help);
 scroll.append(actions,extraPanel);extraPanel.append(studyTools,story,guideRow,priceList);
 toolbar.prepend(location);dock.prepend(notice);
 function updateReadingDock(mode,changed){
  if(mode)shell.dataset.readingTask=mode;else delete shell.dataset.readingTask;
  if(changed)setReadingHelp(false);
  const en=GameLocale.language==='en';
  help.textContent=GameLocale.immersed?tr('Подсказка'):en?'Help':'Подсказки';
  const helpLabel=GameLocale.immersed?help.textContent:en?'Hints and actions':'Подсказки и действия';
  help.setAttribute('aria-label',helpLabel);help.title=helpLabel;
 }
 function arrangeClock(layout){
  const workspace=scroll.querySelector('.clock-workspace');
  if(workspace!==clockOwner){
   instrument.replaceChildren();clockOwner=workspace;clockFace=workspace?.querySelector('.clock-question');
  }
  if(!clockFace)return;
  const host=layout.getPropertyValue('--dial-in-bar').trim()==='1'?instrument:workspace;
  if(clockFace.parentElement!==host)host.prepend(clockFace);
 }
 let diningHeroView=false,exerciseKey=null;let previous={},overview=true,frame=0,scrollTop=0,focused=null,pending=false,reframe=true,followUntil=0,tracking=0,followCamera=false;

 function sceneFrame(){return typeof GameWorld!=='undefined'&&GameWorld.frame?GameWorld.frame():{hero:{x:.4,y:.65,width:.08,height:.25},destination:{x:.4,y:.65,width:.08,height:.25}}}
 function speakerFrame(f){const speaking=$('challenge').querySelector('.npc-line');return speaking&&f.npc?{hero:f.npc,destination:f.npc}:f}
 function isProp(){return propTypes.has(previous.type)&&!(previous.type==='computer'&&$('challenge').querySelector('.computer-entry'))}
 function cameraSubject(){
  const f=sceneFrame(),bodies=[f.hero,f.destination||f.hero];
  const table=previous.tableFocus&&!diningHeroView?f.diningTable:null;
  if(table)bodies.push(table);else if(f.npc)bodies.push(f.npc);
  if((previous.type==='travel'||previous.type==='usha'||previous.type==='computer'&&!isProp())&&f.target)bodies.push(f.target);
  const boxes=bodies.filter(Boolean),x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));
  return {x,y,width:Math.max(...boxes.map(b=>b.x+b.width))-x,height:Math.max(...boxes.map(b=>b.y+b.height))-y,table};
 }
 // Every in-flow row shares the same shell. Leave usable room for the
 // dialogue while keeping the illustration at its original proportions.
 let reply=null,replyKey='',replyPage=0;
 const limitReply=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
 function prepareReplies(content,next){
  if(content.querySelector('.reply-pager')&&reply?.group.isConnected)return;
  reply=null;delete shell.dataset.replyDock;
  const group=content.querySelector(':scope > .options,:scope > .tiles,:scope > .wardrobe-sentences,.usha-actions,.usha-options,:scope > .story-intents,:scope > .intent-options');
  if(!group||next.wake||next.type==='clock'||!group.querySelector(':scope > button'))return;
  const owner=group.parentElement,stem=document.createElement('div');
  stem.className='reply-stem';stem.tabIndex=0;stem.setAttribute('aria-label',tr('Задание'));
  const first=owner.firstElementChild;owner.insertBefore(stem,first);
  while(stem.nextElementSibling&&stem.nextElementSibling!==group)stem.append(stem.nextElementSibling);
  const nav=document.createElement('nav'),prev=document.createElement('button'),count=document.createElement('span'),more=document.createElement('button');
  nav.className='reply-pager';prev.type=more.type='button';
  const en=GameLocale.language==='en';nav.setAttribute('aria-label',en?'Answer choices':'Варианты ответа');
  prev.setAttribute('aria-label',en?'Previous choices':'Предыдущие варианты');more.setAttribute('aria-label',en?'More choices':'Следующие варианты');
  count.setAttribute('aria-live','polite');nav.append(prev,count,more);group.after(nav);
  const submit=content.querySelector('#next,#check');
  if(submit&&!submit.hidden){submit.classList.add('reply-submit');nav.after(submit)}
  const key=next.key+'/'+group.className;
  if(key!==replyKey){replyPage=0;replyKey=key}
  reply={group,owner,stem,nav,prev,count,more,submit,items:[...group.children].filter(b=>b.matches('button')),pages:[],stamp:''};
  shell.dataset.replyDock='true';group.classList.add('reply-options');
  const turn=delta=>{replyPage+=delta;showReplyPage();scroll.scrollTop=0;scheduleFit()};
  prev.onclick=()=>turn(-1);more.onclick=()=>turn(1);
 }
 function showReplyPage(){
  if(!reply?.pages.length)return;
  const {items,pages,prev,more,count,nav}=reply;
  replyPage=limitReply(replyPage,0,pages.length-1);const [start,end]=pages[replyPage];
  items.forEach((button,i)=>button.hidden=i<start||i>=end);
  nav.hidden=pages.length<2;prev.disabled=replyPage===0;more.disabled=replyPage===pages.length-1;
  count.textContent=(start+1)+(end>start+1?'–'+end:'')+' / '+items.length;
 }
 function fitReplies(available,beside,heading,minScene){
  const {stem,owner,group,nav,items,submit}=reply;
  const key=[available,scroll.clientWidth,heading,notice.offsetHeight,document.fonts?.status].join('/');
  if(reply.stamp!==key){
   reply.stamp=key;
   shell.style.setProperty('--reply-cue-height',Math.round(limitReply(available*.16,48,123))+'px');
   for(const item of items)item.hidden=false;nav.hidden=true;
   const origin=scroll.getBoundingClientRect().top-scroll.scrollTop,top=group.getBoundingClientRect().top-origin;
   const reserve=8+notice.offsetHeight+(beside?0:heading)+Math.max(0,top)+minScene+(submit&&!submit.hidden?submit.offsetHeight+8:0);
   const allowed=Math.max(48,available-reserve);
   const rows=[];
   items.forEach((b,i)=>{const r=b.getBoundingClientRect(),last=rows.at(-1);if(last&&Math.abs(r.top-last.top)<3){last.end=i+1;last.bottom=Math.max(last.bottom,r.bottom)}else rows.push({start:i,end:i+1,top:r.top,bottom:r.bottom})});
   if(rows.length&&rows.at(-1).bottom-rows[0].top>allowed+1){
    const room=Math.max(44,allowed-48);let top=rows[0].top,start=0;reply.pages=[];
    for(const row of rows){if(row.start>start&&row.bottom-top>room){reply.pages.push([start,row.start]);start=row.start;top=row.top}}
    reply.pages.push([start,items.length]);
   }else reply.pages=[[0,items.length]];
   showReplyPage();
   stem.tabIndex=stem.scrollHeight>stem.clientHeight+2?0:-1;
  }
  const last=submit&&!submit.hidden?submit:nav.hidden?group:nav;
  const form=Math.ceil(last.getBoundingClientRect().bottom-scroll.getBoundingClientRect().top+scroll.scrollTop)+9;
  return 3+notice.offsetHeight+(beside?Math.max(heading,form):heading+form);
 }

 function sceneHeight(ratio,map){
  const layout=getComputedStyle(shell);
  let available=shell.clientHeight-(parseFloat(layout.paddingTop)||0)-(parseFloat(layout.paddingBottom)||0);
  let rows=0;
  for(const row of shell.children){
   const style=getComputedStyle(row);
   if(style.display==='none'||style.position==='absolute'||style.position==='fixed')continue;
   rows++;
   available-=(parseFloat(style.marginTop)||0)+(parseFloat(style.marginBottom)||0);
   if(row!==stage&&row!==dock)available-=row.getBoundingClientRect().height;
  }
  available-=Math.max(0,rows-1)*(parseFloat(layout.rowGap)||0);
  const beside=layout.getPropertyValue('--strip-beside').trim()==='1';
  const taskHeight=$('challenge').offsetHeight+(actions.hidden?0:actions.offsetHeight);
  const heading=toolbar.offsetHeight;
  const needed=4+notice.offsetHeight+(beside?Math.max(heading,taskHeight):heading+taskHeight);
  const naturalHeight=viewport.clientWidth/ratio;
  const sceneMinimum=Math.min(naturalHeight,available*(app.clientWidth<680?.32:.46));
  let reserve=Math.min(needed,Math.max(1,available-sceneMinimum));
  if(reply&&reply.group.isConnected){
   const minScene=Math.min(naturalHeight,app.clientWidth>700?limitReply(available*.41,150,365):limitReply(available*.23,68,135));
   reserve=Math.min(available-minScene,fitReplies(available,beside,heading,minScene));
  }
  if(shell.hasAttribute('data-reading-task')){
   // Measure the controls that answer the question. Optional explanations stay
   // in the dock's own scroll area, so opening help never covers the room.
   const primary=scroll.querySelector('#check,#next');
   const choices=scroll.querySelector('.clock-options,.options,.typed-answer');
   const scrollY=scroll.getBoundingClientRect().top-scroll.scrollTop;
   const answerBottom=Math.max(choices?.getBoundingClientRect().bottom||0,primary?.getBoundingClientRect().bottom||0);
   const beside=layout.getPropertyValue('--strip-beside').trim()==='1';
   const formHeight=Math.max(0,answerBottom-scrollY)+10;
   const needed=3+notice.offsetHeight+(beside?Math.max(toolbar.offsetHeight,formHeight):toolbar.offsetHeight+formHeight);
   const natural=viewport.clientWidth/ratio;
   const sceneMinimum=Math.min(natural,Math.max(64,Math.min(available*.17,112)));
   const key=[previous.key,available,app.clientWidth,layout.getPropertyValue('--dial-in-bar'),notice.offsetHeight].join('/');
   const hasHelp=shell.hasAttribute('data-reading-help')||!!scroll.querySelector('#feedback:not(:empty)');
   if(!hasHelp||key!==readingSizeKey){closedReserve=needed;readingSizeKey=key;}
   reserve=Math.min(available-sceneMinimum,closedReserve);
  }
  const room=Math.max(1,available-reserve),natural=viewport.clientWidth/ratio;
  return Math.max(1,Math.round(overview||map?Math.min(room,natural):room))+'px';
 }
 const backdrop=$('world-backdrop');
 let backdropKey='';
 function extendRoom(vw,vh,width,height,zoomed){
  const paint=!zoomed&&width<vw-1;
  mat.toggleAttribute('data-extended-room',paint);
  if(!paint){backdropKey='';return}
  const dpr=Math.min(2,window.devicePixelRatio||1),key=[previous.scene,previous.key,vw,vh,width,height,dpr].join('/');
  if(key===backdropKey)return;
  backdropKey=key;backdrop.width=Math.round(vw*dpr);backdrop.height=Math.round(vh*dpr);
  GameWorld.drawBackdrop(backdrop,{worldWidth:width,worldHeight:height,offsetX:(vw-width)/2,offsetY:(vh-height)/2,dpr});
 }
 let previousFraming='',lastView=null;
 function fit(){
  frame=0;if(app.hidden)return;place();
  const oldTop=viewport.scrollTop,oldLeft=viewport.scrollLeft;
  const ratioParts=(world.style.aspectRatio||'432 / 200').split('/').map(Number),ratio=ratioParts[0]/(ratioParts[1]||1);
  stage.style.aspectRatio=String(ratio);
  const mobile=mobileQuery.matches,map=previous.scene==='citymap';
  stage.style.maxHeight='none';
  const layout=getComputedStyle(shell);arrangeClock(layout);
  if(!manualCamera&&!overview){overview=true;reframe=true;refreshControls()}
  stage.style.height=sceneHeight(ratio,map);
  const vw=viewport.clientWidth,vh=viewport.clientHeight;if(!vw||!vh)return;
  const subject=cameraSubject(),zoomed=!overview&&!map;
  let width=Math.min(vw,Math.floor(vh*ratio));
  if(zoomed){
   const fill=Math.max(vw,Math.ceil(vh*ratio));
   width=Math.max(fill,Math.round(vw*1.25));
   // A close-up may crop the room, but an actor must still fit head to toe.
   if(!mobile&&!isProp()){
    width=Math.max(fill,Math.min(width,Math.floor((vw-24)/Math.max(.12,subject.width+.05))));
    if(subject.height>0)width=Math.max(fill,Math.min(width,Math.floor((vh-24)*ratio/(subject.height+.04))));
   }
  }
  if(zoomed&&subject.height>0){
   const actorLimit=Math.floor(Math.max(1,vh-8)*ratio/(subject.height+.012));
   width=Math.max(1,Math.min(width,actorLimit));
  }
  const height=Math.max(1,Math.round(width/ratio));
  world.style.width=width+'px';world.style.height=height+'px';
  mat.style.width=world.style.width;mat.style.height=world.style.height;
  viewport.classList.toggle('is-zoomed',zoomed);
  extendRoom(vw,vh,width,height,zoomed);
  const framing=JSON.stringify([previous.scene,zoomed,map?null:subject]);
  const focusChanged=reframe&&framing!==previousFraming;
  const resized=lastView&&(lastView.vw!==vw||lastView.vh!==vh||lastView.width!==width||lastView.height!==height);
  if(focusChanged||resized){
   let left=zoomed?(subject.x+subject.width/2)*width-vw/2:0;
   let top=map?0:(subject.y+subject.height/2)*height-vh*(zoomed ? .5 : .56);
   if(zoomed&&subject.table){
    // While the waiter and Tashi are apart, keep the full serving surface in view.
    const t=subject.table,pad=Math.min(12,Math.max(0,(vw-t.width*width)/2));
    left=clamp(left,(t.x+t.width)*width+pad-vw,t.x*width-pad);
   }
   if(resized&&!focusChanged&&manualCamera){
    // Keep the same part of a manually panned picture across a resize. If the
    // whole previous picture fitted, start the new crop at the current actor.
    if(lastView.width>lastView.vw)left=oldLeft/(lastView.width-lastView.vw)*(width-vw);
    if(lastView.height>lastView.vh)top=oldTop/(lastView.height-lastView.vh)*(height-vh);
   }
   viewport.scrollLeft=clamp(left,0,width-vw);
   viewport.scrollTop=clamp(top,0,height-vh);
  }
  lastView={vw,vh,width,height};
  if(reframe)previousFraming=framing;
  reframe=false;place();
 }
 function scheduleFit(){if(!frame)frame=requestAnimationFrame(fit)}
 function place(){
  if(app.hidden)return;
  const map=previous.scene==='citymap',prop=isProp(),cinematic=!prop&&!map;
  shell.classList.toggle('prop-open',prop);shell.classList.toggle('map-open',map);shell.classList.toggle('cinematic-open',cinematic);
  dock.classList.toggle('prop-closeup',prop);dock.classList.toggle('map-dialogue',map);
  const guidance=$('day-guidance');if(guidance&&guidance.parentElement!==extraPanel)extraPanel.append(guidance);
  // The illustration and the complete exercise occupy consecutive rows.
  dock.style.width='';dock.style.maxHeight='';dock.style.height='';dock.style.left='';dock.style.top='';
  viewport.style.top='0px';viewport.style.bottom='0px';
  $('dialogue-tail')?.setAttribute('hidden','');
 }
 function refreshControls(){
  $('hud-calendar-toggle').setAttribute('aria-label',GameLocale.language==='en'?'Date and time':'Дата и время');
  const zoom=$('scene-zoom'),zoomLabel=tr(overview?'К Таши':'Общий вид');
  zoom.textContent=zoomLabel;zoom.setAttribute('aria-label',zoomLabel);zoom.title=zoomLabel;zoom.setAttribute('aria-pressed',String(!overview));
 }
 function showObjective(next){
  const objective=$('panel-objective'),goal=next.objective||'';
  objective.replaceChildren();
  objective.hidden=!goal;
  if(!goal)return;
  objective.lang=/[\u0f00-\u0fff]/.test(goal)?'bo':GameLocale.language;
  objective.textContent=goal;
 }
 function follow(){
  tracking=0;if(followCamera){followCamera=false;reframe=true;fit()}else place();if(performance.now()<followUntil)tracking=requestAnimationFrame(follow);
 }
 function focus(where){
  // The game fits its viewport. Only its inner task scroller should move.
  if(where==='task')scroll.scrollTop=0;
  if(where==='route')requestAnimationFrame(()=>{const r=$('challenge').querySelector('.route-board');if(r)scroll.scrollTop+=r.getBoundingClientRect().top-scroll.getBoundingClientRect().top-12});
  reframe=true;scheduleFit();
 }
 function compactFeedback(){
  const rule=$('feedback')?.querySelector('.rule-explain');if(!rule||rule.parentElement.tagName==='DETAILS')return;
  const details=document.createElement('details'),summary=document.createElement('summary');details.className='narrative-explanation';summary.textContent=tr('Почему так?');
  rule.before(details);details.append(summary,rule);
  details.addEventListener('toggle',()=>{if(details.open)requestAnimationFrame(()=>{
   scroll.scrollTop+=details.getBoundingClientRect().top-scroll.getBoundingClientRect().top-12;
  })});
 }
 function sync(next={}){
  const tableChanged=next.tableFocus!==previous.tableFocus;
  if(tableChanged)diningHeroView=false;
  const changed=next.key!==previous.key,movement=changed||tableChanged||next.passed!==previous.passed,feedback=next.feedback&&!previous.feedback,savedScroll=changed?0:scrollTop,savedFocus=changed?null:focused;
  if(changed||next.scene!==previous.scene)manualCamera=false;
  previous={...next};pending=true;
  mat.dataset.scene=next.scene||'home';
  const content=$('challenge'),back=content.querySelector('#panel-back'),primary=content.querySelector('#day-next')||content.querySelector('#next')||content.querySelector('#check');
  const controls=primary?.closest('.challenge-actions')||[...content.children].filter(el=>el.classList.contains('challenge-actions')).at(-1);
  if(next.type==='computer'&&content.querySelector('.computer-entry')){
   const open=content.querySelector('#pc-open');if(open&&controls){open.classList.add('primary');controls.prepend(open)}
   const check=content.querySelector('#check');if(check)check.hidden=true;
  }
  actions.replaceChildren();if(next.key?.startsWith('panel:')){
   const accept=next.type==='office-work'?content.querySelector('[data-office-action="accept"]'):null;
   if(accept){accept.classList.add('primary');actions.append(accept)}
   const travel=content.querySelector('.travel-panel [data-travel-action=direction][data-travel-value=destination],.travel-panel [data-travel-action=exit],.travel-panel [data-travel-action=enter],.travel-panel [data-travel-action=arrive]');if(travel){
    const title=travel.closest('.travel-panel')?.querySelector('.travel-stage-title');
    if(title&&['enter','exit','arrive'].includes(travel.dataset.travelAction))title.after(travel);
    else actions.append(travel);
   }
   if(back)actions.append(back)
  }else if(controls)controls.classList.add('inline-task-actions');
  const retry=actions.querySelector('#retry'),skip=actions.querySelector('#skip-task');if(retry){retry.title=retry.textContent;retry.textContent=tr('Заново')}if(skip){skip.title=skip.textContent;skip.textContent=tr('Не знаю')}
  shell.classList.toggle('task-passed',!!next.passed&&next.type!=='summary');
  shell.dataset.taskType=next.type||'';
  const clockBody=content.querySelector('.clock-workspace');
  if(next.type==='clock'&&clockBody&&!content.querySelector('.clock-copy')){
   const copy=document.createElement('div');copy.className='clock-copy';
   clockBody.querySelector('.clock-options').before(copy);
   const thought=content.querySelector(':scope > .hero-thought');if(thought)copy.append(thought);
   const translatedGuide=content.querySelector(':scope > details.russian-help');
   const prompt=content.querySelector(':scope > .prompt');
   if(translatedGuide){
    translatedGuide.classList.add('clock-guide');content.append(translatedGuide);
   }else if(prompt){
    const guide=document.createElement('details'),label=document.createElement('summary');
    guide.className='clock-guide';
    label.textContent=GameLocale.language==='en'?'How to read the hands':'Как читать стрелки';
    guide.append(label,prompt);content.append(guide);
   }
  }
  const reading=next.wake?'wake':next.type==='clock'&&content.querySelector('.clock-workspace')?'clock':'';
  updateReadingDock(reading,changed);
  prepareReplies(content,next);
  shell.classList.toggle('has-answer-controls',!next.passed&&!!content.querySelector('.options,.tiles,.exp-choices'));
  GameTibetanInput.attach(content);compactFeedback();
  scheduleFit();
  // Keep the question, answer line and its words together. Auxiliary scene
  // instructions must not separate the cue from the interactive controls.
  const line=content.querySelector('#sentence-line'),bank=content.querySelector('.tiles'),cue=content.querySelector('.hero-thought');
  if(line&&bank&&cue&&!reply){const instruction=content.querySelector('.assembly-instruction');cue.after(...[instruction,line,bank].filter(Boolean));}
  const clock=next.type==='clock'&&content.querySelector('.clock-workspace');
  const exercise=line&&bank?(cue||line):null,exerciseSignature=next.key+':'+!!exercise+':'+!!clock,revealExercise=exercise&&exerciseSignature!==exerciseKey;const revealClock=clock&&exerciseSignature!==exerciseKey;exerciseKey=exerciseSignature;

  if(next.key?.startsWith('panel:')&&['phone','planner','object','intent','location'].includes(next.type))$('scene-story').hidden=true;
  if(changed){focused=null;scrollTop=0;reframe=true;fit();$('scene-story').open=false;followUntil=performance.now()+850;followCamera=true;if(!tracking)tracking=requestAnimationFrame(follow)}
  actions.hidden=!actions.childElementCount;
  showObjective(next);
  refreshControls();
  if(movement&&!changed){reframe=true;fit();followUntil=performance.now()+850;followCamera=true;if(!tracking)tracking=requestAnimationFrame(follow)}
  $('dialogue-context').textContent=tr(next.type==='summary'?'Итоги дня':next.key?.startsWith('panel:')?({newspaper:'Городская газета',phone:'Телефон',planner:'Планер',radio:'Радио',map:'Карта',location:'Таши',intent:'Таши',object:'Таши'})[next.type]||'Таши':'Таши');
  if(next.type==='intro')$('dialogue-context').textContent=next.speaker||(typeof GameLocale!=='undefined'&&GameLocale.language==='en'?'Narrator':'Рассказчик');
  const propLabel={foodorder:'Телефон',phonebook:'Телефон',calendar:'Календарь',clock:'Будильник',wardrobe:'Шкаф',computer:'Компьютер',honorifics:'Компьютер',routeboard:'Расписание',plan:'Планер',personalplan:'Планер'}[next.type];if(propLabel)$('dialogue-context').textContent=tr(propLabel);
  const speaker=content.querySelector('.npc-line small');if(speaker&&!isProp())$('dialogue-context').textContent=speaker.textContent;
  requestAnimationFrame(()=>{
   scroll.scrollTop=revealClock?0:savedScroll;
   if(revealClock)scheduleFit();
   if(revealExercise&&!reply){const r=exercise.getBoundingClientRect(),view=scroll.getBoundingClientRect();scroll.scrollTop+=r.top-view.top-8;}

   if(savedFocus){const target=[...dock.querySelectorAll('button,input,select')].find(el=>savedFocus.id?el.id===savedFocus.id:Object.keys(savedFocus.data).length&&Object.entries(savedFocus.data).every(([k,v])=>el.dataset[k]===v));target?.focus({preventScroll:true})}
   if(feedback){const el=$('feedback');if(el)scroll.scrollTop+=el.getBoundingClientRect().top-scroll.getBoundingClientRect().top-12}
   scrollTop=scroll.scrollTop;pending=false;place();
  });
 }
 $('hud-calendar-toggle').onclick=event=>{
  const toggle=event.currentTarget,open=toggle.getAttribute('aria-expanded')!=='true';
  toggle.setAttribute('aria-expanded',String(open));toggle.closest('header').toggleAttribute('data-calendar-open',open);
 };
 $('scene-zoom').onclick=()=>{manualCamera=true;overview=!overview;diningHeroView=!overview&&!!previous.tableFocus;refreshControls();reframe=true;fit()};
 scroll.addEventListener('scroll',()=>{if(!pending)scrollTop=scroll.scrollTop},{passive:true});
 viewport.addEventListener('scroll',()=>{place()},{passive:true});
 dock.addEventListener('focusin',event=>{const el=event.target;if(el.matches('button,input,select'))focused={id:el.id,data:{...el.dataset}}});
 new ResizeObserver(()=>{reframe=true;scheduleFit()}).observe(viewport);
 const sizeObserver=new ResizeObserver(scheduleFit);
 for(const region of [dock,toolbar,$('challenge'),actions,notice])sizeObserver.observe(region);
 new ResizeObserver(()=>{reframe=true;place();scheduleFit()}).observe($('world-guide').parentElement);
 new ResizeObserver(()=>{reframe=true;scheduleFit()}).observe(app.querySelector('.game-hud'));
 const viewportResize=()=>{reframe=true;scheduleFit()};
 window.addEventListener('resize',viewportResize,{passive:true});
 window.visualViewport?.addEventListener('resize',viewportResize,{passive:true});
 // A host can set a taller minimum iframe height than its landscape viewport.
 // Measure the exposed portion while the top of the game is in view.
 if(window!==window.top&&typeof IntersectionObserver==='function'){
  const heightObserver=new IntersectionObserver(([entry])=>{
   const visible=entry.intersectionRect;
   if(!entry.isIntersecting||visible.top>1||visible.bottom<200)return;
   const height=Math.min(innerHeight,Math.floor(visible.bottom));
   if(height<innerHeight-1)app.style.setProperty('--embedded-game-height',height+'px');
   else app.style.removeProperty('--embedded-game-height');
   scheduleFit();
  },{threshold:Array.from({length:101},(_,i)=>i/100)});
  heightObserver.observe(document.documentElement);
 }
 let ratio=world.style.aspectRatio;new MutationObserver(()=>{if(ratio!==world.style.aspectRatio){ratio=world.style.aspectRatio;reframe=true;scheduleFit()}}).observe(world,{attributes:true,attributeFilter:['style']});
 new MutationObserver(()=>{document.body.classList.toggle('in-game',!app.hidden);if(!app.hidden)window.scrollTo(0,0);reframe=true;scheduleFit()}).observe(app,{attributes:true,attributeFilter:['hidden']});
 mobileQuery.addEventListener('change',()=>{manualCamera=false;overview=true;reframe=true;refreshControls();scheduleFit();});
 scheduleFit();return {sync,focus};
})();
