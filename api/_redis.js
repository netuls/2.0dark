// Ajudante: fala com o Upstash Redis pela API REST (sem instalar nada).
// A integração do Upstash na Vercel cria KV_REST_API_URL e KV_REST_API_TOKEN
// (ou UPSTASH_REDIS_REST_URL e UPSTASH_REDIS_REST_TOKEN, com ou sem prefixo); aceitamos todos.
// O Vercel deixa escolher um prefixo para as variáveis (ex.: STORAGE_KV_REST_API_URL), então procuramos pelo final do nome.
const achar = nomes => {
  for (const nome of nomes) {
    const k = Object.keys(process.env).find(n => process.env[n] && (n === nome || n.endsWith("_" + nome)));
    if (k) return process.env[k];
  }
  return "";
};
const url = () => achar(["UPSTASH_REDIS_REST_URL", "KV_REST_API_URL"]);
const token = () => achar(["UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_TOKEN"]); // o token "READ_ONLY" não serve para gravar

const redisAtivo = () => !!(url() && token());

// Ex.: await redis(["SET", "chave", "valor"]) / await redis(["GET", "chave"])
async function redis(comando) {
  const r = await fetch(url(), {
    method: "POST", signal: AbortSignal.timeout(8000),
    headers: { Authorization: "Bearer " + token(), "Content-Type": "application/json" },
    body: JSON.stringify(comando)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error || "Redis respondeu " + r.status);
  return j.result;
}

module.exports = { redis, redisAtivo };
