// Små hjälpfunktioner för geometri och texturer som ritas med kod.

import * as THREE from "three";

// Slår ihop geometrier (med position, normal och uv) till en. Färre ritanrop = snabbare.
export function slaIhop(lista) {
  let antal = 0;
  const delar = lista.map((g) => {
    g = g.index ? g.toNonIndexed() : g;
    antal += g.attributes.position.count;
    return g;
  });
  const pos = new Float32Array(antal * 3), nor = new Float32Array(antal * 3), uv = new Float32Array(antal * 2);
  let o = 0;
  for (const g of delar) {
    pos.set(g.attributes.position.array, o * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count;
  }
  const ut = new THREE.BufferGeometry();
  ut.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  ut.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  ut.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  ut.computeBoundingSphere();
  return ut;
}

// Hinkar per material: lägg till geometri med transform, bygg sedan ett mesh per material.
export class Hinkar {
  constructor() { this.h = new Map(); }
  lagg(mat, geo, pos, rot, skala) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    if (rot) q.setFromEuler(rot instanceof THREE.Euler ? rot : new THREE.Euler(...rot));
    m.compose(pos ? new THREE.Vector3(...pos) : new THREE.Vector3(), q, skala ? new THREE.Vector3(...(Array.isArray(skala) ? skala : [skala, skala, skala])) : new THREE.Vector3(1, 1, 1));
    const g = geo.clone();
    g.applyMatrix4(m);
    if (!this.h.has(mat)) this.h.set(mat, []);
    this.h.get(mat).push(g);
    return this;
  }
  bygg(grupp, skugga = true) {
    for (const [mat, lista] of this.h) {
      const mesh = new THREE.Mesh(slaIhop(lista), mat);
      mesh.castShadow = skugga; mesh.receiveShadow = true;
      grupp.add(mesh);
    }
    return grupp;
  }
}

// Rundad rektangel som Shape (för extrudering)
export function rundRekt(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

// Extruderad form centrerad i djupled
export function extrudera(shape, djup, bevel = 0.04, seg = 3, kurvSeg = 12) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: djup, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: seg, curveSegments: kurvSeg });
  g.translate(0, 0, -djup / 2);
  g.computeVertexNormals();
  return g;
}

// Enkel värdebrusfunktion (för texturer och terräng)
export function skapaBrus(fro = 1) {
  const p = new Uint8Array(512);
  let s = fro * 9973 + 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const perm = [...Array(256).keys()].sort(() => r() - 0.5);
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const g = (h) => (h / 255) * 2 - 1;
  const fade = (t) => t * t * (3 - 2 * t);
  return function brus(x, y) {
    const xi = Math.floor(x) & 255, yi = Math.floor(y) & 255, xf = x - Math.floor(x), yf = y - Math.floor(y);
    const a = g(p[p[xi] + yi]), b = g(p[p[xi + 1] + yi]), c = g(p[p[xi] + yi + 1]), d = g(p[p[xi + 1] + yi + 1]);
    const u = fade(xf), v = fade(yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

// Normalkarta från en höjdfunktion över en kvadratisk textur (sömlös om h är periodisk)
export function normalKarta(storlek, hojd, styrka = 2) {
  const c = document.createElement("canvas"); c.width = c.height = storlek;
  const g = c.getContext("2d"), bild = g.createImageData(storlek, storlek);
  const H = new Float32Array(storlek * storlek);
  for (let y = 0; y < storlek; y++) for (let x = 0; x < storlek; x++) H[y * storlek + x] = hojd(x, y);
  for (let y = 0; y < storlek; y++) for (let x = 0; x < storlek; x++) {
    const l = H[y * storlek + ((x - 1 + storlek) % storlek)], r = H[y * storlek + ((x + 1) % storlek)];
    const u = H[((y - 1 + storlek) % storlek) * storlek + x], d = H[((y + 1) % storlek) * storlek + x];
    let nx = (l - r) * styrka, ny = (u - d) * styrka, nz = 1;
    const len = Math.hypot(nx, ny, nz);
    const i = (y * storlek + x) * 4;
    bild.data[i] = (nx / len * 0.5 + 0.5) * 255; bild.data[i + 1] = (ny / len * 0.5 + 0.5) * 255; bild.data[i + 2] = (nz / len * 0.5 + 0.5) * 255; bild.data[i + 3] = 255;
  }
  g.putImageData(bild, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function canvasTex(w, h, rita, srgb = true) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  rita(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
