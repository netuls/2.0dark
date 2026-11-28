// Função do Vercel: gera o roteiro de um vídeo em ANIMAÇÃO 3D (estilo "explicado com personagens low-poly").
// Cada frase vem com a direção de cena (câmera, peça em foco, ação, destaque, clima, peças trocadas).
// Usa a mesma chave Gemini do perfil (igual a /api/roteiro).
const MODELOS = [process.env.GEMINI_MODEL, "gemini-flash-latest", "gemini-flash-lite-latest", "gemini-2.5-flash", "gemini-2.5-flash-lite"].filter(Boolean);

// valores aceitos pelo motor 3D (anim3d.js -> Anim3D.OPCOES)
const CAM = ["geral", "lateral", "seguindo", "frente", "rosto", "closeup", "aereo"];
const ALVO = ["moto", "piloto", "suspensao", "corrente", "farol", "pneu", "painel"];
const ACAO = ["parado", "rodar", "pulo", "derrapar", "corrida", "chegada"];
const DEST = ["nenhum", "seta", "brilho"];
const CLIMA = ["dia", "noite"];
const MODS = ["suspensao", "corrente", "pneu"];
const PECAS = ["suspensao", "corrente", "farol", "pneu", "painel"];
const un = (v, lista, pad) => (lista.includes(String(v)) ? String(v) : pad);

