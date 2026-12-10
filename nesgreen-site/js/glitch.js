/* NESGREEN — efeito glitch nos últimos 3 segundos do FUNK e do PISEIRO
   Arquivo independente: já injeta o próprio CSS. Carregar DEPOIS do main.js. */
(function () {
  'use strict';

  var box = document.getElementById('tracks');
  if (!box) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches) return;

  var SECONDS = 3;                 /* quanto falta pro fim pra começar o glitch */
  var MATCH = /funk|piseiro/i;     /* quais faixas ativam (pelo nome do arquivo) */

  /* CSS do efeito */
  var st = document.createElement('style');
  st.textContent =
    '.gl-ov{position:fixed;inset:0;z-index:90;pointer-events:none;overflow:hidden;opacity:0}' +
    '.gl-ov.on{opacity:1}' +
    '.gl-ov::before{content:"";position:absolute;inset:0;' +
      'background:repeating-linear-gradient(0deg,rgba(0,0,0,.28) 0,rgba(0,0,0,.28) 1px,transparent 1px,transparent 3px);mix-blend-mode:multiply}' +
    '.gl-bar{position:absolute;left:0;width:100%;mix-blend-mode:difference}' +
    '.gl-flash{position:absolute;inset:0;mix-blend-mode:screen}';
  document.head.appendChild(st);

  var ov = document.createElement('div');
  ov.className = 'gl-ov';
  ov.setAttribute('aria-hidden', 'true');
  document.body.appendChild(ov);

  var targets = [].slice.call(document.querySelectorAll('main.stage, section'));
  var colors = ['#8cff00', '#ff0050', '#00e5ff', '#ffffff', '#8cff00'];
  var timer = null, owner = null;

  function rnd(a, b) { return a + Math.random() * (b - a); }

  function resetTargets() {
    targets.forEach(function (el) { el.style.translate = ''; el.style.filter = ''; });
    ov.innerHTML = '';
  }

  function tick() {
    var au = owner;
    if (!au || au.paused || !isFinite(au.duration)) { stop(); return; }
    var rem = au.duration - au.currentTime;
    if (rem > SECONDS + 0.4) { stop(); return; }   /* voltou a barra pra trás */

    var k = Math.min(1, Math.max(0, 1 - rem / SECONDS)); /* 0 → 1 conforme chega no fim */

    /* a tela inteira treme, racha em RGB e muda de cor */
    targets.forEach(function (el) {
      if (Math.random() < 0.35 + 0.5 * k) {
        var dx = rnd(-16, 16) * (0.35 + k);
        var dy = Math.random() < 0.25 ? rnd(-5, 5) : 0;
        el.style.translate = dx.toFixed(1) + 'px ' + dy.toFixed(1) + 'px';
        var s = (3 + 7 * k).toFixed(1);
        el.style.filter =
          'drop-shadow(' + s + 'px 0 rgba(255,0,70,.85)) drop-shadow(-' + s + 'px 0 rgba(0,229,255,.85)) ' +
          'hue-rotate(' + rnd(-80, 80).toFixed(0) + 'deg) saturate(' + rnd(1, 2.6).toFixed(2) + ') contrast(' + rnd(1, 1.5).toFixed(2) + ')';
      } else {
        el.style.translate = '';
        el.style.filter = '';
      }
    });

    /* faixas horizontais "falhando" por cima */
    ov.innerHTML = '';
    var n = 2 + Math.round(rnd(0, 3 + 4 * k));
    for (var i = 0; i < n; i++) {
      var b = document.createElement('div');
      b.className = 'gl-bar';
      b.style.top = rnd(0, 96).toFixed(1) + '%';
      b.style.height = rnd(1, 9 + 9 * k).toFixed(1) + '%';
      b.style.background = colors[Math.floor(Math.random() * colors.length)];
      b.style.opacity = rnd(0.25, 0.8).toFixed(2);
      b.style.transform = 'translateX(' + rnd(-30, 30).toFixed(0) + 'px)';
      ov.appendChild(b);
    }
    /* clarão de cor de vez em quando, mais frequente perto do fim */
    if (Math.random() < 0.08 + 0.22 * k) {
      var f = document.createElement('div');
      f.className = 'gl-flash';
      f.style.background = colors[Math.floor(Math.random() * 3)];
      f.style.opacity = rnd(0.12, 0.35).toFixed(2);
      ov.appendChild(f);
    }
  }

  function start(au) {
    if (owner === au && timer) return;
    owner = au;
    ov.classList.add('on');
    if (timer) clearInterval(timer);
    timer = setInterval(tick, 75);
    tick();
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null; owner = null;
    ov.classList.remove('on');
    resetTargets();
  }

  [].slice.call(box.querySelectorAll('.trk')).forEach(function (row) {
    var au = row.querySelector('audio');
    if (!au || !MATCH.test(row.getAttribute('data-src') || '')) return;

    au.addEventListener('timeupdate', function () {
      if (au.paused || !isFinite(au.duration)) return;
      var rem = au.duration - au.currentTime;
      if (rem > 0 && rem <= SECONDS) start(au);
      else if (owner === au) stop();
    });
    ['pause', 'ended', 'emptied', 'error'].forEach(function (ev) {
      au.addEventListener(ev, function () { if (owner === au) stop(); });
    });
  });
})();
