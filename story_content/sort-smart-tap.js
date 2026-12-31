/*
  Sort Smart Aotearoa: play by tapping or with the keyboard (version 1)

  Dragging still works exactly as before. This adds a second way to play:
  - Tap an item, then tap a bin.
  - Keyboard: Tab to the item, press Enter, choose a bin with Tab or the arrow keys, press Enter.
  - Tap anywhere else, or press Escape, to put the item back.

  The item is then moved to the bin for the learner, so the game scores it itself. This file never decides what is right.
*/
(function () {
  'use strict';
  if (window.__sortSmartTap) return;
  window.__sortSmartTap = true;

  // item: [drop-off, green, yellow, red]
  var ITEMS = {
    '5V7bpf8XIwC': ['6d7B1Lgw06K', '5jwSiLeR6HG', '5cvF2HbOe28', '5YIuQrm482g'],
    '5wykjN0A5Rb': ['5zCctniHose', '5lz5fCHMTzq', '5Ywq0gZxydH', '6lWwsUCTmpy'],
    '5bwrgM0PPb0': ['6Amk8AW6uJK', '5b79w477Q0t', '5q4tZpCdqxa', '63JwPg1cBxa'],
    '6mXWXlyRAvt': ['60oh4Alm4mD', '6ohHOLpYEFf', '6SVA9SdRRII', '5wxXFLUPnCH'],
    '6mx2RPhSBvA': ['5cbgxs22Sfh', '6QUjcAJSNZh', '5wsEzovUIyI', '62ULYMcjCuZ'],
    '64hwx9B8wgd': ['62JY8TAsSh3', '6Pl31W8OgrS', '5YQFDKDOlRl', '63mmjKbffRv'],
    '61iO2isM3e8': ['6CLKfnzGGaK', '5Y1KRhDbehL', '6aWYbSfL4qZ', '5WQ9fGvrWNH'],
    '5YscldgK4t3': ['6PJ2iy5wc7b', '6QcWBwrL2BN', '6YVvxlH0wZA', '6L2WMTirL8k'],
    '5aAdIwTjTvR': ['63cYSKWBgay', '5r4wz4GiQY9', '5XNvhkhcc8A', '69VUgH1w3CX'],
    '60Kby5FVfMl': ['6iMTibyJgJx', '5kl9ZlNYdOM', '68gaY1lmUG3', '5VAcDQV6wVp'],
    '5fiuAfV1Fcq': ['6ndGXuSY1WA', '6TvfuGseKN7', '6YpdvOM5gzF', '6Morw4KkGln'],
    '5nXYNuQWwzl': ['5b3bccpDecn', '6brcRxz1kXn', '5aUovnmSXja', '5aOIThu1xF4']
  };
  var NAMES = ['Drop-off', 'Green lid bin', 'Yellow lid bin', 'Red lid bin'];
  var SLIP = 10;        // px a finger may move and still count as a tap
  var FONT = '"Sort Smart Montserrat","Montserrat","Open Sans",Arial,sans-serif';

  var css =
    // The buttons over the bins are invisible. The glow is on the bin pictures, so it follows each bin's own shape.
    '.sst-bin{position:fixed;z-index:2147482000;margin:0;padding:0;border:0;outline:0!important;background:transparent;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}' +
    '.sst-glow,.sst-glow svg{overflow:visible!important}' +
    '.sst-glow svg{filter:drop-shadow(0 0 1px #FAF2B4) drop-shadow(0 0 5px #FAF2B4)}' +
    '.sst-glow.sst-pick svg{filter:drop-shadow(0 0 1px #F0C800) drop-shadow(0 0 2px #F0C800) drop-shadow(0 0 2px #F0C800) drop-shadow(0 0 7px #F0C800)}' +
    '.sst-tip{position:fixed;z-index:2147482000;display:flex;align-items:center;justify-content:center;background:#1F6A86;color:#FAF2B4;font-family:' + FONT + ';font-weight:700;text-align:center;pointer-events:none}' +
    '.sst-on svg{filter:drop-shadow(0 0 3px #1F6A86) drop-shadow(0 0 7px #1F6A86)}';

  var open = null;       // the choice on screen: { item, node, bins, tip, buttons }
  var down = null;       // where the finger or mouse went down
  var moving = false;    // true while an item travels to its bin
  var byKeys = false;    // the last item was sorted with the keyboard
  var ready = null;      // the item waiting to be sorted

  function shown(id) {
    var n = document.querySelector('.slide-layer.shown [data-model-id="' + id + '"].shown');
    return n && n.getBoundingClientRect().width > 3 ? n : null;
  }
  function waiting() {
    for (var id in ITEMS) if (shown(id)) return id;
    return null;
  }
  window.sortSmartWaiting = waiting;   // sort-smart-speed.js asks this
  function spoken(id) { return document.getElementById('acc-' + id); }
  // The picture inside the item, which is what the game listens to
  function box(node) { return (node.querySelector('svg') || node).getBoundingClientRect(); }
  function middle(r) { return [r.left + r.width / 2, r.top + r.height / 2]; }

  function close(focus) {
    if (!open) return;
    var was = open;
    open = null;
    was.node.classList.remove('sst-on');
    was.bins.forEach(function (bin) { bin.classList.remove('sst-glow', 'sst-pick'); });
    was.tip.remove();
    was.buttons.forEach(function (b) { b.remove(); });
    if (focus && spoken(was.item)) spoken(was.item).focus();
  }

  function place() {
    if (!open) return;
    open.bins.forEach(function (bin, i) {
      var r = bin.getBoundingClientRect(), s = open.buttons[i].style;
      s.left = r.left + 'px'; s.top = r.top + 'px'; s.width = r.width + 'px'; s.height = r.height + 'px';
    });
    var page = document.querySelector('.slide').getBoundingClientRect(), u = page.width / 1080, t = open.tip.style;
    t.left = page.left + 'px'; t.width = page.width + 'px'; t.top = page.top + 216 * u + 'px'; t.height = 112 * u + 'px'; t.fontSize = 50 * u + 'px';
  }

  function choose(item, keys) {
    var node = shown(item), bins = ITEMS[item].map(shown);
    if (!node || moving || bins.indexOf(null) >= 0) return;
    close();
    var tip = document.createElement('div');
    tip.className = 'sst-tip';
    tip.setAttribute('role', 'status');
    document.body.appendChild(tip);
    tip.textContent = 'Now choose a bin';
    var buttons = bins.map(function (bin, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sst-bin';
      b.setAttribute('aria-label', NAMES[i]);
      b.addEventListener('click', function (e) { e.stopPropagation(); byKeys = e.detail === 0; send(i); });
      // The bin being pointed at, or chosen with the keyboard, glows more strongly.
      function pick(on) { return function () { bin.classList.toggle('sst-pick', on); }; }
      b.addEventListener('focus', pick(true));
      b.addEventListener('blur', pick(false));
      b.addEventListener('mouseenter', pick(true));
      b.addEventListener('mouseleave', function () { if (document.activeElement !== b) pick(false)(); });
      bin.classList.add('sst-glow');
      document.body.appendChild(b);
      return b;
    });
    node.classList.add('sst-on');
    open = { item: item, node: node, bins: bins, tip: tip, buttons: buttons };
    place();
    if (keys) buttons[0].focus();
  }

  // Carry the item to the bin the same way a mouse would, so the game does its own scoring.
  function send(i) {
    var node = open.node, from = middle(box(node)), to = middle(open.bins[i].getBoundingClientRect());
    var target = node.querySelector('svg image, svg path, svg') || node;
    var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var steps = calm ? 1 : 14, n = 0;
    close();
    moving = true;
    function mouse(type, on, x, y) {
      on.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, view: window, button: 0, buttons: type === 'mouseup' ? 0 : 1, clientX: x, clientY: y }));
    }
    mouse('mousedown', target, from[0], from[1]);
    var timer = window.setInterval(function () {
      n += 1;
      var k = n / steps, e = k * (2 - k);
      mouse('mousemove', document.body, from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e);
      if (n < steps) return;
      window.clearInterval(timer);
      mouse('mouseup', document.body, to[0], to[1]);
      window.setTimeout(function () { moving = false; }, 300);
    }, 20);
  }

  function itemAt(target) {
    var n = target && target.closest && target.closest('[data-model-id]');
    while (n) {
      if (ITEMS[n.dataset.modelId]) return n.dataset.modelId;
      n = n.parentElement && n.parentElement.closest('[data-model-id]');
    }
    return null;
  }

  function start() {
    var style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);

    window.addEventListener('pointerdown', function (e) {
      if (!e.isPrimary || moving) return;
      down = { item: itemAt(e.target), x: e.clientX, y: e.clientY, bin: !!e.target.closest('.sst-bin') };
    }, true);
    window.addEventListener('pointermove', function (e) {
      // A drag has started: get out of its way.
      if (down && down.item && Math.hypot(e.clientX - down.x, e.clientY - down.y) > SLIP) { down = null; close(); }
    }, true);
    window.addEventListener('pointercancel', function () { down = null; }, true);
    window.addEventListener('pointerup', function (e) {
      var d = down;
      down = null;
      if (!d || d.bin || Math.hypot(e.clientX - d.x, e.clientY - d.y) > SLIP) return;
      // Wait a moment, so the game finishes with this tap first.
      window.setTimeout(function () {
        if (d.item && !(open && open.item === d.item)) choose(d.item, false); else close();
      }, 0);
    }, true);

    // The game keeps a hidden button for each item, for the keyboard and screen readers.
    window.addEventListener('keydown', function (e) {
      var at = document.activeElement, i = open ? open.buttons.indexOf(at) : -1;
      if (open && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); return; }
      if (i >= 0) {
        var step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Tab: e.shiftKey ? -1 : 1 }[e.key];
        if (step) { e.preventDefault(); open.buttons[(i + step + 4) % 4].focus(); }
        e.stopPropagation();   // Enter and Space still press the button
        return;
      }
      if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && at && at.id && ITEMS[at.id.replace('acc-', '')]) {
        e.preventDefault(); e.stopPropagation();
        choose(at.id.replace('acc-', ''), true);
      }
    }, true);
    window.addEventListener('click', function (e) {
      // Screen readers press the hidden button with a click that has no position.
      var id = e.target && e.target.id && e.target.id.replace('acc-', '');
      if (id && ITEMS[id] && !open) choose(id, true);
    }, true);

    window.setInterval(function () {
      try {
        if (open && shown(open.item) !== open.node) close();
        place();
        var now = moving ? ready : waiting();
        if (now !== ready) {
          ready = now;
          // Keyboard players go straight to the next item.
          if (now && byKeys) window.setTimeout(function () { if (spoken(now) && !open) spoken(now).focus(); }, 700);
        }
      } catch (e) { /* tapping must never stop the game */ }
    }, 150);
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start);
})();
