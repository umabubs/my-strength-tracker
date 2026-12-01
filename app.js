'use strict';
const KEY='my-strength-v2',LEGACY='my-strength-v1',LEGACY_DRAFT='my-strength-draft-v1',THEME_KEY='my-strength-theme-v1';
const VERSION='3.3.5 · AI beta';
const selectedOnlineExercises=new Map();
const $=s=>document.querySelector(s), safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const getJSON=(k,def)=>{try{return JSON.parse(localStorage.getItem(k))??def}catch{return def}};
const byId=id=>(model?.draft?.programmeExercises||[]).find(exercise=>exercise.id===id)
  || model?.draft?.retiredExercises?.find(exercise=>exercise.id===id)
  || [...PROGRAMME,...OLD_PROGRAMME,...(model?.customWorkouts||[])].flatMap(w=>w.exercises).find(e=>e.id===id)
  || Object.values(model?.programmeExercises||{}).flat().find(exercise=>exercise?.id===id)
  || selectedOnlineExercises.get(id)
  || SEARCH_EXERCISES.find(exercise=>exercise.id===id)
  || scannedExerciseLibrary().find(exercise=>exercise.id===id);
const HOME_STAGES=['Mobility','Circuit','Isometrics','Cool-down','Optional'];
const CARDIO_MACHINES={
  run:{id:'run',name:'Treadmill run',image:'images/ua8.webp'},
  cycle:{id:'cycle',name:'Exercise bike',image:'images/ub8.webp'},
};
function defaultWorkoutOrder(workout){
  const firstExercise=workout.id==='A'?'bikeeasy':workout.id==='C'?'pullups':null;
  if(!firstExercise)return workout;
  const position=workout.exercises.findIndex(exercise=>exercise.id===firstExercise);
  if(position<=0)return workout;
  const exercises=workout.exercises.slice();
  exercises.unshift(...exercises.splice(position,1));
  return {...workout,exercises};
}
function programmeWorkout(workout){
  const exercises=model?.programmeExercises?.[workout.id];
  if(!Array.isArray(exercises))return defaultWorkoutOrder(workout);
  const edited={...workout,exercises};
  return workout.id==='A'&&!model.gymACardioOrderSet?defaultWorkoutOrder(edited):edited;
}
function getWorkout(id){
  const builtIn=PROGRAMME.find(workout=>workout.id===id);
  return builtIn?programmeWorkout(builtIn):OLD_PROGRAMME.find(w=>w.id===id)
    ||(model?.customWorkouts||[]).find(w=>w.id===id)||{id,name:'Previous workout',focus:'Archived programme',exercises:[]};
}
function workoutForDraft(draft){
  const workout=getWorkout(draft.workout);
  return Array.isArray(draft.programmeExercises)?{...workout,exercises:draft.programmeExercises}:workout;
}
const initial=()=>({schema:2,sessions:[],draft:null,prefs:{theme:localStorage.getItem(THEME_KEY)||'system',restDays:1,restSeconds:90,manualNext:null,rotationAddons:[],includeOptional:false,color:'ocean',sound:true,volume:'normal',prepSeconds:5},assessments:[],customWorkouts:[],migrated:false});
let entryModal=null,audioCtx=null,timerLast={hold:null,rest:null};
let db=null,model=initial(),ui={page:'train',openWorkout:'A',guideFilter:'all',guideSearch:'',builderSearch:'',guideView:'exercises',groupSelection:'all',guideId:null,from:'guide',historyId:null,progressId:null,progressMetric:null,progressOverview:null,statPeriod:28,guideMode:'muscle',guideMuscle:'all',guideType:'all',monthOffset:0,customSelected:[],customName:'My custom workout',customReplace:'extra',customTarget:'A',editingCustom:null,editingProgramme:null,sessionSearch:'',sessionReplacement:null,sessionOnline:false,lightbox:null},rest={end:0,remaining:0,running:false,label:''},hold={end:0,remaining:0,running:false,id:null,index:0,started:0,prep:0,total:0},saveTimer=0;
function dateOf(v){let d=new Date(v);return Number.isNaN(d.getTime())?new Date():d}
function dateShort(d){return dateOf(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}
function dateLong(d){return dateOf(d).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'})}
function daysBetween(a,b){let d=x=>{let t=dateOf(x);return Date.UTC(t.getFullYear(),t.getMonth(),t.getDate())};return Math.round((d(b)-d(a))/86400000)}
function plusCalendarDays(v,n){let d=dateOf(v);d.setHours(12,0,0,0);d.setDate(d.getDate()+n);return d}
function now(){return Date.now()}
function sessionsSorted(){return [...model.sessions].sort((a,b)=>Number(b.date)-Number(a.date))}
function rotationList(){let addons=(model.prefs.rotationAddons||[]).filter(a=>!!cleanCustom(a.id));let out=[];for(const w of PROGRAMME){out.push(programmeWorkout(w));addons.filter(a=>a.after===w.id).forEach(a=>out.push(getWorkout(a.id)))}return out}
function newSessions(){const ids=new Set(rotationList().map(w=>w.id));return sessionsSorted().filter(s=>ids.has(s.rotationSlot||s.workout)&&!s.extra)}
function nextInfo(){let rotationLast=newSessions()[0],cycle=rotationList(),index=rotationLast?cycle.findIndex(w=>w.id===(rotationLast.rotationSlot||rotationLast.workout)):-1;let next=cycle[(index+1)%cycle.length];if(model.prefs.manualNext)next=getWorkout(model.prefs.manualNext);let last=sessionsSorted().find(s=>!s.legacy&&(PROGRAMME.some(w=>w.id===s.workout)||s.workout?.startsWith('custom-')))||rotationLast;let eligible=last?plusCalendarDays(last.date,Number(model.prefs.restDays)+1):new Date();let ready=!last||daysBetween(last.date,now())>Number(model.prefs.restDays);return {last,next,eligible,ready,rotationLast};}
function getEntries(s){return Object.entries(s?.entries||{}).flatMap(([id,arr])=>(arr||[]).filter(z=>z.done).map(z=>({id,...z}))) }
function totalSets(s){return getEntries(s).length}
function isGym(w){return w.id!=='D'}
function previousFor(id){for(let s of sessionsSorted()){let z=(s.entries||{})[id];if(z&&z.some(q=>q.done))return {s,sets:z}}return null}
function migrateLegacy(){if(model.migrated)return;let old=getJSON(LEGACY,[]);if(Array.isArray(old))for(let s of old){if(!s||!s.entries||!s.date)continue;const uid='legacy-'+String(s.id??s.date);if(!model.sessions.some(x=>x.id===uid))model.sessions.push({...s,id:uid,legacy:true});}let oldDraft=getJSON(LEGACY_DRAFT,null);if(oldDraft&&oldDraft.entries&&!model.draft){/* Retain old draft untouched: exported in safety backup, not silently reinterpreted. */}model.migrated=true;save();}
function openDb(){return new Promise((ok,err)=>{if(!('indexedDB'in window))return err(new Error('unavailable'));let r=indexedDB.open('my-strength-v2',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('app'))r.result.createObjectStore('app')};r.onsuccess=()=>ok(r.result);r.onerror=()=>err(r.error)})}
function idbRead(){return new Promise((ok,err)=>{let t=db.transaction('app','readonly').objectStore('app').get('state');t.onsuccess=()=>ok(t.result);t.onerror=()=>err(t.error)})}
function idbWrite(v){return new Promise((ok,err)=>{let tx=db.transaction('app','readwrite');tx.objectStore('app').put(v,'state');tx.oncomplete=()=>ok();tx.onerror=()=>err(tx.error)})}
function save(){const data=JSON.stringify(model);try{localStorage.setItem(KEY,data)}catch(e){note('Storage limited. Download a backup in Settings.')}if(db)idbWrite(model).catch(()=>note('Storage error; export a backup.'))}
function download(txt,name,type){const blob=new Blob([txt],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000)}
function backup(){download(JSON.stringify({app:'my-strength',version:3.3,exportedAt:new Date().toISOString(),state:model,legacyDraft:getJSON(LEGACY_DRAFT,null)},null,2),'my-strength-v3-3-5-backup-'+new Date().toISOString().slice(0,10)+'.json','application/json')}

function exerciseLabel(id,session){return session?.exerciseSnapshots?.find(exercise=>exercise.id===id)?.name||CARDIO_MACHINES[id]?.name||byId(id)?.name||model.sessions.flatMap(s=>s.exerciseSnapshots||[]).find(e=>e.id===id)?.name||id}
function csv(){
  const rows=[['Date','Programme','Exercise','Set','Weight kg','Reps','Hold seconds','Completed','Notes','Bodyweight','Minutes']];
  for(const session of sessionsSorted()){
    for(const [id,sets] of Object.entries(session.entries||{})){
      const unit=recordedUnit(session,id);
      const bodyweight=session.bodyweight?.[id];
      sets.forEach((set,index)=>rows.push([
        new Date(session.date).toISOString().slice(0,10),session.workoutName||getWorkout(session.workout).name,exerciseLabel(id,session),index+1,
        bodyweight?'':set.weight??'',unit==='min'?'':set.reps??'',set.seconds??'',set.done?'Yes':'No',session.notes||'',
        bodyweight?'Yes':'',unit==='min'?set.reps??'':'',
      ]));
    }
  }
  download(rows.map(row=>row.map(cell=>'"'+String(cell??'').replaceAll('"','""')+'"').join(',')).join('\r\n'),'my-strength-v2-history.csv','text/csv;charset=utf-8');
}

function note(msg){let n=$('.toast');if(n)n.remove();let x=document.createElement('div');x.className='toast';x.textContent=msg;document.body.appendChild(x);setTimeout(()=>x.remove(),3400)}
function themeApply(){let t=model.prefs.theme,dark=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme:dark)').matches);document.documentElement.dataset.theme=dark?'dark':'light';document.documentElement.dataset.color=model.prefs.color||'ocean';document.documentElement.style.colorScheme=dark?'dark':'light';let m=$('meta[name="theme-color"]');if(m)m.content=dark?'#0e1623':'#f6f8fb'}
window.matchMedia?.('(prefers-color-scheme:dark)')?.addEventListener?.('change',()=>{if(model.prefs.theme==='system'){themeApply();render()}});

const SEARCH_EXERCISES=[
  {id:'skull-crusher',name:'EZ-bar skull crusher',aliases:['skull crushers','skull crusher','lying triceps extension','lying barbell triceps extension'],muscles:['Triceps'],equipment:'Barbell / free weights',unit:'kg',sets:3,dose:'Weight and reps',image:'images/skull-crusher.webp',note:'Keep your upper arms steady and bend at the elbows. Lower the bar under control and leave clearance above your face.'},
  {id:'battle-rope-waves',name:'Alternating battle rope waves',aliases:['rope wave swing','rope waves','battle ropes','battle rope swings','alternating rope waves'],muscles:['Shoulders','Forearms','Core'],equipment:'Other / mixed',unit:'sec',timer:false,sets:3,dose:'Seconds per set',image:'images/battle-rope-waves.webp',note:'Hold one rope end in each hand. Keep a soft bend in your knees and alternate lifting and lowering your hands to send waves toward the anchor.'},
  {id:'conventional-deadlift',name:'Conventional barbell deadlift',aliases:['deadlift','dead lift','regular deadlift','regular dead lift','barbell deadlift','conventional deadlift'],muscles:['Glutes','Hamstrings','Lower back'],equipment:'Barbell / free weights',unit:'kg',sets:3,dose:'Weight and reps',image:'images/conventional-deadlift.webp',note:'Start with the bar over midfoot. Brace, keep the bar close, and stand tall without leaning back at the top.'},
];
function library(){
  const exercises=new Map();
  for(const workout of [...PROGRAMME,...OLD_PROGRAMME]){
    for(const exercise of workout.exercises){
      if(!exercises.has(exercise.id))exercises.set(exercise.id,exercise);
    }
  }
  for(const exercise of SEARCH_EXERCISES)exercises.set(exercise.id,exercise);
  return [...exercises.values()];
}
function equipment(x){if(x.equipment)return x.equipment;let n=x.name.toLowerCase();if(x.kind==='mobility'||x.kind==='stretch')return 'Mobility / stretch';if(x.kind==='isometric')return 'Isometric';if(/run|bike|cycl/.test(n)||x.unit==='min')return 'Cardio';if(x.kind==='bodyweight'||x.unit==='reps'||n.includes('plank')||n.includes('push-up')||n.includes('pull-up')||n.includes('bird dog'))return 'Bodyweight';if(/leg press|leg curl|leg extension|calf raise/.test(n))return 'Machines';if(/kettlebell/.test(n))return 'Kettlebells';if(/cable|pulldown|face pull|pallof|triceps pushdown/.test(n))return 'Cables';if(/dumbbell|one-arm|lateral raise|curl/.test(n))return 'Dumbbells';if(/barbell|squat|romanian deadlift|bench press|hip thrust/.test(n)&&!n.includes('bulgarian'))return 'Barbell / free weights';return 'Other / mixed'}
function matchesMuscle(x,g){if(g==='all')return true;let map={'Legs':['Quads','Hamstrings','Calves','Glutes'],'Deltoids':['Shoulders','Rear shoulders'],'Arms':['Biceps','Triceps'],'Core & abs':['Core','Abs']};return (map[g]||[g]).some(m=>x.muscles.includes(m))}
function muscleGroups(all){return [...new Set(['Legs','Deltoids','Arms','Core & abs',...all.flatMap(x=>x.muscles)])].sort()}
function customOptions(){return (model.customWorkouts||[])}
function cleanCustom(id){return customOptions().find(w=>w.id===id)}
function builderLibrary(){
  const exercises=new Map(library().map(exercise=>[exercise.id,exercise]));
  for(const workout of [...PROGRAMME.map(programmeWorkout),...customOptions()]){
    for(const exercise of workout.exercises){
      if(!exercises.has(exercise.id))exercises.set(exercise.id,exercise);
    }
  }
  for(const id of ui.customSelected){
    if(selectedOnlineExercises.has(id))exercises.set(id,selectedOnlineExercises.get(id));
  }
  return [...exercises.values()];
}
function addOnlineExercise(exercise){
  selectedOnlineExercises.set(exercise.id,exercise);
  if(!ui.customSelected.includes(exercise.id))ui.customSelected=[...ui.customSelected,exercise.id];
  tabTo('custom');
  note(exercise.name+' selected. Save your '+(ui.editingProgramme?'changes':'custom workout')+' to keep it.');
}
function beginBuilder(workout=null,programme=false){
  selectedOnlineExercises.clear();
  ui.editingProgramme=programme?workout.id:null;
  ui.editingCustom=workout&&!programme?workout.id:null;
  ui.customSelected=workout?workout.exercises.map(exercise=>exercise.id):[];
  ui.customName=workout?.name||'My custom workout';
  ui.guideMuscle='all';
  ui.guideType='all';
  ui.builderSearch='';
  tabTo('custom');
}
function leaveProgrammeEditor(id){
  selectedOnlineExercises.clear();
  ui.editingProgramme=null;
  ui.customSelected=[];
  ui.builderSearch='';
  ui.openWorkout=id;
  tabTo('workout');
}
function saveProgrammeExercises(){
  const id=ui.editingProgramme;
  const defaultWorkout=defaultWorkoutOrder(PROGRAMME.find(workout=>workout.id===id));
  const previous=getWorkout(id);
  const available=new Map(builderLibrary().map(exercise=>[exercise.id,exercise]));
  const exercises=ui.customSelected.map(exerciseId=>{
    const original=defaultWorkout.exercises.find(exercise=>exercise.id===exerciseId);
    const retained=previous.exercises.find(exercise=>exercise.id===exerciseId);
    const added=available.get(exerciseId);
    return original||retained||(added&&{...added,optional:false});
  }).filter(Boolean);
  if(model.draft?.workout===id&&!Array.isArray(model.draft.programmeExercises)){
    model.draft.programmeExercises=previous.exercises;
  }
  model.programmeExercises={...model.programmeExercises,[id]:exercises};
  if(id==='A')model.gymACardioOrderSet=true;
  save();
  leaveProgrammeEditor(id);
  note('Exercises updated for future sessions.');
}
function saveCustom(){if(ui.editingProgramme)return saveProgrammeExercises();let name=($('#custom-name')?.value||ui.customName||'My custom workout').trim().slice(0,65);let ids=ui.customSelected;if(!ids.length){note('Select at least one exercise.');return}if(!name){note('Enter a workout name.');return}let lib=builderLibrary();let exercises=ids.map(id=>lib.find(x=>x.id===id)).filter(Boolean).map(x=>({...x}));let id=ui.editingCustom||'custom-'+Date.now();if(model.draft?.workout===id){note('Finish or discard the current draft before editing this workout.');return}let custom={id,name,focus:'Custom programme',short:exercises.length+' selected movements',place:'Flexible',color:'#2b887f',emoji:'✦',exercises};model.customWorkouts=ui.editingCustom?customOptions().map(w=>w.id===id?custom:w):[...customOptions(),custom];ui.customSelected=[];selectedOnlineExercises.clear();ui.customName='My custom workout';ui.editingCustom=null;save();ui.openWorkout=id;tabTo('workout');note('Custom workout saved. Choose to add, replace or repeat it in your rolling schedule.')}
function searchWords(text){
  return text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
}
function editDistance(a,b){
  let row=Array.from({length:b.length+1},(_,index)=>index);
  for(let i=0;i<a.length;i++){
    const next=[i+1];
    for(let j=0;j<b.length;j++){
      next.push(Math.min(next[j]+1,row[j+1]+1,row[j]+(a[i]!==b[j])));
    }
    row=next;
  }
  return row[b.length];
}
function exerciseSearch(exercises,text){
  const term=searchWords(text.slice(0,100));
  if(!term)return {matches:exercises,correction:false};
  const names=exercise=>[exercise.name,programmeExerciseLabel(exercise),...(exercise.aliases||[])].map(searchWords);
  const words=term.split(' ');
  const direct=exercises.map(exercise=>{
    const labels=names(exercise);
    const haystack=[...labels,searchWords(exercise.muscles.join(' '))].join(' ');
    const score=labels.includes(term)?2:words.every(word=>haystack.includes(word))?1:0;
    return {exercise,score};
  }).filter(result=>result.score).sort((a,b)=>b.score-a.score);
  if(direct.length)return {matches:direct.map(result=>result.exercise),correction:false};
  if(term.length<3)return {matches:[],correction:false};
  const limit=term.length<6?1:term.length<13?2:3;
  const close=exercises.map(exercise=>{
    const labels=names(exercise);
    const candidates=words.length===1?labels.flatMap(label=>label.split(' ')):labels;
    return {exercise,distance:Math.min(...candidates.map(label=>editDistance(term,label)))};
  }).filter(result=>result.distance<=limit).sort((a,b)=>a.distance-b.distance).slice(0,5);
  return {matches:close.map(result=>result.exercise),correction:close.length>0};
}
function builderSearchResults(all=builderLibrary()){
  const filtered=all.filter(exercise=>matchesMuscle(exercise,ui.guideMuscle)&&(ui.guideType==='all'||equipment(exercise)===ui.guideType));
  const {matches,correction}=exerciseSearch(filtered,ui.builderSearch);
  return `${correction?`<p role="status" class="tiny muted">Did you mean ${safe(matches[0].name)}?</p>`:''}
    ${matches.length?`<div class="builder-list">${matches.map(exercise=>{
      const selected=ui.customSelected.includes(exercise.id);
      return `<div class="builder-result">
        <button type="button" class="builder-ex ${selected?'chosen':''}" data-act="toggleCustomExercise" data-id="${safe(exercise.id)}" aria-pressed="${selected}">
          ${exercise.image?`<img src="${safe(exercise.image)}" loading="lazy" alt="">`: ''}
          <span class="grow"><b>${safe(programmeExerciseLabel(exercise))}</b><small>${safe(exercise.muscles.join(', '))}</small></span>
          <span class="selection-dot" aria-hidden="true">${selected?'✓':'+'}</span>
        </button>
        ${exercise.image?`<button type="button" class="btn secondary small" data-act="showArt" data-id="${safe(exercise.id)}" aria-label="Enlarge illustration for ${safe(exercise.name)}">Illustration</button>`: ''}
      </div>`;
    }).join('')}</div>`:'<p role="status" class="tiny muted">No matching exercises. Try another spelling or broaden the filters.</p>'}`;
}
function homeStage(exercise){
  return HOME_STAGES.includes(exercise.stage)?exercise.stage:'Added exercises';
}
function programmeSelection(workout,all){
  const available=new Map([...all,...workout.exercises].map(exercise=>[exercise.id,exercise]));
  return ui.customSelected.map(id=>available.get(id)).filter(Boolean);
}
function programmeRows(workout,selected){
  const labels=workout.id==='D'?[...HOME_STAGES,'Added exercises']:[null];
  return labels.map(stage=>{
    const exercises=stage?selected.filter(exercise=>homeStage(exercise)===stage):selected;
    if(!exercises.length)return '';
    return `${stage?`<h3>${stage}</h3>`:''}${exercises.map((exercise,index)=>{
      const name=programmeExerciseLabel(exercise);
      return `<div class="programme-exercise" data-exercise="${safe(exercise.id)}">
        <span>${safe(name)}${exercise.optional?' · Optional':''}</span>
        <div class="programme-exercise-actions">
          ${[[-1,'↑','up'],[1,'↓','down']].map(([step,arrow,direction])=>`<button type="button" class="btn secondary small" data-act="moveProgrammeExercise" data-id="${safe(exercise.id)}" data-step="${step}" aria-label="Move ${safe(name)} ${direction}" ${!exercises[index+step]?'disabled':''}>${arrow}</button>`).join('')}
          <button type="button" class="small-link" data-act="toggleCustomExercise" data-id="${safe(exercise.id)}" aria-label="Remove ${safe(name)}">Remove</button>
        </div>
      </div>`;
    }).join('')}`;
  }).join('');
}
function moveProgrammeExercise(id,step){
  if(!ui.editingProgramme||![-1,1].includes(step))return;
  const workout=getWorkout(ui.editingProgramme);
  const selected=programmeSelection(workout,builderLibrary());
  const exercise=selected.find(item=>item.id===id);
  if(!exercise)return;
  const group=workout.id==='D'?selected.filter(item=>homeStage(item)===homeStage(exercise)):selected;
  const neighbor=group[group.indexOf(exercise)+step];
  if(!neighbor)return;
  const from=ui.customSelected.indexOf(id),to=ui.customSelected.indexOf(neighbor.id);
  [ui.customSelected[from],ui.customSelected[to]]=[ui.customSelected[to],ui.customSelected[from]];
  const scroll=$('.programme-selection').scrollTop;
  const pageScroll=window.scrollY;
  render();
  const row=$(`[data-exercise="${CSS.escape(id)}"]`);
  const sameDirection=row?.querySelector(`[data-step="${step}"]:not([disabled])`);
  (sameDirection||row?.querySelector('[data-step]:not([disabled])'))?.focus({preventScroll:true});
  $('.programme-selection').scrollTop=scroll;
  window.scrollTo(0,pageScroll);
}
function customBuilder(){
  const all=builderLibrary(),selected=ui.customSelected,muscles=muscleGroups(all),types=[...new Set(all.map(equipment))].sort();
  const programme=ui.editingProgramme?getWorkout(ui.editingProgramme):null;
  const selectedExercises=programme?programmeSelection(programme,all):selected.map(id=>all.find(exercise=>exercise.id===id)).filter(exercise=>exercise?.onlineSource);
  return `${programme?`<button type="button" class="back" data-act="cancelProgramme">← Cancel</button><h1>Edit ${safe(programme.name)} exercises</h1><p class="subtitle">Add or remove exercises, or use the arrows to change their order. ${programme.id==='D'?'Home D exercises move within their own stage. ':''}Changes apply to your next workout.</p>`:
    `<div class="kicker">MAKE IT YOURS</div><h1>${ui.editingCustom?'Edit':'Build'} custom programme</h1><p class="subtitle">Select exercises to save as a reusable workout.</p>`}<div class="panel stack">${programme?'':`<label class="field-label" for="custom-name">Workout name</label><input id="custom-name" class="search" value="${safe(ui.customName)}" placeholder="My custom workout">`}<div class="flex-between"><b>${selected.length} selected</b>${programme?'<button type="button" class="small-link" data-act="resetProgramme">Restore defaults</button>':'<button type="button" class="small-link" data-act="customClear">Clear selection</button>'}</div><button type="button" class="btn secondary" data-page="online-exercises">Search online exercises</button> ${programme?`<button type="button" class="btn primary" data-act="saveCustom">Save exercise changes</button><h2>Exercises in this session</h2><div class="programme-selection stack" role="region" tabindex="0" aria-label="Exercises in this session">`:''}${programme?programmeRows(programme,selectedExercises):selectedExercises.map(exercise=>`<div class="flex-between"><span>${safe(exercise.name)}${exercise.optional?' · Optional':''}</span><button type="button" class="small-link" data-act="toggleCustomExercise" data-id="${safe(exercise.id)}" aria-label="Remove ${safe(exercise.name)}">Remove</button></div>`).join('')}${programme?` ${selectedExercises.length?'':'<p class="muted">No exercises selected.</p>'}</div><h2>Add exercises</h2>`:''}<div class="filter-pair"><label>Muscle group<select id="builder-muscle"><option value="all">All muscles</option>${muscles.map(m=>`<option ${m===ui.guideMuscle?'selected':''}>${safe(m)}</option>`).join('')}</select></label><label>Exercise type<select id="builder-type"><option value="all">All types</option>${types.map(t=>`<option ${t===ui.guideType?'selected':''}>${safe(t)}</option>`).join('')}</select></label></div><label class="field-label" for="builder-search">Search exercises by name</label><div class="search-wrap"><input type="search" autocapitalize="off" autocomplete="off" spellcheck="false" class="search" id="builder-search" placeholder="Search exercises..." value="${safe(ui.builderSearch)}"><div class="search-actions"><button type="button" class="btn secondary small" data-act="builderPrompt">Type</button><button type="button" class="btn secondary small" data-act="builderSearch">Search</button><button type="button" class="btn secondary small" data-act="builderClear">Clear</button></div></div><div id="builder-results">${builderSearchResults(all)}</div>${programme?'':`<button class="btn primary full" data-act="saveCustom">${ui.editingCustom?'Update':'Save'} custom workout (${selected.length} exercises)</button>`}</div></div>`}

function customList(){return `<div class="section-title"><h2>Custom programme</h2><span>${customOptions().length} saved</span></div><div class="panel stack"><p class="tiny muted">Create a workout using any exercises from the library, then add it to your rotation or use it instead of one of A–D.</p><button class="btn primary full" data-act="newCustom">+ Build custom workout</button>${customOptions().map(w=>`<div class="flex-between custom-saved"><button class="link" data-act="open" data-id="${w.id}"><b>${safe(w.name)}</b> · ${w.exercises.length} exercises ${model.prefs.rotationAddons.some(a=>a.id===w.id)?'· In rotation':''}</button>${model.prefs.rotationAddons.some(a=>a.id===w.id)?`<button class="small-link" data-act="removeAddon" data-id="${w.id}">Unlink</button>`:''}<button class="small-link" data-act="editCustom" data-id="${w.id}">Edit</button><button class="small-link" data-act="deleteCustom" data-id="${w.id}">Delete</button></div>`).join('')}</div>`}
function customStartControls(w){if(!w.id.startsWith('custom-'))return '';return `<div class="panel stack"><h2>Where should this session go?</h2><p class="tiny muted">Choose a one-off extra workout, add it to the repeating sequence, or replace one A/B/C/D session this cycle. A full recovery day is still recommended after every completed session.</p><label class="choice-row"><input type="radio" name="custom-mode" value="extra" ${ui.customReplace==='extra'?'checked':''}> One-off extra (rotation unchanged)</label><label class="choice-row"><input type="radio" name="custom-mode" value="add" ${ui.customReplace==='add'?'checked':''}> Add to repeating rotation</label><label class="choice-row"><input type="radio" name="custom-mode" value="replace" ${ui.customReplace==='replace'?'checked':''}> Replace a rolling workout once</label><label>${ui.customReplace==='add'?'Insert after':'Replace'} which workout?<select id="custom-target" ${ui.customReplace==='extra'?'disabled':''}>${PROGRAMME.map(z=>`<option value="${z.id}" ${ui.customTarget===z.id?'selected':''}>${safe(z.name)} · ${safe(z.focus)}</option>`).join('')}</select></label></div>`}
function groups(exercises){
  const byMuscle=ui.guideMode==='muscle';
  const categories=byMuscle?muscleGroups(exercises):[...new Set(exercises.map(equipment))].sort();
  const visibleGroups=categories.map(category=>({
    category,items:exercises.filter(exercise=>byMuscle?matchesMuscle(exercise,category):equipment(exercise)===category),
  })).filter(group=>group.items.length);
  const selection=visibleGroups.some(group=>group.category===ui.groupSelection)?ui.groupSelection:'all';
  const shown=selection==='all'?visibleGroups:visibleGroups.filter(group=>group.category===selection);
  if(!shown.length)return '<div class="empty">No exercises match this search.</div>';
  return `<div class="filter-row" aria-label="Filter exercise groups">
    ${['all',...visibleGroups.map(group=>group.category)].map(category=>`<button type="button" class="filter ${selection===category?'selected':''}" aria-pressed="${selection===category}" data-act="groupPick" data-group="${safe(category)}">${category==='all'?'All':safe(category)}</button>`).join('')}
  </div><div class="group-list">${shown.map(({category,items})=>`<section class="group-panel">
    <div class="group-title"><div class="muscle-illustration">${byMuscle?muscleDiagram(category):icon('train')}</div><div><h2>${safe(category)}</h2><p class="tiny muted">${items.length} exercises</p></div></div>
    <div class="group-exercises">${items.map(exercise=>`<button class="group-exercise" data-act="detail" data-id="${safe(exercise.id)}">
      ${exercise.image?`<img src="${safe(exercise.image)}" loading="lazy" alt="">`:''}<span>${safe(exercise.name)}</span>${icon('arrow')}</button>`).join('')}</div>
  </section>`).join('')}</div>`;
}

function muscleDiagram(group){let g=group.toLowerCase(),red='var(--accent)',gray='#c6d2db';let hit=(...words)=>words.some(w=>g.includes(w)),c=(...w)=>hit(...w)?red:gray;
 const person=(back)=>`<g transform="translate(${back?76:0} 0)" stroke="#718296" stroke-width=".65"><circle cx="31" cy="15" r="10" fill="${gray}"/><path d="M17 27 Q31 23 45 27 L47 74 Q31 80 15 74Z" fill="${gray}"/><ellipse cx="11" cy="43" rx="7" ry="17" fill="${c(back?'rear shoulders':'deltoids','shoulders')}"/><ellipse cx="51" cy="43" rx="7" ry="17" fill="${c(back?'rear shoulders':'deltoids','shoulders')}"/><path d="M9 50l-3 21 8 1 3-21z" fill="${c('biceps','triceps','arms')}"/><path d="M53 50l3 21-8 1-3-21z" fill="${c('biceps','triceps','arms')}"/>${back?`<path d="M18 29Q31 40 44 29L44 53Q31 49 18 53Z" fill="${c('back','lats','upper back')}"/><ellipse cx="24" cy="75" rx="10" ry="10" fill="${c('glutes','hips')}"/><ellipse cx="39" cy="75" rx="10" ry="10" fill="${c('glutes','hips')}"/>`:`<ellipse cx="24" cy="36" rx="10" ry="9" fill="${c('chest')}"/><ellipse cx="38" cy="36" rx="10" ry="9" fill="${c('chest')}"/><rect x="23" y="48" width="16" height="20" rx="4" fill="${c('abs','core')}"/><path d="M16 68Q31 81 46 68L44 81H18z" fill="${c('hips')}"/>`}<path d="M18 81L16 112Q16 116 28 116L31 82Z" fill="${c(back?'hamstrings':'quads','legs','thighs')}"/><path d="M44 81L46 112Q46 116 34 116L31 82Z" fill="${c(back?'hamstrings':'quads','legs','thighs')}"/><rect x="18" y="112" width="11" height="24" rx="4" fill="${c('calves')}"/><rect x="34" y="112" width="11" height="24" rx="4" fill="${c('calves')}"/><path d="M18 135L13 141H29V135 M34 135v6H50l-5-6" fill="${gray}"/></g>`;
 return `<svg viewBox="0 0 140 162" role="img" aria-label="Schematic front and rear human muscle locations for ${safe(group)}">${person(false)}${person(true)}<text x="31" y="157" font-size="9" fill="currentColor" text-anchor="middle">Front</text><text x="107" y="157" font-size="9" fill="currentColor" text-anchor="middle">Back</text></svg>`;}

function monthCalendar(){let base=new Date(),first=new Date(base.getFullYear(),base.getMonth()+ui.monthOffset,1),month=first.getMonth(),year=first.getFullYear(),start=(first.getDay()+6)%7,total=new Date(year,month+1,0).getDate(),today=new Date();let byDay={};for(let s of model.sessions){let d=dateOf(s.date);if(d.getFullYear()!==year||d.getMonth()!==month)continue;(byDay[d.getDate()]||=[]).push(s)}let cells=Array.from({length:start+total},(_,i)=>i<start?null:i-start+1);while(cells.length%7)cells.push(null);return `<div class="kicker">YOUR TRAINING DIARY</div><h1>Monthly calendar</h1><p class="subtitle">Completed workouts are recorded here automatically. Tap a marked date to see the sessions you completed.</p><div class="panel stack"><div class="flex-between calendar-controls"><button class="btn secondary small" data-act="monthChange" data-step="-1">← Previous</button><h2>${first.toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</h2><button class="btn secondary small" data-act="monthChange" data-step="1">Next →</button></div><div class="calendar-grid">${['M','T','W','T','F','S','S'].map(x=>`<span class="day-label">${x}</span>`).join('')}${cells.map(day=>day?`<button class="calendar-day ${today.getDate()===day&&today.getMonth()===month&&today.getFullYear()===year?'today':''} ${byDay[day]?.length?'has-workout':''}" data-act="calendarDay" data-day="${day}"><b>${day}</b><span>${(byDay[day]||[]).map(s=>`<i title="${safe((s.workoutName||getWorkout(s.workout).name))}"></i>`).join('')}</span></button>`:'<span class="calendar-empty"></span>').join('')}</div><div class="calendar-details" id="calendar-details"><h3>Sessions this month</h3>${Object.keys(byDay).length?Object.entries(byDay).sort((a,b)=>Number(b[0])-Number(a[0])).map(([d,list])=>list.map(s=>`<button class="history-row" data-act="historyDetail" data-id="${safe(s.id)}"><span><b>${d} ${first.toLocaleDateString('en-GB',{month:'short'})} · ${safe((s.workoutName||getWorkout(s.workout).name))}</b><small>${totalSets(s)} sets completed</small></span>${icon('arrow')}</button>`).join('')).join(''):'<p class="tiny muted">No workouts recorded this month yet.</p>'}</div></div>`}
function lightbox() {
  const x = byId(ui.guideId);
  if (!x) return;
  const source = x.image || scannedIllustration(x);
  if (source) showExerciseArt(x.name, source, x.image ? x.note || 'Move slowly and use a comfortable range.' : '');
}

function showExerciseArt(name, source, note = '') {
  const dialog = document.createElement('dialog');
  dialog.className = 'art-modal';
  dialog.setAttribute('aria-labelledby', 'art-title');
  dialog.innerHTML = `
    <div class="art-layout">
      <div class="art-header">
        <h2 id="art-title">${safe(name)}</h2>
        <button type="button" class="btn secondary small" data-act="closeArt" autofocus>Close ×</button>
      </div>
      <div class="art-frame">
        <img src="${safe(source)}" alt="Full exercise illustration of ${safe(name)}">
      </div>
      ${note ? `<p>${safe(note)}</p>` : ''}
    </div>`;
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.appendChild(dialog);
  dialog.showModal();
}
window.MyStrengthShowArt = showExerciseArt;

function scannedIllustration(exercise) {
  return exercise.kind === 'scanned' ? window.MyStrengthAI?.illustrationFor(exercise.name) : null;
}
function audioUnlock(){if(!model.prefs.sound)return;try{audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==='suspended')audioCtx.resume()}catch{}}
function beep(kind='tick'){if(!model.prefs.sound)return;try{audioUnlock();if(!audioCtx)return;let o=audioCtx.createOscillator(),g=audioCtx.createGain(),v=model.prefs.volume==='soft'?.035:model.prefs.volume==='loud'?.2:.095;let duration=kind==='finish'?.65:kind==='half'?.13:.11;o.type='sine';o.frequency.value=kind==='finish'?880:kind==='start'?760:kind==='half'?620:kind==='last'?900:520;g.gain.setValueAtTime(0.001,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(v*(kind==='finish'?1.3:1),audioCtx.currentTime+.018);g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+duration);o.connect(g);g.connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+duration+.01)}catch{}}

