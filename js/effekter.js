// Effekter: partiklar (gnistor, lågor, rök, damm, splitter), sladdspår, himmel och fartstreck.

import * as THREE from "three";

// ---------- Partiklar ----------
// En pool med punkter som ritas med en egen shader: mjuk rund fläck, egen färg, storlek och genomskinlighet.
export class Partiklar {
  constructor(scen, max, additiv) {
    this.max = max; this.nasta = 0;
    this.pos = new Float32Array(max * 3); this.farg = new Float32Array(max * 3);
    this.alfa = new Float32Array(max); this.storl = new Float32Array(max);
    this.d = Array.from({ length: max }, () => ({ liv: 0 }));
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("farg", new THREE.BufferAttribute(this.farg, 3));
    g.setAttribute("alfa", new THREE.BufferAttribute(this.alfa, 1));
    g.setAttribute("storl", new THREE.BufferAttribute(this.storl, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { skala: { value: 600 } },
      vertexShader: `attribute vec3 farg; attribute float alfa; attribute float storl; uniform float skala;
        varying vec3 vF; varying float vA;
        void main(){ vF=farg; vA=alfa; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=storl*skala/max(0.1,-mv.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vF; varying float vA;
        void main(){ vec2 c=gl_PointCoord-0.5; float d=length(c); float a=smoothstep(0.5,0.0,d); if(a<=0.0) discard;
        gl_FragColor=vec4(vF, a*vA ${additiv ? "" : "* (1.0 - d)"}); }`,
      transparent: true, depthWrite: false, blending: additiv ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.punkter = new THREE.Points(g, this.mat);
    this.punkter.frustumCulled = false;
    this.punkter.renderOrder = additiv ? 5 : 4;
    scen.add(this.punkter);
  }
  // o: { x,y,z, vx,vy,vz, liv, s0, s1, r,g,b, r1,g1,b1, a0, a1, tyngd, drag }
  skapa(o) {
    const p = this.d[this.nasta];
    this.nasta = (this.nasta + 1) % this.max;
    Object.assign(p, { tyngd: 0, drag: 0, a0: 1, a1: 0, r1: undefined }, o);
    p.maxLiv = p.liv;
    if (p.r1 === undefined) { p.r1 = p.r; p.g1 = p.g; p.b1 = p.b; }
  }
  uppdatera(dt) {
    for (let i = 0; i < this.max; i++) {
      const p = this.d[i];
      if (p.liv > 0) {
        p.liv -= dt;
        const f = Math.max(0, 1 - p.drag * dt);
        p.vx *= f; p.vy = p.vy * f - p.tyngd * dt; p.vz *= f;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const t = 1 - Math.max(0, p.liv) / p.maxLiv;
        this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
        this.farg[i * 3] = p.r + (p.r1 - p.r) * t; this.farg[i * 3 + 1] = p.g + (p.g1 - p.g) * t; this.farg[i * 3 + 2] = p.b + (p.b1 - p.b) * t;
        this.alfa[i] = p.liv > 0 ? p.a0 + (p.a1 - p.a0) * t : 0;
        this.storl[i] = p.s0 + (p.s1 - p.s0) * t;
      } else if (this.alfa[i] !== 0) { this.alfa[i] = 0; this.storl[i] = 0; }
    }
    const a = this.punkter.geometry.attributes;
    a.position.needsUpdate = a.farg.needsUpdate = a.alfa.needsUpdate = a.storl.needsUpdate = true;
  }
  skala(h) { this.mat.uniforms.skala.value = h * 0.9; }
}

// ---------- Sladdspår ----------
export class Sladdspar {
  constructor(scen, max = 3000) {
    this.max = max; this.nasta = 0;
    this.pos = new Float32Array(max * 4 * 3);
    this.farg = new Float32Array(max * 4 * 4);
    const idx = [];
    for (let i = 0; i < max; i++) { const b = i * 4; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(this.farg, 4));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    scen.add(this.mesh);
  }
  // Lägg ett segment från a till b (Vector3), bredd w, styrka 0..1
  lagg(a, b, w, styrka) {
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
    if (l < 0.01) return;
    const nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
    const i = this.nasta; this.nasta = (this.nasta + 1) % this.max;
    const p = this.pos, o = i * 12;
    p[o] = a.x - nx; p[o + 1] = a.y + 0.04; p[o + 2] = a.z - nz;
    p[o + 3] = a.x + nx; p[o + 4] = a.y + 0.04; p[o + 5] = a.z + nz;
    p[o + 6] = b.x - nx; p[o + 7] = b.y + 0.04; p[o + 8] = b.z - nz;
    p[o + 9] = b.x + nx; p[o + 10] = b.y + 0.04; p[o + 11] = b.z + nz;
    const f = this.farg, c = i * 16;
    for (let k = 0; k < 4; k++) { f[c + k * 4] = 0.03; f[c + k * 4 + 1] = 0.03; f[c + k * 4 + 2] = 0.035; f[c + k * 4 + 3] = 0.55 * styrka; }
    const g = this.mesh.geometry.attributes;
    g.position.needsUpdate = true; g.color.needsUpdate = true;
  }
}

// ---------- Himmel ----------
export function byggHimmel(farger, solRiktning) {
  const [topp, horisont, botten] = farger.map((f) => new THREE.Color(f));
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { topp: { value: topp }, horisont: { value: horisont }, botten: { value: botten }, sol: { value: new THREE.Vector3(...solRiktning).normalize() } },
    vertexShader: `varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position.z=gl_Position.w; }`,
    fragmentShader: `uniform vec3 topp; uniform vec3 horisont; uniform vec3 botten; uniform vec3 sol; varying vec3 vD;
      void main(){ float h=vD.y; vec3 c = h>0.0 ? mix(horisont, topp, pow(h,0.6)) : mix(horisont, botten, pow(-h,0.4));
        float s=max(dot(vD,sol),0.0); c += vec3(1.0,0.9,0.7)*(pow(s,600.0)*8.0 + pow(s,12.0)*0.35);
        gl_FragColor=vec4(c,1.0); }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), mat);
  m.frustumCulled = false;
  m.renderOrder = -1;
  return m;
}

export function byggStjarnor() {
  const n = 1500, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, b = Math.acos(Math.random() * 0.95);
    pos[i * 3] = Math.sin(b) * Math.cos(a) * 1400; pos[i * 3 + 1] = Math.cos(b) * 1400; pos[i * 3 + 2] = Math.sin(b) * Math.sin(a) * 1400;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false }));
  p.frustumCulled = false;
  return p;
}

// ---------- Fartstreck (vid turbo) ----------
export class Fartstreck {
  constructor(kamera) {
    const n = 40, pos = new Float32Array(n * 6);
    this.n = n; this.d = [];
    for (let i = 0; i < n; i++) this.d.push(this.ny({}));
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.linjer = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.linjer.frustumCulled = false;
    kamera.add(this.linjer);
  }
  ny(o) { const a = Math.random() * Math.PI * 2, r = 1.2 + Math.random() * 2.2; o.x = Math.cos(a) * r; o.y = Math.sin(a) * r * 0.7; o.z = -8 - Math.random() * 14; o.v = 40 + Math.random() * 30; return o; }
  uppdatera(dt, styrka) {
    this.linjer.material.opacity += (styrka * 0.55 - this.linjer.material.opacity) * Math.min(1, dt * 6);
    const p = this.linjer.geometry.attributes.position.array;
    for (let i = 0; i < this.n; i++) {
      const d = this.d[i];
      d.z += d.v * dt;
      if (d.z > -1.5) this.ny(d);
      p[i * 6] = d.x; p[i * 6 + 1] = d.y; p[i * 6 + 2] = d.z;
      p[i * 6 + 3] = d.x * 1.05; p[i * 6 + 4] = d.y * 1.05; p[i * 6 + 5] = d.z - 2.5;
    }
    this.linjer.geometry.attributes.position.needsUpdate = true;
  }
}
