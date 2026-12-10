// Fartfest – huvudfilen: rendering, kamera, styrning, effekter, HUD, menyer och loppets gång.

import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { BANOR, TEMA, skapaBana, byggBana } from "./bana.js";
import { FORARE, byggKart } from "./kart.js";
import { Partiklar, Sladdspar, byggHimmel, byggStjarnor, Fartstreck } from "./effekter.js";
import { skapaLopp, FOREMAL, NIVAER } from "./lopp.js";
import * as ljud from "./ljud.js";

const $ = (id) => document.getElementById(id);

// ---------- Inställningar och sparat ----------
const INST = "fartfest-installningar", REKORD = "fartfest-rekord";
const inst = Object.assign({ grafik: "snygg", styrning: "dra", kanslighet: "normal", styrhjalp: "pa", ljud: "pa", musik: "pa", vibration: "pa", niva: "normal", forare: 0, bana: 0 },
  JSON.parse(localStorage.getItem(INST) || "{}"));
const sparaInst = () => localStorage.setItem(INST, JSON.stringify(inst));
const rekord = JSON.parse(localStorage.getItem(REKORD) || "{}");
const vibrera = (ms) => { if (inst.vibration === "pa" && navigator.vibrate) navigator.vibrate(ms); };
const KVAL = inst.grafik;                    // max | snygg | snabb
const snabb = KVAL === "snabb";

// ---------- Renderare ----------
const duk = $("duk");
const renderare = new THREE.WebGLRenderer({ canvas: duk, antialias: snabb, powerPreference: "high-performance" });
renderare.setPixelRatio(Math.min(devicePixelRatio, KVAL === "max" ? 2 : KVAL === "snygg" ? 1.5 : 1));
renderare.shadowMap.enabled = true;
renderare.shadowMap.type = snabb ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderare.toneMapping = THREE.ACESFilmicToneMapping;
const pmrem = new THREE.PMREMGenerator(renderare);

const kamera = new THREE.PerspectiveCamera(65, 1, 0.1, 2500);
let scen = new THREE.Scene();
let komponerare = null, bloom = null, renderPass = null;
if (!snabb) {
  komponerare = new EffectComposer(renderare, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  renderPass = new RenderPass(scen, kamera);
  komponerare.addPass(renderPass);
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), KVAL === "max" ? 0.7 : 0.55, 0.55, 0.9);
  komponerare.addPass(bloom);
  komponerare.addPass(new OutputPass());
}
function storlek() {
  const w = innerWidth, h = innerHeight;
  renderare.setSize(w, h, false);
  if (komponerare) { komponerare.setPixelRatio(renderare.getPixelRatio()); komponerare.setSize(w, h); if (KVAL === "snygg") bloom.resolution.set(w / 2, h / 2); }
  kamera.aspect = w / h;
  basFov = Math.max(52, Math.min(88, 2 * Math.atan(Math.tan((78 * Math.PI) / 360) / kamera.aspect) * 180 / Math.PI));
  kamera.fov = basFov;
  kamera.updateProjectionMatrix();
  for (const p of [glod, rok]) if (p) p.skala(h * renderare.getPixelRatio());
}
let basFov = 65;
addEventListener("resize", storlek);

// ---------- Lägen ----------
let lage = "meny";   // meny | forarval | banval | laddar | nedrakning | lopp | mal | paus | resultat
let lopp = null, bana = null, banModell = null, modeller = [], banIndex = inst.bana;
let glod = null, rok = null, sladd = null, streck = null;
let solLjus = null, strålkastare = null;
let nedTid = 0, malTid = 0, ackTid = 0;
const kam = { pos: new THREE.Vector3(), mal: new THREE.Vector3(), yaw: 0, skak: 0, fov: 65 };

// ---------- Utställningsrummet (menyn) ----------
const rum = new THREE.Scene();
const rumKam = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
let rumKart = null, rumVinkel = 0;
{
  rum.background = new THREE.Color(0x14121f);
  rum.fog = new THREE.Fog(0x14121f, 12, 30);
  const envRum = new THREE.Scene();
  envRum.add(new THREE.Mesh(new THREE.SphereGeometry(20, 16, 8), new THREE.MeshBasicMaterial({ color: 0x1a1828, side: THREE.BackSide })));
  for (const [x, y, z, f, s] of [[0, 12, 0, 0xffffff, 2.2], [-10, 4, 6, 0xff3d6e, 1.0], [10, 4, 6, 0xffb13d, 1.0], [0, 3, -12, 0x6ab0ff, 0.8]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(f).multiplyScalar(s), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); envRum.add(m);
  }
  rum.environment = pmrem.fromScene(envRum, 0.02).texture;
  const golv = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ color: 0x1b1a26, roughness: 0.55, metalness: 0.1 }));
  golv.rotation.x = -Math.PI / 2; golv.receiveShadow = true; rum.add(golv);
  const platta = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.1, 0.12, 64), new THREE.MeshStandardMaterial({ color: 0x2a2838, roughness: 0.3, metalness: 0.6 }));
  platta.position.y = 0.06; platta.receiveShadow = true; rum.add(platta);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.03, 8, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.8, 1.4) }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.12; rum.add(ring);
  const spot = new THREE.SpotLight(0xffffff, 90, 30, 0.5, 0.5, 1.6);
  spot.position.set(3, 9, 5); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024);
  rum.add(spot, new THREE.HemisphereLight(0x9a90ff, 0x201828, 0.6));
  const kant = new THREE.DirectionalLight(0xff8ab0, 1.5); kant.position.set(-6, 3, -5); rum.add(kant);
  const fyll = new THREE.DirectionalLight(0xffffff, 1.2); fyll.position.set(4, 3, 8); rum.add(fyll);
}
const rumKarts = new Map();
function visaRumKart(i) {
  if (rumKart) rum.remove(rumKart.rot);
  if (!rumKarts.has(i)) {
    const m = byggKart(FORARE[i], snabb);
    m.rot.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
    rumKarts.set(i, m);
  }
  rumKart = rumKarts.get(i);
  rumKart.rot.position.set(0, 0.12, 0);
  rum.add(rumKart.rot);
}

// ---------- Bygga ett lopp ----------
function rensaScen() {
  scen.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) for (const m of [].concat(o.material)) { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); }
  });
}

