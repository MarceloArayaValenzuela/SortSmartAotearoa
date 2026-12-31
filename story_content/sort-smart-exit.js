/*
  Sort Smart Aotearoa: the Exit button (version 1)

  Exit asks the browser to close the tab, but browsers often refuse.
  When the tab is still here a moment later, this opens the Astrolabe Studio website instead.
*/
(function () {
  'use strict';
  var SITE = 'https://astrolabestudio.com/';
  var WAIT = 600;   // ms to give the browser to close the tab
  var open = window.open;
  window.open = function (url, target) {
    // The game closes itself with window.open('', '_self').close(). Nothing else uses that call.
    if (url === '' && target === '_self') window.setTimeout(function () { window.location.href = SITE; }, WAIT);
    return open.apply(window, arguments);
  };
})();
