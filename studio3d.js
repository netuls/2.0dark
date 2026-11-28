/* studio3d.js — seção "Animação 3D" do Estúdio de Shorts.
   Reaproveita do index.html: $, AUTH, lerHist, store, agendarSync, e os campos voz, vel, mus, desc, titulo.
   O desenho 3D vem de anim3d.js (Anim3D.render). */
(function () {
'use strict';
const GAP3 = .06; // respiro entre cenas (cortes rápidos, como nos vídeos virais)
let S3 = [], AC3 = null, pronto = false, glc = null, out = null, g3 = null, W3 = 1080, H3 = 1920, descGerada = '';
const say3 = t => { $('a3msg').textContent = t; };
const EXEMPLO = {
  titulo: 'Duas motos iguais. Só uma vence.',
  descricao: 'Ele jurou que a moto dele era mais rápida. As duas eram idênticas. Qual peça você trocaria primeiro? #shorts #motocross #moto #mecânica #animação3d #curiosidades',
  paragrafos: [
    ['Meu amigo jura que a moto dele é mais rápida.', { cam: 'geral', acao: 'parado', alvo: 'moto', dest: 'nenhum' }],
    ['Só que as duas são exatamente iguais.', { cam: 'closeup', alvo: 'moto', acao: 'parado', dest: 'nenhum' }],
    ['Mesmo motor, mesma bateria, até o farol.', { cam: 'closeup', alvo: 'farol', acao: 'parado', dest: 'seta' }],
    ['Então só tem um jeito de resolver: corrida.', { cam: 'rosto', acao: 'parado', alvo: 'piloto', dest: 'nenhum' }],
    ['Na largada, ele já abre vantagem.', { cam: 'seguindo', acao: 'rodar', alvo: 'moto', dest: 'nenhum' }],
    ['No primeiro salto, a minha suspensão cede toda.', { cam: 'lateral', acao: 'pulo', alvo: 'moto', dest: 'nenhum' }],
    ['A mola chega no limite e a moto bate seco.', { cam: 'closeup', alvo: 'suspensao', acao: 'pulo', dest: 'brilho' }],
    ['Troquei por uma suspensão com muito mais curso.', { cam: 'closeup', alvo: 'suspensao', acao: 'rodar', dest: 'seta', mods: ['suspensao'] }],
    ['Agora ela absorve o impacto e segue firme.', { cam: 'lateral', acao: 'pulo', alvo: 'moto', dest: 'nenhum', mods: ['suspensao'] }],
    ['Mas na reta, ele ainda foge de mim.', { cam: 'frente', acao: 'rodar', alvo: 'moto', dest: 'nenhum', mods: ['suspensao'] }],
    ['Coroa grande dá força, mas limita a velocidade final.', { cam: 'closeup', alvo: 'corrente', acao: 'rodar', dest: 'brilho', mods: ['suspensao'] }],
    ['Com uma coroa menor, a roda gira mais com o mesmo motor.', { cam: 'closeup', alvo: 'corrente', acao: 'rodar', dest: 'seta', mods: ['suspensao', 'corrente'] }],
    ['Só que na curva de lama, o pneu liso patina.', { cam: 'lateral', acao: 'derrapar', alvo: 'moto', dest: 'nenhum', mods: ['suspensao', 'corrente'] }],
    ['Pneu de asfalto não agarra na terra.', { cam: 'closeup', alvo: 'pneu', acao: 'derrapar', dest: 'brilho', mods: ['suspensao', 'corrente'] }],
    ['Troquei por um pneu de garras, feito para terra.', { cam: 'closeup', alvo: 'pneu', acao: 'rodar', dest: 'seta', mods: ['suspensao', 'corrente', 'pneu'] }],
    ['Agora cada curva vira uma ultrapassagem.', { cam: 'aereo', acao: 'corrida', alvo: 'moto', dest: 'nenhum', mods: ['suspensao', 'corrente', 'pneu'] }],
    ['E eu cruzo a linha de chegada na frente.', { cam: 'frente', acao: 'chegada', alvo: 'moto', dest: 'nenhum', mods: ['suspensao', 'corrente', 'pneu'] }],
    ['Mesma moto. A diferença está no que você ajusta.', { cam: 'geral', acao: 'chegada', alvo: 'moto', dest: 'nenhum', mods: ['suspensao', 'corrente', 'pneu'] }]
  ].map(([texto, c]) => ({ texto, cena: Object.assign({ cam: 'geral', alvo: 'moto', acao: 'rodar', dest: 'nenhum', clima: 'dia', mods: [] }, c) }))
};
const palavras = t => String(t || '').trim().split(/\s+/).filter(Boolean);
const durEst = p => Math.max(1.5, palavras(p.texto).length / (2.7 * ((+$('vel').value || 1.05) / 1.05)) + .25);
const durCena = p => p.buf ? p.dur : durEst(p);
const total3 = () => S3.reduce((s, p) => s + durCena(p), 0);

function estim3() {
  const w = S3.reduce((n, p) => n + palavras(p.texto).length, 0), alvo = +$('a3dur').value;
  $('a3estim').textContent = S3.length ? `${S3.length} cenas, ${w} palavras, cerca de ${Math.round(total3())} s (meta ${alvo} s).` + (total3() > 61 ? ' Passou de 60 s: corte cenas para caber em um Short.' : '') : '';
}
function sel(opcoes, valor, onchg, titulo) {
  const s = document.createElement('select'); s.title = titulo; s.setAttribute('aria-label', titulo);
  Object.entries(opcoes).forEach(([k, v]) => { const o = document.createElement('option'); o.value = k; o.textContent = v; s.append(o); });
  s.value = valor; s.onchange = () => onchg(s.value); return s;
}
function render3() {
  const L = $('a3lista'); L.innerHTML = '';
  const O = Anim3D.OPCOES;
  S3.forEach((p, i) => {
    const row = document.createElement('div'); row.className = 'par3';
    const n = document.createElement('div'); n.className = 'n3'; n.textContent = i + 1;
    const col = document.createElement('div');
    const ta = document.createElement('textarea'); ta.value = p.texto; ta.rows = 2; ta.setAttribute('aria-label', 'Texto da cena ' + (i + 1));
    ta.oninput = () => { p.texto = ta.value; p.buf = null; estim3(); };
    const sels = document.createElement('div'); sels.className = 'sel3';
    const mk = (campo, titulo) => sel(O[campo], p.cena[campo], v => { p.cena[campo] = v; }, titulo);
    sels.append(mk('cam', 'Câmera'), mk('alvo', 'Foco / peça'), mk('acao', 'Ação'), mk('dest', 'Destaque'), mk('clima', 'Clima'));
    [['suspensao', 'Susp.'], ['corrente', 'Coroa'], ['pneu', 'Pneu']].forEach(([k, rot]) => {
      const lb = document.createElement('label'); lb.className = 'mod3'; lb.title = 'Peça nova instalada na moto do herói nesta cena';
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = (p.cena.mods || []).includes(k);
      cb.onchange = () => { const s = new Set(p.cena.mods || []); cb.checked ? s.add(k) : s.delete(k); p.cena.mods = [...s]; };
      lb.append(cb, ' ' + rot); sels.append(lb);
    });
    const bs = document.createElement('div'); bs.className = 'bar'; bs.style.margin = '6px 0 0';
    const bt = (rot, fn, tt) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'sec'; b.style.padding = '4px 10px'; b.textContent = rot; b.title = tt; b.onclick = fn; return b; };
    bs.append(bt('Ver esta cena', () => verCena(i), 'Mostra só esta cena na prévia'), bt('↑', () => { if (i) { [S3[i - 1], S3[i]] = [S3[i], S3[i - 1]]; render3(); } }, 'Subir'), bt('↓', () => { if (i < S3.length - 1) { [S3[i + 1], S3[i]] = [S3[i], S3[i + 1]]; render3(); } }, 'Descer'), bt('Remover', () => { S3.splice(i, 1); render3(); }, 'Remover cena'));
    col.append(ta, sels, bs); row.append(n, col); L.append(row);
  });
  estim3(); habilitar();
}
function habilitar() { $('a3Prev').disabled = $('a3Rec').disabled = !S3.length; }
function carregar(json) {
  S3 = json.paragrafos.map(p => ({ texto: p.texto, cena: Object.assign({ cam: 'geral', alvo: 'moto', acao: 'rodar', dest: 'nenhum', clima: 'dia', mods: [] }, p.cena), buf: null }));
  $('a3titulo').value = json.titulo || ''; descGerada = json.descricao || ''; render3();
}

// ---------- geração do roteiro ----------
$('a3Gerar').onclick = async () => {
  const b = $('a3Gerar'); b.disabled = true; say3('Escrevendo o roteiro 3D...');
  try {
    const r = await fetch('/api/roteiro3d', { method: 'POST', headers: AUTH(), body: JSON.stringify({ assunto: $('a3tema').value, duracao: +$('a3dur').value, jaUsados: lerHist() }) });
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.erro || r.status);
    carregar(d);
    $('hist').value = lerHist().concat(`${d.titulo || ''} — ${d.assunto || ''}`).join('\n'); store('ed_hist', $('hist').value); agendarSync();
    say3('Roteiro pronto. Ajuste o texto e a direção de cada cena se quiser, depois gere a narração.');
  } catch (e) { say3('Erro: ' + e.message); }
  b.disabled = false;
};
$('a3Exemplo').onclick = () => { carregar(EXEMPLO); $('a3tema').value = $('a3tema').value || 'duas motos iguais, só uma vence'; say3('Roteiro de exemplo carregado. Você pode ver a prévia agora mesmo, sem narração.'); };
$('a3Add').onclick = () => { S3.push({ texto: '', cena: { cam: 'geral', alvo: 'moto', acao: 'rodar', dest: 'nenhum', clima: 'dia', mods: [] }, buf: null }); render3(); };
$('a3dur').onchange = estim3; $('vel').addEventListener('input', estim3);