function byggLopp(index) {
  if (scen) rensaScen();
  scen = new THREE.Scene();
  if (renderPass) renderPass.scene = scen;
  const def = BANOR[index];
  const tema = TEMA[def.tema];
  bana = skapaBana(def);
  banModell = byggBana(bana, snabb);
  scen.add(banModell.grupp);

  // Himmel, dimma, ljus
  const himmel = byggHimmel(tema.himmel, tema.solRiktning);
  scen.add(himmel);
  if (def.tema === "natt") scen.add(byggStjarnor());
  scen.fog = new THREE.Fog(tema.dimma[0], tema.dimma[1], tema.dimma[2]);
  renderare.toneMappingExposure = tema.exponering;
  const hemi = new THREE.HemisphereLight(tema.hemi[0], tema.hemi[1], tema.hemi[2]);
  scen.add(hemi);
  solLjus = new THREE.DirectionalLight(tema.sol, tema.solStyrka);
  solLjus.castShadow = true;
  const sk = KVAL === "max" ? 4096 : KVAL === "snygg" ? 2048 : 1024;
  solLjus.shadow.mapSize.set(sk, sk);
  Object.assign(solLjus.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 260 });
  solLjus.shadow.bias = -0.0003; solLjus.shadow.normalBias = 0.04;
  scen.add(solLjus, solLjus.target);

  // Miljöljus (speglingar i lacken) från himlen och marken
  {
    const env = new THREE.Scene();
    const h2 = byggHimmel(tema.himmel, tema.solRiktning); h2.scale.setScalar(0.01); env.add(h2);
    const mark = new THREE.Mesh(new THREE.CircleGeometry(12, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(tema.mark).multiplyScalar(0.6) }));
    mark.rotation.x = -Math.PI / 2; mark.position.y = -1; env.add(mark);
    if (def.tema === "natt") {
      for (const [x, z, f] of [[-8, 0, 0xff2fd0], [8, 0, 0x2fd8ff], [0, 8, 0xffb13d], [0, -8, 0x8a5aff]]) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(f).multiplyScalar(4), side: THREE.DoubleSide }));
        p.position.set(x, 0.5, z); p.lookAt(0, 0.5, 0); env.add(p);
      }
    } else {
      const s = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(10, 9, 7) }));
      s.position.set(...tema.solRiktning.map((v) => v * 14)); env.add(s);
    }
    scen.environment = pmrem.fromScene(env, 0.02).texture;
    scen.environmentIntensity = def.tema === "natt" ? 1.0 : 0.85;
  }

  // Deltagare: spelaren plus sju datorförare
  const ovriga = FORARE.map((_, i) => i).filter((i) => i !== inst.forare).sort(() => Math.random() - 0.5);
  const spelarPlats = 5;
  const deltagare = [];
  let o = 0;
  for (let i = 0; i < 8; i++) deltagare.push(i === spelarPlats ? FORARE[inst.forare] : FORARE[ovriga[o++]]);
  lopp = skapaLopp(bana, deltagare, spelarPlats, inst.niva, handelse);
  banModell.anim.kristaller.forEach((k) => lopp.lador.push(k));
  modeller = deltagare.map((f) => {
    const m = byggKart(f, snabb);
    scen.add(m.rot);
    return { ...m, spinn: 0, driftVinkel: 0, studs: 0, bakSpar: [null, null], avgasTid: 0 };
  });

  // Strålkastare på spelarens kart när det är mörkt
  strålkastare = null;
  if (def.tema === "natt") {
    strålkastare = new THREE.SpotLight(0xfff0d8, 60, 45, 0.55, 0.6, 1.2);
    strålkastare.castShadow = false;
    scen.add(strålkastare, strålkastare.target);
  }

  // Effekter
  glod = new Partiklar(scen, snabb ? 1200 : 2600, true);
  rok = new Partiklar(scen, snabb ? 600 : 1400, false);
  sladd = new Sladdspar(scen, snabb ? 1200 : 3000);
  scen.add(kamera);
  streck = new Fartstreck(kamera);
  storlek();
  byggKarta();

  // Pooler för olja, projektiler och tryckvågor
  oljaMesher.length = 0; projMesher.clear(); vagor.length = 0;
  const oljaMat = new THREE.MeshPhysicalMaterial({ color: 0x050508, roughness: 0.02, metalness: 0.6, iridescence: 1, iridescenceIOR: 1.9, clearcoat: 1 });
  const oljaGeo = (() => {
    const s = new THREE.Shape();
    for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2, r = 1.5 + Math.sin(a * 3) * 0.25 + Math.cos(a * 5) * 0.15; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const g = new THREE.ShapeGeometry(s, 24); g.rotateX(-Math.PI / 2); return g;
  })();
  for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(oljaGeo, oljaMat); m.visible = false; m.receiveShadow = true; scen.add(m); oljaMesher.push(m); }
  for (let i = 0; i < 6; i++) {
    const v = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.6, 0.6), transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    v.rotation.x = -Math.PI / 2; v.visible = false; scen.add(v); vagor.push({ mesh: v, t: 1 });
  }

  // Kameran börjar framför spelaren
  const sp = lopp.spelare;
  kam.yaw = sp.yaw;
  kam.pos.set(sp.x - Math.sin(sp.yaw) * 8, sp.y + 2, sp.z - Math.cos(sp.yaw) * 8);
  kam.mal.set(sp.x, sp.y + 0.8, sp.z);
  nedTid = 0; malTid = 0; ackTid = 0;
  for (const l of scen.getObjectByProperty ? [] : []) l;
}

const oljaMesher = [], projMesher = new Map(), vagor = [];

// ---------- Händelser från loppet ----------
const tmpV = new THREE.Vector3();
function handelse(namn, d) {
  const k = d.kart, arSpelare = k && k === lopp.spelare;
  const nara = k ? Math.hypot(k.x - lopp.spelare.x, k.z - lopp.spelare.z) < 60 : true;
  switch (namn) {
    case "driftStart": break;
    case "driftNiva": if (arSpelare) { ljud.driftNiva(d.niva); vibrera(8); } break;
    case "miniturbo":
      if (arSpelare) { ljud.miniturbo(d.niva); vibrera(20); kam.skak = 0.25; }
      if (nara) flamSkur(k, modeller[k.id], 14 + d.niva * 8);
      break;
    case "turboplatta": if (arSpelare) { ljud.turbo(); vibrera(15); } break;
    case "turbo": if (arSpelare) { ljud.turbo(); vibrera(25); kam.skak = 0.3; } if (nara) flamSkur(k, modeller[k.id], 30); break;
    case "kristall": {
      const l = d.lada;
      for (let i = 0; i < 22; i++) {
        const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, v = 4 + Math.random() * 6;
        glod.skapa({ x: l.pos.x, y: l.pos.y, z: l.pos.z, vx: Math.cos(a) * v * Math.sqrt(1 - u * u), vy: u * v + 2, vz: Math.sin(a) * v * Math.sqrt(1 - u * u),
          liv: 0.6 + Math.random() * 0.4, s0: 0.35, s1: 0.05, r: 0.6, g: 1.2, b: 2.4, r1: 1.4, g1: 0.6, b1: 2, tyngd: 9, drag: 1.5 });
      }
      if (arSpelare) { ljud.kristall(); vibrera(12); rulettStart = performance.now(); }
      break;
    }
    case "foremalKlart": if (arSpelare) ljud.foremalKlart(); break;
    case "barriar":
      if (arSpelare) { ljud.krock(d.styrka); vibrera(30); kam.skak = Math.min(0.6, d.styrka * 0.04); }
      if (nara) gnistSkur(d.x, d.y + 0.4, d.z, 12, [2, 1.3, 0.4]);
      break;
    case "kartKrock":
      if (d.a === lopp.spelare || d.b === lopp.spelare) { ljud.krock(d.styrka); vibrera(25); kam.skak = 0.3; }
      gnistSkur(d.x, d.y, d.z, 10, [2, 1.6, 0.6]);
      break;
    case "landning":
      if (arSpelare) { ljud.landning(d.styrka); vibrera(20); kam.skak = Math.min(0.5, d.styrka * 0.03); }
      modeller[k.id].studs = Math.min(1, d.styrka / 12);
      if (nara) dammSkur(k, 10);
      break;
    case "skott": if (nara) ljud.skott(); break;
    case "skold": if (arSpelare) ljud.skold(); break;
    case "skoldBrast": ljud.skold(); gnistSkur(k.x, k.y + 0.8, k.z, 30, [0.6, 1.4, 2.4]); break;
    case "olja": if (arSpelare) ljud.olja(); break;
    case "traff":
      if (arSpelare) { ljud.snurr(); vibrera([40, 40, 60]); kam.skak = 0.6; }
      break;
    case "explosion": explosion(d.x, d.y, d.z, d.typ); if (Math.hypot(d.x - lopp.spelare.x, d.z - lopp.spelare.z) < 70) ljud.explosion(); break;
    case "studs": gnistSkur(d.x, d.y, d.z, 6, [1.6, 0.6, 2.4]); break;
    case "varv":
      if (arSpelare) { ljud.varv(); visaStort(k.varv === bana.def.varv ? "SISTA VARVET" : `VARV ${k.varv}`, true); }
      break;
    case "mal":
      if (arSpelare) {
        lage = "mal"; malTid = 0;
        ljud.mal(k.slutPlacering);
        visaStort(k.slutPlacering === 1 ? "VINST!" : "MÅL!");
        $("kontroller").hidden = true;
        sparaRekord(k);
      }
      break;
    case "kristallTillbaka": break;
  }
}
let rulettStart = 0;