function icon(name){let paths={home:'<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 21v-7h6v7"/>',train:'<path d="M2 10v4m3-6v8m3-6v4m8-4v4m3-6v8m3-6v4M2 12h20"/>',guide:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h4"/>',progress:'<path d="m3 18 6-7 4 3 8-10"/><path d="M16 4h5v5"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>',ai:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M9 9l6 3-6 3z"/>',history:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',check:'<path d="m4 12 5 5L20 6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',arrow:'<path d="m5 12 14 0m-6-6 6 6-6 6"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4M17.6 17.6 19 19M19 5l-1.4 1.4M6.4 17.6 5 19"/>',moon:'<path d="M20 15A8 8 0 0 1 9 4a8 8 0 1 0 11 11z"/>',pause:'<path d="M8 5v14M16 5v14"/>',play:'<path d="m8 5 12 7-12 7z"/>',refresh:'<path d="M20 7A8 8 0 1 0 21 12M20 3v5h-5"/>'};return `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name]||paths.home}</svg>`}
function tabTo(page){if(page!=='online-exercises')ui.sessionOnline=false;ui.page=page;render();window.scrollTo(0,0)}
function workoutButton(w){let count=newSessions().filter(s=>s.workout===w.id).length;return `<button class="workout-tile" data-act="open" data-id="${w.id}"><span class="workout-symbol" style="background:${w.color}23;color:${w.color}">${w.emoji}</span><span class="grow"><b>${safe(w.name)}</b><small>${safe(w.focus)} · ${count} logged</small></span>${icon('arrow')}</button>`}
function train(){
  const info=nextInfo(),recent=sessionsSorted().slice(0,3);
  const recentWorkouts=model.sessions.filter(session=>now()-Number(session.date)<28*86400000);
  const sets=recentWorkouts.reduce((count,session)=>count+totalSets(session),0);
  return `<h1>Train</h1>
    ${model.draft?`<section class="hero">
      <span class="eyebrow">WORKOUT IN PROGRESS</span>
      <h2>${safe(getWorkout(model.draft.workout).name)}</h2>
      <p>${totalSets(model.draft)} sets completed</p>
      <div class="hero-actions"><button class="btn primary" data-act="resume">Resume workout</button><button class="btn secondary" data-act="schedule">Plan next workout</button></div>
    </section>`:`<section class="hero">
      <div class="flex-between"><span class="eyebrow">NEXT WORKOUT</span><span class="status ${info.ready?'ready':'recover'}">${info.ready?'Ready':'Rest day'}</span></div>
      <h2>${safe(info.next.name)} <span>· ${safe(info.next.focus)}</span></h2>
      ${info.last?`<p>Last workout ${dateShort(info.last.date)} · Next eligible ${dateLong(info.eligible)}</p>`:''}
      <div class="hero-actions"><button class="btn primary" data-act="open" data-id="${safe(info.next.id)}">View workout ${icon('arrow')}</button><button class="btn secondary" data-act="schedule">Change workout</button></div>
      ${info.ready?'':'<div class="hero-hint">You can start early if you feel ready.</div>'}
    </section>`}
    <div class="section-title"><h2>Your rolling programme</h2></div>
    <div class="workout-list">${rotationList().map(workoutButton).join('')}</div>
    ${customList()}
    <div class="section-title"><h2>Recent activity</h2><button class="link" data-page="history">Training history</button></div>
    <div class="summary-grid stats-two">
      <div class="mini-stat"><span>Workouts</span><strong>${recentWorkouts.length}</strong><small>last 28 days</small></div>
      <div class="mini-stat"><span>Completed sets</span><strong>${sets}</strong><small>last 28 days</small></div>
    </div>
    ${recent.length?`<div class="panel">${recent.map(session=>`<button class="history-row" data-act="historyDetail" data-id="${safe(session.id)}"><span><b>${safe(session.workoutName||getWorkout(session.workout).name)}</b><small>${dateShort(session.date)} · ${totalSets(session)} sets</small></span>${icon('arrow')}</button>`).join('')}</div>`:'<div class="empty">Your training history starts when you finish a workout.</div>'}`;
}
function schedule(){let info=nextInfo();return `<button class="back" data-page="train">← Train</button><div class="kicker">FLEXIBLE TRAINING</div><h1>Plan your next session</h1><p class="subtitle">No fixed weekdays or calendar-week resets.</p><div class="panel stack"><label class="field-label">Suggested workout</label><div class="pick-grid">${rotationList().map(w=>`<button class="pick ${info.next.id===w.id?'active':''}" data-act="manual" data-id="${w.id}"><b>${w.name}</b><small>${safe(w.focus)}</small></button>`).join('')}</div><button class="btn secondary full" data-act="automatic">Use automatic rotation instead</button><label class="field-label" for="restDays">Full rest days between sessions</label><select id="restDays" data-pref="restDays"><option value="1" ${model.prefs.restDays==1?'selected':''}>1 full day (default)</option><option value="2" ${model.prefs.restDays==2?'selected':''}>2 full days</option><option value="3" ${model.prefs.restDays==3?'selected':''}>3 full days</option></select><div class="info">${info.last?`After ${dateLong(info.last.date)}, the next recommended eligible day is <b>${dateLong(info.eligible)}</b>.`:'You can begin with any session today.'} You can always override this recommendation.</div></div><h2 class="minor-heading">Upcoming rotation</h2><div class="panel">${Array.from({length:rotationList().length},(_,i)=>i).map(i=>{let cycle=rotationList(),idx=(cycle.findIndex(w=>w.id===info.next.id)+i)%cycle.length,w=cycle[idx],d=info.last?plusCalendarDays(info.eligible,i*(Number(model.prefs.restDays)+1)):plusCalendarDays(now(),i*(Number(model.prefs.restDays)+1));return `<div class="schedule-row"><span class="schedule-num">${i+1}</span><span class="grow"><b>${w.name}</b><small>${w.focus}</small></span><span class="muted">${dateLong(d)}</span></div>`}).join('')}</div><p class="tip">These dates are suggestions only. Completing a workout, not merely selecting it, moves the rotation forward. If you train later, future suggestions shift automatically.</p>`}
function openWorkout(){let w=getWorkout(ui.openWorkout),rec=previousFor(w.exercises[0]?.id);return `<button class="back" data-page="train">← All workouts</button><div class="kicker">${w.place==='Home'?'AT-HOME TRAINING':'GYM TRAINING'}</div><h1>${w.name} <span class="muted">· ${w.focus}</span></h1><p class="subtitle">${w.id==='D'?'Guided mobility, functional strength, isometrics and stretching. Approximately 35–45 minutes.':'Strength work first. Use controlled technique and record your actual working sets.'}</p>${customStartControls(w)}<div class="panel flex-between"><div><b>${w.exercises.filter(x=>!x.optional).length} movements</b><p class="tiny muted">Repeat in the rolling A → B → C → D sequence</p></div><button class="btn primary" data-act="start" data-id="${w.id}">${model.draft?.workout===w.id?'Resume':'Start'} workout →</button>${PROGRAMME.some(workout=>workout.id===w.id)?`<button type="button" class="btn secondary" data-act="editProgramme" data-id="${safe(w.id)}">Edit exercises</button>`: ''}</div><div class="section-title"><h2>Exercise guide</h2><span>Tap for coaching tips</span></div><div class="exercise-list">${w.exercises.filter(x=>!x.optional||model.prefs.includeOptional).map(x=>`<button class="exercise-row" data-act="detail" data-id="${x.id}">${x.image?`<img loading="lazy" class="art-contain" src="${safe(x.image)}" alt="${safe(x.name)} exercise guide">`: ''}<span class="grow"><b>${safe(programmeExerciseLabel(x))}</b><small>${safe(x.dose)}${x.optional?' · Optional':''}</small></span>${icon('arrow')}</button>`).join('')}</div>`}
function isTimedExercise(exercise){
  return exercise.unit==='sec'||exercise.kind==='isometric'||exercise.kind==='stretch';
}
function canLogBodyweight(exercise){
  return ['kg','reps'].includes(exercise.unit)&&exercise.stage!=='cardio'&&!isTimedExercise(exercise);
}
function logsBodyweight(draft,exercise){
  if(!canLogBodyweight(exercise))return false;
  const existingLoad=draft.entries?.[exercise.id]?.some(set=>Number(set.weight)>0);
  return draft.bodyweight?.[exercise.id]??(!existingLoad&&(exercise.unit==='reps'||exercise.kind==='bodyweight'||exercise.id==='pullups'));
}
function logsWeight(draft,exercise){
  if(canLogBodyweight(exercise))return !logsBodyweight(draft,exercise);
  return exercise.unit==='kg'&&exercise.stage!=='cardio';
}
function updateBodyweight(input){
  const draft=model.draft;
  const exercise=byId(input.dataset.bodyweight);
  if(!draft?.entries?.[exercise?.id]||!canLogBodyweight(exercise))return;
  draft.bodyweight={...draft.bodyweight,[exercise.id]:input.checked};
  const scroll=window.scrollY;
  save();
  render();
  document.getElementById(input.id)?.focus({preventScroll:true});
  window.scrollTo(0,scroll);
}
function programmeExerciseLabel(exercise){
  return exercise.id==='bikeeasy'?'Warm-up cardio':CARDIO_MACHINES[exercise.id]?.name||exercise.name;
}
function cardioMachineFor(draft,exercise){
  if(exercise?.unit!=='min')return null;
  const fallback=exercise.id==='bikeeasy'?'cycle':exercise.id;
  if(!Object.hasOwn(CARDIO_MACHINES,fallback))return null;
  const setting=draft.cardioMachines?.[exercise.id];
  return CARDIO_MACHINES[Object.hasOwn(CARDIO_MACHINES,setting)?setting:fallback];
}
function exercisePrevious(exercise){
  const machine=cardioMachineFor(model.draft,exercise);
  return previousFor(machine?.id||exercise.id)
    ||(exercise.id==='bikeeasy'&&machine?.id==='cycle'?previousFor('bikeeasy'):null);
}
function selectCardioMachine(button){
  const draft=model.draft;
  const id=button.dataset.id,machine=button.dataset.machine;
  const exercise=byId(id);
  if(!draft?.entries?.[id]||!cardioMachineFor(draft,exercise)||!Object.hasOwn(CARDIO_MACHINES,machine))return;
  draft.cardioMachines={...draft.cardioMachines,[id]:machine};
  save();
  renderKeepingPosition(`#ex-${CSS.escape(id)} [data-machine="${machine}"]`);
}
function workoutEntries(draft,exercises){
  const bodyweight={...draft.bodyweight},entries={...draft.entries};
  const cardioEntries=new Map(),snapshots=new Map();
  for(const exercise of draft.retiredExercises||[])entries[exercise.id]=draftCompletedSets(draft,exercise.id);
  for(const exercise of exercises){
    const machine=cardioMachineFor(draft,exercise);
    const snapshot={id:exercise.id,name:exercise.name,muscles:exercise.muscles,unit:exercise.unit};
    if(machine){
      const logged=entries[exercise.id]||[];
      cardioEntries.set(machine.id,[...(cardioEntries.get(machine.id)||[]),...logged]);
      delete entries[exercise.id];
      snapshots.set(machine.id,{...snapshot,id:machine.id,name:machine.name});
    }else{
      snapshots.set(exercise.id,snapshot);
      if(!logsBodyweight(draft,exercise))continue;
      bodyweight[exercise.id]=true;
      if(entries[exercise.id])entries[exercise.id]=entries[exercise.id].map(set=>({...set,weight:''}));
    }
  }
  for(const [id,sets] of cardioEntries)entries[id]=sets;
  return {entries,bodyweight,exerciseSnapshots:[...snapshots.values()]};
}
function recordedUnit(session,id){
  return session.exerciseSnapshots?.find(item=>item.id===id)?.unit||byId(id)?.unit;
}
function recordedSet(session,id,set){
  const unit=recordedUnit(session,id);
  const load=session.bodyweight?.[id]?'Bodyweight · ':set.weight?`${safe(set.weight)} kg · `:'';
  if(set.seconds)return `${load}${safe(set.seconds)} sec`;
  return `${load}${safe(set.reps||'–')} ${unit==='min'?'min':'reps'}`;
}
function setDefaults(x){return Array.from({length:x.sets||1},()=>({weight:'',reps:'',seconds:'',done:false}))}
function startWorkout(id,focus){if(model.draft&&model.draft.workout!==id){if(!confirm('You have another unfinished workout. Replace its draft? (Completed sessions remain safe.)'))return;}let w=getWorkout(id);if(model.draft?.workout!==id){let entries={};for(let x of w.exercises)entries[x.id]=setDefaults(x);model.draft={workout:id,started:now(),entries,notes:'',rounds:{},customMode:id.startsWith('custom-')?ui.customReplace:null,addonAfter:id.startsWith('custom-')?ui.customTarget:null,extra:id.startsWith('custom-')&&ui.customReplace==='extra',rotationSlot:id.startsWith('custom-')&&(ui.customReplace==='replace'?ui.customTarget:ui.customReplace==='add'?id:null)};save()}ui.openWorkout=id;tabTo('active');if(focus){setTimeout(()=>document.getElementById('ex-'+focus)?.scrollIntoView({behavior:'smooth',block:'start'}),50)}}
function copyPrevious(id){const exercise=byId(id);if(!model.draft||!exercise)return;let prev=exercisePrevious(exercise);if(!prev)return;let entry=model.draft.entries[id],from=prev.sets.filter(z=>z.done);entry.forEach((z,i)=>{let p=from[i]||from[from.length-1];if(p){z.weight=String(p.weight??'');z.reps=String(p.reps??'');z.seconds=String(p.seconds??'');z.done=false}});save();render();note('Previous set values copied. Check them before training.')}
function suggestion(x){if(!logsWeight(model.draft,x)||x.stage==='warmup')return null;let last=previousFor(x.id);if(!last||last.s.bodyweight?.[x.id])return null;let sets=last.sets.filter(z=>z.done);if(sets.length<x.sets||!sets.every(z=>Number(z.reps)>=x.hi&&Number(z.weight)>0))return null;let weights=sets.map(z=>Number(z.weight)),min=Math.min(...weights),max=Math.max(...weights);if(min!==max)return null;let increment=['squat','rdl','legpress','thrust','reverse','calfstand'].includes(x.id)?5:2.5;return `You reached ${x.hi} reps in all ${x.sets} sets last time. Consider ${min+increment} kg next time if technique and effort were good.`}
function setMarkup(x,i,z){const prior=exercisePrevious(x);const previous=prior?.sets?.[i];const isTime=isTimedExercise(x);const hasWeight=logsWeight(model.draft,x);let valueField=x.unit==='min'?'minutes':isTime?'seconds':'reps';let v=isTime?z.seconds:z.reps;const entry=(key,label,value)=>`<button type="button" class="entry-box entry-button" data-act="numberEntry" data-id="${x.id}" data-i="${i}" data-field="${key}" aria-label="Enter ${label.toLowerCase()} for ${safe(x.name)} set ${i+1}"><span>${label}</span><strong>${safe(value)||'<em>Tap to enter</em>'}</strong></button>`;return `<div class="set-row ${z.done?'completed':''}"><span class="set-number">${i+1}</span>${hasWeight?entry('weight','KG',z.weight):''}${entry(isTime?'seconds':'reps',valueField.toUpperCase(),v)}<button class="set-check ${z.done?'checked':''}" data-act="tick" data-id="${x.id}" data-i="${i}" aria-label="${z.done?'Undo':'Complete'} set ${i+1}">${icon('check')}</button>${isTime&&x.timer!==false?`<button class="timer-mini" data-act="holdStart" data-id="${x.id}" data-i="${i}" aria-label="Start ${x.name} timer">${icon('clock')}</button>`:''}${previous?`<small class="set-prev">Last: ${recordedSet(prior.s,x.id,previous)}</small>`:''}</div>`}
function stageGroup(w,stage){let list=w.exercises.filter(x=>x.stage===stage&&(!x.optional||model.prefs.includeOptional));if(!list.length)return '';let sets=list.reduce((m,x)=>Math.max(m,x.sets),1),done=model.draft.rounds[stage]||0;return `<section class="stage"><div class="stage-heading"><div><span class="eyebrow">HOME D · ${stage.toUpperCase()}</span><h2>${stage==='Mobility'?'Joint mobility':stage==='Circuit'?'Functional circuit':stage==='Isometrics'?'Isometric holds':stage==='Cool-down'?'Cool-down stretches':'Extra movements'}</h2><small>${stage==='Circuit'||stage==='Isometrics'?`${sets} rounds · Rest as needed`:'Controlled movement · Stay within a comfortable range'}</small></div>${(stage==='Circuit'||stage==='Isometrics')?`<span class="round-pill">Round ${Math.min(done+1,sets)} / ${sets}</span>`:''}</div>${list.map(x=>exerciseLive(x)).join('')}${(stage==='Circuit'||stage==='Isometrics')?`<button class="btn secondary full" data-act="round" data-id="${stage}">${done>=sets?'Rounds completed ✓':`Mark round ${done+1} complete`}</button>`:''}</section>`}
function cardioLive(exercise,machine){
  const id=exercise.id,sets=model.draft.entries[id];
  const complete=sets.filter(set=>set.done).length;
  const prior=exercisePrevious(exercise);
  const instructions=exercise.id==='bikeeasy'||exercise.id===machine.id?exercise.note:'';
  const title=exercise.id==='bikeeasy'?'Warm-up cardio':'Cardio';
  return `<section class="exercise-live cardio-card" id="ex-${safe(id)}">
    <h3>${title}</h3>
    <div class="segmented cardio-machines" role="group" aria-label="Cardio machine">
      ${Object.values(CARDIO_MACHINES).map(option=>`<button type="button" class="${option.id===machine.id?'on':''}" data-act="cardioMachine" data-id="${safe(id)}" data-machine="${option.id}" aria-pressed="${option.id===machine.id}">${option.name}</button>`).join('')}
    </div>
    <div class="exercise-top">
      <button type="button" class="exercise-illustration" data-act="detail" data-id="${machine.id}" aria-label="${machine.name} guide"><img loading="lazy" class="art-contain" src="${machine.image}" alt=""></button>
      <div class="grow"><h4>${machine.name}</h4><p>${safe(exercise.dose)} · ${complete}/${exercise.sets} completed</p></div>
    </div>
    ${instructions?`<p class="exercise-note">${safe(instructions)}</p>`:''}
    ${prior?`<div class="last-wrap"><span>Last: ${dateShort(prior.s.date)}</span><button type="button" class="small-link" data-act="copy" data-id="${safe(id)}">Copy last values</button></div>`:''}
    <div class="set-head"><span>SET</span><span>MINUTES</span><span>DONE</span></div>
    ${sets.map((set,index)=>setMarkup({...exercise,name:machine.name},index,set)).join('')}
  </section>`;
}
function exerciseLive(x){const machine=cardioMachineFor(model.draft,x);if(machine)return cardioLive(x,machine);let arr=model.draft.entries[x.id];const scannedArt=scannedIllustration(x);const art=x.image||scannedArt;let last=previousFor(x.id);let sugg=suggestion(x);let completedCount=arr.filter(z=>z.done).length;return `<section class="exercise-live" id="ex-${x.id}"><div class="exercise-top">${art?`<button class="exercise-illustration" data-act="${scannedArt ? 'showArt' : 'detail'}" data-id="${x.id}"${scannedArt?` aria-label="Enlarge ${safe(x.name)} anatomical illustration"`: ''}><img loading="lazy" class="art-contain" src="${safe(art)}" alt="Exercise technique illustration for ${safe(x.name)}"></button>`:''}<div class="grow"><span class="exercise-tag">${x.kind==='isometric'?'ISOMETRIC':x.stage?.toUpperCase()||'STRENGTH'}</span><h3>${safe(x.name)}</h3><p>${logsBodyweight(model.draft,x)?'Reps':safe(x.dose)} · ${completedCount}/${x.sets} completed</p>${x.image||x.onlineSource?`<button class="text-btn" data-act="detail" data-id="${x.id}">Technique guide ↗</button>`:''}</div></div>${canLogBodyweight(x)?`<label class="toggle-row exercise-bodyweight"><input type="checkbox" id="bodyweight-${safe(x.id)}" data-bodyweight="${safe(x.id)}" ${logsBodyweight(model.draft,x)?'checked':''}> Bodyweight</label>`:''}${x.note?`<p class="exercise-note">${safe(x.note)}</p>`:''}${last?`<div class="last-wrap"><span>Last: ${dateShort(last.s.date)}</span><button class="small-link" data-act="copy" data-id="${x.id}">Copy last values</button></div>`:''}${sugg?`<div class="suggestion">${icon('progress')} ${safe(sugg)}</div>`:''}<div class="set-head"><span>SET</span>${logsWeight(model.draft,x)?'<span>WEIGHT</span>':''}<span>${isTimedExercise(x)?(x.timer===false?'SECONDS':'HOLD'):x.unit==='min'?'MINUTES':'REPS'}</span><span>DONE</span></div>${arr.map((z,i)=>setMarkup(x,i,z)).join('')}</section>`}
function startSessionExerciseEdit(replacement=null){
  if(!model.draft)return;
  ui.sessionReplacement=replacement;
  ui.sessionSearch='';
  tabTo('session-exercises');
}
function draftCompletedSets(draft,id){
  return (draft.entries[id]||[]).filter(set=>set.done);
}
function sessionExerciseResults(exercises=scanExerciseList(model.draft)){
  const used=new Set(exercises.map(exercise=>exercise.id));
  const available=new Map([...builderLibrary(),...scannedExerciseLibrary(),...(model.draft.retiredExercises||[])]
    .map(exercise=>[exercise.id,exercise]));
  const {matches}=exerciseSearch([...available.values()].filter(exercise=>!used.has(exercise.id)),ui.sessionSearch);
  return matches.length?`<div class="exercise-list">${matches.map(exercise=>`<button type="button" class="exercise-row" data-act="selectSessionExercise" data-id="${safe(exercise.id)}">
    ${exercise.image?`<img src="${safe(exercise.image)}" loading="lazy" alt="">`:''}<span class="grow"><b>${safe(programmeExerciseLabel(exercise))}</b>
    <small>${safe(exercise.muscles.join(' · '))}</small></span>${icon('arrow')}</button>`).join('')}</div>`:'<p class="muted" role="status">No available exercises match this search.</p>';
}
function sessionExerciseEditor(){
  const draft=model.draft;
  if(!draft)return train();
  const exercises=scanExerciseList(draft);
  const replacement=exercises.find(exercise=>exercise.id===ui.sessionReplacement);
  const visible=draft.workout==='D'&&!model.prefs.includeOptional?exercises.filter(exercise=>!exercise.optional):exercises;
  return `<button type="button" class="back" data-page="active">← Back to workout</button>
    <h1>Edit this workout</h1>
    <p class="subtitle">Changes apply to this workout. Completed sets stay in your log.</p>
    ${!replacement?`<section class="panel stack" aria-label="Current workout exercises"><h2>Current exercises</h2>
      ${visible.length?visible.map(exercise=>`<div class="programme-exercise">
        <span>${safe(programmeExerciseLabel(exercise))}</span>
        <div class="programme-exercise-actions">
          <button type="button" class="btn secondary small" data-act="replaceSessionExercise" data-id="${safe(exercise.id)}" aria-label="Replace ${safe(programmeExerciseLabel(exercise))}">Replace</button>
          <button type="button" class="small-link" data-act="removeSessionExercise" data-id="${safe(exercise.id)}" aria-label="Remove ${safe(programmeExerciseLabel(exercise))}">Remove</button>
        </div></div>`).join(''):'<p class="muted">No exercises in this workout.</p>'}</section>`:''}
    <section class="panel stack">
      <div class="flex-between"><h2>${replacement?'Replace '+safe(programmeExerciseLabel(replacement)):'Add an exercise'}</h2>
        ${replacement?'<button type="button" class="btn secondary small" data-act="editSessionExercises">Cancel replacement</button>':''}</div>
      <label class="field-label" for="session-exercise-search">Search exercises</label>
      <input class="search" type="search" id="session-exercise-search" autocomplete="off" placeholder="Search by name or muscle" value="${safe(ui.sessionSearch)}">
      <button type="button" class="btn secondary" data-act="sessionOnlineSearch">Search online exercises</button>
      <div id="session-exercise-results">${sessionExerciseResults(exercises)}</div>
    </section>`;
}
function changeSessionExercise(removeId,exercise){
  const draft=model.draft;
  if(!draft)return;
  const exercises=scanExerciseList(draft);
  const index=exercises.findIndex(item=>item.id===removeId);
  if(removeId&&index<0)return;
  if(exercise&&exercises.some(item=>item.id===exercise.id)){
    note('That exercise is already in this workout.');
    return;
  }
  const removed=index<0?null:exercises[index];
  const retired=new Map((draft.retiredExercises||[]).map(item=>[item.id,item]));
  const kept=removed?draftCompletedSets(draft,removed.id).length:0;
  if(removed){
    if(hold.id===removed.id)holdStop(false);
    if(kept){
      retired.set(removed.id,removed);
    }else{
      delete draft.entries[removed.id];
      if(draft.bodyweight)delete draft.bodyweight[removed.id];
      if(draft.cardioMachines)delete draft.cardioMachines[removed.id];
    }
  }
  const replacements=[];
  if(exercise){
    const original=retired.get(exercise.id)||exercise;
    const stage=draft.workout==='D'&&removed
      ? (HOME_STAGES.includes(removed.stage)?removed.stage:HOME_STAGES.includes(original.stage)?undefined:original.stage)
      : original.stage;
    const replacement={...original,stage,optional:false};
    replacements.push(replacement);
    retired.delete(exercise.id);
    draft.entries[exercise.id]??=setDefaults(replacement);
  }
  draft.programmeExercises=exercises.slice();
  draft.programmeExercises.splice(index<0?exercises.length:index,removed?1:0,...replacements);
  delete draft.scannedExercises;
  draft.retiredExercises=[...retired.values()];
  ui.sessionReplacement=null;
  save();
  if(exercise){
    startWorkout(draft.workout,exercise.id);
    note(removed?'Exercise replaced for this workout.':'Exercise added to this workout.');
  }else{
    renderKeepingPosition('.back');
    note(kept?'Exercise removed. Its completed sets are kept.':'Exercise removed from this workout.');
  }
}
function chooseSessionExercise(exercise){
  if(exercise)changeSessionExercise(ui.sessionReplacement,exercise);
}

