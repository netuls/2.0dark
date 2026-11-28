/* anim3d.js — motor de animação 3D low-poly para o Estúdio de Shorts.
   Mundo: pista de motocross, dois personagens (azul e laranja), duas motos.
   Tudo é função do tempo (sem estado): render(cena, tLocal, duracao, indice) desenha qualquer instante,
   então a prévia, a gravação e os testes usam o mesmo código.
   Cena = { cam, alvo, acao, dest, clima, mods:[...] }  (veja os rótulos em Anim3D.OPCOES) */
(function () {
'use strict';
const T = THREE, PI = Math.PI, TAU = PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const OPCOES = {
  cam:  { geral: 'Plano aberto', lateral: 'Lateral (acompanha)', seguindo: 'Atrás do piloto', frente: 'De frente', rosto: 'Rosto', closeup: 'Close na peça', aereo: 'Visão de cima' },
  alvo: { moto: 'Moto inteira', piloto: 'Piloto', suspensao: 'Suspensão', corrente: 'Coroa / corrente', farol: 'Farol', pneu: 'Pneu traseiro', painel: 'Velocímetro' },
  acao: { parado: 'Parados no grid', rodar: 'Pilotando', pulo: 'Salto', derrapar: 'Derrapagem na curva', corrida: 'Ultrapassagem', chegada: 'Linha de chegada' },
  dest: { nenhum: 'Sem destaque', seta: 'Seta amarela', brilho: 'Brilho amarelo' },
  clima:{ dia: 'Dia', noite: 'Noite' }
};

// ---------- materiais e utilitários ----------
const MC = {};
function mat(c, o) { o = o || {}; const k = c + '|' + JSON.stringify(o); return MC[k] || (MC[k] = new T.MeshStandardMaterial(Object.assign({ color: c, flatShading: true, roughness: .85, metalness: 0 }, o))); }
const Bx = (w, h, d, m) => new T.Mesh(new T.BoxGeometry(w, h, d), m);
const Cy = (rt, rb, h, s, m) => new T.Mesh(new T.CylinderGeometry(rt, rb, h, s), m);
function put(par, m, x, y, z, cast) { m.position.set(x || 0, y || 0, z || 0); m.castShadow = cast !== false; par.add(m); return m; }
function canvasTex(w, h, fn, rep, nearest) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  if (nearest) { t.magFilter = T.NearestFilter; t.minFilter = T.NearestFilter; t.generateMipmaps = false; } else t.anisotropy = 4;
  return t;
}
function noiseTex(base, spread, rep, n) {
  const r = rng(7);
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < (n || 2500); i++) { const l = Math.floor(r() * spread * 2 - spread); g.fillStyle = l > 0 ? `rgba(255,255,255,${l / 255})` : `rgba(0,0,0,${-l / 255})`; g.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 6); }
  }, rep);
}
const checkerTex = (cols, rows) => canvasTex(cols * 16, rows * 16, (g, w, h) => { for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4'; g.fillRect(x * 16, y * 16, 16, 16); } }, null, true);
function gearGeo(n, ro, ri, th, holes) {
  const s = new T.Shape(), d = TAU / n, P = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
  for (let i = 0; i < n; i++) { const a = i * d; [[ri, a - .38 * d], [ro, a - .2 * d], [ro, a + .2 * d], [ri, a + .38 * d]].forEach(([r, an], k) => { const [x, y] = P(r, an); (i === 0 && k === 0) ? s.moveTo(x, y) : s.lineTo(x, y); }); }
  const h0 = new T.Path(); h0.absarc(0, 0, ri * .42, 0, TAU, true); s.holes.push(h0);
  for (let i = 0; i < holes; i++) { const h = new T.Path(); const [x, y] = P(ri * .7, i / holes * TAU); h.absarc(x, y, ri * .12, 0, TAU, true); s.holes.push(h); }
  const g = new T.ExtrudeGeometry(s, { depth: th, bevelEnabled: false }); g.translate(0, 0, -th / 2); g.rotateY(PI / 2); return g;
}
function springGeo(R, r, coils, h) {
  const pts = [], n = coils * 14; for (let i = 0; i <= n; i++) { const a = i / n * coils * TAU; pts.push(new T.Vector3(Math.cos(a) * R, (i / n - .5) * h, Math.sin(a) * R)); }
  return new T.TubeGeometry(new T.CatmullRomCurve3(pts), n * 2, r, 5, false);
}
const Z3 = () => new T.Vector3();

// ---------- pista ----------
const PTS = [[0, 80], [0, 12], [0, -40], [0, -95], [3, -150], [18, -200], [50, -235], [95, -252], [145, -252], [195, -244], [240, -232]].map(p => new T.Vector3(p[0], 0, p[1]));
const curve = new T.CatmullRomCurve3(PTS, false, 'centripetal'); curve.arcLengthDivisions = 1500;
const LEN = curve.getLength(), S0 = 68, m = x => S0 + x;
const hgt = d => 2.6 * (sstep(m(104), m(114), d) - sstep(m(122), m(144), d));
const _p = Z3(), _t = Z3();
function tp(d, lat, up, out) {
  const u = clamp(d / LEN); curve.getPointAt(u, _p); curve.getTangentAt(u, _t); _t.y = 0; _t.normalize();
  return (out || Z3()).set(_p.x - _t.z * lat, hgt(d) + (up || 0), _p.z + _t.x * lat);
}

// ---------- personagem ----------
const POSE = {
  stand: { tx: 0, hx: 0, aAx: 0, aAz: -.1, eA: -.1, aBx: 0, aBz: .1, eB: -.1, lAx: 0, kA: 0, lBx: 0, kB: 0, hy: 0 },
  point: { tx: 0, hx: 0, aAx: -.5, aAz: -1.15, eA: -.05, aBx: 0, aBz: .1, eB: -.1, lAx: 0, kA: 0, lBx: 0, kB: 0, hy: 0 },
  ride:  { tx: .5, hx: -.35, aAx: -.8, aAz: -.15, eA: -.7, aBx: -.8, aBz: .15, eB: -.7, lAx: -1.25, kA: 2.03, lBx: -1.25, kB: 2.03, hy: 0 },
  air:   { tx: .8, hx: -.5, aAx: -.95, aAz: -.2, eA: -.5, aBx: -.95, aBz: .2, eB: -.5, lAx: -.85, kA: 1.5, lBx: -.85, kB: 1.5, hy: 0 },
  slide: { tx: .6, hx: -.4, aAx: -.8, aAz: -.35, eA: -.6, aBx: -.8, aBz: .35, eB: -.6, lAx: -1.35, kA: 1.9, lBx: -.7, kB: 1.1, hy: 0 },
  cheer: { tx: -.08, hx: -.1, aAx: -2.6, aAz: -.5, eA: -.3, aBx: -2.6, aBz: .5, eB: -.3, lAx: 0, kA: 0, lBx: 0, kB: 0, hy: 0 }
};
function makeChar(o) {
  const g = new T.Group(), J = {}, skin = mat(o.skin || 0xe6e6ea), shirt = mat(o.shirt), pants = mat(o.pants || 0x1a2238), shoe = mat(0xf4f4f6);
  J.g = g; J.hips = new T.Group(); J.hips.position.y = .84; g.add(J.hips);
  J.torso = new T.Group(); J.hips.add(J.torso);
  const tm = Cy(.34, .27, .62, 6, shirt); tm.rotation.y = PI / 6; tm.scale.z = .68; put(J.torso, tm, 0, .31, 0);
  J.head = new T.Group(); J.head.position.y = .64; J.torso.add(J.head);
  put(J.head, new T.Mesh(new T.IcosahedronGeometry(.27, 1), skin), 0, .26, 0);
  const eyeM = mat(0x111111), eyes = [];
  [-1, 1].forEach(s => { const e = new T.Mesh(new T.SphereGeometry(.032, 6, 5), eyeM); put(J.head, e, s * .095, .29, .245, false);
    const br = Bx(.1, .018, .02, eyeM); br.userData.s = s; put(J.head, br, s * .095, .36, .25, false); eyes.push(br); });
  J.brows = eyes;
  [-1, 1].forEach(s => put(J.head, new T.Mesh(new T.SphereGeometry(.05, 5, 4), skin), s * .27, .25, 0));
  if (o.hair) { const h = new T.Mesh(new T.SphereGeometry(.285, 8, 6, 0, TAU, 0, 1.3), mat(o.hair)); h.rotation.x = -.18; put(J.head, h, 0, .27, -.01); }
  function limb(side, name) {
    const sh = new T.Group(); sh.position.set(side * .33, .54, 0); J.torso.add(sh);
    put(sh, Bx(.15, .32, .15, shirt), 0, -.15, 0);
    const el = new T.Group(); el.position.y = -.3; sh.add(el);
    put(el, Bx(.12, .3, .12, shirt), 0, -.14, 0); put(el, Bx(.11, .1, .13, shoe), 0, -.32, 0.01);
    J[name] = sh; J[name + 'e'] = el;
  }
  limb(-1, 'armA'); limb(1, 'armB');
  function leg(side, name) {
    const hp = new T.Group(); hp.position.set(side * .15, 0, 0); J.hips.add(hp);
    put(hp, Bx(.2, .4, .2, pants), 0, -.19, 0);
    const kn = new T.Group(); kn.position.y = -.4; hp.add(kn);
    put(kn, Bx(.17, .38, .17, pants), 0, -.18, 0); put(kn, Bx(.2, .09, .32, shoe), 0, -.4, .06);
    J[name] = hp; J[name + 'k'] = kn;
  }
  leg(-1, 'legA'); leg(1, 'legB');
  g.traverse(c => { if (c.isMesh) c.castShadow = true; });
  return J;
}
function applyPose(J, a, b, k, t, talk, worry) {
  const p = {}; for (const key in POSE.stand) p[key] = lerp(POSE[a][key], POSE[b || a][key], k);
  if (talk) { const w = Math.max(0, Math.sin(t * 2.3 + J.seed)); p.aAx -= .6 * w; p.aAz -= .25 * w; p.hx += Math.sin(t * 5 + J.seed) * .05; p.hy += Math.sin(t * 1.3 + J.seed) * .2; p.eA -= .5 * w; }
  p.tx += Math.sin(t * 1.8 + J.seed) * .015;
  J.torso.rotation.set(p.tx, 0, 0); J.head.rotation.set(p.hx, p.hy, 0);
  J.armA.rotation.set(p.aAx, 0, p.aAz); J.armAe.rotation.x = p.eA; J.armB.rotation.set(p.aBx, 0, p.aBz); J.armBe.rotation.x = p.eB;
  J.legA.rotation.x = p.lAx; J.legAk.rotation.x = p.kA; J.legB.rotation.x = p.lBx; J.legBk.rotation.x = p.kB;
  J.brows.forEach(br => { br.rotation.z = br.userData.s * (worry ? -.35 : .05); br.position.y = worry ? .375 : .36; });
}

// ---------- moto ----------
function makeBike(o) {
  const J = { glow: {}, outl: [] };
  const root = new T.Group(), tilt = new T.Group(), body = new T.Group(), swing = new T.Group(), fw = new T.Group();
  root.add(tilt); tilt.add(body, swing, fw); J.root = root; J.tilt = tilt; J.body = body; J.swing = swing;
  const blue = mat(o.cor), dark = mat(0x2a2c31), grey = mat(0x6e737c, { metalness: .4, roughness: .5 }), black = mat(0x16171a), gold = mat(0xd9a93a, { metalness: .5, roughness: .4 });
  // rodas
  function wheel(par, x, y, z) {
    const w = new T.Group(); w.position.set(x, y, z); par.add(w);
    const tire = new T.Mesh(new T.TorusGeometry(.34, .1, 8, 22), mat(0x141414, { roughness: 1 })); tire.rotation.y = PI / 2; tire.castShadow = true; w.add(tire);
    const knobs = new T.Group(); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, kb = Bx(.16, .05, .06, mat(0x0d0d0d)); kb.position.set(0, Math.sin(a) * .44, Math.cos(a) * .44); kb.rotation.x = -a; knobs.add(kb); } w.add(knobs);
    for (let i = 0; i < 6; i++) { const s = Bx(.02, .6, .02, mat(0xb8bcc4, { metalness: .6 })); s.rotation.x = i / 6 * PI; w.add(s); }
    put(w, Cy(.07, .07, .16, 10, dark), 0, 0, 0).rotation.z = PI / 2;
    const disc = Cy(.2, .2, .012, 22, mat(0x9aa0a8, { metalness: .6, roughness: .4 })); disc.rotation.z = PI / 2; put(w, disc, -.07, 0, 0);
    const valve = Bx(.03, .05, .03, mat(0xff3b30)); put(w, valve, 0, .29, 0);
    return { g: w, tire, knobs };
  }
  const F = wheel(fw, 0, .44, .72), R = wheel(swing, 0, -.06, -.8); J.fw = F.g; J.rw = R.g; J.knobs = [F.knobs, R.knobs]; J.rtire = R.tire; J.ftire = F.tire;
  swing.position.set(0, .5, -.12);
  put(swing, Bx(.1, .1, .78, grey), 0.12, .0, -.4);
  put(swing, Bx(.1, .1, .78, grey), -.12, .0, -.4);
  // coroas (grande escura = original; pequena dourada = trocada)
  J.sBig = new T.Mesh(gearGeo(30, .21, .185, .03, 6), mat(0x34363c, { metalness: .5, roughness: .5 })); J.sBig.position.set(.12, -.06, -.8); J.sBig.castShadow = true; swing.add(J.sBig);
  J.sSmall = new T.Mesh(gearGeo(16, .125, .105, .035, 5), gold); J.sSmall.position.set(.12, -.06, -.8); J.sSmall.castShadow = true; swing.add(J.sSmall);
  const chainTop = Bx(.03, .02, .6, dark); put(swing, chainTop, .12, .12, -.42); chainTop.rotation.x = .1;
  // quadro e carenagem (sobem/descem com a suspensão)
  put(body, Bx(.14, .12, .72, mat(0x3a3d44, { metalness: .4 })), 0, .7, 0);
  put(body, Bx(.1, .55, .1, mat(0x3a3d44, { metalness: .4 })), 0, .55, .3).rotation.x = .35;
  put(body, Bx(.22, .05, .55, grey), 0, .35, .02);
  const motor = Cy(.2, .2, .3, 14, mat(0x474b54, { metalness: .5, roughness: .5 })); motor.rotation.z = PI / 2; put(body, motor, 0, .48, -.02);
  put(body, Bx(.32, .3, .5, blue), 0, .86, .1);
  [-1, 1].forEach(s => { put(body, Bx(.1, .26, .44, blue), s * .2, .78, .18); });
  put(body, Bx(.27, .09, .6, black), 0, .97, -.25);
  put(body, Bx(.22, .05, .5, blue), 0, 1.0, -.68).rotation.x = .25;
  J.plate = Bx(.26, .2, .02, mat(0xffffff)); put(J.plate, Bx(.2, .03, .025, black), 0, 0, 0, false); put(body, J.plate, 0, .93, -.95).rotation.x = -.3;
  // frente
  const cowl = Bx(.36, .34, .05, blue); cowl.rotation.x = -.35; put(body, cowl, 0, 1.0, .56);
  J.headlight = new T.Group(); J.headlight.position.set(0, .99, .6); body.add(J.headlight);
  put(J.headlight, Bx(.3, .3, .05, black), 0, 0, 0); put(J.headlight, Cy(.1, .1, .02, 16, new T.MeshBasicMaterial({ color: 0xffffff })), 0, 0, .035, false).rotation.x = PI / 2 - .35;
  J.headlight.rotation.x = -.35;
  // guidão, retrovisores, painel
  const bar = Cy(.018, .018, .78, 8, black); bar.rotation.z = PI / 2; put(body, bar, 0, 1.13, .4);
  [-1, 1].forEach(s => { const gr = Cy(.026, .026, .13, 8, blue); gr.rotation.z = PI / 2; put(body, gr, s * .36, 1.13, .4); });
  J.mirrors = new T.Group(); body.add(J.mirrors);
  [-1, 1].forEach(s => { put(J.mirrors, Cy(.012, .012, .24, 5, black), s * .3, 1.25, .4); const mr = Cy(.06, .06, .015, 10, mat(0xcfd6dd, { metalness: .8, roughness: .2 })); mr.rotation.x = PI / 2 - .3; put(J.mirrors, mr, s * .32, 1.38, .38); });
  J.gauge = new T.Group(); J.gauge.position.set(0, 1.12, .52); J.gauge.rotation.x = -.7; body.add(J.gauge);
  put(J.gauge, Cy(.095, .095, .04, 20, black), 0, 0, 0);
  const dial = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h); g.translate(128, 128); g.fillStyle = '#111'; g.strokeStyle = '#111'; g.lineWidth = 4; g.font = 'bold 22px Arial'; g.textAlign = 'center';
    for (let i = 0; i <= 12; i++) { const a = -2.35 + i / 12 * 4.7; g.beginPath(); g.moveTo(Math.sin(a) * 100, -Math.cos(a) * 100); g.lineTo(Math.sin(a) * (i % 2 ? 112 : 120), -Math.cos(a) * (i % 2 ? 112 : 120)); g.stroke(); if (i % 2 === 0) g.fillText(String(i * 5), Math.sin(a) * 80, -Math.cos(a) * 80 + 7); } });
  const face = new T.Mesh(new T.CircleGeometry(.085, 24), new T.MeshBasicMaterial({ map: dial })); face.rotation.x = -PI / 2; face.position.y = .022; J.gauge.add(face);
  J.needle = new T.Group(); J.needle.position.y = .026; J.gauge.add(J.needle); const nd = Bx(.008, .002, .07, new T.MeshBasicMaterial({ color: 0xe53b2f })); nd.position.z = -.03; J.needle.add(nd);
  [-1, 1].forEach(s => put(body, Bx(.05, .04, .22, grey), s * .32, .46, -.02));
  // garfo
  J.forkT = [-1, 1].map(s => { const f = Cy(.03, .03, 1, 8, gold); f.castShadow = true; J.root.add(f); f.userData.s = s; return f; });
  const fend = Bx(.16, .05, .5, blue); fend.rotation.x = -.15; J.fend = put(fw, fend, 0, .58, .06); fw.position.set(0, 0, 0);
  // amortecedor traseiro
  J.shock = new T.Group(); tilt.add(J.shock);
  J.shockBody = Cy(.032, .032, .4, 8, gold); J.shock.add(J.shockBody);
  J.spring = new T.Mesh(springGeo(.075, .02, 7, .4), new T.MeshStandardMaterial({ color: 0xc0392b, roughness: .5, flatShading: true })); J.spring.castShadow = true; J.shock.add(J.spring);
  J.springMat = J.spring.material;
  put(body, new T.Group(), 0, 0, 0);
  J.seat = new T.Group(); J.seat.position.set(0, .9, -.14); body.add(J.seat);
  // contornos amarelos
  const ym = new T.MeshBasicMaterial({ color: 0xffe14d, side: T.BackSide, transparent: true, opacity: .9 });
  function glow(key, target) { const list = []; target.traverse(c => { if (c.isMesh) list.push(c); }); J.glow[key] = list.map(c => { const o2 = new T.Mesh(c.geometry, ym); o2.scale.setScalar(1.18); o2.visible = false; c.add(o2); return o2; }); }
  glow('suspensao', J.shock); glow('corrente', J.sBig); glow('corrente2', J.sSmall); glow('farol', J.headlight); glow('pneu', J.rtire); glow('painel', J.gauge);
  J.ym = ym;
  return J;
}
const _a = Z3(), _b = Z3();
function updateBike(J, sus, spin, speed, mods) {
  const dl = .13 * sus;
  J.body.position.y = -dl; J.swing.position.y = .5 - dl; J.swing.rotation.x = dl / .8;
  J.fw.rotation.x = spin; J.rw.rotation.x = spin;
  // garfo: do tê da forquilha (no corpo) até o eixo dianteiro
  J.forkT.forEach(f => { const s = f.userData.s; _a.set(s * .09, 1.08 - dl, .42); _b.set(s * .09, .44, .72); const len = _a.distanceTo(_b); f.position.copy(_a).add(_b).multiplyScalar(.5); f.scale.y = len; f.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), _a.clone().sub(_b).normalize()); });
  // amortecedor: do quadro até a balança
  const th = dl / .8, c = Math.cos(th), s2 = Math.sin(th);
  _b.set(0, .5 - dl + (.03 * c + .4 * s2), -.12 + (.03 * s2 - .4 * c)); _a.set(0, .9 - dl, -.22);
  const len = _a.distanceTo(_b); J.shock.position.copy(_a); J.shock.scale.y = len / .4; J.shock.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), _b.clone().sub(_a).normalize());
  J.shock.position.add(_b.clone().sub(_a).multiplyScalar(.5)); // origem no centro
  J.needle.rotation.y = -(-2.35 + clamp(speed / 60) * 4.7);
  const up = mods || [];
  J.springMat.color.setHex(up.includes('suspensao') ? 0x2f6fe0 : 0xc0392b);
  J.sBig.visible = !up.includes('corrente'); J.sSmall.visible = up.includes('corrente');
  J.knobs.forEach(k => k.visible = up.includes('pneu'));
}

