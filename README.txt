COMO PUBLICAR NO VERCEL
1. Suba esta pasta num repositório do GitHub e importe no Vercel (ou use "vercel" na pasta).
2. Em Settings > Environment Variables, crie:
   FISH_API_KEY      = sua chave da Fish Audio
   ANTHROPIC_API_KEY = sua chave da API da Anthropic (console.anthropic.com)
   APP_SENHA         = uma senha sua (protege seus créditos)
3. Faça o deploy e abra o site. Digite a senha no campo "Acesso".

NOVO: ANIMAÇÃO 3D (seção 7 do site)
- Arquivos novos: three.min.js, anim3d.js, studio3d.js (na raiz) e api/roteiro3d.js.
- Não precisa de variável nova: usa a chave Gemini do perfil (roteiro) e a Fish Audio (voz), como o resto do site.
- Fluxo: Assunto > "Gerar roteiro 3D com IA" (ou "Carregar roteiro de exemplo") > ajustar cenas > "Gerar narração" > Prévia > "Gravar e baixar vídeo".
- A prévia funciona sem narração. A gravação roda em tempo real e usa a placa de vídeo (se travar, escolha 720 x 1280).
- Cada cena tem: câmera, foco/peça, ação, destaque (seta ou brilho), clima e peças trocadas na moto do herói.
