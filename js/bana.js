// Banorna: data, frågor (var på banan är en punkt?) och 3D-modellen av vägen med allt på den.
// En bana är en sluten kurva genom kontrollpunkter [x, z, höjd]. Vägen samplas en gång per meter.

import * as THREE from "three";
import { canvasTex, normalKarta, skapaBrus, slaIhop } from "./geo.js";

export const BANOR = [
  {
    id: "kust", namn: "Solkusten", tema: "dag", bredd: 17, varv: 3,
    beskrivning: "Böljande kustväg i solsken, med ett krön där man lyfter.",
    punkter: [[0, 0, 0], [90, 0, 1], [170, -15, 3], [230, -60, 7], [252, -125, 12], [228, -178, 4], [170, -210, 2],
      [110, -198, 2], [60, -172, 4], [8, -182, 6], [-50, -222, 5], [-120, -236, 3], [-186, -200, 2], [-215, -135, 2],
      [-200, -70, 1], [-150, -25, 0], [-80, 0, 0]],
    lador: [0.1, 0.43, 0.74], turbo: [[0.28, -4], [0.6, 4], [0.9, 0]],
  },
  {
    id: "neon", namn: "Neonstaden", tema: "natt", bredd: 17, varv: 3,
    beskrivning: "Våt asfalt och neonljus en sen kväll. En åtta med bro över korsningen.",
    punkter: [[-130, 0, 0], [-70, 0, 3.5], [0, 0, 8.5], [70, 0, 3.5], [130, 0, 0], [180, -35, 0], [186, -100, 0], [140, -142, 0],
      [80, -132, 0], [35, -92, 0], [2, -42, 0], [0, 30, 0], [-25, 92, 0], [-82, 127, 0], [-146, 110, 0], [-188, 62, 0], [-180, 20, 0], [-160, 3, 0]],
    lador: [0.12, 0.47, 0.8], turbo: [[0.02, 0], [0.33, -4], [0.66, 4]],
  },
  {
    id: "sno", namn: "Snöpasset", tema: "sno", bredd: 17, varv: 3,
    beskrivning: "Slingrande bergsväg upp genom snön och tillbaka ner i full fart.",
    punkter: [[0, 0, 0], [80, -10, 2], [150, -50, 6], [176, -120, 11], [142, -182, 16], [72, -194, 19], [20, -158, 21],
      [-30, -124, 22], [-92, -134, 20], [-152, -172, 15], [-212, -140, 10], [-222, -70, 6], [-182, -15, 3], [-100, 10, 1]],
    lador: [0.14, 0.45, 0.77], turbo: [[0.3, 3], [0.58, -3], [0.88, 0]],
  },
];

export const TEMA = {
  dag: { himmel: [0x3d7fd6, 0x9cc9f0, 0xf4e8d0], sol: 0xfff1d6, solStyrka: 3.2, hemi: [0xbfdcff, 0x5a6b3a, 0.9], dimma: [0xbcd8ee, 220, 800],
         asfalt: "#4a4c52", mark: "#5f8f3a", kant: "#d8d2c0", exponering: 1.0, vat: false, solRiktning: [0.5, 0.8, 0.3] },
  natt: { himmel: [0x05061a, 0x1a1450, 0x3a1d5a], sol: 0x9aa8ff, solStyrka: 0.9, hemi: [0x6050c0, 0x100820, 0.55], dimma: [0x1a1238, 120, 600],
          asfalt: "#2c2d34", mark: "#1b1b24", kant: "#9aa0b0", exponering: 1.15, vat: true, solRiktning: [-0.4, 0.7, -0.3] },
  sno: { himmel: [0x6f93c8, 0xc8dcf0, 0xeef3f8], sol: 0xfff6ea, solStyrka: 2.6, hemi: [0xdfeaff, 0x8a96a8, 1.0], dimma: [0xdce8f4, 180, 700],
         asfalt: "#55585f", mark: "#eef3f8", kant: "#e8eef6", exponering: 0.95, vat: false, solRiktning: [0.3, 0.6, -0.5] },
};