// ---------- Effekter ----------
function gnistSkur(x, y, z, n, [r, g, b]) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 4 + Math.random() * 8;
    glod.skapa({ x, y, z, vx: Math.cos(a) * v, vy: 2 + Math.random() * 6, vz: Math.sin(a) * v, liv: 0.3 + Math.random() * 0.4, s0: 0.22, s1: 0.04, r, g, b, tyngd: 18, drag: 1 });
  }
}
function dammSkur(k, n) {
  const c = bana.def.tema === "sno" ? [0.95, 0.97, 1] : bana.def.tema === "natt" ? [0.35, 0.35, 0.4] : [0.75, 0.68, 0.55];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    rok.skapa({ x: k.x + Math.cos(a) * 1.2, y: k.y + 0.2, z: k.z + Math.sin(a) * 1.2, vx: Math.cos(a) * 3, vy: 1 + Math.random(), vz: Math.sin(a) * 3,
      liv: 0.8 + Math.random() * 0.5, s0: 0.8, s1: 2.6, r: c[0], g: c[1], b: c[2], a0: 0.55, a1: 0, drag: 2 });
  }
}
function flamSkur(k, m, n) {
  const vy = m.rot.rotation.y;
  for (const lp of m.avgas) for (let i = 0; i < n / 2; i++) {
    const p = lokalTillVarld(k, vy, lp.x, lp.y, lp.z);
    const bx = Math.sin(vy), bz = Math.cos(vy);
    const v = 6 + Math.random() * 6;
    glod.skapa({ x: p.x, y: p.y, z: p.z, vx: bx * v + k.vx * 0.8 + (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 2, vz: bz * v + k.vz * 0.8 + (Math.random() - 0.5) * 2,
      liv: 0.25 + Math.random() * 0.2, s0: 0.7, s1: 0.1, r: 0.6, g: 0.8, b: 2.5, r1: 2.6, g1: 0.8, b1: 0.1, drag: 3 });
  }
}
function explosion(x, y, z, typ) {
  const farg = typ === "boll" ? [1.6, 0.5, 2.6] : [2.6, 1.2, 0.3];
  for (let i = 0; i < 50; i++) {
    const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, v = 5 + Math.random() * 12, w = Math.sqrt(1 - u * u);
    glod.skapa({ x, y, z, vx: Math.cos(a) * w * v, vy: Math.abs(u) * v + 2, vz: Math.sin(a) * w * v, liv: 0.4 + Math.random() * 0.5, s0: 1.0, s1: 0.1,
      r: farg[0], g: farg[1], b: farg[2], r1: 1.5, g1: 0.3, b1: 0.1, tyngd: 6, drag: 2.5 });
  }
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 4;
    rok.skapa({ x, y, z, vx: Math.cos(a) * v, vy: 2 + Math.random() * 3, vz: Math.sin(a) * v, liv: 1.2 + Math.random(), s0: 1.5, s1: 5, r: 0.25, g: 0.23, b: 0.25, a0: 0.7, a1: 0, drag: 1.5 });
  }
  const v = vagor.find((w) => w.t >= 1);
  if (v) { v.t = 0; v.mesh.position.set(x, y - 0.4, z); v.mesh.visible = true; v.mesh.material.color.setRGB(...farg); }
}
function lokalTillVarld(k, yaw, lx, ly, lz) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return tmpV.set(k.x + c * lx + s * lz, k.y + ly, k.z - s * lx + c * lz);
}

