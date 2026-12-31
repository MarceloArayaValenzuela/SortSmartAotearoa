/*
  Sort Smart Aotearoa: learner's name on the certificate (version 2)

  - When the "Reveal" button appears, asks: "What name would you like on your certificate?"
  - With a name, the certificate reads "I, [name], completed the SORT SMART Aotearoa...".
  - Without one, the certificate stays exactly as designed.
  - "Change my name" (see sort-smart-share.js) asks again, with the name filled in.

  Privacy: the name is kept only in this page's memory. It is never saved or sent,
  unless the learner chooses to share the certificate picture, and the results tracker does not see it. Reloading the page forgets it.
*/
(function () {
  'use strict';
  if (window.__sortSmartName) return;
  window.__sortSmartName = true;

  var REVEAL = '5XHCOpaWSbp';     // the "Reveal" button
  var SENTENCE = '5qrz0PdNgN4';   // "I completed the SORT SMART Aotearoa..."
  var MAX = 40;                   // most characters a name can have
  var WIDTH = 960;                // widest the name line can be (the certificate is 1080 wide)
  var SETTLE = 500;               // ms to wait after the Reveal button stops moving
  var SETTLE_MAX = 5000;          // never hold the box longer than this
  var INK = '#1E2411';
  var FONT = '"Sort Smart Montserrat","Montserrat","Open Sans",Arial,sans-serif';
  // [text, bold?] pieces for each line, with the height of the line inside the sentence box
  var LINES = [
    [97, [['completed the ', false], ['SORT SMART Aotearoa', true]]],
    [152, [['Tāmaki Makaurau Edition', true], [', as my 1st step', false]]],
    [207, [['to help keep Auckland beautiful.', false]]]
  ];
  var FONTS = {
    'latin': 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
    'latin-ext': 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF',
    'vietnamese': 'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB',
    'cyrillic': 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116',
    'cyrillic-ext': 'U+0460-052F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F'
  };

  var name = '';
  var asking = false;
  var asked = false;   // true once this showing of the Reveal button has been dealt with

  var LIT = 'border-color:#1E2411;background:#E7F0A2;color:#275114;box-shadow:0 0 .4em #C8EB8C';
  var css = Object.keys(FONTS).map(function (k) {
    return '@font-face{font-family:"Sort Smart Montserrat";font-weight:500 700;font-display:block;src:url("story_content/fonts/montserrat-' + k + '.woff2") format("woff2");unicode-range:' + FONTS[k] + '}';
  }).join('') +
    // With a name set, hide the original sentence and show ours instead.
    '.ssn-on [data-model-id="' + SENTENCE + '"] svg{overflow:visible}' +
    '.ssn-on [data-model-id="' + SENTENCE + '"] svg>g:not(.ssn-text){visibility:hidden}' +
    // The box matches the game: cream page, and its flat blue buttons with a cream frame.
    '.ssn-back{position:fixed;inset:0;z-index:2147483000;background:rgba(30,36,17,.8);display:flex;padding:16px;overflow:auto;box-sizing:border-box}' +
    '.ssn-card{margin:auto;width:100%;max-width:400px;box-sizing:border-box;background:#FAF2B4;color:#1E2411;padding:20px;font:500 16px/1.4 ' + FONT + ';text-align:center}' +
    '.ssn-card label{display:block;margin:0 0 8px;font-size:22px;line-height:1.25;font-weight:700;color:#275114}' +
    '.ssn-card p{margin:0 0 14px;font-size:16px}' +
    '.ssn-card input{display:block;width:100%;height:54px;box-sizing:border-box;padding:0 14px;border:2px solid #275114;border-radius:2px;background:#fff;color:#1E2411;font:600 20px ' + FONT + ';text-align:center;user-select:text;-webkit-user-select:text}' +
    '.ssn-card button{display:block;width:100%;min-height:50px;margin:12px 0 0;padding:10px 12px;box-sizing:border-box;border:.16em solid #FAF2B4;border-radius:.1em;background:#1F6A86;color:#FAF2B4;box-shadow:0 0 .12em #FAF2B4;font:600 19px/1.15 ' + FONT + ';cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}' +
    '.ssn-card button[type=button]{background:transparent;color:#275114;border-color:#275114;box-shadow:none}' +
    '.ssn-card button:active,.ssn-card button:focus-visible{' + LIT + '}@media(hover:hover){.ssn-card button:hover{' + LIT + '}}' +
    '.ssn-card input:focus-visible,.ssn-card button:focus-visible{outline:4px solid #1E2411;outline-offset:2px}';

  function el(tag, text) {
    var e = document.createElement(tag);
    if (text) e.textContent = text;
    return e;
  }

  function clean(text) {
    // Drop control and text-direction characters, tidy the spaces, and trim to length by whole characters.
    text = text.replace(/[\u0000-\u001F\u007F-\u009F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim();
    return Array.from(text).slice(0, MAX).join('').trim();
  }

  // changed: only given when the learner asks to change the name later on
  function ask(changed) {
    asking = true;
    var opened = Date.now();
    var stopped = 0;
    var waiting = 0;
    function settled() {
      if (Date.now() - opened > SETTLE_MAX) return true;
      var button = document.querySelector('[data-model-id="' + REVEAL + '"]');
      var moves = button && button.getAnimations ? button.getAnimations({ subtree: true }) : [];
      var still = moves.length > 0 && moves.every(function (m) { return m.playState === 'finished'; });
      if (!still) stopped = 0;
      else if (!stopped) stopped = Date.now();
      return !!stopped && Date.now() - stopped >= SETTLE;
    }
    var back = el('div');
    back.className = 'ssn-back';
    var card = el('form');
    card.className = 'ssn-card';
    card.noValidate = true;
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'ssn-label');
    card.setAttribute('aria-describedby', 'ssn-help');
    var label = el('label', 'What name would you like on your certificate?');
    label.id = 'ssn-label';
    label.htmlFor = 'ssn-input';
    var help = el('p', 'A first name or nickname is fine. It stays on this device unless you share your certificate.');
    help.id = 'ssn-help';
    var input = el('input');
    input.id = 'ssn-input';
    input.type = 'text';
    input.maxLength = MAX;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('autocapitalize', 'words');
    input.setAttribute('enterkeyhint', 'done');
    input.setAttribute('aria-describedby', 'ssn-help');
    input.value = name;
    var add = el('button', 'Add my name');
    add.type = 'submit';
    var skip = el('button', 'Continue without a name');
    skip.type = 'button';
    [label, help, input, add, skip].forEach(function (n) { card.appendChild(n); });
    back.appendChild(card);

    function finish(value) {
      // The game pauses when the Reveal button stops pulsing. Tapping Reveal before that pause
      // would leave the certificate stuck, so the box stays up until just after it.
      if (!changed && !settled()) {
        if (!waiting) {
          waiting = window.setInterval(function () {
            if (settled()) { window.clearInterval(waiting); finish(value); }
          }, 50);
        }
        return;
      }
      name = value;
      document.documentElement.classList.toggle('ssn-on', !!name);
      document.removeEventListener('focusin', keepFocus);
      back.remove();
      asking = false;
      asked = true;
      draw();
      if (changed) changed();
    }
    function keepFocus(e) { if (!back.contains(e.target)) input.focus(); }

    card.addEventListener('submit', function (e) {
      e.preventDefault();
      var value = clean(input.value);
      if (value) finish(value); else input.focus();
    });
    skip.addEventListener('click', function () { finish(''); });

    // Keep keys, taps and focus inside the box, away from the game behind it.
    ['keydown', 'keyup', 'keypress', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click'].forEach(function (type) {
      back.addEventListener(type, function (e) {
        if (type === 'keydown' && e.key === 'Escape' && changed) finish(name);
        if (type === 'keydown' && e.key === 'Tab') {
          if (e.shiftKey && document.activeElement === input) { e.preventDefault(); skip.focus(); }
          else if (!e.shiftKey && document.activeElement === skip) { e.preventDefault(); input.focus(); }
        }
        e.stopPropagation();
      });
    });
    document.addEventListener('focusin', keepFocus);
    document.body.appendChild(back);
    input.focus();
  }

  var NS = 'http://www.w3.org/2000/svg';
  function line(y, size, pieces) {
    var t = document.createElementNS(NS, 'text');
    t.setAttribute('y', y);
    t.setAttribute('text-anchor', 'middle');
    t.setAttribute('font-size', size);
    t.setAttribute('fill', INK);
    t.style.fontFamily = FONT;
    t.style.whiteSpace = 'pre';
    pieces.forEach(function (p) {
      var s = document.createElementNS(NS, 'tspan');
      s.style.fontWeight = p[1] ? '700' : '500';
      s.textContent = p[0];
      t.appendChild(s);
    });
    return t;
  }

  // Shrinks a long name until its line fits. Runs on every check, because the width can only be
  // measured once the certificate is on screen and the font has loaded.
  function fit(g) {
    var first = g.firstChild;
    var size = parseFloat(first.getAttribute('font-size'));
    var w = first.getComputedTextLength() * 52 / size;
    if (!w) return;
    var best = w > WIDTH ? Math.floor(52 * WIDTH / w * 10) / 10 : 52;
    if (Math.abs(best - size) > 0.15) first.setAttribute('font-size', best);
  }

  // Draws the sentence with the name. Safe to call often: it only acts when something is missing.
  function draw() {
    var svg = document.querySelector('[data-model-id="' + SENTENCE + '"] svg');
    if (!svg) return;
    var old = svg.querySelector('.ssn-text');
    if (!name) {
      if (old) { old.remove(); speak('I completed'); }   // the name was taken off again
      return;
    }
    if (old && old.getAttribute('data-name') === name) { fit(old); return; }
    if (old) old.remove();
    var g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'ssn-text');
    g.setAttribute('data-name', name);
    g.setAttribute('aria-hidden', 'true');
    var mid = svg.viewBox.baseVal.width / 2;
    var first = line(38, 52, [['I, ', false], [name, true], [',', false]]);
    g.appendChild(first);
    LINES.forEach(function (l) { g.appendChild(line(l[0], 45.333, l[1])); });
    Array.prototype.forEach.call(g.childNodes, function (t) { t.setAttribute('x', mid); });
    svg.appendChild(g);
    fit(g);
    speak('I, ' + name + ', completed');
  }

  // Screen readers use a separate hidden copy of the text.
  function speak(opening) {
    var spoken = document.querySelector('#acc-' + SENTENCE + ' > div') || document.getElementById('acc-' + SENTENCE);
    if (spoken) spoken.textContent = opening + ' the SORT SMART Aotearoa Tāmaki Makaurau Edition, as my 1st step to help keep Auckland beautiful.';
  }

  window.sortSmartName = {
    get: function () { return name; },
    change: function (done) { if (!asking) ask(done); }
  };

  function start() {
    var style = el('style');
    style.textContent = css;
    document.head.appendChild(style);
    window.setInterval(function () {
      try {
        var reveal = document.querySelector('.slide-layer.shown [data-model-id="' + REVEAL + '"].shown');
        if (!reveal) { if (!asking) asked = false; }
        else if (!asking && !asked) {
          // Fetch the font now, so the name is ready when the certificate appears.
          if (document.fonts) { document.fonts.load('500 40px "Sort Smart Montserrat"'); document.fonts.load('700 40px "Sort Smart Montserrat"', 'ā'); }
          ask();
        }
        draw();
      } catch (e) { /* the name must never stop the game */ }
    }, 150);
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start);
})();
