/* Test access is read-only. No game state is inserted or edited here. */
window.tashiReleaseReadback=()=>{
 const t=current,d=state.day,p=worldPanel;
 const walking=streetWalkView&&streetWalkVisualLeg();
 const ride=vehicleRideActive();
 const office=OfficeWork.view(state,DATA);
 const pendingOfficeTask=allTasks.get(office?.pendingTaskId);
 let recovery=null;
 if(saveBlocked&&typeof recoveryRaw==='string'){
  const raw=JSON.parse(recoveryRaw);
  try{validate(raw);recovery={issue:'No validation error on a second read'};}
  catch(error){
   recovery={issue:error.message,stack:error.stack?.split('\n').slice(0,4),day:raw.day,cursors:raw.cursors};
   if(error.message.includes('результаты викторины'))recovery.invalidResults=Object.entries(raw.phraseResults||{}).filter(([key,v])=>{
    const split=key.lastIndexOf('|');return !phraseMap.has(key.slice(0,split))||!['ru-bo','bo-ru'].includes(key.slice(split+1))||v.correct>v.tries;
   }).map(([key,v])=>({key,tries:v.tries,correct:v.correct,lastOk:v.lastOk,knownTask:allTasks.has(key.slice(0,key.lastIndexOf('|')))}));
  }
 }
 function turnFor(position,path){
  const at=path.findIndex(([x,y])=>x===position.x&&y===position.y),next=path[at+1];
  if(!next)return null;
  const heading=GameStreetWalk.directions.findIndex(([x,y])=>position.x+x===next[0]&&position.y+y===next[1]);
  return (heading+4-position.heading)%4;
 }
 const task=t&&{
  id:t.id,type:t.type,scene:t.scene,target:t.target,actionPicked:t.actionPicked,interactFirst:t.interactFirst,
  correct:t.correct?.[0],correctOptions:t.correct,
  gapCorrect:t.gap?GameClosedBase.gapOptions(t,DATA).find(x=>GamePracticeVariety.check(t,x.value)===true)?.id:null,
  tiles:t.tiles?.filter(x=>x.correct).sort((a,b)=>a.i-b.i).map(x=>x.i),
  expected:t.parts,app:t.app,action:t.action,compose:t.compose,mailCorrect:t.mailCorrect,
  compare:t.comparisonCards?.map(x=>x.id),comparisonSeen,
  route:t.routeCorrect,steps:t.routeSteps,clock:t.answerBo,plan:t.answers,
  meaning:t._dailyExercise==='meaning'?GameComprehension.examples.get(t._dailyBank)?.meaningChecks.map(q=>({id:q.id,correct:q.correctOptionIds[0]})):null,
  choice:option,chosenTiles:selected.slice(),wardrobe:state.wardrobeProgress[t.id],passes:state.attempts[t.id],
  cooking:t.cookAction,roomDestination:t.roomDestination,visual:t.visual,bedtime:t.houseChange?.sleeping===true,catAction:t.catAction,format:t._dailyExercise,
 };
 return {
  intro:state.introSeen,prologue:state.prologueDraft&&{step:state.prologueDraft.step,chosen:state.prologueDraft.choice,correct:state.prologueDraft.correct,revealed:state.prologueDraft.revealed},
  task,passed,feedback:!!feedback,day:d,cursor:state.cursors[d],week:state.lifestyle.week,done:state.done.length,skipped:state.skipped.length,recovery,
  date:Lifestyle.date(state,DATA),season:Lifestyle.context(state,DATA).season,historyLength:state.lifestyle.history.length,wallet:state.travel.wallet,
  salaryIds:state.story.ledger.filter(row=>row.id.startsWith('salary:')).map(row=>row.id),
  dayRequired:DATA.days[d].tasks.filter(t=>GameDaytime.required(t,DATA,d)).map(t=>({id:t.id,done:dayDone(t.id),skipped:daySkipped(t.id)})),
  panel:p&&{kind:p.kind,scene:p.scene,stage:p.stage,at:p.at,config:p},pcOpen,pcApp,pcAction,mailTemplate,
  place:state.travel.place,trip:state.travel.trip,physical:GameWorld.frame().scene,minute:GameDaytime.minute(state,DATA),
  turn:state.travel.trip?GameTravel.route(DATA,state.travel.trip.origin,state.travel.trip.destination).direction:null,
  walking:walking&&{x:walking.x,y:walking.y,heading:walking.heading,complete:walking.complete,animating:streetWalkAnimating,turn:turnFor(walking,streetWalkVisualPlan().path)},
  ride:ride&&{mode:ride.mode,complete:ride.complete,pathIndex:ride.pathIndex,stop:GameVehicleRide.currentStop(ride)?.scene,destination:ride.destination,
   atStop:ride.atStop,question:ride.quiz,motion:ride.motionBudget,animating:!!vehicleRideAnimation,turn:turnFor(ride,GameVehicleRide.plan(ride,DATA).path)},
  house:{light:state.household.lightOn,window:state.household.windowOpen,stove:state.household.stoveOn},stored:storage,
  cat:CatCare.view(state.catCare,CatCare.absolute(state,DATA)),
  computer:state.computer&&{on:state.computer.on},
  meeting:GameOnlineMeeting.view(state),meetingCorrect:GameOnlineMeeting.steps[GameOnlineMeeting.view(state)?.step]?.correct,
  office,officeMailAction:pendingOfficeTask?.app==='mail'?pendingOfficeTask.action:null,
 };
};