// ---------- Uppdatera grafiken för kartarna ----------
const DRIFTFARG = [[0.9, 0.9, 1.0], [0.4, 0.75, 2.4], [2.6, 1.1, 0.25], [2.0, 0.45, 2.6]];
function synkaKartar(dt, tid) {
  const sp = lopp.spelare;
  for (const k of lopp.karts) {
    const m = modeller[k.id];
    const avst = Math.hypot(k.x - sp.x, k.z - sp.z);
    // Driftvinkel och snurr
    const malDrift = k.drift.aktiv ? k.drift.dir * 0.42 : 0;
    m.driftVinkel += (malDrift - m.driftVinkel) * Math.min(1, dt * 8);
    if (k.snurr > 0) m.spinn += dt * 13; else m.spinn = Math.round(m.spinn / (Math.PI * 2)) * Math.PI * 2 * 0 + m.spinn * Math.max(0, 1 - dt * 10);
    const vy = k.yaw - m.driftVinkel + m.spinn;
    m.rot.position.set(k.x, k.y, k.z);
    m.rot.rotation.order = "YXZ";
    m.rot.rotation.y = vy;
    // Lutning längs vägen (nosen upp i backe)
    const fx = -Math.sin(k.yaw), fz = -Math.cos(k.yaw);
    const q = bana.fraga(k.x, k.z, k.idx, 3);
    const dot = fx * q.tx + fz * q.tz;
    const malPitch = k.iLuften ? Math.max(-0.35, Math.min(0.35, k.vy * 0.02)) : k.lutning * dot;
    m.rot.rotation.x += (malPitch - m.rot.rotation.x) * Math.min(1, dt * 10);
    // Kaross: rullning i svängar, gungning av motorn, studs vid landning
    const fartR = Math.min(1, Math.abs(k.fart) / 30);
    const rull = -k.styr * 0.07 * fartR - (k.drift.aktiv ? k.drift.dir * 0.06 : 0);
    m.kaross.rotation.z += (rull - m.kaross.rotation.z) * Math.min(1, dt * 8);
    m.kaross.position.y = Math.sin(tid * 38 + k.id) * 0.006 * (0.3 + fartR) - m.studs * 0.08;
    m.kaross.rotation.x = (k.boost > 0 ? -0.025 : 0) + Math.sin(tid * 23 + k.id * 2) * 0.004;
    m.studs = Math.max(0, m.studs - dt * 4);
    m.kaross.scale.y = 1 - m.studs * 0.12;
    // Hjul
    for (const h of m.hjul) {
      h.snurr.rotation.x -= (k.fart * dt) / h.r;
      if (h.fram) h.styr.rotation.y = -k.styr * 0.42;
    }
    m.ratt.rotation.z = -k.styr * 1.3;
    m.forare.userData.armar.rotation.z = -k.styr * 0.25;
    m.forare.userData.huvud.rotation.z = k.styr * 0.2 + (k.drift.aktiv ? k.drift.dir * 0.12 : 0);
    m.forare.userData.huvud.rotation.y = -k.styr * 0.3;
    m.forare.rotation.z = -k.styr * 0.06;
    // Sköld
    m.skold.visible = k.skold > 0;
    if (m.skold.visible) { const s = 1 + Math.sin(tid * 8) * 0.03; m.skold.scale.set(s, s, s); m.skold.rotation.y += dt; }
    m.skugga.position.y = 0.03 - (k.iLuften ? 0 : 0);
    m.skugga.visible = true;

    if (avst > 90) { m.bakSpar[0] = m.bakSpar[1] = null; continue; }
    const nara = avst < 45;
    // Bakhjulens markpunkter
    const bak = [lokalTillVarld(k, vy, -0.78, 0.02, 0.82).clone(), lokalTillVarld(k, vy, 0.78, 0.02, 0.82).clone()];
    const glider = k.drift.aktiv && !k.iLuften;
    // Sladdspår
    for (let w = 0; w < 2; w++) {
      if (glider || (k.snurr > 0 && !k.iLuften)) {
        if (m.bakSpar[w]) sladd.lagg(m.bakSpar[w], bak[w], 0.3, k.drift.aktiv ? 0.9 : 0.6);
        m.bakSpar[w] = bak[w];
      } else m.bakSpar[w] = null;
    }
    // Gnistor och rök i drift
    if (glider) {
      const c = DRIFTFARG[k.drift.niva];
      const n = nara ? (k.drift.niva > 0 ? 3 : 1) : 1;
      for (let w = 0; w < 2; w++) for (let i = 0; i < n; i++) {
        const p = bak[w];
        const ut = w === 0 ? -1 : 1;
        glod.skapa({ x: p.x, y: p.y + 0.05, z: p.z, vx: Math.sin(vy) * 4 + Math.cos(vy) * ut * (1 + Math.random() * 3) + (Math.random() - 0.5) * 2,
          vy: 1.5 + Math.random() * 3.5, vz: Math.cos(vy) * 4 - Math.sin(vy) * ut * (1 + Math.random() * 3) + (Math.random() - 0.5) * 2,
          liv: 0.2 + Math.random() * 0.25, s0: k.drift.niva ? 0.28 : 0.12, s1: 0.03, r: c[0], g: c[1], b: c[2], tyngd: 22, drag: 1.5 });
      }
      if (nara && Math.random() < 0.6) {
        const p = bak[Math.random() < 0.5 ? 0 : 1];
        const ljus = bana.def.tema === "natt" ? 0.55 : 0.9;
        rok.skapa({ x: p.x, y: p.y + 0.2, z: p.z, vx: (Math.random() - 0.5) * 2, vy: 0.8 + Math.random(), vz: (Math.random() - 0.5) * 2,
          liv: 0.8 + Math.random() * 0.6, s0: 0.6, s1: 2.8, r: ljus, g: ljus, b: ljus * 1.04, a0: 0.35, a1: 0, drag: 2 });
      }
    }
    // Damm utanför vägen
    if (k.offroad && !k.iLuften && Math.abs(k.fart) > 6 && Math.random() < (nara ? 0.8 : 0.3)) {
      const p = bak[Math.random() < 0.5 ? 0 : 1];
      const c = bana.def.tema === "sno" ? [0.97, 0.98, 1] : bana.def.tema === "natt" ? [0.3, 0.3, 0.34] : [0.78, 0.7, 0.55];
      rok.skapa({ x: p.x, y: p.y + 0.2, z: p.z, vx: k.vx * 0.2 + (Math.random() - 0.5) * 3, vy: 1.5 + Math.random() * 2, vz: k.vz * 0.2 + (Math.random() - 0.5) * 3,
        liv: 0.9 + Math.random() * 0.6, s0: 0.7, s1: 3, r: c[0], g: c[1], b: c[2], a0: 0.6, a1: 0, drag: 2, tyngd: 1 });
    }
    // Avgaser: lågor vid turbo, annars lite rök
    m.avgasTid -= dt;
    if (k.boost > 0 && nara) {
      for (const lp of m.avgas) {
        const p = lokalTillVarld(k, vy, lp.x, lp.y, lp.z);
        for (let i = 0; i < 2; i++) {
          const v = 5 + Math.random() * 4, bx = Math.sin(vy), bz = Math.cos(vy);
          glod.skapa({ x: p.x, y: p.y, z: p.z, vx: k.vx + bx * v + (Math.random() - 0.5), vy: 0.6 + Math.random(), vz: k.vz + bz * v + (Math.random() - 0.5),
            liv: 0.16 + Math.random() * 0.1, s0: 0.65, s1: 0.15, r: 0.5, g: 0.7, b: 2.6, r1: 2.8, g1: 0.9, b1: 0.15, drag: 2 });
        }
      }
    } else if (m.avgasTid <= 0 && nara) {
      m.avgasTid = 0.12;
      const lp = m.avgas[Math.random() < 0.5 ? 0 : 1];
      const p = lokalTillVarld(k, vy, lp.x, lp.y, lp.z);
      rok.skapa({ x: p.x, y: p.y, z: p.z, vx: k.vx * 0.9 + Math.sin(vy) * 2, vy: 0.6, vz: k.vz * 0.9 + Math.cos(vy) * 2, liv: 0.5, s0: 0.2, s1: 0.8, r: 0.5, g: 0.5, b: 0.52, a0: 0.25, a1: 0, drag: 3 });
    }
  }
}

