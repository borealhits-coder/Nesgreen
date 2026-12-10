/* NESGREEN — Workspace: janela de login (usuário + senha) ligada ao Supabase */
(function () {
  'use strict';
  var m = document.getElementById('wl');
  var openers = [].slice.call(document.querySelectorAll('[data-wl-open]'));
  if (!m || !openers.length) return;

  var form = m.querySelector('form'),
      email = m.querySelector('#wl-email'),
      pass = m.querySelector('#wl-pass'),
      eye = m.querySelector('.wl-eye'),
      msg = m.querySelector('.wl-msg'),
      closeBtn = m.querySelector('.wl-x'),
      last = null;

  function open() {
    /* já está logado? vai direto para o Workspace */
    if (window.NES && NES.sb) {
      NES.sb.auth.getSession().then(function (r) {
        if (r && r.data && r.data.session) location.href = 'workspace.html';
      });
    }
    last = document.activeElement;
    msg.textContent = '';
    m.classList.add('open');
    m.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('lb-lock');
    setTimeout(function () { email.focus(); }, 80);
  }
  function close() {
    m.classList.remove('open');
    m.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('lb-lock');
    if (last && last.focus) last.focus();
  }

  openers.forEach(function (b) { b.addEventListener('click', open); });
  closeBtn.addEventListener('click', close);
  m.addEventListener('click', function (e) { if (e.target === m) close(); });
  m.querySelectorAll('[data-wl-close]').forEach(function (a) { a.addEventListener('click', close); });

  document.addEventListener('keydown', function (e) {
    if (!m.classList.contains('open')) return;
    if (e.key === 'Escape') { close(); return; }
    if (e.key === 'Tab') {
      var f = [].slice.call(m.querySelectorAll('button, input, a[href]')).filter(function (n) { return n.offsetParent !== null; });
      var first = f[0], lastEl = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
    }
  });

  eye.addEventListener('click', function () {
    var show = pass.type === 'password';
    pass.type = show ? 'text' : 'password';
    eye.textContent = show ? 'OCULTAR' : 'MOSTRAR';
    eye.setAttribute('aria-pressed', show ? 'true' : 'false');
  });

  var busy = false;
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    msg.classList.remove('info');
    var user = email.value.trim().toLowerCase(), pw = pass.value;
    if (!user || !pw) { msg.textContent = 'Preencha o usuário e a senha.'; return; }
    if (!window.NES || !NES.sb) { msg.textContent = 'Não foi possível carregar o login. Recarregue a página.'; return; }
    if (!NES.validUser(user)) { msg.textContent = 'Usuário ou senha incorretos.'; return; }

    var btn = form.querySelector('button[type="submit"]');
    busy = true; if (btn) btn.disabled = true;
    msg.classList.add('info'); msg.textContent = 'Entrando…';

    NES.sb.auth.signInWithPassword({ email: NES.emailOf(user), password: pw }).then(function (r) {
      if (r.error) {
        busy = false; if (btn) btn.disabled = false;
        msg.classList.remove('info');
        msg.textContent = (r.error.status === 0 || /fetch|network/i.test(r.error.message || ''))
          ? 'Sem conexão. Tente de novo.' : 'Usuário ou senha incorretos.';
        pass.value = '';
        return;
      }
      msg.textContent = 'Pronto! Abrindo o Workspace…';
      location.href = 'workspace.html';
    }).catch(function () {
      busy = false; if (btn) btn.disabled = false;
      msg.classList.remove('info');
      msg.textContent = 'Sem conexão. Tente de novo.';
    });
  });
})();
