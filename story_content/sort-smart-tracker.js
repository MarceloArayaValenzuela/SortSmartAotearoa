/*
  Sort Smart Aotearoa: anonymous results tracker (version 2)

  What it does
  - Asks the site whether results can be saved. If not, it does nothing and shows nothing.
  - Shows a short privacy notice and asks permission before anything is recorded.
  - Asks the four "before" questions (objectives O2 to O5).
  - Records the first try for each of the 12 items, the score, passing and completion.
  - Sends one row per play to the private database (api/results.js).

  What it never records: name, email, location, device details or a cookie.

  Testing: add ?test to the game's address. Those plays are marked as tests and left out of the results.
  Guide: project-docs/tracking/tracking-setup.md
*/
(function () {
  'use strict';

  var ENDPOINT = '/api/results';

  if (window.__sortSmartTracker) return;
  window.__sortSmartTracker = true;

  // Object IDs found on each item's "right" and "wrong" feedback layers.
  // If an item is ever rebuilt, its IDs change and need updating here.
  var ITEMS = {
    battery: { right: ['6mlbJoJ9KXu', '6r3EptLNxV2', '5YxeQQWteqi'], wrong: ['5V46P2VYZHR', '5yVeGKEbLYT', '6U2lDIB6ykl'] },
    lightbulb: { right: ['5sGB9ZCzrJR', '61yjuhJpM7g', '5dGpNhpAq4B'], wrong: ['6jznPn36CAe', '5ixDSVaAehZ', '5xpSltWVQgJ'] },
    tin_can: { right: ['65mFP57jOtu', '5gauHREAKTc', '62wvaZTqOWU'], wrong: ['5h7ITuGGB9x', '6HHOkUmopzs', '6IOsQP9Vn9m'] },
    glass_jar: { right: ['6IcF26fwheV', '6CsnZSYUg9d', '5m3UylAlxUR'], wrong: ['5cDjxzZEpKb', '6dRJ3LB7WbG', '5kRfNEMtVEu'] },
    drink_can: { right: ['5d1dUo30HTF', '5l9z8fetOds', '5zPU97ewpuf'], wrong: ['5z2z8c1y456', '6oYSvxCgtxX', '682RioybkYb'] },
    aluminium_tray: { right: ['6buZfoLoA8V', '61QzhO2uhlu', '6LL8DrVo1Ct'], wrong: ['5VifqsQapIj', '6buV9OEAkGF', '6YxFBLTM2lY'] },
    polystyrene_tray: { right: ['5lsUgjXOB9d', '6BbfnRnak09', '6mzeTDCf0jl'], wrong: ['5pdh7CMVjzH', '5jijuMnoHb3', '6KdTnRQJKDK'] },
    juice_carton: { right: ['6Jbr115LVfP', '5bVI7VaPyom', '5uVQHxLdoBT'], wrong: ['6bUnbe9sTtJ', '6DSdjd6CniQ', '6KBVbOCkOCc'] },
    pizza_box: { right: ['5zPzkCUOSp6', '6F6hKgdRxSh', '6OPU8oMTICv'], wrong: ['6oxmimhvGtQ', '6RfzCs0T6XX', '6aS8gOtNEIc'] },
    chip_bag: { right: ['5hrhYI0Gckz', '5Xe7JdAdAXA', '6XqOuKTw39C'], wrong: ['6bJntcAS0K7', '6bALwzt0pIe', '6ZWxrIgpWOt'] },
    plastic_bottle: { right: ['6F2nEd6rWIn', '5pq0h2qp3VN', '5vsqPkOSL3g'], wrong: ['5VoI8Qsjjq4', '5YlXqj9aALh', '5gRl0bON4nK'] },
    banana_peel: { right: ['6jhHUdo01pt', '5rjl4VmVZzw', '6pPWHlM2o8W'], wrong: ['6o3K0CWEU2i', '5e8UZz5pknn', '6KeTezLXFrd'] }
  };
  var SCREENS = {
    pass: ['6hD1Jg1tJ9p', '6HM6U8o5vMD', '6aTxMaiuql8'],
    retry: ['5bFJrx9Azr3', '6Mj0iTMknb5', '6Jcv93uQuwx'],
    cert: ['5aKQYatNNv3', '6hQVy1Ua52i', '6NzVcA4nNGB']
  };
  var SAFETY = ['battery', 'lightbulb'];

  var QUESTIONS = [
    { key: 'before_lids', text: 'When you recycle a bottle, jar or can, how often do you take off the lid and rinse it?', none: 'I don’t recycle these' },
    { key: 'before_yellow', text: 'How often do you put soft plastics, cartons, polystyrene or foil in your yellow-lid recycling bin?', none: 'I don’t have this bin' },
    { key: 'before_food', text: 'How often do you put your food scraps in your green-lid bin?', none: 'I don’t have this bin' },
    { key: 'before_batteries', text: 'How often do you put used batteries or lightbulbs in any of your kerbside bins?', none: 'I don’t throw these out' }
  ];
  var CHOICES = [['always', 'Always'], ['usually', 'Usually'], ['sometimes', 'Sometimes'], ['never', 'Never']];

  function newId() {
    var a = new Uint8Array(12);
    window.crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (n) { return ('0' + n.toString(16)).slice(-2); }).join('');
  }

  var clock = window.sortSmartClock || Date.now;   // tapping to speed up must not change the time recorded
  var started = clock();
  var play = { play_id: newId(), seq: 0, rounds: 0, passed: false, certificate: false, first: {} };
  var round = null;
  var changed = false;

  function count(results) {
    return Object.keys(results).filter(function (k) { return results[k]; }).length;
  }

  function send(leaving) {
    if (!changed) return;
    changed = false;
    play.seq += 1;
    var data = {
      play_id: play.play_id, seq: play.seq, rounds: play.rounds,
      passed: play.passed, certificate: play.certificate,
      seconds: Math.round((clock() - started) / 1000),
      items_tried: Object.keys(play.first).length,
      first_try_score: count(play.first),
      safety_both_right: SAFETY.every(function (k) { return play.first[k] === true; }),
      latest_score: round ? count(round.results) : 0,
      test: /[?&]test\b/.test(window.location.search),
      first: play.first
    };
    QUESTIONS.forEach(function (q) { data[q.key] = play[q.key] || ''; });
    var body = JSON.stringify(data);
    try {
      if (leaving && navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'text/plain' }))) return;
      fetch(ENDPOINT, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body: body })
        .then(function (r) { if (r.status >= 500) changed = true; }, function () { changed = true; }); // try again with the next update
    } catch (e) { changed = true; }
  }

  // ---------- Watch the game ----------
  function record(item, right) {
    if (!round || round.over || item in round.results) {
      round = { results: {}, over: false };
      play.rounds += 1;
    }
    round.results[item] = right;
    if (!(item in play.first)) play.first[item] = right;
    changed = true;
    if (Object.keys(round.results).length % 4 === 0) send();
  }

  function startWatching() {
    var lookup = {};
    Object.keys(ITEMS).forEach(function (item) {
      ITEMS[item].right.forEach(function (id) { lookup[id] = [item, true]; });
      ITEMS[item].wrong.forEach(function (id) { lookup[id] = [item, false]; });
    });
    Object.keys(SCREENS).forEach(function (name) {
      SCREENS[name].forEach(function (id) { lookup[id] = [name]; });
    });
    var before = {};
    window.setInterval(function () {
      try {
        var now = {};
        var found = document.querySelectorAll('.slide-layer.shown:not(.base-layer) [data-model-id]');
        for (var i = 0; i < found.length; i++) {
          var hit = lookup[found[i].getAttribute('data-model-id')];
          if (hit) now[hit.join()] = hit;
        }
        Object.keys(now).forEach(function (key) {
          if (before[key]) return;
          var hit = now[key];
          if (hit.length === 2) { record(hit[0], hit[1]); return; }
          if (hit[0] === 'retry' && round) round.over = true;
          if (hit[0] === 'pass') { play.passed = true; if (round) round.over = true; }
          if (hit[0] === 'cert') play.certificate = true;
          changed = true;
          send();
        });
        before = now;
      } catch (e) { /* tracking must never stop the game */ }
    }, 300);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') send(true); });
    window.addEventListener('pagehide', function () { send(true); });
  }

  // ---------- Notice and questions ----------
  function el(tag, text, className) {
    var e = document.createElement(tag);
    if (text) e.textContent = text;
    if (className) e.className = className;
    return e;
  }

  function showPanel() {
    var style = el('style');
    var FONT = '"Sort Smart Montserrat",Montserrat,Arial,sans-serif';
    style.textContent =
      '@font-face{font-family:"Sort Smart Montserrat";font-weight:500 700;src:url("story_content/fonts/montserrat-latin.woff2") format("woff2")}' +
      '.ssa-back{position:fixed;inset:0;z-index:2147483000;background:rgba(30,36,17,.8);display:flex;padding:16px;overflow:auto;box-sizing:border-box}' +
      '.ssa-card{margin:auto;width:100%;max-width:420px;box-sizing:border-box;background:#FAF2B4;color:#1E2411;padding:22px 20px;font:500 17px/1.45 ' + FONT + ';text-align:left}' +
      '.ssa-card h2{margin:0 0 12px;font:700 22px/1.3 ' + FONT + ';color:#275114}.ssa-card h2:focus{outline:none}' +
      '.ssa-card p{margin:0 0 12px}.ssa-step{font-size:15px}' +
      '.ssa-card button{display:block;width:100%;min-height:50px;margin:10px 0 0;padding:10px 14px;box-sizing:border-box;border:2px solid #275114;border-radius:2px;background:transparent;color:#275114;font:600 17px/1.25 ' + FONT + ';cursor:pointer;touch-action:manipulation}' +
      '.ssa-card button.ssa-main{background:#1F6A86;border-color:#1F6A86;color:#FAF2B4;font-size:19px}' +
      '.ssa-card button:hover{text-decoration:underline}' +
      '.ssa-card button:focus-visible{outline:4px solid #1E2411;outline-offset:2px}' +
      '.ssa-card button.ssa-quiet{border-color:transparent;font-weight:500;text-decoration:underline}';
    var back = el('div', '', 'ssa-back');
    var card = el('div', '', 'ssa-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'ssa-title');
    back.appendChild(card);
    document.head.appendChild(style);
    document.body.appendChild(back);

    // Keep keys and focus inside the panel, away from the game behind it.
    ['keydown', 'keyup', 'keypress', 'pointerdown', 'mousedown', 'touchstart', 'click'].forEach(function (type) {
      back.addEventListener(type, function (e) {
        if (type === 'keydown' && e.key === 'Tab') {
          var b = card.querySelectorAll('button');
          var first = b[0], last = b[b.length - 1];
          if (e.shiftKey && (document.activeElement === first || document.activeElement.id === 'ssa-title')) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
        e.stopPropagation();
      });
    });
    function keepFocus(e) {
      if (!back.contains(e.target)) { var t = card.querySelector('h2'); if (t) t.focus(); }
    }
    document.addEventListener('focusin', keepFocus);

    function draw(title, parts) {
      card.textContent = '';
      var h = el('h2', title);
      h.id = 'ssa-title';
      h.tabIndex = -1;
      parts.forEach(function (p) { if (p.before) card.appendChild(p.node); });
      card.appendChild(h);
      parts.forEach(function (p) { if (!p.before) card.appendChild(p.node); });
      back.scrollTop = 0;
      h.focus();
    }
    function button(text, className, action) {
      var b = el('button', text, className);
      b.type = 'button';
      b.addEventListener('click', action);
      return { node: b };
    }
    function close() {
      document.removeEventListener('focusin', keepFocus);
      back.remove();
      style.remove();
    }
    function ask(n) {
      if (n >= QUESTIONS.length) {
        draw('Thanks! Now let’s sort.', [button('Play', 'ssa-main', function () { close(); })]);
        started = clock();
        changed = true;
        send();
        return;
      }
      var q = QUESTIONS[n];
      var parts = [{ before: true, node: el('p', 'Question ' + (n + 1) + ' of ' + QUESTIONS.length, 'ssa-step') }];
      CHOICES.concat([['none', q.none]]).forEach(function (c) {
        parts.push(button(c[1], '', function () { play[q.key] = c[0]; ask(n + 1); }));
      });
      parts.push(button('Skip this question', 'ssa-quiet', function () { play[q.key] = 'skipped'; ask(n + 1); }));
      if (n > 0) parts.push(button('Back', 'ssa-quiet', function () { ask(n - 1); }));
      draw(q.text, parts);
    }

    draw('Can we learn from your game?', [
      { node: el('p', 'We’d like to know which items confuse people most. If you say yes, we’ll ask 4 quick questions, then record how you sort each item.') },
      { node: el('p', 'We don’t ask for your name, email or location. Your results go to a private database that only the game’s makers can open.') },
      { node: el('p', 'You can play either way.') },
      button('Yes, share my results', 'ssa-main', function () { startWatching(); ask(0); }),
      button('No thanks, just play', '', close)
    ]);
  }

  // Ask first, so nobody is asked to share results that can't be saved.
  // If the answer is slow, leave the player alone: the game has already begun.
  fetch(ENDPOINT + '?ready').then(function (r) { return r.ok ? r.json() : {}; }).then(function (answer) {
    if (answer.ready !== true || clock() - started > 6000) return;
    if (document.body) showPanel();
    else document.addEventListener('DOMContentLoaded', showPanel);
  }).catch(function () { /* no receiver here, so just play */ });
})();