// ---------- cena ----------
let R = null, renderer, scene, camera, W = 1080, Hh = 1920;
const PK = {}; // pecas da cena
function init(canvas, w, h) {
  W = w; Hh = h;
  renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(w, h, false); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  scene = new T.Scene(); scene.fog = new T.Fog(0xcfe6f5, 90, 520);
  camera = new T.PerspectiveCamera(55, w / h, .08, 2000);
  PK.hemi = new T.HemisphereLight(0xdcefff, 0x8d7a58, .62); scene.add(PK.hemi);
  PK.sun = new T.DirectionalLight(0xfff0d0, 1.15); PK.sun.castShadow = true; const sc = PK.sun.shadow.camera; sc.left = sc.bottom = -16; sc.right = sc.top = 16; sc.near = 1; sc.far = 220;
  PK.sun.shadow.mapSize.set(w > 800 ? 2048 : 1024, w > 800 ? 2048 : 1024); PK.sun.shadow.bias = -.0006; PK.sun.shadow.normalBias = .04; scene.add(PK.sun, PK.sun.target);
  // céu
  PK.skyMat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new T.Color(0x6db3ea) }, bot: { value: new T.Color(0xcfe6f5) } },
    vertexShader: 'varying float vy;void main(){vy=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 top;uniform vec3 bot;varying float vy;void main(){gl_FragColor=vec4(mix(bot,top,pow(clamp(vy,0.,1.),.55)),1.);}' });
  PK.sky = new T.Mesh(new T.SphereGeometry(900, 16, 12), PK.skyMat); PK.sky.renderOrder = -1; scene.add(PK.sky);
  const sp = []; const r = rng(3); for (let i = 0; i < 450; i++) { const a = r() * TAU, e = .05 + r() * 1.4, d = 800; sp.push(Math.cos(a) * Math.cos(e) * d, Math.sin(e) * d, Math.sin(a) * Math.cos(e) * d); }
  const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
  PK.stars = new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 3, sizeAttenuation: false, fog: false })); PK.stars.visible = false; scene.add(PK.stars);
  // chão
  const gt = noiseTex('#7fbf4d', 14, [260, 260], 3000);
  const ground = new T.Mesh(new T.PlaneGeometry(5000, 5000), new T.MeshStandardMaterial({ color: 0xffffff, map: gt, roughness: 1 })); ground.rotation.x = -PI / 2; ground.position.y = -.08; ground.receiveShadow = true; scene.add(ground);
  // colinas
  PK.hills = new T.Group(); const rh = rng(11); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + rh() * .3, h = new T.Mesh(new T.IcosahedronGeometry(1, 1), mat(0x5fa046)); h.scale.set(110 + rh() * 80, 26 + rh() * 30, 110 + rh() * 80); h.position.set(Math.cos(a) * 560, 0, Math.sin(a) * 560); PK.hills.add(h); } scene.add(PK.hills);
  // nuvens
  PK.clouds = new T.Group(); const rc = rng(5); for (let i = 0; i < 16; i++) { const c = new T.Group(), a = rc() * TAU, rr = 150 + rc() * 330; for (let k = 0; k < 4; k++) { const b = new T.Mesh(new T.IcosahedronGeometry(1, 1), new T.MeshBasicMaterial({ color: 0xffffff, fog: false })); b.scale.set(9 + rc() * 8, 4 + rc() * 3, 6 + rc() * 4); b.position.set(k * 9 - 14 + rc() * 4, rc() * 3, rc() * 6); c.add(b); } c.position.set(Math.cos(a) * rr, 62 + rc() * 40, Math.sin(a) * rr); PK.clouds.add(c); } scene.add(PK.clouds);
  // pista (faixa com morro do salto)
  const rows = Math.floor(LEN / 2), pos = [], col = [], uv = [], idx = [], prof = [[-12, 0, 0], [-6.5, 1, .3], [6.5, 1, .7], [12, 0, 1]], rr2 = rng(21);
  for (let i = 0; i <= rows; i++) { const d = i / rows * LEN, u = clamp(d / LEN); const p = curve.getPointAt(u), t = curve.getTangentAt(u); t.y = 0; t.normalize(); const mud = sstep(m(205), m(225), d) * (1 - sstep(m(345), m(370), d)), j = .94 + rr2() * .12;
    prof.forEach(([off, hh, uu]) => { pos.push(p.x - t.z * off, hh * hgt(d) + (hh ? 0 : -.02), p.z + t.x * off); const k = lerp(1, .62, mud) * j; col.push(k, k, k); uv.push(uu, d / 7); }); }
  for (let i = 0; i < rows; i++) for (let c = 0; c < 3; c++) { const a = i * 4 + c, b = a + 1, c2 = a + 4, d2 = c2 + 1; idx.push(a, c2, b, b, c2, d2); }
  const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); tg.setAttribute('color', new T.Float32BufferAttribute(col, 3)); tg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); tg.setIndex(idx); tg.computeVertexNormals();
  const dt = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#c28a58'; g.fillRect(0, 0, w, h); const r = rng(9); for (let i = 0; i < 2600; i++) { const l = r() * 60 - 30; g.fillStyle = l > 0 ? `rgba(255,230,200,${l / 255})` : `rgba(60,30,10,${-l / 160})`; g.fillRect(r() * w, r() * h, 2 + r() * 7, 2 + r() * 7); }
    [.22, .3, .7, .78].forEach(x => { g.fillStyle = 'rgba(70,35,12,.28)'; g.fillRect(x * w - 4, 0, 8, h); }); }, [1, 1]);
  dt.wrapS = dt.wrapT = T.RepeatWrapping;
  const track = new T.Mesh(tg, new T.MeshStandardMaterial({ map: dt, vertexColors: true, roughness: 1, flatShading: false, side: T.DoubleSide })); track.receiveShadow = true; scene.add(track);
  // árvores
  const NT = 420, rt = rng(33), dm = new T.Object3D();
  const fol1 = new T.InstancedMesh(new T.ConeGeometry(1.7, 3.4, 6), mat(0xffffff), NT), fol2 = new T.InstancedMesh(new T.ConeGeometry(1.3, 2.8, 6), mat(0xffffff), NT), trunk = new T.InstancedMesh(new T.CylinderGeometry(.22, .28, 1.4, 5), mat(0x5a3a22), NT);
  [fol1, fol2, trunk].forEach(x => { x.castShadow = true; x.receiveShadow = false; });
  const gc = [0x1f5a2b, 0x2a6e34, 0x184b25, 0x2f7a3a];
  for (let i = 0; i < NT; i++) { const d = -20 + rt() * (LEN + 20), side = rt() < .5 ? -1 : 1, off = (d < m(40) ? 10 : 15) + Math.pow(rt(), 1.6) * 90, s = .8 + rt() * 1.2, p = tp(Math.max(d, 0), side * off); p.y = 0;
    if (d < 0) p.z += -d; const c = new T.Color(gc[Math.floor(rt() * 4)]);
    dm.rotation.set(0, rt() * 6, 0); dm.scale.setScalar(s);
    dm.position.set(p.x, 1.2 * s + 1.7 * s, p.z); dm.updateMatrix(); fol1.setMatrixAt(i, dm.matrix); fol1.setColorAt(i, c);
    dm.position.set(p.x, 1.2 * s + 3.7 * s, p.z); dm.updateMatrix(); fol2.setMatrixAt(i, dm.matrix); fol2.setColorAt(i, c);
    dm.position.set(p.x, .7 * s, p.z); dm.updateMatrix(); trunk.setMatrixAt(i, dm.matrix); }
  scene.add(fol1, fol2, trunk);
  // cerca (postes brancos + corda laranja) e fardos de feno
  const NP = Math.floor((LEN - 30) / 8), posts = new T.InstancedMesh(new T.BoxGeometry(.12, 1.3, .12), mat(0xf2f2f2), NP * 2), rope = new T.InstancedMesh(new T.BoxGeometry(.06, .06, 1), mat(0xb5481e), NP * 2), hay = new T.InstancedMesh(new T.BoxGeometry(1.3, .65, .7), mat(0xe0bb55), 260);
  let ip = 0, ih = 0; const a1 = Z3(), a2 = Z3();
  for (let i = 0; i < NP; i++) for (const s of [-1, 1]) { const d = 8 + i * 8; tp(d, s * 15, 0, a1); tp(d + 8, s * 15, 0, a2); dm.rotation.set(0, 0, 0); dm.scale.set(1, 1, 1); dm.position.set(a1.x, .6, a1.z); dm.updateMatrix(); posts.setMatrixAt(ip, dm.matrix);
    dm.position.set((a1.x + a2.x) / 2, 1.05, (a1.z + a2.z) / 2); dm.lookAt(a2.x, 1.05, a2.z); dm.scale.set(1, 1, a1.distanceTo(a2)); dm.updateMatrix(); rope.setMatrixAt(ip, dm.matrix); ip++; }
  for (let d = 8; d < LEN - 20 && ih < 260; d += 3.1) for (const s of [-1, 1]) { if (!(d > m(205) && d < m(345)) && !(d > m(5) && d < m(30) && false)) continue; if (ih >= 260) break; tp(d, s * 11.4, 0, a1); curve.getTangentAt(clamp(d / LEN), a2); dm.position.set(a1.x, .33, a1.z); dm.rotation.set(0, Math.atan2(a2.x, a2.z) + PI / 2, 0); dm.scale.set(1, 1, 1); dm.updateMatrix(); hay.setMatrixAt(ih++, dm.matrix); }
  posts.count = ip; rope.count = ip; hay.count = ih; posts.castShadow = hay.castShadow = true; scene.add(posts, rope, hay);
  // largada: faixa quadriculada + barreira
  const sline = new T.Mesh(new T.PlaneGeometry(13, 1.4), new T.MeshStandardMaterial({ map: checkerTex(26, 3), roughness: 1 })); sline.rotation.x = -PI / 2; sline.position.copy(tp(m(14), 0, .03)); sline.receiveShadow = true; scene.add(sline);
  const barM = mat(0x9ea4ab, { metalness: .5, roughness: .45 }), bp = tp(m(13), 0, 0);
  [-1, 1].forEach(s => { const gp = new T.Group(); gp.position.set(bp.x + s * 3.6, 0, bp.z); for (let k = 0; k < 6; k++) put(gp, Bx(.09, 1.0, .09, barM), (k - 2.5) * 1.15, .5, 0); put(gp, Bx(6.2, .08, .08, barM), 0, .95, 0); put(gp, Bx(6.2, .08, .08, barM), 0, .55, 0); scene.add(gp);
    const base = Bx(6.4, .08, .5, mat(0x15161a)); base.position.set(bp.x + s * 3.6, .04, bp.z); scene.add(base); });
  // chegada
  const fp = tp(m(430), 0, 0), fa = new T.Group(); fa.position.copy(fp); curve.getTangentAt(clamp(m(430) / LEN), a2); fa.rotation.y = Math.atan2(a2.x, a2.z);
  put(fa, Bx(.35, 8, .35, mat(0x111214)), 8.2, 4, 0); put(fa, Bx(.35, 8, .35, mat(0x111214)), -8.2, 4, 0);
  const ban = new T.Mesh(new T.PlaneGeometry(16.4, 1.8), new T.MeshStandardMaterial({ map: checkerTex(40, 4), roughness: 1, side: T.DoubleSide })); ban.position.set(0, 7.6, 0); ban.castShadow = true; fa.add(ban); scene.add(fa);
  const fl = new T.Mesh(new T.PlaneGeometry(13, 1.2), new T.MeshStandardMaterial({ map: checkerTex(26, 3), roughness: 1 })); fl.rotation.x = -PI / 2; fl.position.copy(tp(m(430), 0, .03)); scene.add(fl);
  // atores
  PK.hero = makeBike({ cor: 0x1f45c8 }); PK.rival = makeBike({ cor: 0xb3202f });
  PK.cA = makeChar({ shirt: 0x2f6fe0, pants: 0x1a2238 }); PK.cB = makeChar({ shirt: 0xe8872b, pants: 0x1a2238, hair: 0x3b2418 });
  PK.cA.seed = 0; PK.cB.seed = 2.1; scene.add(PK.hero.root, PK.rival.root);
  PK.hl = new T.PointLight(0xfff1c0, 0, 14); scene.add(PK.hl);
  // seta amarela
  const arrow = new T.Group(), am = new T.MeshBasicMaterial({ color: 0xffd426 }), ao = new T.MeshBasicMaterial({ color: 0x3a2a00, side: T.BackSide });
  const cone = new T.Mesh(new T.ConeGeometry(.5, .8, 4), am); cone.rotation.x = PI; cone.position.y = .4; const shaft = new T.Mesh(new T.BoxGeometry(.4, .9, .12), am); shaft.position.y = 1.2;
  [cone, shaft].forEach(x => { const o2 = new T.Mesh(x.geometry, ao); o2.scale.setScalar(1.14); x.add(o2); arrow.add(x); }); PK.arrow = arrow; arrow.visible = false; scene.add(arrow);
  // poeira
  PK.dust = new T.InstancedMesh(new T.IcosahedronGeometry(.5, 0), new T.MeshBasicMaterial({ color: 0xcaa57c, transparent: true, opacity: .7, depthWrite: false }), 220); PK.dust.frustumCulled = false; scene.add(PK.dust);
  PK.dm = dm;
  return true;
}

