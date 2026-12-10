(function () {
  'use strict';

  /* Contato: ícones entram com animação quando a seção aparece */
  var ct = document.getElementById('ct-ic');
  try {
    if (ct) {
      ct.classList.add('armed');
      new IntersectionObserver(function (es) {
        es.forEach(function (e) { ct.classList.toggle('in', e.isIntersecting); });
      }, { threshold: 0.5 }).observe(ct);
    }
  } catch (_) { if (ct) ct.classList.remove('armed'); }

  /* Players de música (eletrônica, funk, piseiro) */
  try {
    var box = document.getElementById('tracks');
    if (box) {
      var rows = [].slice.call(box.querySelectorAll('.trk'));
      var fmt = function (s) {
        if (!isFinite(s)) return '0:00';
        var m = Math.floor(s / 60), r = Math.floor(s % 60);
        return m + ':' + (r < 10 ? '0' : '') + r;
      };
      rows.forEach(function (row, n) {
        var au = row.querySelector('audio'), btn = row.querySelector('.trk-play'),
            wave = row.querySelector('.trk-wave'), bars = row.querySelector('.trk-bars'),
            on = row.querySelector('.trk-on'), time = row.querySelector('.trk-time'),
            msg = row.querySelector('.trk-msg'), name = row.querySelector('.trk-name'),
            dragging = false;

        /* barras da onda (mesmo desenho nas duas camadas) */
        for (var i = 0; i < 36; i++) {
          var s = document.createElement('span');
          var h = 22 + 78 * Math.abs(Math.sin(i * 1.7 + n * 2.3) * Math.cos(i * 0.55 + n));
          s.style.setProperty('--h', h.toFixed(0));
          s.style.setProperty('--d', ((i * 0.07) % 0.9).toFixed(2) + 's');
          bars.appendChild(s);
        }
        on.innerHTML = bars.innerHTML;

        au.src = row.getAttribute('data-src');
        var setP = function () {
          var p = au.duration ? au.currentTime / au.duration * 100 : 0;
          wave.style.setProperty('--p', p + '%');
          wave.setAttribute('aria-valuenow', Math.round(p));
        };
        var toggle = function () {
          if (au.paused) { var pr = au.play(); if (pr && pr.catch) pr.catch(function () {}); } else au.pause();
        };
        var seekTo = function (e) {
          if (!au.duration) return;
          var r = wave.getBoundingClientRect();
          au.currentTime = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * au.duration;
          setP();
        };

        btn.addEventListener('click', toggle);
        name.addEventListener('click', toggle);
        au.addEventListener('play', function () {
          rows.forEach(function (o) { if (o !== row) o.querySelector('audio').pause(); });
          row.classList.add('playing'); btn.setAttribute('aria-label', 'Pausar');
        });
        au.addEventListener('pause', function () { row.classList.remove('playing'); btn.setAttribute('aria-label', 'Tocar'); });
        au.addEventListener('ended', function () { au.currentTime = 0; setP(); time.textContent = fmt(au.duration); });
        au.addEventListener('loadedmetadata', function () { time.textContent = fmt(au.duration); });
        au.addEventListener('timeupdate', function () {
          setP();
          time.textContent = fmt(au.currentTime) + ' / ' + fmt(au.duration);
        });
        au.addEventListener('error', function () {
          row.classList.remove('playing');
          msg.textContent = 'Arquivo não encontrado: ' + row.getAttribute('data-src') + ' (confira o nome e a pasta "musicas").';
        });

        wave.addEventListener('pointerdown', function (e) { dragging = true; wave.setPointerCapture(e.pointerId); seekTo(e); });
        wave.addEventListener('pointermove', function (e) { if (dragging) seekTo(e); });
        wave.addEventListener('pointerup', function () { dragging = false; });
        wave.addEventListener('pointercancel', function () { dragging = false; });
        wave.addEventListener('keydown', function (e) {
          if (!au.duration) return;
          if (e.key === 'ArrowRight') { au.currentTime = Math.min(au.duration, au.currentTime + 5); setP(); e.preventDefault(); }
          else if (e.key === 'ArrowLeft') { au.currentTime = Math.max(0, au.currentTime - 5); setP(); e.preventDefault(); }
          else if (e.key === ' ' || e.key === 'Enter') { toggle(); e.preventDefault(); }
        });
      });

      /* entrada animada quando a seção aparece */
      box.classList.add('armed');
      new IntersectionObserver(function (es) {
        es.forEach(function (e) { box.classList.toggle('in', e.isIntersecting); });
      }, { threshold: 0.25 }).observe(box);
    }
  } catch (_) { if (box) box.classList.remove('armed'); }

  /* Menu: marca o item da seção que está no meio da tela */
  try {
    var links = [].slice.call(document.querySelectorAll('.nav a'));
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) links.forEach(function (a) {
          a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id);
        });
      });
    }, { rootMargin: '-45% 0px -45% 0px', threshold: 0 });
    document.querySelectorAll('main, section[id]').forEach(function (n) { io.observe(n); });
  } catch (_) {}

  /* Mídia Kit: entrada suave das fotos */
  var items = [].slice.call(document.querySelectorAll('.mk-item'));
  try {
    var rv = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); rv.unobserve(e.target); }
      });
    }, { threshold: 0.08 });
    items.forEach(function (el, i) {
      el.classList.add('reveal');
      el.style.transitionDelay = (i % 3) * 90 + 'ms, 0ms, 0ms, ' + (i % 3) * 90 + 'ms';
      rv.observe(el);
    });
  } catch (_) { items.forEach(function (el) { el.classList.add('in'); }); }

  /* Lightbox */
  var lb = document.getElementById('lb');
  if (!lb || !items.length) return;
  var img = lb.querySelector('.lb-img'),
      count = lb.querySelector('.lb-count'),
      dl = lb.querySelector('.lb-dl'),
      closeBtn = lb.querySelector('.lb-close'),
      cur = 0, lastFocus = null;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function preload(i) {
    var k = (i + items.length) % items.length;
    var p = new Image(); p.src = items[k].getAttribute('data-full');
  }
  function show(i) {
    cur = (i + items.length) % items.length;
    var it = items[cur], src = it.getAttribute('data-full');
    img.classList.remove('in');
    img.onload = function () { img.classList.add('in'); };
    img.alt = it.querySelector('img').alt;
    img.src = src;
    if (img.complete && img.naturalWidth) img.classList.add('in');
    count.textContent = pad(cur + 1) + ' / ' + pad(items.length);
    dl.href = src;
    dl.setAttribute('download', src.split('/').pop());
    preload(cur + 1); preload(cur - 1);
  }
  function open(i) {
    lastFocus = document.activeElement;
    show(i);
    lb.classList.add('open');
    lb.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('lb-lock');
    closeBtn.focus();
  }
  function close() {
    lb.classList.remove('open');
    lb.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('lb-lock');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  items.forEach(function (el, i) { el.addEventListener('click', function () { open(i); }); });
  lb.querySelector('.lb-prev').addEventListener('click', function () { show(cur - 1); });
  lb.querySelector('.lb-next').addEventListener('click', function () { show(cur + 1); });
  closeBtn.addEventListener('click', close);
  lb.addEventListener('click', function (e) {
    if (e.target === lb || e.target.classList.contains('lb-stage')) close();
  });
  document.addEventListener('keydown', function (e) {
    if (!lb.classList.contains('open')) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') show(cur - 1);
    else if (e.key === 'ArrowRight') show(cur + 1);
    else if (e.key === 'Tab') {
      var f = [].slice.call(lb.querySelectorAll('button, a[href]'));
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  var sx = null;
  lb.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', function (e) {
    if (sx === null) return;
    var dx = e.changedTouches[0].clientX - sx; sx = null;
    if (Math.abs(dx) > 50) show(dx < 0 ? cur + 1 : cur - 1);
  }, { passive: true });
})();
