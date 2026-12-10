// Ljud och musik som skapas direkt i webbläsaren (Web Audio). Inga ljudfiler.

let ctx = null, huvud = null, effektBus = null, musikBus = null, brus = null;
let motor = null, sladd = null;
let ljudPa = true, musikPa = true;

export function startaLjud() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  huvud = ctx.createGain(); huvud.gain.value = 0.7;
  const komp = ctx.createDynamicsCompressor();
  huvud.connect(komp).connect(ctx.destination);
  effektBus = ctx.createGain(); effektBus.gain.value = ljudPa ? 1 : 0; effektBus.connect(huvud);
  musikBus = ctx.createGain(); musikBus.gain.value = musikPa ? 0.32 : 0; musikBus.connect(huvud);
  brus = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = brus.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // Motor: två oscillatorer genom ett lågpassfilter
  const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  o1.type = "sawtooth"; o2.type = "square"; o2.detune.value = 7;
  f.type = "lowpass"; f.frequency.value = 600; f.Q.value = 3;
  g.gain.value = 0;
  const g2 = ctx.createGain(); g2.gain.value = 0.5;
  o1.connect(f); o2.connect(g2).connect(f); f.connect(g).connect(effektBus);
  o1.start(); o2.start();
  motor = { o1, o2, f, g };
  // Sladd: brus genom bandpass
  const k = ctx.createBufferSource(); k.buffer = brus; k.loop = true;
  const sf = ctx.createBiquadFilter(); sf.type = "bandpass"; sf.frequency.value = 1800; sf.Q.value = 2;
  const sg = ctx.createGain(); sg.gain.value = 0;
  k.connect(sf).connect(sg).connect(effektBus); k.start();
  sladd = { f: sf, g: sg };
}

export function stallIn(ljud, musik) {
  ljudPa = ljud; musikPa = musik;
  if (!ctx) return;
  effektBus.gain.setTargetAtTime(ljud ? 1 : 0, ctx.currentTime, 0.05);
  musikBus.gain.setTargetAtTime(musik ? 0.32 : 0, ctx.currentTime, 0.1);
}

function ton(frek, start, langd, typ = "sine", volym = 0.2, slut = null, bus = effektBus) {
  if (!ctx) return;
  const t = ctx.currentTime + start, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = typ; o.frequency.setValueAtTime(frek, t);
  if (slut) o.frequency.exponentialRampToValueAtTime(slut, t + langd);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volym, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + langd);
  o.connect(g).connect(bus); o.start(t); o.stop(t + langd + 0.05);
}
function smack(frek, langd, volym, q = 1, typ = "bandpass", start = 0, bus = effektBus) {
  if (!ctx) return;
  const t = ctx.currentTime + start, k = ctx.createBufferSource(); k.buffer = brus;
  const f = ctx.createBiquadFilter(); f.type = typ; f.frequency.value = frek; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(volym, t); g.gain.exponentialRampToValueAtTime(0.0001, t + langd);
  k.connect(f).connect(g).connect(bus); k.start(t, Math.random() * 0.5); k.stop(t + langd + 0.02);
}

// Anropas varje bildruta
export function uppdateraMotor(fart, maxfart, boost, drift, pa) {
  if (!motor) return;
  const t = ctx.currentTime, r = Math.max(0, fart) / maxfart;
  const v = (r * 2.2) % 1;   // "växlar"
  const f = 55 + r * 70 + v * 40 + (boost ? 30 : 0);
  motor.o1.frequency.setTargetAtTime(f, t, 0.05);
  motor.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
  motor.f.frequency.setTargetAtTime(400 + r * 1600 + (boost ? 1200 : 0), t, 0.08);
  motor.g.gain.setTargetAtTime(pa ? 0.09 + r * 0.07 : 0, t, 0.1);
  sladd.g.gain.setTargetAtTime(pa && drift ? 0.09 : 0, t, 0.05);
  sladd.f.frequency.setTargetAtTime(1500 + r * 900, t, 0.1);
}

