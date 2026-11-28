// Função do Vercel: dados do perfil que valem em qualquer aparelho (precisa do Upstash Redis).
// Sempre exige perfil + senha corretos (cabeçalhos x-perfil e x-senha).
//   GET                   -> { dados }           configurações e histórico salvos do perfil
//   POST { dados: {...} } -> salva configurações e histórico
//   POST { foto: "data:image/jpeg;base64,..." | null } -> troca (ou remove) a foto do perfil
const { autenticar } = require("./_perfil");
const { redis, redisAtivo } = require("./_redis");

// campos do formulário que acompanham o perfil (os mesmos CAMPOS do index.html)
const CAMPOS = ["voz", "vel", "plat", "legpos", "estilo", "tema", "tom", "hist", "ytid", "ytpriv", "ytkids"];
const FOTO_OK = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_FOTO = 150000, MAX_DADOS = 200000;

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const perfil = autenticar(req);
  if (!perfil) return res.status(401).json({ erro: "perfil ou senha incorretos" });
  if (!redisAtivo()) return res.status(501).json({ erro: "banco de dados não configurado no Vercel (Upstash Redis)" });

  try {
    if (req.method === "GET") {
      const v = await redis(["GET", "dados:" + perfil.id]);
      return res.status(200).json({ dados: v ? JSON.parse(v) : null });
    }
    if (req.method !== "POST") return res.status(405).json({ erro: "use GET ou POST" });
    const b = req.body || {};

    if ("foto" in b) {
      if (b.foto === null) { await redis(["DEL", "foto:" + perfil.id]); return res.status(200).json({ ok: true }); }
      if (typeof b.foto !== "string" || b.foto.length > MAX_FOTO || !FOTO_OK.test(b.foto)) return res.status(400).json({ erro: "foto inválida (use JPG, PNG ou WebP pequeno)" });
      await redis(["SET", "foto:" + perfil.id, b.foto]);
      return res.status(200).json({ ok: true });
    }

    if (b.dados && typeof b.dados === "object") {
      const limpo = {};
      for (const k of CAMPOS) if (typeof b.dados[k] === "string") limpo[k] = b.dados[k];
      const txt = JSON.stringify(limpo);
      if (txt.length > MAX_DADOS) return res.status(413).json({ erro: "dados grandes demais (limpe o histórico de roteiros)" });
      await redis(["SET", "dados:" + perfil.id, txt]);
      return res.status(200).json({ ok: true });
    }
    res.status(400).json({ erro: "envie { foto } ou { dados }" });
  } catch (e) {
    console.error("conta", e.message);
    res.status(502).json({ erro: "falha ao falar com o banco de dados" });
  }
};
