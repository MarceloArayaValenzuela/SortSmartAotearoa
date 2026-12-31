/*
  Sort Smart Aotearoa: tap to speed up the messages (version 1)

  A tap (or the right arrow key) hurries the game to its next message.
  It does this by running the game's clock faster for a moment, so nothing is skipped or scored differently.
  It stays out of the way while an item is waiting, and on the badges, certificate, Try Again and last pages.

  This file must load before the game's own scripts, because it wraps the clock they read.
*/
(function () {
  'use strict';
  var FASTER = 8;          // how many times faster
  var LIMIT = 15000;       // never hurry past more than this much game time (ms)
  var SHORTEST = 12;       // letters: shorter text is a label or heading, not a message
  var HINTS = 4;           // stop showing the hint after this many uses
  var RULES = '64yb93Uv2i6';    // the first fact on the opening screen
  var GAME = '6mecGB7MsNs';     // the city skyline, on every game screen
  // One picture or text from each screen that must keep its own pace: badges, Try Again, certificate.
  var CALM = ['6hD1Jg1tJ9p', '6HM6U8o5vMD', '6aTxMaiuql8', '5bFJrx9Azr3', '6Mj0iTMknb5', '6Jcv93uQuwx', '5aKQYatNNv3', '6hQVy1Ua52i', '6NzVcA4nNGB'];

  // ---------- The clock ----------
  var clock = window.performance, realNow = clock.now.bind(clock), realFrame = window.requestAnimationFrame.bind(window), realDate = Date.now;
  window.sortSmartClock = realDate;   // real time, for the results tracker
  var gained = 0, since = null;
  function extra(t) { return gained + (since === null ? 0 : Math.max(0, t - since) * (FASTER - 1)); }
  clock.now = function () { var t = realNow(); return t + extra(t); };
  Date.now = function () { return Math.round(realDate() + extra(realNow())); };
  window.requestAnimationFrame = function (fn) { return realFrame(function (t) { fn(t + extra(t)); }); };

  // ---------- What is on the screen ----------
  function visible(node) { return node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden'; }
  function find(id) {
    var node = document.querySelector('.slide-layer.shown [data-model-id="' + id + '"]');
    return node && visible(node) ? node : null;
  }
  function messages() {
    var out = [];
    document.querySelectorAll('.slide-layer.shown [data-model-id]').forEach(function (n) {
      if (!n.querySelector('[data-model-id]') && n.textContent.trim().length >= SHORTEST && visible(n)) out.push(n.dataset.modelId);
    });
    return out;
  }
  function messageText() { return messages().map(function (id) { return find(id).textContent; }).join(' '); }
  function waiting() { return !!(window.sortSmartWaiting && window.sortSmartWaiting()); }
  function busy() { return waiting() || CALM.some(find) || !!document.querySelector('.ssa-back,.ssn-back,.sst-bin'); }
  function allowed() { return !busy() && !!(find(RULES) || find(GAME)); }

  // ---------- Hurry to the next message ----------
  var hint = null, used = 0, down = null, oops = false;
  function stop() { gained = extra(realNow()); since = null; }
  function hurry() {
    if (since !== null || !allowed()) return;
    var before = messages(), began = realNow();
    since = began;
    used += 1;
    (function watch() {
      var done = true;
      try {
        done = busy() || (realNow() - began) * FASTER > LIMIT || messages().some(function (id) { return before.indexOf(id) < 0; });
      } catch (e) { /* go back to normal speed */ }
      if (done) stop(); else realFrame(watch);
    })();
  }

  function start() {
    hint = document.createElement('div');
    hint.setAttribute('aria-hidden', 'true');
    hint.textContent = 'Tap to speed up';
    hint.style.cssText = 'position:fixed;z-index:2147482000;pointer-events:none;text-align:center;color:#275114;font:600 14px/1 "Sort Smart Montserrat",Montserrat,Arial,sans-serif;opacity:0;transition:opacity .25s';
    document.body.appendChild(hint);

    // A tap is a short press that doesn't move and isn't on a button.
    window.addEventListener('pointerdown', function (e) {
      down = e.isPrimary && !e.target.closest('button,a,input') ? { x: e.clientX, y: e.clientY, ok: allowed() } : null;
    }, true);
    window.addEventListener('pointerup', function (e) {
      var d = down;
      down = null;
      if (d && d.ok && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 10) hurry();
    }, true);
    window.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' && !e.repeat && !e.defaultPrevented) hurry();
    });

    window.setInterval(function () {
      try {
        // After a wrong answer an arrow points at the right bin, where the hint would sit.
        if (waiting()) oops = false;
        else if (/Oops!/.test(messageText())) oops = true;
        var on = !oops && used < HINTS && allowed(), page = on && document.querySelector('.slide').getBoundingClientRect();
        if (on) {
          hint.style.left = page.left + 'px'; hint.style.width = page.width + 'px';
          hint.style.fontSize = Math.max(14, page.width * .034) + 'px';
          hint.style.top = page.bottom - page.width * .06 + 'px';
        }
        hint.style.opacity = on ? 1 : 0;
      } catch (e) { hint.style.opacity = 0; }
    }, 200);
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start);
})();