// ---------- Banans geometri som data ----------
export function skapaBana(def) {
  const kurva = new THREE.CatmullRomCurve3(def.punkter.map(([x, z, y]) => new THREE.Vector3(x, y || 0, z)), true, "centripetal");
  const L = kurva.getLength();
  const N = Math.round(L);
  const pts = kurva.getSpacedPoints(N);
  const px = new Float32Array(N), py = new Float32Array(N), pz = new Float32Array(N);
  const tx = new Float32Array(N), tz = new Float32Array(N), ty = new Float32Array(N), krok = new Float32Array(N);
  for (let i = 0; i < N; i++) { px[i] = pts[i].x; py[i] = pts[i].y; pz[i] = pts[i].z; }
  for (let i = 0; i < N; i++) {
    const a = (i - 1 + N) % N, b = (i + 1) % N;
    let dx = px[b] - px[a], dz = pz[b] - pz[a];
    const l = Math.hypot(dx, dz) || 1;
    tx[i] = dx / l; tz[i] = dz / l;
    ty[i] = (py[b] - py[a]) / l;
  }
  for (let i = 0; i < N; i++) {
    const a = (i - 3 + N) % N, b = (i + 3) % N;
    const v = Math.atan2(tz[b], tx[b]) - Math.atan2(tz[a], tx[a]);
    krok[i] = Math.atan2(Math.sin(v), Math.cos(v)) / 6;   // radianer per meter
  }
  const steg = L / N;
  const halv = def.bredd / 2;
  const KANT = halv + 6.5;   // barriären

  // Var på banan är (x, z)? Söker runt en gissning (index), så att en åtta med bro fungerar.
  const svar = { i: 0, s: 0, off: 0, y: 0, tx: 1, tz: 0, ty: 0 };
  function fraga(x, z, gissning, fonster = 30) {
    let bast = 1e18, bi = 0;
    if (gissning < 0) { fonster = N / 2; gissning = 0; }
    for (let k = -fonster; k <= fonster; k++) {
      const i = ((gissning + k) % N + N) % N;
      const dx = x - px[i], dz = z - pz[i], d = dx * dx + dz * dz;
      if (d < bast) { bast = d; bi = i; }
    }
    const dx = x - px[bi], dz = z - pz[bi];
    const langs = dx * tx[bi] + dz * tz[bi];
    svar.i = bi;
    svar.s = (bi * steg + langs + L) % L;
    svar.off = dx * -tz[bi] + dz * tx[bi];   // positivt = höger om färdriktningen
    svar.y = py[bi] + langs * ty[bi];
    svar.tx = tx[bi]; svar.tz = tz[bi]; svar.ty = ty[bi];
    return svar;
  }
  // Punkt på banan vid sträcka s med sidoförskjutning off
  function punkt(s, off = 0, ut = new THREE.Vector3()) {
    const f = (((s % L) + L) % L) / steg;
    const i = Math.floor(f) % N, j = (i + 1) % N, u = f - Math.floor(f);
    const x = px[i] + (px[j] - px[i]) * u, z = pz[i] + (pz[j] - pz[i]) * u, y = py[i] + (py[j] - py[i]) * u;
    return ut.set(x + -tz[i] * off, y, z + tx[i] * off);
  }
  return { def, N, L, steg, px, py, pz, tx, ty, tz, krok, halv, KANT, fraga, punkt };
}