// ---------- Kamera ----------
function uppdateraKamera(dt, tid) {
  const sp = lopp.spelare;
  const m = modeller[sp.id];
  let malPos, malTitt;
  if (lage === "nedrakning") {
    // Svep från framsidan runt till bakom kartan
    const t = Math.min(1, nedTid / 3.2), e = 1 - Math.pow(1 - t, 3);
    const v = sp.yaw + Math.PI * (1 - e) + 0.4 * (1 - e);
    const r = 6.5 + (1 - e) * 1.5;
    malPos = tmpV.set(sp.x + Math.sin(v) * r, sp.y + 2.2 + (1 - e) * 0.6, sp.z + Math.cos(v) * r).clone();
    malTitt = new THREE.Vector3(sp.x, sp.y + 0.9, sp.z);
    kam.yaw = sp.yaw;
    kam.pos.lerp(malPos, Math.min(1, dt * 6)); kam.mal.lerp(malTitt, Math.min(1, dt * 8));
  } else if (lage === "mal" || lage === "resultat") {
    const v = sp.yaw + Math.PI * 0.75 + malTid * 0.25;
    malPos = new THREE.Vector3(sp.x + Math.sin(v) * 7, sp.y + 2.4, sp.z + Math.cos(v) * 7);
    malTitt = new THREE.Vector3(sp.x, sp.y + 0.8, sp.z);
    kam.pos.lerp(malPos, Math.min(1, dt * 3)); kam.mal.lerp(malTitt, Math.min(1, dt * 6));
  } else {
    // Bakom kartan, följer färdriktningen mjukt
    let dv = sp.yaw - kam.yaw; dv = Math.atan2(Math.sin(dv), Math.cos(dv));
    kam.yaw += dv * Math.min(1, dt * (sp.drift.aktiv ? 3.2 : 5.5));
    const fart = Math.max(0, sp.fart);
    const r = 5.6 + fart * 0.035 + (sp.boost > 0 ? 0.8 : 0);
    const bx = Math.sin(kam.yaw), bz = Math.cos(kam.yaw);
    malPos = new THREE.Vector3(sp.x + bx * r, sp.y + 2.15 + fart * 0.01, sp.z + bz * r);
    // håll kameran ovanför vägen
    const q = bana.fraga(malPos.x, malPos.z, sp.idx, 20);
    malPos.y = Math.max(malPos.y, q.y + 1.2);
    malTitt = new THREE.Vector3(sp.x - bx * 3.5, sp.y + 1.0, sp.z - bz * 3.5);
    kam.pos.x += (malPos.x - kam.pos.x) * Math.min(1, dt * 14);
    kam.pos.z += (malPos.z - kam.pos.z) * Math.min(1, dt * 14);
    kam.pos.y += (malPos.y - kam.pos.y) * Math.min(1, dt * 6);
    kam.mal.lerp(malTitt, Math.min(1, dt * 16));
  }
  kamera.position.copy(kam.pos);
  kam.skak = Math.max(0, kam.skak - dt * 1.8);
  const s = kam.skak * kam.skak;
  kamera.position.x += (Math.random() - 0.5) * s * 0.6;
  kamera.position.y += (Math.random() - 0.5) * s * 0.6;
  kamera.lookAt(kam.mal);
  // Fältvidd: vidare i hög fart och vid turbo
  const malFov = basFov + Math.max(0, sp.fart - 20) * 0.25 + (sp.boost > 0 ? 9 : 0);
  kam.fov += (malFov - kam.fov) * Math.min(1, dt * 4);
  kamera.fov = kam.fov; kamera.updateProjectionMatrix();
  streck.uppdatera(dt, sp.boost > 0 && lage === "lopp" ? 1 : 0);
  // Solen och skuggorna följer spelaren
  const sr = TEMA[bana.def.tema].solRiktning;
  solLjus.target.position.set(sp.x, sp.y, sp.z);
  solLjus.position.set(sp.x + sr[0] * 100, sp.y + sr[1] * 100, sp.z + sr[2] * 100);
  if (strålkastare) {
    const fx = -Math.sin(m.rot.rotation.y), fz = -Math.cos(m.rot.rotation.y);
    strålkastare.position.set(sp.x + fx * 1.2, sp.y + 1.1, sp.z + fz * 1.2);
    strålkastare.target.position.set(sp.x + fx * 20, sp.y - 1, sp.z + fz * 20);
  }
}

// ---------- Banans rörliga delar ----------
function uppdateraBana(dt, tid) {
  for (const t of banModell.anim.turbo) t.mat.map.offset.y = (t.mat.map.offset.y - dt * 1.6) % 1;
  for (const k of banModell.anim.kristaller) {
    const g = k.grupp;
    g.rotation.y += dt * 1.6; g.rotation.x = Math.sin(tid * 1.3 + k.fas) * 0.3;
    g.position.y = k.pos.y + Math.sin(tid * 2 + k.fas) * 0.18;
    const malS = k.aktiv ? 1 : 0;
    const s = g.scale.x + (malS - g.scale.x) * Math.min(1, dt * (k.aktiv ? 4 : 20));
    g.scale.setScalar(Math.max(0.001, s));
    g.visible = s > 0.02;
    g.children[1].rotation.y -= dt * 4;
  }
  // Olja
  oljaMesher.forEach((m, i) => {
    const o = lopp.oljor[i];
    m.visible = !!o;
    if (o) { m.position.set(o.x, o.y + 0.05, o.z); m.rotation.y = o.rot; const s = Math.min(1, o.alder * 4) * (o.liv < 1 ? o.liv : 1); m.scale.setScalar(Math.max(0.01, s)); }
  });
  // Projektiler
  const finns = new Set(lopp.projektiler);
  for (const [p, m] of projMesher) if (!finns.has(p)) { scen.remove(m); projMesher.delete(p); }
  for (const p of lopp.projektiler) {
    let m = projMesher.get(p);
    if (!m) { m = p.typ === "boll" ? byggBoll() : byggRaket(); scen.add(m); projMesher.set(p, m); m.userData.fore = new THREE.Vector3(p.x, p.y, p.z); }
    const fore = m.userData.fore;
    m.position.set(p.x, p.y, p.z);
    if (p.typ === "raket") {
      const dx = p.x - fore.x, dz = p.z - fore.z;
      if (dx * dx + dz * dz > 1e-4) m.rotation.y = Math.atan2(dx, dz);
      // lågor
      const bx = -Math.sin(m.rotation.y), bz = -Math.cos(m.rotation.y);
      for (let i = 0; i < 3; i++) glod.skapa({ x: p.x + bx * 0.7, y: p.y, z: p.z + bz * 0.7, vx: bx * 5 + (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2, vz: bz * 5 + (Math.random() - 0.5) * 2,
        liv: 0.25, s0: 0.6, s1: 0.1, r: 2.6, g: 1.4, b: 0.4, r1: 1.5, g1: 0.3, b1: 0.1, drag: 3 });
      if (Math.random() < 0.5) rok.skapa({ x: p.x + bx, y: p.y, z: p.z + bz, vx: 0, vy: 0.5, vz: 0, liv: 1.0, s0: 0.4, s1: 1.8, r: 0.6, g: 0.6, b: 0.62, a0: 0.4, a1: 0, drag: 1 });
    } else {
      m.rotation.y += dt * 9; m.rotation.x += dt * 5;
      glod.skapa({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, liv: 0.35, s0: 1.0, s1: 0.1, r: 1.4, g: 0.4, b: 2.6, drag: 0 });
    }
    fore.set(p.x, p.y, p.z);
  }
  // Tryckvågor
  for (const v of vagor) {
    if (v.t >= 1) continue;
    v.t = Math.min(1, v.t + dt * 2.2);
    const s = 1 + v.t * 9;
    v.mesh.scale.set(s, s, s);
    v.mesh.material.opacity = (1 - v.t) * 0.9;
    if (v.t >= 1) v.mesh.visible = false;
  }
  // Startljusen
  const ljus = banModell.grupp.userData.startljus;
  if (ljus) {
    const n = lage === "nedrakning" ? Math.min(3, Math.floor(nedTid / 1.0 + 0.4)) : 0;
    ljus.forEach((l, i) => {
      const gron = lage !== "nedrakning" && lopp.tid < 3;
      l.material.emissive.set(gron ? 0x20ff40 : 0xff2010);
      l.material.emissiveIntensity = gron ? 3 : i < n ? 3 : 0;
    });
  }
}
let bollGeo = null, raketDelar = null;
function byggBoll() {
  if (!bollGeo) bollGeo = new THREE.IcosahedronGeometry(0.5, 2);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(bollGeo, new THREE.MeshStandardMaterial({ color: 0x8a3aff, emissive: 0xb04aff, emissiveIntensity: 1.8, roughness: 0.2, flatShading: true })));
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.4, 2), transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(halo);
  return g;
}
function byggRaket() {
  const g = new THREE.Group();
  const kropp = new THREE.MeshPhysicalMaterial({ color: 0xe8e8ee, metalness: 0.6, roughness: 0.2, clearcoat: 1 });
  const rod = new THREE.MeshStandardMaterial({ color: 0xff2a3a, roughness: 0.4 });
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.1, 16), kropp); c.rotation.x = Math.PI / 2; g.add(c);
  const n = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.45, 16), rod); n.rotation.x = Math.PI / 2; n.position.z = 0.77; g.add(n);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.4, 0.35), rod);
    const a = (i / 4) * Math.PI * 2; f.position.set(Math.cos(a) * 0.25, Math.sin(a) * 0.25, -0.45); f.rotation.z = a; g.add(f);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------- Minikarta ----------
