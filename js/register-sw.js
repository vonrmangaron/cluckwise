// Offline copy: the service worker (sw.js) keeps Cluckwise's files so the app opens with no signal.
if('serviceWorker' in navigator){
  window.addEventListener('load', ()=>{
    navigator.serviceWorker.register('sw.js', { scope: './' }).then(reg=>{ try{ reg.update(); }catch(e){} }).catch(()=>{});
  });
}