function active(){if(!model.draft)return train();let w=workoutForDraft(model.draft),done=totalSets(model.draft),all=Object.values(model.draft.entries).reduce((n,sets)=>n+sets.length,0)-(model.draft.retiredExercises||[]).reduce((n,exercise)=>n+(model.draft.entries[exercise.id]||[]).filter(set=>!set.done).length,0);return `<div class="sticky-workout"><div><span class="kicker">ACTIVE WORKOUT</span><h2>${w.name} · ${w.focus}</h2><small>${done} of ${all} sets completed · Entries save as you type</small></div><div class="workout-edit-actions"><button type="button" class="btn secondary small" data-act="editSessionExercises">Edit exercises</button><button class="btn secondary small" data-act="pauseWorkout">Exit</button></div></div>${w.id==='D'?`<div class="info">Follow each stage in order. Timers record your actual hold duration. The optional moves can be enabled in Settings.</div>${HOME_STAGES.map(stage=>stageGroup(w,stage)).join('')}${w.exercises.filter(x=>homeStage(x)==='Added exercises').concat(scanAdditions(model.draft,w)).map(exerciseLive).join('')}`:scanExerciseList(model.draft).map(x=>exerciseLive(x)).join('')}<div class="panel stack"><label class="field-label" for="session-notes">Session notes (optional)</label><textarea id="session-notes" rows="2" placeholder="How did the workout feel?">${safe(model.draft.notes||'')}</textarea><div class="action-row"><button class="btn secondary" data-act="discard">Discard draft</button><button class="btn primary" data-act="finish">Finish & save workout</button></div></div>`}
function finish(){if(!model.draft)return;let count=totalSets(model.draft);if(count===0){note('Complete at least one set before saving.');return}if(!confirm(`Save ${getWorkout(model.draft.workout).name} with ${count} completed sets?`))return;const {programmeExercises,cardioMachines,retiredExercises,...draft}=model.draft;const exercises=[...scanExerciseList(model.draft),...(retiredExercises||[])];let s={...draft,...workoutEntries(model.draft,exercises),id:'v2-'+now()+'-'+Math.random().toString(36).slice(2,7),date:now(),legacy:false,workoutName:getWorkout(model.draft.workout).name};model.sessions.push(s);if(s.customMode==='add'&&!model.prefs.rotationAddons.some(a=>a.id===s.workout)){model.prefs.rotationAddons.push({id:s.workout,after:s.addonAfter||'D'})}model.draft=null;model.prefs.manualNext=null;save();restStop();holdStop(false);tabTo('history');note('Workout saved. Your next session has updated.');}
function guideResults(){
  const workouts=PROGRAMME.map(programmeWorkout);
  const groupsView=ui.guideView==='groups';
  const plan=workouts.find(workout=>workout.id===ui.guideFilter);
  const entries=new Map();
  for(const exercise of plan&&!groupsView?plan.exercises:[...library(),...workouts.flatMap(workout=>workout.exercises),...customOptions().flatMap(workout=>workout.exercises),...scannedExerciseLibrary()]){
    if(!entries.has(exercise.id)&&(!exercise.optional||model.prefs.includeOptional))entries.set(exercise.id,exercise);
  }
  const {matches,correction}=exerciseSearch([...entries.values()],ui.guideSearch);
  if(groupsView)return groups(matches);
  const suggestions=correction?`<p class="tiny muted" role="status">Did you mean ${safe(matches[0].name)}?</p>`:'';
  return `${suggestions}${matches.length?`<div class="exercise-list">${matches.map(exercise=>{
    const image=exercise.image||scannedIllustration(exercise);
    return `<button class="exercise-row" data-act="detail" data-id="${safe(exercise.id)}">
      ${image?`<img loading="lazy" class="art-contain" src="${safe(image)}" alt="">`:''}
      <span class="grow"><b>${safe(exercise.name)}</b><small>${safe(exercise.muscles.join(' · '))}</small></span>${icon('arrow')}
    </button>`;
  }).join('')}</div>`:'<div class="empty">No exercises match this search.</div>'}`;
}
function guide(){
  const groupsView=ui.guideView==='groups';
  return `<h1>Exercise guide</h1>
    <div class="segmented" role="group" aria-label="Guide view">
      ${[['exercises','Exercises'],['groups','Groups']].map(([id,label])=>`<button type="button" data-act="guideView" data-view="${id}" aria-pressed="${ui.guideView===id}" class="${ui.guideView===id?'on':''}">${label}</button>`).join('')}
    </div>
    <label class="field-label guide-search-label" for="guide-search">Search exercises</label>
    <div class="search-wrap"><input type="search" autocapitalize="off" autocomplete="off" class="search" id="guide-search" placeholder="Search by name or muscle" value="${safe(ui.guideSearch)}">
      <button type="button" class="btn secondary small" data-act="guideClear">Clear</button></div>
    ${groupsView?`<div class="segmented" role="group" aria-label="Group exercises by">
      ${[['muscle','Muscle groups'],['type','Exercise types']].map(([id,label])=>`<button type="button" data-act="groupMode" data-mode="${id}" aria-pressed="${ui.guideMode===id}" class="${ui.guideMode===id?'on':''}">${label}</button>`).join('')}
    </div>`:`<details class="panel machine-guides"><summary>Machine demonstrations</summary><div class="machine-guide-list">
      ${machineGuides.map(machine=>`<button type="button" class="btn secondary small" data-act="detail" data-id="${safe(machine.exerciseId)}">${safe(machine.name)}</button>`).join('')}
    </div></details>
    <div class="filter-row" aria-label="Filter by workout">${[{id:'all',name:'All'},...PROGRAMME].map(workout=>`<button type="button" class="filter ${ui.guideFilter===workout.id?'selected':''}" aria-pressed="${ui.guideFilter===workout.id}" data-filter="${workout.id}">${workout.name}</button>`).join('')}</div>`}
    <div id="guide-results">${guideResults()}</div>`;
}

