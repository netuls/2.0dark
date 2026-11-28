// Função do Vercel: tela "Quem está usando?".
// GET  -> lista os perfis (id, nome, cor, foto e se tem senha; nunca a senha nem a chave).
// POST -> { perfil, senha } confere a senha do perfil.
const { perfis, igual, avisoConfig } = require("./_perfil");
const { redis, redisAtivo } = require("./_redis");
const esperar = ms => new Promise(r => setTimeout(r, ms));

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const lista = perfis();
  if (req.method === "GET") {
    let fotos = [], banco = redisAtivo();
    if (banco) { try { fotos = await redis(["MGET", ...lista.map(p => "foto:" + p.id)]); } catch (e) { console.error("fotos", e.message); } }
    return res.status(200).json({ aviso: avisoConfig(), banco, perfis: lista.map((p, i) => ({ id: p.id, nome: p.nome, cor: p.cor, comSenha: !!p.senha, foto: (fotos && fotos[i]) || null })) });
  }
  if (req.method !== "POST") return res.status(405).json({ erro: "use GET ou POST" });
  const { perfil = "", senha = "" } = req.body || {};
  const p = lista.find(x => x.id === String(perfil));
  if (!p || (p.senha && !igual(senha, p.senha))) { await esperar(800); return res.status(401).json({ erro: "senha incorreta" }); } // atraso dificulta tentativa e erro
  res.status(200).json({ ok: true, nome: p.nome });
};