// ---------- Texturer ----------
function asfaltTexturer(tema) {
  const S = 512, brus = skapaBrus(3), brus2 = skapaBrus(11);
  const t = TEMA[tema];
  // Färg: asfalt med grus, kantlinjer och mittstreck. u = tvärs, v = längs (8 m per varv)
  const karta = canvasTex(S, S * 2, (g, w, h) => {
    g.fillStyle = t.asfalt; g.fillRect(0, 0, w, h);
    const bild = g.getImageData(0, 0, w, h), d = bild.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const n = brus(x / 18, y / 18) * 10 + brus2(x / 3, y / 3) * 6 + (Math.random() - 0.5) * 22;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    g.putImageData(bild, 0, 0);
    // Spår där hjulen brukar gå (mörkare)
    for (const u of [0.3, 0.7]) {
      const gr = g.createLinearGradient(w * (u - 0.08), 0, w * (u + 0.08), 0);
      gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.5, "rgba(0,0,0,0.12)"); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.fillRect(w * (u - 0.08), 0, w * 0.16, h);
    }
    const linje = tema === "natt" ? "rgba(255,240,220,0.85)" : "rgba(245,245,235,0.92)";
    g.fillStyle = linje;
    g.fillRect(w * 0.025, 0, w * 0.018, h);
    g.fillRect(w * 0.957, 0, w * 0.018, h);
    g.fillStyle = tema === "natt" ? "rgba(255,210,80,0.85)" : "rgba(250,250,240,0.85)";
    g.fillRect(w * 0.494, h * 0.1, w * 0.012, h * 0.45);
    // slitage på linjerna
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(60,60,60,${Math.random() * 0.5})`; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
  });
  const normal = normalKarta(256, (x, y) => brus(x / 6, y / 6) * 0.6 + brus2(x / 1.5, y / 1.5) * 0.4 + Math.random() * 0.3, 1.4);
  const ruff = canvasTex(256, 256, (g, w, h) => {
    const bild = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      // våt asfalt: blanka fläckar
      let v = tema === "natt" ? 90 + brus(x / 30, y / 30) * 80 : 200 + brus(x / 20, y / 20) * 40;
      v = Math.max(20, Math.min(255, v + (Math.random() - 0.5) * 30));
      bild.data[i] = bild.data[i + 1] = bild.data[i + 2] = v; bild.data[i + 3] = 255;
    }
    g.putImageData(bild, 0, 0);
  }, false);
  return { karta, normal, ruff };
}

function kerbTex() {
  return canvasTex(64, 256, (g, w, h) => {
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? "#f4f1ea" : "#d8282c"; g.fillRect(0, (i * h) / 4, w, h / 4); }
    g.fillStyle = "rgba(0,0,0,0.15)"; g.fillRect(0, 0, w * 0.15, h);
  });
}

function rutigTex() {
  return canvasTex(256, 64, (g, w, h) => {
    const r = 16;
    for (let y = 0; y < h / r; y++) for (let x = 0; x < w / r; x++) { g.fillStyle = (x + y) % 2 ? "#111" : "#f5f5f5"; g.fillRect(x * r, y * r, r, r); }
  });
}

function turboTex() {
  return canvasTex(128, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, "#ff6a00"); gr.addColorStop(0.5, "#ffd23a"); gr.addColorStop(1, "#ff6a00");
    g.fillStyle = "#1a0800"; g.fillRect(0, 0, w, h);
    g.fillStyle = gr;
    for (let i = 0; i < 2; i++) {
      const y = i * h / 2;
      g.beginPath(); g.moveTo(w * 0.5, y + h * 0.05); g.lineTo(w * 0.95, y + h * 0.32); g.lineTo(w * 0.95, y + h * 0.45);
      g.lineTo(w * 0.5, y + h * 0.2); g.lineTo(w * 0.05, y + h * 0.45); g.lineTo(w * 0.05, y + h * 0.32); g.closePath(); g.fill();
    }
  });
}

// ---------- 3D-modellen ----------
export function byggBana(bana, snabb) {
  const { def, N, L, px, py, pz, tx, tz, krok, halv, KANT } = bana;
  const tema = TEMA[def.tema];
  const grupp = new THREE.Group();
  const anim = { turbo: [], kristaller: [] };

  // Hjälp: bygg ett band längs banan mellan två sidoförskjutningar
  function band(fran, till, yFn, vFn, intervall = null) {
    const pos = [], uv = [], idx = [];
    const delar = intervall || [[0, N]];
    for (const [a, b] of delar) {
      const start = pos.length / 3;
      for (let k = a; k <= b; k++) {
        const i = ((k % N) + N) % N;
        const nx = -tz[i], nz = tx[i];
        for (const [o, u] of [[fran, 0], [till, 1]]) {
          pos.push(px[i] + nx * o, py[i] + yFn(o, i), pz[i] + nz * o);
          uv.push(u, vFn(k));
        }
        if (k < b) { const c = start + (k - a) * 2; idx.push(c, c + 1, c + 2, c + 1, c + 3, c + 2); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  // Vägbanan
  const tex = asfaltTexturer(def.tema);
  const vag = new THREE.Mesh(band(-halv, halv, () => 0.02, (k) => k * bana.steg / 8),
    new THREE.MeshStandardMaterial({ map: tex.karta, normalMap: tex.normal, normalScale: new THREE.Vector2(0.6, 0.6), roughnessMap: tex.ruff,
      roughness: tema.vat ? 0.55 : 1.0, metalness: 0.0, envMapIntensity: tema.vat ? 1.4 : 0.4 }));
  vag.receiveShadow = true;
  grupp.add(vag);

  // Kantstenar (curbs) där kurvorna är skarpa
  const iKurva = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (Math.abs(krok[i]) > 0.011) for (let k = -12; k <= 12; k++) iKurva[(i + k + N) % N] = 1;
  const intervall = [];
  for (let i = 0; i < N; i++) {
    if (iKurva[i] && !iKurva[(i - 1 + N) % N]) { let j = i; while (iKurva[j % N] && j < i + N) j++; intervall.push([i, j]); }
  }
  if (intervall.length) {
    const kmat = new THREE.MeshStandardMaterial({ map: kerbTex(), roughness: 0.55 });
    const kv = (k) => k * bana.steg / 4;
    for (const sida of [-1, 1]) {
      const yF = (o) => (Math.abs(o) > halv + 0.6 ? 0.09 : 0.03);
      const g = sida > 0 ? band(halv - 0.3, halv + 1.6, yF, kv, intervall) : band(-halv - 1.6, -halv + 0.3, yF, kv, intervall);
      const m = new THREE.Mesh(g, kmat); m.receiveShadow = true; grupp.add(m);
    }
  }

  // Vägren (grus/snö/trottoar) mellan väg och barriär
  const renMat = new THREE.MeshStandardMaterial({ color: def.tema === "sno" ? 0xf2f6fb : def.tema === "natt" ? 0x3a3a46 : 0xc9b48a, roughness: 0.95 });
  for (const [a, b] of [[halv, KANT + 0.5], [-KANT - 0.5, -halv]]) {
    const m = new THREE.Mesh(band(a, b, () => 0.0, (k) => k * 0.2), renMat); m.receiveShadow = true; grupp.add(m);
  }

  // Barriärer
  byggBarriar(grupp, bana, tema);

  // Startlinje och portal
  {
    const rut = new THREE.Mesh(new THREE.PlaneGeometry(def.bredd, 2.2), new THREE.MeshStandardMaterial({ map: rutigTex(), roughness: 0.6 }));
    rut.material.map.repeat.set(def.bredd / 4, 1);
    rut.rotation.x = -Math.PI / 2;
    rut.rotation.z = -Math.atan2(tz[0], tx[0]) - Math.PI / 2;
    rut.position.set(px[0], py[0] + 0.035, pz[0]);
    rut.receiveShadow = true;
    grupp.add(rut);
    byggPortal(grupp, bana, tema);
  }

  // Turboplattor
  const tTex = turboTex();
  for (const [f, off] of def.turbo) {
    const s = f * L;
    const p = bana.punkt(s, off);
    const i = Math.floor(s / bana.steg) % N;
    const mat = new THREE.MeshStandardMaterial({ map: tTex.clone(), emissive: 0xff7a10, emissiveMap: null, emissiveIntensity: 0.0, roughness: 0.3, transparent: false });
    mat.map.needsUpdate = true; mat.map.repeat.set(1, 1.5);
    mat.emissiveMap = mat.map; mat.emissiveIntensity = 1.6; mat.emissive.set(0xffffff);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 7), mat);
    m.rotation.order = "YXZ";
    m.rotation.y = Math.atan2(-tx[i], -tz[i]);
    m.rotation.x = -Math.PI / 2 + Math.atan(bana.ty[i]);
    m.position.set(p.x, p.y + 0.04, p.z);
    grupp.add(m);
    anim.turbo.push({ mat, s, off });
  }

  // Kristaller (föremålslådor)
  const kristallGeo = new THREE.OctahedronGeometry(0.85, 0);
  const inreGeo = new THREE.OctahedronGeometry(0.42, 0);
  for (const f of def.lador) {
    for (const off of [-5.4, -1.8, 1.8, 5.4]) {
      const s = f * L;
      const p = bana.punkt(s, off);
      const g = new THREE.Group();
      g.position.set(p.x, p.y + 1.25, p.z);
      const mat = new THREE.MeshPhysicalMaterial({ color: 0xbfe6ff, roughness: 0.05, metalness: 0.1, transmission: snabb ? 0 : 0.55, thickness: 0.8,
        iridescence: 1, iridescenceIOR: 1.6, transparent: true, opacity: snabb ? 0.75 : 1, emissive: 0x3a7aff, emissiveIntensity: 0.25, flatShading: true });
      const yttre = new THREE.Mesh(kristallGeo, mat);
      yttre.castShadow = true;
      const inre = new THREE.Mesh(inreGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.3, 2.4) }));
      g.add(yttre, inre);
      grupp.add(g);
      anim.kristaller.push({ grupp: g, s, off, pos: g.position.clone(), aktiv: true, tid: 0, fas: Math.random() * 6 });
    }
  }

  // Terräng och omgivning
  byggOmgivning(grupp, bana, tema, snabb);

  return { grupp, anim };
}

function byggBarriar(grupp, bana, tema) {
  const { N, px, py, pz, tx, tz, KANT, def } = bana;
  const H = def.tema === "sno" ? 1.1 : 0.95;
  const pos = [], uv = [], idx = [];
  const lagg = (sida) => {
    const start = pos.length / 3;
    for (let k = 0; k <= N; k++) {
      const i = k % N, nx = -tz[i] * sida, nz = tx[i] * sida;
      const x = px[i] + nx * KANT, z = pz[i] + nz * KANT, y = py[i];
      // fyra punkter: insida botten, insida topp, utsida topp (tjocklek 0.4)
      pos.push(x, y - 0.3, z, x, y + H, z, x + nx * 0.4, y + H, z + nz * 0.4);
      uv.push(k * bana.steg / 4, 0, k * bana.steg / 4, 1, k * bana.steg / 4, 1);
      if (k < N) {
        const c = start + k * 3;
        if (sida > 0) idx.push(c, c + 1, c + 3, c + 1, c + 4, c + 3, c + 1, c + 2, c + 4, c + 2, c + 5, c + 4);
        else idx.push(c, c + 3, c + 1, c + 1, c + 3, c + 4, c + 1, c + 4, c + 2, c + 2, c + 4, c + 5);
      }
    }
  };
  lagg(1); lagg(-1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  let mat;
  if (def.tema === "natt") {
    mat = new THREE.MeshStandardMaterial({ map: canvasTex(128, 64, (c, w, h) => {
      c.fillStyle = "#30323c"; c.fillRect(0, 0, w, h); c.fillStyle = "#3a3c48"; c.fillRect(0, 0, w, h * 0.15);
    }), roughness: 0.6 });
    // Neonlist på barriären
    for (const [sida, farg] of [[1, 0xff2fd0], [-1, 0x2fd8ff]]) {
      const pts = [];
      for (let k = 0; k <= N; k += 2) {
        const i = k % N, nx = -tz[i] * sida, nz = tx[i] * sida;
        pts.push(new THREE.Vector3(px[i] + nx * (KANT - 0.05), py[i] + H + 0.06, pz[i] + nz * (KANT - 0.05)));
      }
      const neon = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), N, 0.07, 5, true),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(farg).multiplyScalar(3) }));
      grupp.add(neon);
    }
  } else if (def.tema === "sno") {
    mat = new THREE.MeshStandardMaterial({ color: 0xf6f9fd, roughness: 0.85 });
  } else {
    mat = new THREE.MeshStandardMaterial({ map: canvasTex(256, 64, (c, w, h) => {
      for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? "#f2f2f2" : "#d62b2b"; c.fillRect(i * w / 8, 0, w / 8, h); }
      c.fillStyle = "rgba(0,0,0,0.25)"; c.fillRect(0, h * 0.85, w, h * 0.15);
    }), roughness: 0.5, metalness: 0.2 });
  }
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true; m.castShadow = true;
  grupp.add(m);
}

function byggPortal(grupp, bana, tema) {
  const { px, py, pz, tx, tz, def } = bana;
  const g = new THREE.Group();
  g.position.set(px[0], py[0], pz[0]);
  g.rotation.y = Math.atan2(tx[0], tz[0]);
  const bredd = def.bredd + 4;
  const ram = new THREE.MeshStandardMaterial({ color: 0x23252c, metalness: 0.7, roughness: 0.35 });
  for (const s of [-1, 1]) {
    const ben = new THREE.Mesh(new THREE.BoxGeometry(0.7, 7, 0.7), ram);
    ben.position.set(s * bredd / 2, 3.5, 0); ben.castShadow = true; g.add(ben);
  }
  const skylt = canvasTex(1024, 128, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, "#ff3d6e"); gr.addColorStop(0.5, "#ffb13d"); gr.addColorStop(1, "#ff3d6e");
    c.fillStyle = "#14141c"; c.fillRect(0, 0, w, h);
    c.fillStyle = gr; c.font = "italic 900 92px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText("FARTFEST", w / 2, h / 2 + 4);
  });
  const balk = new THREE.Mesh(new THREE.BoxGeometry(bredd + 0.7, 1.6, 0.6),
    [ram, ram, ram, ram, new THREE.MeshStandardMaterial({ map: skylt, emissive: 0xffffff, emissiveMap: skylt, emissiveIntensity: def.tema === "natt" ? 1.6 : 0.6 }),
     new THREE.MeshStandardMaterial({ map: skylt, emissive: 0xffffff, emissiveMap: skylt, emissiveIntensity: def.tema === "natt" ? 1.6 : 0.6 })]);
  balk.position.y = 7.4; balk.castShadow = true;
  g.add(balk);
  // Startljus
  const ljus = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2010, emissiveIntensity: 0 }));
    m.position.set((i - 1.5) * 0.9, 6.25, 0.32);
    g.add(m); ljus.push(m);
  }
  grupp.add(g);
  grupp.userData.startljus = ljus;
}

// ---------- Omgivning ----------
function byggOmgivning(grupp, bana, tema, snabb) {
  const { def, N, px, py, pz } = bana;
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (let i = 0; i < N; i++) { minX = Math.min(minX, px[i]); maxX = Math.max(maxX, px[i]); minZ = Math.min(minZ, pz[i]); maxZ = Math.max(maxZ, pz[i]); }
  const marg = 260;
  minX -= marg; maxX += marg; minZ -= marg; maxZ += marg;
  const brus = skapaBrus(5);

  // Avstånd och höjd till närmaste vägpunkt, för terräng och för att inte ställa saker på vägen
  const steg = 3;
  function narmast(x, z) {
    let b = 1e18, bi = 0;
    for (let i = 0; i < N; i += steg) { const dx = x - px[i], dz = z - pz[i], d = dx * dx + dz * dz; if (d < b) { b = d; bi = i; } }
    for (let i = bi - steg; i <= bi + steg; i++) { const j = (i + N) % N, dx = x - px[j], dz = z - pz[j], d = dx * dx + dz * dz; if (d < b) { b = d; bi = j; } }
    return { d: Math.sqrt(b), y: py[bi] };
  }

  // Terräng
  const RES = snabb ? 110 : 160;
  const geo = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ, RES, RES);
  geo.rotateX(-Math.PI / 2);
  geo.translate((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
  const p = geo.attributes.position;
  const platt = def.tema === "natt";
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k), z = p.getZ(k);
    const n = narmast(x, z);
    const vild = brus(x / 90, z / 90) * 14 + brus(x / 30, z / 30) * 4 + (def.tema === "sno" ? 10 : 2);
    const t = THREE.MathUtils.smoothstep(n.d, bana.KANT + 3, bana.KANT + 70);
    let y = platt ? -0.05 : (n.y - 0.25) * (1 - t) + Math.max(n.y - 0.25, vild + (def.tema === "sno" ? n.d * 0.12 : 0)) * t;
    if (!platt && n.d < bana.KANT + 1) y = n.y - 0.25;
    p.setY(k, y);
  }
  geo.computeVertexNormals();
  const markTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = tema.mark; g.fillRect(0, 0, w, h);
    const bild = g.getImageData(0, 0, w, h), d = bild.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * (def.tema === "sno" ? 10 : 28); d[i] += n; d[i + 1] += n * 1.1; d[i + 2] += n * 0.7; }
    g.putImageData(bild, 0, 0);
  });
  markTex.repeat.set((maxX - minX) / 12, (maxZ - minZ) / 12);
  const mark = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: markTex, roughness: def.tema === "sno" ? 0.7 : 0.95 }));
  mark.receiveShadow = true;
  grupp.add(mark);

  // Hav på kustbanan
  if (def.tema === "dag") {
    const hav = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: 0x1f6fa8, roughness: 0.15, metalness: 0.2 }));
    hav.rotation.x = -Math.PI / 2; hav.position.y = -6;
    grupp.add(hav);
  }

  // Utspridda föremål (träd, hus) där det är fritt
  const platser = [];
  let fro = 17;
  const slump = () => ((fro = (fro * 16807) % 2147483647) / 2147483647);
  const antal = snabb ? 260 : 520;
  for (let f = 0; f < antal * 6 && platser.length < antal; f++) {
    const x = minX + slump() * (maxX - minX), z = minZ + slump() * (maxZ - minZ);
    const n = narmast(x, z);
    if (n.d < bana.KANT + 6 || n.d > 230) continue;
    // terränghöjd här (samma formel som ovan)
    const vild = brus(x / 90, z / 90) * 14 + brus(x / 30, z / 30) * 4 + (def.tema === "sno" ? 10 : 2);
    const t = THREE.MathUtils.smoothstep(n.d, bana.KANT + 3, bana.KANT + 70);
    const y = platt ? 0 : (n.y - 0.25) * (1 - t) + Math.max(n.y - 0.25, vild + (def.tema === "sno" ? n.d * 0.12 : 0)) * t;
    platser.push([x, y, z, slump(), n.d]);
  }

  const dummy = new THREE.Object3D();
  if (def.tema === "natt") {
    // Hus med upplysta fönster
    const fonster = canvasTex(128, 256, (g, w, h) => {
      g.fillStyle = "#0e0f18"; g.fillRect(0, 0, w, h);
      for (let y = 6; y < h; y += 14) for (let x = 6; x < w; x += 14) {
        const pa = Math.random() < 0.45;
        g.fillStyle = pa ? ["#ffd890", "#9fe0ff", "#ffb0e8", "#fff4d0"][Math.floor(Math.random() * 4)] : "#1a1c28";
        g.fillRect(x, y, 8, 9);
      }
    });
    const husMat = new THREE.MeshStandardMaterial({ color: 0x8a8ca0, map: fonster, emissive: 0xffffff, emissiveMap: fonster, emissiveIntensity: 0.9, roughness: 0.7 });
    const husGeo = new THREE.BoxGeometry(1, 1, 1); husGeo.translate(0, 0.5, 0);
    const hus = new THREE.InstancedMesh(husGeo, husMat, platser.length);
    platser.forEach(([x, y, z, r, d], i) => {
      const hojd = 12 + r * 45 + (d > 90 ? 30 : 0);
      dummy.position.set(x, 0, z); dummy.rotation.set(0, r * 3, 0); dummy.scale.set(10 + r * 12, hojd, 10 + ((r * 7) % 1) * 12);
      dummy.updateMatrix(); hus.setMatrixAt(i, dummy.matrix);
    });
    grupp.add(hus);
    // Gatlampor längs banan
    const lampor = [];
    for (let i = 0; i < N; i += 22) lampor.push(i);
    const stolpeGeo = new THREE.CylinderGeometry(0.12, 0.16, 7, 8); stolpeGeo.translate(0, 3.5, 0);
    const stolpar = new THREE.InstancedMesh(stolpeGeo, new THREE.MeshStandardMaterial({ color: 0x2a2c34, metalness: 0.6, roughness: 0.4 }), lampor.length * 2);
    const huvudGeo = new THREE.SphereGeometry(0.45, 12, 8); huvudGeo.translate(0, 7.1, 0);
    const huvuden = new THREE.InstancedMesh(huvudGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 1.6) }), lampor.length * 2);
    let k = 0;
    for (const i of lampor) for (const sida of [-1, 1]) {
      const nx = -bana.tz[i] * sida, nz = bana.tx[i] * sida;
      dummy.position.set(px[i] + nx * (bana.KANT + 1.2), py[i], pz[i] + nz * (bana.KANT + 1.2));
      dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      stolpar.setMatrixAt(k, dummy.matrix); huvuden.setMatrixAt(k, dummy.matrix); k++;
    }
    grupp.add(stolpar, huvuden);
    // Brons pelare (där vägen går högt)
    const pelGeo = new THREE.BoxGeometry(1.4, 1, 1.4); pelGeo.translate(0, 0.5, 0);
    const pelMat = new THREE.MeshStandardMaterial({ color: 0x5a5c66, roughness: 0.8 });
    const pel = [];
    for (let i = 0; i < N; i += 14) if (py[i] > 1.2) {
      for (const sida of [-1, 1]) {
        const x = px[i] - bana.tz[i] * sida * (bana.halv - 1), z = pz[i] + bana.tx[i] * sida * (bana.halv - 1);
        // inte på den undre vägen
        let fri = true;
        for (let j = 0; j < N; j += 2) if (py[j] < 1 && Math.hypot(x - px[j], z - pz[j]) < bana.KANT + 1) { fri = false; break; }
        if (fri) pel.push([x, z, py[i]]);
      }
    }
    const pelare = new THREE.InstancedMesh(pelGeo, pelMat, Math.max(1, pel.length));
    pel.forEach(([x, z, h], i) => { dummy.position.set(x, 0, z); dummy.scale.set(1, h - 0.3, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); pelare.setMatrixAt(i, dummy.matrix); });
    pelare.castShadow = true;
    grupp.add(pelare);
    // Brons undersida
    const under = [];
    for (let i = 0; i < N; i++) if (py[i] > 0.6) under.push(i);
    if (under.length) {
      const pos = [], idx = [];
      under.forEach((i, k) => {
        const nx = -bana.tz[i], nz = bana.tx[i];
        for (const o of [-bana.KANT - 0.4, bana.KANT + 0.4]) pos.push(px[i] + nx * o, py[i] - 0.5, pz[i] + nz * o);
        if (k < under.length - 1 && under[k + 1] === i + 1) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      grupp.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x40424c, side: THREE.DoubleSide })));
    }
  } else {
    // Träd: stam och krona (gran i snön, lövträd/pinje vid kusten)
    const sno = def.tema === "sno";
    const stamGeo = new THREE.CylinderGeometry(0.25, 0.4, 3, 7); stamGeo.translate(0, 1.5, 0);
    const kronor = [];
    if (sno) {
      for (let i = 0; i < 3; i++) { const k = new THREE.ConeGeometry(2.6 - i * 0.7, 3.2, 9); k.translate(0, 3 + i * 1.8, 0); kronor.push(k); }
    } else {
      const k1 = new THREE.IcosahedronGeometry(2.4, 1); k1.scale(1, 0.8, 1); k1.translate(0, 4.4, 0);
      const k2 = new THREE.IcosahedronGeometry(1.7, 1); k2.translate(1.1, 5.4, 0.4);
      const k3 = new THREE.IcosahedronGeometry(1.6, 1); k3.translate(-1.0, 5.1, -0.6);
      kronor.push(k1, k2, k3);
    }
    const kronGeo = slaIhop(kronor);
    const stam = new THREE.InstancedMesh(stamGeo, new THREE.MeshStandardMaterial({ color: 0x5a3c26, roughness: 0.9 }), platser.length);
    const krona = new THREE.InstancedMesh(kronGeo, new THREE.MeshStandardMaterial({ color: sno ? 0x2f5a46 : 0x3f8a3a, roughness: 0.8, flatShading: true }), platser.length);
    const fargVar = new THREE.Color();
    platser.forEach(([x, y, z, r], i) => {
      const s = 0.8 + r * 0.8;
      dummy.position.set(x, y - 0.2, z); dummy.rotation.set(0, r * 6, 0); dummy.scale.set(s, s * (sno ? 1.3 : 1), s); dummy.updateMatrix();
      stam.setMatrixAt(i, dummy.matrix); krona.setMatrixAt(i, dummy.matrix);
      fargVar.setHSL(sno ? 0.42 : 0.28 + r * 0.06, 0.45, (sno ? 0.25 : 0.32) + r * 0.1);
      krona.setColorAt(i, fargVar);
    });
    stam.castShadow = krona.castShadow = !snabb;
    grupp.add(stam, krona);
    if (sno) {
      // snö på granarna
      const snoGeo = slaIhop(kronor.map((k) => { const c = k.clone(); c.scale(0.9, 0.35, 0.9); return c; }));
      snoGeo.translate(0, 1.6, 0);
      const snoT = new THREE.InstancedMesh(snoGeo, new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.6, flatShading: true }), platser.length);
      platser.forEach(([x, y, z, r], i) => { const s = 0.8 + r * 0.8; dummy.position.set(x, y - 0.2 + s * 0.3, z); dummy.rotation.set(0, r * 6, 0); dummy.scale.set(s, s * 1.3, s); dummy.updateMatrix(); snoT.setMatrixAt(i, dummy.matrix); });
      grupp.add(snoT);
    }
    // Berg i fjärran
    const bergMat = new THREE.MeshStandardMaterial({ color: sno ? 0xdde6f2 : 0x6f8a68, roughness: 0.9, flatShading: true });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2, r = 700 + (i % 3) * 120;
      const b = new THREE.Mesh(new THREE.ConeGeometry(160 + (i % 4) * 50, 140 + (i % 5) * 60, 7), bergMat);
      b.position.set((minX + maxX) / 2 + Math.cos(a) * r, 30, (minZ + maxZ) / 2 + Math.sin(a) * r);
      grupp.add(b);
    }
  }
}