function env(night) {
  PK.skyMat.uniforms.top.value.setHex(night ? 0x040920 : 0x5aa9ea); PK.skyMat.uniforms.bot.value.setHex(night ? 0x141c48 : 0xd2e9f7);
  scene.fog.color.setHex(night ? 0x0f1640 : 0xcfe6f5); PK.hemi.intensity = night ? .38 : .62; PK.hemi.color.setHex(night ? 0x4a5cc0 : 0xdcefff);
  PK.sun.intensity = night ? .55 : 1.15; PK.sun.color.setHex(night ? 0x6f86ff : 0xfff0d0); PK.stars.visible = night; PK.clouds.visible = !night;
  PK.hills.children.forEach(h => h.material = mat(night ? 0x14234a : 0x5fa046));
}

// ---------- trajetórias ----------
const V = 17;
function jumpPath(dl, tl, ta) { // dl: ponto de decolagem (m na pista); tl: instante da decolagem; ta: tempo no ar
  const h0 = hgt(dl), land = dl + V * ta, hl = hgt(land), g = 9.8, vy = (hl - h0 + .5 * g * ta * ta) / ta;
  return t => {
    const d = dl + V * (t - tl); let y = hgt(d), air = 0;
    if (t > tl && t < tl + ta) { const k = t - tl; y = h0 + vy * k - .5 * g * k * k; air = 1; }
    let sus = .12 + .05 * Math.sin(t * 8);
    if (t > tl - .15 && t <= tl) sus = lerp(.12, .55, (t - tl + .15) / .15); else if (air) sus = 0; else if (t >= tl + ta) { const k = t - tl - ta; sus = .2 + .8 * Math.exp(-3.2 * k) * (.75 + .25 * Math.cos(k * 9)); }
    return { d, lat: -.8, y: y - hgt(d), sus, roll: 0, air, v: V };
  };
}
function actions(a, i, dur) {
  const r = rng(i * 7919 + 13);
  switch (a) {
    case 'rodar': { const d0 = m(150 + (i * 41) % 70); return { ride: true, hero: t => ({ d: d0 + V * t, lat: -1.2 + Math.sin(t * .9) * .6, y: 0, sus: .22 + .12 * Math.sin(t * 9), roll: Math.sin(t * .9) * .09, v: V }), rival: t => ({ d: d0 + 13 + V * .96 * t, lat: 2.2, y: 0, sus: .2 + .1 * Math.sin(t * 8 + 1), roll: 0, v: V }), dust: 1 }; }
    case 'pulo': { const tl = dur * .36, ta = 1.15, jp = jumpPath(m(114), tl, ta), jr = jumpPath(m(114), tl - .55, ta); return { ride: true, hero: jp, rival: t => { const o = jr(t); o.lat = 2.4; return o; }, dust: 1, jump: { tl, ta } }; }
    case 'derrapar': { const d0 = m(238); return { ride: true, hero: t => { const u = clamp(t / dur), sl = sstep(.12, .4, u) * (1 - .6 * sstep(.75, 1, u)); return { d: d0 + 13 * t, lat: -1 + 2.4 * sl, y: 0, sus: .35, roll: -.32 * sl, yaw: .85 * sl, v: 13, slide: sl }; }, rival: t => ({ d: d0 + 24 + 15 * t, lat: 2, y: 0, sus: .2, roll: -.1, v: 15 }), dust: 3 }; }
    case 'corrida': { const d0 = m(300); return { ride: true, hero: t => { const u = clamp(t / dur); return { d: d0 + V * 1.05 * t + 12 * sstep(0, 1, u), lat: -2 + 1.5 * sstep(.2, .8, u), y: 0, sus: .22 + .1 * Math.sin(t * 10), roll: Math.sin(t * 1.5) * .08, v: V + 3 }; }, rival: t => ({ d: d0 + 14 + V * t, lat: 2.3, y: 0, sus: .2 + .1 * Math.sin(t * 9), roll: 0, v: V }), dust: 1 }; }
    case 'chegada': { const d0 = m(430) - 20 - V * 1.1 * dur * .55; return { ride: true, finish: true, hero: t => ({ d: d0 + V * 1.1 * t, lat: .2, y: 0, sus: .2 + .08 * Math.sin(t * 9), roll: 0, v: V + 4 }), rival: t => ({ d: d0 - 15 + V * .9 * t, lat: 3, y: 0, sus: .2, roll: 0, v: V }), dust: 1 }; }
    default: return { ride: false };
  }
}