function scannedExerciseDetail(exercise){
  const image=scannedIllustration(exercise);
  return `<button class="back" data-act="detailBack">← Back</button>
    <h1>${safe(exercise.name)}</h1>
    <section class="panel stack">${image?`<button type="button" class="detail-zoom" data-act="showArt" data-id="${safe(exercise.id)}">
      <img class="detail-art" src="${safe(image)}" alt="Illustration of ${safe(exercise.name)}">
      <span>Enlarge illustration</span></button>`:''}
      <p>Check the instructions on the equipment. A reviewed guide is unavailable for this exercise.</p>
    </section>`;
}
function onlineExerciseDetail(exercise){
  return `<button class="back" data-act="detailBack">← Back</button>
    <h1>${safe(exercise.name)}</h1>
    <section class="panel stack">
      ${exercise.image?`<button type="button" class="detail-zoom" data-act="showArt" data-id="${safe(exercise.id)}">
        <img class="detail-art" src="${safe(exercise.image)}" alt="Demonstration of ${safe(exercise.name)}">
        <span>Enlarge demonstration</span>
      </button>`:''}
      ${window.MyStrengthOnline.guide(exercise)}
    </section>`;
}
function detail(){let x=byId(ui.guideId),w=PROGRAMME.map(programmeWorkout).find(w=>w.exercises.some(z=>z.id===x?.id));if(!x)return guide();if(x.kind==='scanned')return scannedExerciseDetail(x);if(x.onlineSource==='ExerciseDB')return onlineExerciseDetail(x);let last=previousFor(x.id);const machine=machineGuides.find(item=>item.exerciseId===x.id);return `<button class="back" data-act="detailBack">← Back</button><div class="kicker">ANATOMICAL GUIDE</div><h1>${safe(x.name)}</h1><p class="subtitle">${safe(x.dose)}</p>${machine?`<exercise-motion class="panel" data-machine="${machine.id}"></exercise-motion>`:''}<div class="panel"><button class="detail-zoom" data-act="showArt" data-id="${x.id}" aria-label="Enlarge ${safe(x.name)} anatomical illustration"><img class="detail-art" src="${x.image}" alt="Full anatomical illustration of ${safe(x.name)}"><span>Tap to enlarge illustration ⤢</span></button><div class="tag-row">${x.muscles.map(m=>`<span class="muscle-tag">${safe(m)}</span>`).join('')}</div><h3>Technique cues</h3><p class="note-text">${safe(x.note||'Move through a controlled, comfortable range of motion.')}</p><p class="tiny muted">Illustrations are visual references, not a substitute for coaching. Stop if an exercise causes pain.</p>${last?`<p class="tiny">Last logged: ${dateShort(last.s.date)} · ${last.sets.filter(z=>z.done).length} sets</p>`:''}${w?`<button class="btn primary full" data-act="startEx" data-id="${w.id}" data-focus="${x.id}">Log this exercise →</button>`:''}</div>`}
function history(){let list=sessionsSorted();return `<div class="kicker">YOUR RECORD</div><h1>Training history</h1><p class="subtitle">Your original four-gym-day sessions remain archived alongside the new programme.</p><div class="panel">${list.length?list.map(s=>`<button class="history-row" data-act="historyDetail" data-id="${safe(s.id)}"><span><b>${safe((s.workoutName||getWorkout(s.workout).name))} ${s.legacy?'<span class="archive-tag">Original programme</span>':''}</b><small>${dateShort(s.date)} · ${totalSets(s)} completed sets</small></span>${icon('arrow')}</button>`).join(''):'<div class="empty">No completed workouts yet.</div>'}</div>`}
function historyDetail(){let s=model.sessions.find(x=>x.id===ui.historyId);if(!s)return history();return `<button class="back" data-page="history">← History</button><div class="kicker">COMPLETED SESSION</div><h1>${safe((s.workoutName||getWorkout(s.workout).name))}</h1><p class="subtitle">${dateLong(s.date)} · ${totalSets(s)} sets ${s.legacy?'· Original programme':''}</p><div class="panel">${Object.entries(s.entries||{}).map(([id,arr])=>{let z=arr.filter(x=>x.done);if(!z.length)return '';return `<div class="history-ex"><b>${safe(exerciseLabel(id,s))}</b>${z.map((x,i)=>`<small>Set ${i+1}: ${recordedSet(s,id,x)}</small>`).join('')}</div>`}).join('')}${s.notes?`<p class="note-text">${safe(s.notes)}</p>`:''}</div><button class="btn danger" data-act="deleteHistory" data-id="${safe(s.id)}">Delete this workout</button>`}
const progressMetrics=[
  {id:'weight',label:'Heaviest set',unit:'kg'},
  {id:'reps',label:'Total reps',unit:'reps'},
  {id:'seconds',label:'Longest timed set',unit:'sec'},
  {id:'minutes',label:'Total duration',unit:'min'},
];
function positiveNumber(value){
  const number=Number(value);
  return Number.isFinite(number)&&number>0?number:0;
}
function exerciseHistory(){
  const exercises=new Map();
  const sessions=model.sessions.map(session=>({
    session,
    date:session.date?(Number.isFinite(Number(session.date))?Number(session.date):Date.parse(session.date)):NaN,
  })).filter(record=>Number.isFinite(record.date)).sort((a,b)=>b.date-a.date);
  for(const {session,date} of sessions){
    for(const [id,sets] of Object.entries(session.entries||{})){
      if(!Array.isArray(sets))continue;
      const completed=sets.filter(set=>set?.done);
      if(!completed.length)continue;
      const snapshot=session.exerciseSnapshots?.find(exercise=>exercise.id===id);
      const exercise=byId(id);
      if(!exercises.has(id))exercises.set(id,{id,name:snapshot?.name||exercise?.name||id,workouts:[]});
      const unit=snapshot?.unit||exercise?.unit;
      const values={weight:0,reps:0,seconds:0,minutes:0};
      for(const set of completed){
        if(!session.bodyweight?.[id])values.weight=Math.max(values.weight,positiveNumber(set.weight));
        if(unit==='min'){
          values.minutes+=positiveNumber(set.reps)||positiveNumber(set.seconds)/60;
        }else{
          values.reps+=positiveNumber(set.reps);
          values.seconds=Math.max(values.seconds,positiveNumber(set.seconds));
        }
      }
      exercises.get(id).workouts.push({date,values});
    }
  }
  return [...exercises.values()];
}
const displayProgressValue=value=>Number(value.toFixed(2)).toLocaleString('en-GB');
function exerciseProgressChart(points,metric){
  const first=points[0].date,last=points.at(-1).date,span=last-first;
  const min=Math.min(...points.map(point=>point.value)),max=Math.max(...points.map(point=>point.value));
  const padding=(max-min||max)*0.12;
  const low=Math.max(0,min-padding),high=max+padding;
  const x=date=>span?50+(date-first)/span*280:190;
  const y=value=>148-(value-low)/(high-low)*123;
  const ticks=[high,(high+low)/2,low];
  const guides=ticks.map(value=>`<line x1="50" x2="330" y1="${y(value)}" y2="${y(value)}" stroke="currentColor" opacity=".18"/>
    <text x="44" y="${y(value)+4}" text-anchor="end">${safe(displayProgressValue(value))}</text>`).join('');
  const locations=points.map(point=>`${x(point.date)},${y(point.value)}`).join(' ');
  const dateLabels=span?`<text x="50" y="172">${dateShort(first)}</text><text x="330" y="172" text-anchor="end">${dateShort(last)}</text>`
    :`<text x="190" y="172" text-anchor="middle">${dateShort(first)}</text>`;
  return `<svg viewBox="0 0 350 182" class="exercise-progress-chart" role="img" aria-label="${metric.label} over time in ${metric.unit}">
    <text x="50" y="13">${metric.unit}</text>${guides}
    ${points.length>1?`<polyline fill="none" stroke="var(--accent)" stroke-width="2" points="${locations}"/>`:''}
    ${points.map(point=>`<circle cx="${x(point.date)}" cy="${y(point.value)}" r="3.5" fill="var(--accent)">
      <title>${dateShort(point.date)} · ${safe(displayProgressValue(point.value))} ${metric.unit}</title>
    </circle>`).join('')}${dateLabels}
  </svg>`;
}
function exerciseProgress(){
  const logged=exerciseHistory();
  if(!logged.length)return '<section class="panel"><h2>Exercise progress</h2><p class="muted">Finish a workout with a completed set to see your first exercise here.</p></section>';
  const exercise=logged.find(item=>item.id===ui.progressId)||logged[0];
  const metrics=progressMetrics.filter(metric=>exercise.workouts.some(workout=>workout.values[metric.id]>0));
  const metric=metrics.find(item=>item.id===ui.progressMetric)||metrics[0];
  const points=metric?exercise.workouts.map(workout=>({date:workout.date,value:workout.values[metric.id]})).filter(point=>point.value>0).reverse():[];
  const options=[...logged].sort((a,b)=>a.name.localeCompare(b.name));
  const picker=`<label class="field-label" for="progress-exercise">Exercise</label>
    <select id="progress-exercise">${options.map(item=>`<option value="${safe(item.id)}" ${item.id===exercise.id?'selected':''}>${safe(item.name)}</option>`).join('')}</select>`;
  return `<section class="panel stack" aria-label="Exercise progress">${picker}
    ${metrics.length>1?`<div class="period-buttons progress-metrics" role="group" aria-label="Chart metric">${metrics.map(item=>`<button type="button" class="period-button ${item===metric?'on':''}" data-act="progressMetric" data-metric="${item.id}" aria-pressed="${item===metric}">${item.label}</button>`).join('')}</div>`:''}
    ${metric?`<h2>${metric.label}</h2>
      <p class="tiny muted">One point per workout with a recorded value. The horizontal scale follows workout dates.</p>
      ${exerciseProgressChart(points,metric)}
      <div class="summary-grid stats-two">
        <div class="mini-stat"><span>Latest</span><strong>${displayProgressValue(points.at(-1).value)} ${metric.unit}</strong><small>${dateShort(points.at(-1).date)}</small></div>
        <div class="mini-stat"><span>Best</span><strong>${displayProgressValue(Math.max(...points.map(point=>point.value)))} ${metric.unit}</strong><small>${points.length} recorded workouts</small></div>
      </div>
      <details class="exercise-progress-values"><summary>Show workout values</summary>
        <table><thead><tr><th scope="col">Workout date</th><th scope="col">${metric.label}</th></tr></thead><tbody>
        ${points.slice().reverse().map(point=>`<tr><td>${dateShort(point.date)}</td><td>${displayProgressValue(point.value)} ${metric.unit}</td></tr>`).join('')}
        </tbody></table>
      </details>`:'<p class="muted">This exercise has completed sets. Enter reps, weight or time in your next workout to start its chart.</p>'}
  </section>`;
}
function progress(){
  return `<h1>Progress</h1>${exerciseProgress()}${progressOverview()}`;
}

