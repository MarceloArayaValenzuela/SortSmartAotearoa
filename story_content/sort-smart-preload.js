/*
  Sort Smart Aotearoa: loads the pictures early (version 1)

  The game screen shows all 12 items, so it needs many pictures at once.
  This fetches them quietly while people read the opening screens, a few at a time,
  so the first item is ready sooner. If anything fails, the game still loads them itself.
*/
(function () {
  'use strict';
  var WAIT = 2500;      // ms after the page loads, so the opening screen comes first
  var AT_ONCE = 6;
  var kept = [];        // keeps the pictures in memory until the game uses them

  function start() {
    fetch('html5/data/js/data.js').then(function (r) { return r.ok ? r.text() : ''; }).then(function (text) {
      var found = text.match(/mobile\/[\w-]+\.(?:webp|png|jpg)/g) || [];
      var list = found.filter(function (url, i) { return found.indexOf(url) === i; });
      function next() {
        var url = list.shift();
        if (!url) return;
        var picture = new Image();
        picture.fetchPriority = 'low';
        picture.onload = picture.onerror = next;
        picture.src = url;
        kept.push(picture);
      }
      for (var i = 0; i < AT_ONCE; i++) next();
    }).catch(function () { /* the game loads them itself */ });
  }

  if (document.readyState === 'complete') window.setTimeout(start, WAIT);
  else window.addEventListener('load', function () { window.setTimeout(start, WAIT); });
})();
