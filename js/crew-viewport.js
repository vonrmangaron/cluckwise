(function(){
    var DESIGN_WIDTH = 390;
    function lockViewport(){
      var meta = document.querySelector('meta[name="viewport"]');
      if(!meta) return;
      var w = Math.round(Math.min(window.screen.width, window.screen.height));
      var landscape = window.screen.width > window.screen.height;
      if(!landscape && w > 0 && w < DESIGN_WIDTH){
        var scale = (w / DESIGN_WIDTH).toFixed(4);
        meta.setAttribute('content', 'width=' + DESIGN_WIDTH + ', initial-scale=' + scale);
      } else {
        meta.setAttribute('content', 'width=device-width, initial-scale=1.0');
      }
    }
    lockViewport();
    window.addEventListener('orientationchange', function(){ setTimeout(lockViewport, 250); });
  })();
