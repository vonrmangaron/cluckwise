/* Cluckwise's own storage on this device.
   Every app on the same web address shares one localStorage. Cluckwise never touches it directly:
   all reads and writes go through CWStore, which puts "cluckwise_app_" in front of every name. So Cluckwise
   can't read, change or delete anything another app saved, and no other app's names can clash with it.
   CWStore works like localStorage: getItem, setItem, removeItem, key(i), length, plus keys() (Cluckwise's names only). */
(function(){
  const P = (window.CW_CONFIG && CW_CONFIG.STORAGE_PREFIX) || 'cluckwise_app_';
  const ls = (()=>{ try{ return window.localStorage; }catch(e){ return null; } })();
  const mem = new Map();   // if the browser blocks storage (private mode), keep things for this visit only
  function own(){ const out = []; if(!ls) return [...mem.keys()]; for(let i = 0; i < ls.length; i++){ const k = ls.key(i); if(k && k.startsWith(P)) out.push(k.slice(P.length)); } return out; }
  window.CWStore = {
    PREFIX: P,
    getItem(k){ k = P + k; if(!ls) return mem.has(k) ? mem.get(k) : null; return ls.getItem(k); },
    setItem(k, v){ k = P + k; v = String(v); if(!ls){ mem.set(k, v); return; } ls.setItem(k, v); },
    removeItem(k){ k = P + k; if(!ls){ mem.delete(k); return; } ls.removeItem(k); },
    keys: own,
    key(i){ return own()[i] ?? null; },
    get length(){ return own().length; },
    // Removes only Cluckwise's own names (never the whole device storage)
    clearAll(){ own().forEach(k=> this.removeItem(k)); }
  };
})();
