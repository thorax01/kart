// Kartarna och förarna i 3D, ritade med kod. Varje förare är en egen figur:
// ett djur (eller en robot) i racerhjälm med eget kännetecken och egna färger.

import * as THREE from "three";
import { Hinkar, rundRekt, extrudera, canvasTex } from "./geo.js";

export const FORARE = [
  { id: "rav", namn: "Rasmus Räv", farg: 0xff6a1f, accent: 0x1d1f2a, drakt: 0x2b2f44, drag: "ravoron", nr: 7 },
  { id: "kanin", namn: "Kim Kanin", farg: 0xf4f2fa, accent: 0xff5c8a, drakt: 0xff5c8a, drag: "kaninoron", nr: 3 },
  { id: "robot", namn: "Robbi Robot", farg: 0x9aa7b8, accent: 0x18e0ff, drakt: 0x30343e, drag: "antenn", nr: 0 },
  { id: "panda", namn: "Pia Panda", farg: 0x1a1a1e, accent: 0xf2f2f2, drakt: 0x2fbf71, drag: "pandaoron", nr: 8 },
  { id: "drake", namn: "Dani Drake", farg: 0x2fbf4a, accent: 0xffd23a, drakt: 0x1f6a34, drag: "horn", nr: 5 },
  { id: "katt", namn: "Kaja Katt", farg: 0x8a4dff, accent: 0xffd0f4, drakt: 0x3a1f6a, drag: "kattoron", nr: 9 },
  { id: "bjorn", namn: "Bosse Björn", farg: 0x8a5a34, accent: 0xffb13d, drakt: 0x4a2f1c, drag: "bjornoron", nr: 4 },
  { id: "uggla", namn: "Ulla Uggla", farg: 0x2f7dff, accent: 0xffe14a, drakt: 0x1a3a7a, drag: "fjadrar", nr: 2 },
];

// Gemensamma material
const KROM = new THREE.MeshStandardMaterial({ color: 0xe8ecf2, metalness: 1, roughness: 0.12 });
const SVART = new THREE.MeshStandardMaterial({ color: 0x15161a, metalness: 0.3, roughness: 0.45 });
const KOLFIBER = new THREE.MeshStandardMaterial({
  map: canvasTex(64, 64, (g, w, h) => {
    for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) {
      const gr = g.createLinearGradient(x, y, x + 8, y + 8);
      const a = ((x + y) / 8) % 2 === 0;
      gr.addColorStop(0, a ? "#2a2c32" : "#16171b"); gr.addColorStop(1, a ? "#16171b" : "#2a2c32");
      g.fillStyle = gr; g.fillRect(x, y, 8, 8);
    }
  }), metalness: 0.4, roughness: 0.3,
});
KOLFIBER.map.repeat.set(4, 4);
const DACKTEX = canvasTex(256, 64, (g, w, h) => {
  g.fillStyle = "#1c1c1f"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#0d0d0f";
  for (let x = 0; x < w; x += 16) { g.save(); g.translate(x, 0); g.beginPath(); g.moveTo(0, 8); g.lineTo(9, h / 2); g.lineTo(0, h - 8); g.lineTo(4, h - 8); g.lineTo(13, h / 2); g.lineTo(4, 8); g.fill(); g.restore(); }
});
const DACK = new THREE.MeshStandardMaterial({ map: DACKTEX, roughness: 0.85, metalness: 0 });
const SKUGGTEX = canvasTex(64, 64, (g) => {
  const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  gr.addColorStop(0, "rgba(0,0,0,0.55)"); gr.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
});

function lack(farg) {
  return new THREE.MeshPhysicalMaterial({ color: farg, metalness: 0.35, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.04 });
}

// Däck: svarvad profil (rundad rektangel) runt axeln
function dackGeo(r, bredd) {
  const pts = [];
  const ri = r * 0.62, rr = 0.06;
  const prof = [[ri, -bredd / 2], [r - rr, -bredd / 2], [r, -bredd / 2 + rr], [r, bredd / 2 - rr], [r - rr, bredd / 2], [ri, bredd / 2]];
  for (const [x, y] of prof) pts.push(new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, 32);
  g.rotateX(Math.PI / 2);     // axeln längs z
  g.computeVertexNormals();
  return g;
}