let kartBild = null, kartSkala = null;
function byggKarta() {
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (let i = 0; i < bana.N; i++) { minX = Math.min(minX, bana.px[i]); maxX = Math.max(maxX, bana.px[i]); minZ = Math.min(minZ, bana.pz[i]); maxZ = Math.max(maxZ, bana.pz[i]); }
  const S = 240, m = 22, sk = Math.min((S - 2 * m) / (maxX - minX), (S - 2 * m) / (maxZ - minZ));
  kartSkala = { x: (x) => m + (x - minX) * sk + ((S - 2 * m) - (maxX - minX) * sk) / 2, z: (z) => m + (z - minZ) * sk + ((S - 2 * m) - (maxZ - minZ) * sk) / 2 };
  kartBild = document.createElement("canvas"); kartBild.width = kartBild.height = S;
  const g = kartBild.getContext("2d");
  g.lineJoin = "round";
  for (const [b, f] of [[16, "rgba(0,0,0,0.5)"], [10, "rgba(255,255,255,0.85)"]]) {
    g.strokeStyle = f; g.lineWidth = b; g.beginPath();
    for (let i = 0; i <= bana.N; i += 3) { const j = i % bana.N; i ? g.lineTo(kartSkala.x(bana.px[j]), kartSkala.z(bana.pz[j])) : g.moveTo(kartSkala.x(bana.px[j]), kartSkala.z(bana.pz[j])); }
    g.closePath(); g.stroke();
  }
  g.fillStyle = "#111"; g.fillRect(kartSkala.x(bana.px[0]) - 6, kartSkala.z(bana.pz[0]) - 6, 12, 12);
}
function ritaKarta() {
  const c = $("karta"), g = c.getContext("2d");
  g.clearRect(0, 0, c.width, c.height);
  g.drawImage(kartBild, 0, 0);
  const ord = lopp.karts.slice().sort((a, b) => (a === lopp.spelare) - (b === lopp.spelare));
  for (const k of ord) {
    const du = k === lopp.spelare;
    g.fillStyle = "#" + new THREE.Color(k.forare.farg).getHexString();
    g.strokeStyle = du ? "#fff" : "rgba(0,0,0,0.6)"; g.lineWidth = du ? 4 : 2;
    g.beginPath(); g.arc(kartSkala.x(k.x), kartSkala.z(k.z), du ? 11 : 8, 0, 7); g.fill(); g.stroke();
  }
}

