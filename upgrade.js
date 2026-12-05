'use strict';

const libraryAliases = {
  'EZ-Bar_Skullcrusher': ['skull crusher', 'skull crushers', 'ez bar skull crusher'],
  Barbell_Deadlift: ['regular deadlift', 'conventional deadlift', 'dead lift'],
  Pullups: ['pull up', 'pull ups'],
  Pushups: ['push up', 'push ups'],
  Running_Treadmill: ['treadmill run'],
  Bicycling_Stationary: ['exercise bike', 'indoor cycling'],
  Hyperextensions_Back_Extensions: ['hyperextension bench', 'back extension bench', 'roman chair'],
};
const catalogueLinks = {
  'skull-crusher':'EZ-Bar_Skullcrusher', 'conventional-deadlift':'Barbell_Deadlift',
  squat:'Barbell_Squat', rdl:'Romanian_Deadlift', legpress:'Leg_Press', legcurl:'Lying_Leg_Curls',
  calfstand:'Standing_Calf_Raises', bench:'Barbell_Bench_Press_-_Medium_Grip', rowc:'Seated_Cable_Rows',
  ohp:'Dumbbell_Shoulder_Press', pulldown:'Wide-Grip_Lat_Pulldown', lateral:'Side_Lateral_Raise',
  pushdown:'Triceps_Pushdown_-_Rope_Attachment', faceub:'Face_Pull', faceua:'Face_Pull',
  thrust:'Barbell_Hip_Thrust', pullups:'Pullups', incline:'Incline_Dumbbell_Press',
  onearm:'One-Arm_Dumbbell_Row', abroller:'Ab_Roller', homepushups:'Pushups', pushups:'Pushups',
  homebridge:'Single_Leg_Glute_Bridge', bodysquat:'Bodyweight_Squat', homeplank:'Plank',
  hamstretch:'Hamstring_Stretch', extension:'Leg_Extensions', calfseat:'Seated_Calf_Raise',
  run:'Running_Treadmill', cycle:'Bicycling_Stationary', bikeeasy:'Bicycling_Stationary'
};
const muscleNames = {abdominals:'Abs', quadriceps:'Quads', 'middle back':'Back', 'lower back':'Lower back', lats:'Lats'};
const equipmentNames = {'body only':'Bodyweight', dumbbell:'Dumbbells', barbell:'Barbell / free weights',
  machine:'Machines', cable:'Cables', kettlebells:'Kettlebells', bands:'Resistance bands',
  'exercise ball':'Stability ball', 'medicine ball':'Medicine ball', 'foam roll':'Foam roller',
  'e-z curl bar':'EZ bar', other:'Other / mixed'};
