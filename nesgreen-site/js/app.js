/* NESGREEN — Workspace (área do cliente + painel admin), ligado ao Supabase.
   Toda a segurança está no banco (regras RLS) e no servidor (/api/admin).
   Este arquivo só monta a tela: mesmo que alguém o altere, não consegue
   ver o que não foi liberado para a própria conta. */
(function () {
  'use strict';
  var bootEl = document.getElementById('boot');
  if (!window.NES || !NES.sb) { bootEl.textContent = 'ERRO AO CARREGAR. RECARREGUE A PÁGINA.'; return; }

  var sb = NES.sb, BUCKET = 'workspace', MAX = 50 * 1024 * 1024;
  var PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
      PAUSE = '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>',
      DL = '<svg viewBox="0 0 24 24"><path d="M12 3v10.2l3.6-3.6L17 11l-5 5-5-5 1.4-1.4 3.6 3.6V3zM5 19h14v2H5z"/></svg>';
  var BG = { list: 'var(--f1)', album: 'var(--f3)', admin: 'var(--f2)', account: 'var(--f1)' };
  var POS = ['0% 100%', '100% 100%', '0% 0%', '100% 0%'];
  var MONTHS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
  var AUDIO_MIME = { mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', ogg: 'audio/ogg' };
  var OK_AUDIO = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/flac', 'audio/x-flac', 'audio/ogg'];

  var S = { me: null, mode: 'listen', view: { t: 'list' }, tab: 'albuns', albums: [], clients: [], access: [],
            urls: {}, cur: null, ed: null, created: null, pwOpen: null };
  var app = $('app'), au = $('au'), bgFlip = false, bgNow = '';

  /* ---------- utilidades ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function toast(m) { var t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.k); toast.k = setTimeout(function () { t.classList.remove('on'); }, 3200); }
  function uuid() { return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }); }
  function byId(id) { return S.albums.filter(function (a) { return a.id === id; })[0]; }
  function extOf(n) { var m = /\.([a-z0-9]+)$/i.exec(n || ''); return m ? m[1].toLowerCase() : 'mp3'; }
  /* tira só o que o Windows/Mac não aceitam em nome de arquivo (\ / : * ? " < > |); o resto fica igual ao título */
  function safe(n) { return String(n).replace(/[\\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, ''); }
  function seed(id) { var n = 0, i; for (i = 0; i < id.length; i++) n += id.charCodeAt(i); return n; }
  function dateLabel(iso) { var d = new Date(iso); return isNaN(d) ? '' : MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
  function msgOf(e) {
    var m = (e && e.message) || String(e || '');
    if (/row-level security|permission denied|not authorized/i.test(m)) return 'Sem permissão para essa ação. Entre de novo e tente outra vez.';
    if (/exceeds|too large|payload|maximum allowed/i.test(m)) return 'Arquivo grande demais. O limite do plano gratuito é 50 MB por arquivo.';
    if (/mime|not supported|invalid_mime/i.test(m)) return 'Formato de arquivo não aceito.';
    if (/fetch|network|failed to/i.test(m)) return 'Sem conexão. Tente de novo.';
    return m || 'Algo deu errado. Tente de novo.';
  }
  function go(url) { location.replace(url); }

  function setBg(v) {
    if (v === bgNow) return; bgNow = v; bgFlip = !bgFlip;
    var a = $(bgFlip ? 'bgA' : 'bgB'), b = $(bgFlip ? 'bgB' : 'bgA');
    a.style.backgroundImage = v; a.classList.add('on'); b.classList.remove('on');
  }

  function cover(al) {
    var u = al.cover_path && S.urls[al.cover_path];
    if (u) return '<div class="cover has"><img class="full" src="' + esc(u) + '" alt=""></div>';
    var h = seed(al.id);
    return '<div class="cover" style="--bgimg:var(--f' + (h % 3 + 1) + ');--bgpos:' + POS[h % 4] + '"><img class="crown" src="assets/img/ws-coroa.png" alt=""></div>';
  }
  function total(al) { var s = 0; al.tracks.forEach(function (t) { s += t.duration_seconds || 0; }); return s; }
  function metaOf(al) {
    var m = al.tracks.length + (al.tracks.length === 1 ? ' FAIXA' : ' FAIXAS'), s = total(al);
    if (s) m += ' · ' + (s < 60 ? '<1' : Math.round(s / 60)) + ' MIN';
    var d = dateLabel(al.created_at); return d ? m + ' · ' + d : m;
  }

  /* ---------- dados ---------- */
  async function loadAlbums() {
    var r = await sb.from('albums').select('id,name,cover_path,created_at,tracks(id,title,file_path,duration_seconds,position)').order('created_at', { ascending: false });
    if (r.error) throw r.error;
    S.albums = (r.data || []).map(function (a) { a.tracks = (a.tracks || []).sort(function (x, y) { return x.position - y.position; }); return a; });
    S.urls = {};
    var paths = S.albums.map(function (a) { return a.cover_path; }).filter(Boolean);
    if (paths.length) {
      var s = await sb.storage.from(BUCKET).createSignedUrls(paths, 3600);
      (s.data || []).forEach(function (x) { if (x.signedUrl) S.urls[x.path] = x.signedUrl; });
    }
  }
  async function loadAdminData() {
    var c = await sb.from('profiles').select('id,username,role,blocked,created_at').eq('role', 'client').order('username');
    var a = await sb.from('album_access').select('album_id,user_id');
    if (c.error) throw c.error; if (a.error) throw a.error;
    S.clients = c.data || []; S.access = a.data || [];
  }
  /* pega o token da sessão; renova se estiver perto de vencer (ou se force) */
  async function getToken(force) {
    var ss = await sb.auth.getSession(), s = ss.data && ss.data.session;
    if (!s) return null;
    if (force || (s.expires_at && s.expires_at * 1000 - Date.now() < 120000)) {
      var r = await sb.auth.refreshSession();
      if (r.data && r.data.session) s = r.data.session; else if (force) return null;
    }
    return s.access_token;
  }
  async function api(action, payload) {
    var body = JSON.stringify(Object.assign({ action: action }, payload)), r, tries = 0, tok;
    while (true) {
      tok = await getToken(tries > 0);
      if (!tok) { go('index.html'); throw new Error('Sessão expirada. Entre de novo.'); }
      r = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: body });
      if (r.status === 401 && tries === 0) { tries++; continue; }   /* tenta uma vez com a sessão renovada */
      break;
    }
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error(j.error || 'Erro no servidor (' + r.status + ').');
    return j;
  }

  /* ---------- telas do cliente ---------- */
  function viewList() {
    setBg(BG.list);
    var adm = S.me.role === 'admin';
    var h = '<div class="hero"><img src="assets/img/ws-logo.webp" alt="NESGREEN"><div><div class="eyebrow">NESGREEN / WORKSPACE</div><h1>' + (adm ? 'ÁLBUNS' : 'SEUS PROJETOS') + '</h1></div></div>';
    h += '<p class="sub">' + (adm ? 'Você vê todos os álbuns. Cada cliente vê só os que foram liberados para ele.' : 'Tudo o que o NESGREEN já preparou para você. Clique em um projeto para ouvir e baixar.') + '</p>';
    if (!S.albums.length) {
      h += '<div class="empty">' + (adm ? 'Nenhum álbum criado ainda. Abra o PAINEL ADMIN e clique em + NOVO ÁLBUM.' : 'Ainda não há projetos liberados para você. Quando o NESGREEN liberar um, ele aparece aqui.') + '</div>';
    } else {
      h += '<div class="grid">' + S.albums.map(function (al) {
        return '<button class="al" type="button" data-act="open" data-id="' + al.id + '">' + cover(al) + '<h3>' + esc(al.name) + '</h3><p>' + metaOf(al) + '</p></button>';
      }).join('') + '</div>';
    }
    app.innerHTML = h;
  }

  function viewAlbum(id) {
    var al = byId(id); if (!al) { S.view = { t: 'list' }; return viewList(); }
    setBg(BG.album);
    var h = '<button class="back" type="button" data-act="back">← VOLTAR AOS PROJETOS</button>';
    h += '<div class="head">' + cover(al) + '<div><div class="eyebrow">PROJETO</div><h1>' + esc(al.name) + '</h1><div class="meta">' + metaOf(al) + '</div>' +
         (al.tracks.length ? '<button class="btn" type="button" data-act="dlall" data-id="' + al.id + '">' + DL + ' BAIXAR TUDO</button>' : '') + '</div></div>';
    if (!al.tracks.length) h += '<div class="empty">Este projeto ainda não tem faixas.</div>';
    h += '<div class="tl">' + al.tracks.map(function (t, i) {
      return '<div class="tr" data-i="' + i + '"><button class="pb" type="button" data-act="play" data-id="' + al.id + '" data-i="' + i + '" aria-label="Tocar">' + PLAY + '</button>' +
             '<span class="tt">' + ('0' + (i + 1)).slice(-2) + ' · ' + esc(t.title) + '</span><span class="td">' + (t.duration_seconds ? fmt(t.duration_seconds) : '') + '</span>' +
             '<button class="dl" type="button" data-act="dl" data-id="' + al.id + '" data-i="' + i + '">' + DL + ' BAIXAR</button></div>';
    }).join('') + '</div>';
    app.innerHTML = h;
  }

  /* ---------- player ---------- */
  function paintRows() {
    var rows = app.querySelectorAll('.tr'), i, r, on, pb;
    for (i = 0; i < rows.length; i++) {
      r = rows[i]; pb = r.querySelector('.pb');
      on = S.cur && S.view.t === 'album' && S.view.id === S.cur.al && +r.getAttribute('data-i') === S.cur.i;
      r.classList.toggle('on', !!on);
      pb.innerHTML = (on && !au.paused) ? PAUSE : PLAY;
    }
    $('b-pb').innerHTML = (S.cur && !au.paused) ? PAUSE : PLAY;
  }
  function setBar() {
    var bar = $('bar');
    if (!S.cur) { bar.classList.remove('show'); return; }
    var al = byId(S.cur.al), t = al && al.tracks[S.cur.i]; if (!t) { bar.classList.remove('show'); return; }
    $('b-cv').outerHTML = cover(al).replace('class="cover', 'id="b-cv" class="cover');
    $('b-t').textContent = t.title; $('b-a').textContent = al.name.toUpperCase();
    bar.classList.add('show'); paintRows();
  }
  async function playTrack(albumId, i) {
    var al = byId(albumId), t = al && al.tracks[i]; if (!t) return;
    if (S.cur && S.cur.al === albumId && S.cur.i === i && au.src) { if (au.paused) au.play(); else au.pause(); return; }
    S.cur = { al: albumId, i: i }; setBar(); $('b-i').style.width = '0'; $('b-time').textContent = '0:00';
    var r = await sb.storage.from(BUCKET).createSignedUrl(t.file_path, 3600);
    if (r.error || !r.data) { toast('Não foi possível tocar esta faixa.'); return; }
    if (!S.cur || S.cur.al !== albumId || S.cur.i !== i) return;
    au.src = r.data.signedUrl;
    try { await au.play(); } catch (e) { toast('Toque no play para iniciar.'); }
    paintRows();
  }
  au.addEventListener('play', paintRows); au.addEventListener('pause', paintRows);
  au.addEventListener('timeupdate', function () {
    var d = au.duration || 0; $('b-i').style.width = d ? (au.currentTime / d * 100) + '%' : '0';
    $('b-time').textContent = fmt(au.currentTime) + (d ? ' / ' + fmt(d) : '');
  });
  au.addEventListener('ended', function () {
    if (!S.cur) return; var al = byId(S.cur.al);
    if (al && S.cur.i + 1 < al.tracks.length) { var n = S.cur.i + 1; S.cur = null; au.removeAttribute('src'); playTrack(al.id, n); } else paintRows();
  });
  au.addEventListener('error', function () { if (au.getAttribute('src')) toast('Erro ao carregar o áudio.'); });

  /* barra de progresso: toque ou arraste o dedo/mouse para escolher o minuto */
  (function () {
    var p = $('b-p'), drag = false;
    function seek(e) {
      if (!au.duration) return;
      var r = p.getBoundingClientRect();
      au.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * au.duration;
    }
    p.style.touchAction = 'none';
    p.addEventListener('pointerdown', function (e) { drag = true; p.setPointerCapture(e.pointerId); seek(e); });
    p.addEventListener('pointermove', function (e) { if (drag) seek(e); });
    p.addEventListener('pointerup', function () { drag = false; });
    p.addEventListener('pointercancel', function () { drag = false; });
  })();
  $('b-pb').addEventListener('click', function () { if (!S.cur || !au.src) return; if (au.paused) au.play(); else au.pause(); });

  /* ---------- baixar ---------- */
  /* nome do arquivo = só o título da música, do jeito que está no site (+ extensão) */
  function fname(t) { return (safe(t.title) || 'Faixa') + '.' + extOf(t.file_path); }

  /* salva um blob com o nome que a gente quiser (blob é do próprio site, então o navegador respeita o nome) */
  function saveBlob(blob, name) {
    var u = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = u; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
  }
  async function fetchTrack(t) {
    var r = await sb.storage.from(BUCKET).createSignedUrl(t.file_path, 600);
    if (r.error || !r.data) throw new Error('Não foi possível acessar a faixa.');
    var res = await fetch(r.data.signedUrl);
    if (!res.ok) throw new Error('Falha ao baixar a faixa.');
    return res.blob();
  }
  async function download(al, i) {
    var t = al.tracks[i];
    toast('Preparando o download…');
    try { saveBlob(await fetchTrack(t), fname(t)); return true; }
    catch (e) { toast('Não foi possível baixar esta faixa.'); return false; }
  }
  async function downloadAll(al) {
    if (!window.JSZip) { toast('Não foi possível carregar o compactador. Recarregue a página.'); return; }
    var btn = app.querySelector('[data-act="dlall"]'), zip = new JSZip(), n = al.tracks.length, used = {}, i, t, name, base, ext, k;
    if (btn) btn.disabled = true;
    try {
      for (i = 0; i < n; i++) {
        t = al.tracks[i];
        toast('Baixando faixa ' + (i + 1) + ' de ' + n + '…');
        name = fname(t);
        /* se duas faixas tiverem o mesmo título, a segunda vira "Título (2)" para não sobrescrever */
        if (used[name.toLowerCase()]) {
          ext = '.' + extOf(t.file_path); base = name.slice(0, -ext.length); k = 2;
          while (used[(base + ' (' + k + ')' + ext).toLowerCase()]) k++;
          name = base + ' (' + k + ')' + ext;
        }
        used[name.toLowerCase()] = true;
        zip.file(name, await fetchTrack(t));
      }
      toast('Montando o .zip…');
      var blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });   /* mp3/wav já são comprimidos: sem recompactar, fica rápido */
      saveBlob(blob, (safe(al.name) || 'Album') + '.zip');
      toast('Pronto! O .zip foi baixado.');
    } catch (e) { toast('Não foi possível baixar tudo. Tente de novo.'); }
    if (btn) btn.disabled = false;
  }

  /* ---------- conta ---------- */
  function viewAccount() {
    setBg(BG.account);
    app.innerHTML = '<div class="eyebrow">NESGREEN / WORKSPACE</div><h1>MINHA SENHA</h1>' +
      '<div class="panel" style="max-width:560px"><label class="f"><span>NOVA SENHA (mínimo 8 caracteres)</span><input type="password" id="a-p1" autocomplete="new-password"></label>' +
      '<label class="f"><span>REPITA A NOVA SENHA</span><input type="password" id="a-p2" autocomplete="new-password"></label>' +
      '<button class="btn" type="button" data-act="savepw">SALVAR SENHA</button><p class="status" id="a-st"></p></div>';
  }
  async function savePw() {
    var p1 = $('a-p1').value, p2 = $('a-p2').value, st = $('a-st'); st.className = 'status';
    if (p1.length < 8) { st.textContent = 'A senha precisa ter pelo menos 8 caracteres.'; st.classList.add('err'); return; }
    if (p1 !== p2) { st.textContent = 'As duas senhas não são iguais.'; st.classList.add('err'); return; }
    st.textContent = 'Salvando…';
    var r = await sb.auth.updateUser({ password: p1 });
    if (r.error) { st.textContent = msgOf(r.error); st.classList.add('err'); return; }
    $('a-p1').value = ''; $('a-p2').value = ''; st.textContent = 'Senha alterada.'; st.classList.add('ok');
  }

  /* ---------- painel admin ---------- */
  function viewAdmin() {
    setBg(BG.admin);
    var h = '<div class="eyebrow">NESGREEN / PAINEL ADMIN</div><h1>PAINEL</h1><p class="sub">Aqui só você entra. Crie projetos, suba as músicas e escolha quem vê o quê.</p>';
    h += '<div class="admin"><nav class="side"><button type="button" data-act="tab" data-t="albuns" class="' + (S.tab === 'albuns' ? 'on' : '') + '">ÁLBUNS</button>' +
         '<button type="button" data-act="tab" data-t="clientes" class="' + (S.tab === 'clientes' ? 'on' : '') + '">CLIENTES</button></nav><div id="panel"></div></div>';
    app.innerHTML = h;
    if (S.tab === 'albuns') { if (S.ed) drawEditor(); else drawAlbumsPanel(); } else drawClientsPanel();
  }
  function accessNames(albumId) {
    var ids = S.access.filter(function (x) { return x.album_id === albumId; }).map(function (x) { return x.user_id; });
    return S.clients.filter(function (c) { return ids.indexOf(c.id) > -1; }).map(function (c) { return c.username; });
  }
  function drawAlbumsPanel() {
    var h = '<div class="panel"><div class="ph"><h2>ÁLBUNS</h2><button class="btn sm" type="button" data-act="new">+ NOVO ÁLBUM</button></div>';
    if (!S.albums.length) h += '<div class="empty">Nenhum álbum ainda. Clique em + NOVO ÁLBUM para criar o primeiro.</div>';
    S.albums.forEach(function (al) {
      var names = accessNames(al.id);
      h += '<div class="row">' + cover(al) + '<div><b>' + esc(al.name) + '</b><small>' + metaOf(al) + '</small>' +
           '<div class="who2">' + (names.length ? names.map(function (n) { return '<span>' + esc(n) + '</span>'; }).join('') : '<small>Ninguém vê ainda</small>') + '</div></div>' +
           '<div class="acts"><button class="btn ghost sm" type="button" data-act="edit" data-id="' + al.id + '">EDITAR</button>' +
           '<button class="btn ghost sm" type="button" data-act="listen" data-id="' + al.id + '">OUVIR</button></div></div>';
    });
    $('panel').innerHTML = h + '</div>';
  }

  /* --- editor de álbum --- */
  function newEd(al) {
    if (!al) return { isNew: true, id: uuid(), name: '', coverFile: null, coverPreview: null, coverPath: null, tracks: [], removed: [], access: {}, saving: false };
    var acc = {}; S.access.forEach(function (x) { if (x.album_id === al.id) acc[x.user_id] = true; });
    return { isNew: false, id: al.id, name: al.name, coverFile: null, coverPreview: (al.cover_path && S.urls[al.cover_path]) || null, coverPath: al.cover_path,
             tracks: al.tracks.map(function (t) { return { id: t.id, title: t.title, path: t.file_path, dur: t.duration_seconds, file: null, mime: null }; }),
             removed: [], access: acc, saving: false };
  }
  function drawEditor() {
    var ed = S.ed;
    var h = '<div class="panel"><div class="ph"><h2>' + (ed.isNew ? 'NOVO ÁLBUM' : 'EDITAR ÁLBUM') + '</h2><button class="btn ghost sm" type="button" data-act="ed-cancel">CANCELAR</button></div>' +
      '<label class="f"><span>NOME DO ÁLBUM</span><input type="text" id="e-name" maxlength="120" value="' + esc(ed.name) + '" placeholder="Ex.: Abun Love Funk"></label>' +
      '<div class="f"><span>CAPA (qualquer imagem, ela é cortada em quadrado)</span><div id="e-cover-prev"></div>' +
      '<label class="drop dropzone" for="e-cover" id="e-cover-drop">Clique ou arraste a imagem da capa aqui (JPG, PNG ou WEBP)</label>' +
      '<input class="hidden" type="file" id="e-cover" accept="image/jpeg,image/png,image/webp"></div>' +
      '<div class="f"><span>QUEM PODE VER</span><div class="chk" id="e-who"></div></div>' +
      '<div class="f"><span>FAIXAS</span><label class="drop dropzone" for="e-files" id="e-files-drop">Clique ou arraste os áudios aqui (MP3, WAV, M4A, FLAC) · até 50 MB cada</label>' +
      '<input class="hidden" type="file" id="e-files" accept="audio/*,.mp3,.wav,.m4a,.aac,.flac,.ogg" multiple><div id="e-tracks"></div></div>' +
      '<div class="acts"><button class="btn" type="button" data-act="ed-save" id="e-save">SALVAR ÁLBUM</button>' +
      (ed.isNew ? '' : '<button class="btn red sm" type="button" data-act="ed-del" id="e-del">APAGAR ÁLBUM</button>') + '</div><p class="status" id="e-status"></p></div>';
    $('panel').innerHTML = h;
    drawCoverPrev(); drawWho(); drawTracks();
    wireDrop($('e-cover-drop'), function (fs) { setCover(fs[0]); }); wireDrop($('e-files-drop'), addFiles);
    $('e-cover').addEventListener('change', function () { if (this.files[0]) setCover(this.files[0]); this.value = ''; });
    $('e-files').addEventListener('change', function () { addFiles(this.files); this.value = ''; });
  }
  function wireDrop(el, fn) {
    ['dragenter', 'dragover'].forEach(function (n) { el.addEventListener(n, function (e) { e.preventDefault(); el.style.background = 'rgba(140,255,0,.1)'; }); });
    ['dragleave', 'drop'].forEach(function (n) { el.addEventListener(n, function (e) { e.preventDefault(); el.style.background = ''; }); });
    el.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files.length) fn(e.dataTransfer.files); });
  }
  function est(m, cls) { var s = $('e-status'); if (!s) return; s.className = 'status' + (cls ? ' ' + cls : ''); s.textContent = m; }
  function drawCoverPrev() {
    var p = $('e-cover-prev'); if (!p) return;
    p.innerHTML = S.ed.coverPreview ? '<div class="thumb" style="background-image:url(\'' + esc(S.ed.coverPreview) + '\')"></div>' : '';
  }
  function setCover(f) {
    if (!f || !/^image\/(jpeg|png|webp)$/.test(f.type)) { est('A capa precisa ser JPG, PNG ou WEBP.', 'err'); return; }
    if (S.ed.coverPreview && /^blob:/.test(S.ed.coverPreview)) URL.revokeObjectURL(S.ed.coverPreview);
    S.ed.coverFile = f; S.ed.coverPreview = URL.createObjectURL(f); est(''); drawCoverPrev();
  }
  function drawWho() {
    var w = $('e-who'); if (!w) return;
    if (!S.clients.length) { w.innerHTML = '<small style="color:#9a9a9a;letter-spacing:.1em">Nenhum cliente criado ainda. Crie na aba CLIENTES.</small>'; return; }
    w.innerHTML = S.clients.map(function (c) {
      return '<label class="' + (c.blocked ? 'dis' : '') + '"><input type="checkbox" data-who="' + c.id + '"' + (S.ed.access[c.id] ? ' checked' : '') + '> ' + esc(c.username) + (c.blocked ? ' (bloqueado)' : '') + '</label>';
    }).join('');
  }
  function drawTracks() {
    var t = $('e-tracks'); if (!t) return;
    t.innerHTML = S.ed.tracks.map(function (x, i) {
      return '<div class="etr"><em>' + ('0' + (i + 1)).slice(-2) + '</em><input type="text" maxlength="160" data-ti="' + i + '" value="' + esc(x.title) + '">' +
             '<span class="td td2">' + (x.file ? 'NOVA' : (x.dur ? fmt(x.dur) : '')) + '</span>' +
             '<span class="acts"><button class="mini" type="button" data-act="t-up" data-i="' + i + '" aria-label="Subir">↑</button><button class="mini" type="button" data-act="t-dn" data-i="' + i + '" aria-label="Descer">↓</button>' +
             '<button class="mini" type="button" data-act="t-rm" data-i="' + i + '" aria-label="Remover">×</button></span></div>';
    }).join('');
  }
  function mimeOf(f) {
    if (OK_AUDIO.indexOf(f.type) > -1) return f.type;
    return AUDIO_MIME[extOf(f.name)] || null;
  }
  function getDur(f) {
    return new Promise(function (res) {
      var a = new Audio(), u = URL.createObjectURL(f), done = function (v) { URL.revokeObjectURL(u); res(v); };
      a.preload = 'metadata'; a.onloadedmetadata = function () { done(isFinite(a.duration) ? Math.round(a.duration) : null); };
      a.onerror = function () { done(null); }; setTimeout(function () { done(null); }, 4000); a.src = u;
    });
  }
  async function addFiles(list) {
    var f, i, bad = [];
    for (i = 0; i < list.length; i++) {
      f = list[i];
      if (f.size > MAX) { bad.push(f.name + ' (passa de 50 MB)'); continue; }
      var mime = mimeOf(f);
      if (!mime) { bad.push(f.name + ' (formato não aceito)'); continue; }
      S.ed.tracks.push({ id: uuid(), title: f.name.replace(/\.[^.]+$/, '').slice(0, 160), path: null, dur: await getDur(f), file: f, mime: mime });
    }
    drawTracks();
    if (bad.length) est('Não adicionados: ' + bad.join('; ') + '.', 'err'); else est('');
  }
  function squareJpeg(file) {
    return new Promise(function (res, rej) {
      var img = new Image(), u = URL.createObjectURL(file);
      img.onload = function () {
        var s = Math.min(img.naturalWidth, img.naturalHeight), size = Math.min(1200, s), c = document.createElement('canvas');
        c.width = c.height = size;
        c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
        c.toBlob(function (b) { URL.revokeObjectURL(u); b ? res(b) : rej(new Error('Não foi possível ler a capa.')); }, 'image/jpeg', 0.88);
      };
      img.onerror = function () { URL.revokeObjectURL(u); rej(new Error('Não foi possível ler a imagem da capa.')); };
      img.src = u;
    });
  }
  function lock(on) { ['e-save', 'e-del'].forEach(function (id) { var b = $(id); if (b) b.disabled = on; }); }

  async function saveEd() {
    var ed = S.ed; if (!ed || ed.saving) return;
    var name = ($('e-name').value || '').trim();
    if (!name) { est('Dê um nome ao álbum.', 'err'); return; }
    ed.saving = true; ed.name = name; lock(true);
    try {
      var r, k, t, news;
      est('Salvando o álbum…');
      if (ed.isNew) { r = await sb.from('albums').insert({ id: ed.id, name: name }); if (r.error) throw r.error; ed.isNew = false; }
      else { r = await sb.from('albums').update({ name: name }).eq('id', ed.id); if (r.error) throw r.error; }

      if (ed.coverFile) {
        est('Enviando a capa…');
        var blob = await squareJpeg(ed.coverFile), cp = 'albums/' + ed.id + '/cover.jpg';
        r = await sb.storage.from(BUCKET).upload(cp, blob, { contentType: 'image/jpeg', upsert: true }); if (r.error) throw r.error;
        r = await sb.from('albums').update({ cover_path: cp }).eq('id', ed.id); if (r.error) throw r.error;
        ed.coverPath = cp; ed.coverFile = null;
      }
      if (ed.removed.length) {
        est('Removendo faixas…');
        await sb.storage.from(BUCKET).remove(ed.removed.map(function (x) { return x.path; }));
        r = await sb.from('tracks').delete().in('id', ed.removed.map(function (x) { return x.id; })); if (r.error) throw r.error;
        ed.removed = [];
      }
      news = ed.tracks.filter(function (x) { return x.file; });
      for (k = 0; k < news.length; k++) {
        t = news[k]; est('Enviando faixa ' + (k + 1) + ' de ' + news.length + ': ' + t.title + '…');
        var path = 'albums/' + ed.id + '/' + t.id + '.' + extOf(t.file.name);
        r = await sb.storage.from(BUCKET).upload(path, t.file, { contentType: t.mime, upsert: false }); if (r.error) throw r.error;
        t.path = path; t.file = null;
      }
      var rows = ed.tracks.filter(function (x) { return x.path; }).map(function (x, i) {
        return { id: x.id, album_id: ed.id, title: (x.title || 'Faixa').trim().slice(0, 160) || 'Faixa', file_path: x.path, duration_seconds: x.dur || null, position: i };
      });
      if (rows.length) { est('Salvando a lista de faixas…'); r = await sb.from('tracks').upsert(rows, { onConflict: 'id' }); if (r.error) throw r.error; }

      est('Salvando quem pode ver…');
      var want = Object.keys(ed.access).filter(function (u) { return ed.access[u]; });
      var cur = await sb.from('album_access').select('user_id').eq('album_id', ed.id); if (cur.error) throw cur.error;
      var have = (cur.data || []).map(function (x) { return x.user_id; });
      var add = want.filter(function (u) { return have.indexOf(u) < 0; }), rem = have.filter(function (u) { return want.indexOf(u) < 0; });
      if (rem.length) { r = await sb.from('album_access').delete().eq('album_id', ed.id).in('user_id', rem); if (r.error) throw r.error; }
      if (add.length) { r = await sb.from('album_access').insert(add.map(function (u) { return { album_id: ed.id, user_id: u }; })); if (r.error) throw r.error; }

      await loadAlbums(); await loadAdminData();
      S.ed = null; toast('Álbum salvo.'); render();
    } catch (e) { ed.saving = false; lock(false); est(msgOf(e), 'err'); }
  }
  async function deleteAlbum() {
    var ed = S.ed, b = $('e-del'); if (!ed || ed.saving) return;
    if (b.getAttribute('data-sure') !== '1') {
      b.setAttribute('data-sure', '1'); b.textContent = 'CLIQUE DE NOVO PARA CONFIRMAR';
      setTimeout(function () { var x = $('e-del'); if (x) { x.removeAttribute('data-sure'); x.textContent = 'APAGAR ÁLBUM'; } }, 4000); return;
    }
    ed.saving = true; lock(true); est('Apagando…');
    try {
      var l = await sb.storage.from(BUCKET).list('albums/' + ed.id, { limit: 1000 });
      var paths = (l.data || []).map(function (f) { return 'albums/' + ed.id + '/' + f.name; });
      if (paths.length) await sb.storage.from(BUCKET).remove(paths);
      var r = await sb.from('albums').delete().eq('id', ed.id); if (r.error) throw r.error;
      if (S.cur && S.cur.al === ed.id) { au.pause(); au.removeAttribute('src'); S.cur = null; }
      await loadAlbums(); await loadAdminData(); S.ed = null; toast('Álbum apagado.'); render();
    } catch (e) { ed.saving = false; lock(false); est(msgOf(e), 'err'); }
  }

  /* --- clientes --- */
  function genPass() {
    var chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', a = new Uint32Array(12), s = '', i;
    crypto.getRandomValues(a); for (i = 0; i < a.length; i++) s += chars[a[i] % chars.length]; return s;
  }
  function drawClientsPanel() {
    var h = '<div class="panel"><div class="ph"><h2>CLIENTES</h2></div>';
    if (S.created) {
      h += '<div class="created">LOGIN CRIADO. Envie para o cliente (a senha não aparece de novo):<br>USUÁRIO: <code>' + esc(S.created.username) + '</code> &nbsp; SENHA: <code>' + esc(S.created.password) + '</code><br>' +
           '<button class="btn ghost sm" type="button" data-act="created-ok" style="margin-top:10px">OK, JÁ COPIEI</button></div>';
    }
    h += '<div class="f"><span>NOVO CLIENTE</span><div class="inl" style="padding:0"><input type="text" id="n-user" maxlength="30" placeholder="usuário" autocapitalize="off" autocomplete="off" spellcheck="false">' +
         '<input type="text" id="n-pass" maxlength="72" placeholder="senha (mín. 8)" autocomplete="off" spellcheck="false">' +
         '<button class="btn ghost sm" type="button" data-act="genpass">GERAR SENHA</button><button class="btn sm" type="button" data-act="newclient" id="n-btn">CRIAR LOGIN</button></div><p class="status" id="n-st"></p></div>';
    if (!S.clients.length) h += '<div class="empty">Nenhum cliente ainda.</div>';
    S.clients.forEach(function (c) {
      var ids = S.access.filter(function (x) { return x.user_id === c.id; }).map(function (x) { return x.album_id; });
      var names = S.albums.filter(function (a) { return ids.indexOf(a.id) > -1; }).map(function (a) { return a.name; });
      h += '<div class="crow"><div><b>' + esc(c.username) + '</b>' + (c.blocked ? '<span class="badge2">BLOQUEADO</span>' : '') +
           '<small>' + names.length + (names.length === 1 ? ' álbum liberado' : ' álbuns liberados') + '</small>' +
           (names.length ? '<div class="who2">' + names.map(function (n) { return '<span>' + esc(n) + '</span>'; }).join('') + '</div>' : '') + '</div>' +
           '<div class="acts"><button class="btn ghost sm" type="button" data-act="c-pw" data-id="' + c.id + '">TROCAR SENHA</button>' +
           '<button class="btn ghost sm" type="button" data-act="c-block" data-id="' + c.id + '">' + (c.blocked ? 'DESBLOQUEAR' : 'BLOQUEAR') + '</button>' +
           '<button class="btn red sm" type="button" data-act="c-del" data-id="' + c.id + '">APAGAR</button></div>' +
           '<div class="inl' + (S.pwOpen === c.id ? '' : ' hidden') + '" id="pw-' + c.id + '"><input type="text" id="pwi-' + c.id + '" maxlength="72" placeholder="nova senha (mín. 8)" autocomplete="off" spellcheck="false">' +
           '<button class="btn ghost sm" type="button" data-act="c-gen" data-id="' + c.id + '">GERAR</button><button class="btn sm" type="button" data-act="c-pwsave" data-id="' + c.id + '">SALVAR</button></div></div>';
    });
    $('panel').innerHTML = h + '</div>';
  }
  function nst(m, cls) { var s = $('n-st'); if (s) { s.className = 'status' + (cls ? ' ' + cls : ''); s.textContent = m; } }
  async function createClient() {
    var u = ($('n-user').value || '').trim().toLowerCase(), p = $('n-pass').value, b = $('n-btn');
    if (!NES.validUser(u)) { nst('Usuário inválido. Use 3 a 30 caracteres: letras minúsculas, números, ponto, traço ou underline.', 'err'); return; }
    if (p.length < 8) { nst('A senha precisa ter pelo menos 8 caracteres.', 'err'); return; }
    b.disabled = true; nst('Criando…');
    try {
      await api('createClient', { username: u, password: p });
      S.created = { username: u, password: p }; await loadAdminData(); drawClientsPanel();
    } catch (e) { b.disabled = false; nst(msgOf(e), 'err'); }
  }
  async function clientAction(act, id, btn) {
    var c = S.clients.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    if (act === 'c-pw') { S.pwOpen = S.pwOpen === id ? null : id; drawClientsPanel(); return; }
    if (act === 'c-gen') { $('pwi-' + id).value = genPass(); return; }
    try {
      if (act === 'c-pwsave') {
        var p = $('pwi-' + id).value; if (p.length < 8) { toast('A senha precisa ter pelo menos 8 caracteres.'); return; }
        await api('setPassword', { userId: id, password: p }); S.pwOpen = null;
        S.created = { username: c.username, password: p }; drawClientsPanel(); toast('Senha trocada.'); return;
      }
      if (act === 'c-block') { await api('setBlocked', { userId: id, blocked: !c.blocked }); await loadAdminData(); drawClientsPanel(); toast(c.blocked ? 'Cliente desbloqueado.' : 'Cliente bloqueado.'); return; }
      if (act === 'c-del') {
        if (btn.getAttribute('data-sure') !== '1') {
          btn.setAttribute('data-sure', '1'); btn.textContent = 'CLIQUE DE NOVO PARA CONFIRMAR';
          setTimeout(function () { if (btn.isConnected) { btn.removeAttribute('data-sure'); btn.textContent = 'APAGAR'; } }, 4000); return;
        }
        await api('deleteClient', { userId: id }); await loadAdminData(); drawClientsPanel(); toast('Cliente apagado.');
      }
    } catch (e) { toast(msgOf(e)); }
  }

  /* ---------- cliques ---------- */
  app.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var a = b.getAttribute('data-act'), id = b.getAttribute('data-id'), i = +b.getAttribute('data-i');
    switch (a) {
      case 'open': S.view = { t: 'album', id: id }; render(); window.scrollTo(0, 0); break;
      case 'back': S.view = { t: 'list' }; render(); break;
      case 'play': playTrack(id, i); break;
      case 'dl': download(byId(id), i); break;
      case 'dlall': downloadAll(byId(id)); break;
      case 'savepw': savePw(); break;
      case 'tab': if (S.ed && S.ed.saving) return; S.tab = b.getAttribute('data-t'); S.ed = null; S.created = null; render(); break;
      case 'new': S.ed = newEd(null); drawEditor(); break;
      case 'edit': S.ed = newEd(byId(id)); drawEditor(); window.scrollTo(0, 0); break;
      case 'listen': S.mode = 'listen'; S.view = { t: 'album', id: id }; render(); window.scrollTo(0, 0); break;
      case 'ed-cancel': if (S.ed && S.ed.saving) return; S.ed = null; drawAlbumsPanel(); break;
      case 'ed-save': saveEd(); break;
      case 'ed-del': deleteAlbum(); break;
      case 't-up': if (i > 0) { var tu = S.ed.tracks; tu.splice(i - 1, 0, tu.splice(i, 1)[0]); drawTracks(); } break;
      case 't-dn': if (i < S.ed.tracks.length - 1) { var td = S.ed.tracks; td.splice(i + 1, 0, td.splice(i, 1)[0]); drawTracks(); } break;
      case 't-rm': var rm = S.ed.tracks.splice(i, 1)[0]; if (rm && rm.path) S.ed.removed.push({ id: rm.id, path: rm.path }); drawTracks(); break;
      case 'genpass': $('n-pass').value = genPass(); break;
      case 'newclient': createClient(); break;
      case 'created-ok': S.created = null; drawClientsPanel(); break;
      case 'c-pw': case 'c-gen': case 'c-pwsave': case 'c-block': case 'c-del': clientAction(a, id, b); break;
    }
  });
  app.addEventListener('input', function (e) {
    var t = e.target, ti = t.getAttribute && t.getAttribute('data-ti');
    if (ti !== null && ti !== undefined && S.ed && S.ed.tracks[+ti]) S.ed.tracks[+ti].title = t.value;
  });
  app.addEventListener('change', function (e) {
    var w = e.target.getAttribute && e.target.getAttribute('data-who');
    if (w && S.ed) S.ed.access[w] = e.target.checked;
  });
  window.addEventListener('beforeunload', function (e) { if (S.ed && S.ed.saving) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- cabeçalho ---------- */
  $('sw-c').addEventListener('click', function () { if (S.ed && S.ed.saving) return; S.mode = 'listen'; S.view = { t: 'list' }; render(); });
  $('sw-a').addEventListener('click', function () { if (S.ed && S.ed.saving) return; S.mode = 'admin'; S.view = { t: 'list' }; render(); });
  $('btn-pass').addEventListener('click', function () { S.view = { t: 'account' }; render(); });
  $('btn-out').addEventListener('click', async function () { au.pause(); await sb.auth.signOut(); go('index.html'); });

  function render() {
    if (S.view.t === 'account') viewAccount();
    else if (S.mode === 'admin') viewAdmin();
    else if (S.view.t === 'album') viewAlbum(S.view.id);
    else viewList();
    var adm = S.me.role === 'admin';
    $('sw').classList.toggle('hidden', !adm);
    $('sw-c').classList.toggle('on', S.mode === 'listen'); $('sw-a').classList.toggle('on', S.mode === 'admin');
    paintRows(); setBar();
  }

  /* ---------- entrada ---------- */
  (async function boot() {
    try {
      var ss = await sb.auth.getSession();
      if (!ss.data || !ss.data.session) { go('index.html'); return; }
      var uid = ss.data.session.user.id;
      var p = await sb.from('profiles').select('id,username,role,blocked').eq('id', uid).maybeSingle();
      if (p.error || !p.data || p.data.blocked) { await sb.auth.signOut(); go('index.html'); return; }
      S.me = p.data; $('me').textContent = S.me.username;
      sb.auth.onAuthStateChange(function (ev) { if (ev === 'SIGNED_OUT') go('index.html'); });
      await loadAlbums();
      if (S.me.role === 'admin') await loadAdminData();
      render(); bootEl.classList.add('off');
    } catch (e) {
      bootEl.textContent = 'NÃO FOI POSSÍVEL CARREGAR. RECARREGUE A PÁGINA.';
    }
  })();
})();
