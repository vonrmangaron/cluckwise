(function(){
  // Screen helpers. BODY is the page body; cwVW / cwVH are the window size; cwMQ is a media query.
  const BODY = document.body;
  const CW_BASE = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
  const cwVW = ()=> window.innerWidth;
  const cwVH = ()=> window.innerHeight;
  const cwAway = ()=> false;
  function cwOff(){ return { left:0, top:0 }; }
  function cwMQ(q){ return window.matchMedia(q); }
  const WORKER_URL = FarmSync.SERVER;
  let ghPath = null, ghSha = null, ghFarmName = null;
  // The open farm's name as the farm typed it (js/localfarm.js keeps the list of farms on this device)
  function farmLabel(){ return (window.CWFarms && CWFarms.currentName()) || ghFarmName || ''; }
  const BATCH_PALETTE = ['#0F8A75','#3E7CB1','#7C6FA0','#2E8B8B','#B08D57','#5B7F3B','#3F5E8C','#A65B8C','#5C8A72','#6B4226'];
  const PREP_CHECKLIST = ['Check rat bait stations','Refill footbaths','Cut grass near fences','Mow the range area','Check pop doors'];
  const FONT_SIZE_MAP = { small:'12.5px', medium:'13.5px', large:'15.5px' };
  // Theme and text size belong to this device (every farm on it uses the same look)
  const PW_THEME_KEY = 'theme';
  const PW_TEXT_KEY = 'text-size';
  function adoptPwTheme(){ try{ const t = CWStore.getItem(PW_THEME_KEY); if(t === 'dark' || t === 'light') settings.theme = t; const z = CWStore.getItem(PW_TEXT_KEY); if(z === 'small' || z === 'medium' || z === 'large') settings.fontSize = z; }catch(e){} }
  const DEFAULT_SETTINGS = { staff:[], sheds:[], fontSize:'medium', theme:'light', showIcons:true, batchBadgeStyle:'pill', defaultView:'auto', calendarDensity:'month', showWeather:true, weatherUnit:'celsius', weatherLocation:null };
  const DEFAULT_EVENT_COLOR = '#6E55D3';   // audits: one purple (no custom colours)
  const ICON_RULES = [
    [/feed|grain|corn/i,'🌾'],[/water|drink|hydrat/i,'💧'],[/vaccin|inject|dose/i,'💉'],
    [/clean|disinfect|sanit|wash|footbath|biosecur/i,'🧹'],[/heat|brood|warm|lamp/i,'🔥'],
    [/temp|thermo/i,'🌡️'],[/vent|fan|air/i,'🌬️'],[/egg|collect/i,'🥚'],
    [/weigh|weight|scale/i,'⚖️'],[/health|inspect|mortalit|bird check|welfare/i,'🐔'],
    [/medic|treat|antibiot/i,'🧴'],[/litter|bedding|straw/i,'🧺'],
    [/deliver|transport|pickup|truck|logistics/i,'🚛'],[/record|log|report|data|paperwork/i,'📋'],
    [/light/i,'💡'],[/hatch|chick/i,'🐣'],[/repair|maintain|equipment|fix/i,'🔧'],
    [/ratbait|rodent|pest/i,'🐀'],[/grass|mow/i,'🌿'],[/pop door|door/i,'🚪'],[/audit/i,'📝'],
  ];

  let tasks = [];
  // a new task goes on top of the ones already there (2026-10-28): one below the lowest order on the farm
  let orderCounter = 0;
  function nextOrder(){ orderCounter = Math.min(orderCounter, tasks.reduce((m,t)=> Math.min(m, typeof t.order === 'number' ? t.order : 0), 0)) - 1; return orderCounter; }
  // Duplicate: an exact twin just below the original, same day — then drag it anywhere.
  // The twin is a fresh open task, not linked to the original's repeat series or report.
  function duplicateTask(id){
    const t = tasks.find(x=> x.id === id); if(!t) return;
    const undoSnap = captureUndo();
    const copy = JSON.parse(JSON.stringify(t));
    ['seriesId','linkedReportId','completedAt','doneAt','doneBy','source','dayAge','batchNumber','shedNum'].forEach(k=> delete copy[k]);
    copy.id = uid(); copy.status = 'open'; copy.createdAt = Date.now();
    copy.source = 'copy';   // the user's own task: the weigh-in planner never adopts or removes it
    copy.assignees = Array.isArray(t.assignees) ? t.assignees.slice() : [];
    // order: straight after the original, before whatever came next that day
    const sameDay = tasks.filter(x=> (x.date || null) === (t.date || null) && x.id !== t.id && (x.order||0) > (t.order||0));
    const nextO = sameDay.reduce((m,x)=> Math.min(m, x.order||0), Infinity);
    copy.order = isFinite(nextO) ? ((t.order||0) + nextO) / 2 : (t.order||0) + 0.5;
    tasks.push(copy);
    addHistory('Duplicated', `${taskLabel(t)} duplicated on ${t.date ? formatShort(t.date) : 'Backlog'}`);
    persist(); renderAll();
    requestAnimationFrame(()=>{ BODY.querySelectorAll(`[data-id="${copy.id}"]`).forEach(el=>{ el.classList.add('just-duplicated'); el.scrollIntoView({ block:'nearest', behavior:'smooth' }); setTimeout(()=> el.classList.remove('just-duplicated'), 2200); }); });
    offerUndo(`Duplicated "${t.name}" — drag it anywhere`, undoSnap);
  }
  function taskSortCompare(a, b){
    const aDone = a.status==='done' ? 1 : 0;
    const bDone = b.status==='done' ? 1 : 0;
    if(aDone !== bDone) return aDone - bDone;
    // Shed prep cards first (2026-11-11): the shed with the fewest days to placement on top, then by shed number
    const pa = prepCardRank(a), pb = prepCardRank(b);
    if((pa != null) !== (pb != null)) return pa != null ? -1 : 1;
    if(pa != null && pa !== pb) return pa - pb;
    if(pa != null){ const sa = Number(a.prep.shed) || 0, sb = Number(b.prep.shed) || 0; if(sa !== sb) return sa - sb; }
    return (a.order||0) - (b.order||0) || (b.createdAt||0) - (a.createdAt||0);
  }
  // an open shed prep card's sort key: days to the shed's placement (no date yet = after the dated ones); null = not a prep card
  function prepCardRank(t){
    if(!t || t.status === 'done' || !t.prep || !t.prep.bundle || typeof prepFind !== 'function') return null;
    const c = prepFind(t.prep.cid), n = c && c.nextPlacement ? prepDaysTo(c.nextPlacement) : null;
    return n == null ? 9999 : n;
  }
  // Daily maintenance check: one built-in frequent task (fixed id, so devices never add it twice).
  // Added once per farm; if the manager deletes it, it stays deleted (settings.mcheckTpl).
  const MCHECK_TPL_ID = 'tpl-mcheck';
  const MCHECK_NAME = 'Check maintenance for today';
  function isMaintCheckTask(t){ const n = (t && t.name) || ''; return /maint/i.test(n) && /check|review|list/i.test(n); }
  // The maintenance list task follows the repair work (2026-10-25): while repair jobs are in progress it sits in the
  // Backlog (added on its own if there isn't an open one); when nothing is left to fix, open ones go away, so it can
  // never be ticked off with nothing to do. Only after the farm's reports have loaded.
  let mcheckReady = false;
  function syncMaintCheckTask(){
    if(!mcheckReady || !ghFarmName) return false;
    const n = repairsInProgress().length;
    const open = tasks.filter(t=> t.status !== 'done' && isMaintCheckTask(t));
    if(n && !open.length){
      tasks.push({ id: uid(), name: MCHECK_NAME, icon: '🔧', date: null, status: 'open', createdAt: Date.now(), order: nextOrder(), assignees: [], auto: 'mcheck' });
      addHistory('Added', `"${MCHECK_NAME}" added to the Backlog — ${n} repair job${n === 1 ? '' : 's'} in progress`);
      return true;
    }
    if(!n && open.length){
      tasks = tasks.filter(t=> !(t.status !== 'done' && isMaintCheckTask(t)));
      addHistory('Removed', `"${MCHECK_NAME}" taken off — no repair jobs left`);
      return true;
    }
    // two devices may each add one: keep the first
    const autos = open.filter(t=> t.auto === 'mcheck' && !t.date);
    if(autos.length > 1){ const keep = autos[0].id; tasks = tasks.filter(t=> !(t.auto === 'mcheck' && !t.date && t.status !== 'done' && t.id !== keep)); return true; }
    return false;
  }
  // A maintenance task: ticked "Maintenance", or made from a report. Workers see these on the
  // Maintenance for today page (opened from the check task), not in their main list.
  function isMaintTask(t){ return false; }   // maintenance v2: repairs live on the Maintenance board, not as tasks
  // It goes FIRST in the list (the sidebar only shows the first few). mcheckTpl 2 = placed at the top once.
  function seedMaintCheckTemplate(){
    if(!ghFarmName || settings.mcheckTpl >= 2) return;
    setTimeout(()=>{
      if(settings.mcheckTpl >= 2) return;
      const had = settings.mcheckTpl;
      settings.mcheckTpl = 2;
      const i = frequentTemplates.findIndex(f=> f.id === MCHECK_TPL_ID);
      if(i > 0) frequentTemplates.unshift(frequentTemplates.splice(i, 1)[0]);
      else if(i < 0 && !had && !frequentTemplates.some(isMaintCheckTask)) frequentTemplates.unshift({ id: MCHECK_TPL_ID, name: MCHECK_NAME, icon: '🔧' });
      persist(); renderAll();
    }, 0);
  }
  function migrateTaskOrder(){
    let needsOrder = false;
    tasks.forEach(t=>{ if(typeof t.order !== 'number') needsOrder = true; });
    if(needsOrder){ tasks.forEach((t,i)=>{ if(typeof t.order !== 'number') t.order = i; }); }
    tasks.forEach(t=>{
      if(!Array.isArray(t.assignees)){ t.assignees = t.assignee ? [t.assignee] : []; }
      delete t.assignee;
    });
  }
  function reorderTasksToMatchDom(listEl){
    const ids = Array.from(listEl.children).map(el=> el.dataset && el.dataset.id).filter(Boolean);
    ids.forEach((id, i)=>{ const t = tasks.find(x=>x.id===id); if(t) t.order = i; });
  }
  let history = [];
  let batches = [];
  let events = [];
  let reports = [];
  let settings = Object.assign({}, DEFAULT_SETTINGS);
  adoptPwTheme();
  let frequentTemplates = [];
  let maintenance = [];   // Routine Tracker: tracked recurring tasks {id, name, shed, category, every}
  let shedPrep = [];      // Shed Preparation Checklists, one per shed closure {id, shed, batch, closedAt, nextPlacement, status, sections}
  let currentDate = new Date();
  let collapsedKanbanCols = new Set(loadCollapsedKanbanCols());
  function loadCollapsedKanbanCols(){ try{ return JSON.parse(CWStore.getItem('collapsed-kanban-days') || '[]'); }catch(e){ return []; } }
  function saveCollapsedKanbanCols(){ try{ CWStore.setItem('collapsed-kanban-days', JSON.stringify([...collapsedKanbanCols])); }catch(e){} }
  // Width that decides "desktop or phone" for the Auto opening view
  function cwViewW(){ let w = window.innerWidth; return w || (screen && screen.width) || 1280; }
  let viewMode = cwViewW() <= 1024 ? 'list' : 'month';
  let openingViewApplied = false;
  let hiddenAt = 0;
  const RESUME_RESET_MS = 30 * 60 * 1000;   // back after this long counts as reopening the app
  let agendaFilter = 'today';
  let agendaDate = null;   // day shown by the List "Today/Day" tab (null = today)
  let sortables = [];
  const pendingDeletes = new Map();
  let dayModalOpenKey = null;
  let editingTaskId = null;
  let suppressNextClick = false;
  let deleteAllPending = false;
  let overdueModalOpen = false;

  let reportsFilterStatus = 'active';
  let rpListShowFixed = false;
  let reportsSortMode = 'newest';
  let reportsSearchQuery = '';
  let reportsShedFilter = '';
  let currentReportId = null;
  let reportsSha = null;
  let deletedReportIds = loadDeletedReportIds();
  function loadDeletedReportIds(){
    try{ return new Set(JSON.parse(CWStore.getItem('deleted-report-ids') || '[]')); }catch(e){ return new Set(); }
  }
  function saveDeletedReportIds(){
    try{ CWStore.setItem('deleted-report-ids', JSON.stringify([...deletedReportIds])); }catch(e){}
  }

  const $ = (sel) => BODY.querySelector(sel);

  // fmt12, dateKey, prodDay, escapeHtml: shared, in ../js/core.js
  function fmtDateTime12(d, dateOpts){ return d.toLocaleDateString(undefined, dateOpts) + ', ' + fmt12(d); }
  function toDateObj(key){ const [y,m,d] = key.split('-').map(Number); return new Date(y,m-1,d); }
  function sameDay(a,b){ return dateKey(a)===dateKey(b); }
  function formatShort(key){ if(!key) return 'Backlog'; return toDateObj(key).toLocaleDateString(undefined,{month:'short', day:'numeric'}); }
  function formatFull(key){ return toDateObj(key).toLocaleDateString(undefined,{month:'short', day:'numeric', year:'numeric'}); }
  // Short Board column date: "Thu, Sep 30, 2026"
  function formatShortWithWeekday(key){ return toDateObj(key).toLocaleDateString('en-US',{weekday:'short', month:'short', day:'numeric', year:'numeric'}); }
  function formatFullWithWeekday(key){ return toDateObj(key).toLocaleDateString(undefined,{weekday:'long', month:'long', day:'numeric', year:'numeric'}); }
  function addDaysStr(key, days){ const dt = toDateObj(key); dt.setDate(dt.getDate()+days); return dateKey(dt); }
  function getMonday(date){ const d = new Date(date); const day = d.getDay(); const diff = day===0 ? -6 : 1-day; d.setDate(d.getDate()+diff); return d; }
  function addMonthsStr(key, months){
    // Same day-of-month, or the month's last day when it's shorter (31 Jan → 28 Feb, not 3 Mar).
    const dt = toDateObj(key), day = dt.getDate();
    dt.setDate(1); dt.setMonth(dt.getMonth()+months);
    dt.setDate(Math.min(day, new Date(dt.getFullYear(), dt.getMonth()+1, 0).getDate()));
    return dateKey(dt);
  }
  function isWeekendKey(key){ const d = toDateObj(key).getDay(); return d===0 || d===6; }
  function taskLabel(t){ return `"${t.name}"`; }
  function monthMatrix(date){
    const year=date.getFullYear(), month=date.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const firstWeekday = (firstOfMonth.getDay()+6)%7;
    const start = new Date(firstOfMonth);
    start.setDate(firstOfMonth.getDate()-firstWeekday);
    const days=[];
    for(let i=0;i<42;i++){ const d=new Date(start); d.setDate(start.getDate()+i); days.push(d); }
    return days;
  }
  function uid(){ return (crypto.randomUUID ? crypto.randomUUID() : 'id-'+Date.now()+'-'+Math.random().toString(16).slice(2)); }
  function guessIcon(name){
    if(!name) return '📋';
    for(const [re,icon] of ICON_RULES){ if(re.test(name)) return icon; }
    return '📋';
  }
  function renderIconInto(el, icon){
    if(icon && /^https?:\/\//.test(icon)){
      el.innerHTML = '';
      const img = document.createElement('img');
      img.src = icon; img.alt = '';
      el.appendChild(img);
    } else { el.textContent = icon || '📋'; }
  }
  function nextPaletteColor(){ return BATCH_PALETTE[batches.length % BATCH_PALETTE.length]; }
  // Batches still running or about to start (within 60 days), oldest first
  function liveBatches(){
    const today = dateKey(new Date()), soon = addDaysStr(today, 60);
    return batches.filter(b=> b.start && b.end && b.end >= today && b.start <= soon).sort((a,b)=> a.start.localeCompare(b.start) || String(a.number).localeCompare(String(b.number)));
  }
  function colorForBatchNumber(number){
    const b = batches.find(x=>x.number===number);
    if(!b) return '#8A7A5C';
    // One colour rule (no custom colours): orange while the batch runs, grey once it has ended;
    // while two batches overlap, the newer one (starting) is blue
    const today = dateKey(new Date());
    if(b.end && b.end < today) return '#9AA3A8';
    const live = liveBatches();
    return (live.length > 1 && live[live.length - 1].number === b.number) ? '#5B8DEF' : '#F0A21A';
  }
  // Field Fresh light mode: calendar day tints stay soft on the white base (dark mode unchanged)
  function lightTint(a){ return BODY.classList.contains('theme-dark') ? a * 0.55 : a * 0.45; }
  function hexToRgba(hex, alpha){
    const v = hex.replace('#','');
    const r = parseInt(v.substring(0,2),16), g = parseInt(v.substring(2,4),16), b = parseInt(v.substring(4,6),16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  function hexToRgbArr(hex){
    const v = hex.replace('#','');
    return [parseInt(v.substring(0,2),16), parseInt(v.substring(2,4),16), parseInt(v.substring(4,6),16)];
  }
  function batchAgeOn(b, key){ return Math.round((toDateObj(key) - toDateObj(b.start)) / 86400000); }
  function batchesForDate(key){ return batches.filter(b => key>=b.start && key<=b.end); }
  function taskBatch(t){
    if(!t || !t.date) return null;
    if(t.batchNumber){ const own = batches.find(b=> b.number === t.batchNumber); if(own) return own; }
    return batchesForDate(t.date).sort((a,b)=> b.start.localeCompare(a.start))[0] || null;
  }
  function eventsOnDate(key){ return events.filter(e=>e.date===key); }
  function eventOnDate(key){ return eventsOnDate(key)[0]; }
  function prepEventsForDate(key){ return events.filter(e=> key>=addDaysStr(e.date,-7) && key<=addDaysStr(e.date,-1)).sort((a,b)=> a.date.localeCompare(b.date)); }
  function criticalEventForDate(key){ return prepEventsForDate(key)[0]; }
  function formatTimeAgo(date){
    const diff = Date.now() - date.getTime();
    const mins = Math.floor(diff / 60000);
    if(mins < 1) return 'just now';
    if(mins < 60) return mins + 'm ago';
    const hours = Math.floor(mins / 60);
    if(hours < 24) return hours + 'h ago';
    const days = Math.floor(hours / 24);
    if(days < 7) return days + 'd ago';
    return date.toLocaleDateString(undefined,{month:'short',day:'numeric'});
  }

  function showToast(msg, isError){
    let t = $('#toast');
    if(!t){ t = document.createElement('div'); t.id='toast'; t.className='toast'; BODY.appendChild(t); }
    t.textContent = msg;
    t.classList.toggle('error', !!isError);
    t.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(()=>t.classList.remove('show'), 2600);
  }

  const THEME_CLASSES = ['theme-dark'];
  function normalizeBatchStyle(v){
    if(v === 'watermark' || v === 'background' || v === 'watermark-bottom-left' || v === 'watermark-bottom-right') return 'watermark';
    return 'pill';
  }
  function normalizeDensity(v){ return v === 'day' ? 'day' : 'month'; }
  function applySettings(){
    settings.batchBadgeStyle = normalizeBatchStyle(settings.batchBadgeStyle);
    settings.calendarDensity = normalizeDensity(settings.calendarDensity);
    document.documentElement.style.setProperty('--task-font-size', FONT_SIZE_MAP[settings.fontSize] || FONT_SIZE_MAP.medium);
    const themeChanging = BODY.classList.contains('theme-dark') !== (settings.theme === 'dark');
    // theme and text size are this device's (js/store.js), for every farm on it
    try{ const fz = FONT_SIZE_MAP[settings.fontSize] ? settings.fontSize : 'medium'; if(CWStore.getItem(PW_TEXT_KEY) !== fz) CWStore.setItem(PW_TEXT_KEY, fz); }catch(e){}
    try{ const t = settings.theme === 'dark' ? 'dark' : 'light'; if(CWStore.getItem(PW_THEME_KEY) !== t) CWStore.setItem(PW_THEME_KEY, t); }catch(e){}
    if(themeChanging && BODY.dataset.themeReady){
      BODY.classList.add('theme-anim');
      clearTimeout(applySettings._themeT);
      applySettings._themeT = setTimeout(()=> BODY.classList.remove('theme-anim'), 420);
    }
    BODY.dataset.themeReady = '1';
    BODY.classList.remove(...THEME_CLASSES);
    if(settings.theme && settings.theme!=='light') BODY.classList.add('theme-'+settings.theme);
    { const tc=document.querySelector('meta[name="theme-color"]'); const wcoDesk=window.matchMedia && window.matchMedia('(display-mode: window-controls-overlay) and (min-width: 1025px)').matches;
      // desktop app with the title bar hidden: the corner behind the window buttons sits above the dark rail
      if(tc) tc.content = wcoDesk ? (BODY.classList.contains('theme-dark') ? '#0A101C' : '#16191B') : (getComputedStyle(BODY).getPropertyValue('--surface').trim()||'#FFFFFF'); }
    BODY.classList.toggle('hide-icons', !settings.showIcons);
    const TB_SUN_ICON = '<svg class="tb-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>', TB_MOON_ICON = '<svg class="tb-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
    const fs=$('#setFontSize'), si=$('#setShowIcons'), bs=$('#setBatchStyle'), dv=$('#setDefaultView'), tb=$('#themeToggleBtn');
    if(fs) fs.value = settings.fontSize;
    if(si) si.checked = settings.showIcons;
    if(bs) bs.value = settings.batchBadgeStyle;
    if(dv) dv.value = settings.defaultView || 'auto';
    if(tb) tb.innerHTML = settings.theme==='dark' ? TB_SUN_ICON : TB_MOON_ICON;
    if(tb) tb.title = settings.theme==='dark' ? 'Switch to light mode' : 'Switch to dark mode';
    const mtl = $('#moreThemeToggleLabel');
    if(mtl) mtl.textContent = settings.theme==='dark' ? 'Switch to light mode' : 'Switch to dark mode';
    updateViewDropdown();
    const thSel = $('#setTheme');
    if(thSel) thSel.value = settings.theme === 'dark' ? 'dark' : 'light';
    const wu = $('#setWeatherUnit'), sw = $('#setShowWeather'), wls = $('#weatherLocStatus');
    if(wu) wu.value = settings.weatherUnit === 'fahrenheit' ? 'fahrenheit' : 'celsius';
    if(sw) sw.checked = settings.showWeather !== false;
    if(wls) wls.textContent = settings.weatherLocation ? `📍 ${settings.weatherLocation.name}` : 'No farm location set yet — search for the nearest town below.';
    if(typeof renderWeatherDiag === 'function') renderWeatherDiag();
    syncSegmented();
    renderSettingsHeader();
    setTimeout(()=> refreshWeather(false), 0);
  }

  // ==================== SYNC: MAIN FILE ====================
  // The farm's file is held by js/taskstore.js (one copy for every screen); js/localfarm.js keeps a device-only farm here.
  // lastSyncedSnapshot = the cloud copy this device last agreed with (the store's base), for restore points.
  let lastSyncedSnapshot = null;
  const TS = window.TaskStore;
  const stableStr = FarmSync.stable, cloneData = FarmSync.clone;
  function snapshotLocal(){ return cloneData({tasks, history, batches, events, settings, frequentTemplates, maintenance, shedPrep}); }
  const normalizeSnapshot = d=> TaskStore.normalize(d);
  const mergeCollection = (b, l, s, keyFn)=> TaskStore.mergeList(b, l, s, keyFn);
  let boundStore = null, storeOffs = [], pullingHere = false;
  function store(){
    const st = ghFarmName ? TS.get(ghFarmName) : null;
    if(st !== boundStore){
      storeOffs.forEach(off=>{ try{ off(); }catch(e){} }); storeOffs = []; boundStore = st;
      if(st){
        // another screen (or a merge while sending) changed the data: show it
        storeOffs.push(st.on('change', info=>{ if(info.from === 'tasks' || (info.from === 'pull' && pullingHere)) return; applyMergedState(normalizeSnapshot(cloneData(st.data))); saveLocalCache(); }));
        storeOffs.push(st.on('status', x=>{ pushPending = x.pending; pushInFlight = x.inFlight; syncState = x.state === 'idle' ? 'idle' : x.state === 'error' ? 'error' : 'syncing'; if(x.lastSyncAt) lastSyncAt = x.lastSyncAt; renderSyncStatus(); }));
        storeOffs.push(st.on('saved', ()=>{ lastSyncedSnapshot = st.base; maybeTakeDailySnapshot(); }));
        // never write duplicate weigh-ins back to the cloud
        const trim = merged=>{ const plan = planWeighIns(merged.tasks || [], merged.batches || [], { trim:true }); if(plan.changes) merged.tasks = applyWeighInPlan(merged.tasks, plan); return merged; };
        st.prepareSave = (st.prepareSave || []).filter(f=> f.cwTrim !== true); trim.cwTrim = true; st.prepareSave.push(trim);
      }
    }
    return st;
  }
  window.addEventListener('pagehide', ()=>{ storeOffs.forEach(off=>{ try{ off(); }catch(e){} }); storeOffs = []; boundStore = null; });
  function applyMergedState(d){
    tasks = d.tasks; history = d.history; batches = d.batches; events = d.events;
    settings = Object.assign({}, DEFAULT_SETTINGS, d.settings || {}); adoptPwTheme();
    frequentTemplates = d.frequentTemplates;
    maintenance = d.maintenance || [];
    shedPrep = d.shedPrep || [];
    try{ reconcileShedPrep(); }catch(e){ console.warn('Shed preparation', e); }
    migrateTaskOrder();
    seedMaintCheckTemplate();
    applySettings();
    // Don't wipe what the user is typing into an inline "+ Add task" box;
    // the data is already updated and the next render will show it.
    const ae = document.activeElement;
    if(ae && ae.closest && ae.closest('.inline-add-form')) return;
    renderAll();
  }

  // ── This phone's own copy of the farm (survives the app being closed with no signal) ──
  // data = what's on screen, base = the cloud copy it was last synced with (for a safe merge),
  // pending = changes not yet sent.
  function saveLocalCache(){ const st = store(); if(st) st.saveCache(); }
  function loadLocalCache(){ const st = store(); if(!st) return null; return st.loaded ? { data: st.data, base: st.base, pending: st.pending } : st.loadCache(); }
  async function persist(){ const st = store(); if(st) st.commit(snapshotLocal(), 'tasks'); showSyncPending(); }
  let syncState = 'idle';
  let lastSyncAt = null;
  function renderSyncStatus(){
    const el = $('#saveIndicator');
    if(!el) return;
    const label = el.querySelector('.sync-label');
    const waiting = (typeof pushPending!=='undefined' && pushPending) || (typeof reportsPushPending!=='undefined' && reportsPushPending);
    let cls, text;
    if(!ghPath){ cls = 'local'; text = 'No farm'; }
    else if(!CWFarms.isShared(ghPath.replace(/\.json$/, ''))){ cls = 'ok'; text = syncState === 'error' ? 'Could not save — device full?' : 'Saved on this device'; if(syncState === 'error') cls = 'error'; }
    else if(!navigator.onLine){ cls = 'offline'; text = (waiting || syncState==='error') ? 'Offline — changes waiting' : 'Offline'; }
    else if(syncState==='syncing'){ cls = 'syncing'; text = 'Syncing…'; }
    else if(syncState==='error'){ cls = 'error'; text = 'Sync failed — retrying'; }
    else if(lastSyncAt){ cls = 'ok'; text = 'Synced ' + formatTimeAgo(new Date(lastSyncAt)); }
    else { cls = 'syncing'; text = 'Connecting…'; }
    el.className = 'sync-status ' + cls;
    if(label) label.textContent = text;
    el.title = text + (lastSyncAt && ghPath && CWFarms.isShared(ghPath.replace(/\.json$/, '')) ? ` · last sync ${fmt12(new Date(lastSyncAt))}` : '');
  }
  function showSyncPending(){ syncState = 'syncing'; renderSyncStatus(); }
  function showSyncError(){ syncState = 'error'; renderSyncStatus(); }

  // Sending waits a moment for more changes and retries with no signal: the store does it (js/taskstore.js)
  let pushInFlight = false;
  let pushPending = false;
  function schedulePush(){ persist(); }
  function runScheduledPush(){ const st = store(); return st ? st.run() : Promise.resolve(false); }
  function flushPendingPush(){ const st = store(); if(st) st.flush(); }

  async function load(){
    lastSyncedSnapshot = null;
    tasks=[]; history=[]; batches=[]; events=[]; reports=[];
    settings=Object.assign({}, DEFAULT_SETTINGS); frequentTemplates=[]; maintenance=[]; shedPrep=[];
    applySettings();
    try{
      ghFarmName = CWStore.getItem('farm') || null;
      ghPath = ghFarmName ? sanitizeFarmFileName(ghFarmName) : null;
    }catch(e){}
    updateGithubStatusUI();
    renderSyncStatus();
    const cache = ghPath ? loadLocalCache() : null;
    if(cache){
      try{
        applyMergedState(normalizeSnapshot(cache.data));
        // Opening view from the copy on this device too (offline, or before the cloud answers)
        if(!openingViewApplied){ viewMode = openingViewMode(); openingViewApplied = true; syncViewButtons(); }
        lastSyncedSnapshot = cache.base ? normalizeSnapshot(cache.base) : null;
        if(cache.pending) pushPending = true;
        renderAll();
      }catch(e){ console.warn('Saved copy unreadable', e); }
    }
    if(ghPath){
      if(!cache) showLoadingOverlay();
      let ok = false;
      const pullPromise = pullFromGithub(true);
      try{
        ok = await Promise.race([pullPromise, new Promise(resolve=> setTimeout(()=>resolve(false), 6000))]);
      }catch(e){ ok = false; }
      hideLoadingOverlay();
      if(!ok && cache){
        // No signal: keep working on this phone's copy; it merges with the cloud when signal returns
        syncState = 'error'; renderSyncStatus();
        showToast(cache.pending ? 'Offline — showing your saved copy. Your changes will sync when there\'s signal.' : 'Offline — showing the copy saved on this phone.');
        pullPromise.then(lateOk=>{ if(lateOk){ renderAll(); if(pushPending) runScheduledPush(); } }).catch(()=>{});
      }
      if(!ok && !cache){
        showLoadErrorOverlay();
        // A slow connection can still finish after the 6s timeout. If it does,
        // drop the error screen instead of leaving fresh data hidden behind it.
        pullPromise.then(lateOk=>{
          if(lateOk && $('#loadErrorOverlay').classList.contains('show')){
            hideLoadErrorOverlay();
            checkOverdueTasksOnLoad();
            updateOverdueBadge();
            showToast('Loaded.');
          }
        }).catch(()=>{});
        return;
      }
    } else {
      migrateTaskOrder();
      recheckWeighIns({}, 'On open');
      updateBatchColorDefault();
      updateEventColorDefault();
      renderAll();
    }
    checkOverdueTasksOnLoad();
    setTimeout(updateOverdueBadge, 300);
  }
  function showLoadErrorOverlay(){ const el = $('#loadErrorOverlay'); if(el) el.classList.add('show'); }
  function hideLoadErrorOverlay(){ const el = $('#loadErrorOverlay'); if(el) el.classList.remove('show'); }
  function flashSaved(){
    syncState = 'idle';
    lastSyncAt = Date.now();
    renderSyncStatus();
  }

  function sanitizeFarmFileName(name){
    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return (slug || 'farm') + '.json';
  }
  function reportsFarmName(){ return ghFarmName ? (ghFarmName + '-reports') : null; }

  function updateGithubStatusUI(){ setTimeout(renderSettingsHeader, 0); renderFarmName(); renderManagerFields(); }
  // The farm's name at the top of the app and in the browser tab
  function renderFarmName(){
    const n = farmLabel(), el = $('#sbFarmName');
    if(el) el.textContent = n || 'Cluckwise';
    document.title = n ? `${n} · Cluckwise` : 'Cluckwise';
  }
  function showLoadingOverlay(){ const el = $('#loadingOverlay'); if(el) el.classList.add('show'); }
  function hideLoadingOverlay(){ const el = $('#loadingOverlay'); if(el) el.classList.remove('show'); }
  // The manager's name is farm-wide (Settings › Farm & staff); it travels with the farm's data.
  function renderManagerFields(){
    const el = $('#managerNameShow'); if(!el) return;
    const m = managerName();
    el.textContent = m || 'Not set'; el.classList.toggle('none', !m);
  }
  async function pullFromGithub(silent){
    if(!ghPath) return false;
    const st = store();
    try{
      pullingHere = true;
      let r; try{ r = await st.pull(); }finally{ pullingHere = false; }
      if(!r.ok) throw new Error('Sync server: ' + r.reason);
      if(r.created){ await pullReportsFromGithub(silent); reconcileReportTaskLinks(); if(!silent) showToast('Connected — created a new file for this farm.'); return true; }
      lastSyncedSnapshot = st.base;
      maybeTakeDailySnapshot();
      applyImportedData(JSON.stringify(st.data));
      // Another device may have added its own copy of a weigh-in; collapse duplicates.
      const weighFix = recheckWeighIns({}, 'After sync');
      if(weighFix.changes){ renderAll(); persist(); }
      saveLocalCache();
      setTimeout(()=>{ runArchive(); loadArchives(); }, 1500);
      await pullReportsFromGithub(silent);
      reconcileReportTaskLinks();
      migrateMaintV2();
      mcheckReady = true; if(syncMaintCheckTask()){ persist(); renderAll(); }
      if(!pushPending) flashSaved(); else renderSyncStatus();
      loadAccess(true);
      if(!silent) showToast('Synced.');
      return true;
    }catch(e){
      console.error('Pull failed', e);
      if(!silent) showToast('Could not sync — check your connection.', true);
      return false;
    }
  }
  async function pushToGithub(){ const st = store(); if(!st) return false; st.pending = true; return st.run(); }

  // ==================== REPORTS FILE SYNC ====================
  let reportsPushDebounceTimer = null;
  let reportsPushInFlight = false;
  let reportsPushPending = false;

  function scheduleReportsPush(){
    reportsPushPending = true;
    clearTimeout(reportsPushDebounceTimer);
    reportsPushDebounceTimer = setTimeout(runScheduledReportsPush, 1500);
  }
  async function runScheduledReportsPush(retryCount){
    retryCount = retryCount || 0;
    clearTimeout(reportsPushDebounceTimer); reportsPushDebounceTimer = null;
    if(!reportsPushPending && retryCount===0) return;
    if(reportsPushInFlight){ reportsPushDebounceTimer = setTimeout(()=>runScheduledReportsPush(retryCount), 1500); return; }
    reportsPushPending = false;
    reportsPushInFlight = true;
    let ok = false;
    try{ ok = await pushReportsToGithub(); } finally { reportsPushInFlight = false; }
    if(!ok && retryCount < 4){ reportsPushDebounceTimer = setTimeout(()=>runScheduledReportsPush(retryCount+1), 4000 * (retryCount+1)); }
  }
  function flushPendingReportsPush(){
    if(!reportsPushPending) return;
    clearTimeout(reportsPushDebounceTimer); reportsPushDebounceTimer = null;
    reportsPushPending = false;
    pushReportsToGithub();
  }

  async function pullReportsFromGithub(silent){
    const rn = reportsFarmName();
    if(!rn) return;
    try{
      const result = await FarmSync.get(rn);
      if(!result.ok) throw new Error('Reports sync server: ' + result.reason);
      if(result.notFound){
        if(reports.length > 0) await pushReportsToGithub();
        return;
      }
      reportsSha = result.sha;
      const d = result.data || {};
      const rawServer = Array.isArray(d) ? d : (d.reports || []);
      const serverReports = rawServer.filter(r => !deletedReportIds.has(r.id));
      const serverIds = new Set(serverReports.map(r => r.id));
      const localOnly = reports.filter(r => !serverIds.has(r.id));
      reports = serverReports.concat(localOnly);
      checkNewReports();
      checkResolvedReports();
      updateReportsBadge();
      renderReportsView();
      if($('#prepRpModal').classList.contains('open')) prepRpFill();
      if(mlogIsOpen() && mlogMode === 'prep') renderMlog();   // Shed prep's Maintenance column showed "None open" until the next redraw (c175)
    }catch(e){
      console.error('Reports pull failed', e);
      if(!silent) showToast('Could not refresh reports.', true);
    }
  }

  async function pushReportsToGithub(retryCount){
    retryCount = retryCount || 0;
    if(!ghPath) return false;
    const rn = reportsFarmName();
    if(!rn) return false;
    try{
      const fresh = await FarmSync.get(rn);
      if(!fresh.ok) throw new Error('GET reports failed: ' + fresh.reason);
      const fd = fresh.data || {};
      const serverReports = fresh.notFound ? [] : (Array.isArray(fd) ? fd : (fd.reports || []));
      const freshSha = fresh.notFound ? null : fresh.sha;
      const merged = serverReports.filter(r => !deletedReportIds.has(r.id));
      const mergedIdx = new Map(merged.map((r, i) => [r.id, i]));
      reports.forEach(r => {
        if(mergedIdx.has(r.id)) merged[mergedIdx.get(r.id)] = r;
        else { merged.push(r); mergedIdx.set(r.id, merged.length - 1); }
      });
      const putRes = await FarmSync.put(rn, freshSha, { reports: merged });
      if(putRes.conflict){
        if(retryCount < 4){ await new Promise(r=>setTimeout(r, 300*(retryCount+1))); return pushReportsToGithub(retryCount+1); }
        return false;
      }
      if(!putRes.ok) throw new Error('PUT reports failed: ' + putRes.reason);
      if(putRes.sha) reportsSha = putRes.sha;
      reports = merged;
      if(deletedReportIds.size){
        deletedReportIds.clear();
        saveDeletedReportIds();
      }
      flashSaved();
      return true;
    }catch(e){
      console.error('Reports push failed', e);
      if(retryCount < 4){ await new Promise(r=>setTimeout(r, 300*(retryCount+1))); return pushReportsToGithub(retryCount+1); }
      return false;
    }
  }
  // ==================== END REPORTS FILE SYNC ====================

  // ==================== REPORT <-> TASK LINK RECONCILE ====================
  // Runs after every pull. Enforces the invariant: if a linked task is done,
  // its report is Resolved (auto-managed). If a linked task is reopened and
  // the report was auto-resolved, revert to In Progress. Never overwrites
  // manual resolutions.
  function reconcileReportTaskLinks(){
    let reportsChanged = false;
    let tasksChanged = false;

    tasks.forEach(t => {
      if(!t.linkedReportId) return;
      const r = reports.find(x => x.id === t.linkedReportId);
      if(!r){
        t.linkedReportId = null;
        tasksChanged = true;
        return;
      }
      if(t.status === 'done' && r.status !== 'Resolved'){
        r.status = 'Resolved';
        r.autoResolved = true;
        r.resolvedAt = r.resolvedAt || new Date().toISOString();
        r.updatedAt = new Date().toISOString();
        reportsChanged = true;
        addHistory('Report auto-resolved', `${rpLabel(r)} resolved via linked task`);
      } else if(t.status !== 'done' && r.status === 'Resolved' && r.autoResolved){
        r.status = 'In Progress';
        r.resolvedAt = null;
        r.autoResolved = false;
        r.updatedAt = new Date().toISOString();
        reportsChanged = true;
        addHistory('Report reopened', `${rpLabel(r)} reopened via linked task`);
      }
    });

    reports.forEach(r => {
      if(!r.linkedTaskId) return;
    });
    if(reopenReportsWithoutTask()) reportsChanged = true;

    if(reportsChanged){ scheduleReportsPush(); checkResolvedReports(); }
    if(tasksChanged) persist();
    if(reportsChanged || tasksChanged) renderAll();
  }
  // ==================== END RECONCILE ====================

  function applyImportedData(rawText){
    try{
      const parsed = JSON.parse(rawText);
      tasks = parsed.tasks || [];
      history = parsed.history || [];
      batches = parsed.batches || [];
      events = parsed.events || [];
      if(Array.isArray(parsed.reports) && parsed.reports.length){
        const haveIds = new Set(reports.map(r => r.id));
        parsed.reports.forEach(r => {
          if(!haveIds.has(r.id) && !deletedReportIds.has(r.id)){
            reports.push(r);
            haveIds.add(r.id);
          }
        });
      }
      settings = Object.assign({}, DEFAULT_SETTINGS, parsed.settings || {}); adoptPwTheme();
      settings.calendarDensity = normalizeDensity(settings.calendarDensity);
      frequentTemplates = parsed.frequentTemplates || [];
      maintenance = Array.isArray(parsed.maintenance) ? parsed.maintenance : [];
      shedPrep = Array.isArray(parsed.shedPrep) ? parsed.shedPrep : [];
      try{ reconcileShedPrep(); }catch(e){ console.warn('Shed preparation', e); }
      // Opening view applies once per launch; later syncs must not move the user off their current view.
      if(!openingViewApplied){ viewMode = openingViewMode(); openingViewApplied = true; syncViewButtons(); }
      migrateTaskOrder();
      seedMaintCheckTemplate();
      applySettings(); updateBatchColorDefault(); updateEventColorDefault(); renderAll();
    }catch(e){ showToast('Could not read that synced data.', true); }
  }

  function openingViewMode(){
    const v = settings.defaultView;
    if(v === 'auto-board') return cwViewW() <= 1024 ? 'list' : 'kanban';
    if(['month','day','list','kanban'].includes(v)) return v;
    return cwViewW() <= 1024 ? 'list' : 'month';
  }

  // Enough history to trace what happened over the past week or two (was 200 ≈ one busy day)
  const HISTORY_MAX = 1500;
  function addHistory(action, detail){
    history.unshift({ id: uid(), ts: Date.now(), action, detail });
    if(history.length>HISTORY_MAX) history.length = HISTORY_MAX;
  }
  function updateBatchColorDefault(){ const inp = $('#batchColorInput'); if(inp) inp.value = nextPaletteColor(); }
  function updateEventColorDefault(){ const inp = $('#eventColorInput'); if(inp) inp.value = DEFAULT_EVENT_COLOR; }
  function addPrepChecklistToBacklog(contextLabel){
    PREP_CHECKLIST.forEach(n=> addTask(n, guessIcon(n), null));
    addHistory('Frequent Task Checklist added', `${PREP_CHECKLIST.length} tasks added to Backlog for ${contextLabel}`);
  }

  function upsertBatch(number, startStr, endStr, colorStr){
    let b = batches.find(x=>x.number===number);
    let start = startStr || (b ? b.start : dateKey(new Date()));
    let end = endStr || '';
    if(end && end < start) end = '';
    if(!end) end = addDaysStr(start, 69);
    if(b){
      const oldRange = `${b.start} – ${b.end}`;
      b.start = start; b.end = end;
      if(colorStr) b.color = colorStr;
      const newRange = `${b.start} – ${b.end}`;
      if(oldRange!==newRange) addHistory('Batch updated', `Batch #${number} range set to ${formatFull(start)} – ${formatFull(end)}`);
    } else {
      b = {number, start, end, colorIndex: batches.length, color: colorStr || nextPaletteColor()};
      batches.push(b);
      addHistory('Batch started', `Batch #${number}: ${formatFull(start)} – ${formatFull(end)} (70-day cycle)`);
    }
    return b;
  }

  // ==================== WEIGH-IN RECHECK ====================
  // Every shed gets a weigh-in each 7 days from placement up to its own cleanout date — or the day the farm
  // closed it, when that comes first (2026-11-01: a shed closed early kept its weigh-ins up to the cleanout).
  // planWeighIns() is pure: it compares what should exist with what does and returns a plan.
  //  - always: collapses duplicates (same batch + shed + day) and tags legacy "Weight Shed N - (Day D)" tasks
  //  - full (batch saved): also removes open weigh-ins past cleanout / for removed sheds, adds missing weeks,
  //    and moves open weigh-ins when a shed's placement date changed (same ids, so sync can't double them)
  //  - trim (every save and the farm check): only removes open weigh-ins after the shed's last day — never adds,
  //    so a weigh-in the manager deleted doesn't come back
  const WEIGH_NAME_RE = /^\s*Weight Shed (\S+?) - \(Day (\d+)\)\s*$/;
  function weighDayAge(t){ if(t.dayAge) return Number(t.dayAge); const m = /\(Day (\d+)\)/.exec(t.name||''); return m ? Number(m[1]) : null; }
  function shedCleanout(b, sh){ return sh.cleanout || b.end; }
  // the shed's last weigh-in day: the clean-out
  function shedWeighEnd(b, sh){ const c = shedCleanout(b, sh); return sh.closed && (!c || sh.closed < c) ? sh.closed : c; }
  // Days from chicks-in to clean-out for a new shed (Settings › Farm & staff; default 52)
  function cleanoutDays(){ const n = parseInt(settings && settings.cleanoutDays, 10); return n >= 20 && n <= 120 ? n : 52; }
  function weighWeeks(placement, cleanout){ return placement && cleanout && cleanout >= placement ? Math.floor((toDateObj(cleanout) - toDateObj(placement)) / (7*86400000)) : 0; }
  // Which copy survives a duplicate: ticked, then assigned, then oldest, then id — fixed order so every device agrees.
  function weighKeeperCompare(a, b){
    const ra = [a.status==='done'?0:1, (a.assignees||[]).length?0:1, a.createdAt||0], rb = [b.status==='done'?0:1, (b.assignees||[]).length?0:1, b.createdAt||0];
    for(let i=0;i<ra.length;i++){ if(ra[i]!==rb[i]) return ra[i]-rb[i]; }
    return String(a.id).localeCompare(String(b.id));
  }
  function planWeighIns(taskList, batchList, opts){
    opts = opts || {};
    const plan = { add:[], remove:new Set(), move:new Map(), adopt:new Map(), dupes:0 };
    const scope = opts.batchNumber ? batchList.filter(b=> b.number===opts.batchNumber) : batchList;
    taskList.forEach(t=>{
      if(t.source || !t.date) return;
      const m = WEIGH_NAME_RE.exec(t.name||'');
      if(!m) return;
      const b = scope.find(b=> (b.sheds||[]).some(sh=> String(sh.shed)===m[1] && t.date>=sh.placement && t.date<=addDaysStr(shedCleanout(b, sh), 7)));
      if(b) plan.adopt.set(t.id, { batchNumber:b.number, shedNum:String(m[1]), source:'auto-weight', dayAge:Number(m[2]) });
    });
    const eff = t=> plan.adopt.has(t.id) ? Object.assign({}, t, plan.adopt.get(t.id)) : t;
    const oldPlacement = new Map((opts.oldSheds||[]).map(sh=> [String(sh.shed), sh.placement]));
    scope.forEach(b=>{
      const shedMap = new Map((b.sheds||[]).filter(sh=> sh.placement).map(sh=> [String(sh.shed), sh]));   // a shed with no chicks-in yet gets no weigh-ins
      const groups = new Map();
      taskList.map(eff).filter(t=> t.source==='auto-weight' && t.batchNumber===b.number).forEach(t=>{
        const d = weighDayAge(t);
        const k = String(t.shedNum) + '|' + (d || ('x' + t.id));
        if(!groups.has(k)) groups.set(k, []);
        groups.get(k).push(t);
      });
      groups.forEach(list=>{
        list.sort(weighKeeperCompare);
        const keep = list[0];
        list.slice(1).forEach(t=>{ plan.remove.add(t.id); plan.dupes++; });
        const sh = shedMap.get(String(keep.shedNum)), d = weighDayAge(keep);
        if(opts.trim && sh && keep.status!=='done'){
          const due = d ? addDaysStr(sh.placement, d) : keep.date, end = shedWeighEnd(b, sh);
          if(end && (due > end || (keep.date && keep.date > end))) plan.remove.add(keep.id);
          return;
        }
        if(!opts.full) return;
        if(!sh){ if(keep.status!=='done') plan.remove.add(keep.id); return; }
        if(!d) return;
        const due = addDaysStr(sh.placement, d);
        if(due > shedWeighEnd(b, sh)){ if(keep.status!=='done') plan.remove.add(keep.id); return; }
        const was = oldPlacement.get(String(sh.shed));
        if(was && was !== sh.placement && keep.status!=='done' && keep.date!==due) plan.move.set(keep.id, due);
      });
      if(!opts.full) return;
      shedMap.forEach(sh=>{
        const end = shedWeighEnd(b, sh);
        for(let w=1; addDaysStr(sh.placement, w*7) <= end; w++){
          const d = w*7;
          if(groups.has(String(sh.shed) + '|' + d)) continue;
          if(opts.fromDate && addDaysStr(sh.placement, d) < opts.fromDate) continue;
          plan.add.push({ name:`Weight Shed ${sh.shed} - (Day ${d})`, date:addDaysStr(sh.placement, d), meta:{ batchNumber:b.number, shedNum:String(sh.shed), source:'auto-weight', dayAge:d } });
        }
      });
    });
    plan.changes = plan.add.length + plan.remove.size + plan.move.size + plan.adopt.size;
    return plan;
  }
  function applyWeighInPlan(list, plan){
    const out = list.filter(t=> !plan.remove.has(t.id));
    out.forEach(t=>{
      if(plan.adopt.has(t.id)) Object.assign(t, plan.adopt.get(t.id));
      if(plan.move.has(t.id)) t.date = plan.move.get(t.id);
    });
    plan.add.forEach(a=>{ const d = a.meta && a.meta.dayAge; out.push(Object.assign({ id:uid(), name:a.name, icon:'⚖️', date:a.date, status:'open', createdAt:Date.now(), order:nextOrder(), assignees:[] }, d ? { notes:`Ross 308 target at day ${d}: about ${guideRossKg(d).toFixed(2)} kg a bird.` } : {}, a.meta)); });
    return out;
  }
  function weighSummary(p){
    const parts = [];
    if(p.add.length) parts.push(`${p.add.length} added`);
    if(p.dupes) parts.push(`${p.dupes} duplicate${p.dupes===1?'':'s'} removed`);
    const dropped = p.remove.size - p.dupes;
    if(dropped > 0) parts.push(`${dropped} removed`);
    if(p.move.size) parts.push(`${p.move.size} moved`);
    if(p.adopt.size) parts.push(`${p.adopt.size} matched`);
    return parts.join(' · ');
  }
  // Runs the plan on the live task list; a second pass must come back clean.
  function recheckWeighIns(opts, reason){
    const plan = planWeighIns(tasks, batches, opts);
    if(!plan.changes) return plan;
    const before = new Map(tasks.map(t=> [t.id, t]));
    tasks = applyWeighInPlan(tasks, plan);
    const again = planWeighIns(tasks, batches, opts);
    if(again.changes){ tasks = applyWeighInPlan(tasks, again); console.warn('Weigh-in recheck needed a second pass', again); }
    if(plan.remove.size) reopenReportsWithoutTask();
    const gone = [...plan.remove].map(id=> before.get(id)).filter(Boolean).map(t=> `${t.name}${t.date ? ' (' + formatShort(t.date) + ')' : ''}`);
    const made = plan.add.map(a=> `${a.name} (${formatShort(a.date)})`);
    addHistory('Weigh-ins checked', `${reason}: ${weighSummary(plan)}${gone.length ? ' — removed: ' + gone.join(', ') : ''}${made.length && made.length <= 12 ? ' — added: ' + made.join(', ') : ''}`);
    return plan;
  }

  // Re-create the batch's weekly weigh-ins from today on (missing ones only)
  function recreateWeighIns(number){
    const b = batches.find(x=> x.number === number); if(!b) return;
    const undoSnap = captureUndo();
    const plan = recheckWeighIns({ full:true, batchNumber:b.number, fromDate: dateKey(new Date()) }, `Batch #${b.number}: re-create weigh-ins`);
    if(!plan.changes){ showToast('All weigh-ins are already there — nothing to add.'); return; }
    persist(); renderAll();
    offerUndo(`Weigh-ins: ${weighSummary(plan)}`, undoSnap);
  }
  // ----- Batch modal (add + edit) -----
  // 2026-12-03: the sheds come from the farm's shed list (Settings › Farm & staff › Sheds) — tick the ones in
  // this batch. Each shed: chicks-in date, birds placed, clean-out date. Clean-out fills in at chicks-in +
  // cleanoutDays() (52 by default) until the manager types their own. With no farm sheds set, a count of sheds 1..N.
  let batchModalEditing = null;
  let bmPicked = [];   // shed names in this batch, in farm order
  function readShedRows(){
    return [...BODY.querySelectorAll('#shedInputsContainer .bm-shed-row')].map(r=> ({
      shed: r.dataset.shed,
      placement: r.querySelector('.shed-date-input').value,
      cleanout: r.querySelector('.shed-cleanout-input').value,
      birds: r.querySelector('.shed-birds-input').value,
      auto: r.dataset.auto === '1',
    }));
  }
  const shedSort = (a, b)=> String(a).localeCompare(String(b), undefined, { numeric:true });
  // The sheds the form offers: the farm's list plus any shed this batch already has
  function bmShedChoices(seed){ const all = farmSheds().map(String); (seed || []).forEach(sh=>{ if(!all.includes(String(sh.shed))) all.push(String(sh.shed)); }); return all.sort(shedSort); }
  function bmUsePicker(){ return farmSheds().length > 0; }
  function renderShedPick(){
    const box = $('#bmShedPick'), use = bmUsePicker();
    box.hidden = !use; $('#bmStepper').hidden = use;
    if(!use) return;
    const all = bmShedChoices(readShedRows().concat(bmPicked.map(n=> ({ shed:n }))));
    box.innerHTML = `<span class="bm-pick-l">In this batch</span>` + all.map(n=> `<button type="button" class="bm-pick-chip${bmPicked.includes(n) ? ' on' : ''}" data-bm-shed="${escapeHtmlAttr(n)}" aria-pressed="${bmPicked.includes(n)}" title="${bmPicked.includes(n) ? 'Take Shed ' + escapeHtmlAttr(n) + ' out of this batch' : 'Put Shed ' + escapeHtmlAttr(n) + ' in this batch'}">Shed ${escapeHtml(n)}</button>`).join('')
      + `<button type="button" class="bm-pick-all" data-bm-all title="${bmPicked.length === all.length ? 'Take every shed out' : 'Put every shed in this batch'}">${bmPicked.length === all.length ? 'None' : 'All'}</button>`;
  }
  function renderShedInputs(list, seed){
    if(typeof list === 'number'){ const o = []; for(let i = 1; i <= list; i++) o.push(String(i)); list = o; }
    const box = $('#shedInputsContainer');
    const byShed = new Map((seed || readShedRows()).map(sh=> [String(sh.shed), sh]));
    box.innerHTML = '';
    if(list.length){
      const head = document.createElement('div');
      head.className = 'bm-shed-head';
      head.innerHTML = '<span>Shed</span><span>Chicks in</span><span>Birds placed</span><span>Clean-out</span><span>Days</span>';
      box.appendChild(head);
    }
    list.forEach(name=>{
      const cur = byShed.get(String(name)) || {};
      const row = document.createElement('div');
      row.className = 'bm-shed-row';
      row.dataset.shed = name;
      // a shed with no clean-out of its own yet takes the default
      row.dataset.auto = cur.cleanout ? (cur.auto ? '1' : '0') : '1';
      const n = escapeHtmlAttr(name);
      row.innerHTML = `<span class="bm-shed-name">Shed ${escapeHtml(name)}</span>
        <input type="date" class="shed-date-input" aria-label="Shed ${n} chicks-in date" title="The day the chicks go into Shed ${n}" value="${cur.placement || ''}">
        <input type="number" class="shed-birds-input" min="0" max="500000" step="1" inputmode="numeric" placeholder="e.g. 30000" aria-label="Shed ${n} birds placed" title="How many chicks go into Shed ${n}. The guide works out whole-shed feed and water from it." value="${cur.birds || ''}">
        <input type="date" class="shed-cleanout-input" aria-label="Shed ${n} clean-out date" title="The day Shed ${n} is cleaned out. Fills in ${cleanoutDays()} days after chicks-in; change it if yours is different." value="${cur.cleanout || ''}">
        <span class="bm-shed-days"></span>`;
      box.appendChild(row);
    });
    $('#bmFill').hidden = list.length < 2;
    refreshBatchForm();
  }
  // chicks-in changed → the default clean-out follows (unless the manager typed their own)
  function bmAutoCleanout(row){
    if(row.dataset.auto !== '1') return;
    const a = row.querySelector('.shed-date-input').value;
    row.querySelector('.shed-cleanout-input').value = a ? addDaysStr(a, cleanoutDays()) : '';
  }
  // Step-by-step (2026-12-03): 1 Batch · 2 Sheds · 3 Dates & birds · 4 Jobs · 5 Check. Opened from the
  // Batch page (New batch, ✎ on a batch). Next stays off until the step is filled in; a new batch is only
  // saved on step 5. Editing a saved batch can jump to any step and save from any step.
  function batchFormState(){
    const number = $('#batchNumberInput').value.trim();
    const sheds = readShedRows();
    const places = sheds.map(sh=> sh.placement).filter(Boolean).sort();
    const start = places[0] || '';
    const errs = {};
    if(!number) errs[1] = 'Type the batch number.';
    else if(!batchModalEditing && batches.some(b=> String(b.number) === number)) errs[1] = `Batch #${number} already exists. Edit it from the batch list (✎).`;
    if(!sheds.length) errs[2] = 'Pick at least one shed.';
    // 2026-12-03: one shed with a chicks-in date is enough — the batch starts with it; the rest can wait (reminder)
    if(sheds.length && !sheds.some(sh=> sh.placement)) errs[3] = `Add the chicks-in date for at least one shed${sheds[0] ? ' (e.g. Shed ' + sheds[0].shed + ')' : ''}.`;
    for(const sh of sheds){
      if(!sh.placement){ if(sh.cleanout && sh.auto === false && !errs[3]) errs[3] = `Shed ${sh.shed}: add its chicks-in date, or clear its clean-out.`; continue; }
      if(!sh.cleanout){ errs[3] = `Shed ${sh.shed} needs a clean-out date.`; break; }
      if(sh.cleanout < sh.placement){ errs[3] = `Shed ${sh.shed}: clean-out can't be before chicks-in.`; break; }
      if(sh.birds !== '' && !(Number(sh.birds) >= 0)){ errs[3] = `Shed ${sh.shed}: birds placed must be a number.`; break; }
    }
    const end = sheds.map(sh=> sh.cleanout).filter(Boolean).sort().pop() || '';
    const error = errs[1] || errs[2] || errs[3] || '';
    const unplaced = sheds.filter(sh=> !sh.placement).map(sh=> String(sh.shed));
    return { number, start, end, sheds, errs, error, unplaced, breed: $('#batchBreedInput').value.trim().slice(0, 40), color: $('#batchColorInput').value, withChecklist: $('#batchChecklistBox').checked };
  }
  function refreshBatchForm(){
    const st = batchFormState();
    BODY.querySelectorAll('#shedInputsContainer .bm-shed-row').forEach(r=>{
      const a = r.querySelector('.shed-date-input').value, c = r.querySelector('.shed-cleanout-input').value, o = r.querySelector('.bm-shed-days');
      if(o){ o.textContent = a && c && c >= a ? `${Math.round((toDateObj(c) - toDateObj(a)) / 86400000)} days` : ''; o.title = r.dataset.auto === '1' && c ? 'The farm default — change the clean-out date if this shed is different' : ''; o.classList.toggle('auto', r.dataset.auto === '1' && !!c); }
    });
    $('#batchStartInput').value = st.start; $('#batchEndInput').value = st.end;
    const birds = st.sheds.reduce((n, sh)=> n + (Number(sh.birds) || 0), 0);
    const wn = $('#bwUnplaced');
    if(wn){ const u = st.sheds.some(sh=> sh.placement) ? st.unplaced : []; wn.hidden = !u.length;
      wn.innerHTML = u.length ? `<b>${u.length === 1 ? 'Shed ' + escapeHtml(u[0]) + ' has' : 'Sheds ' + u.map(escapeHtml).join(', ') + ' have'} no chicks-in date yet.</b> That's fine — the batch starts with the sheds that have one. You'll get a reminder on the bell and the batch list until ${u.length === 1 ? 'it has' : 'they have'} a date; ${u.length === 1 ? 'it gets' : 'they get'} weigh-ins once ${u.length === 1 ? 'it does' : 'they do'}.` : ''; }
    $('#batchEndHint').textContent = st.start && st.end ? `Batch runs ${formatShort(st.start)} – ${formatShort(st.end)}${birds ? ' · ' + birds.toLocaleString() + ' birds placed' : ''}.` : '';
    $('#bmShedsSub').textContent = `Clean-out fills in ${cleanoutDays()} days after chicks-in; change it if a shed is different. Weigh-ins are added every 7 days until each clean-out.`;
    const pv = $('#batchWeighPreview');
    if(st.errs[3] || !st.sheds.length){ pv.hidden = true; }
    else {
      const existing = batches.find(b=> b.number===st.number);
      const draft = { number: st.number || '?', start: st.start, end: st.end, sheds: st.sheds };
      const plan = planWeighIns(tasks, [draft], { full:true, batchNumber: draft.number, oldSheds: existing ? existing.sheds : null, fromDate: dateKey(new Date()) });
      const total = st.sheds.reduce((n, sh)=> n + weighWeeks(sh.placement, sh.cleanout), 0);
      pv.hidden = false;
      pv.innerHTML = `<strong>Weigh-ins:</strong> ${total} across ${st.sheds.length} shed${st.sheds.length===1?'':'s'}, every 7 days until each shed's clean-out.`
        + (existing ? `<span class="bm-preview-change">${plan.changes ? 'Saving will: ' + escapeHtml(weighSummary(plan)) : 'Checked — nothing to add, remove or clean up.'}</span>` : `<span class="bm-preview-change">${plan.add.length} from today on will be added.</span>`);
    }
    bwFoot(st);
  }
  let bwStep = 1;
  // can the manager open step n? (editing: any step; new: every step before it filled in)
  function bwCanGo(n, st){ if(batchModalEditing) return true; for(let i = 1; i < n; i++) if(st.errs[i]) return false; return true; }
  function bwFoot(st){
    st = st || batchFormState();
    const err = $('#batchFormError'), e = st.errs[bwStep] || '';
    err.textContent = e; err.hidden = !e;
    BODY.querySelectorAll('#bwSteps [data-bw-go]').forEach(b=>{ const n = +b.dataset.bwGo, li = b.parentNode;
      li.classList.toggle('on', n === bwStep); li.classList.toggle('done', n < bwStep && !st.errs[n]);
      b.disabled = !bwCanGo(n, st); if(n === bwStep) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    $('#bwBack').hidden = bwStep === 1;
    $('#bwNext').hidden = bwStep === 5;
    $('#bwNext').disabled = !!st.errs[bwStep];
    const save = $('#addBatchBtn');
    save.hidden = !batchModalEditing && bwStep !== 5;
    save.disabled = !!st.error;
    save.textContent = batchModalEditing ? 'Save changes' : 'Create batch';
    save.title = st.error ? st.error : batchModalEditing ? 'Save the changes to this batch' : 'Create the batch, its weigh-ins and the ticked jobs';
  }
  function bwShow(n){
    bwStep = Math.max(1, Math.min(5, n));
    BODY.querySelectorAll('#batchModal .bw-pane').forEach(p=> p.hidden = +p.dataset.bw !== bwStep);
    if(bwStep === 4) renderBwJobs();
    if(bwStep === 5) renderBwReview();
    refreshBatchForm();
    const body = BODY.querySelector('#batchModal .bw-body'); if(body) body.scrollTop = 0;
    const first = BODY.querySelector(`#batchModal .bw-pane[data-bw="${bwStep}"] input:not([type=hidden]):not([hidden]):not([readonly]):not(:disabled)`);
    if(first && bwStep === 1) setTimeout(()=>{ try{ first.focus({ preventScroll:true }); }catch(e){} }, 60);
  }
  function renderBwReview(){
    const st = batchFormState(), birds = st.sheds.reduce((n, sh)=> n + (Number(sh.birds) || 0), 0);
    const jobs = (bjRows || []).filter(j=> j.on && !j.have), quick = ((bjRows && bjRows.quick) || []).filter(x=> x.on && !x.have);
    const weighs = st.sheds.reduce((n, sh)=> n + weighWeeks(sh.placement, sh.cleanout), 0);
    const chg = n=> `<button type="button" class="bw-chg" data-bw-go="${n}" title="Go back and change this">Change</button>`;
    $('#bwReview').innerHTML = `
      <div class="bw-rv"><div class="bw-rv-h"><b>Batch</b>${chg(1)}</div><p>#${escapeHtml(st.number)} · ${escapeHtml(st.breed || '—')}${st.start ? ` · ${formatShort(st.start)} – ${formatShort(st.end)}` : ''}</p></div>
      <div class="bw-rv"><div class="bw-rv-h"><b>Sheds</b>${chg(3)}</div>
        <div class="bw-tbl-wrap"><table class="bw-tbl"><thead><tr><th>Shed</th><th>Chicks in</th><th>Birds placed</th><th>Clean-out</th></tr></thead><tbody>
        ${st.sheds.map(sh=> `<tr><td>Shed ${escapeHtml(sh.shed)}</td><td>${sh.placement ? formatShort(sh.placement) : '—'}</td><td>${Number(sh.birds) > 0 ? Number(sh.birds).toLocaleString() : '—'}</td><td>${sh.cleanout ? formatShort(sh.cleanout) : '—'}${sh.placement && sh.cleanout ? ` <small>(${Math.round((toDateObj(sh.cleanout) - toDateObj(sh.placement)) / 86400000)} days)</small>` : ''}</td></tr>`).join('')}
        </tbody>${st.sheds.length > 1 && birds ? `<tfoot><tr><td>All</td><td></td><td>${birds.toLocaleString()}</td><td></td></tr></tfoot>` : ''}</table></div></div>
      <div class="bw-rv"><div class="bw-rv-h"><b>Jobs</b>${chg(4)}</div>
        <ul class="bw-list"><li>⚖️ Weigh-ins: ${weighs} in all, every 7 days per shed</li>
        ${jobs.map(j=> `<li>${j.icon} ${escapeHtml(j.name)} · ${BJ_RULES[j.rule].toLowerCase()} from day ${j.age}${j.who ? ' · ' + escapeHtml(j.who) : ''}</li>`).join('')}
        ${quick.length ? `<li>⭐ ${quick.length} one-off job${quick.length === 1 ? '' : 's'} into Frequent tasks</li>` : ''}
        ${!jobs.length && !quick.length ? '<li class="bw-muted">No other jobs ticked.</li>' : ''}</ul></div>
      ${st.unplaced.length && !st.error ? `<p class="bw-warn">⚠️ ${st.unplaced.length === 1 ? 'Shed ' + escapeHtml(st.unplaced[0]) + ' has' : 'Sheds ' + st.unplaced.map(escapeHtml).join(', ') + ' have'} no chicks-in date yet. A reminder stays on the bell until you add ${st.unplaced.length === 1 ? 'it' : 'them'} (✎ on the batch, step 3).</p>` : ''}
      ${st.error ? `<p class="bm-error">${escapeHtml(st.error)}</p>` : `<p class="bw-ok">${batchModalEditing ? 'Tap Save changes to keep this.' : 'Tap Create batch to save it. Nothing is in the planner until then.'}</p>`}`;
  }
  function openBatchModal(b){
    closeOverlays();
    batchModalEditing = b ? b.number : null;
    $('#batchModalTitle').textContent = b ? `Batch #${b.number}` : 'New batch';
    { const today = dateKey(new Date()); const running = !b || !b.end || b.end >= today;
      $('#batchModalDot').style.background = running ? '#F0A21A' : '#9AA3A8';
      $('#batchModalSub').textContent = !b ? 'Five short steps. Nothing is saved until the last one.' : (running ? `Running · day ${batchAgeOn(b, today)} · change any step, then Save changes` : `Finished ${formatFull(b.end)}`); }
    $('#batchWeighReset').hidden = !b;
    $('#batchExistingNote').style.display = 'none';
    const num = $('#batchNumberInput');
    num.value = b ? b.number : '';
    num.readOnly = !!b;
    $('#batchBreedInput').value = b ? (b.breed || 'Ross 308') : 'Ross 308';
    $('#batchChecklistBox').checked = false;
    if(b) $('#batchColorInput').value = colorForBatchNumber(b.number); else updateBatchColorDefault();
    const legacy = !!b && (b.sheds||[]).some(sh=> sh.placement && !sh.cleanout);
    const sheds = b ? (b.sheds||[]).map(sh=> ({ ...sh, cleanout: sh.cleanout || (sh.placement ? b.end : '') })) : [];
    // a new batch starts with every farm shed ticked
    bmPicked = b ? sheds.map(sh=> String(sh.shed)) : farmSheds().map(String);
    $('#shedCountInput').value = sheds.length || '';
    $('#batchLegacyNote').hidden = !legacy;
    $('#shedInputsContainer').innerHTML = '';
    bjRows = null;
    renderShedPick();
    renderShedInputs(bmUsePicker() ? bmShedChoices(sheds).filter(n=> bmPicked.includes(n)) : sheds.map(sh=> String(sh.shed)), sheds);
    openDrawer('#batchModal');
    bwShow(1);
  }
  // ── Subtasks (2026-10-24): task.subs = [{id, t, done, doneBy, doneAt}] ──
  // Ticking the last step ticks the task; unticking a step re-opens it.
  // Like Trello (2026-10-25): a mouse picks a card up as soon as it moves a few pixels; on a touch screen a short hold first.
  const HOLD_DRAG = { delay:180, delayOnTouchOnly:true, touchStartThreshold:5, chosenClass:'drag-chosen', fallbackTolerance:4, easing:'cubic-bezier(.2,.8,.2,1)' };
  let editingSubs = [];
  const subsOpen = new Set();   // cards whose steps are showing
  // ticked steps are shown at the bottom (2026-10-28); the saved order stays, so unticking puts a step back
  function subsShown(a){ a = Array.isArray(a) ? a : []; return a.filter(x=> !x.done).concat(a.filter(x=> x.done)); }
  function subProgress(t){ const a = Array.isArray(t && t.subs) ? t.subs : []; return { done: a.filter(x=> x.done).length, total: a.length }; }
  function freshSubs(list){ return (list || []).map(x=> ({ id: uid(), t: x.t })); }
  function toggleSub(taskId, subId){
    const t = tasks.find(x=> x.id === taskId); const st = t && (t.subs || []).find(x=> x.id === subId); if(!st) return;
    st.done = !st.done;
    if(st.done){ st.doneBy = managerName() || 'Manager'; st.doneAt = new Date().toISOString(); } else { delete st.doneBy; delete st.doneAt; }
    addHistory(st.done ? 'Step done' : 'Step reopened', `${taskLabel(t)} · ${st.t}`);
    if(st.prepUid && typeof reconcileShedPrep === 'function') reconcileShedPrep();
    const p = subProgress(t);
    if((st.done && p.done === p.total && t.status !== 'done') || (!st.done && t.status === 'done')) toggleDone(t.id);   // last step ticks the task; a reopened step reopens it (toggleDone saves)
    else { persist(); renderAll(); }
    if($('#taskDetailModal').classList.contains('open') && detailTaskId === t.id){ renderDetailSubs(t); if(typeof openTaskDetailModal === 'function') openTaskDetailModal(t.id); }
  }
  // Tasks with steps (2026-10-28, mockup M9P9KFQpGDfR7ZmZZ62GZm): no tick box of their own — the last step ticks the
  // task (toggleSub). Card tick boxes are hidden; the day view's ✓ becomes a progress ring that opens the steps.
  function cwRingSvg(d, n, all){
    if(all) return '<svg class="sr-svg" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="#0F8A75"/><path d="M13 20.5l4.5 4.5L27 15" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const r = 16, c = 2 * Math.PI * r, off = c * (1 - (n ? d / n : 0));
    return `<svg class="sr-svg" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="${r}" fill="none" class="sr-tr" stroke-width="4"/><circle cx="20" cy="20" r="${r}" fill="none" stroke="#0F8A75" stroke-width="4" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 20 20)"/><text x="20" y="24" text-anchor="middle" class="sr-tx">${d}/${n}</text></svg>`;
  }
  function applySubRings(){
    BODY.querySelectorAll('.task-complete-btn').forEach(b=>{ const c = b.closest('[data-id]'), t = c && tasks.find(x=> x.id === c.dataset.id); b.classList.toggle('sr-hide', !!(t && (t.subs || []).length)); });
    BODY.querySelectorAll('.dm-tick[data-dm-tick]').forEach(b=>{
      const t = tasks.find(x=> x.id === b.dataset.dmTick); if(!t || !(t.subs || []).length) return;
      const p = subProgress(t), all = t.status === 'done', key = p.done + '/' + p.total + (all ? 'd' : '');
      if(b.dataset.sr === key) return; b.dataset.sr = key;
      b.classList.add('sub-ring'); b.innerHTML = cwRingSvg(p.done, p.total, all);
      b.title = all ? 'All steps done' : `${p.done} of ${p.total} steps — open the steps`; b.setAttribute('aria-label', b.title);
    });
  }
  { let raf = 0; new MutationObserver(()=>{ if(raf) return; raf = requestAnimationFrame(()=>{ raf = 0; applySubRings(); }); }).observe(document.documentElement, { childList:true, subtree:true }); }
  document.addEventListener('click', (e)=>{
    const b = e.target.closest && e.target.closest('.dm-tick.sub-ring'); if(!b) return;
    e.stopPropagation(); e.preventDefault(); openTaskDetailModal(b.dataset.dmTick);
  }, true);
  function subsBlockHtml(task, cls){
    const p = subProgress(task); if(!p.total) return '';
    const open = subsOpen.has(task.id), pct = Math.round(p.done / p.total * 100);
    return `<div class="tsubs${open ? ' open' : ''}${cls ? ' ' + cls : ''}" data-subs-for="${escapeHtmlAttr(task.id)}">
      <button type="button" class="tsubs-bar" data-subs-toggle="${escapeHtmlAttr(task.id)}" aria-expanded="${open}" title="${open ? 'Hide the steps' : 'Show the steps'}"><span class="tsubs-ring${p.done === p.total ? ' all' : ''}" style="--p:${pct}" aria-hidden="true"></span><span class="tsubs-n">${p.done}/${p.total} steps</span><span class="tsubs-car" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></span></button>
      ${open ? `<div class="tsubs-list">${subsShown(task.subs).map((x, i, a)=> `${x.sec && x.sec !== (a[i - 1] || {}).sec ? `<div class="tsubs-h">${escapeHtml(x.sec)}</div>` : ''}<button type="button" class="tsub${x.done ? ' done' : ''}" data-sub-tick="${escapeHtmlAttr(task.id + '|' + x.id)}" aria-pressed="${!!x.done}" aria-label="${escapeHtmlAttr((x.done ? 'Untick ' : 'Tick ') + x.t)}"><span class="tsub-n">${i + 1}</span><span class="tsub-t"><span class="tsub-nm">${escapeHtml(x.t)}</span>${x.note ? `<small class="tsub-note">📝 ${escapeHtml(x.note)}</small>` : ''}${x.done && x.doneBy ? `<small class="tsub-by">${escapeHtml(x.doneBy)}${x.doneAt ? ' · ' + escapeHtml(fmt12(new Date(x.doneAt))) : ''}</small>` : ''}</span><span class="tsub-cb" aria-hidden="true">${x.done ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>' : ''}</span></button>`).join('')}</div>` : ''}
    </div>`;
  }
  // steps editor in the Add/Edit window
  function renderSubEditor(){
    const box = $('#editTaskSubs'); if(!box) return;
    box.innerHTML = editingSubs.map((x, i)=> `<div class="sub-row${x.done ? ' done' : ''}" data-i="${i}"><input type="text" class="st-in" data-sub-i="${i}" value="${escapeHtmlAttr(x.t)}" maxlength="80" aria-label="Step ${i + 1}"><button type="button" class="st-up" data-sub-up="${i}" title="Move up" aria-label="Move step up"${i ? '' : ' disabled'}>↑</button><button type="button" class="st-x" data-sub-x="${i}" title="Remove this step" aria-label="Remove step">✕</button></div>`).join('');
  }
  function addTask(name, icon, dateVal, meta){
    const t = { id: uid(), name, icon: icon || guessIcon(name), date: dateVal || null, status: 'open', createdAt: Date.now(), order: nextOrder(), assignees: [] };
    if(meta) Object.assign(t, meta);
    if(!t.cat){ const f = frequentTemplates.find(x=> x.cat && (x.name || '').trim().toLowerCase() === String(name || '').trim().toLowerCase()); if(f) t.cat = f.cat; }
    tasks.push(t);
    addHistory('Added', `"${name}" added to ${dateVal ? formatFull(dateVal) : 'backlog'}`);
    return t;
  }

  let activeInlineAddKey = null;
  function buildInlineAddRow(key, dateVal){
    const wrap = document.createElement('div');
    wrap.className = 'inline-add-wrap';
    function renderClosed(){
      wrap.innerHTML = `<button class="inline-add-trigger" type="button">+ Add task</button>`;
      wrap.querySelector('.inline-add-trigger').addEventListener('click', ()=>{
        if(dateVal && useAddTasksSheet()){ openAddTasks(dateVal); return; }
        activeInlineAddKey = key; renderOpen();
      });
    }
    function renderOpen(){
      wrap.innerHTML = `
        <div class="inline-add-form">
          <input type="text" class="inline-add-input" placeholder="Task name" maxlength="50">
          <button class="inline-add-expand" type="button" title="More options (assignees, repeat, notes…)">⤢</button>
          <button class="inline-add-cancel" type="button" title="Cancel">✕</button>
        </div>`;
      const input = wrap.querySelector('.inline-add-input');
      input.focus();
      function commit(){
        const name = input.value.trim();
        if(!name) return;
        addTask(name, guessIcon(name), dateVal);
        activeInlineAddKey = key;
        persist(); renderAll();
      }
      input.addEventListener('keydown', (e)=>{
        if(e.key==='Enter'){ e.preventDefault(); commit(); }
        if(e.key==='Escape'){ e.preventDefault(); activeInlineAddKey = null; renderClosed(); }
      });
      wrap.querySelector('.inline-add-expand').addEventListener('click', ()=>{
        const typed = input.value.trim();
        activeInlineAddKey = null;
        openCreateTaskModal(dateVal);
        if(typed){
          setTimeout(()=>{
            $('#editTaskNameInput').value = typed;
            updateCharCount($('#editTaskNameInput'), $('#editTaskNameCharCount'));
          }, 50);
        }
      });
      wrap.querySelector('.inline-add-cancel').addEventListener('click', ()=>{ activeInlineAddKey = null; renderClosed(); });
    }
    if(activeInlineAddKey === key) renderOpen(); else renderClosed();
    return wrap;
  }

  // Who completed a task: workers' ticks carry their name from the Viewer; ticks here are the manager's
  function stampDone(t){
    if(t.status === 'done'){ t.doneBy = 'Manager'; t.doneAt = new Date().toISOString(); }
    else { delete t.doneBy; delete t.doneAt; }
  }
  function doneByText(t, short){
    if(!t || t.status !== 'done' || !t.doneBy) return '';
    const d = t.doneAt ? new Date(t.doneAt) : null;
    const when = d && !isNaN(d) ? (dateKey(d) === dateKey(new Date()) ? fmt12(d) : d.toLocaleDateString(undefined, { day:'numeric', month:'short' }) + (short ? '' : ', ' + fmt12(d))) : '';
    return `${t.doneBy}${when ? ' · ' + when : ''}`;
  }
  function toggleDone(id){
    const t = tasks.find(t=>t.id===id);
    if(!t) return;
    const undoTick = captureUndo();
    // The maintenance check is done only once every repair job in progress is fixed
    if(t.status !== 'done' && isMaintCheckTask(t)){
      const n = repairsInProgress().length;
      if(n){ showToast(`${n} repair job${n === 1 ? ' is' : 's are'} still in progress — fix ${n === 1 ? 'it' : 'them'} first (Maintenance board or the Crew app).`, true); return; }
    }
    t.status = t.status==='done' ? 'open' : 'done';
    stampDone(t);
    offerUndo(`${t.status === 'done' ? 'Ticked' : 'Reopened'} ${taskLabel(t)}`, undoTick, { quiet:true });
    tickFxId = id; tickFxAt = Date.now(); tickFxDone = t.status === 'done';
    prepFromTask(t);
    addHistory(t.status==='done' ? 'Completed' : 'Reopened', taskLabel(t));
    if(t.linkedReportId){
      const r = reports.find(x => x.id === t.linkedReportId);
      if(r){
        if(t.status === 'done' && r.status !== 'Resolved'){
          r.status = 'Resolved';
          r.autoResolved = true;
          r.resolvedAt = new Date().toISOString();
          r.updatedAt = new Date().toISOString();
          markResolvedSeen(r);
          addHistory('Report auto-resolved', `${rpLabel(r)} resolved via linked task`);
          scheduleReportsPush();
        } else if(t.status !== 'done' && r.status === 'Resolved' && r.autoResolved){
          r.status = 'In Progress';
          r.resolvedAt = null;
          r.autoResolved = false;
          r.updatedAt = new Date().toISOString();
          addHistory('Report reopened', `${rpLabel(r)} reopened via linked task`);
          scheduleReportsPush();
        }
      }
    }
    persist(); renderAll();
  }
  function deleteTask(id){
    const t = tasks.find(x=>x.id===id);
    if(!t) return;
    const undoSnap = captureUndo();
    tasks = tasks.filter(x=>x.id!==id);
    addHistory('Removed', `${taskLabel(t)} deleted`);
    if(reopenReportsWithoutTask()) showToast('Its report is Open again.');
    persist(); renderAll();
    offerUndo(`Deleted ${taskLabel(t)}`, undoSnap);
  }
  function deleteAllForDate(key){
    const count = tasks.filter(t=>t.date===key).length;
    if(count===0) return;
    const undoSnap = captureUndo();
    tasks = tasks.filter(t=>t.date!==key);
    reopenReportsWithoutTask();
    addHistory('Removed', `${count} task${count>1?'s':''} deleted from ${formatFull(key)}`);
    persist(); renderAll();
    offerUndo(`Deleted ${count} task${count>1?'s':''} from ${formatShort(key)}`, undoSnap);
  }
  // Re-number the target day's tasks so the dropped task sits exactly where it
  // was released. Uses the nearest visible task cards around the drop point, so
  // it also works in month cells that only show a few cards ("+N more").
  function placeTaskAtDrop(taskId, dropEvt){
    if(!dropEvt || !dropEvt.item || !dropEvt.to) return;
    const t = tasks.find(x=>x.id===taskId);
    if(!t) return;
    const dateVal = t.date || null;
    const item = dropEvt.item;
    const isTaskEl = el => el && el !== item && el.dataset && el.dataset.id && el.dataset.template !== 'true';
    let next = item.nextElementSibling;
    while(next && !isTaskEl(next)) next = next.nextElementSibling;
    let prev = item.previousElementSibling;
    while(prev && !isTaskEl(prev)) prev = prev.previousElementSibling;
    const ordered = tasks
      .filter(x=> (x.date || null) === dateVal && x.id !== taskId)
      .sort(taskSortCompare)
      .map(x=> x.id);
    let idx = ordered.length;
    if(next){ const i = ordered.indexOf(next.dataset.id); if(i >= 0) idx = i; }
    else if(prev){ const i = ordered.indexOf(prev.dataset.id); if(i >= 0) idx = i + 1; }
    ordered.splice(idx, 0, taskId);
    ordered.forEach((id, i)=>{ const x = tasks.find(y=>y.id===id); if(x) x.order = i; });
  }

  function moveTask(id, newDateKey, opts){
    opts = opts || {};
    const t = tasks.find(t=>t.id===id);
    if(!t) return;
    const newDate = newDateKey==='backlog' ? null : newDateKey;
    if(t.date===newDate && !opts.dropEvt) return;
    const undoSnap = captureUndo();
    const dateChanged = t.date!==newDate;
    if(t.date!==newDate){
      const from = formatShort(t.date), to = formatShort(newDate);
      addHistory('Scheduled', `${taskLabel(t)} moved from ${from} to ${to}`);
      t.date = newDate;
    }
    if(opts.dropEvt) placeTaskAtDrop(t.id, opts.dropEvt);
    persist();
    if(dateChanged) offerUndo(`Moved ${taskLabel(t)} to ${formatShort(newDate)}`, undoSnap);
    if(opts.deferRender) requestAnimationFrame(renderAll);
    else renderAll();
  }
  function instantiateFrequentTask(name, icon, toDateKey, opts){
    opts = opts || {};
    const dateVal = toDateKey==='backlog' ? null : toDateKey;
    const norm = (name || '').trim().toLowerCase();
    const isDuplicate = tasks.some(t=> (t.date || null) === dateVal && (t.name || '').trim().toLowerCase() === norm);
    if(isDuplicate){
      // Drop the dragged clone and leave the data untouched.
      if(opts.deferRender) requestAnimationFrame(renderAll);
      else renderAll();
      showToast(`"${name}" is already on ${dateVal ? formatFull(dateVal) : 'the Backlog'}.`);
      return false;
    }
    const undoSnap = captureUndo();
    const newTask = addTask(name, icon, dateVal);
    if(opts.dropEvt) placeTaskAtDrop(newTask.id, opts.dropEvt);
    persist();
    offerUndo(`Added "${name}" to ${dateVal ? formatShort(dateVal) : 'Backlog'}`, undoSnap);
    if(opts.deferRender) requestAnimationFrame(renderAll);
    else renderAll();
  }

  const REPEAT_LABELS = { daily:'Every day', weekdays:'Every weekday', every2days:'Every 2 days', weekly:'Every week', biweekly:'Every 2 weeks', monthly:'Every month' };
  // The days after `after` up to `until`, stepping from `base` by the rule
  function repeatDates(rule, base, after, until){
    const out = []; let cur = base;
    for(let i = 0; i < 400; i++){
      if(rule==='monthly'){ cur = addMonthsStr(base, i+1); }
      else if(rule==='daily' || rule==='weekdays'){ cur = addDaysStr(cur, 1); if(rule==='weekdays'){ while(isWeekendKey(cur)) cur = addDaysStr(cur,1); } }
      else if(rule==='every2days'){ cur = addDaysStr(cur, 2); }
      else if(rule==='weekly'){ cur = addDaysStr(cur, 7); }
      else if(rule==='biweekly'){ cur = addDaysStr(cur, 14); }
      else break;
      if(cur > until) break;
      if(cur > after) out.push(cur);
    }
    return out;
  }
  // rep (optional): { batch, age } for a series that ends with the batch — see reconcileBatchRepeats
  function generateRecurrence(baseTask, rule, untilDate, rep){
    if(rule==='none' || !baseTask.date) return 0;
    const seriesId = baseTask.seriesId || uid();
    baseTask.seriesId = seriesId;
    const r = rep ? Object.assign({}, rep, { rule, to: untilDate }) : null;
    if(r) baseTask.rep = r; else delete baseTask.rep;
    let count = 0;
    for(const cur of repeatDates(rule, baseTask.date, baseTask.date, untilDate).slice(0, 366)){
      addTask(baseTask.name, baseTask.icon, cur, Object.assign({ seriesId, assignees: (baseTask.assignees || []).slice() }, r ? { id: seriesId + '_' + cur, rep: Object.assign({}, r) } : {}, baseTask.cat ? { cat: baseTask.cat } : {}, (baseTask.subs || []).length ? { subs: freshSubs(baseTask.subs) } : {}));
      count++;
    }
    if(count>0) addHistory('Recurring task created', `"${baseTask.name}" repeats ${(REPEAT_LABELS[rule]||rule).toLowerCase()} — ${count} occurrence(s) added through ${formatFull(untilDate)}`);
    return count;
  }
  function editTask(id, name, dateVal, repeatRule, untilDate, assignees, notes, priority, applyToSeries, cat, rep){
    const t = tasks.find(x=>x.id===id);
    if(!t) return;
    const oldLabel = taskLabel(t);
    const thisDate = t.date;
    t.name = name;
    t.date = dateVal;
    t.assignees = assignees ? assignees.slice() : [];
    t.notes = notes || '';
    t.priority = priority || null;
    if(cat) t.cat = cat; else delete t.cat;
    let seriesCount = 0;
    if(applyToSeries && t.seriesId){
      tasks.forEach(sib=>{
        if(sib.id!==t.id && sib.seriesId===t.seriesId && sib.date && thisDate && sib.date>=thisDate){
          sib.name = name;
          sib.notes = notes || '';
          sib.priority = priority || null;
          if(cat) sib.cat = cat; else delete sib.cat;
          sib.assignees = assignees ? assignees.slice() : [];
          seriesCount++;
        }
      });
    }
    addHistory('Edited', `${oldLabel} updated to "${name}"${dateVal ? ' on '+formatFull(dateVal) : ' (Backlog)'}${t.assignees.length ? ' — assigned to '+t.assignees.join(', ') : ''}${seriesCount>0 ? ` (and ${seriesCount} future occurrence(s) in the series)` : ''}`);
    let count = 0;
    if(repeatRule && repeatRule!=='none' && dateVal && untilDate && untilDate>dateVal){
      count = generateRecurrence(t, repeatRule, untilDate, rep);
    }
    persist(); renderAll();
    return count;
  }

  function addEvent(name, dateVal, withChecklist, color, batchNumber){
    const ev = {id:uid(), name, date:dateVal, checklist: !!withChecklist, color: color || DEFAULT_EVENT_COLOR, batchNumber: batchNumber || null};
    events.push(ev);
    const cs = addDaysStr(dateVal,-7), ce = addDaysStr(dateVal,-1);
    addHistory('Event added', `"${name}" scheduled for ${formatFull(dateVal)}${batchNumber ? ` (Batch #${batchNumber})` : ''} — critical prep week ${formatFull(cs)} – ${formatFull(ce)}`);
    if(withChecklist){ addPrepChecklistToBacklog(`"${name}" audit`); }
    persist(); renderAll();
    return ev;
  }
  function deleteEvent(id){
    const ev = events.find(e=>e.id===id);
    if(!ev) return;
    const undoSnap = captureUndo();
    events = events.filter(e=>e.id!==id);
    addHistory('Event removed', `"${ev.name}" (was ${formatFull(ev.date)}) removed`);
    persist(); renderAll();
    offerUndo(`Removed event "${ev.name}"`, undoSnap);
  }
  function updateEvent(id, name, dateVal, color, batchNumber){
    const ev = events.find(e=>e.id===id);
    if(!ev) return;
    const oldLabel = `"${ev.name}" (${formatFull(ev.date)})`;
    ev.name = name || ev.name;
    ev.date = dateVal || ev.date;
    ev.color = color || ev.color;
    ev.batchNumber = batchNumber || null;
    addHistory('Event updated', `${oldLabel} updated to "${ev.name}" (${formatFull(ev.date)})`);
    persist(); renderAll();
  }

  // ==================== AUDIT CLASHES ====================
  // Two audits clash when they share a day, or when one falls inside the other's 7-day prep week.
  function auditDayGap(a, b){ return Math.round((toDateObj(a) - toDateObj(b)) / 86400000); }
  function auditConflicts(date, excludeId, ignoreAcked){
    const self = excludeId ? events.find(e=> e.id===excludeId) : null;
    const acked = id=> ignoreAcked && ((self && (self.ackConflicts||[]).includes(id)) || (events.find(e=> e.id===id)?.ackConflicts||[]).includes(excludeId));
    const others = events.filter(e=> e.id!==excludeId && !acked(e.id));
    return {
      sameDay: others.filter(e=> e.date===date),
      overlap: others.filter(e=> e.date!==date && Math.abs(auditDayGap(e.date, date)) <= 7).sort((a,b)=> a.date.localeCompare(b.date)),
    };
  }
  // Nearest date (today or later) whose prep week clears every other audit.
  function suggestAuditDate(date, excludeId){
    const others = events.filter(e=> e.id!==excludeId);
    const today = dateKey(new Date());
    const ok = d=> d >= today && others.every(e=> Math.abs(auditDayGap(e.date, d)) >= 8);
    for(let i=1; i<=90; i++){
      const later = addDaysStr(date, i), earlier = addDaysStr(date, -i);
      if(ok(later)) return later;
      if(ok(earlier)) return earlier;
    }
    return null;
  }
  function combinedAuditName(a, b){
    return a.trim().toLowerCase()===b.trim().toLowerCase() ? a : `${a} + ${b}`;
  }
  // Opens the clash dialog if `draft` clashes with another audit. Returns false when there's no clash.
  // draft: {name, date, checklist, color, batchNumber}; editId: the audit being edited (null when adding);
  // onSave(draft, {skipChecklist}) saves the draft as its own audit; onCancel runs when the user backs out.
  function openAuditConflict(draft, editId, onSave, onCancel, fromList){
    const { sameDay, overlap } = auditConflicts(draft.date, editId, true);
    if(!sameDay.length && !overlap.length) return false;
    const body = $('#auditConflictBody');
    const title = $('#auditConflictTitle');
    body.innerHTML = '';
    const note = (html)=>{ const p = document.createElement('p'); p.className = 'ac-note'; p.innerHTML = html; body.appendChild(p); };
    const card = (ev, label)=>{ const d = document.createElement('div'); d.className = 'ac-card'; d.innerHTML = `<span class="batch-swatch" style="background:${DEFAULT_EVENT_COLOR}"></span><span class="ac-card-main"><strong>${escapeHtml(ev.name)}</strong><span>${escapeHtml(label)}</span></span>`; body.appendChild(d); };
    const btn = (cls, html, fn)=>{ const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.innerHTML = html; b.addEventListener('click', fn); body.appendChild(b); return b; };
    const done = ()=>{ $('#auditConflictModal').classList.remove('open'); $('#scrim').classList.remove('show'); };
    const draftLabel = `${formatFullWithWeekday(draft.date)}${editId ? '' : ' (new)'}`;
    if(sameDay.length){
      const other = sameDay[0];
      title.textContent = 'Two audits on the same day';
      note(`<strong>${escapeHtml(other.name)}</strong> is already on ${escapeHtml(formatFullWithWeekday(draft.date))}. Combine them so the farm preps once and the calendar shows one audit day, or keep them as two separate audits.`);
      card(other, formatFullWithWeekday(other.date));
      card(draft, draftLabel);
      const merged = combinedAuditName(other.name, draft.name);
      btn('btn-app', `Combine into “${escapeHtml(merged)}” <span class="ac-rec">Recommended</span>`, ()=>{
        const undoSnap = captureUndo();
        other.name = merged;
        other.batchNumber = other.batchNumber || draft.batchNumber || null;
        if(draft.checklist && !other.checklist && !editId) addPrepChecklistToBacklog(`"${merged}" audit`);
        other.checklist = other.checklist || !!draft.checklist;
        if(editId) events = events.filter(e=> e.id!==editId);
        addHistory('Audits combined', `"${draft.name}" combined into "${merged}" on ${formatFull(draft.date)}`);
        persist(); renderAll(); done();
        offerUndo(`Combined into “${merged}”`, undoSnap);
        onSave && onSave(null);
      });
      btn('btn-ghost-wide', 'Keep as two audits', ()=>{
        done();
        onSave(draft, { ack: sameDay.map(e=> e.id).concat(overlap.map(e=> e.id)) });
      });
    } else {
      const other = overlap[0];
      const gap = auditDayGap(draft.date, other.date);
      const suggestion = suggestAuditDate(draft.date, editId);
      title.textContent = 'Prep weeks overlap';
      const names = overlap.map(e=> `<strong>${escapeHtml(e.name)}</strong> (${escapeHtml(formatShort(e.date))})`).join(', ');
      note(`This audit is ${Math.abs(gap)} day${Math.abs(gap)===1?'':'s'} ${gap>0?'after':'before'} ${names}, so their 7-day prep weeks overlap and the team would be preparing for both at once.`);
      card(other, formatFullWithWeekday(other.date));
      card(draft, draftLabel);
      if(suggestion){
        btn('btn-app', `Move to ${escapeHtml(formatFullWithWeekday(suggestion))} <span class="ac-rec">Recommended</span>`, ()=>{
          done();
          onSave({ ...draft, date: suggestion }, {});
        }).title = 'Nearest date that gives this audit its own full prep week';
      }
      const dupChecklist = !editId && draft.checklist && overlap.some(e=> e.checklist);
      btn(suggestion ? 'btn-ghost-wide' : 'btn-app', `Keep ${escapeHtml(formatShort(draft.date))} — share one prep week`, ()=>{
        done();
        onSave(draft, { skipChecklist: dupChecklist, ack: overlap.map(e=> e.id) });
      });
      if(dupChecklist) note('Sharing the prep week skips adding a second copy of the Frequent Task Checklist — the one already in Backlog covers both audits.');
    }
    btn('btn-link-muted', fromList ? 'Close' : 'Back', ()=>{ done(); onCancel && onCancel(); });
    closeOverlays();
    openDrawer('#auditConflictModal');
    return true;
  }
  function ackAuditConflicts(ev, ids){
    if(!ev || !ids || !ids.length) return;
    ev.ackConflicts = Array.from(new Set([...(ev.ackConflicts||[]), ...ids]));
  }

  function addFrequentTemplate(name, icon){
    const exists = frequentTemplates.find(f=> f.name.trim().toLowerCase()===name.trim().toLowerCase());
    if(exists){ showToast('Already in your frequent tasks.', true); return; }
    frequentTemplates.push({id:uid(), name, icon: icon || guessIcon(name)});
    addHistory('Frequent task saved', `"${name}" added to Frequent tasks`);
  }
  function removeFrequentTemplate(id){
    const t = frequentTemplates.find(x=>x.id===id);
    if(!t) return;
    const undoSnap = captureUndo();
    frequentTemplates = frequentTemplates.filter(x=>x.id!==id);
    addHistory('Frequent task removed', `"${t.name}" removed from Frequent tasks`);
    persist(); renderAll();
    offerUndo(`Removed frequent task "${t.name}"`, undoSnap);
  }

  // ---------- REPORTS MODULE ----------
  // ---------- Reports window: list + details, new-report alerts ----------
  const SEEN_REPORTS_KEY = 'seen-report-ids';
  const RP_STATUS_LABEL = { 'Open':'Open', 'In Progress':'In progress', 'Resolved':'Resolved' };
  function rpStatusClass(r){ return r.status === 'Resolved' ? 'resolved' : r.status === 'In Progress' ? 'progress' : 'open'; }
  function getOpenReportsCount(){
    return reports.filter(r => r.status === 'Open' || r.status === 'In Progress').length;
  }
  function seenReportIds(){
    try{ const v = JSON.parse(CWStore.getItem(SEEN_REPORTS_KEY) || 'null'); return Array.isArray(v) ? new Set(v) : null; }catch(e){ return null; }
  }
  function saveSeenReportIds(set){ try{ CWStore.setItem(SEEN_REPORTS_KEY, JSON.stringify([...set].slice(-1000))); }catch(e){} }
  function unseenReports(){
    const seen = seenReportIds();
    return seen ? reports.filter(r => !seen.has(r.id) && r.status !== 'Resolved') : [];
  }
  function markReportSeen(id){
    const seen = seenReportIds() || new Set();
    if(seen.has(id)) return;
    seen.add(id); saveSeenReportIds(seen); updateReportsBadge();
  }
  // Called after every reports pull. The first run on a device marks everything
  // as seen, so only reports logged from then on count as new.
  const notifiedReportIds = new Set();
  function checkNewReports(){
    if(!seenReportIds()){ saveSeenReportIds(new Set(reports.map(r => r.id))); return; }
    const fresh = unseenReports().filter(r => !notifiedReportIds.has(r.id));
    if(!fresh.length) return;
    fresh.forEach(r => notifiedReportIds.add(r.id));
    const one = fresh.length === 1 ? fresh[0] : null;
    const urgent = fresh.some(r => r.urgent);
    const msg = one ? `${one.urgent ? 'Urgent report' : 'New report'}: ${one.problemType} · ${reportPlace(one)}${one.createdBy ? ' · ' + one.createdBy : ''}`
                    : `${fresh.length} new reports${urgent ? ' — some are urgent' : ''}`;
    if(settings.notifReports === false) return;   // Settings › Alerts › New problem reports is off
    showReportAlert((urgent ? '🔴 ' : '🚩 ') + msg, one ? one.id : null, urgent);
    if(document.hidden && 'Notification' in window && Notification.permission === 'granted'){
      try{
        const n = new Notification('Cluckwise', { body: msg, icon: 'icons/icon-192.png', tag: 'cluckwise-report' });
        n.onclick = ()=>{ window.focus(); openReportsDrawer(one ? one.id : null); n.close(); };
      }catch(e){}
    }
  }
  // ---- A worker fixed a reported problem: tell the manager (banner + device alert) ----
  const RESOLVED_SEEN_KEY = 'resolved-seen';
  function loadResolvedSeen(){ try{ const v = JSON.parse(CWStore.getItem(RESOLVED_SEEN_KEY) || 'null'); return Array.isArray(v) ? new Set(v) : null; }catch(e){ return null; } }
  function saveResolvedSeen(set){ try{ CWStore.setItem(RESOLVED_SEEN_KEY, JSON.stringify([...set].slice(-800))); }catch(e){} }
  // One notice per fix: keyed by report + when it was fixed (a later re-fix notifies again)
  const fixKey = r => r.id + '|' + (r.resolvedAt || '');
  function markResolvedSeen(r){ const s = loadResolvedSeen() || new Set(); s.add(fixKey(r)); saveResolvedSeen(s); }
  function checkResolvedReports(){
    const seen = loadResolvedSeen();
    const resolved = reports.filter(r => r.status === 'Resolved');
    if(!seen){ saveResolvedSeen(new Set(resolved.map(fixKey))); return; }   // first run: no flood of old ones
    const fresh = resolved.filter(r => !seen.has(fixKey(r)) && (r.autoResolved || r.resolvedBy));
    resolved.forEach(r => seen.add(fixKey(r)));
    saveResolvedSeen(seen);
    if(!fresh.length) return;
    fresh.forEach(r => addHistory('Report fixed', `${rpLabel(r)}${r.resolvedBy ? ' — by ' + r.resolvedBy : ' — task done'}`));
    const one = fresh.length === 1 ? fresh[0] : null;
    const msg = one ? `Fixed: ${one.problemType} · ${reportPlace(one)}${one.resolvedBy ? ' · by ' + one.resolvedBy : ''}`
                    : `${fresh.length} reported problems fixed`;
    showReportAlert('✅ ' + msg, one ? one.id : null, false, 'fixed');
    if('Notification' in window && Notification.permission === 'granted' && document.hidden){
      try{
        const n = new Notification('Cluckwise', { body: msg, icon: 'icons/icon-192.png', tag: 'cluckwise-fixed' });
        n.onclick = ()=>{ window.focus(); openReportsDrawer(one ? one.id : null); n.close(); };
      }catch(e){}
    }
  }
  function showReportAlert(msg, reportId, urgent, kind){
    let el = $('#reportAlert');
    if(!el){
      el = document.createElement('div'); el.id = 'reportAlert'; el.className = 'report-alert'; el.setAttribute('role', 'status');
      el.innerHTML = '<span class="ra-msg"></span><button type="button" class="ra-view">View</button><button type="button" class="ra-x" aria-label="Dismiss">✕</button>';
      BODY.appendChild(el);
      el.querySelector('.ra-x').addEventListener('click', ()=> el.classList.remove('show'));
      el.querySelector('.ra-view').addEventListener('click', ()=>{ el.classList.remove('show'); openReportsDrawer(el.dataset.id || null); });
    }
    el.querySelector('.ra-msg').textContent = msg;
    el.dataset.id = reportId || '';
    el.classList.toggle('urgent', !!urgent);
    el.classList.toggle('fixed', kind === 'fixed');
    el.classList.add('show');
    clearTimeout(showReportAlert._t);
    showReportAlert._t = setTimeout(()=> el.classList.remove('show'), 15000);
  }
  function updateReportsBadge(){
    const count = getOpenReportsCount();
    const fresh = unseenReports().length;
    const badge = $('#reportsBadge');
    if(badge){
      badge.textContent = count > 99 ? '99+' : count;
      badge.classList.toggle('hidden', count === 0);
    }
    const btn = $('#reportsBtn');
    if(btn){ btn.classList.toggle('has-new', fresh > 0); btn.title = fresh ? `Reports — ${fresh} new` : 'Reports'; }
    const nb = $('#navReportsBadge');
    if(nb){ nb.textContent = count > 99 ? '99+' : count; nb.classList.toggle('hidden', count === 0); }
    const moreCount = $('#moreReportsCount');
    if(moreCount){ moreCount.textContent = count > 0 ? String(count) : ''; }
    const urgentN = reports.filter(r=> r.urgent && r.status !== 'Resolved').length;
    const ms = $('#moreReportsSub'); if(ms) ms.textContent = count ? `${count} open${urgentN ? ` · ${urgentN} urgent` : ''}` : 'Problems sent in by workers';
    if(typeof updateOverdueBadge === 'function') updateOverdueBadge();
  }
  // Maintenance v3 (2026-10-19, mockup DFfbVq9eALAobZyoTSYiK2): filters for Board and List, stage tabs on tablet and phone
  let mtFilter = (()=>{ try{ const v = CWStore.getItem('mt-filter'); return v === 'urgent' || v === 'mine' ? v : 'all'; }catch(e){ return 'all'; } })();
  let mtStage = (()=>{ try{ const v = CWStore.getItem('mt-stage'); return v === 'prog' || v === 'fixed' ? v : 'open'; }catch(e){ return 'open'; } })();
  const mtWide = ()=> cwMQ('(min-width:1025px)').matches;
  function mtIsMine(r){
    const m = (managerName() || '').trim().toLowerCase(); if(!m) return false;
    const t = r.linkedTaskId && tasks.find(x=> x.id === r.linkedTaskId);
    return String(r.assignee || '').trim().toLowerCase() === m || !!(t && (t.assignees || []).some(a=> String(a).trim().toLowerCase() === m));
  }
  function mtPass(r){
    if(mtFilter === 'urgent' && !(r.urgent && r.status !== 'Resolved')) return false;
    if(mtFilter === 'mine' && !mtIsMine(r)) return false;
    if(reportsShedFilter && !(reportsShedFilter === '__farm' ? !r.shed : String(r.shed) === String(reportsShedFilter))) return false;
    return true;
  }
  function renderMtFilters(){
    const box = $('#rpChips'); if(!box) return;
    const live = reports.filter(r=> r.status !== 'Resolved' && !rpArchived(r));
    const urg = live.filter(r=> r.urgent).length, mine = managerName() ? reports.filter(r=> r.status !== 'Resolved' && mtIsMine(r)).length : 0;
    if(mtFilter === 'mine' && !managerName()) mtFilter = 'all';
    const chip = (k, label, n, cls)=> `<button type="button" class="rp-chip${cls ? ' ' + cls : ''}${mtFilter === k ? ' on' : ''}" data-mtf="${k}" aria-pressed="${mtFilter === k}">${label}${n != null ? ` <b>${n}</b>` : ''}</button>`;
    box.innerHTML = chip('all', 'All', reports.filter(r=> !rpArchived(r)).length) + chip('urgent', 'Urgent', urg, 'urg') + (managerName() ? chip('mine', 'Mine', mine) : '');
    const sel = $('#rpPlaceSel');
    if(sel){
      const sheds = [...new Set(reports.map(r=> r.shed).filter(Boolean))].sort((a,b)=> String(a).localeCompare(String(b), undefined, { numeric:true }));
      sel.innerHTML = '<option value="">All places</option>' + sheds.map(x=> `<option value="${escapeHtmlAttr(x)}">Shed ${escapeHtml(String(x))}</option>`).join('') + (reports.some(r=> !r.shed) ? '<option value="__farm">Around the farm</option>' : '');
      sel.value = reportsShedFilter || '';
    }
  }
  function renderReportsSummary(){
    renderMtFilters();
    const el = $('#rpSummary'); if(!el) return;
    const now = Date.now(), today = dateKey(new Date());
    const live = reports.filter(r => r.status !== 'Resolved');
    const open = reports.filter(r => r.status === 'Open').length;
    const urgent = live.filter(r => r.urgent).length;
    const prog = reports.filter(r => r.status === 'In Progress');
    const noTask = prog.filter(r => !(r.linkedTaskId && tasks.some(t => t.id === r.linkedTaskId))).length;
    const overdue = live.filter(r => { const t = r.linkedTaskId && tasks.find(x => x.id === r.linkedTaskId); return t && t.status !== 'done' && t.date && t.date < today; }).length;
    const fixedWeek = reports.filter(r => r.status === 'Resolved' && Date.parse(r.resolvedAt || '') >= now - 7 * 864e5);
    const who = {}; fixedWeek.forEach(r => { const n = r.resolvedBy || 'you'; who[n] = (who[n] || 0) + 1; });
    const whoTxt = Object.entries(who).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n, c]) => `${c} by ${n}`).join(' · ');
    const spans = reports.filter(r => r.status === 'Resolved' && r.createdAt && r.resolvedAt && Date.parse(r.resolvedAt) >= now - 30 * 864e5)
      .map(r => (Date.parse(r.resolvedAt) - Date.parse(r.createdAt)) / 864e5).filter(d => d >= 0);
    const avg = spans.length ? spans.reduce((a, b) => a + b, 0) / spans.length : null;
    const avgTxt = avg == null ? '—' : avg < 1 ? `${Math.max(1, Math.round(avg * 24))} h` : `${avg.toFixed(1)} days`;
    // One quiet line of numbers (the old five boxes took half the screen)
    const stat = (val, lbl, cls, tip) => `<span class="rp-stat${cls ? ' ' + cls : ''}" title="${escapeHtmlAttr(tip)}"><b>${val}</b> ${lbl}</span>`;
    el.innerHTML =
      stat(open, 'open' + (urgent ? ` <em class="rp-stat-urg">${urgent} urgent</em>` : ''), 'open', 'Reported, waiting for your decision') +
      stat(prog.length, 'in progress', 'prog', noTask ? `${noTask} repair job${noTask === 1 ? '' : 's'} (no task)` : 'Being worked on') +
      (overdue ? stat(overdue, 'overdue', 'late', 'Problems whose task is past its day and not done') : '') +
      stat(fixedWeek.length, 'fixed this week', 'fixed', whoTxt || 'Fixed in the last 7 days') +
      stat(avgTxt, 'average to fix', '', 'From the report to fixed, for problems fixed in the last 30 days');
    const ab = $('#rpAlertBtn');
    if(ab){
      const supported = 'Notification' in window;
      ab.hidden = !supported || Notification.permission === 'denied';
      const on = supported && Notification.permission === 'granted';
      ab.classList.toggle('on', on);
      ab.textContent = on ? 'Alerts on' : 'Turn on alerts';
      ab.title = on ? 'This device gets an alert for new and fixed problems' : 'Get an alert on this device for new and fixed problems';
    }
  }
  function renderReportsList(){
    const list = $('#reportsList');
    if(!list) return;
    list.innerHTML = '';

    const shedSelect = $('#reportsShedFilter');
    if(shedSelect){
      const currentVal = shedSelect.value;
      const sheds = [...new Set(reports.map(r => r.shed).filter(Boolean))]
        .sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
      const anyFarm = reports.some(r => !r.shed);
      shedSelect.innerHTML = '<option value="">All places</option>' +
        sheds.map(s => `<option value="${escapeHtmlAttr(s)}">Shed ${escapeHtmlAttr(s)}</option>`).join('') +
        (anyFarm ? '<option value="__farm">Around the farm</option>' : '');
      shedSelect.value = currentVal;
    }

    const counts = { active: reports.filter(r => r.status !== 'Resolved').length, Open: reports.filter(r => r.status === 'Open').length, 'In Progress': reports.filter(r => r.status === 'In Progress').length, Resolved: reports.filter(r => r.status === 'Resolved').length, all: reports.length };
    const names = { active:'Active', Open:'Open', 'In Progress':'In progress', Resolved:'Fixed', all:'All' };
    BODY.querySelectorAll('#reportsFilterRow button').forEach(b => { b.innerHTML = `${names[b.dataset.status]} <span class="rp-cnt">${counts[b.dataset.status] || 0}</span>`; });
    let filtered = reports.slice();
    if(reportsFilterStatus !== 'all' && reportsFilterStatus !== 'active') filtered = filtered.filter(r => r.status === reportsFilterStatus);
    filtered = filtered.filter(r => mtFilter === 'all' || (mtFilter === 'urgent' ? r.urgent && r.status !== 'Resolved' : mtIsMine(r)));
    if(reportsShedFilter){
      filtered = filtered.filter(r => reportsShedFilter === '__farm' ? !r.shed : String(r.shed) === String(reportsShedFilter));
    }
    if(reportsSearchQuery){
      const q = reportsSearchQuery.toLowerCase();
      filtered = filtered.filter(r =>
        (r.code || '').toLowerCase().includes(q) ||
        String(r.shed || '').toLowerCase().includes(q) ||
        (r.location || '').toLowerCase().includes(q) ||
        (r.problemType || '').toLowerCase().includes(q) ||
        (r.notes || '').toLowerCase().includes(q) ||
        (r.createdBy || '').toLowerCase().includes(q)
      );
    }
    // Grouped like a to-do list: Open (needs a decision) → In progress → Fixed (folded while showing Active)
    const pin = r => (r.urgent && r.status !== 'Resolved') ? 0 : 1;
    const byMode = (a, b) => pin(a) - pin(b) || (reportsSortMode === 'oldest'
      ? (a.createdAt || '').localeCompare(b.createdAt || '')
      : (b.createdAt || '').localeCompare(a.createdAt || ''));
    const showArchived = reportsFilterStatus === 'Resolved' || reportsFilterStatus === 'all';
    const groups = [
      { key:'open', title:'Open · needs a decision', list: filtered.filter(r => r.status === 'Open').sort(byMode) },
      { key:'prog', title:'In progress', list: filtered.filter(r => r.status === 'In Progress').sort((a, b) => (rpHasTask(a) ? 1 : 0) - (rpHasTask(b) ? 1 : 0) || byMode(a, b)) },
      { key:'fixed', title: showArchived ? 'Fixed' : `Fixed · last ${RP_ARCHIVE_DAYS} days`, list: filtered.filter(r => r.status === 'Resolved' && (showArchived || !rpArchived(r))).sort((a, b) => String(b.resolvedAt || '').localeCompare(String(a.resolvedAt || ''))) }
    ].filter(g => g.list.length);
    if(!groups.length){
      list.innerHTML = `<div class="rp-empty-list">${reports.length ? 'No reports match these filters.' : 'No reports yet. Workers send them from the Crew app.'}</div>`;
      return;
    }
    groups.forEach(g => {
      const folded = g.key === 'fixed' && reportsFilterStatus === 'active' && !rpListShowFixed;
      const head = document.createElement('div');
      head.className = `tr-grp tr-${g.key}`;
      head.innerHTML = `<span class="tr-dot"></span><span class="tr-gt"></span><span class="tr-gn">${g.list.length}</span>${g.key === 'fixed' && reportsFilterStatus === 'active' ? `<button type="button" class="tr-fold" data-tr-fold>${folded ? 'Show ▾' : 'Hide ▴'}</button>` : ''}`;
      head.querySelector('.tr-gt').textContent = g.title;
      list.appendChild(head);
      if(!folded) g.list.forEach(r => list.appendChild(buildReportCard(r)));
    });
  }
  // Problem-type icon for a report (emoji, matches the report form)
  // A report without a photo shows the maintenance (wrench) icon
  const RP_WRENCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/></svg>';
  function reportTypeIcon(){ return RP_WRENCH; }
  function reportDayGroup(r){
    if(r.urgent && r.status !== 'Resolved') return 'Urgent';
    if(!r.createdAt) return 'Earlier';
    const d = dateKey(new Date(r.createdAt)), today = dateKey(new Date());
    if(d === today) return 'Today';
    if(d === addDaysStr(today, -1)) return 'Yesterday';
    if(d >= addDaysStr(today, -6)) return 'This week';
    return 'Earlier';
  }
  function rpAgeDays(r){ const from = Date.parse(r.startedAt || r.createdAt || ''); return from ? Math.floor((Date.now() - from) / 864e5) : null; }
  function rpAgeText(d){ return d == null ? '' : d < 1 ? 'today' : d === 1 ? '1 day' : `${d} days`; }
  function rpThumbHtml(r, cls){ const ph = rpPhoto(r); return `<span class="${cls}${ph ? '' : ' none'}">${ph ? `<img alt="" loading="lazy" src="${escapeHtmlAttr(ph)}">` : RP_WRENCH}</span>`; }
  function rpWhoHtml(name){ return name ? `<span class="task-avatar" style="background:${colorForAssignee(name)}" title="${escapeHtmlAttr(name)}">${escapeHtml(initialsForAssignee(name))}</span>` : '<span class="task-avatar rp-anyone" title="Anyone">?</span>'; }
  function rpShortDate(iso){ const d = iso ? new Date(iso) : null; return d && !isNaN(d) ? d.toLocaleDateString(undefined, { day:'numeric', month:'short' }) : ''; }
  function rpTaskTag(task){
    const today = dateKey(new Date());
    const late = task.status !== 'done' && task.date && task.date < today;
    const when = task.status === 'done' ? 'done' : !task.date ? 'Backlog' : task.date === today ? 'today' : formatShort(task.date);
    return `<span class="rp-tasktag${late ? ' late' : ''}" title="This problem is a task${(task.assignees || []).length ? ' for ' + escapeHtmlAttr(task.assignees.join(', ')) : ''}">Task · ${escapeHtml(when)}</span>`;
  }
  // One row of the List view: photo · problem · who/when · age · one-tap actions
  function buildReportCard(r){
    const sc = rpStatusClass(r);
    const urgent = r.urgent && sc !== 'resolved';
    const seen = seenReportIds();
    const isNew = !!seen && !seen.has(r.id) && sc !== 'resolved';
    const task = rpHasTask(r) ? tasks.find(t => t.id === r.linkedTaskId) : null;
    const age = rpAgeDays(r);
    const el = document.createElement('div');
    el.setAttribute('role', 'button'); el.tabIndex = 0;
    el.className = `tr-row tr-${sc}${urgent ? ' urgent' : ''}${r.id === currentReportId ? ' selected' : ''}`;
    el.dataset.id = r.id;
    el.title = 'Open this problem';
    let meta, ageHtml = '', act;
    if(sc === 'resolved'){
      meta = `<span class="tr-m">${escapeHtml(r.resolvedBy || (r.autoResolved ? 'Task done' : 'Manager'))}<small>${escapeHtml(rpShortDate(r.resolvedAt))}</small></span>`;
      act = `<span class="tr-fixed">✓ Fixed${rpArchived(r) ? ' · archived' : ''}</span>`;
    } else if(r.status === 'In Progress'){
      meta = task ? `<span class="tr-m">${escapeHtml((task.assignees || []).join(', ') || 'No one yet')}<small>task</small></span>`
                  : `<span class="tr-m tr-who">${rpWhoHtml(r.assignee)}${escapeHtml(r.assignee || 'Anyone')}</span>`;
      ageHtml = `<span class="tr-age${age >= 3 ? ' warn' : ''}" title="In progress since ${escapeHtmlAttr(rpShortDate(r.startedAt || r.createdAt))}">${escapeHtml(rpAgeText(age))}</span>`;
      act = task ? rpTaskTag(task) : `<button type="button" class="tr-btn ok" data-tr-fix title="Tap when this repair is done — it moves to Fixed">Mark fixed</button>`;
    } else {
      meta = `<span class="tr-m">${escapeHtml(r.createdBy || 'Unknown')}<small>${escapeHtml(r.createdAt ? formatTimeAgo(new Date(r.createdAt)) : '')}</small></span>`;
      ageHtml = `<span class="tr-age${age >= 2 ? ' warn' : ''}">${isNew ? 'new' : escapeHtml(rpAgeText(age))}</span>`;
      const sug = typeRoute(r.problemType);
      act = `<button type="button" class="tr-btn${sug === 'task' ? ' pri' : ''}" data-tr-task title="Make a task (with the photo)">Make a task</button><button type="button" class="tr-btn${sug === 'repair' ? ' pri' : ''}" data-tr-start title="Move to In progress as a repair job">Start repair</button>`;
    }
    const sub = [reportPlace(r), (r.notes || '').replace(/\s+/g, ' ').trim()].filter(Boolean).join(' · ');
    el.innerHTML = `${rpThumbHtml(r, 'tr-th')}<span class="tr-txt"><span class="tr-t1"><b></b>${urgent ? '<span class="rp-tag urgent">Urgent</span>' : ''}</span><span class="tr-t2"></span></span>${meta}${ageHtml || '<span></span>'}<span class="tr-act">${act}</span>`;
    el.querySelector('.tr-t1 b').textContent = rpTypeName(r);
    el.querySelector('.tr-t2').textContent = sub;
    const im = el.querySelector('.tr-th img'); if(im) im.addEventListener('error', ()=>{ im.parentElement.classList.add('none'); im.parentElement.innerHTML = RP_WRENCH; });
    el.addEventListener('click', (e) => {
      if(e.target.closest('[data-tr-task]')){ e.stopPropagation(); openAssignTaskFromReport(r.id); return; }
      if(e.target.closest('[data-tr-start]')){ e.stopPropagation(); askStartRepair(r.id); return; }
      if(e.target.closest('[data-tr-fix]')){ e.stopPropagation(); mtMove(r.id, 'fixed'); return; }
      openReportDetailModal(r.id);
    });
    el.addEventListener('keydown', (e) => { if((e.key === 'Enter' || e.key === ' ') && e.target === el){ e.preventDefault(); openReportDetailModal(r.id); } });
    return el;
  }
  // The next step for a report, in the bar at the bottom: one main button, one more, the rest under ⋯
  function rpdActionsHtml(r, sc, task){
    const B = (attr, label, cls)=> `<button type="button" class="rpd-act${cls ? ' ' + cls : ''}" ${attr}>${label}</button>`;
    const M = (attr, label, cls)=> `<button type="button" role="menuitem" class="${cls || ''}" ${attr}>${label}</button>`;
    let main = '', more = [];
    if(sc === 'resolved'){ main = B('data-rp-status="Open"', 'Reopen'); }
    else if(task){ main = B('data-rp-viewtask', 'Open task', 'pri'); more.push(M('data-rp-fix', 'Mark fixed')); }
    else if(isRepairInProgress(r)){ main = B('data-rp-fix', 'Mark fixed', 'pri') + B('data-rp-start', 'Change who'); more.push(M('data-rp-status="Open"', 'Back to Open')); }
    else { const tk = typeRoute(r.problemType) === 'task'; main = tk ? B('data-rp-assign', 'Make a task', 'pri') + B('data-rp-start', 'Start repair') : B('data-rp-start', 'Start repair', 'pri') + B('data-rp-assign', 'Make a task'); more.push(M('data-rp-fix', 'Mark fixed')); }
    more.push(M('data-rp-delete', 'Delete report', 'danger'));
    return `<div class="rpd-actrow">${main}<div class="rpd-more"><button type="button" class="rpd-act rpd-more-btn" data-rp-more aria-haspopup="menu" aria-expanded="false" aria-label="More" title="More">⋯</button><div class="rpd-more-menu" role="menu" hidden>${more.join('')}</div></div></div>`;
  }
  function renderReportDetail(){
    const pane = $('#rpDetail'); if(!pane) return;
    const r = reports.find(x => x.id === currentReportId);
    $('#reportsDrawer').classList.toggle('show-detail', !!r);
    if(!r){
      pane.innerHTML = `<div class="rpd-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/></svg><div>${reports.length ? 'Select a problem to see its photo, note, task and history' : 'No problems reported yet. Workers report them from the Crew app.'}</div></div>`;
      return;
    }
    const sc = rpStatusClass(r);
    const photo = rpPhoto(r);
    const task = r.linkedTaskId ? tasks.find(t => t.id === r.linkedTaskId) : null;
    const st = (v, label) => `<button type="button" class="rpd-seg-btn${r.status === v ? ' active' : ''}" data-rp-status="${v}" title="Set to ${label}">${label}</button>`;
    pane.innerHTML = `
      <div class="rpd-head">
        <button type="button" class="rpd-backlink" data-rp-back>‹ Maintenance</button>
        <div class="rpd-head-row"><span class="rp-st st-${sc}"></span>${r.urgent && sc !== 'resolved' ? '<span class="rp-tag urgent">Urgent</span>' : ''}<span class="rpd-sp"></span><button type="button" class="rpd-x" data-rp-back aria-label="Close details" title="Close details">✕</button></div>
        <h3 class="rpd-type"></h3>
        <div class="rpd-sub"></div>
      </div>
      <div class="rpd-scroll">
        ${photo ? `<a class="rpd-photo" target="_blank" rel="noopener" title="Open full size"><img alt="Report photo"><span class="rpd-photo-note" hidden>Photo not available yet — it uploads when the worker's phone has signal.</span></a>` : ''}
        ${r.notes ? `<div class="rpd-block"><span class="rpd-lbl">Worker's note</span><div class="rpd-note" data-rp-text="notes"></div></div>` : ''}
        ${task || isRepairInProgress(r) ? `<div class="rpd-block">
          <span class="rpd-lbl">${task ? 'Task' : 'Repair'}</span>
          ${task ? `<div class="rpd-task"><div class="rpd-task-text"><b class="rpd-task-name"></b><span class="rpd-task-meta"></span></div></div>`
                 : `<div class="rpd-task"><div class="rpd-task-text"><b>Repair job · ${escapeHtml(r.assignee || 'anyone')}</b><span class="rpd-task-meta">On the board — workers fix it from “Check maintenance”</span></div></div>`}
        </div>` : ''}
        <div class="rpd-block"><span class="rpd-lbl">History</span><div class="rpd-hist"></div></div>
        <div class="rpd-controls">
          <div class="rpd-field"><span class="rpd-lbl">Priority</span><div class="rpd-seg"><button type="button" class="rpd-seg-btn${!r.urgent ? ' active' : ''}" data-rp-urgent="0">Normal</button><button type="button" class="rpd-seg-btn${r.urgent ? ' active' : ''}" data-rp-urgent="1">Urgent</button></div></div>
        </div>
        ${sc === 'resolved' ? `<div class="rpd-field"><label class="rpd-lbl" for="rpdResolutionNotes">What fixed it? <span>(the worker sees this)</span></label><textarea class="rpd-textarea" id="rpdResolutionNotes" rows="2" maxlength="500" placeholder="e.g. Replaced the valve"></textarea></div>` : ''}
        <div class="rpd-field">
          <label class="rpd-lbl" for="rpdManagerNotes">Manager notes <span>(only you see this)</span></label>
          <textarea class="rpd-textarea" id="rpdManagerNotes" rows="3" maxlength="500" placeholder="Parts ordered, who to call…"></textarea>
        </div>
        <div class="rpd-saved" id="rpdSaved" aria-live="polite"></div>
      </div>
      <div class="rpd-foot rpd-actions">${rpdActionsHtml(r, sc, task)}
        <div class="rpd-confirm" hidden><span>${sc !== 'resolved' ? "This problem isn't fixed yet. " : ''}Delete it for good?</span><button type="button" class="rpd-btn" data-rp-delcancel>Cancel</button><button type="button" class="rpd-btn danger" data-rp-delyes>Delete</button></div>
      </div>`;
    pane.querySelector('.rp-st').textContent = sc === 'resolved' ? 'Fixed' : (RP_STATUS_LABEL[r.status] || 'Open');
    pane.querySelector('.rpd-type').textContent = rpTypeName(r);
    const fmtWhen = iso => iso ? fmtDateTime12(new Date(iso), { weekday:'short', month:'short', day:'numeric' }) : '';
    pane.querySelector('.rpd-sub').textContent = [reportPlace(r), r.createdBy ? 'reported by ' + r.createdBy : '', fmtWhen(r.createdAt)].filter(Boolean).join(' · ');
    const noteEl = pane.querySelector('[data-rp-text="notes"]'); if(noteEl) noteEl.textContent = r.notes;
    if(photo){
      const a = pane.querySelector('.rpd-photo'), img = a.querySelector('img'), note = a.querySelector('.rpd-photo-note');
      a.href = photo;
      img.onerror = ()=>{ if(!(r.photoUrls || []).length){ a.remove(); return; } img.hidden = true; note.hidden = false; a.removeAttribute('href'); };
      img.src = photo;
    }
    if(task){
      pane.querySelector('.rpd-task-name').textContent = task.name;
      const who = (task.assignees || []).join(', ');
      pane.querySelector('.rpd-task-meta').textContent = [task.status === 'done' ? 'Done' : task.date ? formatFull(task.date) : 'In the Backlog, no day yet', who || 'no one yet', task.priority === 'high' ? 'high priority' : ''].filter(Boolean).join(' · ');
    }
    pane.querySelector('.rpd-hist').innerHTML = rpdHistHtml(r, task, sc, fmtWhen);
    pane.querySelector('#rpdManagerNotes').value = r.managerNotes || '';
    const rn = pane.querySelector('#rpdResolutionNotes'); if(rn) rn.value = r.resolutionNotes || '';
  }
  // History: reported → task → fixed (Maintenance and the Shed prep report pop-up)
  function rpdHistHtml(r, task, sc, fmtWhen){
    const steps = [];
    steps.push({ cls:'rep', text:`<b>Reported</b>${r.createdBy ? ' by ' + escapeHtml(r.createdBy) : ''}`, when: fmtWhen(r.createdAt) });
    if(task) steps.push({ cls:'task', text:`<b>Task made</b> · ${task.date ? escapeHtml(formatShort(task.date)) : 'Backlog'}${(task.assignees || []).length ? ', ' + escapeHtml(task.assignees.join(', ')) : ''}`, when: task.createdAt ? fmtWhen(new Date(task.createdAt).toISOString()) : '' });
    if(sc === 'resolved') steps.push({ cls:'fix', text:`<b>Fixed</b>${r.resolvedBy ? ' by ' + escapeHtml(r.resolvedBy) : r.autoResolved ? ' — task done' : ' — set by you'}`, when: fmtWhen(r.resolvedAt) });
    else steps.push({ cls:'wait', text: task ? `Fixed — when ${(task.assignees || []).length ? escapeHtml(task.assignees.join(' or ')) + ' ticks' : 'someone ticks'} the task` : 'Fixed — not yet', when:'' });
    return steps.map(x => `<div class="rpd-step ${x.cls}"><span class="rpd-dot"></span><span>${x.text}${x.when ? ` <span class="rpd-when">· ${escapeHtml(x.when)}</span>` : ''}</span></div>`).join('');
  }
  // ----- Maintenance board: Open → In progress → Fixed (drag cards between columns) -----
  let rpView = 'board';   // 2026-10-28 (option B, mockup 8SjHbZda5DBe225emGhoCZ): the board is the only view; the List switch is gone
  let mtShowOld = false;  // Fixed column: also show jobs fixed more than 30 days ago
  let mtSortables = [];
  // Board card (2026-10-28, option B): photo strip, problem + urgent, place · note, then who/when and one button
  function mtCardHtml(r, col){
    const task = rpHasTask(r) ? tasks.find(t=> t.id === r.linkedTaskId) : null;
    const urgent = r.urgent && col !== 'fixed';
    const ph = rpPhoto(r);
    const sub = [reportPlace(r), r.notes].filter(Boolean).join(' · ');
    let ft;
    if(col === 'open'){
      const sug = typeRoute(r.problemType);
      ft = `<span class="mt4-who">${escapeHtml([r.createdBy, r.createdAt ? formatTimeAgo(new Date(r.createdAt)) : ''].filter(Boolean).join(' · '))}</span>`
        + (sug === 'task' ? `<button type="button" class="mt4-btn pri" data-mtb-task title="Make a task (with the photo)">Make a task</button>` : `<button type="button" class="mt4-btn pri" data-mtb-start title="Start a repair job">Start repair</button>`);
    } else if(col === 'prog'){
      const d = rpAgeDays(r), who = task ? (task.assignees || [])[0] : r.assignee;
      ft = `${rpWhoHtml(who)}<span class="mt4-who">${escapeHtml(who || 'Anyone')}</span>`
        + (task ? rpTaskTag(task) : `<span class="mt4-age${d >= 3 ? ' warn' : ''}" title="Being fixed since ${escapeHtmlAttr(rpShortDate(r.startedAt || r.createdAt))}">${d == null ? '' : d < 1 ? 'today' : d + (d === 1 ? ' day' : ' days')}</span><button type="button" class="mt4-btn pri" data-mtb-fix title="Tap when this repair is done — it moves to Fixed">Mark fixed</button>`);
    } else {
      ft = `<span class="mt4-who">${escapeHtml(['Fixed' + (r.resolvedBy ? ' by ' + r.resolvedBy : ''), rpShortDate(r.resolvedAt)].filter(Boolean).join(' · '))}</span>`;
    }
    return `<div class="mtb-card mt4${col === 'prog' && task ? ' mtb-locked' : ''}${urgent ? ' urgent' : ''}${col === 'fixed' ? ' done' : ''}${r.id === currentReportId ? ' selected' : ''}" data-id="${escapeHtmlAttr(r.id)}" title="${escapeHtmlAttr(rpTypeName(r) + (urgent ? ' · urgent' : '') + ' — tap for details')}">
      ${ph && col !== 'fixed' ? `<span class="mt4-strip"><img alt="" loading="lazy" src="${escapeHtmlAttr(ph)}"></span>` : ''}<div class="mt4-in"><b class="mt4-t">${escapeHtml(rpTypeName(r))}${urgent ? '<span class="mt4-urg">Urgent</span>' : ''}${col === 'fixed' ? '<span class="mt4-ok" aria-label="Fixed">✓</span>' : ''}</b>${sub ? `<span class="mt4-sub">${escapeHtml(sub)}</span>` : ''}<div class="mt4-ft">${ft}</div></div>
    </div>`;
  }
  function renderMtBoard(){
    const box = $('#mtBoard'); if(!box) return;
    $('#reportsDrawer').classList.toggle('view-board', rpView === 'board' || !mtWide());
    $('#reportsDrawer').classList.toggle('rp-nosel', !reports.some(r=> r.id === currentReportId));
    BODY.querySelectorAll('#rpViewSeg button').forEach(b=> b.classList.toggle('active', b.dataset.rpv === rpView));
    const wide = mtWide();
    $('#reportsDrawer').classList.toggle('mt-narrow', !wide);
    if(rpView !== 'board' && wide){ box.innerHTML = ''; $('#rpStages').innerHTML = ''; return; }
    const q = (reportsSearchQuery || '').trim().toLowerCase();
    const match = r=> mtPass(r) && (!q || [rpTypeName(r), reportPlace(r), r.notes, r.createdBy, r.assignee].join(' ').toLowerCase().includes(q));
    const byNew = (a,b)=> String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    const open = reports.filter(r=> r.status === 'Open' && match(r)).sort((a,b)=> (b.urgent?1:0)-(a.urgent?1:0) || byNew(a,b));
    const prog = reports.filter(r=> r.status === 'In Progress' && match(r)).sort((a,b)=> (rpHasTask(a)?1:0)-(rpHasTask(b)?1:0) || (b.urgent?1:0)-(a.urgent?1:0) || byNew(a,b));
    const fixed = reports.filter(r=> r.status === 'Resolved' && (mtShowOld || !rpArchived(r)) && match(r)).sort((a,b)=> String(b.resolvedAt || '').localeCompare(String(a.resolvedAt || '')));
    const archived = reports.filter(rpArchived).length;
    renderMtSubLine();
    const col = (key, title, list, hint, extra)=> `<div class="mtb-col mtb-${key}"><div class="mtb-head"><b>${title}</b><span class="mtb-count">${list.length}</span>${hint ? `<span class="mtb-hint">${hint}</span>` : ''}${extra || ''}</div><div class="mtb-list" data-col="${key}">${list.map(r=> mtCardHtml(r, key)).join('') || '<div class="mtb-empty">Nothing here</div>'}</div></div>`;
    const stages = [['open','To decide',open],['prog','Being fixed',prog],['fixed','Fixed',fixed]];
    $('#rpStages').innerHTML = wide ? '' : stages.map(([k,l,list])=> `<button type="button" role="tab" data-mts="${k}" aria-selected="${mtStage === k}" class="${mtStage === k ? 'on' : ''}"><span class="mts-l">${l}</span> <b>${list.length}</b></button>`).join('');
    const colHtml = {
      open: ()=> col('open', 'Needs a decision', open, ''),
      prog: ()=> col('prog', 'Being fixed', prog, ''),
      fixed: ()=> col('fixed', 'Fixed', fixed, '', archived ? `<button type="button" class="mtb-arch mt4-old" data-mtb-old title="${mtShowOld ? 'Show only the last ' + RP_ARCHIVE_DAYS + ' days' : 'Also show jobs fixed more than ' + RP_ARCHIVE_DAYS + ' days ago'}">${mtShowOld ? 'Hide older' : 'Older · ' + archived}</button>` : `<span class="mtb-arch">last ${RP_ARCHIVE_DAYS} days</span>`)
    };
    box.innerHTML = wide ? colHtml.open() + colHtml.prog() + colHtml.fixed() + mtGlanceHtml() : colHtml[mtStage]();
    box.querySelectorAll('.mtb-th img').forEach(im=> im.addEventListener('error', ()=>{ const p = im.parentElement; p.classList.add('none'); p.innerHTML = RP_WRENCH; }));
    box.querySelectorAll('.mt4-strip img').forEach(im=> im.addEventListener('error', ()=> im.parentElement.remove()));
    mtSortables.forEach(x=>{ try{ x.destroy(); }catch(e){} }); mtSortables = [];
    if(typeof Sortable !== 'undefined'){
      box.querySelectorAll('.mtb-list').forEach(list=>{
        mtSortables.push(Sortable.create(list, { ...HOLD_DRAG, group:'mtboard', animation:150, filter:'.mtb-locked, .mtb-empty, button', preventOnFilter:false, draggable:'.mtb-card:not(.mtb-locked)',
          onEnd: ev=>{ const to = ev.to.dataset.col, from = ev.from.dataset.col, id = ev.item.dataset.id; if(to === from){ renderMtBoard(); return; } mtMove(id, to); } }));
      });
    }
  }
  function mtMove(id, to){
    const r = reports.find(x=> x.id === id); if(!r){ renderMtBoard(); return; }
    if(rpHasTask(r) && to !== 'fixed'){ showToast('This one is a task — it moves when the task is done or deleted.', true); renderMtBoard(); return; }
    if(rpHasTask(r)){ const tk = tasks.find(t=> t.id === r.linkedTaskId); if(tk && tk.status !== 'done') toggleDone(tk.id); else renderMtBoard(); return; }
    if(to === 'prog'){ askStartRepair(id); return; }
    if(to === 'open'){ r.status = 'Open'; delete r.assignee; r.resolvedAt = null; r.autoResolved = false; delete r.resolvedBy; touchReport(r, 'moved back to Open'); return; }
    if(to === 'fixed'){ r.status = 'Resolved'; r.resolvedAt = new Date().toISOString(); r.autoResolved = false; r.resolvedBy = 'Manager'; markResolvedSeen(r); touchReport(r, 'fixed'); showToast('Moved to Fixed.'); }
  }
  // ---- Maintenance summary + PDF (2026-10-28) ----
  function mtFmtSpan(days){ return days == null ? '—' : days < 1 ? Math.max(1, Math.round(days * 24)) + ' h' : (Math.round(days * 10) / 10) + (days < 1.05 ? ' day' : ' days'); }
  function renderMtSubLine(){
    const el = $('#rpSubLine'); if(!el) return;
    const open = reports.filter(r=> r.status === 'Open').length, prog = reports.filter(r=> r.status === 'In Progress').length;
    const fixed = reports.filter(r=> r.status === 'Resolved' && Date.parse(r.resolvedAt || '') >= Date.now() - 30 * 864e5).length;
    el.innerHTML = `<b>${open}</b> to decide · <b>${prog}</b> being fixed · <b>${fixed}</b> fixed in the last 30 days`;
  }
  let mtsPeriod = (()=>{ try{ const v = CWStore.getItem('mts-period'); return ['30','month','90','all'].includes(v) ? v : '30'; }catch(e){ return '30'; } })();
  function mtSummaryData(per){
    const now = new Date(); let from = null, label;
    if(per === 'month'){ from = new Date(now.getFullYear(), now.getMonth(), 1); label = now.toLocaleDateString(undefined, { month:'long', year:'numeric' }); }
    else if(per === '90'){ from = new Date(Date.now() - 90 * 864e5); label = 'Last 3 months'; }
    else if(per === 'all'){ label = 'All time'; }
    else { from = new Date(Date.now() - 30 * 864e5); label = 'Last 30 days'; }
    const t0 = from ? from.getTime() : -Infinity;
    const inP = iso=> { const t = Date.parse(iso || ''); return !!t && t >= t0; };
    const reported = reports.filter(r=> inP(r.createdAt));
    const fixed = reports.filter(r=> r.status === 'Resolved' && inP(r.resolvedAt)).sort((a,b)=> String(b.resolvedAt).localeCompare(String(a.resolvedAt)));
    const open = reports.filter(r=> r.status !== 'Resolved').sort((a,b)=> (b.urgent?1:0)-(a.urgent?1:0) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
    const spanOf = r=> { const a = Date.parse(r.createdAt || ''), b = Date.parse(r.resolvedAt || ''); return a && b && b >= a ? (b - a) / 864e5 : null; };
    const spans = fixed.map(spanOf).filter(x=> x != null);
    const avg = spans.length ? spans.reduce((x, y)=> x + y, 0) / spans.length : null;
    const group = (list, key)=>{ const m = new Map(); list.forEach(r=>{ const k = key(r); if(!k) return; m.set(k, (m.get(k) || 0) + 1); }); return [...m.entries()].map(([name, n])=> ({ name, n })).sort((a,b)=> b.n - a.n || a.name.localeCompare(b.name, undefined, { numeric:true })); };
    const byType = group(reported, rpTypeName).map(x=> Object.assign(x, { fixed: reported.filter(r=> rpTypeName(r) === x.name && r.status === 'Resolved').length }));
    return { label, from, reported, fixed, open, avg, spanOf,
      urgent: open.filter(r=> r.urgent).length,
      byType, byPlace: group(reported, reportPlace), byFixer: group(fixed, r=> r.resolvedBy || 'Manager') };
  }
  // Summary at a glance (2026-10-28, option 2 of mockup H6uUDyL2qRz2uqb5swTHdS): the spare space right of the board, wide screens only
  function mtGlanceHtml(){
    const D = mtSummaryData('30');
    const bars = (title, list)=>{ if(!list.length) return ''; const top = list[0].n || 1;
      return `<h4>${title}</h4>${list.slice(0, 3).map(x=> `<div class="mtg-bar"><span>${escapeHtml(x.name)}</span><i><em style="width:${Math.round(x.n / top * 100)}%"></em></i><b>${x.n}</b></div>`).join('')}`; };
    return `<aside class="mt-glance" aria-label="Last 30 days"><h4>Last 30 days</h4>
      <div class="mtg-tiles"><div><b>${D.reported.length}</b><span>reported</span></div><div><b class="ok">${D.fixed.length}</b><span>fixed</span></div><div><b class="${D.open.length ? 'bad' : ''}">${D.open.length}</b><span>still open</span></div><div><b>${mtFmtSpan(D.avg).replace(' days', ' d').replace(' day', ' d')}</b><span>avg to fix</span></div></div>
      ${bars('Most reported', D.byType)}${bars('By place', D.byPlace)}
      <button type="button" class="mtg-btn" data-mtg-sum>Full summary · PDF</button></aside>`;
  }
  function openMtSummary(){ renderMtSummary(); $('#mtSumModal').classList.add('open'); }
  function closeMtSummary(){ $('#mtSumModal').classList.remove('open'); }
  function renderMtSummary(){
    const D = mtSummaryData(mtsPeriod);
    BODY.querySelectorAll('#mtsPeriod [data-p]').forEach(b=> b.classList.toggle('on', b.dataset.p === mtsPeriod));
    $('#mtsSub').textContent = [ghFarmName, D.label].filter(Boolean).join(' · ');
    const tile = (v, l, cls)=> `<div class="mts-tile${cls ? ' ' + cls : ''}"><b>${v}</b><span>${l}</span></div>`;
    const bars = (title, list, max)=>{ if(!list.length) return ''; const top = list[0].n || 1;
      return `<section class="mts-sec"><h3>${title}</h3>${list.slice(0, max || 6).map(x=> `<div class="mts-bar"><span class="mts-bl">${escapeHtml(x.name)}</span><span class="mts-bt"><i style="width:${Math.round(x.n / top * 100)}%"></i></span><b>${x.n}</b></div>`).join('')}${list.length > (max || 6) ? `<div class="mts-more">and ${list.length - (max || 6)} more in the PDF</div>` : ''}</section>`; };
    const row = (r, right)=> `<div class="mts-row"><span class="mts-rt"><b>${escapeHtml(rpTypeName(r))}${r.urgent && r.status !== 'Resolved' ? ' <em class="mt4-urg">Urgent</em>' : ''}</b><small>${escapeHtml([reportPlace(r), r.notes].filter(Boolean).join(' · '))}</small></span><span class="mts-rr">${right}</span></div>`;
    const age = r=> { const d = rpAgeDays(r); return d == null ? '' : d < 1 ? 'today' : d + (d === 1 ? ' day' : ' days'); };
    $('#mtsContent').innerHTML = `<div class="mts-tiles">${tile(D.reported.length, 'reported')}${tile(D.fixed.length, 'fixed', 'ok')}${tile(D.open.length, 'still open now' + (D.urgent ? ` · ${D.urgent} urgent` : ''), D.open.length ? 'bad' : '')}${tile(mtFmtSpan(D.avg), 'average to fix')}</div>
      ${!D.reported.length && !D.fixed.length && !D.open.length ? '<p class="mts-empty">Nothing was reported or fixed in this period.</p>' : ''}
      <div class="mts-cols">${bars('Most reported', D.byType)}${bars('By place', D.byPlace)}${bars('Fixed by', D.byFixer)}</div>
      ${D.open.length ? `<section class="mts-sec"><h3>Still to fix · ${D.open.length}</h3>${D.open.slice(0, 8).map(r=> row(r, `${escapeHtml(r.status === 'Open' ? 'To decide' : 'Being fixed')} · ${escapeHtml(age(r))}`)).join('')}${D.open.length > 8 ? `<div class="mts-more">and ${D.open.length - 8} more in the PDF</div>` : ''}</section>` : ''}
      ${D.fixed.length ? `<section class="mts-sec"><h3>Fixed · ${D.fixed.length}</h3>${D.fixed.slice(0, 8).map(r=> row(r, escapeHtml(['by ' + (r.resolvedBy || 'Manager'), rpShortDate(r.resolvedAt)].join(' · ')))).join('')}${D.fixed.length > 8 ? `<div class="mts-more">and ${D.fixed.length - 8} more in the PDF</div>` : ''}</section>` : ''}`;
  }
  function mtSummaryPdf(){
    try{
      if(!window.jspdf){ showToast('PDF library failed to load — check your connection.', true); return; }
      const D = mtSummaryData(mtsPeriod);
      const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit:'pt', format:'a4' });
      const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 40, CW = W - M * 2;
      const C = { ink:'#1F2328', muted:'#6B6F76', line:'#E4E0D6', amber:'#E0A339', brown:'#8A5A12', soft:'#F7F4EC', red:'#C8433A', green:'#2E8B5E' };
      const col = h=> hexToRgbArr(h);
      let y = 0, page = 1;
      const foot = ()=>{ doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.setTextColor(...col(C.muted)); doc.text(`${ghFarmName || 'Farm'} · Maintenance summary · ${D.label}`, M, H - 24); doc.text('Page ' + page, W - M, H - 24, { align:'right' }); };
      const newPage = ()=>{ foot(); doc.addPage(); page++; y = 50; };
      const need = h=>{ if(y + h > H - 50) { newPage(); return true; } return false; };
      const fit = (t, w)=>{ t = String(t == null ? '' : t); if(doc.getTextWidth(t) <= w) return t; while(t.length > 1 && doc.getTextWidth(t + '…') > w) t = t.slice(0, -1); return t + '…'; };
      // header
      doc.setFillColor(...col(C.amber)); doc.rect(0, 0, W, 8, 'F');
      y = 52; doc.setFont('helvetica','bold'); doc.setFontSize(22); doc.setTextColor(...col(C.ink)); doc.text('Maintenance summary', M, y);
      y += 20; doc.setFont('helvetica','normal'); doc.setFontSize(11); doc.setTextColor(...col(C.brown));
      doc.text([ghFarmName, D.label + (D.from ? ' (' + D.from.toLocaleDateString(undefined, { day:'numeric', month:'short', year:'numeric' }) + ' – ' + new Date().toLocaleDateString(undefined, { day:'numeric', month:'short', year:'numeric' }) + ')' : '')].filter(Boolean).join(' · '), M, y);
      doc.setFontSize(9); doc.setTextColor(...col(C.muted)); doc.text('Made ' + fmtDateTime12(new Date(), { day:'numeric', month:'short', year:'numeric' }), W - M, y, { align:'right' });
      y += 22;
      // tiles
      const tiles = [[String(D.reported.length), 'Reported', C.ink], [String(D.fixed.length), 'Fixed', C.green], [String(D.open.length), 'Still open now' + (D.urgent ? ` (${D.urgent} urgent)` : ''), D.open.length ? C.red : C.ink], [mtFmtSpan(D.avg), 'Average to fix', C.ink]];
      const tw = (CW - 3 * 10) / 4;
      tiles.forEach(([v, l, c], i)=>{ const x = M + i * (tw + 10); doc.setFillColor(...col(C.soft)); doc.roundedRect(x, y, tw, 58, 6, 6, 'F');
        doc.setFont('helvetica','bold'); doc.setFontSize(20); doc.setTextColor(...col(c)); doc.text(v, x + 12, y + 28);
        doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(...col(C.muted)); doc.text(fit(l, tw - 20), x + 12, y + 45); });
      y += 82;
      const title = t=>{ need(40); doc.setFont('helvetica','bold'); doc.setFontSize(12.5); doc.setTextColor(...col(C.ink)); doc.text(t, M, y); y += 8; doc.setDrawColor(...col(C.amber)); doc.setLineWidth(1.2); doc.line(M, y, M + 28, y); y += 16; };
      // table: cols = [{h, w, al}] widths as fractions of CW
      const table = (cols, rows)=>{
        const xs = []; let x = M; cols.forEach(c=>{ xs.push(x); x += c.w * CW; });
        const head = ()=>{ doc.setFont('helvetica','bold'); doc.setFontSize(8.5); doc.setTextColor(...col(C.muted)); cols.forEach((c, i)=> doc.text(c.h.toUpperCase(), c.al === 'r' ? xs[i] + c.w * CW - 6 : xs[i] + 6, y, c.al === 'r' ? { align:'right' } : undefined)); y += 6; doc.setDrawColor(...col(C.line)); doc.setLineWidth(.7); doc.line(M, y, M + CW, y); y += 13; };
        head();
        rows.forEach((r, ri)=>{
          if(need(20)) head();
          if(ri % 2){ doc.setFillColor(...col(C.soft)); doc.rect(M, y - 11, CW, 18, 'F'); }
          r.forEach((v, i)=>{ const c = cols[i]; const cell = typeof v === 'object' && v ? v : { t: v };
            doc.setFont('helvetica', cell.b ? 'bold' : 'normal'); doc.setFontSize(9.5); doc.setTextColor(...col(cell.c || C.ink));
            const t = fit(cell.t, c.w * CW - 12); doc.text(t, c.al === 'r' ? xs[i] + c.w * CW - 6 : xs[i] + 6, y, c.al === 'r' ? { align:'right' } : undefined); });
          y += 18; });
        y += 14;
      };
      const short = iso=> iso ? new Date(iso).toLocaleDateString(undefined, { day:'numeric', month:'short' }) : '';
      if(D.byType.length){ title('Most reported problems'); table([{h:'Problem',w:.52},{h:'Reported',w:.16,al:'r'},{h:'Fixed',w:.16,al:'r'},{h:'Still open',w:.16,al:'r'}], D.byType.map(x=> [{ t:x.name, b:true }, x.n, x.fixed, x.n - x.fixed || '—'])); }
      if(D.byPlace.length || D.byFixer.length){
        const half = (CW - 20) / 2, y0 = y;
        title('By place');
        const mini = (list, x0)=>{ let yy = y; list.slice(0, 12).forEach((x, i)=>{ if(i % 2){ doc.setFillColor(...col(C.soft)); doc.rect(x0, yy - 11, half, 18, 'F'); } doc.setFont('helvetica','normal'); doc.setFontSize(9.5); doc.setTextColor(...col(C.ink)); doc.text(fit(x.name, half - 50), x0 + 6, yy); doc.setFont('helvetica','bold'); doc.text(String(x.n), x0 + half - 6, yy, { align:'right' }); yy += 18; }); return yy; };
        need(18 * Math.min(12, Math.max(D.byPlace.length, D.byFixer.length)) + 10);
        const yA = mini(D.byPlace, M);
        doc.setFont('helvetica','bold'); doc.setFontSize(12.5); doc.setTextColor(...col(C.ink)); doc.text('Fixed by', M + half + 20, y - 24); doc.setDrawColor(...col(C.amber)); doc.setLineWidth(1.2); doc.line(M + half + 20, y - 16, M + half + 48, y - 16);
        const yB = D.byFixer.length ? mini(D.byFixer, M + half + 20) : (doc.setFont('helvetica','normal'), doc.setFontSize(9.5), doc.setTextColor(...col(C.muted)), doc.text('Nothing fixed in this period', M + half + 26, y), y + 18);
        y = Math.max(yA, yB) + 14;
      }
      if(D.open.length){ title(`Still to fix · ${D.open.length}`);
        table([{h:'Problem',w:.2},{h:'Place',w:.1},{h:'Note',w:.26},{h:'Reported',w:.17},{h:'Status',w:.18},{h:'Age',w:.09,al:'r'}],
          D.open.map(r=>{ const d = rpAgeDays(r); return [{ t: rpTypeName(r) + (r.urgent ? ' (urgent)' : ''), b:true, c: r.urgent ? C.red : C.ink }, reportPlace(r), r.notes || '', [short(r.createdAt), r.createdBy].filter(Boolean).join(' · '), r.status === 'Open' ? 'To decide' : (r.assignee ? 'Fixing: ' + r.assignee : 'Being fixed'), d == null ? '' : d < 1 ? 'today' : d + ' d']; })); }
      if(D.fixed.length){ title(`Fixed · ${D.fixed.length}`);
        table([{h:'Problem',w:.2},{h:'Place',w:.1},{h:'Note',w:.25},{h:'Reported',w:.1},{h:'Fixed',w:.23},{h:'Took',w:.12,al:'r'}],
          D.fixed.map(r=> [{ t: rpTypeName(r), b:true }, reportPlace(r), r.notes || '', short(r.createdAt), [short(r.resolvedAt), r.resolvedBy].filter(Boolean).join(' · '), mtFmtSpan(D.spanOf(r))])); }
      if(!D.reported.length && !D.fixed.length && !D.open.length){ doc.setFont('helvetica','normal'); doc.setFontSize(11); doc.setTextColor(...col(C.muted)); doc.text('Nothing was reported or fixed in this period.', M, y); }
      foot();
      doc.save(`Maintenance-summary-${String(ghFarmName || 'farm').replace(/[^\w-]+/g, '-')}-${dateKey(new Date())}.pdf`);
      showToast('PDF downloaded.');
    }catch(e){ console.error(e); showToast('Could not make the PDF: ' + e.message, true); }
  }
  let srReportId = null;
  function askStartRepair(id){
    const r = reports.find(x=> x.id === id); if(!r) return;
    srReportId = id;
    $('#srTitle').textContent = isRepairInProgress(r) ? 'Who is on this repair?' : 'Start repair';
    $('#srSub').textContent = `${rpTypeName(r)} · ${reportPlace(r)}`;
    $('#srWhoInput').value = r.assignee || '';
    $('#srStartBtn').textContent = isRepairInProgress(r) ? 'Save' : 'Start repair';
    try{ refreshAssigneeDatalist(); }catch(e){}
    $('#startRepairModal').classList.add('open');
    setTimeout(()=> $('#srWhoInput').focus(), 120);
  }
  function closeStartRepair(){ $('#startRepairModal').classList.remove('open'); srReportId = null; renderMtBoard(); }
  // Re-render without wiping a note the manager is typing
  function renderReportsView(){
    if(!$('#reportsDrawer').classList.contains('open')) return;
    renderReportsSummary();
    renderReportsList();
    renderMtBoard();
    const ae = document.activeElement;
    if(!(ae && ae.tagName === 'TEXTAREA' && ae.closest('#rpDetail'))) renderReportDetail();
  }
  function openReportsDrawer(selectId){
    currentReportId = selectId || null;
    if(selectId) markReportSeen(selectId);
    openDrawer('#reportsDrawer');
    $('#scrim').classList.remove('show');   // a page, not a pop-up
    BODY.classList.add('mt-open');
    renderReportsView();
  }
  function openReportDetailModal(id){
    if(!reports.some(x => x.id === id)) return;
    if(!$('#reportsDrawer').classList.contains('open')){ openReportsDrawer(id); return; }
    currentReportId = id;
    markReportSeen(id);
    renderReportsView();
    const sc = $('#rpDetail .rpd-scroll'); if(sc) sc.scrollTop = 0;
  }
  $('#rpdBackdrop').addEventListener('click', ()=> closeReportDetailOnly());
  function closeReportDetailOnly(){
    currentReportId = null;
    renderReportsView();
  }
  function touchReport(r, what){
    r.updatedAt = new Date().toISOString();
    addHistory('Report updated', `${rpLabel(r)}: ${what}`);
    scheduleReportsPush();
    renderAll();
  }
  function setReportStatus(id, status){
    const r = reports.find(x => x.id === id);
    if(!r || r.status === status) return;
    const old = r.status;
    r.status = status;
    r.resolvedAt = status === 'Resolved' ? new Date().toISOString() : null;
    r.autoResolved = false;
    if(status === 'Resolved') markResolvedSeen(r); else delete r.resolvedBy;
    touchReport(r, `status: ${old} → ${status}`);
    showToast(`Report ${RP_STATUS_LABEL[status].toLowerCase()}.`);
  }
  function setReportUrgent(id, urgent){
    const r = reports.find(x => x.id === id);
    if(!r || !!r.urgent === urgent) return;
    r.urgent = urgent;
    touchReport(r, urgent ? 'marked urgent' : 'marked normal priority');
  }
  function saveReportNote(id, field, value){
    const r = reports.find(x => x.id === id);
    if(!r) return;
    value = (value || '').trim();
    if((r[field] || '') === value) return;
    r[field] = value;
    r.updatedAt = new Date().toISOString();
    addHistory('Report updated', `${rpLabel(r)}: notes updated`);
    scheduleReportsPush();
    const s = $('#rpdSaved'); if(s){ s.textContent = '✓ Saved'; clearTimeout(saveReportNote._t); saveReportNote._t = setTimeout(()=>{ if($('#rpdSaved')) $('#rpdSaved').textContent = ''; }, 2000); }
  }
  function deleteReportConfirmed(id){
    const r = reports.find(x => x.id === id);
    if(!r) return;
    if(r.linkedTaskId){
      const t = tasks.find(x => x.id === r.linkedTaskId);
      if(t){
        t.linkedReportId = null;
        persist();
      }
    }
    // Remove its photo from the photo server too (best effort)
    (r.photoUrls || []).forEach(u=>{ if(FarmSync.SERVER && u.startsWith(FarmSync.SERVER + '/photo/')) fetch(u, { method:'DELETE' }).catch(()=>{}); });
    reports = reports.filter(x => x.id !== id);
    deletedReportIds.add(id);
    saveDeletedReportIds();
    addHistory('Report deleted', `${rpLabel(r)} deleted`);
    scheduleReportsPush();
    currentReportId = null;
    renderAll();
    showToast('Report deleted.');
  }
  function escapeHtmlAttr(s){ return escapeHtml(s); }

  function rpLabel(r){ return `${rpTypeName(r)} · ${reportPlace(r)}`; }
  // ===== Maintenance v2 (2026-10-11): reports are the jobs =====
  // A report goes one of three ways: a task (one-off clean-up job, photo on the task), a repair job
  // (Maintenance board: Open → In progress → Fixed, worked through the "Check maintenance" task),
  // or just logged (stays Open). Each problem type has a default way; feed spills and biosecurity are tasks.
  const RP_TASK_KINDS = ['feedSpill','biosecurity'];
  const RP_ARCHIVE_DAYS = 30;
  function ptRoute(p){ if(!p) return 'repair'; if(p.rt === 'task' || p.rt === 'repair') return p.rt; return RP_TASK_KINDS.includes(p.k) ? 'task' : 'repair'; }
  function typeRoute(name){
    const n = String(name || '').replace(/^Other\s*—\s*/i, '').trim().toLowerCase();
    const p = problemTypes().find(x=> String(x.name || '').trim().toLowerCase() === n);
    return p ? ptRoute(p) : 'repair';
  }
  function rpHasTask(r){ return !!(r && r.linkedTaskId && tasks.some(t=> t.id === r.linkedTaskId)); }
  function isRepairInProgress(r){ return !!r && r.status === 'In Progress' && !rpHasTask(r); }
  function repairsInProgress(){ return reports.filter(isRepairInProgress); }
  function rpArchived(r){ return r.status === 'Resolved' && r.resolvedAt && (Date.now() - new Date(r.resolvedAt).getTime()) > RP_ARCHIVE_DAYS * 86400000; }
  // One-off move to maintenance v2 (runs once per farm, after both files are in):
  // open tasks ticked "Maintenance" with no report become repair jobs In progress (keeping who);
  // every other task drops the old maintenance mark (report tasks stay normal tasks with their photo).
  function migrateMaintV2(){
    if(!ghFarmName || settings.mtV2) return;
    let made = 0, cleared = 0;
    const keep = [];
    tasks.forEach(t=>{
      if(t.cat !== 'maintenance'){ keep.push(t); return; }
      if(!t.linkedReportId && t.status !== 'done'){
        const now = new Date().toISOString();
        const id = 'rpt-' + (crypto.randomUUID ? crypto.randomUUID() : (Date.now() + '-' + Math.random().toString(16).slice(2)));
        reports.unshift({ id, code: `${nrFarmSlug()}-rpt-mt${(made + 1)}`, createdAt: t.createdAt ? new Date(t.createdAt).toISOString() : now, createdBy: 'Manager',
          shed: '', location: '', problemType: t.name, notes: t.notes || '', photoUrls: [], status: 'In Progress', route: 'repair',
          assignee: (t.assignees || [])[0] || '', startedAt: now, urgent: t.priority === 'high', updatedAt: now, resolvedAt: null, managerNotes: '', resolutionNotes: '' });
        made++;
        return;   // the task itself goes: the job now lives on the Maintenance board
      }
      delete t.cat; cleared++; keep.push(t);
    });
    settings.mtV2 = 1;
    if(made){ tasks = keep; addHistory('Maintenance moved', `${made} maintenance task${made === 1 ? '' : 's'} moved to the Maintenance board (In progress)`); scheduleReportsPush(); }
    persist(); renderAll();
    if(made) showToast(`${made} maintenance job${made === 1 ? '' : 's'} moved to the Maintenance board.`);
  }
  function startRepair(id, who){
    const r = reports.find(x=> x.id === id); if(!r) return;
    r.status = 'In Progress'; r.route = 'repair'; r.assignee = String(who || '').trim(); r.startedAt = new Date().toISOString();
    r.autoResolved = false; r.resolvedAt = null; delete r.resolvedBy;
    touchReport(r, `repair started${r.assignee ? ' — ' + r.assignee : ''}`);
    showToast(`On the Maintenance board${r.assignee ? ' · ' + r.assignee : ''}. Workers see it in “Check maintenance”.`);
  }
  function rpTypeName(r){ return String((r && r.problemType) || 'Report').replace(/^Other\s*—\s*/i, '').trim() || 'Report'; }
  function reportPlace(r){ return r.shed ? `Shed ${r.shed}` : (r.location || 'Around the farm'); }
  // A report whose converted task no longer exists goes back to Open (unless the manager resolved it by hand).
  function reopenReportsWithoutTask(){
    let changed = false;
    reports.forEach(r=>{
      if(!r.linkedTaskId || tasks.some(t=> t.id === r.linkedTaskId)) return;
      r.linkedTaskId = null;
      if(!(r.status === 'Resolved' && !r.autoResolved)){ r.status = 'Open'; r.resolvedAt = null; r.autoResolved = false; }
      r.updatedAt = new Date().toISOString();
      addHistory('Report reopened', `${rpLabel(r)} is Open again: its task was deleted`);
      changed = true;
    });
    if(changed) scheduleReportsPush();
    return changed;
  }
  // "Assign as task": the New task form opens filled in from the report (no day = Backlog).
  // Nothing is created until Add task; then the task and report are linked.
  var pendingReportTask = null, prepTaskReturn = false;   // prepTaskReturn: made from Shed prep → go back there after saving
  function openAssignTaskFromReport(reportId){
    const r = reports.find(x => x.id === reportId);
    if(!r) return;
    if(r.linkedTaskId && tasks.some(t => t.id === r.linkedTaskId)){ showToast('This report already has a linked task.'); return; }
    closeOverlays();
    openCreateTaskModal(null);
    pendingReportTask = r.id;
    $('#editTaskModalTitle').textContent = 'New task from a report';
    $('#editTaskNameInput').value = `Fix ${rpTypeName(r)} — ${reportPlace(r)}`.slice(0, Number($('#editTaskNameInput').maxLength) > 0 ? Number($('#editTaskNameInput').maxLength) : 200);
    updateCharCount($('#editTaskNameInput'), $('#editTaskNameCharCount'));
    $('#editTaskNotesInput').value = `${r.createdBy ? 'Reported by ' + r.createdBy : 'From a report'}${r.notes ? '\n' + r.notes : ''}`.trim();
    $('#editTaskPriorityInput').checked = true;
    $('#editTaskDateInput').value = '';
    $('#editTaskCreateOnlyRow').style.display = 'none';   // not a frequent task
    $('#editTaskFrequentBox').checked = false;
  }
  function linkTaskToReport(t, reportId){
    const r = reports.find(x => x.id === reportId);
    if(!r || !t) return;
    t.linkedReportId = r.id;
    delete t.cat;
    r.linkedTaskId = t.id; r.route = 'task'; delete r.assignee;
    r.status = 'In Progress';
    r.autoResolved = false;
    r.updatedAt = new Date().toISOString();
    addHistory('Report converted', `${rpLabel(r)} → task "${t.name}"`);
    scheduleReportsPush();
  }
  function convertReportToTask(reportId){
    const r = reports.find(x => x.id === reportId);
    if(!r) return;
    if(r.linkedTaskId){
      showToast('This report already has a linked task.');
      return;
    }
    const taskName = `Fix ${r.problemType} — ${reportPlace(r)}`;
    const noteText = `${r.createdBy ? 'Reported by ' + r.createdBy : 'From a report'}${r.notes ? '\n' + r.notes : ''}`.trim();
    // Goes to the Backlog so the manager can schedule it.
    const t = addTask(taskName, guessIcon(taskName), null, {
      priority: 'high',
      cat: 'maintenance',
      linkedReportId: r.id,
      notes: noteText
    });
    r.linkedTaskId = t.id;
    r.status = 'In Progress';
    r.autoResolved = false;
    r.updatedAt = new Date().toISOString();
    addHistory('Report converted', `${rpLabel(r)} → task "${taskName}"`);
    persist();
    scheduleReportsPush();
    renderAll();
    openReportDetailModal(reportId);
    showToast('Task added to Backlog. Report set to In Progress.');
  }
  // ---------- END REPORTS MODULE ----------

  function generateReport(opts){
    opts = opts || {type:'all'};
    try{
      if(!window.jspdf){ showToast('PDF library failed to load — check your connection.', true); return; }
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({unit:'pt', format:'a4'});
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const marginX = 40;
      let y = 54;
      function ensureSpace(h){ if(y + h > pageHeight - 50){ doc.addPage(); y = 50; } }
      function heading(text, size){
        ensureSpace(size*1.6);
        doc.setFont('helvetica','bold'); doc.setFontSize(size); doc.setTextColor(...hexToRgbArr('#000000'));
        doc.text(text, marginX, y); y += size*1.5;
      }
      function body(text, size, hex){
        const lines = doc.splitTextToSize(text, pageWidth - marginX*2);
        doc.setFont('helvetica','normal'); doc.setFontSize(size||10.5); doc.setTextColor(...hexToRgbArr(hex||'#000000'));
        lines.forEach(l=>{ ensureSpace(14); doc.text(l, marginX, y); y+=14; });
      }
      function rule(){ ensureSpace(10); doc.setDrawColor(...hexToRgbArr('#E4E4E4')); doc.line(marginX, y, pageWidth-marginX, y); y += 16; }
      function dateSubheading(text){
        ensureSpace(18);
        doc.setFont('helvetica','bold'); doc.setFontSize(11); doc.setTextColor(...hexToRgbArr('#B97A1D'));
        doc.text(text, marginX, y); y += 15;
      }
      let scopedBatch = null, rangeStart = null, rangeEnd = null, titleText = (farmLabel() || 'Cluckwise') + ' — Farm Report', subtitleText = null;
      if(opts.type==='batch' && opts.batchNumber){
        scopedBatch = batches.find(b=>b.number===opts.batchNumber) || null;
        if(scopedBatch){
          rangeStart = scopedBatch.start; rangeEnd = scopedBatch.end;
          titleText = `${farmLabel() || 'Cluckwise'} — Batch #${scopedBatch.number} Report`;
          subtitleText = `Batch window: ${formatFull(scopedBatch.start)} – ${formatFull(scopedBatch.end)}`;
        }
      } else if(opts.type==='range' && opts.start && opts.end){
        rangeStart = opts.start; rangeEnd = opts.end;
        titleText = (farmLabel() || 'Cluckwise') + ' — Task Report';
        subtitleText = `Date range: ${formatFull(rangeStart)} – ${formatFull(rangeEnd)}`;
      }
      const inScope = (t)=>{
        if(!rangeStart) return true;
        if(!t.date) return false;
        return t.date>=rangeStart && t.date<=rangeEnd;
      };
      const eventsInScope = scopedBatch
        ? events.filter(e=> e.batchNumber===scopedBatch.number || (!e.batchNumber && e.date>=rangeStart && e.date<=rangeEnd))
        : (rangeStart ? events.filter(e=> e.date>=rangeStart && e.date<=rangeEnd) : events);
      const scopedTasks = tasks.filter(inScope);
      if(opts.checklistOnly){
        doc.setFillColor(...hexToRgbArr('#FFB22C')); doc.rect(0,0,pageWidth,10,'F');
        y = 60;
        doc.setFont('helvetica','bold'); doc.setFontSize(24); doc.setTextColor(...hexToRgbArr('#000000'));
        doc.text('Task Checklist', pageWidth/2, y, {align:'center'});
        y += 22;
        if(subtitleText){
          doc.setFont('helvetica','normal'); doc.setFontSize(11.5); doc.setTextColor(...hexToRgbArr('#854836'));
          doc.text(subtitleText, pageWidth/2, y, {align:'center'});
          y += 16;
        }
        doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(...hexToRgbArr('#9A9A9A'));
        doc.text(`Printed ${new Date().toLocaleDateString()}`, pageWidth/2, y, {align:'center'});
        y += 16;
        doc.setDrawColor(...hexToRgbArr('#000000')); doc.setLineWidth(1.3);
        doc.line(marginX, y, pageWidth-marginX, y);
        y += 26;
        const checklistTasks = scopedTasks.slice().sort((a,b)=> (a.date||'9999-99-99').localeCompare(b.date||'9999-99-99'));
        if(checklistTasks.length===0){
          doc.setFont('helvetica','normal'); doc.setFontSize(11); doc.setTextColor(...hexToRgbArr('#6E6E6E'));
          doc.text('No tasks in this scope.', pageWidth/2, y, {align:'center'});
        } else {
          let last=null, rowIndex=0;
          checklistTasks.forEach(t=>{
            const label = t.date ? formatFull(t.date) : 'Backlog (unscheduled)';
            if(label!==last){
              ensureSpace(30);
              y += 6;
              doc.setFont('helvetica','bold'); doc.setFontSize(11.5); doc.setTextColor(...hexToRgbArr('#B97A1D'));
              doc.text(label.toUpperCase(), marginX, y);
              y += 8;
              doc.setDrawColor(...hexToRgbArr('#E4E4E4')); doc.setLineWidth(0.7);
              doc.line(marginX, y, pageWidth-marginX, y);
              y += 18;
              last = label; rowIndex = 0;
            }
            ensureSpace(26);
            if(rowIndex % 2 === 1){
              doc.setFillColor(...hexToRgbArr('#F7F7F7'));
              doc.rect(marginX-6, y-15, (pageWidth-marginX*2)+12, 24, 'F');
            }
            doc.setDrawColor(...hexToRgbArr('#000000')); doc.setLineWidth(1);
            doc.rect(marginX, y-10, 14, 14);
            if(t.status==='done'){
              doc.line(marginX, y-10, marginX+14, y+4);
              doc.line(marginX, y+4, marginX+14, y-10);
            }
            doc.setFont('helvetica','normal'); doc.setFontSize(12); doc.setTextColor(...hexToRgbArr('#000000'));
            doc.text(t.name, marginX+24, y);
            y += 26;
            rowIndex++;
          });
        }
        ensureSpace(60);
        y += 24;
        doc.setDrawColor(...hexToRgbArr('#000000')); doc.setLineWidth(0.8);
        doc.line(marginX, y, marginX+170, y);
        doc.line(pageWidth-marginX-170, y, pageWidth-marginX, y);
        doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(...hexToRgbArr('#6E6E6E'));
        doc.text('Checked by', marginX, y+13);
        doc.text('Date', pageWidth-marginX-170, y+13);
        const pageCountCk = doc.internal.getNumberOfPages();
        for(let i=1;i<=pageCountCk;i++){
          doc.setPage(i);
          doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(...hexToRgbArr('#6E6E6E'));
          doc.text('Made with Cluckwise', marginX, pageHeight-24);
          doc.text(`Page ${i} of ${pageCountCk}`, pageWidth-marginX-60, pageHeight-24);
        }
        const suffixCk = scopedBatch ? `-Batch-${scopedBatch.number}` : (rangeStart ? `-${rangeStart}_to_${rangeEnd}` : '');
        doc.save(`Cluckwise-Checklist${suffixCk}-${dateKey(new Date())}.pdf`);
        showToast('Checklist downloaded.');
        return;
      }
      doc.setFillColor(...hexToRgbArr('#FFB22C')); doc.rect(0,0,pageWidth,8,'F');
      heading(titleText, 18);
      if(subtitleText) body(subtitleText, 10.5, '#B97A1D');
      body(`Generated ${new Date().toLocaleString()}`, 10, '#6E6E6E');
      y += 4; rule();
      const completed = scopedTasks.filter(t=>t.status==='done').length;
      const open = scopedTasks.length - completed;
      heading('Summary', 13);
      body(`Total tasks: ${scopedTasks.length}   •   Completed: ${completed}   •   Open/Scheduled: ${open}`);
      if(!rangeStart) body(`Active batches: ${batches.length}   •   Events/Audits: ${events.length}`);
      y += 4; rule();
      heading('Completed Tasks', 13);
      const doneTasks = scopedTasks.filter(t=>t.status==='done' && t.date).sort((a,b)=> a.date.localeCompare(b.date));
      if(doneTasks.length===0) body('No completed tasks recorded yet.');
      else{
        let last=null;
        doneTasks.forEach(t=>{
          if(t.date!==last){ dateSubheading(formatFull(t.date)); last=t.date; }
          body(`• ${t.name}`, 10.5);
        });
      }
      y += 4; rule();
      heading('Open & Scheduled Tasks', 13);
      const openTasks = scopedTasks.filter(t=>t.status!=='done').sort((a,b)=> (a.date||'9999-99-99').localeCompare(b.date||'9999-99-99'));
      if(openTasks.length===0) body('No open tasks.');
      else{
        let last=null;
        openTasks.forEach(t=>{
          const label = t.date ? formatFull(t.date) : 'Backlog (unscheduled)';
          if(label!==last){ dateSubheading(label); last=label; }
          body(`• ${t.name}`, 10.5);
        });
      }
      y += 4; rule();
      if(scopedBatch){
        heading('Batch', 13);
        doc.setFillColor(...hexToRgbArr(colorForBatchNumber(scopedBatch.number)));
        doc.rect(marginX, y-9, 10, 10, 'F');
        doc.setFont('helvetica','normal'); doc.setFontSize(10.5); doc.setTextColor(...hexToRgbArr('#000000'));
        doc.text(`Batch #${scopedBatch.number}:  ${formatFull(scopedBatch.start)} – ${formatFull(scopedBatch.end)}`, marginX+16, y);
        y += 16;
      } else if(!rangeStart){
        heading('Batches', 13);
        if(batches.length===0) body('No batches recorded.');
        else batches.slice().sort((a,b)=>a.start.localeCompare(b.start)).forEach(b=>{
          ensureSpace(16);
          doc.setFillColor(...hexToRgbArr(colorForBatchNumber(b.number)));
          doc.rect(marginX, y-9, 10, 10, 'F');
          doc.setFont('helvetica','normal'); doc.setFontSize(10.5); doc.setTextColor(...hexToRgbArr('#000000'));
          doc.text(`Batch #${b.number}:  ${formatFull(b.start)} – ${formatFull(b.end)}`, marginX+16, y);
          y += 16;
        });
        y += 4; rule();
      }
      heading('Events & Audits', 13);
      if(eventsInScope.length===0) body('No events recorded.');
      else eventsInScope.slice().sort((a,b)=>a.date.localeCompare(b.date)).forEach(ev=>{
        const cs = addDaysStr(ev.date,-7), ce = addDaysStr(ev.date,-1);
        body(`${ev.name}${ev.batchNumber ? ` (Batch #${ev.batchNumber})` : ''} — ${formatFull(ev.date)}  (prep week: ${formatFull(cs)} – ${formatFull(ce)})`, 10.5);
      });
      const pageCount = doc.internal.getNumberOfPages();
      for(let i=1;i<=pageCount;i++){
        doc.setPage(i);
        doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(...hexToRgbArr('#6E6E6E'));
        doc.text('Made with Cluckwise', marginX, pageHeight-24);
        doc.text(`Page ${i} of ${pageCount}`, pageWidth-marginX-60, pageHeight-24);
      }
      const suffix = scopedBatch ? `-Batch-${scopedBatch.number}` : (rangeStart ? `-${rangeStart}_to_${rangeEnd}` : '');
      doc.save(`Cluckwise-Report${suffix}-${dateKey(new Date())}.pdf`);
      showToast('Report downloaded.');
    }catch(e){
      console.error(e);
      showToast('Could not generate the report — please try again.', true);
    }
  }

  function exportTasksCSV(opts){
    let scopedBatch = null, rangeStart = null, rangeEnd = null;
    if(opts.type==='batch' && opts.batchNumber){
      scopedBatch = batches.find(b=>b.number===opts.batchNumber) || null;
      if(scopedBatch){ rangeStart = scopedBatch.start; rangeEnd = scopedBatch.end; }
    } else if(opts.type==='range' && opts.start && opts.end){
      rangeStart = opts.start; rangeEnd = opts.end;
    }
    const inScope = (t)=>{
      if(!rangeStart) return true;
      if(!t.date) return false;
      return t.date>=rangeStart && t.date<=rangeEnd;
    };
    const scopedTasks = tasks.filter(inScope).sort((a,b)=> (a.date||'').localeCompare(b.date||''));
    const escapeCsv = (val)=>{
      const s = (val===null || val===undefined) ? '' : String(val);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g,'""') + '"' : s;
    };
    const headers = ['Date','Task','Status','Priority','Assignees','Notes','Batch'];
    const rows = scopedTasks.map(t=>{
      const activeBatch = taskBatch(t);
      return [
        t.date ? formatFull(t.date) : 'Backlog',
        t.name,
        t.status==='done' ? 'Done' : 'Open',
        t.priority==='high' ? 'High' : 'Normal',
        (t.assignees||[]).join('; '),
        t.notes || '',
        activeBatch ? '#'+activeBatch.number : ''
      ].map(escapeCsv).join(',');
    });
    const csvContent = [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], {type:'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const suffix = scopedBatch ? `-Batch-${scopedBatch.number}` : (rangeStart ? `-${rangeStart}_to_${rangeEnd}` : '');
    a.href = url;
    a.download = `Cluckwise-Tasks${suffix}-${dateKey(new Date())}.csv`;
    BODY.appendChild(a);
    a.click();
    BODY.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`CSV exported — ${scopedTasks.length} task(s).`);
  }

  function refreshOverdueList(){
    const todayKey = dateKey(new Date());
    const overdue = tasks.filter(t=> t.status!=='done' && t.date && t.date < todayKey);
    const list = $('#overdueList');
    list.innerHTML = '';
    renderIssueNotifications();
    $('#overdueCount').textContent = overdue.length;
    $('#overdueIntroLine').style.display = overdue.length ? '' : 'none';
    const moveBtn = $('#moveOverdueToTodayBtn');
    if(moveBtn) moveBtn.style.display = overdue.length===0 ? 'none' : 'block';
    if(overdue.length===0){ list.innerHTML = '<div class="empty-note">No past-due tasks — nice work.</div>'; return; }
    overdue.sort((a,b)=>a.date.localeCompare(b.date)).forEach(t=>{
      const wrap = document.createElement('div');
      const label = document.createElement('div');
      label.style.cssText = 'font-size:11px;color:var(--danger);font-weight:700;margin-bottom:3px;';
      label.textContent = formatFull(t.date);
      wrap.appendChild(label);
      wrap.appendChild(buildTaskCard(t));
      list.appendChild(wrap);
    });
  }
  function transferOverdueToToday(){
    const todayKey = dateKey(new Date());
    const overdue = tasks.filter(t=> t.status!=='done' && t.date && t.date < todayKey);
    if(overdue.length===0) return 0;
    const undoSnap = captureUndo();
    overdue.forEach(t=>{ t.date = todayKey; });
    addHistory('Overdue tasks transferred', `${overdue.length} overdue task(s) moved to today (${formatFull(todayKey)})`);
    persist(); renderAll();
    offerUndo(`Moved ${overdue.length} overdue task(s) to today`, undoSnap);
    return overdue.length;
  }
  function issueCounts(){
    const active = reports.filter(r=> r.status !== 'Resolved');
    const urgent = active.filter(r=> r.urgent).length;
    return { urgent, open: active.length - urgent };
  }
  function renderIssueNotifications(){
    const box = $('#notifIssues'); if(!box) return;
    const iss = issueCounts();
    box.innerHTML = '';
    if(crewPwMissing()){
      const b = document.createElement('button'); b.type = 'button'; b.className = 'notif-issue urgent';
      b.innerHTML = '<span class="ni-ic">🔑</span><span class="ni-text"><b></b><small></small></span><span class="ni-go">›</span>';
      b.querySelector('b').textContent = cfShared() ? 'Crew password not set' : 'No passwords yet';
      b.querySelector('small').textContent = cfShared() ? "Your crew can't join the Crew app until it's set. Tap to open Settings › Sharing & passwords." : 'This farm is on this device only. Tap to set the passwords in Settings › Sharing & passwords.';
      b.title = 'Open Settings › Sharing & passwords';
      b.addEventListener('click', openSharingPage);
      box.appendChild(b);
    }
    batchNotices().forEach(x=>{
      const b = document.createElement('button'); b.type = 'button'; b.className = 'notif-issue prep';
      b.innerHTML = '<span class="ni-ic">🐣</span><span class="ni-text"><b></b><small></small></span><span class="ni-go">›</span>';
      b.querySelector('b').textContent = `Batch #${x.b.number}: ${x.sheds.length === 1 ? 'Shed ' + x.sheds[0] + ' has' : 'Sheds ' + x.sheds.join(', ') + ' have'} no chicks-in date`;
      b.querySelector('small').textContent = 'Tap to add it. Weigh-ins start once the date is in.';
      b.title = 'Open the batch at Dates & birds';
      b.addEventListener('click', ()=>{ closeOverlays(); openBatchModal(x.b); bwShow(3); });
      box.appendChild(b);
    });
    prepNotices().forEach(c=>{
      const b = document.createElement('button'); b.type = 'button'; b.className = 'notif-issue prep';
      b.innerHTML = '<span class="ni-ic">🏁</span><span class="ni-text"><b></b><small></small></span><span class="ni-go">›</span>';
      b.querySelector('b').textContent = `Shed ${c.shed} closed${c.closedAt ? ' · ' + prepFmt(c.closedAt) : ''}`;
      const jobs = maintenance.filter(m=> m.resetAt && m.resetAt === c.closedAt && prepJobShed(m, c.shed)).length;
      b.querySelector('small').textContent = `${jobs ? jobs + ' routine job' + (jobs === 1 ? '' : 's') + ' reset' + (c.nextPlacement ? ', starting again on placement day ' + prepFmt(c.nextPlacement) : ' until the next placement') + '. ' : ''}The Shed Preparation Checklist (Shed ${c.shed}) is open.`;
      b.addEventListener('click', ()=>{ c.seen = true; persist(); closeOverlays(); openPrepBoard(c.shed); });
      box.appendChild(b);
    });
    const add = (cls, icon, title, sub)=>{
      const b = document.createElement('button'); b.type = 'button'; b.className = 'notif-issue ' + cls;
      b.innerHTML = '<span class="ni-ic"></span><span class="ni-text"><b></b><small></small></span><span class="ni-go">›</span>';
      b.querySelector('.ni-ic').textContent = icon; b.querySelector('b').textContent = title; b.querySelector('small').textContent = sub;
      b.addEventListener('click', ()=>{ closeOverlays(); openReportsDrawer(); });
      box.appendChild(b);
    };
    if(iss.urgent) add('urgent', '🔴', `${iss.urgent} urgent issue${iss.urgent === 1 ? '' : 's'}`, 'Needs attention now — tap to open Reports');
    if(iss.open) add('open', '🚩', `${iss.open} open issue${iss.open === 1 ? '' : 's'}`, 'Reported by workers — tap to open Reports');
  }
  // Red floating alert, bottom middle (2026-12-03): a running or coming batch with sheds that have no chicks-in
  // date yet. Stays until the dates are in; tapping it opens the batch at Dates & birds.
  function renderBatchAlert(){
    let el = $('#cwBatchAlert');
    const list = typeof batchNotices === 'function' && ghPath ? batchNotices() : [];
    if(!list.length){ if(el) el.hidden = true; BODY.classList.remove('has-batch-alert'); return; }
    if(!el){
      el = document.createElement('button'); el.type = 'button'; el.id = 'cwBatchAlert'; el.className = 'cw-batch-alert';
      el.addEventListener('click', ()=>{ const x = batchNotices()[0]; if(!x) return; closeOverlays(); openBatchModal(x.b); bwShow(3); });
      BODY.appendChild(el);
    }
    const x = list[0], more = list.length - 1;
    const sheds = x.sheds.length === 1 ? 'Shed ' + escapeHtml(x.sheds[0]) + ' has' : 'Sheds ' + x.sheds.map(escapeHtml).join(', ') + ' have';
    el.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>
      <span class="cba-text"><b>Batch #${escapeHtml(x.b.number)}: ${sheds} no chicks-in date</b>${more ? `<small>+ ${more} more batch${more === 1 ? '' : 'es'}</small>` : ''}</span><span class="cba-go">Add date ›</span>`;
    el.title = 'Open the batch at Dates & birds to add the chicks-in date';
    el.setAttribute('aria-label', `Batch ${x.b.number}: ${x.sheds.length === 1 ? 'shed ' + x.sheds[0] + ' has' : 'sheds ' + x.sheds.join(', ') + ' have'} no chicks-in date. Add date.`);
    el.hidden = false; BODY.classList.add('has-batch-alert');
  }
  function updateOverdueBadge(){
    try{ renderBatchAlert(); }catch(e){}
    const todayKey = dateKey(new Date());
    const overdueN = settings.notifOverdue === false ? 0 : tasks.filter(t=> t.status!=='done' && t.date && t.date < todayKey).length;
    const iss = issueCounts();
    // one notification per past-due task, plus one for open issues and a separate one for urgent issues
    const count = overdueN + (iss.open ? 1 : 0) + (iss.urgent ? 1 : 0) + prepNotices().length + batchNotices().length + (crewPwMissing() ? 1 : 0);
    const badge = $('#overdueBadge');
    if(badge){ badge.textContent = count > 99 ? '99+' : count; badge.classList.toggle('hidden', count===0); }
    const fabBadge = $('#fabNotifBadge');
    if(fabBadge){ fabBadge.textContent = count > 99 ? '99+' : count; fabBadge.classList.toggle('hidden', count===0); }
    const fabNotif = $('#fabNotifBtn');
    if(fabNotif) fabNotif.classList.toggle('has-alert', count>0);
    const ft = $('#fabToggle'); if(ft) ft.classList.toggle('has-alert', count>0);
  }
  function openOverdueModal(){
    overdueModalOpen = true;
    refreshOverdueList();
    $('#overdueModal').classList.add('open');
    $('#scrim').classList.add('show');
  }
  function checkOverdueTasksOnLoad(){
    const todayKey = dateKey(new Date());
    const overdue = tasks.filter(t=> t.status!=='done' && t.date && t.date < todayKey);
    if(overdue.length===0) return;
    openOverdueModal();
  }

  const ASSIGNEE_PALETTE = ['#0F8A75','#3E7CB1','#7C6FA0','#2E8B8B','#B08D57','#5B7F3B','#3F5E8C','#A65B8C','#5C8A72','#6B4226'];
  function colorForAssignee(name){
    if(!name) return '#999';
    let hash = 0;
    for(let i=0;i<name.length;i++){ hash = name.charCodeAt(i) + ((hash<<5)-hash); }
    return ASSIGNEE_PALETTE[Math.abs(hash) % ASSIGNEE_PALETTE.length];
  }
  function initialsForAssignee(name){ return name.trim().charAt(0).toUpperCase(); }
  // Everyone who can be assigned: the manager, every worker who joined in the
  // Viewer, then names already used on tasks (one entry per person, any case)
  function managerName(){ return String(settings.manager || '').trim(); }
  function knownPeople(){
    const out = [], seen = new Set();
    const add = n=>{ n = String(n || '').trim().replace(/\s+/g, ' '); const k = n.toLowerCase(); if(n && !seen.has(k)){ seen.add(k); out.push(n); } };
    add(managerName());
    (Array.isArray(settings.staff) ? settings.staff : []).forEach(add);
    ((accessData && accessData.members) || []).slice().sort((a,b)=> (a.name || '').localeCompare(b.name || '')).forEach(m=> add(m.name));
    tasks.flatMap(t=> t.assignees || []).sort().forEach(add);
    return out;
  }
  function renderAssigneePicks(){
    const box = $('#editTaskAssigneePicks'); if(!box) return;
    const taken = new Set((editingAssignees || []).map(n=> n.trim().toLowerCase()));
    const mgr = managerName().toLowerCase();
    const people = knownPeople().filter(n=> !taken.has(n.toLowerCase()));
    box.innerHTML = people.map(n=> `<button type="button" class="assignee-pick" data-pick="${escapeHtmlAttr(n)}"><span class="ap-dot" style="background:${colorForAssignee(n)}"></span>${escapeHtml(n)}${n.toLowerCase() === mgr ? '<small>manager</small>' : ''}</button>`).join('');
  }
  function refreshAssigneeDatalist(){
    renderAssigneePicks();
    const dl = $('#assigneeList');
    if(!dl) return;
    const names = knownPeople();
    dl.innerHTML = '';
    names.forEach(name=>{ const opt = document.createElement('option'); opt.value = name; dl.appendChild(opt); });
  }
  function buildAssigneeAvatarsHtml(assignees){
    if(!assignees || assignees.length===0) return '';
    const shown = assignees.slice(0,3);
    let html = '<span class="task-avatars">';
    shown.forEach(name=>{
      html += `<span class="task-avatar" style="background:${colorForAssignee(name)}" title="${escapeHtmlAttr(name)}">${escapeHtml(initialsForAssignee(name))}</span>`;
    });
    if(assignees.length>3){
      html += `<span class="task-avatar more-avatar" title="${escapeHtmlAttr(assignees.slice(3).join(', '))}">+${assignees.length-3}</span>`;
    }
    html += '</span>';
    return html;
  }
  const CHECK_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const UNDO_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none"><path d="M4 4v6h6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 13a8 8 0 1 1-2.6-6.4" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  let bulkSelectMode = false;
  let bulkSelectedIds = new Set();
  let activeMenuPopup = null, activeMenuHome = null, activeMenuCard = null, lastMenuOpenAt = 0;
  function closeAllTaskMenus(){
    if(activeMenuPopup){
      activeMenuPopup.style.display = 'none';
      if(activeMenuHome && document.contains(activeMenuHome)) activeMenuHome.appendChild(activeMenuPopup);
      else if(activeMenuPopup.parentNode) activeMenuPopup.parentNode.removeChild(activeMenuPopup);
      if(activeMenuCard) activeMenuCard.classList.remove('menu-open');
    }
    activeMenuPopup = null; activeMenuHome = null; activeMenuCard = null;
  }
  function openTaskMenu(card, menuBtn, popup){
    closeAllTaskMenus();
    activeMenuHome = popup.parentNode;
    activeMenuPopup = popup;
    activeMenuCard = card;
    BODY.appendChild(popup);
    popup.style.display = 'block';
    positionTaskMenuPopup(menuBtn, popup);
    card.classList.add('menu-open');
    lastMenuOpenAt = Date.now();
  }
  // Move to another day (2026-10-28, mockup 8CsJjEoYaALdar1JQLHMcE): the next 7 days as buttons, any date, or the Backlog
  function openMoveDayMenu(id, r){
    const t = tasks.find(x=> x.id === id); if(!t) return;
    const today = dateKey(new Date());
    const days = Array.from({ length: 7 }, (_, i)=> addDaysStr(today, i));
    const lab = (k, i)=> i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : toDateObj(k).toLocaleDateString('en-GB', { weekday:'short', day:'numeric' });
    const pop = document.createElement('div'); pop.className = 'task-menu-popup mv-pop'; pop.dataset.taskId = id;
    pop.innerHTML = `<div class="mv-h">Move <b>${escapeHtml(t.name || 'task')}</b> to…</div>
      <div class="mv-grid">${days.map((k, i)=> `<button type="button" class="mv-day${t.date === k ? ' on' : ''}" data-mv="${k}"${t.date === k ? ' disabled aria-current="date" title="It is on this day now"' : ''}>${escapeHtml(lab(k, i))}</button>`).join('')}</div>
      <label class="mv-pick"><span>Other date</span><input type="date" value="${escapeHtmlAttr(t.date || today)}"></label>
      ${t.date ? '<button type="button" class="task-menu-item mv-bl" data-mv="backlog">No day yet (Backlog)</button>' : ''}`;
    const go = k=>{ if(!k) return; closeAllTaskMenus(); moveTask(id, k); };
    pop.addEventListener('click', (e)=>{ e.stopPropagation(); const b = e.target.closest('[data-mv]'); if(b && !b.disabled) go(b.dataset.mv); });
    pop.querySelector('.mv-pick input').addEventListener('change', (e)=>{ if(e.target.value && e.target.value !== t.date) go(e.target.value); });
    closeAllTaskMenus();
    BODY.appendChild(pop); pop.style.display = 'block';
    activeMenuPopup = pop; activeMenuHome = null; activeMenuCard = null; lastMenuOpenAt = Date.now();
    const w = pop.offsetWidth, h = pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(r.left - cwOff().left, cwVW() - w - 8)) + 'px';
    pop.style.top = Math.max(8, Math.min(r.top - cwOff().top, cwVH() - h - 8)) + 'px';
    const first = pop.querySelector('.mv-day:not([disabled])'); if(first) first.focus({ preventScroll:true });
  }
  function positionTaskMenuPopup(btn, popup){
    const btnRect = btn.getBoundingClientRect();
    const popupW = 190, popupH = popup.offsetHeight || 180;
    let left = btnRect.right + 8;
    if(left + popupW > cwVW() - 8) left = btnRect.left - popupW - 8;
    if(left < 8) left = Math.min(btnRect.right - popupW, cwVW() - popupW - 8);
    let top = btnRect.top;
    if(top + popupH > cwVH() + cwOff().top - 8) top = cwVH() + cwOff().top - popupH - 8;
    if(top < 8) top = 8;
    const off = cwOff();
    popup.style.left = (left - off.left) + 'px';
    popup.style.top = (top - off.top) + 'px';
  }
  document.addEventListener('click', (e)=>{
    if(!e.target.closest('.task-menu-btn') && !e.target.closest('.task-menu-popup')) closeAllTaskMenus();
    if(!e.target.closest('#calendarDensityWrap')){
      const wrap = $('#calendarDensityWrap');
      if(wrap) wrap.classList.remove('open');
    }
  });
  window.addEventListener('scroll', ()=>{
    if(Date.now() - lastMenuOpenAt < 250) return;
    closeAllTaskMenus();
  }, true);

  // Open problems on the farm, shown on the maintenance check task (workers open the list in the Viewer)
  const WRENCH_TAG_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>';
  // The check task shows how many maintenance tasks are left on its day
  function mcheckChipHtml(task){
    if(task.status !== 'done'){
      const n = repairsInProgress().length;
      return `<span class="mc-chip${n ? '' : ' none'}" title="${n ? n + ' repair job' + (n === 1 ? '' : 's') + ' in progress on the Maintenance board — this task is done once they are all fixed' : 'No repair jobs in progress'}">${n ? n + ' in progress' : 'All clear'}</span>`;
    }
    const day = tasks.filter(x=> x.date && x.date === task.date && isMaintTask(x));
    const left = day.filter(x=> x.status !== 'done').length;
    const tip = day.length ? `${left} of ${day.length} maintenance task${day.length === 1 ? '' : 's'} left on this day — workers see them, with photos, when they open this task in the Crew app` : 'No maintenance tasks on this day. Tick "Maintenance" on a task to add it.';
    return `<span class="mc-chip${left ? '' : ' none'}" title="${tip}">${day.length ? (left ? left + ' to do' : 'All done') : 'None'}</span>`;
  }
  function buildTaskCard(task, selectable, opts){
    opts = opts || {};
    const card = document.createElement('div');
    const todayKey = dateKey(new Date());
    const isOverdue = task.status!=='done' && task.date && task.date < todayKey;
    const isHighPriority = task.priority === 'high' && task.status!=='done';
    const clickSelect = selectable === true;
    const checkboxSelect = selectable !== null && typeof selectable === 'object';
    const inAnySelectMode = clickSelect || checkboxSelect;
    card.className = 'task-card' + (task.status==='done' ? ' done' : '') + (isOverdue ? ' overdue' : '') + (isHighPriority && !isOverdue ? ' high-priority' : '');
    if(clickSelect) card.classList.add('select-mode');
    card.dataset.id = task.id;
    const selectedIds = inAnySelectMode ? (checkboxSelect ? selectable.ids : bulkSelectedIds) : null;
    const onUpdate = inAnySelectMode ? (checkboxSelect ? selectable.onUpdate : updateBulkActionBar) : null;
    if(clickSelect && selectedIds.has(task.id)) card.classList.add('selected');
    const showCompleteCircle = !inAnySelectMode && !opts.disableTapExpand;
    const iconSlotHtml = showCompleteCircle
      ? `<span class="task-icon-slot">
           <button class="task-complete-btn" type="button" aria-label="${task.status==='done'?'Reopen task':'Complete task'}" title="${task.status==='done'?'Reopen':'Mark done'}">${CHECK_ICON_SVG}</button>
           <span class="task-icon"></span>
         </span>`
      : `<span class="task-icon"></span>`;
    const showMenu = !inAnySelectMode && !opts.disableTapExpand;
    card.innerHTML = `
      <div class="task-card-top">
        ${checkboxSelect ? `<input type="checkbox" class="bulk-select-cb" ${selectedIds.has(task.id)?'checked':''}>` : ''}
        ${iconSlotHtml}
        <span class="task-body"><span class="task-name"></span>${prepLabelHtml(task)}${isMaintCheckTask(task) ? mcheckChipHtml(task) : ''}${task.seriesId ? '<span class="recur-pill" title="Part of a repeating series">🔁</span>' + (task.date ? batchChipsHtml(task.date) : '') : ''}${taskBatchChipHtml(task)}</span>
        ${buildAssigneeAvatarsHtml(task.assignees)}
        ${task.notes ? '<span class="task-note-dot" title="Has a note"></span>' : ''}
        ${showMenu ? '<button class="task-menu-btn" type="button" aria-label="Task menu" title="More options">⋯</button>' : ''}
      </div>
      ${subsBlockHtml(task)}
      ${showMenu ? `<div class="task-menu-popup">
        ${isOverdue ? '<div class="task-menu-flag overdue-flag">⚠ Overdue</div>' : (isHighPriority ? '<div class="task-menu-flag priority-flag">🔥 High priority</div>' : '')}
        <button class="task-menu-item btn-open-card" type="button"><span class="tmi-ic">▣</span>Open card</button>
        <button class="task-menu-item btn-edit" type="button"><span class="tmi-ic">✎</span>Edit</button>
        <button class="task-menu-item btn-move" type="button" title="Pick a day for this task"><span class="tmi-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M10 15h6M13 12l3 3-3 3"/></svg></span>Move to another day</button>
        <button class="task-menu-item btn-copy" type="button"><span class="tmi-ic">📄</span>Copy</button>
        <button class="task-menu-item btn-duplicate" type="button" title="Make a twin just below — drag it anywhere"><span class="tmi-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg></span>Duplicate</button>
        <button class="task-menu-item btn-done" type="button"><span class="tmi-ic">${task.status==='done'?UNDO_ICON_SVG:CHECK_ICON_SVG}</span>${task.status==='done'?'Reopen':'Mark done'}</button>
        <div class="task-menu-sep"></div>
        <button class="task-menu-item btn-delete danger" type="button"><span class="tmi-ic">🗑️</span>Delete</button>
      </div>` : ''}`;
    card.querySelector('.task-icon').innerHTML = '';
    renderTaskIcon(card.querySelector('.task-icon'), task.name, task.icon);
    if(isMaintTask(task)){ card.classList.add('is-maint'); card.querySelector('.task-icon').title = 'Maintenance task — workers see it on the Maintenance for today page'; }
    const completeBtn = card.querySelector('.task-complete-btn');
    if(completeBtn){
      completeBtn.addEventListener('click', (e)=>{ e.stopPropagation(); e.preventDefault(); toggleDone(task.id); });
    }
    card.querySelector('.task-name').textContent = task.name;
    if(task.status === 'done' && task.doneBy){
      const db = document.createElement('span'); db.className = 'task-doneby'; db.textContent = '✓ ' + doneByText(task, true);
      db.title = 'Completed by ' + doneByText(task, false);
      card.querySelector('.task-body').appendChild(db);
    }
    if(checkboxSelect){
      const cb = card.querySelector('.bulk-select-cb');
      cb.checked = selectedIds.has(task.id);
      cb.addEventListener('click', (e)=>{
        e.stopPropagation();
        if(selectedIds.has(task.id)) selectedIds.delete(task.id); else selectedIds.add(task.id);
        cb.checked = selectedIds.has(task.id);
        onUpdate();
      });
    }
    if(showMenu){
      const menuBtn = card.querySelector('.task-menu-btn');
      const popup = card.querySelector('.task-menu-popup');
      popup.dataset.taskId = task.id;
      menuBtn.addEventListener('click', (e)=>{
        e.stopPropagation();
        if(activeMenuPopup === popup) closeAllTaskMenus();
        else openTaskMenu(card, menuBtn, popup);
      });
      card.querySelector('.btn-open-card').addEventListener('click', (e)=>{
        e.stopPropagation();
        closeAllTaskMenus();
        openTaskDetailModal(task.id);
      });
    }
    card.querySelector('.task-card-top').addEventListener('click', (e)=>{
      if(clickSelect){
        if(selectedIds.has(task.id)) selectedIds.delete(task.id); else selectedIds.add(task.id);
        card.classList.toggle('selected', selectedIds.has(task.id));
        onUpdate();
        return;
      }
      if(checkboxSelect) return;
      if(e.target.closest('.task-menu-btn') || e.target.closest('.task-complete-btn')) return;
      if(opts.disableTapExpand) return;
      openTaskDetailModal(task.id);
    });
    return card;
  }

  function buildFrequentChip(item){
    const card = document.createElement('div');
    card.className = 'task-card frequent-chip';
    card.dataset.template = 'true';
    card.dataset.id = item.id;
    card.dataset.name = item.name;
    card.dataset.icon = item.icon;
    card.innerHTML = `
      <div class="task-card-top">
        <span class="task-icon"></span>
        <span class="task-body"><span class="task-name"></span></span>
        <button class="task-menu-btn" type="button" aria-label="Template menu" title="More options">⋯</button>
      </div>
      <div class="task-menu-popup">
        <button class="task-menu-item btn-freq-edit-item" type="button"><span class="tmi-ic">✎</span>Edit</button>
        ${isMaintCheckTask(item) ? '' : `<button class="task-menu-item btn-freq-maint" type="button"><span class="tmi-ic">${WRENCH_TAG_SVG}</span>${item.cat === 'maintenance' ? 'Not maintenance' : 'Mark as maintenance'}</button>`}
        <button class="task-menu-item btn-freq-delete-item danger" type="button"><span class="tmi-ic">🗑️</span>Delete</button>
      </div>
      <div class="freq-edit-row">
        <span class="freq-edit-icon"></span>
        <input type="text" class="freq-edit-input" maxlength="50">
        <button class="freq-edit-confirm" type="button" title="Save">✓</button>
        <button class="freq-edit-cancel" type="button" title="Cancel">✕</button>
      </div>`;
    renderTaskIcon(card.querySelector('.task-icon'), item.name, item.icon);
    card.querySelector('.task-name').textContent = item.name;
    if(item.cat === 'maintenance'){ card.classList.add('is-maint'); card.querySelector('.task-icon').title = 'Maintenance task'; }
    const maintBtn = card.querySelector('.btn-freq-maint');
    if(maintBtn) maintBtn.addEventListener('click', (e)=>{
      e.stopPropagation(); closeAllTaskMenus();
      const f = frequentTemplates.find(x=> x.id === item.id); if(!f) return;
      if(f.cat === 'maintenance') delete f.cat; else f.cat = 'maintenance';
      persist(); renderAll();
      showToast(f.cat ? `"${f.name}" will be a maintenance task when you add it.` : `"${f.name}" is a normal task again.`);
    });
    card.addEventListener('click', (e)=>{
      if(suppressNextClick || !useAddTasksSheet()) return;
      if(e.target.closest('.task-menu-btn, .task-menu-popup, .freq-edit-row')) return;
      openAddTasks(viewingDayKey(), ['f:' + item.id]);
    });
    const menuBtn = card.querySelector('.task-menu-btn');
    const popup = card.querySelector('.task-menu-popup');
    popup.dataset.taskId = item.id;
    menuBtn.addEventListener('click', (e)=>{
      e.stopPropagation();
      if(activeMenuPopup === popup) closeAllTaskMenus();
      else openTaskMenu(card, menuBtn, popup);
    });
    const editInput = card.querySelector('.freq-edit-input');
    const editIconPreview = card.querySelector('.freq-edit-icon');
    function openEdit(){
      closeAllTaskMenus();
      card.classList.add('editing-freq');
      editInput.value = item.name;
      renderTaskIcon(editIconPreview, item.name, item.icon);
      editInput.focus();
      editInput.select();
    }
    function closeEdit(){ card.classList.remove('editing-freq'); }
    function saveEdit(){
      const newName = editInput.value.trim();
      if(!newName){ showToast('Template name can\'t be empty.', true); return; }
      const tmpl = frequentTemplates.find(f=>f.id===item.id);
      if(tmpl){
        tmpl.name = newName;
        tmpl.icon = guessIcon(newName);
        persist(); renderAll();
        showToast('Frequent task updated.');
      }
    }
    card.querySelector('.btn-freq-edit-item').addEventListener('click', (e)=>{ e.stopPropagation(); openEdit(); });
    card.querySelector('.btn-freq-delete-item').addEventListener('click', (e)=>{ e.stopPropagation(); closeAllTaskMenus(); removeFrequentTemplate(item.id); });
    editInput.addEventListener('input', ()=> renderTaskIcon(editIconPreview, editInput.value.trim(), null));
    editInput.addEventListener('keydown', (e)=>{
      if(e.key==='Enter'){ e.preventDefault(); saveEdit(); }
      if(e.key==='Escape'){ e.preventDefault(); closeEdit(); }
    });
    card.querySelector('.freq-edit-confirm').addEventListener('click', (e)=>{ e.stopPropagation(); saveEdit(); });
    card.querySelector('.freq-edit-cancel').addEventListener('click', (e)=>{ e.stopPropagation(); closeEdit(); });
    return card;
  }

  // ==================== WEATHER (Open-Meteo — free, no API key) ====================
  // One request covers the last 7 days + next 16 days, plus "now". Cached on the
  // device for 30 min (and used offline). The farm location lives in the synced
  // settings, so the viewer shows the same weather.
  const WX_KINDS = {
    clear:['☀️','Clear'], mostlyClear:['🌤️','Mostly clear'], partlyCloudy:['⛅','Partly cloudy'], overcast:['☁️','Overcast'],
    fog:['🌫️','Fog'], drizzle:['🌦️','Drizzle'], rain:['🌧️','Rain'], heavyRain:['🌧️','Heavy rain'], freezingRain:['🧊','Freezing rain'],
    snow:['🌨️','Snow'], showers:['🌦️','Showers'], thunderstorm:['⛈️','Thunderstorm']
  };
  function wxKindForCode(code){
    if(code === 0) return 'clear';
    if(code === 1) return 'mostlyClear';
    if(code === 2) return 'partlyCloudy';
    if(code === 3) return 'overcast';
    if(code === 45 || code === 48) return 'fog';
    if(code >= 51 && code <= 55) return 'drizzle';
    if(code === 56 || code === 57 || code === 66 || code === 67) return 'freezingRain';
    if(code === 61 || code === 63) return 'rain';
    if(code === 65) return 'heavyRain';
    if((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
    if(code >= 80 && code <= 82) return 'showers';
    if(code >= 95) return 'thunderstorm';
    return 'overcast';
  }
  function wxIconLabel(code, isDay){
    const kind = wxKindForCode(code);
    const [icon, label] = WX_KINDS[kind];
    if(isDay === 0 && (kind === 'clear' || kind === 'mostlyClear')) return ['🌙', label];
    return [icon, label];
  }
  const APP_VERSION = '1.4.0';
  const WX_TTL = 30 * 60 * 1000;
  let weatherData = null;
  let weatherFetchInFlight = false;
  let weatherLastError = null;
  function wxNeedsSetup(){ return settings.showWeather !== false && !(settings.weatherLocation && isFinite(settings.weatherLocation.lat)); }
  function openWeatherSettings(){
    openDrawer('#cwSettingsDrawer');
    if(window.__csOnOpen){ window.__csOnOpen(); window.__csShow('weather', true); }
    setStSection(document.getElementById('stWeather'), true);
    setTimeout(()=>{
      const inp = $('#weatherSearchInput');
      if(inp){ inp.scrollIntoView({ block:'center', behavior:'smooth' }); inp.focus(); }
    }, 250);
  }
  // A small "Set weather location" chip, shown in every view until a location is chosen.
  function buildWxSetupChip(size){
    if(!wxNeedsSetup()) return null;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wx-setup wx-setup-' + size;
    b.title = 'Choose the farm location to show the weather';
    const ic = document.createElement('span'); ic.textContent = '🌤️';
    const tx = document.createElement('span'); tx.textContent = size === 'cell' ? 'Weather' : 'Set weather location';
    b.append(ic, tx);
    b.addEventListener('click', (e)=>{ e.stopPropagation(); e.preventDefault(); openWeatherSettings(); });
    b.addEventListener('mousedown', e=> e.stopPropagation());
    b.addEventListener('touchstart', e=> e.stopPropagation(), { passive:true });
    return b;
  }
  function renderWeatherDiag(){
    const el = $('#weatherDiag');
    if(!el) return;
    el.classList.remove('error');
    if(settings.showWeather === false){ el.textContent = 'Weather is switched off.'; return; }
    if(wxNeedsSetup()){ el.textContent = 'Waiting for a farm location.'; return; }
    if(weatherLastError){ el.classList.add('error'); el.textContent = 'Could not load weather — ' + weatherLastError; return; }
    if(weatherFetchInFlight && !weatherData){ el.textContent = 'Loading weather…'; return; }
    if(weatherData && weatherData.key === wxKey()){
      const n = Object.keys(weatherData.days || {}).length;
      const mins = Math.max(0, Math.round((Date.now() - weatherData.fetchedAt) / 60000));
      el.textContent = `OK · ${n} days of weather, updated ${mins < 1 ? 'just now' : mins + ' min ago'}.`;
      return;
    }
    el.textContent = 'Not loaded yet.';
  }
  // If this device has ALREADY allowed location access, use it without asking.
  let wxAutoLocateTried = false;
  function tryAutoWeatherLocation(){
    if(wxAutoLocateTried || !wxNeedsSetup() || !navigator.geolocation || !navigator.permissions || !navigator.permissions.query) return;
    wxAutoLocateTried = true;
    navigator.permissions.query({ name:'geolocation' }).then(p=>{
      if(p.state !== 'granted') return;
      navigator.geolocation.getCurrentPosition(pos=>{
        if(!wxNeedsSetup()) return;
        const lat = +pos.coords.latitude.toFixed(4), lon = +pos.coords.longitude.toFixed(4);
        settings.weatherLocation = { name:`Device location (${lat.toFixed(2)}, ${lon.toFixed(2)})`, lat, lon };
        weatherData = null;
        applySettings(); persist(); renderAll();
        refreshWeather(true);
      }, ()=>{}, { enableHighAccuracy:false, timeout:10000, maximumAge:3600000 });
    }).catch(()=>{});
  }
  function weatherEnabled(){ return settings.showWeather !== false && !!(settings.weatherLocation && isFinite(settings.weatherLocation.lat)); }
  function wxKey(){
    const l = settings.weatherLocation;
    if(!l) return null;
    return `v2:${(+l.lat).toFixed(3)},${(+l.lon).toFixed(3)},${settings.weatherUnit === 'fahrenheit' ? 'F' : 'C'}`;
  }
  function loadWeatherCache(){
    try{
      const c = JSON.parse(CWStore.getItem('weather-cache') || 'null');
      if(c && c.key === wxKey()) weatherData = c;
    }catch(e){}
  }
  async function refreshWeather(force){
    const key = wxKey();
    if(!weatherEnabled() || !key){ tryAutoWeatherLocation(); renderWeatherDiag(); return; }
    if(!weatherData || weatherData.key !== key){ weatherData = null; loadWeatherCache(); if(weatherData) renderAll(); }
    if(!force && weatherData && weatherData.key === key && Date.now() - weatherData.fetchedAt < WX_TTL){ renderWeatherDiag(); return; }
    if(weatherFetchInFlight) return;
    if(!navigator.onLine){ weatherLastError = 'this device is offline'; renderWeatherDiag(); return; }
    weatherFetchInFlight = true;
    renderWeatherDiag();
    try{
      const l = settings.weatherLocation;
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(l.lat)}&longitude=${encodeURIComponent(l.lon)}`
        + `&current=temperature_2m,weather_code,is_day,relative_humidity_2m`
        + `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,relative_humidity_2m_mean`
        + `&timezone=auto&past_days=7&forecast_days=16&temperature_unit=${settings.weatherUnit === 'fahrenheit' ? 'fahrenheit' : 'celsius'}`
        + `&wind_speed_unit=${settings.weatherUnit === 'fahrenheit' ? 'mph' : 'kmh'}`
        + `&cb=${Math.floor(Date.now() / WX_TTL)}`;   // new URL every 30 min so an app cache can't serve stale weather
      const res = await fetch(url, { cache:'no-store' });
      if(!res.ok) throw new Error('Weather ' + res.status);
      const j = await res.json();
      const days = {};
      const d = j.daily || {};
      (d.time || []).forEach((dk, i)=>{
        days[dk] = {
          max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], code: d.weather_code[i],
          rain: d.precipitation_probability_max ? d.precipitation_probability_max[i] : null,
          wind: d.wind_speed_10m_max ? d.wind_speed_10m_max[i] : null,
          hum: d.relative_humidity_2m_mean ? d.relative_humidity_2m_mean[i] : null
        };
      });
      const cur = j.current || null;
      weatherData = {
        key, fetchedAt: Date.now(),
        today: cur && cur.time ? String(cur.time).slice(0, 10) : null,
        current: cur ? { temp: cur.temperature_2m, code: cur.weather_code, isDay: cur.is_day, hum: cur.relative_humidity_2m } : null,
        days
      };
      try{ CWStore.setItem('weather-cache', JSON.stringify(weatherData)); }catch(e){}
      weatherLastError = null;
      renderAll();
    }catch(e){
      console.warn('Weather unavailable', e);
      weatherLastError = (e && e.message) ? e.message : 'network error';
    }
    finally{ weatherFetchInFlight = false; renderWeatherDiag(); }
  }
  function wxForDate(key){
    if(!weatherEnabled() || !weatherData || weatherData.key !== wxKey()) return null;
    const d = weatherData.days[key];
    if(!d) return null;
    const isToday = key === dateKey(new Date()) && weatherData.current && (!weatherData.today || weatherData.today === key);
    return Object.assign({}, d, { current: isToday ? weatherData.current : null });
  }
  function wxT(v){ return (v == null || isNaN(v)) ? '–' : Math.round(v) + '°'; }
  // size: 'cell' (month), 'line' (board), 'big' (day view), 'list' (agenda), 'modal' (day popup)
  // ---- Planning helpers: tone, warnings, rich weather card ----
  function wxTone(code){
    const k = wxKindForCode(code);
    if(k === 'clear' || k === 'mostlyClear') return 'sun';
    if(k === 'partlyCloudy') return 'partly';
    if(k === 'overcast' || k === 'fog') return 'cloud';
    if(k === 'snow') return 'snow';
    if(k === 'thunderstorm') return 'storm';
    return 'rain';
  }
  function wxWindUnit(){ return settings.weatherUnit === 'fahrenheit' ? 'mph' : 'km/h'; }
  // Warnings that matter for farm work (heat stress, frost, wet days, wind, storms).
  function wxAlerts(w){
    const F = settings.weatherUnit === 'fahrenheit';
    const a = [];
    if(w.max != null && w.max >= (F ? 90 : 32)) a.push(['heat', '🔥 Heat']);   // 32° and up (2026-11-02, was 35°)
    if(w.min != null && w.min <= (F ? 36 : 2)) a.push(['frost', '🥶 Frost']);
    if(wxKindForCode(w.code) === 'thunderstorm') a.push(['storm', '⛈️ Storm']);
    else if(w.rain != null && w.rain >= 60) a.push(['rain', '☔ Rain likely']);
    if(w.wind != null && w.wind >= (F ? 25 : 40)) a.push(['wind', '💨 Windy']);
    return a;
  }
  // variant: 'col' (Board column) | 'wide' (Day view / day popup)
  function buildWxCard(key, variant){
    const w = wxForDate(key);
    if(!w) return null;
    const [dayIcon, dayLabel] = wxIconLabel(w.code);
    const alerts = wxAlerts(w);
    const card = document.createElement('div');
    card.className = `wx-card wx-card-${variant} wx-tone-${wxTone(w.code)}` + (alerts.some(x=> x[0] === 'heat') ? ' wx-hot' : '') + (w.current ? ' wx-card-today' : '');
    const mk = (tag, cls, text)=>{ const e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; };

    // Compact card: big icon · high / low · RH. Everything else (label,
    // now, rain, wind, warnings) is in the tooltip and the hourly popup.
    const main = mk('div', 'wxc-main');
    main.appendChild(mk('span', 'wxc-ic', dayIcon));
    const temps = mk('span', 'wxc-temps');
    temps.appendChild(mk('span', 'wxc-hi', wxT(w.max)));
    temps.appendChild(mk('span', 'wxc-lo', '/' + wxT(w.min)));
    main.appendChild(temps);
    const hum = w.current && w.current.hum != null ? w.current.hum : w.hum;
    if(hum != null){
      const rh = mk('span', 'wxc-rh');
      rh.appendChild(mk('span', 'wxc-rh-label', 'RH'));
      rh.appendChild(mk('span', 'wxc-rh-val', Math.round(hum) + '%'));
      main.appendChild(rh);
    }
    if(variant === 'col') main.appendChild(mk('span', 'wxc-slab', dayLabel));   // slim strip (option 1 of mockup 8CsJjEoYaALdar1JQLHMcE): the forecast word at the end
    card.appendChild(main);
    card.title = `${dayLabel} · High ${wxT(w.max)} · Low ${wxT(w.min)}`
      + (w.rain != null ? ` · Rain ${Math.round(w.rain)}%` : '')
      + (w.wind != null ? ` · Wind ${Math.round(w.wind)} ${wxWindUnit()}` : '')
      + (hum != null ? ` · Humidity ${Math.round(hum)}%` : '')
      + (w.current ? ` · Now ${wxT(w.current.temp)}` : '')
      + (alerts.length ? ` · ${alerts.map(x=> x[1]).join(', ')}` : '');
    if(!card.classList.contains('wx-card-modal')) makeWxClickable(card, key);
    card.title += ' — tap for hourly forecast';
    return card;
  }
  function makeWxClickable(el, key){
    el.classList.add('wx-clickable');
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    const open = (e)=>{ e.stopPropagation(); e.preventDefault(); openWeatherDetail(key); };
    el.addEventListener('click', open);
    el.addEventListener('keydown', (e)=>{ if(e.key === 'Enter' || e.key === ' ') open(e); });
    el.addEventListener('mousedown', e=> e.stopPropagation());
    el.addEventListener('touchstart', e=> e.stopPropagation(), { passive:true });
  }

  function buildWxChip(key, size){
    const w = wxForDate(key);
    if(!w) return null;
    const [dayIcon, dayLabel] = wxIconLabel(w.code);
    const [icon, label] = w.current ? wxIconLabel(w.current.code, w.current.isDay) : [dayIcon, dayLabel];
    const el = document.createElement('span');
    const chipAlerts = wxAlerts(w);
    el.className = 'wx wx-' + size + (w.current ? ' wx-today' : '') + (chipAlerts.length ? ' wx-has-alert' : '') + ' wx-tone-' + wxTone(w.code);
    el.title = `${w.current ? 'Now ' + wxT(w.current.temp) + ' · ' + label + ' · ' : ''}High ${wxT(w.max)} · Low ${wxT(w.min)} · ${dayLabel}`;
    const add = (cls, text)=>{ const s2 = document.createElement('span'); s2.className = cls; s2.textContent = text; el.appendChild(s2); return s2; };
    add('wx-ic', icon);
    if(size === 'cell'){
      const t2 = add('wx-t', '');
      if(w.current){
        const now = document.createElement('span'); now.className = 'wx-now'; now.textContent = wxT(w.current.temp);
        const hi = document.createElement('span'); hi.className = 'wx-lo'; hi.textContent = ' ↑' + wxT(w.max);
        t2.append(now, hi);
      } else {
        t2.appendChild(document.createTextNode(wxT(w.max)));
        // Rain likely? show the chance instead of the low temp (keeps the chip narrow).
        if(w.rain != null && w.rain >= 60){
          const rn = document.createElement('span'); rn.className = 'wx-rain'; rn.textContent = ' ' + Math.round(w.rain) + '%'; rn.title = 'Chance of rain';
          t2.appendChild(rn);
        } else {
          const lo = document.createElement('span'); lo.className = 'wx-lo'; lo.textContent = '/' + wxT(w.min);
          t2.appendChild(lo);
        }
      }
      if(chipAlerts.length) el.title = chipAlerts.map(x=> x[1]).join(' · ') + ' — ' + el.title;
    } else if(size === 'big'){
      if(w.current) add('wx-now', wxT(w.current.temp));
      add('wx-sub', `${w.current ? label + ' · ' : ''}H ${wxT(w.max)} · L ${wxT(w.min)}${w.current ? '' : ' · ' + dayLabel}`);
    } else if(size === 'modal'){
      add('wx-sub-strong', w.current
        ? `Now ${wxT(w.current.temp)} · ${label} · High ${wxT(w.max)} · Low ${wxT(w.min)}`
        : `${dayLabel} · High ${wxT(w.max)} · Low ${wxT(w.min)}`);
    } else {
      add('wx-hl', `${wxT(w.max)} / ${wxT(w.min)}`);
      add('wx-sub', w.current ? `· now ${wxT(w.current.temp)}` : `· ${dayLabel}`);
      if(w.rain != null && w.rain >= 30) add('wx-rain', `💧${Math.round(w.rain)}%`);
      chipAlerts.forEach(([k, text])=> add('wxa wxa-' + k, text));
    }
    if(size !== 'modal'){ makeWxClickable(el, key); el.title += ' — tap for hourly forecast'; }
    return el;
  }

  // ==================== HOURLY FORECAST (tap any weather) ====================
  const WX_HOURLY_TTL = 30 * 60 * 1000;
  const wxHourlyCache = new Map();   // `${wxKey()}|${date}` -> { fetchedAt, hours:[...] }
  let wxDetailKey = null;
  async function fetchHourly(dateKeyStr){
    const ck = `${wxKey()}|${dateKeyStr}`;
    const hit = wxHourlyCache.get(ck);
    if(hit && Date.now() - hit.fetchedAt < WX_HOURLY_TTL) return hit.hours;
    const l = settings.weatherLocation;
    const F = settings.weatherUnit === 'fahrenheit';
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(l.lat)}&longitude=${encodeURIComponent(l.lon)}`
      + `&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,is_day,relative_humidity_2m`
      + `&timezone=auto&start_date=${dateKeyStr}&end_date=${dateKeyStr}`
      + `&temperature_unit=${F ? 'fahrenheit' : 'celsius'}&wind_speed_unit=${F ? 'mph' : 'kmh'}`
      + `&cb=${Math.floor(Date.now() / WX_HOURLY_TTL)}`;
    const res = await fetch(url, { cache:'no-store' });
    if(!res.ok) throw new Error('Hourly weather ' + res.status);
    const j = await res.json();
    const h = j.hourly || {};
    const hours = (h.time || []).map((t, i)=>({
      time: t,
      hour: parseInt(String(t).slice(11, 13), 10),
      temp: h.temperature_2m ? h.temperature_2m[i] : null,
      prob: h.precipitation_probability ? h.precipitation_probability[i] : null,
      precip: h.precipitation ? h.precipitation[i] : null,
      code: h.weather_code ? h.weather_code[i] : null,
      wind: h.wind_speed_10m ? h.wind_speed_10m[i] : null,
      hum: h.relative_humidity_2m ? h.relative_humidity_2m[i] : null,
      isDay: h.is_day ? h.is_day[i] : 1
    }));
    wxHourlyCache.set(ck, { fetchedAt: Date.now(), hours });
    return hours;
  }
  function wxHourLabel(h){
    return fmt12(new Date(2000, 0, 1, h, 0, 0), false);
  }
  function isRainHour(x){ return (x.prob != null && x.prob >= 50) || (x.precip != null && x.precip >= 0.2); }
  // Everything a manager wants to know at a glance for that day.
  function hourlyHighlights(hours){
    const valid = hours.filter(x=> x.temp != null);
    const out = [];
    if(valid.length){
      const hot = valid.reduce((a, b)=> b.temp > a.temp ? b : a);
      const cold = valid.reduce((a, b)=> b.temp < a.temp ? b : a);
      out.push({ kind:'hot', icon:'🌡️', text:`Hottest: <b>${wxT(hot.temp)}</b> at <b>${wxHourLabel(hot.hour)}</b>`, hour: hot.hour });
      out.push({ kind:'cold', icon:'🌙', text:`Coolest: <b>${wxT(cold.temp)}</b> at <b>${wxHourLabel(cold.hour)}</b>`, hour: cold.hour });
    }
    // Rain windows (consecutive rainy hours)
    const windows = [];
    let cur = null;
    hours.forEach(x=>{
      if(isRainHour(x)){
        if(!cur){ cur = { start:x.hour, end:x.hour, peak:x.prob || 0, mm:x.precip || 0 }; windows.push(cur); }
        else { cur.end = x.hour; cur.peak = Math.max(cur.peak, x.prob || 0); cur.mm += (x.precip || 0); }
      } else cur = null;
    });
    if(windows.length){
      const w0 = windows[0];
      const until = w0.end + 1 >= 24 ? 'midnight' : wxHourLabel(w0.end + 1);
      let text = `Rain from <b>${wxHourLabel(w0.start)}</b> until <b>${until}</b>`;
      const extras = [];
      if(w0.peak) extras.push(`up to ${Math.round(w0.peak)}%`);
      if(w0.mm >= 0.1) extras.push(`${w0.mm.toFixed(1)} mm`);
      if(extras.length) text += ` (${extras.join(', ')})`;
      if(windows.length > 1) text += ` · again from <b>${wxHourLabel(windows[1].start)}</b>`;
      out.push({ kind:'rain', icon:'🌧️', text, hour: w0.start });
    } else {
      const withProb = hours.filter(x=> x.prob != null);
      const maxP = withProb.length ? withProb.reduce((a, b)=> b.prob > a.prob ? b : a) : null;
      if(maxP && maxP.prob >= 20) out.push({ kind:'rain-low', icon:'🌦️', text:`Small chance of rain — ${Math.round(maxP.prob)}% around <b>${wxHourLabel(maxP.hour)}</b>`, hour: maxP.hour });
      else out.push({ kind:'dry', icon:'☀️', text:'No rain expected', hour: null });
    }
    const withWind = hours.filter(x=> x.wind != null);
    if(withWind.length){
      const windy = withWind.reduce((a, b)=> b.wind > a.wind ? b : a);
      out.push({ kind:'wind', icon:'💨', text:`Windiest: <b>${Math.round(windy.wind)} ${wxWindUnit()}</b> at <b>${wxHourLabel(windy.hour)}</b>`, hour: windy.hour });
    }
    return out;
  }
  // Temperature line over rain-chance bars, with the hottest hour and "now" marked.
  function buildHourlyChart(hours, isToday){
    const W = 520, H = 200, L = 40, R = 12, T = 26, B = 30;
    const pw = W - L - R, ph = H - T - B;
    const temps = hours.map(x=> x.temp).filter(v=> v != null);
    if(!temps.length) return '';
    let tMin = Math.min(...temps), tMax = Math.max(...temps);
    if(tMax - tMin < 4){ tMax += 2; tMin -= 2; }
    const pad = (tMax - tMin) * 0.12;
    tMin -= pad; tMax += pad;
    const n = hours.length;
    const xAt = i => L + (n <= 1 ? pw / 2 : (i / (n - 1)) * pw);
    const yAt = v => T + (1 - (v - tMin) / (tMax - tMin)) * ph;
    const bw = Math.max(4, pw / n - 3);
    let svg = `<svg class="wxh-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Hourly temperature and chance of rain">`;
    // grid + y labels
    [tMax - pad, (tMin + tMax) / 2, tMin + pad].forEach(v=>{
      const y = yAt(v).toFixed(1);
      svg += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" class="wxh-grid"/>`;
      svg += `<text x="${L - 6}" y="${(+y + 4).toFixed(1)}" text-anchor="end" class="wxh-axis">${Math.round(v)}°</text>`;
    });
    // rain bars
    hours.forEach((x, i)=>{
      const p = x.prob != null ? x.prob : (x.precip ? Math.min(100, x.precip * 40) : 0);
      if(p <= 0) return;
      const bh = (p / 100) * ph;
      svg += `<rect x="${(xAt(i) - bw / 2).toFixed(1)}" y="${(T + ph - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="2" class="wxh-bar${isRainHour(x) ? ' strong' : ''}"><title>${wxHourLabel(x.hour)} · ${Math.round(p)}% rain</title></rect>`;
    });
    // "now" marker
    if(isToday){
      const nowH = new Date().getHours() + new Date().getMinutes() / 60;
      const idx = hours.findIndex(x=> x.hour === Math.floor(nowH));
      if(idx >= 0){
        const nx = (xAt(idx) + (nowH % 1) * (pw / Math.max(1, n - 1))).toFixed(1);
        svg += `<line x1="${nx}" x2="${nx}" y1="${T - 6}" y2="${T + ph}" class="wxh-now"/>`;
        svg += `<text x="${nx}" y="${T - 9}" text-anchor="middle" class="wxh-now-label">Now</text>`;
      }
    }
    // temperature line
    const pts = hours.map((x, i)=> x.temp != null ? `${xAt(i).toFixed(1)},${yAt(x.temp).toFixed(1)}` : null).filter(Boolean);
    svg += `<polyline points="${pts.join(' ')}" class="wxh-line"/>`;
    // hottest + coolest markers
    const valid = hours.map((x, i)=> ({ x, i })).filter(o=> o.x.temp != null);
    const hot = valid.reduce((a, b)=> b.x.temp > a.x.temp ? b : a);
    const cold = valid.reduce((a, b)=> b.x.temp < a.x.temp ? b : a);
    [[hot, 'hot', -10], [cold, 'cold', 20]].forEach(([o, cls, dy])=>{
      const cx = xAt(o.i), cy = yAt(o.x.temp);
      // keep labels inside the chart and clear of the time axis
      let ly = cy + dy;
      if(ly > T + ph - 2) ly = cy - 10;
      if(ly < 12) ly = cy + 20;
      const anchor = o.i <= 1 ? 'start' : (o.i >= n - 2 ? 'end' : 'middle');
      const lx = anchor === 'start' ? cx - 4 : (anchor === 'end' ? cx + 4 : cx);
      svg += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="5" class="wxh-dot ${cls}"/>`;
      svg += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anchor}" class="wxh-dot-label ${cls}">${wxT(o.x.temp)} · ${wxHourLabel(o.x.hour)}</text>`;
    });
    // x labels every 3 h
    hours.forEach((x, i)=>{
      if(x.hour % 3 !== 0) return;
      if(n > 12 && x.hour % 6 !== 0 && cwVW() < 480) return;   // fewer labels on phones
      svg += `<text x="${xAt(i).toFixed(1)}" y="${H - 9}" text-anchor="middle" class="wxh-axis">${wxHourLabel(x.hour)}</text>`;
    });
    svg += `</svg>`;
    return svg;
  }
  // Mouse wheel scrolls a sideways strip. At either end the wheel falls through
  // to the page/panel so normal vertical scrolling still works.
  function enableWheelHScroll(el){
    el.addEventListener('wheel', (e)=>{
      if(el.scrollWidth <= el.clientWidth + 1) return;
      if(Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;          // trackpad sideways swipe: let it be
      const unit = e.deltaMode === 1 ? 32 : (e.deltaMode === 2 ? el.clientWidth : 1);
      const delta = e.deltaY * unit;
      const atStart = el.scrollLeft <= 0 && delta < 0;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 && delta > 0;
      if(atStart || atEnd) return;
      e.preventDefault();
      el.scrollBy({ left: delta, behavior:'instant' });
    }, { passive:false });
  }
  function buildHourlyStrip(hours, isToday, focusHour){
    const strip = document.createElement('div');
    strip.className = 'wxh-strip';
    enableWheelHScroll(strip);
    const valid = hours.filter(x=> x.temp != null);
    const hotHour = valid.length ? valid.reduce((a, b)=> b.temp > a.temp ? b : a).hour : null;
    const nowH = new Date().getHours();
    hours.forEach(x=>{
      const c = document.createElement('div');
      c.className = 'wxh-hour' + (isRainHour(x) ? ' rain' : '') + (x.hour === hotHour ? ' hot' : '') + (isToday && x.hour === nowH ? ' now' : '');
      c.dataset.hour = x.hour;
      const [ic, label] = x.code != null ? wxIconLabel(x.code, x.isDay) : ['·', ''];
      c.title = `${wxHourLabel(x.hour)} · ${label} · ${wxT(x.temp)}` + (x.prob != null ? ` · ${Math.round(x.prob)}% rain` : '') + (x.wind != null ? ` · ${Math.round(x.wind)} ${wxWindUnit()}` : '') + (x.hum != null ? ` · ${Math.round(x.hum)}% humidity` : '');
      const mk = (cls, t)=>{ const e = document.createElement('span'); e.className = cls; e.textContent = t; c.appendChild(e); };
      mk('wxh-time', isToday && x.hour === nowH ? 'Now' : wxHourLabel(x.hour));
      mk('wxh-ic', ic);
      mk('wxh-temp', wxT(x.temp));
      mk('wxh-prob', x.prob != null ? `💧${Math.round(x.prob)}%` : (x.precip ? `${x.precip.toFixed(1)}mm` : '—'));
      if(x.hum != null) mk('wxh-hum', `RH ${Math.round(x.hum)}%`);
      strip.appendChild(c);
    });
    // Scroll to "now" today, otherwise to the rain start / hottest hour.
    requestAnimationFrame(()=>{
      const target = strip.querySelector(`.wxh-hour[data-hour="${focusHour}"]`);
      if(target) strip.scrollLeft = Math.max(0, target.offsetLeft - strip.clientWidth / 2 + target.clientWidth / 2);
    });
    return strip;
  }
  async function openWeatherDetail(key){
    if(wxNeedsSetup()){ openWeatherSettings(); return; }
    if(!wxForDate(key)) return;
    wxDetailKey = key;
    const isToday = key === dateKey(new Date());
    $('#wxModalTitle').textContent = (isToday ? 'Today · ' : '') + toDateObj(key).toLocaleDateString(undefined, { weekday:'long', month:'long', day:'numeric' });
    const body = $('#wxModalBody');
    body.innerHTML = '';
    const built = buildWxCard(key, 'wide');
    if(built){
      const summary = built.cloneNode(true);          // clone = no click handlers
      summary.classList.add('wx-card-modal');
      summary.classList.remove('wx-clickable');
      summary.removeAttribute('role'); summary.removeAttribute('tabindex');
      summary.title = summary.title.replace(' — tap for hourly forecast', '');
      body.appendChild(summary);
    }
    const loading = document.createElement('div');
    loading.className = 'empty-note';
    loading.textContent = 'Loading hourly forecast…';
    body.appendChild(loading);
    const loc = document.createElement('div');
    loc.className = 'wxh-loc';
    loc.textContent = `📍 ${settings.weatherLocation.name} · Open-Meteo`;
    openDrawer('#wxModal');
    try{
      const hours = await fetchHourly(key);
      if(wxDetailKey !== key) return;
      loading.remove();
      if(!hours.length){ body.appendChild(Object.assign(document.createElement('div'), { className:'empty-note', textContent:'No hourly data for this day.' })); return; }
      const hl = hourlyHighlights(hours);
      const list = document.createElement('div');
      list.className = 'wxh-highlights';
      hl.forEach(item=>{
        const row = document.createElement('div');
        row.className = 'wxh-hl wxh-hl-' + item.kind;
        row.innerHTML = `<span class="wxh-hl-ic"></span><span class="wxh-hl-text">${item.text}</span>`;
        row.querySelector('.wxh-hl-ic').textContent = item.icon;
        list.appendChild(row);
      });
      body.appendChild(list);
      const chartWrap = document.createElement('div');
      chartWrap.className = 'wxh-chart-wrap';
      chartWrap.innerHTML = buildHourlyChart(hours, isToday);
      body.appendChild(chartWrap);
      const rainItem = hl.find(x=> x.kind === 'rain');
      const hotItem = hl.find(x=> x.kind === 'hot');
      const focus = isToday ? new Date().getHours() : (rainItem ? rainItem.hour : (hotItem ? hotItem.hour : 12));
      body.appendChild(buildHourlyStrip(hours, isToday, focus));
      body.appendChild(loc);
    }catch(e){
      loading.textContent = navigator.onLine ? 'Could not load the hourly forecast — try again in a moment.' : 'Hourly forecast needs a connection.';
      loading.classList.add('wxh-error');
    }
  }

  // ---------- Settings panel helpers ----------
  // Turns <select data-seg> into a row of tap buttons (the select stays as the source of truth).
  function enhanceSegmented(sel){
    if(sel._seg) return;
    const wrap = document.createElement('div');
    wrap.className = 'st-seg';
    wrap.setAttribute('role', 'radiogroup');
    Array.from(sel.options).forEach(opt=>{
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = opt.textContent;
      b.dataset.value = opt.value;
      b.setAttribute('role', 'radio');
      b.addEventListener('click', ()=>{
        if(sel.value === opt.value) return;
        sel.value = opt.value;
        sel.dispatchEvent(new Event('change', { bubbles:true }));
        syncSegmented();
      });
      wrap.appendChild(b);
    });
    sel.classList.add('st-seg-source');
    sel.after(wrap);
    sel._seg = wrap;
  }
  function syncSegmented(){
    BODY.querySelectorAll('#cwSettingsDrawer select[data-seg]').forEach(sel=>{
      if(!sel._seg) return;
      sel._seg.querySelectorAll('button').forEach(b=>{
        const on = b.dataset.value === sel.value;
        b.classList.toggle('active', on);
        b.setAttribute('aria-checked', on ? 'true' : 'false');
      });
    });
  }
  function renderSettingsHeader(){
    const sub = $('#settingsSubtitle');
    if(sub) sub.textContent = farmLabel() || 'No farm yet';
  }

  const SIDEBAR_BACKLOG_CAP = 4;
  const SIDEBAR_FREQUENT_CAP = 4;
  let frequentShowAll = false, backlogShowAll = false;
  function renderBacklog(){
    const list = $('#backlogList');
    list.innerHTML = '';
    const open = tasks.filter(t=>t.date===null).filter(t=> sbFindMatch(t.name)).sort(taskSortCompare);
    $('#backlogCount').textContent = open.length || '';
    const srBc = $('#srBacklogCount'); if(srBc){ srBc.textContent = open.length > 99 ? '99+' : String(open.length); srBc.hidden = !open.length; }
    if(open.length===0){ list.innerHTML = '<div class="empty-note">No tasks waiting.</div>'; }
    else{
      ((backlogShowAll || sbFindQ) ? open : open.slice(0, SIDEBAR_BACKLOG_CAP)).forEach(t=>{
        const card = buildTaskCard(t);
        const nd = document.createElement('span'); nd.className = 'sb-noday'; nd.textContent = 'No day yet';
        card.querySelector('.task-body').appendChild(nd);
        if(t.priority === 'high' && t.status !== 'done'){
          const tag = document.createElement('span');
          tag.className = 'sb-high-tag';
          tag.textContent = 'High';
          card.querySelector('.task-body').appendChild(tag);
        }
        list.appendChild(card);
      });
      if(open.length > SIDEBAR_BACKLOG_CAP){
        const viewAllBtn = document.createElement('button');
        viewAllBtn.className = 'sb-more';
        viewAllBtn.type = 'button';
        viewAllBtn.textContent = backlogShowAll ? 'Show less' : `Show all ${open.length}`;
        viewAllBtn.addEventListener('click', ()=>{ backlogShowAll = !backlogShowAll; renderBacklog(); initSortables(); });
        list.appendChild(viewAllBtn);
      }
    }
    list.appendChild(buildInlineAddRow('backlog', null));
  }

  // Side panel search: narrows Frequent tasks and Backlog
  var sbFindQ = '';
  function sbFindMatch(name){ return !sbFindQ || String(name || '').toLowerCase().includes(sbFindQ); }
  // ── Repeat tasks (2026-11-01, mockup C7hA6LUcuRzmZUGftc9gG4) ──
  // Every repeating series once, above Frequent tasks: next date (or how many are late), how often and until when,
  // who, how many are done, and the batch(es) running on its next date. Tasks don't keep the rule, so it's read from
  // the gaps between the dates.
  // A batch runs on a day while any of its sheds is placed, not closed yet and before its clean-out
  function batchesOnDate(key){
    return batches.filter(b=>{ const sh = b.sheds || [];
      if(!sh.length) return b.start && b.end && key >= b.start && key <= b.end;
      return sh.some(x=> x.placement && x.placement <= key && !(x.closed && x.closed < key) && (!x.cleanout || x.cleanout >= key)); })
      .sort((a, b)=> String(a.number).localeCompare(String(b.number), undefined, { numeric:true }));
  }
  function batchChipsHtml(key){
    return batchesOnDate(key).map(b=> `<span class="bchip" title="Batch ${escapeHtmlAttr(b.number)}"><i style="background:${colorForBatchNumber(b.number)}"></i>${escapeHtml(b.number)}</span>`).join('');
  }
  // a one-off task that belongs to a batch (weigh-ins, prep, pickups: task.batchNumber) shows that batch too (2026-11-02)
  function taskBatchChipHtml(task){
    if(task.seriesId || !task.batchNumber) return '';
    const n = String(task.batchNumber);
    return `<span class="bchip" title="Batch ${escapeHtmlAttr(n)}"><i style="background:${colorForBatchNumber(n)}"></i>${escapeHtml(n)}</span>`;
  }
  let repeatMemo = { list: null, n: -1, map: null };
  function repeatSeriesMap(){
    if(repeatMemo.list === tasks && repeatMemo.n === tasks.length && repeatMemo.map) return repeatMemo.map;
    const m = new Map();
    tasks.forEach(t=>{ if(!t.seriesId || !t.date) return; let g = m.get(t.seriesId); if(!g){ g = []; m.set(t.seriesId, g); } g.push(t); });
    m.forEach((g, id)=>{ g.sort((a, b)=> a.date.localeCompare(b.date)); g.rule = repeatRuleOf(g.map(t=> t.date)); });
    repeatMemo = { list: tasks, n: tasks.length, map: m };
    return m;
  }
  function repeatRuleOf(dates){
    const d = [...new Set(dates)].sort(); if(d.length < 2) return 'Repeats';
    const gaps = d.slice(1).map((k, i)=> Math.round((toDateObj(k) - toDateObj(d[i])) / 86400000));
    const all = n=> gaps.every(g=> g === n);
    if(all(1)) return 'Every day';
    if(gaps.every(g=> g >= 1 && g <= 3) && gaps.some(g=> g > 1) && !d.slice(1).some(isWeekendKey)) return 'Every weekday';   // the first day may be a weekend
    if(all(2)) return 'Every 2 days'; if(all(7)) return 'Every week'; if(all(14)) return 'Every 2 weeks';
    if(gaps.every(g=> g >= 28 && g <= 31)) return 'Every month';
    // no standard pattern: say its usual gap
    const cnt = {}; gaps.forEach(g=> cnt[g] = (cnt[g] || 0) + 1); const mode = +Object.keys(cnt).sort((a, b)=> cnt[b] - cnt[a])[0];
    return mode === 1 ? 'Most days' : mode === 7 ? 'About weekly' : `About every ${mode} days`;
  }
  function repeatRuleFor(t){ const g = t && t.seriesId ? repeatSeriesMap().get(t.seriesId) : null; return g ? g.rule : 'Repeats'; }
  function renderRepeatTasks(){
    const box = $('#repeatList'); if(!box) return;
    const today = dateKey(new Date()), out = [];
    repeatSeriesMap().forEach(g=>{
      const open = g.filter(t=> t.status !== 'done'); if(!open.length) return;
      const late = open.filter(t=> t.date < today), next = open.find(t=> t.date >= today) || open[open.length - 1];
      const done = g.length - open.length, last = g[g.length - 1];
      if(!sbFindMatch(next.name)) return;
      out.push({ next, late: late.length, done, total: g.length, rule: g.rule, until: last.date, sortKey: late.length ? '0' + late[0].date : '1' + next.date });
    });
    out.sort((a, b)=> a.sortKey.localeCompare(b.sortKey));
    $('#repeatCount').textContent = out.length || '';
    $('#repeatSec').hidden = !out.length && !sbFindQ;
    if(!out.length){ box.innerHTML = '<div class="empty-note">No repeating tasks.</div>'; return; }
    box.innerHTML = out.map(r=>{
      const when = r.late ? `<em class="rp-late">${r.late} late</em>` : `<em>${r.next.date === today ? 'Today' : escapeHtml(formatShort(r.next.date))}</em>`;
      const who = (r.next.assignees || []).join(', ') || 'nobody yet';
      return `<div class="rp-row"><button type="button" class="rp-main" data-rp-open="${escapeHtmlAttr(r.next.id)}" title="Open the next one">
        <span class="rp-top"><b>${escapeHtml(r.next.name)}</b>${when}</span>
        <span class="rp-sub">${escapeHtml(r.rule)}${r.next.rep && r.next.rep.age != null ? ' from day ' + escapeHtml(String(r.next.rep.age)) : ''} · until ${r.next.rep && r.next.rep.batch ? 'batch ' + escapeHtml(r.next.rep.batch) + ' ends' : escapeHtml(formatShort(r.until))} · ${escapeHtml(who)}</span>
        <span class="rp-meta">${batchChipsHtml(r.next.date)}<span>${r.done} of ${r.total} done</span></span></button>
        <span class="rp-acts"><button type="button" data-rp-edit="${escapeHtmlAttr(r.next.id)}" title="Edit this repeating task (name, people, notes) for every day still to come">Edit</button><button type="button" data-rp-extend="${escapeHtmlAttr(r.next.seriesId)}" title="Add more days to this repeating task">Extend</button></span></div>`; }).join('');
  }
  document.addEventListener('click', (e)=>{ const b = e.target.closest && e.target.closest('[data-rp-open]'); if(b) openTaskDetailModal(b.dataset.rpOpen); });
  // Edit: the next one, with "apply to the rest of the series" ticked
  document.addEventListener('click', (e)=>{ const b = e.target.closest && e.target.closest('[data-rp-edit]'); if(!b) return;
    openEditTaskModal(b.dataset.rpEdit); const c = $('#editTaskApplySeriesInput'); if(c) c.checked = true; });
  // Extend: more days on the same pattern (2026-11-01)
  const REPEAT_STEP = { 'Every day':'daily', 'Every weekday':'weekdays', 'Every 2 days':'every2days', 'Every week':'weekly', 'Every 2 weeks':'biweekly', 'Every month':'monthly' };
  function repeatExtend(seriesId, until){
    const g = repeatSeriesMap().get(seriesId); if(!g || !g.length) return;
    const last = g[g.length - 1], rule = REPEAT_STEP[g.rule];
    // no standard pattern: use the most common gap between its days
    let gap = 1; if(!rule){ const d = [...new Set(g.map(t=> t.date))].sort(), cnt = {};
      d.slice(1).forEach((k, i)=>{ const n = Math.round((toDateObj(k) - toDateObj(d[i])) / 86400000); cnt[n] = (cnt[n] || 0) + 1; });
      gap = +Object.keys(cnt).sort((a, b)=> cnt[b] - cnt[a])[0] || 1; }
    const snap = captureUndo(); let cur = last.date, n = 0;
    while(n < 366){
      if(rule === 'monthly') cur = addMonthsStr(last.date, n + 1);
      else if(rule === 'daily' || rule === 'weekdays'){ cur = addDaysStr(cur, 1); if(rule === 'weekdays') while(isWeekendKey(cur)) cur = addDaysStr(cur, 1); }
      else if(rule === 'every2days') cur = addDaysStr(cur, 2); else if(rule === 'weekly') cur = addDaysStr(cur, 7); else if(rule === 'biweekly') cur = addDaysStr(cur, 14);
      else cur = addDaysStr(cur, gap);
      if(cur > until) break;
      const meta = { seriesId, assignees: (last.assignees || []).slice() };
      ['cat', 'notes', 'priority', 'shedNum'].forEach(k=>{ if(last[k] != null) meta[k] = last[k]; });
      if((last.subs || []).length) meta.subs = freshSubs(last.subs);
      addTask(last.name, last.icon, cur, meta); n++;
    }
    if(!n){ showToast('Nothing to add — it already runs that far.'); return; }
    addHistory('Recurring task extended', `"${last.name}" — ${n} more day${n === 1 ? '' : 's'}, now until ${formatFull(until)}`);
    offerUndo(`"${last.name}" extended by ${n} day${n === 1 ? '' : 's'} to ${formatShort(until)}`, snap);
    persist(); renderAll();
  }
  // ---------- Repeat until the batch ends (2026-11-05, canvas TRArefmApo1FgxG4MMYDyy) ----------
  // The task's batch: the newest one running today, else the next one coming. Bird age counts from its
  // first shed placed (placement day = day 0). It ends on the last shed's close, else its clean-out.
  function repBatch(){
    const today = dateKey(new Date());
    const live = batches.filter(b=> b.start && b.end && b.end >= today);
    const pick = list=> list.sort((a, c)=> String(c.start).localeCompare(String(a.start)))[0] || null;
    return pick(live.filter(b=> b.start <= today)) || live.sort((a, c)=> String(a.start).localeCompare(String(c.start)))[0] || null;
  }
  function repBatchEnd(b){
    const ends = ((b && b.sheds) || []).map(s=> s.closed || s.cleanout || s.placement).filter(Boolean).sort();
    return ends.length ? ends[ends.length - 1] : (b && b.end) || null;
  }
  let repStart = 'date', repEnd = 'date';
  function repAgeVal(){ const n = parseInt($('#repAgeInput').value, 10); return Number.isFinite(n) && n >= 0 && n <= 80 ? n : null; }
  function dateValFromAge(b){ const n = repAgeVal(); return b && b.start && n != null ? addDaysStr(b.start, n) : null; }
  // The task form's Starts / Ends choices and the line that says what will happen
  function repRefresh(){
    const on = $('#editTaskRepeatSelect').value !== 'none', b = repBatch(), sum = $('#repSummary');
    if(!b){ repStart = 'date'; repEnd = 'date'; }
    BODY.querySelectorAll('#repStartChips [data-rep-start]').forEach(x=>{ x.classList.toggle('on', x.dataset.repStart === repStart); x.disabled = x.dataset.repStart === 'age' && !b; });
    BODY.querySelectorAll('#repEndChips [data-rep-end]').forEach(x=>{ x.classList.toggle('on', x.dataset.repEnd === repEnd); x.disabled = x.dataset.repEnd === 'batch' && !b; });
    $('#repAgeRow').hidden = repStart !== 'age';
    $('#repUntilWrap').hidden = repEnd === 'batch';
    sum.classList.remove('warn');
    if(!on){ sum.textContent = ''; return; }
    if(!b){ sum.textContent = 'Bird age and batch end need a batch with sheds (Settings › Farm & staff › Add a batch).'; return; }
    if(repStart === 'age'){ const d = dateValFromAge(b); if(d) $('#editTaskDateInput').value = d; }
    const start = $('#editTaskDateInput').value, until = repEnd === 'batch' ? repBatchEnd(b) : $('#editTaskUntilInput').value;
    const rule = REPEAT_LABELS[$('#editTaskRepeatSelect').value] || 'Repeats';
    if(!start){ sum.textContent = 'Pick the first date above.'; return; }
    const from = repStart === 'age' ? `from day ${repAgeVal()} (${formatShort(start)})` : `from ${formatShort(start)}`;
    const to = repEnd === 'batch' ? `until batch ${b.number} ends (${formatShort(until)} for now)` : (until ? `until ${formatShort(until)}` : '');
    sum.textContent = `${rule} ${from} ${to}.`.replace(/\s+\./, '.');
    if(until && until <= start){ sum.classList.add('warn'); sum.textContent = repEnd === 'batch' ? `Day ${repAgeVal()} (${formatShort(start)}) is after batch ${b.number} ends (${formatShort(until)}).` : 'The end date is before the first date.'; }
  }
  // A series that ends with its batch keeps rep:{ batch, rule, to } on every day. When the farm moves
  // the batch's end, the open days after the new end come off (ticked ones stay) or days are added after
  // `to`. Days someone deleted inside the run stay deleted. Day ids are <series>_<date>, so two devices
  // adding the same day make one task.
  function reconcileBatchRepeats(){
    const groups = new Map();
    tasks.forEach(t=>{ if(t.seriesId && t.date && t.rep && t.rep.batch){ let g = groups.get(t.seriesId); if(!g) groups.set(t.seriesId, g = []); g.push(t); } });
    let changed = 0;
    groups.forEach((g, sid)=>{
      const b = batches.find(x=> String(x.number) === String(g[0].rep.batch));
      const end = repBatchEnd(b); if(!end) return;
      g.sort((a, c)=> a.date.localeCompare(c.date));
      const to = g.map(t=> t.rep.to || t.date).sort().pop(), rule = g[0].rep.rule;
      if(end === to) return;
      const first = g[0], last = g[g.length - 1];
      let n = 0;
      if(end < to){
        const drop = new Set(g.filter(t=> t.date > end && t.status !== 'done').map(t=> t.id));
        if(drop.size){ tasks = tasks.filter(t=> !drop.has(t.id)); n = -drop.size; }
      } else {
        repeatDates(rule, first.date, to, end).forEach(d=>{
          const id = sid + '_' + d; if(tasks.some(t=> t.id === id)) return;
          const meta = { id, seriesId: sid, rep: Object.assign({}, first.rep), assignees: (last.assignees || []).slice() };
          ['cat', 'notes', 'priority', 'shedNum'].forEach(k=>{ if(last[k] != null) meta[k] = last[k]; });
          if((last.subs || []).length) meta.subs = freshSubs(last.subs);
          addTask(last.name, last.icon, d, meta); n++;
        });
      }
      tasks.forEach(t=>{ if(t.seriesId === sid && t.rep) t.rep = Object.assign({}, t.rep, { to: end }); });
      if(n) addHistory('Repeat follows the batch', `"${first.name}" — batch ${b.number} now ends ${formatFull(end)}: ${n > 0 ? n + ' day' + (n === 1 ? '' : 's') + ' added' : (-n) + ' open day' + (n === -1 ? '' : 's') + ' taken off'}`);
      changed++;
    });
    return changed;
  }
  document.addEventListener('click', (e)=>{ const b = e.target.closest && e.target.closest('[data-rp-extend]'); if(!b) return;
    const g = repeatSeriesMap().get(b.dataset.rpExtend); if(!g) return; const last = g[g.length - 1].date, sid = b.dataset.rpExtend;
    const nb = batches.filter(x=> x.end && x.end > last).sort((a, c)=> c.end.localeCompare(a.end))[0];
    plMenu(b, `Extend "${g[0].name}"`, `${g.rule} · now until ${formatShort(last)}`, [
      { ic:'＋', label:'1 more week', note: formatShort(addDaysStr(last, 7)), act: ()=> repeatExtend(sid, addDaysStr(last, 7)) },
      { ic:'＋', label:'2 more weeks', note: formatShort(addDaysStr(last, 14)), act: ()=> repeatExtend(sid, addDaysStr(last, 14)) },
      { ic:'＋', label:'4 more weeks', note: formatShort(addDaysStr(last, 28)), act: ()=> repeatExtend(sid, addDaysStr(last, 28)) },
      ...(nb ? [{ ic:'⟶', label:`Until batch ${nb.number}'s clean-out`, note: formatShort(nb.end), act: ()=> repeatExtend(sid, nb.end) }] : [])]); });
  function renderFrequentTasks(){
    const box = $('#frequentList');
    box.innerHTML = '';
    const more = $('#frequentMore');
    more.innerHTML = '';
    $('#frequentCount').textContent = frequentTemplates.length || '';
    if(!frequentTemplates.length){
      box.innerHTML = '<div class="empty-note">Check "Save as a frequent task" when adding a task to build this list.</div>';
      return;
    }
    const pool = frequentTemplates.filter(f=> sbFindMatch(f.name));
    if(!pool.length){ box.innerHTML = '<div class="empty-note">No frequent task matches.</div>'; return; }
    const shown = (frequentShowAll || sbFindQ) ? pool : pool.slice(0, SIDEBAR_FREQUENT_CAP);
    shown.forEach(item=> box.appendChild(buildFrequentChip(item)));
    if(!sbFindQ && frequentTemplates.length > SIDEBAR_FREQUENT_CAP){
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sb-more';
      btn.textContent = frequentShowAll ? 'Show less' : `Show all ${frequentTemplates.length}`;
      btn.addEventListener('click', ()=>{ frequentShowAll = !frequentShowAll; renderFrequentTasks(); initSortables(); });
      more.appendChild(btn);
    }
  }

  // ==================== SIDEBAR ====================
  // Task icons: line icons picked from the task's name, so every card reads as
  // one set. Icons from Lucide (https://lucide.dev), ISC License,
  // Copyright (c) Lucide Contributors. A custom image icon (URL) is kept as-is.
  const TASK_ICONS = {
    'bird':'<path d="M16 7h.01"/><path d="M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20"/><path d="m20 7 2 .5-2 .5"/><path d="M10 18v3"/><path d="M14 17.75V21"/><path d="M7 18a6 6 0 0 0 3.84-10.61"/>',
    'bug':'<path d="M12 20v-9"/><path d="M14 7a4 4 0 0 1 4 4v3a6 6 0 0 1-12 0v-3a4 4 0 0 1 4-4z"/><path d="M14.12 3.88 16 2"/><path d="M21 21a4 4 0 0 0-3.81-4"/><path d="M21 5a4 4 0 0 1-3.55 3.97"/><path d="M22 13h-4"/><path d="M3 21a4 4 0 0 1 3.81-4"/><path d="M3 5a4 4 0 0 0 3.55 3.97"/><path d="M6 13H2"/><path d="m8 2 1.88 1.88"/><path d="M9 7.13V6a3 3 0 1 1 6 0v1.13"/>',
    'circle-check-big':'<path d="M21.801 10A10 10 0 1 1 17 3.335"/><path d="m9 11 3 3L22 4"/>',
    'clipboard-check':'<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
    'clipboard-list':'<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
    'droplet':'<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
    'droplets':'<path d="M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z"/><path d="M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97"/>',
    'egg':'<path d="M12 2C8 2 4 8 4 14a8 8 0 0 0 16 0c0-6-4-12-8-12"/>',
    'fan':'<path d="M10.827 16.379a6.082 6.082 0 0 1-8.618-7.002l5.412 1.45a6.082 6.082 0 0 1 7.002-8.618l-1.45 5.412a6.082 6.082 0 0 1 8.618 7.002l-5.412-1.45a6.082 6.082 0 0 1-7.002 8.618l1.45-5.412Z"/><path d="M12 12v.01"/>',
    'fence':'<path d="M4 3 2 5v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5Z"/><path d="M6 8h4"/><path d="M6 18h4"/><path d="m12 3-2 2v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5Z"/><path d="M14 8h4"/><path d="M14 18h4"/><path d="m20 3-2 2v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5Z"/>',
    'flame':'<path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/>',
    'hammer':'<path d="m15 12-9.373 9.373a1 1 0 0 1-3.001-3L12 9"/><path d="m18 15 4-4"/><path d="m21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172v-.344a2 2 0 0 0-.586-1.414l-1.657-1.657A6 6 0 0 0 12.516 3H9l1.243 1.243A6 6 0 0 1 12 8.485V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5"/>',
    'heart-pulse':'<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/><path d="M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>',
    'lightbulb':'<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
    'notebook-pen':'<path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/><path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z"/>',
    'package':'<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/>',
    'paintbrush':'<path d="m14.622 17.897-10.68-2.913"/><path d="M18.376 2.622a1 1 0 1 1 3.002 3.002L17.36 9.643a.5.5 0 0 0 0 .707l.944.944a2.41 2.41 0 0 1 0 3.408l-.944.944a.5.5 0 0 1-.707 0L8.354 7.348a.5.5 0 0 1 0-.707l.944-.944a2.41 2.41 0 0 1 3.408 0l.944.944a.5.5 0 0 0 .707 0z"/><path d="M9 8c-1.804 2.71-3.97 3.46-6.583 3.948a.507.507 0 0 0-.302.819l7.32 8.883a1 1 0 0 0 1.185.204C12.735 20.405 16 16.792 16 15"/>',
    'pill':'<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>',
    'rat':'<path d="M13 22H4a2 2 0 0 1 0-4h12"/><path d="M13.236 18a3 3 0 0 0-2.2-5"/><path d="M16 9h.01"/><path d="M16.82 3.94a3 3 0 1 1 3.237 4.868l1.815 2.587a1.5 1.5 0 0 1-1.5 2.1l-2.872-.453a3 3 0 0 0-3.5 3"/><path d="M17 4.988a3 3 0 1 0-5.2 2.052A7 7 0 0 0 4 14.015 4 4 0 0 0 8 18"/>',
    'scale':'<path d="M12 3v18"/><path d="m19 8 3 8a5 5 0 0 1-6 0zV7"/><path d="M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1"/><path d="m5 8 3 8a5 5 0 0 1-6 0zV7"/><path d="M7 21h10"/>',
    'scissors':'<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>',
    'shovel':'<path d="M21.56 4.56a1.5 1.5 0 0 1 0 2.122l-.47.47a3 3 0 0 1-4.212-.03 3 3 0 0 1 0-4.243l.44-.44a1.5 1.5 0 0 1 2.121 0z"/><path d="M3 22a1 1 0 0 1-1-1v-3.586a1 1 0 0 1 .293-.707l3.355-3.355a1.205 1.205 0 0 1 1.704 0l3.296 3.296a1.205 1.205 0 0 1 0 1.704l-3.355 3.355a1 1 0 0 1-.707.293z"/><path d="m9 15 7.879-7.878"/>',
    'skull':'<path d="m12.5 17-.5-1-.5 1h1z"/><path d="M15 22a1 1 0 0 0 1-1v-1a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20v1a1 1 0 0 0 1 1z"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="12" r="1"/>',
    'spray-can':'<path d="M3 3h.01"/><path d="M7 5h.01"/><path d="M11 7h.01"/><path d="M3 7h.01"/><path d="M7 9h.01"/><path d="M3 11h.01"/><rect width="4" height="4" x="15" y="5"/><path d="m19 9 2 2v10c0 .6-.4 1-1 1h-6c-.6 0-1-.4-1-1V11l2-2"/><path d="m13 14 8-2"/><path d="m13 19 8-2"/>',
    'sprout':'<path d="M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4 4 4 0 0 0-4 4c0 2 1 3 1 5a5 5 0 0 1-1 3"/><path d="M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4"/><path d="M5 21h14"/>',
    'syringe':'<path d="m18 2 4 4"/><path d="m17 7 3-3"/><path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5"/><path d="m9 11 4 4"/><path d="m5 19-3 3"/><path d="m14 4 6 6"/>',
    'thermometer':'<path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/>',
    'tractor':'<path d="m10 11 11 .9a1 1 0 0 1 .8 1.1l-.665 4.158a1 1 0 0 1-.988.842H20"/><path d="M16 18h-5"/><path d="M18 5a1 1 0 0 0-1 1v5.573"/><path d="M3 4h8.129a1 1 0 0 1 .99.863L13 11.246"/><path d="M4 11V4"/><path d="M7 15h.01"/><path d="M8 10.1V4"/><circle cx="18" cy="18" r="2"/><circle cx="7" cy="15" r="5"/>',
    'trash-2':'<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    'truck':'<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
    'warehouse':'<path d="M18 21V10a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1v11"/><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 1.132-1.803l7.95-3.974a2 2 0 0 1 1.837 0l7.948 3.974A2 2 0 0 1 22 8z"/><path d="M6 13h12"/><path d="M6 17h12"/>',
    'wheat':'<path d="M2 22 16 8"/><path d="M3.47 12.53 5 11l1.53 1.53a3.5 3.5 0 0 1 0 4.94L5 19l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M7.47 8.53 9 7l1.53 1.53a3.5 3.5 0 0 1 0 4.94L9 15l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M11.47 4.53 13 3l1.53 1.53a3.5 3.5 0 0 1 0 4.94L13 11l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M20 2h2v2a4 4 0 0 1-4 4h-2V6a4 4 0 0 1 4-4Z"/><path d="M11.47 17.47 13 19l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L5 19l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z"/><path d="M15.47 13.47 17 15l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L9 15l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z"/><path d="M19.47 9.47 21 11l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L13 11l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z"/>',
    'wrench':'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z"/>',
    'zap':'<path d="M15.914 4a1.5 1.5 0 00-2.474-1.561l-9 9A1.5 1.5 0 005.5 14h4.002a.5.5 0 01.471.666L8.086 20a1.5 1.5 0 002.475 1.56l9-9A1.5 1.5 0 0018.5 10h-3.997a.5.5 0 01-.472-.667z"/>'
  };
  const TASK_ICON_RULES = [
    [/vaccin|inject|syringe|jab/i, 'syringe', 'red'],
    [/medic|treatment|antibiotic|vitamin|\bpills?\b|\bdose/i, 'pill', 'red'],
    [/\begg/i, 'egg', 'amber'],
    [/\brats?\b|ratbait|rodent|mouse|mice|bait/i, 'rat', 'red'],
    [/pest|insect|\bfly\b|flies|beetle|bug|spider/i, 'bug', 'red'],
    [/grass|\bmow|\bhoe\b|weed|garden|landscap|\bplants?\b|\btrees?\b|prune/i, 'sprout', 'green'],
    [/clean|wash|disinfect|sanitiz|scrub|spray/i, 'spray-can', 'blue'],
    [/foot ?bath|water|drink|nipple|flush|pipe|tank|cool ?pad|coolpad|mist|fogger/i, 'droplets', 'blue'],
    [/\bfan|ventilat|tunnel|inlet|\bair\b/i, 'fan', 'blue'],
    [/\btemp|thermo|brood/i, 'thermometer', 'red'],
    [/\bgas\b|burner|heater|flame/i, 'flame', 'amber'],
    [/weigh|weight|\bscale/i, 'scale', 'amber'],
    [/chick|bird|broiler|chicken|flock|catch|placement/i, 'bird', 'amber'],
    [/feed|auger|silo|grain|hopper/i, 'wheat', 'amber'],
    [/litter|sweep|shovel|manure|\bdig/i, 'shovel', 'amber'],
    [/waste|rubbish|trash|garbage|\bbin\b|dispos/i, 'trash-2', 'muted'],
    [/light|lamp|bulb/i, 'lightbulb', 'amber'],
    [/electric|generator|power|battery|motor|wiring/i, 'zap', 'amber'],
    [/tractor/i, 'tractor', 'green'],
    [/truck|deliver|pick ?up|transport|collect|haul/i, 'truck', 'muted'],
    [/fence|gate|range/i, 'fence', 'green'],
    [/paint/i, 'paintbrush', 'muted'],
    [/r&m|repair|\bfix|replace|patch|install|weld|snip|\bcover|\bholes?\b|maint/i, 'wrench', 'muted'],
    [/order|stock|supply|supplies|package|parcel/i, 'package', 'muted'],
    [/shed|house|building|warehouse|store ?room/i, 'warehouse', 'muted'],
    [/mortality|cull|record|\blog\b|note|report|count|tally/i, 'notebook-pen', 'muted'],
    [/check|inspect|audit|test|verify|monitor/i, 'clipboard-check', 'muted']
  ];
  const TASK_ICON_TONES = ['tone-green', 'tone-red', 'tone-blue', 'tone-amber', 'tone-muted'];
  function taskIconFor(name){ return TASK_ICON_RULES.find(r=> r[0].test(name || '')) || [null, 'circle-check-big', 'muted']; }
  function taskIconSvg(key){ return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TASK_ICONS[key]}</svg>`; }
  function taskIconHtml(name, icon){
    if(icon && /^https?:\/\//.test(icon)) return `<span class="task-icon"><img src="${escapeHtmlAttr(icon)}" alt=""></span>`;
    const r = taskIconFor(name);
    return `<span class="task-icon sb-ic tone-${r[2]}">${taskIconSvg(r[1])}</span>`;
  }
  function renderTaskIcon(el, name, icon){
    if(!el) return;
    el.classList.remove('sb-ic', ...TASK_ICON_TONES);
    if(icon && /^https?:\/\//.test(icon)){ renderIconInto(el, icon); return; }
    const r = taskIconFor(name);
    el.innerHTML = taskIconSvg(r[1]);
    el.classList.add('sb-ic', 'tone-' + r[2]);
  }
  function renderRailBatch(){
    const btn = $('#srBatchBtn');
    if(!btn) return;
    const today = dateKey(new Date());
    const running = batches.filter(b=> today >= b.start && today <= b.end).sort((a,b)=> a.start.localeCompare(b.start));
    const b = running.length ? running[running.length-1] : batches.filter(x=> x.start > today).sort((x,y)=> x.start.localeCompare(y.start))[0];
    if(!b){ btn.hidden = true; return; }
    const on = today >= b.start;
    btn.hidden = false;
    btn.dataset.cb = b.number;
    btn.title = on ? `Batch ${b.number} · Day ${batchAgeOn(b, today)}` : `Next batch ${b.number} · starts ${formatShort(b.start)}`;
    btn.setAttribute('aria-label', btn.title);
    btn.innerHTML = `<span class="sr-dot" style="background:${colorForBatchNumber(b.number)}"></span><span class="sr-day">${on ? 'D' + batchAgeOn(b, today) : 'Next'}</span><span class="sr-num">#${escapeHtml(b.number)}</span>`;
  }
  function renderActiveBatchCard(){
    renderRailBatch();
    const box = $('#sbActiveBatch');
    if(!box) return;
    const today = dateKey(new Date());
    const live = liveBatches();
    if(live.length > 1){
      // Changeover: the old batch finishing shed by shed, the new one being placed
      box.innerHTML = live.map((b, i)=>{
        const starting = i === live.length - 1;
        const sh = (b.sheds || []);
        const outs = sh.map(x=> x.cleanout).filter(Boolean).sort(), ins = sh.map(x=> x.placement).filter(Boolean).sort();
        const placed = sh.filter(x=> x.placement && x.placement <= today).length;
        const stillIn = sh.filter(x=> x.placement && x.placement <= today && (!x.cleanout || x.cleanout >= today)).length;
        const total = Math.max(1, Math.round((toDateObj(b.end) - toDateObj(b.start)) / 86400000));
        const pct = today >= b.start ? Math.min(100, Math.max(2, Math.round(batchAgeOn(b, today) / total * 100))) : 3;
        const line = starting
          ? (placed ? `${placed} of ${sh.length || '—'} sheds placed` : `First placement ${formatShort(ins[0] || b.start)} · 0 of ${sh.length || '—'} placed`)
          : `Day ${batchAgeOn(b, today)} · ${sh.length ? stillIn + ' of ' + sh.length + ' sheds still in' : 'running'}`;
        const sub = starting ? `Placements ${formatShort(ins[0] || b.start)} – ${formatShort(ins[ins.length - 1] || b.start)}`
          : `Clean-outs ${formatShort(outs[0] || b.end)} – ${formatShort(outs[outs.length - 1] || b.end)}`;
        return `<button type="button" class="cur-batch cb-phase ${starting ? 'starting' : 'finishing'}" data-cb="${escapeHtmlAttr(b.number)}" title="Batch details">
          <span class="cb-top"><span class="cb-k">${starting ? 'Starting' : 'Finishing'}</span></span>
          <span class="cb-main"><b class="cb-num">#${escapeHtml(b.number)}</b></span>
          <span class="cb-line">${escapeHtml(line)}</span>
          <span class="cb-bar" aria-hidden="true"><span style="width:${pct}%"></span></span>
          <span class="cb-sub">${escapeHtml(sub)}</span></button>`;
      }).join('');
      box.querySelectorAll('[data-cb]').forEach(el=> el.addEventListener('click', ()=> openBatchInfo(el.dataset.cb)));
      return;
    }
    const running = live.filter(b=> today >= b.start);
    const active = running[0];
    const next = active ? null : batches.filter(b=> b.start > today).sort((a,b)=> a.start.localeCompare(b.start))[0];
    const b = active || next;
    if(!b){ box.innerHTML = ''; return; }
    const sheds = (b.sheds || []).length;
    const total = Math.max(1, Math.round((toDateObj(b.end) - toDateObj(b.start)) / 86400000));
    const pct = active ? Math.min(100, Math.max(0, Math.round(batchAgeOn(b, today) / total * 100))) : 0;
    const daysTo = Math.round((toDateObj(b.start) - toDateObj(today)) / 86400000);
    const left = Math.round((toDateObj(b.end) - toDateObj(today)) / 86400000);
    box.innerHTML = `<button type="button" class="cur-batch ${active ? 'is-active' : 'is-next'}" id="curBatchBtn" title="Batch details">
      <span class="cb-top"><span class="cb-k">${active ? 'Current batch' : 'Next batch'}</span><svg class="cb-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></span>
      <span class="cb-main"><b class="cb-num">#${escapeHtml(b.number)}</b><span class="cb-day">${active ? 'Day ' + batchAgeOn(b, today) : (daysTo === 1 ? 'starts tomorrow' : 'starts in ' + daysTo + ' days')}</span>${active && left >= 0 ? `<span class="cb-left">${left} day${left === 1 ? '' : 's'} left</span>` : ''}</span>
      ${active ? `<span class="cb-bar" aria-hidden="true"><span style="width:${pct}%"></span></span>` : ''}
      <span class="cb-dates"><span>${active ? 'Placed' : 'Starts'} ${escapeHtml(formatShort(b.start))}</span><span>Out ${escapeHtml(formatShort(b.end))}</span></span>${sheds ? `<span class="cb-sheds">${sheds} shed${sheds === 1 ? '' : 's'}</span>` : ''}
    </button>`;
    box.querySelector('#curBatchBtn').addEventListener('click', ()=> openBatchInfo(b.number));
  }

  function renderBatches(){
    const box = $('#batchesList');
    box.innerHTML = '';
    $('#batchesCount').textContent = batches.length || '';
    if(batches.length===0){ box.innerHTML = '<div class="empty-note">No batches yet. Tap New batch below to set one up.</div>'; return; }
    const bRank = b=>{ const t = dateKey(new Date()); return t < b.start ? 1 : t > b.end ? 2 : 0; };
    batches.slice().sort((a,b)=> bRank(a) - bRank(b) || (bRank(a) === 2 ? b.start.localeCompare(a.start) : a.start.localeCompare(b.start))).forEach(b=>{
      const row = document.createElement('div');
      row.className = 'batch-row';
      const c = colorForBatchNumber(b.number);
      const bToday = dateKey(new Date());
      const shedCount = (b.sheds || []).length;
      const shedTxt = shedCount ? ` · ${shedCount} shed${shedCount === 1 ? '' : 's'}` : '';
      const bState = bToday < b.start ? 'upcoming' : bToday > b.end ? 'ended' : 'active';
      const bChip = { active:['active','Active'], upcoming:['soon','Upcoming'], ended:['done','Finished'] }[bState];
      row.classList.add('b-' + bState);
      const bSub = bState === 'active' ? `Day ${batchAgeOn(b, bToday)}${shedTxt} · ends ${formatShort(b.end)}`
        : bState === 'upcoming' ? `Starts ${formatShort(b.start)}${shedTxt}` : `${formatShort(b.start)} – ${formatFull(b.end)}`;
      row.innerHTML = `
        <div class="b-top">
          <span class="batch-swatch" style="background:${c}"></span>
          <span class="b-num">#${escapeHtml(b.number)}</span>
          <span class="sb-chip ${bChip[0]}">${bChip[1]}</span>
          <span class="b-actions"><button class="edit-batch" title="Edit" aria-label="Edit batch #${escapeHtmlAttr(b.number)}">✎</button><button class="remove-batch" title="Remove batch" aria-label="Remove batch #${escapeHtmlAttr(b.number)}">✕</button></span>
        </div>
        <div class="b-range" title="${formatFull(b.start)} – ${formatFull(b.end)}">${bSub}</div>
        ${(b.sheds||[]).some(sh=> !sh.placement) && bState !== 'ended' ? `<button type="button" class="sb-chip warn batch-needs-cleanout" title="Add the chicks-in date">${(()=>{ const u = b.sheds.filter(sh=> !sh.placement).map(sh=> sh.shed); return (u.length === 1 ? 'Shed ' + escapeHtml(u[0]) : 'Sheds ' + u.map(escapeHtml).join(', ')) + ': no chicks-in yet'; })()}</button>`
          : (b.sheds||[]).some(sh=> sh.placement && !sh.cleanout) ? '<button type="button" class="sb-chip warn batch-needs-cleanout">Needs cleanout date</button>' : ''}`;
      row.querySelector('.edit-batch').addEventListener('click', ()=> openBatchModal(b));
      const needs = row.querySelector('.batch-needs-cleanout');
      if(needs) needs.addEventListener('click', ()=>{ openBatchModal(b); bwShow(3); });
      row.querySelector('.remove-batch').addEventListener('click', function(){
        if(this.dataset.pending!=='true'){
          this.dataset.pending = 'true';
          this.textContent = '⚠';
          this.title = 'Click again to confirm';
          clearTimeout(this._t);
          this._t = setTimeout(()=>{ this.dataset.pending = ''; this.textContent = '✕'; this.title = 'Remove batch'; }, 3000);
          return;
        }
        clearTimeout(this._t);
        const undoSnap = captureUndo();
        // Only this batch's own unfinished weigh-ins go. Farm tasks in the same dates, another
        // batch's tasks (multi-age) and anything already done all stay.
        const own = t=> t.batchNumber === b.number && t.source === 'auto-weight' && t.status !== 'done';
        const removedCount = tasks.filter(own).length;
        tasks = tasks.filter(t=> !own(t));
        reopenReportsWithoutTask();
        batches = batches.filter(x=>x.number!==b.number);
        addHistory('Batch removed', `Batch #${b.number} removed${removedCount ? ` along with ${removedCount} open weigh-in${removedCount === 1 ? '' : 's'}` : ''}`);
        persist(); renderAll();
        offerUndo(`Batch #${b.number} removed${removedCount ? ` · ${removedCount} open weigh-in${removedCount === 1 ? '' : 's'} deleted` : ''}`, undoSnap);
      });
      box.appendChild(row);
    });
  }

  function renderEvents(){
    const box = $('#eventsList');
    box.innerHTML = '';
    const todayKey = dateKey(new Date());
    const upcomingEvents = events.filter(e=> e.date >= todayKey);
    $('#eventsCount').textContent = upcomingEvents.length || '';
    if(events.length===0){ box.innerHTML = '<div class="empty-note">No audits yet. Tap New audit below to add one.</div>'; return; }
    // Upcoming first (soonest on top), then past audits (newest first) marked Finished
    const pastEvents = events.filter(e=> e.date < todayKey).sort((a,b)=> b.date.localeCompare(a.date));
    if(upcomingEvents.length===0){ const n = document.createElement('div'); n.className = 'empty-note'; n.textContent = 'No upcoming audits.'; box.appendChild(n); }
    upcomingEvents.slice().sort((a,b)=>a.date.localeCompare(b.date)).concat(pastEvents).forEach(ev=>{
      const past = ev.date < todayKey;
      const cs = addDaysStr(ev.date,-7), ce = addDaysStr(ev.date,-1);
      const row = document.createElement('div');
      row.className = 'event-row' + (past ? ' e-past' : '');
      row.innerHTML = `
        <div class="e-top">
          <span class="e-tile" aria-hidden="true"><span class="e-tile-m">${escapeHtml(toDateObj(ev.date).toLocaleDateString('en', { month:'short' }).toUpperCase())}</span><b>${toDateObj(ev.date).getDate()}</b></span>
          <span class="e-name"></span>
          <span class="e-countdown"></span>
          <span class="e-actions"><button class="edit-event" title="Edit">✎</button><button class="remove-event" title="Remove event">✕</button></span>
        </div>
        <div class="e-sub"></div>
        ${ev.batchNumber ? `<span class="event-checklist-tag" style="background:var(--secondary-soft);color:var(--secondary);">Batch #${escapeHtml(ev.batchNumber)}</span>` : ''}
        ${ev.checklist ? '<span class="event-checklist-tag">Frequent Task Checklist added</span>' : ''}`;
      row.querySelector('.e-name').textContent = ev.name;
      row.querySelector('.e-sub').textContent = `${formatFull(ev.date)} · prep from ${formatShort(cs)}`;
      row.querySelector('.e-sub').title = `Prep week ${formatFull(cs)} – ${formatFull(ce)}`;
      const evDays = Math.round((toDateObj(ev.date) - toDateObj(todayKey)) / 86400000);
      row.querySelector('.e-countdown').textContent = past ? 'Finished' : evDays === 0 ? 'Today' : evDays === 1 ? 'Tomorrow' : `in ${evDays} days`;
      if(past){ row.querySelector('.e-countdown').classList.add('done'); row.querySelector('.e-sub').textContent = `${formatFull(ev.date)} · finished`; }
      else if(evDays <= 7) row.querySelector('.e-countdown').classList.add('soon');
      row.querySelector('.edit-event').addEventListener('click', ()=> openEventModal(ev));
      row.querySelector('.remove-event').addEventListener('click', ()=> deleteEvent(ev.id));
      const clash = past ? { sameDay:[], overlap:[] } : auditConflicts(ev.date, ev.id, true);
      if(clash.sameDay.length || clash.overlap.length){
        const other = (clash.sameDay[0] || clash.overlap[0]);
        const tag = document.createElement('button');
        tag.type = 'button';
        tag.className = 'event-checklist-tag event-clash-tag';
        tag.textContent = clash.sameDay.length ? `⚠ Same day as ${other.name} · Combine` : `⚠ Prep overlaps ${other.name} · Fix`;
        tag.addEventListener('click', ()=>{
          const draft = { name: ev.name, date: ev.date, checklist: ev.checklist, color: ev.color, batchNumber: ev.batchNumber };
          openAuditConflict(draft, ev.id, (d, opts)=>{
            if(!d) return;
            if(d.date !== ev.date) updateEvent(ev.id, d.name, d.date, d.color, d.batchNumber);
            if(opts && opts.ack){ ackAuditConflicts(ev, opts.ack); persist(); renderAll(); }
          }, null, true);
        });
        row.querySelector('.e-sub').after(tag);
      }
      box.appendChild(row);
    });
  }

  function dayHighlightColor(key){
    const exact = eventOnDate(key);
    if(exact) return { color: DEFAULT_EVENT_COLOR, alpha: 0.18 };
    const crit = criticalEventForDate(key);
    if(crit) return { color: DEFAULT_EVENT_COLOR, alpha: 0.08 };
    const active = batchesForDate(key);
    if(active.length) return { color: colorForBatchNumber(active[0].number), alpha: 0.14 };
    return null;
  }

  function buildDayCount(key){
    const wrap = document.createElement('div');
    wrap.className = 'day-count';
    const dayTasks = tasks.filter(t=>t.date===key).sort(taskSortCompare);
    if(dayTasks.length===0) return wrap;
    const done = dayTasks.filter(t=>t.status==='done').length;
    const iconsWrap = document.createElement('div');
    iconsWrap.className = 'day-count-icons';
    dayTasks.slice(0,4).forEach(t=>{
      const span = document.createElement('span');
      renderTaskIcon(span, t.name, t.icon);
      iconsWrap.appendChild(span);
    });
    if(dayTasks.length>4){
      const extra = document.createElement('span');
      extra.textContent = '+' + (dayTasks.length-4);
      iconsWrap.appendChild(extra);
    }
    wrap.appendChild(iconsWrap);
    const strong = document.createElement('strong');
    strong.textContent = dayTasks.length;
    wrap.appendChild(strong);
    const labelSpan = document.createElement('span');
    labelSpan.className = 'day-count-label';
    labelSpan.textContent = `${dayTasks.length===1?'task':'tasks'}${done?' • '+done+' done':''}`;
    wrap.appendChild(labelSpan);
    return wrap;
  }

  function renderMonth(){
    const wrap = $('#calendarWrap');
    wrap.innerHTML = '';
    const weekdayRow = document.createElement('div');
    weekdayRow.className = 'weekday-row';
    ['MON','TUE','WED','THU','FRI','SAT','SUN'].forEach(label=>{
      const s = document.createElement('span');
      s.textContent = label;
      weekdayRow.appendChild(s);
    });
    wrap.appendChild(weekdayRow);

    const grid = document.createElement('div');
    grid.className = 'month-grid';
    const days = monthMatrix(currentDate);
    const today = new Date();
    const todayKey = dateKey(today);
    const isPhone = cwVW() < 480;
    const maxCards = cwVW() < 760 ? 1 : 2;

    days.forEach(d=>{
      const key = dateKey(d);
      const cell = document.createElement('div');
      cell.className = 'day-cell';
      if(d.getMonth() !== currentDate.getMonth()) cell.classList.add('muted');
      if(sameDay(d, today)) cell.classList.add('today');
      if(key < todayKey) cell.classList.add('past');
      const dow = d.getDay();
      if(dow === 0 || dow === 6) cell.classList.add('weekend');

      const dayTasks = tasks.filter(t=> t.date === key).sort(taskSortCompare);
      const hasOverdue = dayTasks.some(t=> t.status !== 'done' && key < todayKey);
      if(hasOverdue) cell.classList.add('has-overdue');

      const exactEvent = eventOnDate(key);
      const critEvent = !exactEvent ? criticalEventForDate(key) : null;
      const activeBatches = batchesForDate(key);
      if(exactEvent){
        const c = DEFAULT_EVENT_COLOR;
        cell.style.background = hexToRgba(c, lightTint(0.18));
        cell.style.border = `2px solid ${c}`;
      } else if(critEvent){
        const c = DEFAULT_EVENT_COLOR;
        cell.style.background = hexToRgba(c, lightTint(0.08));
        cell.style.border = `1.5px dashed ${hexToRgba(c, 0.7)}`;
        cell.title = `Prep week for ${prepEventsForDate(key).map(e=>e.name).join(', ')}`;
      } else if(activeBatches.length){
        const c = colorForBatchNumber(activeBatches[0].number);
        cell.style.background = hexToRgba(c, lightTint(0.14));
        cell.style.border = BODY.classList.contains('theme-dark') ? `1px solid ${hexToRgba(c, 0.38)}` : `1.5px solid ${c}`;
      }

      if(activeBatches.length && settings.batchBadgeStyle === 'watermark'){
        const wm = document.createElement('div');
        wm.className = 'batch-watermark';
        wm.textContent = '#' + activeBatches[0].number + ' · D' + batchAgeOn(activeBatches[0], key);
        cell.appendChild(wm);
      }

      const header = document.createElement('div');
      header.className = 'day-cell-header';

      const num = document.createElement('span');
      num.className = 'day-num';
      num.textContent = d.getDate();
      header.appendChild(num);
      const wxCell = buildWxChip(key, 'cell') || (key === todayKey ? buildWxSetupChip('cell') : null);
      if(wxCell) header.appendChild(wxCell);

      if(exactEvent){
        const ribbons = document.createElement('div');
        ribbons.className = 'event-ribbons';
        eventsOnDate(key).forEach(ev=>{
          const rb = document.createElement('div');
          rb.className = 'event-ribbon';
          rb.style.background = DEFAULT_EVENT_COLOR;
          rb.textContent = '🚩 ' + ev.name;
          rb.title = `Audit day: ${ev.name}${ev.batchNumber ? ` (Batch #${ev.batchNumber})` : ''}`;
          ribbons.appendChild(rb);
        });
        header.appendChild(ribbons);
      }

      cell.appendChild(header);

      if(activeBatches.length && settings.batchBadgeStyle === 'pill'){
        const pillRow = document.createElement('div');
        pillRow.className = 'batch-pill-row';
        activeBatches.slice(0, 2).forEach(b=>{
          const pill = document.createElement('span');
          pill.className = 'batch-pill';
          pill.style.background = colorForBatchNumber(b.number);
          const age = batchAgeOn(b, key);
          pill.textContent = '#' + b.number;
          const ageSpan = document.createElement('span');
          ageSpan.className = 'batch-age';
          ageSpan.textContent = '· D' + age;
          pill.appendChild(ageSpan);
          pill.title = `Batch #${b.number} · Day ${age} (${formatFull(b.start)} – ${formatFull(b.end)})`;
          pillRow.appendChild(pill);
        });
        cell.appendChild(pillRow);
      }

      const list = document.createElement('div');
      list.className = 'day-tasks';
      list.dataset.date = key;

      if(isPhone){
        list.appendChild(buildDayCount(key));
      } else {
        dayTasks.slice(0, maxCards).forEach(t=> list.appendChild(buildTaskCard(t)));
        const overflow = dayTasks.length - maxCards;
        if(overflow > 0){
          const more = document.createElement('div');
          more.className = 'day-more';
          more.textContent = `+ ${overflow} more`;
          list.appendChild(more);
        }
      }
      cell.appendChild(list);

      cell.tabIndex = 0;
      cell.setAttribute('role', 'button');
      const ariaParts = [formatFullWithWeekday(key)];
      if(dayTasks.length){
        const done = dayTasks.filter(t=> t.status === 'done').length;
        ariaParts.push(`${done} of ${dayTasks.length} done`);
      }
      if(exactEvent) ariaParts.push(`audit: ${eventsOnDate(key).map(e=>e.name).join(', ')}`);
      cell.setAttribute('aria-label', ariaParts.join(', '));

      cell.addEventListener('click', (e)=>{
        if(suppressNextClick) return;
        if(e.target.closest('.task-card')) return;
        openDayModal(key);
      });
      cell.addEventListener('keydown', (e)=>{
        if(e.key === 'Enter' || e.key === ' '){
          e.preventDefault();
          openDayModal(key);
        }
      });

      grid.appendChild(cell);
    });
    wrap.appendChild(grid);
  }

  // ============================================================
  // DAY VIEW
  // ============================================================
  function buildMiniMonth(date, selectedKey){
    const todayKey = dateKey(new Date());
    const container = document.createElement('div');
    container.className = 'mini-month';

    const title = document.createElement('div');
    title.className = 'mini-month-title';
    title.textContent = date.toLocaleDateString(undefined, {month:'long', year:'numeric'});
    container.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'mini-month-grid';

    ['M','T','W','T','F','S','S'].forEach(d => {
      const h = document.createElement('div');
      h.className = 'mini-month-wd';
      h.textContent = d;
      grid.appendChild(h);
    });

    monthMatrix(date).forEach(d => {
      const key = dateKey(d);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'mini-month-day';
      if(d.getMonth() !== date.getMonth()) cell.classList.add('muted');
      if(key === todayKey) cell.classList.add('today');
      if(key === selectedKey) cell.classList.add('selected');
      cell.textContent = d.getDate();
      const mw = wxForDate(key);
      if(mw){
        const mi = document.createElement('span');
        mi.className = 'mm-wx';
        mi.textContent = (mw.current ? wxIconLabel(mw.current.code, mw.current.isDay) : wxIconLabel(mw.code))[0];
        cell.appendChild(mi);
        const al = wxAlerts(mw);
        if(al.length) cell.classList.add('wx-alert-day');
        cell.title = `${wxIconLabel(mw.code)[1]} · High ${wxT(mw.max)} · Low ${wxT(mw.min)}`
          + (mw.rain != null ? ` · Rain ${Math.round(mw.rain)}%` : '')
          + (mw.hum != null ? ` · Humidity ${Math.round(mw.hum)}%` : '')
          + (al.length ? ' · ' + al.map(x=> x[1]).join(', ') : '');
      }
      const hasTasks = tasks.some(t => t.date === key);
      if(hasTasks) cell.classList.add('has-tasks');
      cell.addEventListener('click', () => {
        currentDate = new Date(d);
        renderAll();
      });
      grid.appendChild(cell);
    });

    container.appendChild(grid);
    return container;
  }

  function buildDayContextBlock(key){
    const container = document.createElement('div');
    container.className = 'day-context';

    const activeBatches = batchesForDate(key);
    const dayEvents = eventsOnDate(key);
    const prepEvents = prepEventsForDate(key);
    const event = dayEvents[0];
    const critEvent = prepEvents[0];

    dayEvents.forEach(ev=>{
      const pill = document.createElement('div');
      pill.className = 'day-context-event';
      pill.style.background = DEFAULT_EVENT_COLOR;
      pill.textContent = '🚩 ' + ev.name;
      container.appendChild(pill);
    });
    prepEvents.forEach(ev=>{
      const pill = document.createElement('div');
      pill.className = 'day-context-event prep';
      pill.style.color = DEFAULT_EVENT_COLOR;
      pill.textContent = '⏳ Prep: ' + ev.name;
      container.appendChild(pill);
    });

    activeBatches.forEach(b => {
      const pill = document.createElement('div');
      pill.className = 'day-context-batch';
      pill.style.background = colorForBatchNumber(b.number);
      pill.textContent = '#' + b.number + ' · Day ' + batchAgeOn(b, key);
      container.appendChild(pill);
    });

    if(!event && !critEvent && activeBatches.length === 0){
      container.innerHTML = '<div class="day-context-empty">No batch or event</div>';
    }

    return container;
  }

  function buildHorizontalWeekStrip(date, selectedKey){
    const todayKey = dateKey(new Date());
    const container = document.createElement('div');
    container.className = 'week-strip';
    const monday = getMonday(date);
    const wdLabels = ['M','T','W','T','F','S','S'];
    for(let i = 0; i < 7; i++){
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const key = dateKey(d);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'week-strip-cell';
      if(key === todayKey) cell.classList.add('today');
      if(key === selectedKey) cell.classList.add('selected');
      const wd = document.createElement('span');
      wd.className = 'wsc-wd';
      wd.textContent = wdLabels[i];
      const num = document.createElement('span');
      num.className = 'wsc-num';
      num.textContent = d.getDate();
      cell.appendChild(wd);
      cell.appendChild(num);
      const wxs = wxForDate(key);
      if(wxs){
        const wi = document.createElement('span');
        wi.className = 'wsc-wx';
        const [wIcon] = wxs.current ? wxIconLabel(wxs.current.code, wxs.current.isDay) : wxIconLabel(wxs.code);
        wi.textContent = wIcon;
        wi.title = `High ${wxT(wxs.max)} · Low ${wxT(wxs.min)}`;
        cell.appendChild(wi);
      }
      const hasTasks = tasks.some(t => t.date === key);
      if(hasTasks) cell.classList.add('has-tasks');
      cell.addEventListener('click', () => {
        currentDate = new Date(d);
        renderAll();
      });
      container.appendChild(cell);
    }
    return container;
  }

  function renderDay(){
    const wrap = $('#calendarWrap');
    wrap.innerHTML = '';

    const isPhone = cwVW() < 760;
    const selectedKey = dateKey(currentDate);
    const selectedDate = toDateObj(selectedKey);

    const layout = document.createElement('div');
    layout.className = 'day-view-layout' + (isPhone ? ' phone' : '');

    if(!isPhone){
      const left = document.createElement('div');
      left.className = 'day-view-left';
      left.appendChild(buildMiniMonth(selectedDate, selectedKey));
      left.appendChild(buildDayContextBlock(selectedKey));
      layout.appendChild(left);
    } else {
      layout.appendChild(buildHorizontalWeekStrip(selectedDate, selectedKey));
    }

    const right = document.createElement('div');
    right.className = 'day-view-right';

    const header = document.createElement('div');
    header.className = 'day-view-header';

    const prevDayBtn = document.createElement('button');
    prevDayBtn.type = 'button';
    prevDayBtn.className = 'icon-btn';
    prevDayBtn.setAttribute('aria-label', 'Previous day');
    prevDayBtn.title = 'Previous day';
    prevDayBtn.textContent = '‹';
    prevDayBtn.addEventListener('click', (e)=>{
      e.stopPropagation();
      currentDate.setDate(currentDate.getDate() - 1);
      renderAll();
    });
    header.appendChild(prevDayBtn);

    const wd = document.createElement('div');
    wd.className = 'dvh-weekday';
    wd.textContent = selectedDate.toLocaleDateString(undefined, {weekday:'long'});
    const dt = document.createElement('div');
    dt.className = 'dvh-date';
    dt.textContent = selectedDate.getDate();
    header.appendChild(wd);
    header.appendChild(dt);

    const nextDayBtn = document.createElement('button');
    nextDayBtn.type = 'button';
    nextDayBtn.className = 'icon-btn';
    nextDayBtn.setAttribute('aria-label', 'Next day');
    nextDayBtn.title = 'Next day';
    nextDayBtn.textContent = '›';
    nextDayBtn.addEventListener('click', (e)=>{
      e.stopPropagation();
      currentDate.setDate(currentDate.getDate() + 1);
      renderAll();
    });
    header.appendChild(nextDayBtn);
    const openDayBtn = document.createElement('button');
    openDayBtn.type = 'button'; openDayBtn.className = 'icon-btn col-open-btn'; openDayBtn.dataset.dayOpen = selectedKey;
    openDayBtn.title = 'Open this day as big cards'; openDayBtn.setAttribute('aria-label', 'Open this day as big cards');
    openDayBtn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
    header.appendChild(openDayBtn);
    const wxBig = buildWxCard(selectedKey, 'wide') || buildWxSetupChip('big');
    if(wxBig) header.appendChild(wxBig);

    right.appendChild(header);

    const list = document.createElement('div');
    list.className = 'day-view-tasks day-tasks';
    list.dataset.date = selectedKey;
    const dayTasks = tasks.filter(t => t.date === selectedKey).sort(taskSortCompare);
    if(dayTasks.length === 0){
      list.innerHTML = '<div class="empty-note">No tasks scheduled for this day.</div>';
    } else {
      dayTasks.forEach(t => list.appendChild(buildTaskCard(t)));
    }
    right.appendChild(list);

    right.appendChild(buildInlineAddRow('day-view-' + selectedKey, selectedKey));

    layout.appendChild(right);
    wrap.appendChild(layout);
  }

  function renderYear(){
    const wrap = $('#calendarWrap');
    wrap.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'year-grid';
    const startYear = currentDate.getFullYear();
    const startMonth = currentDate.getMonth();
    for(let i=0;i<12;i++){
      const monthDate = new Date(startYear, startMonth+i, 1);
      const card = document.createElement('div');
      card.className = 'year-month-card';
      const title = document.createElement('div');
      title.className = 'year-month-title';
      title.textContent = monthDate.toLocaleDateString(undefined,{month:'long', year:'numeric'});
      // tap the month name to open that month
      title.setAttribute('role', 'button'); title.tabIndex = 0; title.title = 'Open ' + title.textContent;
      title.addEventListener('click', ()=>{ currentDate = new Date(monthDate); viewMode = 'month'; syncViewButtons(); renderAll(); });
      card.appendChild(title);
      const mgrid = document.createElement('div');
      mgrid.className = 'year-mini-grid';
      monthMatrix(monthDate).forEach(d=>{
        const key = dateKey(d);
        const cell = document.createElement('div');
        cell.className = 'year-mini-day';
        if(d.getMonth()!==monthDate.getMonth()) cell.classList.add('muted');
        cell.textContent = d.getDate();
        if(d.getMonth()===monthDate.getMonth()){
          const yw = wxForDate(key);
          if(yw){
            const yi = document.createElement('span');
            yi.className = 'ymd-wx';
            yi.textContent = (yw.current ? wxIconLabel(yw.current.code, yw.current.isDay) : wxIconLabel(yw.code))[0];
            cell.appendChild(yi);
            cell.title = `High ${wxT(yw.max)} · Low ${wxT(yw.min)}`;
          }
        }
        const h = dayHighlightColor(key);
        if(h) cell.style.background = hexToRgba(h.color, Math.max(h.alpha, 0.28));
        cell.addEventListener('click', ()=>{
          currentDate = new Date(d); viewMode='month'; syncViewButtons(); renderAll(); openDayModal(key);
        });
        mgrid.appendChild(cell);
      });
      card.appendChild(mgrid);
      grid.appendChild(card);
    }
    wrap.appendChild(grid);
  }

  function getAgendaTasks(){
    const todayKey = dateKey(new Date());
    let filtered;
    if(agendaFilter==='today'){
      const dayKey = agendaDayKey();
      filtered = dayKey === todayKey
        ? tasks.filter(t=> t.date===todayKey || (t.status!=='done' && t.date && t.date<todayKey))
        : tasks.filter(t=> t.date===dayKey);
    }
    else if(agendaFilter==='week'){ const weekEnd = addDaysStr(todayKey,6); filtered = tasks.filter(t=> t.date && t.date>=todayKey && t.date<=weekEnd); }
    else filtered = tasks.filter(t=> t.date && t.date>=todayKey);
    return filtered.sort((a,b)=> a.date.localeCompare(b.date));
  }
  // ---------- List/Agenda day navigation ----------
  function agendaDayKey(){ return agendaDate || dateKey(new Date()); }
  function shiftAgendaDay(delta){
    const next = addDaysStr(agendaDayKey(), delta);
    agendaDate = next === dateKey(new Date()) ? null : next;
    agendaFilter = 'today';
    renderList();
    initSortables();
    animateViewChange();
  }
  function goAgendaDay(key){
    agendaDate = key === dateKey(new Date()) ? null : key;
    agendaFilter = 'today';
    renderList();
    initSortables();
    animateViewChange();
  }
  function nextDayWithTasks(afterKey){
    let best = null;
    tasks.forEach(t=>{ if(t.date && t.date > afterKey && (!best || t.date < best)) best = t.date; });
    return best;
  }
  function relativeDayName(key){
    const today = dateKey(new Date());
    if(key === today) return 'Today';
    if(key === addDaysStr(today, 1)) return 'Tomorrow';
    if(key === addDaysStr(today, -1)) return 'Yesterday';
    return toDateObj(key).toLocaleDateString(undefined, { weekday:'long' });
  }
  function buildAgendaDayNav(){
    const key = agendaDayKey();
    const today = dateKey(new Date());
    const dayTasks = tasks.filter(t=> t.date === key);
    const done = dayTasks.filter(t=> t.status === 'done').length;
    const nav = document.createElement('div');
    nav.className = 'agenda-daynav';
    const prev = document.createElement('button');
    prev.type = 'button'; prev.className = 'adn-arrow'; prev.textContent = '‹';
    prev.title = 'Previous day (←)'; prev.setAttribute('aria-label', 'Previous day');
    prev.addEventListener('click', ()=> shiftAgendaDay(-1));
    const center = document.createElement('div');
    center.className = 'adn-center';
    const main = document.createElement('span'); main.className = 'adn-main'; main.textContent = relativeDayName(key);
    const sub = document.createElement('span'); sub.className = 'adn-sub';
    sub.textContent = toDateObj(key).toLocaleDateString(undefined, { weekday: key === today ? 'long' : undefined, day:'numeric', month:'long' })
      + ' · ' + (dayTasks.length ? `${done}/${dayTasks.length} done` : 'no tasks');
    center.append(main, sub);
    const next = document.createElement('button');
    next.type = 'button'; next.className = 'adn-arrow'; next.textContent = '›';
    next.title = 'Next day (→)'; next.setAttribute('aria-label', 'Next day');
    next.addEventListener('click', ()=> shiftAgendaDay(1));
    nav.append(prev, center, next);
    if(key !== today){
      const back = document.createElement('button');
      back.type = 'button'; back.className = 'adn-today'; back.textContent = 'Today';
      back.addEventListener('click', ()=> goAgendaDay(today));
      nav.appendChild(back);
    }
    return nav;
  }
  function buildNextTasksButton(fromKey){
    const nk = nextDayWithTasks(fromKey);
    if(!nk) return null;
    const count = tasks.filter(t=> t.date === nk).length;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'adn-next';
    b.textContent = `Next tasks: ${relativeDayName(nk) === toDateObj(nk).toLocaleDateString(undefined,{weekday:'long'}) ? toDateObj(nk).toLocaleDateString(undefined,{ weekday:'short', day:'numeric', month:'short' }) : relativeDayName(nk)} · ${count} task${count === 1 ? '' : 's'} →`;
    b.addEventListener('click', ()=> goAgendaDay(nk));
    return b;
  }
  // Top-bar arrows + label follow the List day tab.
  function syncListNav(){
    if(viewMode !== 'list') return;
    const dayMode = agendaFilter === 'today';
    $('#prevBtn').classList.toggle('nav-btn-hidden', !dayMode);
    $('#nextBtn').classList.toggle('nav-btn-hidden', !dayMode);
    updatePeriodLabel();
  }
  function buildAgendaFilterBar(){
    const bar = document.createElement('div');
    bar.className = 'agenda-filter';
    const dayTabLabel = agendaDayKey() === dateKey(new Date()) ? 'Today' : 'Day';
    [['today',dayTabLabel],['week','This Week'],['upcoming','Upcoming']].forEach(([key,label])=>{
      const btn = document.createElement('button');
      btn.textContent = label;
      btn.className = agendaFilter===key ? 'active' : '';
      btn.addEventListener('click', ()=>{
        if(key === 'today') agendaDate = null;   // tapping the day tab always returns to today
        agendaFilter = key; renderList(); initSortables();
      });
      bar.appendChild(btn);
    });
    return bar;
  }
  function buildUpcomingEventsSection(){
    const todayKey = dateKey(new Date());
    const upcoming = events.filter(e=> e.date>=todayKey).sort((a,b)=> a.date.localeCompare(b.date));
    if(upcoming.length===0) return null;
    const wrap = document.createElement('div');
    wrap.className = 'list-group';
    const title = document.createElement('div');
    title.className = 'list-date';
    title.innerHTML = '<span class="list-date-main">📝 Upcoming Events / Audits</span>';
    wrap.appendChild(title);
    const box = document.createElement('div');
    box.className = 'list-tasks';
    upcoming.forEach(ev=>{
      const cs = addDaysStr(ev.date,-7), ce = addDaysStr(ev.date,-1);
      const row = document.createElement('div');
      row.className = 'task-card';
      row.innerHTML = `<span class="task-icon">📝</span><span class="task-body"><span class="task-name"></span></span>`;
      row.querySelector('.task-name').textContent = `${ev.name}${ev.batchNumber ? ` (Batch #${ev.batchNumber})` : ''} — ${formatFull(ev.date)} (prep ${formatFull(cs)}–${formatFull(ce)})`;
      box.appendChild(row);
    });
    wrap.appendChild(box);
    return wrap;
  }
  function renderList(){
    const wrap = $('#calendarWrap');
    wrap.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'list-view';
    const filterRow = document.createElement('div');
    filterRow.style.cssText = 'display:flex; align-items:center; gap:10px;';
    filterRow.appendChild(buildAgendaFilterBar());
    filterRow.style.justifyContent = 'space-between';
    const selectToggleBtn = document.createElement('button');
    selectToggleBtn.className = 'select-toggle-btn';
    selectToggleBtn.style.cssText = 'margin-bottom:14px;';
    selectToggleBtn.textContent = bulkSelectMode ? 'Cancel' : 'Select';
    selectToggleBtn.addEventListener('click', ()=>{
      bulkSelectMode = !bulkSelectMode;
      bulkSelectedIds.clear();
      updateBulkActionBar();
      renderList();
      initSortables();
    });
    filterRow.appendChild(selectToggleBtn);
    box.appendChild(filterRow);
    if(agendaFilter==='today') box.appendChild(buildAgendaDayNav());
    activeAuditPrepEvents().forEach(ev=> box.appendChild(buildAuditPrepPanel(ev, true)));
    if(agendaFilter==='upcoming'){
      const evSection = buildUpcomingEventsSection();
      if(evSection) box.appendChild(evSection);
    }
    const dated = getAgendaTasks();
    if(dated.length===0){
      const dayKey = agendaDayKey();
      const emptyMsg = agendaFilter==='today'
        ? (dayKey === dateKey(new Date()) ? 'No tasks scheduled for today.' : `No tasks scheduled for ${toDateObj(dayKey).toLocaleDateString(undefined,{ weekday:'long', day:'numeric', month:'long' })}.`)
        : agendaFilter==='week' ? 'No tasks scheduled this week.' : 'No upcoming tasks scheduled.';
      const note = document.createElement('div');
      note.className = 'empty-note';
      note.textContent = emptyMsg;
      box.appendChild(note);
      if(agendaFilter==='today'){
        const nb = buildNextTasksButton(dayKey);
        if(nb) box.appendChild(nb);
        if(!bulkSelectMode) box.appendChild(buildInlineAddRow('list-day-' + dayKey, dayKey));
      }
      wrap.appendChild(box);
      syncListNav();
      return;
    }
    const groups = {};
    dated.forEach(t=>{ (groups[t.date] = groups[t.date] || []).push(t); });
    Object.keys(groups).forEach(key=> groups[key].sort(taskSortCompare));
    const todayKeyForGroups = dateKey(new Date());
    Object.keys(groups).sort().forEach(key=>{
      const groupEl = document.createElement('div');
      groupEl.className = 'list-group';
      const doneCount = groups[key].filter(t=>t.status==='done').length;
      const isPastGroup = key < todayKeyForGroups;
      groupEl.innerHTML = `<div class="list-date"><span class="list-date-main"></span><span class="list-date-sub"></span></div>`;
      groupEl.querySelector('.list-date-main').textContent = (isPastGroup ? '⚠ Overdue — ' : '') + formatFullWithWeekday(key);
      if(isPastGroup) groupEl.querySelector('.list-date-main').style.color = 'var(--danger)';
      groupEl.querySelector('.list-date-sub').textContent = `${doneCount}/${groups[key].length} done`;
      const wxList = buildWxChip(key, 'list') || (!box.querySelector('.wx-setup') ? buildWxSetupChip('list') : null);
      if(wxList) groupEl.querySelector('.list-date-sub').prepend(wxList);
      const listEl = document.createElement('div');
      listEl.className = 'day-tasks list-tasks';
      listEl.dataset.date = key;
      listEl.dataset.selectMode = bulkSelectMode ? 'true' : 'false';
      groups[key].forEach(t=> listEl.appendChild(buildTaskCard(t, bulkSelectMode)));
      groupEl.appendChild(listEl);
      if(!bulkSelectMode) groupEl.appendChild(buildInlineAddRow('list-'+key, key));
      box.appendChild(groupEl);
    });
    wrap.appendChild(box);
    syncListNav();
  }

  function updateBulkActionBar(){
    let bar = document.getElementById('bulkActionBar');
    if(bulkSelectedIds.size===0){ if(bar) bar.remove(); return; }
    if(!bar){
      bar = document.createElement('div');
      bar.id = 'bulkActionBar';
      bar.className = 'bulk-action-bar';
      BODY.appendChild(bar);
    }
    bar.innerHTML = `
      <span class="bulk-count">${bulkSelectedIds.size} selected</span>
      <button class="bulk-btn bulk-done" id="bulkMarkDoneBtn">✓ Mark done</button>
      <button class="bulk-btn bulk-delete" id="bulkDeleteBtn">🗑️ Delete</button>
    `;
    bar.querySelector('#bulkMarkDoneBtn').addEventListener('click', ()=>{
      const undoSnap = captureUndo();
      let count = 0;
      bulkSelectedIds.forEach(id=>{
        const t = tasks.find(x=>x.id===id);
        if(t && t.status!=='done' && !(isMaintCheckTask(t) && repairsInProgress().length)){ t.status='done'; stampDone(t); addHistory('Completed', taskLabel(t)); count++; }
      });
      persist();
      bulkSelectedIds.clear(); bulkSelectMode = false;
      renderAll();
      offerUndo(`${count} task(s) marked done`, undoSnap);
    });
    const delBtn = bar.querySelector('#bulkDeleteBtn');
    delBtn.addEventListener('click', ()=>{
      if(!delBtn.classList.contains('confirm')){
        delBtn.classList.add('confirm');
        delBtn.textContent = `Confirm delete (${bulkSelectedIds.size})?`;
        clearTimeout(delBtn._t);
        delBtn._t = setTimeout(()=>{ delBtn.classList.remove('confirm'); delBtn.textContent = '🗑️ Delete'; }, 3000);
        return;
      }
      const count = bulkSelectedIds.size;
      const undoSnap = captureUndo();
      tasks = tasks.filter(t=>!bulkSelectedIds.has(t.id));
      reopenReportsWithoutTask();
      addHistory('Removed', `${count} task(s) bulk-deleted`);
      persist();
      bulkSelectedIds.clear(); bulkSelectMode = false;
      renderAll();
      offerUndo(`${count} task(s) deleted`, undoSnap);
    });
  }

  let backlogSelectedIds = new Set();
  let backlogScheduleOpenFor = null;
  function openBacklogModal(){
    backlogSelectedIds.clear();
    backlogScheduleOpenFor = null;
    $('#backlogSearchInput').value = '';
    $('#backlogSortSelect').value = 'newest';
    const inlineWrap = $('#backlogModalInlineAddWrap');
    inlineWrap.innerHTML = '';
    inlineWrap.appendChild(buildInlineAddRow('backlog-modal', null));
    renderBacklogModalList();
    openDrawer('#backlogModal');
  }
  function renderBacklogModalList(){
    const list = $('#backlogModalList');
    list.innerHTML = '';
    const q = ($('#backlogSearchInput').value || '').trim().toLowerCase();
    const sortMode = $('#backlogSortSelect').value;
    let items = tasks.filter(t=>t.date===null);
    $('#backlogModalTitle').textContent = `Backlog (${items.length})`;
    if(q) items = items.filter(t=> t.name.toLowerCase().includes(q));
    if(sortMode==='newest') items.sort((a,b)=> (b.createdAt||0)-(a.createdAt||0));
    else if(sortMode==='oldest') items.sort((a,b)=> (a.createdAt||0)-(b.createdAt||0));
    else if(sortMode==='az') items.sort((a,b)=> a.name.localeCompare(b.name));
    if(items.length===0){
      list.innerHTML = `<div class="empty-note">${q ? 'No backlog tasks match your search.' : 'No tasks waiting.'}</div>`;
      updateBacklogBulkActionBar();
      return;
    }
    items.forEach(t=>{
      const card = buildTaskCard(t, { ids: backlogSelectedIds, onUpdate: updateBacklogBulkActionBar });
      card.classList.add('backlog-modal-row');
      const cb = card.querySelector('.bulk-select-cb');
      if(cb) cb.checked = backlogSelectedIds.has(t.id);
      const actionsRow = document.createElement('div');
      actionsRow.className = 'backlog-modal-actions';
      const scheduleBtn = document.createElement('button');
      scheduleBtn.className = 'backlog-schedule-btn';
      scheduleBtn.type = 'button';
      scheduleBtn.textContent = '📅 Schedule';
      scheduleBtn.addEventListener('click', (e)=>{
        e.stopPropagation();
        backlogScheduleOpenFor = backlogScheduleOpenFor===t.id ? null : t.id;
        renderBacklogModalList();
      });
      actionsRow.appendChild(scheduleBtn);
      card.appendChild(actionsRow);
      list.appendChild(card);
      if(backlogScheduleOpenFor===t.id){
        const row = document.createElement('div');
        row.className = 'backlog-schedule-row';
        row.innerHTML = `<input type="date" class="backlog-schedule-date"><button class="backlog-schedule-confirm">Move to date</button>`;
        row.querySelector('.backlog-schedule-confirm').addEventListener('click', ()=>{
          const val = row.querySelector('.backlog-schedule-date').value;
          if(!val){ showToast('Pick a date first.', true); return; }
          t.date = val;
          addHistory('Scheduled', `${taskLabel(t)} moved from Backlog to ${formatFull(val)}`);
          persist(); renderAll();
          backlogScheduleOpenFor = null;
          renderBacklogModalList();
          showToast(`Moved to ${formatFull(val)}.`);
        });
        list.appendChild(row);
      }
    });
    updateBacklogBulkActionBar();
  }
  function updateBacklogBulkActionBar(){
    let bar = document.getElementById('backlogBulkActionBar');
    if(backlogSelectedIds.size===0){ if(bar) bar.remove(); return; }
    if(!bar){
      bar = document.createElement('div');
      bar.id = 'backlogBulkActionBar';
      bar.className = 'bulk-action-bar';
      BODY.appendChild(bar);
    }
    bar.innerHTML = `
      <span class="bulk-count">${backlogSelectedIds.size} selected</span>
      <input type="date" id="backlogBulkDateInput" class="bulk-date-input">
      <button class="bulk-btn bulk-done" id="backlogBulkScheduleBtn">📅 Schedule selected</button>
      <button class="bulk-btn bulk-delete" id="backlogBulkDeleteBtn">🗑️ Delete</button>
    `;
    bar.querySelector('#backlogBulkScheduleBtn').addEventListener('click', ()=>{
      const val = bar.querySelector('#backlogBulkDateInput').value;
      if(!val){ showToast('Pick a date first.', true); return; }
      const undoSnap = captureUndo();
      let count = 0;
      backlogSelectedIds.forEach(id=>{
        const t = tasks.find(x=>x.id===id);
        if(t){ t.date = val; count++; }
      });
      addHistory('Scheduled', `${count} task(s) moved from Backlog to ${formatFull(val)}`);
      persist();
      backlogSelectedIds.clear();
      renderAll(); renderBacklogModalList();
      offerUndo(`${count} task(s) moved to ${formatShort(val)}`, undoSnap);
    });
    const delBtn = bar.querySelector('#backlogBulkDeleteBtn');
    delBtn.addEventListener('click', ()=>{
      if(!delBtn.classList.contains('confirm')){
        delBtn.classList.add('confirm');
        delBtn.textContent = `Confirm delete (${backlogSelectedIds.size})?`;
        clearTimeout(delBtn._t);
        delBtn._t = setTimeout(()=>{ delBtn.classList.remove('confirm'); delBtn.textContent = '🗑️ Delete'; }, 3000);
        return;
      }
      const count = backlogSelectedIds.size;
      const undoSnap = captureUndo();
      tasks = tasks.filter(t=>!backlogSelectedIds.has(t.id));
      reopenReportsWithoutTask();
      addHistory('Removed', `${count} task(s) bulk-deleted from Backlog`);
      persist();
      backlogSelectedIds.clear();
      renderAll(); renderBacklogModalList();
      offerUndo(`${count} task(s) deleted`, undoSnap);
    });
  }

  // Board card v2 helpers: a plain word for each task icon, the corner icons, and the shed a task is for
  const KTYPE_LABEL = { syringe:'Vaccine', pill:'Medicine', egg:'Eggs', rat:'Pest control', bug:'Pest control', sprout:'Grounds', 'spray-can':'Cleaning',
    droplets:'Water', fan:'Ventilation', thermometer:'Temperature', flame:'Heating', scale:'Weighing', bird:'Birds', wheat:'Feed', shovel:'Litter',
    'trash-2':'Waste', lightbulb:'Lights', zap:'Power', tractor:'Tractor', truck:'Pickup', fence:'Fences', paintbrush:'Painting', wrench:'Repairs',
    package:'Supplies', warehouse:'Sheds', 'notebook-pen':'Records', 'clipboard-check':'Checks', 'circle-check-big':'General' };
  const KST_SVG = d=> `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const KST_ICON = { done: KST_SVG('M5 12.5l4.5 4.5L19 7'), late: KST_SVG('M12 8v5M12 16h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z'),
    photo: KST_SVG('M4 7h3l2-3h6l2 3h3v12H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z'), rep: KST_SVG('M17 2l4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3'),
    day: KST_SVG('M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z') };
  // the shed: from its maintenance report, the weigh-day plan, a routine job for one shed, or "shed 3" in the name
  function kShedOf(task, rep){
    const clean = v=> { const m = String(v || '').match(/^\s*(?:shed\s*#?\s*)?(\d{1,2})\s*$/i); return m ? m[1] : ''; };
    let sh = clean(rep && rep.shed) || clean(task.shedNum);
    if(!sh && typeof maintenance !== 'undefined' && typeof mlogNorm === 'function'){
      const m = maintenance.find(x=> mlogNorm(x.name) === mlogNorm(task.name)); const n = m && typeof mlogShedNums === 'function' ? mlogShedNums(m) : [];
      if(n.length === 1) sh = String(n[0]);
    }
    if(!sh){ const m = String(task.name || '').match(/\bshed\s*#?\s*(\d{1,2})\b/i); if(m) sh = m[1]; }
    return sh;
  }
  // Prep cards sit folded (shed, days to chicks, progress); hovering opens them, a click keeps one open (2026-11-11)
  const kpcOpen = new Set((()=>{ try{ return JSON.parse(CWStore.getItem('kpc-open') || '[]'); }catch(e){ return []; } })());
  function kpcOpenSave(){ try{ CWStore.setItem('kpc-open', JSON.stringify([...kpcOpen].slice(-50))); }catch(e){} }
  // Weigh-in cards get their own colour (2026-11-11): the planner's weekly weigh-ins and any "Weigh…" job
  function isWeighCard(t){ return !!t && (t.source === 'auto-weight' || /^\s*weigh/i.test(t.name || '')); }
  function kPrepParts(task, c){
    const p = subProgress(task), n = prepDaysTo(c.nextPlacement), open = (task.subs || []).filter(x=> !x.done);
    const isA = x=>{ const u = x.prepUid && prepUnit(c, x.prepUid), sec = u && prepNoteSecOf(c, u); return !!(u && sec && prepIsAfter(sec, u)); };
    return { p, n, bef: open.filter(x=> !isA(x)), aft: open.filter(isA) };
  }
  function kPrepTopHtml(task, c){
    const { n } = kPrepParts(task, c), d = c.nextPlacement ? toDateObj(c.nextPlacement).toLocaleDateString('en-GB', { weekday:'short', day:'numeric' }) : '';
    const big = n == null ? '—' : n > 0 ? n + ' d' : n === 0 ? 'Today' : 'In';
    const sub = n == null ? 'no chicks date yet' : n > 0 ? 'to chicks · ' + d : n === 0 ? 'chicks arrive' : 'chicks in ' + (-n) + ' d';
    return `<div class="kpc-top" data-t="Shed ${escapeHtmlAttr(c.shed)} preparation — the shed's one prep card"><div class="kpc-id"><span class="kpc-k"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 3l-8.5 8.5"/><path d="M10 12c-3 0-5 2-5 5v4h4c3 0 5-2 5-5z"/></svg>Shed prep</span><b>Shed ${escapeHtml(c.shed)}</b></div><div class="kpc-cd"><b>${escapeHtml(big)}</b><span>${escapeHtml(sub)}</span></div></div>`;
  }
  function kPrepBodyHtml(task, c){
    const { p, bef, aft } = kPrepParts(task, c), pct = p.total ? Math.round(p.done / p.total * 100) : 0;
    const li = L=> L.slice(0, 3).map(x=> `<span>${escapeHtml(x.t)}</span>`).join('') + (L.length > 3 ? `<em>+${L.length - 3} more</em>` : '');
    return `<div class="kpc-bar" role="img" aria-label="${p.done} of ${p.total} steps done"><i style="width:${pct}%"></i></div>
      ${bef.length || aft.length ? `<div class="kpc-cols">${bef.length ? `<div><small>Before chicks</small>${li(bef)}</div>` : ''}${aft.length ? `<div><small>After chicks</small>${li(aft)}</div>` : ''}</div>` : ''}`;
  }
  function buildKanbanCard(task){
    const card = document.createElement('div');
    const todayKey = dateKey(new Date());
    const isOverdue = task.status!=='done' && task.date && task.date < todayKey;
    const isHighPriority = task.priority === 'high' && task.status!=='done';
    card.className = 'kcard' + (task.status==='done' ? ' done' : '') + (isHighPriority && !isOverdue ? ' high-priority' : '') + (isOverdue ? ' late' : '') + (task.prep && task.prep.bundle && task.status !== 'done' ? ' kprep' + (kpcOpen.has(task.id) ? ' kpc-open' : '') : '') + (!task.prep && isWeighCard(task) ? ' kweigh' : '');
    card.dataset.id = task.id;
    const activeBatch = taskBatch(task);
    const stripColor = activeBatch ? colorForBatchNumber(activeBatch.number) : 'var(--line)';
    const avatarsHtml = buildAssigneeAvatarsHtml(task.assignees);
    // Board card v2 (2026-10-28, mockup 8CsJjEoYaALdar1JQLHMcE): pills on top — the type guessed from the name (always one),
    // the shed when it is known, prep / high / maintenance / repeats — then the name, the steps, and at the bottom who's on it
    // with one status in the corner (done, late, photos, repeats or the day), so no card is ever bare
    const kType = taskIconFor(task.name), kTone = kType[2];
    const kReport = task.linkedReportId ? reports.find(r=> r.id === task.linkedReportId) : null;
    const kPhoto = kReport && typeof rpPhoto === 'function' ? rpPhoto(kReport) : '';
    const kShed = task.prep ? '' : kShedOf(task, kReport);
    // Shed prep card = Countdown look (2026-11-11, mockup 3ZhBe6rdoDfVtefiiHm6SC option C): the shed, days to chicks,
    // a progress bar and its open steps split before / after chicks — so it never looks like an ordinary job
    const kPrepC = task.prep && task.prep.bundle && task.status !== 'done' && typeof prepFind === 'function' ? prepFind(task.prep.cid) : null;
    const pills = [`<span class="kp kp-type tone-${kTone}">${taskIconSvg(kType[1])}${escapeHtml(KTYPE_LABEL[kType[1]] || 'General')}</span>`];
    if(kShed) pills.push(`<span class="kp kp-shed">Shed ${escapeHtml(kShed)}</span>`);
    if(task.prep) pills.push(prepLabelHtml(task));
    if(isHighPriority) pills.push('<span class="kp kp-hi">High</span>');
    if(typeof isMaintTask === 'function' && isMaintTask(task)) pills.push('<span class="kp">Maintenance</span>');
    if(task.seriesId) pills.push(`<span class="kp kp-rep" title="Part of a repeating series">Repeats · ${escapeHtml(repeatRuleFor(task).replace(/^Every /, 'every ').replace(/^Repeats$/, 'series'))}${task.rep && task.rep.batch ? ' until batch ' + escapeHtml(task.rep.batch) + ' ends' : ''}</span>`, task.date ? batchChipsHtml(task.date).replace(/class="bchip"/g, 'class="kp bchip"') : '');
    { const bc = taskBatchChipHtml(task); if(bc) pills.push(bc.replace('class="bchip"', 'class="kp bchip"')); }
    const kPhotos = kReport ? Math.max((kReport.photoUrls || []).length, kPhoto ? 1 : 0) : 0;
    let kSt;
    if(task.status === 'done'){ const d = task.doneAt ? new Date(task.doneAt) : null;
      kSt = ['done', d && !isNaN(d) ? 'Done ' + (dateKey(d) === todayKey ? fmt12(d) : formatShort(dateKey(d))) : 'Done', doneByText(task, false) ? 'Done by ' + doneByText(task, false) : 'Done']; }
    else if(isOverdue){ const n = Math.round((toDateObj(todayKey) - toDateObj(task.date)) / 86400000); kSt = ['late', `Late · ${n} d`, `Was due ${formatShort(task.date)}`]; }
    else if(kPhotos) kSt = ['photo', kPhotos + (kPhotos === 1 ? ' photo' : ' photos'), 'Photos from the maintenance report'];
    else if(task.seriesId) kSt = ['rep', 'Repeats', 'Part of a repeating series'];
    else if(!task.date) kSt = ['day', 'No day yet', 'In the Backlog'];
    else kSt = ['day', task.date === todayKey ? 'Today' : task.date === addDaysStr(todayKey, 1) ? 'Tomorrow' : formatShort(task.date), formatFull(task.date)];
    card.innerHTML = `
      <div class="kstrip" style="background:${stripColor}"></div>
      ${kPhoto ? `<div class="kphoto"><img alt="" loading="lazy"></div>` : ''}
      <div class="kc-top"><div class="kc-pills">${kPrepC ? kPrepTopHtml(task, kPrepC) : pills.join('')}</div>
        <button class="task-menu-btn" type="button" aria-label="Task menu" title="More options">⋯</button>
        <button class="task-complete-btn kbig" type="button" aria-label="${task.status==='done'?'Reopen task':'Complete task'}" title="${task.status==='done'?'Reopen':'Mark done'}">${CHECK_ICON_SVG}</button>
      </div>
      ${kPrepC ? kPrepBodyHtml(task, kPrepC) : ''}<div class="kc-name"><span class="kname"></span>${(task.subs || []).length ? (()=>{ const sp = subProgress(task), open = subsOpen.has(task.id); return `<button type="button" class="kc-ring" data-subs-toggle="${escapeHtmlAttr(task.id)}" aria-expanded="${open}" title="${sp.done} of ${sp.total} steps — ${open ? 'hide' : 'show'} the steps" aria-label="${sp.done} of ${sp.total} steps, ${open ? 'hide' : 'show'} the steps">${cwRingSvg(sp.done, sp.total, sp.done === sp.total)}</button>`; })() : ''}</div>
      ${subsBlockHtml(task, 'k')}
      <div class="kc-foot">${avatarsHtml}${task.notes ? `<span class="knote" title="${escapeHtmlAttr(task.notes)}" aria-label="Has a note"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg></span>` : ''}<span class="kc-st kc-st-${kSt[0]}" title="${escapeHtmlAttr(kSt[2])}"><i aria-hidden="true">${KST_ICON[kSt[0]]}</i>${escapeHtml(kSt[1])}</span></div>
      <div class="task-menu-popup">
        ${isOverdue ? '<div class="task-menu-flag overdue-flag">⚠ Overdue</div>' : (isHighPriority ? '<div class="task-menu-flag priority-flag">🔥 High priority</div>' : '')}
        <button class="task-menu-item btn-open-card" type="button"><span class="tmi-ic">▣</span>Open card</button>
        <button class="task-menu-item btn-edit" type="button"><span class="tmi-ic">✎</span>Edit</button>
        <button class="task-menu-item btn-move" type="button" title="Pick a day for this task"><span class="tmi-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M10 15h6M13 12l3 3-3 3"/></svg></span>Move to another day</button>
        <button class="task-menu-item btn-copy" type="button"><span class="tmi-ic">📄</span>Copy</button>
        <button class="task-menu-item btn-duplicate" type="button" title="Make a twin just below — drag it anywhere"><span class="tmi-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg></span>Duplicate</button>
        <button class="task-menu-item btn-done" type="button"><span class="tmi-ic">${task.status==='done'?UNDO_ICON_SVG:CHECK_ICON_SVG}</span>${task.status==='done'?'Reopen':'Mark done'}</button>
        <div class="task-menu-sep"></div>
        <button class="task-menu-item btn-delete danger" type="button"><span class="tmi-ic">🗑️</span>Delete</button>
      </div>`;
    renderTaskIcon(card.querySelector('.kicon'), task.name, task.icon);
    card.querySelector('.kname').textContent = task.name;
    if(kPhoto){ const im = card.querySelector('.kphoto img'); im.addEventListener('error', ()=> im.parentElement.remove()); im.src = kPhoto; }
    const menuBtn = card.querySelector('.task-menu-btn');
    const popup = card.querySelector('.task-menu-popup');
    popup.dataset.taskId = task.id;
    menuBtn.addEventListener('click', (e)=>{
      e.stopPropagation();
      if(activeMenuPopup === popup) closeAllTaskMenus();
      else openTaskMenu(card, menuBtn, popup);
    });
    card.querySelector('.btn-open-card').addEventListener('click', (e)=>{
      e.stopPropagation();
      closeAllTaskMenus();
      openTaskDetailModal(task.id);
    });
    const completeBtn = card.querySelector('.task-complete-btn');
    if(completeBtn){
      completeBtn.addEventListener('click', (e)=>{ e.stopPropagation(); e.preventDefault(); toggleDone(task.id); });
    }
    card.addEventListener('click', (e)=>{
      if(suppressNextClick) return;
      if(e.target.closest('.task-menu-btn') || e.target.closest('.task-menu-popup') || e.target.closest('.task-complete-btn')) return;
      if(card.classList.contains('kprep')){   // a click keeps it open (or folds it again); ⋯ › Open card opens it
        const on = !kpcOpen.has(task.id); if(on) kpcOpen.add(task.id); else kpcOpen.delete(task.id); kpcOpenSave();
        card.classList.toggle('kpc-open', on); card.setAttribute('aria-expanded', String(on)); return; }
      openTaskDetailModal(task.id);
    });
    if(card.classList.contains('kprep')){ card.setAttribute('aria-expanded', String(kpcOpen.has(task.id))); card.title = 'Hover to see the jobs · click to keep it open'; }
    return card;
  }

  let kanbanEdgeFadeUpdater = null;
  let kanbanLandOn = null;
  // Keep the Board where you were across redraws (duplicate, copy, tick…):
  // the day shown on phones, the sideways scroll on desktop, and each day's list scroll.
  let kanbanViewKey = null, kanbanDeskScroll = null; const kanbanColScroll = {};
  function renderKanban(into){
    const wrap = into || $('#calendarWrap');
    wrap.innerHTML = '';
    const board = document.createElement('div');
    board.className = 'kanban-board';
    const monday = getMonday(currentDate);
    const kbPhone = cwMQ('(max-width: 760px)').matches;
    const kbChips = [];
    const todayKey = dateKey(new Date());
    const dayNames = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
    const dayClasses = ['col-mon','col-tue','col-wed','col-thu','col-fri','col-sat','col-sun'];
    for(let i=0;i<7;i++){
      const d = new Date(monday); d.setDate(monday.getDate()+i);
      const key = dateKey(d);
      const isToday = key===todayKey;
      const isPast = key<todayKey;
      const isWeekend = i>=5;
      const col = document.createElement('div');
      const dayTasks = tasks.filter(t=>t.date===key).sort(taskSortCompare);
      const doneCount = dayTasks.filter(t=>t.status==='done').length;
      const openCount = dayTasks.length - doneCount;
      const allDone = dayTasks.length>0 && openCount===0;
      const isCollapsed = !kbPhone && collapsedKanbanCols.has(key);
      col.className = 'kanban-column ' + dayClasses[i] + (isToday?' today':'') + (isWeekend?' weekend':'') + (allDone?' all-done':'') + (isCollapsed?' collapsed':'');
      const pct = dayTasks.length ? Math.round((doneCount/dayTasks.length)*100) : 0;
      const showOverdueFlag = isPast && openCount>0;
      const head = document.createElement('div');
      head.className = 'col-head';
      if(isCollapsed){
        head.innerHTML = `
          <button class="col-toggle-btn" title="Expand day">↔</button>
          <span class="dtitle-vertical">${dayNames[i]} ${d.getDate()} · ${dayTasks.length}</span>`;
      } else {
        head.innerHTML = `
          <div class="col-head-top">
            <span class="dtitles"><span class="dtitle" title="${formatFullWithWeekday(key)}">${['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][i]}${isToday ? ' <span class="dtoday">Today</span>' : ''}${showOverdueFlag ? ` <span class="dlate" title="${openCount} task${openCount===1?'':'s'} still open from this day">${openCount} open</span>` : ''}</span><span class="dsub">${d.toLocaleDateString('en-US',{month:'short',day:'numeric'})}</span></span>
            <span class="dicons"><button type="button" class="col-open-btn" data-day-open="${key}" title="Open this day as big cards" aria-label="Open ${['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][i]}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg></button><button class="col-toggle-btn" title="Fold this day" aria-label="Fold this day"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/></svg></button></span>
          </div>
          <div class="dprogress"><div class="dbar"><span style="width:${pct}%;"></span></div><span class="dfraction">${doneCount}/${dayTasks.length}</span></div>
          ${batchesForDate(key).length ? `<div class="col-batch-age">${batchesForDate(key).map(b=>`<span style="background:${colorForBatchNumber(b.number)}">#${escapeHtml(b.number)} · Day ${batchAgeOn(b, key)}</span>`).join('')}</div>` : ''}`;
      }
      if(!isCollapsed){
        const wxCard = buildWxCard(key, 'col');
        if(wxCard) head.appendChild(wxCard);
        else { const wxSet = buildWxSetupChip('line'); const ic = head.querySelector('.dicons');
          if(wxSet && ic){ wxSet.classList.add('wx-setup-ic'); wxSet.setAttribute('aria-label', 'Set weather location'); ic.prepend(wxSet); } else if(wxSet) head.appendChild(wxSet); }
      } else {
        const w = wxForDate(key);
        if(w){
          const [ic] = w.current ? wxIconLabel(w.current.code, w.current.isDay) : wxIconLabel(w.code);
          const mini = document.createElement('span');
          mini.className = 'col-wx-mini wx-tone-' + wxTone(w.code) + (wxAlerts(w).length ? ' wx-has-alert' : '');
          mini.title = `High ${wxT(w.max)} · Low ${wxT(w.min)}${w.current ? ' · now ' + wxT(w.current.temp) : ''}`;
          const i1 = document.createElement('span'); i1.className = 'wx-ic'; i1.textContent = ic;
          const t1 = document.createElement('span'); t1.textContent = w.current ? wxT(w.current.temp) : wxT(w.max);
          mini.append(i1, t1);
          head.insertBefore(mini, head.querySelector('.dtitle-vertical'));
        }
      }
      col.appendChild(head);
      if(kbPhone){ kbChips.push({ key, label: dayNames[i], date: d.getDate(), isToday, open: openCount, total: dayTasks.length }); }
      // the weather badge over the column's top-left corner (option 3 of mockup KnxVpT4PC14mqLSDtxkp1e)
      head.querySelector('.col-toggle-btn').addEventListener('click', (e)=>{
        e.stopPropagation();
        if(isCollapsed) collapsedKanbanCols.delete(key); else collapsedKanbanCols.add(key);
        saveCollapsedKanbanCols();
        renderAll();
      });
      if(!isCollapsed){
        const body = document.createElement('div');
        body.className = 'day-tasks kanban-cards';
        body.dataset.date = key;
        if(dayTasks.length===0){ body.innerHTML = '<div class="col-empty">Nothing scheduled</div>'; }
        else { dayTasks.forEach(t=> body.appendChild(buildKanbanCard(t))); }
        col.appendChild(body);
        col.appendChild(buildInlineAddRow('kanban-'+key, key));
      }
      board.appendChild(col);
    }
    const canvas = document.createElement('div');
    canvas.className = 'kanban-canvas';
    canvas.appendChild(board);
    // While dragging: hold a card at the left / right edge and the board turns to the week before / after (kbFlipWeek)
    [['l', 'Previous week'], ['r', 'Next week']].forEach(([side, label])=>{
      const h = document.createElement('div'); h.className = 'kb-edgehint ' + side; h.setAttribute('aria-hidden', 'true');
      h.innerHTML = `<span>${side === 'l' ? '‹ ' : ''}${label}${side === 'r' ? ' ›' : ''}</span>`; canvas.appendChild(h);
    });
    // Phones: a day strip to jump between days; swiping past Sunday/Monday changes the week
    let strip = null;
    if(kbPhone){
      strip = document.createElement('div');
      strip.className = 'kb-daystrip';
      kbChips.forEach((c, i)=>{
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'kb-day' + (c.isToday ? ' today' : '') + (c.total && !c.open ? ' done' : '');
        b.innerHTML = `<span class="kb-dn"></span><span class="kb-dd"></span><span class="kb-dc"></span>`;
        b.querySelector('.kb-dn').textContent = c.label;
        b.querySelector('.kb-dd').textContent = c.date;
        b.querySelector('.kb-dc').textContent = c.total ? (c.open ? c.open : '✓') : '';
        b.addEventListener('click', ()=>{ const col = board.children[i]; if(col) board.scrollTo({ left: col.offsetLeft - board.firstElementChild.offsetLeft, behavior:'smooth' }); });
        strip.appendChild(b);
      });
      wrap.appendChild(strip);
      let sx = 0, sy = 0, startLeft = 0;
      board.addEventListener('touchstart', (e)=>{ const t = e.touches[0]; sx = t.clientX; sy = t.clientY; startLeft = board.scrollLeft; }, { passive:true });
      board.addEventListener('touchend', (e)=>{
        const t = e.changedTouches[0]; const dx = t.clientX - sx, dy = t.clientY - sy;
        if(Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        const max = board.scrollWidth - board.clientWidth;
        if(dx < 0 && startLeft >= max - 4){ kanbanLandOn = 'first'; $('#nextBtn').click(); }
        else if(dx > 0 && startLeft <= 4){ kanbanLandOn = 'last'; $('#prevBtn').click(); }
      }, { passive:true });
    }
    const fadeLeft = document.createElement('div');
    fadeLeft.className = 'kanban-fade kanban-fade-left';
    const fadeRight = document.createElement('div');
    fadeRight.className = 'kanban-fade kanban-fade-right';
    canvas.appendChild(fadeLeft);
    canvas.appendChild(fadeRight);
    // Edge arrows replace a visible scrollbar: they show only when there's more board that way.
    const CHEV = (d)=> `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
    [['left', 'M15 6l-6 6 6 6', 'Scroll to earlier days', -1], ['right', 'M9 6l6 6-6 6', 'Scroll to later days', 1]].forEach(([side, path, label, dir])=>{
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kanban-nav kanban-nav-' + side;
      btn.setAttribute('aria-label', label);
      btn.title = label;
      btn.innerHTML = CHEV(path);
      btn.addEventListener('click', ()=>{
        const colW = board.firstElementChild ? board.firstElementChild.getBoundingClientRect().width + 15 : 285;
        const step = Math.max(colW, Math.floor((board.clientWidth - 40) / colW) * colW);
        board.scrollBy({ left: dir * step, behavior: 'smooth' });
      });
      canvas.appendChild(btn);
    });
    // Fold every past day with nothing left open (done, or no tasks), or unfold them all (computer only)
    if(!kbPhone){
      const finished = [];
      for(let i=0;i<7;i++){ const d = new Date(monday); d.setDate(monday.getDate()+i); const key = dateKey(d);
        if(key < todayKey && !tasks.some(t=> t.date === key && t.status !== 'done')) finished.push(key); }
      const toFold = finished.filter(k=> !collapsedKanbanCols.has(k));
      const weekKeys = Array.from({ length:7 }, (_, i)=>{ const d = new Date(monday); d.setDate(monday.getDate()+i); return dateKey(d); });
      const anyFolded = weekKeys.some(k=> collapsedKanbanCols.has(k));
      const fb = $('#kbFoldTop');
      if(fb){
        fb.hidden = !(toFold.length || anyFolded);
        const fold = toFold.length > 0;
        fb.innerHTML = fold ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h6M14 12h6"/><path d="m7 9-3 3 3 3"/><path d="m17 9 3 3-3 3"/><path d="M12 5v14"/></svg><b>' + toFold.length + '</b>'
                           : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h7M14 12h7"/><path d="m7 9 3 3-3 3"/><path d="m17 9-3 3 3 3"/><path d="M12 5v14"/></svg>';
        fb.title = fold ? `Collapse finished days (${toFold.length}) — fold past days with no open tasks` : 'Expand all days this week';
        fb.setAttribute('aria-label', fold ? `Collapse ${toFold.length} finished days` : 'Expand all days');
        fb.onclick = ()=>{
          if(fold) toFold.forEach(k=> collapsedKanbanCols.add(k)); else weekKeys.forEach(k=> collapsedKanbanCols.delete(k));
          saveCollapsedKanbanCols(); renderKanban(); initSortables();
        };
      }
    }
    wrap.appendChild(canvas);
    const wrapStyle = getComputedStyle(wrap);
    const wrapPadding = parseFloat(wrapStyle.paddingTop) + parseFloat(wrapStyle.paddingBottom);
    const availableHeight = wrap.clientHeight - wrapPadding - (strip ? strip.offsetHeight + 12 : 0);
    if(availableHeight > 0){ board.style.height = availableHeight + 'px'; board.style.minHeight = availableHeight + 'px'; }
    const dots = document.createElement('div');
    dots.className = 'kanban-dots';
    for(let i=0;i<7;i++){
      const dot = document.createElement('span');
      dot.className = 'kdotpage' + (i===0 ? ' active' : '');
      dots.appendChild(dot);
    }
    wrap.appendChild(dots);
    if(kbPhone){
      const todayIdx = kbChips.findIndex(c=> c.isToday);
      const keptIdx = kanbanViewKey ? kbChips.findIndex(c=> c.key === kanbanViewKey) : -1;
      const idx = kanbanLandOn === 'first' ? 0 : kanbanLandOn === 'last' ? 6 : keptIdx >= 0 ? keptIdx : (todayIdx >= 0 ? todayIdx : 0);
      kanbanLandOn = null;
      kanbanViewKey = kbChips[idx] ? kbChips[idx].key : null;
      requestAnimationFrame(()=>{
        const col = board.children[idx]; if(col) board.scrollLeft = col.offsetLeft - board.firstElementChild.offsetLeft;
        strip.querySelectorAll('.kb-day').forEach((d,i)=> d.classList.toggle('active', i===idx));
      });
    } else if(kanbanDeskScroll && kanbanDeskScroll.week === dateKey(monday)){
      requestAnimationFrame(()=>{ board.scrollLeft = kanbanDeskScroll.left; });
    }
    // each day's own list scroll position
    requestAnimationFrame(()=>{ board.querySelectorAll('.kanban-cards[data-date]').forEach(el=>{ const v = kanbanColScroll[el.dataset.date]; if(v) el.scrollTop = v; }); });
    board.addEventListener('scroll', (e)=>{ const el = e.target; if(el.classList && el.classList.contains('kanban-cards') && el.dataset.date) kanbanColScroll[el.dataset.date] = el.scrollTop; }, true);
    let scrollTimer = null;
    board.addEventListener('scroll', ()=>{
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(()=>{
        const colWidth = board.firstElementChild ? board.firstElementChild.getBoundingClientRect().width + (kbPhone ? 12 : 15) : 1;
        const idx = Math.round(board.scrollLeft / colWidth);
        dots.querySelectorAll('.kdotpage').forEach((d,i)=> d.classList.toggle('active', i===idx));
        if(strip) strip.querySelectorAll('.kb-day').forEach((d,i)=> d.classList.toggle('active', i===idx));
        if(kbPhone){ if(kbChips[idx]) kanbanViewKey = kbChips[idx].key; }
        else kanbanDeskScroll = { week: dateKey(monday), left: board.scrollLeft };
      }, 80);
    });
    board.addEventListener('wheel', (e)=>{
      if(Math.abs(e.deltaX) > 1) return;
      const cardsEl = e.target.closest && e.target.closest('.kanban-cards');
      if(cardsEl && cardsEl.scrollHeight > cardsEl.clientHeight + 1) return;
      if(Math.abs(e.deltaY) >= 50){
        e.preventDefault();
        board.scrollLeft += e.deltaY;
      }
    }, {passive:false});
    // Mouse drag on empty board space pans sideways (cards keep their own drag-and-drop).
    board.addEventListener('pointerdown', (e)=>{
      if(e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('.kanban-column')) return;
      const startX = e.clientX, startLeft = board.scrollLeft;
      board.classList.add('panning');
      const move = (ev)=>{ board.scrollLeft = startLeft - (ev.clientX - startX); };
      const up = ()=>{ board.classList.remove('panning'); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    });
    function updateEdgeFades(){
      canvas.classList.toggle('show-fade-left', board.scrollLeft > 4);
      canvas.classList.toggle('show-fade-right', board.scrollLeft < board.scrollWidth - board.clientWidth - 4);
    }
    updateEdgeFades();
    board.addEventListener('scroll', updateEdgeFades);
    kanbanEdgeFadeUpdater = updateEdgeFades;
    if(currentDate.toDateString ? dateKey(currentDate)===todayKey : false){
      const todayCol = board.querySelector('.kanban-column.today');
      if(todayCol && cwVW()<=760) todayCol.scrollIntoView({behavior:'auto', inline:'start'});
    }
  }

  function renderHistory(){
    const list = $('#cwHistoryList');
    list.innerHTML = '';
    if(history.length===0){ list.innerHTML = '<div class="empty-note">Nothing recorded yet — actions you take will show up here.</div>'; return; }
    history.forEach(h=>{
      const item = document.createElement('div');
      item.className = 'history-item';
      const time = fmtDateTime12(new Date(h.ts), {month:'short', day:'numeric'});
      item.innerHTML = `<div class="h-action"></div><div class="h-detail"></div><div class="h-time"></div>`;
      item.querySelector('.h-action').textContent = h.action;
      item.querySelector('.h-detail').textContent = h.detail;
      item.querySelector('.h-time').textContent = time;
      list.appendChild(item);
    });
  }

  function updatePeriodLabel(){
    const label = $('#periodLabel');
    if(viewMode==='list'){
      label.textContent = agendaFilter==='today'
        ? toDateObj(agendaDayKey()).toLocaleDateString(undefined, cwVW() <= 1024 ? { day:'numeric', month:'short' } : { weekday:'short', day:'numeric', month:'short', year:'numeric' })
        : agendaFilter==='week' ? 'This week' : 'Upcoming tasks';
      return;
    }
    if(viewMode==='year'){
      const start = currentDate;
      const end = new Date(start.getFullYear(), start.getMonth()+11, 1);
      label.textContent = `${start.toLocaleDateString(undefined,{month:'short',year:'numeric'})} – ${end.toLocaleDateString(undefined,{month:'short',year:'numeric'})}`;
      return;
    }
    if(viewMode==='kanban'){
      const mon = getMonday(currentDate);
      const sun = new Date(mon); sun.setDate(mon.getDate()+6);
      const startStr = mon.toLocaleDateString(undefined,{month:'short',day:'numeric'});
      const endStr = sun.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
      if(cwVW() <= 760){
        // Phones: compact "28 Sep–4 Oct" / "5–11 Oct" so the arrows stay on screen
        const m = d => d.toLocaleDateString(undefined, { month:'short' });
        label.textContent = mon.getMonth() === sun.getMonth() ? `${mon.getDate()}–${sun.getDate()} ${m(sun)}` : `${mon.getDate()} ${m(mon)}–${sun.getDate()} ${m(sun)}`;
        return;
      }
      // Same month: "Oct 5 – 11, 2026"; across months: "Sep 28 – Oct 4, 2026"
      label.textContent = mon.getMonth() === sun.getMonth() ? `${startStr} – ${sun.getDate()}, ${sun.getFullYear()}` : `${startStr} – ${endStr}`;
      return;
    }
    if(viewMode==='day'){
      const isNarrow = cwVW() <= 1024;
      label.textContent = currentDate.toLocaleDateString(undefined, isNarrow ? {month:'short', day:'numeric'} : {weekday:'short', month:'short', day:'numeric', year:'numeric'});
      return;
    }
    const isNarrow = cwVW() <= 1024;
    label.textContent = currentDate.toLocaleDateString(undefined, isNarrow ? {month:'short', year:'numeric'} : {month:'long', year:'numeric'});
  }
  function updateViewDropdown(){
    const names = { month:'Month', day:'Day', year:'Year' };
    const isCal = viewMode==='month' || viewMode==='year' || viewMode==='day';
    const shown = isCal ? viewMode : (settings.calendarDensity === 'day' ? 'day' : 'month');
    const dl = $('#calendarDensityLabel');
    if(dl) dl.textContent = names[shown];
    // Year / Month / Day only means something in the Calendar
    const wrap = $('#calendarDensityWrap');
    if(wrap) wrap.style.display = isCal ? '' : 'none';
    BODY.querySelectorAll('#calendarDensityPop button').forEach(b=>{
      b.classList.toggle('active', isCal && b.dataset.density === viewMode);
    });
  }
  function syncViewButtons(){
    const isCalendar = viewMode==='month' || viewMode==='year' || viewMode==='day';
    $('#viewCalendarBtn').classList.toggle('active', isCalendar);
    $('#viewListBtn').classList.toggle('active', viewMode==='list');
    $('#viewKanbanBtn').classList.toggle('active', viewMode==='kanban');
    const label = $('#periodLabel');
    const VIEW_NAMES = { month:'Month', day:'Day', year:'Year' };
    label.classList.add('clickable-label');
    label.title = isCalendar
      ? `Click to switch to ${VIEW_NAMES[{ month:'day', day:'year', year:'month' }[viewMode]]} view`
      : 'Click to open the Calendar';
    $('#navGroup').classList.remove('hidden');
    $('#prevBtn').classList.toggle('nav-btn-hidden', viewMode==='list' && agendaFilter!=='today');
    $('#nextBtn').classList.toggle('nav-btn-hidden', viewMode==='list' && agendaFilter!=='today');
    $('#navAgendaBtn').classList.toggle('active', viewMode==='list');
    $('#navMonthBtn').classList.toggle('active', isCalendar);
    $('#navBoardBtn').classList.toggle('active', viewMode==='kanban');
    updateViewDropdown();
  }

  function beginDragNoSelect(){
    BODY.classList.add('is-dragging');
    try{ const sel = window.getSelection(); if(sel) sel.removeAllRanges(); }catch(e){}
  }
  function endDragNoSelect(){
    BODY.classList.remove('is-dragging');
    try{ const sel = window.getSelection(); if(sel) sel.removeAllRanges(); }catch(e){}
  }
  function taskListSortOpts(list, isSelectModeList){
    return {
          group: { name: 'tasks', pull: true, put: true },
          animation:200, ghostClass:'sortable-ghost', dragClass:'sortable-drag',
          filter:'.day-count, .empty-note, .col-empty, .day-more, .task-menu-btn, .task-complete-btn, .bulk-select-cb',
          preventOnFilter:false,
          delay:HOLD_DRAG.delay, chosenClass:HOLD_DRAG.chosenClass, delayOnTouchOnly:true, touchStartThreshold:HOLD_DRAG.touchStartThreshold, fallbackTolerance:HOLD_DRAG.fallbackTolerance, easing:HOLD_DRAG.easing,
          forceFallback: true,
          fallbackOnBody: true,
          onChoose: beginDragNoSelect,
          onUnchoose: endDragNoSelect,
          // Picking up a task while the Batches & audits panel is open flips it to Tasks, so the backlog is there to drop on
          onStart: ()=>{ if(typeof window.__cwTasksPanelForDrag === 'function') window.__cwTasksPanelForDrag(); },
          disabled: isSelectModeList,
          onUpdate:(evt)=>{
            const id = evt.item && evt.item.dataset ? evt.item.dataset.id : null;
            // the week flipped under the card: same list, new day
            const tk = id ? tasks.find(x=> x.id === id) : null, toD = evt.to.dataset.date;
            if(tk && toD && toD !== 'backlog' && evt.to.classList.contains('day-tasks') && tk.date !== toD){ moveTask(id, toD, { deferRender: true, dropEvt: evt }); persist(); requestAnimationFrame(renderAll); return; }
            if(id) placeTaskAtDrop(id, evt);
            persist();
            requestAnimationFrame(renderAll);
          },
          onAdd:(evt)=>{
            suppressNextClick = true;
            setTimeout(()=>{ suppressNextClick = false; }, 80);
            const item = evt.item;
            let toDate = evt.to.dataset.date;
            const shift = Number(evt.to.dataset.shift || 0);
            if(shift){
              // Week-jump zone: same weekday one week earlier/later, and the board follows the task there
              const t = tasks.find(x=> x.id === item.dataset.id);
              const fromKey = (t && t.date) || dateKey(getMonday(currentDate));
              toDate = addDaysStr(fromKey, shift);
              currentDate = toDateObj(toDate);
              if(item.dataset.template !== 'true' && t){ item.remove(); moveTask(t.id, toDate, { deferRender: true }); return; }
            }
            if(item.dataset.template==='true'){
              instantiateFrequentTask(item.dataset.name, item.dataset.icon, toDate, { deferRender: true, dropEvt: evt });
            } else {
              const id = item.dataset.id;
              if(id) moveTask(id, toDate, { deferRender: true, dropEvt: evt });
            }
          },
          onDragEnter:(evt)=>{
            if(evt.to && (evt.to.classList.contains('day-tasks') || evt.to.classList.contains('backlog-list'))) evt.to.classList.add('drop-target');
          },
          onDragLeave:(evt)=>{
            if(evt.to) evt.to.classList.remove('drop-target');
          },
          onEnd:(evt)=>{
            endDragNoSelect();
            cwDropFx(evt && evt.item);
            kbEdgeStop();
            if(kbFlipped){ kbFlipped = false; requestAnimationFrame(renderAll); }
            BODY.querySelectorAll('.day-tasks.drop-target, .backlog-list.drop-target').forEach(el=> el.classList.remove('drop-target'));
            if(typeof window.__cwTasksPanelAfterDrag === 'function') window.__cwTasksPanelAfterDrag();
          }
        };
  }
  function initSortables(){
    if(typeof Sortable === 'undefined'){
      console.warn('SortableJS did not load — drag-and-drop is unavailable, but the rest of the app continues normally.');
      return;
    }
    sortables.forEach(s=>s.destroy());
    sortables = [];
    const freqList = $('#frequentList');
    if(freqList){
      sortables.push(Sortable.create(freqList, {
        group:{name:'tasks', pull:'clone', put:true}, sort:true, animation:150,
        ghostClass:'sortable-ghost', dragClass:'sortable-drag',
        filter:'.empty-note, .task-menu-btn, .freq-edit-row',
        preventOnFilter:false,
        delay:HOLD_DRAG.delay, chosenClass:HOLD_DRAG.chosenClass, delayOnTouchOnly:true, touchStartThreshold:HOLD_DRAG.touchStartThreshold, fallbackTolerance:HOLD_DRAG.fallbackTolerance, easing:HOLD_DRAG.easing,
        forceFallback: true,
        fallbackOnBody: true,
        onChoose: beginDragNoSelect,
        onUnchoose: endDragNoSelect,
        // Picking up a task while the Batches & audits panel is open flips it to Tasks, so the backlog is there to drop on
        onStart: ()=>{ if(typeof window.__cwTasksPanelForDrag === 'function') window.__cwTasksPanelForDrag(); },
        onEnd: ()=>{ if(typeof window.__cwTasksPanelAfterDrag === 'function') window.__cwTasksPanelAfterDrag(); },
        onUpdate:(evt)=>{
          // The sidebar may show only the first few; keep the hidden ones after them in their old order.
          const ids = Array.from(evt.to.children).map(el=> el.dataset && el.dataset.id).filter(Boolean);
          const shownIds = new Set(ids);
          const rest = frequentTemplates.filter(x=> !shownIds.has(x.id));
          frequentTemplates = ids.map(id=> frequentTemplates.find(x=> x.id===id)).filter(Boolean).concat(rest);
          frequentTemplates.forEach(x=>{ delete x._order; });
          persist();
          requestAnimationFrame(renderAll);
        },
        onAdd:(evt)=>{
          const item = evt.item;
          if(item.dataset.template==='true') return;
          const id = item.dataset.id;
          const t = tasks.find(x=>x.id===id);
          if(!t) return;
          addFrequentTemplate(t.name, t.icon);
          tasks = tasks.filter(x=>x.id!==id);
          reopenReportsWithoutTask();
          persist();
          requestAnimationFrame(renderAll);
        }
      }));
    }
    BODY.querySelectorAll('.backlog-list, .day-tasks').forEach(list=>{
      const isSelectModeList = list.dataset.selectMode === 'true';
      const s = Sortable.create(list, taskListSortOpts(list, isSelectModeList));
      sortables.push(s);
    });
  }

  // Drop: the card settles into place
  let dropFxId = null, dropFxAt = 0;
  // Tick: the box pops, a ring ripples out and the card flashes green (or fades back when reopened)
  let tickFxId = null, tickFxAt = 0, tickFxDone = true;
  function applyTickFx(){
    if(!tickFxId || Date.now() - tickFxAt > 900) return;
    const id = CSS.escape(tickFxId);
    BODY.querySelectorAll(`[data-id="${id}"] .task-complete-btn, [data-dm-tick="${id}"], [data-id="${id}"] .kcheck, [data-id="${id}"] .k-tick`).forEach(el=>{ el.classList.remove('tick-pop'); void el.offsetWidth; el.classList.add('tick-pop'); setTimeout(()=> el.classList.remove('tick-pop'), 700); });
    BODY.querySelectorAll(`.task-card[data-id="${id}"], .kcard[data-id="${id}"], [data-dm-task="${id}"]`).forEach(el=>{ const c = tickFxDone ? 'done-flash' : 'open-flash'; el.classList.remove('done-flash', 'open-flash'); void el.offsetWidth; el.classList.add(c); setTimeout(()=> el.classList.remove(c), 900); });
  }
  function cwDropFx(el){
    const id = el && el.dataset ? el.dataset.id : null; if(!id) return;
    dropFxId = id; dropFxAt = Date.now(); setTimeout(applyDropFx, 0);
  }
  function applyDropFx(){
    if(!dropFxId || Date.now() - dropFxAt > 900) return;
    BODY.querySelectorAll(`.day-tasks [data-id="${CSS.escape(dropFxId)}"], .backlog-list [data-id="${CSS.escape(dropFxId)}"]`).forEach(el=>{
      el.classList.remove('drop-settle'); void el.offsetWidth; el.classList.add('drop-settle');
      setTimeout(()=> el.classList.remove('drop-settle'), 450); });
  }
  // Board: hold a dragged card at the left / right edge (with the board scrolled to that end) and it turns to the
  // week before / after — the same columns get the new days, so the drag carries on and you drop on any day.
  let kbEdge = { dir:0, t:null }, kbFlipped = false;
  function kbEdgeStop(){ clearTimeout(kbEdge.t); kbEdge.dir = 0; BODY.querySelectorAll('.kanban-canvas.kb-edge-l, .kanban-canvas.kb-edge-r').forEach(c=> c.classList.remove('kb-edge-l', 'kb-edge-r')); }
  function kbEdgeWatch(x){
    if(viewMode !== 'kanban' || !BODY.classList.contains('is-dragging')) return;
    const canvas = BODY.querySelector('#calendarWrap .kanban-canvas'), board = canvas && canvas.querySelector('.kanban-board'); if(!board) return;
    const r = canvas.getBoundingClientRect(), E = 60;
    let dir = x < r.left + E ? -1 : x > r.right - E ? 1 : 0;
    if(dir < 0 && board.scrollLeft > 4) dir = 0;
    if(dir > 0 && board.scrollLeft < board.scrollWidth - board.clientWidth - 4) dir = 0;
    canvas.classList.toggle('kb-edge-l', dir < 0); canvas.classList.toggle('kb-edge-r', dir > 0);
    if(dir === kbEdge.dir) return;
    clearTimeout(kbEdge.t); kbEdge.dir = dir;
    if(dir) kbEdge.t = setTimeout(()=>{ kbEdge.dir = 0; canvas.classList.remove('kb-edge-l', 'kb-edge-r'); kbFlipWeek(dir); }, 650);
  }
  document.addEventListener('pointermove', e=> kbEdgeWatch(e.clientX), { passive:true });
  document.addEventListener('mousemove', e=> kbEdgeWatch(e.clientX), { passive:true });
  document.addEventListener('touchmove', e=>{ if(e.touches && e.touches[0]) kbEdgeWatch(e.touches[0].clientX); }, { passive:true });
  function kbFlipWeek(dir){
    const live = $('#calendarWrap'), oldBoard = live && live.querySelector('.kanban-board'); if(!oldBoard) return;
    const d = new Date(currentDate); d.setDate(d.getDate() + 7 * dir); currentDate = d;
    const keepFade = kanbanEdgeFadeUpdater, tmp = document.createElement('div');
    renderKanban(tmp); kanbanEdgeFadeUpdater = keepFade;
    const newBoard = tmp.querySelector('.kanban-board'); if(!newBoard) return;
    const dragEl = (typeof Sortable !== 'undefined' && Sortable.dragged) || null;
    const oldCols = [...oldBoard.children], newCols = [...newBoard.children];
    oldCols.forEach((oc, i)=>{ const nc = newCols[i]; if(!nc) return;
      const ol = oc.querySelector('.day-tasks'), nl = nc.querySelector('.day-tasks');
      if(ol && nl){
        ol.dataset.date = nl.dataset.date;
        [...ol.children].forEach(ch=>{ if(ch !== dragEl) ch.remove(); });
        [...nl.children].forEach(ch=>{ if(!(dragEl && ch.dataset && ch.dataset.id && ch.dataset.id === dragEl.dataset.id)) ol.appendChild(ch); });
        [...oc.children].forEach(ch=>{ if(ch !== ol) ch.remove(); });
        [...nc.children].forEach(ch=> oc.appendChild(ch === nl ? ol : ch));
        oc.className = nc.className;
      } else if(!(dragEl && oc.contains(dragEl))){
        oc.replaceWith(nc);
        if(nl && typeof Sortable !== 'undefined') sortables.push(Sortable.create(nl, taskListSortOpts(nl, false)));
      }
    });
    const ns = tmp.querySelector('.kb-daystrip'), os = live.querySelector('.kb-daystrip'); if(ns && os) os.replaceWith(ns);
    oldBoard.classList.remove('kb-flip-next', 'kb-flip-prev'); void oldBoard.offsetWidth;
    oldBoard.classList.add(dir > 0 ? 'kb-flip-next' : 'kb-flip-prev');
    setTimeout(()=> oldBoard.classList.remove('kb-flip-next', 'kb-flip-prev'), 420);
    oldBoard.scrollLeft = dir > 0 ? 0 : oldBoard.scrollWidth;
    kbFlipped = true;
    updatePeriodLabel();
  }

  // Switching view or moving to another period eases the new content in:
  // forward/back slide sideways, a view change fades up. Plain re-renders (edits, sync) don't animate.
  let lastViewSig = null, lastViewTime = null;
  function animateViewChange(){
    const wrap = $('#calendarWrap');
    if(!wrap) return;
    const time = viewMode === 'list' ? agendaDayKey() : dateKey(currentDate);
    const sig = viewMode + '|' + agendaFilter + '|' + ($('#periodLabel') ? $('#periodLabel').textContent : '') + '|' + (viewMode === 'list' ? time : '');
    const prevSig = lastViewSig, prevTime = lastViewTime;
    lastViewSig = sig; lastViewTime = time;
    if(prevSig === null || prevSig === sig) return;
    const sameView = prevSig.split('|').slice(0, 2).join('|') === sig.split('|').slice(0, 2).join('|');
    const cls = !sameView ? 'view-anim-fade' : (time > prevTime ? 'view-anim-fwd' : time < prevTime ? 'view-anim-back' : 'view-anim-fade');
    wrap.classList.remove('view-anim-fade', 'view-anim-fwd', 'view-anim-back');
    void wrap.offsetWidth;   // restart the animation
    wrap.classList.add(cls);
  }

  // ── Keep the scroll position across redraws (2026-10-23) ──
  // Every change redraws the lists from scratch, which used to drop you back at the top. Before a redraw,
  // note how far each visible scroll area is scrolled (keyed by its path from the nearest element with an id),
  // then put it back. Only where you are on screen — nothing here touches the data or syncing.
  let keepScrollDepth = 0;
  function scrollKeyOf(el){
    const parts = [];
    for(let e = el; e && e !== document.body && e !== BODY && e !== document.documentElement; e = e.parentElement){
      if(e.id){ parts.unshift('#' + e.id); break; }
      const cls = typeof e.className === 'string' ? e.className.trim().split(/\s+/)[0] : '';
      const par = e.parentElement; let i = 0;
      if(par) for(const x of par.children){ if(x === e) break; if(x.tagName === e.tagName && (typeof x.className === 'string' ? x.className.trim().split(/\s+/)[0] : '') === cls) i++; }
      parts.unshift(e.tagName + '.' + cls + ':' + i);
    }
    return parts.join('>');
  }
  function scrollFindByKey(key){
    const parts = key.split('>'); let el = null, i = 0;
    if(parts[0][0] === '#'){ el = document.getElementById(parts[0].slice(1)); i = 1; if(!el) return null; } else el = BODY;
    for(; i < parts.length && el; i++){
      const m = parts[i].match(/^([A-Z0-9]+)\.([^:]*):(\d+)$/); if(!m) return null;
      let n = +m[3], hit = null;
      for(const x of el.children){ if(x.tagName === m[1] && (typeof x.className === 'string' ? x.className.trim().split(/\s+/)[0] : '') === m[2]){ if(n === 0){ hit = x; break; } n--; } }
      el = hit;
    }
    return el;
  }
  function keepScroll(fn){
    if(keepScrollDepth > 0) return fn();
    const saved = [];
    try{
      const se = document.scrollingElement;
      if(se && (se.scrollTop || se.scrollLeft)) saved.push({ el: se, top: se.scrollTop, left: se.scrollLeft });
      document.body.querySelectorAll('*').forEach(e=>{
        if((e.scrollTop || e.scrollLeft) && e.getClientRects().length) saved.push({ key: scrollKeyOf(e), top: e.scrollTop, left: e.scrollLeft });
      });
    }catch(e){}
    const toEnd = typeof mlogScrollToEnd !== 'undefined' && mlogScrollToEnd;   // Routine opening at today: let it
    keepScrollDepth++;
    try{ return fn(); }
    finally{
      keepScrollDepth--;
      const put = ()=> saved.forEach(x=>{
        if(toEnd && x.key && /^#mlog/.test(x.key)) return;
        const el = x.el || scrollFindByKey(x.key); if(!el) return;
        if(el.scrollTop !== x.top) el.scrollTop = x.top;
        if(el.scrollLeft !== x.left) el.scrollLeft = x.left;
      });
      put(); requestAnimationFrame(put);
    }
  }

  // ── Open a whole day (2026-10-24): every task of the day as big cards, 4 per row ──
  let dayViewKey = null, dayViewFilter = 'all';
  function openDayView(key){
    dayViewKey = key; dayViewFilter = 'all';
    const m = $('#dayView'); m.setAttribute('aria-hidden', 'false');
    renderDayView(true);
    requestAnimationFrame(()=> m.classList.add('open'));
    setTimeout(()=>{ const c = $('#dmClose'); if(c) c.focus({ preventScroll:true }); }, 60);
  }
  function closeDayView(){ const m = $('#dayView'); m.classList.remove('open'); m.setAttribute('aria-hidden', 'true'); dayViewKey = null; }
  function dayViewStep(d){ if(!dayViewKey) return; dayViewKey = addDaysStr(dayViewKey, d); dayViewFilter = 'all'; renderDayView(true); }
  // ⋯ on each day-view card (2026-10-26): the same menu as the Planner cards, plus Move to tomorrow
  function dmOpenMenu(btn){
    const id = btn.dataset.dmMenu, t = tasks.find(x=> x.id === id); if(!t) return;
    const card = btn.closest('[data-dm-task]');
    if(activeMenuPopup && activeMenuPopup.dataset.taskId === id){ closeAllTaskMenus(); return; }
    const pop = document.createElement('div'); pop.className = 'task-menu-popup dm-menu-pop'; pop.dataset.taskId = id;
    const today = dateKey(new Date()), late = t.status !== 'done' && t.date && t.date < today;
    pop.innerHTML = `${late ? '<div class="task-menu-flag overdue-flag">⚠ Overdue</div>' : (t.priority === 'high' && t.status !== 'done' ? '<div class="task-menu-flag priority-flag">🔥 High priority</div>' : '')}
      <button class="task-menu-item dm-open" type="button"><span class="tmi-ic">▣</span>Open card</button>
      <button class="task-menu-item btn-edit" type="button"><span class="tmi-ic">✎</span>Edit</button>
        <button class="task-menu-item btn-move" type="button" title="Pick a day for this task"><span class="tmi-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M10 15h6M13 12l3 3-3 3"/></svg></span>Move to another day</button>
      ${t.date && t.status !== 'done' ? `<button class="task-menu-item dm-tomorrow" type="button"><span class="tmi-ic">→</span>Move to ${t.date < today ? 'today' : 'the next day'}</button>` : ''}
      <button class="task-menu-item btn-copy" type="button"><span class="tmi-ic">📄</span>Copy</button>
      <button class="task-menu-item btn-duplicate" type="button"><span class="tmi-ic">⧉</span>Duplicate</button>
      <button class="task-menu-item btn-done" type="button"><span class="tmi-ic">${t.status === 'done' ? UNDO_ICON_SVG : CHECK_ICON_SVG}</span>${t.status === 'done' ? 'Reopen' : 'Mark done'}</button>
      <div class="task-menu-sep"></div>
      <button class="task-menu-item btn-delete danger" type="button"><span class="tmi-ic">🗑️</span>Delete</button>`;
    pop.querySelector('.dm-open').addEventListener('click', (e)=>{ e.stopPropagation(); closeAllTaskMenus(); openTaskDetailModal(id); });
    const mv = pop.querySelector('.dm-tomorrow');
    if(mv) mv.addEventListener('click', (e)=>{ e.stopPropagation(); closeAllTaskMenus(); moveTask(id, t.date < today ? today : addDaysStr(t.date, 1)); });
    openTaskMenu(card || btn, btn, pop);
  }
  function renderDayView(animate){
    const key = dayViewKey; if(!key) return;
    const today = dateKey(new Date()), d = toDateObj(key);
    const all = tasks.filter(t=> t.date === key).sort(taskSortCompare);
    const done = all.filter(t=> t.status === 'done').length;
    const isHi = t=> t.priority === 'high' && t.status !== 'done';
    const F = [['all', 'All', all.length], ['todo', 'To do', all.length - done], ['done', 'Done', done], ['high', 'High', all.filter(isHi).length], ['prep', 'Shed prep', all.filter(t=> t.prep).length]];
    if(!F.some(f=> f[0] === dayViewFilter && (f[0] === 'all' || f[2]))) dayViewFilter = 'all';
    const list = all.filter(t=> dayViewFilter === 'all' || (dayViewFilter === 'todo' ? t.status !== 'done' : dayViewFilter === 'done' ? t.status === 'done' : dayViewFilter === 'high' ? isHi(t) : !!t.prep));
    // Day view in look C (2026-10-25): colour bar per card (amber open, red overdue, green done);
    // open tasks first as big cards, finished ones in a smaller Done row underneath.
    const pct = all.length ? done / all.length : 0;
    $('#dmCal').innerHTML = `<i>${escapeHtml(d.toLocaleDateString('en-GB', { weekday:'short' }))}</i><b>${d.getDate()}</b>`;
    $('#dmTitle').innerHTML = `${escapeHtml(d.toLocaleDateString('en-GB', { weekday:'long', day:'numeric', month:'long' }))}${key === today ? ' <span class="dtoday">Today</span>' : ''}`;
    const late = key < today ? all.length - done : 0, w = typeof wxForDate === 'function' ? wxForDate(key) : null;
    const crew = [...new Set(all.flatMap(t=> t.assignees || []))];
    $('#dmSub').innerHTML = [w && w.max != null ? `<span class="dm-pill" title="Weather">${escapeHtml(w.code != null ? wxIconLabel(w.code, 1)[0] : '🌤')} ${escapeHtml(wxT(w.max))} / ${escapeHtml(wxT(w.min))}</span>` : '',
      crew.length ? `<span class="dm-pill" title="Who has tasks this day">👥 ${escapeHtml(crew.join(', '))}</span>` : '',
      late ? `<span class="dm-pill late">${late} still open</span>` : '',
      !all.length ? '<span class="dm-pill">Nothing planned yet</span>' : ''].join('');
    $('#dmProg').innerHTML = all.length ? `<span class="dm-pbar${pct === 1 ? ' full' : ''}"><i style="width:${(pct * 100).toFixed(1)}%"></i></span><small>${done} of ${all.length} done</small>` : '';
    $('#dmFilters').innerHTML = F.filter(f=> f[0] === 'all' || f[2]).map(([k, l, n])=> `<button type="button" role="tab" class="dm-tab${dayViewFilter === k ? ' on' : ''}" aria-selected="${dayViewFilter === k}" data-dm-f="${k}">${l}<b>${n}</b></button>`).join('');
    const grid = $('#dmGrid'); grid.classList.toggle('anim', !!animate);
    const dayShort = d.toLocaleDateString('en-GB', { weekday:'short' });
    let n = 0;
    const card = (t, i)=>{
      const isDone = t.status === 'done', isLate = !isDone && t.date < today;
      const icon = `<span class="ktile ktile-${taskIconFor(t.name)[2]} dm-ic"><span class="kicon" data-dm-ic="${i}"></span></span>`;
      const tick = `<button type="button" class="dm-menu task-menu-btn" data-dm-menu="${escapeHtmlAttr(t.id)}" aria-label="Task menu" title="Edit, move, copy, delete…">⋯</button><button type="button" class="dm-tick" data-dm-tick="${escapeHtmlAttr(t.id)}" aria-pressed="${isDone}" aria-label="${isDone ? 'Reopen' : 'Mark done'}" title="${isDone ? 'Reopen' : 'Mark done'}">✓</button>`;
      const sp = subProgress(t);
      const open = `data-dm-task="${escapeHtmlAttr(t.id)}" style="--i:${n++}" tabindex="0" role="button" aria-label="${escapeHtmlAttr('Open ' + t.name)}"`;
      if(isDone){
        const by = doneByText(t, true) || 'Done';
        return `<div class="dm-card done compact" ${open}><span class="dm-sb"></span><div class="dm-in">${icon}<div class="dm-nmw"><div class="dm-nm">${escapeHtml(t.name)}</div><span class="dm-meta by">✓ ${escapeHtml(by)}${sp.total ? ' · ' + sp.done + '/' + sp.total + ' steps' : ''}</span></div>${tick}</div></div>`;
      }
      const who = (t.assignees || []).join(', ');
      const meta = [isLate ? 'Overdue since ' + toDateObj(t.date).toLocaleDateString('en-GB', { weekday:'short' }) : who, t.seriesId ? 'repeats' : ''].filter(Boolean).join(' · ');
      const tags = [isLate ? '<span class="ktag late">Overdue</span>' : '', isHi(t) ? '<span class="ktag hi">🔥 High</span>' : '', t.prep ? prepLabelHtml(t) : '', typeof isMaintTask === 'function' && isMaintTask(t) ? '<span class="ktag">Maintenance</span>' : ''].join('');
      return `<div class="dm-card${isLate ? ' late' : ''}" ${open}><span class="dm-sb"></span><div class="dm-in">
        <div class="dm-top">${icon}<div class="dm-nmw"><div class="dm-nm">${escapeHtml(t.name)}</div>${meta ? `<span class="dm-meta">${escapeHtml(meta)}</span>` : ''}</div>${tick}</div>
        ${t.notes ? `<div class="dm-note">${escapeHtml(t.notes)}</div>` : ''}
        ${t.prepNote ? `<div class="dm-note pn">📝 ${escapeHtml(t.prepNote)}</div>` : ''}
        ${tags ? `<div class="dm-tags">${tags}</div>` : ''}
        ${sp.total ? `<div class="dm-steps"><span class="dm-bar"><i style="width:${Math.round(sp.done / sp.total * 100)}%"></i></span><small>${sp.done} of ${sp.total} steps</small></div>` : ''}
        <div class="dm-foot"><span>${who ? 'For ' + escapeHtml(who) : 'Anyone'}</span><span class="dm-ppl">${buildAssigneeAvatarsHtml(t.assignees)}</span></div>
      </div></div>`; };
    const todo = list.filter(t=> t.status !== 'done'), fin = list.filter(t=> t.status === 'done');
    const addCard = `<button type="button" class="dm-card dm-addc" id="dmAddCard" title="Add a task to this day"><span>＋</span>Add a task to ${escapeHtml(d.toLocaleDateString('en-GB', { weekday:'long' }))}</button>`;
    let idx = 0; const cards = arr=> arr.map(t=> card(t, idx++)).join('');
    const todoHtml = dayViewFilter === 'done' ? '' : `${fin.length || todo.length ? `<div class="dm-grp">To do · ${todo.length}</div>` : ''}<div class="dm-grid">${cards(todo)}${addCard}</div>`;
    const doneHtml = fin.length ? `<div class="dm-grp">Done · ${fin.length}</div><div class="dm-grid compact">${cards(fin)}</div>` : '';
    grid.innerHTML = todoHtml + doneHtml;
    const ordered = dayViewFilter === 'done' ? fin : [...todo, ...fin];
    ordered.forEach((t, i)=>{ const el = grid.querySelector(`[data-dm-ic="${i}"]`); if(el) renderTaskIcon(el, t.name, t.icon); });
  }
  (function wireDayView(){
    const m = $('#dayView'); if(!m) return;
    document.addEventListener('click', (e)=>{ const b = e.target.closest && e.target.closest('[data-day-open]'); if(!b) return; e.preventDefault(); e.stopPropagation(); openDayView(b.dataset.dayOpen); }, true);
    document.addEventListener('dblclick', (e)=>{ const t = e.target.closest && e.target.closest('#calendarWrap .kanban-column .dtitles'); if(!t) return; const b = t.closest('.col-head').querySelector('[data-day-open]'); if(b) openDayView(b.dataset.dayOpen); });
    m.addEventListener('click', (e)=>{
      if(e.target === m){ closeDayView(); return; }
      const g = sel=> e.target.closest(sel); let b;
      if((b = g('[data-dm-tick]'))){ e.stopPropagation(); toggleDone(b.dataset.dmTick); return; }
      if((b = g('[data-dm-menu]'))){ e.stopPropagation(); dmOpenMenu(b); return; }
      if((b = g('[data-dm-f]'))){ dayViewFilter = b.dataset.dmF; renderDayView(true); return; }
      if(g('#dmClose')){ closeDayView(); return; }
      if(g('#dmPrev')){ dayViewStep(-1); return; }
      if(g('#dmNext')){ dayViewStep(1); return; }
      if(g('#dmAdd') || g('#dmAddCard')){ openCreateTaskModal(dayViewKey); return; }
      if(g('.prep-lab')) return;
      if((b = g('[data-dm-task]'))){ openTaskDetailModal(b.dataset.dmTask); return; }
    });
    m.addEventListener('keydown', (e)=>{ const c = e.target.closest && e.target.closest('[data-dm-task]'); if(c && e.target === c && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); openTaskDetailModal(c.dataset.dmTask); } });
    document.addEventListener('keydown', (e)=>{
      if(cwAway() || !dayViewKey || BODY.querySelector('.form-modal.open, .modal.open, #plMenu')) return;
      if(e.target.closest && e.target.closest('input, textarea, select')) return;
      if(e.key === 'Escape'){ e.preventDefault(); closeDayView(); }
      else if(e.key === 'ArrowLeft'){ dayViewStep(-1); } else if(e.key === 'ArrowRight'){ dayViewStep(1); }
    });
  })();
  function renderAll(){ const r = keepScroll(renderAllNow); if(dayViewKey) renderDayView(false); return r; }
  function renderAllNow(){
    if(syncMaintCheckTask()) persist();
    closeAllTaskMenus();
    renderManagerFields();
    try{ renderPrepPill(); }catch(e){ console.warn('Shed prep pill', e); }
    renderBacklog();
    renderRepeatTasks();
    renderFrequentTasks();
    renderBatches();
    renderActiveBatchCard();
    renderEvents();
    renderAuditPrep();
    if(viewMode==='month') renderMonth();
    else if(viewMode==='day') renderDay();
    else if(viewMode==='year') renderYear();
    else if(viewMode==='kanban') renderKanban();
    else renderList();
    if(viewMode !== 'kanban' || cwMQ('(max-width: 760px)').matches){ const fb = $('#kbFoldTop'); if(fb) fb.hidden = true; }
    renderHistory();
    updatePeriodLabel();
    syncViewButtons();
    initSortables();
    refreshAssigneeDatalist();
    if(dayModalOpenKey) renderDayModalTasks(dayModalOpenKey);
    if(overdueModalOpen) refreshOverdueList();
    updateOverdueBadge();
    updateReportsBadge();
    renderReportsView();
    animateViewChange();
    applyDropFx();
    applyTickFx();
    renderMlog();
    if(mlogHistId) renderMlogHistory();
  }

  // ==================== UNDO ====================
  // Undo (2026-10-26): a history of the last 30 changes, each undoable for 30 minutes — Ctrl/⌘+Z steps back one
  // at a time (deletes, moves, ticks…), the toast stays 15 s. Each undo reverts only its own change, so anything
  // synced in from another phone since stays.
  let undoState = null, undoTimer = null, undoStack = [];
  const UNDO_KEEP_MS = 30 * 60000, UNDO_MAX = 30, UNDO_TOAST_MS = 15000;
  function captureUndo(){ return cloneData({ tasks, batches, events, frequentTemplates, maintenance }); }
  function undoFresh(){ const now = Date.now(); undoStack = undoStack.filter(x=> now - x.at < UNDO_KEEP_MS); undoState = undoStack[undoStack.length - 1] || null; return undoState; }
  function hideUndoToast(){
    const el = $('#undoToast');
    if(el) el.classList.remove('show');
    clearTimeout(undoTimer);
  }
  function offerUndo(label, snap, opts){
    if(!snap) return;
    undoStack.push({ label, snap, after: captureUndo(), at: Date.now() });
    if(undoStack.length > UNDO_MAX) undoStack.shift();
    undoFresh();
    if(opts && opts.quiet) return;   // ticks: no toast, but Ctrl+Z still brings them back
    let el = $('#undoToast');
    if(!el){
      el = document.createElement('div');
      el.id = 'undoToast';
      el.className = 'undo-toast';
      el.innerHTML = '<span class="undo-msg"></span><span class="undo-key" title="Keyboard: Ctrl+Z (⌘Z on a Mac)">Ctrl+Z</span><button type="button">Undo</button>';
      BODY.appendChild(el);
      el.querySelector('button').addEventListener('click', performUndo);
    }
    el.querySelector('.undo-msg').textContent = label;
    el.classList.add('show');
    clearTimeout(undoTimer);
    undoTimer = setTimeout(()=>{ el.classList.remove('show'); }, UNDO_TOAST_MS);
  }
  function performUndo(){
    if(!undoFresh()){ showToast('Nothing to undo.'); return; }
    const top = undoStack.pop(), s = top.snap, label = top.label, after = top.after;
    undoFresh();
    hideUndoToast();
    // Undo only this action's changes: anything synced in from another phone since stays.
    const current = { tasks, batches, events, frequentTemplates, maintenance };
    const back = (field, keyFn)=> after ? mergeCollection(after[field] || [], s[field] || [], cloneData(current[field] || []), keyFn) : s[field];
    const byId = x=> x.id;
    tasks = back('tasks', byId); batches = back('batches', b=> b.number); events = back('events', byId); frequentTemplates = back('frequentTemplates', byId);
    if(Array.isArray(s.maintenance)) maintenance = back('maintenance', byId);
    // Deleting a linked task cleared its report's link — put it back.
    let relinked = false;
    tasks.forEach(t=>{
      if(!t.linkedReportId) return;
      const r = reports.find(x=> x.id === t.linkedReportId);
      if(r && !r.linkedTaskId){
        r.linkedTaskId = t.id;
        if(r.status === 'Open') r.status = t.status === 'done' ? 'Resolved' : 'In Progress';
        r.updatedAt = new Date().toISOString(); relinked = true;
      }
    });
    if(relinked) scheduleReportsPush();
    addHistory('Undone', label);
    persist(); renderAll();
    showToast(`Undone: ${label}${undoState ? ' · Ctrl+Z again for "' + undoState.label + '"' : ''}`);
  }

  // ==================== AUDIT PREP ====================
  function activeAuditPrepEvents(){
    const todayKey = dateKey(new Date());
    return events
      .filter(e=> todayKey >= addDaysStr(e.date, -7) && todayKey <= e.date)
      .sort((a,b)=> a.date.localeCompare(b.date));
  }
  function buildAuditPrepPanel(ev, compact){
    const todayKey = dateKey(new Date());
    const cs = addDaysStr(ev.date, -7);
    const daysLeft = Math.round((toDateObj(ev.date) - toDateObj(todayKey)) / 86400000);

    const panel = document.createElement('div');
    panel.className = 'audit-prep';
    const head = document.createElement('div');
    head.className = 'audit-prep-head';
    const evDate = toDateObj(ev.date);
    const tile = document.createElement('div');
    tile.className = 'audit-date-tile';
    tile.innerHTML = `<span class="adt-mon">${escapeHtml(evDate.toLocaleDateString(undefined, { month:'short' }))}</span><span class="adt-day">${evDate.getDate()}</span>`;
    const headText = document.createElement('div');
    headText.className = 'audit-prep-headtext';
    const titleRow = document.createElement('div');
    titleRow.className = 'audit-prep-titlerow';
    const title = document.createElement('div');
    title.className = 'audit-prep-title';
    title.textContent = ev.name;
    const badge = document.createElement('span');
    badge.className = 'audit-prep-days';
    badge.textContent = daysLeft <= 0 ? 'Today' : daysLeft === 1 ? 'Tomorrow' : `in ${daysLeft} days`;
    titleRow.append(title, badge);
    const sub = document.createElement('div');
    sub.className = 'audit-prep-sub';
    sub.textContent = (ev.batchNumber ? `Batch #${ev.batchNumber} · ` : '') + `prep week from ${formatShort(cs)}`;
    headText.append(titleRow, sub);
    head.append(tile, headText);
    panel.appendChild(head);
    // Countdown only — the prep-week task list was removed to keep it calm
    return panel;
  }
  function renderAuditPrep(){
    const box = $('#auditPrepSidebar');
    if(!box) return;
    box.innerHTML = '';
    activeAuditPrepEvents().forEach(ev=> box.appendChild(buildAuditPrepPanel(ev, false)));
  }

  // ==================== SEARCH ====================
  function openSearch(){
    closeOverlays();
    $('#searchInput').value = '';
    renderSearchResults();
    openDrawer('#searchModal');
    setTimeout(()=> $('#searchInput').focus(), 120);
  }
  function highlightInto(el, text, q){
    text = String(text == null ? '' : text);
    el.textContent = '';
    if(!q){ el.textContent = text; return; }
    const lower = text.toLowerCase();
    let i = 0;
    while(true){
      const j = lower.indexOf(q, i);
      if(j < 0){ el.appendChild(document.createTextNode(text.slice(i))); break; }
      if(j > i) el.appendChild(document.createTextNode(text.slice(i, j)));
      const m = document.createElement('mark');
      m.textContent = text.slice(j, j + q.length);
      el.appendChild(m);
      i = j + q.length;
    }
  }
  function buildSearchResult(icon, title, sub, q, onClick){
    const el = document.createElement(onClick ? 'button' : 'div');
    el.className = 'search-result';
    if(onClick){ el.type = 'button'; el.addEventListener('click', onClick); }
    else el.style.cursor = 'default';
    const ic = document.createElement('span'); ic.className = 'sr-icon'; renderIconInto(ic, icon);
    const body = document.createElement('span'); body.className = 'sr-body';
    const t = document.createElement('span'); t.className = 'sr-title'; highlightInto(t, title, q);
    const s2 = document.createElement('span'); s2.className = 'sr-sub'; highlightInto(s2, sub, q);
    body.append(t, s2);
    el.append(ic, body);
    return el;
  }
  function jumpToDate(key){
    if(mlogIsOpen()) closeMlog();
    closeOverlays();
    currentDate = toDateObj(key);
    if(viewMode==='list' || viewMode==='year'){
      viewMode = cwVW() < 760 ? 'day' : (settings.calendarDensity==='day' ? 'day' : 'month');
    }
    syncViewButtons(); renderAll();
  }
  function renderSearchResults(){
    const box = $('#searchResults');
    box.innerHTML = '';
    const q = ($('#searchInput').value || '').trim().toLowerCase();
    if(q.length < 2){
      box.innerHTML = '<div class="empty-note">Type at least 2 characters. Searches tasks, notes, assignees, reports, sheds, audits, batches and history.</div>';
      return;
    }
    const has = v => String(v == null ? '' : v).toLowerCase().includes(q);
    const todayKey = dateKey(new Date());
    let total = 0;
    function group(label, items, limit, build){
      if(!items.length) return;
      total += items.length;
      const h = document.createElement('div');
      h.className = 'search-group-title';
      h.textContent = `${label} (${items.length})`;
      box.appendChild(h);
      items.slice(0, limit).forEach(x=> box.appendChild(build(x)));
      if(items.length > limit){
        const m = document.createElement('div');
        m.className = 'empty-note';
        m.textContent = `+ ${items.length - limit} more — type more to narrow it down`;
        box.appendChild(m);
      }
    }
    const taskHits = tasks.filter(t=> has(t.name) || has(t.notes) || (t.assignees||[]).some(has))
      .sort((a,b)=>{
        const ad = a.status==='done' ? 1 : 0, bd = b.status==='done' ? 1 : 0;
        if(ad !== bd) return ad - bd;
        return (a.date || '9999-99-99').localeCompare(b.date || '9999-99-99');
      });
    group('Tasks', taskHits, 25, t=>{
      const parts = [t.date ? formatFull(t.date) : 'Backlog', t.status==='done' ? 'Done' : (t.date && t.date < todayKey ? 'Overdue' : 'Open')];
      if((t.assignees||[]).length) parts.push(t.assignees.join(', '));
      if(t.notes && has(t.notes)) parts.push(t.notes.replace(/\s+/g, ' '));
      const res = buildSearchResult(t.icon, t.name, parts.join(' · '), q, ()=>{ closeOverlays(); openTaskDetailModal(t.id); });
      renderTaskIcon(res.querySelector('.sr-icon'), t.name, t.icon);
      return res;
    });
    const arcHits = archivedTasks.filter(t=> has(t.name) || has(t.notes) || (t.assignees||[]).some(has)).sort((a,b)=> (b.date || '').localeCompare(a.date || ''));
    group('Archived tasks', arcHits, 15, t=>{
      const parts = [t.date ? formatFull(t.date) : '', 'Done', `Batch #${t._archived} archive`];
      if((t.assignees||[]).length) parts.push(t.assignees.join(', '));
      const res = buildSearchResult(t.icon, t.name, parts.filter(Boolean).join(' · '), q, ()=>{ closeOverlays(); openBatchInfo(t._archived, true); });
      renderTaskIcon(res.querySelector('.sr-icon'), t.name, t.icon);
      return res;
    });
    const repHits = reports.filter(r=> [r.code, r.shed, r.location, r.problemType, r.notes, r.createdBy, r.managerNotes, r.resolutionNotes].some(has))
      .sort((a,b)=> (b.createdAt || '').localeCompare(a.createdAt || ''));
    group('Reports', repHits, 15, r=> buildSearchResult('🚩', rpTypeName(r),
      `${r.status || 'Open'} · ${reportPlace(r)}${r.notes ? ' · ' + r.notes.replace(/\s+/g,' ') : ''}`, q,
      ()=>{ closeOverlays(); openReportsDrawer(); openReportDetailModal(r.id); }));
    const evHits = events.filter(e=> has(e.name) || has(e.batchNumber)).sort((a,b)=> a.date.localeCompare(b.date));
    group('Events / Audits', evHits, 10, e=> buildSearchResult('📝', e.name,
      `${formatFull(e.date)}${e.batchNumber ? ' · Batch #' + e.batchNumber : ''}`, q, ()=> jumpToDate(e.date)));
    const bHits = batches.filter(b=> has(b.number)).sort((a,b)=> a.start.localeCompare(b.start));
    group('Batches', bHits, 10, b=> buildSearchResult('🐣', `Batch #${b.number}`,
      `${formatFull(b.start)} – ${formatFull(b.end)}${(b.sheds||[]).length ? ' · ' + b.sheds.length + ' shed(s)' : ''}`, q, ()=> jumpToDate(b.start)));
    const hHits = history.filter(h=> has(h.action) || has(h.detail));
    group('History', hHits, 10, h=> buildSearchResult('🕓', h.action,
      `${h.detail} · ${new Date(h.ts).toLocaleDateString(undefined,{month:'short', day:'numeric'})}`, q, null));
    if(!total){
      const n = document.createElement('div');
      n.className = 'empty-note';
      n.textContent = `No matches for "${q}".`;
      box.appendChild(n);
    }
  }

  // ==================== DAILY RESTORE POINTS ====================
  // Stored in a separate "<farm>-snapshots" file through the same Worker, so no
  // Worker change is needed. One "daily" point per day (the first synced state
  // of that day) plus the latest "before-restore" point; 7-day retention.
  const SNAPSHOT_KEEP_DAYS = 7;
  let snapshotInFlight = false;
  // One small file per restore point, so none ever reaches the sync server's ~1 MB limit
  // (all of them in one file did, and then every backup silently failed):
  //   <farm>-snap-d0 … d6  daily point for that weekday (overwritten a week later = 7-day retention)
  //   <farm>-snap-before   the latest "before restore" point
  function snapSlotName(slot){ return ghFarmName + '-snap-' + slot; }
  function snapSlotUrl(slot){ return FarmSync.url(snapSlotName(slot)); }
  const SNAP_SLOTS = ['d0','d1','d2','d3','d4','d5','d6','before'];
  function snapSlotFor(entry){ return entry.kind === 'before-restore' ? 'before' : 'd' + toDateObj(entry.date).getDay(); }
  async function fetchSnapSlot(slot){
    const res = await fetch(snapSlotUrl(slot), { cache:'no-store' });
    if(res.status === 404) return { list:[], sha:null };
    if(!res.ok) throw new Error('Snapshot GET ' + res.status);
    const r = await res.json();
    if(!r || r.notFound) return { list:[], sha:null };
    const d = r.data || {};
    return { list: Array.isArray(d.snapshots) ? d.snapshots : [], sha: r.sha };
  }
  async function fetchSnapshotsFile(){
    const got = await Promise.all(SNAP_SLOTS.map(sl=> fetchSnapSlot(sl).catch(()=> null)));
    if(got.every(g=> g === null)) throw new Error('Snapshots unavailable');
    return { list: got.filter(Boolean).flatMap(g=> g.list), sha:null };
  }
  function pruneSnapshots(list){
    const cutoff = addDaysStr(dateKey(new Date()), -SNAPSHOT_KEEP_DAYS);
    const kept = list.filter(s=> s && s.date && s.date >= cutoff && s.data);
    const pre = kept.filter(s=> s.kind==='before-restore').sort((a,b)=> (b.takenAt||0) - (a.takenAt||0)).slice(0,1);
    const seenDaily = new Set();
    const daily = kept.filter(s=> s.kind!=='before-restore')
      .sort((a,b)=> (a.takenAt||0) - (b.takenAt||0))
      .filter(s=>{ if(seenDaily.has(s.date)) return false; seenDaily.add(s.date); return true; });
    return daily.concat(pre).sort((a,b)=> (b.takenAt||0) - (a.takenAt||0));
  }
  function snapshotPayload(d){
    const c = cloneData(d) || {};
    return { tasks: c.tasks || [], batches: c.batches || [], events: c.events || [], frequentTemplates: c.frequentTemplates || [], maintenance: c.maintenance || [], shedPrep: c.shedPrep || [] };
  }
  async function saveSnapshotEntry(entry, onlyIfMissingDaily, retry){
    retry = retry || 0;
    const slot = snapSlotFor(entry);
    const { list, sha } = await fetchSnapSlot(slot);
    if(onlyIfMissingDaily && list.some(s=> s && s.kind==='daily' && s.date===entry.date)) return 'exists';
    const res = await fetch(snapSlotUrl(slot), {
      method:'PUT',
      headers:{ 'Content-Type':'application/json' },
      body: JSON.stringify({ sha, data: { snapshots: [entry] } })
    });
    if((res.status === 409 || res.status === 422) && retry < 3){
      await new Promise(r=> setTimeout(r, 500 * (retry + 1)));
      return saveSnapshotEntry(entry, onlyIfMissingDaily, retry + 1);
    }
    if(!res.ok) throw new Error('Snapshots PUT ' + res.status);
    return 'saved';
  }
  // ==================== BATCH ARCHIVE ====================
  // A few days after a batch ends, its completed tasks move out of the main farm file into
  // "<farm>-archive-<batch>" (split into parts if ever large), so the farm file stays well under
  // the sync server's ~1 MB limit. Multi-age farms: anything dated on/after the start of a batch
  // that is still running stays in the farm file until that batch ends too. Open tasks never move.
  // Archived tasks stay visible (read-only): Search, the Routine Tracker and the batch window.
  const ARCHIVE_GRACE_DAYS = 3, ARCHIVE_PART_BYTES = 800000;
  let archivedTasks = [], archiveLoadedKey = '', archiveRunning = false;
  function archiveName(no, part){ return ghFarmName + '-archive-' + String(no).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') + (part ? '-p' + part : ''); }
  function archiveUrl(no, part){ return FarmSync.url(archiveName(no, part)); }
  async function fetchArchivePart(no, part){
    const res = await fetch(archiveUrl(no, part), { cache:'no-store' });
    if(res.status === 404) return { tasks:[], sha:null };
    if(!res.ok) throw new Error('Archive GET ' + res.status);
    const r = await res.json();
    if(!r || r.notFound) return { tasks:[], sha:null };
    return { tasks: Array.isArray(r.data && r.data.tasks) ? r.data.tasks : [], sha: r.sha };
  }
  function archiveParts(b){ return Math.max(1, Number(b && b.archived && b.archived.parts) || 1); }
  async function fetchArchive(b){
    const parts = await Promise.all([...Array(archiveParts(b)).keys()].map(i=> fetchArchivePart(b.number, i)));
    return parts.flatMap(p=> p.tasks);
  }
  async function loadArchives(){
    if(!ghPath) return;
    const list = batches.filter(b=> b.archived && b.archived.count);
    const key = list.map(b=> b.number + ':' + b.archived.at).join(',');
    if(key === archiveLoadedKey) return;
    const got = await Promise.all(list.map(b=> fetchArchive(b).then(ts=> ts.map(t=> Object.assign({}, t, { _archived: b.number }))).catch(()=> [])));
    archivedTasks = got.flat(); archiveLoadedKey = key;
    if(mlogIsOpen()) renderMlog();
  }
  async function writeArchive(b, all){
    const chunks = [[]]; let size = 0;
    all.forEach(t=>{ const n = JSON.stringify(t).length + 1; if(size + n > ARCHIVE_PART_BYTES && chunks[chunks.length-1].length){ chunks.push([]); size = 0; } chunks[chunks.length-1].push(t); size += n; });
    for(let i = 0; i < chunks.length; i++){
      const cur = await fetchArchivePart(b.number, i);
      const res = await fetch(archiveUrl(b.number, i), { method:'PUT', headers:{ 'Content-Type':'application/json' },
        body: JSON.stringify({ sha: cur.sha, data: { batch: b.number, farm: ghFarmName, part: i, parts: chunks.length, updatedAt: new Date().toISOString(), tasks: chunks[i] } }) });
      if(!res.ok) throw new Error('Archive PUT ' + res.status);
    }
    return chunks.length;
  }
  async function runArchive(){
    if(!ghPath || archiveRunning || !navigator.onLine || pushPending || pushInFlight) return;
    const graceEnd = addDaysStr(dateKey(new Date()), -ARCHIVE_GRACE_DAYS);
    const ended = batches.filter(b=> b.end && b.end < graceEnd && !b.archived).sort((a,b)=> a.end.localeCompare(b.end));
    if(!ended.length) return;
    archiveRunning = true;
    let changed = false;
    try{
      for(const b of ended){
        const running = batches.filter(x=> x.start && x.end && x.end >= graceEnd).map(x=> x.start).sort();
        const cutoff = running.length ? running[0] : '9999-12-31';
        const move = tasks.filter(t=> t.status === 'done' && t.date && t.date <= b.end && t.date < cutoff);
        let parts = 1;
        if(move.length){
          const cur = await fetchArchive(b);
          const ids = new Set(cur.map(t=> t.id));
          parts = await writeArchive(b, cur.concat(move.filter(t=> !ids.has(t.id)).map(t=> cloneData(t))));
          const gone = new Set(move.map(t=> t.id));
          tasks = tasks.filter(t=> !gone.has(t.id));
          // A report whose done task went to the archive stays Resolved (it isn't "task deleted").
          let rpChanged = false;
          reports.forEach(r=>{
            if(!r.linkedTaskId || !gone.has(r.linkedTaskId)) return;
            r.archivedTaskId = r.linkedTaskId; r.linkedTaskId = null; r.autoResolved = false;
            if(r.status !== 'Resolved'){ r.status = 'Resolved'; r.resolvedAt = r.resolvedAt || new Date().toISOString(); }
            r.updatedAt = new Date().toISOString(); rpChanged = true;
          });
          if(rpChanged) scheduleReportsPush();
        }
        b.archived = { at: Date.now(), count: move.length, parts };
        addHistory('Batch archived', `Batch #${b.number}: ${move.length} completed task${move.length === 1 ? '' : 's'} moved to its archive${cutoff !== '9999-12-31' ? ` (tasks from ${formatShort(cutoff)} on stay — a batch is still running)` : ''}`);
        changed = true;
      }
    }catch(e){ console.warn('Archive skipped — will try again next sync', e); }
    finally{
      archiveRunning = false;
      if(changed){ persist(); renderAll(); loadArchives(); }
    }
  }

  async function maybeTakeDailySnapshot(){
    if(!ghPath || snapshotInFlight || !lastSyncedSnapshot) return;
    const today = dateKey(new Date());
    const key = 'cw-daily-snapshot-' + ghPath;
    try{ if(CWStore.getItem(key) === today) return; }catch(e){}
    snapshotInFlight = true;
    try{
      await saveSnapshotEntry({ id: uid(), kind:'daily', date: today, takenAt: Date.now(), data: snapshotPayload(lastSyncedSnapshot) }, true);
      try{ CWStore.setItem(key, today); }catch(e){}
    }catch(e){ console.warn('Daily restore point skipped', e); }
    finally{ snapshotInFlight = false; }
  }

  let restoreSnapshots = [];
  let restoreSelectedId = null;
  function resetRestoreBtn(){
    const btn = $('#confirmRestoreBtn');
    btn.dataset.pending = '';
    btn.classList.remove('confirm');
    clearTimeout(btn._t);
    btn.disabled = !restoreSelectedId;
    btn.textContent = restoreSelectedId ? 'Restore this version' : 'Choose a restore point';
  }
  async function openRestoreModal(){
    if(!ghPath){ showToast('Connect your farm in Settings first.', true); return; }
    closeOverlays();
    const today = dateKey(new Date());
    const inp = $('#restoreDateInput');
    inp.min = addDaysStr(today, -SNAPSHOT_KEEP_DAYS);
    inp.max = today;
    inp.value = '';
    restoreSelectedId = null;
    restoreSnapshots = [];
    resetRestoreBtn();
    $('#restoreList').innerHTML = '';
    $('#restoreStatus').textContent = 'Loading restore points…';
    openDrawer('#restoreModal');
    try{
      const { list } = await fetchSnapshotsFile();
      restoreSnapshots = pruneSnapshots(list);
    }catch(e){
      $('#restoreStatus').textContent = 'Could not load restore points — check your connection.';
      return;
    }
    renderRestoreList();
  }
  function restoreEntryTitle(s){
    if(s.kind === 'before-restore') return `Before last restore — ${fmtDateTime12(new Date(s.takenAt), {weekday:'short', month:'short', day:'numeric'})}`;
    return `${formatFullWithWeekday(s.date)} — start of day`;
  }
  function renderRestoreList(){
    const date = $('#restoreDateInput').value;
    const listEl = $('#restoreList');
    const status = $('#restoreStatus');
    listEl.innerHTML = '';
    if(!restoreSnapshots.length){
      status.textContent = 'No restore points yet. The first one is saved automatically today — you will be able to restore from tomorrow onwards.';
      status.classList.remove('has-matches');
      return;
    }
    const shown = date ? restoreSnapshots.filter(s=> s.date === date) : restoreSnapshots;
    if(date && !shown.length){
      const avail = [...new Set(restoreSnapshots.map(s=> s.date))].sort().map(d=> formatShort(d)).join(', ');
      status.textContent = `No restore point for ${formatFull(date)}. Available: ${avail}.`;
      status.classList.remove('has-matches');
    } else {
      status.textContent = date ? `${shown.length} restore point(s) for ${formatFull(date)}.` : `${shown.length} restore point(s) in the last 7 days — pick a date to filter, then choose one.`;
      status.classList.add('has-matches');
    }
    if(restoreSelectedId && !shown.some(s=> s.id === restoreSelectedId)){ restoreSelectedId = null; resetRestoreBtn(); }
    shown.forEach(s=>{
      const d = s.data || {};
      const sub = `${(d.tasks||[]).length} tasks · ${(d.batches||[]).length} batches · ${(d.events||[]).length} events · saved ${fmt12(new Date(s.takenAt))}`;
      const el = buildSearchResult(s.kind==='before-restore' ? '↩️' : '📅', restoreEntryTitle(s), sub, '', ()=>{
        restoreSelectedId = s.id;
        listEl.querySelectorAll('.search-result').forEach(x=> x.classList.remove('active'));
        el.classList.add('active');
        resetRestoreBtn();
      });
      if(s.id === restoreSelectedId) el.classList.add('active');
      listEl.appendChild(el);
    });
  }
  async function performRestore(entry){
    const btn = $('#confirmRestoreBtn');
    btn.disabled = true;
    btn.textContent = 'Restoring…';
    const undoSnap = captureUndo();
    try{
      await saveSnapshotEntry({ id: uid(), kind:'before-restore', date: dateKey(new Date()), takenAt: Date.now(), data: snapshotPayload(snapshotLocal()) }, false);
    }catch(e){ console.warn('Could not save the before-restore point', e); }
    const d = cloneData(entry.data) || {};
    tasks = d.tasks || [];
    batches = d.batches || [];
    events = d.events || [];
    frequentTemplates = d.frequentTemplates || [];
    if(Array.isArray(d.maintenance)) maintenance = d.maintenance;
    if(Array.isArray(d.shedPrep)) shedPrep = d.shedPrep;
    migrateTaskOrder();
    const label = entry.kind === 'before-restore' ? 'the copy saved before the last restore' : `${formatFull(entry.date)} (start of day)`;
    addHistory('Restored', `Data restored to ${label}`);
    closeOverlays();
    persist(); renderAll();
    reconcileReportTaskLinks();
    offerUndo(`Restored to ${label}`, undoSnap);
  }

  let editingAssignees = [];
  let detailTaskId = null;
  function openTaskDetailModal(id){
    const t = tasks.find(x=>x.id===id);
    if(!t) return;
    detailTaskId = id;
    renderDetailSubs(t);
    renderTaskIcon($('#detailIcon'), t.name, t.icon);
    $('#detailName').textContent = t.name;
    const pill = $('#detailStatusPill');
    pill.textContent = t.status==='done' ? 'Done' : 'Open';
    pill.className = 'status-pill-lg ' + (t.status==='done' ? 'done' : 'open');
    { const db = doneByText(t, false); $('#detailDoneByRow').style.display = db ? 'flex' : 'none'; $('#detailDoneBy').textContent = db ? '✓ ' + db : ''; }
    $('#detailDate').textContent = t.date ? toDateObj(t.date).toLocaleDateString(undefined,{weekday:'long', month:'long', day:'numeric', year:'numeric'}) : 'Backlog (unscheduled)';
    const activeBatch = taskBatch(t);
    const batchEl = $('#detailBatch');
    if(activeBatch){ batchEl.innerHTML = `<span class="batch-chip" style="background:${colorForBatchNumber(activeBatch.number)}">#${escapeHtml(activeBatch.number)} · Day ${batchAgeOn(activeBatch, t.date)}</span>`; batchEl.style.color = ''; }
    else { batchEl.innerHTML = ''; batchEl.textContent = 'Not linked to a batch'; batchEl.style.color = 'var(--muted)'; }
    const assigneeRow = $('#detailAssigneeRow');
    const assigneeList = $('#detailAssigneeList');
    if(t.assignees && t.assignees.length){
      assigneeRow.style.display = 'flex';
      assigneeList.innerHTML = '';
      t.assignees.forEach(name=>{
        const item = document.createElement('div');
        item.className = 'assignee-item';
        item.innerHTML = `<span class="dvalue"></span><span class="task-avatar" style="background:${colorForAssignee(name)}">${escapeHtml(initialsForAssignee(name))}</span>`;
        item.querySelector('.dvalue').textContent = name;
        assigneeList.appendChild(item);
      });
    } else { assigneeRow.style.display = 'none'; }
    const notesRow = $('#detailNotesRow');
    { const nt = t.notes && t.prepNote ? t.notes + '\n📝 ' + t.prepNote : (t.notes || t.prepNote || '');   // a shed prep job's note rides along (2026-10-25)
      if(nt){ notesRow.style.display = 'flex'; $('#detailNotes').textContent = nt; } else { notesRow.style.display = 'none'; } }
    const reportRow = $('#detailReportRow');
    if(t.linkedReportId){
      const r = reports.find(x => x.id === t.linkedReportId);
      if(r){
        reportRow.style.display = 'flex';
        $('#detailReportCode').textContent = rpLabel(r);
      } else {
        reportRow.style.display = 'none';
      }
    } else {
      reportRow.style.display = 'none';
    }
    const seriesNote = $('#detailSeriesNote');
    if(t.seriesId){
      const siblings = tasks.filter(x=>x.seriesId===t.seriesId);
      const lastDate = siblings.reduce((max,x)=> (x.date && x.date>max) ? x.date : max, t.date||'');
      seriesNote.style.display = 'flex';
      seriesNote.textContent = `🔁 Part of a repeating series — through ${formatFull(lastDate)}`;
    } else { seriesNote.style.display = 'none'; }
    $('#detailDoneBtn').innerHTML = t.status==='done' ? UNDO_ICON_SVG+' Reopen' : CHECK_ICON_SVG+' Mark Done';
    $('#detailDoneBtn').hidden = !!(t.subs || []).length;   // steps tick the task (2026-10-28): no Mark Done of its own
    // look C (2026-10-25): colour bar by state, the day under the name, status / who / batch as chips
    { const today = dateKey(new Date()), st = t.status==='done' ? 'done' : (t.date && t.date < today ? 'late' : 'open');
      const m = $('#taskDetailModal'); m.classList.remove('st-open','st-late','st-done'); m.classList.add('st-' + st);
      const rel = !t.date ? '' : t.date === today ? 'Today · ' : t.date === addDaysStr(today, 1) ? 'Tomorrow · ' : t.date === addDaysStr(today, -1) ? 'Yesterday · ' : '';
      $('#detailWhen').textContent = t.date ? rel + toDateObj(t.date).toLocaleDateString(undefined,{weekday:'long', day:'numeric', month:'long'}) : 'Backlog — no day yet';
      const db = doneByText(t, false);
      $('#detailChips').innerHTML = [
        `<span class="dchip st">${st==='done' ? '✓ Done' : st==='late' ? 'Overdue' : 'Open'}</span>`,
        db ? `<span class="dchip by">✓ ${escapeHtml(db)}</span>` : '',
        t.priority==='high' && st!=='done' ? '<span class="dchip hi">🔥 High</span>' : '',
        ...(t.assignees||[]).map(n=> `<span class="dchip who"><span class="task-avatar" style="background:${colorForAssignee(n)}">${escapeHtml(initialsForAssignee(n))}</span>${escapeHtml(n)}</span>`),
        activeBatch ? `<span class="dchip"><span class="batch-chip" style="background:${colorForBatchNumber(activeBatch.number)}">#${escapeHtml(activeBatch.number)}</span>Day ${escapeHtml(String(batchAgeOn(activeBatch, t.date)))}</span>` : '<span class="dchip">No batch</span>',
        t.prep ? prepLabelHtml(t) : '',
        t.seriesId ? '<span class="dchip">🔁 Repeats</span>' : ''
      ].join(''); }
    openDrawer('#taskDetailModal');
  }
  let taskModalMode = 'edit';
  function renderDetailSubs(t){
    const box = $('#detailSubs'); if(!box) return;
    const p = subProgress(t);
    box.hidden = false;
    box.innerHTML = `<div class="ds-head"><span class="dlabel">Steps</span>${p.total ? `<span class="ds-n">${p.done} of ${p.total} done</span>` : ''}</div>
      ${p.total ? `<div class="tsubs-pb ds-pb"><i style="width:${Math.round(p.done / p.total * 100)}%"></i></div>` : ''}
      <div class="ds-list">${subsShown(t.subs).map((x, i, a)=> `${x.sec && x.sec !== (a[i - 1] || {}).sec ? `<div class="tsubs-h">${escapeHtml(x.sec)}</div>` : ''}<div class="ds-row${x.done ? ' done' : ''}"><span class="tsub-n">${i + 1}</span><span class="ds-t"><span class="tsub-nm">${escapeHtml(x.t)}</span>${x.done && x.doneBy ? `<small>${escapeHtml(x.doneBy)}${x.doneAt ? ' · ' + escapeHtml(fmt12(new Date(x.doneAt))) : ''}</small>` : ''}</span><button type="button" class="tsub-cb" data-sub-tick="${escapeHtmlAttr(t.id + '|' + x.id)}" aria-pressed="${!!x.done}" aria-label="${escapeHtmlAttr((x.done ? 'Untick ' : 'Tick ') + x.t)}">${x.done ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>' : ''}</button><button type="button" class="ds-x" data-sub-del="${escapeHtmlAttr(t.id + '|' + x.id)}" title="Remove this step" aria-label="Remove ${escapeHtmlAttr(x.t)}">✕</button></div>`).join('')}
        <div class="ds-add"><span aria-hidden="true">＋</span><input type="text" id="detailSubInput" data-sub-add="${escapeHtmlAttr(t.id)}" maxlength="80" placeholder="Add a step" autocomplete="off"></div></div>
      ${p.total ? '<p class="ds-hint">Ticking the last step ticks the task. Unticking a step re-opens it.</p>' : ''}`;
  }
  function openEditTaskModal(id){
    const t = tasks.find(x=>x.id===id);
    if(!t) return;
    taskModalMode = 'edit';
    editingTaskId = id;
    $('#editTaskModalTitle').textContent = 'Edit task';
    $('#saveEditTaskBtn').textContent = 'Save changes';
    $('#editTaskNameInput').value = t.name;
    updateCharCount($('#editTaskNameInput'), $('#editTaskNameCharCount'));
    editingAssignees = (t.assignees || []).slice();
    $('#editTaskAssigneeInput').value = '';
    renderAssigneeChips('#editTaskAssigneeChips', editingAssignees);
    $('#editTaskDateInput').value = t.date || '';
    $('#editTaskRepeatSelect').value = 'none';
    $('#editTaskUntilRow').style.display = 'none';
    repStart = 'date'; repEnd = 'date'; $('#repAgeInput').value = '21';
    const base = t.date || dateKey(new Date());
    $('#editTaskUntilInput').value = addDaysStr(base, 56);
    repRefresh();
    $('#editTaskNotesInput').value = t.notes || '';
    editingSubs = (t.subs || []).map(x=> ({ ...x })); renderSubEditor(); $('#editTaskSubInput').value = '';
    $('#editTaskPriorityInput').checked = t.priority === 'high';
    $('#editTaskMaintInput').checked = t.cat === 'maintenance' || !!t.linkedReportId;
    const seriesRow = $('#editTaskSeriesRow');
    if(t.seriesId){ seriesRow.style.display = 'block'; $('#editTaskApplySeriesInput').checked = false; }
    else { seriesRow.style.display = 'none'; }
    refreshAssigneeDatalist();
    $('#editTaskCreateOnlyRow').style.display = 'none';
    openDrawer('#editTaskModal');
  }
  function openCreateTaskModal(prefillDate){
    taskModalMode = 'create';
    editingTaskId = null;
    $('#editTaskModalTitle').textContent = 'New task';
    $('#saveEditTaskBtn').textContent = 'Add task';
    $('#editTaskNameInput').value = '';
    updateCharCount($('#editTaskNameInput'), $('#editTaskNameCharCount'));
    editingAssignees = [];
    $('#editTaskAssigneeInput').value = '';
    renderAssigneeChips('#editTaskAssigneeChips', editingAssignees);
    $('#editTaskDateInput').value = prefillDate || '';
    $('#editTaskRepeatSelect').value = 'none';
    $('#editTaskUntilRow').style.display = 'none';
    repStart = 'date'; repEnd = 'date'; $('#repAgeInput').value = '21';
    const base = prefillDate || dateKey(new Date());
    $('#editTaskUntilInput').value = addDaysStr(base, 56);
    repRefresh();
    $('#editTaskNotesInput').value = '';
    editingSubs = []; renderSubEditor(); $('#editTaskSubInput').value = '';
    $('#editTaskPriorityInput').checked = false;
    $('#editTaskMaintInput').checked = false;
    $('#editTaskSeriesRow').style.display = 'none';
    $('#editTaskCreateOnlyRow').style.display = 'block';
    $('#editTaskFrequentBox').checked = false;
    refreshAssigneeDatalist();
    openDrawer('#editTaskModal');
    setTimeout(()=> $('#editTaskNameInput').focus(), 200);
  }
  function openDayModal(key){
    dayModalOpenKey = key;
    deleteAllPending = false;
    renderDayModalTasks(key);
    $('#dayModal').classList.add('open');
    $('#scrim').classList.add('show');
  }
  function renderDayModalTasks(key){
    $('#dayModalTitle').textContent = toDateObj(key).toLocaleDateString(undefined,{day:'numeric', month:'long', year:'numeric', weekday:'long'});
    const wxBox = $('#dayModalWeather');
    wxBox.innerHTML = '';
    const wxm = buildWxCard(key, 'wide');
    if(wxm){ wxm.classList.add('wx-card-modal'); wxBox.appendChild(wxm); }
    else { const setup = buildWxSetupChip('modal'); if(setup) wxBox.appendChild(setup); }
    const inlineWrap = $('#dayModalInlineAddWrap');
    inlineWrap.innerHTML = '';
    inlineWrap.appendChild(buildInlineAddRow('daymodal-'+key, key));
    const list = $('#dayModalTaskList');
    list.dataset.date = key;
    list.innerHTML = '';
    const dayTasks = tasks.filter(t=>t.date===key).sort(taskSortCompare);
    if(dayTasks.length===0) list.innerHTML = '<div class="empty-note">Nothing scheduled yet — add one above or drag a task here.</div>';
    else dayTasks.forEach(t=> list.appendChild(buildTaskCard(t)));
    const backlogBox = $('#dayModalBacklogList');
    backlogBox.innerHTML = '';
    const open = tasks.filter(t=>t.date===null).sort(taskSortCompare);
    if(open.length===0){ backlogBox.innerHTML = '<div class="empty-note">Backlog is empty.</div>'; }
    else{
      open.forEach(t=>{
        const card = buildTaskCard(t, null, {disableTapExpand: true});
        card.title = 'Tap to add to this day, or drag';
        card.addEventListener('click', (e)=>{
          if(e.target.closest('.task-complete-btn')) return;
          moveTask(t.id, key);
        });
        backlogBox.appendChild(card);
      });
    }
    initSortables();
  }

  function taskIdFromEl(el){
    const card = el.closest('.task-card');
    if(card && card.dataset.id) return card.dataset.id;
    const kcard = el.closest('.kcard');
    if(kcard && kcard.dataset.id) return kcard.dataset.id;
    const popup = el.closest('.task-menu-popup');
    return popup ? popup.dataset.taskId : null;
  }

  // ---------- Copy task / Copy day ----------
  let copySourceMode = null;
  let copySourceTaskId = null;
  let copySourceDayKey = null;
  function openCopyTaskModal(taskId){
    const t = tasks.find(x=>x.id===taskId);
    if(!t) return;
    copySourceMode = 'task';
    copySourceTaskId = taskId;
    copySourceDayKey = null;
    $('#copyModalTitle').textContent = 'Copy task';
    $('#copyModalDesc').textContent = `"${t.name}" will be duplicated as a new open task.`;
    $('#copyDestSelectRow').style.display = 'block';
    $('#copyOptBacklog').style.display = '';
    if(t.date){
      $('#copyOptSameDay').style.display = '';
      $('#copyOptSameDay').textContent = `Same day (${formatFull(t.date)})`;
    } else {
      $('#copyOptSameDay').style.display = 'none';
    }
    $('#copyDestSelect').value = 'backlog';
    $('#copyDateRow').style.display = 'none';
    $('#copyDateInput').value = '';
    openDrawer('#copyModal');
  }
  function openCopyDayModal(dayKey){
    copySourceMode = 'day';
    copySourceTaskId = null;
    copySourceDayKey = dayKey;
    const count = tasks.filter(t=>t.date===dayKey && t.status!=='done').length;
    $('#copyModalTitle').textContent = 'Copy all tasks';
    $('#copyModalDesc').textContent = `${count} open task(s) from ${formatFull(dayKey)} will be duplicated to a new date.`;
    $('#copyDestSelectRow').style.display = 'none';
    $('#copyDateRow').style.display = 'block';
    $('#copyDateInput').value = '';
    openDrawer('#copyModal');
  }
  function buildCopiedTask(src, dateVal){
    return {
      id: uid(),
      source: 'copy',   // a copy is the user's own task: the weigh-in planner never adopts or removes it
      name: src.name,
      icon: src.icon,
      date: dateVal || null,
      status: 'open',
      createdAt: Date.now(),
      order: nextOrder(),
      assignees: (src.assignees || []).slice(),
      notes: src.notes || '',
      priority: src.priority || null
    };
  }
  $('#copyDestSelect').addEventListener('change', (e)=>{
    $('#copyDateRow').style.display = e.target.value === 'pick' ? 'block' : 'none';
  });
  $('#closeCopyModal').addEventListener('click', closeOverlays);
  $('#confirmCopyBtn').addEventListener('click', ()=>{
    if(copySourceMode === 'task'){
      const t = tasks.find(x=>x.id===copySourceTaskId);
      if(!t){ closeOverlays(); return; }
      const choice = $('#copyDestSelect').value;
      let destKey = null;
      if(choice === 'sameday'){ destKey = t.date; }
      else if(choice === 'pick'){
        const val = $('#copyDateInput').value;
        if(!val){ showToast('Pick a date first.', true); return; }
        destKey = val;
      }
      tasks.push(buildCopiedTask(t, destKey));
      addHistory('Copied', `"${t.name}" copied to ${destKey ? formatFull(destKey) : 'Backlog'}`);
      persist(); renderAll();
      closeOverlays();
      showToast(`Copied to ${destKey ? formatFull(destKey) : 'Backlog'}.`);
    } else if(copySourceMode === 'day'){
      const toKey = $('#copyDateInput').value;
      if(!toKey){ showToast('Pick a target date.', true); return; }
      const src = tasks.filter(t=>t.date===copySourceDayKey && t.status!=='done');
      if(src.length === 0){ showToast('Nothing to copy.', true); closeOverlays(); return; }
      const copies = src.slice().sort(taskSortCompare).reverse().map(t=> buildCopiedTask(t, toKey));   // built last-first, so they keep the day's order on top
      copies.forEach(c=> tasks.push(c));
      addHistory('Copied', `${copies.length} task(s) copied from ${formatFull(copySourceDayKey)} to ${formatFull(toKey)}`);
      persist(); renderAll();
      closeOverlays();
      showToast(`${copies.length} task(s) copied to ${formatFull(toKey)}.`);
    }
  });

  let pendingSeriesDeleteId = null;
  document.addEventListener('click', (e)=>{
    const editBtn = e.target.closest('.btn-edit');
    const copyBtn = e.target.closest('.btn-copy');
    const dupBtn = e.target.closest('.btn-duplicate');
    const doneBtn = e.target.closest('.btn-done');
    const delBtn = e.target.closest('.btn-delete');
    if(editBtn){ const id = taskIdFromEl(editBtn); closeAllTaskMenus(); if(id) openEditTaskModal(id); return; }
    if(copyBtn || dupBtn){ const t0 = tasks.find(x=> x.id === taskIdFromEl(copyBtn || dupBtn)); if(t0 && t0.prep){ closeAllTaskMenus(); showToast('A shed prep card can\'t be copied — each shed has one card. Add jobs to it from Shed prep.'); return; } }
    if(copyBtn){ const id = taskIdFromEl(copyBtn); closeAllTaskMenus(); if(id) openCopyTaskModal(id); return; }
    const moveBtn = e.target.closest('.btn-move');
    if(moveBtn){ const id = taskIdFromEl(moveBtn), r = moveBtn.getBoundingClientRect(); closeAllTaskMenus(); if(id) openMoveDayMenu(id, r); return; }
    if(dupBtn){ const id = taskIdFromEl(dupBtn); closeAllTaskMenus(); if(id) duplicateTask(id); return; }
    if(doneBtn){ toggleDone(taskIdFromEl(doneBtn)); return; }
    if(delBtn){
      const id = taskIdFromEl(delBtn);
      if(!id) return;
      const target = tasks.find(x=>x.id===id);
      if(target && target.seriesId && !pendingDeletes.has(id)){
        pendingSeriesDeleteId = id;
        closeAllTaskMenus();
        openDrawer('#seriesDeleteModal');
        return;
      }
      if(pendingDeletes.has(id)){
        clearTimeout(pendingDeletes.get(id));
        pendingDeletes.delete(id);
        deleteTask(id);
      } else {
        if(!delBtn._origHtml) delBtn._origHtml = delBtn.innerHTML;
        delBtn.classList.add('confirm');
        delBtn.innerHTML = '<span class="tmi-ic">⚠️</span>Confirm delete';
        const t = setTimeout(()=>{
          pendingDeletes.delete(id);
          delBtn.classList.remove('confirm');
          delBtn.innerHTML = delBtn._origHtml || '<span class="tmi-ic">🗑️</span>Delete';
        }, 2500);
        pendingDeletes.set(id, t);
      }
      return;
    }
  });

  function updateCharCount(inputEl, counterEl){
    const len = inputEl.value.length;
    counterEl.textContent = `${len} / 50`;
    counterEl.classList.toggle('near-limit', len>=40);
  }

  function renderAssigneeChips(boxId, arr){
    const box = $(boxId);
    box.innerHTML = '';
    arr.forEach((name, i)=>{
      const chip = document.createElement('span');
      chip.className = 'assignee-chip';
      chip.style.background = colorForAssignee(name);
      chip.innerHTML = `<span class="chip-initial">${escapeHtml(initialsForAssignee(name))}</span><span class="chip-name"></span><button class="chip-remove" type="button" data-idx="${i}">✕</button>`;
      chip.querySelector('.chip-name').textContent = name;
      box.appendChild(chip);
    });
    if(boxId === '#editTaskAssigneeChips') renderAssigneePicks();
  }
  function addAssigneeToPending(inputId, arr, boxId){
    const input = $(inputId);
    const name = input.value.trim();
    if(!name) return;
    if(!arr.includes(name)) arr.push(name);
    input.value = '';
    renderAssigneeChips(boxId, arr);
  }

  function loadCollapsedSidebarSections(){
    try{ return new Set(JSON.parse(CWStore.getItem('collapsed-sidebar-sections') || '[]')); }catch(e){ return new Set(); }
  }
  const collapsedSidebarSections = loadCollapsedSidebarSections();
  function saveCollapsedSidebarSections(){
    try{ CWStore.setItem('collapsed-sidebar-sections', JSON.stringify([...collapsedSidebarSections])); }catch(e){}
  }
  function wireSectionCollapse(btnId, bodyId, key){
    const btn = $(btnId), body = $(bodyId);
    if(collapsedSidebarSections.has(key)){ btn.classList.add('collapsed'); body.classList.add('collapsed'); }
    btn.setAttribute('aria-expanded', String(!body.classList.contains('collapsed')));
    btn.addEventListener('click', ()=>{
      const nowCollapsed = !body.classList.contains('collapsed');
      btn.classList.toggle('collapsed', nowCollapsed);
      btn.setAttribute('aria-expanded', String(!nowCollapsed));
      body.classList.toggle('collapsed', nowCollapsed);
      if(nowCollapsed) collapsedSidebarSections.add(key); else collapsedSidebarSections.delete(key);
      saveCollapsedSidebarSections();
    });
  }
  wireSectionCollapse('#repeatCollapseBtn', '#repeatSectionBody', 'repeat');
  wireSectionCollapse('#frequentCollapseBtn', '#frequentSectionBody', 'frequent');
  wireSectionCollapse('#backlogCollapseBtn', '#backlogSectionBody', 'backlog');
  wireSectionCollapse('#batchesCollapseBtn', '#batchesSectionBody', 'batches');
  wireSectionCollapse('#eventsCollapseBtn', '#eventsSectionBody', 'events');

  $('#quickFrequentAddBtn').addEventListener('click', ()=>{
    let added = 0;
    PREP_CHECKLIST.forEach(name=>{
      const exists = frequentTemplates.find(f=> f.name.trim().toLowerCase()===name.trim().toLowerCase());
      if(!exists){ frequentTemplates.push({ id: uid(), name, icon: guessIcon(name) }); added++; }
    });
    if(added>0){
      addHistory('Frequent Task Checklist added', `${added} checklist task(s) added to Frequent tasks`);
      persist(); renderAll();
      showToast(`${added} checklist task(s) added to Frequent tasks.`);
    } else { showToast('The checklist tasks are already in your Frequent tasks.', true); }
  });

  $('#deleteAllDayTasksBtn').addEventListener('click', function(){
    if(!dayModalOpenKey) return;
    const count = tasks.filter(t=>t.date===dayModalOpenKey).length;
    if(count===0){ showToast('Nothing to delete for this day.', true); return; }
    if(!deleteAllPending){
      deleteAllPending = true;
      this.classList.add('confirm');
      this.textContent = `Click again to delete ${count} task${count>1?'s':''}`;
      setTimeout(()=>{ deleteAllPending=false; this.classList.remove('confirm'); this.textContent='Delete all tasks for this day'; }, 3000);
    } else {
      deleteAllForDate(dayModalOpenKey);
      deleteAllPending = false;
      this.classList.remove('confirm');
      this.textContent = 'Delete all tasks for this day';
    }
  });
  $('#copyDayTasksBtn').addEventListener('click', ()=>{
    const key = dayModalOpenKey;
    if(!key) return;
    $('#dayModal').classList.remove('open');
    openCopyDayModal(key);
  });

  $('#shedCountInput').addEventListener('input', (e)=>{
    const n = Math.max(0, Math.min(30, parseInt(e.target.value, 10) || 0));
    renderShedInputs(n);
  });
  $('#batchModal').addEventListener('input', (e)=>{
    const row = e.target.closest && e.target.closest('.bm-shed-row');
    if(row && e.target.classList.contains('shed-cleanout-input')) row.dataset.auto = e.target.value ? '0' : '1';
    if(row && e.target.classList.contains('shed-date-input')) bmAutoCleanout(row);
    if(e.target.id !== 'shedCountInput') refreshBatchForm();
  });
  $('#batchModal').addEventListener('change', (e)=>{
    const row = e.target.closest && e.target.closest('.bm-shed-row');
    if(row && e.target.classList.contains('shed-cleanout-input') && !e.target.value){ row.dataset.auto = '1'; bmAutoCleanout(row); }
    if(e.target.id !== 'shedCountInput') refreshBatchForm();
  });
  $('#bmShedPick').addEventListener('click', (e)=>{
    const all = e.target.closest('[data-bm-all]'), chip = e.target.closest('[data-bm-shed]');
    if(!all && !chip) return;
    const choices = bmShedChoices(readShedRows().concat(bmPicked.map(n=> ({ shed:n }))));
    if(all) bmPicked = bmPicked.length === choices.length ? [] : choices.slice();
    else { const n = chip.dataset.bmShed; bmPicked = bmPicked.includes(n) ? bmPicked.filter(x=> x !== n) : bmPicked.concat(n); }
    bmPicked.sort(shedSort);
    renderShedPick();
    renderShedInputs(bmPicked.slice());
  });
  function bmRows(){ return [...BODY.querySelectorAll('#shedInputsContainer .bm-shed-row')]; }
  function bmFillDates(step){
    const rows = bmRows(), first = rows[0] && rows[0].querySelector('.shed-date-input').value;
    if(!first){ showToast(`Set ${rows[0] ? 'Shed ' + rows[0].dataset.shed + "'s" : 'the first'} chicks-in date first.`, true); return; }
    rows.forEach((r, i)=>{ r.querySelector('.shed-date-input').value = addDaysStr(first, step * i); bmAutoCleanout(r); });
    refreshBatchForm();
    showToast(step ? 'Each shed one day after the one before. Check the dates and save.' : 'Every shed has the same chicks-in date.');
  }
  $('#bmSameDate').addEventListener('click', ()=> bmFillDates(0));
  $('#bmStagger').addEventListener('click', ()=> bmFillDates(1));
  $('#bmSameBirds').addEventListener('click', ()=>{
    const rows = bmRows(), first = rows[0] && rows[0].querySelector('.shed-birds-input').value;
    if(!first){ showToast(`Type ${rows[0] ? 'Shed ' + rows[0].dataset.shed + "'s" : 'the first'} birds placed first.`, true); return; }
    rows.forEach(r=> r.querySelector('.shed-birds-input').value = first);
    refreshBatchForm();
  });
  $('#bwSteps').addEventListener('click', (e)=>{ const b = e.target.closest('[data-bw-go]'); if(!b || b.disabled) return; bwShow(+b.dataset.bwGo); });
  $('#bwReview').addEventListener('click', (e)=>{ const b = e.target.closest('[data-bw-go]'); if(b) bwShow(+b.dataset.bwGo); });
  $('#bwNext').addEventListener('click', ()=>{ const st = batchFormState(); if(st.errs[bwStep]){ bwFoot(st); showToast(st.errs[bwStep], true); return; } bwShow(bwStep + 1); });
  $('#bwBack').addEventListener('click', ()=> bwShow(bwStep - 1));
  // Enter on a step's field = Next (not in the shed rows, where Enter just leaves the field)
  $('#batchModal').addEventListener('keydown', (e)=>{ if(e.key === 'Enter' && e.target.matches('#batchNumberInput, #batchBreedInput')){ e.preventDefault(); $('#bwNext').click(); } });
  $('#addBatchBtn').addEventListener('click', ()=>{
    const st = batchFormState();
    if(st.error){ const n = st.errs[1] ? 1 : st.errs[2] ? 2 : 3; bwShow(n); showToast(st.error, true); return; }
    const existing = batches.find(b=> b.number===st.number);
    const oldSheds = existing ? (existing.sheds||[]).map(sh=> ({ ...sh })) : null;
    const undoSnap = captureUndo();
    const saved = upsertBatch(st.number, st.start, st.end, st.color);
    saved.sheds = st.sheds.map(sh=>{ const o = { shed: String(sh.shed), placement: sh.placement, cleanout: sh.cleanout }; const n = Math.round(Number(sh.birds)); if(sh.birds !== '' && n > 0) o.birds = n; if(sh.auto) o.auto = true;
      const was = oldSheds && oldSheds.find(x=> String(x.shed) === o.shed); if(was && was.closed) o.closed = was.closed; return o; });
    if(st.breed) saved.breed = st.breed; else delete saved.breed;
    if(st.withChecklist) addPrepChecklistToBacklog(`Batch #${st.number}`);
    // Only weigh-ins from today on are added — a past week that was missed stays missed (not re-added as overdue)
    const plan = recheckWeighIns({ full:true, batchNumber: st.number, oldSheds, fromDate: dateKey(new Date()) }, `Batch #${st.number} saved`);
    const jb = bjRows ? bjApply(saved) : { jobs:0, days:0, quick:0 };
    persist(); renderAll();
    closeOverlays();
    const parts = [plan.add.length ? `${plan.add.length} weigh-in${plan.add.length === 1 ? '' : 's'}` : '', jb.jobs ? `${jb.jobs} repeat job${jb.jobs === 1 ? '' : 's'}` : '', jb.quick ? `${jb.quick} one-off job${jb.quick === 1 ? '' : 's'}` : ''].filter(Boolean);
    if(existing) offerUndo(`Batch #${st.number} saved${plan.changes ? ' — weigh-ins: ' + weighSummary(plan) : ''}${jb.jobs || jb.quick ? ' · ' + parts.slice(1).join(', ') : ''}`, undoSnap);
    else offerUndo(`Batch #${st.number} created${parts.length ? ': ' + parts.join(', ') : ''}${st.unplaced.length ? ` · ${st.unplaced.length === 1 ? 'Shed ' + st.unplaced[0] : 'Sheds ' + st.unplaced.join(', ')} still need${st.unplaced.length === 1 ? 's' : ''} chicks-in` : ''}`, undoSnap);
  });

  $('#addEventBtn').addEventListener('click', ()=>{
    const name = $('#eventNameInput').value.trim();
    const dateVal = $('#eventDateInput').value;
    const withChecklist = $('#eventChecklistBox').checked;
    const color = $('#eventColorInput').value;
    const batchNumber = $('#eventBatchSelect').value;
    if(!name || !dateVal){ showToast('Enter an event name and date.', true); return; }
    const editing = eventModalEditId ? events.find(e=> e.id===eventModalEditId) : null;
    if(editing){
      const saveEdit = (d, opts)=>{
        closeOverlays();
        if(!d) return; // combined into another audit
        updateEvent(editing.id, d.name, d.date, d.color, d.batchNumber);
        if(opts && opts.ack){ ackAuditConflicts(editing, opts.ack); persist(); renderAll(); }
        showToast('Audit updated.');
      };
      const draftEdit = { name, date: dateVal, checklist: editing.checklist, color, batchNumber };
      if(draftEdit.date !== editing.date && openAuditConflict(draftEdit, editing.id, saveEdit, ()=> openDrawer('#eventModal'))) return;
      saveEdit(draftEdit);
      return;
    }
    const resetForm = ()=>{
      $('#eventNameInput').value=''; $('#eventDateInput').value=''; $('#eventChecklistBox').checked=false; $('#eventBatchSelect').value='';
      updateEventColorDefault();
      closeOverlays();
    };
    const save = (d, opts)=>{
      resetForm();
      if(!d) return; // combined into an existing audit
      opts = opts || {};
      const ev = addEvent(d.name, d.date, d.checklist && !opts.skipChecklist, d.color, d.batchNumber);
      if(opts.ack){ ackAuditConflicts(ev, opts.ack); persist(); renderAll(); }
      showToast(d.date !== dateVal ? `Event added on ${formatShort(d.date)}.` : 'Event added.');
    };
    const draft = { name, date: dateVal, checklist: withChecklist, color, batchNumber };
    if(openAuditConflict(draft, null, save, ()=> openDrawer('#eventModal'))) return;
    save(draft);
  });

  function openExportModal(){
    closeOverlays();
    const sel = $('#reportBatchSelect');
    sel.innerHTML = '<option value="all">All data</option>';
    batches.slice().sort((a,b)=>a.start.localeCompare(b.start)).forEach(b=>{
      const opt = document.createElement('option');
      opt.value = b.number;
      opt.textContent = `Batch #${b.number} (${formatShort(b.start)} – ${formatShort(b.end)})`;
      sel.appendChild(opt);
    });
    $('#reportScopeSelect').value = 'all';
    $('#reportBatchRow').style.display = 'none';
    $('#reportRangeRow').style.display = 'none';
    $('#reportChecklistOnly').checked = false;
    openDrawer('#reportModal');
  }
  $('#settingsExportBtn').addEventListener('click', openExportModal);
  $('#reportScopeSelect').addEventListener('change', (e)=>{
    $('#reportBatchRow').style.display = e.target.value==='batch' ? 'block' : 'none';
    $('#reportRangeRow').style.display = e.target.value==='range' ? 'block' : 'none';
  });
  $('#reportPresetToday').addEventListener('click', ()=>{
    const t = dateKey(new Date());
    $('#reportRangeStart').value = t; $('#reportRangeEnd').value = t;
  });
  $('#reportPresetWeek').addEventListener('click', ()=>{
    const today = new Date();
    const weekday = (today.getDay()+6)%7;
    const monday = new Date(today); monday.setDate(today.getDate()-weekday);
    const sunday = new Date(monday); sunday.setDate(monday.getDate()+6);
    $('#reportRangeStart').value = dateKey(monday);
    $('#reportRangeEnd').value = dateKey(sunday);
  });
  function getReportOptsFromForm(){
    const scope = $('#reportScopeSelect').value;
    let opts = {type:'all'};
    if(scope==='batch'){
      const val = $('#reportBatchSelect').value;
      opts = val==='all' ? {type:'all'} : {type:'batch', batchNumber: val};
    } else if(scope==='range'){
      const start = $('#reportRangeStart').value;
      const end = $('#reportRangeEnd').value;
      if(!start || !end){ showToast('Choose both a start and end date.', true); return null; }
      if(end < start){ showToast('End date must be after the start date.', true); return null; }
      opts = {type:'range', start, end};
    }
    opts.checklistOnly = $('#reportChecklistOnly').checked;
    return opts;
  }
  $('#confirmReportBtn').addEventListener('click', ()=>{
    const opts = getReportOptsFromForm();
    if(!opts) return;
    closeOverlays();
    generateReport(opts);
  });
  $('#exportCsvBtn').addEventListener('click', ()=>{
    const opts = getReportOptsFromForm();
    if(!opts) return;
    closeOverlays();
    exportTasksCSV(opts);
  });

  $('#openBatchModalBtn').addEventListener('click', ()=> openBatchModal());
  function populateEventBatchSelect(){
    const sel = $('#eventBatchSelect');
    sel.innerHTML = '<option value="">— None —</option>';
    batches.slice().sort((a,b)=>a.start.localeCompare(b.start)).forEach(b=>{
      const opt = document.createElement('option');
      opt.value = b.number;
      opt.textContent = `Batch #${b.number} (${formatShort(b.start)} – ${formatShort(b.end)})`;
      sel.appendChild(opt);
    });
  }
  let eventModalEditId = null;
  function openEventModal(ev){
    closeOverlays();
    populateEventBatchSelect();
    eventModalEditId = ev ? ev.id : null;
    $('#eventModalTitle').textContent = ev ? 'Edit audit' : 'Add audit';
    $('#addEventBtn').textContent = ev ? 'Save changes' : 'Add audit';
    $('#eventChecklistRow').style.display = ev ? 'none' : '';
    $('#eventNameInput').value = ev ? ev.name : '';
    $('#eventDateInput').value = ev ? ev.date : '';
    $('#eventBatchSelect').value = ev ? (ev.batchNumber || '') : '';
    $('#eventChecklistBox').checked = false;
    $('#eventColorInput').value = ev ? (DEFAULT_EVENT_COLOR) : DEFAULT_EVENT_COLOR;
    openDrawer('#eventModal');
  }
  $('#openEventModalBtn').addEventListener('click', ()=> openEventModal());

  $('#viewCalendarBtn').addEventListener('click', ()=>{
    if(viewMode === 'month' || viewMode === 'day' || viewMode === 'year') return;
    const isPhone = cwVW() < 760;
    viewMode = isPhone ? 'day' : (settings.calendarDensity === 'day' ? 'day' : 'month');
    syncViewButtons(); renderAll();
  });
  const CALENDAR_CYCLE = { month:'day', day:'year', year:'month' };
  function setCalendarView(v){
    viewMode = v;
    if((v === 'month' || v === 'day') && settings.calendarDensity !== v){ settings.calendarDensity = v; persist(); }
    syncViewButtons(); renderAll();
  }
  $('#periodLabel').addEventListener('click', ()=>{
    // From List/Board: jump into the Calendar. In the Calendar: Month → Day → Year → Month.
    setCalendarView(CALENDAR_CYCLE[viewMode] || 'month');
  });
  $('#viewListBtn').addEventListener('click', ()=>{ viewMode='list'; syncViewButtons(); renderAll(); });
  $('#viewKanbanBtn').addEventListener('click', ()=>{ viewMode='kanban'; syncViewButtons(); renderAll(); });

  // ---- Calendar density dropdown ----
  $('#calendarDensityBtn').addEventListener('click', (e)=>{
    e.stopPropagation();
    const wrap = $('#calendarDensityWrap');
    const willOpen = !wrap.classList.contains('open');
    wrap.classList.toggle('open', willOpen);
    $('#calendarDensityBtn').setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  });
  BODY.querySelectorAll('#calendarDensityPop button').forEach(btn => {
    btn.addEventListener('click', (e)=>{
      e.stopPropagation();
      const density = btn.dataset.density;
      $('#calendarDensityWrap').classList.remove('open');
      $('#calendarDensityBtn').setAttribute('aria-expanded', 'false');
      setCalendarView(density);
    });
  });

  $('#prevBtn').addEventListener('click', ()=>{
    if(viewMode==='list'){ shiftAgendaDay(-1); return; }
    if(viewMode==='year') currentDate.setFullYear(currentDate.getFullYear()-1);
    else if(viewMode==='kanban') currentDate.setDate(currentDate.getDate()-7);
    else if(viewMode==='day') currentDate.setDate(currentDate.getDate()-1);
    else currentDate.setMonth(currentDate.getMonth()-1);
    renderAll();
  });
  $('#nextBtn').addEventListener('click', ()=>{
    if(viewMode==='list'){ shiftAgendaDay(1); return; }
    if(viewMode==='year') currentDate.setFullYear(currentDate.getFullYear()+1);
    else if(viewMode==='kanban') currentDate.setDate(currentDate.getDate()+7);
    else if(viewMode==='day') currentDate.setDate(currentDate.getDate()+1);
    else currentDate.setMonth(currentDate.getMonth()+1);
    renderAll();
  });
  $('#todayBtn').addEventListener('click', ()=>{ currentDate = new Date(); agendaDate = null; kanbanViewKey = null; kanbanDeskScroll = null; renderAll(); });

  // ==================== ROUTINE TRACKER ====================
  // A register of recurring farm jobs. A tracked task matches every calendar
  // task with the same name (case/spacing-insensitive); each done one dated
  // today or earlier counts as a completion. Ticking a day in the log marks
  // the matching calendar task done, or creates one, so both always agree.
  const MLOG_RANGES = { '7':7, '14':14, '30':30 };
  const MLOG_STATUS_ORDER = { over:0, soon:1, none:2, ok:3, reset:4 };
  // Catch = birds picked up (truck)
  const MLOG_CATCH_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 7h11v9H2z"/><path d="M13 10h4l3 3v3h-7"/><circle cx="6" cy="18" r="1.8"/><circle cx="16" cy="18" r="1.8"/></svg>';
  let mlogRange = '7', mlogFrom = null, mlogTo = null;   // opens on the last 7 days every time (2026-10-28)
  let mlogSearch = '', mlogShed = '', mlogCat = '', mlogSort = 'urgency';
  let mlogHistId = null, mlogEditId = null, mlogScrollToEnd = false, mlogShedTouched = false;
  // Continuous scroll: days added past the chosen range as the user swipes to either edge.
  const MLOG_EXTEND_BY = 14, MLOG_EDGE_PX = 160, MLOG_MAX_DAYS = 731, MLOG_FUTURE_DAYS = 7, MLOG_FUTURE_LIMIT = 365;
  let mlogExtraBefore = 0, mlogExtraAfter = 0, mlogExtending = false, mlogDrag = null, mlogSuppressClick = false;
  try{
    const so = CWStore.getItem('mlog-sort');
    if(so) mlogSort = so;
  }catch(e){}


  // ===== Shed preparation (2026-10-21, mockup QGh6Csh4LEmAQN72TWLLPV) =====
  // When the farm closes a shed, a Shed Preparation Checklist (Shed #) starts by itself, the shed's
  // routine jobs reset (kept, with their history) and start again on the next placement day.
  // The checklist is a board under Routine: one column per shed. Items can become daily tasks with a
  // "Shed # · Preparation" label; ticking the task ticks the item.
  const PREP_DEFAULT_TEXT = ['1. Pre Cleaning','- Shed Inspection','- Birds removed','2. Litter removal','- Hose up safe from litter Crew','- Remove Litter','- Report damage to Farm Manager','3. Shed Cleaning/Washing','- Takeout Slides (Drain Holes)','- Wash Cool Room','- Disinfected','4. New Beddings and Setup','- Hose up away from Straw Crew','- Open Both Shed Doors (Front and Back)'].join('\n');
  // "1. Section" lines start a section; "- item", "• item" or "1.1 item" lines are its items. A section with no items is ticked itself.
  function prepParse(text){
    const out = [];
    String(text || '').split(/\r?\n/).forEach(raw=>{
      const line = raw.trim(); if(!line) return;
      const item = line.match(/^(?:[-•*]\s*|\d+\.\d+\.?\s+)(.+)$/);
      if(item){ if(!out.length) out.push({ t:'Checklist', items:[] }); out[out.length - 1].items.push(item[1].trim()); return; }
      out.push({ t: line.replace(/^\d+[.)]\s*/, '').trim(), items:[] });
    });
    return out.filter(x=> x.t);
  }
  // Templates (2026-10-22): named lists; new checklists start from the default one. The old single "standard list"
  // becomes the first template, "Default list".
  function prepTemplates(){
    if(Array.isArray(settings.prepTemplates) && settings.prepTemplates.length) return settings.prepTemplates;
    const old = settings.prepTemplateText && String(settings.prepTemplateText).trim();
    return [{ id:'tpl-default', name:'Default list', text: old || PREP_DEFAULT_TEXT, fromShed: settings.prepTemplateFrom ? settings.prepTemplateFrom.shed : undefined, at: settings.prepTemplateFrom ? settings.prepTemplateFrom.at : undefined }];
  }
  function prepTplDefault(){ const l = prepTemplates(); return l.find(t=> t.id === settings.prepTemplateDefault) || l[0]; }
  function prepSaveTemplates(list, defId){
    settings.prepTemplates = list;
    if(defId) settings.prepTemplateDefault = defId;
    if(!list.some(t=> t.id === settings.prepTemplateDefault)) settings.prepTemplateDefault = list[0] && list[0].id;
    delete settings.prepTemplateText; delete settings.prepTemplateFrom;
  }
  function prepTemplateText(id){ const t = id ? prepTemplates().find(x=> x.id === id) : null; return (t || prepTplDefault()).text; }
  function prepNewChecklist(shed, batch, closedAt, auto, tplId){
    return { id: uid(), shed: String(shed), batch: batch ? String(batch) : '', closedAt: closedAt || null, nextPlacement: null, status:'preparing',
      createdAt: Date.now(), auto: !!auto, seen: !auto,
      tpl: (tplId ? (prepTemplates().find(x=> x.id === tplId) || prepTplDefault()) : prepTplDefault()).name,
      sections: prepParse(prepTemplateText(tplId)).map(x=> ({ id: uid(), t: x.t, fold: true, items: x.items.map(t=> ({ id: uid(), t })) })) };   // a new shed starts with its sections folded (2026-10-24)
  }
  // Notes on jobs (2026-10-25): u.note = for this shed, u.jnote = for the job in every shed — {t, by, at, keep}.
  // A note with keep comes back on that shed's next checklist as u.lastNote / u.lastJNote (a greyed reminder).
  function prepNoteText(u){ return [u && u.jnote && u.jnote.t, u && u.note && u.note.t].filter(Boolean).join(' · '); }
  function prepCarryNotes(cl){
    const prev = (typeof shedPrep !== 'undefined' ? shedPrep : []).filter(c=> c.shed === cl.shed && c.id !== cl.id && !c.isTpl).sort((a, b)=> (b.createdAt || 0) - (a.createdAt || 0))[0];
    if(!prev) return;
    prepUnits(cl).forEach(({ sec, u })=>{
      const pu = prepUnitByName(prev, sec.t, (sec.items || []).length ? u.t : null); if(!pu) return;
      if(pu.note && pu.note.keep) u.lastNote = Object.assign({}, pu.note, { batch: prev.batch || '' });
      if(pu.jnote && pu.jnote.keep) u.lastJNote = Object.assign({}, pu.jnote, { batch: prev.batch || '' });
    });
  }
  function prepUnits(cl){ const out = []; (cl.sections || []).forEach(sec=>{ if((sec.items || []).length) sec.items.forEach(it=> out.push({ sec, u: it })); else out.push({ sec, u: sec }); }); return out; }
  function prepProgress(cl){ const u = prepUnits(cl); return { done: u.filter(x=> x.u.done).length, total: u.length }; }
  // Stages (2026-11-11): every job is Before placement (the default) or After placement (e.g. lime) — set once for every
  // shed, kept in settings.prepAfter as "section|job" keys (job '' = a section ticked on its own). A shed is ready for
  // placement only when its Before jobs are done (or not needed); its After jobs stay open after that, and the checklist
  // stays until they're done. Not needed this batch: u.skip — it counts as done but shows as N/A.
  function prepStageKey(secT, jobT){ return prepNorm(secT) + '|' + (jobT == null ? '' : prepNorm(jobT)); }
  function prepAfterSet(){ return new Set(Array.isArray(settings.prepAfter) ? settings.prepAfter : []); }
  function prepIsAfterName(secT, jobT){ return prepAfterSet().has(prepStageKey(secT, jobT)); }
  function prepIsAfter(sec, u){ return prepIsAfterName(sec.t, u === sec ? null : u.t); }
  function prepSetAfter(secT, jobT, on){ const st = prepAfterSet(), k = prepStageKey(secT, jobT); if(on) st.add(k); else st.delete(k); settings.prepAfter = [...st]; }
  function prepStageRename(oldSec, oldJob, newSec, newJob){
    const st = prepAfterSet(), o = prepStageKey(oldSec, oldJob); if(!st.has(o)) return;
    st.delete(o); st.add(prepStageKey(newSec, newJob)); settings.prepAfter = [...st]; }
  function prepBeforeOpen(c){ return prepUnits(c).filter(x=> !x.u.done && !prepIsAfter(x.sec, x.u)); }
  function prepAfterOpen(c){ return prepUnits(c).filter(x=> !x.u.done && prepIsAfter(x.sec, x.u)); }
  // Not needed this batch: ticked as N/A; a step it had on the shed's card comes off
  function prepSkipUnit(c, u){
    const tk = u.taskId ? tasks.find(t=> t.id === u.taskId) : null;
    if(tk && tk.prep && tk.prep.bundle){ tk.subs = (tk.subs || []).filter(x=> x.prepUid !== u.id); tk.prep.uids = tk.subs.map(x=> x.prepUid).filter(Boolean);
      if(!tk.subs.length) tasks = tasks.filter(t=> t !== tk); else if(tk.subs.every(x=> x.done) && tk.status !== 'done'){ tk.status = 'done'; tk.doneAt = new Date().toISOString(); } }
    else if(tk && tk.status !== 'done') tasks = tasks.filter(t=> t !== tk);
    delete u.taskId; delete u.taskDate; delete u.taskWho;
    u.done = true; u.skip = true; u.doneBy = managerName() || 'Manager'; u.doneAt = new Date().toISOString();
    prepHist(c, `Shed ${c.shed}: "${u.t}" not needed this batch`);
  }
  let prepTplDraft = null;   // the template being edited: shown and edited like a shed column
  function prepFind(cid){ return shedPrep.find(c=> c.id === cid) || (prepTplDraft && prepTplDraft.id === cid ? prepTplDraft : null); }
  function prepHist(c, msg){ if(c && c.isTpl) return; addHistory('Shed preparation', msg); }
  function prepUnit(cl, id){ for(const sec of (cl.sections || [])){ if(sec.id === id) return sec; const it = (sec.items || []).find(i=> i.id === id); if(it) return it; } return null; }
  function prepNextBatchOf(c){ let nb = null; if(c && c.nextPlacement) batches.forEach(b=> (b.sheds || []).forEach(sh=>{ if(String(sh.shed) === String(c.shed) && sh.placement === c.nextPlacement) nb = b.number; })); return nb; }
  // A checklist ends when the shed is marked ready and its chicks are in — not by the date alone (2026-10-29): jobs left
  // on placement day keep it open (it shows as late from the next day). After 14 days, or once a newer checklist exists, it ends anyway.
  const PREP_KEEP_DAYS = 14;
  function prepPlaced(c){
    const t = dateKey(new Date());
    if(!(c.nextPlacement && c.nextPlacement <= t)) return false;
    const after = c.status === 'ready' ? prepAfterOpen(c).length : 0;   // after-placement jobs keep a ready checklist open (2026-11-11)
    if(c.status === 'ready' && !after) return true;
    if(!after && mlogDaysBetween(c.nextPlacement, t) > PREP_KEEP_DAYS) return true;
    return shedPrep.some(x=> x !== c && x.shed === c.shed && !x.isTpl && (x.createdAt || 0) > (c.createdAt || 0));
  }
  // chicks placed at least a day ago but the checklist not marked ready
  function prepLateReady(){ const t = dateKey(new Date()); return shedPrep.filter(c=> !c.archived && !c.isTpl && c.status !== 'ready' && c.nextPlacement && c.nextPlacement < t && !prepPlaced(c)); }
  // The checklist shown for a shed: the newest one not yet followed by its next placement
  function prepActiveFor(shed){ return shedPrep.filter(c=> c.shed === String(shed) && !c.archived && !prepPlaced(c)).sort((a,b)=> (b.createdAt || 0) - (a.createdAt || 0))[0] || null; }
  function prepOpenList(){ return shedPrep.filter(c=> !c.archived && c.status === 'preparing' && !prepPlaced(c)).sort((a,b)=> a.shed.localeCompare(b.shed, undefined, { numeric:true })); }
  function prepShedRun(shed){
    const today = dateKey(new Date());
    for(const b of batches) for(const sh of (b.sheds || [])){
      if(String(sh.shed) === String(shed) && sh.placement && sh.placement <= today && !sh.closed && (!sh.cleanout || sh.cleanout >= today)) return { batch: b.number, placement: sh.placement, cleanout: sh.cleanout };
    }
    return null;
  }
  function prepNextPlacement(shed, after){
    let best = null;
    batches.forEach(b=> (b.sheds || []).forEach(sh=>{ if(String(sh.shed) === String(shed) && sh.placement && (!after || sh.placement > after) && (!best || sh.placement < best)) best = sh.placement; }));
    return best;
  }
  // The farm's sheds: the ones typed in Settings › Farm & staff, plus any shed a batch or checklist uses
  function farmSheds(){ return (Array.isArray(settings.sheds) ? settings.sheds : []).map(x=> String(x).trim()).filter(Boolean); }
  function prepShedList(){
    const set = new Set(farmSheds());
    batches.forEach(b=> (b.sheds || []).forEach(sh=> set.add(String(sh.shed))));
    shedPrep.forEach(c=> set.add(c.shed));
    return [...set].sort((a,b)=> a.localeCompare(b, undefined, { numeric:true }));
  }
  // Routine jobs for one shed only (a job across several sheds keeps running)
  function prepJobShed(m, shed){ const n = mlogShedNums(m); return n.length === 1 && String(n[0]) === String(shed); }
  function prepResetRoutine(shed, closedAt, resumeOn){
    let n = 0;
    maintenance.forEach(m=>{
      if(!prepJobShed(m, shed)) return;
      m.resetAt = closedAt; m.resumeOn = resumeOn || null; n++;
      // planned (not done) days after the close come off the calendar; done ones stay in the history
      const nm = mlogNorm(m.name);
      tasks = tasks.filter(t=> !(t.status !== 'done' && t.date && t.date > closedAt && (!resumeOn || t.date < resumeOn) && mlogNorm(t.name) === nm));
    });
    return n;
  }
  // A shed is empty from its clean-out day (or the day it was marked closed, if earlier)
  function shedClosedOn(sh, today){ const c = sh.closed || null, o = sh.cleanout && sh.cleanout <= today ? sh.cleanout : null; return c && o ? (c < o ? c : o) : (c || o); }
  // Sheds emptied (clean-out day), task ticks and dates into the checklists. True when something changed.
  function reconcileShedPrep(){
    let changed = false;
    const today = dateKey(new Date());
    batches.forEach(b=> (b.sheds || []).forEach(sh=>{
      const closedOn = shedClosedOn(sh, today);
      if(!closedOn) return;
      if(shedPrep.some(c=> c.shed === String(sh.shed) && c.batch === String(b.number))) return;
      const np = prepNextPlacement(sh.shed, closedOn);
      if(np && np <= today) return;                    // emptied long ago, already placed again
      if(!np && closedOn < addDaysStr(today, -30)) return;   // an old batch with nothing coming: no checklist
      const early = shedPrep.find(c=> c.shed === String(sh.shed) && !c.batch && !c.archived && !prepPlaced(c));
      const cl = early || prepNewChecklist(sh.shed, b.number, closedOn, true);
      if(!early) prepCarryNotes(cl);
      if(early){ early.batch = String(b.number); early.closedAt = closedOn; early.auto = true; early.seen = false; }
      else shedPrep.push(cl);
      cl.nextPlacement = np || null;
      const jobs = prepResetRoutine(sh.shed, closedOn, np);
      addHistory('Shed preparation', `Shed ${sh.shed} emptied — Shed Preparation Checklist (Shed ${sh.shed}) started${jobs ? ', ' + jobs + ' routine job' + (jobs === 1 ? '' : 's') + ' reset' : ''}`);
      changed = true;
    }));
    { const live = prepLiveLists(), jn = new Map(), key = (sec, u)=> prepNorm(sec.t) + '|' + (u === sec ? '' : prepNorm(u.t));
      live.forEach(c=> prepUnits(c).forEach(({ sec, u })=>{ if(!u.jnote) return; const k = key(sec, u), o = jn.get(k); if(!o || (u.jnote.at || '') > (o.at || '')) jn.set(k, u.jnote); }));
      live.forEach(c=> prepUnits(c).forEach(({ sec, u })=>{ const n = jn.get(key(sec, u)); if(n && (!u.jnote || u.jnote.at !== n.at || u.jnote.t !== n.t)){ u.jnote = Object.assign({}, n); changed = true; } })); }
    // One prep card per shed (2026-11-11): two open cards for one checklist (two devices, or made before this rule) become
    // one — the oldest keeps its day and people and takes the others' open steps. Same choice on every device.
    shedPrep.forEach(c=>{
      const L = tasks.filter(t=> t.status !== 'done' && t.prep && t.prep.bundle && !t.prep.daily && t.prep.cid === c.id)
        .sort((x, y)=> (x.createdAt || 0) - (y.createdAt || 0) || String(x.id).localeCompare(String(y.id)));
      if(L.length < 2) return;
      const keep = L[0], gone = new Set(L.slice(1).map(t=> t.id));
      keep.subs = keep.subs || [];
      L.slice(1).forEach(t=> (t.subs || []).forEach(x=>{ if(!x.done && !keep.subs.some(y=> y.prepUid && y.prepUid === x.prepUid)) keep.subs.push(Object.assign({}, x, { id: x.id + '-m' })); }));
      keep.prep.uids = keep.subs.map(x=> x.prepUid).filter(Boolean);
      tasks = tasks.filter(t=> !gone.has(t.id));
      prepUnits(c).forEach(({ u })=>{ if(!gone.has(u.taskId)) return;
        if(keep.subs.some(x=> x.prepUid === u.id)){ u.taskId = keep.id; u.taskDate = keep.date; } else { delete u.taskId; delete u.taskDate; delete u.taskWho; } });
      addHistory('Shed preparation', `Shed ${c.shed}: ${gone.size + 1} prep cards merged into "${keep.name}"`);
      changed = true;
    });
    shedPrep.forEach(c=>{
      if(c.closedAt){
        const np = prepNextPlacement(c.shed, c.closedAt) || null;
        if(np !== (c.nextPlacement || null)){
          c.nextPlacement = np; changed = true;
          maintenance.forEach(m=>{ if(m.resetAt === c.closedAt && prepJobShed(m, c.shed)) m.resumeOn = np; });
        }
      } else if(!c.isTpl && !c.archived && c.createdAt){
        // started by hand or copied before the farm closed the shed (2026-11-01): chicks = the shed's first
        // placement from the day the checklist was made (Shed 2 had none, so "First chicks" skipped it)
        const np = prepNextPlacement(c.shed, addDaysStr(dateKey(new Date(c.createdAt)), -1)) || null;
        if(np !== (c.nextPlacement || null)){ c.nextPlacement = np; changed = true; }
      }
      prepUnits(c).forEach(({ u })=>{
        if(!u.taskId) return;
        const t = tasks.find(x=> x.id === u.taskId) || (typeof archivedTasks !== 'undefined' ? archivedTasks.find(x=> x.id === u.taskId) : null);
        if(!t){ delete u.taskId; delete u.taskDate; delete u.taskWho; changed = true; return; }
        // a task made from several jobs: each job follows its own step
        const sb = t.prep && t.prep.bundle ? (t.subs || []).find(x=> x.prepUid === u.id) : null;
        if(t.prep && t.prep.bundle && !sb){ delete u.taskId; delete u.taskDate; delete u.taskWho; changed = true; return; }
        const done = sb ? !!sb.done : t.status === 'done', by = sb ? sb.doneBy : t.doneBy, at = sb ? sb.doneAt : t.doneAt;
        if(!!u.done !== done){ u.done = done; if(done){ u.doneBy = by || (t.assignees || [])[0] || ''; u.doneAt = at || new Date().toISOString(); } else { delete u.doneBy; delete u.doneAt; } changed = true; }
        const who = (t.assignees || []).join(', ');
        if(u.taskDate !== t.date || (u.taskWho || '') !== who){ u.taskDate = t.date; u.taskWho = who; changed = true; }
        const nt = prepNoteText(u);
        if(sb){ if((sb.note || '') !== nt){ if(nt) sb.note = nt; else delete sb.note; changed = true; } }
        else if((t.prepNote || '') !== nt){ if(nt) t.prepNote = nt; else delete t.prepNote; changed = true; }
      });
    });
    // "every day until done": an open prep task moves to today
    tasks.forEach(t=>{ if(t.prep && t.prep.daily && t.status !== 'done' && t.date && t.date < today){ t.date = today; changed = true; } });
    if(prepSyncStructure()) changed = true;   // every shed follows the one checklist (2026-10-24)
    return changed;
  }
  function prepFromTask(t){
    if(!t || !t.prep) return;
    const cl = prepFind(t.prep.cid), u = cl && prepUnit(cl, t.prep.uid); if(!u) return;
    u.done = t.status === 'done';
    if(u.done){ u.doneBy = t.doneBy || 'Manager'; u.doneAt = t.doneAt || new Date().toISOString(); } else { delete u.doneBy; delete u.doneAt; }
  }
  function prepLabelHtml(t){ return t && t.prep ? `<span class="prep-lab" data-prep-shed="${escapeHtmlAttr(String(t.prep.shed))}" title="Part of the Shed ${escapeHtmlAttr(String(t.prep.shed))} preparation checklist — tap to open it">🧹 Shed ${escapeHtml(String(t.prep.shed))} · Preparation</span>` : ''; }
  function prepFmt(k){ return k ? toDateObj(k).toLocaleDateString('en-GB', { weekday:'short', day:'numeric', month:'short' }) : ''; }

  // ----- Shed preparation board (under Routine) -----
  let mlogMode = 'routine', prepPhoneShed = null, prepTaskFor = null, prepTaskRep = false, prepTaskKind = 'task', prepTaskKindLast = 'task';
  // Sheds in a running or coming batch with no chicks-in date yet (2026-12-03): a reminder on the bell and the batch list
  function batchNotices(){
    const td = dateKey(new Date());
    return batches.filter(b=> !b.end || b.end >= td).map(b=> ({ b, sheds: (b.sheds || []).filter(sh=> !sh.placement).map(sh=> String(sh.shed)) })).filter(x=> x.sheds.length);
  }
  function prepNotices(){ return shedPrep.filter(c=> c.auto && !c.seen && !c.archived && !prepPlaced(c)); }
  function syncPrepChrome(){
    const open = prepOpenList().length;
    const ct = $('#prepSegCt'); if(ct){ ct.hidden = !open; ct.textContent = open; }
    BODY.querySelectorAll('#prepSeg [data-mlogmode]').forEach(b=>{ const on = b.dataset.mlogmode === mlogMode; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    $('#mlogPage').classList.toggle('prep-mode', mlogMode === 'prep');
    $('#prepMain').hidden = mlogMode !== 'prep'; $('#mlogMain').hidden = mlogMode === 'prep';
    $('#prepStdBtn').hidden = true; $('#mlogAddBtn').hidden = mlogMode === 'prep';
    const h = BODY.querySelector('#mlogPage .mlog-title h2'); if(h) h.textContent = mlogMode === 'prep' ? 'Shed preparation' : 'Routine Tracker';
  }
  function openPrepBoard(shed){
    mlogMode = 'prep'; if(shed) prepPhoneShed = String(shed);
    if(!mlogIsOpen()){ if(typeof openMlog === 'function') openMlog('prep'); }
    renderMlog();
    if(shed) setTimeout(()=>{ const col = BODY.querySelector(`#prepMain [data-prep-col="${CSS.escape(String(shed))}"]`); if(col && col.parentElement){ const bd = col.parentElement; bd.scrollTo({ left: Math.max(0, col.offsetLeft - (bd.clientWidth - col.offsetWidth) / 2), behavior:'smooth' }); } }, 60);
  }
  // flags the board filters use: late (past its date or task day, still open), this week, has a task
  function prepUnitFlags(c, u){
    const tk = u.taskId ? tasks.find(t=> t.id === u.taskId) : null, today = dateKey(new Date()), wk = addDaysStr(today, 6);
    const when = tk && tk.status !== 'done' && !u.done ? tk.date : null;   // no dates on the checklist any more (2026-10-24): only a task has a day
    const sec = (c.sections || []).find(x=> x === u || (x.items || []).includes(u));
    const noday = !u.done && !tk && !!c.nextPlacement && c.nextPlacement <= today && !!sec && prepIsAfter(sec, u);   // chicks are in and it has no day yet
    return { late: !u.done && !!when && when < today, today: !u.done && when === today, week: !u.done && !!when && when >= today && when <= wk, task: !!tk, noday };
  }
  function prepUnitHtml(c, u, sec, isSection){
    const tk = u.taskId ? tasks.find(t=> t.id === u.taskId) : null;
    const who = u.done ? [u.doneBy, u.doneAt ? prepFmt(dateKey(new Date(u.doneAt))) : ''].filter(Boolean).join(' · ') : '';
    const link = tk ? `<button type="button" class="prep-link" data-prep-open-task="${escapeHtmlAttr(tk.id)}" title="Open the task">📅 ${tk.status === 'done' ? 'Task done' : 'Task'} · ${escapeHtml(prepFmt(tk.date))}${(tk.assignees || []).length ? ' · ' + escapeHtml(tk.assignees.join(', ')) : ''}</button>` : '';
    // a date without a task (2026-10-23): shown on the item, red once it's past and still open
    const due = !tk && u.due ? (()=>{ const late = !u.done && u.due < dateKey(new Date());
      return `<button type="button" class="prep-link due${late ? ' late' : ''}${u.done ? ' ok' : ''}" data-prep-task="${escapeHtmlAttr(c.id + '|' + u.id)}" title="${late ? 'Past its date — ' : ''}Date only (no task). Click to change">📅 ${escapeHtml(prepFmt(u.due))}${u.dueWho ? ' · ' + escapeHtml(u.dueWho) : ''}</button>`; })() : '';
    const mk = !u.done && !tk && !u.due && c.status !== 'ready' ? `<button type="button" class="prep-mk" data-prep-task="${escapeHtmlAttr(c.id + '|' + u.id)}" title="Give it a date, or put it on the task list">📅</button>` : '';
    const del = !isSection && c.status !== 'ready' ? `<button type="button" class="prep-del" data-prep-del="${escapeHtmlAttr(c.id + '|' + u.id)}" title="Remove this item" aria-label="Remove ${escapeHtmlAttr(u.t)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg></button>` : '';
    const isNew = prepJustAdded.has(u.id) && Date.now() - prepJustAdded.get(u.id) < 4000;
    const grip = !isSection && c.status !== 'ready' ? '<span class="prep-grip" title="Drag to reorder" aria-hidden="true">⋮⋮</span>' : '';
    if(c.isTpl){
      const bin = isSection ? '' : `<button type="button" class="prep-del" data-prep-del="${escapeHtmlAttr(c.id + '|' + u.id)}" title="Remove this item" aria-label="Remove ${escapeHtmlAttr(u.t)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg></button>`;
      return `<div class="prep-u tpl${isSection ? ' is-sec' : ''}${prepJustAdded.has(u.id) && Date.now() - prepJustAdded.get(u.id) < 4000 ? ' just-added' : ''}"${isSection ? '' : ` data-uid="${escapeHtmlAttr(u.id)}"`}>${grip}<span class="prep-dot" aria-hidden="true"></span><div class="prep-ut"><b class="prep-itname" role="button" tabindex="0" data-prep-edit="${escapeHtmlAttr(c.id + '|' + u.id)}" title="Click to edit">${escapeHtml(u.t)}</b>${isSection ? '<span class="prep-um">ticked on its own</span>' : ''}</div>${bin}</div>`;
    }
    const fl = prepUnitFlags(c, u);
    return `<div class="prep-u${u.done ? ' done' : ''}${fl.late ? ' f-late' : ''}${fl.week ? ' f-week' : ''}${fl.task ? ' f-task' : ''}${isSection ? ' is-sec' : ''}${isNew ? ' just-added' : ''}"${isSection ? '' : ` data-uid="${escapeHtmlAttr(u.id)}"`}>${grip}<button type="button" class="prep-cb${u.done ? ' on' : ''}" data-prep-tick="${escapeHtmlAttr(c.id + '|' + u.id)}" aria-pressed="${!!u.done}" aria-label="${escapeHtmlAttr((u.done ? 'Untick ' : 'Tick ') + u.t)}"${c.status === 'ready' ? ' disabled' : ''}>${u.done ? '✓' : ''}</button><div class="prep-ut"><b class="prep-itname" role="button" tabindex="0" data-prep-edit="${escapeHtmlAttr(c.id + '|' + u.id)}" title="Click to edit">${escapeHtml(u.t)}</b>${(who || link || due) ? `<span class="prep-um">${who ? escapeHtml(who) : ''}${link}${due}</span>` : ''}</div>${mk}${del}</div>`;
  }
  // a date on a whole section (optional) — 2026-10-23
  function prepSecDateHtml(c, sec, allDone){
    const key = escapeHtmlAttr(c.id + '|' + sec.id);
    if(sec.due){ const late = !allDone && sec.due < dateKey(new Date());
      return `<button type="button" class="prep-link due sec${late ? ' late' : ''}${allDone ? ' ok' : ''}" data-prep-secdate="${key}" title="Section date${late ? ' — past it' : ''}. Click to change">📅 ${escapeHtml(prepFmt(sec.due))}</button>`; }
    return c.status !== 'ready' ? `<button type="button" class="prep-mk sec" data-prep-secdate="${key}" title="Give this section a date (optional)">📅</button>` : '';
  }
  function prepSecsHtml(c){
    return `<div class="prep-secs" data-cid="${escapeHtmlAttr(c.id)}">` + (c.sections || []).map(sec=>{
        const has = (sec.items || []).length, units = has ? sec.items : [sec];
        const d = units.filter(u=> u.done).length;
        const fold = !c.isTpl && has && !!sec.fold;
        return `<div class="prep-sec${d === units.length ? ' all' : ''}${fold ? ' folded' : ''}" data-sid="${escapeHtmlAttr(sec.id)}"><div class="prep-sh"><span class="prep-grip sec" title="Drag to move this section" aria-hidden="true">⋮⋮</span>${!c.isTpl && has ? `<button type="button" class="prep-fold" data-prep-fold="${escapeHtmlAttr(c.id + '|' + sec.id)}" aria-expanded="${!fold}" title="${fold ? 'Show this section\'s items' : 'Fold this section'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>` : ''}<span class="prep-secname" role="button" tabindex="0" data-prep-rename="${escapeHtmlAttr(c.id + '|' + sec.id)}" title="Click to rename this section">${escapeHtml(sec.t)}</span>${!c.isTpl && has ? prepSecDateHtml(c, sec, d === units.length) : ''}<em>${c.isTpl ? (has ? units.length : '') : d + '/' + units.length}</em>${c.isTpl ? '' : `<span class="prep-spb"><i style="width:${units.length ? Math.round(d / units.length * 100) : 0}%"></i></span>`}</div>${has ? '' : prepUnitHtml(c, sec, sec, true)}<div class="prep-items${has ? '' : ' empty'}" data-cid="${escapeHtmlAttr(c.id)}" data-sid="${escapeHtmlAttr(sec.id)}">${has ? sec.items.map(u=> prepUnitHtml(c, u, sec)).join('') : ''}</div><button type="button" class="prep-add" data-prep-add="${escapeHtmlAttr(c.id + '|' + sec.id)}">＋ Add an item</button></div>`;
      }).join('') + `</div><button type="button" class="prep-add sec" data-prep-addsec="${escapeHtmlAttr(c.id)}">＋ Add a section</button>`;
  }
  // Fold whole shed columns to a thin strip (kept per device, like the Planner's folded days)
  let prepColFold = new Set();
  try{ prepColFold = new Set(JSON.parse(CWStore.getItem('prep-colfold') || '[]').map(String)); }catch(e){}
  function prepColFoldSave(){ try{ CWStore.setItem('prep-colfold', JSON.stringify([...prepColFold])); }catch(e){} }
  function prepColBtn(shed){ return `<button type="button" class="col-toggle-btn prep-colbtn" data-prep-colfold="${escapeHtmlAttr(shed)}" title="Fold Shed ${escapeHtmlAttr(shed)} to a thin strip" aria-label="Fold Shed ${escapeHtmlAttr(shed)}">↔</button>`; }
  function prepColFoldedHtml(shed){
    const c = prepActiveFor(shed), run = prepShedRun(shed);
    const state = c ? (c.status === 'ready' ? 'ready' : 'prep') : run ? 'run' : 'idle';
    let tx = state === 'run' ? 'Running' : state === 'idle' ? 'Empty' : '', late = 0;
    if(c){ const pr = prepProgress(c); late = prepUnits(c).filter(x=> prepUnitFlags(c, x.u).late).length; tx = (state === 'ready' ? 'Ready · ' : '') + pr.done + '/' + pr.total + ' done' + (late ? ' · ' + late + ' overdue' : ''); }
    return `<section class="prep-col ${state === 'idle' ? 'run' : state}${late ? ' has-late' : ''} cfolded" data-prep-col="${escapeHtmlAttr(shed)}"><button type="button" class="prep-cfoldb" data-prep-colfold="${escapeHtmlAttr(shed)}" title="Unfold Shed ${escapeHtmlAttr(shed)}" aria-label="Unfold Shed ${escapeHtmlAttr(shed)}"><span class="col-toggle-btn" aria-hidden="true">↔</span><span class="prep-sn">${escapeHtml(shed)}</span><span class="prep-vt">Shed ${escapeHtml(shed)} · ${escapeHtml(tx)}</span></button></section>`;
  }
  function prepColHtml(shed){
    const c = prepActiveFor(shed), run = prepShedRun(shed), today = dateKey(new Date());
    const state = c ? (c.status === 'ready' ? 'ready' : 'prep') : run ? 'run' : 'idle';
    if(state === 'run'){
      const day = mlogDaysBetween(run.placement, today);
      const left = run.cleanout ? Math.round((toDateObj(run.cleanout) - toDateObj(today)) / 86400000) : null;
      return `<section class="prep-col run" data-prep-col="${escapeHtmlAttr(shed)}"><div class="prep-ch2"><span class="prep-sn">${escapeHtml(shed)}</span><div class="prep-ct2"><b>Shed ${escapeHtml(shed)} <span class="prep-chip run">Running</span></b><span>${run.batch ? 'Batch ' + escapeHtml(String(run.batch)) + ' · ' : ''}day ${day}</span></div>${prepColBtn(shed)}</div>
        <div class="prep-cd2"><span>Clean-out <b>${escapeHtml(prepFmt(run.cleanout))}</b></span>${left != null && left >= 0 ? `<span><b>${left} d</b> left</span>` : ''}</div>
        <div class="prep-runb"><span>The checklist starts by itself on the shed's clean-out day.</span><button type="button" class="prep-early" data-prep-start="${escapeHtmlAttr(shed)}">＋ Start early</button></div></section>`;
    }
    if(state === 'idle'){
      return `<section class="prep-col run" data-prep-col="${escapeHtmlAttr(shed)}"><div class="prep-ch2"><span class="prep-sn">${escapeHtml(shed)}</span><div class="prep-ct2"><b>Shed ${escapeHtml(shed)} <span class="prep-chip run">Empty</span></b><span>No batch and no checklist</span></div>${prepColBtn(shed)}</div>
        <div class="prep-runb"><button type="button" class="prep-early" data-prep-start="${escapeHtmlAttr(shed)}">＋ Start a checklist</button></div></section>`;
    }
    const pr = prepProgress(c), pct = pr.total ? Math.round(pr.done / pr.total * 100) : 0;
    const meta = [`${pr.done}/${pr.total}`, c.closedAt ? 'closed ' + prepFmt(c.closedAt) : 'started early', c.nextPlacement ? 'chicks ' + prepFmt(c.nextPlacement) : '', c.tpl && prepTemplates().length > 1 ? c.tpl : ''].filter(Boolean).join(' · ');
    let body = '';
    if(c.status === 'ready'){
      body = `<div class="prep-ready"><b>All ${pr.total} done</b><span>${c.readyBy ? 'Signed off by ' + escapeHtml(c.readyBy) : 'Marked ready'}${c.readyAt ? ' · ' + escapeHtml(prepFmt(dateKey(new Date(c.readyAt)))) : ''}</span></div>
        <details class="prep-fold"><summary>Show the checklist</summary>${(c.sections || []).map(sec=> `<div class="prep-sh">${escapeHtml(sec.t)}</div>${(sec.items || []).length ? sec.items.map(u=> prepUnitHtml(c, u, sec)).join('') : prepUnitHtml(c, sec, sec, true)}`).join('')}</details>
        <div class="prep-cf"><button type="button" class="prep-early" data-prep-unready="${escapeHtmlAttr(c.id)}">Reopen</button><span style="flex:1"></span><span class="prep-icons"><button type="button" class="prep-ib" data-prep-copy="${escapeHtmlAttr(c.id)}" title="Copy this checklist to other sheds" aria-label="Copy to other sheds"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button><button type="button" class="prep-ib" data-prep-tpl="${escapeHtmlAttr(c.id)}" title="Save as a template (and make it the default)" aria-label="Save as a template"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg></button></span></div>`;
    } else {
      body = prepSecsHtml(c) + `
        <div class="prep-cf"><button type="button" class="btn-app prep-readybtn" data-prep-ready="${escapeHtmlAttr(c.id)}" title="${pr.done === pr.total ? 'Every item is done' : (pr.total - pr.done) + ' item' + (pr.total - pr.done === 1 ? '' : 's') + ' still open — ticked as done when you mark the shed ready'}">Mark shed ready</button><span class="prep-icons"><button type="button" class="prep-ib" data-prep-copy="${escapeHtmlAttr(c.id)}" title="Copy this checklist to other sheds" aria-label="Copy to other sheds"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button><button type="button" class="prep-ib" data-prep-tpl="${escapeHtmlAttr(c.id)}" title="Save as a template (and make it the default)" aria-label="Save as a template"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg></button><button type="button" class="prep-ib danger" data-prep-delcl="${escapeHtmlAttr(c.id)}" title="Delete this checklist" aria-label="Delete this checklist"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg></button></span></div>`;
    }
    // upgraded header (2026-10-23): shed tile, status chips, progress ring, chicks countdown
    const late = prepUnits(c).filter(x=> prepUnitFlags(c, x.u).late).length;
    const C = 2 * Math.PI * 18, ringCol = state === 'ready' ? '#0F8A75' : late ? '#D9473A' : '#F0A21A';
    const toChicks = c.nextPlacement ? Math.round((toDateObj(c.nextPlacement) - toDateObj(today)) / 86400000) : null;
    const sub2 = [c.closedAt ? 'Closed ' + prepFmt(c.closedAt) : 'Started early', c.tpl && prepTemplates().length > 1 ? c.tpl : ''].filter(Boolean).join(' · ');
    return `<section class="prep-col ${state}${late ? ' has-late' : ''}" data-prep-col="${escapeHtmlAttr(shed)}"><div class="prep-ch2">
        <span class="prep-sn">${escapeHtml(shed)}</span>
        <div class="prep-ct2"><b>Shed ${escapeHtml(shed)}${late ? ` <span class="prep-chip late">${late} overdue</span>` : ''}${state === 'ready' ? ' <span class="prep-chip ok">Ready</span>' : ''}</b><span>${escapeHtml(sub2)}</span></div>
        <span class="prep-ring" title="${pr.done} of ${pr.total} done"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" fill="none" stroke="var(--line)" stroke-width="5"/><circle cx="22" cy="22" r="18" fill="none" stroke="${ringCol}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(pr.total ? pr.done / pr.total * C : 0).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 22 22)"/></svg><b>${pr.done}/${pr.total}</b></span>
        ${prepColBtn(shed)}
      </div>
      <div class="prep-cd2">${c.nextPlacement ? `<span>Chicks <b>${escapeHtml(prepFmt(c.nextPlacement))}</b> · <b>${toChicks} d</b> left</span>` : '<span>Chicks date not set yet</span>'}${(c.sections || []).some(x=> (x.items || []).length) ? (()=>{ const allF = (c.sections || []).filter(x=> (x.items || []).length).every(x=> x.fold); return `<button type="button" class="prep-foldall" data-prep-foldall="${escapeHtmlAttr(c.id)}" data-to="${allF ? '0' : '1'}" title="${allF ? 'Unfold all sections' : 'Fold all sections'}" aria-label="${allF ? 'Unfold all sections' : 'Fold all sections'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${allF ? 'm7 15 5 5 5-5M7 9l5-5 5 5' : 'm7 20 5-5 5 5M7 4l5 5 5-5'}"/></svg></button>`; })() : ''}</div>${body}</section>`;
  }
  // Click a section name to rename it right there (Enter or click away saves, Esc cancels)
  function prepStartRename(el){
    const isItem = !!el.dataset.prepEdit;
    const [cid, sid] = (el.dataset.prepRename || el.dataset.prepEdit).split('|'); const c = prepFind(cid); const sec = c && prepUnit(c, sid); if(!sec) return;
    const inp = document.createElement('input'); inp.type = 'text'; inp.className = 'prep-rename' + (isItem ? ' item' : ''); inp.value = sec.t; inp.maxLength = 100; inp.setAttribute('aria-label', isItem ? 'Item name' : 'Section name');
    el.replaceWith(inp); inp.focus(); inp.select();
    let done = false;
    const finish = (save)=>{ if(done) return; done = true;
      const v = inp.value.trim().replace(/\s+/g, ' ');
      if(save && v && v !== sec.t){ prepHist(c, `Shed ${c.shed}: "${sec.t}" renamed to "${v}"`); sec.t = v;
        // a task made from this item carries the new name too
        if(sec.taskId){ const tk = tasks.find(t=> t.id === sec.taskId); if(tk) tk.name = v; }
        persist(); }
      renderAll(); };
    inp.addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); finish(true); } else if(e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); finish(false); } });
    inp.addEventListener('blur', ()=> finish(true));
  }
  // ＋ Add an item: type right there like ＋ Add task; Enter adds it and keeps the box open for the next one
  let prepAddAgain = null;
  const prepJustAdded = new Map();   // item id → when it was added (it glows for a few seconds)
  function prepMarkNew(it){ prepJustAdded.set(it.id, Date.now()); setTimeout(()=> prepJustAdded.delete(it.id), 4500); return it; }
  function prepStartAdd(btn){
    const [cid, sid] = btn.dataset.prepAdd.split('|'); const c = prepFind(cid); const sec = c && (c.sections || []).find(x=> x.id === sid); if(!sec) return;
    const row = document.createElement('div'); row.className = 'prep-u prep-adding';
    row.innerHTML = '<span class="prep-cb" aria-hidden="true"></span><input type="text" class="prep-addin" maxlength="100" placeholder="Type the item and press Enter" aria-label="New item">';
    btn.replaceWith(row);
    const inp = row.querySelector('input'); inp.focus();
    let done = false;
    const add = ()=>{ const v = inp.value.trim().replace(/\s+/g, ' '); if(!v) return false;
      (sec.items = sec.items || []).push(prepMarkNew({ id: uid(), t: v, added: true })); delete sec.done; delete sec.taskId;
      prepHist(c, `Shed ${c.shed}: added "${v}" to ${sec.t}`); prepReopenOne(c, `"${v}"`); persist(); return true; };
    inp.addEventListener('keydown', (e)=>{
      if(e.key === 'Enter'){ e.preventDefault(); if(add()){ done = true; prepAddAgain = cid + '|' + sid; renderAll(); } }
      else if(e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); done = true; renderAll(); }
    });
    inp.addEventListener('blur', ()=>{ if(done) return; done = true; add(); renderAll(); });
  }
  // a job added to one ready shed reopens it (it isn't ready any more)
  function prepReopenOne(c, what){ if(!c || c.isTpl || c.status !== 'ready') return; c.status = 'preparing'; delete c.readyAt; delete c.readyBy;
    addHistory('Shed preparation', `Shed ${c.shed} reopened for ${what}`); setTimeout(()=> showToast(`Shed ${c.shed} reopened for ${what}.`), 0); }
  // the Add a section window: name and its items in one go
  let prepSecFor = null;
  function prepSecRow(val){
    const row = document.createElement('div'); row.className = 'prep-sec-row';
    row.innerHTML = '<span class="prep-cb" aria-hidden="true"></span><input type="text" class="st-input prep-in" maxlength="100" placeholder="Item"><button type="button" class="prep-rowx" aria-label="Remove this item" title="Remove">✕</button>';
    row.querySelector('input').value = val || '';
    row.querySelector('input').addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); const nx = row.nextElementSibling; if(nx) nx.querySelector('input').focus(); else { const r = prepSecRow(''); $('#prepSecItems').appendChild(r); r.querySelector('input').focus(); } } });
    row.querySelector('.prep-rowx').addEventListener('click', ()=>{ const list = $('#prepSecItems'); row.remove(); if(!list.children.length) list.appendChild(prepSecRow('')); });
    return row;
  }
  function openPrepSecModal(cid){
    const c = cid === '__list' ? { isTpl:false, shed:'' } : prepFind(cid); if(!c) return;
    prepSecFor = cid;
    if(cid === '__list') $('#prepSecLab').textContent = '🧹 Every shed · Preparation'; else $('#prepSecLab').textContent = c.isTpl ? `Template · ${$('#prepTplEdName').value || 'new'}` : `🧹 Shed ${c.shed} · Preparation`;
    $('#prepSecName').value = '';
    const list = $('#prepSecItems'); list.innerHTML = ''; list.appendChild(prepSecRow('')); list.appendChild(prepSecRow(''));
    $('#prepSecModal').classList.add('open');
    setTimeout(()=> $('#prepSecName').focus(), 60);
  }
  function savePrepSec(){
    const c = prepSecFor === '__list' ? {} : prepFind(prepSecFor); if(!c) return;
    const name = $('#prepSecName').value.trim().replace(/\s+/g, ' ');
    if(!name){ showToast('Give the section a name.', true); $('#prepSecName').focus(); return; }
    const items = [...BODY.querySelectorAll('#prepSecItems input')].map(i=> i.value.trim().replace(/\s+/g, ' ')).filter(Boolean);
    if(prepSecFor === '__list'){ if(prepAddSection(name, items)){ $('#prepSecModal').classList.remove('open'); prepSecFor = null; showToast(`Section "${name}" added for every shed.`); } return; }
    c.sections.push({ id: uid(), t: name, items: items.map(t=> prepMarkNew({ id: uid(), t, added: true })), added: true });
    prepHist(c, `Shed ${c.shed}: added section "${name}"${items.length ? ' with ' + items.length + ' item' + (items.length === 1 ? '' : 's') : ''}`); prepReopenOne(c, `the "${name}" section`);
    $('#prepSecModal').classList.remove('open'); prepSecFor = null;
    persist(); renderAll();
    showToast(`Section "${name}" added${items.length ? ' with ' + items.length + ' item' + (items.length === 1 ? '' : 's') : ''}.`);
  }
  // Copy one shed's checklist (sections and items, not the ticks) to other sheds
  let prepCopyFrom = null, prepCopyTo = new Set(), prepCopyMode = 'merge';
  const prepNorm = t=> String(t || '').trim().replace(/\s+/g, ' ').toLowerCase();
  function openPrepCopy(cid){
    const c = prepFind(cid); if(!c) return;
    prepCopyFrom = cid; prepCopyTo = new Set(); prepCopyMode = 'merge';
    const n = prepUnits(c).length;
    $('#prepCopyTitle').textContent = `Copy Shed ${c.shed}'s checklist`;
    $('#prepCopySub').textContent = `${c.sections.length} section${c.sections.length === 1 ? '' : 's'}, ${n} item${n === 1 ? '' : 's'} — copied without the ticks.`;
    renderPrepCopy();
    $('#prepCopyModal').classList.add('open');
  }
  function renderPrepCopy(){
    const c = prepFind(prepCopyFrom); if(!c) return;
    $('#prepCopySheds').innerHTML = prepShedList().filter(sh=> sh !== c.shed).map(sh=>{
      const t = prepActiveFor(sh), run = prepShedRun(sh);
      const note = t ? (t.status === 'ready' ? 'Ready' : 'Has a checklist · ' + prepProgress(t).done + '/' + prepProgress(t).total) : run ? 'Running · new checklist' : 'Empty · new checklist';
      const on = prepCopyTo.has(sh);
      return `<button type="button" class="prep-cs${on ? ' on' : ''}${t ? ' has' : ''}" data-copy-shed="${escapeHtmlAttr(sh)}" aria-pressed="${on}"><span class="prep-cs-box">${on ? '✓' : ''}</span><b>Shed ${escapeHtml(sh)}</b><span>${escapeHtml(note)}</span></button>`;
    }).join('') + `<button type="button" class="prep-cs-all" data-copy-all>Select all</button>`;
    const anyHas = [...prepCopyTo].some(sh=> prepActiveFor(sh));
    $('#prepCopyModeWrap').hidden = !anyHas;
    BODY.querySelectorAll('#prepCopyModes [data-copy-mode]').forEach(b=> b.classList.toggle('on', b.dataset.copyMode === prepCopyMode));
    const btn = $('#prepCopySave'); btn.disabled = !prepCopyTo.size;
    btn.textContent = prepCopyTo.size ? `Copy to ${prepCopyTo.size} shed${prepCopyTo.size === 1 ? '' : 's'}` : 'Copy';
  }
  function prepCloneStructure(src){ return (src.sections || []).map(sec=> ({ id: uid(), t: sec.t, items: (sec.items || []).map(it=> ({ id: uid(), t: it.t })) })); }
  function savePrepCopy(){
    const src = prepFind(prepCopyFrom); if(!src || !prepCopyTo.size) return;
    let made = 0, merged = 0, replaced = 0;
    prepCopyTo.forEach(sh=>{
      const t = prepActiveFor(sh);
      if(!t){ const c = prepNewChecklist(sh, '', null, false); c.sections = prepCloneStructure(src); c.copiedFrom = src.shed; shedPrep.push(c); made++; return; }
      if(prepCopyMode === 'replace'){
        // keep the tick and task of items with the same name
        const old = new Map(); prepUnits(t).forEach(({ u })=> old.set(prepNorm(u.t), u));
        t.sections = prepCloneStructure(src).map(sec=>{
          const keep = u=>{ const o = old.get(prepNorm(u.t)); if(o){ ['done','doneBy','doneAt','taskId','taskDate','taskWho'].forEach(k=>{ if(o[k] !== undefined) u[k] = o[k]; }); if(o.taskId){ const tk = tasks.find(x=> x.id === o.taskId); if(tk && tk.prep) tk.prep.uid = u.id; } } };
          if(sec.items.length) sec.items.forEach(keep); else keep(sec);
          return sec;
        });
        replaced++;
      } else {
        // add the sections and items it doesn't have yet (matched by name)
        src.sections.forEach(ss=>{
          let ts = t.sections.find(x=> prepNorm(x.t) === prepNorm(ss.t));
          if(!ts){ t.sections.push({ id: uid(), t: ss.t, items: (ss.items || []).map(it=> prepMarkNew({ id: uid(), t: it.t, added: true })), added: true }); return; }
          (ss.items || []).forEach(it=>{ if(!(ts.items || []).some(x=> prepNorm(x.t) === prepNorm(it.t))){ (ts.items = ts.items || []).push(prepMarkNew({ id: uid(), t: it.t, added: true })); delete ts.done; delete ts.taskId; } });
        });
        merged++;
      }
    });
    const list = [...prepCopyTo].sort((a,b)=> a.localeCompare(b, undefined, { numeric:true })).map(x=> 'Shed ' + x).join(', ');
    addHistory('Shed preparation', `Shed ${src.shed}'s checklist copied to ${list}${prepCopyMode === 'replace' && replaced ? ' (replaced)' : ''}`);
    $('#prepCopyModal').classList.remove('open');
    persist(); renderAll();
    showToast(`Copied to ${list}.`);
  }
  // Drag to reorder: sections within a shed's checklist, items within or between its sections
  let prepSortables = [];
  function prepSetupSort(roots){
    prepSortables.forEach(x=>{ try{ x.destroy(); }catch(e){} }); prepSortables = [];
    if(typeof Sortable === 'undefined') return;
    roots.filter(Boolean).forEach(box=>{
    box.querySelectorAll('.prep-secs').forEach(list=>{
      prepSortables.push(Sortable.create(list, { handle:'.prep-grip.sec', draggable:'.prep-sec', animation:150, forceFallback:true, fallbackOnBody:true, ghostClass:'prep-ghost', chosenClass:'prep-chosen',
        onEnd: ()=> prepApplyOrder(list.dataset.cid) }));
    });
    box.querySelectorAll('.prep-items').forEach(list=>{
      prepSortables.push(Sortable.create(list, { group:'prep-' + list.dataset.cid, handle:'.prep-grip:not(.sec)', draggable:'.prep-u[data-uid]', animation:150, forceFallback:true, fallbackOnBody:true, ghostClass:'prep-ghost', chosenClass:'prep-chosen', emptyInsertThreshold:20,
        onStart: ()=> box.classList.add('prep-dragging'), onEnd: ()=>{ box.classList.remove('prep-dragging'); prepApplyOrder(list.dataset.cid); } }));
    });
    });
  }
  // Read the new order back from the board
  function prepApplyOrder(cid){
    const c = prepFind(cid); if(!c) return;
    const col = BODY.querySelector(`.prep-secs[data-cid="${CSS.escape(cid)}"]`); if(!col) return;
    const secById = new Map(c.sections.map(x=> [x.id, x]));
    const itemById = new Map(); c.sections.forEach(x=> (x.items || []).forEach(it=> itemById.set(it.id, it)));
    const before = JSON.stringify(c.sections.map(x=> [x.id, (x.items || []).map(i=> i.id)]));
    const order = [...col.querySelectorAll(':scope > .prep-sec')].map(el=> secById.get(el.dataset.sid)).filter(Boolean);
    order.forEach(sec=>{
      const list = col.querySelector(`.prep-items[data-sid="${CSS.escape(sec.id)}"]`);
      const items = list ? [...list.querySelectorAll('.prep-u[data-uid]')].map(el=> itemById.get(el.dataset.uid)).filter(Boolean) : [];
      // a section that was ticked on its own and now gets items is ticked by its items instead
      if(items.length && !(sec.items || []).length){ delete sec.done; delete sec.doneBy; delete sec.doneAt; delete sec.taskId; }
      sec.items = items;
    });
    c.sections = order.concat(c.sections.filter(x=> !order.includes(x)));
    if(JSON.stringify(c.sections.map(x=> [x.id, (x.items || []).map(i=> i.id)])) !== before){ prepHist(c, `Shed ${c.shed}: checklist reordered`); persist(); }
    renderAll();
  }
  // A shed's checklist as the standard list (the same "1. Section / - item" text the Standard list window edits)
  let prepTplFrom = null;
  function prepToText(c){ return (c.sections || []).map((sec, i)=> [`${i + 1}. ${sec.t}`].concat((sec.items || []).map(it=> `- ${it.t}`)).join('\n')).join('\n'); }
  function prepTplCounts(text){ const p = prepParse(text); const n = p.reduce((a, x)=> a + (x.items.length || 1), 0); return `${p.length} section${p.length === 1 ? '' : 's'} · ${n} item${n === 1 ? '' : 's'}`; }
  function openPrepTpl(cid){
    const c = prepFind(cid); if(!c) return;
    prepTplFrom = cid;
    $('#prepTplTitle').textContent = `Save Shed ${c.shed}'s list as a template`;
    $('#prepTplSub').textContent = prepTplCounts(prepToText(c)) + ' — saved without the ticks.';
    $('#prepTplName').value = `Shed ${c.shed} list`;
    $('#prepTplDefault').checked = true;
    $('#prepTplPrev').innerHTML = c.sections.map((sec, i)=> `<div class="ptp-sec"><b>${i + 1}. ${escapeHtml(sec.t)}</b>${(sec.items || []).length ? '<ul>' + sec.items.map(it=> `<li>${escapeHtml(it.t)}</li>`).join('') + '</ul>' : '<span class="ptp-none">ticked on its own</span>'}</div>`).join('');
    $('#prepTplModal').classList.add('open');
    setTimeout(()=>{ const n = $('#prepTplName'); n.focus(); n.select(); }, 60);
  }
  function savePrepTpl(){
    const c = prepFind(prepTplFrom); if(!c) return;
    const name = $('#prepTplName').value.trim().replace(/\s+/g, ' ');
    if(!name){ showToast('Give the template a name.', true); $('#prepTplName').focus(); return; }
    const txt = prepToText(c); if(!prepParse(txt).length){ showToast('This checklist is empty.', true); return; }
    const list = prepTemplates().slice(); const same = list.find(t=> t.name.toLowerCase() === name.toLowerCase());
    const t = same || { id: uid(), name };
    Object.assign(t, { name, text: txt, fromShed: c.shed, at: dateKey(new Date()) });
    if(!same) list.push(t);
    const makeDef = $('#prepTplDefault').checked;
    prepSaveTemplates(list, makeDef ? t.id : null);
    addHistory('Settings', `Shed preparation template "${name}" saved from Shed ${c.shed}${makeDef ? ' (default)' : ''}`);
    $('#prepTplModal').classList.remove('open'); prepTplFrom = null;
    persist(); renderAll(); showToast(`Template "${name}" saved${makeDef ? ' — new checklists start from it' : ''}.`);
  }
  // ---------- the Templates window ----------
  let prepTplEdId = null, prepTplDel = null;
  function renderPrepTpls(){
    const list = prepTemplates(), def = prepTplDefault();
    $('#prepTplsList').innerHTML = list.map(t=>{
      const isDef = t.id === def.id;
      const meta = [prepTplCounts(t.text), t.fromShed ? 'from Shed ' + t.fromShed : '', t.at ? prepFmt(t.at) : ''].filter(Boolean).join(' · ');
      const confirmDel = prepTplDel === t.id;
      return `<div class="prep-tplrow${isDef ? ' def' : ''}"><div class="prep-tpltx"><b>${escapeHtml(t.name)}${isDef ? ' <span class="prep-defb">Default</span>' : ''}</b><span>${escapeHtml(meta)}</span></div>
        <div class="prep-tplacts">${confirmDel ? `<span class="prep-tplq">Delete it?</span><button type="button" class="prep-ib" data-tpl-delno>No</button><button type="button" class="prep-ib danger wide" data-tpl-delyes="${escapeHtmlAttr(t.id)}">Delete</button>`
          : `${isDef ? '' : `<button type="button" class="prep-tplbtn" data-tpl-def="${escapeHtmlAttr(t.id)}">Make default</button>`}<button type="button" class="prep-tplbtn" data-tpl-edit="${escapeHtmlAttr(t.id)}">Edit</button>${list.length > 1 ? `<button type="button" class="prep-ib danger" data-tpl-del="${escapeHtmlAttr(t.id)}" title="Delete this template" aria-label="Delete ${escapeHtmlAttr(t.name)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg></button>` : ''}`}</div></div>`;
    }).join('');
  }
  function openPrepTpls(){ prepTplDel = null; renderPrepTpls(); $('#prepTplsModal').classList.add('open'); }
  function prepDraftFromText(text){ return prepParse(text).map(x=> ({ id: uid(), t: x.t, items: x.items.map(t=> ({ id: uid(), t })) })); }
  function openPrepTplEditor(id){
    const t = id ? prepTemplates().find(x=> x.id === id) : null;
    prepTplEdId = t ? t.id : null;
    prepTplDraft = { id:'tpl-draft', isTpl:true, shed:'', status:'preparing', sections: t ? prepDraftFromText(t.text) : [] };
    $('#prepTplEdTitle').textContent = t ? 'Edit template' : 'New template';
    $('#prepTplEdName').value = t ? t.name : '';
    $('#prepTplEdModal').classList.add('open');
    renderPrepTplEd();
    setTimeout(()=>{ if(!t) $('#prepTplEdName').focus(); }, 60);
  }
  function renderPrepTplEd(){
    const box = $('#prepTplEdBoard'); if(!box || !prepTplDraft) return;
    const n = prepUnits(prepTplDraft).length;
    box.innerHTML = `<div class="prep-ch"><div class="prep-ctitle"><b>${escapeHtml($('#prepTplEdName').value.trim() || 'New template')}</b><span class="prep-st prep">Template</span></div><span class="prep-cm">${prepTplDraft.sections.length} section${prepTplDraft.sections.length === 1 ? '' : 's'} · ${n} item${n === 1 ? '' : 's'}</span></div>`
      + (prepTplDraft.sections.length ? '' : '<p class="prep-tpl-empty">No sections yet — add the first one.</p>') + prepSecsHtml(prepTplDraft);
    prepSetupSort([$('#prepMain'), box]);
  }
  function closePrepTplEditor(){ $('#prepTplEdModal').classList.remove('open'); prepTplDraft = null; prepTplEdId = null; }
  function savePrepTplEditor(){
    const name = $('#prepTplEdName').value.trim().replace(/\s+/g, ' ');
    if(!name){ showToast('Give the template a name.', true); $('#prepTplEdName').focus(); return; }
    const txt = prepToText(prepTplDraft || { sections: [] });
    const parsed = prepParse(txt); if(!parsed.length){ showToast('Add at least one section.', true); return; }
    const list = prepTemplates().slice();
    let t = prepTplEdId ? list.find(x=> x.id === prepTplEdId) : null;
    if(t){ if(t.text !== txt){ delete t.fromShed; } Object.assign(t, { name, text: txt, at: dateKey(new Date()) }); }
    else { t = { id: uid(), name, text: txt, at: dateKey(new Date()) }; list.push(t); }
    prepSaveTemplates(list);
    addHistory('Settings', `Shed preparation template "${name}" saved (${parsed.length} sections)`);
    closePrepTplEditor();
    persist(); renderAll(); if($('#prepTplsModal').classList.contains('open')) renderPrepTpls();
    showToast(`Template "${name}" saved.`);
  }
  // ---------- starting a checklist yourself: pick the template ----------
  let prepPickShed = null, prepPickTpl = null;
  function startPrepChecklist(sh, tplId){
    if(prepActiveFor(sh)) return;
    const run = prepShedRun(sh); const c = prepNewChecklist(sh, '', null, false, tplId); prepCarryNotes(c); shedPrep.push(c);
    addHistory('Shed preparation', `Shed Preparation Checklist (Shed ${sh}) started${run ? ' early' : ''} from "${c.tpl}"`); prepPhoneShed = sh; persist(); renderAll();
  }
  function openPrepPick(sh){
    startPrepChecklist(sh, null); return;   // one checklist for every shed (2026-10-24)
    const list = prepTemplates();
    prepPickShed = sh; prepPickTpl = prepTplDefault().id;
    $('#prepPickTitle').textContent = `Start Shed ${sh}'s checklist`;
    renderPrepPick(); $('#prepPickModal').classList.add('open');
  }
  function renderPrepPick(){
    const def = prepTplDefault();
    $('#prepPickList').innerHTML = prepTemplates().map(t=> `<button type="button" class="prep-pk${t.id === prepPickTpl ? ' on' : ''}" data-pick-tpl="${escapeHtmlAttr(t.id)}" aria-pressed="${t.id === prepPickTpl}"><span class="prep-pk-r"></span><span class="prep-pk-tx"><b>${escapeHtml(t.name)}${t.id === def.id ? ' <span class="prep-defb">Default</span>' : ''}</b><span>${escapeHtml(prepTplCounts(t.text))}</span></span></button>`).join('');
  }
  // Board (2026-10-23): a column per shed being prepared, the rest as a slim strip; filters, auto-compact, Grid
  let prepFilter = 'all';
  function prepPref(k, d){ try{ return CWStore.getItem('prep-' + k) || d; }catch(e){ return d; } }
  function prepSetPref(k, v){ try{ CWStore.setItem('prep-' + k, v); }catch(e){} }
  // the same scrolling as the Planner's Board: edge arrows, fades, mouse wheel sideways, drag empty space to pan
  function prepWireCanvas(box){
    const canvas = box.querySelector('.prep-canvas'), board = canvas && canvas.querySelector('.prep-board2'); if(!board) return;
    const fades = ()=>{ canvas.classList.toggle('show-fade-left', board.scrollLeft > 4); canvas.classList.toggle('show-fade-right', board.scrollLeft < board.scrollWidth - board.clientWidth - 4); };
    canvas.querySelectorAll('[data-prep-pan]').forEach(btn=> btn.addEventListener('click', ()=>{
      const col = board.firstElementChild, colW = col ? col.getBoundingClientRect().width + 12 : 282;
      board.scrollBy({ left: Number(btn.dataset.prepPan) * Math.max(colW, Math.floor((board.clientWidth - 40) / colW) * colW), behavior: 'smooth' });
    }));
    board.addEventListener('wheel', (e)=>{
      if(Math.abs(e.deltaX) > 1) return;
      const body = e.target.closest && e.target.closest('.prep-secs');
      if(body && body.scrollHeight > body.clientHeight + 1) return;   // a column with more to read scrolls itself
      if(Math.abs(e.deltaY) >= 50){ e.preventDefault(); board.scrollLeft += e.deltaY; }
    }, { passive:false });
    board.addEventListener('pointerdown', (e)=>{
      if(e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('.prep-col')) return;
      const x0 = e.clientX, l0 = board.scrollLeft; board.classList.add('panning');
      const move = ev=>{ board.scrollLeft = l0 - (ev.clientX - x0); };
      const up = ()=>{ board.classList.remove('panning'); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    });
    board.addEventListener('scroll', fades); requestAnimationFrame(fades); fades();
  }
  // ── One checklist for the whole farm (2026-10-24) ──
  // Every shed uses the same jobs: the default template is the one list. Adding, renaming, moving or removing a
  // job or section changes it there and in every shed being prepared (matched by name, so ids never change).
  // Only ticks, dates and tasks belong to a shed. Shown as one table: jobs down the left, all sheds across.
  function prepLiveLists(){ return prepShedList().map(sh=> prepActiveFor(sh)).filter(c=> c && c.status !== 'ready'); }
  function prepMaster(){ return prepParse(prepTplDefault().text).map(s=> ({ t: s.t, items: s.items.slice() })); }
  function prepSaveMaster(m){
    const def = prepTplDefault();
    const text = m.map((s, i)=> [`${i + 1}. ${s.t}`].concat(s.items.map(x=> '- ' + x)).join('\n')).join('\n');
    prepSaveTemplates([Object.assign({}, def, { text, at: dateKey(new Date()) })], def.id);
  }
  function prepMasterSec(m, t){ return m.find(s=> prepNorm(s.t) === prepNorm(t)); }
  function prepSecOf(c, t){ return (c.sections || []).find(s=> prepNorm(s.t) === prepNorm(t)); }
  function prepItemOf(sec, t){ return sec && (sec.items || []).find(x=> prepNorm(x.t) === prepNorm(t)); }
  // the unit for a job in one checklist (a section with no jobs is ticked on its own)
  function prepUnitByName(c, secT, jobT){ const sec = prepSecOf(c, secT); if(!sec) return null; return jobT == null ? ((sec.items || []).length ? null : sec) : prepItemOf(sec, jobT); }
  function prepSyncStructure(){
    let ch = false;
    if(!settings.prepOneList){
      // first run: the sheds being prepared now are combined into the one list (ticks stay)
      const lists = prepLiveLists();
      if(lists.length){
        const m = [];
        lists.forEach(c=> (c.sections || []).forEach(sec=>{ let S = prepMasterSec(m, sec.t); if(!S){ S = { t: sec.t, items: [] }; m.push(S); }
          (sec.items || []).forEach(it=>{ if(!S.items.some(x=> prepNorm(x) === prepNorm(it.t))) S.items.push(it.t); }); }));
        prepSaveMaster(m);
      } else if(prepTemplates().length > 1) prepSaveMaster(prepMaster());
      settings.prepOneList = true; ch = true;
    }
    const m = prepMaster();
    const ord = (arr, keys)=>{ const was = arr.map(x=> x.t).join('\u0001');
      arr.sort((a, b)=>{ const ia = keys.indexOf(prepNorm(a.t)), ib = keys.indexOf(prepNorm(b.t)); return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib); });
      return was !== arr.map(x=> x.t).join('\u0001'); };
    prepLiveLists().forEach(c=>{
      c.sections = c.sections || [];
      // dates live on tasks only now: drop any date left on a job or section
      c.sections.forEach(sec=>{ [sec].concat(sec.items || []).forEach(x=>{ if(x.due || x.dueWho){ delete x.due; delete x.dueWho; ch = true; } }); });
      m.forEach(S=>{
        let sec = prepSecOf(c, S.t);
        if(!sec){ sec = { id: uid(), t: S.t, items: [] }; c.sections.push(sec); ch = true; }
        S.items.forEach(t=>{ if(!prepItemOf(sec, t)){ (sec.items = sec.items || []).push({ id: uid(), t }); delete sec.done; delete sec.taskId; ch = true; } });
      });
      if(ord(c.sections, m.map(S=> prepNorm(S.t)))) ch = true;
      c.sections.forEach(sec=>{ const S = prepMasterSec(m, sec.t); if(S && (sec.items || []).length && ord(sec.items, S.items.map(prepNorm))) ch = true; });
    });
    return ch;
  }
  function prepStructDone(msg){ prepSyncStructure(); if(msg) addHistory('Shed preparation', msg); persist(); renderAll(); }
  // A new job or section goes on every shed still waiting for chicks (2026-11-01): a shed already marked ready is
  // reopened so it gets it too ("Put lime" never reached a ready Shed 1). Jobs it had signed off stay ticked.
  function prepReopenReady(what){
    const sheds = [];
    prepShedList().forEach(sh=>{ const c = prepActiveFor(sh); if(!c || c.isTpl || c.status !== 'ready') return;
      c.status = 'preparing'; delete c.readyAt; delete c.readyBy; sheds.push(c.shed); });
    if(sheds.length){
      const lbl = (sheds.length === 1 ? 'Shed ' : 'Sheds ') + sheds.join(', ');
      addHistory('Shed preparation', `${lbl} reopened for ${what}`);
      setTimeout(()=> showToast(`${lbl} reopened — ${sheds.length === 1 ? 'it gets' : 'they get'} ${what} too.`), 0);
    }
    return sheds;
  }
  function prepAddJob(secT, t){
    t = String(t || '').trim().replace(/\s+/g, ' '); if(!t) return false;
    const m = prepMaster(), S = prepMasterSec(m, secT); if(!S) return false;
    if(S.items.some(x=> prepNorm(x) === prepNorm(t))){ showToast(`"${t}" is already in ${S.t}.`, true); return false; }
    S.items.push(t); prepSaveMaster(m); prepReopenReady(`"${t}"`); prepStructDone(`Checklist: added "${t}" to ${S.t}`); return true;
  }
  function prepAddSection(name, items){
    const m = prepMaster(); if(prepMasterSec(m, name)){ showToast(`There is already a section called "${name}".`, true); return false; }
    m.push({ t: name, items: [...new Set(items)] }); prepSaveMaster(m); prepReopenReady(`the "${name}" section`); prepStructDone(`Checklist: added section "${name}"`); return true;
  }
  function prepRenameJob(secT, oldT, newT){
    newT = String(newT || '').trim().replace(/\s+/g, ' '); if(!newT || newT === oldT) return;
    const m = prepMaster(), S = prepMasterSec(m, secT); if(!S) return;
    if(S.items.some(x=> prepNorm(x) === prepNorm(newT) && prepNorm(x) !== prepNorm(oldT))){ showToast(`"${newT}" is already in ${S.t}.`, true); return; }
    const i = S.items.findIndex(x=> prepNorm(x) === prepNorm(oldT)); if(i < 0) return; S.items[i] = newT; prepSaveMaster(m);
    prepLiveLists().forEach(c=>{ const it = prepItemOf(prepSecOf(c, secT), oldT); if(it){ it.t = newT; if(it.taskId){ const tk = tasks.find(x=> x.id === it.taskId);
      if(tk && tk.prep && tk.prep.bundle){ const sb = (tk.subs || []).find(x=> x.prepUid === it.id); if(sb) sb.t = newT; } else if(tk) tk.name = newT; } } });
    prepStageRename(secT, oldT, secT, newT);
    prepStructDone(`Checklist: "${oldT}" renamed to "${newT}"`);
  }
  function prepRenameSection(oldT, newT){
    newT = String(newT || '').trim().replace(/\s+/g, ' '); if(!newT || newT === oldT) return;
    const m = prepMaster(), S = prepMasterSec(m, oldT); if(!S) return;
    if(m.some(x=> x !== S && prepNorm(x.t) === prepNorm(newT))){ showToast(`There is already a section called "${newT}".`, true); return; }
    S.t = newT; prepSaveMaster(m);
    prepLiveLists().forEach(c=>{ const sec = prepSecOf(c, oldT); if(sec) sec.t = newT; });
    { const st = prepAfterSet(), pre = prepNorm(oldT) + '|'; let ch = false;
      [...st].forEach(k=>{ if(k.startsWith(pre)){ st.delete(k); st.add(prepNorm(newT) + '|' + k.slice(pre.length)); ch = true; } }); if(ch) settings.prepAfter = [...st]; }
    if(prepSecFold.has(prepNorm(oldT))){ prepSecFold.delete(prepNorm(oldT)); prepSecFold.add(prepNorm(newT)); prepSecFoldSave(); }
    prepStructDone(`Checklist: section "${oldT}" renamed to "${newT}"`);
  }
  function prepRemoveJob(secT, jobT){
    const m = prepMaster(), S = prepMasterSec(m, secT); if(!S) return;
    const withTask = prepLiveLists().filter(c=>{ const it = prepItemOf(prepSecOf(c, secT), jobT); return it && it.taskId; }).length;
    if(!confirm(`Remove "${jobT}" from the checklist? It goes from every shed${withTask ? ` (its ${withTask} task${withTask === 1 ? '' : 's'} stay on the calendar without the label)` : ''}.`)) return;
    S.items = S.items.filter(x=> prepNorm(x) !== prepNorm(jobT)); prepSaveMaster(m);
    prepLiveLists().forEach(c=>{ const sec = prepSecOf(c, secT); if(!sec) return;
      (sec.items || []).forEach(it=>{ if(prepNorm(it.t) === prepNorm(jobT) && it.taskId){ const tk = tasks.find(x=> x.id === it.taskId); if(tk) delete tk.prep; } });
      sec.items = (sec.items || []).filter(it=> prepNorm(it.t) !== prepNorm(jobT)); });
    prepStructDone(`Checklist: removed "${jobT}"`);
  }
  function prepRemoveSection(secT){
    const m = prepMaster(); if(!prepMasterSec(m, secT)) return;
    if(!confirm(`Delete the section "${secT}" and all its jobs from the checklist? It goes from every shed.`)) return;
    prepSaveMaster(m.filter(s=> prepNorm(s.t) !== prepNorm(secT)));
    prepLiveLists().forEach(c=>{ const sec = prepSecOf(c, secT); if(!sec) return;
      prepUnits({ sections: [sec] }).forEach(({ u })=>{ if(u.taskId){ const tk = tasks.find(x=> x.id === u.taskId); if(tk) delete tk.prep; } });
      c.sections = c.sections.filter(s=> s !== sec); });
    prepStructDone(`Checklist: removed section "${secT}"`);
  }
  function prepMoveJob(secT, jobT, d){
    const m = prepMaster(), S = prepMasterSec(m, secT); if(!S) return; const i = S.items.findIndex(x=> prepNorm(x) === prepNorm(jobT)), j = i + d;
    if(i < 0 || j < 0 || j >= S.items.length) return; [S.items[i], S.items[j]] = [S.items[j], S.items[i]]; prepSaveMaster(m); prepStructDone();
  }
  function prepMoveSection(secT, d){
    const m = prepMaster(); const i = m.findIndex(s=> prepNorm(s.t) === prepNorm(secT)), j = i + d;
    if(i < 0 || j < 0 || j >= m.length) return; [m[i], m[j]] = [m[j], m[i]]; prepSaveMaster(m); prepStructDone();
  }
  // view settings (this device): folded sections, one shed only
  let prepSecFold = new Set(), prepOnlyShed = null, prepPick = null;   // prepPick: { shed, sel:Set of job ids } while picking jobs for one task
  try{ prepSecFold = new Set(JSON.parse(CWStore.getItem('prep-secfold') || '[]')); }catch(e){}
  function prepSecFoldSave(){ try{ CWStore.setItem('prep-secfold', JSON.stringify([...prepSecFold])); }catch(e){} }
  const PL_TICK = '<svg class="pl-tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const PL_DOTS = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
  const PL_CAL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';
  const PL_CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  // Checklist shed ring: the colour moves from orange to green as the jobs get ticked (2026-10-28)
  function plRingStyle(pct){ const c = pct >= 100 ? '#0F8A75' : pct >= 75 ? '#7DB342' : pct >= 50 ? '#C9B12E' : pct >= 25 ? '#F0A21A' : '#E8875A'; return `--p:${pct};--c:${c}`; }
  function prepListHtml(sheds){
    const enc = x=> escapeHtmlAttr(x);
    if(prepPick && !prepActiveFor(prepPick.shed)) prepPick = null;
    const cols = sheds.filter(sh=> !prepOnlyShed || sh === prepOnlyShed).map(sh=>{ const c = prepActiveFor(sh); return { sh, c, run: !c && prepShedRun(sh) }; });
    // rows: the one checklist, then anything a shed still has that the list doesn't (an older device may add one)
    const secs = [], secBy = {};
    const addRow = (secT, jobT, own)=>{ const sk = prepNorm(secT); let S = secBy[sk]; if(!S){ S = secBy[sk] = { t: secT, rows: [], by: {} }; secs.push(S); }
      if(jobT == null) return S; const rk = own ? '§' : prepNorm(jobT); if(!S.by[rk]){ S.by[rk] = { t: jobT, own }; S.rows.push(S.by[rk]); } return S; };
    prepMaster().forEach(S=>{ addRow(S.t, null); if(S.items.length) S.items.forEach(t=> addRow(S.t, t, false)); else addRow(S.t, S.t, true); });
    cols.forEach(col=>{ if(col.c) prepUnits(col.c).forEach(({ sec, u })=> addRow(sec.t, u === sec ? sec.t : u.t, u === sec)); });
    secs.forEach(S=>{ if(S.rows.length > 1) S.rows = S.rows.filter(R=> !R.own); });   // a section that has jobs isn't ticked on its own
    const shortD = k=> k ? toDateObj(k).toLocaleDateString('en-GB', { day:'numeric', month:'short' }) : '';
    const unitFor = (col, S, R)=> col.c ? prepUnitByName(col.c, S.t, R.own ? null : R.t) : null;
    const head = `<tr><th class="pl-job">Job</th>${cols.map(({ sh, c, run })=>{
      if(!c) return `<th class="pl-sh off"><button type="button" class="pl-shh" data-pl-shmenu="${enc(sh)}" title="Shed ${enc(sh)} — ${run ? 'running (birds in)' : 'empty'}"><span class="pl-ring off"><span class="prep-sn">${escapeHtml(sh)}</span></span></button></th>`;
      const pr = prepProgress(c), late = prepUnits(c).some(x=> prepUnitFlags(c, x.u).late);
      const cd = c.nextPlacement ? 'chicks ' + toDateObj(c.nextPlacement).toLocaleDateString('en-GB', { day:'numeric', month:'short' }) : '';
      return `<th class="pl-sh${late ? ' late' : ''}${c.status === 'ready' ? ' ready' : ''}${pr.total && pr.done === pr.total ? ' alldone' : ''}${prepPick && prepPick.shed === sh ? ' pk' : ''}"><button type="button" class="pl-shh" data-pl-shmenu="${enc(sh)}" title="${enc(`Shed ${sh} — ${c.status === 'ready' ? 'Ready' : pr.done + ' of ' + pr.total + ' done'}${cd ? ' · ' + cd : ''} — tap for its menu`)}"><span class="pl-ring" style="${plRingStyle(c.status === 'ready' ? 100 : pr.total ? Math.round(pr.done / pr.total * 100) : 0)}"><span class="prep-sn">${escapeHtml(sh)}</span></span></button></th>`; }).join('')}</tr>`;
    let body = '';
    secs.forEach(S=>{
      const sk = enc(S.t), folded = prepSecFold.has(prepNorm(S.t)) && prepFilter === 'all';
      const rowsHtml = S.rows.map(R=>{
        const us = cols.map(col=> ({ col, u: unitFor(col, S, R) })).filter(x=> x.u);
        const cells = cols.map(col=>{ const u = unitFor(col, S, R);
          if(!col.c) return '<td class="pl-c off"></td>';
          if(!u) return '<td class="pl-c"><span class="pl-na" title="Not in this shed\'s list yet">—</span></td>';
          const f = prepUnitFlags(col.c, u), tk = u.taskId ? tasks.find(t=> t.id === u.taskId) : null;
          const bun = !!(tk && tk.prep && tk.prep.bundle);
          const k = u.done ? (u.skip ? 'skip' : 'done') : f.late ? 'late' : f.today ? 'today' : tk ? 'task' : f.noday ? 'noday' : '';
          const lab = u.skip ? 'Not needed' : u.done ? (u.doneBy || 'Done') : f.late ? 'Task ' + shortD(tk.date) + ' · late' : f.today ? 'Task today' : tk ? 'Task ' + shortD(tk.date) : f.noday ? 'No day yet' : '';
          const ro = col.c.status === 'ready' && !prepIsAfterName(S.t, R.own ? null : R.t);   // a ready shed still ticks its After placement jobs
          if(prepPick && prepPick.shed === col.sh){
            const can = !u.done && !u.taskId && !ro, on = prepPick.sel.has(u.id);
            return `<td class="pl-c pk">${can ? `<button type="button" class="pl-cbx${on ? ' on' : ''}" data-pl-pick="${enc(u.id)}" aria-pressed="${on}" aria-label="${enc((on ? 'Unpick ' : 'Pick ') + R.t)}">${on ? '✓' : ''}</button>` : `<span class="pl-cbx dis" title="${u.done ? 'Already done' : 'Already in a task'}"></span>`}</td>`;
          }
          return `<td class="pl-c"><button type="button" class="pl-cell ${k}${bun ? ' bun' : ''}" data-prep-tick="${enc(col.c.id + '|' + u.id)}" aria-pressed="${!!u.done}" aria-label="${enc((u.done ? 'Untick ' : 'Tick ') + R.t + ' in Shed ' + col.sh)}" title="${enc('Shed ' + col.sh + ': ' + R.t + (u.skip ? ' — not needed this batch' : u.done ? ' — done' + (u.doneBy ? ' by ' + u.doneBy : '') : bun ? ' — part of the task "' + tk.name + '"' : f.noday ? ' — chicks are in: give it a day' : '') + (u.note ? '\n📝 ' + u.note.t : ''))}"${ro ? ' disabled' : ''}>${u.skip ? '<span class="pl-nn">N/A</span>' : u.done ? PL_TICK : ''}</button>${u.note ? `<button type="button" class="pl-ndot" data-pl-note="${enc(col.c.id + '|' + u.id)}" title="${enc('Note for Shed ' + col.sh + ': ' + u.note.t + ' — ' + (u.note.by || '') )}" aria-label="${enc('Note for Shed ' + col.sh)}">📝</button>` : u.lastNote ? `<button type="button" class="pl-ndot last" data-pl-note="${enc(col.c.id + '|' + u.id)}" title="${enc('Last batch: ' + u.lastNote.t)}" aria-label="${enc('Last batch note for Shed ' + col.sh)}">📝</button>` : ''}${lab ? `<small class="${k}">${escapeHtml(lab)}</small>` : ''}${ro ? '' : `<button type="button" class="pl-cdot" data-pl-cellmenu="${enc(col.c.id + '|' + u.id)}" aria-label="${enc('More for ' + R.t + ' in Shed ' + col.sh)}" title="Make a task, open the task…">${PL_DOTS}</button>`}</td>`; }).join('');
        const dn = us.filter(x=> x.u.done).length, fl = us.map(x=> prepUnitFlags(x.col.c, x.u));
        const cls = [us.length && dn === us.length ? 'all' : '', fl.some(x=> x.late) ? 'f-late' : '', fl.some(x=> x.week) ? 'f-week' : '', fl.some(x=> x.task) ? 'f-task' : ''].filter(Boolean).join(' ');
        const key = enc(S.t + '|' + (R.own ? '' : R.t));
        return `<tr class="pl-row ${cls}" data-pl-job="${key}"><td class="pl-job"><div class="pl-jr"><div class="pl-jn">${R.own ? `<b>${escapeHtml(R.t)}</b>` : `<b role="button" tabindex="0" data-pl-renjob="${key}" title="Click to rename">${escapeHtml(R.t)}</b>`}${prepIsAfterName(S.t, R.own ? null : R.t) ? '<em class="pl-after" title="Done after the chicks are placed — it stays open when the shed is signed off">After placement</em>' : ''}<span>${!us.length ? 'No shed being prepared' : dn === us.length ? (us.length > 1 ? 'Done in every shed' : 'Done') : dn + ' of ' + us.length + ' shed' + (us.length === 1 ? '' : 's') + ' done'}</span>${(()=>{ const jn = us.map(x=> x.u.jnote).find(Boolean), lj = !jn && us.map(x=> x.u.lastJNote).find(Boolean);
            return jn ? `<button type="button" class="pl-jnote" data-pl-jnote="${key}" title="Every shed · tap to edit">📝 <span>${escapeHtml(jn.t)}</span> <em>· ${escapeHtml(jn.by || 'Manager')}, ${escapeHtml(prepFmt(String(jn.at || '').slice(0, 10)))}</em></button>`
              : lj ? `<button type="button" class="pl-jnote last" data-pl-jnote="${key}" title="A note from the last batch — tap to use it again">📝 <span>Last batch: ${escapeHtml(lj.t)}</span></button>` : ''; })()}</div><button type="button" class="pl-mini pl-ract" data-pl-jobmenu="${key}" aria-label="${enc('More for ' + R.t)}" title="Rename, date it in every shed, remove…">${PL_DOTS}</button></div></td>${cells}</tr>`; }).join('');
      let tot = 0, dn = 0, due = null;
      cols.forEach(col=>{ if(!col.c) return; S.rows.forEach(R=>{ const u = unitFor(col, S, R); if(u){ tot++; if(u.done) dn++; } }); const sec = prepSecOf(col.c, S.t); if(sec && sec.due && (!due || sec.due < due)) due = sec.due; });
      const own = S.rows.length === 1 && S.rows[0].own;
      body += `<tbody class="pl-sec${folded ? ' folded' : ''}${tot && dn === tot ? ' alldone' : ''}" data-pl-sec="${sk}"><tr class="pl-sech"><td class="pl-job"><div class="pl-sr">${own ? '' : `<button type="button" class="pl-fold" data-pl-fold="${sk}" aria-expanded="${!folded}" title="${folded ? 'Show this section' : 'Fold this section'}">${PL_CHEV}</button>`}<span class="pl-secname" role="button" tabindex="0" data-pl-rensec="${sk}" title="Click to rename">${escapeHtml(S.t).replace(/\//g, '/<wbr>')}</span><em>${tot ? (dn === tot ? '<span class="pl-donechip">✓ Done</span> ' : '') + dn + ' of ' + tot + ' done' : ''}</em><button type="button" class="pl-mini" data-pl-secmenu="${sk}" aria-label="${enc('More for ' + S.t)}" title="Rename, add a job, move, delete…">${PL_DOTS}</button></div></td>${prepPick ? cols.map(col=>{ if(col.sh !== prepPick.sh && col.sh !== prepPick.shed) return '<td class="pl-secfill"></td>';
        const us = col.c ? S.rows.map(R=> unitFor(col, S, R)).filter(u=> u && !u.done && !u.taskId) : [];
        const all = us.length && us.every(u=> prepPick.sel.has(u.id));
        return `<td class="pl-secfill pk">${us.length ? `<button type="button" class="pl-cbx${all ? ' on' : ''}" data-pl-picksec="${sk}" aria-pressed="${!!all}" title="${all ? 'Unpick' : 'Pick'} every open job in ${enc(S.t)}">${all ? '✓' : ''}</button>` : ''}</td>`; }).join('') : cols.map(col=>{
          if(!col.c) return '<td class="pl-secfill"></td>';
          const us = S.rows.map(R=> unitFor(col, S, R)).filter(Boolean), open = us.filter(u=> !u.done && !u.taskId);
          const onList = us.map(u=> u.taskId && tasks.find(t=> t.id === u.taskId && t.prep && t.prep.bundle)).find(Boolean);
          const lst = open.length ? prepOpenTaskList(col.c) : null;
          if(lst) return `<td class="pl-secfill pl-sfc"><button type="button" class="pl-mk add" data-pl-sectask="${enc(col.c.id + '|' + S.t)}" title="${enc(`Add ${open.length} open job${open.length === 1 ? '' : 's'} to "${lst.name}" (${prepFmt(lst.date)}); its ticked steps come off`)}">＋ Add to list</button></td>`;
          if(open.length) return `<td class="pl-secfill pl-sfc"><button type="button" class="pl-mk" data-pl-sectask="${enc(col.c.id + '|' + S.t)}" title="${enc(`Make a task: Shed ${col.sh} – ${S.t} (${open.length} open job${open.length === 1 ? '' : 's'} as steps)`)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>Task</button></td>`;
          if(onList) return `<td class="pl-secfill pl-sfc"><button type="button" class="pl-mk on" data-pl-opentask="${enc(onList.id)}" title="${enc('On the task list: ' + onList.name)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>On list</button></td>`;
          return '<td class="pl-secfill"></td>'; }).join('')}</tr>${own ? '' : rowsHtml}${own ? rowsHtml : `<tr class="pl-addrow"><td class="pl-job"><button type="button" class="pl-addj" data-pl-addjob="${sk}"><span class="pl-addi" aria-hidden="true">+</span>Add a job</button></td><td colspan="${cols.length}"></td></tr>`}</tbody>`;
    });
    const mtRow = cols.some(({ c })=> c && c.status !== 'ready' && prepMt(c).L.length) ? `<tr class="pl-mtrow"><td class="pl-job"><b>Maintenance before chicks</b></td>${cols.map(({ c })=> `<td>${c && c.status !== 'ready' ? prepMtChip(c) : ''}</td>`).join('')}</tr>` : '';
    const foot = `<tfoot>${mtRow}<tr><td class="pl-job"><b>Ready for placement</b></td>${cols.map(({ sh, c })=>{
      if(!c) return `<td><button type="button" class="pl-rdy st" data-prep-start="${enc(sh)}" title="Start Shed ${enc(sh)}'s checklist early">＋ Start</button></td>`;
      if(c.status === 'ready') return `<td><button type="button" class="pl-rdy ok" data-prep-unready="${enc(c.id)}" title="${enc('Ready' + (c.readyBy ? ' — signed off by ' + c.readyBy : '') + '. Click to reopen')}">✓ Ready</button></td>`;
      const left = prepBeforeOpen(c).length;
      return `<td><button type="button" class="pl-rdy go${left ? ' part' : ''}" data-prep-ready="${enc(c.id)}" title="${left ? enc(left + ' job' + (left === 1 ? '' : 's') + ' before placement still open — tick them or mark them not needed first') : 'Every job before placement is done — sign the shed off'}">Ready for placement${left ? `<small>${left} open</small>` : ''}</button></td>`; }).join('')}</tr></tfoot>`;
    const addSec = `<tbody class="pl-end"><tr class="pl-addrow"><td class="pl-job"><button type="button" class="pl-addj sec" data-pl-addsec><span class="pl-addi" aria-hidden="true">+</span>Add a section</button></td><td colspan="${cols.length}"></td></tr></tbody>`;
    const pickBar = prepPick ? (()=>{ const c = prepActiveFor(prepPick.shed), n = prepPick.sel.size;
      const secN = c ? new Set(prepUnits(c).filter(x=> prepPick.sel.has(x.u.id)).map(x=> x.sec.id)).size : 0;
      return `<div class="pl-pickbar"><b>${n ? n + ' job' + (n === 1 ? '' : 's') + ' picked' : 'Pick the jobs'}</b><span>Shed ${escapeHtml(prepPick.shed)}${n ? ' · ' + secN + ' section' + (secN === 1 ? '' : 's') : ' · tick the boxes in its column'}</span><span class="pl-pb-sp"></span><button type="button" class="pl-pbtn ghost" data-pl-pickcancel>Cancel</button><button type="button" class="pl-pbtn" data-pl-pickmake${n ? '' : ' disabled'}>Make a task</button></div>`; })() : '';
    return `<div class="pl-wrap${prepPick ? ' picking' : ''}${cols.length <= 2 ? ' pl-few' : ''}" data-filter="${prepFilter}" data-pick-shed="${prepPick ? enc(prepPick.shed) : ''}"><table class="pl-tab"><thead>${head}</thead>${body}${prepPick ? '' : addSec + foot}</table>${pickBar}</div>
      <div class="pl-legend"><span><i class="done"></i>Done</span><span><i class="late"></i>Overdue</span><span><i class="task"></i>Task (its day under it)</span><span><i class="today"></i>Due today</span><span><i class="noday"></i>Chicks in, no day yet</span><span><i class="skip"></i>N/A · not needed</span><span><i></i>Not started</span><span>Tap a cell to tick · tap a shed number for its menu · ≡ several jobs in one task</span></div>`;
  }
  let prepTickFx = null, prepTickAt = 0;
  function applyPrepTickFx(){ if(!prepTickFx || Date.now() - prepTickAt > 900) return; BODY.querySelectorAll(`[data-prep-tick="${CSS.escape(prepTickFx)}"]`).forEach(el=>{ el.classList.remove('tick-pop'); void el.offsetWidth; el.classList.add('tick-pop'); setTimeout(()=> el.classList.remove('tick-pop'), 700); }); }
  // Progress view (2026-10-28, mockup 2DLybZFzdYT8WAkR1zRvT8 option A — replaced option D the same day): one row per
  // shed, a bar per checklist section, % done, placement and a status. Checklist = the List table.
  let prepTrack = 'progress';
  try{ if(CWStore.getItem('prep-track') === 'checklist') prepTrack = 'checklist'; }catch(e){}
  function prepDaysTo(k){ return k ? Math.round((toDateObj(k) - toDateObj(dateKey(new Date()))) / 86400000) : null; }
  function prepSecInfo(sec){
    const us = sec ? ((sec.items || []).length ? sec.items : [sec]) : [], d = us.filter(u=> u.done).length;
    return { done: d, total: us.length, all: !!us.length && d === us.length, left: us.length - d };
  }
  // On track · Watch (jobs left and placement is today/tomorrow) · Ready · Not started
  function prepTrackStatus(c){
    const p = prepProgress(c), left = p.total - p.done, n = prepDaysTo(c.nextPlacement);
    if(c.status === 'ready'){ const a = prepAfterOpen(c); if(!a.length) return { cls:'ok', t:'Ready' };
      const late = a.some(x=>{ const f = prepUnitFlags(c, x.u); return f.late || f.noday; });
      return { cls: late ? 'warn' : 'on', t: (n != null && n <= 0 ? 'Chicks in · ' : 'Ready · ') + a.map(x=> x.u.t).join(', ') + ' open' }; }
    if(!left) return { cls:'ok', t:'All jobs done' };
    if(n != null && n < 0) return { cls:'warn', t:`Chicks in · ${left} job${left === 1 ? '' : 's'} left` };
    if(n != null && n <= 1) return { cls:'warn', t:`Watch · ${left} job${left === 1 ? '' : 's'}, ${n <= 0 ? 'today' : '1 day'}` };
    if(!p.done) return { cls:'none', t:'Not started' };
    return { cls:'on', t:'On track' };
  }
  // ── Maintenance during shed prep (2026-11-04, mockup ViWzSdhrP1k25BreTgncQM option A) ──
  // A shed being prepared shows its maintenance reports that aren't fixed. The manager decides each one:
  // Ignore (not needed before chicks — the report stays open in Maintenance), Acknowledge (fix before chicks — it
  // shows on the checklist and counts as done once the report is fixed) or Make a task (the usual report → task).
  // The decision is kept on the checklist: c.mt = { reportId: 'ign' | 'ack' }, so it syncs with the checklist.
  let prepMtOpen = new Set();   // sheds whose reports are opened under their Progress row
  const prepShedNo = s=> { const m = String(s == null ? '' : s).match(/\d+/); return m ? String(Number(m[0])) : ''; };
  function prepMtState(c, r){
    const d = (c.mt || {})[r.id];
    if(r.status === 'Resolved') return 'fixed';
    if(d === 'ign') return 'ign';
    if(r.linkedTaskId && tasks.some(t=> t.id === r.linkedTaskId)) return 'task';
    return d === 'ack' ? 'ack' : 'open';
  }
  function prepMt(c){
    const n = prepShedNo(c.shed), mt = c.mt || {};
    const L = (reports || []).filter(r=> r && n && prepShedNo(r.shed) === n && (r.status !== 'Resolved' || mt[r.id] === 'ack'))
      .map(r=> ({ r, st: prepMtState(c, r) }))
      .sort((a, b)=> (b.r.urgent ? 1 : 0) - (a.r.urgent ? 1 : 0) || String(b.r.createdAt || '').localeCompare(String(a.r.createdAt || '')));
    const of = st=> L.filter(x=> x.st === st);
    return { L, open: of('open'), ack: of('ack'), task: of('task'), fixed: of('fixed'), ign: of('ign'), urgent: of('open').filter(x=> x.r.urgent) };
  }
  // the chip in the Maintenance column (and the Checklist's maintenance row)
  function prepMtChip(c){
    const m = prepMt(c), on = prepMtOpen.has(String(c.shed)), wr = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/></svg>';
    let cls = 'none', t = 'None open';
    if(m.open.length){ cls = 'red'; t = m.open.length + ' to decide' + (m.urgent.length ? ' · ' + m.urgent.length + ' urgent' : ''); }
    else if(m.ack.length){ cls = 'amb'; t = m.ack.length + ' before chicks'; }
    else if(m.task.length){ cls = 'blue'; t = m.task.length + ' task' + (m.task.length === 1 ? '' : 's') + ' given'; }
    else if(m.fixed.length){ cls = 'ok'; t = '✓ ' + m.fixed.length + ' fixed'; }
    if(!m.L.length) return `<span class="ptk-mtc none">${t}</span>`;
    return `<button type="button" class="ptk-mtc ${cls}" data-ptk-mt="${escapeHtmlAttr(c.shed)}" aria-expanded="${on}" title="${on ? 'Hide' : 'Show'} Shed ${escapeHtmlAttr(c.shed)}'s maintenance reports">${wr}${escapeHtml(t)}<svg class="ptk-mtv" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${on ? 'm18 15-6-6-6 6' : 'm6 9 6 6 6-6'}"/></svg></button>`;
  }
  function prepMtPanel(c){
    const m = prepMt(c), ago = iso=>{ const d = Math.round((Date.now() - Date.parse(iso || '')) / 864e5); return !isFinite(d) ? '' : d <= 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago'; };
    const id = enc=> escapeHtmlAttr(c.id + '|' + enc);
    const pill = { open: '<span class="pmt-pill new">New</span>', ack: '<span class="pmt-pill ack">Fix before chicks</span>', task: '<span class="pmt-pill task">Task given</span>', fixed: '<span class="pmt-pill ok">✓ Fixed</span>' };
    const card = ({ r, st })=>{
      const t = st === 'task' ? tasks.find(x=> x.id === r.linkedTaskId) : null;
      const line = t ? `<span class="pmt-m pmt-task">📅 ${escapeHtml(t.name)}${t.assignee ? ' · ' + escapeHtml(t.assignee) : ''}${t.date ? ' · ' + escapeHtml(prepFmt(t.date)) : ' · no day yet'}</span>`
        : st === 'ack' ? `<span class="pmt-m pmt-ackl">On Shed ${escapeHtml(c.shed)}'s checklist · counts as done when the report is fixed</span>`
        : st === 'fixed' ? `<span class="pmt-m">Fixed${r.resolvedBy ? ' by ' + escapeHtml(r.resolvedBy) : ''} ${escapeHtml(ago(r.resolvedAt))}</span>` : '';
      const acts = st === 'open' ? `<button type="button" class="pmt-b q" data-pmt-ign="${id(r.id)}">✕ Ignore</button><button type="button" class="pmt-b amb" data-pmt-ack="${id(r.id)}">✓ Acknowledge</button><button type="button" class="pmt-b pri" data-pmt-task="${escapeHtmlAttr(r.id)}">＋ Make a task</button>`
        : st === 'ack' ? `<button type="button" class="pmt-b pri" data-pmt-task="${escapeHtmlAttr(r.id)}">＋ Make a task</button><button type="button" class="pmt-b q" data-pmt-undo="${id(r.id)}">Undo</button>`
        : st === 'task' ? `<button type="button" class="pmt-b" data-pmt-opentask="${escapeHtmlAttr(r.linkedTaskId)}">Open task</button><button type="button" class="pmt-b q" data-pmt-ign="${id(r.id)}">Ignore</button>` : '';
      return `<div class="pmt-card ${st}"><span class="pmt-t"><b>${escapeHtml(rpTypeName(r))}</b>${r.urgent && st === 'open' ? '<span class="pmt-pill urg">Urgent</span>' : ''}${pill[st] || ''}</span>
        ${r.notes ? `<p>${escapeHtml(r.notes)}</p>` : ''}<span class="pmt-m">Reported${r.createdBy ? ' by ' + escapeHtml(r.createdBy) : ''} · ${escapeHtml(ago(r.createdAt))}${r.location ? ' · ' + escapeHtml(r.location) : ''}</span>${line}
        ${acts ? `<span class="pmt-acts">${acts}</span>` : ''}<button type="button" class="pmt-link" data-pmt-report="${id(r.id)}">See the report ›</button></div>`;
    };
    const shown = m.L.filter(x=> x.st !== 'ign');
    const ign = m.ign.length ? `<div class="pmt-ign"><span>Ignored for this prep:</span>${m.ign.map(({ r })=> `<span class="pmt-ig">${escapeHtml(rpTypeName(r))}<button type="button" data-pmt-undo="${id(r.id)}" title="Bring it back">Undo</button></span>`).join('')}</div>` : '';
    return `<div class="ptk-mt"><div class="pmt-h"><b>Open maintenance in Shed ${escapeHtml(c.shed)}</b><span>${c.nextPlacement ? 'Check these before the chicks come in on ' + escapeHtml(prepFmt(c.nextPlacement)) + '.' : 'Check these before the chicks come in.'}</span>
      <button type="button" class="pmt-link" data-pmt-all>Open Maintenance ›</button></div>${shown.length ? `<div class="pmt-grid">${shown.map(card).join('')}</div>` : '<p class="pmt-none">Nothing left to decide.</p>'}${ign}</div>`;
  }
  // "See the report" (c176): the report itself in a pop-up on top of Shed prep — photo, note, task, history — with this
  // shed's decision buttons; "Open in Maintenance" still goes to the full page
  let prepRpCur = null;   // { cid, rid }
  function openPrepReport(cid, rid){ prepRpCur = { cid, rid }; if(!prepRpFill()) return; markReportSeen(rid); $('#prepRpModal').classList.add('open'); }
  function prepRpFill(){
    const box = $('#prepRpBody'), c = prepRpCur && prepFind(prepRpCur.cid), r = prepRpCur && reports.find(x=> x.id === prepRpCur.rid);
    if(!c || !r){ $('#prepRpModal').classList.remove('open'); return false; }
    const sc = rpStatusClass(r), st = prepMtState(c, r), photo = rpPhoto(r), task = r.linkedTaskId ? tasks.find(t=> t.id === r.linkedTaskId) : null;
    const fmtWhen = iso=> iso ? fmtDateTime12(new Date(iso), { weekday:'short', month:'short', day:'numeric' }) : '';
    const id = escapeHtmlAttr(c.id + '|' + r.id);
    const pill = { open: '<span class="pmt-pill new">Not decided</span>', ack: '<span class="pmt-pill ack">Fix before chicks</span>', task: '<span class="pmt-pill task">Task given</span>', ign: '<span class="pmt-pill ig">Ignored for this prep</span>', fixed: '' }[st] || '';
    const acts = st === 'open' ? `<button type="button" class="pmt-b q" data-pmt-ign="${id}">✕ Ignore</button><button type="button" class="pmt-b amb" data-pmt-ack="${id}">✓ Acknowledge</button><button type="button" class="pmt-b pri" data-pmt-task="${escapeHtmlAttr(r.id)}">＋ Make a task</button>`
      : st === 'ack' ? `<button type="button" class="pmt-b pri" data-pmt-task="${escapeHtmlAttr(r.id)}">＋ Make a task</button><button type="button" class="pmt-b q" data-pmt-undo="${id}">Undo</button>`
      : st === 'task' ? `<button type="button" class="pmt-b" data-pmt-opentask="${escapeHtmlAttr(r.linkedTaskId)}">Open task</button><button type="button" class="pmt-b q" data-pmt-ign="${id}">Ignore</button>`
      : st === 'ign' ? `<button type="button" class="pmt-b q" data-pmt-undo="${id}">Undo ignore</button>` : '';
    const blk = (lbl, txt)=> `<div class="rpd-block"><span class="rpd-lbl">${lbl}</span><div class="rpd-note">${escapeHtml(txt)}</div></div>`;
    box.innerHTML = `<div class="pmt-rpm-top"><span class="rp-st st-${sc}">${sc === 'resolved' ? 'Fixed' : escapeHtml(RP_STATUS_LABEL[r.status] || 'Open')}</span>${r.urgent && sc !== 'resolved' ? '<span class="rp-tag urgent">Urgent</span>' : ''}${pill}</div>
      <h3 class="rpd-type">${escapeHtml(rpTypeName(r))}</h3>
      <div class="rpd-sub">${escapeHtml([reportPlace(r), r.createdBy ? 'reported by ' + r.createdBy : '', fmtWhen(r.createdAt)].filter(Boolean).join(' · '))}</div>
      ${photo ? `<a class="rpd-photo" target="_blank" rel="noopener" title="Open full size"><img alt="Report photo"><span class="rpd-photo-note" hidden>Photo not available yet — it uploads when the worker's phone has signal.</span></a>` : ''}
      ${r.notes ? blk("Worker's note", r.notes) : ''}
      ${task ? `<div class="rpd-block"><span class="rpd-lbl">Task</span><div class="rpd-note"><b>${escapeHtml(task.name)}</b><br><span class="rpd-sub">${escapeHtml([task.status === 'done' ? 'Done' : task.date ? formatFull(task.date) : 'In the Backlog, no day yet', (task.assignees || []).join(', ') || 'no one yet'].join(' · '))}</span></div></div>` : ''}
      ${r.resolutionNotes ? blk('What fixed it', r.resolutionNotes) : ''}
      ${r.managerNotes ? blk('Manager notes', r.managerNotes) : ''}
      <div class="rpd-block"><span class="rpd-lbl">History</span><div class="rpd-hist">${rpdHistHtml(r, task, sc, fmtWhen)}</div></div>
      <div class="pmt-rpm-dec"><span class="rpd-lbl">Shed ${escapeHtml(c.shed)}'s prep</span>${st === 'fixed' ? `<span class="pmt-rpm-ok">✓ Fixed — nothing to decide.</span>` : st === 'ack' ? '<span class="pmt-rpm-tx">On the checklist · counts as done when the report is fixed.</span>' : ''}${acts ? `<span class="pmt-acts">${acts}</span>` : ''}</div>
      <div class="prep-tm-btns"><button type="button" class="btn-ghost" data-pmt-full="${escapeHtmlAttr(r.id)}">Open in Maintenance ›</button><button type="button" class="btn-app" data-prep-close>Close</button></div>`;
    box.querySelector('.btn-app[data-prep-close]').addEventListener('click', ()=> $('#prepRpModal').classList.remove('open'));
    if(photo){
      const a = box.querySelector('.rpd-photo'), img = a.querySelector('img'), note = a.querySelector('.rpd-photo-note');
      a.href = photo;
      img.onerror = ()=>{ if(!(r.photoUrls || []).length){ a.remove(); return; } img.hidden = true; note.hidden = false; a.removeAttribute('href'); };
      img.src = photo;
    }
    return true;
  }
  function prepTrackHtml(sheds){
    const byNum = (a, b)=> String(a).localeCompare(String(b), undefined, { numeric:true });
    sheds = sheds.slice().sort(byNum);   // shed order, every shed in its place (2026-10-29)
    const list = sheds.map(sh=> prepActiveFor(sh)).filter(Boolean);
    const today = dateKey(new Date());
    const birds = sheds.filter(sh=> !prepActiveFor(sh)).map(sh=> ({ sh, run: prepShedRun(sh) })).filter(x=> x.run);
    if(!list.length && !birds.length) return `<div class="ptk-empty"><b>No shed is being prepared</b><span>A checklist starts by itself on a shed's clean-out day — or start one early from Checklist.</span></div>`;
    const secs = prepMaster().map(S=> S.t), cols = `--ptk-n:${Math.max(1, secs.length)};grid-template-columns:var(--ptk-shed) repeat(${Math.max(1, secs.length)},minmax(0,1fr)) var(--ptk-mt) var(--ptk-pct) var(--ptk-place)`;
    const head = `<div class="ptk-row ptk-head" style="${cols}" aria-hidden="true"><span>Shed</span>${secs.map((t, i)=> `<span title="${escapeHtmlAttr(t)}">${i + 1} · ${escapeHtml(t)}</span>`).join('')}<span>Maintenance</span><span class="r">Done</span><span class="r">Placement</span></div>`;
    // Marked ready (2026-10-29): the shed moves on to the next batch — one line, waiting for chicks; ✓ Ready reopens it
    const readyOf = c=>{ const n = prepDaysTo(c.nextPlacement), nb = prepNextBatchOf(c);
      return `<div class="ptk-row birds nextb"><span class="ptk-sh"><b>Shed ${escapeHtml(c.shed)}</b><small>Ready for chicks</small></span><span class="ptk-bt">${nb ? '#' + escapeHtml(String(nb)) + ' · ' : 'Next batch · '}${c.nextPlacement ? 'chicks ' + escapeHtml(prepFmt(c.nextPlacement)) + (n != null && n >= 0 ? ' · ' + (n === 0 ? 'today' : 'in ' + n + (n === 1 ? ' day' : ' days')) : '') : 'no chicks date yet'}${c.readyBy ? ' · signed off by ' + escapeHtml(c.readyBy) : ''}</span><span class="ptk-pl"><button type="button" class="ptk-rdy ok" data-prep-unready="${escapeHtmlAttr(c.id)}" title="Signed off by mistake? Click to reopen the checklist">✓ Ready</button></span></div>${(()=>{ const a = prepAfterOpen(c); if(!a.length) return '';
      return `<div class="ptk-after">${a.map(x=>{ const f = prepUnitFlags(c, x.u), tk = x.u.taskId ? tasks.find(t=> t.id === x.u.taskId) : null;
        const cls = f.late ? 'late' : f.today ? 'today' : f.noday ? 'noday' : tk ? 'task' : '';
        const when = f.late ? 'was due ' + prepFmt(tk.date) : tk ? prepFmt(tk.date) : f.noday ? 'chicks are in — give it a day' : 'after the chicks arrive';
        return `<button type="button" class="ptk-aj ${cls}" data-prep-tick="${escapeHtmlAttr(c.id + '|' + x.u.id)}" title="${escapeHtmlAttr('Tick ' + x.u.t + ' in Shed ' + c.shed)}"><span class="ptk-ab" aria-hidden="true"></span><b>${escapeHtml(x.u.t)}</b><small>${escapeHtml(when)}</small></button>`; }).join('')}<span class="ptk-an">After placement · Shed ${escapeHtml(c.shed)}'s checklist closes when these are done</span></div>`; })()}`; };
    const rowOf = c=>{
      const p = prepProgress(c), st = prepTrackStatus(c), n = prepDaysTo(c.nextPlacement);
      const info = secs.map(t=> prepSecInfo(prepSecOf(c, t)));
      const k = info.findIndex(i=> !i.all);
      const now = c.status === 'ready' ? 'Ready for chicks' : !p.done ? 'Waiting to start' : k < 0 ? 'All jobs done' : 'Now: ' + secs[k];
      const bars = info.map((i, x)=> { const pct = i.total ? Math.round(i.done / i.total * 100) : 0;
        return `<span class="ptk-st"><span class="ptk-bar" title="${escapeHtmlAttr(secs[x] + ' · ' + i.done + '/' + i.total)}"><i class="${i.all ? 'd' : ''}" style="width:${pct}%"></i></span><small><em class="ptk-sn">${escapeHtml(secs[x])} · </em>${i.all ? '✓ ' : ''}${i.done}/${i.total}</small></span>`; }).join('');
      const place = c.nextPlacement ? `${escapeHtml(prepFmt(c.nextPlacement))}${n != null && n >= 0 ? ' · ' + (n === 0 ? 'today' : n + (n === 1 ? ' day' : ' days')) : ''}` : 'No date yet';
      const rdy = c.status === 'ready' ? `<button type="button" class="ptk-rdy ok" data-prep-unready="${escapeHtmlAttr(c.id)}" title="${escapeHtmlAttr('Ready' + (c.readyBy ? ' — signed off by ' + c.readyBy : '') + '. Click to reopen')}">✓ Ready</button>` : `<button type="button" class="ptk-rdy" data-prep-ready="${escapeHtmlAttr(c.id)}" title="Sign Shed ${escapeHtmlAttr(c.shed)} off: ready for placement">Ready for placement</button>`;
      return `<div role="button" tabindex="0" class="ptk-row ${c.status === 'ready' ? 'is-ready' : ''}" style="${cols}" data-ptk-open="${escapeHtmlAttr(c.shed)}" title="Open Shed ${escapeHtmlAttr(c.shed)}'s checklist">
        <span class="ptk-sh"><b>Shed ${escapeHtml(c.shed)}</b><small>${escapeHtml(now)}</small></span>${bars}
        <span class="ptk-mtcell">${prepMtChip(c)}</span><b class="ptk-pct">${p.total ? Math.round(p.done / p.total * 100) : 0}%</b>
        <span class="ptk-pl"><b>${place}</b><span class="ptk-pl2">${c.status === 'ready' ? '' : `<span class="ptk-chip ${st.cls}">${escapeHtml(st.t)}</span>`}${rdy}</span></span></div>`;
    };
    const birdOf = x=> `<div class="ptk-row birds"><span class="ptk-sh"><b>Shed ${escapeHtml(x.sh)}</b></span><span class="ptk-bt">Birds in · prep starts by itself on the clean-out day</span><span class="ptk-pl"><b>#${escapeHtml(String(x.run.batch))} · Day ${mlogDaysBetween(x.run.placement, today)}</b></span></div>`;
    const rowsAll = sheds.map(sh=>{ const c = prepActiveFor(sh); if(c) return c.status === 'ready' ? readyOf(c) : rowOf(c) + (prepMtOpen.has(String(c.shed)) && prepMt(c).L.length ? prepMtPanel(c) : ''); const b = birds.find(x=> x.sh === sh); return b ? birdOf(b) : ''; }).join('');
    return `<div class="ptk-legend" aria-hidden="true"><span><i class="d"></i>Done</span><span><i class="p"></i>In progress</span><span><i></i>Not started</span></div><div class="ptk-tab">${head}${rowsAll}</div>`;
  }
  function renderPrepBoard(){
    const box = $('#prepMain'); if(!box) return;
    if(reconcileShedPrep()) persist();
    const sheds = prepShedList();
    if(prepOnlyShed && !sheds.includes(prepOnlyShed)) prepOnlyShed = null;
    const active = sheds.filter(sh=> prepActiveFor(sh)), others = sheds.filter(sh=> !prepActiveFor(sh));
    const list = active.map(sh=> prepActiveFor(sh));
    const open = prepOpenList().length, ready = list.filter(c=> c.status === 'ready').length;
    const running = others.filter(sh=> prepShedRun(sh)).length;
    $('#mlogSub').textContent = [ghFarmName, `${open} preparing · ${ready} ready · ${running} running`].filter(Boolean).join(' · ');
    // summary
    let done = 0, total = 0, late = 0, week = 0; list.forEach(c=>{ const p = prepProgress(c); done += p.done; total += p.total; prepUnits(c).forEach(x=>{ const f = prepUnitFlags(c, x.u); if(f.late) late++; if(f.week) week++; }); });
    const firstChicks = list.map(c=> c.nextPlacement).filter(Boolean).sort()[0];
    const toFirst = firstChicks ? Math.round((toDateObj(firstChicks) - toDateObj(dateKey(new Date()))) / 86400000) : null;
    const sum = list.length ? `<div class="prep-sum2"><div><h3>${(()=>{ const pl = list.filter(c=> c.status !== 'ready'); return !pl.length ? (list.length === 1 ? `Shed ${escapeHtml(list[0].shed)} is` : 'Every shed is') + ' ready for chicks' : (pl.length === 1 ? `Shed ${escapeHtml(pl[0].shed)} is` : pl.length + ' sheds are') + ' being prepared'; })()}</h3><span>${firstChicks ? 'First chicks ' + escapeHtml(prepFmt(firstChicks)) : 'Chicks dates come from the next batch'}</span></div>
        <div class="prep-sum2-st"><div><b>${done}/${total}</b><small>jobs done</small></div>${toFirst != null ? `<div><b>${toFirst} d</b><small>to first chicks</small></div>` : ''}<div><b class="${late ? 'bad' : ''}">${late}</b><small>overdue</small></div><div><b>${week}</b><small>due this week</small></div>${(()=>{ let o = 0, a = 0; list.filter(c=> c.status !== 'ready').forEach(c=>{ const m = prepMt(c); o += m.open.length; a += m.ack.length; }); return o + a ? `<div><b class="${o ? 'bad' : ''}">${o + a}</b><small>maintenance open</small></div>` : ''; })()}<div><b>${ready} of ${list.length}</b><small>ready</small></div></div></div>` : '';
    const F = [['all','All jobs'],['todo','To do'],['late','Overdue' + (late ? ' · ' + late : '')],['week','This week'],['task','Has a task']];
    const allF = prepMaster().every(S=> prepSecFold.has(prepNorm(S.t)));
    const foldAll = `<button type="button" class="prep-foldall pl-foldall" data-pl-foldall="${allF ? '0' : '1'}" title="${allF ? 'Unfold all sections' : 'Fold all sections'}" aria-label="${allF ? 'Unfold all sections' : 'Fold all sections'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${allF ? 'm7 15 5 5 5-5M7 9l5-5 5 5' : 'm7 20 5-5 5 5M7 4l5 5 5-5'}"/></svg></button>`;
    const only = prepOnlyShed ? `<button type="button" class="prep-f on pl-only" data-pl-only="" title="Show every shed again">Shed ${escapeHtml(prepOnlyShed)} only ✕</button>` : '';
    const sw = `<div class="ptk-sw" role="tablist" aria-label="Shed prep view">${[['progress','Progress'],['checklist','Checklist']].map(([k, l])=> `<button type="button" role="tab" class="${prepTrack === k ? 'on' : ''}" aria-selected="${prepTrack === k}" data-ptk-view="${k}">${l}</button>`).join('')}</div>`;
    if(prepTrack === 'progress'){ box.innerHTML = sum + `<div class="prep-bar2">${sw}</div>` + prepTrackHtml(sheds); box.classList.remove('pl-mode'); return; }
    const bar = `<div class="prep-bar2">${sw}<div class="prep-fl">${F.map(([k,l])=> `<button type="button" class="prep-f${prepFilter === k ? ' on' : ''}" data-prep-f="${k}">${l}</button>`).join('')}${only}</div><span class="prep-bar-sp"></span>${foldAll}</div>`;
    box.innerHTML = sum + bar + prepListHtml(sheds); box.classList.add('pl-mode');
    prepListSort(box);
    if(prepAddAgain){ const k = prepAddAgain; prepAddAgain = null; const btn = box.querySelector(`[data-pl-addjob="${CSS.escape(k)}"]`); if(btn) plStartAddJob(btn); }
  }
  // drag ⋮⋮ to move a job inside its section, or a whole section
  function prepListSort(box){
    prepSortables.forEach(x=>{ try{ x.destroy(); }catch(e){} }); prepSortables = [];
    if(typeof Sortable === 'undefined') return;
    const tab = box.querySelector('.pl-tab'); if(!tab) return;
    // hold a section's row (not its name or buttons) to move the whole section; hold a job's name cell to move the job
    prepSortables.push(Sortable.create(tab, Object.assign({}, HOLD_DRAG, { draggable:'tbody.pl-sec', handle:'.pl-sech td.pl-job', filter:'button, input, [data-pl-rensec]', preventOnFilter:false, animation:150, forceFallback:true, fallbackOnBody:true, ghostClass:'prep-ghost',
      onEnd: ()=>{ const order = [...tab.querySelectorAll('tbody.pl-sec')].map(b=> prepNorm(b.dataset.plSec)); const m = prepMaster();
        m.sort((a, b)=> order.indexOf(prepNorm(a.t)) - order.indexOf(prepNorm(b.t))); prepSaveMaster(m); prepStructDone(); } })));
    tab.querySelectorAll('tbody.pl-sec').forEach(tb=>{
      prepSortables.push(Sortable.create(tb, Object.assign({}, HOLD_DRAG, { draggable:'tr.pl-row', handle:'.pl-row td.pl-job', filter:'button, input, [data-pl-renjob]', preventOnFilter:false, animation:150, forceFallback:true, fallbackOnBody:true, ghostClass:'prep-ghost',
        onEnd: ()=>{ const secT = tb.dataset.plSec, m = prepMaster(), S = prepMasterSec(m, secT); if(!S) return;
          const order = [...tb.querySelectorAll('tr.pl-row')].map(r=> prepNorm(r.dataset.plJob.split('|').slice(1).join('|')));
          S.items.sort((a, b)=> order.indexOf(prepNorm(a)) - order.indexOf(prepNorm(b))); prepSaveMaster(m); prepStructDone(); } })));
    });
  }
  // inline add and rename, like ＋ Add task
  function plStartAddJob(btn){
    const secT = btn.dataset.plAddjob;
    const inp = document.createElement('input'); inp.type = 'text'; inp.className = 'pl-addin'; inp.maxLength = 100; inp.placeholder = 'Type the job and press Enter'; inp.setAttribute('aria-label', 'New job in ' + secT);
    btn.replaceWith(inp); inp.focus();
    let done = false;
    inp.addEventListener('keydown', (e)=>{
      if(e.key === 'Enter'){ e.preventDefault(); const v = inp.value; if(!v.trim()) return; done = true; prepAddAgain = secT; if(!prepAddJob(secT, v)){ prepAddAgain = null; done = false; } }
      else if(e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); done = true; renderAll(); }
    });
    inp.addEventListener('blur', ()=>{ if(done) return; done = true; if(inp.value.trim()) prepAddJob(secT, inp.value); else renderAll(); });
  }
  function plStartRename(el, save){
    const inp = document.createElement('input'); inp.type = 'text'; inp.className = 'pl-renin'; inp.maxLength = 100; inp.value = el.textContent; inp.setAttribute('aria-label', 'New name');
    el.replaceWith(inp); inp.focus(); inp.select();
    let done = false;
    const finish = ok=>{ if(done) return; done = true; if(ok && inp.value.trim() && inp.value.trim() !== el.textContent) save(inp.value); else renderAll(); };
    inp.addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); finish(true); } else if(e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); finish(false); } });
    inp.addEventListener('blur', ()=> finish(true));
  }
  // small menus (shed, job, cell, section)
  function plCloseMenu(){ const m = document.getElementById('plMenu'); if(m) m.remove(); BODY.querySelectorAll('.pl-menu-on').forEach(x=> x.classList.remove('pl-menu-on')); }
  // One line-icon set for the Shed prep / Routine menus (was ✓ ☑ 📝 glyphs and emoji of different sizes, 2026-10-26)
  const PL_IC = { '✓':'<path d="M5 12.5l4.5 4.5L19 7"/>', '☑':'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    '📝':'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>', '✎':'<path d="M4 20h4L19 9l-4-4L4 16v4z"/>',
    '＋':'<path d="M12 5v14M5 12h14"/>', '✕':'<path d="M6 6l12 12M18 6L6 18"/>', '↺':'<path d="M4 4v6h6"/><path d="M20 13a8 8 0 1 1-2.6-6.4"/>',
    '↧':'<path d="M4 5h16l-6 7v6l-4 2v-8z"/>', '↓':'<path d="M12 5v14M6 13l6 6 6-6"/>', '↑':'<path d="M12 19V5M6 11l6-6 6 6"/>',
    '📅':'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>', '☰':'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    '▣':'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9h16"/>' };
  function plIc(ic){ return PL_IC[ic] ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PL_IC[ic]}</svg>` : escapeHtml(ic || ''); }
  function plMenu(anchor, title, sub, items){
    plCloseMenu();
    const m = document.createElement('div'); m.id = 'plMenu'; m.className = 'pl-menu'; m.setAttribute('role', 'menu');
    m.innerHTML = `<div class="pl-mh"><b>${escapeHtml(title)}</b>${sub ? `<small>${escapeHtml(sub)}</small>` : ''}</div>` + items.map((it, i)=> it === '-' ? '<hr>' : it.info ? `<div class="pl-mi info"><span class="pl-mic">${plIc(it.ic)}</span>${escapeHtml(it.label)}</div>` : `<button type="button" role="menuitem" class="pl-mi${it.danger ? ' dan' : ''}" data-i="${i}"${it.disabled ? ' disabled' : ''}><span class="pl-mic">${plIc(it.ic)}</span><span>${escapeHtml(it.label)}</span>${it.note ? `<em>${escapeHtml(it.note)}</em>` : ''}</button>`).join('');
    BODY.appendChild(m); anchor.classList.add('pl-menu-on');
    const r = anchor.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    const o = cwOff(); let x = Math.min(Math.max(8, r.left - o.left), cwVW() - w - 8), y = r.bottom - o.top + 6; if(y + h > cwVH() - 8) y = Math.max(8, r.top - o.top - h - 6);
    m.style.left = x + 'px'; m.style.top = y + 'px';
    m.addEventListener('click', (e)=>{ const b = e.target.closest('[data-i]'); if(!b || b.disabled) return; const it = items[+b.dataset.i]; plCloseMenu(); it.act(); });
    const first = m.querySelector('button.pl-mi:not([disabled])'); if(first) first.focus({ preventScroll:true });
  }
  document.addEventListener('pointerdown', (e)=>{ const m = document.getElementById('plMenu'); if(m && !m.contains(e.target) && !e.target.closest('.pl-menu-on')) plCloseMenu(); }, true);
  document.addEventListener('keydown', (e)=>{ if(e.key === 'Escape' && document.getElementById('plMenu')){ e.stopPropagation(); plCloseMenu(); } }, true);
  window.addEventListener('resize', plCloseMenu);
  // the same date/task window, for one job in every shed (or a section in every shed)
  function prepJobTargets(secT, jobT, forTask){
    return prepLiveLists().map(c=> ({ c, u: prepUnitByName(c, secT, jobT) })).filter(x=> x.u && !x.u.done && !(forTask && x.u.taskId)).map(x=> ({ cid: x.c.id, id: x.u.id }));
  }
  function prepOpenMulti(list, kind){
    if(!list.length){ showToast('Nothing open to date — every shed has done it already.'); return; }
    prepTaskKindLast = kind; openPrepTaskModal(list[0].cid, list[0].id); prepTaskKind = kind;
    prepTaskFor.multi = list.slice(1); prepSyncTaskModal();
    const n = list.length; if(n > 1) $('#prepTaskLab').textContent = `🧹 ${n} sheds · Preparation`;
  }
  function plClick(e){
    const g = sel=> e.target.closest(sel); let b;
    if((b = g('[data-pl-pick]'))){ const id = b.dataset.plPick; if(prepPick.sel.has(id)) prepPick.sel.delete(id); else prepPick.sel.add(id); keepScroll(renderPrepBoard); return true; }
    if((b = g('[data-pl-sectask]'))){ const v = b.dataset.plSectask, i = v.indexOf('|'); prepMakeSectionTask(v.slice(0, i), v.slice(i + 1)); return true; }
    if((b = g('[data-pl-opentask]'))){ openTaskDetailModal(b.dataset.plOpentask); return true; }
    if((b = g('[data-pl-picksec]'))){ const c = prepActiveFor(prepPick.shed), sec = c && prepSecOf(c, b.dataset.plPicksec); if(!sec) return true;
      const us = prepUnits({ sections:[sec] }).map(x=> x.u).filter(u=> !u.done && !u.taskId), all = us.every(u=> prepPick.sel.has(u.id));
      us.forEach(u=> all ? prepPick.sel.delete(u.id) : prepPick.sel.add(u.id)); keepScroll(renderPrepBoard); return true; }
    if(g('[data-pl-pickcancel]')){ prepPick = null; keepScroll(renderPrepBoard); return true; }
    if((b = g('[data-pl-pickmake]'))){ if(!prepPick.sel.size) return true; const c = prepActiveFor(prepPick.shed); if(c) openPrepBundleModal(c, [...prepPick.sel]); return true; }
    if(prepPick && g('[data-prep-tick]')) return true;   // while picking, taps don't tick
    if((b = g('[data-pl-fold]'))){ const k = prepNorm(b.dataset.plFold); if(prepSecFold.has(k)) prepSecFold.delete(k); else prepSecFold.add(k); prepSecFoldSave(); keepScroll(renderPrepBoard); return true; }
    if((b = g('[data-pl-foldall]'))){ if(b.dataset.plFoldall === '1') prepMaster().forEach(S=> prepSecFold.add(prepNorm(S.t))); else prepSecFold.clear(); prepSecFoldSave(); keepScroll(renderPrepBoard); return true; }
    if((b = g('[data-pl-only]'))){ prepOnlyShed = b.dataset.plOnly || null; keepScroll(renderPrepBoard); return true; }
    if((b = g('[data-pl-addjob]'))){ plStartAddJob(b); return true; }
    if((b = g('[data-pl-addsec]'))){ openPrepSecModal('__list'); return true; }
    if((b = g('[data-pl-renjob]'))){ const [s, j] = b.dataset.plRenjob.split('|'); plStartRename(b, v=> prepRenameJob(s, j, v)); return true; }
    if((b = g('[data-pl-rensec]'))){ const s = b.dataset.plRensec; plStartRename(b, v=> prepRenameSection(s, v)); return true; }
    if((b = g('[data-pl-secdate]'))){ const s = b.dataset.plSecdate; const t = prepLiveLists().map(c=> ({ c, sec: prepSecOf(c, s) })).filter(x=> x.sec);
      if(!t.length){ showToast('No shed is being prepared — dates go on a shed\'s jobs.'); return true; }
      openPrepSecDateModal(t[0].c.id, t[0].sec.id); prepTaskFor.multi = t.slice(1).map(x=> ({ cid: x.c.id, id: x.sec.id, sec: true }));
      if(t.length > 1) $('#prepTaskLab').textContent = `🧹 ${t.length} sheds · Preparation`; return true; }
    if((b = g('[data-pl-shmenu]'))){ const sh = b.dataset.plShmenu, c = prepActiveFor(sh);
      if(!c){ plMenu(b, `Shed ${sh}`, prepShedRun(sh) ? 'Birds in — the checklist starts on the clean-out day' : 'Empty', [
        { ic:'＋', label:'Start the checklist early', act: ()=> startPrepChecklist(sh, null) },
        { ic:'↧', label: prepOnlyShed === sh ? 'Show every shed' : 'Show only this shed', act: ()=>{ prepOnlyShed = prepOnlyShed === sh ? null : sh; keepScroll(renderPrepBoard); } }]); return true; }
      const pr = prepProgress(c), left = pr.total - pr.done;
      plMenu(b, `Shed ${sh}`, [c.closedAt ? 'Closed ' + prepFmt(c.closedAt) : 'Started early', c.nextPlacement ? 'chicks ' + prepFmt(c.nextPlacement) : ''].filter(Boolean).join(' · '), [
        c.status === 'ready' ? { ic:'↺', label:'Reopen', act: ()=> plAct('unready', c.id) }
          : { ic:'✓', label:'Ready for placement', note: prepBeforeOpen(c).length ? prepBeforeOpen(c).length + ' open' : '', act: ()=> plAct('ready', c.id) },
        { info:true, ic:'📅', label: c.nextPlacement ? 'Chicks ' + prepFmt(c.nextPlacement) : 'No chicks date yet — add the next batch' },
        { ic:'↧', label: prepOnlyShed === sh ? 'Show every shed' : 'Show only this shed', act: ()=>{ prepOnlyShed = prepOnlyShed === sh ? null : sh; keepScroll(renderPrepBoard); } },
        '-',
        { ic:'↺', label:'Clear this shed\'s ticks', danger:true, disabled: c.status === 'ready', act: ()=>{
          const us = prepUnits(c).filter(x=> x.u.done && !x.u.taskId); if(!us.length){ showToast('Nothing to clear.'); return; }
          if(!confirm(`Clear ${us.length} tick${us.length === 1 ? '' : 's'} in Shed ${sh}? Jobs on the task list keep their task.`)) return;
          us.forEach(({ u })=>{ u.done = false; delete u.doneBy; delete u.doneAt; }); addHistory('Shed preparation', `Shed ${sh}: ticks cleared`); persist(); renderAll(); } }]);
      return true; }
    if((b = g('[data-pl-note]'))){ const [cid, id] = b.dataset.plNote.split('|'); openPrepNote({ cid, id }); return true; }
    if((b = g('[data-pl-jnote]'))){ const [s2, j2] = b.dataset.plJnote.split('|'); openPrepNote({ sec: s2, job: j2 || null }); return true; }
    if((b = g('[data-pl-cellmenu]'))){ const [cid, id] = b.dataset.plCellmenu.split('|'); const c = prepFind(cid), u = c && prepUnit(c, id); if(!u) return true;
      const tk = u.taskId ? tasks.find(t=> t.id === u.taskId) : null;
      plMenu(b, `${u.t} · Shed ${c.shed}`, u.done ? 'Done' + (u.doneBy ? ' by ' + u.doneBy : '') : tk ? (tk.prep && tk.prep.bundle ? `In "${tk.name}" · ` : 'Task · ') + prepFmt(tk.date) : 'Not started', [
        { ic: u.done ? '↺' : '✓', label: u.skip ? 'Needed after all' : u.done ? 'Untick it' : 'Tick it', act: ()=> prepToggleUnit(cid, id) },
        ...(tk ? [{ ic:'▣', label:'Open the task', act: ()=>{ closeOverlays(); openTaskDetailModal(tk.id); } }] : (()=>{ const lst = !u.done && prepOpenTaskList(c);
          return lst ? [{ ic:'＋', label:`Add to "${lst.name}" (${prepFmt(lst.date)})`, act: ()=>{ const picked = prepUnits(c).filter(x=> x.u.id === id); if(!picked.length) return;
              const snap = captureUndo(), r = prepUpdateTaskList(lst, c, picked); offerUndo(`Task list "${lst.name}"`, snap, { quiet:true }); persist(); renderAll(); prepListToast(lst, r); } },
            ]
            : [{ ic:'☑', label:'Make a task', disabled: u.done, act: ()=> openPrepTaskModal(cid, id) }]; })()),
        u.done ? null : { ic:'⊘', label:'Not needed this batch', act: ()=>{ prepSkipUnit(c, u); persist(); renderAll(); showToast(`"${u.t}" not needed in Shed ${c.shed} this batch.`); } },
        { ic:'📝', label: u.note ? 'Edit the note' : `Note for Shed ${c.shed}…`, act: ()=> openPrepNote({ cid, id }) }].filter(Boolean));
      return true; }
    if((b = g('[data-pl-jobmenu]'))){ const [s, j] = b.dataset.plJobmenu.split('|'); const own = !j, jobT = own ? null : j;
      const m = prepMaster(), S = prepMasterSec(m, s), i = S && !own ? S.items.findIndex(x=> prepNorm(x) === prepNorm(j)) : -1;
      const open = prepJobTargets(s, jobT, false);
      plMenu(b, own ? s : j, 'Same job in every shed', [
        own ? null : { ic:'✎', label:'Rename', act: ()=>{ const el = BODY.querySelector(`[data-pl-renjob="${CSS.escape(s + '|' + j)}"]`); if(el) plStartRename(el, v=> prepRenameJob(s, j, v)); } },
        { ic:'⏱', label: prepIsAfterName(s, jobT) ? 'Move to Before placement' : 'Do after placement', note: prepIsAfterName(s, jobT) ? 'now after placement' : 'every shed', act: ()=>{ const on = !prepIsAfterName(s, jobT); prepSetAfter(s, jobT, on);
          addHistory('Shed preparation', `"${own ? s : j}" moved to ${on ? 'After' : 'Before'} placement`); persist(); renderAll();
          showToast(on ? `"${own ? s : j}" is done after placement — it stays open when a shed is signed off.` : `"${own ? s : j}" is done before placement again.`); } },
        { ic:'⊘', label:'Not needed this batch', note:'every shed', disabled: !open.length, act: ()=>{ let n = 0;
          prepShedList().map(sh=> prepActiveFor(sh)).filter(Boolean).forEach(c=>{ const u = prepUnitByName(c, s, jobT); if(u && !u.done){ prepSkipUnit(c, u); n++; } });
          persist(); renderAll(); showToast(`"${own ? s : j}" not needed this batch in ${n} shed${n === 1 ? '' : 's'}.`); } },
        { ic:'☑', label:'Make a task in every shed', note:'one per shed', disabled: !prepJobTargets(s, jobT, true).length, act: ()=> prepOpenMulti(prepJobTargets(s, jobT, true), 'task') },
        { ic:'📝', label: prepLiveLists().some(c=>{ const u = prepUnitByName(c, s, jobT); return u && u.jnote; }) ? 'Edit the note for every shed' : 'Note for every shed…', disabled: !prepLiveLists().some(c=> prepUnitByName(c, s, jobT)), act: ()=> openPrepNote({ sec: s, job: jobT }) },
        { ic:'✓', label:'Tick it in every shed', disabled: !open.length, act: ()=>{ let n = 0; prepLiveLists().forEach(c=>{ const u = prepUnitByName(c, s, jobT); if(u && !u.done){ if(u.taskId) toggleDone(u.taskId); else { u.done = true; u.doneBy = managerName() || 'Manager'; u.doneAt = new Date().toISOString(); } n++; } });
          addHistory('Shed preparation', `"${own ? s : j}" ticked in ${n} shed${n === 1 ? '' : 's'}`); persist(); renderAll(); showToast(`Ticked in ${n} shed${n === 1 ? '' : 's'}.`); } },
        own ? null : '-',
        own ? null : { ic:'↑', label:'Move up', disabled: i <= 0, act: ()=> prepMoveJob(s, j, -1) },
        own ? null : { ic:'↓', label:'Move down', disabled: i < 0 || i >= S.items.length - 1, act: ()=> prepMoveJob(s, j, 1) },
        own ? null : '-',
        own ? null : { ic:'✕', label:'Remove this job', danger:true, act: ()=> prepRemoveJob(s, j) }].filter(Boolean));
      return true; }
    if((b = g('[data-pl-secmenu]'))){ const s = b.dataset.plSecmenu, m = prepMaster(), i = m.findIndex(x=> prepNorm(x.t) === prepNorm(s));
      plMenu(b, s, 'Section · same in every shed', [
        { ic:'✎', label:'Rename', act: ()=>{ const el = BODY.querySelector(`[data-pl-rensec="${CSS.escape(s)}"]`); if(el) plStartRename(el, v=> prepRenameSection(s, v)); } },
        { ic:'＋', label:'Add a job', act: ()=>{ prepSecFold.delete(prepNorm(s)); prepSecFoldSave(); prepAddAgain = s; keepScroll(renderPrepBoard); } },
        '-',
        { ic:'↑', label:'Move up', disabled: i <= 0, act: ()=> prepMoveSection(s, -1) },
        { ic:'↓', label:'Move down', disabled: i < 0 || i >= m.length - 1, act: ()=> prepMoveSection(s, 1) },
        '-',
        { ic:'✕', label:'Delete this section', danger:true, act: ()=> prepRemoveSection(s) }]);
      return true; }
    return false;
  }
  // ── Sign-off (2026-11-11): Ready for placement needs every Before placement job done or marked not needed, and every
  // maintenance report on the shed decided — Ignore, or Acknowledge & make a task (a task linked to the report, on the
  // Maintenance board's Task route). After placement jobs are listed and stay open. Nothing is ticked for you any more.
  let prepSignCid = null;
  function openPrepSignOff(cid){ const c = prepFind(cid); if(!c) return; prepSignCid = cid; prepSignFill(); $('#prepSignModal').classList.add('open'); }
  function prepSignState(c){ const before = prepBeforeOpen(c), m = prepMt(c), reps = m.open.concat(m.ack), after = prepAfterOpen(c); return { before, reps, after, n: before.length + reps.length }; }
  function prepSignFill(){
    const c = prepFind(prepSignCid), box = $('#prepSignBody'); if(!c || !box) return;
    const st = prepSignState(c), a = escapeHtmlAttr, e = escapeHtml;
    const ago = iso=>{ const d = Math.round((Date.now() - Date.parse(iso || '')) / 864e5); return !isFinite(d) ? '' : d <= 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago'; };
    const n = prepDaysTo(c.nextPlacement);
    $('#prepSignTitle').textContent = `Shed ${c.shed} · Ready for placement`;
    const jobRow = x=> `<div class="psg-row"><div class="psg-tx"><b>${e(x.u.t)}</b><small>${e(x.u === x.sec ? 'Section' : x.sec.t)}</small></div><div class="psg-acts"><button type="button" class="pmt-b q" data-psg-skip="${a(x.u.id)}" title="Not needed this batch, e.g. curtains in summer">Not needed</button><button type="button" class="pmt-b pri" data-psg-done="${a(x.u.id)}" title="It's done — tick it">✓ Done</button></div></div>`;
    const repRow = ({ r })=> `<div class="psg-row"><div class="psg-tx"><b>${e(rpLabel(r))}${r.urgent ? ' <span class="pmt-pill new">Urgent</span>' : ''}</b><small>${e([r.createdBy ? 'Reported by ' + r.createdBy : 'Reported', ago(r.createdAt)].filter(Boolean).join(' · '))}${r.notes ? ' · ' + e(String(r.notes).slice(0, 80)) : ''}</small></div><div class="psg-acts"><button type="button" class="pmt-b q" data-psg-ign="${a(r.id)}" title="Not needed before chicks — the report stays open in Maintenance">Ignore</button><button type="button" class="pmt-b amb" data-psg-task="${a(r.id)}" title="Make a task for today from this report — it goes on the Maintenance board as a task">Acknowledge &amp; make a task</button></div></div>`;
    const doneRep = ({ r, st: k })=>{ const t = k === 'task' ? tasks.find(x=> x.id === r.linkedTaskId) : null;
      return `<div class="psg-row soft"><div class="psg-tx"><b>${e(rpLabel(r))}</b><small>${t ? 'Task "' + e(t.name) + '" · ' + e(prepFmt(t.date) || 'no day') : 'Not needed before chicks — stays open in Maintenance'}</small></div><span class="pmt-pill ${k === 'task' ? 'task' : 'ack'}">${k === 'task' ? 'Task made' : 'Ignored'}</span></div>`; };
    const decided = (()=>{ const m = prepMt(c); return m.task.concat(m.ign); })();
    const aftRow = x=>{ const tk = x.u.taskId ? tasks.find(t=> t.id === x.u.taskId) : null; return `<div class="psg-row soft"><div class="psg-tx"><b>${e(x.u.t)}</b><small>${tk ? 'Task ' + e(prepFmt(tk.date)) : 'No day yet — give it one when you plan placement'}</small></div><span class="psg-stay">Stays open</span></div>`; };
    box.innerHTML = `<p class="psg-lead">${c.nextPlacement ? `Chicks ${e(prepFmt(c.nextPlacement))}${n != null && n >= 0 ? ' · ' + (n === 0 ? 'today' : 'in ' + n + (n === 1 ? ' day' : ' days')) : ''}. ` : ''}Everything before placement must be done or marked not needed, and every maintenance report decided.</p>
      <section class="psg-sec"><h3>Jobs before placement <span>${st.before.length ? st.before.length + ' open' : '✓ all done'}</span></h3>${st.before.length ? st.before.map(jobRow).join('') : '<p class="psg-ok">Every job before placement is done.</p>'}</section>
      <section class="psg-sec"><h3>Maintenance reports · Shed ${e(c.shed)} <span>${st.reps.length ? st.reps.length + ' to decide' : '✓ none open'}</span></h3>${st.reps.length ? st.reps.map(repRow).join('') : decided.length ? '' : '<p class="psg-ok">No maintenance report waiting on this shed.</p>'}${decided.map(doneRep).join('')}</section>
      ${st.after.length ? `<section class="psg-sec"><h3>After placement <span>${st.after.length} stay${st.after.length === 1 ? 's' : ''} open</span></h3>${st.after.map(aftRow).join('')}</section>` : ''}
      <div class="psg-foot"><span class="${st.n ? 'psg-left' : 'psg-clear'}">${st.n ? st.n + ' thing' + (st.n === 1 ? '' : 's') + ' to sort out first' : '✓ All clear'}</span><button type="button" class="btn-ghost" data-psg-close>Cancel</button><button type="button" class="btn-app" data-psg-go${st.n ? ' disabled' : ''}>Ready for placement</button></div>`;
  }
  function prepReportQuickTask(c, r){
    if(r.linkedTaskId && tasks.some(t=> t.id === r.linkedTaskId)){ (c.mt || (c.mt = {}))[r.id] = 'ack'; return; }
    const t = addTask(`Fix ${rpTypeName(r)} — ${reportPlace(r)}`.slice(0, 60), null, dateKey(new Date()), { priority:'high', notes: `${r.createdBy ? 'Reported by ' + r.createdBy : 'From a report'}${r.notes ? '\n' + r.notes : ''}`.trim() });
    linkTaskToReport(t, r.id);
    (c.mt || (c.mt = {}))[r.id] = 'ack';
    prepHist(c, `Shed ${c.shed}: report "${rpLabel(r)}" acknowledged — task "${t.name}" made for today`);
    showToast(`Task made for today: "${t.name}" — it's on the Maintenance board.`);
  }
  function prepSignCommit(c){
    c.status = 'ready'; c.readyAt = new Date().toISOString(); c.readyBy = managerName() || 'Manager'; c.seen = true;
    const a = prepAfterOpen(c);
    addHistory('Shed preparation', `Shed ${c.shed} signed off — ready for placement${a.length ? ` (${a.length} after placement still open)` : ''}`);
    persist(); renderAll();
    showToast(`Shed ${c.shed} is ready for placement.${a.length ? ` ${a.map(x=> x.u.t).join(', ')} stay${a.length === 1 ? 's' : ''} open for after the chicks arrive.` : ''}`);
  }
  function prepSignClick(e){
    const g = sel=> e.target.closest(sel); let b; const c = prepFind(prepSignCid); if(!c) return;
    if(g('[data-psg-close]')){ $('#prepSignModal').classList.remove('open'); return; }
    if((b = g('[data-psg-done]'))){ const u = prepUnit(c, b.dataset.psgDone); if(u && !u.done) prepToggleUnit(c.id, u.id); prepSignFill(); return; }
    if((b = g('[data-psg-skip]'))){ const u = prepUnit(c, b.dataset.psgSkip); if(u && !u.done){ prepSkipUnit(c, u); persist(); renderAll(); } prepSignFill(); return; }
    if((b = g('[data-psg-ign]'))){ const r = (reports || []).find(x=> x.id === b.dataset.psgIgn); (c.mt || (c.mt = {}))[b.dataset.psgIgn] = 'ign';
      prepHist(c, `Shed ${c.shed}: report ${r ? '"' + rpLabel(r) + '" ' : ''}ignored for placement`); persist(); renderAll(); prepSignFill(); return; }
    if((b = g('[data-psg-task]'))){ const r = (reports || []).find(x=> x.id === b.dataset.psgTask); if(r){ prepReportQuickTask(c, r); persist(); renderAll(); } prepSignFill(); return; }
    if(g('[data-psg-go]')){ if(prepSignState(c).n){ prepSignFill(); return; } $('#prepSignModal').classList.remove('open'); prepSignCommit(c); }
  }
  function plAct(kind, cid){ const b = document.createElement('button'); b.dataset[kind === 'ready' ? 'prepReady' : 'prepUnready'] = cid; prepBoardClick({ target: b }); }
  function prepToggleUnit(cid, id){
    prepTickFx = cid + '|' + id; prepTickAt = Date.now(); setTimeout(applyPrepTickFx, 0); setTimeout(applyPrepTickFx, 120);
    const c = prepFind(cid), u = c && prepUnit(c, id); if(!u) return;
    const tk = u.taskId ? tasks.find(t=> t.id === u.taskId) : null;
    const sb = tk && tk.prep && tk.prep.bundle ? (tk.subs || []).find(x=> x.prepUid === u.id) : null;
    if(sb){ toggleSub(tk.id, sb.id); return; }   // a job inside a task with steps: tick its step (that ticks the job back)
    if(tk){ toggleDone(tk.id); }
    else { u.done = !u.done; if(u.done){ u.doneBy = managerName() || 'Manager'; u.doneAt = new Date().toISOString(); } else { delete u.doneBy; delete u.doneAt; delete u.skip; } addHistory('Shed preparation', `Shed ${c.shed}: "${u.t}" ${u.done ? 'done' : 'reopened'}`); }
    c.seen = true;
    persist(); renderAll();
  }
  // Note window: one shed (from a cell) or the job in every shed (from the job menu)
  let prepNoteFor = null, prepNoteScope = 'one';
  function prepNoteSecOf(c, u){ return (c.sections || []).find(sec=> sec === u || (sec.items || []).includes(u)); }
  function prepNoteTargets(){
    const f = prepNoteFor; if(!f) return { one:null, all:[] };
    let sec = f.sec, job = f.job, one = null;
    if(f.cid){ const c = prepFind(f.cid), u = c && prepUnit(c, f.id); if(!u) return { one:null, all:[] }; const S = prepNoteSecOf(c, u); sec = S.t; job = u === S ? null : u.t; one = { c, u }; }
    return { one, sec, job, all: prepLiveLists().map(c=> prepUnitByName(c, sec, job)).filter(Boolean) };
  }
  function openPrepNote(f){
    prepNoteFor = f; const T = prepNoteTargets();
    const ref = T.one ? T.one.u : T.all[0]; if(!ref) return;
    prepNoteScope = T.one ? (ref.jnote && !ref.note ? 'all' : 'one') : 'all';
    $('#prepNoteName').textContent = T.job || T.sec;
    $('#prepNoteSeg').hidden = !T.one;
    if(T.one) $('#prepNoteOne').textContent = `Shed ${T.one.c.shed} only`;
    prepNoteFill(); $('#prepNoteModal').classList.add('open');
    setTimeout(()=> $('#prepNoteText').focus(), 60);
  }
  function prepNoteFill(){
    const T = prepNoteTargets(), u = T.one ? T.one.u : (T.all.find(x=> x.jnote) || T.all[0]);
    const n = prepNoteScope === 'one' ? u.note : u.jnote, last = prepNoteScope === 'one' ? u.lastNote : (T.all.map(x=> x.lastJNote).find(Boolean));
    $('#prepNoteSub').textContent = prepNoteScope === 'one' ? `Shed ${T.one.c.shed}${T.one.c.batch ? ' · after batch ' + T.one.c.batch : ''}` : `Every shed being prepared (${T.all.length})`;
    BODY.querySelectorAll('#prepNoteSeg [data-pn-scope]').forEach(b=>{ const on = b.dataset.pnScope === prepNoteScope; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    $('#prepNoteText').value = n ? n.t : '';
    $('#prepNoteKeep').checked = n ? !!n.keep : false;
    $('#prepNoteDel').hidden = !n;
    const L = $('#prepNoteLast'); L.hidden = !last;
    if(last){ L.innerHTML = `<b>Last batch${last.batch ? ' (' + escapeHtml(last.batch) + ')' : ''}</b><span>${escapeHtml(last.t)}</span><small>${escapeHtml(last.by || '')}</small><button type="button" class="pn-use" id="prepNoteUse">Use it again</button>`;
      $('#prepNoteUse').onclick = ()=>{ $('#prepNoteText').value = last.t; $('#prepNoteKeep').checked = true; $('#prepNoteText').focus(); }; }
  }
  function savePrepNote(del){
    const T = prepNoteTargets(); if(!T.all.length && !T.one) return;
    const txt = del ? '' : String($('#prepNoteText').value || '').trim().slice(0, 300);
    const note = txt ? { t: txt, by: managerName() || 'Manager', at: new Date().toISOString(), keep: $('#prepNoteKeep').checked } : null;
    const where = prepNoteScope === 'one' ? 'Shed ' + T.one.c.shed : 'every shed';
    if(prepNoteScope === 'one'){ if(note) T.one.u.note = note; else delete T.one.u.note; delete T.one.u.lastNote; }
    else T.all.forEach(u=>{ if(note) u.jnote = Object.assign({}, note); else delete u.jnote; delete u.lastJNote; });
    addHistory('Shed preparation', note ? `Note on "${T.job || T.sec}" (${where}): ${txt}` : `Note removed from "${T.job || T.sec}" (${where})`);
    $('#prepNoteModal').classList.remove('open');
    reconcileShedPrep(); persist(); renderAll();
    showToast(note ? `Note saved for ${where}.` : 'Note deleted.');
  }
  // Who (2026-10-26): several people can share a shed prep task — chips like the task window, tap a name to add
  let prepWho = [];
  function prepWhoSet(v){ prepWho = String(v || '').split(',').map(x=> x.trim()).filter(Boolean); $('#prepTaskWho').value = ''; prepWhoRender(); }
  function prepWhoValue(){ const typed = $('#prepTaskWho').value.trim(); if(typed && !prepWho.some(n=> n.toLowerCase() === typed.toLowerCase())) prepWho.push(typed); $('#prepTaskWho').value = ''; return prepWho.slice(); }
  function prepWhoRender(){
    renderAssigneeChips('#prepWhoChips', prepWho);
    const taken = new Set(prepWho.map(n=> n.toLowerCase())), box = $('#prepWhoPicks'); if(!box) return;
    box.innerHTML = knownPeople().filter(n=> !taken.has(n.toLowerCase())).map(n=> `<button type="button" class="assignee-pick" data-prep-pick="${escapeHtmlAttr(n)}"><span class="ap-dot" style="background:${colorForAssignee(n)}"></span>${escapeHtml(n)}</button>`).join('');
  }
  function prepWhoAdd(name){ name = String(name || '').trim(); if(!name) return; if(!prepWho.some(n=> n.toLowerCase() === name.toLowerCase())) prepWho.push(name); $('#prepTaskWho').value = ''; prepWhoRender(); }
  function openPrepTaskModal(cid, id, separate){
    const c = prepFind(cid), u = c && prepUnit(c, id); if(!u) return;
    prepTaskFor = { cid, id, separate: !!separate }; prepTaskRep = false;
    prepTaskKind = 'task';   // always a task now (2026-10-24)
    $('#prepTaskTitle').textContent = 'Make a task';
    $('#prepTaskName').textContent = u.t; $('#prepTaskName').hidden = false;
    ['#prepTaskTitleK','#prepTaskTitleIn','#prepTaskPrevK','#prepTaskPrev'].forEach(x=> $(x).hidden = true);
    $('#prepTaskLab').textContent = `🧹 Shed ${c.shed} · Preparation`;
    $('#prepTaskDate').value = u.due || addDaysStr(dateKey(new Date()), 1);
    prepWhoSet(u.due ? (u.dueWho || '') : '');
    $('#prepTaskUndate').hidden = !u.due;
    try{ refreshAssigneeDatalist(); }catch(e){}
    prepSyncTaskModal(); prepListModalSetup(c);
    $('#prepTaskModal').classList.add('open');
  }
  // One tap per section and shed (2026-10-28, mockup M9P9KFQpGDfR7ZmZZ62GZm): every open job of that section becomes a
  // step of one task, "Shed 1 – Pre Cleaning", for the section's date (or today) and its people; a message offers the rest
  function prepMakeSectionTask(cid, secT){
    const c = prepFind(cid), sec = c && prepSecOf(c, secT); if(!sec) return;
    const picked = prepUnits(c).filter(x=> x.sec === sec && !x.u.done && !x.u.taskId);
    if(!picked.length){ showToast('Nothing open in this section.'); return; }
    const lst = prepOpenTaskList(c);
    if(lst){ const snap = captureUndo(), r = prepUpdateTaskList(lst, c, picked); offerUndo(`Task list "${lst.name}"`, snap, { quiet:true }); persist(); renderAll(); prepListToast(lst, r); return; }
    const snap = captureUndo(), today = dateKey(new Date());
    const date = sec.due && sec.due >= today ? sec.due : today;
    const who = sec.dueWho ? String(sec.dueWho).split(/\s*,\s*/).filter(Boolean) : [];
    const title = `Shed ${c.shed} – Preparation`;   // one card per shed: it collects every section (2026-11-11)
    const t = addTask(title, '🧹', date, { assignees: who, prep: { cid: c.id, uid: picked[0].u.id, uids: picked.map(x=> x.u.id), shed: c.shed, bundle: true, daily: false },
      subs: picked.map(x=> ({ id: uid(), t: x.u === x.sec ? x.sec.t : x.u.t, prepUid: x.u.id })) });
    picked.forEach(x=>{ x.u.taskId = t.id; x.u.taskDate = date; x.u.taskWho = who.join(', '); });
    prepHist(c, `Shed ${c.shed}: section "${sec.t}" made into the task "${title}" (${picked.length} step${picked.length === 1 ? '' : 's'})`);
    offerUndo(`Task "${title}"`, snap, { quiet:true });
    persist(); renderAll();
    prepActToast(`<b>${escapeHtml(title)}</b> · ${picked.length} step${picked.length === 1 ? '' : 's'}, ${date === today ? 'today' : escapeHtml(formatFull(date))}${who.length ? ' · ' + escapeHtml(who.join(', ')) : ''}`, t.id);
  }
  // One task list per shed (2026-11-01, mockup YU1GuiU41z8a2CxPFev2m2): a new job for a shed whose task list is still
  // on the planner goes onto that list — ticked steps come off (they stay done on the checklist), the new jobs go on,
  // same day and people. "Make a separate task" still makes a new card.
  function prepOpenTaskList(c){
    return c ? tasks.filter(t=> t.status !== 'done' && t.prep && t.prep.bundle && t.prep.cid === c.id).sort((a, b)=> (b.date || '').localeCompare(a.date || ''))[0] || null : null;
  }
  function prepUpdateTaskList(t, c, picked){
    const subs = t.subs || [], off = subs.filter(x=> x.done).length, who = (t.assignees || []).join(', ');
    t.subs = subs.filter(x=> !x.done).concat(picked.map(x=> ({ id: uid(), t: x.u === x.sec ? x.sec.t : x.u.t, sec: x.sec.t, prepUid: x.u.id })));
    t.prep.uids = t.subs.map(x=> x.prepUid).filter(Boolean); if(t.prep.uids.length) t.prep.uid = t.prep.uids[0];
    picked.forEach(x=>{ x.u.taskId = t.id; x.u.taskDate = t.date; x.u.taskWho = who; delete x.u.due; delete x.u.dueWho; });
    prepHist(c, `Shed ${c.shed}: "${t.name}" updated — ${picked.length} added${off ? `, ${off} done step${off === 1 ? '' : 's'} taken off` : ''}`);
    return { added: picked.length, off, total: t.subs.length };
  }
  function prepListToast(t, r){
    prepActToast(`<b>${escapeHtml(t.name)}</b> · +${r.added}${r.off ? `, ${r.off} done off` : ''} → ${r.total} step${r.total === 1 ? '' : 's'}, ${escapeHtml(formatFull(t.date))}`, t.id, 'Task list updated');
  }
  // the Make a task window: offer the shed's list when it has one
  function prepListModalSetup(c){
    const f = prepTaskFor, t = f && !f.multi && !f.separate ? prepOpenTaskList(c) : null;
    if(f) f.list = t ? t.id : null;
    const box = $('#prepTaskListBox');
    if(t){ const n = (t.subs || []).length, d = (t.subs || []).filter(x=> x.done).length, add = f.bundle ? f.bundle.length : 1;
      box.innerHTML = `<b>Shed ${escapeHtml(c.shed)} already has a task list on the planner</b><span>"${escapeHtml(t.name)}" · ${escapeHtml(formatFull(t.date))}${(t.assignees || []).length ? ' · ' + escapeHtml(t.assignees.join(', ')) : ''} · ${n} step${n === 1 ? '' : 's'}${d ? `, ${d} done` : ''}</span>`
        + `<ul><li>＋ Adds ${add === 1 ? 'this job' : add + ' jobs'} as ${add === 1 ? 'a step' : 'steps'}</li>${d ? `<li>− Takes off the ${d} ticked step${d === 1 ? '' : 's'} (they stay done on the checklist)</li>` : ''}<li>= ${n - d + add} step${n - d + add === 1 ? '' : 's'}, same day and people</li></ul><em>Day and people below are only for a separate task.</em>`; }
    box.hidden = !t; $('#prepTaskSep').hidden = true;   // no separate card any more: one prep card per shed (2026-11-11)
    if(t) $('#prepTaskSave').textContent = 'Update task list';
  }
  function prepActToast(html, taskId, lead){
    let el = $('#prepActToast');
    if(!el){ el = document.createElement('div'); el.id = 'prepActToast'; el.className = 'prep-act-toast'; el.setAttribute('role', 'status'); BODY.appendChild(el);
      el.addEventListener('click', (e)=>{ const b = e.target.closest('button'); if(!b) return; el.classList.remove('show');
        if(b.dataset.act === 'edit') openEditTaskModal(b.dataset.task); else if(b.dataset.act === 'undo') performUndo(); }); }
    el.innerHTML = `<span class="pat-msg">✓ ${lead || 'Task made'}: ${html}</span><button type="button" data-act="edit" data-task="${escapeHtmlAttr(taskId)}">Set day &amp; people</button><button type="button" data-act="undo" class="pat-undo">Undo</button>`;
    el.classList.add('show'); clearTimeout(prepActToast.tm); prepActToast.tm = setTimeout(()=> el.classList.remove('show'), 9000);
  }
  // several jobs from one shed → one task whose steps are the jobs, under their section names
  function openPrepBundleModal(c, ids){
    const picked = prepUnits(c).filter(x=> ids.includes(x.u.id));
    prepTaskFor = { cid: c.id, id: picked[0].u.id, bundle: picked.map(x=> x.u.id) }; prepTaskRep = false; prepTaskKind = 'task';
    $('#prepTaskTitle').textContent = 'Make a task';
    $('#prepTaskName').hidden = true;
    ['#prepTaskTitleK','#prepTaskTitleIn','#prepTaskPrevK','#prepTaskPrev'].forEach(x=> $(x).hidden = false);
    $('#prepTaskTitleIn').value = `Shed ${c.shed} – Preparation`;
    $('#prepTaskPrevK').textContent = `Checklist (${picked.length} job${picked.length === 1 ? '' : 's'})`;
    let last = null;
    $('#prepTaskPrev').innerHTML = picked.map(x=>{ const h = x.sec.id !== last ? `<div class="prep-tprev-h">${escapeHtml(x.sec.t)}</div>` : ''; last = x.sec.id; return h + `<div class="prep-tprev-i">${escapeHtml(x.u === x.sec ? x.sec.t : x.u.t)}</div>`; }).join('');
    $('#prepTaskLab').textContent = `🧹 Shed ${c.shed} · Preparation`;
    $('#prepTaskDate').value = addDaysStr(dateKey(new Date()), 1); prepWhoSet('');
    try{ refreshAssigneeDatalist(); }catch(e){}
    prepSyncTaskModal(); prepListModalSetup(c);
    $('#prepTaskModal').classList.add('open');
    setTimeout(()=> $('#prepTaskTitleIn').select(), 60);
  }
  function openPrepSecDateModal(cid, sid){
    const c = prepFind(cid), sec = c && (c.sections || []).find(x=> x.id === sid); if(!sec) return;
    const open = (sec.items || []).filter(u=> !u.done && !u.taskId);
    prepTaskFor = { cid, id: sid, sec: true }; prepTaskRep = false; prepTaskKind = 'date';
    $('#prepTaskTitle').textContent = 'Date this section';
    $('#prepTaskName').textContent = sec.t;
    $('#prepTaskLab').textContent = `🧹 Shed ${c.shed} · Preparation`;
    $('#prepTaskDate').value = sec.due || addDaysStr(dateKey(new Date()), 1);
    prepWhoSet(sec.due ? (sec.dueWho || '') : '');
    $('#prepTaskUndate').hidden = !sec.due;
    $('#prepSecApplyRow').hidden = !open.length;
    $('#prepSecApply').checked = true;
    $('#prepSecApplyTx').textContent = `Also put this date on its ${open.length} open item${open.length === 1 ? '' : 's'}`;
    prepSyncTaskModal();
    $('#prepTaskModal').classList.add('open');
  }
  function prepSyncTaskModal(){
    const v = $('#prepTaskDate').value, t0 = dateKey(new Date());
    BODY.querySelectorAll('#prepTaskDays [data-pday]').forEach(b=> b.classList.toggle('on', addDaysStr(t0, +b.dataset.pday) === v));
    BODY.querySelectorAll('#prepTaskRepeat [data-prep-rep]').forEach(b=> b.classList.toggle('on', (b.dataset.prepRep === '1') === prepTaskRep));
    const isTask = prepTaskKind === 'task';
    BODY.querySelectorAll('#prepTaskKind [data-prep-kind]').forEach(b=>{ const on = b.dataset.prepKind === prepTaskKind; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
    BODY.querySelectorAll('#prepTaskModal .prep-only-task').forEach(x=> x.hidden = !isTask);
    const forSec = !!(prepTaskFor && prepTaskFor.sec);
    BODY.querySelectorAll('#prepTaskModal .prep-not-sec').forEach(x=> x.hidden = forSec);
    if(!forSec){ $('#prepSecApplyRow').hidden = true; $('#prepTaskTitle').textContent = 'Make a task'; }
    BODY.querySelectorAll('#prepTaskModal .prep-not-sec').forEach(x=> x.hidden = true);   // no "How" any more: it's always a task
    $('#prepTaskWho').placeholder = 'Type a name or tap one below';
    $('#prepTaskSave').textContent = prepTaskFor && prepTaskFor.list && !prepTaskFor.separate ? 'Update task list' : 'Make task'; $('#prepTaskUndate').hidden = true;
    if(!(prepTaskFor && prepTaskFor.list)){ const b = $('#prepTaskListBox'); if(b) b.hidden = true; const sp = $('#prepTaskSep'); if(sp) sp.hidden = true; }
  }
  function savePrepTaskOne(quiet){
    const f = prepTaskFor; const c = f && prepFind(f.cid), u = c && prepUnit(c, f.id); if(!u) return;
    const date = $('#prepTaskDate').value || dateKey(new Date()), whoList = prepWhoValue(), who = whoList.join(', ');
    if(f.sec){
      const sec = (c.sections || []).find(x=> x.id === f.id); if(!sec) return;
      const apply = !$('#prepSecApplyRow').hidden && $('#prepSecApply').checked;
      let n = 0;
      sec.due = date; if(who) sec.dueWho = who; else delete sec.dueWho;
      if(apply) (sec.items || []).forEach(it=>{ if(it.done || it.taskId) return; it.due = date; if(who) it.dueWho = who; else delete it.dueWho; n++; });
      prepHist(c, `Shed ${c.shed}: section "${sec.t}" dated ${formatFull(date)}${n ? ` (and ${n} item${n === 1 ? '' : 's'})` : ''}`);
      if(!quiet){ $('#prepTaskModal').classList.remove('open'); prepTaskFor = null; }
      if(!quiet){ persist(); renderAll(); }
      if(!quiet) showToast(`Section dated ${formatFull(date)}${n ? ` — and its ${n} open item${n === 1 ? '' : 's'}` : ''}.`);
      return;
    }
    prepTaskKindLast = prepTaskKind;
    const lst = !prepTaskRep ? prepOpenTaskList(c) : null;   // one card per shed (2026-11-11): always this shed's own card
    if(lst){
      const ids = f.bundle || [f.id], picked = prepUnits(c).filter(x=> ids.includes(x.u.id) && !x.u.done && !x.u.taskId);
      $('#prepTaskModal').classList.remove('open'); prepTaskFor = null; prepPick = null;
      if(!picked.length){ renderAll(); return; }
      const snap = captureUndo(), r = prepUpdateTaskList(lst, c, picked);
      offerUndo(`Task list "${lst.name}"`, snap, { quiet:true }); persist(); renderAll(); prepListToast(lst, r);
      return;
    }
    if(f.bundle){
      const picked = prepUnits(c).filter(x=> f.bundle.includes(x.u.id) && !x.u.done && !x.u.taskId);
      if(!picked.length){ $('#prepTaskModal').classList.remove('open'); prepTaskFor = null; renderAll(); return; }
      const title = $('#prepTaskTitleIn').value.trim().replace(/\s+/g, ' ') || `Shed ${c.shed} – Preparation`;
      const t = addTask(title, '🧹', date, { assignees: whoList.slice(), prep: { cid: c.id, uid: picked[0].u.id, uids: picked.map(x=> x.u.id), shed: c.shed, bundle: true, daily: prepTaskRep },
        subs: picked.map(x=> ({ id: uid(), t: x.u === x.sec ? x.sec.t : x.u.t, sec: x.sec.t, prepUid: x.u.id })) });
      picked.forEach(x=>{ x.u.taskId = t.id; x.u.taskDate = date; x.u.taskWho = who; });
      prepHist(c, `Shed ${c.shed}: ${picked.length} jobs made into the task "${title}"`);
      $('#prepTaskModal').classList.remove('open'); prepTaskFor = null; prepPick = null;
      persist(); renderAll();
      showToast(`"${title}" added to ${formatFull(date)}${who ? ' for ' + who : ''} with ${picked.length} step${picked.length === 1 ? '' : 's'}.`);
      return;
    }
    if(prepTaskKind === 'date'){
      // date only: no task on the planner, just the date on the checklist item
      u.due = date; if(who) u.dueWho = who; else delete u.dueWho;
      prepHist(c, `Shed ${c.shed}: "${u.t}" dated ${formatFull(date)}${who ? ' for ' + who : ''}`);
      if(!quiet){ $('#prepTaskModal').classList.remove('open'); prepTaskFor = null; }
      if(!quiet){ persist(); renderAll(); }
      if(!quiet) showToast(`Dated ${formatFull(date)} on the checklist — no task added.`);
      return;
    }
    delete u.due; delete u.dueWho;
    if(!prepTaskRep){   // one card per shed (2026-11-11): a single job starts the shed's prep card as its first step
      const sec = prepNoteSecOf(c, u), title = `Shed ${c.shed} – Preparation`;
      const t = addTask(title, '🧹', date, { assignees: whoList.slice(), prep: { cid: c.id, uid: u.id, uids: [u.id], shed: c.shed, bundle: true, daily: false },
        subs: [Object.assign({ id: uid(), t: u.t, prepUid: u.id }, sec && sec !== u ? { sec: sec.t } : {})] });
      u.taskId = t.id; u.taskDate = date; u.taskWho = who;
      prepHist(c, `Shed ${c.shed}: "${u.t}" — prep card "${title}" made`);
      if(!quiet){ $('#prepTaskModal').classList.remove('open'); prepTaskFor = null; persist(); renderAll(); prepActToast(`<b>${escapeHtml(title)}</b> · ${escapeHtml(u.t)}, ${escapeHtml(formatFull(date))}${who ? ' · ' + escapeHtml(who) : ''}`, t.id); }
      return;
    }
    const t = addTask(u.t, null, date, { assignees: whoList.slice(), prep: { cid: c.id, uid: u.id, shed: c.shed, daily: prepTaskRep } });
    u.taskId = t.id; u.taskDate = date; u.taskWho = who;
    if(!quiet){ $('#prepTaskModal').classList.remove('open'); prepTaskFor = null; }
    if(!quiet){ persist(); renderAll(); }
    if(!quiet) showToast(`Added to ${formatFull(date)}${who ? ' for ' + who : ''} — labelled Shed ${c.shed} · Preparation.`);
  }
  function undatePrepItemOne(quiet){
    const f = prepTaskFor; const c = f && prepFind(f.cid), u = c && prepUnit(c, f.id); if(!u) return;
    if(f.sec){
      // the items that still carry the section's date lose it too (only when the tick-box is on)
      const old = u.due, apply = !$('#prepSecApplyRow').hidden && $('#prepSecApply').checked;
      if(apply) (u.items || []).forEach(it=>{ if(!it.taskId && it.due === old){ delete it.due; delete it.dueWho; } });
      delete u.due; delete u.dueWho;
      prepHist(c, `Shed ${c.shed}: date removed from section "${u.t}"`);
      if(!quiet){ $('#prepTaskModal').classList.remove('open'); prepTaskFor = null; }
      if(!quiet){ persist(); renderAll(); } if(!quiet) showToast('Section date removed.');
      return;
    }
    delete u.due; delete u.dueWho;
    prepHist(c, `Shed ${c.shed}: date removed from "${u.t}"`);
    if(!quiet){ $('#prepTaskModal').classList.remove('open'); prepTaskFor = null; }
    if(!quiet){ persist(); renderAll(); } if(!quiet) showToast('Date removed.');
  }
  // one job (or section) in several sheds at once: the others first, quietly, then the one the window was opened for
  function prepEachTarget(fn){ const f = prepTaskFor; if(!f) return; const more = f.multi || [];
    more.forEach(x=>{ prepTaskFor = Object.assign({}, f, x, { multi: null }); fn(true); });
    prepTaskFor = Object.assign({}, f, { multi: null }); fn(false);
    if(more.length) showToast(`Done for ${more.length + 1} sheds.`); }
  function savePrepTask(){ prepEachTarget(savePrepTaskOne); }
  function undatePrepItem(){ prepEachTarget(undatePrepItemOne); }

  // Shed preparation has its own menu item (Prep); its badge counts the sheds being prepared
  function renderPrepPill(){
    const n = prepOpenList().length;
    const old = $('#prepBanner'); if(old) old.remove();
    const bd = $('#arPrepBadge'); if(bd){ bd.hidden = !n; bd.textContent = n; }
  }
  function mlogIsOpen(){ return $('#mlogPage').classList.contains('open'); }
  function mlogNorm(s){ return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase(); }
  function mlogDaysBetween(a, b){ return Math.round((toDateObj(b) - toDateObj(a)) / 86400000); }
  function mlogEvery(m){ const n = parseInt(m.every, 10); return n > 0 ? n : 7; }
  function mlogIcon(m){ return m.icon || guessIcon(m.name); }
  function mlogAgo(n){ return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : `${n} days ago`; }
  function mlogDoneDates(m){
    const n = mlogNorm(m.name), today = dateKey(new Date()), set = new Set();
    tasks.concat(archivedTasks).forEach(t=>{ if(t.status === 'done' && t.date && t.date <= today && mlogNorm(t.name) === n) set.add(t.date); });
    return [...set].sort();
  }
  function mlogStatus(m, dates){
    // Shed closed: the job is reset until the next placement, then counts again from that day
    if(m.resetAt){
      const today = dateKey(new Date());
      if(!m.resumeOn || today < m.resumeOn) return { key:'reset', since:null, last:null, resumeOn:m.resumeOn || null };
      const after = dates.filter(d=> d >= m.resumeOn), last = after.length ? after[after.length - 1] : null;
      const since = mlogDaysBetween(last || m.resumeOn, today), every = mlogEvery(m);
      const warnAt = every <= 2 ? every : every - Math.max(1, Math.round(every * 0.25));
      return { key: since > every ? 'over' : (since >= warnAt ? 'soon' : (last ? 'ok' : 'none')), since: last ? since : null, last };
    }
    if(!dates.length) return { key:'none', since:null, last:null };
    const last = dates[dates.length - 1];
    const since = mlogDaysBetween(last, dateKey(new Date()));
    const every = mlogEvery(m);
    const warnAt = every <= 2 ? every : every - Math.max(1, Math.round(every * 0.25));
    return { key: since > every ? 'over' : (since >= warnAt ? 'soon' : 'ok'), since, last };
  }
  function mlogMedianGap(dates){
    if(dates.length < 2) return null;
    const gaps = [];
    for(let i = 1; i < dates.length; i++) gaps.push(mlogDaysBetween(dates[i-1], dates[i]));
    gaps.sort((a,b)=> a - b);
    return gaps[Math.floor(gaps.length / 2)];
  }
  // Swiping back stops at the oldest logged day of any tracked task (at most a year back), so the past isn't endless.
  function mlogPastFloor(){
    const today = dateKey(new Date()), n = new Set(maintenance.map(m=> mlogNorm(m.name)));
    let min = today;
    tasks.concat(archivedTasks).forEach(t=>{ if(t.status === 'done' && t.date && t.date < min && n.has(mlogNorm(t.name))) min = t.date; });
    const cap = addDaysStr(today, -365);
    return min < cap ? cap : min;
  }
  function mlogRangeKeys(){
    const today = dateKey(new Date());
    let from, to;
    if(mlogRange === 'custom' && mlogFrom && mlogTo){
      from = mlogFrom <= mlogTo ? mlogFrom : mlogTo;
      to = mlogFrom <= mlogTo ? mlogTo : mlogFrom;
    } else {
      to = addDaysStr(today, MLOG_FUTURE_DAYS);
      from = addDaysStr(today, -((MLOG_RANGES[mlogRange] || 14) - 1));
    }
    const floor = mlogPastFloor();
    if(mlogExtraBefore){ const f = addDaysStr(from, -mlogExtraBefore); from = f > floor ? f : (floor < from ? floor : from); }
    if(mlogExtraAfter){ const t = addDaysStr(to, mlogExtraAfter), cap = addDaysStr(today, MLOG_FUTURE_LIMIT); to = t < cap ? t : cap; }
    const keys = [];
    for(let k = from; k <= to && keys.length < MLOG_MAX_DAYS; k = addDaysStr(k, 1)) keys.push(k);
    return keys;
  }
  function mlogSuggestions(){
    const tracked = new Set(maintenance.map(m=> mlogNorm(m.name)));
    const today = dateKey(new Date()), by = new Map();
    tasks.forEach(t=>{
      if(t.status !== 'done' || !t.date || t.date > today || t.source === 'auto-weight') return;
      const n = mlogNorm(t.name);
      if(!n || tracked.has(n)) return;
      if(!by.has(n)) by.set(n, { name: t.name.trim().replace(/\s+/g, ' '), dates: new Set() });
      by.get(n).dates.add(t.date);
    });
    return [...by.values()].filter(x=> x.dates.size >= 2)
      .sort((a,b)=> b.dates.size - a.dates.size || a.name.localeCompare(b.name)).slice(0, 8);
  }
  function mlogSuggestChipsHtml(list){
    return list.map(x=> `<button type="button" data-suggest="${escapeHtmlAttr(x.name)}">+ ${escapeHtml(x.name)}<small>${x.dates.size}×</small></button>`).join('');
  }
  function mlogUniq(field){
    return [...new Set(maintenance.map(m=> (m[field] || '').trim()).filter(Boolean))]
      .sort((a,b)=> a.localeCompare(b, undefined, { numeric:true, sensitivity:'base' }));
  }
  function mlogFillSelect(sel, values, allLabel, current){
    sel.innerHTML = `<option value="">${allLabel}</option>` + values.map(v=> `<option value="${escapeHtmlAttr(v)}">${escapeHtml(v)}</option>`).join('');
    sel.value = values.includes(current) ? current : '';
    sel.style.display = values.length ? '' : 'none';
    return sel.value;
  }

  // Catches from the old app: pickups entered from the kill sheet (with or without
  // the weight yet). Predicted / planned-by-the-app pickups are never shown.
  let mlogCatch = {}, mlogCatchKey = '';
  function mlogShedNums(m){
    let src = String(m.shed || '').trim();
    if(!src){ const mm = String(m.name || '').match(/sheds?\s*([\d\s,&+–-]+(?:and\s*\d+)?)/i); src = mm ? mm[1] : ''; }
    const out = new Set();
    src.replace(/(\d+)\s*[-–]\s*(\d+)|(\d+)/g, (_, a, b, c)=>{
      if(c){ const n = +c; if(n >= 1 && n <= 40) out.add(n); }
      else { const x = +a, y = +b; if(x >= 1 && y <= 40 && y >= x && y - x < 12) for(let n = x; n <= y; n++) out.add(n); }
      return _;
    });
    return [...out];
  }
  // Kill-sheet pickups came from the old batch files; Cluckwise has none (production data stays out)
  async function mlogLoadCatches(){}

  function mlogCatchesOn(nums, k){
    const list = [];
    nums.forEach(n=>{ const c = mlogCatch[n] && mlogCatch[n][k]; if(c) list.push({ shed:n, ...c }); });
    return list;
  }

  function openMlog(mode){
    mlogMode = mode === 'prep' ? 'prep' : 'routine';   // Routine and Prep are separate menu items (2026-10-23)
    closeOverlays();
    $('#mlogPage').classList.add('open');
    mlogScrollToEnd = true; mlogExtraBefore = 0; mlogExtraAfter = 0;
    renderMlog();
  }
  function closeMlog(){
    closeOverlays();
    $('#mlogPage').classList.remove('open');
  }

  function renderMlog(opts){ return keepScroll(()=> renderMlogNow(opts)); }
  function renderMlogNow(opts){
    if(!mlogIsOpen()) return;
    syncPrepChrome();
    if(mlogMode === 'prep'){ renderPrepBoard(); return; }
    const sheds = mlogUniq('shed'), cats = mlogUniq('category');
    mlogShed = mlogFillSelect($('#mlogShedFilter'), sheds, 'All sheds', mlogShed);
    mlogCat = mlogFillSelect($('#mlogCatFilter'), cats, 'All categories', mlogCat);
    $('#mlogSort').value = mlogSort;
    $('#mlogRangeSeg').querySelectorAll('button').forEach(b=> b.classList.toggle('active', b.dataset.range === mlogRange));
    $('#mlogCustom').classList.toggle('hidden', mlogRange !== 'custom');
    const keys = mlogRangeKeys();
    mlogLoadCatches(keys);
    const sub = [ghFarmName, `${maintenance.length} tracked task${maintenance.length === 1 ? '' : 's'}`];
    if(keys.length) sub.push(`${formatShort(keys[0])} – ${formatFull(keys[keys.length-1])}`);
    $('#mlogSub').textContent = sub.filter(Boolean).join(' · ');

    const main = $('#mlogMain');
    if(!maintenance.length){
      const sugg = mlogSuggestions();
      main.innerHTML = `<div class="mlog-empty">
        <div class="mlog-empty-ic">🔁</div>
        <h3>Plan and track your farm routines</h3>
        <p>Add recurring jobs like <b>Hoe Shed 1</b>, <b>Change Rat Baits</b> or <b>Service Generator</b>. Tap a day once to plan it on the calendar, again to mark it done, and a third time to remove it. Jobs marked done in the calendar show up here too, so you can see at a glance what's overdue and what's coming up.</p>
        <button type="button" class="btn-app" data-mlog-add>+ Track a task</button>
        ${sugg.length ? `<p style="margin:22px 0 0;font-size:12px;">Already recurring in your calendar:</p><div class="mlog-suggest-chips">${mlogSuggestChipsHtml(sugg)}</div>` : ''}
      </div>`;
      return;
    }

    const q = mlogNorm(mlogSearch);
    let rows = maintenance.map(m=>{ const dates = mlogDoneDates(m); return { m, dates, st: mlogStatus(m, dates) }; })
      .filter(r=> (!q || mlogNorm(r.m.name).includes(q) || mlogNorm(r.m.shed).includes(q) || mlogNorm(r.m.category).includes(q))
        && (!mlogShed || (r.m.shed || '').trim() === mlogShed)
        && (!mlogCat || (r.m.category || '').trim() === mlogCat));
    const byName = (a,b)=> a.m.name.localeCompare(b.m.name, undefined, { numeric:true, sensitivity:'base' });
    if(mlogSort === 'name') rows.sort(byName);
    else if(mlogSort === 'shed') rows.sort((a,b)=> (a.m.shed || '￿').localeCompare(b.m.shed || '￿', undefined, { numeric:true, sensitivity:'base' }) || byName(a,b));
    else rows.sort((a,b)=> (MLOG_STATUS_ORDER[a.st.key] - MLOG_STATUS_ORDER[b.st.key])
      || ((b.st.since || 0) / mlogEvery(b.m) - (a.st.since || 0) / mlogEvery(a.m)) || byName(a,b));

    if(!rows.length){
      main.innerHTML = `<div class="mlog-empty"><div class="mlog-empty-ic">🔍</div><h3>Nothing matches</h3><p>No tracked tasks match these filters.</p><button type="button" class="btn-app" data-mlog-clear>Clear filters</button></div>`;
      return;
    }

    const today = dateKey(new Date());
    // placement days of reset sheds: the routine starts again there (highlighted column)
    const resumeDays = new Map();
    rows.forEach(r=>{ if(r.m.resetAt && r.m.resumeOn){ const l = resumeDays.get(r.m.resumeOn) || new Set(); mlogShedNums(r.m).forEach(n=> l.add(n)); resumeDays.set(r.m.resumeOn, l); } });
    let head = `<th class="mlog-task-col" scope="col">Task</th>`;
    keys.forEach((k, i)=>{
      const d = toDateObj(k), wd = d.getDay();
      const mon = (i === 0 || k.endsWith('-01')) ? `<span class="dmon">${d.toLocaleDateString(undefined, { month:'short' })}</span>` : '';
      head += `<th scope="col" class="mlog-dayhead${wd === 0 || wd === 6 ? ' wkend' : ''}${wd === 6 ? ' wk-sat' : wd === 0 ? ' wk-sun' : ''}${k === today ? ' is-today' : ''}${k > today ? ' future' : ''}${resumeDays.has(k) ? ' mlog-resume' : ''}" title="${escapeHtmlAttr(formatFullWithWeekday(k) + (resumeDays.has(k) ? ' · placement in Shed ' + [...resumeDays.get(k)].join(', ') + ' — the routine starts again' : ''))}">${mon}${d.toLocaleDateString(undefined, { weekday:'short' })}<span class="dnum">${d.getDate()}</span>${resumeDays.has(k) ? '<span class="mlog-plc">placement</span>' : ''}</th>`;
    });
    let body = '';
    rows.forEach(({ m, dates, st })=>{
      const every = mlogEvery(m);
      const doneSet = new Set(dates);
      const inRange = keys.filter(k=> doneSet.has(k)).length;
      const meta = [m.shed, m.category].filter(Boolean).map(escapeHtml).join(' · ');
      const pill = st.key === 'reset' ? (st.resumeOn ? 'Reset · starts ' + formatShort(st.resumeOn) : 'Reset · shed empty') : st.key === 'none' ? (m.resetAt && m.resumeOn ? 'Started ' + formatShort(m.resumeOn) : 'No records') : mlogAgo(st.since);
      const lastTxt = st.last ? `Last ${formatFull(st.last)}` : 'Never logged';
      const pillTip = `Expected every ${every} day${every === 1 ? '' : 's'}`;
      body += `<tr><th scope="row" class="mlog-task-col"><button type="button" class="mlog-open" data-mid="${escapeHtmlAttr(m.id)}" title="Show history">
        <span class="mlog-name">${taskIconHtml(m.name, m.icon)}<span class="mlog-nm">${escapeHtml(m.name)}</span>${meta ? `<span class="mlog-meta">${meta}</span>` : ''}</span>
        <span class="mlog-state"><span class="mlog-pill st-${st.key}" title="${escapeHtmlAttr(pillTip)}"><span class="mlog-dot"></span>${pill}</span><span class="mlog-last" title="Done ${inRange}× in this range">${lastTxt}</span>${m.assignees && m.assignees.length ? `<span class="mlog-who-av" title="Assigned to ${escapeHtmlAttr(m.assignees.join(', '))}">${buildAssigneeAvatarsHtml(m.assignees)}</span>` : ''}</span>
      </button></th>`;
      // Walk the range with a pointer into the sorted done dates so each
      // empty day knows how long it had been since the last completion.
      let p = -1;
      // Ahead of today: days already scheduled in the calendar, and the day it next falls due.
      const nm = mlogNorm(m.name);
      const shedNums = mlogShedNums(m);
      const planned = new Set(), doneAny = new Set();
      tasks.forEach(t=>{ if(t.date && mlogNorm(t.name) === nm) (t.status === 'done' ? doneAny : planned).add(t.date); });
      keys.forEach(k=>{
        const wd = toDateObj(k).getDay();
        while(p + 1 < dates.length && dates[p + 1] <= k) p++;
        const done = doneAny.has(k), future = k > today;
        const plan = !done && planned.has(k);
        // reset (shed empty): nothing is due until the placement day; after it, gaps count from that day
        const off = !!(m.resetAt && k > m.resetAt && (!m.resumeOn || k < m.resumeOn));
        const resume = !!(m.resetAt && m.resumeOn && k === m.resumeOn);
        let gap = !done && !future && !plan && p >= 0 && mlogDaysBetween(dates[p], k) > every;
        if(m.resetAt && k > m.resetAt){ if(off) gap = false; else if(m.resumeOn){ const base = p >= 0 && dates[p] >= m.resumeOn ? dates[p] : m.resumeOn; gap = !done && !future && !plan && mlogDaysBetween(base, k) > every; } }
        const state = done ? 'done · tap to remove' : plan ? 'planned · tap to mark done' : (gap ? 'overdue · ' : '') + 'tap to plan';
        const cat = shedNums.length ? mlogCatchesOn(shedNums, k) : [];
        const catTxt = cat.map(c=> `Shed ${c.shed} catch ${c.birds.toLocaleString()} birds${c.final ? ' (final)' : ''}${c.est ? ' · weight to come' : ''}`).join('; ');
        const label = `${m.name}, ${formatFull(k)}: ${state}${catTxt ? ' · ' + catTxt : ''}`;
        body += `<td class="mlog-cell${wd === 0 || wd === 6 ? ' wkend' : ''}${wd === 6 ? ' wk-sat' : wd === 0 ? ' wk-sun' : ''}${k === today ? ' is-today' : ''}"><button type="button" class="mlog-box${done ? ' done' : ''}${gap ? ' gap' : ''}${plan ? ' planned' : ''}${future ? ' future' : ''}${off ? ' off' : ''}${resume ? ' resume' : ''}" data-mid="${escapeHtmlAttr(m.id)}" data-date="${k}" aria-pressed="${done ? 'true' : plan ? 'mixed' : 'false'}" aria-label="${escapeHtmlAttr(label)}" title="${escapeHtmlAttr(label)}">${done ? '✓' : ''}</button>${cat.length ? `<span class="mlog-catch${cat.some(c=> c.final) ? ' final' : ''}" aria-hidden="true">${MLOG_CATCH_SVG}</span>` : ''}</td>`;
      });
      body += '</tr>';
    });

    const prev = main.querySelector('.mlog-card');
    const keepLeft = prev ? prev.scrollLeft : 0, keepTop = prev ? prev.scrollTop : 0, prevWidth = prev ? prev.scrollWidth : 0;
    main.innerHTML = `<div class="mlog-card"><table class="mlog-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>
      <div class="mlog-legend">
        <span><i class="mlog-box done">✓</i>Done</span>
        <span><i class="mlog-box gap"></i>Overdue gap</span>
        <span><i class="mlog-box"></i>Not done</span>
        <span><i class="mlog-box planned"></i>Planned</span>
        <span><i class="mlog-wk-swatch"></i>Weekend</span>
        ${Object.keys(mlogCatch).length ? `<span><i class="mlog-catch mlog-catch-lg">${MLOG_CATCH_SVG}</i>Catch (pickup from the kill sheet)</span>` : ''}
        <span>Tap a day once to plan · twice to mark done · three times to remove · swipe, drag or scroll the wheel for more days · tap a task for its history</span>
      </div>`;
    const card = main.querySelector('.mlog-card');
    if(mlogScrollToEnd){
      const th = card.querySelector('th.is-today'), stick = card.querySelector('thead .mlog-task-col');
      if(th){
        const view = card.clientWidth - (stick ? stick.offsetWidth : 0);
        card.scrollLeft = Math.max(0, th.offsetLeft - (stick ? stick.offsetWidth : 0) - view * 0.5 + th.offsetWidth / 2);
      } else card.scrollLeft = card.scrollWidth;
      mlogScrollToEnd = false;
    }
    else {
      // Days prepended on the left: shift by the added width so the view doesn't jump.
      const added = opts && opts.prepended ? card.scrollWidth - prevWidth : 0;
      card.scrollLeft = keepLeft + added; card.scrollTop = keepTop;
      if(added && mlogDrag) mlogDrag.startLeft += added;
    }
    card.addEventListener('scroll', ()=> mlogMaybeExtend(card), { passive:true });
  }

  function mlogCanExtend(dir){
    const keys = mlogRangeKeys();
    if(dir === 'before') return keys.length < MLOG_MAX_DAYS && keys.length > 0 && keys[0] > mlogPastFloor();
    return keys.length > 0 && keys[keys.length - 1] < addDaysStr(dateKey(new Date()), MLOG_FUTURE_LIMIT);
  }
  function mlogExtend(dir){
    if(mlogExtending || !mlogCanExtend(dir)) return;
    mlogExtending = true;
    requestAnimationFrame(()=>{
      if(dir === 'before'){ mlogExtraBefore += MLOG_EXTEND_BY; renderMlog({ prepended:true }); }
      else { mlogExtraAfter += MLOG_EXTEND_BY; renderMlog(); }
      mlogExtending = false;
    });
  }
  function mlogAtEdge(card, dir){
    return dir === 'before' ? card.scrollLeft <= 1 : card.scrollLeft + card.clientWidth >= card.scrollWidth - 1;
  }
  function mlogMaybeExtend(card){
    if(card.scrollWidth <= card.clientWidth) return;
    if(card.scrollLeft < MLOG_EDGE_PX) mlogExtend('before');
    else if(card.scrollLeft + card.clientWidth > card.scrollWidth - MLOG_EDGE_PX) mlogExtend('after');
  }
  // Pulling past an edge also loads more days, so it works even while every
  // day still fits on screen and there's nothing to scroll yet.
  const MLOG_PULL_PX = 40;
  function mlogPull(card, dx){
    const dir = dx > 0 ? 'before' : 'after';
    if(Math.abs(dx) >= MLOG_PULL_PX && mlogAtEdge(card, dir)){ mlogExtend(dir); return true; }
    return false;
  }
  // Mouse wheel over the days scrolls through dates (down = later, up = earlier);
  // over the task column it still scrolls the list up and down.
  $('#mlogMain').addEventListener('wheel', (e)=>{
    const card = e.target.closest('.mlog-card');
    if(!card || e.ctrlKey) return;
    const trackpadSideways = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    let dx = trackpadSideways ? e.deltaX : (e.shiftKey ? e.deltaY : 0);
    if(!dx && !e.target.closest('.mlog-task-col')) dx = e.deltaY;
    if(!dx) return;
    const dir = dx < 0 ? 'before' : 'after';
    if(!trackpadSideways){
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 32 : (e.deltaMode === 2 ? card.clientWidth : 1);
      card.scrollLeft += dx * unit;
    }
    if(mlogAtEdge(card, dir)) mlogExtend(dir);
  }, { passive:false });
  let mlogTouch = null;
  $('#mlogMain').addEventListener('touchstart', (e)=>{
    const card = e.target.closest('.mlog-card');
    mlogTouch = card && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }, { passive:true });
  $('#mlogMain').addEventListener('touchmove', (e)=>{
    if(!mlogTouch) return;
    const card = $('#mlogMain').querySelector('.mlog-card');
    const dx = e.touches[0].clientX - mlogTouch.x, dy = e.touches[0].clientY - mlogTouch.y;
    if(card && Math.abs(dx) > Math.abs(dy) && mlogPull(card, dx)) mlogTouch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive:true });
  $('#mlogMain').addEventListener('touchend', ()=>{ mlogTouch = null; }, { passive:true });
  // Mouse drag-to-scroll on desktop (touch already swipes natively).
  $('#mlogMain').addEventListener('pointerdown', (e)=>{
    if(e.pointerType !== 'mouse' || e.button !== 0) return;
    const card = e.target.closest('.mlog-card');
    if(!card || e.target.closest('.mlog-open')) return;
    mlogDrag = { startX: e.clientX, startLeft: card.scrollLeft, moved: false };
  });
  window.addEventListener('pointermove', (e)=>{
    if(!mlogDrag) return;
    const dx = e.clientX - mlogDrag.startX;
    if(!mlogDrag.moved && Math.abs(dx) < 6) return;
    const card = $('#mlogMain').querySelector('.mlog-card');
    if(!card) return;
    if(!mlogDrag.moved){ mlogDrag.moved = true; card.classList.add('dragging'); }
    card.scrollLeft = mlogDrag.startLeft - dx;
    // Dragged past an edge: pull in more days, then continue the drag from here.
    if(mlogPull(card, e.clientX - (mlogDrag.pullX ?? mlogDrag.startX))) mlogDrag.pullX = e.clientX;
  });
  window.addEventListener('pointerup', ()=>{
    if(!mlogDrag) return;
    if(mlogDrag.moved){
      mlogSuppressClick = true;              // the click that ends a drag must not tick a box
      setTimeout(()=>{ mlogSuppressClick = false; }, 0);
      const card = $('#mlogMain').querySelector('.mlog-card');
      if(card) card.classList.remove('dragging');
    }
    mlogDrag = null;
  });

  // One tap cycles a day through: empty → planned (open calendar task) → done → removed.
  function mlogToggle(id, key){
    const m = maintenance.find(x=> x.id === id);
    if(!m) return;
    const n = mlogNorm(m.name);
    const same = tasks.filter(t=> t.date === key && mlogNorm(t.name) === n);
    const open = same.filter(t=> t.status !== 'done');
    if(!same.length){
      const who = Array.isArray(m.assignees) ? m.assignees.slice() : [];
      tasks.push({ id: uid(), name: m.name, icon: mlogIcon(m), date: key, status: 'open', createdAt: Date.now(), order: nextOrder(), assignees: who, source: 'maint-log' });
      addHistory('Added', `"${m.name}" planned for ${formatFull(key)} (Routine Tracker)${who.length ? ' — ' + who.join(', ') : ''}`);
      showToast(`${m.name}: planned for ${formatShort(key)}${who.length ? ' · ' + who.join(', ') : ''}`);
    } else if(open.length){
      // toggleDone keeps any linked report in step.
      open.forEach(t=> toggleDone(t.id));
      showToast(`${m.name}: done on ${formatShort(key)}`);
    } else {
      const snap = captureUndo();
      const ids = new Set(same.map(t=> t.id));
      tasks = tasks.filter(t=> !ids.has(t.id));
      reopenReportsWithoutTask();
      addHistory('Removed', `"${m.name}" removed from ${formatFull(key)} (Routine Tracker)`);
      offerUndo(`${m.name}: removed from ${formatShort(key)}`, snap);
    }
    persist(); renderAll();
  }

  function openMlogHistory(id){
    closeOverlays();
    mlogHistId = id;
    renderMlogHistory();
    openDrawer('#mlogHistDrawer');
  }
  function renderMlogHistory(){
    const m = maintenance.find(x=> x.id === mlogHistId);
    const body = $('#mlogHistBody');
    if(!m){ body.innerHTML = ''; return; }
    const dates = mlogDoneDates(m), st = mlogStatus(m, dates), every = mlogEvery(m);
    const today = dateKey(new Date()), n = mlogNorm(m.name);
    const next = tasks.filter(t=> t.status !== 'done' && t.date && t.date >= today && mlogNorm(t.name) === n)
      .map(t=> t.date).sort()[0];
    const median = mlogMedianGap(dates);
    $('#mlogHistTitle').textContent = m.name;
    const meta = [m.shed, m.category].filter(Boolean).join(' · ');
    let dueTxt = '—';
    if(st.last){
      const left = every - st.since;
      dueTxt = left > 0 ? `Due in ${left} day${left === 1 ? '' : 's'}` : left === 0 ? 'Due today' : `${-left} day${left === -1 ? '' : 's'} overdue`;
    }
    let html = meta ? `<p class="mlog-hist-meta">${escapeHtml(meta)}</p>` : '';
    html += `<div class="mlog-hist-stats">
      <div class="mlog-stat st-${st.key}"><div class="k">Last done</div><div class="v">${st.last ? mlogAgo(st.since) : 'Never'}</div><div class="s">${st.last ? escapeHtml(formatFull(st.last)) : 'No records yet'}</div></div>
      <div class="mlog-stat st-${st.key}"><div class="k">Status</div><div class="v">${dueTxt}</div><div class="s">Expected every ${every} day${every === 1 ? '' : 's'}</div></div>
      <div class="mlog-stat"><div class="k">Times done</div><div class="v">${dates.length}</div><div class="s">${median != null ? `Usually every ~${median} day${median === 1 ? '' : 's'}` : 'All time'}</div></div>
      <div class="mlog-stat"><div class="k">Next scheduled</div><div class="v">${next ? escapeHtml(formatShort(next)) : 'None'}</div><div class="s">${next ? 'In the calendar' : 'Nothing planned'}</div></div>
    </div>`;
    if(!dates.length){
      html += `<p class="mlog-hist-none">No completions yet. Tap a day twice in the Routine Tracker, or mark a “${escapeHtml(m.name)}” task done in the calendar.</p>`;
    } else {
      html += `<h3 class="mlog-hist-h">Completion history</h3><ul class="mlog-hist-list">`;
      for(let i = dates.length - 1; i >= 0; i--){
        const k = dates[i];
        const gap = i > 0 ? mlogDaysBetween(dates[i-1], k) : null;
        html += `<li><span class="tick">✓</span><span class="hd"><b>${escapeHtml(formatFull(k))}</b><span>${escapeHtml(toDateObj(k).toLocaleDateString(undefined, { weekday:'long' }))} · ${escapeHtml(mlogAgo(mlogDaysBetween(k, today)))}</span></span>`
          + (gap != null ? `<span class="gapn${gap > every ? ' late' : ''}">${gap} day${gap === 1 ? '' : 's'} after previous</span>` : `<span class="gapn">First record</span>`)
          + `</li>`;
      }
      html += `</ul>`;
    }
    body.innerHTML = html;
  }

  function mlogMatchCount(name){
    const n = mlogNorm(name);
    return n ? tasks.filter(t=> t.status === 'done' && t.date && mlogNorm(t.name) === n).length : 0;
  }
  function mlogUpdateModalHints(){
    const name = $('#mlogNameInput').value;
    const hint = $('#mlogMatchHint');
    const c = mlogMatchCount(name);
    if(!name.trim()){ hint.textContent = 'Use the same name as the task in your calendar so its completions are picked up.'; hint.classList.remove('match'); }
    else if(c){ hint.textContent = `✓ ${c} completed calendar task${c === 1 ? '' : 's'} with this name will show here.`; hint.classList.add('match'); }
    else { hint.textContent = 'No completed calendar tasks with this name yet. Days you plan here will add them.'; hint.classList.remove('match'); }
    const m = mlogEditId ? maintenance.find(x=> x.id === mlogEditId) : null;
    const renamed = m && mlogNorm(m.name) !== mlogNorm(name) && name.trim();
    const oldCount = m ? tasks.filter(t=> mlogNorm(t.name) === mlogNorm(m.name)).length : 0;
    $('#mlogRenameRow').classList.toggle('hidden', !(renamed && oldCount));
    if(renamed && oldCount) $('#mlogRenameLabel').textContent = `Also rename the ${oldCount} calendar task${oldCount === 1 ? '' : 's'} called “${m.name}”`;
  }
  // Who the job is assigned to (2026-11-25): days planned in the Routine Tracker get these people
  let mlogWho = [];
  function mlogOpenPlanned(name){ const n = mlogNorm(name), today = dateKey(new Date()); return n ? tasks.filter(t=> t.status !== 'done' && t.date && t.date >= today && mlogNorm(t.name) === n) : []; }
  function mlogWhoRender(){
    renderAssigneeChips('#mlogWhoChips', mlogWho);
    const taken = new Set(mlogWho.map(n=> n.toLowerCase())), box = $('#mlogWhoPicks');
    if(box) box.innerHTML = knownPeople().filter(n=> !taken.has(n.toLowerCase())).map(n=> `<button type="button" class="assignee-pick" data-mlog-pick="${escapeHtmlAttr(n)}" title="Assign ${escapeHtmlAttr(n)}"><span class="ap-dot" style="background:${colorForAssignee(n)}"></span>${escapeHtml(n)}</button>`).join('');
    // editing a job that already has planned days: offer to give them to the same people
    const m = mlogEditId ? maintenance.find(x=> x.id === mlogEditId) : null;
    const was = (m && m.assignees || []).map(n=> n.toLowerCase()).sort().join('|'), now = mlogWho.map(n=> n.toLowerCase()).sort().join('|');
    const open = m ? mlogOpenPlanned(m.name) : [];
    $('#mlogWhoOpenRow').classList.toggle('hidden', !(m && open.length && was !== now));
    if(open.length) $('#mlogWhoOpenLabel').textContent = `Also ${mlogWho.length ? 'give' : 'unassign'} the ${open.length} planned day${open.length === 1 ? '' : 's'} not done yet${mlogWho.length ? ' to them' : ''}`;
  }
  function mlogWhoAdd(name){ name = String(name || '').trim().replace(/\s+/g, ' '); if(!name) return; if(!mlogWho.some(n=> n.toLowerCase() === name.toLowerCase())) mlogWho.push(name); $('#mlogWhoInput').value = ''; mlogWhoRender(); }
  function openMlogTaskModal(id, prefill){
    closeOverlays();
    mlogEditId = id || null;
    const m = id ? maintenance.find(x=> x.id === id) : null;
    const pre = prefill || {};
    $('#mlogTaskModalTitle').textContent = m ? 'Edit tracked task' : 'Track a task';
    $('#mlogNameInput').value = m ? m.name : (pre.name || '');
    $('#mlogShedInput').value = m ? (m.shed || '') : (pre.shed || '');
    $('#mlogCatInput').value = m ? (m.category || '') : '';
    $('#mlogEveryInput').value = m ? mlogEvery(m) : (pre.every || '');
    mlogWho = m && Array.isArray(m.assignees) ? m.assignees.slice() : []; $('#mlogWhoInput').value = ''; $('#mlogWhoOpen').checked = true;
    $('#mlogRenameTasks').checked = true;
    mlogShedTouched = !!(m && m.shed);
    $('#mlogDeleteBtn').classList.toggle('hidden', !m);
    const names = [...new Set(tasks.filter(t=> t.source !== 'auto-weight').map(t=> (t.name || '').trim().replace(/\s+/g, ' ')).filter(Boolean))].sort().slice(0, 300);
    $('#mlogNameList').innerHTML = names.map(x=> `<option value="${escapeHtmlAttr(x)}">`).join('');
    const sheds = [...new Set([...mlogUniq('shed'), ...(batches || []).flatMap(b=> (b.sheds || []).map(x=> `Shed ${x.shed}`))])];
    $('#mlogShedList').innerHTML = sheds.map(x=> `<option value="${escapeHtmlAttr(x)}">`).join('');
    const cats = [...new Set([...mlogUniq('category'), 'Grounds', 'Cleaning', 'Pest control', 'Equipment', 'Water'])];
    $('#mlogCatList').innerHTML = cats.map(x=> `<option value="${escapeHtmlAttr(x)}">`).join('');
    const sugg = m ? [] : mlogSuggestions();
    $('#mlogSuggestWrap').classList.toggle('hidden', !sugg.length || !!pre.name);
    $('#mlogSuggestChips').innerHTML = mlogSuggestChipsHtml(sugg);
    mlogUpdateModalHints();
    refreshAssigneeDatalist(); mlogWhoRender();
    openDrawer('#mlogTaskModal');
    setTimeout(()=> $('#mlogNameInput').focus(), 60);
  }
  function mlogPrefillFromName(name){
    const n = mlogNorm(name);
    const dates = [...new Set(tasks.filter(t=> t.status === 'done' && t.date && mlogNorm(t.name) === n).map(t=> t.date))].sort();
    const med = mlogMedianGap(dates);
    const sm = name.match(/\bshed\s*#?\s*(\w+)/i);
    return { name, shed: sm ? `Shed ${sm[1]}` : '', every: med ? Math.min(365, Math.max(1, med)) : '' };
  }
  function saveMlogTask(){
    const name = $('#mlogNameInput').value.trim().replace(/\s+/g, ' ');
    if(!name){ showToast('Give the task a name.', true); $('#mlogNameInput').focus(); return; }
    if(maintenance.some(x=> x.id !== mlogEditId && mlogNorm(x.name) === mlogNorm(name))){ showToast(`“${name}” is already tracked.`, true); return; }
    const every = Math.min(365, Math.max(1, parseInt($('#mlogEveryInput').value, 10) || 7));
    const shed = $('#mlogShedInput').value.trim(), category = $('#mlogCatInput').value.trim();
    if($('#mlogWhoInput').value.trim()) mlogWhoAdd($('#mlogWhoInput').value);
    const assignees = mlogWho.slice();
    const m = mlogEditId ? maintenance.find(x=> x.id === mlogEditId) : null;
    // planned days not done yet follow the new people (when ticked)
    const reassign = m && !$('#mlogWhoOpenRow').classList.contains('hidden') && $('#mlogWhoOpen').checked ? mlogOpenPlanned(m.name) : [];
    if(m){
      if(mlogNorm(m.name) !== mlogNorm(name) && !$('#mlogRenameRow').classList.contains('hidden') && $('#mlogRenameTasks').checked){
        const old = mlogNorm(m.name);
        tasks.forEach(t=>{ if(mlogNorm(t.name) === old) t.name = name; });
      }
      const whoWas = (m.assignees || []).join(', ');
      Object.assign(m, { name, shed, category, every });
      if(assignees.length) m.assignees = assignees; else delete m.assignees;
      delete m.icon;
      reassign.forEach(t=>{ t.assignees = assignees.slice(); });
      addHistory('Routine Tracker', `Updated tracked task "${name}"${whoWas !== assignees.join(', ') ? ` — assigned to ${assignees.length ? assignees.join(', ') : 'nobody'}${reassign.length ? ` (and ${reassign.length} planned day${reassign.length === 1 ? '' : 's'})` : ''}` : ''}`);
    } else {
      maintenance.push(Object.assign({ id: uid(), name, shed, category, every, createdAt: Date.now() }, assignees.length ? { assignees } : {}));
      addHistory('Routine Tracker', `Started tracking "${name}"${assignees.length ? ` — assigned to ${assignees.join(', ')}` : ''}`);
    }
    closeOverlays();
    persist(); renderAll();
    showToast(m ? 'Saved.' : `Tracking “${name}”.`);
  }
  function deleteMlogTask(){
    const m = maintenance.find(x=> x.id === mlogEditId);
    if(!m) return;
    const snap = captureUndo();
    maintenance = maintenance.filter(x=> x.id !== m.id);
    addHistory('Routine Tracker', `Stopped tracking "${m.name}"`);
    closeOverlays();
    persist(); renderAll();
    offerUndo(`Stopped tracking “${m.name}”. Calendar tasks kept.`, snap);
  }

  $('#mlogBtn').addEventListener('click', ()=> openMlog('routine'));
  $('#mlogWhoAdd').addEventListener('click', ()=> mlogWhoAdd($('#mlogWhoInput').value));
  $('#mlogWhoInput').addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); mlogWhoAdd($('#mlogWhoInput').value); } });
  $('#mlogWhoChips').addEventListener('click', (e)=>{ const b = e.target.closest('.chip-remove'); if(!b) return; mlogWho.splice(Number(b.dataset.idx), 1); mlogWhoRender(); });
  $('#mlogWhoPicks').addEventListener('click', (e)=>{ const b = e.target.closest('[data-mlog-pick]'); if(b) mlogWhoAdd(b.dataset.mlogPick); });
  $('#moreMlogBtn').addEventListener('click', ()=> openMlog('routine'));
  $('#morePrepBtn').addEventListener('click', ()=>{ const o = prepOpenList(); openPrepBoard(o.length ? o[0].shed : null); });
  $('#mlogCloseBtn').addEventListener('click', closeMlog);
  $('#mlogAddBtn').addEventListener('click', ()=> openMlogTaskModal(null));
  $('#mlogPage').addEventListener('click', (e)=>{
    if(mlogSuppressClick){ mlogSuppressClick = false; return; }
    const box = e.target.closest('.mlog-box[data-date]');
    if(box){ mlogToggle(box.dataset.mid, box.dataset.date); return; }
    const row = e.target.closest('.mlog-open');
    if(row){ openMlogHistory(row.dataset.mid); return; }
    const sug = e.target.closest('[data-suggest]');
    if(sug){ openMlogTaskModal(null, mlogPrefillFromName(sug.dataset.suggest)); return; }
    if(e.target.closest('[data-mlog-add]')){ openMlogTaskModal(null); return; }
    if(e.target.closest('[data-mlog-clear]')){
      mlogSearch = ''; mlogShed = ''; mlogCat = '';
      $('#mlogSearch').value = '';
      renderMlog();
    }
  });
  $('#mlogRangeSeg').addEventListener('click', (e)=>{
    const b = e.target.closest('button[data-range]');
    if(!b) return;
    mlogRange = b.dataset.range;
    if(mlogRange === 'custom' && !(mlogFrom && mlogTo)){
      const today = dateKey(new Date());
      mlogTo = today; mlogFrom = addDaysStr(today, -13);
      $('#mlogFrom').value = mlogFrom; $('#mlogTo').value = mlogTo;
    }
    mlogScrollToEnd = true; mlogExtraBefore = 0; mlogExtraAfter = 0;
    renderMlog();
  });
  ['#mlogFrom', '#mlogTo'].forEach(sel=> $(sel).addEventListener('change', ()=>{
    mlogFrom = $('#mlogFrom').value || null;
    mlogTo = $('#mlogTo').value || null;
    mlogScrollToEnd = true; mlogExtraBefore = 0; mlogExtraAfter = 0;
    renderMlog();
  }));
  $('#mlogSearch').addEventListener('input', (e)=>{ mlogSearch = e.target.value; renderMlog(); });
  $('#mlogShedFilter').addEventListener('change', (e)=>{ mlogShed = e.target.value; renderMlog(); });
  $('#mlogCatFilter').addEventListener('change', (e)=>{ mlogCat = e.target.value; renderMlog(); });
  $('#mlogSort').addEventListener('change', (e)=>{
    mlogSort = e.target.value;
    try{ CWStore.setItem('mlog-sort', mlogSort); }catch(err){}
    renderMlog();
  });
  $('#closeMlogHist').addEventListener('click', closeOverlays);
  $('#mlogHistEditBtn').addEventListener('click', ()=>{ if(mlogHistId) openMlogTaskModal(mlogHistId); });
  $('#closeMlogTaskModal').addEventListener('click', closeOverlays);
  $('#mlogNameInput').addEventListener('input', ()=>{
    if(!mlogShedTouched){
      const sm = $('#mlogNameInput').value.match(/\bshed\s*#?\s*(\w+)/i);
      $('#mlogShedInput').value = sm ? `Shed ${sm[1]}` : '';
    }
    mlogUpdateModalHints();
  });
  $('#mlogShedInput').addEventListener('input', ()=>{ mlogShedTouched = true; });
  $('#mlogSuggestChips').addEventListener('click', (e)=>{
    const b = e.target.closest('[data-suggest]');
    if(!b) return;
    const pre = mlogPrefillFromName(b.dataset.suggest);
    $('#mlogNameInput').value = pre.name;
    if(!mlogShedTouched) $('#mlogShedInput').value = pre.shed;
    if(pre.every && !$('#mlogEveryInput').value) $('#mlogEveryInput').value = pre.every;
    mlogUpdateModalHints();
  });
  $('#mlogSaveBtn').addEventListener('click', saveMlogTask);
  $('#mlogTaskModal').addEventListener('keydown', (e)=>{ if(e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox' && e.target.id !== 'mlogWhoInput'){ e.preventDefault(); saveMlogTask(); } });   // Enter in "Assign to" adds the person
  $('#mlogDeleteBtn').addEventListener('click', deleteMlogTask);


  // ==================== WORKERS (viewer access) ====================
  // "<farm>-access" holds a salted hash of the farm password and the workers
  // who joined through the viewer. Kept apart from the farm file so an older
  // app version syncing the farm can never drop it.
  let accessData = null, accessBusy = false;
  function accessFarm(){ return ghFarmName ? ghFarmName + '-access' : null; }
  function accessUrl(){ return FarmSync.url(accessFarm()); }
  // One entry per worker (matched by name), each with the phones they joined from.
  // Also folds older one-entry-per-phone records and same-name duplicates together.
  function memberKey(n){ return String(n || '').trim().replace(/\s+/g, ' ').toLowerCase(); }
  function normAccess(d){
    d = d && typeof d === 'object' ? d : {};
    const byName = new Map();
    (Array.isArray(d.members) ? d.members : []).forEach(m=>{
      if(!m || !memberKey(m.name)) return;
      const devs = Array.isArray(m.devices) ? m.devices : (m.id ? [{ id: m.id, device: m.device || '', joinedAt: m.joinedAt || 0 }] : []);
      const k = memberKey(m.name);
      let p = byName.get(k);
      if(!p){ p = { id: m.id, name: String(m.name).trim().replace(/\s+/g, ' '), joinedAt: m.joinedAt || 0, devices: [] }; byName.set(k, p); }
      else if(m.joinedAt && (!p.joinedAt || m.joinedAt < p.joinedAt)) p.joinedAt = m.joinedAt;
      devs.forEach(dv=>{ if(dv && dv.id && !p.devices.some(x=> x.id === dv.id)) p.devices.push({ id: dv.id, device: dv.device || '', joinedAt: dv.joinedAt || 0 }); });
    });
    return { password: d.password || null, members: [...byName.values()].filter(p=> p.devices.length) };
  }
  async function fetchAccessFile(){
    const res = await fetch(accessUrl(), { cache:'no-store' });
    if(res.status === 404) return { data:null, sha:null };
    if(!res.ok) throw new Error('Access load failed ' + res.status);
    const j = await res.json();
    if(j.notFound) return { data:null, sha:null };
    return { data: j.data || null, sha: j.sha || null };
  }
  async function updateAccessFile(mutate, retry){
    retry = retry || 0;
    const cur = await fetchAccessFile();
    const next = normAccess(cloneData(cur.data || {}));
    mutate(next);
    const res = await fetch(accessUrl(), { method:'PUT', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify({ sha: cur.sha, data: next }) });
    if((res.status === 409 || res.status === 422) && retry < 4){ await new Promise(r=> setTimeout(r, 350 * (retry + 1))); return updateAccessFile(mutate, retry + 1); }
    if(!res.ok) throw new Error('Access save failed ' + res.status);
    accessData = next;
    return next;
  }
  function knownMembersKey(){ return 'cw-known-members-' + (ghPath || 'none'); }
  // Loads the worker list; tells the manager when someone new has joined since this device last looked.
  async function loadAccess(silent){
    if(!ghPath){ accessData = null; renderAccess(); return; }
    try{
      accessData = normAccess((await fetchAccessFile()).data);
      let known = null, knownDevs = null;
      try{ known = JSON.parse(CWStore.getItem(knownMembersKey()) || 'null'); }catch(e){}
      try{ knownDevs = JSON.parse(CWStore.getItem(knownMembersKey() + '-devices') || 'null'); }catch(e){}
      const ids = accessData.members.map(m=> m.id);
      const devIds = accessData.members.flatMap(m=> m.devices.map(d=> d.id));
      if(Array.isArray(known)){
        const fresh = accessData.members.filter(m=> !known.includes(m.id));
        // An existing worker joining from another phone — shown so a wrong "Yes, that's me" doesn't go unnoticed.
        const added = Array.isArray(knownDevs) ? accessData.members.filter(m=> known.includes(m.id))
          .flatMap(m=> m.devices.filter(d=> !knownDevs.includes(d.id)).map(d=> `${m.name} added a device${d.device ? ' (' + d.device + ')' : ''}`)) : [];
        const msgs = [];
        if(fresh.length) msgs.push(fresh.length === 1 ? `${fresh[0].name} joined the farm` : `${fresh.length} workers joined the farm`);
        msgs.push(...added);
        if(msgs.length) showToast(msgs.join(' · ') + '.');
        accessNewIds = new Set([...accessNewIds, ...fresh.map(m=> m.id)]);
      }
      try{ CWStore.setItem(knownMembersKey(), JSON.stringify(ids)); CWStore.setItem(knownMembersKey() + '-devices', JSON.stringify(devIds)); }catch(e){}
      renderAccess();
      refreshAssigneeDatalist();
    }catch(e){
      if(!silent) showToast('Could not load workers. Check your connection.', true);
      renderAccess(true);
    }
    fkRefresh();
  }
  let accessNewIds = new Set();
  function accessMembersCount(){ return (ghPath && accessData && accessData.members) ? accessData.members.length : 0; }
  function renderAccess(failed){
    const list = $('#accessMembers'), cnt = $('#accessCount');
    if(!list) return;
    window.__cwWorkersCount = accessMembersCount();
    const wb = $('#csWorkersBd'); if(wb){ wb.hidden = !window.__cwWorkersCount; wb.textContent = window.__cwWorkersCount; }
    renderManagerFields();
    renderFkPanel();
    const connected = !!ghPath;
    $('#accessRefreshBtn').disabled = !connected;
    if(!connected){ list.innerHTML = '<p class="st-hint">Connect to a farm to see who has joined.</p>'; cnt.textContent = ''; return; }
    if(!accessData){ list.innerHTML = failed ? '<p class="st-hint">Could not load. Check your connection.</p>' : ''; cnt.textContent = ''; return; }
    const members = accessData.members.slice().sort((a,b)=> (b.joinedAt || 0) - (a.joinedAt || 0));
    cnt.textContent = members.length || '';
    if(!members.length){ list.innerHTML = '<p class="st-hint">No workers have joined yet. Send them the invite (Copy invite above) and the farm password.</p>'; return; }
    list.innerHTML = members.map(m=>{
      const name = m.name || 'Worker';
      const when = m.joinedAt ? `Joined ${formatFull(dateKey(new Date(m.joinedAt)))}` : 'Joined';
      const devs = m.devices || [];
      const devTxt = devs.length > 1 ? `${devs.length} devices` : (devs[0] && devs[0].device) || '';
      const devTitle = devs.map(x=> x.device || 'Device').join(', ');
      return `<div class="access-row"><span class="access-avatar" style="background:${colorForAssignee(name)}">${escapeHtml(initialsForAssignee(name))}</span>
        <span class="access-text"><span class="access-name">${escapeHtml(name)}${accessNewIds.has(m.id) ? '<span class="access-new">New</span>' : ''}</span><span class="access-sub" title="${escapeHtmlAttr(devTitle)}">${escapeHtml(when)}${devTxt ? ' · ' + escapeHtml(devTxt) : ''}</span></span>
        <button type="button" class="access-remove" data-id="${escapeHtmlAttr(m.id)}" aria-label="Remove ${escapeHtmlAttr(name)} from this farm${devs.length > 1 ? ' (all ' + devs.length + ' devices)' : ''}">Remove</button></div>`;
    }).join('');
  }
  // ==================== PASSWORDS (sync server keys, see ../js/farmkey.js) ====================
  // Set in the old app › Account › Security: the manager password (this app and the old app) and the
  // farm password (workers in the Viewer). Here it only shows the state and signs this device in.
  let fkInfo = null, fkLoading = false;
  const FK_TEXT = { wrong:'Incorrect password.', left:'{n} attempts remaining.', left1:'1 attempt remaining.', wait:'Too many incorrect attempts. Please try again in {m} minutes.', wait1:'Too many incorrect attempts. Please try again in 1 minute.', noSetup:'There is no shared farm with that name. Check the spelling.', offline:'Unable to connect. Check your connection and try again.' };
  function fkSignedIn(){ return !!(window.FarmKey && ghFarmName && fkInfo && fkInfo.setup && FarmKey.get(ghFarmName, 'manager')); }
  async function fkPromptSignIn(j){
    if(!ghFarmName || !window.FarmKey || dzDeleting) return;
    if(j && j.noFarm && await dzCheckGone()) return;
    FarmKey.prompt({ title:`Sign in to ${ghFarmName}`,
      text: j && j.needKey ? 'This farm is locked. Enter the manager password once on this device to keep syncing.' : j && j.signedOut ? 'This device was signed out of the farm. Enter the manager password to sync again.' : 'This farm now uses passwords. Enter the manager password once on this device.',
      label:'Manager password', button:'Sign in', later: j ? null : 'Later',
      onSubmit: async pw=>{
        const e = await FarmKey.signIn(ghFarmName, pw, settings.manager || 'Manager');
        if(e) return e;
        showToast('Signed in. Syncing…');
        fkRefresh(); pullFromGithub(true);
        return null;
      } });
  }
  async function fkRefresh(){
    const shared = ghPath && CWFarms.isShared(ghPath.replace(/\.json$/, ''));
    if(!window.FarmKey || !shared || fkLoading){ if(!shared){ fkInfo = null; renderFkPanel(); } return; }
    fkLoading = true;
    try{ fkInfo = await FarmKey.info(ghFarmName); }finally{ fkLoading = false; }
    renderFkPanel();
    // Once a day: the farm is shared but this device hasn't signed in yet.
    if(fkInfo && fkInfo.setup && !FarmKey.get(ghFarmName, 'manager')){
      const k = 'farmkey-asked-' + FarmKey.slug(ghFarmName), today = dateKey(new Date());
      let asked = null; try{ asked = CWStore.getItem(k); CWStore.setItem(k, today); }catch(e){}
      if(asked !== today) fkPromptSignIn(null);
    }
  }
  // Settings › Crew app: how the crew get in
  function renderFkPanel(){
    const panel = $('#fkPanel');
    if(!panel) return;
    const shared = ghPath && CWFarms.isShared(ghPath.replace(/\.json$/, ''));
    const mine = shared && window.FarmKey && FarmKey.get(ghFarmName, 'manager');
    const hint = !shared ? 'Share this farm first. Then your crew sign in to the Crew app with the farm name and the crew password.'
      : mine ? `Your crew sign in to the Crew app with the farm name <b>${escapeHtml(ghFarmName)}</b> and the crew password. Change it in Sharing &amp; passwords.`
      : 'This device isn\'t signed in to the shared farm yet.';
    const btn = !shared ? '<button class="st-btn st-btn-primary" id="fkGoShare" type="button">Share this farm ›</button>' : mine ? '<button class="st-btn" id="fkGoShare" type="button">Passwords ›</button>' : '<button class="st-btn st-btn-primary" id="fkSignInBtn" type="button">Sign in</button>';
    panel.innerHTML = `<div class="st-row-text"><span class="st-label">Crew password</span><span class="st-hint">${hint}</span></div>${btn}`;
    const sb = $('#fkSignInBtn'); if(sb) sb.addEventListener('click', ()=> fkPromptSignIn(null));
    const gs = $('#fkGoShare'); if(gs) gs.addEventListener('click', ()=> csShow('share', true));
  }

  async function removeAccessMember(id){
    const m = accessData && accessData.members.find(x=> x.id === id);
    if(!m) return;
    accessBusy = true;
    try{
      await updateAccessFile(d=>{ d.members = d.members.filter(x=> x.id !== id); });
      // With passwords on, their phones' keys stop working straight away.
      if(fkSignedIn()) await FarmKey.action('manage', { farm: ghFarmName, op:'revoke', deviceIds: (m.devices || []).map(d=> d.id) });
      try{ CWStore.setItem(knownMembersKey(), JSON.stringify(accessData.members.map(x=> x.id))); CWStore.setItem(knownMembersKey() + '-devices', JSON.stringify(accessData.members.flatMap(x=> x.devices.map(d=> d.id)))); }catch(e){}
      addHistory('Workers', `Removed ${m.name} from the farm`);
      showToast(`${m.name} removed${(m.devices || []).length > 1 ? ' from all ' + m.devices.length + ' devices' : ''}. They'll need the farm password to join again.`);
    }catch(e){ showToast('Could not remove the worker. Check your connection.', true); }
    accessBusy = false; renderAccess();
  }
  $('#accessRefreshBtn').addEventListener('click', ()=> loadAccess(false));
  $('#accessMembers').addEventListener('click', (e)=>{
    const b = e.target.closest('.access-remove');
    if(!b) return;
    if(!b.classList.contains('confirm')){
      $('#accessMembers').querySelectorAll('.access-remove.confirm').forEach(x=>{ x.classList.remove('confirm'); x.textContent = 'Remove'; });
      b.classList.add('confirm'); b.textContent = 'Confirm';
      clearTimeout(b._t); b._t = setTimeout(()=>{ b.classList.remove('confirm'); b.textContent = 'Remove'; }, 3000);
      return;
    }
    removeAccessMember(b.dataset.id);
  });
  function openDrawer(sel){
    closeAllTaskMenus();
    $(sel).classList.add('open');
    $('#scrim').classList.add('show');
  }
  function closeOverlays(){
    $('#historyDrawer').classList.remove('open');
    BODY.querySelectorAll('.prep-modal.open').forEach(x=> x.classList.remove('open'));
    $('#reportsDrawer').classList.remove('open');
    $('#ptypesModal').classList.remove('open');
    $('#mtSumModal').classList.remove('open');
    BODY.classList.remove('mt-open');
    $('#mlogHistDrawer').classList.remove('open');
    $('#mlogTaskModal').classList.remove('open');
    $('#cwSettingsDrawer').classList.remove('open');
    $('#dayModal').classList.remove('open');
    $('#taskDetailModal').classList.remove('open');
    $('#editTaskModal').classList.remove('open');
    $('#batchModal').classList.remove('open');
    $('#eventModal').classList.remove('open');
    $('#reportModal').classList.remove('open');
    $('#newReportModal').classList.remove('open');
    $('#addTasksSheet').classList.remove('open');
    $('#cwBatchInfoModal').classList.remove('open');
    // leaving the guide with edits not applied: keep the draft and say so (it reopens on Edit guide)
    try{ if($('#guideModal').classList.contains('open') && guideDirtyCount()) showToast('Guide changes not applied yet — they wait for you in Farm guide › Edit guide.'); }catch(e){}
    $('#guideModal').classList.remove('open'); BODY.classList.remove('guide-open');
    BODY.classList.remove('settings-open');
    $('#startRepairModal').classList.remove('open');
    $('#overdueModal').classList.remove('open');
    $('#bulkDeleteModal').classList.remove('open');
    $('#backlogModal').classList.remove('open');
    $('#seriesDeleteModal').classList.remove('open');
    $('#auditConflictModal').classList.remove('open');
    $('#copyModal').classList.remove('open');
    $('#wxModal').classList.remove('open');
    wxDetailKey = null;
    $('#searchModal').classList.remove('open');
    $('#restoreModal').classList.remove('open');
    BODY.querySelector('.sidebar').classList.remove('open');
    $('#quickAddSheet').classList.add('hidden');
    $('#cwMoreSheet').classList.add('hidden');
    $('#scrim').classList.remove('show');
    dayModalOpenKey = null;
    editingTaskId = null;
    pendingReportTask = null; prepTaskReturn = false;
    deleteAllPending = false;
    overdueModalOpen = false;
    pendingSeriesDeleteId = null;
    copySourceMode = null;
    copySourceTaskId = null;
    copySourceDayKey = null;
    currentReportId = null;
    mlogHistId = null;
    mlogEditId = null;
  }
  function toggleSidebar(){
    const sb = BODY.querySelector('.sidebar');
    const willOpen = !sb.classList.contains('open');
    closeOverlays();
    if(willOpen){ sb.classList.add('open'); $('#scrim').classList.add('show'); }
  }
  $('#sidebarToggleBtn').addEventListener('click', toggleSidebar);
  // Desktop: the full-height sidebar can be hidden; remembered on this device
  function setSidebarCollapsed(on){
    // slide, only when the button is pressed (not on page load)
    BODY.classList.add('sb-anim');
    clearTimeout(setSidebarCollapsed.t);
    setSidebarCollapsed.t = setTimeout(()=>{ BODY.classList.remove('sb-anim'); if(viewMode==='kanban' && kanbanEdgeFadeUpdater) kanbanEdgeFadeUpdater(); }, 360);
    BODY.classList.toggle('sb-collapsed', !!on);
    try{ CWStore.setItem('sb-collapsed', on ? '1' : ''); }catch(e){}
    if(viewMode==='kanban' && kanbanEdgeFadeUpdater) kanbanEdgeFadeUpdater();
  }
  try{ if(CWStore.getItem('sb-collapsed') === '1') BODY.classList.add('sb-collapsed'); }catch(e){}
  $('#sbCollapseBtn').addEventListener('click', ()=> setSidebarCollapsed(true));
  $('#sbMobileClose').addEventListener('click', closeOverlays);
  $('#sbExpandBtn').addEventListener('click', ()=> setSidebarCollapsed(false));
  $('#srExpandBtn').addEventListener('click', ()=> setSidebarCollapsed(false));
  $('#srBatchBtn').addEventListener('click', e=>{ const n = e.currentTarget.dataset.cb; if(n) openBatchInfo(n); });
  BODY.querySelectorAll('#sbRail [data-rail]').forEach(el=> el.addEventListener('click', ()=>{
    const k = el.dataset.rail;
    if(k==='newbatch'){ $('#openBatchModalBtn').click(); return; }
    if(k==='newaudit'){ $('#openEventModalBtn').click(); return; }
    // Section icons: open the sidebar at that section
    setSidebarCollapsed(false);
    const tog = $('#' + k + 'CollapseBtn'), body = $('#' + k + 'SectionBody');
    if(tog && body && body.classList.contains('collapsed')) tog.click();
    const sec = tog && tog.closest('.sb-sec');
    if(sec){
      requestAnimationFrame(()=> sec.scrollIntoView({ block:'start', behavior:'smooth' }));
      sec.classList.remove('sr-flash'); void sec.offsetWidth; sec.classList.add('sr-flash');
    }
  }));
  $('#navBoardBtn').addEventListener('click', ()=>{ closeOverlays(); viewMode='kanban'; syncViewButtons(); renderAll(); });

  $('#navAgendaBtn').addEventListener('click', ()=>{ viewMode='list'; syncViewButtons(); renderAll(); });
  $('#navMonthBtn').addEventListener('click', ()=>{
    if(viewMode!=='month' && viewMode!=='year' && viewMode!=='day'){
      // Phones open the Calendar on the Year view (tap a month to go into it)
      viewMode = cwVW() < 760 ? 'year' : (settings.calendarDensity === 'day' ? 'day' : 'month');
    }
    syncViewButtons(); renderAll();
  });
  $('#navBatchBtn').addEventListener('click', ()=>{ const cb = currentOrNextBatch(); if(cb) openBatchInfo(cb.number); else { closeOverlays(); showToast('No batch yet — tap New batch on the Batch page.'); } });
  // Menu's Light / Dark switch and its Settings button
  const pmThemeSync = ()=>{ const dark = BODY.classList.contains('theme-dark'); BODY.querySelectorAll('[data-pm-theme]').forEach(b=>{ const on = (b.dataset.pmTheme === 'dark') === dark; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); };
  BODY.querySelectorAll('[data-pm-theme]').forEach(b=> b.addEventListener('click', ()=>{ if((b.dataset.pmTheme === 'dark') !== BODY.classList.contains('theme-dark')) $('#moreThemeToggleBtn').click(); setTimeout(pmThemeSync, 30); }));
  $('#pmSettingsBtn').addEventListener('click', ()=> $('#moreSettingsBtn').click());
  $('#navMoreBtn').addEventListener('click', ()=>{
    pmThemeSync();
    closeOverlays();
    const sl = $('#menuSyncLine'), si = $('#saveIndicator');
    if(sl && si){ sl.textContent = (si.querySelector('.sync-label') || si).textContent.trim(); sl.className = 'menu-sync ' + si.className.replace('sync-status', '').trim(); }
    $('#cwMoreSheet').classList.remove('hidden');
    $('#scrim').classList.add('show');
  });


  // ---------- Add tasks sheet (phones & tablets): pick a day, then tap frequent and backlog tasks ----------
  let atDay = null, atSel = new Set();
  function viewingDayKey(){
    const today = dateKey(new Date());
    if(viewMode === 'list') return agendaDayKey();
    if(viewMode === 'day') return dateKey(currentDate);
    if(viewMode === 'kanban'){
      const mon = getMonday(currentDate); const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
      return (today >= dateKey(mon) && today <= dateKey(sun)) ? today : dateKey(mon);
    }
    return today;
  }
  function useAddTasksSheet(){ return cwVW() <= 1024 || window.matchMedia('(hover: none)').matches; }
  function openAddTasks(day, preselect){
    closeOverlays();
    atDay = day || viewingDayKey();
    atSel = new Set(preselect || []);
    $('#atNewInput').value = '';
    renderAddTasks();
    openDrawer('#addTasksSheet');
  }
  function renderAddTasks(){
    const today = dateKey(new Date()), tomorrow = addDaysStr(today, 1);
    const days = $('#atDays'); days.innerHTML = '';
    const mk = (key, label)=>{ const b = document.createElement('button'); b.type = 'button'; b.className = 'at-day' + (atDay === key ? ' active' : ''); b.textContent = label; b.addEventListener('click', ()=>{ atDay = key; renderAddTasks(); }); days.appendChild(b); };
    mk(today, 'Today'); mk(tomorrow, 'Tomorrow');
    if(atDay !== today && atDay !== tomorrow) mk(atDay, toDateObj(atDay).toLocaleDateString(undefined, { weekday:'short', day:'numeric', month:'short' }));
    const pick = document.createElement('input'); pick.type = 'date'; pick.className = 'at-date' + ((atDay !== today && atDay !== tomorrow) ? ' active' : ''); pick.value = atDay; pick.setAttribute('aria-label', 'Pick a date');
    pick.addEventListener('change', ()=>{ if(pick.value){ atDay = pick.value; renderAddTasks(); } });
    days.appendChild(pick);
    const q = ($('#atNewInput').value || '').trim().toLowerCase();
    $('#atNewAddBtn').disabled = !q;
    const onDay = new Set(tasks.filter(t=> t.date === atDay).map(t=> (t.name || '').trim().toLowerCase()));
    // Frequent tasks
    const fBox = $('#atFreq'); fBox.innerHTML = '';
    const freq = frequentTemplates.filter(f=> !q || (f.name || '').toLowerCase().includes(q));
    if(!frequentTemplates.length) fBox.innerHTML = '<div class="at-empty">No frequent tasks yet — tick "Save as a frequent task" when you add one.</div>';
    else if(!freq.length) fBox.innerHTML = '<div class="at-empty">No frequent task matches.</div>';
    freq.forEach(f=>{
      const key = 'f:' + f.id, already = onDay.has((f.name || '').trim().toLowerCase());
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'at-chip' + (atSel.has(key) ? ' sel' : '') + (already ? ' on-day' : '');
      b.innerHTML = '<span class="at-tick">✓</span><span class="task-icon"></span><span class="at-nm"></span>';
      renderTaskIcon(b.querySelector('.task-icon'), f.name, f.icon);
      b.querySelector('.at-nm').textContent = f.name;
      if(already) b.title = 'Already on this day';
      b.addEventListener('click', ()=>{ atSel.has(key) ? atSel.delete(key) : atSel.add(key); renderAddTasks(); });
      fBox.appendChild(b);
    });
    // Backlog
    const backlog = tasks.filter(t=> !t.date && t.status !== 'done');
    $('#atBacklogCount').textContent = backlog.length ? `(${backlog.length})` : '';
    const bBox = $('#atBacklog'); bBox.innerHTML = '';
    const bl = backlog.filter(t=> !q || (t.name || '').toLowerCase().includes(q));
    if(!backlog.length) bBox.innerHTML = '<div class="at-empty">Backlog is empty.</div>';
    else if(!bl.length) bBox.innerHTML = '<div class="at-empty">No backlog task matches.</div>';
    bl.forEach(t=>{
      const key = 'b:' + t.id;
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'at-bl' + (atSel.has(key) ? ' sel' : '');
      b.innerHTML = '<span class="at-box">' + (atSel.has(key) ? '✓' : '') + '</span><span class="task-icon"></span><span class="at-nm"></span>' + (t.priority === 'high' ? '<span class="at-hi">High</span>' : '');
      renderTaskIcon(b.querySelector('.task-icon'), t.name, t.icon);
      b.querySelector('.at-nm').textContent = t.name;
      b.addEventListener('click', ()=>{ atSel.has(key) ? atSel.delete(key) : atSel.add(key); renderAddTasks(); });
      bBox.appendChild(b);
    });
    // Footer
    const n = atSel.size, btn = $('#atAddBtn');
    const dayLabel = atDay === today ? 'Today' : atDay === tomorrow ? 'Tomorrow' : toDateObj(atDay).toLocaleDateString(undefined, { weekday:'short', day:'numeric', month:'short' });
    btn.disabled = !n;
    btn.textContent = n ? `Add ${n} task${n === 1 ? '' : 's'} to ${dayLabel}` : 'Select tasks to add';
  }
  function commitAddTasks(){
    if(!atSel.size || !atDay) return;
    const snap = captureUndo();
    let added = 0, skipped = 0;
    atSel.forEach(key=>{
      const id = key.slice(2);
      if(key.startsWith('f:')){
        const f = frequentTemplates.find(x=> x.id === id); if(!f) return;
        const norm = (f.name || '').trim().toLowerCase();
        if(tasks.some(t=> t.date === atDay && (t.name || '').trim().toLowerCase() === norm)){ skipped++; return; }
        addTask(f.name, f.icon, atDay); added++;
      } else {
        const t = tasks.find(x=> x.id === id); if(!t) return;
        addHistory('Scheduled', `${taskLabel(t)} moved from Backlog to ${formatShort(atDay)}`);
        t.date = atDay; added++;
      }
    });
    persist();
    closeOverlays();
    renderAll();
    if(added) offerUndo(`Added ${added} task${added === 1 ? '' : 's'} to ${formatShort(atDay)}` + (skipped ? ` · ${skipped} already there` : ''), snap);
    else showToast('Those tasks are already on that day.');
  }
  function addNewTaskFromSheet(){
    const name = ($('#atNewInput').value || '').trim(); if(!name || !atDay) return;
    const snap = captureUndo();
    addTask(name, guessIcon(name), atDay);
    persist();
    $('#atNewInput').value = '';
    renderAll();
    renderAddTasks();
    offerUndo(`Added "${name}" to ${formatShort(atDay)}`, snap);
  }
  $('#closeAddTasksSheet').addEventListener('click', closeOverlays);
  $('#atAddBtn').addEventListener('click', commitAddTasks);
  $('#atNewAddBtn').addEventListener('click', addNewTaskFromSheet);
  $('#atNewInput').addEventListener('input', renderAddTasks);
  $('#atNewInput').addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); addNewTaskFromSheet(); } });
  $('#atMoreBtn').addEventListener('click', ()=>{ const d = atDay, nm = ($('#atNewInput').value || '').trim(); closeOverlays(); openCreateTaskModal(d); if(nm){ $('#editTaskNameInput').value = nm; } });
  $('#atNewBatchBtn').addEventListener('click', ()=>{ closeOverlays(); openBatchModal(); });
  $('#atNewAuditBtn').addEventListener('click', ()=>{ closeOverlays(); openEventModal(); });
  // ---------- Current batch window (same content as the Crew app's Batch page) ----------
  function biD(k){ const p = String(k).slice(0,10).split('-').map(Number); return new Date(p[0], p[1]-1, p[2]); }
  function biDays(a, b){ return Math.round((biD(b) - biD(a)) / 86400000); }
  function biFmt(k, o){ return biD(k).toLocaleDateString(undefined, o || { day:'numeric', month:'short' }); }
  function biEsc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, c=> ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])); }
  function biInt(n){ return Math.round(n).toLocaleString(); }
  // x = { number, start, end, today, sheds:[{name, placement, cleanout}], birds:'loading'|null|{placed,now,picked,mort,pct,updated}, events:'loading'|null|[{name,date,color,batchNumber}] }
  function batchInfoHtml(x){
    const total = Math.max(1, biDays(x.start, x.end));
    const ended = x.today > x.end;
    const day = Math.min(total, Math.max(0, biDays(x.start, x.today)));
    const left = Math.max(0, biDays(x.today, x.end));
    const pct = Math.min(100, Math.round(day / total * 100));
    let h = `<div class="bi-hero"><div class="bi-hero-top"><span class="bi-chip">Batch #${biEsc(x.number)}</span><span class="bi-left">${ended ? 'Ended' : left ? left + ' day' + (left === 1 ? '' : 's') + ' left' : 'Last day'}</span></div>
      <div class="bi-day">Day ${day}<small> of ${total}</small></div>
      <div class="bi-bar"><span style="width:${pct}%"></span></div>
      <div class="bi-dates"><span>Placed ${biFmt(x.start, { day:'numeric', month:'short', year:'numeric' })}</span><span>Clean-out ${biFmt(x.end, { day:'numeric', month:'short', year:'numeric' })}</span></div></div>`;
    const sheds = (x.sheds || []).filter(s=> s.placement);
    if(sheds.length){
      h += `<div class="bi-sec">Shed age &amp; clean-out</div><div class="bi-table"><div class="bi-tr bi-th"><span>Shed</span><span>Age</span><span class="bi-num">Clean-out</span></div>`;
      sheds.forEach(s=>{
        const co = s.cleanout || x.end, done = x.today > co, notYet = x.today < s.placement;
        const coLeft = biDays(x.today, co);
        h += `<div class="bi-tr${done ? ' done' : ''}"><span class="bi-s">${biEsc(s.name)}</span><span class="bi-a">${done ? '✓' : notYet ? '—' : 'Day ' + biDays(s.placement, x.today)}</span><span class="bi-o"><b>${biFmt(co)}</b><small>${done ? 'Cleaned out' : coLeft + ' day' + (coLeft === 1 ? '' : 's') + ' left'}</small></span></div>`;
      });
      h += `</div>`;
    }
    h += `<div class="bi-sec">Audits &amp; events</div>`;
    if(x.events === 'loading') h += `<div class="bi-note">Loading audits…</div>`;
    else if(!x.events) h += `<div class="bi-note">Audits and events show here from Tasks.</div>`;
    else {
      const up = x.events.filter(e=> e.date >= x.today).sort((a,b)=> a.date.localeCompare(b.date)).slice(0, 8);
      if(!up.length) h += `<div class="bi-note">No audits or events coming up.</div>`;
      up.forEach(e=>{
        const d = biDays(x.today, e.date);
        h += `<div class="bi-ev"><span class="bi-dot" style="background:${DEFAULT_EVENT_COLOR}"></span><span class="bi-ev-t"><b>${biEsc(e.batchNumber ? e.name + ' · #' + e.batchNumber : e.name)}</b><small>${biFmt(e.date, { weekday:'short', day:'numeric', month:'short' })}</small></span><span class="bi-when">${d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : 'in ' + d + ' days'}</span></div>`;
      });
    }
    return h;
  }
  // Dates arrive as 'YYYY-MM-DD' or full ISO times saved in UTC: read them as the local calendar day
  function biNorm(v){ if(!v) return ''; if(v instanceof Date) return isNaN(v) ? '' : biKey(v); return prodDay(v) || ''; }
  function biKey(d){ return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }

  function currentOrNextBatch(){
    const today = dateKey(new Date());
    return batches.filter(b=> b.start && b.end && today >= b.start && today <= b.end).sort((a,b)=> b.start.localeCompare(a.start))[0]
      || batches.filter(b=> b.start && b.start > today).sort((a,b)=> a.start.localeCompare(b.start))[0] || null;
  }
  // Batch window extras (CluckWise only): other running batches, and this batch's archive
  function biExtraHtml(b, showArchive){
    const today = dateKey(new Date());
    let h = '';
    const others = batches.filter(x=> x.number !== b.number && x.start && x.end && today >= x.start && today <= x.end);
    if(others.length) h += `<div class="bi-sec">Also running</div><div class="bi-others">${others.map(x=> `<button type="button" class="bi-other" data-bi-batch="${escapeHtmlAttr(x.number)}"><span class="batch-swatch" style="background:${colorForBatchNumber(x.number)}"></span>Batch ${escapeHtml(x.number)} · Day ${batchAgeOn(x, today)}</button>`).join('')}</div>`;
    if(b.archived){
      const list = archivedTasks.filter(t=> t._archived === b.number).sort((x,y)=> (y.date || '').localeCompare(x.date || ''));
      h += `<div class="bi-sec">Archive</div><div class="bi-arc"><div class="bi-arc-head"><span>📦 ${b.archived.count} completed task${b.archived.count === 1 ? '' : 's'} archived ${formatShort(dateKey(new Date(b.archived.at)))}</span>${b.archived.count ? `<button type="button" class="bi-arc-btn" data-bi-arc="${escapeHtmlAttr(b.number)}">${showArchive ? 'Hide' : 'Show'}</button>` : ''}</div>`;
      if(showArchive){
        if(!list.length) h += `<div class="bi-note">Loading the archive…</div>`;
        let last = '';
        list.forEach(t=>{ if(t.date !== last){ last = t.date; h += `<div class="bi-arc-day">${escapeHtml(formatFullWithWeekday(t.date))}</div>`; } h += `<div class="bi-arc-row"><span>✓ ${escapeHtml(t.name)}</span>${(t.assignees||[]).length ? `<small>${escapeHtml(t.assignees.join(', '))}</small>` : ''}</div>`; });
      }
      h += `</div>`;
    }
    return h;
  }
  let biShowing = null, biShowArchive = false;
  // Each shed's changeover between the two live batches: old batch → empty (clean & prep) → new batch
  function cwChangeoverHtml(){
    const live = liveBatches(); if(live.length < 2) return '';
    const old = live[0], nu = live[live.length - 1], today = dateKey(new Date());
    const ids = [...new Set((old.sheds || []).map(x=> String(x.shed)).concat((nu.sheds || []).map(x=> String(x.shed))))].sort((a,b)=> a.localeCompare(b, undefined, { numeric:true }));
    if(!ids.length) return '';
    const all = [];
    ids.forEach(id=>{ const o = (old.sheds || []).find(x=> String(x.shed) === id) || {}, n = (nu.sheds || []).find(x=> String(x.shed) === id) || {};
      [o.placement, o.cleanout, n.placement, n.cleanout].forEach(d=> d && all.push(d)); });
    const from = [today, ...all].filter(d=> d >= addDaysStr(today, -7)).sort()[0] || today;
    const to = addDaysStr(from, 34);
    const span = Math.round((toDateObj(to) - toDateObj(from)) / 86400000);
    const x = d=> Math.max(0, Math.min(100, Math.round((toDateObj(d < from ? from : d > to ? to : d) - toDateObj(from)) / 86400000 / span * 1000) / 10));
    const seg = (a, b, cls, label)=> (a && b && b > from && a < to) ? `<span class="co-seg ${cls}" style="left:${x(a)}%;width:${Math.max(1.5, x(b) - x(a))}%" title="${escapeHtmlAttr(label)}">${escapeHtml(label)}</span>` : '';
    const rows = ids.map(id=>{
      const o = (old.sheds || []).find(x=> String(x.shed) === id) || {}, n = (nu.sheds || []).find(x=> String(x.shed) === id) || {};
      const oEnd = o.cleanout || old.end, nIn = n.placement || null;
      return `<div class="co-row"><b>Shed ${escapeHtml(id)}</b><div class="co-track">
        ${seg(o.placement || old.start, oEnd, 'old', '#' + old.number + ' · out ' + formatShort(oEnd))}
        ${nIn ? seg(oEnd, nIn, 'empty', 'empty ' + Math.max(0, Math.round((toDateObj(nIn) - toDateObj(oEnd)) / 86400000)) + ' d') : ''}
        ${nIn ? seg(nIn, n.cleanout || nu.end, 'new', '#' + nu.number + ' · in ' + formatShort(nIn)) : ''}
        <span class="co-today" style="left:${x(today)}%" title="Today"></span></div></div>`; }).join('');
    return `<section class="co-box"><div class="co-head"><b>Changeover</b><span>#${escapeHtml(old.number)} finishing · #${escapeHtml(nu.number)} starting · ${escapeHtml(formatShort(from))} – ${escapeHtml(formatShort(to))}</span></div>
      <div class="co-legend"><span><i class="old"></i>#${escapeHtml(old.number)}</span><span><i class="empty"></i>Empty · clean &amp; prep</span><span><i class="new"></i>#${escapeHtml(nu.number)}</span><span><i class="today"></i>Today</span></div>${rows}</section>`;
  }
  function openBatchInfo(number, showArchive){
    const b = batches.find(x=> String(x.number) === String(number)) || currentOrNextBatch();
    if(!b) return;
    closeOverlays();
    const today = dateKey(new Date());
    const info = { number: b.number, start: b.start, end: b.end, today,
      sheds: (b.sheds || []).slice().sort((x,y)=> String(x.shed).localeCompare(String(y.shed), undefined, { numeric:true })).map(sh=> ({ name: sh.shed, placement: sh.placement, cleanout: sh.cleanout || b.end })),
      events: events.map(e=> ({ name: e.name, date: e.date, color: e.color, batchNumber: e.batchNumber })) };
    biShowing = { b, info }; biShowArchive = !!showArchive;
    $('#biTitle').textContent = b.end < today ? `Batch #${b.number}` : today >= b.start ? 'Current batch' : 'Next batch';
    const paint = ()=>{ $('#biBody').innerHTML = cwChangeoverHtml() + batchInfoHtml(info) + biExtraHtml(b, biShowArchive); };
    paint();
    openDrawer('#cwBatchInfoModal');
    if(showArchive) loadArchives().then(()=>{ if(biShowing && biShowing.b === b && $('#cwBatchInfoModal').classList.contains('open')) paint(); });
  }
  $('#closeBatchInfo').addEventListener('click', closeOverlays);
  $('#biBody').addEventListener('click', (e)=>{
    const o = e.target.closest('[data-bi-batch]'); if(o){ openBatchInfo(o.dataset.biBatch); return; }
    const a = e.target.closest('[data-bi-arc]'); if(a && biShowing){ openBatchInfo(biShowing.b.number, !biShowArchive); }
  });
  // ---------- Farm guide (shared by CluckWise and the Viewer) ----------
  // Starting values follow general Ross 308 broiler guidance; the manager can edit
  // them in CluckWise Settings (saved in settings.guide and synced to the Viewer).
  const GUIDE_DEFAULTS = {
    temp: [[0,30],[3,28],[6,27],[9,26],[12,25],[15,24],[18,23],[21,22],[24,21],[27,20]],
    rh:   [[0,'60–70'],[7,'50–70']],
    dark: [[0,1],[7,6]]
  };
  const GUIDE_TEXT = {
    en: {
      g_title:'Farm guide', g_now:'Right now', g_day:'Day {n}', g_noBatch:'No batch running — showing day {n}. Use − / + to look at any age.',
      g_drink_t:'Drinker line', g_drink_0:"Nipple at the chicks' eye level. Chicks drink with the head slightly up.",
      g_drink_1:'Nipple just above the head. Birds reach up a little to drink, feet flat.',
      g_drink_2:'Raise the line as birds grow: birds stretch up to drink, feet flat on the litter — never on tip-toes or crouching.',
      g_feed_t:'Feeder pans', g_feed_0:'Pans down on the litter, flooded with feed. Extra feed on paper near the drinkers.',
      g_feed_1:"Lip of the pan level with the birds' backs. Raise the line as they grow.",
      g_temp_t:'Shed temperature', g_temp_v:'Target {t} °C', g_rh:'Humidity {rh} %',
      g_light_t:'Lighting', g_light_v:'{d} h dark each day', g_light_n:'Keep the dark hours in one block.',
      g_checks:'Quick checks',
      g_good_t:'Birds comfortable', g_good_s:'Spread evenly, eating, drinking and resting.', g_good_a:'All good — keep checking every walk.',
      g_hot_t:'Too hot', g_hot_s:'Panting, wings held out, birds along the walls or under the drinkers.', g_hot_a:'More air: raise ventilation or tunnel mode. Check water is flowing. Tell the manager.',
      g_cold_t:'Too cold', g_cold_s:'Huddling in groups, loud chirping, birds not eating.', g_cold_a:'Check heaters and the set point. Close drafts. Tell the manager.',
      g_litter_t:'Litter check', g_litter_s:'Squeeze a handful: it should stick together, then break apart.', g_litter_a:'Stays in a wet ball → too wet: report it. Dusty → too dry.',
      g_ratio_t:'Water : feed', g_ratio_s:'Birds drink about 1.6–2 times what they eat.', g_ratio_a:'Big jump or drop in water use? Check for leaks, heat or sick birds — report it.',
      g_sick_t:'Sick bird signs', g_sick_s:'Dull, fluffed up, eyes closed, not moving, wet or coloured droppings.', g_sick_a:'Note the shed and spot, take a photo and send a Report.',
      g_bio_t:'Biosecurity at the door', g_bio_s:'Change boots, wash or sanitise hands, use the footbath, sign the log.', g_bio_a:'No visitors without the manager’s OK.',
      g_signs:'Signs', g_do:'What to do', g_note:'Targets set by your farm manager.'
    },
    es: {
      g_title:'Guía de granja', g_now:'Ahora mismo', g_day:'Día {n}', g_noBatch:'No hay lote activo — mostrando el día {n}. Usa − / + para ver cualquier edad.',
      g_drink_t:'Línea de bebederos', g_drink_0:'Niple a la altura de los ojos de los pollitos. Beben con la cabeza un poco hacia arriba.',
      g_drink_1:'Niple justo encima de la cabeza. Las aves se estiran un poco para beber, con los pies planos.',
      g_drink_2:'Sube la línea a medida que crecen: se estiran para beber con los pies planos — nunca de puntillas ni agachadas.',
      g_feed_t:'Comederos', g_feed_0:'Platos en la cama, llenos de alimento. Alimento extra en papel cerca de los bebederos.',
      g_feed_1:'El borde del plato a la altura del lomo de las aves. Súbelos a medida que crecen.',
      g_temp_t:'Temperatura del galpón', g_temp_v:'Objetivo {t} °C', g_rh:'Humedad {rh} %',
      g_light_t:'Iluminación', g_light_v:'{d} h de oscuridad al día', g_light_n:'Mantén las horas de oscuridad en un solo bloque.',
      g_checks:'Revisiones rápidas',
      g_good_t:'Aves cómodas', g_good_s:'Repartidas, comiendo, bebiendo y descansando.', g_good_a:'Todo bien — sigue revisando en cada recorrido.',
      g_hot_t:'Demasiado calor', g_hot_s:'Jadeo, alas abiertas, aves en las paredes o bajo los bebederos.', g_hot_a:'Más aire: sube la ventilación o modo túnel. Revisa que corra el agua. Avisa al encargado.',
      g_cold_t:'Demasiado frío', g_cold_s:'Amontonadas, piando fuerte, sin comer.', g_cold_a:'Revisa calefactores y la temperatura fijada. Cierra corrientes. Avisa al encargado.',
      g_litter_t:'Revisión de cama', g_litter_s:'Aprieta un puñado: debe quedar unido y luego deshacerse.', g_litter_a:'Si queda una bola mojada → muy húmeda: repórtalo. Polvorienta → muy seca.',
      g_ratio_t:'Agua : alimento', g_ratio_s:'Las aves beben unas 1,6–2 veces lo que comen.', g_ratio_a:'¿Cambio grande en el consumo de agua? Busca fugas, calor o aves enfermas — repórtalo.',
      g_sick_t:'Señales de ave enferma', g_sick_s:'Decaída, plumas erizadas, ojos cerrados, quieta, heces húmedas o de color.', g_sick_a:'Anota el galpón y el lugar, toma una foto y envía un Reporte.',
      g_bio_t:'Bioseguridad en la puerta', g_bio_s:'Cambia de botas, lava o desinfecta las manos, usa el pediluvio, firma el registro.', g_bio_a:'Sin visitas sin permiso del encargado.',
      g_signs:'Señales', g_do:'Qué hacer', g_note:'Objetivos fijados por el encargado.'
    },
    tl: {
      g_title:'Gabay sa bukid', g_now:'Ngayon', g_day:'Araw {n}', g_noBatch:'Walang tumatakbong batch — ipinapakita ang araw {n}. Gamitin ang − / + para sa ibang edad.',
      g_drink_t:'Linya ng inuman', g_drink_0:'Nipple ay kapantay ng mata ng sisiw. Umiinom ang sisiw nang bahagyang nakatingala.',
      g_drink_1:'Nipple ay bahagyang nasa itaas ng ulo. Bahagyang tumitingala ang ibon, patag ang paa.',
      g_drink_2:'Itaas ang linya habang lumalaki: tumitingala ang ibon para uminom, patag ang paa — hindi nakatingkayad o nakayuko.',
      g_feed_t:'Pakainan', g_feed_0:'Nakababa ang pan sa sapin, puno ng pakain. Dagdag na pakain sa papel malapit sa inuman.',
      g_feed_1:'Ang gilid ng pan ay kapantay ng likod ng ibon. Itaas habang lumalaki.',
      g_temp_t:'Temperatura ng kulungan', g_temp_v:'Target {t} °C', g_rh:'Halumigmig {rh} %',
      g_light_t:'Ilaw', g_light_v:'{d} oras na dilim bawat araw', g_light_n:'Isang tuloy-tuloy na bloke ang dilim.',
      g_checks:'Mabilisang tsek',
      g_good_t:'Komportable ang ibon', g_good_s:'Pantay ang kalat, kumakain, umiinom at nagpapahinga.', g_good_a:'Ayos — patuloy na tumingin sa bawat ikot.',
      g_hot_t:'Masyadong mainit', g_hot_s:'Humihingal, nakabuka ang pakpak, nasa pader o ilalim ng inuman.', g_hot_a:'Dagdag hangin: taasan ang bentilasyon o tunnel. Tingnan kung umaagos ang tubig. Sabihan ang manager.',
      g_cold_t:'Masyadong malamig', g_cold_s:'Nagkukumpulan, malakas ang huni, hindi kumakain.', g_cold_a:'Tingnan ang heater at setting. Isara ang hangin na pumapasok. Sabihan ang manager.',
      g_litter_t:'Tsek ng sapin', g_litter_s:'Pisilin ang isang dakot: dumidikit muna, saka nabubuhaghag.', g_litter_a:'Kung basang bola → sobrang basa: i-report. Kung maalikabok → sobrang tuyo.',
      g_ratio_t:'Tubig : pakain', g_ratio_s:'Umiinom ang ibon ng mga 1.6–2 beses ng kinakain nito.', g_ratio_a:'Biglang taas o baba ng tubig? Tingnan ang tagas, init o may sakit — i-report.',
      g_sick_t:'Senyales ng may sakit', g_sick_s:'Matamlay, nakabuhaghag ang balahibo, nakapikit, hindi gumagalaw, basa o may kulay ang dumi.', g_sick_a:'Tandaan ang kulungan at lugar, kumuha ng litrato at mag-Report.',
      g_bio_t:'Biosecurity sa pinto', g_bio_s:'Magpalit ng bota, maghugas o mag-sanitize ng kamay, gamitin ang footbath, pumirma sa log.', g_bio_a:'Walang bisita nang walang pahintulot ng manager.',
      g_signs:'Senyales', g_do:'Gagawin', g_note:'Mga target na itinakda ng manager.'
    },
    id: {
      g_title:'Panduan kandang', g_now:'Saat ini', g_day:'Hari {n}', g_noBatch:'Tidak ada batch berjalan — menampilkan hari {n}. Pakai − / + untuk umur lain.',
      g_drink_t:'Jalur minum', g_drink_0:'Nipple setinggi mata anak ayam. Anak ayam minum dengan kepala sedikit mendongak.',
      g_drink_1:'Nipple sedikit di atas kepala. Ayam sedikit menjulur untuk minum, kaki rata.',
      g_drink_2:'Naikkan jalur seiring pertumbuhan: ayam menjulur ke atas untuk minum, kaki rata di litter — jangan berjinjit atau menunduk.',
      g_feed_t:'Tempat pakan', g_feed_0:'Piring pakan di litter, penuh pakan. Pakan tambahan di kertas dekat tempat minum.',
      g_feed_1:'Bibir piring setinggi punggung ayam. Naikkan seiring pertumbuhan.',
      g_temp_t:'Suhu kandang', g_temp_v:'Target {t} °C', g_rh:'Kelembapan {rh} %',
      g_light_t:'Pencahayaan', g_light_v:'{d} jam gelap per hari', g_light_n:'Jam gelap dalam satu blok.',
      g_checks:'Cek cepat',
      g_good_t:'Ayam nyaman', g_good_s:'Tersebar rata, makan, minum dan istirahat.', g_good_a:'Bagus — terus cek setiap keliling.',
      g_hot_t:'Terlalu panas', g_hot_s:'Terengah-engah, sayap terbuka, ayam di dinding atau di bawah tempat minum.', g_hot_a:'Tambah udara: naikkan ventilasi atau mode tunnel. Cek air mengalir. Beri tahu manajer.',
      g_cold_t:'Terlalu dingin', g_cold_s:'Bergerombol, berciap keras, tidak makan.', g_cold_a:'Cek pemanas dan setelan suhu. Tutup angin masuk. Beri tahu manajer.',
      g_litter_t:'Cek litter', g_litter_s:'Remas segenggam: menyatu sebentar lalu terurai.', g_litter_a:'Tetap bola basah → terlalu basah: laporkan. Berdebu → terlalu kering.',
      g_ratio_t:'Air : pakan', g_ratio_s:'Ayam minum sekitar 1,6–2 kali dari yang dimakan.', g_ratio_a:'Pemakaian air naik/turun tajam? Cek bocor, panas atau ayam sakit — laporkan.',
      g_sick_t:'Tanda ayam sakit', g_sick_s:'Lesu, bulu mengembang, mata tertutup, diam, kotoran basah atau berwarna.', g_sick_a:'Catat kandang dan lokasinya, ambil foto dan kirim Laporan.',
      g_bio_t:'Biosekuriti di pintu', g_bio_s:'Ganti sepatu bot, cuci atau sanitasi tangan, pakai footbath, isi buku tamu.', g_bio_a:'Tidak ada tamu tanpa izin manajer.',
      g_signs:'Tanda', g_do:'Yang dilakukan', g_note:'Target ditetapkan oleh manajer kandang.'
    }
  };
  // Ross 308 standards cards (2026-10-17)
  Object.assign(GUIDE_TEXT.en, { g_std:'Ross 308 standard · day {n}', g_wt_t:'Target weight', g_wt_u:'per bird', g_wt_gain:'+{g} g a day', g_wt_at:'Day {d}: {kg} kg',
    g_fd_t:'Feed per bird', g_fd_u:'per bird a day', g_fd_sofar:'Eaten so far: {kg} kg', g_fd_next:'Next 7 days · grams per bird',
    g_wa_t:'Water per bird', g_wa_u:'per bird a day', g_wa_r:'About {r}× the feed — up to double on hot days.', g_wa_sh:'Shed', g_wa_b:'Birds placed', g_wa_l:'Litres a day', g_wa_all:'All sheds',
    g_wa_none:'Add the birds placed in each shed (Settings › Farm & staff › the batch) to see litres per shed.', g_wa_pl:'Worked out from birds placed. Real use is a little lower as birds are lost.', g_std_note:'Ross 308 as-hatched standard. Your flock can sit a little above or below it.' });
  Object.assign(GUIDE_TEXT.es, { g_std:'Estándar Ross 308 · día {n}', g_wt_t:'Peso objetivo', g_wt_u:'por ave', g_wt_gain:'+{g} g al día', g_wt_at:'Día {d}: {kg} kg',
    g_fd_t:'Alimento por ave', g_fd_u:'por ave al día', g_fd_sofar:'Comido hasta hoy: {kg} kg', g_fd_next:'Próximos 7 días · gramos por ave',
    g_wa_t:'Agua por ave', g_wa_u:'por ave al día', g_wa_r:'Unas {r} veces el alimento — hasta el doble en días calurosos.', g_wa_sh:'Galpón', g_wa_b:'Aves al inicio', g_wa_l:'Litros al día', g_wa_all:'Todos',
    g_wa_none:'Anota las aves al inicio de cada galpón (en el lote) para ver los litros por galpón.', g_wa_pl:'Según las aves al inicio. El consumo real es algo menor al perder aves.', g_std_note:'Estándar Ross 308 mixto. Tu lote puede estar un poco por encima o por debajo.' });
  Object.assign(GUIDE_TEXT.tl, { g_std:'Pamantayan ng Ross 308 · araw {n}', g_wt_t:'Target na timbang', g_wt_u:'bawat ibon', g_wt_gain:'+{g} g bawat araw', g_wt_at:'Araw {d}: {kg} kg',
    g_fd_t:'Pakain bawat ibon', g_fd_u:'bawat ibon bawat araw', g_fd_sofar:'Nakain na: {kg} kg', g_fd_next:'Susunod na 7 araw · gramo bawat ibon',
    g_wa_t:'Tubig bawat ibon', g_wa_u:'bawat ibon bawat araw', g_wa_r:'Mga {r} beses ng pakain — hanggang doble kapag mainit.', g_wa_sh:'Kulungan', g_wa_b:'Ibong inilagay', g_wa_l:'Litro bawat araw', g_wa_all:'Lahat',
    g_wa_none:'Ilagay ang bilang ng ibong inilagay sa bawat kulungan (sa batch) para makita ang litro bawat kulungan.', g_wa_pl:'Batay sa ibong inilagay. Medyo mas mababa ang totoo habang may namamatay.', g_std_note:'Pamantayan ng Ross 308 (halo). Puwedeng bahagyang mas mataas o mababa ang inyong ibon.' });
  Object.assign(GUIDE_TEXT.id, { g_std:'Standar Ross 308 · hari {n}', g_wt_t:'Target bobot', g_wt_u:'per ekor', g_wt_gain:'+{g} g per hari', g_wt_at:'Hari {d}: {kg} kg',
    g_fd_t:'Pakan per ekor', g_fd_u:'per ekor per hari', g_fd_sofar:'Sudah dimakan: {kg} kg', g_fd_next:'7 hari ke depan · gram per ekor',
    g_wa_t:'Air per ekor', g_wa_u:'per ekor per hari', g_wa_r:'Sekitar {r}× pakan — bisa dua kali lipat saat panas.', g_wa_sh:'Kandang', g_wa_b:'Ayam masuk', g_wa_l:'Liter per hari', g_wa_all:'Semua',
    g_wa_none:'Isi jumlah ayam masuk di setiap kandang (di batch) untuk melihat liter per kandang.', g_wa_pl:'Dari jumlah ayam masuk. Pemakaian nyata sedikit lebih rendah karena ada yang mati.', g_std_note:'Standar Ross 308 campuran. Ayam Anda bisa sedikit di atas atau di bawahnya.' });
  function guideT(lang, key, vars){
    const s = (GUIDE_TEXT[lang] && GUIDE_TEXT[lang][key]) || GUIDE_TEXT.en[key] || key;
    return Object.keys(vars || {}).reduce((str, k)=> str.split('{' + k + '}').join(vars[k]), s);
  }
  function guideCfg(c){
    const ok = a => Array.isArray(a) && a.length && a.every(r=> Array.isArray(r) && r.length === 2 && isFinite(+r[0]));
    c = c || {};
    return { temp: ok(c.temp) ? c.temp : GUIDE_DEFAULTS.temp, rh: ok(c.rh) ? c.rh : GUIDE_DEFAULTS.rh, dark: ok(c.dark) ? c.dark : GUIDE_DEFAULTS.dark,
      text: (c.text && typeof c.text === 'object') ? c.text : {}, hidden: Array.isArray(c.hidden) ? c.hidden : [], custom: Array.isArray(c.custom) ? c.custom.filter(x=> x && x.id) : [] };
  }
  // value for an age from rows [[fromAge, value], ...] (the last row at or below the age)
  function guideAt(rows, age){
    let v = rows[0][1];
    rows.slice().sort((a,b)=> a[0]-b[0]).forEach(r=>{ if(age >= +r[0]) v = r[1]; });
    return v;
  }
  function guideEsc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, c=> ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])); }
  // Ross 308 standards (as-hatched, 2022 objectives): daily body weight (g) from the 44 g
  // day-old chick, and daily feed per bird (g) from the same table (2026-11-04; the old app forecasts keep their own
  // table in js/constants.js). Water ≈ 1.8 × feed at 21 °C.
  const GUIDE_ROSS_G = [44,62,81,102,125,151,181,213,249,288,330,376,425,477,533,592,655,720,789,860,935,1012,1092,1174,1258,1345,1434,1524,1616,1710,1805,1901,1999,2097,2196,2296,2396,2496,2597,2697,2798,2898,2998,3097,3197,3295,3393,3490,3586,3681,3776,3869,3961,4052,4142,4230,4318];
  const GUIDE_ROSS_FEED = [0,12,16,20,24,27,31,35,39,44,48,52,57,62,67,72,77,83,88,94,100,105,111,117,122,128,134,139,145,150,156,161,166,171,176,180,185,189,193,197,201,204,207,211,213,216,219,221,223,225,227,229,230,231,233,233,234,234,234,234,234];
  const GUIDE_WATER_RATIO = 1.8;
  function guideRossKg(age){
    const a = Math.max(0, Math.min(56, age)), d = Math.floor(a), n = Math.min(56, d + 1);
    return (GUIDE_ROSS_G[d] + (a - d) * (GUIDE_ROSS_G[n] - GUIDE_ROSS_G[d])) / 1000;
  }
  function guideFeedG(age){ return age <= 0 ? 0 : GUIDE_ROSS_FEED[Math.min(60, Math.floor(age))]; }
  function guideWaterMl(age){ return Math.round(guideFeedG(age) * GUIDE_WATER_RATIO); }
  function guideFeedSoFarKg(age){ let s = 0; for(let d = 1; d <= Math.min(60, age); d++) s += GUIDE_ROSS_FEED[d]; return s / 1000; }

  // ---- Drawings: a little shed scene for each card (fixed colours, readable in both themes) ----
  const G_DEFS = `<defs><linearGradient id="gg-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F4EFE4"/><stop offset="1" stop-color="#E9E0CD"/></linearGradient>
    <linearGradient id="gg-pipe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C3CDD8"/><stop offset=".45" stop-color="#8E9DAE"/><stop offset="1" stop-color="#5F6E80"/></linearGradient>
    <radialGradient id="gg-chick" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#FFE27A"/><stop offset="1" stop-color="#F2BC2A"/></radialGradient>
    <radialGradient id="gg-hen" cx=".45" cy=".3" r=".75"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#EDE4D1"/></radialGradient>
    <linearGradient id="gg-pan" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E05A3A"/><stop offset="1" stop-color="#A93A22"/></linearGradient></defs>`;
  const gRnd = (i, m)=> ((Math.sin(i * 12.9898 + m * 78.233) * 43758.5453) % 1 + 1) % 1;
  function gScene(w, h, ground, inner){
    let lit = '';
    for(let i = 0; i < 26; i++) lit += `<circle cx="${(gRnd(i, 1) * w).toFixed(1)}" cy="${(ground + 3 + gRnd(i, 2) * (h - ground - 5)).toFixed(1)}" r="${(0.8 + gRnd(i, 3) * 1.1).toFixed(1)}" fill="#A8834F" opacity=".55"/>`;
    return `<svg viewBox="0 0 ${w} ${h}" class="g-svg" aria-hidden="true">${G_DEFS}<rect width="${w}" height="${h}" fill="url(#gg-wall)"/><rect y="${ground}" width="${w}" height="${h - ground}" fill="#D7B988"/><rect y="${ground}" width="${w}" height="2" fill="#BE9A62"/>${lit}${inner}</svg>`;
  }
  // A chick (side view, facing right). x,y = feet on the ground; s = size.
  function gChick(x, y, s){
    return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-4 -7v7M4 -7v7M-8 0h7M1 0h7" stroke="#E07B22" stroke-width="1.8" stroke-linecap="round"/>
      <ellipse cx="0" cy="-16" rx="14" ry="11.5" fill="url(#gg-chick)"/><path d="M-9 -18q7-6 14 1q-7 6-14-1z" fill="#E8B21F"/>
      <circle cx="10" cy="-29" r="9" fill="url(#gg-chick)"/><circle cx="13.5" cy="-31" r="1.7" fill="#1E1A14"/><circle cx="14" cy="-31.6" r=".5" fill="#fff"/><path d="M18 -30.5l6.5 1.8-6.5 2.2z" fill="#E07B22"/></g>`;
  }
  // A grown broiler (side view, facing right). hy = head height above the feet (66 normal, 86 stretched up).
  function gBird(x, y, s, hy){
    hy = hy || 66; const hx = hy > 70 ? 28 : 26;
    return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-7 -22v19M6 -22v19" stroke="#E07B22" stroke-width="3.6" stroke-linecap="round"/><path d="M-14 -2h11M-1 -2h12" stroke="#E07B22" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M12 -46L${hx - 2} ${-hy + 4}" stroke="#CDBB97" stroke-width="17" stroke-linecap="round"/><path d="M12 -46L${hx - 2} ${-hy + 4}" stroke="#F8F3E8" stroke-width="14.6" stroke-linecap="round"/>
      <path d="M-27 -44q-14-12-8-28q10 6 16 20z" fill="#F7F2E6" stroke="#CDBB97" stroke-width="1.2"/>
      <ellipse cx="-2" cy="-40" rx="30" ry="21" fill="url(#gg-hen)" stroke="#CDBB97" stroke-width="1.2"/>
      <path d="M-20 -43q15-11 31 0q-11 14-31 0z" fill="#EAE0CA" stroke="#CDBB97" stroke-width="1"/>
      <circle cx="${hx}" cy="${-hy}" r="9.5" fill="#FBF8F1" stroke="#CDBB97" stroke-width="1.2"/>
      <path d="M${hx - 7} ${-hy - 6}q1-8 5-3q2-8 5-2q4-6 5 3z" fill="#D9442B"/><ellipse cx="${hx + 6}" cy="${-hy + 10}" rx="2.6" ry="4.2" fill="#D9442B"/>
      <circle cx="${hx + 3.5}" cy="${-hy - 1}" r="1.9" fill="#1E1A14"/><circle cx="${hx + 4.1}" cy="${-hy - 1.7}" r=".6" fill="#fff"/><path d="M${hx + 8.5} ${-hy - 2.5}l8 2.4-8 3z" fill="#E8A13A"/></g>`;
  }
  // Nipple drinker hanging from the line: tip at (x, tipY); cup under it from 4 days on.
  function gNipple(x, pipeY, tipY, cup){
    return `<rect x="${x - 2.5}" y="${pipeY + 4}" width="5" height="${tipY - pipeY - 8}" fill="#6F7E90"/><path d="M${x - 5} ${tipY - 6}h10l-2 6h-6z" fill="#4C5B6C"/>
      <path d="M${x} ${tipY + 1}q-3 4 0 6q3-2 0-6z" fill="#3A8DDE"/>${cup ? `<path d="M${x - 9} ${tipY + 2}h18l-4 6h-10z" fill="#C9D3DE" stroke="#8E9DAE" stroke-width=".8"/>` : ''}`;
  }
  function gPipe(w, y){ return `<path d="M30 0V${y}M${w - 30} 0V${y}" stroke="#9AA6B3" stroke-width="1.2"/><rect x="0" y="${y - 5}" width="${w}" height="10" rx="5" fill="url(#gg-pipe)"/>`; }
  function gLevel(x1, x2, y){ return `<path d="M${x1} ${y}H${x2}" stroke="#2F7FD0" stroke-width="1.4" stroke-dasharray="4 3"/><path d="M${x2 - 5} ${y - 4}l5 4-5 4" fill="none" stroke="#2F7FD0" stroke-width="1.4"/>`; }
  function guideDrinkerSvg(stage){
    const W = 200, H = 130, G = 118;
    if(stage === 0){ const tip = 79; return gScene(W, H, G, gPipe(W, tip - 22) + gNipple(122, tip - 22, tip, false) + gChick(92, G, 1.25) + gChick(40, G, 1.05) + gLevel(130, 196, tip)); }
    if(stage === 1){ const tip = 52; return gScene(W, H, G, gPipe(W, tip - 24) + gNipple(130, tip - 24, tip, true) + gBird(100, G, 0.82) + gChick(34, G, 0.95) + gLevel(142, 196, tip)); }
    const tip = 24; return gScene(W, H, G, gPipe(W, tip - 14) + gNipple(137, tip - 14, tip, true) + gBird(94, G, 1.02, 86) + gLevel(149, 196, tip));
  }
  function gPellets(cx, y, w, n){ let p = ''; for(let i = 0; i < n; i++) p += `<circle cx="${(cx - w / 2 + gRnd(i, 9) * w).toFixed(1)}" cy="${(y - gRnd(i, 4) * 4).toFixed(1)}" r="1.6" fill="${i % 3 ? '#B9863A' : '#9C6C28'}"/>`; return p; }
  function guideFeederSvg(stage){
    const W = 200, H = 130, G = 118;
    if(stage === 0){
      return gScene(W, H, G, `<path d="M8 ${G + 1}l14-9h64l-10 9z" fill="#FBFBF7" stroke="#D8D2C2"/>${gPellets(44, G - 2, 50, 22)}
        <path d="M112 ${G}l6-13h56l6 13z" fill="url(#gg-pan)"/><path d="M118 ${G - 13}q28-7 56 0" fill="#C9933F"/>${gPellets(146, G - 14, 46, 14)}
        ${gChick(66, G, 0.9)}${gChick(100, G, 1)}${gChick(30, G - 1, 0.8)}`);
    }
    const lip = 57;   // pan lip level with the bird's back
    return gScene(W, H, G, `<path d="M140 0V${lip - 26}" stroke="#9AA6B3" stroke-width="1.4"/><rect x="132" y="${lip - 26}" width="16" height="24" rx="3" fill="#B7C1CC" stroke="#8E9DAE"/>
      <path d="M112 ${lip + 12}l7-12h42l7 12z" fill="url(#gg-pan)"/><path d="M119 ${lip}q21-6 42 0" fill="#C9933F"/>${gPellets(140, lip, 38, 12)}<path d="M124 ${lip}v12M140 ${lip}v12M156 ${lip}v12" stroke="#7E2A18" stroke-width="1.2"/>
      ${gBird(70, G, 1)}${gLevel(4, 110, lip)}`);
  }
  // Thermometer filled to the target (scale 15–35 °C) and a 24-hour clock with the dark block.
  function guideThermoSvg(t){
    const f = Math.max(0, Math.min(1, (Number(t) - 15) / 20)), top = 10, bot = 74, y = bot - f * (bot - top);
    let ticks = ''; for(let i = 0; i <= 4; i++){ const ty = bot - i * (bot - top) / 4; ticks += `<path d="M32 ${ty.toFixed(1)}h6" stroke="#9AA6B3" stroke-width="1.2"/>`; }
    return `<svg viewBox="0 0 44 100" class="g-mini" aria-hidden="true"><rect x="12" y="4" width="16" height="78" rx="8" fill="#F4F1EA" stroke="#C9C2B2"/>${ticks}
      <rect x="16.5" y="${y.toFixed(1)}" width="7" height="${(86 - y).toFixed(1)}" rx="3.5" fill="#E2552F"/><circle cx="20" cy="86" r="11" fill="#E2552F" stroke="#C9C2B2"/><circle cx="17" cy="83" r="3" fill="#F08A6C"/></svg>`;
  }
  function guideClockSvg(dark){
    const d = Math.max(0, Math.min(24, Number(dark) || 0)), r = 30, C = 2 * Math.PI * r, dl = C * d / 24;
    return `<svg viewBox="0 0 80 80" class="g-mini" aria-hidden="true"><circle cx="40" cy="40" r="${r}" fill="none" stroke="#F5C842" stroke-width="11"/>
      <circle cx="40" cy="40" r="${r}" fill="none" stroke="#4A5AA8" stroke-width="11" stroke-dasharray="${dl.toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 40 40)"/>
      <path d="M46 31a10 10 0 1 0 0 18a8 8 0 1 1 0-18z" fill="#4A5AA8"/>${[0, 6, 12, 18].map(hr=>{ const a = hr / 24 * 2 * Math.PI; return `<circle cx="${(40 + 20.5 * Math.sin(a)).toFixed(1)}" cy="${(40 - 20.5 * Math.cos(a)).toFixed(1)}" r="1.2" fill="#9AA6B3"/>`; }).join('')}</svg>`;
  }
  // Floor plan seen from above: birds spread out / huddled / along the walls.
  function guideSpreadSvg(kind){
    const W = 220, H = 96; let birds = '', extra = '';
    const bird = (x, y, a)=> `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(0)})"><ellipse rx="5.4" ry="4" fill="#FBF8F1" stroke="#BFAF8E" stroke-width=".7"/><circle cx="5" cy="0" r="2.1" fill="#FBF8F1" stroke="#BFAF8E" stroke-width=".6"/><path d="M4.4 -1.4h1.6" stroke="#D9442B" stroke-width="1.1" stroke-linecap="round"/></g>`;
    for(let i = 0; i < 44; i++){
      let x, y;
      if(kind === 'good'){ x = 14 + gRnd(i, 1) * (W - 28); y = 12 + gRnd(i, 2) * (H - 24); }
      else if(kind === 'cold'){ const g = i % 3, cx = [62, 128, 172][g], cy = [40, 58, 32][g]; const a = gRnd(i, 3) * 6.28, rr = Math.sqrt(gRnd(i, 4)) * 15; x = cx + Math.cos(a) * rr; y = cy + Math.sin(a) * rr * .8; }
      else { const side = i % 4; x = side === 0 ? 12 + gRnd(i, 5) * 8 : side === 1 ? W - 12 - gRnd(i, 5) * 8 : 14 + gRnd(i, 6) * (W - 28); y = side >= 2 ? (side === 2 ? 30 + gRnd(i, 7) * 6 : 62 + gRnd(i, 7) * 6) : 12 + gRnd(i, 8) * (H - 24); }
      birds += bird(x, y, gRnd(i, 11) * 360);
    }
    if(kind === 'hot') extra = [60, 110, 160].map(x=> `<path d="M${x} 82q4-5 0-10t0-10" fill="none" stroke="#E2552F" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>`).join('');
    if(kind === 'cold') extra = `<path d="M196 72l6-3-4 5 6-2" fill="none" stroke="#2F7FD0" stroke-width="1.5"/><path d="M18 20l3 3m0-3l-3 3M24 74l3 3m0-3l-3 3" stroke="#2F7FD0" stroke-width="1.3"/>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="g-svg g-spread" aria-hidden="true"><rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="8" fill="#E5D3AE" stroke="#A88B5C" stroke-width="2"/>
      <path d="M10 33H${W - 10}M10 65H${W - 10}" stroke="#7FA6CF" stroke-width="2.2" stroke-dasharray="1 7" stroke-linecap="round"/><path d="M10 49H${W - 10}" stroke="#C0563A" stroke-width="2.2" stroke-dasharray="1 11" stroke-linecap="round"/>${birds}${extra}</svg>`;
  }
  // Ross weight curve 0–56 days with today's point.
  function guideWeightSvg(age){
    const W = 320, H = 150, x0 = 34, x1 = W - 10, y0 = H - 22, y1 = 10, X = d=> x0 + d / 56 * (x1 - x0), Y = kg=> y0 - kg / 4.5 * (y0 - y1);
    let path = '', area = '';
    for(let d = 0; d <= 56; d++){ path += (d ? 'L' : 'M') + X(d).toFixed(1) + ' ' + Y(guideRossKg(d)).toFixed(1); }
    area = path + `L${X(56).toFixed(1)} ${y0}L${X(0).toFixed(1)} ${y0}z`;
    const a = Math.min(56, age), ax = X(a), ay = Y(guideRossKg(a));
    let grid = '';
    [1, 2, 3, 4].forEach(k=> grid += `<path d="M${x0} ${Y(k).toFixed(1)}H${x1}" stroke="currentColor" opacity=".12"/><text x="${x0 - 6}" y="${(Y(k) + 3.5).toFixed(1)}" text-anchor="end" class="g-ax">${k}</text>`);
    [0, 7, 14, 21, 28, 35, 42, 49, 56].forEach(d=> grid += `<text x="${X(d).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="g-ax">${d}</text>`);
    return `<svg viewBox="0 0 ${W} ${H}" class="g-chart" aria-hidden="true"><text x="${x0 - 6}" y="9" text-anchor="end" class="g-ax">kg</text>${grid}
      <path d="${area}" fill="#F0A21A" opacity=".14"/><path d="${path}" fill="none" stroke="#E08A12" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M${ax.toFixed(1)} ${y0}V${ay.toFixed(1)}" stroke="currentColor" opacity=".45" stroke-dasharray="3 3"/><circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="5.5" fill="#E08A12" stroke="#fff" stroke-width="2"/></svg>`;
  }
  // Feed per bird: the next 7 days as bars, today first.
  function guideFeedBarsSvg(age){
    const W = 320, H = 110, n = 7, gap = 8, bw = (W - gap * (n - 1)) / n, top = 18, base = H - 20;
    const vals = Array.from({ length: n }, (_, i)=> guideFeedG(age + i)), mx = Math.max(...vals) * 1.08;
    return `<svg viewBox="0 0 ${W} ${H}" class="g-chart" aria-hidden="true">${vals.map((v, i)=>{
      const x = i * (bw + gap), h = Math.max(2, v / mx * (base - top)), y = base - h;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${i ? '#D8B26A' : '#E08A12'}" opacity="${i ? .55 : 1}"/>
        <text x="${(x + bw / 2).toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle" class="g-ax${i ? '' : ' g-ax-b'}">${v}</text><text x="${(x + bw / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle" class="g-ax${i ? '' : ' g-ax-b'}">${age + i}</text>`;
    }).join('')}</svg>`;
  }
  function guideDropSvg(ml){
    const f = Math.max(.12, Math.min(1, ml / 430)), top = 8, bot = 88, y = bot - f * (bot - top);
    return `<svg viewBox="0 0 64 96" class="g-mini" aria-hidden="true"><defs><clipPath id="gg-drop"><path d="M32 6C22 26 10 40 10 60a22 22 0 0 0 44 0C54 40 42 26 32 6z"/></clipPath></defs>
      <path d="M32 6C22 26 10 40 10 60a22 22 0 0 0 44 0C54 40 42 26 32 6z" fill="#E6F0FB" stroke="#9CC0E8" stroke-width="1.5"/>
      <rect x="0" y="${y.toFixed(1)}" width="64" height="96" fill="#3A8DDE" clip-path="url(#gg-drop)"/><path d="M20 58q0-10 6-18" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".6" fill="none"/></svg>`;
  }
  // The whole guide for one age. lang picks the language; cfg = settings.guide (or defaults).
  // Text the manager typed (cfg.text) is shown as typed; otherwise the built-in, translated text.
  // opts.edit = the manager's edit mode in CluckWise (text boxes, show/hide, own cards).
  // opts.sheds = [{ name, birds, age }] for the water totals (age = that shed's age on this guide day).
  const GUIDE_CHECKS = [['good','✅','good'],['hot','🥵','hot'],['cold','🥶','cold'],['litter','🤲'],['ratio','💧'],['sick','🤒'],['bio','🧼']];
  function guideStdHtml(age, T, sheds){
    const n = v=> Math.round(v).toLocaleString();
    const kg = guideRossKg(age), gain = Math.round((guideRossKg(age + 1) - kg) * 1000);
    const next = [Math.floor(age / 7) * 7 + 7, Math.floor(age / 7) * 7 + 14].filter(d=> d <= 56);
    const feed = guideFeedG(age), ml = guideWaterMl(age);
    const rows = (sheds || []).filter(s=> s && s.birds > 0);
    let tot = 0;
    const tr = rows.map(s=>{ const l = s.age > 0 ? s.birds * guideWaterMl(s.age) / 1000 : 0; tot += l;
      return `<tr><td>${guideEsc(s.name)}</td><td>${n(s.birds)}</td><td>${l ? n(l) : '—'}</td></tr>`; }).join('');
    const table = rows.length
      ? `<table class="g-tbl"><thead><tr><th>${guideEsc(T('g_wa_sh'))}</th><th>${guideEsc(T('g_wa_b'))}</th><th>${guideEsc(T('g_wa_l'))}</th></tr></thead><tbody>${tr}</tbody>${rows.length > 1 ? `<tfoot><tr><td>${guideEsc(T('g_wa_all'))}</td><td>${n(rows.reduce((a, s)=> a + s.birds, 0))}</td><td>${n(tot)}</td></tr></tfoot>` : ''}</table><p class="g-hint g-hint-in">${guideEsc(T('g_wa_pl'))}</p>`
      : `<p class="g-hint g-hint-in">${guideEsc(T('g_wa_none'))}</p>`;
    return `<div class="g-sec">${guideEsc(T('g_std', { n: age }))}</div>
    <div class="g-std">
      <div class="g-card g-wide g-wt"><div class="g-card-h">${guideEsc(T('g_wt_t'))}</div>
        <div class="g-stat"><div class="g-big">${kg.toFixed(2)}<small>kg</small></div><div class="g-sub">${guideEsc(T('g_wt_u'))}<br><b>${guideEsc(T('g_wt_gain', { g: gain }))}</b></div></div>
        ${guideWeightSvg(age)}
        ${next.length ? `<div class="g-chips">${next.map(d=> `<span>${guideEsc(T('g_wt_at', { d, kg: guideRossKg(d).toFixed(2) }))}</span>`).join('')}</div>` : ''}</div>
      <div class="g-card g-wide g-fd"><div class="g-card-h">${guideEsc(T('g_fd_t'))}</div>
        <div class="g-stat"><div class="g-big">${feed}<small>g</small></div><div class="g-sub">${guideEsc(T('g_fd_u'))}<br><b>${guideEsc(T('g_fd_sofar', { kg: guideFeedSoFarKg(age).toFixed(2) }))}</b></div></div>
        <div class="g-cap">${guideEsc(T('g_fd_next'))}</div>${guideFeedBarsSvg(age)}</div>
      <div class="g-card g-wide g-wa"><div class="g-card-h">${guideEsc(T('g_wa_t'))}</div>
        <div class="g-stat">${guideDropSvg(ml)}<div class="g-big">${ml}<small>ml</small></div><div class="g-sub">${guideEsc(T('g_wa_u'))}<br><b>${guideEsc(T('g_wa_r', { r: GUIDE_WATER_RATIO }))}</b></div></div>
        ${table}</div>
    </div>
    <p class="g-note">${guideEsc(T('g_std_note'))}</p>`;
  }
  function guideHtml(age, cfg, lang, opts){
    opts = opts || {};
    const c = guideCfg(cfg), E = !!opts.edit;
    const T = (k, v)=> guideT(lang, k, v);
    const X = (k)=> { const own = c.text[k.replace(/^g_/, '')]; return (own && String(own).trim()) ? String(own) : T(k); };
    const box = (k, rows)=> `<textarea class="g-edit" rows="${rows || 3}" data-gkey="${k.replace(/^g_/, '')}" placeholder="${guideEsc(guideT('en', k))}">${guideEsc(c.text[k.replace(/^g_/, '')] || '')}</textarea>`;
    const say = (k, rows)=> E ? box(k, rows) : guideEsc(X(k));
    const stage = age <= 3 ? 0 : age <= 14 ? 1 : 2;
    const temp = window.CWGuide2 ? CWGuide2.t1(CWGuide2.tempAt(c.temp, age)) : guideAt(c.temp, age), rh = guideAt(c.rh, age), dark = guideAt(c.dark, age);
    const card = (cls, title, svg, body)=> `<div class="g-card ${cls}"><div class="g-card-h">${title}</div>${svg || ''}<div class="g-card-b">${body}</div></div>`;
    const check = ([k, icon, sp])=>{
      const hidden = c.hidden.includes(k);
      if(hidden && !E) return '';
      const svg = sp ? guideSpreadSvg(sp) : '';
      if(E) return `<details class="g-check g-editing${hidden ? ' g-hidden' : ''}" open><summary><span class="g-ic">${icon}</span><input class="g-edit g-edit-t" data-gkey="${k}_t" value="${guideEsc(c.text[k + '_t'] || '')}" placeholder="${guideEsc(guideT('en', 'g_' + k + '_t'))}"><label class="g-show"><input type="checkbox" data-ghide="${k}"${hidden ? '' : ' checked'}> Show</label></summary>${svg}<p><b>${guideEsc(T('g_signs'))}:</b></p>${box('g_' + k + '_s', 2)}<p><b>${guideEsc(T('g_do'))}:</b></p>${box('g_' + k + '_a', 2)}</details>`;
      return `<details class="g-check"><summary><span class="g-ic">${icon}</span><span>${guideEsc(X('g_' + k + '_t'))}</span></summary>${svg}<p><b>${guideEsc(T('g_signs'))}:</b> ${guideEsc(X('g_' + k + '_s'))}</p><p><b>${guideEsc(T('g_do'))}:</b> ${guideEsc(X('g_' + k + '_a'))}</p></details>`;
    };
    const own = (o)=> E
      ? `<div class="g-check g-own g-editing"><div class="g-own-row"><input class="g-edit g-own-ic" data-gc="${guideEsc(o.id)}:icon" value="${guideEsc(o.icon || '')}" placeholder="📌" maxlength="4"><input class="g-edit g-edit-t" data-gc="${guideEsc(o.id)}:title" value="${guideEsc(o.title || '')}" placeholder="Card title, e.g. Tunnel mode steps"><button type="button" class="g-own-del" data-gc-del="${guideEsc(o.id)}" aria-label="Delete card">✕</button></div><textarea class="g-edit" rows="4" data-gc="${guideEsc(o.id)}:body" placeholder="What workers should know or do…">${guideEsc(o.body || '')}</textarea></div>`
      : (o.title || o.body) ? `<details class="g-check"><summary><span class="g-ic">${guideEsc(o.icon || '📌')}</span><span>${guideEsc(o.title || '')}</span></summary><p class="g-own-body">${guideEsc(o.body || '')}</p></details>` : '';
    let h = `<div class="g-head"><div><div class="g-eyebrow">${guideEsc(T('g_now'))}</div><div class="g-age">${guideEsc(T('g_day', { n: age }))}</div></div>
      <div class="g-step"><button type="button" data-g-age="-1" aria-label="Previous day">−</button><button type="button" data-g-age="1" aria-label="Next day">+</button></div></div>`;
    if(E) h += `<p class="g-hint g-edit-hint">Editing for workers. Leave a box empty to use the built-in text (translated for each worker). Text you type is shown as typed. Drinker and feeder text changes with age — use − / + to edit the other stages.</p>`;
    else if(opts.noBatch) h += `<p class="g-hint">${guideEsc(T('g_noBatch', { n: age }))}</p>`;
    h += `<div class="g-grid">
      ${card('g-drink', guideEsc(T('g_drink_t')), guideDrinkerSvg(stage), say('g_drink_' + stage))}
      ${card('g-feed', guideEsc(T('g_feed_t')), guideFeederSvg(stage === 0 ? 0 : 1), say(stage === 0 ? 'g_feed_0' : 'g_feed_1'))}
      ${card('g-temp', guideEsc(T('g_temp_t')), `<div class="g-stat">${guideThermoSvg(temp)}<div class="g-big">${guideEsc(String(temp))}<small>°C</small></div></div>`, guideEsc(T('g_rh', { rh })))}
      ${card('g-light', guideEsc(T('g_light_t')), `<div class="g-stat">${guideClockSvg(dark)}<div class="g-big">${guideEsc(String(dark))}<small>h</small></div></div>`, guideEsc(T('g_light_v', { d: dark })) + '<br>' + say('g_light_n', 2))}
    </div>
    <p class="g-note">${guideEsc(T('g_note'))}</p>
    ${guideStdHtml(age, T, opts.sheds)}
    <div class="g-sec">${guideEsc(T('g_checks'))}</div>
    <div class="g-checks">${GUIDE_CHECKS.map(check).join('')}${c.custom.map(own).join('')}</div>`;
    if(E) h += `<button type="button" class="g-add-card" data-gc-add>＋ Add your own card</button>`;
    return h;
  }
  // Sheds of a running batch for the water table: birds now (when a batch has them) and each
  // shed's age on the guide day (sheds placed on different days keep their own age).
  function guideSheds(b, gAge){
    if(!b) return [];
    const td = dateKey(new Date()), days = (a, z)=> Math.round((toDateObj(z) - toDateObj(a)) / 86400000), bAge = days(b.start, td);
    return (b.sheds || []).filter(sh=> sh.placement && td <= (sh.cleanout || b.end)).map(sh=>{
      return { name: String(sh.shed), birds: Number(sh.birds) || 0, age: gAge + days(sh.placement, td) - bAge };   // birds placed
    }).filter(s=> s.birds > 0).sort((x, y)=> x.name.localeCompare(y.name, undefined, { numeric:true }));
  }

  // Farm guide page (2026-11-04, guide-mgr.js, mockup version 1): Sheds · Edit guide · Standards.
  // Edit guide works on a draft; nothing reaches the crew until Apply.
  let mainGuideAge = null, mainGuideTab = 'sheds', mainGuideShed = null, mainGuideCrew = false, mainGuideSec = 'temp', mainGuideStd = 'ross', guideDraft = null;
  let mainGuideView = { v: 'home' };   // the crew pages: Crew view, or a quick check opened from Sheds
  let mainGuideOff = 0;   // Sheds: days ahead (+) or back (−) from the shed's age today
  function openGuide(){
    closeOverlays();
    const cb = currentOrNextBatch(), td = dateKey(new Date());
    if(mainGuideAge == null) mainGuideAge = cb && td >= cb.start ? batchAgeOn(cb, td) : 21;
    renderMainGuide();
    openDrawer('#guideModal');
    // A page, not a window: no dimmed backdrop
    BODY.classList.add('guide-open');
    $('#scrim').classList.remove('show');
  }
  function guideDirtyCount(){
    if(!guideDraft) return 0;
    const a = guideCfg(settings.guide), b = guideCfg(guideDraft), J = JSON.stringify;
    let n = ['temp', 'rh', 'dark'].filter(k=> J(a[k]) !== J(b[k])).length;
    new Set(Object.keys(a.text).concat(Object.keys(b.text))).forEach(k=>{ if((a.text[k] || '') !== (b.text[k] || '')) n++; });
    if(J(a.hidden.slice().sort()) !== J(b.hidden.slice().sort())) n++;
    if(J(a.custom) !== J(b.custom)) n++;
    return n;
  }
  function editGuideDraft(fn){ if(!guideDraft) guideDraft = JSON.parse(JSON.stringify(settings.guide || {})); fn(guideDraft, guideCfg(guideDraft)); }
  function renderGuideHead(){
    const h = $('#guideHeadActions'); if(!h || !window.CWGuideMgr) return;
    h.innerHTML = CWGuideMgr.headHtml({ tab: mainGuideTab, crew: mainGuideCrew, dirty: guideDirtyCount() });
  }
  function renderMainGuide(){
    const cb = currentOrNextBatch(), td = dateKey(new Date()), body = $('#guideModalBody');
    if(!window.CWGuideMgr){ body.innerHTML = guideHtml(mainGuideAge, settings.guide, 'en', { noBatch: !(cb && td >= cb.start), sheds: cb && td >= cb.start ? guideSheds(cb, mainGuideAge) : [] }); return; }
    const c = guideCfg(mainGuideTab === 'edit' && guideDraft ? guideDraft : settings.guide), T = (k, v)=> guideT('en', k, v);
    const sheds = CWGuide2.shedList(batches, td), cur = sheds.find(s=> s.n === mainGuideShed) || sheds.find(s=> s.age != null);
    const o = { lang: 'en', cfg: c, at: guideAt, kg: guideRossKg, feedG: guideFeedG, waterMl: guideWaterMl, T,
      X: k=> { const own = c.text[k.replace(/^g_/, '')]; return (own && String(own).trim()) ? String(own) : T(k); },
      checks: GUIDE_CHECKS, spread: guideSpreadSvg, report: false, sheds, shed: mainGuideShed, sec: mainGuideSec, std: mainGuideStd, dayOff: mainGuideOff,
      age: mainGuideTab === 'std' ? (cur ? cur.age : null) : mainGuideAge,
      dateLabel: dk=> toDateObj(dk).toLocaleDateString(undefined, { weekday:'short', day:'numeric', month:'short' }) };
    const crewPage = mainGuideTab === 'sheds' && (mainGuideCrew || mainGuideView.v === 'check');
    body.classList.toggle('g2-wide-body', !crewPage);
    // keep the cursor where it was when a change redraws the page
    const ae = document.activeElement, keep = ae && body.contains(ae) ? ['gmRow', 'gmText', 'gmOwn', 'gmHide'].map(k=> ae.dataset[k] != null ? [k, ae.dataset[k]] : null).find(Boolean) : null;
    if(crewPage){ mainGuideView.age = mainGuideAge; body.innerHTML = CWGuide2.html(Object.assign(o, { view: mainGuideView })); }
    else body.innerHTML = mainGuideTab === 'edit' ? CWGuideMgr.editHtml(o) : mainGuideTab === 'std' ? CWGuideMgr.stdHtml(o) : CWGuideMgr.shedsHtml(o);
    if(keep){ const el = body.querySelector(`[data-${keep[0].replace(/[A-Z]/g, m=> '-' + m.toLowerCase())}="${CSS.escape(keep[1])}"]`); if(el) el.focus(); }
    renderGuideHead();
  }
  function guideTop(){ const w = $('#guideModal .g-page-wrap'); if(w) w.scrollTop = 0; }
  $('#guideModal').addEventListener('click', (e)=>{
    const d = (sel)=> e.target.closest(sel);
    let el;
    if((el = d('[data-gm-tab]'))){ mainGuideTab = el.dataset.gmTab; mainGuideView = { v: 'home' }; renderMainGuide(); guideTop(); return; }
    if(d('[data-gm-crew]')){ mainGuideCrew = !mainGuideCrew; mainGuideView = { v: 'home' }; renderMainGuide(); guideTop(); return; }
    if((el = d('[data-gm-shed]'))){ mainGuideShed = Number(el.dataset.gmShed); mainGuideOff = 0; renderMainGuide(); return; }
    if((el = d('[data-g2-day]'))){
      const n = Number(el.dataset.g2Day), list = CWGuide2.shedList(batches, dateKey(new Date())), crew = mainGuideView.v === 'shed';
      const sh = crew ? list.find(s=> s.n === mainGuideView.shed) : (list.find(s=> s.n === mainGuideShed) || list.find(s=> s.age != null));
      if(sh){ const off = CWGuide2.dayOff(sh, n ? (crew ? mainGuideView.off || 0 : mainGuideOff) + n : 0); if(crew) mainGuideView.off = off; else mainGuideOff = off; }
      renderMainGuide(); return; }
    if((el = d('[data-gm-sec]'))){ mainGuideSec = el.dataset.gmSec; renderMainGuide(); guideTop(); return; }
    if((el = d('[data-gm-std]'))){ mainGuideStd = el.dataset.gmStd; renderMainGuide(); return; }
    if(d('[data-gm-apply]')){ if(guideDraft){ settings.guide = guideDraft; guideDraft = null; persist(); showToast('Guide applied — workers see it next time they open the Crew app.'); } renderMainGuide(); return; }
    if(d('[data-gm-discard]')){ guideDraft = null; renderMainGuide(); showToast('Changes discarded.'); return; }
    if((el = d('[data-gm-reset]'))){ const k = el.dataset.gmReset; editGuideDraft(g=>{ delete g[k]; }); renderMainGuide(); return; }
    if((el = d('[data-gm-radd]'))){ const k = el.dataset.gmRadd;
      editGuideDraft((g, c)=>{ const rows = c[k].map(r=> r.slice()).sort((a, b)=> a[0] - b[0]), last = rows[rows.length - 1] || [0, ''];
        rows.push([Math.min(70, Number(last[0]) + 7), last[1]]); g[k] = rows; });
      renderMainGuide(); const ins = $('#guideModalBody').querySelectorAll(`[data-gm-row^="${k}:"]`); if(ins.length) ins[ins.length - 2].focus(); return; }
    if((el = d('[data-gm-rdel]'))){ const [k, i] = el.dataset.gmRdel.split(':');
      editGuideDraft((g, c)=>{ if(c[k].length > 1) g[k] = c[k].filter((r, j)=> j !== Number(i)).map(r=> r.slice()); }); renderMainGuide(); return; }
    if(d('[data-gm-own-add]')){ editGuideDraft(g=>{ g.custom = (g.custom || []).concat([{ id: 'gc' + Date.now().toString(36), icon: '📌', title: '', body: '' }]); }); renderMainGuide();
      const last = [...BODY.querySelectorAll('#guideModalBody [data-gm-own$=":title"]')].pop(); if(last) last.focus(); return; }
    if((el = d('[data-gm-own-del]'))){ const id = el.dataset.gmOwnDel; editGuideDraft(g=>{ g.custom = (g.custom || []).filter(o=> o.id !== id); }); renderMainGuide(); return; }
    if((el = d('[data-g2-shed], [data-g2-check], [data-g2-back]'))){
      mainGuideView = el.dataset.g2Shed != null ? { v: 'shed', shed: Number(el.dataset.g2Shed) } : el.dataset.g2Check != null ? { v: 'check', check: el.dataset.g2Check } : { v: 'home' };
      renderMainGuide(); guideTop(); return;
    }
    if((el = d('[data-g-age]'))){ mainGuideAge = Math.max(0, Math.min(70, mainGuideAge + Number(el.dataset.gAge))); renderMainGuide(); }
  });
  // Edit guide: every change goes into the draft
  $('#guideModalBody').addEventListener('change', (e)=>{
    const el = e.target, ds = el.dataset;
    if(ds.gmRow){ const [k, i, f] = ds.gmRow.split(':'), num = k !== 'rh';
      editGuideDraft((g, c)=>{ const rows = c[k].map(r=> r.slice()), r = rows[Number(i)]; if(!r) return;
        if(f === 'd'){ const v = Math.round(Number(el.value)); if(isFinite(v) && v >= 0 && v <= 70) r[0] = v; }
        else { const v = num ? Math.round(Number(el.value) * 10) / 10 : el.value.trim(); if(num ? isFinite(v) && el.value !== '' : v) r[1] = v; }
        g[k] = rows.sort((a, b)=> a[0] - b[0]); });
      renderMainGuide(); return; }
    if(ds.gmText != null){ const k = ds.gmText, v = el.value.trim(); editGuideDraft(g=>{ g.text = Object.assign({}, g.text || {}); if(v) g.text[k] = v; else delete g.text[k]; }); renderGuideHead(); return; }
    if(ds.gmHide){ const k = ds.gmHide; editGuideDraft(g=>{ const h = new Set(g.hidden || []); el.checked ? h.delete(k) : h.add(k); g.hidden = [...h]; }); renderMainGuide(); return; }
    if(ds.gmOwn){ const [id, field] = ds.gmOwn.split(':'); editGuideDraft(g=>{ g.custom = (g.custom || []).map(o=> o.id === id ? Object.assign({}, o, { [field]: el.value.trim() }) : o); }); renderGuideHead(); }
  });
  $('#closeGuideModal').addEventListener('click', closeOverlays);
  const goGuide = ()=>{ mainGuideAge = null; mainGuideOff = 0; mainGuideCrew = false; mainGuideView = { v: 'home' }; mainGuideTab = guideDirtyCount() ? 'edit' : 'sheds'; openGuide(); };
  $('#guideBtn').addEventListener('click', goGuide);
  $('#moreGuideBtn').addEventListener('click', goGuide);

  // Floating actions: tap to expand upwards, tap again / anywhere / an action to close
  function setFabDock(open){ const d = $('#fabDock'); d.classList.toggle('open', open); $('#fabToggle').setAttribute('aria-expanded', String(open)); }
  $('#fabToggle').addEventListener('click', (e)=>{ e.stopPropagation(); setFabDock(!$('#fabDock').classList.contains('open')); });
  $('#fabItems').addEventListener('click', ()=> setTimeout(()=> setFabDock(false), 0));
  document.addEventListener('click', (e)=>{ if(!e.target.closest('#fabDock')) setFabDock(false); });
  document.addEventListener('keydown', (e)=>{ if(e.key === 'Escape' && !cwAway()) setFabDock(false); });
  $('#quickAddFabBtn').addEventListener('click', ()=> openAddTasks(viewingDayKey()));
  $('#quickAddTaskBtn').addEventListener('click', ()=>{ closeOverlays(); openCreateTaskModal(null); });
  $('#quickAddBatchBtn').addEventListener('click', ()=> openBatchModal());
  $('#closeAuditConflictModal').addEventListener('click', closeOverlays);
  $('#quickAddEventBtn').addEventListener('click', ()=> openEventModal());

  $('#moreManageBtn').addEventListener('click', ()=>{ closeOverlays(); toggleSidebar(); });
  $('#moreYearBtn').addEventListener('click', ()=>{ closeOverlays(); viewMode='year'; syncViewButtons(); renderAll(); });
  $('#moreKanbanBtn').addEventListener('click', ()=>{ closeOverlays(); viewMode='kanban'; syncViewButtons(); renderAll(); });
  $('#moreHistoryBtn').addEventListener('click', ()=>{ closeOverlays(); openDrawer('#historyDrawer'); });
  $('#moreReportsBtn').addEventListener('click', ()=>{ closeOverlays(); openReportsDrawer(); });
  $('#moreBulkDeleteBtn').addEventListener('click', ()=>{ closeOverlays(); $('#bulkDeleteModalBtn').click(); });
  $('#moreSettingsBtn').addEventListener('click', ()=>{
    closeOverlays(); renderAccess(); loadAccess(true); openDrawer('#cwSettingsDrawer'); if(window.__csOnOpen) window.__csOnOpen(); });
  $('#moreThemeToggleBtn').addEventListener('click', ()=>{ closeOverlays(); settings.theme = settings.theme==='dark' ? 'light' : 'dark'; applySettings(); persist(); });
  $('#overdueBtn').addEventListener('click', openOverdueModal);
  $('#fabNotifBtn').addEventListener('click', openOverdueModal);

  $('#historyBtn').addEventListener('click', ()=>{ openDrawer('#historyDrawer'); });
  $('#reportsBtn').addEventListener('click', ()=> openReportsDrawer());
  $('#closeReports').addEventListener('click', closeOverlays);
  // ---- Problem types (what workers pick under "What's the problem?") ----
  const DEFAULT_PROBLEM_TYPES = [
    {id:'feedSpill', name:'Feed Spill', k:'feedSpill'}, {id:'feederLine', name:'Feeder Line/Auger', k:'feederLine'},
    {id:'waterLeak', name:'Water Leak', k:'waterLeak'}, {id:'fan', name:'Fan', k:'fan'}, {id:'popDoor', name:'Pop Door', k:'popDoor'},
    {id:'silo', name:'Silo', k:'silo'}, {id:'safety', name:'Safety', k:'safety'}, {id:'lighting', name:'Lighting', k:'lighting'},
    {id:'electricity', name:'Electricity', k:'electricity'}, {id:'biosecurity', name:'Biosecurity', k:'biosecurity'} ];
  function problemTypes(){ return Array.isArray(settings.problemTypes) ? settings.problemTypes : DEFAULT_PROBLEM_TYPES.map(x => Object.assign({}, x)); }
  function saveProblemTypes(list, msg){ settings.problemTypes = list; persist(); renderPtypes(); renderReportsView(); if(msg) showToast(msg); }
  let ptConfirm = null;
  function renderPtypes(){
    const box = $('#ptypesList'); if(!box) return;
    const list = problemTypes();
    box.innerHTML = '';
    if(!list.length){ box.innerHTML = '<div class="pt-empty">No problem types — workers will only see “Other”.</div>'; }
    list.forEach((p, i) => {
      const row = document.createElement('div'); row.className = 'pt-row';
      row.innerHTML = `<input type="text" maxlength="40" aria-label="Problem type name" title="Rename — press Enter to save">
        <button type="button" class="pt-rt ${ptRoute(p)}" data-pt-rt="${i}" title="What a new report of this type defaults to — tap to switch">${ptRoute(p) === 'task' ? 'Task' : 'Repair'}</button>
        <button type="button" class="pt-mv" data-pt-up="${i}" ${i === 0 ? 'disabled' : ''} title="Move up" aria-label="Move up">↑</button>
        <button type="button" class="pt-mv" data-pt-down="${i}" ${i === list.length - 1 ? 'disabled' : ''} title="Move down" aria-label="Move down">↓</button>
        <button type="button" class="pt-del${ptConfirm === p.id ? ' confirm' : ''}" data-pt-del="${i}" title="${ptConfirm === p.id ? 'Tap again to delete' : 'Delete'}">${ptConfirm === p.id ? 'Delete?' : 'Delete'}</button>`;
      const inp = row.querySelector('input'); inp.value = p.name;
      const commit = () => {
        const v = inp.value.trim().replace(/\s+/g, ' ');
        if(!v){ inp.value = p.name; return; }
        if(v === p.name) return;
        if(list.some((x, j) => j !== i && x.name.trim().toLowerCase() === v.toLowerCase())){ showToast('That problem type is already in the list.', true); inp.value = p.name; return; }
        const next = problemTypes(); next[i] = { id: p.id, name: v, rt: ptRoute(p) };   // renamed: shown as typed (no translation); keeps its route
        // reports of this type take the new name too
        const now = new Date().toISOString(); let moved = 0;
        reports.forEach(r => { if(String(r.problemType || '').trim().toLowerCase() === p.name.trim().toLowerCase()){ r.problemType = v; r.updatedAt = now; moved++; } });
        if(moved){ addHistory('Problem type renamed', `“${p.name}” → “${v}” (${moved} report${moved === 1 ? '' : 's'})`); scheduleReportsPush(); }
        saveProblemTypes(next, moved ? `Renamed — ${moved} report${moved === 1 ? '' : 's'} updated.` : 'Renamed.');
      };
      inp.addEventListener('change', commit);
      inp.addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); inp.blur(); } if(e.key === 'Escape'){ inp.value = p.name; inp.blur(); } });
      box.appendChild(row);
    });
  }
  function openPtypes(){ ptConfirm = null; renderPtypes(); $('#ptypesNewInput').value = ''; $('#ptypesModal').classList.add('open'); }

  // Shed preparation: page switch, board actions, the daily-task window, the standard list
  const prepBoardKey = (e)=>{ const pk = e.target.closest && e.target.closest('[data-pl-renjob],[data-pl-rensec]'); if(pk && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); pk.click(); return; } const b = e.target.closest && e.target.closest('[data-prep-rename],[data-prep-edit]'); if(b && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); prepStartRename(b); } };
  $('#prepMain').addEventListener('keydown', prepBoardKey);
  $('#prepTplEdBoard').addEventListener('keydown', prepBoardKey);
  function prepBoardClick(e){
    if(plClick(e)) return;
    const g = (sel)=> e.target.closest(sel);
    let b;
    if((b = g('[data-ptk-view]'))){ prepTrack = b.dataset.ptkView === 'checklist' ? 'checklist' : 'progress'; try{ CWStore.setItem('prep-track', prepTrack); }catch(err){} renderPrepBoard(); return; }
    if((b = g('[data-ptk-mt]'))){ const sh = b.dataset.ptkMt; if(prepTrack !== 'progress'){ prepTrack = 'progress'; try{ CWStore.setItem('prep-track', prepTrack); }catch(err){} prepMtOpen.add(sh); } else prepMtOpen.has(sh) ? prepMtOpen.delete(sh) : prepMtOpen.add(sh); renderPrepBoard(); return; }
    if((b = g('[data-pmt-ign],[data-pmt-ack],[data-pmt-undo]'))){ const v = b.dataset.pmtIgn || b.dataset.pmtAck || b.dataset.pmtUndo, k = v.indexOf('|'), c = prepFind(v.slice(0, k)), rid = v.slice(k + 1); if(!c) return;
      const r = reports.find(x=> x.id === rid), what = r ? rpTypeName(r) : 'Report';
      c.mt = Object.assign({}, c.mt || {}); if(b.dataset.pmtUndo) delete c.mt[rid]; else c.mt[rid] = b.dataset.pmtIgn ? 'ign' : 'ack';
      addHistory('Shed preparation', `Shed ${c.shed} · ${what}: ${b.dataset.pmtUndo ? 'decision undone' : b.dataset.pmtIgn ? 'ignored for this prep' : 'fix before chicks'}`);
      persist(); renderPrepBoard(); if($('#prepRpModal').classList.contains('open')) prepRpFill(); if(!b.dataset.pmtUndo) showToast(b.dataset.pmtIgn ? `${what} ignored for Shed ${c.shed}'s prep — it stays open in Maintenance.` : `${what} goes on Shed ${c.shed}'s list — fix it before the chicks.`); return; }
    if((b = g('[data-pmt-task]'))){ openAssignTaskFromReport(b.dataset.pmtTask); if(pendingReportTask) prepTaskReturn = true; return; }
    if((b = g('[data-pmt-opentask]'))){ $('#prepRpModal').classList.remove('open'); openTaskDetailModal(b.dataset.pmtOpentask); return; }
    // leave Shed prep first, as the rail does — otherwise Maintenance opens behind it and the app looks stuck (c174)
    if((b = g('[data-pmt-report]'))){ const v = b.dataset.pmtReport, k = v.indexOf('|'); openPrepReport(v.slice(0, k), v.slice(k + 1)); return; }
    if((b = g('[data-pmt-full]'))){ const id = b.dataset.pmtFull; $('#prepRpModal').classList.remove('open'); if(mlogIsOpen()) closeMlog(); openReportsDrawer(id); return; }
    if(g('[data-pmt-all]')){ if(mlogIsOpen()) closeMlog(); openReportsDrawer(); return; }
    if(g('.ptk-mt')) return;
    if(!g('[data-prep-ready],[data-prep-unready]') && (b = g('[data-ptk-open]'))){ prepTrack = 'checklist'; prepOnlyShed = b.dataset.ptkOpen; try{ CWStore.setItem('prep-track', prepTrack); }catch(err){} renderPrepBoard(); return; }
    if((b = g('[data-prep-tab]'))){ prepPhoneShed = b.dataset.prepTab; renderPrepBoard(); return; }
    if((b = g('[data-prep-fold]'))){ const [cid, sid] = b.dataset.prepFold.split('|'); const c = prepFind(cid), sec = c && (c.sections || []).find(x=> x.id === sid); if(sec){ sec.fold = !sec.fold; persist(); renderAll(); } return; }
    if((b = g('[data-prep-view]'))){ prepView = b.dataset.prepView === 'list' ? 'list' : 'board'; try{ CWStore.setItem('prep-view', prepView); }catch(e){} renderAll(); return; }
    if((b = g('[data-prep-colfold]'))){ const k = String(b.dataset.prepColfold); if(prepColFold.has(k)) prepColFold.delete(k); else prepColFold.add(k); prepColFoldSave(); renderAll(); return; }
    if((b = g('[data-prep-colfoldall]'))){ if(b.dataset.prepColfoldall === '1') prepShedList().forEach(sh=> prepColFold.add(String(sh))); else prepColFold.clear(); prepColFoldSave(); renderAll(); return; }
    if((b = g('[data-prep-foldall]'))){ const c = prepFind(b.dataset.prepFoldall); if(c){ const to = b.dataset.to === '1'; (c.sections || []).forEach(x=>{ if((x.items || []).length) x.fold = to; }); persist(); renderAll(); } return; }
    if((b = g('[data-prep-rename]'))){ prepStartRename(b); return; }
    function c_ok(el){ const [cid] = el.dataset.prepEdit.split('|'); const c = prepFind(cid); return !!c && c.status !== 'ready'; }
    if((b = g('[data-prep-tick]'))){ const [cid, id] = b.dataset.prepTick.split('|'); prepToggleUnit(cid, id); return; }
    if((b = g('[data-prep-secdate]'))){ const [cid, sid] = b.dataset.prepSecdate.split('|'); openPrepSecDateModal(cid, sid); return; }
    if((b = g('[data-prep-task]'))){ const [cid, id] = b.dataset.prepTask.split('|'); openPrepTaskModal(cid, id); return; }
    if((b = g('[data-prep-open-task]'))){ closeOverlays(); openTaskDetailModal(b.dataset.prepOpenTask); return; }
    if((b = g('[data-prep-add]'))){ prepStartAdd(b); return; }
    if((b = g('[data-prep-edit]')) && c_ok(b)){ prepStartRename(b); return; }
    if((b = g('[data-prep-copy]'))){ openPrepCopy(b.dataset.prepCopy); return; }
    if((b = g('[data-prep-tpl]'))){ openPrepTpl(b.dataset.prepTpl); return; }
    if((b = g('[data-prep-addsec]'))){ openPrepSecModal(b.dataset.prepAddsec); return; }
    if((b = g('[data-prep-del]'))){ const [cid, id] = b.dataset.prepDel.split('|'); const c = prepFind(cid); const u = c && prepUnit(c, id); if(!u) return;
      const tk = u.taskId ? tasks.find(t=> t.id === u.taskId) : null;
      if(tk && !confirm(`Remove "${u.t}"? Its daily task stays on the calendar without the preparation label.`)) return;
      if(tk) delete tk.prep;
      c.sections.forEach(sec=> sec.items = (sec.items || []).filter(it=> it.id !== id));
      prepHist(c, `Shed ${c.shed}: removed "${u.t}"`); persist(); renderAll(); return; }
    if((b = g('[data-prep-start]'))){ openPrepPick(b.dataset.prepStart); return; }
    if((b = g('[data-prep-ready]'))){ openPrepSignOff(b.dataset.prepReady); return; }
    if((b = g('[data-prep-unready]'))){ const c = prepFind(b.dataset.prepUnready); if(!c) return; c.status = 'preparing'; delete c.readyAt; delete c.readyBy;
      prepUnits(c).forEach(x=>{ if(x.u.byReady){ x.u.done = false; delete x.u.doneBy; delete x.u.doneAt; delete x.u.byReady; } });
      addHistory('Shed preparation', `Shed ${c.shed} reopened`); persist(); renderAll(); return; }
    if((b = g('[data-prep-delcl]'))){ const c = prepFind(b.dataset.prepDelcl); if(!c) return;
      if(!confirm(`Delete the Shed Preparation Checklist (Shed ${c.shed})? Its daily tasks stay on the calendar without the label.`)) return;
      tasks.forEach(t=>{ if(t.prep && t.prep.cid === c.id) delete t.prep; });
      if(c.batch) c.archived = true; else shedPrep = shedPrep.filter(x=> x.id !== c.id);   // a closure keeps its record so it doesn't start again
      persist(); renderAll(); return; }
  }
  $('#prepMain').addEventListener('click', prepBoardClick);
  $('#prepRpModal').addEventListener('click', prepBoardClick);
  $('#prepSignModal').addEventListener('click', prepSignClick);
  $('#prepMain').addEventListener('keydown', (e)=>{ if((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.ptk-row[data-ptk-open]')){ e.preventDefault(); e.target.click(); } });
  $('#prepMain').addEventListener('click', (e)=>{
    const f = e.target.closest('[data-prep-f]'); if(f){ prepFilter = f.dataset.prepF; keepScroll(renderPrepBoard); return; }
  });
  $('#prepTplEdBoard').addEventListener('click', prepBoardClick);
  document.addEventListener('click', (e)=>{ const l = e.target.closest && e.target.closest('.prep-lab[data-prep-shed]'); if(!l) return; e.preventDefault(); e.stopPropagation(); closeOverlays(); openPrepBoard(l.dataset.prepShed); }, true);
  BODY.querySelectorAll('.prep-modal [data-prep-close]').forEach(b=> b.addEventListener('click', ()=> b.closest('.prep-modal').classList.remove('open')));
  $('#prepWhoAdd').addEventListener('click', ()=> prepWhoAdd($('#prepTaskWho').value));
  $('#prepTaskWho').addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); prepWhoAdd($('#prepTaskWho').value); } });
  $('#prepWhoChips').addEventListener('click', (e)=>{ const b = e.target.closest('.chip-remove'); if(!b) return; prepWho.splice(Number(b.dataset.idx), 1); prepWhoRender(); });
  $('#prepWhoPicks').addEventListener('click', (e)=>{ const b = e.target.closest('[data-prep-pick]'); if(b) prepWhoAdd(b.dataset.prepPick); });
  $('#prepNoteSeg').addEventListener('click', (e)=>{ const b = e.target.closest('[data-pn-scope]'); if(!b) return; prepNoteScope = b.dataset.pnScope; prepNoteFill(); });
  $('#prepNoteSave').addEventListener('click', ()=> savePrepNote(false));
  $('#prepNoteDel').addEventListener('click', ()=> savePrepNote(true));
  $('#prepTaskDays').addEventListener('click', (e)=>{ const b = e.target.closest('[data-pday]'); if(!b) return; $('#prepTaskDate').value = addDaysStr(dateKey(new Date()), +b.dataset.pday); prepSyncTaskModal(); });
  $('#prepTaskDate').addEventListener('change', prepSyncTaskModal);
  $('#prepTaskKind').addEventListener('click', (e)=>{ const b = e.target.closest('[data-prep-kind]'); if(!b) return; prepTaskKind = b.dataset.prepKind; prepSyncTaskModal(); });
  $('#prepTaskUndate').addEventListener('click', undatePrepItem);
  $('#prepTaskRepeat').addEventListener('click', (e)=>{ const b = e.target.closest('[data-prep-rep]'); if(!b) return; prepTaskRep = b.dataset.prepRep === '1'; prepSyncTaskModal(); });
  $('#prepTaskSave').addEventListener('click', savePrepTask);
  $('#prepTaskSep').addEventListener('click', ()=>{ if(!prepTaskFor) return; prepTaskFor.separate = true; savePrepTask(); });
  $('#prepSecSave').addEventListener('click', savePrepSec);
  $('#prepCopySheds').addEventListener('click', (e)=>{
    if(e.target.closest('[data-copy-all]')){ const c = prepFind(prepCopyFrom); const all = prepShedList().filter(sh=> c && sh !== c.shed); prepCopyTo = prepCopyTo.size === all.length ? new Set() : new Set(all); renderPrepCopy(); return; }
    const b = e.target.closest('[data-copy-shed]'); if(!b) return; const sh = b.dataset.copyShed; if(prepCopyTo.has(sh)) prepCopyTo.delete(sh); else prepCopyTo.add(sh); renderPrepCopy(); });
  $('#prepCopyModes').addEventListener('click', (e)=>{ const b = e.target.closest('[data-copy-mode]'); if(!b) return; prepCopyMode = b.dataset.copyMode; renderPrepCopy(); });
  $('#prepCopySave').addEventListener('click', savePrepCopy);
  $('#prepSecAddRow').addEventListener('click', ()=>{ const r = prepSecRow(''); $('#prepSecItems').appendChild(r); r.querySelector('input').focus(); });
  $('#prepSecName').addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); const f = BODY.querySelector('#prepSecItems input'); if(f) f.focus(); } });
  $('#prepTplSave').addEventListener('click', savePrepTpl);
  $('#prepStdBtn').addEventListener('click', openPrepTpls);
  $('#prepTplsNew').addEventListener('click', ()=> openPrepTplEditor(null));
  $('#prepTplsList').addEventListener('click', (e)=>{
    let b;
    if((b = e.target.closest('[data-tpl-def]'))){ const t = prepTemplates().find(x=> x.id === b.dataset.tplDef); prepSaveTemplates(prepTemplates().slice(), b.dataset.tplDef); addHistory('Settings', `Shed preparation template "${t ? t.name : ''}" made the default`); persist(); renderPrepTpls(); showToast(`"${t ? t.name : ''}" is now the default.`); return; }
    if((b = e.target.closest('[data-tpl-edit]'))){ openPrepTplEditor(b.dataset.tplEdit); return; }
    if((b = e.target.closest('[data-tpl-del]'))){ prepTplDel = b.dataset.tplDel; renderPrepTpls(); return; }
    if(e.target.closest('[data-tpl-delno]')){ prepTplDel = null; renderPrepTpls(); return; }
    if((b = e.target.closest('[data-tpl-delyes]'))){ const list = prepTemplates().filter(x=> x.id !== b.dataset.tplDelyes); const gone = prepTemplates().find(x=> x.id === b.dataset.tplDelyes);
      prepSaveTemplates(list); prepTplDel = null; addHistory('Settings', `Shed preparation template "${gone ? gone.name : ''}" deleted`); persist(); renderPrepTpls(); return; }
  });
  $('#prepTplEdOrig').addEventListener('click', ()=>{ if(prepTplDraft){ prepTplDraft.sections = prepDraftFromText(PREP_DEFAULT_TEXT); renderPrepTplEd(); } });
  $('#prepTplEdName').addEventListener('input', ()=>{ const b = BODY.querySelector('#prepTplEdBoard .prep-ctitle b'); if(b) b.textContent = $('#prepTplEdName').value.trim() || 'New template'; });
  $('#prepTplEdModal').querySelectorAll('[data-prep-close]').forEach(b=> b.addEventListener('click', ()=>{ prepTplDraft = null; prepTplEdId = null; }));
  $('#prepTplEdSave').addEventListener('click', savePrepTplEditor);
  $('#prepTplName').addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); savePrepTpl(); } });
  $('#prepPickList').addEventListener('click', (e)=>{ const b = e.target.closest('[data-pick-tpl]'); if(!b) return; prepPickTpl = b.dataset.pickTpl; renderPrepPick(); });
  $('#prepPickStart').addEventListener('click', ()=>{ const sh = prepPickShed; $('#prepPickModal').classList.remove('open'); prepPickShed = null; if(sh) startPrepChecklist(sh, prepPickTpl); });
  $('#rpTypesBtn').addEventListener('click', ()=>{ mtMenu(false); openPtypes(); });
  function mtMenu(open){ const m = $('#rpMoreMenu'), b = $('#rpMoreBtn'); if(!m) return; m.hidden = !open; b.setAttribute('aria-expanded', String(!!open)); }
  $('#rpMoreBtn').addEventListener('click', (e)=>{ e.stopPropagation(); mtMenu($('#rpMoreMenu').hidden); });
  document.addEventListener('click', (e)=>{
    if(!e.target.closest('.rp-more')) mtMenu(false);
    if(!e.target.closest('.rpd-more')) BODY.querySelectorAll('.rpd-more-menu').forEach(m=>{ m.hidden = true; });
  });
  $('#rpChips').addEventListener('click', (e)=>{ const b = e.target.closest('[data-mtf]'); if(!b) return; mtFilter = b.dataset.mtf; try{ CWStore.setItem('mt-filter', mtFilter); }catch(err){} renderReportsView(); });
  $('#rpPlaceSel').addEventListener('change', (e)=>{ reportsShedFilter = e.target.value; const s2 = $('#reportsShedFilter'); if(s2) s2.value = reportsShedFilter; renderReportsView(); });
  $('#rpStages').addEventListener('click', (e)=>{ const b = e.target.closest('[data-mts]'); if(!b) return; mtStage = b.dataset.mts; try{ CWStore.setItem('mt-stage', mtStage); }catch(err){} renderMtBoard(); });
  $('#rpSearchToggle').addEventListener('click', ()=>{ const d = $('#reportsDrawer'); d.classList.toggle('rp-search-open'); if(d.classList.contains('rp-search-open')) setTimeout(()=> $('#reportsSearchInput').focus(), 30); });
  $('#rpFab').addEventListener('click', openNewReport);
  { let wasWide = mtWide(); window.addEventListener('resize', ()=>{ const w = mtWide(); if(w !== wasWide){ wasWide = w; if($('#reportsDrawer').classList.contains('open')) renderReportsView(); } }); }
  $('#closePtypes').addEventListener('click', () => $('#ptypesModal').classList.remove('open'));
  $('#ptypesList').addEventListener('click', e => {
    const b = e.target.closest('button'); if(!b) return;
    const list = problemTypes();
    if(b.dataset.ptRt !== undefined){ const i = +b.dataset.ptRt; const p = list[i]; if(!p) return; p.rt = ptRoute(p) === 'task' ? 'repair' : 'task'; saveProblemTypes(list, `New “${p.name}” reports will default to ${p.rt === 'task' ? 'a task' : 'a repair job'}.`); return; }
    if(b.dataset.ptUp !== undefined){ const i = +b.dataset.ptUp; if(i > 0){ [list[i-1], list[i]] = [list[i], list[i-1]]; saveProblemTypes(list); } return; }
    if(b.dataset.ptDown !== undefined){ const i = +b.dataset.ptDown; if(i < list.length - 1){ [list[i+1], list[i]] = [list[i], list[i+1]]; saveProblemTypes(list); } return; }
    if(b.dataset.ptDel !== undefined){
      const i = +b.dataset.ptDel, p = list[i]; if(!p) return;
      if(ptConfirm !== p.id){ ptConfirm = p.id; renderPtypes(); clearTimeout(openPtypes._t); openPtypes._t = setTimeout(() => { ptConfirm = null; renderPtypes(); }, 3000); return; }
      ptConfirm = null; list.splice(i, 1); saveProblemTypes(list, `“${p.name}” removed. Old reports keep their type.`);
    }
  });
  function addPtype(){
    const inp = $('#ptypesNewInput'), v = inp.value.trim().replace(/\s+/g, ' ');
    if(!v) return;
    const list = problemTypes();
    if(v.toLowerCase() === 'other' || list.some(x => x.name.trim().toLowerCase() === v.toLowerCase())){ showToast('That problem type is already in the list.', true); return; }
    list.push({ id: uid(), name: v }); inp.value = '';
    saveProblemTypes(list, `“${v}” added.`);
  }
  $('#ptypesAddBtn').addEventListener('click', addPtype);
  $('#ptypesNewInput').addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); addPtype(); } });
  $('#ptypesResetBtn').addEventListener('click', function(){
    if(this.dataset.pending !== '1'){ this.dataset.pending = '1'; this.textContent = 'Tap again to restore the original list'; clearTimeout(this._t); this._t = setTimeout(() => { this.dataset.pending = ''; this.textContent = 'Restore the original list'; }, 3000); return; }
    this.dataset.pending = ''; this.textContent = 'Restore the original list';
    delete settings.problemTypes; persist(); renderPtypes(); showToast('Original list restored.');
  });
  // Settings is a full page like Routine, Prep, Maintenance and the Guide: it takes their place instead of opening under them (2026-11-26)
  $('#cwSettingsBtn').addEventListener('click', ()=>{
    closeOverlays(); $('#mlogPage').classList.remove('open'); renderWeatherDiag(); renderSettingsHeader(); syncSegmented(); renderAccess(); loadAccess(true); openDrawer('#cwSettingsDrawer'); if(window.__csOnOpen) window.__csOnOpen(); });
  $('#closeBulkDeleteModal').addEventListener('click', closeOverlays);
  $('#closeHistory').addEventListener('click', closeOverlays);
  $('#clearHistoryBtn').addEventListener('click', function(){
    if(history.length===0){ showToast('History is already empty.', true); return; }
    if(this.dataset.pending!=='true'){
      this.dataset.pending = 'true';
      this.textContent = '⚠';
      this.title = 'Click again to confirm';
      this.classList.add('confirm');
      clearTimeout(this._t);
      this._t = setTimeout(()=>{
        this.dataset.pending = '';
        this.textContent = '🗑️';
        this.title = 'Clear history';
        this.classList.remove('confirm');
      }, 3000);
      return;
    }
    clearTimeout(this._t);
    history = [];
    persist(); renderAll();
    this.dataset.pending = '';
    this.textContent = '🗑️';
    this.title = 'Clear history';
    this.classList.remove('confirm');
    showToast('History cleared.');
  });
  $('#closeSettings').addEventListener('click', closeOverlays);
  $('#closeDayModal').addEventListener('click', closeOverlays);
  $('#closeTaskDetailModal').addEventListener('click', closeOverlays);
  $('#detailDoneBtn').addEventListener('click', ()=>{
    if(!detailTaskId) return;
    toggleDone(detailTaskId);
    openTaskDetailModal(detailTaskId);
  });
  $('#detailReportRow').addEventListener('click', ()=>{
    if(!detailTaskId) return;
    const t = tasks.find(x => x.id === detailTaskId);
    if(!t || !t.linkedReportId) return;
    const reportId = t.linkedReportId;
    closeOverlays();
    openReportsDrawer();
    openReportDetailModal(reportId);
  });
  $('#closeEditTaskModal').addEventListener('click', closeOverlays);
  $('#editTaskRepeatSelect').addEventListener('change', (e)=>{
    $('#editTaskUntilRow').style.display = e.target.value==='none' ? 'none' : 'block';
    repRefresh();
  });
  $('#repStartChips').addEventListener('click', (e)=>{ const b = e.target.closest('[data-rep-start]'); if(!b || b.disabled) return; repStart = b.dataset.repStart; repRefresh(); });
  $('#repEndChips').addEventListener('click', (e)=>{ const b = e.target.closest('[data-rep-end]'); if(!b || b.disabled) return; repEnd = b.dataset.repEnd; repRefresh(); });
  $('#repAgeInput').addEventListener('input', repRefresh);
  $('#editTaskDateInput').addEventListener('input', ()=>{ if(repStart === 'age'){ repStart = 'date'; } repRefresh(); });
  $('#editTaskUntilInput').addEventListener('input', repRefresh);
  $('#editTaskNameInput').addEventListener('input', ()=> updateCharCount($('#editTaskNameInput'), $('#editTaskNameCharCount')));
  $('#editTaskAssigneeAddBtn').addEventListener('click', ()=> addAssigneeToPending('#editTaskAssigneeInput', editingAssignees, '#editTaskAssigneeChips'));
  $('#editTaskAssigneeInput').addEventListener('keydown', (e)=>{
    if(e.key==='Enter'){ e.preventDefault(); addAssigneeToPending('#editTaskAssigneeInput', editingAssignees, '#editTaskAssigneeChips'); }
  });
  $('#editTaskAssigneePicks').addEventListener('click', (e)=>{
    const b = e.target.closest('[data-pick]'); if(!b) return;
    const n = b.dataset.pick; if(!editingAssignees.some(x=> x.toLowerCase() === n.toLowerCase())) editingAssignees.push(n);
    renderAssigneeChips('#editTaskAssigneeChips', editingAssignees);
  });
  $('#editTaskAssigneeChips').addEventListener('click', (e)=>{
    const btn = e.target.closest('.chip-remove');
    if(btn){ editingAssignees.splice(Number(btn.dataset.idx),1); renderAssigneeChips('#editTaskAssigneeChips', editingAssignees); }
  });
  // ── Subtasks: clicks and the editor ──
  document.addEventListener('click', (e)=>{
    const tg = e.target.closest && e.target.closest('[data-subs-toggle]');
    if(tg){ e.stopPropagation(); e.preventDefault(); const id = tg.dataset.subsToggle; if(subsOpen.has(id)) subsOpen.delete(id); else subsOpen.add(id); renderAll(); return; }
    const tk = e.target.closest && e.target.closest('[data-sub-tick]');
    if(tk){ e.stopPropagation(); e.preventDefault(); const [tid, sid] = tk.dataset.subTick.split('|'); toggleSub(tid, sid); return; }
    const dl = e.target.closest && e.target.closest('[data-sub-del]');
    if(dl){ e.stopPropagation(); e.preventDefault(); const [tid, sid] = dl.dataset.subDel.split('|'); const t = tasks.find(x=> x.id === tid); if(!t) return;
      const st = (t.subs || []).find(x=> x.id === sid); t.subs = (t.subs || []).filter(x=> x.id !== sid); if(!t.subs.length) delete t.subs;
      if(st) addHistory('Step removed', `${taskLabel(t)} · ${st.t}`); persist(); renderAll(); renderDetailSubs(t); return; }
    const ux = e.target.closest && e.target.closest('[data-sub-x]');
    if(ux){ e.preventDefault(); editingSubs.splice(Number(ux.dataset.subX), 1); renderSubEditor(); return; }
    const uu = e.target.closest && e.target.closest('[data-sub-up]');
    if(uu){ e.preventDefault(); const i = Number(uu.dataset.subUp); if(i > 0){ const [x] = editingSubs.splice(i, 1); editingSubs.splice(i - 1, 0, x); renderSubEditor(); } return; }
  }, true);
  document.addEventListener('input', (e)=>{ const i = e.target.dataset && e.target.dataset.subI; if(i != null && editingSubs[Number(i)]) editingSubs[Number(i)].t = e.target.value; });
  document.addEventListener('keydown', (e)=>{
    if(e.key !== 'Enter') return;
    if(e.target.id === 'editTaskSubInput'){ e.preventDefault(); const v = e.target.value.trim(); if(!v) return; editingSubs.push({ id: uid(), t: v }); e.target.value = ''; renderSubEditor(); return; }
    const add = e.target.dataset && e.target.dataset.subAdd;
    if(add){ e.preventDefault(); const v = e.target.value.trim(); if(!v) return; const t = tasks.find(x=> x.id === add); if(!t) return;
      (t.subs = t.subs || []).push({ id: uid(), t: v }); addHistory('Step added', `${taskLabel(t)} · ${v}`);
      if(t.status === 'done') toggleDone(t.id); else { persist(); renderAll(); }   // a new step means the task isn't finished
      renderDetailSubs(t); const inp = $('#detailSubInput'); if(inp) inp.focus(); }
  });
  $('#saveEditTaskBtn').addEventListener('click', ()=>{
    const name = $('#editTaskNameInput').value.trim();
    if(!name){ showToast('Enter a task name.', true); return; }
    if($('#editTaskAssigneeInput').value.trim()) addAssigneeToPending('#editTaskAssigneeInput', editingAssignees, '#editTaskAssigneeChips');
    const assignees = editingAssignees.slice();
    if($('#editTaskRepeatSelect').value !== 'none' && repStart === 'age'){ const rb = repBatch(), d = rb && dateValFromAge(rb); if(d) $('#editTaskDateInput').value = d; }
    const dateVal = $('#editTaskDateInput').value || null;
    const repeatRule = $('#editTaskRepeatSelect').value;
    let untilDate = $('#editTaskUntilInput').value || null, rep = null;
    if(repeatRule !== 'none' && (repStart === 'age' || repEnd === 'batch')){
      const rb = repBatch(); if(!rb){ showToast('No batch with sheds yet — add one in Settings › Farm & staff.', true); return; }
      if(repStart === 'age' && !dateValFromAge(rb)){ showToast('Enter the bird age to start at.', true); return; }
      if(repEnd === 'batch'){ untilDate = repBatchEnd(rb); rep = { batch: String(rb.number) }; if(repStart === 'age') rep.age = repAgeVal(); }
    }
    const notes = $('#editTaskNotesInput').value.trim();
    const priority = $('#editTaskPriorityInput').checked ? 'high' : null;
    const cat = $('#editTaskMaintInput').checked ? 'maintenance' : null;
    const applyToSeries = $('#editTaskSeriesRow').style.display!=='none' && $('#editTaskApplySeriesInput').checked;
    if(repeatRule!=='none' && !dateVal){ showToast('Pick a date before setting a repeat rule.', true); return; }
    if(repeatRule!=='none' && rep && (!untilDate || untilDate<=dateVal)){ showToast(`That start is on or after batch ${rep.batch} ends (${formatShort(untilDate)}).`, true); return; }
    if(repeatRule!=='none' && (!untilDate || untilDate<=dateVal)){ showToast('Pick a valid "Repeat until" date after the task date.', true); return; }
    if(taskModalMode==='create'){
      const saveAsFrequent = $('#editTaskFrequentBox').checked;
      if(saveAsFrequent){
        addFrequentTemplate(name, guessIcon(name));
        if(cat){ const f = frequentTemplates.find(x=> x.name.trim().toLowerCase() === name.toLowerCase()); if(f) f.cat = cat; }
        persist(); renderAll();
        closeOverlays();
        showToast(`"${name}" saved as a frequent task.`);
        return;
      }
      const meta = {};
      if(assignees.length) meta.assignees = assignees;
      if(notes) meta.notes = notes;
      { const typed = $('#editTaskSubInput').value.trim(); if(typed){ editingSubs.push({ id: uid(), t: typed }); $('#editTaskSubInput').value = ''; } }
      const subsNow = editingSubs.map(x=> ({ ...x, t: String(x.t || '').trim() })).filter(x=> x.t);
      if(subsNow.length) meta.subs = subsNow.map(x=> ({ id: x.id || uid(), t: x.t }));
      if(priority) meta.priority = priority;
      if(cat) meta.cat = cat;
      const newTask = addTask(name, guessIcon(name), dateVal, Object.keys(meta).length ? meta : null);
      const fromReport = pendingReportTask, backToPrep = prepTaskReturn;
      if(fromReport) linkTaskToReport(newTask, fromReport);
      let count = 0;
      if(repeatRule!=='none' && dateVal && untilDate && untilDate>dateVal){
        count = generateRecurrence(newTask, repeatRule, untilDate, rep);
      }
      persist(); renderAll();
      closeOverlays();
      if(fromReport && backToPrep){ openPrepBoard(); showToast(dateVal ? `Task added for ${formatShort(dateVal)}. Report set to In progress.` : 'Task added to the Backlog. Report set to In progress.'); return; }
      if(fromReport){
        openReportDetailModal(fromReport);
        showToast(dateVal ? `Task added for ${formatShort(dateVal)}. Report set to In progress.` : 'Task added to the Backlog. Report set to In progress.');
        return;
      }
      showToast(count>0 ? `Task added — ${count} more occurrence(s) added.` : 'Task added.');
      return;
    }
    if(!editingTaskId) return;
    { const typed = $('#editTaskSubInput').value.trim(); if(typed){ editingSubs.push({ id: uid(), t: typed }); $('#editTaskSubInput').value = ''; } }
    { const et = tasks.find(x=> x.id === editingTaskId); if(et){ const subsNow = editingSubs.map(x=> ({ ...x, t: String(x.t || '').trim() })).filter(x=> x.t).map(x=> ({ ...x, id: x.id || uid() }));
      if(subsNow.length) et.subs = subsNow; else delete et.subs;
      if(applyToSeries && et.seriesId) tasks.forEach(sib=>{ if(sib.id !== et.id && sib.seriesId === et.seriesId && sib.date && et.date && sib.date >= et.date && sib.status !== 'done'){ if(subsNow.length) sib.subs = freshSubs(subsNow); else delete sib.subs; } }); } }
    const count = editTask(editingTaskId, name, dateVal, repeatRule, untilDate, assignees, notes, priority, applyToSeries, cat, rep);
    closeOverlays();
    showToast(count>0 ? `Task updated — ${count} more occurrence(s) added.` : (applyToSeries ? 'Task updated — applied to future occurrences too.' : 'Task updated.'));
  });
  // ==================== BATCH JOBS (2026-12-03) ====================
  // Step 4 of the batch pop-up: the farm's common repeat jobs and ready-made one-off jobs. Nothing goes into
  // the planner until the batch is saved; then each ticked job repeats from its bird-age day until the batch
  // ends, and follows the batch when its clean-out moves (rep:{batch, age}). One-offs go into Frequent tasks.
  const BATCH_JOBS = [
    { k:'morts',    name:'Dead birds / mortality',     icon:'🐔', rule:'daily',  age:0,  on:true,  hint:'Pick up and record dead birds in every shed' },
    { k:'readings', name:'Record shed readings',        icon:'📋', rule:'daily',  age:0,  on:true,  hint:'Controller, temperature and water readings' },
    { k:'water',    name:'Water meter reading',         icon:'💧', rule:'weekly', age:0,  on:true,  hint:'Read the water meters' },
    { k:'feed',     name:'Order feed',                  icon:'🌾', rule:'weekly', age:0,  on:true,  hint:'Check the silos and order the next load' },
    { k:'vehicles', name:'Pre-check vehicles',          icon:'🚜', rule:'weekly', age:0,  on:false, hint:'Tractors, bikes and the farm ute' },
    { k:'roster',   name:'Staff roster for next week',  icon:'🗓️', rule:'weekly', age:0,  on:false, hint:'Who works which day next week' },
    { k:'range',    name:'Range and chase birds',       icon:'🐓', rule:'daily',  age:21, on:false, hint:'Free-range farms: open the pop doors and walk the range' },
  ];
  const COMMON_QUICK = [
    ['Refresh footbaths','🧹'], ['Check rat bait stations','🐀'], ['Check pop doors','🚪'], ['Mow range area','🌿'],
    ['Cut grass near fences','🌿'], ['Whipper snip','🌿'], ['Spray weeds','🌿'], ['Hoe the sheds','🧹'],
    ['Prepare shed for litter','🧺'], ['Check maintenance for today','🔧'],
  ];
  const BJ_RULES = { daily:'Every day', weekdays:'Every weekday', every2days:'Every 2 days', weekly:'Every week', biweekly:'Every 2 weeks' };
  let bjRows = null;
  function bjExisting(number, name){ const n = name.trim().toLowerCase(); return tasks.some(t=> t.rep && String(t.rep.batch) === String(number) && (t.name || '').trim().toLowerCase() === n); }
  function bjQuickHave(name){ const n = name.toLowerCase(); return frequentTemplates.some(f=> (f.name || '').trim().toLowerCase() === n); }
  function bjInit(number){
    const edit = !!batchModalEditing;
    bjRows = BATCH_JOBS.map(j=> Object.assign({}, j, { have: edit && bjExisting(number, j.name), who: '' })).map(j=> Object.assign(j, { on: j.on && !j.have && !edit }));
    bjRows.quick = COMMON_QUICK.map(([name, icon])=> ({ name, icon, have: bjQuickHave(name), on: !edit && !bjQuickHave(name) }));
  }
  function bjFirstDate(b, age){ const d = addDaysStr(b.start, age), td = dateKey(new Date()); return d < td ? td : d; }
  function renderBwJobs(){
    const st = batchFormState();
    if(!bjRows) bjInit(st.number);
    const b = { number: st.number, start: st.start, sheds: st.sheds }, end = repBatchEnd(b), people = knownPeople();
    const weighs = st.sheds.reduce((n, sh)=> n + weighWeeks(sh.placement, sh.cleanout), 0);
    const row = (j, i)=>{
      const id = 'bj' + i, over = !b.start || !end || bjFirstDate(b, j.age) > end;
      return `<div class="bj-row${j.on ? ' on' : ''}${j.have ? ' have' : ''}">
        <label class="bj-tick" for="${id}"><input type="checkbox" id="${id}" data-bj-on="${i}"${j.on ? ' checked' : ''}${j.have || over ? ' disabled' : ''} title="${j.have ? 'Already in the planner for this batch' : 'Add this job'}"><span class="bj-ic" aria-hidden="true">${j.icon}</span>
          <span class="bj-txt"><input type="text" class="bj-name" data-bj-name="${i}" value="${escapeHtmlAttr(j.name)}" maxlength="80" aria-label="Job name" title="The job's name — change it to suit your farm"${j.have ? ' disabled' : ''}><span class="bj-hint">${j.have ? 'Already added for this batch' : over ? 'Starts after the batch ends' : escapeHtml(j.hint)}</span></span></label>
        <div class="bj-opts">
          <select data-bj-rule="${i}" aria-label="How often" title="How often the job repeats"${j.have ? ' disabled' : ''}>${Object.keys(BJ_RULES).map(r=> `<option value="${r}"${r === j.rule ? ' selected' : ''}>${BJ_RULES[r]}</option>`).join('')}</select>
          <label class="bj-age" title="The bird age the job starts on (day 0 = chicks-in)">from day <input type="number" min="0" max="80" data-bj-age="${i}" value="${j.age}"${j.have ? ' disabled' : ''} aria-label="Starts on bird age"></label>
          <select data-bj-who="${i}" aria-label="Who does it" title="Who does this job"${j.have ? ' disabled' : ''}><option value="">Anyone</option>${people.map(p=> `<option value="${escapeHtmlAttr(p)}"${p === j.who ? ' selected' : ''}>${escapeHtml(p)}</option>`).join('')}</select>
        </div>
      </div>`;
    };
    const q = bjRows.quick;
    $('#bwJobs').innerHTML = `
      <div class="bj-weigh"><span class="bj-ic" aria-hidden="true">⚖️</span><div><b>Weigh-ins</b> are added by themselves: every 7 days for each shed until its clean-out (${weighs} in all), each with the Ross 308 target.</div></div>
      <div class="bm-sec">Repeat jobs</div>
      <p class="bj-note">Each ticked job repeats from its start day until the batch's last clean-out (${end ? formatShort(end) : '—'}), and follows the batch if its dates change. Untick what your farm doesn't do.</p>
      <div class="bj-list">${bjRows.map(row).join('')}</div>
      <div class="bm-sec">Ready-made one-off jobs</div>
      <p class="bj-note">Ticked ones go into <b>Frequent tasks</b>, so you can drop them onto any day.</p>
      <div class="bj-quick">${q.map((x, i)=> `<button type="button" class="bj-chip${x.on ? ' on' : ''}" data-bj-quick="${i}"${x.have ? ' disabled title="Already in your frequent tasks"' : ` aria-pressed="${x.on}" title="${x.on ? 'Leave out' : 'Add to Frequent tasks'}"`}><span aria-hidden="true">${x.icon}</span>${escapeHtml(x.name)}${x.have ? ' ✓' : ''}</button>`).join('')}</div>`;
  }
  $('#bwJobs').addEventListener('change', e=>{
    const t = e.target, d = t.dataset; if(!bjRows) return;
    if(d.bjOn != null){ bjRows[+d.bjOn].on = t.checked; t.closest('.bj-row').classList.toggle('on', t.checked); }
    else if(d.bjRule != null) bjRows[+d.bjRule].rule = t.value;
    else if(d.bjWho != null) bjRows[+d.bjWho].who = t.value;
    else if(d.bjAge != null){ const n = parseInt(t.value, 10); bjRows[+d.bjAge].age = n >= 0 && n <= 80 ? n : 0; renderBwJobs(); }
  });
  $('#bwJobs').addEventListener('input', e=>{ const d = e.target.dataset; if(bjRows && d.bjName != null) bjRows[+d.bjName].name = e.target.value; });
  $('#bwJobs').addEventListener('click', e=>{
    const c = e.target.closest('[data-bj-quick]'); if(!c || c.disabled || !bjRows) return;
    const x = bjRows.quick[+c.dataset.bjQuick]; x.on = !x.on; c.classList.toggle('on', x.on); c.setAttribute('aria-pressed', x.on); c.title = x.on ? 'Leave out' : 'Add to Frequent tasks';
  });
  // the saved batch: add the ticked jobs (no undo of its own — the batch save takes one undo for all)
  function bjApply(b){
    const end = repBatchEnd(b);
    let jobs = 0, days = 0, quick = 0;
    (bjRows || []).filter(j=> j.on && !j.have).forEach(j=>{
      const name = String(j.name || '').trim().replace(/\s+/g, ' ').slice(0, 80); if(!name || bjExisting(b.number, name)) return;
      const first = bjFirstDate(b, j.age); if(!end || first > end) return;
      const meta = { notes: j.hint };
      if(j.who) meta.assignees = [j.who];
      const t = addTask(name, j.icon, first, meta);
      const age = Math.round((toDateObj(first) - toDateObj(b.start)) / 86400000);
      days += 1 + generateRecurrence(t, j.rule, end, { batch: b.number, age });
      if(!t.rep) t.rep = { batch: b.number, age, rule: j.rule, to: end };
      jobs++;
    });
    ((bjRows && bjRows.quick) || []).filter(x=> x.on && !x.have).forEach(x=>{ if(bjQuickHave(x.name)) return; frequentTemplates.push({ id: uid(), name: x.name, icon: x.icon }); quick++; });
    if(jobs || quick) addHistory('Batch jobs', `Batch #${b.number}: ${jobs} repeat job${jobs === 1 ? '' : 's'} (${days} days)${quick ? `, ${quick} one-off job${quick === 1 ? '' : 's'} in Frequent tasks` : ''}`);
    return { jobs, days, quick };
  }
  $('#recreateWeighBtn').addEventListener('click', ()=>{ if(batchModalEditing){ const n = batchModalEditing; closeOverlays(); recreateWeighIns(n); } });
  $('#closeBatchModal').addEventListener('click', closeOverlays);
  $('#batchCancelBtn').addEventListener('click', closeOverlays);
  $('#eventCancelBtn').addEventListener('click', closeOverlays);
  const stepSheds = d=>{ const inp = $('#shedCountInput'); const n = Math.max(0, Math.min(30, (parseInt(inp.value, 10) || 0) + d)); inp.value = n || ''; renderShedInputs(n); };
  $('#shedMinusBtn').addEventListener('click', ()=> stepSheds(-1));
  $('#shedPlusBtn').addEventListener('click', ()=> stepSheds(1));
  $('#closeBacklogModal').addEventListener('click', closeOverlays);
  $('#backlogSearchInput').addEventListener('input', renderBacklogModalList);
  $('#backlogSortSelect').addEventListener('change', renderBacklogModalList);
  $('#closeEventModal').addEventListener('click', closeOverlays);
  $('#closeReportModal').addEventListener('click', closeOverlays);
  $('#closeSeriesDeleteModal').addEventListener('click', closeOverlays);
  $('#seriesDeleteSingleBtn').addEventListener('click', ()=>{
    if(!pendingSeriesDeleteId) return;
    const id = pendingSeriesDeleteId;
    pendingSeriesDeleteId = null;
    closeOverlays();
    deleteTask(id);
  });
  $('#seriesDeleteAllBtn').addEventListener('click', ()=>{
    if(!pendingSeriesDeleteId) return;
    const id = pendingSeriesDeleteId;
    const target = tasks.find(x=>x.id===id);
    pendingSeriesDeleteId = null;
    closeOverlays();
    if(!target || !target.seriesId){ if(id) deleteTask(id); return; }
    const toDelete = target.date
      ? tasks.filter(x=> x.seriesId===target.seriesId && x.date && x.date >= target.date)
      : [target];
    const count = toDelete.length;
    const undoSnap = captureUndo();
    tasks = tasks.filter(x=> !toDelete.includes(x));
    reopenReportsWithoutTask();
    addHistory('Removed', `${count} occurrence(s) of "${target.name}" deleted from series`);
    persist(); renderAll();
    offerUndo(`${count} occurrence(s) deleted`, undoSnap);
  });
  $('#closeOverdueModal').addEventListener('click', closeOverlays);
  $('#moveOverdueToTodayBtn').addEventListener('click', ()=>{
    const count = transferOverdueToToday();
    if(count>0){ closeOverlays(); }
  });
  $('#closeOverdueBtn').addEventListener('click', closeOverlays);
  $('#scrim').addEventListener('click', closeOverlays);
  BODY.querySelectorAll('.sheet-overlay').forEach(overlay=>{
    overlay.addEventListener('click', (e)=>{ if(e.target === overlay) closeOverlays(); });
  });

  // ---------- Reports module listeners ----------
  $('#reportsFilterRow').addEventListener('click', (e)=>{
    const btn = e.target.closest('button');
    if(!btn) return;
    reportsFilterStatus = btn.dataset.status;
    BODY.querySelectorAll('#reportsFilterRow button').forEach(b => b.classList.toggle('active', b === btn));
    renderReportsList();
  });
  $('#reportsSearchInput').addEventListener('input', (e)=>{
    reportsSearchQuery = e.target.value;
    renderReportsList();
  });
  $('#reportsShedFilter').addEventListener('change', (e)=>{
    reportsShedFilter = e.target.value;
    renderReportsList();
  });
  $('#reportsSortSelect').addEventListener('change', (e)=>{
    reportsSortMode = e.target.value;
    renderReportsList();
  });
  // Reports window: one click handler for the detail pane and header
  $('#reportsDrawer').addEventListener('click', async (e)=>{
    const id = currentReportId;
    const t = e.target.closest('button, [data-rp-back]');
    if(!t) return;
    if(t.id === 'rpAlertBtn'){
      if(!('Notification' in window)) return;
      try{ await Notification.requestPermission(); }catch(err){}
      renderReportsSummary();
      if(Notification.permission === 'granted') showToast('Alerts on — you will be notified of new reports on this device.');
      return;
    }
    if(t.hasAttribute('data-rp-back')){ closeReportDetailOnly(); return; }
    if(!id) return;
    if(t.dataset.rpStatus){ setReportStatus(id, t.dataset.rpStatus); return; }
    if(t.dataset.rpUrgent){ setReportUrgent(id, t.dataset.rpUrgent === '1'); return; }
    if(t.hasAttribute('data-rp-assign')){ openAssignTaskFromReport(id); return; }
    if(t.hasAttribute('data-rp-more')){ const m = t.nextElementSibling; const open = m.hidden; m.hidden = !open; t.setAttribute('aria-expanded', String(open)); return; }
    if(t.hasAttribute('data-rp-fix')){ mtMove(id, 'fixed'); return; }
    if(t.hasAttribute('data-rp-start')){ askStartRepair(id); return; }
    if(t.hasAttribute('data-rp-viewtask')){
      const r = reports.find(x => x.id === id);
      if(!r || !r.linkedTaskId) return;
      closeOverlays(); openTaskDetailModal(r.linkedTaskId); return;
    }
    if(t.hasAttribute('data-rp-copy')){
      const r = reports.find(x => x.id === id); const code = r ? r.code : '';
      try{ await navigator.clipboard.writeText(code); showToast('Code copied.'); }catch(err){ showToast('Copy failed.', true); }
      return;
    }
    const confirmRow = $('#rpDetail .rpd-confirm'), delBtn = $('#rpDetail .rpd-delete');
    if(t.hasAttribute('data-rp-delete')){ confirmRow.hidden = false; const row = $('#rpDetail .rpd-actrow'); if(row) row.hidden = true; return; }
    if(t.hasAttribute('data-rp-delcancel')){ confirmRow.hidden = true; const row = $('#rpDetail .rpd-actrow'); if(row) row.hidden = false; return; }
    if(t.hasAttribute('data-rp-delyes')){ deleteReportConfirmed(id); return; }
  });

  // ---------- New report from the main app (same fields as the Viewer) ----------
  const PHOTO_WORKER_URL = FarmSync.SERVER;   // photos of a shared farm go to the sync server; a device-only farm keeps them in the report
  const NR_CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let nr = { type:null, urgent:false, loc:'shed', file:null };
  // A report's photo. If the link was lost (the upload looked like it failed on a weak signal but the
  // photo did arrive), try the photo's usual address; reports from before photos existed have none.
  function rpPhoto(r){
    const u = (r && r.photoUrls || [])[0];
    if(u) return u;
    if(!r || !r.id || !ghFarmName || !FarmSync.SERVER || !CWFarms.isShared(nrFarmSlug())) return '';
    return `${FarmSync.SERVER}/photo/${nrFarmSlug()}/${r.id}.jpg`;
  }
  function nrFarmSlug(){ return ghFarmName ? sanitizeFarmFileName(ghFarmName).replace('.json','') : 'farm'; }
  function nrSyncRoute(){
    BODY.querySelectorAll('#nrRoute button').forEach(b=> b.classList.toggle('active', b.dataset.route === nr.route));
    BODY.querySelectorAll('#nrDays button').forEach(b=> b.classList.toggle('active', b.dataset.day === nr.day));
    $('#nrTaskOpts').hidden = nr.route !== 'task';
    $('#nrWhoRow').hidden = nr.route === 'log';
    $('#nrDayInput').hidden = !(nr.route === 'task' && nr.day === 'pick');
    $('#nrRouteHint').textContent = nr.type && !nr.routeSet ? `(suggested for “${nr.type === 'Other' ? 'Other' : nr.type}”)` : '';
    const lbl = { task:'Save report + task', repair:'Save + start repair', log:'Save report' }[nr.route];
    $('#nrSaveBtn').textContent = lbl;
  }
  function nrUpdate(){
    const other = ($('#nrOtherInput').value || '').trim();
    const place = nr.loc === 'shed' ? ($('#nrShedInput').value || '').trim() : ($('#nrPlaceInput').value || '').trim();
    const by = ($('#nrByInput').value || '').trim();
    const miss = [];
    if(!nr.type || (nr.type === 'Other' && !other)) miss.push(nr.type === 'Other' ? 'what the problem is' : 'problem type');
    if(!place) miss.push('where it is');
    if(!by) miss.push('your name');
    $('#nrSaveBtn').disabled = miss.length > 0;
    $('#nrHint').textContent = miss.length ? 'Still needed: ' + miss.join(', ') : '';
  }
  function openNewReport(){
    const fromMt = $('#reportsDrawer').classList.contains('open');
    closeOverlays();
    nr = { type:null, urgent:false, loc:'shed', file:null, fromMt, route:'task', routeSet:false, day:'0' };
    $('#nrWhoInput').value = ''; $('#nrDayInput').value = ''; $('#nrDayInput').hidden = true;
    try{ refreshAssigneeDatalist(); }catch(e){}
    // The manager's own problem list (Maintenance › Problem types), then Other
    const box = $('#nrTypes'); box.innerHTML = '';
    problemTypes().forEach(p=>{ const b = document.createElement('button'); b.type = 'button'; b.className = 'nr-type'; b.dataset.type = p.name; b.textContent = p.name; box.appendChild(b); });
    const ob = document.createElement('button'); ob.type = 'button'; ob.className = 'nr-type nr-other'; ob.dataset.type = 'Other'; ob.textContent = 'Other'; box.appendChild(ob);
    $('#nrOtherInput').value = ''; $('#nrOtherInput').hidden = true;
    BODY.querySelectorAll('#nrUrgSeg button').forEach(b=> b.classList.toggle('active', b.dataset.urgent === '0'));
    BODY.querySelectorAll('#nrLocSeg button').forEach(b=> b.classList.toggle('active', b.dataset.loc === 'shed'));
    $('#nrShedInput').hidden = false; $('#nrPlaceInput').hidden = true; $('#nrShedInput').value = ''; $('#nrPlaceInput').value = '';
    $('#nrNotesInput').value = '';
    let by = ''; try{ by = CWStore.getItem('report-by') || ''; }catch(e){}
    $('#nrByInput').value = by || 'Manager';
    $('#nrPhotoInput').value = ''; $('#nrPhotoPreview').hidden = true; $('#nrPhotoPreview').removeAttribute('src'); $('#nrPhotoEmpty').hidden = false;
    nrSyncRoute();
    nrUpdate();
    openDrawer('#newReportModal');
  }
  function nrShrink(file){
    return new Promise((resolve, reject)=>{
      const img = new Image(); const src = URL.createObjectURL(file);
      img.onload = ()=>{
        URL.revokeObjectURL(src);
        const enc = (side, q)=> new Promise(res=>{ const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); c.toBlob(b=> res(b), 'image/jpeg', q); });
        (async ()=>{ let b = await enc(1280, 0.72); if(b && b.size > 600*1024) b = await enc(1024, 0.6); if(b && b.size > 780*1024) b = await enc(800, 0.5); b ? resolve(b) : reject(new Error('shrink failed')); })();
      };
      img.onerror = ()=>{ URL.revokeObjectURL(src); reject(new Error('read failed')); };
      img.src = src;
    });
  }
  async function saveNewReport(){
    const other = ($('#nrOtherInput').value || '').trim().replace(/\s+/g, ' ');
    const shed = nr.loc === 'shed' ? ($('#nrShedInput').value || '').trim() : '';
    const location = nr.loc === 'farm' ? ($('#nrPlaceInput').value || '').trim().replace(/\s+/g, ' ') : '';
    const by = ($('#nrByInput').value || '').trim();
    if(!nr.type || (nr.type === 'Other' && !other) || !(shed || location) || !by) return;
    try{ CWStore.setItem('report-by', by); }catch(e){}
    let code = ''; for(let i=0;i<4;i++) code += NR_CODE_CHARS.charAt(Math.floor(Math.random() * NR_CODE_CHARS.length));
    const id = 'rpt-' + (crypto.randomUUID ? crypto.randomUUID() : (Date.now() + '-' + Math.random().toString(16).slice(2)));
    const now = new Date().toISOString();
    const report = { id, code: `${nrFarmSlug()}-rpt-${code.toLowerCase()}`, createdAt: now, createdBy: by, shed, location,
      problemType: nr.type === 'Other' ? `Other — ${other}` : nr.type, notes: ($('#nrNotesInput').value || '').trim(),
      photoUrls: [], status: 'Open', urgent: nr.urgent, updatedAt: now, resolvedAt: null, managerNotes: '', resolutionNotes: '' };
    const file = nr.file;
    const photoHere = !!file && !!ghFarmName && !CWFarms.isShared(nrFarmSlug());
    if(file && ghFarmName && !photoHere) report.photoUrls = [`${PHOTO_WORKER_URL}/photo/${nrFarmSlug()}/${id}.jpg`];
    reports.unshift(report);
    markReportSeen(id);
    addHistory('Report added', `${report.code} (${reportPlace(report)} · ${report.problemType})`);
    // What happens next: a task with the photo, a repair job in progress, or just logged
    const who = ($('#nrWhoInput').value || '').trim();
    let routedMsg = '';
    if(nr.route === 'task'){
      const day = nr.day === 'backlog' ? null : nr.day === 'pick' ? ($('#nrDayInput').value || null) : addDaysStr(dateKey(new Date()), Number(nr.day) || 0);
      const t = addTask(`${rpTypeName(report)} — ${reportPlace(report)}`.slice(0, 50), null, day, Object.assign({ notes: report.notes || '' }, report.urgent ? { priority:'high' } : {}, who ? { assignees:[who] } : {}));
      linkTaskToReport(t, id);
      persist();
      routedMsg = day ? ` Task on ${formatShort(day)}.` : ' Task in the Backlog.';
    } else if(nr.route === 'repair'){
      report.status = 'In Progress'; report.route = 'repair'; report.startedAt = now; if(who) report.assignee = who;
      routedMsg = ' Repair job started.';
    } else { report.route = 'log'; }
    scheduleReportsPush();
    closeOverlays();
    renderAll();
    if(nr.fromMt) openReportsDrawer(id);
    showToast((file ? 'Report saved.' : 'Report saved without a photo.') + routedMsg);
    if(photoHere){
      // a device-only farm: the shrunk photo is kept inside the report on this device
      try{
        const blob = await nrShrink(file);
        const url = await new Promise((ok, no)=>{ const fr = new FileReader(); fr.onload = ()=> ok(fr.result); fr.onerror = no; fr.readAsDataURL(blob); });
        report.photoUrls = [url]; report.updatedAt = new Date().toISOString(); scheduleReportsPush(); renderAll();
      }catch(e){ showToast('Report saved, but the photo could not be kept.', true); }
    }
    else if(report.photoUrls.length){
      try{
        const blob = await nrShrink(file);
        const res = await fetch(report.photoUrls[0], { method:'PUT', headers:{ 'Content-Type':'image/jpeg' }, body: blob });
        if(!res.ok && res.status !== 409) throw new Error('upload ' + res.status);
      }catch(e){
        // The photo may have arrived even though the reply was lost; keep the link if it did
        let arrived = false;
        try{ arrived = (await fetch(report.photoUrls[0], { method:'GET', cache:'no-store' })).ok; }catch(e2){}
        if(!arrived){
          report.photoUrls = []; report.updatedAt = new Date().toISOString(); scheduleReportsPush(); renderAll();
          showToast('Report saved, but the photo could not be uploaded.', true);
        }
      }
    }
  }
  $('#fabReportBtn').addEventListener('click', openNewReport);
  $('#topReportBtn').addEventListener('click', openNewReport);
  $('#rpSumBtn').addEventListener('click', ()=> openMtSummary());
  $('#closeMtSum').addEventListener('click', closeMtSummary);
  $('#mtsCloseBtn').addEventListener('click', closeMtSummary);
  $('#mtsPeriod').addEventListener('click', (e)=>{ const b = e.target.closest('[data-p]'); if(!b) return; mtsPeriod = b.dataset.p; try{ CWStore.setItem('mts-period', mtsPeriod); }catch(err){} renderMtSummary(); });
  $('#mtsPdfBtn').addEventListener('click', ()=> mtSummaryPdf());
  $('#rpViewSeg').addEventListener('click', (e)=>{ const b = e.target.closest('[data-rpv]'); if(!b) return; rpView = b.dataset.rpv; try{ CWStore.setItem('mt-view', rpView); }catch(err){} renderReportsView(); });
  $('#reportsList').addEventListener('click', (e)=>{ if(e.target.closest('[data-tr-fold]')){ rpListShowFixed = !rpListShowFixed; renderReportsList(); } });
  $('#mtBoard').addEventListener('click', (e)=>{
    if(e.target.closest('[data-mtb-old]')){ mtShowOld = !mtShowOld; renderMtBoard(); return; }
    if(e.target.closest('[data-mtg-sum]')){ mtsPeriod = '30'; openMtSummary(); return; }
    const card = e.target.closest('.mtb-card'); if(!card) return;
    const id = card.dataset.id;
    if(e.target.closest('[data-mtb-fix]')){ mtMove(id, 'fixed'); return; }
    if(e.target.closest('[data-mtb-start]')){ askStartRepair(id); return; }
    if(e.target.closest('[data-mtb-task]')){ openAssignTaskFromReport(id); return; }
    openReportDetailModal(id);
  });
  $('#closeStartRepair').addEventListener('click', closeStartRepair);
  $('#srCancelBtn').addEventListener('click', closeStartRepair);
  $('#srStartBtn').addEventListener('click', ()=>{ const id = srReportId; const who = $('#srWhoInput').value; $('#startRepairModal').classList.remove('open'); srReportId = null; if(id) startRepair(id, who); });
  $('#srWhoInput').addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); $('#srStartBtn').click(); } });
  $('#sbFindInput').addEventListener('input', (e)=>{ sbFindQ = e.target.value.trim().toLowerCase(); renderRepeatTasks(); renderFrequentTasks(); renderBacklog(); try{ initSortables(); }catch(err){} });
  // ===== Desktop icon rail + Calendar/List/Board tabs in the header (2026-10-10, board redesign) =====
  (function(){
    const rail = $('#appRail'); if(!rail) return;
    const desk = cwMQ('(min-width: 1025px)');
    const isOpen = sel=>{ const el = $(sel); return !!el && el.classList.contains('open'); };
    // The side panel shows one thing at a time: Tasks (frequent tasks, backlog) or Batch (batches, audits)
    let sbMode = 'tasks'; try{ if(CWStore.getItem('sb-mode') === 'batch') sbMode = 'batch'; }catch(e){}
    function setSbMode(m){
      sbMode = m === 'batch' ? 'batch' : 'tasks';
      BODY.classList.toggle('sbm-batch', sbMode === 'batch');
      BODY.classList.toggle('sbm-tasks', sbMode === 'tasks');
      const t = $('#cwSbPanelTitle'); if(t) t.textContent = sbMode === 'batch' ? 'Batches & audits' : 'Planner';
      const hb = BODY.querySelector('.sb-brand .sb-panel-head'); if(hb) hb.textContent = t ? t.textContent : '';
      try{ CWStore.setItem('sb-mode', sbMode); }catch(e){}
    }
    setSbMode(sbMode);
    // Dragging a task: the side panel shows Planner (with Backlog) so the task can be dropped there —
    // opened for the drag if it was closed, and closed again after the drop
    let panelOpenedForDrag = false;
    window.__cwTasksPanelForDrag = ()=>{
      const bd = BODY;
      if(bd.classList.contains('rail-page') || !cwMQ('(min-width:1025px)').matches) return;
      if(bd.classList.contains('sb-collapsed')){ setSidebarCollapsed(false); panelOpenedForDrag = true; }
      if(sbMode !== 'tasks'){ setSbMode('tasks'); try{ arSync(); }catch(e){} }
    };
    window.__cwTasksPanelAfterDrag = ()=>{
      if(!panelOpenedForDrag) return;
      panelOpenedForDrag = false;
      setTimeout(()=> setSidebarCollapsed(true), 350);
    };
    // Click outside the side panel folds it back to the icons (2026-10-19), like the farm. Only clicks on the
    // page itself count: pop-up windows sit outside it, and a press that moved (dragging a task to or from
    // Backlog, selecting text) is not a click, so dragging several Backlog tasks keeps the panel open.
    let downAt = null;
    document.addEventListener('pointerdown', e=>{ downAt = { x:e.clientX, y:e.clientY, t:e.target }; }, true);
    document.addEventListener('click', e=>{
      const bd = BODY, d = downAt; downAt = null;
      if(bd.classList.contains('sb-collapsed') || bd.classList.contains('rail-page') || !desk.matches) return;
      if(d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
      // where the press started (a click that redraws the page can leave e.target detached)
      const t = (d && d.t) || e.target; if(!t || !t.closest) return;
      if(!t.closest('.shell') || t.closest('.sidebar') || t.closest('#appRail')) return;
      setSidebarCollapsed(true);
    }, true);   // capture: calendar days and cards stop their clicks from bubbling
    const openPanel = ()=>{ if(BODY.classList.contains('sb-collapsed')) setSidebarCollapsed(false); };
    $('#sbfAddTask').addEventListener('click', ()=> openCreateTaskModal(null));
    $('#sbfNewBatch').addEventListener('click', ()=> openBatchModal());
    $('#sbfNewAudit').addEventListener('click', ()=> $('#openEventModalBtn').click());
    function arSync(){
      const which = isOpen('#cwSettingsDrawer') ? 'settings' : isOpen('#mlogPage') ? (mlogMode === 'prep' ? 'prep' : 'routine') : isOpen('#reportsDrawer') ? 'maint' : isOpen('#guideModal') ? 'guide' : sbMode;
      rail.querySelectorAll('.ar-btn[data-ar="tasks"],.ar-btn[data-ar="batch"],.ar-btn[data-ar="maint"],.ar-btn[data-ar="routine"],.ar-btn[data-ar="prep"],.ar-btn[data-ar="guide"],.ar-btn[data-ar="settings"]').forEach(b=> b.classList.toggle('active', b.dataset.ar === which));
      // Maintenance, Routine, Guide and Settings are full pages: the side panel steps aside while one is open
      BODY.classList.toggle('rail-page', which === 'routine' || which === 'prep' || which === 'maint' || which === 'guide' || which === 'settings');
      BODY.classList.toggle('settings-open', which === 'settings');
      const src = $('#reportsBadge'), dst = $('#arMaintBadge');
      if(src && dst){ const n = src.classList.contains('hidden') ? '' : src.textContent.trim(); dst.hidden = !n || n === '0'; dst.textContent = n; }
    }
    rail.addEventListener('click', (e)=>{
      const b = e.target.closest('.ar-btn'); if(!b) return;
      const a = b.dataset.ar;
      if(a === 'tasks' || a === 'batch'){
        const onPage = isOpen('#mlogPage') || isOpen('#reportsDrawer');
        const collapsed = BODY.classList.contains('sb-collapsed');
        if(isOpen('#mlogPage')) closeMlog(); else closeOverlays();
        // The section that's already showing: a second click hides the panel (and the next shows it again)
        if(!onPage && sbMode === a && !collapsed) setSidebarCollapsed(true);
        else { setSbMode(a); openPanel(); }
      }
      else if(a === 'maint'){ if(isOpen('#mlogPage')) closeMlog(); if(isOpen('#cwSettingsDrawer')) closeOverlays(); if(!isOpen('#reportsDrawer')) $('#reportsBtn').click(); }   // Settings stayed on top of Maintenance (2026-10-26)
      else if(a === 'routine'){ if(!isOpen('#mlogPage')) openMlog('routine'); else if(mlogMode !== 'routine'){ mlogMode = 'routine'; renderMlog(); } }
      else if(a === 'prep'){ const o = prepOpenList(); if(!isOpen('#mlogPage') || mlogMode !== 'prep') openPrepBoard(o.length ? o[0].shed : null); }
      else if(a === 'guide'){ if(isOpen('#mlogPage')) closeMlog(); if(!isOpen('#guideModal')) $('#guideBtn').click(); }
      else if(a === 'history') $('#historyBtn').click();
      else if(a === 'theme') $('#themeToggleBtn').click();
      else if(a === 'settings') $('#cwSettingsBtn').click();
      setTimeout(arSync, 30);
    });
    const mo = new MutationObserver(arSync);
    ['#mlogPage','#reportsDrawer','#reportsBadge','#guideModal','#cwSettingsDrawer'].forEach(sel=>{ const el = $(sel); if(el) mo.observe(el, { attributes:true, attributeFilter:['class'], childList:true, characterData:true, subtree:sel==='#reportsBadge' }); });
    arSync();
    // Calendar / List / Board: tabs under the header on a computer, the floating switcher elsewhere
    const dock = $('#modeDock'), left = BODY.querySelector('.topbar .topbar-left'), home = dock ? dock.parentNode : null, next = dock ? dock.nextSibling : null;
    const TAB_IC = { viewCalendarBtn:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>', viewListBtn:'<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/>', viewKanbanBtn:'<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/>' };
    if(dock) dock.querySelectorAll('.md-btn').forEach(b=>{ const d = TAB_IC[b.id]; if(d && !b.querySelector('.md-svg')) b.insertAdjacentHTML('afterbegin', `<svg class="md-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`); });
    function placeDock(){
      if(!dock || !left || !home) return;
      if(desk.matches){ if(dock.parentNode !== left){ left.insertBefore(dock, left.firstChild); dock.classList.add('in-topbar'); } }
      else if(dock.parentNode !== home){ home.insertBefore(dock, next); dock.classList.remove('in-topbar'); }
    }
    placeDock();
    const onDesk = ()=>{ placeDock(); };
    (desk.addEventListener ? desk.addEventListener('change', onDesk) : desk.addListener(onDesk));
  })();

  $('#rpNewBtn').addEventListener('click', openNewReport);
  $('#closeNewReportModal').addEventListener('click', closeOverlays);
  $('#nrTypes').addEventListener('click', (e)=>{
    const b = e.target.closest('.nr-type'); if(!b) return;
    nr.type = nr.type === b.dataset.type ? null : b.dataset.type;
    if(nr.type && !nr.routeSet){ nr.route = nr.type === 'Other' ? 'task' : typeRoute(nr.type); }
    nrSyncRoute();
    BODY.querySelectorAll('#nrTypes .nr-type').forEach(x=> x.classList.toggle('selected', x.dataset.type === nr.type));
    $('#nrOtherInput').hidden = nr.type !== 'Other'; if(nr.type === 'Other') $('#nrOtherInput').focus();
    nrUpdate();
  });
  $('#nrUrgSeg').addEventListener('click', (e)=>{ const b = e.target.closest('button'); if(!b) return; nr.urgent = b.dataset.urgent === '1'; BODY.querySelectorAll('#nrUrgSeg button').forEach(x=> x.classList.toggle('active', x === b)); });
  $('#nrLocSeg').addEventListener('click', (e)=>{ const b = e.target.closest('button'); if(!b) return; nr.loc = b.dataset.loc; BODY.querySelectorAll('#nrLocSeg button').forEach(x=> x.classList.toggle('active', x === b)); $('#nrShedInput').hidden = nr.loc !== 'shed'; $('#nrPlaceInput').hidden = nr.loc !== 'farm'; nrUpdate(); });
  ['#nrOtherInput','#nrShedInput','#nrPlaceInput','#nrByInput'].forEach(sel=> $(sel).addEventListener('input', nrUpdate));
  $('#nrPhotoInput').addEventListener('change', (e)=>{
    const f = e.target.files && e.target.files[0]; if(!f) return;
    nr.file = f; const p = $('#nrPhotoPreview'); p.src = URL.createObjectURL(f); p.hidden = false; $('#nrPhotoEmpty').hidden = true;
  });
  $('#nrSaveBtn').addEventListener('click', saveNewReport);
  $('#nrRoute').addEventListener('click', (e)=>{ const b = e.target.closest('[data-route]'); if(!b) return; nr.route = b.dataset.route; nr.routeSet = true; nrSyncRoute(); });
  $('#nrDays').addEventListener('click', (e)=>{ const b = e.target.closest('[data-day]'); if(!b) return; nr.day = b.dataset.day; nrSyncRoute(); if(nr.day === 'pick') setTimeout(()=> $('#nrDayInput').focus(), 50); });

  $('#reportsDrawer').addEventListener('change', (e)=>{
    if(!currentReportId) return;
    if(e.target.id === 'rpdManagerNotes') saveReportNote(currentReportId, 'managerNotes', e.target.value);
    if(e.target.id === 'rpdResolutionNotes') saveReportNote(currentReportId, 'resolutionNotes', e.target.value);
  });

  $('#setFontSize').addEventListener('change', (e)=>{ settings.fontSize = e.target.value; applySettings(); persist(); });
  $('#setTheme').addEventListener('change', (e)=>{ settings.theme = e.target.value === 'dark' ? 'dark' : 'light'; applySettings(); persist(); });
  BODY.querySelectorAll('#cwSettingsDrawer select[data-seg]').forEach(enhanceSegmented);
  syncSegmented();
  // Settings sections fold like the guide targets: tap a heading; open ones are remembered
  const ST_OPEN_KEY = 'settings-open';
  let stTabPinnedUntil = 0;
  let stOpen = (()=>{ try{ const v = JSON.parse(CWStore.getItem(ST_OPEN_KEY) || 'null'); return Array.isArray(v) ? new Set(v) : new Set(['stAppearance']); }catch(e){ return new Set(['stAppearance']); } })();
  function setStSection(sec, open){
    if(!sec || !sec.id) return;
    sec.classList.toggle('st-collapsed', !open);
    const h = sec.querySelector(':scope > .st-section-head'); if(h) h.setAttribute('aria-expanded', String(open));
    if(open) stOpen.add(sec.id); else stOpen.delete(sec.id);
    try{ CWStore.setItem(ST_OPEN_KEY, JSON.stringify([...stOpen])); }catch(e){}
  }
  BODY.querySelectorAll('#settingsBody > .st-section[id]').forEach(sec=>{
    const h = sec.querySelector(':scope > .st-section-head'); if(!h) return;
    h.setAttribute('role', 'button'); h.tabIndex = 0;
    sec.classList.toggle('st-collapsed', !stOpen.has(sec.id)); h.setAttribute('aria-expanded', String(stOpen.has(sec.id)));
    const flip = ()=> setStSection(sec, sec.classList.contains('st-collapsed'));
    h.addEventListener('click', flip);
    h.addEventListener('keydown', (e)=>{ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); flip(); } });
  });
  // the switch slides its highlight across when this section comes up
  window.__wsSlide = to=>{ const d = document.getElementById('cwDock'); if(!d) return; d.classList.add(to === 'tasks' ? 'ws-from-production' : 'ws-from-tasks'); void d.offsetWidth; requestAnimationFrame(()=> d.classList.remove('ws-from-production', 'ws-from-tasks')); };
  // ---------- Settings: one page at a time, grouped side menu ----------
  const CS_PAGES = {
    farm:{ g:'Farm', t:'Farm & staff', d:'Your farm, the people you give jobs to, sheds and batches.', ids:['stFarmPage'], k:'farm name manager staff people workers sheds batches placement clean-out switch farm add remove' },
    share:{ g:'Farm', t:'Sharing & passwords', d:'Use this farm on more than one device, and let your crew use the Crew app.', ids:['stShare'], k:'share sync cloud devices password crew manager sign in sign out' },
    calendar:{ g:'Planner', t:'Calendar', d:'What opens first.', ids:['stCalendar'], k:'opening view month day agenda board' },
    weather:{ g:'Planner', t:'Weather', d:'The forecast on the calendar, board and list.', ids:['stWeather'], k:'weather location units celsius fahrenheit forecast' },
    workers:{ g:'Crew', t:'Crew app', d:'Who uses the Crew app on your farm.', ids:['stWorkers'], k:'workers crew farm password joined remove invite' },
    alerts:{ g:'App', t:'Alerts', d:'What the bell tells you about.', ids:['stAlerts'], k:'alerts notifications reminders overdue past due reports' },
    backup:{ g:'App', t:'Backup & reports', d:'Copies and reports of this farm.', ids:['stBackup'], k:'backup restore export import pdf csv checklist report download' },
    appearance:{ g:'App', t:'Display', d:'Theme and text size on this device.', ids:['stAppearance'], k:'display appearance theme dark light text size font' }
  };
  const CS_KEY = 'settings-page';
  let csPage = (()=>{ try{ return CWStore.getItem(CS_KEY) || 'farm'; }catch(e){ return 'farm'; } })();
  if(!CS_PAGES[csPage]) csPage = 'farm';
  function csShow(page, fromList){
    if(!CS_PAGES[page]) page = 'farm';
    csPage = page; try{ CWStore.setItem(CS_KEY, page); }catch(e){}
    const p = CS_PAGES[page], drawer = $('#cwSettingsDrawer');
    BODY.querySelectorAll('#settingsBody > .st-section').forEach(sec=>{
      const show = p.ids.includes(sec.id);
      sec.hidden = !show; if(show) sec.classList.remove('st-collapsed');
    });
    $('#csCrumb').textContent = p.g; $('#csTitle').textContent = p.t; $('#csSub').textContent = p.d;
    BODY.querySelectorAll('#settingsTabs [data-page]').forEach(b=>{ const on = b.dataset.page === page; b.classList.toggle('active', on); if(on) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); });
    if(fromList) drawer.classList.remove('cs2-list');
    if(page === 'farm') cfRender();
    if(page === 'share') shRender();
    if(page === 'alerts') csRenderAlerts();
    $('#settingsBody').scrollTop = 0;
  }
  function csRenderWho(){
    const m = managerName(), f = farmLabel();
    $('#csWhoName').textContent = m || 'Manager';
    $('#csAv').textContent = ((m || f || '?').split(/\s+/).map(w=> w[0]).join('').slice(0,2) || '?').toUpperCase();
    $('#csWhoFarm').textContent = f ? f + (cfShared() ? ' · shared' : ' · this device') : 'No farm yet';
    const wn = (typeof accessMembersCount === 'function') ? accessMembersCount() : 0;
    $('#csWorkersBd').hidden = !wn; $('#csWorkersBd').textContent = wn;
  }
  function csRenderAlerts(){
    $('#csNotifOverdue').checked = settings.notifOverdue !== false;
    $('#csNotifReports').checked = settings.notifReports !== false;
  }
  // opening Settings: the last page on a computer, the list of pages on a phone
  window.__csOnOpen = ()=>{ BODY.classList.add('settings-open'); try{ arSync(); }catch(e){} csRenderWho(); const phone = cwMQ('(max-width:760px)').matches; $('#cwSettingsDrawer').classList.toggle('cs2-list', phone); csShow(csPage); };
  window.__csShow = csShow;
  $('#settingsTabs').addEventListener('click', (e)=>{ const b = e.target.closest('button[data-page]'); if(b) csShow(b.dataset.page, true); });
  $('#csNotifOverdue').addEventListener('change', (e)=>{ settings.notifOverdue = e.target.checked; persist(); updateOverdueBadge(); });
  $('#csNotifReports').addEventListener('change', (e)=>{ settings.notifReports = e.target.checked; persist(); });
  $('#csOpenNotif2').addEventListener('click', ()=>{ closeOverlays(); openOverdueModal(); });
  $('#csResetDisplay').addEventListener('click', ()=> $('#resetSettingsBtn').click());

  // ── Farm & staff ──
  const cfShared = ()=> !!(ghPath && window.CWFarms && CWFarms.isShared(ghPath.replace(/\.json$/, '')));
  function cfDraft(){ return { name: $('#cfFarmName').value.trim().replace(/\s+/g, ' '), manager: $('#cfManager').value.trim().replace(/\s+/g, ' '), cleanDays: parseInt($('#cfCleanDays').value, 10) || 0 }; }
  function cfDirty(){ const d = cfDraft(); return d.name !== farmLabel() || d.manager !== managerName() || d.cleanDays !== cleanoutDays(); }
  function cfSaveBar(){ $('#cfSaveRow').hidden = !cfDirty(); }
  function cfRender(){
    if(document.activeElement !== $('#cfFarmName')) $('#cfFarmName').value = farmLabel();
    if(document.activeElement !== $('#cfManager')) $('#cfManager').value = managerName();
    if(document.activeElement !== $('#cfCleanDays')) $('#cfCleanDays').value = cleanoutDays();
    $('#cfFarmNameHint').textContent = cfShared() ? 'Shown at the top of the app. Your crew sign in with the farm name you shared: ' + ghFarmName + '.' : 'Shown at the top of the app.';
    cfSaveBar();
    const staff = Array.isArray(settings.staff) ? settings.staff : [];
    $('#cfStaffList').innerHTML = staff.length ? staff.map(n=> `<span class="cf-chip"><span class="ap-dot" style="background:${colorForAssignee(n)}"></span>${escapeHtml(n)}<button type="button" data-cf-staff-del="${escapeHtmlAttr(n)}" aria-label="Remove ${escapeHtmlAttr(n)}" title="Remove ${escapeHtmlAttr(n)}">✕</button></span>`).join('') : '<span class="st-hint">No staff added yet.</span>';
    const sheds = farmSheds();
    $('#cfShedList').innerHTML = sheds.length ? sheds.map(n=> `<span class="cf-chip">Shed ${escapeHtml(n)}<button type="button" data-cf-shed-del="${escapeHtmlAttr(n)}" aria-label="Remove shed ${escapeHtmlAttr(n)}" title="Remove shed ${escapeHtmlAttr(n)}">✕</button></span>`).join('') : '<span class="st-hint">No sheds added yet.</span>';
    const farms = window.CWFarms ? CWFarms.list() : [];
    const cur = ghPath ? ghPath.replace(/\.json$/, '') : '';
    $('#cfFarmList').innerHTML = farms.map(f=> `<div class="st-row cf-farm${f.slug === cur ? ' on' : ''}"><div class="st-row-text"><span class="st-label">${escapeHtml(f.name)}</span><span class="st-hint">${f.shared ? 'Shared' : 'This device only'}${f.slug === cur ? ' · open now' : ''}</span></div>${f.slug === cur ? '<span class="st-badge on">Open</span>' : `<button type="button" class="st-btn" data-cf-open="${escapeHtmlAttr(f.slug)}">Open</button>`}</div>`).join('');
    // Danger zone: only a shared farm this device is signed in to as its manager
    const canDelete = cfShared() && !!ghFarmName && !!(window.FarmKey && FarmKey.get(ghFarmName, 'manager'));
    $('#cfDanger').hidden = !canDelete; if(canDelete) $('#cfDangerName').textContent = farmLabel();
    $('#cfRemoveHint').textContent = cfShared() ? 'The farm stays shared on the server; only this device forgets it. You can join it again with the manager password.' : 'Everything this farm has on this device is deleted. Download a backup first if you want to keep it.';
  }
  ['cfFarmName','cfManager','cfCleanDays'].forEach(id=> $('#' + id).addEventListener('input', cfSaveBar));
  $('#cfDiscard').addEventListener('click', ()=>{ $('#cfFarmName').value = farmLabel(); $('#cfManager').value = managerName(); $('#cfCleanDays').value = cleanoutDays(); cfSaveBar(); showToast('Changes discarded.'); });
  $('#cfSave').addEventListener('click', ()=>{
    const d = cfDraft();
    if(!d.name){ showToast('Type a farm name.', true); $('#cfFarmName').focus(); return; }
    if(d.name !== farmLabel() && window.CWFarms){ CWFarms.rename(ghPath.replace(/\.json$/, ''), d.name); renderFarmName(); }
    if(d.cleanDays < 20 || d.cleanDays > 120){ showToast('Clean-out after: between 20 and 120 days.', true); $('#cfCleanDays').focus(); return; }
    if(d.manager !== managerName()){ settings.manager = d.manager; persist(); }
    if(d.cleanDays !== cleanoutDays()){ settings.cleanoutDays = d.cleanDays; persist(); }
    addHistory('Farm', 'Farm details saved'); cfRender(); csRenderWho(); showToast('Saved.');
  });
  function cfAddStaff(){
    const n = $('#cfStaffInput').value.trim().replace(/\s+/g, ' ').slice(0, 60); if(!n) return;
    const staff = Array.isArray(settings.staff) ? settings.staff.slice() : [];
    if(staff.some(x=> x.toLowerCase() === n.toLowerCase())){ showToast(`${n} is already on the list.`, true); return; }
    staff.push(n); staff.sort((a, b)=> a.localeCompare(b)); settings.staff = staff; persist();
    $('#cfStaffInput').value = ''; cfRender(); showToast(`${n} added.`);
  }
  $('#cfStaffAdd').addEventListener('click', cfAddStaff);
  $('#cfStaffInput').addEventListener('keydown', e=>{ if(e.key === 'Enter'){ e.preventDefault(); cfAddStaff(); } });
  $('#cfStaffList').addEventListener('click', e=>{ const b = e.target.closest('[data-cf-staff-del]'); if(!b) return; const n = b.dataset.cfStaffDel;
    settings.staff = (settings.staff || []).filter(x=> x !== n); persist(); cfRender(); showToast(`${n} removed from the list. Their jobs keep their name.`); });
  function cfAddShed(){
    const v = $('#cfShedInput').value.trim(); if(!v) return;
    const m = /^(\d+)\s*[-–]\s*(\d+)$/.exec(v);
    let add = m ? (()=>{ const a = +m[1], b = +m[2]; if(b < a || b - a > 60) return null; const o = []; for(let n = a; n <= b; n++) o.push(String(n)); return o; })() : [v.replace(/^shed\s*/i, '').slice(0, 20)];
    if(!add || !add.length){ showToast('Type a shed, or a range like 1-8.', true); return; }
    const sheds = farmSheds(); add = add.filter(x=> x && !sheds.some(y=> y.toLowerCase() === x.toLowerCase()));
    if(!add.length){ showToast('Already on the list.', true); return; }
    settings.sheds = sheds.concat(add).sort((a, b)=> a.localeCompare(b, undefined, { numeric:true })); persist();
    $('#cfShedInput').value = ''; cfRender(); renderAll(); showToast(add.length === 1 ? `Shed ${add[0]} added.` : `${add.length} sheds added.`);
  }
  $('#cfShedAdd').addEventListener('click', cfAddShed);
  $('#cfShedInput').addEventListener('keydown', e=>{ if(e.key === 'Enter'){ e.preventDefault(); cfAddShed(); } });
  $('#cfShedList').addEventListener('click', e=>{ const b = e.target.closest('[data-cf-shed-del]'); if(!b) return; const n = b.dataset.cfShedDel;
    settings.sheds = farmSheds().filter(x=> x !== n); persist(); cfRender(); renderAll(); showToast(`Shed ${n} removed from the list. Batches that use it keep it.`); });
  $('#cfFarmList').addEventListener('click', e=>{ const b = e.target.closest('[data-cf-open]'); if(!b) return; flushAllPending(); CWFarms.open(b.dataset.cfOpen); });
  $('#cfAddFarm').addEventListener('click', ()=>{ closeOverlays(); openWelcome(true); });
  $('#cfRemoveFarm').addEventListener('click', ()=>{
    const name = farmLabel(); if(!name) return;
    const shared = cfShared();
    if(!confirm(shared ? `Remove ${name} from this device?\n\nThe farm stays shared; you can join it again with the manager password.` : `Remove ${name} from this device?\n\nEverything this farm has on this device is deleted. This can't be undone.`)) return;
    const slug = ghPath.replace(/\.json$/, '');
    if(shared && window.FarmKey){ try{ FarmKey.action('leave', { farm: ghFarmName }); }catch(e){} FarmKey.set(ghFarmName, 'manager', null); }
    CWFarms.remove(slug); location.reload();
  });
  // ── Delete this farm (2026-12-03). The server deletes only the farm this device's manager key belongs to,
  //    after checking that farm's manager password and its name typed out. ──
  let dzBusy = false, dzDeleting = false, dzMode = 'ask';
  const dzSlug = ()=> CWFarms.slugify(ghFarmName || '');   // the farm's name on the server ("demo-test-farm")
  function dzOpen(mode){
    dzMode = mode || 'ask';
    const ask = dzMode === 'ask';
    $('#dzTitle').textContent = ask ? 'Delete this farm?' : 'This farm was deleted';
    $('#dzAsk').hidden = !ask; $('#dzGone').hidden = ask;
    $('#dzGo').hidden = !ask; $('#dzForget').hidden = ask; $('#dzCancel').hidden = !ask;
    document.querySelectorAll('#dzOverlay .dz-farm').forEach(x=> x.textContent = dzSlug());
    $('#dzName').value = ''; $('#dzPw').value = ''; $('#dzErr').hidden = true; dzCheck();
    $('#dzOverlay').hidden = false;
    setTimeout(()=> (ask ? $('#dzName') : $('#dzForget')).focus(), 50);
  }
  function dzClose(){ if(dzBusy) return; $('#dzOverlay').hidden = true; }
  function dzCheck(){ $('#dzGo').disabled = dzBusy || !dzSlug() || CWFarms.slugify($('#dzName').value) !== dzSlug() || !$('#dzPw').value; }
  function dzErr(msg){ $('#dzErr').textContent = msg; $('#dzErr').hidden = false; }
  function dzForgetHere(note){
    const slug = ghPath.replace(/\.json$/, '');
    try{ FarmKey.set(ghFarmName, 'manager', null); FarmKey.set(ghFarmName, 'worker', null); }catch(e){}
    try{ CWStore.removeItem(crewPwKey()); }catch(e){}
    CWFarms.remove(slug);
    if(note) try{ CWStore.setItem('flash', note); }catch(e){}
    location.reload();
  }
  async function dzDelete(){
    if(dzBusy || $('#dzGo').disabled) return;
    if(!navigator.onLine){ dzErr('Unable to connect. Deleting a farm needs internet.'); return; }
    dzBusy = true; dzDeleting = true; dzCheck(); $('#dzGo').textContent = 'Deleting…'; $('#dzErr').hidden = true;
    const name = dzSlug();
    let r;
    try{ r = await FarmKey.action('manage', { farm: name, op:'deleteFarm', confirm: $('#dzName').value, password: $('#dzPw').value }); }
    finally{ dzBusy = false; $('#dzGo').textContent = 'Delete farm'; }
    const j = r && r.j;
    if(j && j.ok && j.deleted === name){ dzForgetHere(`${name} was deleted for everyone.`); return; }
    dzDeleting = false; dzCheck();
    if(!r || !r.status) return dzErr('Unable to connect. Check your connection and try again.');
    if(j && j.wrongPassword){ $('#dzPw').value = ''; dzCheck(); $('#dzPw').focus(); return dzErr(j.error || 'Incorrect password.'); }
    dzErr((j && j.error) || "The farm couldn't be deleted. Try again.");
  }
  $('#cfDeleteFarm').addEventListener('click', ()=> dzOpen('ask'));
  $('#dzName').addEventListener('input', dzCheck);
  $('#dzPw').addEventListener('input', dzCheck);
  $('#dzPw').addEventListener('keydown', e=>{ if(e.key === 'Enter'){ e.preventDefault(); dzDelete(); } });
  $('#dzGo').addEventListener('click', dzDelete);
  $('#dzCancel').addEventListener('click', dzClose);
  $('#dzForget').addEventListener('click', ()=> dzForgetHere(''));
  $('#dzBackup').addEventListener('click', ()=> $('#csBackupDl').click());
  $('#dzOverlay').addEventListener('click', e=>{ if(e.target === $('#dzOverlay') && dzMode === 'ask') dzClose(); });
  document.addEventListener('keydown', e=>{ if(e.key === 'Escape' && !$('#dzOverlay').hidden && dzMode === 'ask') dzClose(); });
  // Another device deleted this farm: the server no longer knows it. Check, then offer to remove it here.
  async function dzCheckGone(){
    if(dzDeleting || !ghFarmName || !window.FarmKey) return false;
    const info = await FarmKey.info(ghFarmName);
    if(!info || info.setup) return false;
    dzOpen('gone'); return true;
  }
  function flushAllPending(){ try{ const st = store(); if(st) st.flush(); }catch(e){} try{ flushPendingReportsPush(); }catch(e){} }

  // ── Crew password state (2026-12-03): '1' set, '0' not set, null not known yet. Device-only farms have none. ──
  function crewPwKey(){ return 'crewpw-' + (ghPath || '').replace(/\.json$/, ''); }
  function crewPwMissing(){ if(!ghPath) return false; if(!cfShared()) return true; return CWStore.getItem(crewPwKey()) === '0'; }
  async function crewPwRefresh(){
    if(!ghPath || !cfShared() || !window.FarmKey || !FarmKey.get(ghFarmName, 'manager')) return;
    try{ const r = await FarmKey.action('manage', { farm: ghFarmName, op:'status' }); if(r.j && r.j.ok && typeof r.j.crewPw === 'boolean'){ CWStore.setItem(crewPwKey(), r.j.crewPw ? '1' : '0'); updateOverdueBadge(); renderIssueNotifications(); } }catch(e){}
  }
  function openSharingPage(){ closeOverlays(); $('#cwSettingsBtn').click(); setTimeout(()=>{ try{ csShow('share', true); }catch(e){} }, 60); }
  // ── Sharing & passwords ──
  let shDevices = null, shBusy = false;
  function shRender(){
    const box = $('#shBody'); if(!box) return;
    const name = farmLabel();
    if(!ghPath){ box.innerHTML = '<div class="st-card"><div class="st-row"><span class="st-hint">Set up a farm first.</span></div></div>'; return; }
    if(!FarmSync.SERVER){ box.innerHTML = '<div class="st-card"><div class="st-row"><span class="st-hint">Sharing isn\'t set up for this copy of Cluckwise (no sync server in js/config.js).</span></div></div>'; return; }
    if(!cfShared()){
      box.innerHTML = `<span class="cs2-seck">This farm is on this device only</span>
        <div class="st-card"><div class="st-row st-row-stack"><span class="st-hint">Share it to use ${escapeHtml(name)} on more than one phone or computer, and to let your crew use the Crew app. Everything already here comes along.</span>
          <label class="st-label" for="shFarmCode">Farm name for signing in</label><input type="text" id="shFarmCode" class="st-input" maxlength="40" value="${escapeHtmlAttr(ghFarmName)}" readonly>
          <span class="st-hint">Other devices and the crew type this name. It must not be used by another farm.</span>
          <label class="st-label" for="shMgrPw">Manager password</label><input type="password" id="shMgrPw" class="st-input" autocomplete="new-password" placeholder="At least 6 characters">
          <span class="st-hint">For you, on any other device with the Cluckwise manager app.</span>
          <label class="st-label" for="shCrewPw">Crew password <em class="cw-opt">optional</em></label><input type="text" id="shCrewPw" class="st-input" autocomplete="off" placeholder="At least 4 characters — or set it later">
          <span class="st-hint">For your crew, once, in the Crew app. Make it different from the manager password.</span>
          <p class="st-hint sh-err" id="shErr" role="alert"></p>
          <button type="button" class="st-btn st-btn-primary sh-go" id="shShareBtn">Share this farm</button></div></div>`;
      $('#shShareBtn').addEventListener('click', shShare);
      return;
    }
    const mine = !!(window.FarmKey && FarmKey.get(ghFarmName, 'manager'));
    if(!mine){
      box.innerHTML = `<span class="cs2-seck">Shared farm</span><div class="st-card"><div class="st-row"><div class="st-row-text"><span class="st-label">${escapeHtml(name)}</span><span class="st-hint">This device isn't signed in. Sign in with the manager password to sync.</span></div><button type="button" class="st-btn st-btn-primary" id="shSignIn">Sign in</button></div></div>`;
      $('#shSignIn').addEventListener('click', ()=> fkPromptSignIn(null));
      return;
    }
    const devs = shDevices && shDevices.devices ? shDevices.devices : null;
    const devRows = !devs ? '<div class="st-row"><span class="st-hint">Loading devices…</span></div>' : devs.map(d=> `<div class="st-row"><div class="st-row-text"><span class="st-label">${escapeHtml(d.name || (d.role === 'manager' ? 'Manager' : 'Crew'))}</span><span class="st-hint">${d.role === 'manager' ? 'Manager' : 'Crew'} · ${escapeHtml(d.device || 'Device')}${d.seen ? ' · last seen ' + formatShort(dateKey(new Date(d.seen))) : ''}${d.deviceId === (FarmKey.get(ghFarmName, 'manager') || {}).deviceId ? ' · this device' : ''}${d.current ? '' : ' · signed out'}</span></div>${d.deviceId === (FarmKey.get(ghFarmName, 'manager') || {}).deviceId ? '' : `<button type="button" class="st-btn" data-sh-revoke="${escapeHtmlAttr(d.deviceId)}">Sign out</button>`}</div>`).join('') || '<div class="st-row"><span class="st-hint">No devices.</span></div>';
    box.innerHTML = `<span class="cs2-seck">Shared farm</span>
      <div class="st-card"><div class="st-row"><div class="st-row-text"><span class="st-label">${escapeHtml(name)}</span><span class="st-hint">Signed in as the manager. Other devices sign in with the farm name <b>${escapeHtml(ghFarmName)}</b> and the manager password; the crew use the crew password in the Crew app.</span></div><span class="st-badge on">Shared</span></div></div>
      <span class="cs2-seck">Change passwords</span>
      <div class="st-card"><div class="st-row st-row-stack">
        <label class="st-label" for="shNewMgr">New manager password</label><input type="password" id="shNewMgr" class="st-input" autocomplete="new-password" placeholder="Leave empty to keep it">
        <span class="st-hint">Your other devices will need to sign in again.</span>
        ${crewPwMissing() ? `<label class="st-label sh-need" for="shNewCrew">Crew password · not set yet</label><input type="text" id="shNewCrew" class="st-input" autocomplete="off" placeholder="At least 4 characters">
        <span class="st-hint">Set it so your crew can join the Crew app. Make it different from the manager password.</span>` : `<label class="st-label" for="shNewCrew">New crew password</label><input type="text" id="shNewCrew" class="st-input" autocomplete="off" placeholder="Leave empty to keep it">
        <span class="st-hint">Crew already signed in stay signed in.</span>`}
        <p class="st-hint sh-err" id="shPwErr" role="alert"></p>
        <button type="button" class="st-btn st-btn-primary sh-go" id="shPwSave">Save passwords</button></div></div>
      <span class="cs2-seck">Devices signed in</span>
      <div class="st-card">${devRows}<div class="st-row"><div class="st-row-text"><span class="st-label">Sign out every other device</span><span class="st-hint">Everyone signs in again with the passwords</span></div><button type="button" class="st-btn st-btn-danger" id="shSignOutAll">Sign out all</button></div></div>`;
    $('#shPwSave').addEventListener('click', shSavePasswords);
    $('#shSignOutAll').addEventListener('click', async ()=>{ if(!confirm('Sign out every other device and crew phone?')) return; const r = await FarmKey.action('manage', { farm: ghFarmName, op:'signoutAll' }); showToast(r.j && r.j.ok ? `Signed out ${r.j.removed} device${r.j.removed === 1 ? '' : 's'}.` : 'Could not sign them out. Check your connection.', !(r.j && r.j.ok)); shLoadDevices(); });
    box.querySelectorAll('[data-sh-revoke]').forEach(b=> b.addEventListener('click', async ()=>{ const r = await FarmKey.action('manage', { farm: ghFarmName, op:'revoke', deviceIds:[b.dataset.shRevoke] }); showToast(r.j && r.j.ok ? 'Signed out.' : 'Could not sign it out.', !(r.j && r.j.ok)); shLoadDevices(); }));
    if(!shDevices) shLoadDevices();
  }
  async function shLoadDevices(){ const r = await FarmKey.action('manage', { farm: ghFarmName, op:'status' }); shDevices = r.j && r.j.ok ? r.j : { devices: [] };
    if(r.j && r.j.ok && typeof r.j.crewPw === 'boolean'){ CWStore.setItem(crewPwKey(), r.j.crewPw ? '1' : '0'); updateOverdueBadge(); }
    if(csPage === 'share') shRender(); }
  async function shSavePasswords(){
    const m = $('#shNewMgr').value, c = $('#shNewCrew').value, err = $('#shPwErr');
    if(!m && !c){ err.textContent = 'Type a new password first.'; return; }
    if(m && m.length < 6){ err.textContent = 'Manager password: at least 6 characters.'; return; }
    if(c && c.length < 4){ err.textContent = 'Crew password: at least 4 characters.'; return; }
    if(m && c && m === c){ err.textContent = 'Use a different manager password from the crew password.'; return; }
    err.textContent = '';
    const body = { farm: ghFarmName, op:'passwords' }; if(m) body.managerPassword = m; if(c) body.farmPassword = c;
    const r = await FarmKey.action('manage', body);
    if(r.j && r.j.ok){ $('#shNewMgr').value = ''; $('#shNewCrew').value = ''; if(c){ CWStore.setItem(crewPwKey(), '1'); updateOverdueBadge(); renderIssueNotifications(); } addHistory('Sharing', 'Passwords changed'); showToast(c && !m ? 'Crew password saved. Your crew can join the Crew app now.' : 'Passwords saved.'); shRender(); }
    else err.textContent = (r.j && r.j.error) || 'Could not save. Check your connection.';
  }
  // Share a device-only farm: make it on the server, send everything up, then keep syncing
  async function shShare(){
    if(shBusy) return;
    const mp = $('#shMgrPw').value, cp = $('#shCrewPw').value, err = $('#shErr');
    if(mp.length < 6){ err.textContent = 'Manager password: at least 6 characters.'; return; }
    if(cp && cp.length < 4){ err.textContent = 'Crew password: at least 4 characters, or leave it empty for now.'; return; }
    if(cp && mp === cp){ err.textContent = 'Use a different manager password from the crew password.'; return; }
    if(!navigator.onLine){ err.textContent = 'You need internet to share the farm.'; return; }
    shBusy = true; err.textContent = ''; const btn = $('#shShareBtn'); btn.disabled = true; btn.textContent = 'Sharing…';
    try{
      flushAllPending(); await new Promise(r=> setTimeout(r, 300));
      const slug = ghPath.replace(/\.json$/, '');
      const deviceId = FarmKey.newDeviceId('manager');
      const res = await fetch(`${FarmSync.SERVER}/?action=setup`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify({ farm: slug, farmName: farmLabel(), managerPassword: mp, farmPassword: cp, deviceId, name: (managerName() || 'Manager'), device: FarmKey.deviceLabel() }) }).catch(()=> null);
      let j = null; try{ j = res ? await res.json() : null; }catch(e){}
      if(!res || !j){ err.textContent = 'Could not reach the Cluckwise server. Check your internet and try again.'; return; }
      if(j.exists){ err.textContent = `Another farm already uses the name "${ghFarmName}". Remove this farm from this device after a backup, then set it up again with a different name.`; return; }
      if(!j.key){ err.textContent = j.error || 'Could not share the farm.'; return; }
      FarmKey.set(slug, 'manager', { key: j.key, deviceId: j.deviceId, role:'manager', at: Date.now() });
      CWStore.setItem('crewpw-' + slug, cp ? '1' : '0');
      // send every file of the farm up, then forget the device-only copies
      CWFarms.setShared(slug, true);
      for(const f of CWFarms.localFiles(slug)){
        const v = CWFarms.readLocal(f); if(!v) continue;
        const put = await FarmSync.put(f, null, v.data);
        if(!put.ok){ CWFarms.setShared(slug, false); err.textContent = 'Could not send the farm\'s data. Try again.'; return; }
        CWFarms.dropLocal(f);
      }
      addHistory('Sharing', 'Farm shared'); showToast('Shared. Opening the shared farm…');
      setTimeout(()=> location.reload(), 900);
    } finally { shBusy = false; const b = $('#shShareBtn'); if(b){ b.disabled = false; b.textContent = 'Share this farm'; } }
  }

  // Backup & reports
  function csTasksBackupData(){ return { tasks, history, batches, events, settings, frequentTemplates, maintenance, shedPrep, reports }; }
  $('#csBackupDl').addEventListener('click', ()=>{
    const file = { app:'Cluckwise backup', version:1, farm: farmLabel() || '', exportedAt: new Date().toISOString(), tasks: csTasksBackupData() };
    const blob = new Blob([JSON.stringify(file, null, 2)], { type:'application/json' });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = `${(farmLabel() || 'farm').replace(/[^a-z0-9]+/gi,'-').toLowerCase()}-cluckwise-backup-${dateKey(new Date())}.json`;
    BODY.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    showToast('Backup downloaded.');
  });
  $('#csBackupRestore').addEventListener('click', ()=> $('#csBackupFile').click());
  function csApplyTasksData(parsed){
    tasks = parsed.tasks || []; history = parsed.history || []; batches = parsed.batches || []; events = parsed.events || [];
    reports = parsed.reports || []; settings = Object.assign({}, DEFAULT_SETTINGS, parsed.settings || {}); adoptPwTheme();
    frequentTemplates = parsed.frequentTemplates || []; maintenance = parsed.maintenance || []; shedPrep = parsed.shedPrep || [];
    applySettings(); updateBatchColorDefault(); updateEventColorDefault(); persist(); scheduleReportsPush(); renderAll();
  }
  $('#csBackupFile').addEventListener('change', (e)=>{
    const file = e.target.files[0]; e.target.value = ''; if(!file) return;
    const reader = new FileReader();
    reader.onload = (ev)=>{
      let j; try{ j = JSON.parse(ev.target.result); }catch(err){ showToast('That file is not a backup.', true); return; }
      const tk = j && j.app === 'Cluckwise backup' ? j.tasks : (j && Array.isArray(j.tasks) ? j : null);
      if(!tk){ showToast('That file is not a Cluckwise backup.', true); return; }
      if(!confirm(`Restore this farm from ${file.name}?\n\nThis replaces everything this farm has now.`)) return;
      try{ csApplyTasksData(tk); showToast('Restored.'); }catch(err){ showToast('Could not restore that backup.', true); }
    };
    reader.readAsText(file);
  });
  BODY.querySelectorAll('#stBackup [data-cwact]').forEach(b=> b.addEventListener('click', ()=> document.getElementById(b.dataset.cwact).click()));
  $('#csBack').addEventListener('click', ()=> $('#cwSettingsDrawer').classList.add('cs2-list'));
  BODY.querySelectorAll('.cs-search-in').forEach(inp=> inp.addEventListener('input', (e)=>{
    const q = e.target.value.trim().toLowerCase();
    BODY.querySelectorAll('.cs-search-in').forEach(o=>{ if(o !== e.target) o.value = e.target.value; });
    BODY.querySelectorAll('#settingsTabs [data-page]').forEach(b=>{ const p = CS_PAGES[b.dataset.page]; b.hidden = !!q && !(p.t + ' ' + p.g + ' ' + p.k).toLowerCase().includes(q); });
    BODY.querySelectorAll('#settingsTabs .cs2-grp').forEach(g=> g.hidden = ![...g.querySelectorAll('[data-page]')].some(b=> !b.hidden));
  }));
  document.addEventListener('keydown', (e)=>{ if(e.key !== '/' || !$('#cwSettingsDrawer').classList.contains('open') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; const s = [...BODY.querySelectorAll('.cs-search-in')].find(x=> x.offsetParent); if(s){ e.preventDefault(); s.focus(); } });
  BODY.querySelectorAll('.cs-search-in').forEach(inp=> inp.addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ const b = [...BODY.querySelectorAll('#settingsTabs [data-page]')].find(x=> !x.hidden); if(b) csShow(b.dataset.page, true); } }));
  $('#csInvite').addEventListener('click', async ()=>{
    if(!ghFarmName || !cfShared()){ showToast('Share this farm first (Settings › Sharing & passwords).', true); csShow('share', true); return; }
    const txt = `Join ${farmLabel()} on Cluckwise Crew:\n${new URL('crew.html', CW_BASE).href}\nFarm name: ${ghFarmName}\nAsk the manager for the crew password.`;
    try{ await navigator.clipboard.writeText(txt); showToast('Invite copied — paste it in a message to your crew.'); }catch(err){ prompt('Copy this invite:', txt); }
  });
  $('#csOpenNotif').addEventListener('click', ()=>{ closeOverlays(); openOverdueModal(); });
  $('#themeToggleBtn').addEventListener('click', ()=>{ settings.theme = settings.theme==='dark' ? 'light' : 'dark'; applySettings(); persist(); });
  $('#setShowIcons').addEventListener('change', (e)=>{ settings.showIcons = e.target.checked; applySettings(); persist(); });
  $('#setBatchStyle').addEventListener('change', (e)=>{ settings.batchBadgeStyle = e.target.value; applySettings(); persist(); renderAll(); });
  $('#setDefaultView').addEventListener('change', (e)=>{ settings.defaultView = e.target.value; persist(); });
  $('#setWeatherUnit').addEventListener('change', (e)=>{ settings.weatherUnit = e.target.value; weatherData = null; applySettings(); persist(); renderAll(); });
  $('#setShowWeather').addEventListener('change', (e)=>{ settings.showWeather = e.target.checked; applySettings(); persist(); renderAll(); });
  function setWeatherLocation(loc){
    settings.weatherLocation = loc;
    weatherData = null;
    $('#weatherSearchResults').innerHTML = '';
    $('#weatherSearchInput').value = '';
    addHistory('Settings', `Weather location set to ${loc.name}`);
    applySettings(); persist(); renderAll();
    refreshWeather(true);
    showToast(`Weather location: ${loc.name}`);
  }
  async function searchWeatherLocation(){
    const q = ($('#weatherSearchInput').value || '').trim();
    const box = $('#weatherSearchResults');
    if(q.length < 2){ showToast('Type a town or area name.', true); return; }
    box.innerHTML = '<div class="empty-note">Searching…</div>';
    try{
      const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`, { cache:'no-store' });
      if(!res.ok) throw new Error('Geocoding ' + res.status);
      const j = await res.json();
      box.innerHTML = '';
      const results = j.results || [];
      if(!results.length){ box.innerHTML = '<div class="empty-note">No places found — try a nearby town.</div>'; return; }
      results.forEach(r=>{
        const place = [r.admin1, r.country].filter(Boolean).join(', ');
        const name = r.name + (r.admin1 ? ', ' + r.admin1 : '');
        box.appendChild(buildSearchResult('📍', r.name, `${place} · ${(+r.latitude).toFixed(2)}, ${(+r.longitude).toFixed(2)}`, '', ()=>{
          setWeatherLocation({ name, lat: +r.latitude, lon: +r.longitude });
        }));
      });
    }catch(e){
      box.innerHTML = '<div class="empty-note">Could not search right now — check your connection.</div>';
    }
  }
  $('#weatherSearchBtn').addEventListener('click', searchWeatherLocation);
  $('#closeWxModal').addEventListener('click', closeOverlays);
  $('#weatherRefreshBtn').addEventListener('click', ()=>{ weatherLastError = null; refreshWeather(true); });
  $('#appVersion').textContent = 'Cluckwise · version ' + APP_VERSION;
  $('#weatherSearchInput').addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); searchWeatherLocation(); } });
  $('#weatherUseMyLocationBtn').addEventListener('click', ()=>{
    if(!navigator.geolocation){ showToast('This device cannot share its location.', true); return; }
    navigator.geolocation.getCurrentPosition(
      pos=>{
        const lat = +pos.coords.latitude.toFixed(4), lon = +pos.coords.longitude.toFixed(4);
        setWeatherLocation({ name: `Device location (${lat.toFixed(2)}, ${lon.toFixed(2)})`, lat, lon });
      },
      ()=> showToast('Location permission was denied — search for the town instead.', true),
      { enableHighAccuracy:false, timeout:10000, maximumAge:600000 }
    );
  });
  setInterval(()=> refreshWeather(false), 10 * 60 * 1000);
  window.addEventListener('online', ()=> refreshWeather(false));
  // Reset puts back only the display settings: the manager's name, problem types, weather place and the rest are kept
  $('#resetSettingsBtn').addEventListener('click', ()=>{ ['theme','fontSize','showIcons','batchBadgeStyle'].forEach(k=> settings[k] = DEFAULT_SETTINGS[k]); applySettings(); persist(); renderAll(); showToast('Display settings reset.'); });

  // ---------- Bulk delete modal (mode tabs: range / name) ----------
  let bulkDeleteMode = 'range';
  function populateBulkDeleteNameList(){
    const dl = $('#bulkDeleteNameList');
    if(!dl) return;
    const names = Array.from(new Set(tasks.map(t=> t.name).filter(Boolean)))
      .sort((a,b)=> a.localeCompare(b));
    dl.innerHTML = names.map(n=> `<option value="${escapeHtmlAttr(n)}"></option>`).join('');
  }
  function getBulkDeleteMatches(){
    if(bulkDeleteMode === 'range'){
      const start = $('#bulkDeleteStart').value;
      const end = $('#bulkDeleteEnd').value;
      if(!start || !end || end < start) return null;
      return tasks.filter(t=> t.date && t.date>=start && t.date<=end);
    }
    const q = ($('#bulkDeleteName').value || '').trim().toLowerCase();
    if(!q) return null;
    const exact = $('#bulkDeleteNameExact').checked;
    const includeBacklog = $('#bulkDeleteNameIncludeBacklog').checked;
    return tasks.filter(t=>{
      if(!includeBacklog && !t.date) return false;
      const n = (t.name || '').toLowerCase();
      return exact ? n === q : n.includes(q);
    });
  }
  function updateBulkDeletePreview(){
    const box = $('#bulkDeleteNamePreview');
    if(!box || bulkDeleteMode !== 'name') return;
    const matches = getBulkDeleteMatches();
    if(matches === null){
      box.textContent = 'Type a name to see how many tasks match.';
      box.classList.remove('has-matches');
      return;
    }
    if(matches.length === 0){
      box.textContent = 'No tasks match that name.';
      box.classList.remove('has-matches');
      return;
    }
    const dated = matches.filter(t=> t.date).length;
    const backlog = matches.length - dated;
    const done = matches.filter(t=> t.status==='done').length;
    box.textContent = `${matches.length} task(s) match — ${dated} scheduled, ${backlog} in Backlog, ${done} already done.`;
    box.classList.add('has-matches');
  }
  function setBulkDeleteMode(mode){
    bulkDeleteMode = mode;
    BODY.querySelectorAll('#bulkModeTabs button').forEach(b=> b.classList.toggle('active', b.dataset.mode===mode));
    $('#bulkRangeFields').style.display = mode==='range' ? 'block' : 'none';
    $('#bulkNameFields').style.display = mode==='name' ? 'block' : 'none';
    const btn = $('#confirmBulkDeleteBtn');
    btn.dataset.pending = '';
    btn.classList.remove('confirm');
    btn.textContent = mode==='range' ? 'Delete tasks in range' : 'Delete matching tasks';
    updateBulkDeletePreview();
  }
  $('#bulkModeTabs').addEventListener('click', (e)=>{
    const b = e.target.closest('button');
    if(b) setBulkDeleteMode(b.dataset.mode);
  });
  $('#bulkDeleteName').addEventListener('input', updateBulkDeletePreview);
  $('#bulkDeleteNameExact').addEventListener('change', updateBulkDeletePreview);
  $('#bulkDeleteNameIncludeBacklog').addEventListener('change', updateBulkDeletePreview);

  $('#bulkDeleteModalBtn').addEventListener('click', ()=>{
    $('#bulkDeleteStart').value = '';
    $('#bulkDeleteEnd').value = '';
    $('#bulkDeleteName').value = '';
    $('#bulkDeleteNameExact').checked = false;
    $('#bulkDeleteNameIncludeBacklog').checked = true;
    populateBulkDeleteNameList();
    setBulkDeleteMode('range');
    openDrawer('#bulkDeleteModal');
  });
  $('#confirmBulkDeleteBtn').addEventListener('click', function(){
    const matches = getBulkDeleteMatches();
    if(matches === null){
      showToast(bulkDeleteMode==='range' ? 'Choose both a start and end date.' : 'Type a task name to match.', true);
      return;
    }
    if(matches.length === 0){ showToast('No tasks matched.', true); return; }
    const count = matches.length;
    const resetLabel = bulkDeleteMode==='range' ? 'Delete tasks in range' : 'Delete matching tasks';
    if(!this.dataset.pending){
      this.dataset.pending = 'true';
      this.classList.add('confirm');
      this.textContent = `Click again to delete ${count} task(s)`;
      clearTimeout(this._t);
      this._t = setTimeout(()=>{
        this.dataset.pending = '';
        this.classList.remove('confirm');
        this.textContent = resetLabel;
      }, 3000);
      return;
    }
    clearTimeout(this._t);
    const undoSnap = captureUndo();
    const toDelete = new Set(matches.map(t=> t.id));
    tasks = tasks.filter(t=> !toDelete.has(t.id));
    reopenReportsWithoutTask();
    const desc = bulkDeleteMode==='range'
      ? `from ${formatFull($('#bulkDeleteStart').value)} to ${formatFull($('#bulkDeleteEnd').value)}`
      : `matching name "${$('#bulkDeleteName').value.trim()}"`;
    addHistory('Bulk delete', `${count} task(s) deleted ${desc}`);
    persist(); renderAll();
    this.dataset.pending = '';
    this.classList.remove('confirm');
    this.textContent = resetLabel;
    closeOverlays();
    offerUndo(`${count} task(s) deleted`, undoSnap);
  });

  $('#retryLoadBtn').addEventListener('click', ()=>{ hideLoadErrorOverlay(); load(); });
  $('#openSettingsFromErrorBtn').addEventListener('click', ()=>{
    hideLoadErrorOverlay();
    openDrawer('#cwSettingsDrawer');
    if(window.__csOnOpen){ window.__csOnOpen(); window.__csShow('share', true); }
  });

  // The Crew app, in a new tab
  function openViewerMode(){ window.open(new URL('crew.html', CW_BASE).href, '_blank'); }
  $('#fabViewerBtn').addEventListener('click', openViewerMode);
  $('#moreViewerBtn').addEventListener('click', ()=>{ closeOverlays(); openViewerMode(); });

  $('#exportDataBtn').addEventListener('click', ()=>{
    const payload = JSON.stringify({tasks, history, batches, events, settings, frequentTemplates, maintenance, shedPrep, reports}, null, 2);
    const blob = new Blob([payload], {type:'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Cluckwise-backup-${dateKey(new Date())}.json`;
    BODY.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Data exported — save this file to move it to another device.');
  });

  $('#importDataInput').addEventListener('change', (e)=>{
    const file = e.target.files[0];
    if(!file) return;
    const reader = new FileReader();
    reader.onload = (ev)=>{
      try{
        const parsed = JSON.parse(ev.target.result);
        tasks = parsed.tasks || [];
        history = parsed.history || [];
        batches = parsed.batches || [];
        events = parsed.events || [];
        reports = parsed.reports || [];
        settings = Object.assign({}, DEFAULT_SETTINGS, parsed.settings || {}); adoptPwTheme();
        frequentTemplates = parsed.frequentTemplates || [];
        maintenance = parsed.maintenance || [];
        shedPrep = parsed.shedPrep || [];
        applySettings();
        updateBatchColorDefault();
        updateEventColorDefault();
        persist();
        scheduleReportsPush();
        renderAll();
        showToast('Data imported successfully.');
      }catch(err){
        showToast('Could not read that file — make sure it is a Cluckwise backup.', true);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  document.addEventListener('keydown', (e)=>{
    if(cwAway()) return;
    if(e.key==='Escape'){
      // In the Reports window on a phone, Esc goes back from a report to the list
      if($('#reportsDrawer').classList.contains('open') && currentReportId && (cwVW() <= 760 || rpView === 'board')){
        closeReportDetailOnly();
        return;
      }
      // Esc steps back out of the Routine Tracker one layer at a time.
      if(mlogIsOpen() && !BODY.querySelector('.form-modal.open, .history-drawer.open')){ closeMlog(); return; }
      closeAllTaskMenus();
      $('#calendarDensityWrap').classList.remove('open');
      closeOverlays();
    }
  });
  let cwLastW = cwVW();
  window.addEventListener('resize', ()=>{
    // first real size after loading hidden: draw everything again at the right size
    const was = cwLastW; cwLastW = cwVW();
    if(was < 50 && cwLastW >= 50 && !BODY.classList.contains('is-dragging')){ renderAll(); return; }
    closeAllTaskMenus();
    if(viewMode==='kanban' && kanbanEdgeFadeUpdater) kanbanEdgeFadeUpdater();
    updatePeriodLabel();
    if(BODY.classList.contains('is-dragging')) return;   // don't redraw under a task being dragged
    if(viewMode==='month') renderMonth();
    else if(viewMode==='day') renderDay();
    if(viewMode==='month' || viewMode==='day') initSortables();
  });
  document.addEventListener('visibilitychange', async ()=>{
    if(document.visibilityState === 'hidden'){ hiddenAt = Date.now(); flushPendingPush(); flushPendingReportsPush(); }
    else if(document.visibilityState === 'visible'){
      if(hiddenAt && Date.now() - hiddenAt >= RESUME_RESET_MS && openingViewApplied){
        const v = openingViewMode();
        if(v !== viewMode){ viewMode = v; syncViewButtons(); renderAll(); }
      }
      hiddenAt = 0;
      refreshWeather(false);
      if(ghPath){
        if(pushPending){ await runScheduledPush(); }
        if(reportsPushPending){ await runScheduledReportsPush(); }
        pullFromGithub(true);
      }
    }
  });
  window.addEventListener('pagehide', ()=>{ flushPendingPush(); flushPendingReportsPush(); });

  function initPullToRefresh(containerEl, indicatorEl, onRefresh){
    if(!containerEl || !indicatorEl) return;
    const spinnerEl = indicatorEl.querySelector('.pr-spinner');
    let startY = 0, currentDist = 0, pulling = false, refreshing = false;
    const THRESHOLD = 64, MAX_PULL = 100;
    containerEl.addEventListener('touchstart', (e)=>{
      if(refreshing) return;
      // A touch on a task is a drag, not a pull-to-refresh (at the top of the list they used to clash)
      const onTask = e.target.closest && e.target.closest('.task-card, .kcard, .frequent-chip, .sortable-chosen');
      pulling = !onTask && containerEl.scrollTop <= 0;
      startY = e.touches[0].clientY;
    }, {passive:true});
    containerEl.addEventListener('touchmove', (e)=>{
      if(!pulling || refreshing) return;
      if(BODY.classList.contains('is-dragging')){ pulling = false; currentDist = 0; indicatorEl.style.transform = 'translateY(-60px)'; return; }
      const dy = e.touches[0].clientY - startY;
      if(dy <= 0){ currentDist = 0; indicatorEl.style.transform = 'translateY(-60px)'; return; }
      e.preventDefault();
      currentDist = Math.min(dy * 0.5, MAX_PULL);
      indicatorEl.style.transform = `translateY(${currentDist - 60}px)`;
      spinnerEl.style.transform = `rotate(${currentDist * 4}deg)`;
      indicatorEl.classList.toggle('ready', currentDist >= THRESHOLD);
    }, {passive:false});
    containerEl.addEventListener('touchend', ()=>{
      if(!pulling || refreshing){ pulling = false; return; }
      pulling = false;
      if(currentDist >= THRESHOLD){
        refreshing = true;
        indicatorEl.classList.add('loading');
        indicatorEl.style.transform = 'translateY(0px)';
        Promise.resolve(onRefresh()).finally(()=>{
          setTimeout(()=>{ refreshing = false; indicatorEl.classList.remove('loading','ready'); indicatorEl.style.transform = 'translateY(-60px)'; }, 400);
        });
      } else { indicatorEl.style.transform = 'translateY(-60px)'; }
      currentDist = 0;
    });
  }
  async function performManualRefresh(){
    if(ghPath){
      if(pushPending){ await runScheduledPush(); }
      if(reportsPushPending){ await runScheduledReportsPush(); }
      await pullFromGithub();
    } else { showToast('Connect to GitHub in Settings to enable syncing.', true); }
  }
  initPullToRefresh($('#calendarWrap'), $('#pullRefreshIndicator'), performManualRefresh);
  // Swipe left/right in List "Today/Day" to change day (phones/tablets).
  (function(){
    const el = $('#calendarWrap');
    let sx = 0, sy = 0, st = 0, tracking = false;
    el.addEventListener('touchstart', (e)=>{
      if(viewMode !== 'list' || agendaFilter !== 'today' || e.touches.length !== 1) { tracking = false; return; }
      if(e.target.closest('input, textarea, .task-menu-popup, .agenda-filter')){ tracking = false; return; }
      tracking = true; sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now();
    }, { passive:true });
    el.addEventListener('touchend', (e)=>{
      if(!tracking) return;
      tracking = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - sx, dy = t.clientY - sy;
      if(Math.abs(dx) > 70 && Math.abs(dy) < 45 && Date.now() - st < 600) shiftAgendaDay(dx < 0 ? 1 : -1);
    }, { passive:true });
  })();

  // (Refresh removed from the quick-actions menu: syncing runs by itself)
  if($('#fabRefreshBtn')) $('#fabRefreshBtn').addEventListener('click', async ()=>{
    const btn = $('#fabRefreshBtn');
    if(btn.classList.contains('spinning')) return;
    btn.classList.add('spinning');
    try{ await performManualRefresh(); }
    finally{ btn.classList.remove('spinning'); }
  });

  // ---------- New feature listeners ----------
  $('#searchBtn').addEventListener('click', openSearch);
  $('#moreSearchBtn').addEventListener('click', openSearch);
  $('#closeSearchModal').addEventListener('click', closeOverlays);
  $('#searchInput').addEventListener('input', renderSearchResults);
  $('#openRestoreBtn').addEventListener('click', openRestoreModal);
  $('#closeRestoreModal').addEventListener('click', closeOverlays);
  $('#restoreDateInput').addEventListener('change', renderRestoreList);
  $('#confirmRestoreBtn').addEventListener('click', function(){
    const entry = restoreSnapshots.find(s=> s.id === restoreSelectedId);
    if(!entry) return;
    if(!this.dataset.pending){
      this.dataset.pending = 'true';
      this.classList.add('confirm');
      this.textContent = 'Tap again to restore — this replaces current data';
      clearTimeout(this._t);
      this._t = setTimeout(resetRestoreBtn, 4000);
      return;
    }
    clearTimeout(this._t);
    performRestore(entry);
  });
  $('#saveIndicator').addEventListener('click', ()=>{
    const label = $('#saveIndicator .sync-label');
    if(cwVW() <= 760 && label) showToast(label.textContent);
  });
  window.addEventListener('online', ()=>{
    renderSyncStatus();
    if(ghPath){
      if(pushPending) runScheduledPush();
      if(reportsPushPending) runScheduledReportsPush();
    }
  });
  window.addEventListener('offline', renderSyncStatus);
  setInterval(renderSyncStatus, 30000);
  // Check for new problem reports every minute (every 3 minutes in the background,
  // only when device alerts are on).
  let reportsPollTick = 0;
  setInterval(()=>{
    if(!ghPath) return;
    reportsPollTick++;
    const alertsOn = 'Notification' in window && Notification.permission === 'granted';
    if(document.hidden && !(alertsOn && reportsPollTick % 3 === 0)) return;
    // Visible and idle: full sync, so a task a worker ticked shows here and its
    // linked report turns Resolved without leaving and coming back to the app.
    const ae = document.activeElement, typing = ae && (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) || ae.isContentEditable);
    const busy = typing || pushPending || pushInFlight || BODY.querySelector('.form-modal.open, .sheet-overlay:not(.hidden), .history-drawer.open');
    if(!document.hidden && !busy){ pullFromGithub(true); return; }
    pullReportsFromGithub(true);
  }, 60000);
  document.addEventListener('keydown', (e)=>{
    if(cwAway()) return;
    const tag = (e.target && e.target.tagName) || '';
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (e.target && e.target.isContentEditable);
    if((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'){ e.preventDefault(); openSearch(); return; }
    if(typing) return;
    if((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && undoFresh()){ e.preventDefault(); performUndo(); return; }
    if(e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey){ e.preventDefault(); openSearch(); }
    if((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && viewMode === 'list' && agendaFilter === 'today'
       && !e.metaKey && !e.ctrlKey && !e.altKey && !BODY.querySelector('.form-modal.open, .history-drawer.open')){
      e.preventDefault(); shiftAgendaDay(e.key === 'ArrowRight' ? 1 : -1);
    }
  });

  // ── Welcome (first time on a device, or Settings › Add a farm): set up a farm, or join a shared one ──
  function openWelcome(canCancel){
    const w = $('#cwWelcome'); w.hidden = false; w.classList.toggle('can-cancel', !!canCancel);
    BODY.classList.add('welcome-open'); welcomeStep('start');
  }
  function welcomeStep(k){
    BODY.querySelectorAll('#cwWelcome [data-wstep]').forEach(x=> x.hidden = x.dataset.wstep !== k);
    BODY.querySelectorAll('#cwWelcome .cw-welcome-err').forEach(x=> x.textContent = '');
    const f = BODY.querySelector(`#cwWelcome [data-wstep="${k}"] input`); if(f) setTimeout(()=> f.focus(), 60);
  }
  $('#cwWelcome').addEventListener('click', e=>{
    const g = e.target.closest('[data-wgo]'); if(g){ e.preventDefault(); welcomeStep(g.dataset.wgo); return; }
    if(e.target.closest('[data-wclose]')){ $('#cwWelcome').hidden = true; BODY.classList.remove('welcome-open'); }
  });
  $('#wNewForm').addEventListener('submit', async e=>{
    e.preventDefault();
    const name = $('#wFarmName').value.trim().replace(/\s+/g, ' '), me = $('#wMgrName').value.trim().replace(/\s+/g, ' ');
    const err = $('#wNewErr');
    // 2026-12-03: a new farm gets its manager password straight away and lives on the sync server; the crew
    // password is optional (a bell reminder stays until it's set in Settings › Sharing & passwords)
    const mp = $('#wMgrPw').value, cp = $('#wCrewPw').value.trim(), slug = CWFarms.slugify(name), btn = e.target.querySelector('[type=submit]');
    if(!slug){ err.textContent = 'Type a farm name (letters or numbers).'; return; }
    if(CWFarms.list().some(f=> f.slug === slug)){ err.textContent = 'This device already has a farm called that.'; return; }
    if(mp.length < 6){ err.textContent = 'Manager password: at least 6 characters.'; $('#wMgrPw').focus(); return; }
    if(cp && cp.length < 4){ err.textContent = 'Crew password: at least 4 characters, or leave it empty for now.'; $('#wCrewPw').focus(); return; }
    if(cp && cp === mp){ err.textContent = 'Use a different crew password from the manager password.'; return; }
    if(!FarmSync.SERVER){ err.textContent = 'This copy of Cluckwise has no sync server set (js/config.js).'; return; }
    if(!navigator.onLine){ err.textContent = 'You need internet to create the farm.'; return; }
    btn.disabled = true; err.textContent = ''; const label = btn.textContent; btn.textContent = 'Creating…';
    try{
      const deviceId = FarmKey.newDeviceId('manager');
      const res = await fetch(`${FarmSync.SERVER}/?action=setup`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify({ farm: slug, farmName: name, managerPassword: mp, farmPassword: cp || '', deviceId, name: me || 'Manager', device: FarmKey.deviceLabel() }) }).catch(()=> null);
      let j = null; try{ j = res ? await res.json() : null; }catch(x){}
      if(!res || !j){ err.textContent = 'Could not reach the Cluckwise server. Check your internet and try again.'; return; }
      if(j.exists){ err.textContent = `Another farm already uses the name "${name}". Try a different name, e.g. add your town.`; return; }
      if(!j.key){ err.textContent = j.error || 'Could not create the farm.'; return; }
      FarmKey.set(slug, 'manager', { key: j.key, deviceId: j.deviceId, role:'manager', at: Date.now() });
      CWFarms.add(name, true);
      CWStore.setItem('crewpw-' + slug, cp ? '1' : '0');
      ghFarmName = slug;   // so the first save carries this device's new key
      // the farm's first file: an empty planner with the manager's name
      const data = TaskStore.normalize(null); data.settings = Object.assign({}, DEFAULT_SETTINGS, { manager: me, staff: [], sheds: [] });
      const put = await FarmSync.put(slug, null, data);
      if(!put.ok){ err.textContent = 'The farm was created, but its first save didn\'t go through. Tap Create farm again in a moment, or open it from another device.'; console.warn('First save failed', put); return; }
      location.reload();
    } finally { btn.disabled = false; btn.textContent = label; }
  });
  $('#wJoinForm').addEventListener('submit', async e=>{
    e.preventDefault();
    const name = $('#wJoinName').value.trim().replace(/\s+/g, ' '), pw = $('#wJoinPw').value, me = $('#wJoinMe').value.trim();
    const err = $('#wJoinErr'), btn = e.target.querySelector('[type=submit]');
    if(!CWFarms.slugify(name)){ err.textContent = 'Type the farm name.'; return; }
    if(CWFarms.list().some(f=> f.slug === CWFarms.slugify(name))){ err.textContent = 'This device already has that farm. Open it from Settings › Farm & staff.'; return; }
    btn.disabled = true; err.textContent = '';
    try{
      const msg = await FarmKey.signIn(name, pw, me || 'Manager');
      if(msg){ err.textContent = msg; return; }
      CWFarms.add(name, true);
      location.reload();
    } finally { btn.disabled = false; }
  });
  if(window.FarmKey) FarmKey.install({ server: WORKER_URL, urls: ()=> [WORKER_URL], farm: ()=> ghFarmName, role:'manager', text: k=> FK_TEXT[k], onRefused: j=> fkPromptSignIn(j) });
  // First time on this device: no farm yet, so Cluckwise asks to set one up (or join a shared one)
  if(!CWFarms.current()){ CWStore.removeItem('farm'); openWelcome(false); }
  else { load(); setTimeout(crewPwRefresh, 2500); }
  try{ const fl = CWStore.getItem('flash'); if(fl){ CWStore.removeItem('flash'); setTimeout(()=> showToast(fl), 600); } }catch(e){}
})();