function progressOverview(){
  const tab=ui.progressOverview;
  const buttons=`<div id="progress-overview" class="section-title"><h2>Training overview</h2></div>
    <div class="progress-view-grid" role="group" aria-label="Training overview">
      ${[['muscles','Muscle groups'],['records','Personal records'],['mobility','Mobility']].map(([id,label])=>`
        <button type="button" data-act="progressOverview" data-tab="${id}" aria-expanded="${tab===id}" class="progress-view-button ${tab===id?'on':''}">${label}</button>`).join('')}
    </div>`;
  if(!tab)return buttons;
  let days=ui.statPeriod,cut=now()-days*86400000,volume={},best={},holds={};for(let session of model.sessions)for(let [id,arr] of Object.entries(session.entries||{})){let x=byId(id);if(!x)continue;for(let z of arr.filter(z=>z.done)){let kg=session.bodyweight?.[id]?0:Number(z.weight);if(kg>0&&(!best[id]||kg>best[id].weight))best[id]={weight:kg,reps:Number(z.reps)||0,date:session.date};if(Number(z.seconds)>0)holds[id]=Math.max(holds[id]||0,Number(z.seconds));if(session.date>=cut&&x.unit!=='min'&&!['warmup','cardio'].includes(x.stage)&&!['stretch','mobility'].includes(x.kind))x.muscles.forEach((m,i)=>volume[m]=(volume[m]||0)+(i?0.5:1));}}
  const pr=Object.entries(best).sort((a,b)=>b[1].date-a[1].date).slice(0,15);
  return `${buttons}${tab==='muscles'?`<div class="panel stack"><div class="flex-between"><h2>Muscle-group training</h2><div class="period-buttons" role="group" aria-label="Training period">${[7,28,84].map(n=>`<button type="button" class="period-button ${n===days?'on':''}" data-act="progressPeriod" data-days="${n}" aria-pressed="${n===days}">${n}d</button>`).join('')}</div></div><p class="tiny muted">Completed set exposure; secondary muscles count 0.5. This does not directly measure muscle growth.</p>${Object.keys(volume).length?Object.entries(volume).sort((a,b)=>b[1]-a[1]).map(([m,v])=>`<div class="muscle-meter"><div class="flex-between"><span>${safe(m)}</span><b>${v.toFixed(v%1?1:0)} sets</b></div><div class="meter"><i style="width:${Math.min(100,v/Math.max(1,...Object.values(volume))*100)}%"></i></div></div>`).join(''):'<div class="empty">Complete strength workouts to see muscle-group volume.</div>'}</div>`:''}${tab==='records'?`<div class="panel stack"><h2>Personal records</h2>${pr.length?pr.map(([id,p])=>`<div class="stat-row"><span>${safe(exerciseLabel(id))}</span><b>${p.weight} kg</b></div>`).join(''):'<div class="empty">Record completed sets to see personal bests.</div>'}<h3>Timed holds</h3>${Object.keys(holds).length?Object.entries(holds).sort((a,b)=>b[1]-a[1]).map(([id,v])=>`<div class="stat-row"><span>${safe(exerciseLabel(id))}</span><b>${v} sec</b></div>`).join(''):'<p class="tiny muted">Your isometric records will appear here.</p>'}</div>`:''}${tab==='mobility'?`<div class="panel stack"><h2>Mobility assessments</h2><p class="tiny muted">Use the same test position each time. Record your comfortable range without forcing movement.</p><div class="mobility-grid"><label>Knee-to-wall left (cm)<input type="text" inputmode="decimal" id="ankle-left" placeholder="e.g. 8.5"></label><label>Knee-to-wall right (cm)<input type="text" inputmode="decimal" id="ankle-right" placeholder="e.g. 9"></label><label>90/90 hip control (1–5)<select id="hip-quality">${[1,2,3,4,5].map(n=>`<option value="${n}">${n}</option>`).join('')}</select></label><label>Overhead reach (1–5)<select id="shoulder-quality">${[1,2,3,4,5].map(n=>`<option value="${n}">${n}</option>`).join('')}</select></label></div><button class="btn primary full" data-act="saveAssessment">Save mobility assessment</button>${model.assessments.length?`<h3>Previous assessments</h3>${model.assessments.slice().reverse().map(a=>`<div class="history-row"><span><b>${dateShort(a.date)}</b><small>Ankle L ${a.left} cm · R ${a.right} cm · Hips ${a.hip}/5 · Shoulders ${a.shoulder}/5</small></span></div>`).join('')}`:'<p class="tiny muted">No assessments recorded yet.</p>'}</div>`:''}`;}