// garante que a cena respeita as regras do motor, mesmo que a IA erre
function limparCena(c, i, n) {
  c = c && typeof c === "object" ? c : {};
  const cena = { cam: un(c.cam, CAM, "geral"), alvo: un(c.alvo, ALVO, "moto"), acao: un(c.acao, ACAO, "rodar"), dest: un(c.dest, DEST, "nenhum"), clima: un(c.clima, CLIMA, "dia"),
    mods: (Array.isArray(c.mods) ? c.mods : []).map(String).filter((x, k, a) => MODS.includes(x) && a.indexOf(x) === k) };
  if (cena.cam === "closeup" && !PECAS.includes(cena.alvo) && cena.alvo !== "piloto") cena.alvo = "moto";
  if (cena.dest === "brilho" && !PECAS.includes(cena.alvo)) cena.dest = cena.alvo === "piloto" ? "seta" : "nenhum";
  if (i === n - 1) cena.acao = "chegada";
  return cena;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ erro: "use POST" });
  const perfil = require("./_perfil").autenticar(req);
  if (!perfil) return res.status(401).json({ erro: "perfil ou senha incorretos" });
  if (!perfil.gemini) return res.status(500).json({ erro: "este perfil não tem chave do Gemini configurada" });

  const { assunto = "", duracao = 45, jaUsados = [] } = req.body || {};
  const dur = Math.min(Math.max(Number(duracao) || 45, 20), 60);
  const palavras = Math.round(dur * 2.7), minPal = Math.round(palavras * .88), maxPal = Math.round(palavras * 1.12);
  const nCenas = Math.round(dur / 2.9); // cortes rápidos: uma cena a cada ~3 s
  const usados = (Array.isArray(jaUsados) ? jaUsados : []).map(x => String(x).slice(0, 140)).filter(Boolean).slice(-100);
  const bloqueio = usados.length ? `\nJÁ PRODUZIDOS (não repita nada parecido):\n${usados.map(u => "- " + u).join("\n")}\n` : "";

  let prompt = `Você é roteirista de vídeos virais curtos em ANIMAÇÃO 3D low-poly, em português do Brasil (YouTube Shorts / TikTok / Reels).
O mundo do vídeo é fixo: uma pista de motocross. Dois personagens: o HERÓI (camisa azul, é quem narra e dono da moto azul) e o AMIGO RIVAL (camisa laranja, moto vermelha). As duas motos são elétricas e idênticas no começo.
Assunto: ${String(assunto).slice(0, 300) || "escolha um assunto de mecânica de moto de terra que surpreenda (por que uma moto idêntica perde de outra)"}
${bloqueio}
ESTRUTURA QUE FUNCIONA (copie o ritmo, não o texto):
1. GANCHO (cenas 1-3): uma afirmação do amigo ou um desafio que gera conflito imediato ("ele jura que a moto dele é mais rápida"). Já mostra as motos lado a lado e prova que são iguais.
2. Depois, 2 ou 3 CICLOS, cada um com: problema visível (a moto do herói perde ou falha) → causa técnica explicada em linguagem simples → peça trocada (cena de close na peça, com destaque) → resultado imediato na pista.
3. FINAL: o herói vence cruzando a linha de chegada (ação "chegada") e a última frase deixa uma ideia para comentar ou emenda com a primeira (loop).
- A explicação técnica tem que ser VERDADEIRA e simples (ex.: coroa traseira menor = mais velocidade final, menos aceleração; amortecedor curto estoura no salto; pneu liso patina na terra).
- Cada cena é UMA frase curta, 6 a 11 palavras, sem enrolação. Total de ${minPal} a ${maxPal} palavras (alvo ${palavras}) em ${nCenas} cenas (aceita ${nCenas - 2} a ${nCenas + 3}).
- Nenhuma saudação, "neste vídeo" ou apresentação. Primeira frase já é o conflito.

DIREÇÃO DE CENA (campo "cena" de cada frase). Use SOMENTE estes valores:
- cam: ${CAM.join(" | ")}  (geral = plano aberto; lateral/seguindo/frente = câmera acompanhando a moto; rosto = close no piloto; closeup = close numa peça, use junto com "alvo"; aereo = visão de cima)
- alvo: ${ALVO.join(" | ")}  (peça ou assunto em foco; para closeup use suspensao, corrente, farol, pneu ou painel)
- acao: ${ACAO.join(" | ")}  (parado = no grid de largada, só nas 3 primeiras cenas; rodar = pilotando; pulo = salto; derrapar = curva de lama; corrida = ultrapassagem; chegada = linha de chegada, só na última)
- dest: ${DEST.join(" | ")}  (seta = seta amarela apontando; brilho = contorno amarelo pulsando na peça do alvo; use quando a fala cita a peça)
- clima: dia | noite (use noite no máximo em 1 ou 2 cenas, se combinar)
- mods: lista das peças JÁ trocadas na moto do herói naquele momento: ${MODS.join(", ")}. Começa vazia e só acumula depois da frase que anuncia a troca (a troca aparece no close da peça com "mods" já incluindo a peça nova).
Regras de variedade: nunca repita a mesma combinação cam+acao em cenas seguidas; alterne plano aberto e close; suspensão combina com "pulo"; pneu combina com "derrapar"; coroa/corrente combina com "rodar" ou "corrida".

Responda APENAS com JSON, sem markdown:
{"titulo":"até 60 caracteres, gera curiosidade","assunto":"resumo em até 12 palavras","descricao":"1ª linha gancho, 2 frases, pergunta para comentar e 5 a 8 hashtags incluindo #shorts","paragrafos":[{"texto":"...","cena":{"cam":"...","alvo":"...","acao":"...","dest":"...","clima":"dia","mods":[]}}]}`;

  const chamar = (modelo, thinking) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
    method: "POST", signal: AbortSignal.timeout(20000),
    headers: { "x-goog-api-key": perfil.gemini, "content-type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", maxOutputTokens: 6000, ...(thinking ? { thinkingConfig: { thinkingLevel: "low" } } : {}) } })
  });
  const falhas = [], inicio = Date.now(), esperar = ms => new Promise(r => setTimeout(r, ms));
  for (const modelo of MODELOS) {
    for (let tentativa = 1; tentativa <= 2; tentativa++) {
      if (Date.now() - inicio > 48000) break;
      try {
        let r = await chamar(modelo, true);
        if (r.status === 400) r = await chamar(modelo, false);
        if (!r.ok) {
          console.error("Gemini", modelo, r.status, await r.text()); falhas.push(modelo + ": " + r.status);
          if (r.status === 429 || r.status === 403 || r.status === 401) return res.status(502).json({ erro: "Gemini recusou (" + r.status + "): limite grátis atingido ou chave inválida. Espere 1 minuto e tente de novo." });
          if (r.status === 503 && tentativa === 1) { await esperar(2000); continue; }
          break;
        }
        const d = await r.json();
        const txt = (d.candidates?.[0]?.content?.parts || []).map(c => c.text || "").join("");
        const json = JSON.parse(txt.slice(txt.indexOf("{"), txt.lastIndexOf("}") + 1));
        const pars = (json.paragrafos || []).filter(p => p && String(p.texto || "").trim());
        if (pars.length < 4) throw new Error("poucas cenas");
        const total = pars.reduce((n, p) => n + String(p.texto).trim().split(/\s+/).length, 0);
        if (total < minPal * .8 && tentativa === 1) { prompt += `\nATENÇÃO: sua resposta anterior tinha só ${total} palavras. Reescreva com ${minPal} a ${maxPal} palavras e ${nCenas} cenas.`; continue; }
        json.paragrafos = pars.map((p, i) => ({ texto: String(p.texto).trim(), cena: limparCena(p.cena, i, pars.length) }));
        return res.status(200).json(json);
      } catch (e) {
        console.error("Gemini", modelo, e.name, e.message);
        falhas.push(modelo + ": " + (e.name === "TimeoutError" ? "sem resposta" : "resposta inválida"));
        break;
      }
    }
  }
  res.status(502).json({ erro: "O Gemini está sobrecarregado agora (" + falhas.join(" | ") + "). Tente de novo em 1 minuto." });
};