function bygghjul(r, bredd, faelgMat) {
  const g = new THREE.Group();
  const h = new Hinkar();
  h.lagg(DACK, dackGeo(r, bredd));
  // Fälg: skål + ekrar + nav
  const skal = new THREE.CylinderGeometry(r * 0.62, r * 0.62, bredd * 0.8, 24, 1, true);
  h.lagg(KROM, skal, [0, 0, 0], [Math.PI / 2, 0, 0]);
  const ytter = new THREE.CircleGeometry(r * 0.6, 24);
  h.lagg(SVART, ytter, [0, 0, bredd * 0.3]);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const e = new THREE.BoxGeometry(r * 0.55, r * 0.12, 0.05);
    e.translate(r * 0.28, 0, 0);
    h.lagg(faelgMat, e, [0, 0, bredd * 0.32], [0, 0, a]);
  }
  h.lagg(KROM, new THREE.CylinderGeometry(r * 0.15, r * 0.15, 0.08, 16), [0, 0, bredd * 0.34], [Math.PI / 2, 0, 0]);
  h.bygg(g);
  return g;
}

function nummerTex(nr, farg, accent) {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = "#" + new THREE.Color(accent).getHexString(); g.beginPath(); g.arc(w / 2, h / 2, 58, 0, 7); g.fill();
    g.fillStyle = "#ffffff"; g.beginPath(); g.arc(w / 2, h / 2, 50, 0, 7); g.fill();
    g.fillStyle = "#111"; g.font = "italic 900 72px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(String(nr), w / 2, h / 2 + 4);
  });
}

