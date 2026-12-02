// iPhone home-screen app with a home bar: leave the standard space under the tab bar
(function(){
  try{
    var ios = /iPhone|iPod/.test(navigator.userAgent);
    var standalone = window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    var tall = Math.max(screen.width, screen.height) >= 812;
    if(ios && standalone && tall) document.documentElement.classList.add('has-home-bar');
  }catch(e){}
})();
