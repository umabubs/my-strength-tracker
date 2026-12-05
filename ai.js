'use strict';
/* Machine-guide beta. Works without an API by manual selection. */
(() => {
  const cataloguePromise = fetch('./machines.json').then(r => { if (!r.ok) throw Error('Machine catalogue unavailable'); return r.json(); });
  const settingsKey='my-strength-ai-beta-settings';
  const backExtensionArt='./images/back-extension-45.webp';
  const backExtensionNames=new Set([
    'hyperextension', 'hyperextensions', 'hyperextension bench',
    'back extension', 'back extensions', 'back extension bench', '45 back extension',
    '45 degree back extension', '45 degree back extension bench',
    '45 degree hyperextension bench', '45 hyperextension bench',
    'roman chair back extension', 'hyperextension bench back extension bench',
  ]);
  const workoutArt=new Map([
    ['treadmill','./images/ua8.webp'],
    ['treadmill run','./images/ua8.webp'],
    ['upright exercise bike','./images/ub8.webp'],
    ['seated calf raise','./images/lb5.webp'],
    ['seated calf raise machine','./images/lb5.webp'],
    ['kneeling cable crunch','./images/ua7.webp'],
  ]);
  let photoData=null, fileName='', suggested=null, machineList=[], busy=false, choice=null;
  function settings(){try{return JSON.parse(localStorage.getItem(settingsKey))||{}}catch{return {}}}
  function clean(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
  function el(sel){return document.querySelector(sel)}
  function illustrationFor(name){
    const label=name.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
    return window.MyStrengthCatalogueArt?.(name)||(backExtensionNames.has(label)?backExtensionArt:workoutArt.get(label)||null);
  }
  function page(){return `<section class="ai-page">
   <span class="kicker">MY STRENGTH · EXPERIMENTAL</span><h1>AI Machine Guide</h1>
   <p class="subtitle">Scan a gym machine, confirm the suggested match, learn how to use it and add the exercise to your actual workout.</p>
   <p><button type="button" class="ai-btn" data-page="guide">Search all exercises</button></p>
   <div class="ai-alert"><b>Beta:</b> Confirm the suggested machine name before adding it to your workout. Reviewed guides are available for the machines in the catalogue below.</div>
   <div class="ai-columns" style="margin-top:15px">
    <section class="ai-card"><h2>1. Scan a machine</h2>
     <div class="ai-controls"><label class="ai-btn ai-btn-primary" for="ai-camera">Take photo</label><input class="ai-file" id="ai-camera" type="file" accept="image/*" capture="environment"><label class="ai-btn" for="ai-upload">Choose photo</label><input class="ai-file" id="ai-upload" type="file" accept="image/*"></div>
     <img id="ai-preview" class="ai-photo" alt="Photo you chose" hidden>
     <p class="ai-muted" id="ai-photo-caption">Frame the complete machine, including any printed label. Avoid including other gym members.</p>
     <button class="ai-btn ai-btn-primary" id="ai-scan" type="button" disabled>Identify machine with AI</button>
     <p id="ai-status" class="ai-muted" role="status">Select a photo to begin, or choose a machine below without AI.</p>
     <div id="ai-suggestions"></div>
     </section>
    <section class="ai-card"><h2>2. Learn & add to workout</h2><div id="ai-guide"><p class="ai-muted">Scan a machine to add it to your workout, or choose a reviewed guide below.</p></div></section>
   </div>
   <section class="ai-card"><h2>Choose a machine manually</h2><div id="ai-catalogue" class="ai-machine-choice"></div></section>
   <details class="ai-card"><summary><b>Connect to Cloudflare AI</b></summary>
    <p class="ai-muted">Enter your Cloudflare Worker URL and your private scan access code. The Anthropic API key is stored in Cloudflare.</p>
    <label for="ai-endpoint">Worker URL</label><input id="ai-endpoint" class="ai-field" type="url" placeholder="https://my-strength-ai.your-subdomain.workers.dev" autocomplete="url">
    <label for="ai-code">Private beta access code (not your API key)</label><input id="ai-code" class="ai-field" type="password" placeholder="Access code you configured in Cloudflare" autocomplete="off">
    <button class="ai-btn ai-btn-primary" id="ai-save-settings" type="button">Save connection on this device</button>
    <p class="ai-muted">The access code is stored on this device, so use a separate, replaceable beta code. Public launch requires user authentication, rate limiting and abuse controls.</p>
   </details>
  </section>`}
  function status(message){const n=el('#ai-status'); if(n)n.textContent=message}
  function renderGuide(machine){choice=machine;const n=el('#ai-guide');if(!n)return;
    n.replaceChildren(); const title=document.createElement('h3');title.textContent=machine.name;n.append(title);
    const muscles=document.createElement('div');machine.muscles.forEach(m=>{const p=document.createElement('span');p.className='ai-pill';p.textContent=m;muscles.append(p)});n.append(muscles);
    const h=document.createElement('h3');h.textContent='Setup and technique';n.append(h);
    const ol=document.createElement('ol');machine.steps.forEach(x=>{let li=document.createElement('li');li.textContent=x;ol.append(li)});n.append(ol);
    const caution=document.createElement('p');caution.className='ai-alert';caution.textContent='Check the placard and safety catches on your actual machine. Manufacturer settings vary. These steps are general guidance.';n.append(caution);
    if(machine.animated && customElements.get('exercise-motion')){const animation=document.createElement('exercise-motion');animation.dataset.machine=machine.id;n.append(animation)}else{const image=document.createElement('img');image.className='ai-guide-illustration';image.src='./images/'+machine.image;image.alt=machine.name+' demonstration';n.append(image)}
    const ref=document.createElement('p');const link=document.createElement('a');link.href=machine.source;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Exercise guide reference';ref.append(link);n.append(ref);
    const add=document.createElement('button');add.className='ai-btn ai-btn-primary';add.type='button';add.textContent='Add to my workout';add.onclick=()=>{if(typeof window.MyStrengthAddMachine==='function')window.MyStrengthAddMachine(machine.exercise);};n.append(add);
    n.scrollIntoView({block:'nearest',behavior:'smooth'});
  }
  function showResult(result){const target=el('#ai-suggestions');if(!target)return;target.replaceChildren();
    const id=result.machine;
    const selected=machineList.find(x=>x.id===id);
    const name=selected?.name||result.machine_name?.trim();
    const p=document.createElement('p');p.className='ai-muted';p.textContent=name?`Tentative match: ${name}. Confirm this looks like your equipment.`:'AI could not confidently identify the machine. Try retaking the photo with the full machine and its label visible.';target.append(p);
    if(name&&!selected)renderNamedExercise(name);
    if(selected){const btn=document.createElement('button');btn.type='button';btn.className='ai-btn ai-btn-primary';btn.textContent='Confirm '+selected.name;btn.onclick=()=>renderGuide(selected);target.append(btn)}
    if(result.alternatives?.length){const wrap=document.createElement('div');wrap.className='ai-machine-choice';result.alternatives.forEach(id=>{const m=machineList.find(x=>x.id===id);if(!m)return;const btn=document.createElement('button');btn.className='ai-btn';btn.textContent=m.name;btn.onclick=()=>renderGuide(m);wrap.append(btn)});target.append(wrap)}
  }
  function renderNamedExercise(name){
    const guide=el('#ai-guide');
    if(!guide)return;
    guide.innerHTML=`<form id="ai-named-exercise">
      <label for="ai-exercise-name">Confirm or edit the exercise name</label>
      <input id="ai-exercise-name" class="ai-field" type="text" maxlength="100" required>
      <label for="ai-exercise-unit">Log exercise by</label>
      <select id="ai-exercise-unit" class="ai-field">
        <option value="kg">Weight and reps</option>
        <option value="min">Minutes</option>
      </select>
      <button type="button" id="ai-exercise-art" class="detail-zoom" hidden>
        <img class="ai-guide-illustration" alt="">
        <span>Enlarge illustration</span>
      </button>
      <p class="ai-muted">Check the instructions on the equipment. A reviewed guide is unavailable for this machine.</p>
      <button type="submit" class="ai-btn ai-btn-primary">Add to my workout</button>
      <p id="ai-exercise-status" class="ai-muted" role="status"></p>
    </form>`;
    const field=el('#ai-exercise-name');
    field.value=name;
    const unit=el('#ai-exercise-unit');
    if(/\btreadmill\b|\bexercise bike\b|\bstationary bike\b|\belliptical\b|\bstair climber\b/i.test(name))unit.value='min';
    const art=el('#ai-exercise-art');
    const updateArt=()=>{
      const source=illustrationFor(field.value);
      art.hidden=!source;
      if(source){
        const image=art.querySelector('img');
        image.src=source;
        image.alt=source===backExtensionArt?'Anatomical illustration of a 45-degree back extension':'Anatomical illustration for '+field.value.trim();
      }
    };
    updateArt();
    field.addEventListener('input',updateArt);
    art.onclick=()=>{
      const source=illustrationFor(field.value);
      if(source)window.MyStrengthShowArt?.(field.value.trim(),source);
    };
    el('#ai-named-exercise').onsubmit=event=>{
      event.preventDefault();
      const label=field.value.trim();
      if(!label){
        el('#ai-exercise-status').textContent='Enter an exercise name.';
        field.focus();
        return;
      }
      if(!window.MyStrengthAddNamedMachine?.(label,unit.value)){
        el('#ai-exercise-status').textContent='The exercise could not be added. Check its name and try again.';
      }
    };
  }
  async function preparePhoto(file){
    if(!file.type.startsWith('image/'))throw Error('Please choose an image file.');
    if(file.size>20*1024*1024)throw Error('Please choose an image smaller than 20 MB.');
    const bitmap=await createImageBitmap(file);
    try {
      const scale=Math.min(1,1280/Math.max(bitmap.width,bitmap.height));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
      return canvas.toDataURL('image/jpeg',.78);
    } finally {bitmap.close();}
  }

  async function requestIdentification(photo, purpose){
    const config=settings();
    if(!config.endpoint||!config.code)throw Error('Connect your Cloudflare Worker in AI Scan first. You can also enter equipment by name.');
    let url;
    try {
      url=new URL(config.endpoint);
      if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error();
    } catch {throw Error('Enter a valid HTTPS Worker URL in AI Scan.');}
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),25000);
    try {
      const response=await fetch(url.href.replace(/\/$/,'')+'/scan',{
        method:'POST',
        headers:{'Content-Type':'application/json','X-MyStrength-Access':config.code},
        body:JSON.stringify({image:photo,...(purpose?{purpose}:{})}),
        signal:controller.signal
      });
      const body=await response.json().catch(()=>({}));
      if(!response.ok)throw Error(body.error||'AI service returned '+response.status);
      if(!body||!(body.machine===null||typeof body.machine==='string')||
        (body.machine_name!=null&&typeof body.machine_name!=='string')||!Array.isArray(body.alternatives))
        throw Error('Unexpected AI response.');
      return body;
    } catch (error) {
      if(error.name==='AbortError')throw Error('The scan timed out. Try again.');
      if(error.message==='Failed to fetch')throw Error('Could not connect to Cloudflare. Check the Worker URL and its CORS setting.');
      throw error;
    } finally {clearTimeout(timeout);}
  }

  async function identifyFile(file){
    const photo=await preparePhoto(file);
    const [result,machines]=await Promise.all([requestIdentification(photo,'home-equipment'),cataloguePromise.catch(()=>[])]);
    return result.machine_name||machines.find(machine=>machine.id===result.machine)?.name||null;
  }

  async function changeFile(file){
    if(!file)return;
    photoData=null;
    const button=el('#ai-scan');
    button.disabled=true;
    status('Preparing the photo…');
    suggested=null;
    el('#ai-suggestions').replaceChildren();
    if(el('#ai-named-exercise'))el('#ai-guide').textContent='Scan the photo to add this machine to your workout.';
    try {
      const prepared=await preparePhoto(file);
      if(!button.isConnected)return;
      photoData=prepared;
      fileName=file.name;
      const preview=el('#ai-preview');
      preview.src=photoData;
      preview.hidden=false;
      el('#ai-photo-caption').textContent='Image ready. When you tap Identify, your Cloudflare Worker sends the photo to Claude to identify the machine.';
      button.disabled=false;
      status('Photo ready. Tap Identify machine with AI.');
    } catch (error) {status(error.message||'Could not read this photo. Try JPEG or PNG.');}
  }

  async function scan(){
    if(!photoData||busy)return;
    const scannedPhoto=photoData;
    suggested=null;
    el('#ai-suggestions').replaceChildren();
    if(el('#ai-named-exercise'))el('#ai-guide').textContent='Waiting for a machine suggestion…';
    busy=true;
    el('#ai-scan').disabled=true;
    status('Asking your AI to identify the machine…');
    try {
      const body=await requestIdentification(scannedPhoto);
      if(photoData!==scannedPhoto||!el('#ai-suggestions'))return;
      suggested=body;
      if(body.machine_name&&!machineList.some(machine=>machine.id===body.machine))choice=null;
      showResult(body);
      status(body.machine||body.machine_name?'AI suggestion ready. Please verify it before use.':'No reliable machine match.');
    } catch (error) {
      if(photoData===scannedPhoto)status(error.message);
    } finally {
      busy=false;
      const button=el('#ai-scan');
      if(button)button.disabled=!photoData;
    }
  }
  async function mounted(){
    try{machineList=await cataloguePromise}catch{status('Machine guide could not load.');return}
    if(!el('#ai-catalogue'))return;
    const cat=el('#ai-catalogue');cat.replaceChildren();machineList.forEach(m=>{const button=document.createElement('button');button.className='ai-btn';button.type='button';button.textContent=m.name;button.onclick=()=>renderGuide(m);cat.append(button)});
    const s=settings();el('#ai-endpoint').value=s.endpoint||'';el('#ai-code').value=s.code||'';
    for(const id of ['#ai-camera','#ai-upload'])el(id).onchange=e=>{const file=e.target.files?.[0];e.target.value='';if(file)changeFile(file)};
    el('#ai-scan').onclick=scan;
    el('#ai-save-settings').onclick=()=>{let endpoint=el('#ai-endpoint').value.trim().replace(/\/$/,'');let code=el('#ai-code').value.trim();
      if(endpoint){try{const url=new URL(endpoint);if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error()}catch{status('Enter a valid HTTPS URL without credentials or query parameters.');return}}
      localStorage.setItem(settingsKey,JSON.stringify({endpoint,code}));status('Cloudflare connection settings saved on this device.');};
    if(suggested)showResult(suggested);
    if(choice)renderGuide(choice);
    if(photoData){el('#ai-preview').src=photoData;el('#ai-preview').hidden=false;el('#ai-scan').disabled=false;el('#ai-photo-caption').textContent='Photo ready.'}
  }
  window.MyStrengthAI={page,mounted,illustrationFor,identifyFile};
})();
