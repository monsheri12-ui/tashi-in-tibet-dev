/* The preview server injects this fixture. It is absent from both builds. */
window.seasonAudit = (() => {
  let context;
  const locations = new Map();
  for (const id of Object.keys({...DATA.sceneBo, ...sceneNames})) locations.set(id, {id,scene:id});
  for (const id of ['citymap','exp-hotel-room','exp-car','exp-trail',GameGrandmother.scene]) {
    locations.set(id,{id,scene:id});
  }
  for (const row of GameResidents.quarterById.values()) locations.set(row.id,{id:row.id,scene:row.id});
  for (const place of EXPEDITION_DATA.places) {
    for (let stop=0; stop<(place.stops?.length || 1); stop++) {
      const id='place-'+place.id+'-'+stop;
      locations.set(id,{id,scene:place.scene,expeditionPlace:place.id,expeditionStop:stop});
    }
  }
  CULTURE_DATA.museumRooms.forEach((room,index) => {
    const id='museum-room-'+index;
    locations.set(id,{id,scene:'museum',museumRoom:index});
  });
  locations.set('cinema-auditorium',{id:'cinema-auditorium',scene:'cinema',cinemaArea:'auditorium'});

  function moment(date, minute) {
    const ordinal=Math.round((Date.parse(date)-Date.parse(DATA.calendarStart))/86400000);
    state.lifestyle.week=Math.floor(ordinal/7);
    state.day=ordinal%7;
    Lifestyle.syncDate(state,DATA);
    state.story.minute=minute;
    state.pacing.days[state.day].minute=minute;
    return GameWeather.forDate(date,minute);
  }

  function prepare(mode='supported') {
    state=fresh();
    state.introSeen=true;
    state.prologueRevision=2;
    state.immersion=mode;
    GameLocale.setMode(mode);
    Scenarios.init(state,DATA);
    if ($('#modal').open) $('#modal').close();
    $('#welcome').hidden=true;
    $('#game-app').hidden=false;
    $('#hotspots').inert=false;
    current=null;
    worldPanel=null;
    review=null;
    practiceOnly=true;
  }

  function set(row, date, minute, extra={}) {
    const sky=moment(date,minute);
    const scene=row.scene;
    state.travel.place=scene==='phone'||scene==='citymap'?'home':scene;
    state.travel.trip=null;
    current=null;
    worldPanel={kind:'location',scene};
    if (scene==='citymap') {
      openCityMap();
      context={scene,type:'map'};
      return sky;
    }
    const place=EXPEDITION_DATA.places.find(item=>item.id===row.expeditionPlace);
    const regional=place?GameTravelEnvironment.context(null,place,state,DATA):{};
    context={...gameContext(),...sky,...regional,...row,type:'location',target:null,...extra};
    GameWorld.set(context,effectMap());
    $('#scene-top').hidden=false;
    showSceneName(scene);
    $('#scene-story').hidden=true;
    setWorldGuide('');
    $('#challenge').innerHTML='';
    syncGameShell({key:row.id,type:'location',scene,passed:false});
    return {condition:context.condition,season:context.season,minute:context.minute};
  }

  function travel(wallet) {
    const sky=moment('2026-10-05',440);
    state.travel.place='park';
    state.travel.zone='park';
    state.travel.trip=null;
    state.story.balance=wallet;
    state.travel.wallet=wallet;
    startTravel('home',{kind:'location'});
    return {condition:sky.condition,stage:state.travel.trip?.stage};
  }

  function snapshot() {
    const frame=GameWorld.frame();
    const label=$('#scene-weather');
    const controls=[...document.querySelectorAll('.travel-modes button')].map(button=>{
      const image=button.querySelector('img'),price=button.querySelector('small');
      const box=button.getBoundingClientRect(),art=image.getBoundingClientRect();
      const panel=button.closest('.travel-panel').getBoundingClientRect();
      return {mode:button.dataset.travelValue,price:price.textContent,text:button.innerText,
        ink:getComputedStyle(button).color,priceInk:getComputedStyle(price).color,
        paper:getComputedStyle(button).backgroundColor,disabled:button.disabled,
        fits:box.left>=panel.left-1&&box.right<=panel.right+1&&art.width<=box.width&&button.scrollWidth<=button.clientWidth+1,
        asset:[image.naturalWidth,image.naturalHeight,art.height]};
    });
    const ink=label&&getComputedStyle(label);
    return {frame,controls,visibleCondition:label&&!label.hidden?label.textContent:null,
      sceneFont:getComputedStyle($('#scene-name')).fontSize,
      labelFont:ink?.fontSize,open:worldPanel?.kind,travelStage:state.travel.trip?.stage,
      view:[innerWidth,innerHeight],horizontalOverflow:document.documentElement.scrollWidth-innerWidth};
  }

  function weatherSamples() {
    const selected={};
    for (let day=0; day<365&&Object.keys(selected).length<10; day++) {
      const date=new Date(Date.parse(DATA.calendarStart)+day*86400000).toISOString().slice(0,10);
      for (const minute of [420,540,840,900,960,1020,1110,1350]) {
        const conditions=GameWeather.forDate(date,minute);
        selected[conditions.condition]??={date,minute};
      }
    }
    return selected;
  }

  return {
    prepare, set, travel, snapshot, locations:[...locations.values()],
    ready:()=>!context||GameArtworkGate.ready(context.scene,context),
    async assets(){await Promise.all([GameArtV2.ready,GamePaintedWeather.ready,GameWorld.ready,document.fonts.ready]);},
    approach:id=>GameWorld.approach(id),
    hotspots:()=>[...document.querySelectorAll('#hotspots [data-object]')].map(button=>button.dataset.object),
    context:()=>GameWeatherArt.context(),
    wear:()=>GameWeather.current(),
    weatherSamples,
    cashier:openCinemaCashier,
    openUsha,
    ushaAnswer:()=>worldPanel?.task?.options.find(option=>option.correct)?.id,
    petState:()=>({serial:state.usha.serial,activity:state.usha.activity}),
    expectDrinking(){
      state.usha.water=1;
      state.usha.food=1;
      state.usha.needs.hydrated=.15;
      state.usha.needs.sated=1;
      state.usha.event=null;
      state.usha.ai.until=0;
      state.usha.ai.nextAt=Date.now();
    },
    cinemaTickets:()=>state.culture.cinemaTickets.length,
  };
})();
