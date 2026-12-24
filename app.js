const $ = id => document.getElementById(id);
const canvas = $('canvas'), ctx = canvas.getContext('2d');
const reveal = $('revealCanvas'), rctx = reveal.getContext('2d');
// Start this edition with an empty library once; keep drawings created after this upgrade.
const STORE_KEY = 'notes-mappings-v1';
const RESET_KEY = 'notes-hyperos-v6-library-reset';
if (!localStorage.getItem(RESET_KEY)) {
  localStorage.removeItem(STORE_KEY);
  localStorage.removeItem('mindmaster-mappings');
  localStorage.setItem(RESET_KEY, '1');
}
let mappings = loadMappings();
const FOLDERS_KEY = 'notes-mapping-folders-v1';
let folders = loadFolders();
const ACTIVE_FOLDER_KEY = 'notes-active-folder-v1';
const KEYWORD_RECOGNITION_KEY = 'notes-keyword-recognition-v1';
// Migration from v8: if the old system switch was off, keep recognition off.
let activeFolderFilter = localStorage.getItem(ACTIVE_FOLDER_KEY) ?? 'all';
let keywordRecognitionEnabled = localStorage.getItem(KEYWORD_RECOGNITION_KEY) !== 'false';
if (localStorage.getItem(KEYWORD_RECOGNITION_KEY) === null && localStorage.getItem('notes-system-enabled-v1') === 'false') { keywordRecognitionEnabled = false; localStorage.setItem(KEYWORD_RECOGNITION_KEY, 'false'); }
if(activeFolderFilter !== 'all' && activeFolderFilter !== '' && !folders.some(f=>f.id===activeFolderFilter)) activeFolderFilter='all';
function saveActiveFolder(){localStorage.setItem(ACTIVE_FOLDER_KEY,activeFolderFilter);}
function setActiveFolder(value){activeFolderFilter=value;saveActiveFolder();renderMappings();}
function updateKeywordToggle(){
  const toggle=$('keywordRecognitionToggle');
  if(toggle)toggle.checked=keywordRecognitionEnabled;
  const mic=$('titleMicBtn');
  if(mic)mic.disabled=!keywordRecognitionEnabled;
}
let recognition = null, listening = false, editingId = null, currentImage = null;
let holdTimer = null, holdTriggered = false, processingMatch = false;
const ALLOWED_PEN_COLORS = ['#ffffff','#ff5252','#ff9800','#ffeb3b','#8bc34a','#00bcd4','#2196f3','#9c27b0','#e91e63','#bdbdbd'];
let currentPenColor = localStorage.getItem('notes-pen-color-v1');
if (!ALLOWED_PEN_COLORS.includes(currentPenColor)) currentPenColor = '#ffffff';

