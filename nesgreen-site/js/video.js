/* NESGREEN — botão de play do início: abre o vídeo (YouTube) num player na estética do site.
   Arquivo independente: já injeta o próprio CSS. Carregar DEPOIS do main.js.

   >>> COLE O LINK DO SEU VÍDEO AQUI (entre as aspas) <<<
   Serve link normal, curto ou só o código de 11 letras:
     https://www.youtube.com/watch?v=XXXXXXXXXXX
     https://youtu.be/XXXXXXXXXXX
   O vídeo precisa estar como "Não listado" (ou público) no YouTube.
   Vídeo "Privado" NÃO toca em site nenhum. */
(function () {
  'use strict';

  var VIDEO = 'https://youtu.be/Y4dIdOlhM7Y?si=rSF07iB7eveVVBHA';

  /* ---------- link -> código do vídeo ---------- */
  function parse(u) {
    u = (u || '').trim();
    if (!u) return null;
    if (/^[\w-]{11}$/.test(u)) return { id: u, short: false };
    var m = u.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})/);
    return m ? { id: m[1], short: /\/shorts\//.test(u) } : null;
  }
  var vid = parse(VIDEO);

  /* ---------- CSS ---------- */
  var st = document.createElement('style');
  st.textContent =
    '.vp{position:fixed;inset:0;z-index:105;display:grid;place-items:center;padding:clamp(56px,8vh,90px) clamp(14px,5vw,90px);' +
      'background:rgba(3,3,3,.94);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);' +
      'opacity:0;visibility:hidden;transition:opacity .3s,visibility .3s}' +
    '.vp.open{opacity:1;visibility:visible}' +
    '.vp-box{position:relative;width:min(100%,1180px);aspect-ratio:16/9;max-height:100%;background:#000;' +
      'border:1px solid rgba(140,255,0,.35);border-radius:6px;box-shadow:0 0 80px rgba(140,255,0,.18);overflow:hidden;' +
      'scale:.965;opacity:0;transition:opacity .35s,scale .45s cubic-bezier(.2,.7,.2,1)}' +
    '.vp.open .vp-box{scale:1;opacity:1}' +
    '.vp-box.vert{aspect-ratio:9/16;width:min(100%,420px);height:100%;max-height:calc(100vh - 140px)}' +
    '.vp-box iframe{position:absolute;inset:0;width:100%;height:100%;border:0;display:block}' +
    '.vp-msg{position:absolute;inset:0;display:grid;place-items:center;align-content:center;gap:14px;padding:24px;text-align:center;color:#cfcfcf;font-size:clamp(12px,1.1vw,15px);letter-spacing:.14em;line-height:1.8}' +
    '.vp-msg b{color:#8cff00;letter-spacing:.3em;font-size:clamp(14px,1.6vw,22px)}' +
    '.vp-x{position:absolute;top:max(18px,env(safe-area-inset-top));right:max(18px,env(safe-area-inset-right));width:52px;height:52px;border-radius:50%;' +
      'display:grid;place-items:center;font:inherit;font-size:26px;line-height:1;color:#fff;background:rgba(5,5,5,.7);border:1.5px solid #8cff00;cursor:pointer;' +
      'transition:background .25s,box-shadow .25s,color .25s}' +
    '.vp-x:hover,.vp-x:focus-visible{background:#8cff00;color:#050505;box-shadow:0 0 22px rgba(140,255,0,.55);outline:none}' +
    '.vp-tag{position:absolute;left:max(22px,env(safe-area-inset-left));top:max(30px,env(safe-area-inset-top));color:#8cff00;font-size:11px;letter-spacing:.42em}' +
    '.vp-yt{position:absolute;left:50%;bottom:max(18px,env(safe-area-inset-bottom));translate:-50% 0;color:#9a9a9a;font-size:11px;letter-spacing:.24em;text-decoration:underline;text-underline-offset:4px;white-space:nowrap}' +
    '.vp-yt:hover,.vp-yt:focus-visible{color:#8cff00;outline:none}' +
    '.vp-msg a{color:#8cff00;text-decoration:underline;text-underline-offset:4px}' +
    '.play,.assistir{cursor:pointer}' +
    '@media (max-width:600px){.vp-tag{display:none}.vp-x{width:44px;height:44px}}';
  document.head.appendChild(st);

  /* ---------- janela ---------- */
  var m = document.createElement('div');
  m.className = 'vp';
  m.setAttribute('role', 'dialog');
  m.setAttribute('aria-modal', 'true');
  m.setAttribute('aria-label', 'Vídeo do NESGREEN');
  m.setAttribute('aria-hidden', 'true');
  m.innerHTML =
    '<span class="vp-tag">NESGREEN / VÍDEO</span>' +
    '<button class="vp-x" type="button" aria-label="Fechar vídeo">&times;</button>' +
    '<div class="vp-box"></div>' +
    '<a class="vp-yt" target="_blank" rel="noopener" href="#">ABRIR NO YOUTUBE</a>';
  document.body.appendChild(m);

  var box = m.querySelector('.vp-box'), closeBtn = m.querySelector('.vp-x'), yt = m.querySelector('.vp-yt'), last = null;
  var local = location.protocol === 'file:';

  function open(e) {
    if (e) e.preventDefault();
    last = document.activeElement;
    box.className = 'vp-box';
    box.innerHTML = '';
    yt.style.display = vid ? '' : 'none';
    if (vid) yt.href = 'https://www.youtube.com/watch?v=' + vid.id;
    if (vid && local) {
      /* o YouTube recusa (erro 153) quando a página é um arquivo aberto direto no computador */
      box.innerHTML = '<div class="vp-msg"><b>TESTE PELO SITE NO AR</b><span>O YouTube não toca vídeo em arquivo aberto direto do computador.<br>No link do Vercel ele funciona.</span><a href="' + yt.href + '" target="_blank" rel="noopener">Abrir o vídeo no YouTube</a></div>';
    } else if (vid) {
      if (vid.short) box.classList.add('vert');
      var f = document.createElement('iframe');
      var q = 'autoplay=1&rel=0&modestbranding=1&playsinline=1&origin=' + encodeURIComponent(location.origin);
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      f.src = 'https://www.youtube.com/embed/' + vid.id + '?' + q;
      f.title = 'Vídeo do NESGREEN';
      f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen; web-share';
      f.setAttribute('allowfullscreen', '');
      box.appendChild(f);
    } else {
      box.innerHTML = '<div class="vp-msg"><b>EM BREVE</b><span>O vídeo ainda não foi publicado.</span></div>';
    }
    m.classList.add('open');
    m.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('lb-lock');
    closeBtn.focus();
  }
  function close() {
    m.classList.remove('open');
    m.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('lb-lock');
    box.innerHTML = '';                       /* remove o iframe: o vídeo para de tocar */
    if (last && last.focus) last.focus();
  }

  [].slice.call(document.querySelectorAll('.stage .play, .stage .assistir')).forEach(function (el) {
    el.addEventListener('click', open);
  });
  closeBtn.addEventListener('click', close);
  m.addEventListener('click', function (e) { if (e.target === m) close(); });
  document.addEventListener('keydown', function (e) {
    if (!m.classList.contains('open')) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === closeBtn && yt.style.display !== 'none' ? yt : closeBtn).focus(); }
  });
})();