// ---------- narração ----------
// Acha onde a fala começa e termina dentro do áudio (corta silêncio inicial e final = cortes mais secos).
function trechoFala(buf) {
  const d = buf.getChannelData(0), bloco = Math.max(1, Math.floor(buf.sampleRate / 200)); let a = -1, z = -1;
  for (let i = 0; i < d.length; i += bloco) { let s = 0; const f = Math.min(d.length, i + bloco); for (let k = i; k < f; k++) s += d[k] * d[k]; if (Math.sqrt(s / (f - i)) > .012) { if (a < 0) a = i; z = f; } }
  if (a < 0) return [0, buf.duration];
  return [Math.max(0, a / buf.sampleRate - .04), Math.min(buf.duration, z / buf.sampleRate + .09)];
}
function temporizar(p) { // distribui as palavras da frase pelo tempo da fala
  const ws = palavras(p.texto), pesos = ws.map(w => w.replace(/[^\p{L}\p{N}]/gu, '').length + 1.5 + (/[.,;:!?…]$/.test(w) ? 2.5 : 0)), soma = pesos.reduce((a, b) => a + b, 0), span = p.a1 - p.a0;
  let t = 0; p.words = ws.map((w, i) => { const t0 = t; t += pesos[i] / soma * span; return { w, t0, t1: t }; });
}
$('a3Nar').onclick = async () => {
  const b = $('a3Nar');
  if (!S3.length || S3.some(p => !p.texto.trim())) return say3('Preencha o texto de todas as cenas.');
  if (!/^[a-f0-9]{32}$/.test($('voz').value.trim())) return say3('Cole o ID da voz na seção 4 (32 caracteres).');
  b.disabled = true; AC3 = AC3 || new AudioContext();
  try {
    for (let i = 0; i < S3.length; i++) {
      const p = S3[i]; if (p.buf) continue; say3(`Narrando ${i + 1} de ${S3.length}...`);
      const r = await fetch('/api/narrar', { method: 'POST', headers: AUTH(), body: JSON.stringify({ texto: p.texto.trim(), voz: $('voz').value.trim(), velocidade: +$('vel').value }) });
      if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.erro || r.status); }
      p.buf = await AC3.decodeAudioData(await r.arrayBuffer()); [p.a0, p.a1] = trechoFala(p.buf); p.dur = p.a1 - p.a0 + GAP3; temporizar(p);
    }
    say3(`Narração pronta: o vídeo vai ter ${Math.round(total3())} s.`); estim3();
  } catch (e) { say3('Erro: ' + e.message); }
  b.disabled = false;
};