function settings(){return `<div class="kicker">MAKE IT YOURS</div><h1>Settings</h1><p class="subtitle">A personal, offline-first tracker. All workout history is saved on this device.</p><div class="panel stack"><h2>Appearance</h2><div class="pick-grid three">${['light','dark','system'].map(t=>`<button class="pick ${model.prefs.theme===t?'active':''}" data-theme="${t}"><b>${t==='system'?'Auto':t[0].toUpperCase()+t.slice(1)}</b><small>${t==='system'?'Phone setting':t==='dark'?'Dark palette':'Light palette'}</small></button>`).join('')}</div><h3>Background colour theme</h3><p class="tiny muted">Choose independently of Light / Dark / System.</p><div class="palette-list">${[['ocean','#2b887f'],['plum','#9368b1'],['sand','#c58d54'],['forest','#408d64'],['slate','#62799c']].map(([name,hex])=>`<button data-color="${name}" class="palette ${model.prefs.color===name?'selected':''}" style="--swatch:${hex}"><span></span>${name}</button>`).join('')}</div></div><div class="panel stack"><h2>Training preferences</h2><label class="field-label" for="rest-select">Full rest days between workouts</label><select id="rest-select" data-pref="restDays">${[1,2,3].map(n=>`<option value="${n}" ${model.prefs.restDays==n?'selected':''}>${n} day${n>1?'s':''}</option>`).join('')}</select><label class="field-label" for="rest-timer">Rest timer after each gym set</label><select id="rest-timer" data-pref="restSeconds">${[0,60,90,120,180].map(n=>`<option value="${n}" ${model.prefs.restSeconds==n?'selected':''}>${n?n+' seconds':'Off'}</option>`).join('')}</select><label class="field-label">Preparation countdown</label><select data-pref="prepSeconds">${[0,3,5,10].map(n=>`<option value="${n}" ${model.prefs.prepSeconds==n?'selected':''}>${n?n+' seconds':'Off'}</option>`).join('')}</select><label class="field-label">Timer sound level</label><select id="volume-select">${['soft','normal','loud'].map(n=>`<option value="${n}" ${model.prefs.volume===n?'selected':''}>${n}</option>`).join('')}</select><label class="toggle-row"><input type="checkbox" id="sound-enabled" ${model.prefs.sound?'checked':''}> Sound alerts</label><button class="btn secondary small" data-act="testSound">Test alert sound</button><label class="toggle-row"><input type="checkbox" id="show-optional" ${model.prefs.includeOptional?'checked':''}> Show optional Home D progressions</label></div><div class="panel stack"><h2>Backup and restore</h2><p class="tiny muted">Your workout data is private to this device and website storage. Before removing the Home Screen app or changing devices, download a backup. A Netlify update at the same address should not erase records, but a backup is essential.</p><button class="btn primary full" data-act="backup">Download JSON backup</button><button class="btn secondary full" data-act="csv">Export all workouts to CSV</button><label class="file-label">Restore a saved backup <input type="file" id="import-file" accept=".json,application/json"></label><p class="tiny muted">Restoring replaces the current v2 record after confirmation. Original v1 storage is retained separately on this device.</p></div><div class="panel stack"><h2>Storage and updates</h2><div class="stat-row"><span>Completed workouts</span><b>${model.sessions.length}</b></div><div class="stat-row"><span>Original sessions preserved</span><b>${model.sessions.filter(s=>s.legacy).length}</b></div><div class="stat-row"><span>Storage</span><b>${db?'IndexedDB + backup':'Local fallback'}</b></div><button class="btn secondary full" data-act="checkUpdate">Check for app updates</button><p class="tiny muted">Version 3.3.5 · Includes your cropped Home D illustrations and touch-friendly Progress controls.</p></div>`}
function page(){return ui.page==='online-exercises'?window.MyStrengthOnline.page(ui.editingProgramme?getWorkout(ui.editingProgramme).name:null,ui.sessionOnline?(ui.sessionReplacement?'replace':'add'):null):ui.page==='ai'?window.MyStrengthAI?.page?.()||'<div class="panel">AI Machine Guide is unavailable. Reload the app to try again.</div>':ui.page==='train'?train():ui.page==='schedule'?schedule():ui.page==='workout'?openWorkout():ui.page==='active'?active():ui.page==='session-exercises'?sessionExerciseEditor():ui.page==='guide'?guide():ui.page==='detail'?detail():ui.page==='progress'?progress():ui.page==='custom'?customBuilder():ui.page==='calendar'?monthCalendar():ui.page==='history'?history():ui.page==='historyDetail'?historyDetail():settings()}
function header(){return `<header class="topbar"><button class="brand" data-page="train"><span class="brand-icon">${icon('train')}</span><span><b>my strength<span class="dot">.</span></b><small>TRAIN WITH INTENTION</small></span></button><div class="top-actions"><button class="icon-btn" data-act="themeToggle" aria-label="Toggle light and dark mode">${icon(document.documentElement.dataset.theme==='dark'?'sun':'moon')}</button><span class="v-tag">v${VERSION}</span></div></header>`}
const tabs=[['train','Train'],['guide','Guide'],['ai','AI Scan'],['calendar','Calendar'],['progress','Progress'],['settings','Settings']];
function nav(){
  const current=ui.page==='detail'
    ? (ui.from==='active'||ui.from==='workout'?'train':'guide')
    : ['workout','active','session-exercises','schedule','custom','history','historyDetail'].includes(ui.page)?'train'
    : ui.page==='online-exercises'?(ui.sessionOnline?'train':'ai'):ui.page;
  return `<nav class="bottom-nav" aria-label="Main navigation">${tabs.map(([id,label])=>`
    <button class="${current===id?'selected':''}" ${current===id?'aria-current="page"':''} data-page="${id}">${icon(id)}<span>${label}</span></button>`).join('')}</nav>`;
}

