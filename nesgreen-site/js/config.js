/* NESGREEN — configuração do Workspace (Supabase).
   A chave abaixo é a PÚBLICA (publishable): pode ficar no site e no GitHub.
   NUNCA coloque aqui a chave "secret" nem a "service_role". */
(function () {
  'use strict';
  var C = {
    URL: 'https://quyuscotbshzvcdvvgos.supabase.co',
    KEY: 'sb_publishable_2Kh1GHSsmUNF24eQg304BA_4zeWTMPm',
    /* O Supabase exige um e-mail por conta. O cliente só digita o usuário;
       o site monta "usuario@DOMAIN" por trás. Nenhum e-mail é enviado.
       Se mudar aqui, mude também INTERNAL_DOMAIN no Vercel. */
    DOMAIN: 'nesgreen.app'
  };
  C.validUser = function (u) { return /^[a-z0-9._-]{3,30}$/.test(u); };
  C.emailOf = function (u) { return String(u || '').trim().toLowerCase() + '@' + C.DOMAIN; };
  if (window.supabase && window.supabase.createClient) {
    C.sb = window.supabase.createClient(C.URL, C.KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });
  }
  window.NES = C;
})();
