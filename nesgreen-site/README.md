# NESGREEN — Press Kit 2027

Site estático (HTML + CSS + JS, sem build). Abra o `index.html` no navegador
ou suba a pasta inteira em qualquer hospedagem (Netlify, Vercel, GitHub Pages...).
A fonte JetBrains Mono vem do Google Fonts, então precisa de internet.

## Estrutura
- `index.html` — primeira dobra (hero), seções e lightbox do Mídia Kit
- `css/style.css` — estilos e animações
- `js/main.js` — menu ativo, entrada das fotos e lightbox
- `assets/img/` — camadas do hero (fundo, personagem, logo flutuante, ícones, etc.)
- `assets/media/` — fotos do Mídia Kit (`foto-01.jpg` ... em alta, `thumbs/` em miniatura)

## O que ainda precisa ser preenchido
- **Redes sociais:** em `index.html`, procure `data-social=` e troque o `href="#"`
  de cada ícone (Spotify, YouTube, Instagram, SoundCloud, TikTok).
- **Botão de play / "VEJA SOBRE":** hoje só rola para a seção Sobre.
- **Seções Sobre, Música, Workspace e Contato:** estão como placeholder.

## Adicionar fotos no Mídia Kit
1. Coloque a foto grande em `assets/media/foto-06.jpg` e uma miniatura (~900px) em `assets/media/thumbs/foto-06.jpg`.
2. Copie um bloco `<button class="mk-item">...</button>` dentro de `.mk-grid` e ajuste os caminhos, `width`/`height` e o `alt`.
O lightbox (setas, ESC, swipe e botão BAIXAR) pega as fotos novas automaticamente.

## Observação sobre o hero
O fundo, o personagem e a logo foram extraídos da imagem de referência (mockup achatado).
Se você tiver os PNGs originais com fundo transparente, é só substituir os arquivos em
`assets/img/` (mantendo as proporções) que o resultado fica ainda mais limpo.