// ---------- câmera ----------
const ANCH = { moto: { p: [0, .7, 0], c: [2.7, 1.0, 1.8], fov: 52 }, suspensao: { p: [0, .55, -.4], c: [1.0, .3, -.7], fov: 50 }, corrente: { p: [.1, .42, -.9], c: [1.25, .22, -.85], fov: 50 }, farol: { p: [0, .98, .62], c: [.8, .35, 1.75], fov: 46 }, pneu: { p: [0, .42, -.9], c: [1.5, .2, -.3], fov: 50 }, painel: { p: [0, 1.1, .5], c: [.45, 1.85, .15], fov: 50 }, piloto: { p: [0, 1.75, -.1], c: [.9, 1.6, 1.5], fov: 50 } };
const _w = [Z3(), Z3(), Z3(), Z3(), Z3()];
function drawFrame(cena, lt, dur, idx) {
  const night = cena.clima === 'noite', mods = cena.mods || [], u = clamp(lt / dur), act = actions(cena.acao, idx, dur), Hb = PK.hero, Rb = PK.rival, A = PK.cA, Bc = PK.cB;
  env(night);
  let hs = null;
  const place = (J, o, t) => {
    const o2 = act[J === Hb ? 'hero' : 'rival'](t + .04), o1 = o; tp(o1.d, o1.lat, o1.y, _w[0]); tp(o2.d, o2.lat, o2.y, _w[1]);
    J.root.position.copy(_w[0]); J.root.lookAt(_w[1].x, _w[1].y, _w[1].z); J.root.rotateY(o1.yaw || 0); J.tilt.rotation.z = o1.roll || 0;
    updateBike(J, o1.sus, -o1.d / .44, o1.v * 2.2, J === Hb ? mods : []); // rival com peças originais
    const sp = Math.min(Math.max(o1.v * .9, 0), 60); J.needle.rotation.y = -(-2.35 + clamp(sp / 60) * 4.7);
  };
  let facing = null;
  if (act.ride) {
    const ho = act.hero(lt), ro = act.rival(lt); place(Hb, ho, lt); place(Rb, ro, lt); hs = ho;
    [[A, Hb, ho], [Bc, Rb, ro]].forEach(([ch, bk, o]) => { bk.seat.add(ch.g); ch.g.position.set(0, -.8, 0); ch.g.rotation.set(0, 0, 0); ch.g.scale.setScalar(1);
      const pose = o.air ? 'air' : (o.slide > .1 ? 'slide' : 'ride'); applyPose(ch, 'ride', pose, pose === 'ride' ? 0 : 1, lt, false, !!o.air || o.slide > .1); });
    if (act.finish) { applyPose(Bc, 'ride', 'ride', 0, lt, false, true); const k = sstep(.55, .8, u); applyPose(A, 'ride', 'cheer', k * .5, lt, false, false); }
    if (cena.acao === 'chegada' && u > .75) applyPose(A, 'ride', 'cheer', .35 + .3 * sstep(.75, .95, u), lt, false, false);
  } else { // parados no grid
    const base = m(9);
    tp(base, -.85, 0, _w[0]); A.g.position.copy(_w[0]); tp(base, .85, 0, _w[1]); Bc.g.position.copy(_w[1]); scene.add(A.g, Bc.g);
    tp(m(9.5), -2.5, 0, _w[2]); Hb.root.position.copy(_w[2]); Hb.root.rotation.set(0, PI, 0); Hb.tilt.rotation.z = 0; // motos viradas para a câmera
    tp(m(9.5), 2.5, 0, _w[2]); Rb.root.position.copy(_w[2]); Rb.root.rotation.set(0, PI, 0); Rb.tilt.rotation.z = 0;
    Hb.root.rotateY(.25); Rb.root.rotateY(-.25);
    updateBike(Hb, .12, 0, 0, mods); updateBike(Rb, .12, 0, 0, []);
    A.g.scale.setScalar(1); Bc.g.scale.setScalar(1);
    const spk = Math.floor(lt / 1.6) % 2; applyPose(A, 'stand', 'point', spk ? 1 : 0, lt, !spk, true); applyPose(Bc, 'stand', 'point', spk ? 0 : 1, lt, !!spk, true);
    hs = { d: m(9.5), v: 0 };
  }
  Hb.root.updateMatrixWorld(true); Rb.root.updateMatrixWorld(true);
  // ---- câmera ----
  const cam = cena.cam || 'geral', alvo = cena.alvo || 'moto', hp = Hb.root.getWorldPosition(_w[3].clone()), q = Hb.root.getWorldQuaternion(new T.Quaternion());
  const fwd = new T.Vector3(0, 0, 1).applyQuaternion(q), rgt = new T.Vector3(-1, 0, 0).applyQuaternion(q), up = new T.Vector3(0, 1, 0);
  let cp = new T.Vector3(), lk = new T.Vector3(), fov = 55;
  const sh = (a) => Math.sin(lt * 7.3) * a;
  if (!act.ride) {
    const B0 = tp(m(14), 0, 0), center = tp(m(9), 0, 1.0);
    if (cam === 'geral') { cp.copy(tp(m(9) + 11.5 - 2.2 * u, .2 - .6 * u, 1.45)); lk.copy(center).add(new T.Vector3(0, .1, 0)); fov = 56; }
    else if (cam === 'rosto') { A.head.getWorldPosition(lk); const bpos = tp(m(14) + 2.2 - .5 * u, -.4, 0); cp.set(bpos.x, lk.y + .06, bpos.z); fov = 42; }
    else if (cam === 'aereo') { cp.copy(tp(m(14) + 7, 0, 11 - 1.5 * u)); lk.copy(center); fov = 54; }
    else { const a = ANCH[cam === 'closeup' ? alvo : 'moto'] || ANCH.moto; anchorCam(a, Hb, u, cp, lk); fov = a.fov; if (alvo === 'piloto' && cam === 'closeup') { A.head.getWorldPosition(lk); cp.copy(lk).add(new T.Vector3(.2, .05, 1.5 - .4 * u).applyQuaternion(new T.Quaternion().setFromAxisAngle(up, 0))); } }
    // personagens olham para a câmera
    [[A], [Bc]].forEach(([ch]) => { const p = ch.g.position; ch.g.rotation.y = Math.atan2(cp.x - p.x, cp.z - p.z); });
  } else {
    if (cam === 'geral') { cp.copy(hp).addScaledVector(fwd, -9 + 2 * u).addScaledVector(rgt, 5.5).addScaledVector(up, 2.6); lk.copy(hp).addScaledVector(fwd, 3).addScaledVector(up, 1); fov = 58; }
    else if (cam === 'lateral') { cp.copy(hp).addScaledVector(rgt, 6.2 - 1.2 * u).addScaledVector(fwd, 1.2 - 2.4 * u).addScaledVector(up, 1.2); lk.copy(hp).addScaledVector(up, 1.0); fov = 46; }
    else if (cam === 'seguindo') { cp.copy(hp).addScaledVector(fwd, -4.3).addScaledVector(rgt, .5).addScaledVector(up, 2.0 + sh(.01)); lk.copy(hp).addScaledVector(fwd, 7).addScaledVector(up, 1.1); fov = 58; }
    else if (cam === 'frente') { cp.copy(hp).addScaledVector(fwd, 5 - 1.4 * u).addScaledVector(rgt, .5).addScaledVector(up, 1.2); lk.copy(hp).addScaledVector(up, 1.45); fov = 52; }
    else if (cam === 'rosto') { PK.cA.head.getWorldPosition(lk); cp.copy(lk).addScaledVector(fwd, 1.25 - .15 * u).addScaledVector(rgt, .45).addScaledVector(up, .05); fov = 44; }
    else if (cam === 'aereo') { cp.copy(hp).addScaledVector(fwd, -7).addScaledVector(rgt, 4).addScaledVector(up, 15 - 2 * u); lk.copy(hp).addScaledVector(fwd, 3); fov = 56; }
    else { const a = ANCH[alvo] || ANCH.moto; anchorCam(a, Hb, u, cp, lk); fov = a.fov; if (alvo === 'piloto') { PK.cA.head.getWorldPosition(lk); cp.copy(lk).addScaledVector(fwd, 1.3).addScaledVector(rgt, .5).addScaledVector(up, .1); } }
    cp.y += sh(.012); lk.y += sh(.01);
  }
  if (cp.y < .12) cp.y = .12;
  camera.position.copy(cp); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(lk);
  // ---- destaques ----
  const pulse = .5 + .5 * Math.sin(lt * 9); let gk = null;
  Object.values(Hb.glow).forEach(l => l.forEach(x => x.visible = false));
  if (cena.dest === 'brilho' && ['suspensao', 'corrente', 'farol', 'pneu', 'painel'].includes(alvo)) { gk = alvo === 'corrente' ? (mods.includes('corrente') ? 'corrente2' : 'corrente') : alvo; Hb.glow[gk].forEach(x => { x.visible = true; x.scale.setScalar(1.12 + .1 * pulse); }); Hb.ym.opacity = .55 + .4 * pulse; }
  PK.arrow.visible = false;
  if (cena.dest === 'seta') {
    const t3 = new T.Vector3(); let a = ANCH[alvo] || ANCH.moto; t3.set(a.p[0], a.p[1], a.p[2]); Hb.root.localToWorld(t3); if (alvo === 'piloto') PK.cA.head.getWorldPosition(t3);
    const dist = cp.distanceTo(t3), s = Math.max(dist * .075, .12); PK.arrow.scale.setScalar(s); PK.arrow.position.copy(t3).addScaledVector(up, s * (1.2 + .5 * Math.abs(Math.sin(lt * 5)))); PK.arrow.quaternion.copy(camera.quaternion); PK.arrow.rotateY(0); PK.arrow.visible = true;
  }
  // ---- poeira ----
  const dm = PK.dm; let n = 0; const rd = rng(5);
  const emit = (J, o, cnt, wide) => { if (!o) return; const posr = J.root.position; const fw2 = new T.Vector3(0, 0, 1).applyQuaternion(J.root.getWorldQuaternion(new T.Quaternion()));
    for (let k = 0; k < cnt && n < 220; k++, n++) { const ph = ((lt * 2.2 + k / cnt) % 1), age = ph * 1.1, rr = rd(), r2 = rd(), r3 = rd(); const sc = Math.sin(PI * ph) * (.25 + .6 * rr) * (wide ? 1.5 : 1);
      dm.position.copy(posr).addScaledVector(fw2, -(o.v || 0) * age - .9).add(new T.Vector3((r2 - .5) * (.8 + age * 2.5), .12 + age * .9 * r3, (r3 - .5) * .8)); if (wide && o.slide) dm.position.addScaledVector(rgt, o.slide * age * 3);
      dm.rotation.set(rr * 6, r2 * 6, 0); dm.scale.setScalar(sc); dm.updateMatrix(); PK.dust.setMatrixAt(n, dm.matrix); } };
  if (act.ride && act.dust) { const ho = act.hero(lt), ro = act.rival(lt); if (!ho.air) emit(Hb, ho, 16 * act.dust, act.dust > 1); emit(Rb, ro, 10, false);
    if (act.jump && lt > act.jump.tl + act.jump.ta && lt < act.jump.tl + act.jump.ta + .8) emit(Hb, { v: 2 }, 24, true); }
  dm.scale.setScalar(0); dm.position.set(0, -50, 0); dm.updateMatrix(); for (let k = n; k < 220; k++) PK.dust.setMatrixAt(k, dm.matrix); PK.dust.instanceMatrix.needsUpdate = true;
  // ---- luz, céu e nuvens acompanham a câmera ----
  const fc = lk.clone(); PK.sun.target.position.copy(fc); PK.sun.position.copy(fc).add(night ? new T.Vector3(-30, 60, 40) : new T.Vector3(45, 80, 30));
  PK.sky.position.copy(cp); PK.stars.position.copy(cp); PK.hills.position.set(cp.x, -8, cp.z); PK.clouds.position.set(cp.x + lt * 2, 0, cp.z);
  const hl = Hb.headlight.getWorldPosition(new T.Vector3()); PK.hl.position.copy(hl).addScaledVector(fwd, 1.2); PK.hl.intensity = night ? 2.2 : 0;
  renderer.render(scene, camera);
}
function anchorCam(a, J, u, cp, lk) {
  const p = new T.Vector3(a.p[0], a.p[1], a.p[2]), c = new T.Vector3(a.c[0], a.c[1], a.c[2]).sub(p);
  c.applyAxisAngle(new T.Vector3(0, 1, 0), -.4 + .8 * u).multiplyScalar(1 - .1 * u);
  cp.copy(p).add(c); J.root.localToWorld(cp); lk.copy(p); J.root.localToWorld(lk);
}
function resize(w, h) { W = w; Hh = h; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
window.Anim3D = { init, render: drawFrame, resize, OPCOES, get canvas() { return renderer && renderer.domElement; }, LEN };
})();
