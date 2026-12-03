  function reset(scene,t={}){

   if($('#modal').open)$('#modal').close();radioAudio?.pause();state=fresh();if(Learning)Learning.ensure(state);if(Scenarios)Scenarios.init(state,DATA);if(Lifestyle)Lifestyle.syncDate(state,DATA);state.introSeen=true;state.immersion='supported';state.prologueRevision=3;state.day=Math.min(DATA.days.length-1,Math.max(0,t.day||0));
   state.travel.place=scene==='phone'?(t.physicalScene||'home'):scene;state.travel.trip=null;state.household={...state.household,...t.houseBefore,sleeping:!!t.wakeKind};state.relationship='married';state.romanceCompleted=DATA.situations.find(m=>m.id==='romance')?.tasks.map(t=>t.id)||[];
   state.journey={budget:10000,mode:'bus',paid:true};state.story.balance=10000;state.travel.wallet=10000;state.calendar.teachingVisits=[state.calendar.month];
   const minute=GameDaytime.parse(t.sourceTime||t.plannedTime||t.time);state.pacing.days[state.day].minute=Number.isFinite(minute)?minute:scene==='teaching'?900:720;state.pacing.days[state.day].arrival=state.pacing.days[state.day].minute;
   if(scene==='teaching')state.visit={id:'teaching',cursor:3,taskId:'life-teaching-03',seated:true};
   state.skills=[...new Set([...allTasks.values()].map(t=>t.skillLearned).filter(Boolean))];
   const careNow=CatCare.absolute(state,DATA),kind=t.catAction||({feedcat:'feed',watercat:'water',petcat:'pet',playcat:'play'})[t.visual];state.catCare.fedAt=kind==='feed'?null:Math.max(0,careNow-30);state.catCare.waterAt=kind==='water'?null:careNow;state.catCare.playedAt=kind==='play'?null:careNow;state.catCare.pettedAt=kind==='pet'?null:careNow;
   worldPanel=null;objectReturns=[];objectContext=null;review=null;reviewPos=0;practiceOnly=true;passed=false;feedback='';saveBlocked=false;
  }