// Bygger en kart med förare. Framåt = -z (kartens nos pekar mot -z), höger = +x.
export function byggKart(forare, snabb = false) {
  const rot = new THREE.Group();            // position och riktning (sköts av spelet)
  const kaross = new THREE.Group();         // lutning, gungning, drift
  rot.add(kaross);
  const LACK = lack(forare.farg), ACCENT = lack(forare.accent);
  const h = new Hinkar();

  // Bottenplatta i kolfiber
  const platta = extrudera(rundRekt(1.25, 2.3, 0.3), 0.08, 0.03);
  h.lagg(KOLFIBER, platta, [0, 0.2, 0], [Math.PI / 2, 0, 0]);

  // Karossen: sidoprofil extruderad på bredden. Profilen ritas i (z bakåt, y upp).
  const prof = new THREE.Shape();
  prof.moveTo(-1.28, 0.2);                       // nosens underkant (fram = -z)
  prof.bezierCurveTo(-1.34, 0.32, -1.1, 0.4, -0.75, 0.48);
  prof.bezierCurveTo(-0.45, 0.56, -0.3, 0.62, -0.2, 0.6);   // instrumentbräda
  prof.lineTo(-0.12, 0.44);                      // ner till sitsen
  prof.lineTo(0.42, 0.44);
  prof.bezierCurveTo(0.5, 0.6, 0.62, 0.7, 0.8, 0.68);         // motorkåpa
  prof.bezierCurveTo(1.0, 0.66, 1.12, 0.5, 1.14, 0.38);
  prof.lineTo(1.12, 0.2);
  prof.lineTo(-1.28, 0.2);
  const kropp = extrudera(prof, 0.78, 0.12, 4, 20);
  kropp.rotateY(Math.PI / 2);                    // extruderingen längs x (bredden)
  h.lagg(LACK, kropp);

  // Sidopontoner (kapslar) i accentfärg
  for (const s of [-1, 1]) {
    const pont = new THREE.CapsuleGeometry(0.2, 0.95, 8, 16);
    h.lagg(ACCENT, pont, [s * 0.66, 0.36, 0.08], [Math.PI / 2, 0, 0], [1, 1, 0.75]);
    // luftintag
    h.lagg(SVART, new THREE.CircleGeometry(0.13, 16), [s * 0.66, 0.36, -0.55], [Math.PI, 0, 0], [1, 0.7, 1]);
  }
  // Frontvinge
  const vinge = extrudera(rundRekt(1.62, 0.36, 0.12), 0.06, 0.025);
  h.lagg(ACCENT, vinge, [0, 0.2, -1.36], [Math.PI / 2, 0, 0]);
  for (const s of [-1, 1]) h.lagg(LACK, extrudera(rundRekt(0.05, 0.4, 0.02), 0.24, 0.015), [s * 0.8, 0.3, -1.34], [0, 0, 0]);

  // Bakvinge med stöttor
  const bak = new THREE.Shape();
  bak.moveTo(-0.22, 0); bak.bezierCurveTo(-0.1, 0.09, 0.12, 0.07, 0.24, 0.02); bak.lineTo(0.24, -0.01); bak.bezierCurveTo(0.1, 0.02, -0.1, 0.02, -0.22, 0);
  const bakVinge = extrudera(bak, 1.5, 0.015, 2, 10);
  bakVinge.rotateY(Math.PI / 2);
  h.lagg(ACCENT, bakVinge, [0, 1.02, 1.12]);
  for (const s of [-1, 1]) {
    h.lagg(SVART, new THREE.BoxGeometry(0.05, 0.42, 0.14), [s * 0.4, 0.82, 1.08], [0.25, 0, 0]);
    h.lagg(LACK, extrudera(rundRekt(0.3, 0.26, 0.06), 0.04, 0.01), [s * 0.76, 1.0, 1.12], [0, Math.PI / 2, 0]);
  }

  // Motor och avgasrör
  h.lagg(SVART, new THREE.BoxGeometry(0.56, 0.3, 0.42), [0, 0.42, 0.98]);
  for (let i = 0; i < 3; i++) h.lagg(KROM, new THREE.CylinderGeometry(0.05, 0.05, 0.6, 12), [0, 0.6 + i * 0.07, 0.98], [0, 0, Math.PI / 2]);
  const avgas = [];
  for (const s of [-1, 1]) {
    const ror = new THREE.CylinderGeometry(0.07, 0.085, 0.55, 16, 1, true);
    h.lagg(KROM, ror, [s * 0.2, 0.52, 1.28], [Math.PI / 2 - 0.35, 0, 0]);
    h.lagg(SVART, new THREE.CircleGeometry(0.065, 16), [s * 0.2, 0.62, 1.54], [-0.35, 0, 0]);
    avgas.push(new THREE.Vector3(s * 0.2, 0.63, 1.58));
  }

  // Säte och ratt
  h.lagg(SVART, extrudera(rundRekt(0.52, 0.5, 0.15), 0.12, 0.04), [0, 0.62, 0.3], [-0.25, 0, 0]);
  h.lagg(SVART, new THREE.CylinderGeometry(0.025, 0.025, 0.5, 8), [0, 0.62, -0.3], [-1.0, 0, 0]);

  // Strålkastare och baklampor
  const LJUS = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: 2.2 });
  const BAK = new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1a1a, emissiveIntensity: 1.5 });
  for (const s of [-1, 1]) {
    h.lagg(LJUS, new THREE.SphereGeometry(0.07, 12, 8), [s * 0.32, 0.44, -1.16], null, [1, 0.7, 0.5]);
    h.lagg(BAK, new THREE.BoxGeometry(0.16, 0.05, 0.03), [s * 0.4, 0.42, 1.27]);
  }
  h.bygg(kaross, true);

  // Nummerskylt på nosen
  const nr = new THREE.Mesh(new THREE.CircleGeometry(0.17, 24), new THREE.MeshStandardMaterial({ map: nummerTex(forare.nr, forare.farg, forare.accent), roughness: 0.3 }));
  nr.position.set(0, 0.565, -0.62); nr.rotation.x = -Math.PI / 2 + 0.3;
  kaross.add(nr);

  // Ratt (vrids)
  const ratt = new THREE.Group();
  ratt.position.set(0, 0.84, -0.12); ratt.rotation.x = -1.0;
  const rattH = new Hinkar();
  rattH.lagg(SVART, new THREE.TorusGeometry(0.15, 0.03, 8, 24));
  rattH.lagg(ACCENT, new THREE.BoxGeometry(0.28, 0.05, 0.03));
  rattH.bygg(ratt);
  kaross.add(ratt);

  // Förare
  const forarG = byggForare(forare, LACK, ACCENT);
  forarG.position.set(0, 0.5, 0.28);
  kaross.add(forarG);

  // Hjul (fram svänger)
  const faelg = lack(forare.accent);
  const hjul = [];
  for (const [x, z, r, b, fram] of [[-0.72, -0.86, 0.27, 0.26, true], [0.72, -0.86, 0.27, 0.26, true], [-0.78, 0.82, 0.33, 0.36, false], [0.78, 0.82, 0.33, 0.36, false]]) {
    const styr = new THREE.Group();
    styr.position.set(x, r, z);
    const hj = bygghjul(r, b, faelg);
    hj.rotation.y = x < 0 ? -Math.PI / 2 : Math.PI / 2;     // axeln längs x, fälgen utåt
    const snurr = new THREE.Group();
    snurr.add(hj);
    styr.add(snurr);
    rot.add(styr);
    hjul.push({ styr, snurr, r, fram, x, z });
  }
  // Axlar
  const axlar = new Hinkar();
  axlar.lagg(SVART, new THREE.CylinderGeometry(0.04, 0.04, 1.4, 8), [0, 0.27, -0.86], [0, 0, Math.PI / 2]);
  axlar.lagg(SVART, new THREE.CylinderGeometry(0.05, 0.05, 1.5, 8), [0, 0.33, 0.82], [0, 0, Math.PI / 2]);
  axlar.bygg(rot);

  // Mjuk skugga under kartan (syns alltid, även utan skuggkartor)
  const skugga = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.4), new THREE.MeshBasicMaterial({ map: SKUGGTEX, transparent: true, depthWrite: false }));
  skugga.rotation.x = -Math.PI / 2; skugga.position.y = 0.03;
  skugga.renderOrder = 1;
  rot.add(skugga);

  // Sköldbubbla (visas när föraren har sköld)
  const skold = new THREE.Mesh(new THREE.SphereGeometry(1.85, 32, 20), new THREE.MeshPhysicalMaterial({
    color: 0x7fd8ff, transparent: true, opacity: 0.28, roughness: 0.05, iridescence: 1, emissive: 0x2a8aff, emissiveIntensity: 0.6, depthWrite: false,
  }));
  skold.position.y = 0.8; skold.visible = false;
  rot.add(skold);

  return { rot, kaross, hjul, ratt, forare: forarG, avgas, skugga, skold, lack: LACK };
}

