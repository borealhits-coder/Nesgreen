/* NESGREEN — Workspace: abre e fecha a janela de login */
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

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    msg.classList.remove('info');
    if (!email.value.trim() || !pass.value) {
      msg.textContent = 'Preencha o usuário e a senha.';
      return;
    }
    /* AQUI entra o login de verdade (próxima etapa, com o servidor).
       Por enquanto o formulário é só visual e não autentica ninguém. */
    msg.classList.add('info');
    msg.textContent = 'O acesso ao Workspace está sendo configurado. Em breve disponível.';
  });
})();
