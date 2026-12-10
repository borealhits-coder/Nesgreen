/* NESGREEN — funções de administração (rodam no servidor do Vercel).
   Só o ADMIN logado consegue usar. A chave secreta fica nas variáveis de
   ambiente do Vercel (SUPABASE_SECRET_KEY), nunca no site nem no GitHub.

   Ações: createClient, setPassword, setBlocked, deleteClient */
const { createClient } = require('@supabase/supabase-js');

/* tira espaços e quebras de linha que às vezes entram ao copiar e colar no Vercel */
const clean = (v) => String(v || '').replace(/\s+/g, '');
const URL = clean(process.env.SUPABASE_URL);
const KEY = clean(process.env.SUPABASE_SECRET_KEY);
/* chave PÚBLICA (a mesma de js/config.js): usada só para conferir quem está logado */
const PUB = clean(process.env.SUPABASE_PUBLISHABLE_KEY) || 'sb_publishable_2Kh1GHSsmUNF24eQg304BA_4zeWTMPm';
const DOMAIN = (process.env.INTERNAL_DOMAIN || 'nesgreen.app').trim().toLowerCase();
const USER_RE = /^[a-z0-9._-]{3,30}$/;

function fail(res, status, error) {
  res.status(status).json({ error });
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return fail(res, 405, 'Método não permitido.');
  if (!URL || !KEY) return fail(res, 500, 'Servidor sem configuração: faltam SUPABASE_URL e SUPABASE_SECRET_KEY no Vercel.');

  if (/^sb_publishable_/.test(KEY) || /^eyJ/.test(KEY) && !/service_role/.test(Buffer.from(KEY.split('.')[1] || '', 'base64').toString())) {
    return fail(res, 500, 'A chave no Vercel (SUPABASE_SECRET_KEY) é a pública. Troque pela Secret key (começa com sb_secret_) e faça Redeploy.');
  }

  const sb = createClient(URL, KEY, { auth: { autoRefreshToken: false, persistSession: false } });

  /* 1. quem está chamando? */
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return fail(res, 401, 'Sessão expirada. Entre de novo.');
  const verifier = createClient(URL, PUB, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: ud, error: ue } = await verifier.auth.getUser(token);
  if (ue || !ud || !ud.user) return fail(res, 401, 'Sessão expirada. Entre de novo.');
  const me = ud.user;

  /* 2. é admin ativo? */
  const { data: prof, error: pe0 } = await sb.from('profiles').select('id,role,blocked').eq('id', me.id).maybeSingle();
  if (pe0) {
    console.error('profiles lookup failed:', pe0.code, String(pe0.message).replace(/sb_secret_\S+/g, '[chave]'));
    return fail(res, 500, 'O servidor não conseguiu ler o banco. Confira se SUPABASE_SECRET_KEY no Vercel é a Secret key (sb_secret_...), sem espaços, e faça Redeploy.');
  }
  if (!prof || prof.role !== 'admin' || prof.blocked) return fail(res, 403, 'Acesso negado: esta conta não é administradora.');

  const body = typeof req.body === 'string' ? safeJson(req.body) : (req.body || {});
  const action = body.action;

  try {
    /* ---------- criar cliente ---------- */
    if (action === 'createClient') {
      const username = String(body.username || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!USER_RE.test(username)) return fail(res, 400, 'Usuário inválido. Use 3 a 30 caracteres: letras minúsculas, números, ponto, traço ou underline.');
      if (password.length < 8 || password.length > 72) return fail(res, 400, 'A senha precisa ter de 8 a 72 caracteres.');

      const { data: dup } = await sb.from('profiles').select('id').eq('username', username).maybeSingle();
      if (dup) return fail(res, 409, 'Esse usuário já existe.');

      const { data: cu, error: ce } = await sb.auth.admin.createUser({
        email: username + '@' + DOMAIN, password, email_confirm: true
      });
      if (ce || !cu || !cu.user) {
        const m = (ce && ce.message) || '';
        if (/already|registered|exists/i.test(m)) return fail(res, 409, 'Esse usuário já existe.');
        return fail(res, 400, 'Não foi possível criar o login. ' + m);
      }
      const { error: pe } = await sb.from('profiles').insert({ id: cu.user.id, username, role: 'client' });
      if (pe) {
        await sb.auth.admin.deleteUser(cu.user.id);   // desfaz, para não sobrar conta sem perfil
        return fail(res, 500, 'Erro ao criar o perfil. Nada foi salvo.');
      }
      return res.status(200).json({ ok: true, id: cu.user.id, username });
    }

    /* as demais ações mexem num cliente existente */
    const targetId = String(body.userId || '');
    const { data: t } = await sb.from('profiles').select('id,username,role').eq('id', targetId).maybeSingle();
    if (!t) return fail(res, 404, 'Cliente não encontrado.');

    /* ---------- trocar senha ---------- */
    if (action === 'setPassword') {
      const password = String(body.password || '');
      if (password.length < 8 || password.length > 72) return fail(res, 400, 'A senha precisa ter de 8 a 72 caracteres.');
      if (t.role === 'admin' && t.id !== me.id) return fail(res, 403, 'Não é possível trocar a senha de outro administrador.');
      const { error } = await sb.auth.admin.updateUserById(t.id, { password });
      if (error) return fail(res, 400, 'Não foi possível trocar a senha. ' + error.message);
      return res.status(200).json({ ok: true });
    }

    /* ---------- bloquear / desbloquear ---------- */
    if (action === 'setBlocked') {
      if (t.role === 'admin') return fail(res, 403, 'Não é possível bloquear um administrador.');
      const blocked = !!body.blocked;
      const { error: be } = await sb.auth.admin.updateUserById(t.id, { ban_duration: blocked ? '876000h' : 'none' });
      if (be) return fail(res, 400, 'Não foi possível alterar o bloqueio. ' + be.message);
      const { error: pe } = await sb.from('profiles').update({ blocked }).eq('id', t.id);
      if (pe) return fail(res, 500, 'Erro ao salvar o bloqueio.');
      return res.status(200).json({ ok: true, blocked });
    }

    /* ---------- apagar cliente ---------- */
    if (action === 'deleteClient') {
      if (t.role === 'admin') return fail(res, 403, 'Não é possível apagar um administrador.');
      const { error } = await sb.auth.admin.deleteUser(t.id);
      if (error) return fail(res, 400, 'Não foi possível apagar. ' + error.message);
      return res.status(200).json({ ok: true });
    }

    return fail(res, 400, 'Ação desconhecida.');
  } catch (e) {
    return fail(res, 500, 'Erro inesperado no servidor.');
  }
};

function safeJson(s) { try { return JSON.parse(s); } catch (e) { return {}; } }