function byggForare(f, LACK, ACCENT) {
  const g = new THREE.Group();
  const DRAKT = new THREE.MeshStandardMaterial({ color: f.drakt, roughness: 0.6 });
  const HANDSKE = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.5 });
  const VISIR = new THREE.MeshPhysicalMaterial({ color: 0x101018, metalness: 0.9, roughness: 0.05, iridescence: 0.8, iridescenceIOR: 1.8 });
  const h = new Hinkar();
  // Kropp
  h.lagg(DRAKT, new THREE.CapsuleGeometry(0.24, 0.3, 8, 16), [0, 0.38, 0.02], [-0.25, 0, 0]);
  h.lagg(ACCENT, new THREE.TorusGeometry(0.17, 0.04, 8, 20), [0, 0.68, 0.0], [Math.PI / 2 - 0.25, 0, 0]);
  h.bygg(g);
  // Armar (vrids med ratten)
  const armar = new THREE.Group();
  const ah = new Hinkar();
  for (const s of [-1, 1]) {
    ah.lagg(DRAKT, new THREE.CapsuleGeometry(0.075, 0.36, 6, 10), [s * 0.2, 0.42, -0.22], [1.25, 0, s * 0.35]);
    ah.lagg(HANDSKE, new THREE.SphereGeometry(0.08, 12, 10), [s * 0.14, 0.36, -0.44]);
  }
  ah.bygg(armar);
  g.add(armar);
  g.userData.armar = armar;

  // Huvud med hjälm
  const huvud = new THREE.Group();
  huvud.position.set(0, 0.86, 0);
  const hh = new Hinkar();
  hh.lagg(LACK, new THREE.SphereGeometry(0.3, 32, 24), [0, 0, 0], null, [1, 1.02, 1.05]);
  // visir framtill (del av en sfär)
  const vis = new THREE.SphereGeometry(0.305, 32, 16, Math.PI * 0.62, Math.PI * 0.76, Math.PI * 0.32, Math.PI * 0.3);
  hh.lagg(VISIR, vis, [0, 0.0, -0.01], null, [1.02, 1.02, 1.08]);
  // rand över hjälmen
  hh.lagg(ACCENT, new THREE.TorusGeometry(0.3, 0.028, 8, 40, Math.PI), [0, 0.0, 0.0], [0, Math.PI / 2, 0], [1, 1.03, 1.06]);
  // kännetecken
  const ora = (mat, x, y, z, sx, sy, rz, rx = 0) => hh.lagg(mat, new THREE.ConeGeometry(0.1, 0.24, 12), [x, y, z], [rx, 0, rz], [sx, sy, sx * 0.6]);
  const inner = new THREE.MeshStandardMaterial({ color: f.accent, roughness: 0.6 });
  switch (f.drag) {
    case "ravoron": for (const s of [-1, 1]) { ora(LACK, s * 0.17, 0.27, 0.04, 1.1, 1.2, -s * 0.35); ora(SVART, s * 0.19, 0.38, 0.04, 0.5, 0.4, -s * 0.35); } break;
    case "kattoron": for (const s of [-1, 1]) { ora(LACK, s * 0.17, 0.26, 0.02, 1.0, 0.9, -s * 0.45); ora(inner, s * 0.165, 0.255, -0.02, 0.55, 0.6, -s * 0.45); } break;
    case "kaninoron": for (const s of [-1, 1]) {
      hh.lagg(LACK, new THREE.CapsuleGeometry(0.06, 0.42, 6, 12), [s * 0.1, 0.48, 0.06], [-0.2, 0, -s * 0.15], [1, 1, 0.5]);
      hh.lagg(inner, new THREE.CapsuleGeometry(0.035, 0.36, 6, 10), [s * 0.1, 0.48, 0.04], [-0.2, 0, -s * 0.15], [1, 1, 0.4]);
    } break;
    case "pandaoron": case "bjornoron": for (const s of [-1, 1]) hh.lagg(f.drag === "pandaoron" ? SVART : LACK, new THREE.SphereGeometry(0.095, 16, 12), [s * 0.21, 0.22, 0.05], null, [1, 1, 0.55]); break;
    case "antenn":
      hh.lagg(KROM, new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), [0.1, 0.38, 0.06], [0, 0, -0.2]);
      hh.lagg(new THREE.MeshStandardMaterial({ color: 0x18e0ff, emissive: 0x18e0ff, emissiveIntensity: 2.5 }), new THREE.SphereGeometry(0.045, 12, 8), [0.13, 0.53, 0.06]);
      for (const s of [-1, 1]) hh.lagg(KROM, new THREE.CylinderGeometry(0.07, 0.07, 0.06, 16), [s * 0.3, 0, 0.02], [0, 0, Math.PI / 2]);
      break;
    case "horn": for (const s of [-1, 1]) hh.lagg(new THREE.MeshStandardMaterial({ color: 0xf4e9c8, roughness: 0.5 }), new THREE.ConeGeometry(0.05, 0.22, 10), [s * 0.14, 0.3, 0.12], [-0.5, 0, -s * 0.3]);
      for (let i = 0; i < 4; i++) hh.lagg(ACCENT, new THREE.ConeGeometry(0.04, 0.1, 8), [0, 0.28 - i * 0.07, 0.15 + i * 0.07], [-0.9 - i * 0.3, 0, 0]);
      break;
    case "fjadrar": for (const s of [-1, 1]) hh.lagg(ACCENT, new THREE.ConeGeometry(0.06, 0.2, 8), [s * 0.17, 0.28, 0.02], [0.2, 0, -s * 0.6]);
      break;
  }
  hh.bygg(huvud);
  g.add(huvud);
  g.userData.huvud = huvud;
  return g;
}