// ---------- HUD ----------
const ORD = ["", ":a", ":a", ":e", ":e", ":e", ":e", ":e", ":e"];
const tidText = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? "0" : ""}${s.toFixed(2)}`; };
let hudCache = {};
function satt(id, html) { if (hudCache[id] !== html) { hudCache[id] = html; $(id).innerHTML = html; } }
function uppdateraHud() {
  const sp = lopp.spelare;
  satt("placering", `${sp.placering}<small>${ORD[sp.placering]}</small>`);
  satt("varv", `Varv ${Math.max(1, Math.min(bana.def.varv, sp.varv))}/${bana.def.varv}`);
  satt("tid", tidText(sp.klar ? sp.tid : lopp.tid));
  let ikon = "";
  if (sp.rulett > 0) { const nycklar = Object.keys(FOREMAL); ikon = FOREMAL[nycklar[Math.floor(performance.now() / 70) % nycklar.length]].ikon; if (Math.random() < 0.3) ljud.rulettTick(); }
  else if (sp.foremal) ikon = FOREMAL[sp.foremal].ikon;
  satt("foremalRuta", ikon);
  $("foremalRuta").classList.toggle("snurrar", sp.rulett > 0);
  satt("knappForemal", ikon || "🎁");
  const d = $("knappDrift");
  const niva = sp.drift.aktiv ? sp.drift.niva : 0;
  if (d.dataset.niva !== String(niva)) { d.dataset.niva = niva; d.className = "tknapp" + (niva ? " niva" + niva : "") + (styr.drift ? " tryckt" : ""); }
  ritaKarta();
}
function visaStort(text, liten = false) {
  const el = $("stort");
  el.textContent = text;
  el.classList.toggle("liten", liten);
  el.classList.remove("visa"); void el.offsetWidth; el.classList.add("visa");
}

// ---------- Styrning ----------
const styr = { x: 0, drift: false, foremal: false, broms: false, tangentV: false, tangentH: false, luta: 0 };
let styrPekare = null, styrStart = 0;
const zon = $("styrZon"), ring = $("styrRing");
zon.addEventListener("pointerdown", (e) => {
  ljud.startaLjud();
  if (inst.styrning === "luta") return;
  styrPekare = e.pointerId; styrStart = e.clientX;
  ring.classList.remove("luta");
  zon.setPointerCapture(e.pointerId);
  const r = zon.getBoundingClientRect();
  ring.style.left = (e.clientX - r.left) + "px"; ring.style.top = (e.clientY - r.top) + "px"; ring.style.opacity = 1;
  ring.firstElementChild.style.transform = "translateX(0px)";
});
zon.addEventListener("pointermove", (e) => {
  if (e.pointerId !== styrPekare) return;
  // hur långt man drar för fullt rattutslag (längre = lugnare styrning)
  const bredd = Math.min(innerWidth * 0.28, { lag: 170, normal: 130, hog: 95 }[inst.kanslighet] || 130);
  styr.x = Math.max(-1, Math.min(1, (e.clientX - styrStart) / bredd));
  ring.firstElementChild.style.transform = `translateX(${styr.x * 45}px)`;
});
const slappStyr = (e) => { if (e.pointerId !== styrPekare) return; styrPekare = null; styr.x = 0; ring.style.opacity = 0; };
zon.addEventListener("pointerup", slappStyr); zon.addEventListener("pointercancel", slappStyr);
function knapp(id, ner, upp) {
  const el = $(id);
  el.addEventListener("pointerdown", (e) => { ljud.startaLjud(); el.setPointerCapture(e.pointerId); el.classList.add("tryckt"); ner(); e.preventDefault(); });
  const u = () => { el.classList.remove("tryckt"); if (upp) upp(); };
  el.addEventListener("pointerup", u); el.addEventListener("pointercancel", u);
}
knapp("knappDrift", () => (styr.drift = true), () => (styr.drift = false));
knapp("knappBroms", () => (styr.broms = true), () => (styr.broms = false));
knapp("knappForemal", () => (styr.foremal = true));
// Luta: vrid telefonen som en ratt. Tyngdkraften mäts med accelerometern och ger rattvinkeln,
// oavsett om telefonen hålls på tvären eller på höjden.
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
let lutaRa = 0;
addEventListener("devicemotion", (e) => {
  const a = e.accelerationIncludingGravity;
  if (!a || a.x == null) return;
  const v = (((screen.orientation ? screen.orientation.angle : window.orientation) || 0) + 360) % 360;
  let sin = v === 90 ? a.y : v === 270 ? -a.y : v === 180 ? a.x : -a.x;
  sin /= 9.81;
  if (IOS) sin = -sin;
  lutaRa += (sin - lutaRa) * 0.35;
  const max = Math.sin(({ lag: 34, normal: 26, hog: 18 }[inst.kanslighet] || 26) * Math.PI / 180);
  let x = lutaRa / max;
  x = Math.abs(x) < 0.07 ? 0 : (x - Math.sign(x) * 0.07) / 0.93;   // liten död zon
  styr.luta = Math.max(-1, Math.min(1, x));
  if (inst.styrning === "luta" && lage === "lopp") ring.firstElementChild.style.transform = `translateX(${styr.luta * 45}px)`;
});
const TV = ["ArrowLeft", "KeyA"], TH = ["ArrowRight", "KeyD"], TB = ["ArrowDown", "KeyS"], TD = ["Space", "ShiftLeft", "ShiftRight", "KeyZ"], TF = ["KeyX", "KeyE", "ControlLeft", "Enter"];
addEventListener("keydown", (e) => {
  ljud.startaLjud();
  if (TV.includes(e.code)) styr.tangentV = true;
  if (TH.includes(e.code)) styr.tangentH = true;
  if (TB.includes(e.code)) styr.broms = true;
  if (TD.includes(e.code)) { styr.drift = true; e.preventDefault(); }
  if (TF.includes(e.code) && !e.repeat) styr.foremal = true;
  if (e.code === "Escape" || e.code === "KeyP") { if (lage === "lopp" || lage === "nedrakning") pausa(); else if (lage === "paus") fortsatt(); }
});
addEventListener("keyup", (e) => {
  if (TV.includes(e.code)) styr.tangentV = false;
  if (TH.includes(e.code)) styr.tangentH = false;
  if (TB.includes(e.code)) styr.broms = false;
  if (TD.includes(e.code)) styr.drift = false;
});
function spelarInmatning() {
  let x = inst.styrning === "luta" ? styr.luta : styr.x;
  // mjuk kurva: små rörelser ger små utslag, fullt utslag bara längst ut
  x = Math.sign(x) * Math.pow(Math.abs(x), 1.5);
  if (styr.tangentV) x = -1; if (styr.tangentH) x = 1;
  const f = styr.foremal; styr.foremal = false;
  return { styr: x, gas: styr.broms ? 0 : 1, broms: styr.broms, drift: styr.drift, foremal: f, hjalp: inst.styrhjalp === "pa" };
}

// ---------- Loopen ----------
const STEG = 1 / 120;
let senaste = performance.now();
function ruta(nu) {
  requestAnimationFrame(ruta);
  const dt = Math.min(0.05, (nu - senaste) / 1000);
  senaste = nu;
  const tid = nu / 1000;
  if (lage === "meny" || lage === "forarval" || lage === "banval" || (lage === "laddar" && !lopp)) { ritaRum(dt, tid); return; }
  if (!lopp) return;
  if (lage === "nedrakning" || lage === "lopp" || lage === "mal" || lage === "resultat") {
    if (lage === "nedrakning") {
      const fore = nedTid;
      nedTid += dt;
      for (const [t, text] of [[0.6, "3"], [1.6, "2"], [2.6, "1"]]) if (fore < t && nedTid >= t) { visaStort(text); ljud.nedrakning(false); }
      // Startturbo: håll drift när det står 1
      if (nedTid > 2.6 && styr.drift) lopp.spelare.startBoost = (lopp.spelare.startBoost || 0) + dt;
      if (nedTid >= 3.6) {
        lage = "lopp"; visaStort("KÖR!"); ljud.nedrakning(true);
        const sb = lopp.spelare.startBoost || 0;
        if (sb > 0.3 && sb < 1.4) { lopp.startBoost(lopp.spelare, 1.3); ljud.turbo(); }
        for (const k of lopp.karts) if (k.ai && Math.random() < 0.5) lopp.startBoost(k, 0.6 + Math.random() * 0.6);
      }
    }
    if (lage === "mal" || lage === "resultat") { malTid += dt; if (lage === "mal" && malTid > 3) visaResultat(); }
    ackTid += dt;
    const inp = spelarInmatning();
    let forsta = true;
    while (ackTid >= STEG) {
      lopp.steg(STEG, forsta ? inp : { ...inp, foremal: false }, lage !== "nedrakning");
      forsta = false;
      ackTid -= STEG;
    }
    const sp = lopp.spelare;
    ljud.uppdateraMotor(sp.fart, lopp.niva.maxfart, sp.boost > 0, sp.drift.aktiv && !sp.iLuften, lage !== "paus");
  }
  synkaKartar(dt, tid);
  uppdateraBana(dt, tid);
  glod.uppdatera(dt); rok.uppdatera(dt);
  uppdateraKamera(dt, tid);
  if (lage !== "paus") uppdateraHud();
  rendera(scen, kamera);
}
function rendera(s, k) {
  if (komponerare) { renderPass.scene = s; renderPass.camera = k; komponerare.render(); }
  else renderare.render(s, k);
}
function ritaRum(dt, tid) {
  rumVinkel += dt * 0.5;
  const w = innerWidth, h = innerHeight;
  rumKam.aspect = w / h;
  const portratt = w < h;
  rumKam.fov = portratt ? 52 : 34;
  rumKam.updateProjectionMatrix();
  const r = portratt ? 9.5 : 6.8;
  rumKam.position.set(Math.sin(0.6) * r, portratt ? 3.2 : 2.3, Math.cos(0.6) * r);
  rumKam.lookAt(0, portratt ? -0.9 : -0.7, 0);
  if (lage === "banval") rumKam.position.y += 1.5;
  if (rumKart) {
    rumKart.rot.rotation.y = rumVinkel;
    for (const hj of rumKart.hjul) hj.snurr.rotation.x -= dt * 2;
    rumKart.forare.userData.huvud.rotation.y = Math.sin(tid * 0.8) * 0.4;
  }
  rendera(rum, rumKam);
}

// ---------- Menyer ----------
const paneler = ["meny", "forarval", "banval", "hjalp", "inst", "paus", "resultat"];
let tillbakaTill = "meny";
function visaPanel(id) {
  for (const p of paneler) $(p).hidden = p !== id;
  const ispel = ["nedrakning", "lopp", "mal", "paus", "resultat"].includes(lage);
  $("hud").hidden = !ispel || lage === "resultat";
  $("kontroller").hidden = !(lage === "lopp" || lage === "nedrakning");
  $("styrTips").textContent = inst.styrning === "luta" ? "Vrid telefonen som en ratt för att styra" : "Dra åt sidorna för att styra";
  // i lutläget visas ratt-indikatorn hela tiden nere till vänster
  if (inst.styrning === "luta" && (lage === "lopp" || lage === "nedrakning")) ring.classList.add("luta"); else ring.classList.remove("luta");
  $("laddar").hidden = lage !== "laddar";
}
function visaMeny() {
  lage = "meny"; ljud.stoppaMusik(); ljud.uppdateraMotor(0, 1, false, false, false);
  visaRumKart(inst.forare);
  visaPanel("meny");
}
function visaForarval() {
  lage = "forarval";
  const p = $("forarPrickar"); p.innerHTML = "";
  FORARE.forEach((f, i) => {
    const s = document.createElement("span");
    s.style.background = "#" + new THREE.Color(f.farg).getHexString();
    s.onclick = () => valjForare(i);
    p.appendChild(s);
  });
  valjForare(inst.forare);
  visaPanel("forarval");
}
function valjForare(i) {
  inst.forare = (i + FORARE.length) % FORARE.length; sparaInst();
  $("forarNamn").textContent = FORARE[inst.forare].namn;
  [...$("forarPrickar").children].forEach((s, j) => s.classList.toggle("vald", j === inst.forare));
  visaRumKart(inst.forare);
  ljud.klick();
}
function visaBanval() {
  lage = "banval";
  const l = $("banLista"); l.innerHTML = "";
  BANOR.forEach((b, i) => {
    const r = rekord[b.id + "_" + inst.niva];
    const k = document.createElement("button");
    k.className = "bankort" + (i === banIndex ? " vald" : "");
    k.innerHTML = `<b>${b.namn}</b><small>${b.beskrivning}</small><em>${r ? `Bästa: ${r.plac}${ORD[r.plac]}<br>${tidText(r.tid)}` : ""}</em>`;
    k.onclick = () => { banIndex = i; inst.bana = i; sparaInst(); visaBanval(); };
    l.appendChild(k);
  });
  visaPanel("banval");
}
function startaLopp(i) {
  banIndex = i;
  lage = "laddar"; lopp = null; visaPanel(null);
  setTimeout(() => {
    byggLopp(i);
    lage = "nedrakning"; nedTid = 0;
    hudCache = {};
    visaPanel(null);
    ljud.startaMusik(i + 1);
    if (document.documentElement.requestFullscreen && matchMedia("(pointer: coarse)").matches && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock("landscape").catch(() => {})).catch(() => {});
    }
  }, 60);
}
function pausa() { if (lage !== "lopp" && lage !== "nedrakning") return; pausFran = lage; lage = "paus"; visaPanel("paus"); ljud.uppdateraMotor(0, 1, false, false, false); ljud.stoppaMusik(); }
let pausFran = "lopp";
function fortsatt() { lage = pausFran; visaPanel(null); senaste = performance.now(); ljud.startaMusik(banIndex + 1); }

function sparaRekord(k) {
  const nyckel = bana.def.id + "_" + inst.niva;
  const r = rekord[nyckel];
  if (!r || k.slutPlacering < r.plac || (k.slutPlacering === r.plac && k.tid < r.tid)) {
    rekord[nyckel] = { plac: k.slutPlacering, tid: k.tid };
    localStorage.setItem(REKORD, JSON.stringify(rekord));
  }
}
function visaResultat() {
  lage = "resultat";
  const sp = lopp.spelare;
  // uppskatta tider för de som inte gått i mål
  const lista = lopp.karts.slice().sort((a, b) => a.placering - b.placering).map((k) => {
    let t = k.tid;
    if (!k.klar) { const kvar = bana.def.varv * bana.L - (k.prog + bana.L * 0); t = lopp.tid + Math.max(0, (bana.def.varv * bana.L - k.prog - bana.L * 0)) / Math.max(15, lopp.niva.maxfart * 0.85); }
    return { k, t };
  });
  const p = sp.slutPlacering || sp.placering;
  $("resRubrik").textContent = p === 1 ? "Du vann! 🏆" : p <= 3 ? `Pallplats – ${p}${ORD[p]}!` : `${p}${ORD[p]} plats`;
  $("resText").textContent = `${bana.def.namn} · ${NIVAER[inst.niva].namn} · ${tidText(sp.tid)}`;
  $("resTabell").innerHTML = lista.map(({ k, t }, i) =>
    `<tr class="${k === sp ? "du" : ""}"><td>${i + 1}${ORD[i + 1]}</td><td><span class="prick" style="background:#${new THREE.Color(k.forare.farg).getHexString()}"></span>${k.forare.namn}</td><td>${tidText(t)}</td></tr>`).join("");
  visaPanel("resultat");
}

$("knappSpela").onclick = () => { ljud.startaLjud(); ljud.klick(); tillbakaTill = "meny"; visaForarval(); };
$("forarFore").onclick = () => valjForare(inst.forare - 1);
$("forarNasta").onclick = () => valjForare(inst.forare + 1);
$("knappValjForare").onclick = () => { ljud.klick(); visaBanval(); };
$("banTillbaka").onclick = () => visaForarval();
$("knappStarta").onclick = () => { ljud.klick(); startaLopp(banIndex); };
$("knappHjalp").onclick = () => { tillbakaTill = "meny"; visaPanel("hjalp"); };
$("knappInst").onclick = () => { tillbakaTill = "meny"; visaPanel("inst"); };
$("knappPausInst").onclick = () => { tillbakaTill = "paus"; visaPanel("inst"); };
$("knappPaus").onclick = pausa;
$("knappPaus").addEventListener("pointerdown", (e) => e.stopPropagation());
$("knappFortsatt").onclick = fortsatt;
$("knappOmstart").onclick = () => startaLopp(banIndex);
$("knappAvsluta").onclick = visaMeny;
$("knappResMeny").onclick = visaMeny;
$("knappIgen").onclick = () => startaLopp(banIndex);
$("knappNastaBana").onclick = () => { banIndex = (banIndex + 1) % BANOR.length; inst.bana = banIndex; sparaInst(); startaLopp(banIndex); };
document.querySelectorAll("[data-tillbaka]").forEach((b) => (b.onclick = () => {
  if (tillbakaTill === "paus") { lage = "paus"; visaPanel("paus"); }
  else if (lage === "forarval") visaMeny();
  else visaPanel(tillbakaTill);
}));
function visaInst() {
  document.querySelectorAll("[data-inst]").forEach((grp) => grp.querySelectorAll("button").forEach((b) => b.classList.toggle("vald", inst[grp.dataset.inst] === b.dataset.v)));
}
document.querySelectorAll("[data-inst]").forEach((grp) => grp.querySelectorAll("button").forEach((b) => (b.onclick = () => {
  const namn = grp.dataset.inst, gammal = inst[namn];
  inst[namn] = b.dataset.v; sparaInst(); visaInst();
  ljud.startaLjud(); ljud.stallIn(inst.ljud === "pa", inst.musik === "pa");
  if (namn === "niva" && lage === "banval") visaBanval();
  if (namn === "styrning" && inst.styrning === "luta" && typeof DeviceMotionEvent !== "undefined" && DeviceMotionEvent.requestPermission) DeviceMotionEvent.requestPermission().catch(() => {});
  if (namn === "grafik" && gammal !== inst.grafik) {
    if (lage === "paus" ? confirm("Byta grafik? Loppet startar om.") : true) location.reload();
  }
})));
visaInst();
ljud.stallIn(inst.ljud === "pa", inst.musik === "pa");
addEventListener("visibilitychange", () => { if (document.hidden) pausa(); });

storlek();
visaMeny();
requestAnimationFrame(ruta);
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

// Felsökning i konsolen
window.fartfest = { get lopp() { return lopp; }, get bana() { return bana; }, startaLopp, styr, kamera, get scen() { return scen; }, renderare, get lage() { return lage; }, set lage(v) { lage = v; } };