const upperFirst = value => value ? value[0].toUpperCase()+value.slice(1) : '';
const CATALOGUE = MY_STRENGTH_CATALOGUE.map((source,index)=>{
  const cardioId={Running_Treadmill:'run',Bicycling_Stationary:'cycle'}[source.id];
  const unit=source.category==='cardio'?'min':(source.equipment==='body only'||!source.equipment||source.category==='stretching')?'reps':'kg';
  return {
    id:'library-'+source.id, sourceId:source.id, name:source.name, aliases:libraryAliases[source.id]||[],
    muscles:[...new Set([...source.primaryMuscles,...source.secondaryMuscles].map(item=>muscleNames[item]||upperFirst(item)))],
    primary:source.primaryMuscles, secondary:source.secondaryMuscles, equipment:equipmentNames[source.equipment]||upperFirst(source.equipment)||'Bodyweight',
    sourceEquipment:source.equipment, category:source.category, level:source.level,
    instructions:source.instructions, image:'images/library/'+(index+1)+'.webp',
    unit, cardioId, sets:unit==='min'?1:3, lo:8, hi:12,
    dose:unit==='min'?'Log minutes':unit==='kg'?'3 × 8–12 reps':'3 × 8–12 reps',
  };
});
const catalogueById=new Map(CATALOGUE.map(exercise=>[exercise.id,exercise]));
const catalogueByName=new Map(CATALOGUE.map(exercise=>[normalizeExerciseName(exercise.name),exercise]));
function normalizeExerciseName(text){
  return String(text||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,' ').trim();
}
const catalogueByAlias=new Map(CATALOGUE.flatMap(exercise=>exercise.aliases.map(alias=>[normalizeExerciseName(alias),exercise])));
function catalogueMatch(exercise){
  const linked=catalogueLinks[exercise.id];
  return catalogueById.get(exercise.id)||catalogueById.get('library-'+linked)
    ||catalogueByName.get(normalizeExerciseName(exercise.name))||catalogueByAlias.get(normalizeExerciseName(exercise.name));
}
function exerciseArt(exercise){
  return catalogueMatch(exercise)?.image||(!exercise.onlineSource?exercise.image:null)||scannedIllustration(exercise);
}
const PROFILE_GOALS=['Build strength','Build muscle','Improve fitness','Improve mobility','Manage weight'];
const PROFILE_FOCUS=['Full body','Upper body','Lower body','Core','Mobility'];
const HOME_EQUIPMENT=['Dumbbells','Barbell','Kettlebell','Resistance bands','Bench','Pull-up bar','Cable machine','Exercise bike','Treadmill'];
const GREETINGS=['Ready to train today?','Make today a strong day.','Ready for your next workout?','Let’s get moving.'];
let greeting=GREETINGS[Math.floor(Math.random()*GREETINGS.length)];
let profileFormState=null;
let guideBrowse='plan';
let offlineStatus='Preparing the offline library…';
const profileWeek = ()=>{
  const monday=new Date();
  monday.setDate(monday.getDate()-(monday.getDay()+6)%7);
  return [monday.getFullYear(),monday.getMonth()+1,monday.getDate()].join('-');
};
function personalWorkout(id){return /^personal-[1-7]$/.test(id)}
function profilePrompt(){
  const profile=model.profile;
  const existing=Boolean(model.sessions.length||model.draft||model.customWorkouts.length||model.programmeExercises);
  if(!profile&&model.prefs.profileDismissed)return '<p><button type="button" class="link" data-act="profileOpen">Set up training profile</button></p>';
  if(profile)return '<div class="flex-between profile-greeting"><p>Hello '+safe(profile.name)+', '+safe(greeting)+'</p><button type="button" class="small-link" data-act="profileOpen">Edit training profile</button></div>';
  return '<section class="panel stack"><h2>'+ (existing?'Personalise your plan':'Set up your training') +'</h2><p class="muted">Get an editable programme for your goals and equipment.</p><div class="action-row"><button class="btn primary" data-act="profileOpen">Set up training profile</button>'+(!existing&&!model.prefs.profileDismissed?'<button class="btn secondary" data-act="profileLater">Later</button>':'')+'</div></section>';
}
function profilePage(){
  const profile=profileFormState||model.profile||{};
  const field=(name,label,min,max,step,value)=>'<label>'+label+'<input name="'+name+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+safe(value??'')+'" required></label>';
  const checks=(name,list,selected)=>list.map(item=>'<label class="choice-row"><input type="checkbox" name="'+name+'" value="'+item+'" '+(selected?.includes(item)?'checked':'')+'> '+item+'</label>').join('');
  return `<button class="back" data-page="train">← Train</button><h1>Training profile</h1>
    <form id="training-profile" class="panel stack">
      <label>What should we call you?<input name="name" maxlength="60" autocomplete="nickname" value="${safe(profile.name||'')}" required></label>
      <div class="profile-grid">${field('age','Age',1,120,1,profile.age)}${field('weight','Current weight (kg)',1,650,.1,profile.weight)}${field('targetWeight','Target weight (kg)',1,650,.1,profile.targetWeight)}</div>
      <fieldset><legend>Training goals</legend>${checks('goals',PROFILE_GOALS,profile.goals)}</fieldset>
      <fieldset><legend>Areas to improve</legend>${checks('focus',PROFILE_FOCUS,profile.focus)}</fieldset>
      <div class="profile-grid">
        <label>Training experience<select name="experience">${[['new','New to exercise'],['some','Some experience'],['regular','Experienced']].map(([id,label])=>`<option value="${id}" ${id===profile.experience?'selected':''}>${label}</option>`).join('')}</select></label>
        ${field('currentDays','Days you train now per week',0,7,1,profile.currentDays??0)}
        ${field('days','Days you plan to train per week',1,7,1,profile.days??4)}
      </div>
      <label>Where do you train?<select name="place"><option value="gym">Gym</option><option value="home" ${profile.place==='home'?'selected':''}>Home</option></select></label>
      <fieldset id="home-profile" ${profile.place==='home'?'':'hidden'}><legend>Home training</legend>
        <label>Equipment names <span class="muted">(separate with commas)</span>
          <textarea rows="2" name="equipment" list="home-equipment">${safe((profile.equipment||[]).join(', '))}</textarea>
        </label>
        <div class="action-row">${HOME_EQUIPMENT.map(item=>`<button class="btn secondary small" type="button" data-act="profileEquipment" data-value="${item}">+ ${item}</button>`).join('')}</div>
        <label>Scan home equipment<input id="profile-scan" type="file" accept="image/*" capture="environment"></label>
        <p class="tiny muted">The scan uses your AI Scan connection. Add the suggested equipment only if it matches your photo.</p><div id="profile-scan-result" aria-live="polite"></div>
        <label>Workout format<select name="format"><option value="regular">Regular workouts</option><option value="timed" ${profile.format==='timed'?'selected':''}>Time-based workouts</option></select></label>
        <div id="profile-minutes" ${profile.format==='timed'?'':'hidden'}><label>Minutes per session<input name="minutes" type="number" min="5" max="180" step="1" value="${safe(profile.minutes??30)}"></label></div>
      </fieldset>
      <button class="btn primary" type="submit">Save training profile</button>
    </form>`;
}
function readProfile(form){
  const entry=new FormData(form);
  return {
    name:String(entry.get('name')).trim(), age:Number(entry.get('age')), weight:Number(entry.get('weight')),
    targetWeight:Number(entry.get('targetWeight')), experience:entry.get('experience'),
    currentDays:Number(entry.get('currentDays')), days:Number(entry.get('days')), place:entry.get('place'),
    goals:entry.getAll('goals'), focus:entry.getAll('focus'), format:entry.get('format'),
    equipment:[...new Set(String(entry.get('equipment')||'').split(/[,\n]/).map(s=>s.trim()).filter(Boolean))],
    minutes:Number(entry.get('minutes'))
  };
}
function profileEquipmentMatches(exercise,gear){
  const names=normalizeExerciseName(gear.join(' '));
  const equipment=exercise.sourceEquipment;
  if(exercise.sourceId==='Bicycling_Stationary')return /\b(?:bike|bicycle|cycling|peloton)\b/.test(names);
  if(exercise.sourceId==='Running_Treadmill')return /\btreadmill\b/.test(names);
  if(equipment==='body only'||!equipment)return !/pullup|chin up|dip/.test(normalizeExerciseName(exercise.name))||/pull up bar|pullup bar/.test(names);
  const match={
    dumbbell:/dumbbell/,barbell:/barbell/,kettlebells:/kettlebell/,bands:/resistance band|exercise band|\bbands?\b/,
    cable:/cable|functional trainer/,machine:/leg press|leg curl|lat pulldown|rowing machine|chest press/,
  }[equipment];
  if(!match?.test(names))return false;
  if(/bench press|incline|decline/.test(normalizeExerciseName(exercise.name)))return /\bbench\b/.test(names);
  if(equipment==='machine')return names.includes(normalizeExerciseName(exercise.name));
  return true;
}
const starterGroups=[
  ['Lower body',['Bodyweight_Squat','Dumbbell_Squat','Goblet_Squat','Barbell_Squat','Bodyweight_Walking_Lunge','Single_Leg_Glute_Bridge','Band_Good_Morning','Romanian_Deadlift','Leg_Press']],
  ['Upper body',['Pushups','Dumbbell_Floor_Press','Barbell_Bench_Press_-_Medium_Grip','Bent_Over_Two-Dumbbell_Row','Seated_Cable_Rows','Pullups','Band_Pull_Apart','Dumbbell_Shoulder_Press']],
  ['Core',['Plank','Dead_Bug']],
  ['Mobility',['Hamstring_Stretch']],
  ['Cardio',['Running_Treadmill','Bicycling_Stationary']]
];
function makePersonalPlan(profile){
  const timed=profile.place==='home'&&profile.format==='timed';
  const beginner=profile.experience==='new'||profile.currentDays<2||profile.age<18;
  const fitness=profile.goals.includes('Improve fitness')||(profile.goals.includes('Manage weight')&&profile.targetWeight<profile.weight);
  const mobility=profile.goals.includes('Improve mobility')||profile.focus.includes('Mobility');
  const volume=profile.goals.includes('Build muscle')&&!beginner?3:2;
  const available=new Map(starterGroups.map(([group,ids])=>[group,ids.map(id=>catalogueById.get('library-'+id))
    .filter(exercise=>exercise&&(profile.place==='gym'||profileEquipmentMatches(exercise,profile.equipment)))]));
  const focus=profile.focus.filter(item=>available.has(item));
  const rotate=(list,offset)=>list.length?list.slice(offset%list.length).concat(list.slice(0,offset%list.length)):[];
  return Array.from({length:profile.days},(_,day)=>{
    const groups=day%2?['Upper body','Lower body']:['Lower body','Upper body'];
    const first=focus.length?focus[day%focus.length]:groups[0];
    const order=[...new Set([first,...groups,fitness?'Cardio':'Core',mobility?'Mobility':'Core','Mobility'])];
    const pools=order.map(group=>{
      const pool=available.get(group)||[];
      const equipped=profile.place==='home'&&profile.equipment.length&&day%2===0
        ?pool.filter(e=>e.sourceEquipment&&e.sourceEquipment!=='body only'):[];
      return [...new Set([...rotate(equipped,day),...rotate(pool,day)])];
    });
    const totalBudget=timed?profile.minutes:null;
    const count=timed?Math.min(6,Math.max(2,Math.floor(totalBudget/3))):(beginner?4:5);
    const exercises=[];
    for(let round=0;exercises.length<count&&pools.some(pool=>pool.length>round);round++){
      for(const pool of pools){
        if(exercises.length===count)break;
        if(pool[round])exercises.push(pool[round]);
      }
    }
    const slot=Math.floor((totalBudget||0)/Math.max(1,exercises.length));
    const adjusted=exercises.map(exercise=>{
      const sets=exercise.unit==='min'||exercise.category==='stretching'?1:timed?Math.min(volume,Math.max(1,Math.floor(slot/2))):volume;
      const reps=exercise.sourceId==='Plank'?null:beginner?'6–10':'8–12';
      const unit=exercise.sourceId==='Plank'?'sec':exercise.unit;
      const dose=unit==='sec'?`${sets} × 20 sec`:unit==='min'?`${timed?slot:10} min`:exercise.category==='stretching'?'1 easy round':`${sets} × ${reps} reps`;
      return {...exercise,unit,sets,lo:unit==='min'?(timed?slot:10):unit==='sec'?20:beginner?6:8,hi:unit==='sec'?20:beginner?10:12,
        dose:timed&&unit!=='min'?`${dose} · ${slot} min including rests`:dose};
    });
    return {id:'personal-'+(day+1),name:'Training day '+(day+1),focus:first==='Full body'?'Full body':first+' focus',
      place:profile.place==='home'?'Home':'Gym',emoji:'✦',color:'#2b887f',minutes:totalBudget,exercises:adjusted};
  });
}
function applyTrainingProfile(event){
  event.preventDefault();
  const form=event.currentTarget, profile=readProfile(form);
  if(!profile.name){form.elements.name.focus();note('Enter the name you’d like us to use.');return;}
  if(profile.place==='home'&&profile.format==='timed'&&(!Number.isInteger(profile.minutes)||profile.minutes<5||profile.minutes>180)){
    form.elements.minutes.focus();note('Enter a session duration from 5 to 180 minutes.');return;
  }
  const existing=Boolean(model.profile||model.sessions.length||model.draft||model.customWorkouts.length||model.programmeExercises);
  const revise=!existing||confirm('Update your rolling programme to match these details? Choose Cancel to keep your current programme and save the profile only.');
  if(revise){
    if(model.draft&&personalWorkout(model.draft.workout)&&!Array.isArray(model.draft.programmeExercises)){
      model.draft.programmeExercises=getWorkout(model.draft.workout).exercises;
    }
    model.personalPlan=makePersonalPlan(profile);
    model.prefs.manualNext=null;
  }
  model.profile=profile;
  profileFormState=null;
  save();
  tabTo('train');
  note(revise?'Profile saved and your starter programme is ready.':'Profile saved.');
}
function mountTrainingProfile(){
  const form=$('#training-profile');
  if(!form)return;
  form.onsubmit=applyTrainingProfile;
  form.onchange=event=>{
    if(['place','format'].includes(event.target.name)){
      $('#home-profile').hidden=form.elements.place.value!=='home';
      $('#profile-minutes').hidden=form.elements.format.value!=='timed';
    }
  };
  $('#profile-scan').addEventListener('change',async event=>{
    const file=event.target.files?.[0], result=$('#profile-scan-result');
    if(!file)return;
    event.target.value='';
    result.textContent='Identifying equipment…';
    try {
      const suggestion=await window.MyStrengthAI.identifyFile(file);
      if(!result.isConnected)return;
      if(!suggestion){result.textContent='No equipment identified. Enter its name above.';return;}
      const button=document.createElement('button');
      button.type='button';button.className='btn secondary small';
      button.textContent='Add '+suggestion;
      button.addEventListener('click',()=>{addProfileEquipment(suggestion);result.textContent=suggestion+' added.';});
      result.replaceChildren(button);
    }catch(error){
      if(!result.isConnected)return;
      result.textContent=error.message;
      if(error.message.startsWith('Connect your Cloudflare Worker')){
        const button=document.createElement('button');
        button.className='btn secondary small';button.type='button';button.textContent='Open AI Scan settings';
        button.onclick=()=>{profileFormState=readProfile(form);tabTo('ai');};
        result.append(' ',button);
      }
    }
  });
}
function addProfileEquipment(name){
  const field=$('#training-profile')?.elements.equipment;
  if(!field)return;
  const items=field.value.split(/[,\n]/).map(item=>item.trim()).filter(Boolean);
  field.value=[...new Set([...items,name])].join(', ');
}

