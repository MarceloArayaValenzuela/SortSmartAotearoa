/*
  Sort Smart Aotearoa: share the certificate (version 2)

  When the certificate is finished, shows three buttons:
  - "Share my certificate": makes a picture of the certificate (no buttons on it) and opens the
    device's own share menu with the picture and the sentence. The sentence is also copied,
    because some apps leave it out.
  - "Change my name": needs sort-smart-name.js.
  - "Continue": does what the original "Complete" button did.

  If the browser can't share pictures, or sharing fails, a box offers other ways:
  save the picture, copy the text, or hide the buttons and take a screenshot.

  Privacy: the picture is made on the device. It only leaves when the learner shares it.
  If anything here fails, the original "Show Again" and "Complete" buttons come back.
*/
(function () {
  'use strict';
  if (window.__sortSmartShare) return;
  window.__sortSmartShare = true;

  var AGAIN = '6H3N7y0apHk';        // original "Show Again" button
  var COMPLETE = '6N3nbWPVaFj';     // original "Complete" button
  var BACKGROUND = '5aKQYatNNv3';   // the certificate's full-page background
  var W = 1080, H = 1920;
  var FILE = 'sort-smart-aotearoa-certificate.png';

  var bar = null;        // the three buttons, while they are on screen
  var shareButton = null;
  var file = null;       // the finished picture
  var fileUrl = '';
  var job = 0;           // number of the newest picture being made
  var clean = false;     // true while the buttons are hidden for a screenshot
  var broken = false;

  function el(tag, text, cls) {
    var e = document.createElement(tag);
    if (text) e.textContent = text;
    if (cls) e.className = cls;
    if (tag === 'button') e.type = 'button';
    return e;
  }
  function shown(id) {
    var o = document.querySelector('.slide-layer.shown [data-model-id="' + id + '"].shown');
    return o && o.getBoundingClientRect().width ? o : null;
  }
  function learner() { return window.sortSmartName ? window.sortSmartName.get() : ''; }
  function sentence() {
    var n = learner();
    return (n ? 'I, ' + n + ', completed' : 'I completed') +
      ' the SORT SMART Aotearoa Tāmaki Makaurau Edition, as my 1st step to help keep Auckland beautiful.';
  }

  /* ---------- Making the picture ---------- */

  // The certificate is made of small drawings. This copies each one onto a full-size canvas.
  function matrixOf(node, stop) {
    var m = new DOMMatrix();
    for (var n = node; n && n !== stop; n = n.parentElement) {
      var t = n.style && n.style.transform;
      if (!t) continue;
      var o = (n.style.transformOrigin || '').match(/-?[\d.]+(?=px)/g) || [0, 0];
      var ox = parseFloat(o[0]) || 0, oy = parseFloat(o[1]) || 0;
      m = new DOMMatrix(t).multiply(new DOMMatrix([1, 0, 0, 1, -ox, -oy])).multiply(m);
      // the player writes: translate(x, y) rotate() scale(), turning around the origin point
      m = new DOMMatrix([1, 0, 0, 1, ox, oy]).multiply(m);
    }
    return m;
  }
  function num(e, a, d) { var v = parseFloat(e.getAttribute(a)); return isNaN(v) ? d : v; }

  function picture(url) {
    return new Promise(function (ok, no) {
      var i = new Image();
      i.onload = function () { ok(i); };
      i.onerror = function () { no(new Error('picture not loaded')); };
      i.src = url;
    });
  }

  function drawText(ctx, t) {
    var cs = getComputedStyle(t);
    var base = function (e) {
      var s = getComputedStyle(e);
      return s.fontWeight + ' ' + parseFloat(cs.fontSize) + 'px ' + cs.fontFamily;
    };
    ctx.fillStyle = t.getAttribute('fill') || '#000';
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    var spans = Array.prototype.slice.call(t.querySelectorAll('tspan'));
    if (t.getAttribute('text-anchor') === 'middle') {   // the lines drawn by sort-smart-name.js
      var widths = spans.map(function (s) { ctx.font = base(s); return ctx.measureText(s.textContent).width; });
      var x = num(t, 'x', W / 2) - widths.reduce(function (a, b) { return a + b; }, 0) / 2;
      spans.forEach(function (s, i) { ctx.font = base(s); ctx.fillText(s.textContent, x, num(t, 'y', 0)); x += widths[i]; });
      return;
    }
    spans.forEach(function (s) {
      ctx.save();
      ctx.font = base(s);
      if (/text-shadow/.test(s.getAttribute('filter') || '')) {   // the soft shadow behind badge names
        ctx.fillStyle = s.getAttribute('fill') || ctx.fillStyle;
        if ('filter' in ctx) ctx.filter = 'blur(1px)';
        ctx.translate(1.5, 1.5);
      }
      var xs = (s.getAttribute('x') || '0').trim().split(/[\s,]+/).map(parseFloat);
      var ys = (s.getAttribute('y') || '0').trim().split(/[\s,]+/).map(parseFloat);
      var chars = s.textContent;
      // The game's Montserrat has no true bold: browsers thicken it, but less so at picture size.
      var thicken = /Montserrat MediumBo/.test(cs.fontFamily);
      if (thicken) { ctx.strokeStyle = ctx.fillStyle; ctx.lineJoin = 'round'; ctx.lineWidth = parseFloat(cs.fontSize) * 0.018; }
      for (var i = 0; i < chars.length && i < xs.length; i++) {
        var y = i < ys.length ? ys[i] : ys[ys.length - 1];
        ctx.fillText(chars[i], xs[i], y);
        if (thicken) ctx.strokeText(chars[i], xs[i], y);
      }
      ctx.restore();
    });
  }

  function drawNode(ctx, n, pictures) {
    var tag = n.tagName.toLowerCase();
    if (tag === 'defs' || getComputedStyle(n).visibility === 'hidden') return;
    ctx.save();
    var list = n.transform && n.transform.baseVal.consolidate();
    if (list) { var q = list.matrix; ctx.transform(q.a, q.b, q.c, q.d, q.e, q.f); }
    if (tag === 'g' || tag === 'svg') {
      Array.prototype.forEach.call(n.children, function (k) { drawNode(ctx, k, pictures); });
    } else if (tag === 'image') {
      ctx.globalAlpha *= num(n, 'opacity', 1);
      ctx.drawImage(pictures[n.href.baseVal], num(n, 'x', 0), num(n, 'y', 0), num(n, 'width', 0), num(n, 'height', 0));
    } else if (tag === 'path') {
      var p = new Path2D(n.getAttribute('d')), alpha = ctx.globalAlpha;
      var fill = n.getAttribute('fill') || '#000', stroke = n.getAttribute('stroke');
      if (fill !== 'none') { ctx.globalAlpha = alpha * num(n, 'fill-opacity', 1); ctx.fillStyle = fill; ctx.fill(p, n.getAttribute('fill-rule') || 'nonzero'); }
      if (stroke && stroke !== 'none') { ctx.globalAlpha = alpha * num(n, 'stroke-opacity', 1); ctx.strokeStyle = stroke; ctx.lineWidth = num(n, 'stroke-width', 1); ctx.stroke(p); }
    } else if (tag === 'text') {
      drawText(ctx, n);
    }
    ctx.restore();
  }

  async function makePicture() {
    var page = document.querySelector('.slide-layer.shown [data-model-id="' + BACKGROUND + '"]');
    var layer = page.closest('.slide-layer');
    var objects = Array.prototype.filter.call(layer.querySelectorAll('.slide-object.shown'), function (o) {
      return o.dataset.modelId !== AGAIN && o.dataset.modelId !== COMPLETE && o.querySelector('svg');
    }).sort(function (a, b) { return (parseInt(a.style.zIndex, 10) || 0) - (parseInt(b.style.zIndex, 10) || 0); });
    var pictures = {}, urls = [];
    objects.forEach(function (o) {
      o.querySelectorAll('svg image').forEach(function (i) { if (urls.indexOf(i.href.baseVal) < 0) urls.push(i.href.baseVal); });
    });
    if (document.fonts) await document.fonts.ready;
    await Promise.all(urls.map(async function (u) { pictures[u] = await picture(u); }));

    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#FAF4B4';
    ctx.fillRect(0, 0, W, H);
    objects.forEach(function (o) {
      var svg = o.querySelector('svg'), vb = svg.viewBox.baseVal;
      var m = matrixOf(svg.parentElement, layer).multiply(new DOMMatrix([1, 0, 0, 1, -vb.x, -vb.y]));
      ctx.save();
      ctx.setTransform(m.a, m.b, m.c, m.d, m.e, m.f);
      var see = parseFloat(o.style.opacity);
      ctx.globalAlpha = isNaN(see) ? 1 : see;
      drawNode(ctx, svg, pictures);
      ctx.restore();
    });
    var blob = await new Promise(function (ok) { canvas.toBlob(ok, 'image/png'); });
    if (!blob) throw new Error('no picture');
    return new File([blob], FILE, { type: 'image/png' });
  }

  function prepare() {
    var mine = ++job;
    file = null;
    busy(true);
    makePicture().catch(function () { return null; }).then(function (f) {
      if (mine !== job) return;
      if (fileUrl) URL.revokeObjectURL(fileUrl);
      file = f;
      fileUrl = f ? URL.createObjectURL(f) : '';
      busy(false);
    });
  }
  function busy(on) {
    if (!shareButton) return;
    shareButton.setAttribute('aria-disabled', on ? 'true' : 'false');
    shareButton.textContent = on ? 'Getting your picture ready…' : 'Share my certificate';
  }

  /* ---------- Sharing ---------- */

  function canShare() {
    try { return !!(file && navigator.share && navigator.canShare && navigator.canShare({ files: [file], text: sentence() })); }
    catch (e) { return false; }
  }

  // Copies at once, without using up the tap that the share menu needs.
  function copyNow(text) {
    var before = document.activeElement, box = el('textarea');
    box.value = text;
    box.readOnly = true;
    box.setAttribute('aria-hidden', 'true');
    box.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px';
    (document.querySelector('.sss-back') || document.body).appendChild(box);
    var ok = false;
    try { box.focus({ preventScroll: true }); box.select(); box.setSelectionRange(0, text.length); ok = document.execCommand('copy'); } catch (e) { ok = false; }
    box.remove();
    if (before && before.focus) before.focus({ preventScroll: true });
    return ok;
  }

  function share() {
    if (shareButton.getAttribute('aria-disabled') === 'true') return;
    if (!canShare()) { otherWays(); return; }
    var text = sentence();
    var copied = copyNow(text);
    navigator.share({ files: [file], text: text }).then(function () {
      if (copied) say('If your post is missing the text, paste it in. We copied it for you.');
    }, function (e) {
      if (e && e.name === 'AbortError') return;   // the learner closed the share menu
      otherWays();
    });
  }

  var sayTimer = 0;
  function say(text) {
    var note = document.querySelector('.sss-note');
    if (!note) { note = el('div', '', 'sss-note'); note.setAttribute('role', 'status'); document.body.appendChild(note); }
    window.clearTimeout(sayTimer);
    window.setTimeout(function () { note.textContent = text; }, 50);
    sayTimer = window.setTimeout(function () { note.remove(); }, 9000);
  }

  /* ---------- Other ways, when sharing is blocked ---------- */

  function shield(node) {   // keep keys and taps away from the game behind
    ['keydown', 'keyup', 'keypress', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click'].forEach(function (type) {
      node.addEventListener(type, function (e) { e.stopPropagation(); });
    });
  }

  function otherWays() {
    if (document.querySelector('.sss-back')) return;
    var back = el('div', '', 'sss-back'), card = el('div', '', 'sss-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'sss-title');
    var title = el('h2', file ? 'Save your certificate, then share it' : 'Take a screenshot to share');
    title.id = 'sss-title';
    title.tabIndex = -1;
    card.appendChild(title);
    card.appendChild(el('p', file ? 'This browser can’t open a share menu, so choose another way.' : 'This browser couldn’t make the picture for you.'));
    if (file) {
      var view = el('img');
      view.src = fileUrl;
      view.alt = 'Your certificate';
      var panel = el('div', '', 'sss-view');
      panel.appendChild(view);
      panel.appendChild(el('p', 'On a phone, you can also press and hold the picture to save it.', 'sss-small'));
      card.appendChild(panel);
      var save = el('a', 'Save the picture', 'sss-main');
      save.href = fileUrl;
      save.download = FILE;
      card.appendChild(save);
    }
    var copy = el('button', 'Copy the text');
    copy.addEventListener('click', function () {
      var text = sentence();
      var done = function (ok) { copy.textContent = ok ? 'Text copied' : 'Couldn’t copy the text'; };
      if (copyNow(text)) done(true);
      else if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
      else done(false);
    });
    copy.setAttribute('aria-live', 'polite');
    card.appendChild(copy);
    var shot = el('button', 'Take a screenshot instead');
    shot.setAttribute('aria-describedby', 'sss-shot');
    shot.addEventListener('click', function () { close(); screenshotView(); });
    card.appendChild(shot);
    var how = el('p', 'This hides the buttons. Take your screenshot, then tap anywhere to bring them back.', 'sss-small');
    how.id = 'sss-shot';
    card.appendChild(how);
    var shut = el('button', 'Close');
    shut.addEventListener('click', function () { close(); if (shareButton) shareButton.focus(); });
    card.appendChild(shut);
    back.appendChild(card);
    back.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') shut.click();
      if (e.key !== 'Tab') return;
      var stops = card.querySelectorAll('a,button'), first = stops[0], last = stops[stops.length - 1], at = document.activeElement;
      if (e.shiftKey && (at === first || at === title)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    });
    shield(back);
    function keep(e) { if (!back.contains(e.target)) title.focus(); }
    function close() { document.removeEventListener('focusin', keep); back.remove(); }
    document.addEventListener('focusin', keep);
    document.body.appendChild(back);
    title.focus();
  }

  function screenshotView() {
    clean = true;
    var note = document.querySelector('.sss-note');
    if (note) note.remove();
    if (bar) bar.hidden = true;
    var cover = el('button', '', 'sss-cover');
    cover.setAttribute('aria-label', 'Show the buttons again');
    shield(cover);
    cover.addEventListener('click', function () {
      cover.remove();
      clean = false;
      if (bar) { bar.hidden = false; shareButton.focus(); }
    });
    document.body.appendChild(cover);
    cover.focus({ preventScroll: true });
  }

  /* ---------- The three buttons ---------- */

  function showBar() {
    bar = el('div', '', 'sss-bar');
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Your certificate');
    shareButton = el('button', 'Share my certificate', 'sss-main');
    shareButton.addEventListener('click', share);
    bar.appendChild(shareButton);
    var row = el('div', '', 'sss-row');
    if (window.sortSmartName) {
      var change = el('button', 'Change my name');
      if (!learner()) change.textContent = 'Add my name';
      change.addEventListener('click', function () {
        window.sortSmartName.change(function () {
          change.textContent = learner() ? 'Change my name' : 'Add my name';
          prepare();
          change.focus();
        });
      });
      row.appendChild(change);
    }
    var next = el('button', 'Continue');
    next.addEventListener('click', function () {
      var original = document.getElementById('acc-' + COMPLETE);
      if (original) original.click();
      // If the game hasn't moved on, give the original buttons back.
      window.setTimeout(function () { if (shown(COMPLETE)) { broken = true; hideBar(); } }, 4000);
    });
    row.appendChild(next);
    bar.appendChild(row);
    shield(bar);
    document.body.appendChild(bar);
    place();
    prepare();
  }
  function hideBar() {
    if (broken) document.documentElement.classList.remove('sss-ready');
    job++;
    if (bar) bar.remove();
    bar = shareButton = null;
    document.querySelectorAll('.sss-back,.sss-cover,.sss-note').forEach(function (n) { n.remove(); });
    clean = false;
  }
  function place() {
    var r = document.querySelector('.slide-layer.shown [data-model-id="' + BACKGROUND + '"]').getBoundingClientRect();
    var k = r.width / W;
    bar.style.left = r.left + 81 * k + 'px';
    bar.style.top = r.top + 1664 * k + 'px';
    bar.style.width = 919 * k + 'px';
    bar.style.fontSize = 48 * k + 'px';
  }

  // The game's own button: flat blue, cream frame with a soft glow, Montserrat.
  // Pressed or pointed at, it turns lime with a dark frame, as the game's buttons do.
  var FACE = '"Sort Smart Montserrat","Montserrat","Open Sans",Arial,sans-serif';
  var BUTTON = 'box-sizing:border-box;margin:0;border:.16em solid #FAF2B4;border-radius:.1em;background:#1F6A86;color:#FAF2B4;box-shadow:0 0 .12em #FAF2B4;font-family:' + FACE + ';font-weight:600;line-height:1.15;text-align:center;text-decoration:none;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent';
  var LIT = 'border-color:#1E2411;background:#E7F0A2;color:#275114;box-shadow:0 0 .4em #C8EB8C';
  var FOCUS = 'outline:4px solid #1E2411;outline-offset:2px';
  var css =
    // The new buttons take the place of the two original ones, which stay hidden from the start.
    '.sss-ready [data-model-id="' + AGAIN + '"],.sss-ready [data-model-id="' + COMPLETE + '"],.sss-ready [id="acc-' + AGAIN + '"],.sss-ready [id="acc-' + COMPLETE + '"]{visibility:hidden!important}' +
    '@keyframes sss-grow{from{transform:scale(.1);opacity:0}to{transform:none;opacity:1}}' +
    '.sss-bar{position:fixed;z-index:2147482000;box-sizing:border-box}' +
    '.sss-bar[hidden]{display:none}' +
    '.sss-bar button{' + BUTTON + ';flex:1;padding:0;font-size:.875em;height:2.55em;white-space:nowrap;animation:sss-grow .75s ease-out backwards}' +
    '.sss-bar .sss-main{display:block;width:100%;font-size:1.1em;height:2.5em}' +
    '.sss-row{display:flex;gap:.45em;margin-top:.35em}' +
    '.sss-bar button:active,.sss-card button:active,.sss-card a:active{' + LIT + '}' +
    '@media(hover:hover){.sss-bar button:hover,.sss-card button:hover,.sss-card a:hover{' + LIT + '}}' +
    '.sss-bar button[aria-disabled=true]{cursor:progress}' +
    '.sss-bar button:focus-visible,.sss-card button:focus-visible,.sss-card a:focus-visible{' + LIT + ';' + FOCUS + '}' +
    '.sss-note{position:fixed;z-index:2147483001;left:50%;top:16px;transform:translateX(-50%);width:min(90vw,420px);box-sizing:border-box;padding:12px 16px;border:1px solid #9BB58A;background:#E3F1BE;color:#1E2411;font:600 16px/1.4 ' + FACE + ';text-align:center}' +
    // The box uses the cream page and pale green panel of the game's screens.
    '.sss-back{position:fixed;inset:0;z-index:2147483000;background:rgba(30,36,17,.8);display:flex;padding:16px;overflow:auto;box-sizing:border-box}' +
    '.sss-card{margin:auto;width:100%;max-width:400px;box-sizing:border-box;background:#FAF2B4;color:#1E2411;padding:20px;font:500 16px/1.4 ' + FACE + ';text-align:center}' +
    '.sss-card h2{margin:0 0 6px;font-size:22px;line-height:1.25;font-weight:700;color:#275114;outline:none;text-wrap:balance}' +
    '.sss-card p{margin:0 0 12px}.sss-card .sss-small{font-size:14px;margin:8px 0 0}' +
    '.sss-view{padding:12px;border:1px solid #9BB58A;background:#E3F1BE}' +
    '.sss-card img{display:block;height:min(30vh,270px);margin:0 auto;-webkit-touch-callout:default}' +
    '.sss-card a,.sss-card button{' + BUTTON + ';display:block;width:100%;min-height:50px;margin-top:12px;padding:10px 12px;font-size:19px}' +
    '.sss-cover{position:fixed;inset:0;z-index:2147483000;margin:0;padding:0;border:0;background:transparent;outline:none;cursor:pointer}' +
    '@media(prefers-reduced-motion:reduce){.sss-bar button{animation:none}}';

  function start() {
    var style = el('style');
    style.textContent = css;
    document.head.appendChild(style);
    document.documentElement.classList.add('sss-ready');
    window.setInterval(function () {
      try {
        if (broken) return;
        // Continue is only offered once the original buttons are ready.
        if (shown(COMPLETE)) { if (!bar) showBar(); else if (!clean) place(); }
        else if (bar) hideBar();
      } catch (e) { broken = true; hideBar(); }
    }, 100);
  }
  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start);
})();
