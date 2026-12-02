/* Farms on this device, and "this device only" farms.

   CWFarms — the farms set up on this device (Settings › Farm › Switch farm):
     CWFarms.list()                 [{ slug, name, shared, at }]
     CWFarms.current() / currentName()   the farm open now (null = none yet: the app shows Set up your farm)
     CWFarms.add(name, shared)      → the new farm (also opens it)
     CWFarms.open(slug)             switch to another farm (the page reloads)
     CWFarms.setShared(slug, on)    the farm now syncs through the Cluckwise server (or stops)
     CWFarms.remove(slug)           forget a farm on this device (its device-only data is deleted)
     CWFarms.isShared(fileName)     does this farm file go to the server?

   A farm that isn't shared keeps every file on this device. The apps talk to the sync server the same way
   for both kinds: requests for a device-only farm never leave the device — they're answered here, from
   Cluckwise's own storage (js/store.js), with the server's replies (versions, "someone saved first", lists).
   So every feature (tasks, reports, restore points, the batch archive) works the same with or without the server. */
(function(){
  const slugify = s=> String(s || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const LIST = 'farms', CUR = 'farm';
  const read = ()=>{ try{ const a = JSON.parse(CWStore.getItem(LIST) || '[]'); return Array.isArray(a) ? a : []; }catch(e){ return []; } };
  const write = a=> CWStore.setItem(LIST, JSON.stringify(a));
  // the farm a file belongs to: the longest farm name that is the file name or starts it ("riverside" ← "riverside-reports")
  function farmOfFile(file){
    const f = slugify(file); let best = null;
    read().forEach(x=>{ if((f === x.slug || f.startsWith(x.slug + '-')) && (!best || x.slug.length > best.slug.length)) best = x; });
    return best;
  }
  const CWFarms = {
    slugify,
    list: read,
    current(){ const n = CWStore.getItem(CUR); if(!n) return null; return read().find(x=> x.slug === slugify(n)) || null; },
    currentName(){ const f = CWFarms.current(); return f ? f.name : null; },
    add(name, shared){
      name = String(name || '').trim().replace(/\s+/g, ' '); const slug = slugify(name);
      if(!slug) throw new Error('Type a farm name.');
      const a = read(); if(a.some(x=> x.slug === slug)) throw new Error('This device already has a farm called that.');
      const farm = { slug, name, shared: !!shared, at: Date.now() };
      a.push(farm); write(a); CWStore.setItem(CUR, name);
      return farm;
    },
    rename(slug, name){ const a = read(), f = a.find(x=> x.slug === slug); if(f){ f.name = String(name || '').trim() || f.name; write(a); } },
    open(slug){ const f = read().find(x=> x.slug === slug); if(!f) return; CWStore.setItem(CUR, f.name); location.reload(); },
    setShared(slug, on){ const a = read(), f = a.find(x=> x.slug === slug); if(f){ f.shared = !!on; write(a); } },
    // Forget a farm on this device. Its device-only files go too; a shared farm stays on the server.
    remove(slug){
      write(read().filter(x=> x.slug !== slug));
      CWStore.keys().forEach(k=>{ if(k.startsWith('files/') && (k.slice(6) === slug || k.slice(6).startsWith(slug + '-'))) CWStore.removeItem(k); });
      CWStore.keys().forEach(k=>{ if(k === 'farmdata-' + slug + '.json') CWStore.removeItem(k); });
      const cur = CWFarms.current(); if(!cur){ const rest = read(); if(rest.length) CWStore.setItem(CUR, rest[0].name); else CWStore.removeItem(CUR); }
    },
    isShared(file){ const f = farmOfFile(file); return !f || !!f.shared; },
    farmOfFile,
    // Device-only files of a farm (moving a farm onto the server sends them up)
    localFiles(slug){ return CWStore.keys().filter(k=> k.startsWith('files/') && (k.slice(6) === slug || k.slice(6).startsWith(slug + '-'))).map(k=> k.slice(6)); },
    readLocal(file){ try{ return JSON.parse(CWStore.getItem('files/' + file) || 'null'); }catch(e){ return null; } },
    dropLocal(file){ CWStore.removeItem('files/' + file); }
  };
  window.CWFarms = CWFarms;

  // ── Device-only farms: answer the sync server's requests here ──
  const SERVER = (window.CW_CONFIG && CW_CONFIG.SYNC_URL) || '';
  if(!SERVER) return;
  const realFetch = window.fetch.bind(window);
  const reply = (obj, status)=> new Response(JSON.stringify(obj), { status: status || 200, headers: { 'Content-Type':'application/json' } });
  const newSha = ()=> Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const PHOTO = /\/photo\/([a-z0-9-]+)\/(rpt-[A-Za-z0-9-]+)\.jpg$/;
  window.fetch = async function(input, init){
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if(!url.startsWith(SERVER)) return realFetch(input, init);
    const u = new URL(url), method = String((init && init.method) || (typeof input !== 'string' && input.method) || 'GET').toUpperCase();
    const pm = PHOTO.exec(u.pathname);
    // photos of a device-only farm are kept inside the report itself (see the report form), never here
    if(pm){ if(CWFarms.isShared(pm[1])) return realFetch(input, init); return reply({ error:'This farm is on this device only' }, 404); }
    const file = u.searchParams.get('farm'), prefix = u.searchParams.get('prefix'), action = u.searchParams.get('action');
    if(action){
      let body = {}; try{ body = JSON.parse((init && init.body) || '{}'); }catch(e){}
      // "setup" makes a device-only farm into a shared one, so it always goes to the server
      if(action === 'setup' || CWFarms.isShared(body.farm)) return realFetch(input, init);
      return reply({ ok:false, local:true, error:'This farm is on this device only' }, 409);
    }
    if(prefix != null){
      if(CWFarms.isShared(prefix)) return realFetch(input, init);
      const p = slugify(prefix);
      const files = CWStore.keys().filter(k=> k.startsWith('files/' + p)).map(k=>{ const v = CWFarms.readLocal(k.slice(6)) || {}; return { name: k.slice(6) + '.json', sha: v.sha || '', size: (CWStore.getItem(k) || '').length }; });
      return reply({ files });
    }
    if(!file || CWFarms.isShared(file)) return realFetch(input, init);
    const name = slugify(file), key = 'files/' + name, cur = CWFarms.readLocal(name);
    if(method === 'GET'){ if(!cur) return reply({ notFound:true }, 404); return reply({ sha: cur.sha, data: cur.data }); }
    if(method === 'PUT'){
      let body = {}; try{ body = JSON.parse((init && init.body) || '{}'); }catch(e){ return reply({ error:'Invalid JSON body' }, 400); }
      if(cur && body.sha !== cur.sha) return reply({ conflict:true }, 409);
      if(!cur && body.sha) return reply({ conflict:true }, 409);
      const sha = newSha();
      try{ CWStore.setItem(key, JSON.stringify({ sha, data: body.data, at: Date.now() })); }
      catch(e){ return reply({ error:'This device is out of storage space', full:true }, 507); }
      return reply({ ok:true, sha });
    }
    return reply({ error:'Method not allowed' }, 405);
  };
})();