function uid(){ return 'mm-' + Date.now().toString(36) + Math.random().toString(36).slice(2,7); }
function loadMappings(){
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    // Upgrade the previous one-keyword-per-image format without losing its entries.
    const grouped = new Map();
    raw.forEach(item => {
      if (!item || !item.image || !(item.word || (Array.isArray(item.keywords) && item.keywords.length))) return;
      const key = item.id || item.image;
      if (!grouped.has(key)) grouped.set(key, {id:item.id || uid(), keywords:[], image:item.image, folderId:item.folderId || null});
      const group = grouped.get(key);
      const words = Array.isArray(item.keywords) ? item.keywords : [item.word];
      words.forEach(w => { const clean=String(w).trim(); if(clean && !group.keywords.some(x=>normalize(x)===normalize(clean))) group.keywords.push(clean); });
    });
    return [...grouped.values()];
  } catch (_) { return []; }
}
function loadFolders(){try{const data=JSON.parse(localStorage.getItem(FOLDERS_KEY)||'[]');return Array.isArray(data)?data.filter(f=>f&&typeof f.id==='string'&&typeof f.name==='string'):[];}catch(_){return [];}}
function saveFolders(){localStorage.setItem(FOLDERS_KEY,JSON.stringify(folders));renderFolders();renderMappings();updateFolderSelect();}
function normalize(value){ return String(value || '').toLocaleLowerCase('el').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[ς]/g,'σ').replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim(); }
function persist(){ localStorage.setItem(STORE_KEY, JSON.stringify(mappings)); renderMappings(); renderFolders(); updateHomeCount(); }
function updateHomeCount(){ $('savedCount').textContent = mappings.length ? `${mappings.length} αποθηκευμένα σχέδια · ${mappings.reduce((n,m)=>n+m.keywords.length,0)} λέξεις-κλειδιά` : 'Τα σχέδια και οι λέξεις σου αποθηκεύονται σε αυτή τη συσκευή.'; }
function toast(message){ const old=$('.toast'); if(old)old.remove(); const el=document.createElement('div');el.className='toast';el.textContent=message;document.body.append(el);setTimeout(()=>el.remove(),2300); }
function clearCanvas(c, context){ context.clearRect(0,0,c.width,c.height); context.fillStyle='#000';context.fillRect(0,0,c.width,c.height); }
function setupCanvas(c, context){
  clearCanvas(c,context); let drawing=false,last=null;
  const point=e=>{const r=c.getBoundingClientRect();return{x:(e.clientX-r.left)*c.width/r.width,y:(e.clientY-r.top)*c.height/r.height};};
  c.addEventListener('pointerdown',e=>{drawing=true;c.setPointerCapture(e.pointerId);last=point(e);});
  c.addEventListener('pointermove',e=>{if(!drawing)return;const p=point(e);context.strokeStyle=(c===canvas?currentPenColor:'#fff');context.lineWidth=13;context.lineCap='round';context.lineJoin='round';context.beginPath();context.moveTo(last.x,last.y);context.lineTo(p.x,p.y);context.stroke();last=p;});
  const stop=()=>drawing=false;c.addEventListener('pointerup',stop);c.addEventListener('pointercancel',stop);c.addEventListener('lostpointercapture',stop);
}
setupCanvas(canvas,ctx);setupCanvas(reveal,rctx);
function showScreen(which){['notesHome','editorScreen','settingsScreen'].forEach(id=>$(id).classList.toggle('hidden',id!==which));if(which!=='editorScreen')closePalette();}
function openEditor(){showScreen('editorScreen');$('dateLabel').textContent=new Intl.DateTimeFormat('el-GR',{day:'numeric',month:'short'}).format(new Date());}
function openSettings(){showScreen('settingsScreen');updateKeywordToggle();renderMappings();}
$('openNoteBtn').onclick=openEditor;$('newNoteBtn').onclick=openEditor;$('homeBtn').onclick=()=>{if(listening)stopListening();showScreen('notesHome');};
$('settingsBtn').onclick=openSettings;$('editorSettingsBtn').onclick=openSettings;$('settingsBackBtn').onclick=()=>showScreen('notesHome');
$('clearBtn').onclick=()=>{clearCanvas(canvas,ctx);$('result').textContent='Η σελίδα καθαρίστηκε.';};
$('saveDrawingBtn').onclick=()=>{const a=document.createElement('a');a.download='simeioseis-sxedio.png';a.href=canvas.toDataURL('image/png');a.click();};
$('clearRevealBtn').onclick=()=>{clearCanvas(reveal,rctx);currentImage=null;$('imageUpload').value='';};
$('imageUpload').onchange=e=>{const f=e.target.files?.[0];if(!f)return;const url=URL.createObjectURL(f);const img=new Image();img.onload=()=>{clearCanvas(reveal,rctx);const scale=Math.min(reveal.width/img.width,reveal.height/img.height);const w=img.width*scale,h=img.height*scale;rctx.drawImage(img,(reveal.width-w)/2,(reveal.height-h)/2,w,h);currentImage=null;URL.revokeObjectURL(url);};img.onerror=()=>{URL.revokeObjectURL(url);toast('Δεν ήταν δυνατή η φόρτωση της εικόνας.');};img.src=url;};
function parseKeywords(value){return [...new Set(value.split(/[\n,;]+/).map(x=>x.trim()).filter(Boolean).map(x=>x.slice(0,80)))];}
function resetForm(){editingId=null;$('mappingFolderSelect').value='';$('keywords').value='';clearCanvas(reveal,rctx);currentImage=null;$('imageUpload').value='';$('formTitle').textContent='Νέα αντιστοίχιση';$('addMappingBtn').textContent='Αποθήκευση';$('cancelEditBtn').classList.add('hidden');}
$('cancelEditBtn').onclick=resetForm;
$('addMappingBtn').onclick=()=>{
  const keywords=parseKeywords($('keywords').value);
  if(!keywords.length){toast('Γράψε τουλάχιστον μία λέξη-κλειδί.');return;}
  const image=reveal.toDataURL('image/png');
  const existing=editingId?mappings.find(m=>m.id===editingId):null;
  const folderId=$('mappingFolderSelect').value||null;
  if(existing){existing.keywords=keywords;existing.image=image;existing.folderId=folderId;}
  else mappings.push({id:uid(),keywords,image,folderId});
  persist();resetForm();toast('Η αντιστοίχιση αποθηκεύτηκε.');
};
function updateFolderSelect(){
  const select=$('mappingFolderSelect');if(!select)return;const selected=select.value;
  select.replaceChildren();const none=document.createElement('option');none.value='';none.textContent='Χωρίς φάκελο';select.append(none);
  folders.forEach(folder=>{const option=document.createElement('option');option.value=folder.id;option.textContent=folder.name;select.append(option);});
  select.value=folders.some(f=>f.id===selected)?selected:'';
}
function renderFolders(){
  const list=$('folderList');if(!list)return;list.replaceChildren();
  if(!folders.length){const empty=document.createElement('div');empty.className='folder-empty';empty.textContent='Δεν έχεις δημιουργήσει φακέλους ακόμη.';list.append(empty);return;}
  folders.forEach(folder=>{
    const row=document.createElement('div');row.className='folder-row';
    const main=document.createElement('button');main.type='button';main.className='folder-open';main.innerHTML='<span class="folder-emoji">▰</span><span class="folder-name"></span><span class="folder-total"></span>';main.querySelector('.folder-name').textContent=folder.name;main.querySelector('.folder-total').textContent=`${mappings.filter(m=>m.folderId===folder.id).length}`;main.onclick=()=>setActiveFolder(folder.id);
    const rename=document.createElement('button');rename.type='button';rename.className='folder-action';rename.textContent='Μετονομασία';rename.onclick=()=>{const name=prompt('Νέο όνομα φακέλου:',folder.name);if(name===null)return;const clean=name.trim();if(!clean){toast('Γράψε ένα όνομα φακέλου.');return;}folder.name=clean.slice(0,50);saveFolders();};
    const del=document.createElement('button');del.type='button';del.className='folder-action folder-delete';del.textContent='Διαγραφή';del.onclick=()=>{if(!confirm(`Να διαγραφεί ο φάκελος «${folder.name}»; Τα σχέδια θα παραμείνουν στα «Χωρίς φάκελο».`))return;mappings.forEach(m=>{if(m.folderId===folder.id)m.folderId=null;});folders=folders.filter(f=>f.id!==folder.id);if(activeFolderFilter===folder.id){activeFolderFilter='all';saveActiveFolder();}persist();saveFolders();toast('Ο φάκελος διαγράφηκε. Τα σχέδια διατηρήθηκαν.');};
    row.append(main,rename,del);list.append(row);
  });
}
function renderMappingFilters(){
  const filters=$('mappingFilters');if(!filters)return;filters.replaceChildren();
  const choices=[['all','Όλοι οι φάκελοι'],['','Χωρίς φάκελο'],...folders.map(f=>[f.id,f.name])];
  choices.forEach(([id,label])=>{const b=document.createElement('button');b.type='button';b.className='filter-chip'+(id===activeFolderFilter?' active':'');b.dataset.folder=id;b.textContent=label;b.setAttribute('aria-pressed',String(id===activeFolderFilter));filters.append(b);});
}
function renderMappings(){
  const list=$('mappingList');if(!list)return;list.replaceChildren();
  const visible=mappings.filter(m=>activeFolderFilter==='all'||(activeFolderFilter===''?!m.folderId:m.folderId===activeFolderFilter));
  $('mappingCount').textContent=String(visible.length);
  const folder=folders.find(f=>f.id===activeFolderFilter);$('mappingHeading').textContent=activeFolderFilter==='all'?'Όλα τα σχέδια':activeFolderFilter===''?'Χωρίς φάκελο':(folder?.name||'Όλα τα σχέδια');
  renderMappingFilters();
  if(!visible.length){const empty=document.createElement('div');empty.className='empty-state';empty.textContent='Δεν υπάρχουν σχέδια σε αυτή την κατηγορία.';list.append(empty);return;}
  visible.forEach(item=>{
    const card=document.createElement('article');card.className='mapping-card';
    const img=document.createElement('img');img.src=item.image;img.alt='Αποθηκευμένο σχέδιο';
    const info=document.createElement('div');info.className='mapping-info';
    const title=document.createElement('strong');title.textContent=`${item.keywords.length} λέξεις-κλειδιά`;
    const chips=document.createElement('div');chips.className='keyword-chips';
    item.keywords.forEach(word=>{const chip=document.createElement('span');chip.className='keyword-chip';chip.textContent=word;chips.append(chip);});
    info.append(title,chips);
    const actions=document.createElement('div');actions.className='mapping-actions';
    const edit=document.createElement('button');edit.textContent='Επεξεργασία';edit.onclick=()=>editMapping(item.id);
    const move=document.createElement('select');move.className='move-folder-select';move.setAttribute('aria-label','Μεταφορά σε φάκελο');const none=document.createElement('option');none.value='';none.textContent='Χωρίς φάκελο';move.append(none);folders.forEach(f=>{const o=document.createElement('option');o.value=f.id;o.textContent=f.name;move.append(o);});move.value=item.folderId||'';move.onchange=()=>{item.folderId=move.value||null;persist();renderFolders();toast('Το σχέδιο μεταφέρθηκε.');};
    const del=document.createElement('button');del.className='delete-btn';del.textContent='Διαγραφή';del.onclick=()=>{if(!confirm('Να διαγραφεί αυτό το σχέδιο και όλες οι λέξεις του;'))return;mappings=mappings.filter(m=>m.id!==item.id);persist();if(editingId===item.id)resetForm();};
    actions.append(edit,move,del);card.append(img,info,actions);list.append(card);
  });
}
$('addFolderBtn').onclick=()=>{const name=prompt('Όνομα νέου φακέλου:');if(name===null)return;const clean=name.trim();if(!clean){toast('Γράψε ένα όνομα φακέλου.');return;}folders.push({id:uid(),name:clean.slice(0,50)});saveFolders();activeFolderFilter=folders[folders.length-1].id;saveActiveFolder();renderMappings();toast('Ο φάκελος δημιουργήθηκε.');};
$('mappingFilters').addEventListener('click',e=>{const button=e.target.closest('.filter-chip');if(!button)return;setActiveFolder(button.dataset.folder);});
function editMapping(id){const item=mappings.find(m=>m.id===id);if(!item)return;editingId=id;$('keywords').value=item.keywords.join('\n');$('mappingFolderSelect').value=item.folderId||'';const img=new Image();img.onload=()=>{clearCanvas(reveal,rctx);rctx.drawImage(img,0,0,reveal.width,reveal.height);};img.src=item.image;$('formTitle').textContent='Επεξεργασία αντιστοίχισης';$('addMappingBtn').textContent='Αποθήκευση αλλαγών';$('cancelEditBtn').classList.remove('hidden');window.scrollTo({top:0,behavior:'smooth'});}
function showMatch(transcript,onDisplayed){const spoken=normalize(transcript);if(!spoken||processingMatch)return false;let found=null;const eligible=mappings.filter(m=>activeFolderFilter==='all'||(activeFolderFilter===''?!m.folderId:m.folderId===activeFolderFilter));for(const group of eligible){for(const keyword of group.keywords){const key=normalize(keyword);if(key && (` ${spoken} `).includes(` ${key} `)){found=group;break;}}if(found)break;}if(!found)return false;processingMatch=true;$('result').textContent='Εμφάνιση σχεδίου…';const img=new Image();img.onload=()=>{clearCanvas(canvas,ctx);ctx.drawImage(img,0,0,canvas.width,canvas.height);$('result').textContent='Το σχέδιο εμφανίστηκε.';requestAnimationFrame(()=>{processingMatch=false;if(onDisplayed)onDisplayed();});};img.onerror=()=>{processingMatch=false;$('result').textContent='Δεν ήταν δυνατή η εμφάνιση του σχεδίου.';};img.src=found.image;return true;}
function updateMicUI(){const button=$('titleMicBtn');if(button){button.classList.toggle('active',listening);button.setAttribute('aria-pressed',String(listening));button.textContent='.';/* Μόνο μία άσπρη διακριτική τελεία δίπλα στον τίτλο όταν ακούει — κανένα πορτοκαλί λαμπάκι, κανένας ήχος. */}}
function startListening(){
  if(!keywordRecognitionEnabled){ toast('Η αναγνώριση λέξεων-κλειδιών είναι απενεργοποιημένη από τις ρυθμίσεις.'); return; }
  if(window.AndroidBridge && typeof AndroidBridge.startListening === 'function'){
    listening = true; processingMatch = false; updateMicUI();
    $('result').textContent = 'Ακούω…';
    try{ AndroidBridge.startListening(); }catch(_){ listening = false; updateMicUI(); }
    return;
  }
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){ toast('Η αναγνώριση φωνής δεν υποστηρίζεται. Δοκίμασε Chrome.'); return; }
  try{
    recognition=new SR(); recognition.lang='el-GR'; recognition.continuous=true; recognition.interimResults=true;
    recognition.onresult=e=>{ if(!listening||processingMatch) return; const finalWords=[]; for(let i=e.resultIndex;i<e.results.length;i++){ if(e.results[i].isFinal) finalWords.push(e.results[i][0].transcript); } if(finalWords.length) showMatch(finalWords.join(' '),()=>stopListening(true)); };
    recognition.onerror=e=>{ if(e.error!=='no-speech'&&e.error!=='aborted') toast('Η ακρόαση διακόπηκε: '+e.error); stopListening(); };
    recognition.onend=()=>{ if(listening&&recognition){ try{recognition.start();}catch(_){ stopListening(); } } };
    recognition.start(); listening=true; processingMatch=false; updateMicUI(); $('result').textContent='Ακούω…';
  }catch(_){ recognition=null; listening=false; processingMatch=false; updateMicUI(); toast('Δεν ήταν δυνατή η έναρξη ακρόασης.'); }
}
window.__onNativeResult = function(transcript){ if(!listening || processingMatch) return; if(transcript) showMatch(String(transcript), ()=>stopListening(true)); };
window.__onNativeError = function(code){ if(code==='not-allowed'){ toast('Δεν δόθηκε άδεια μικροφώνου.'); stopListening(); } };
function stopListening(keepResult=false){listening=false;processingMatch=false;const old=recognition;recognition=null;if(old){old.onend=null;old.onerror=null;old.onresult=null;try{old.stop();}catch(_){}}if(window.AndroidBridge && typeof AndroidBridge.stopListening==='function'){try{AndroidBridge.stopListening();}catch(_){}}updateMicUI();if(!keepResult)$('result').textContent='';}
function toggleListening(){if(listening)stopListening();else startListening();}
const titleMicBtn=$('titleMicBtn'); if(titleMicBtn) titleMicBtn.onclick=()=>toggleListening();
function closePalette(){const panel=$('colorPalette'),button=$('paletteBtn');if(panel)panel.classList.add('hidden');if(button)button.setAttribute('aria-expanded','false');}
function updatePaletteSelection(){document.querySelectorAll('.color-swatch').forEach(button=>{const selected=button.dataset.color===currentPenColor;button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));});}
$('paletteBtn').onclick=()=>{const panel=$('colorPalette'),opening=panel.classList.contains('hidden');panel.classList.toggle('hidden',!opening);$('paletteBtn').setAttribute('aria-expanded',String(opening));};
document.querySelectorAll('.color-swatch').forEach(button=>button.addEventListener('click',()=>{currentPenColor=button.dataset.color;localStorage.setItem('notes-pen-color-v1',currentPenColor);updatePaletteSelection();closePalette();toast('Χρώμα μαρκαδόρου: '+button.getAttribute('aria-label'));}));
document.addEventListener('pointerdown',event=>{if(!event.target.closest('#paletteBtn')&&!event.target.closest('#colorPalette'))closePalette();});
updatePaletteSelection();
// Deliberate press-and-hold gesture near the lower-left edge; no accidental tap activation.
const zone=$('gestureZone');
function beginHold(e){if(e.type==='keydown'&&e.key!=='Enter'&&e.key!==' ')return;holdTriggered=false;zone.classList.add('pressed');holdTimer=setTimeout(()=>{holdTriggered=true;toggleListening();zone.classList.remove('pressed');},1000);}
function cancelHold(){if(holdTimer){clearTimeout(holdTimer);holdTimer=null;}zone.classList.remove('pressed');}
zone.addEventListener('pointerdown',beginHold);zone.addEventListener('pointerup',cancelHold);zone.addEventListener('pointerleave',cancelHold);zone.addEventListener('pointercancel',cancelHold);
zone.addEventListener('keydown',e=>{if(e.repeat)return;if(e.key==='Enter'||e.key===' '){e.preventDefault();beginHold(e);}});zone.addEventListener('keyup',e=>{if(e.key==='Enter'||e.key===' ')cancelHold();});
$('searchNotes').addEventListener('input',e=>{const match=e.target.value.trim().toLocaleLowerCase('el');$('openNoteBtn').style.display=(!match||'σχέδιο σημειώσεις'.includes(match))?'':'none';});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&listening)stopListening();});
$('keywordRecognitionToggle').addEventListener('change',e=>{keywordRecognitionEnabled=e.target.checked;localStorage.setItem(KEYWORD_RECOGNITION_KEY,String(keywordRecognitionEnabled));if(!keywordRecognitionEnabled&&listening)stopListening();updateKeywordToggle();toast(keywordRecognitionEnabled?'Η αναγνώριση λέξεων-κλειδιών ενεργοποιήθηκε.':'Η αναγνώριση λέξεων-κλειδιών απενεργοποιήθηκε.');});
updateMicUI();updateKeywordToggle();updateFolderSelect();renderFolders();renderMappings();updateHomeCount();
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
