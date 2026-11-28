// Ajudante compartilhado (o "_" no começo faz o Vercel NÃO expor este arquivo como rota).
// Lê os perfis da variável de ambiente PERFIS (JSON) e confere perfil + senha.
//
// PERFIS = {
//   "darknetin": { "nome": "Darknetin", "senha": "senha-dele", "gemini": "AIza...", "cor": "#d4d4d8" },
//   "maria":     { "nome": "Maria",     "senha": "senha-dela", "gemini": "AIza...", "cor": "#4f8cff" }
// }
//
// Se PERFIS não existir, funciona como antes: um perfil único usando APP_SENHA e GEMINI_API_KEY.
const crypto = require("crypto");

// Texto de aviso se a variável PERFIS existe mas não deu para ler (JSON errado); senão "".
function avisoConfig() {
  if (!process.env.PERFIS) return "";
  try {
    const j = JSON.parse(process.env.PERFIS);
    if (!j || typeof j !== "object" || !Object.keys(j).length) return "A variável PERFIS está vazia.";
    const ruins = Object.keys(j).filter(id => !/^[a-z0-9_-]{1,30}$/i.test(id));
    return ruins.length ? "Id de perfil inválido: " + ruins.join(", ") + " (use só letras, números, - e _)." : "";
  } catch (e) { return "A variável PERFIS não é um JSON válido (confira aspas e vírgulas): " + e.message; }
}

function perfis() {
  try {
    const j = JSON.parse(process.env.PERFIS || "");
    const lista = Object.entries(j).map(([id, p]) => ({
      id, nome: String(p.nome || id), senha: String(p.senha || ""), gemini: String(p.gemini || ""), cor: String(p.cor || "#d4d4d8")
    })).filter(p => /^[a-z0-9_-]{1,30}$/i.test(p.id));
    if (lista.length) return lista;
  } catch {}
  return [{ id: "padrao", nome: "Estúdio", senha: process.env.APP_SENHA || "", gemini: process.env.GEMINI_API_KEY || "", cor: "#d4d4d8" }];
}

// compara sem vazar informação pelo tempo de resposta
const igual = (a, b) => {
  const h = x => crypto.createHash("sha256").update(String(x)).digest();
  return crypto.timingSafeEqual(h(a), h(b));
};

// Devolve o perfil (com a chave Gemini dele) se perfil + senha estiverem certos; senão null.
function autenticar(req) {
  const id = String(req.headers["x-perfil"] || "");
  const p = perfis().find(x => x.id === id) || (perfis().length === 1 && !id ? perfis()[0] : null);
  if (!p) return null;
  if (p.senha && !igual(req.headers["x-senha"] || "", p.senha)) return null;
  return p;
}

module.exports = { perfis, autenticar, igual, avisoConfig };