let guideLimit=36;
const uniqueExercises=items=>[...new Map(items.map(exercise=>[exercise.id,exercise])).values()];
function guideRow(exercise){
  const art=exerciseArt(exercise);
  return `<button class="exercise-row" data-act="detail" data-id="${safe(exercise.id)}">
    ${art?`<img loading="lazy" class="art-contain" src="${safe(art)}" alt="">`:''}
    <span class="grow"><b>${safe(exercise.name)}</b><small>${safe(exercise.muscles.join(' · '))}</small></span>${icon('arrow')}
  </button>`;
}
function offlineGuideResults(){
  const input=ui.guideSearch.trim();
  const browse=guideBrowse==='muscle'||guideBrowse==='equipment';
  const property=guideBrowse==='muscle'?'muscles':'equipment';
  const categories=browse?[...new Set(CATALOGUE.flatMap(exercise=>exercise[property]))].sort():[];
  let scope=[...CATALOGUE,...SEARCH_EXERCISES.filter(exercise=>!catalogueMatch(exercise))];
  if(!input){
    if(browse)scope=CATALOGUE.filter(exercise=>ui.groupSelection==='all'||[exercise[property]].flat().includes(ui.groupSelection));
    if(guideBrowse==='plan')scope=uniqueExercises(rotationList().flatMap(workout=>workout.exercises));
    if(guideBrowse==='recent')scope=(model.guideRecent||[]).map(byId).filter(Boolean);
  }
  const {matches,correction}=exerciseSearch(scope,input);
  return `${!input&&browse?`<label>Filter by ${guideBrowse}<select id="guide-group"><option value="all">All</option>
    ${categories.map(label=>`<option value="${safe(label)}" ${label===ui.groupSelection?'selected':''}>${safe(label)}</option>`).join('')}</select></label>`:''}
    ${correction?`<p class="tiny muted" role="status">Did you mean ${safe(matches[0].name)}?</p>`:''}
    ${input?`<p class="tiny muted" role="status">${matches.length} matching exercises. Search includes all ${CATALOGUE.length} exercises.</p>`:''}
    ${matches.length?`<div class="exercise-list">${matches.slice(0,guideLimit).map(guideRow).join('')}</div>`:
      `<p class="empty">${!input&&guideBrowse==='recent'?'Exercises you view will appear here.':'No exercises match.'}</p>`}
    ${matches.length>guideLimit?`<button type="button" class="btn secondary" data-act="moreExercises">Show more (${matches.length-guideLimit} remaining)</button>`:''}`;
}
function offlineGuide(){
  const choices=[['plan','Your plan'],['recent','Recently viewed'],['muscle','Muscle groups'],['equipment','Equipment']];
  return `<h1>Exercise guide</h1>
    <label class="field-label" for="guide-search">Search all exercises</label>
    <div class="search-wrap"><input type="search" autocapitalize="off" autocomplete="off" class="search" id="guide-search"
        placeholder="Try deadlift, skull crusher or quads" value="${safe(ui.guideSearch)}">
      <button type="button" class="btn secondary small" data-act="guideClear">Clear</button></div>
    <p class="tiny muted" id="offline-library-status" role="status">${safe(offlineStatus)}</p>
    <div class="filter-row" role="group" aria-label="Browse exercises">${choices.map(([id,label])=>
      `<button class="filter ${guideBrowse===id?'selected':''}" data-act="browseGuide" data-value="${id}" aria-pressed="${guideBrowse===id}">${label}</button>`).join('')}</div>
    <div id="guide-results">${offlineGuideResults()}</div>`;
}
function openExerciseGuide(id){
  const exercise=byId(id);
  if(!exercise)return;
  if(ui.page!=='detail')ui.from=ui.page;
  ui.guideId=id;
  model.guideRecent=[id,...(model.guideRecent||[]).filter(previous=>previous!==id)].slice(0,12);
  save();
  tabTo('detail');
}
function fullExerciseGuide(){
  const exercise=byId(ui.guideId);
  if(!exercise)return offlineGuide();
  const source=catalogueMatch(exercise);
  const art=exerciseArt(exercise);
  const instructions=source?.instructions||exercise.instructions||[];
  const formatTip=exercise.unit==='min'?'Start at an easy pace and build gradually.':
    source?.category==='stretching'?'Ease into a comfortable stretch and breathe steadily.':
    'Use a comfortable range of motion and keep the movement controlled.';
  return `<button class="back" data-act="detailBack">← Back</button>
    <h1>${safe(exercise.name)}</h1><section class="panel stack">
    ${art?`<button type="button" class="detail-zoom" data-act="showArt" data-id="${safe(exercise.id)}">
      <img class="detail-art" src="${safe(art)}" alt="Anatomical illustration of ${safe(exercise.name)}"><span>Tap to enlarge illustration ⤢</span>
      </button>`:''}
    ${exercise.muscles.length?`<h2>Muscles worked</h2><div class="tag-row">${exercise.muscles.map(muscle=>`<span class="muscle-tag">${safe(muscle)}</span>`).join('')}</div>`:''}
    ${instructions.length?`<h2>Step-by-step instructions</h2><ol class="guide-steps">${instructions.map(step=>`<li>${safe(step)}</li>`).join('')}</ol>`:''}
    <h2>Tips</h2><p>${safe(exercise.note|| (source?formatTip:'Check the instructions supplied with the equipment.'))}</p>
    <button type="button" class="btn primary" data-act="addFromGuide" data-id="${safe(exercise.id)}">Add to my workout</button></section>`;
}
function applyGuideAction(action,element){
  const id=element.dataset.id;
  if(action==='profileOpen'){profileFormState=null;tabTo('profile');return true;}
  if(action==='profileResume'){tabTo('profile');return true;}
  if(action==='profileLater'){model.prefs.profileDismissed=true;save();render();return true;}
  if(action==='profileEquipment'){addProfileEquipment(element.dataset.value);return true;}
  if(action==='browseGuide'){guideBrowse=element.dataset.value;guideLimit=36;ui.guideSearch='';ui.groupSelection='all';renderKeepingPosition('#guide-search');return true;}
  if(action==='moreExercises'){guideLimit+=36;renderKeepingPosition('[data-act="moreExercises"]');return true;}
  if(action==='guideClear'){guideLimit=36;ui.guideSearch='';renderKeepingPosition('#guide-search');return true;}
  if(action==='detail'){openExerciseGuide(id);return true;}
  if(action==='detailBack'){tabTo(['workout','active','guide','custom','session-exercises'].includes(ui.from)?ui.from:'guide');return true;}
  if(action==='addFromGuide'){
    const exercise=byId(id);
    if(!exercise)return true;
    if(ui.from==='custom')addOnlineExercise(exercise);
    else if(ui.from==='session-exercises')chooseSessionExercise(exercise);
    else addExerciseToDraft(exercise);
    return true;
  }
  return false;
}
function treadmillFields(id,index,set){
  const units=set.speedUnit==='mph'?'mph':'km/h';
  return `<div class="treadmill-fields">
    <label>Speed<input type="number" data-treadmill="speed" data-id="${safe(id)}" data-i="${index}" value="${safe(set.speed??'')}" min="0" step="0.1" inputmode="decimal"></label>
    <label>Unit<select data-treadmill="speedUnit" data-id="${safe(id)}" data-i="${index}"><option value="km/h">km/h</option><option value="mph" ${units==='mph'?'selected':''}>mph</option></select></label>
    <label>Incline (0–9)<input type="number" data-treadmill="incline" data-id="${safe(id)}" data-i="${index}" value="${safe(set.incline??'')}" min="0" max="9" step="0.1" inputmode="decimal"></label>
  </div>`;
}
function saveTreadmillField(field){
  const {treadmill,id,i}=field.dataset;
  const set=model.draft?.entries?.[id]?.[Number(i)];
  if(!set||cardioMachineFor(model.draft,byId(id))?.id!=='run')return;
  if(!field.validity.valid){field.reportValidity();return;}
  if(treadmill==='speedUnit'&&!['km/h','mph'].includes(field.value))return;
  set[treadmill]=field.value;
  save();
}
function treadmillSummary(set){
  const items=[];
  if(set.speed!==undefined&&set.speed!=='')items.push(safe(set.speed)+' '+(set.speedUnit==='mph'?'mph':'km/h'));
  if(set.incline!==undefined&&set.incline!=='')items.push('incline '+safe(set.incline));
  return items.length?' · '+items.join(' · '):'';
}
function observeOfflineLibrary(){
  if(!('serviceWorker' in navigator)||!window.isSecureContext){
    offlineStatus='Offline download is unavailable on this connection.';
    return;
  }
  navigator.serviceWorker.addEventListener('message',event=>{
    if(event.data?.type!=='strength-offline-library')return;
    const {ready,total,failed}=event.data;
    offlineStatus=ready===total?'All '+total+' exercise illustrations are available offline.':
      failed?'Offline download paused. It will resume when you reopen the app online.':
      'Downloading exercise illustrations for offline use ('+ready+' of '+total+')…';
    const status=$('#offline-library-status');
    if(status)status.textContent=offlineStatus;
  });
  const start=()=>navigator.serviceWorker.ready.then(registration=>registration.active?.postMessage({type:'strength-cache-library'}));
  navigator.serviceWorker.register('./sw.js').then(start).catch(()=>{
    offlineStatus='Offline download could not start. Reopen the app to retry.';
    const status=$('#offline-library-status');if(status)status.textContent=offlineStatus;
  });
  window.addEventListener('online',start);
}

window.MyStrengthCatalogueArt=name=>catalogueMatch({name})?.image;