function renderKeepingPosition(selector){
  const scroll=window.scrollY;
  render();
  $(selector)?.focus({preventScroll:true});
  window.scrollTo(0,scroll);
}
function render(){if(!$('#app'))return;themeApply();$('#app').innerHTML=`${header()}<main class="container">${page()}</main>${nav()}<div class="toast-holder"></div><div id="timer-dock" class="timer-dock" style="display:none"></div>`;updateTimerDock();if(ui.page==='ai')window.MyStrengthAI?.mounted?.();if(ui.page==='online-exercises')window.MyStrengthOnline.mounted(ui.sessionOnline?chooseSessionExercise:addOnlineExercise,showExerciseArt)}
function restStop(){rest={end:0,remaining:0,running:false,label:''};updateTimerDock()}
function restStart(){const s=Number(model.prefs.restSeconds);if(!s)return;audioUnlock();timerLast.rest=null;rest={end:now()+s*1000,remaining:s,running:true,label:'Rest between sets'};updateTimerDock()}
function holdStop(record){if(record&&hold.id&&!hold.prep&&model.draft){let z=model.draft.entries?.[hold.id]?.[hold.index];if(z){let elapsed=Math.max(1,Math.round((hold.started?now()-hold.started:0)/1000));let target=Number(byId(hold.id)?.lo)||30;z.seconds=String(Math.min(Math.max(elapsed,target-hold.remaining),3600));save();refreshEntry(hold.id,hold.index)}}hold={end:0,remaining:0,running:false,id:null,index:0,started:0};updateTimerDock()}
function holdStart(id,index){let x=byId(id),z=model.draft?.entries?.[id]?.[index];if(!x||!z)return;holdStop(false);audioUnlock();let total=Number(z.seconds)||Number(x.lo)||30,prep=Number(model.prefs.prepSeconds)||0;hold={end:now()+prep*1000,remaining:prep||total,running:true,id,index,started:prep?0:now(),prep,total};timerLast.hold=null;if(!prep)beep('start');updateTimerDock()}
function fmtTime(v){let n=Math.max(0,Math.ceil(v));return `${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`}
function updateTimerDock(){const box=$('#timer-dock');if(!box)return;if(hold.id){box.style.display='flex';box.innerHTML=`<span class="grow"><b>${safe(byId(hold.id)?.name||'Hold timer')}</b><small>${hold.prep?'GET READY · Starting soon':hold.running?'Hold countdown running':'Paused'}</small></span><strong>${hold.prep?'READY '+hold.remaining:fmtTime(hold.remaining)}</strong><button data-act="holdPause">${icon(hold.running?'pause':'play')}</button><button data-act="holdDone" class="timer-finish">Done</button>`;return}if(rest.remaining>0){box.style.display='flex';box.innerHTML=`<span class="grow"><b>Rest timer</b><small>${rest.running?'Next set soon':'Paused'}</small></span><strong>${fmtTime(rest.remaining)}</strong><button data-act="restPause">${icon(rest.running?'pause':'play')}</button><button data-act="restSkip">Skip</button>`;return}box.style.display='none'}
function tick(id,i){const z=model.draft?.entries?.[id]?.[i];if(!z)return;z.done=!z.done;const exercise=byId(id);if(z.done&&exercise&&(exercise.unit==='kg'||canLogBodyweight(exercise)))restStart();save();let parent=document.getElementById('ex-'+id);if(parent){let row=parent.querySelectorAll('.set-row')[i];row?.classList.toggle('completed',z.done);let b=row?.querySelector('.set-check');b?.classList.toggle('checked',z.done);if(b)b.setAttribute('aria-label',(z.done?'Undo':'Complete')+' set '+(i+1));let count=parent.querySelector('.exercise-top p');if(count)count.textContent=`${logsBodyweight(model.draft,exercise)?'Reps':exercise.dose} · ${model.draft.entries[id].filter(x=>x.done).length}/${exercise.sets} completed`}else render()}
function refreshEntry(id,i){let x=document.getElementById('ex-'+id),z=model.draft?.entries?.[id]?.[i];if(!x||!z)return;let row=x.querySelectorAll('.set-row')[i];for(let btn of row?.querySelectorAll('[data-field]')||[]){let k=btn.dataset.field;let strong=btn.querySelector('strong');if(strong)strong.innerHTML=z[k]?safe(z[k]):'<em>Tap to enter</em>'}}
function editEntry(el){if(!model.draft)return;let x=byId(el.dataset.ex),z=model.draft.entries[el.dataset.ex]?.[Number(el.dataset.i)];if(!z)return;let field=el.dataset.entry,raw=el.value.replace(',', '.');if(field==='reps'||field==='seconds')raw=raw.replace(/[^\d]/g,'').slice(0,5);else {raw=raw.replace(/[^\d.]/g,'');let parts=raw.split('.');raw=parts[0].slice(0,5)+(parts.length>1?'.'+parts.slice(1).join('').slice(0,2):'')}z[field]=raw;if(el.value!==raw)el.value=raw;save()}
function numberEntryOpen(id,i,field){const z=model.draft?.entries?.[id]?.[i];if(!z)return;entryModal={id,i,field,value:String(z[field]??'')};numberEntryRender();}
function numberEntryRender(){if(!entryModal)return;document.getElementById('number-entry-overlay')?.remove();const e=entryModal,ex=byId(e.id),label=e.field==='weight'?'Weight (kg)':e.field==='seconds'?'Duration (seconds)':ex?.unit==='min'?'Duration (minutes)':'Repetitions';let wrap=document.createElement('div');wrap.id='number-entry-overlay';wrap.className='number-overlay';wrap.innerHTML=`<div class="number-modal" role="dialog" aria-modal="true" aria-label="Enter ${label}"><div class="flex-between"><div><p class="kicker">SET ${e.i+1} · ${safe(cardioMachineFor(model.draft,ex)?.name||ex?.name||'')}</p><h2>${label}</h2></div><button class="number-close" type="button" data-act="numberCancel" aria-label="Close keypad">×</button></div><div class="number-display" id="number-display" role="status" aria-live="polite">${safe(e.value)||'0'}</div><p class="number-help">Tap the large digits to enter your number. No second iPhone keyboard.</p><div class="number-grid">${['1','2','3','4','5','6','7','8','9',e.field==='weight'?'.':'Clear','0','⌫'].map(k=>`<button type="button" data-act="numberKey" data-key="${safe(k)}" ${k==='⌫'?'aria-label="Backspace"':''}>${k}</button>`).join('')}</div><div class="number-actions"><button class="btn secondary" type="button" data-act="numberClear">Clear</button><button class="btn primary" type="button" data-act="numberDone">Save & close</button></div></div>`;document.body.appendChild(wrap);document.body.classList.add('number-open');}
function cleanNumber(raw,field){raw=String(raw??'').replace(',','.');if(field!=='weight')return raw.replace(/[^0-9]/g,'').slice(0,5);let match=raw.replace(/[^0-9.]/g,'').split('.');return match[0].slice(0,5)+(match.length>1?'.'+match.slice(1).join('').slice(0,2):'')}
function numberKey(k){if(!entryModal)return;let e=entryModal,value=e.value;if(k==='Clear')value='';else if(k==='⌫')value=value.slice(0,-1);else if(k==='.'&&value.includes('.'))return;else value+=k;e.value=cleanNumber(value,e.field);const d=document.getElementById('number-display');if(d)d.textContent=e.value||'0'}
function numberEntryCommit(close){if(!entryModal)return;let e=entryModal,z=model.draft?.entries?.[e.id]?.[e.i];if(z){z[e.field]=cleanNumber(e.value,e.field);save();refreshEntry(e.id,e.i)}if(close){entryModal=null;document.getElementById('number-entry-overlay')?.remove();document.body.classList.remove('number-open')}}
function doClick(el){if(el.dataset.page){tabTo(el.dataset.page);return}let a=el.dataset.act,id=el.dataset.id;if(['saveCustom','toggleCustomExercise','customClear','deleteCustom','editCustom','newCustom','editProgramme','cancelProgramme','resetProgramme','moveProgrammeExercise','removeAddon','guideView','groupMode','groupPick','monthChange','calendarDay','progressOverview','progressMetric','showArt','closeArt','numberClear','testSound','checkUpdate','guideClear','builderSearch','builderClear','builderPrompt','progressPeriod'].includes(a)){extraClick(el);return}if(a==='themeToggle'){model.prefs.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';save();render()}else if(a==='open'){ui.openWorkout=id;if(id.startsWith('custom-')){let addon=model.prefs.rotationAddons.find(a=>a.id===id);ui.customReplace=addon?'add':'extra';ui.customTarget=addon?.after||(nextInfo().next.id.startsWith('custom-')?'A':nextInfo().next.id)}tabTo('workout')}else if(a==='start')startWorkout(id);else if(a==='startEx')startWorkout(id,el.dataset.focus);else if(a==='resume'){if(model.draft)tabTo('active')}else if(a==='schedule')tabTo('schedule');else if(a==='manual'){model.prefs.manualNext=id;save();render();note(getWorkout(id).name+' selected as next workout')}else if(a==='automatic'){model.prefs.manualNext=null;save();render()}else if(a==='detail'){ui.from=ui.page;ui.guideId=id;tabTo('detail')}else if(a==='detailBack')tabTo(ui.from==='active'?'active':ui.from==='workout'?'workout':'guide');else if(a==='cardioMachine')selectCardioMachine(el);else if(a==='numberEntry')numberEntryOpen(id,Number(el.dataset.i),el.dataset.field);else if(a==='numberKey')numberKey(el.dataset.key);else if(a==='numberDone')numberEntryCommit(true);else if(a==='numberCancel')numberEntryCommit(true);else if(a==='tick')tick(id,Number(el.dataset.i));else if(a==='copy')copyPrevious(id);else if(a==='holdStart')holdStart(id,Number(el.dataset.i));else if(a==='holdPause'){if(hold.running){hold.remaining=Math.max(0,Math.ceil((hold.end-now())/1000));hold.running=false}else{hold.end=now()+hold.remaining*1000;hold.running=true}updateTimerDock()}else if(a==='holdDone')holdStop(true);else if(a==='restPause'){if(rest.running){rest.remaining=Math.max(0,Math.ceil((rest.end-now())/1000));rest.running=false}else{rest.end=now()+rest.remaining*1000;rest.running=true}updateTimerDock()}else if(a==='restSkip')restStop();else if(a==='round'){let stage=id,max=stage==='Circuit'||stage==='Isometrics'?2:1;model.draft.rounds[stage]=Math.min(max,(model.draft.rounds[stage]||0)+1);save();render();note(`${stage}: round ${model.draft.rounds[stage]} recorded`)}else if(a==='editSessionExercises')startSessionExerciseEdit();else if(a==='replaceSessionExercise')startSessionExerciseEdit(id);else if(a==='removeSessionExercise')changeSessionExercise(id);else if(a==='selectSessionExercise')chooseSessionExercise(byId(id));else if(a==='sessionOnlineSearch'){ui.sessionOnline=true;tabTo('online-exercises')}else if(a==='pauseWorkout')tabTo('train');else if(a==='discard'){if(confirm('Discard your unfinished draft? Saved workouts will remain.')){model.draft=null;save();holdStop(false);restStop();tabTo('train')}}else if(a==='finish')finish();else if(a==='historyDetail'){ui.historyId=id;tabTo('historyDetail')}else if(a==='deleteHistory'){if(confirm('Delete this completed workout? This cannot be undone.')){model.sessions=model.sessions.filter(s=>s.id!==id);save();tabTo('history')}}else if(a==='backup')backup();else if(a==='csv')csv();else if(a==='saveAssessment'){let left=Number($('#ankle-left').value),right=Number($('#ankle-right').value);if(!$('#ankle-left').value||!$('#ankle-right').value||!Number.isFinite(left)||!Number.isFinite(right)||left<0||right<0||left>40||right>40){note('Enter knee-to-wall distances from 0 to 40 cm.');return}model.assessments.push({date:now(),left,right,hip:Number($('#hip-quality').value),shoulder:Number($('#shoulder-quality').value)});save();render();note('Mobility assessment saved.')}}

function extraClick(el){let a=el.dataset.act,id=el.dataset.id;if(a==='toggleCustomExercise'){let ids=ui.customSelected;ui.customSelected=ids.includes(id)?ids.filter(k=>k!==id):[...ids,id];const scroll=window.scrollY;render();window.scrollTo(0,scroll)}else if(a==='customClear'){ui.customSelected=[];render()}else if(a==='saveCustom')saveCustom();else if(a==='deleteCustom'){if(confirm('Delete custom workout? Completed sessions are kept.')){if(model.draft?.workout===id){note('Finish or discard this workout draft before deleting.');return}model.customWorkouts=model.customWorkouts.filter(w=>w.id!==id);model.prefs.rotationAddons=model.prefs.rotationAddons.filter(a=>a.id!==id);save();render()}}else if(a==='removeAddon'){model.prefs.rotationAddons=model.prefs.rotationAddons.filter(z=>z.id!==id);save();render();note('Removed from rotation; workout history retained.')}else if(a==='newCustom')beginBuilder();else if(a==='editCustom'){const workout=cleanCustom(id);if(workout)beginBuilder(workout)}else if(a==='editProgramme'){const workout=PROGRAMME.find(item=>item.id===id);if(workout)beginBuilder(programmeWorkout(workout),true)}else if(a==='cancelProgramme'){leaveProgrammeEditor(ui.editingProgramme)}else if(a==='resetProgramme'){const workout=PROGRAMME.find(item=>item.id===ui.editingProgramme);ui.customSelected=defaultWorkoutOrder(workout).exercises.map(exercise=>exercise.id);render()}else if(a==='moveProgrammeExercise'){moveProgrammeExercise(id,Number(el.dataset.step))}else if(a==='guideView'){ui.guideView=el.dataset.view;render()}else if(a==='groupMode'){ui.guideMode=el.dataset.mode;ui.groupSelection='all';render()}else if(a==='groupPick'){ui.groupSelection=el.dataset.group;render()}else if(a==='monthChange'){ui.monthOffset+=Number(el.dataset.step);render()}else if(a==='calendarDay'){let day=Number(el.dataset.day),base=new Date(),first=new Date(base.getFullYear(),base.getMonth()+ui.monthOffset,1);let list=model.sessions.filter(s=>{let d=dateOf(s.date);return d.getFullYear()===first.getFullYear()&&d.getMonth()===first.getMonth()&&d.getDate()===day});let box=$('#calendar-details');if(box){box.innerHTML=`<h3>${day} ${first.toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</h3>`+(list.length?list.map(s=>`<button class="history-row" data-act="historyDetail" data-id="${safe(s.id)}"><span>${safe((s.workoutName||getWorkout(s.workout).name))} · ${totalSets(s)} sets</span>${icon('arrow')}</button>`).join(''):'<p>No workout recorded on this date.</p>');box.scrollIntoView({behavior:'smooth',block:'nearest'})}}else if(a==='progressOverview'){ui.progressOverview=ui.progressOverview===el.dataset.tab?null:el.dataset.tab;renderKeepingPosition('[data-act="progressOverview"][data-tab="'+el.dataset.tab+'"]')}else if(a==='progressMetric'){ui.progressMetric=el.dataset.metric;renderKeepingPosition('[data-act="progressMetric"][data-metric="'+el.dataset.metric+'"]')}else if(a==='progressPeriod'){ui.statPeriod=Number(el.dataset.days)||28;renderKeepingPosition('[data-act="progressPeriod"][data-days="'+ui.statPeriod+'"]')}else if(a==='showArt'){ui.guideId=id;lightbox()}else if(a==='closeArt')el.closest('dialog')?.close();else if(a==='numberClear'){if(entryModal){entryModal.value='';document.getElementById('number-display').textContent='0'}}else if(a==='testSound'){audioUnlock();beep('start');setTimeout(()=>beep('finish'),400)}else if(a==='builderSearch'){ui.builderSearch=$('#builder-search').value.trim();render()}else if(a==='builderPrompt'){let current=ui.builderSearch||'';let val=prompt('Type your search',current);if(val!==null){ui.builderSearch=val.trim();render();setTimeout(()=>{let target=document.getElementById('builder-search');if(target)target.value=ui.builderSearch},10)}}else if(a==='guideClear'){ui.guideSearch='';renderKeepingPosition('#guide-search')}else if(a==='builderClear'){ui.builderSearch='';renderKeepingPosition('#builder-search')}else if(a==='checkUpdate'){note('Checking for a new version…');Promise.resolve(navigator.serviceWorker?.getRegistration?.()).then(reg=>reg?.update?.()).catch(()=>{}).finally(()=>{location.assign('./?update='+Date.now())})}}

document.addEventListener('click',ev=>{let b=ev.target.closest('[data-page],[data-act],button[data-theme],button[data-color],[data-filter]');if(!b)return;if(b.dataset.theme){model.prefs.theme=b.dataset.theme;save();render();return}if(b.dataset.color){model.prefs.color=b.dataset.color;save();render();return}if(b.dataset.filter){ui.guideFilter=b.dataset.filter;render();return}doClick(b)});
document.addEventListener('input',ev=>{let el=ev.target;if(el.id==='custom-name'){ui.customName=el.value;return}if(el.id==='session-exercise-search'){ui.sessionSearch=el.value;$('#session-exercise-results').innerHTML=sessionExerciseResults();return}if(el.id==='builder-search'){ui.builderSearch=el.value;$('#builder-results').innerHTML=builderSearchResults();return}if(el.dataset.entry){editEntry(el);return}if(el.id==='session-notes'&&model.draft){model.draft.notes=el.value;save()}else if(el.id==='guide-search'){ui.guideSearch=el.value;$('#guide-results').innerHTML=guideResults()}});
document.addEventListener('change',async ev=>{let el=ev.target;if(el.id==='progress-exercise'){ui.progressId=el.value;ui.progressMetric=null;renderKeepingPosition('#progress-exercise');return}if(el.dataset.bodyweight){updateBodyweight(el);return}if(el.dataset.pref){model.prefs[el.dataset.pref]=Number(el.value);save();render()}else if(el.id==='volume-select'){model.prefs.volume=el.value;save();render()}else if(el.id==='sound-enabled'){model.prefs.sound=el.checked;save();render()}else if(el.name==='custom-mode'){ui.customReplace=el.value;render()}else if(el.id==='custom-target'){ui.customTarget=el.value;render()}else if(el.id==='builder-muscle'){ui.guideMuscle=el.value;render()}else if(el.id==='builder-type'){ui.guideType=el.value;render()}else if(el.id==='show-optional'){model.prefs.includeOptional=el.checked;save();render()}else if(el.id==='import-file'&&el.files?.[0]){try{let b=JSON.parse(await el.files[0].text()),state=b?.app==='my-strength'&&/^[23](?:\.\d+)*$/.test(String(b.version))?b.state:null;if(!state&&b.app==='my-strength'&&Array.isArray(b.sessions)){state=initial();state.sessions=b.sessions.map(s=>({...s,legacy:true}));state.migrated=true}if(!state||!Array.isArray(state.sessions)||!state.sessions.every(s=>s.entries&&typeof s.workout==='string'&&Number.isFinite(Number(s.date))))throw Error('Not a compatible backup');if(confirm(`Replace your current ${model.sessions.length} recorded workouts with ${state.sessions.length} from this backup?`)){model={...initial(),...state,prefs:{...initial().prefs,...state.prefs}};save();tabTo('train');note('Backup restored')}}catch(e){note('Import failed: '+e.message)}el.value=''}});
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&entryModal){numberEntryCommit(true)}if(ev.key==='Enter'&&(ev.target?.id==='guide-search'||ev.target?.id==='builder-search'))ev.preventDefault()});
setInterval(()=>{if(rest.running){rest.remaining=Math.max(0,Math.ceil((rest.end-now())/1000));if(timerLast.rest!==rest.remaining){timerLast.rest=rest.remaining;if(rest.remaining===Math.ceil(Number(model.prefs.restSeconds)/2))beep('half');else if(rest.remaining>=1&&rest.remaining<=3)beep('last')}if(rest.remaining===0){beep('finish');restStop();note('Rest complete. Ready for the next set.')}else updateTimerDock()}if(hold.running){hold.remaining=Math.max(0,Math.ceil((hold.end-now())/1000));if(timerLast.hold!==hold.remaining){timerLast.hold=hold.remaining;if(hold.prep&&hold.remaining>=1)beep('tick');else if(!hold.prep&&hold.remaining===Math.ceil(hold.total/2))beep('half');else if(!hold.prep&&hold.remaining>=1&&hold.remaining<=3)beep('last')}if(hold.remaining===0){if(hold.prep){hold.prep=0;hold.started=now();hold.remaining=hold.total;hold.end=now()+hold.total*1000;timerLast.hold=null;beep('start');updateTimerDock()}else{const id=hold.id,i=hold.index;let z=model.draft?.entries?.[id]?.[i];if(z){z.seconds=String(hold.total);save();refreshEntry(id,i)}beep('finish');holdStop(false);note('Hold complete. Tap the set checkmark to confirm.')}}else updateTimerDock()}},180);
function scanAdditions(draft, workout) {
  return [...new Set(draft.scannedExercises || [])]
    .filter(id => !workout.exercises.some(exercise => exercise.id === id))
    .map(byId)
    .filter(Boolean);
}