// ---------- desenho (3D + legenda) ----------
function ensure3D() {
  if (!window.THREE || !window.Anim3D) throw new Error('não carreguei o motor 3D (arquivos three.min.js e anim3d.js precisam estar na raiz do site)');
  const q = $('a3q').value === '720', w = q ? 720 : 1080, h = q ? 1280 : 1920;
  if (!pronto) {
    glc = document.createElement('canvas'); glc.width = w; glc.height = h;
    try { Anim3D.init(glc, w, h); } catch (e) { throw new Error('seu navegador não conseguiu iniciar o 3D (WebGL): ' + e.message); }
    out = $('a3cv'); g3 = out.getContext('2d'); pronto = true;
  } else if (w !== W3) { glc.width = w; glc.height = h; Anim3D.resize(w, h); }
  W3 = w; H3 = h; out.width = w; out.height = h;
}
function quebrar(t, max) { const ws = t.split(' '), ls = []; let l = ''; for (const x of ws) { const n = l ? l + ' ' + x : x; if (g3.measureText(n).width > max && l) { ls.push(l); l = x; } else l = n; } if (l) ls.push(l); return ls; }
function legenda(p, lt) {
  const modo = $('a3leg').value; if (modo === 'off' || !p.texto.trim()) return;
  const k = W3 / 1080, y = H3 * (+$('a3pos').value || .5);
  g3.textAlign = 'center'; g3.textBaseline = 'middle'; g3.lineJoin = 'round';
  if (modo === 'palavra') {
    const ws = p.words || (() => { const a = palavras(p.texto), d = durCena(p) - GAP3; return a.map((w, i) => ({ w, t0: i * d / a.length, t1: (i + 1) * d / a.length })); })();
    let cur = ws[0]; for (const w of ws) if (lt >= w.t0) cur = w; if (!cur) return;
    const pop = Math.min(1, Math.max(0, (lt - cur.t0) / .1)), sc = 1 + .28 * Math.pow(1 - pop, 2), txt = cur.w.replace(/[.,;:!?…]+$/, '').toLowerCase();
    g3.save(); g3.translate(W3 / 2, y); g3.scale(sc, sc); g3.font = `900 ${Math.round(112 * k)}px "Arial Black", Impact, system-ui, sans-serif`;
    g3.lineWidth = 20 * k; g3.strokeStyle = '#000'; g3.shadowColor = 'rgba(0,0,0,.45)'; g3.shadowBlur = 18 * k; g3.shadowOffsetY = 6 * k; g3.strokeText(txt, 0, 0); g3.shadowColor = 'transparent'; g3.fillStyle = '#fff'; g3.fillText(txt, 0, 0); g3.restore();
  } else {
    g3.font = `800 ${Math.round(68 * k)}px system-ui, Arial, sans-serif`; g3.lineWidth = 14 * k;
    const ls = quebrar(p.texto, W3 - 220 * k); ls.forEach((l, n) => { const yy = y + (n - (ls.length - 1) / 2) * 84 * k; g3.strokeStyle = '#000'; g3.strokeText(l, W3 / 2, yy); g3.fillStyle = '#fff'; g3.fillText(l, W3 / 2, yy); });
  }
}
function cenaEm(t) { let st = 0, i = 0; for (; i < S3.length - 1; i++) { const d = durCena(S3[i]); if (t < st + d) break; st += d; } return [i, t - st]; }
function desenhar(t) {
  const [i, lt] = cenaEm(t), p = S3[i], d = durCena(p);
  Anim3D.render(p.cena, Math.min(lt, d), d, i + idxBase); g3.drawImage(glc, 0, 0, W3, H3); legenda(p, lt);
}