export const nedrakning = (sista) => ton(sista ? 880 : 440, 0, sista ? 0.6 : 0.25, "square", 0.12);
export const driftNiva = (n) => ton([0, 700, 950, 1250][n], 0, 0.15, "triangle", 0.12);
export const miniturbo = (n) => { smack(900 + n * 300, 0.35, 0.35, 0.8, "highpass"); ton(200, 0, 0.3, "sawtooth", 0.08, 500); };
export const turbo = () => { smack(800, 0.6, 0.45, 0.6, "highpass"); ton(150, 0, 0.6, "sawtooth", 0.1, 600); };
export const kristall = () => { [0, 4, 7, 12].forEach((n, i) => ton(1046 * Math.pow(2, n / 12), i * 0.04, 0.2, "sine", 0.1)); smack(6000, 0.15, 0.2, 1, "highpass"); };
export const rulettTick = () => ton(1400 + Math.random() * 400, 0, 0.04, "square", 0.04);
export const foremalKlart = () => ton(1568, 0, 0.25, "triangle", 0.12);
export const krock = (s) => { smack(300, 0.25, Math.min(0.6, s * 0.05), 1.5); ton(90, 0, 0.2, "sine", Math.min(0.3, s * 0.03), 50); };
export const landning = (s) => ton(80, 0, 0.18, "sine", Math.min(0.4, s * 0.03), 45);
export const explosion = () => { smack(200, 0.8, 0.7, 0.5, "lowpass"); ton(70, 0, 0.6, "sine", 0.4, 30); };
export const skott = () => { smack(2500, 0.3, 0.3, 1.5); ton(600, 0, 0.3, "sawtooth", 0.06, 180); };
export const skold = () => [0, 7, 12].forEach((n, i) => ton(660 * Math.pow(2, n / 12), i * 0.06, 0.3, "triangle", 0.1));
export const snurr = () => { ton(500, 0, 0.6, "triangle", 0.12, 150); smack(1200, 0.5, 0.25, 2); };
export const olja = () => smack(400, 0.25, 0.3, 3, "lowpass");
export const varv = () => [0, 7].forEach((n, i) => ton(880 * Math.pow(2, n / 12), i * 0.12, 0.3, "square", 0.08));
export const mal = (placering) => {
  const glad = placering <= 3;
  (glad ? [0, 4, 7, 12, 16, 19, 24] : [0, 3, 7, 12]).forEach((n, i) => ton(523 * Math.pow(2, n / 12), i * 0.11, 0.4, "square", 0.08));
};
export const klick = () => ton(1200, 0, 0.05, "triangle", 0.08);

// ---------- Musik: en enkel egen slinga per bana ----------
let musikTimer = null, nastaTakt = 0, steg16 = 0, skala = [], bas = [], melodi = [];
export function startaMusik(fro) {
  if (!ctx) return;
  stoppaMusik();
  let s = fro * 7919 + 13;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const rot = [45, 50, 43, 48][fro % 4];   // MIDI-grundton
  skala = [0, 2, 4, 7, 9, 12, 14, 16];
  const ackord = [0, 5, 3, 4].map((i) => [0, 7, 5, 9, 2][i]);
  bas = []; melodi = [];
  for (let t = 0; t < 4; t++) for (let i = 0; i < 16; i++) {
    bas.push(i % 4 === 2 || i % 8 === 0 ? rot + ackord[t] + (i % 8 === 6 ? 12 : 0) : null);
    melodi.push(r() < (i % 2 ? 0.25 : 0.55) ? rot + 24 + ackord[t] + skala[Math.floor(r() * skala.length)] : null);
  }
  nastaTakt = ctx.currentTime + 0.1; steg16 = 0;
  musikTimer = setInterval(schemalagg, 50);
}
export function stoppaMusik() { if (musikTimer) clearInterval(musikTimer); musikTimer = null; }
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
function schemalagg() {
  const sek16 = 60 / 132 / 4;
  while (nastaTakt < ctx.currentTime + 0.2) {
    const i = steg16 % 64, start = nastaTakt - ctx.currentTime;
    if (i % 4 === 0) { ton(150, start, 0.18, "sine", 0.6, 45, musikBus); }
    if (i % 8 === 4) smack(2000, 0.12, 0.35, 0.7, "bandpass", start, musikBus);
    if (i % 2 === 1) smack(8000, 0.04, 0.12, 1, "highpass", start, musikBus);
    if (bas[i]) ton(midi(bas[i]), start, sek16 * 1.8, "sawtooth", 0.13, null, musikBus);
    if (melodi[i]) ton(midi(melodi[i]), start, sek16 * 1.5, "square", 0.05, null, musikBus);
    nastaTakt += sek16; steg16++;
  }
}
