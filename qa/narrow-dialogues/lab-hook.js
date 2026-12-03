window.narrowQA=(()=>{
 // Private test entry points. They are served only by the local QA server.
 /*RESET*/
 const bank=[...allTasks.values()];
 const tib=s=>(String(s).match(/[\u0f00-\u0fff]/g)||[]).length;
 function index(){
  const groups=new Map(),typeCounts={},shapeCounts={};
  for(const t of bank){
   if(!t.type)continue;typeCounts[t.type]=(typeCounts[t.type]||0)+1;
   const opt=Array.isArray(t.options)?t.options:Array.isArray(t.parts)?t.parts:[],length=Math.max(0,...opt.map(x=>tib(typeof x==='string'?x:x.bo||x.s))),score=length*4+Math.min(250,tib(t.speech))+Math.min(100,opt.length);
   const key=[t.type,t.scene,t.gap?'gap':t.comparisonCards?'comparison':t.npc?'speaker':t._dailyExercise||'',t.interactFirst?'approach':''].join('/');
   shapeCounts[key]=(shapeCounts[key]||0)+1;
   if(!groups.has(key)||groups.get(key).score<score)groups.set(key,{id:t.id,scene:t.scene,type:t.type,key,score,length,opts:opt.length});
  }
  return {total:bank.length,typeCounts,shapeCounts,rows:[...groups.values()].sort((a,b)=>b.score-a.score)};
 }
 function start(id,mode='immersed'){
  const t=allTasks.get(id);reset(t.physicalScene||t.scene,t);state.immersion=mode;GameLocale.setMode(mode);
  review=[id];reviewPos=0;practiceOnly=true;practiceLabel='';render();
  if(!current||current.id!==id)throw Error('Unexpected task '+current?.id+' for '+id);
  if(t.interactFirst){current.actionPicked=true;renderTask();renderFrame()}
  GameShell.focus('task');return current.id;
 }
 function zone(scene,mode){
  reset(scene);state.immersion=mode;GameLocale.setMode(mode);state.pacing.days[state.day].minute=870;state.travel.place=scene;
  current={...gameContext(),id:'qa-scene-'+scene,scene,physicalScene:scene,type:'location'};GameWorld.set(current,effectMap());return current;
 }
 function npc(key,mode='immersed'){
  if(key.startsWith('shop-')){const branch=key.slice(5);zone(branch,mode);openShopDialogue(branch);if(!document.querySelector('.shop-dialogue'))throw Error('Shop unavailable '+branch);}
  else if(key.startsWith('doctor')){zone('clinic',mode);if(!openDoctor())throw Error('Doctor unavailable');if(key==='doctor-question')document.querySelector('[data-doctor-start=symptoms]')?.click();}
  else if(key.startsWith('police')){zone('police',mode);if(!openPolice('practice'))throw Error('Police unavailable');if(key==='police-question')document.querySelector('[data-police-start]')?.click();}
  else if(key==='word-quiz'){zone('home',mode);lexQuiz={queue:DATA.lexicon.filter(w=>w.quizEligible!==false).slice(0,3),dir:'ru-bo',pos:0,right:0};lexQuestion();}
  else if(key==='phrase-quiz'){zone('home',mode);startPhraseQuiz([...phraseMap.values()].filter(p=>p.quizEligible!==false&&p.bo&&p.ru).sort((a,b)=>b.bo.length-a.bo.length).slice(0,8),'ru-bo','',()=>{});}
  else if(key==='cashier'||key==='cinema-shows'){zone('cinema',mode);openCinemaCashier();if(key==='cinema-shows')document.querySelector('[data-cinema-times],[data-cinema-request]')?.click();}
  else if(key==='hotel'){zone('hotel',mode);openHotelStaff()}
  else if(key==='usha'||key==='bowl'){zone('home',mode);state.usha.ai.request='water';state.usha.water=0;state.usha.ai.nextAt=Date.now()+360000;GameWorld.refresh(current,effectMap());openUsha()}
  else {const p=key.startsWith('regional')?GameResidents.regionalProfiles[0]:key.startsWith('school')?GameResidents.profiles.find(p=>p.isChild):GameResidents.profiles.find(p=>!p.isChild&&!p.regional);
   zone(p.homeScene||p.quarter||'street',mode);openResident(p.id);
   if(key.includes('topic')||key.includes('reply')||key.includes('story')){
    const intro=document.querySelector('[data-resident-introduction]');if(intro)intro.click();
    const topics=[...document.querySelectorAll('[data-resident-topic]')],target=topics.find(b=>b.dataset.residentTopic===(key.includes('story')?'life':key.startsWith('school')?'school':'hobby'))||topics.find(b=>b.dataset.residentTopic!=='name')||topics[0];
    if(target)target.click();
    if(key.includes('reply')){const input=document.querySelector('input[name=resident-meaning][value="'+p.id+'"]');if(input)input.click();document.querySelector('#resident-meaning-check')?.click()}
   }
  }
  return worldPanel?.kind;
 }
 function film(mode='immersed'){
  zone('cinema',mode);practiceOnly=false;
  openFollowup('everyday-film-choice','funny');
  if(current?.id!=='everyday-film-choice-choose')throw Error('Cinema episode did not start: '+current?.id);
 }
 function profile(){return {followup:current?.followup,repeat:current?._followupRepeat,approached:current?.actionPicked,interact:current?.interactFirst,dayType:current?._dailyExercise,current:current?.id,type:current?.type,correct:current?.correct,choice:option,passed,scene:GameWorld.frame().scene,panel:worldPanel?.kind,topic:worldPanel?.topic}}
 function need(value){const d=state.usha;d.ai.request=value;d.ai.nextAt=Date.now()+360000;if(value==='water')d.water=0;else if(value==='feed')d.food=0;GameWorld.refresh(current,effectMap());return true}
 return {index,start,npc,film,profile,need,shopIds:()=>Array.from(GameShopDialogue.branches.keys()),refocus:()=>GameShell.focus('task'),frame:()=>GameWorld.frame()};
})();