// ---------- prévia e gravação ----------
let rodando = false, idxBase = 0;
async function tocar3(rec, soUma) {
  ensure3D(); AC3 = AC3 || new AudioContext(); await AC3.resume();
  const lista = soUma != null ? [S3[soUma]] : S3, saved = S3; idxBase = soUma != null ? soUma : 0; if (soUma != null) S3 = lista;
  try {
    let musBuf = null; if ($('mus').files[0]) musBuf = await AC3.decodeAudioData(await $('mus').files[0].arrayBuffer());
    const dest = AC3.createMediaStreamDestination(), T = total3(), t0 = AC3.currentTime + .3, saida = rec ? dest : AC3.destination;
    let s = 0; S3.forEach(p => { if (p.buf) { const n = AC3.createBufferSource(); n.buffer = p.buf; n.connect(saida); if (rec) n.connect(AC3.destination); n.start(t0 + s, p.a0, p.a1 - p.a0); } s += durCena(p); });
    if (musBuf) { const n = AC3.createBufferSource(), gn = AC3.createGain(); n.buffer = musBuf; n.loop = true; gn.gain.value = .12; n.connect(gn); gn.connect(saida); if (rec) gn.connect(AC3.destination); n.start(t0); n.stop(t0 + T + .3); }
    let mr, chunks = [], mime = '';
    if (rec) {
      mime = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
      const st = out.captureStream(30); dest.stream.getAudioTracks().forEach(tr => st.addTrack(tr));
      mr = new MediaRecorder(st, { mimeType: mime, videoBitsPerSecond: W3 > 800 ? 10e6 : 6e6 }); mr.ondataavailable = e => e.data.size && chunks.push(e.data); mr.start(1000);
    }
    await new Promise(res => { (function loop() { const t = AC3.currentTime - t0; if (t >= T) return res(); desenhar(Math.max(t, 0)); if (rec) say3(`Gravando... ${Math.round(t)} s de ${Math.round(T)} s`); requestAnimationFrame(loop); })(); });
    if (rec) {
      await new Promise(r => { mr.onstop = r; mr.stop(); });
      const ext = mime.includes('mp4') ? 'mp4' : 'webm', vblob = new Blob(chunks, { type: mime.split(';')[0] }), nome = (($('a3titulo').value || 'animacao3d').replace(/[^\w\-]+/g, '_').slice(0, 50)) + '.' + ext;
      window.__ultimoVideo = { blob: vblob, nome }; $('titulo').value = $('a3titulo').value; if (descGerada && !$('desc').value.trim()) $('desc').value = descGerada; // a seção 6 envia este vídeo
      const a = document.createElement('a'); a.href = URL.createObjectURL(vblob); a.download = nome; a.click();
      say3('Vídeo baixado (' + ext + '). Ele também já está pronto para a seção 6 (enviar ao YouTube).' + (ext !== 'mp4' && $('plat').value === 'tiktok' ? ' Para o TikTok, converta para MP4 antes de postar.' : ''));
    }
    desenhar(0);
  } finally { S3 = saved; idxBase = 0; }
}
async function rodar3(rec, soUma) {
  if (rodando) return; if (!S3.length || S3.some(p => !p.texto.trim())) return say3('Preencha o texto de todas as cenas.');
  rodando = true; ['a3Prev', 'a3Rec'].forEach(id => $(id).disabled = true);
  try { await tocar3(rec, soUma); } catch (e) { say3('Erro: ' + e.message); }
  rodando = false; habilitar();
}
const verCena = i => rodar3(false, i);
$('a3Prev').onclick = () => rodar3(false); $('a3Rec').onclick = () => rodar3(true);
$('a3q').onchange = () => { if (pronto) { try { ensure3D(); desenhar(0); } catch {} } };
window.__a3 = { get cenas() { return S3; }, carregar, desenhar: t => { ensure3D(); desenhar(t); } }; // para testes
habilitar();
})();