function scanExerciseList(draft) {
  const workout = workoutForDraft(draft);
  return [...workout.exercises, ...scanAdditions(draft, workout)];
}

function scannedExerciseLibrary() {
  return Array.isArray(model?.scanLibrary) ? model.scanLibrary : [];
}

function addNamedMachineExercise(name, unit = 'kg') {
  const label = name.trim().replace(/\s+/g, ' ');
  if (!label || label.length > 100) return false;
  const nameMatches = exercise => exercise.name.toLowerCase() === label.toLowerCase();
  const workoutExercises = model.draft ? scanExerciseList(model.draft) : nextInfo().next.exercises;
  const timed=unit==='min';
  const existing = workoutExercises.find(nameMatches) || scannedExerciseLibrary()
    .find(exercise=>nameMatches(exercise)&&(exercise.unit==='min')===timed);
  const exercise = existing || {
    id: 'scan-' + crypto.randomUUID(),
    name: label,
    kind: 'scanned',
    unit: timed?'min':'kg',
    sets: timed?1:3,
    dose: timed?'Log minutes':'Log weight and reps',
    muscles: [],
  };
  if (!existing) model.scanLibrary = [...scannedExerciseLibrary(), exercise];
  return addExerciseToDraft(exercise);
}

function addMachineExercise(exerciseId) {
  if (!['pulldown', 'legpress', 'rowc', 'extension'].includes(exerciseId)) {
    note('Choose an exercise from the machine guide.');
    return false;
  }

  const exercise = byId(exerciseId);
  if (!exercise) {
    note('Exercise not present in this tracker version.');
    return false;
  }

  return addExerciseToDraft(exercise);
}

function addExerciseToDraft(exercise) {
  const exerciseId = exercise.id;
  if (!model.draft) {
    const workoutId = nextInfo().next?.id || 'A';
    if (workoutId.startsWith('custom-')) {
      const addon = model.prefs.rotationAddons.find(item => item.id === workoutId);
      ui.customReplace = addon ? 'add' : 'extra';
      ui.customTarget = addon?.after || 'A';
    }
    startWorkout(workoutId);
  }

  const draft = model.draft;
  if (!draft) return false;
  const exists = scanExerciseList(draft).some(item => item.id === exerciseId);
  if (!exists) {
    draft.scannedExercises = [...(draft.scannedExercises || []), exerciseId];
    if(draft.retiredExercises)draft.retiredExercises=draft.retiredExercises.filter(item=>item.id!==exerciseId);
  }
  if (!draft.entries[exerciseId]) draft.entries[exerciseId] = setDefaults(exercise);
  save();
  startWorkout(draft.workout, exerciseId);
  note(exists ? 'Exercise already in this workout.' : 'Machine exercise added to your workout.');
  return true;
}

window.MyStrengthAddMachine = addMachineExercise;
window.MyStrengthAddNamedMachine = addNamedMachineExercise;

async function init(){let local=getJSON(KEY,null);try{db=await openDb();const stored=await idbRead();model=stored&&typeof stored==='object'?stored:(local&&typeof local==='object'?local:initial());if(local&&stored&&Array.isArray(local.sessions)&&local.sessions.length>stored.sessions.length)model=local;}catch{model=local&&typeof local==='object'?local:initial()}model.prefs={...initial().prefs,...model.prefs};model.prefs.rotationAddons=Array.isArray(model.prefs.rotationAddons)?model.prefs.rotationAddons:[];model.schema=3;model.sessions=Array.isArray(model.sessions)?model.sessions:[];model.assessments=Array.isArray(model.assessments)?model.assessments:[];model.customWorkouts=Array.isArray(model.customWorkouts)?model.customWorkouts:[];migrateLegacy();render();if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js?v=3.3.5-ai12').catch(()=>{});}
init();
