// Loppet: körfysik (gas, styrning, drift med laddad miniturbo, hopp, barriärer),
// datorförarna, föremålen, varv och placeringar. Ingen grafik här – spelet läser av
// tillståndet och ritar, och får händelser (ljud, effekter) via en återanropsfunktion.

import * as THREE from "three";

export const FOREMAL = {
  turbo: { namn: "Turbo", ikon: "⚡" },
  raket: { namn: "Raket", ikon: "🚀" },
  boll: { namn: "Studsboll", ikon: "🔮" },
  olja: { namn: "Oljefläck", ikon: "💧" },
  skold: { namn: "Sköld", ikon: "🛡️" },
};

export const NIVAER = {
  lugn: { namn: "Lugn", maxfart: 25, ai: [0.86, 0.95] },
  normal: { namn: "Normal", maxfart: 29, ai: [0.9, 0.99] },
  snabb: { namn: "Snabb", maxfart: 34, ai: [0.94, 1.02] },
};

const G = 32;              // tyngdkraft (lite starkare än verkligheten känns bättre)
const KART_R = 0.95;       // kollisionsradie

export function skapaLopp(bana, deltagare, spelarIndex, nivaNamn, handelse) {
  const niva = NIVAER[nivaNamn];
  const L = bana.L;
  const karts = [];
  const tmp = new THREE.Vector3();

  // Startgrid bakom mållinjen, två kolumner
  deltagare.forEach((f, i) => {
    const rad = Math.floor(i / 2), kol = i % 2;
    const s = L - 8 - rad * 7 - kol * 2.5;
    const p = bana.punkt(s, kol ? 3.4 : -3.4);
    const q = bana.fraga(p.x, p.z, -1);
    const k = {
      id: i, forare: f, ai: i !== spelarIndex,
      x: p.x, y: q.y, z: p.z, yaw: Math.atan2(-q.tx, -q.tz), fart: 0, vx: 0, vz: 0, vy: 0, iLuften: false, luftTid: 0,
      idx: q.i, s: q.s, off: q.off, prevS: q.s, varv: 0, halvvags: true, prog: 0,
      styr: 0, gas: 0, drift: { aktiv: false, dir: 0, ladd: 0, niva: 0 }, boost: 0, snurr: 0, skold: 0,
      foremal: null, rulett: 0, klar: false, tid: 0, placering: i + 1, offroad: false, krockTid: 0, landning: 0, lutning: 0,
      aiLinje: (Math.random() - 0.5) * 6, aiLinjeTid: 0, aiSkill: niva.ai[0] + Math.random() * (niva.ai[1] - niva.ai[0]), aiForemalTid: 0,
      aiDrift: false, startBoost: 0,
    };
    k.prog = (k.varv - 1) * L + k.s;
    karts.push(k);
  });
  const spelare = karts[spelarIndex];

  const oljor = [], projektiler = [];
  let tid = 0, klara = 0;
  const lador = [];      // fylls av spelet: { pos, aktiv, tid }

  // ---------- En kart ----------
  function stegKart(k, inp, dt, startat) {
    const maxfart = niva.maxfart * (k.ai ? k.aiSkill * gummiband(k) : 1);
    if (k.krockTid > 0) k.krockTid -= dt;
    if (k.skold > 0) k.skold -= dt;
    if (k.boost > 0) k.boost -= dt;
    if (k.rulett > 0) {
      k.rulett -= dt;
      if (k.rulett <= 0) { k.foremal = slumpaForemal(k); handelse("foremalKlart", { kart: k }); }
    }

    let styr = inp.styr, gas = inp.gas, broms = inp.broms;
    if (!startat) { styr = 0; gas = 0; broms = false; }
    if (k.klar && !k.ai) { gas = 0.6; }
    if (k.snurr > 0) { k.snurr -= dt; styr = 0; gas = 0; k.drift.aktiv = false; }
    k.styr += (styr - k.styr) * Math.min(1, dt * (k.ai ? 10 : 6));

    // Drift
    const d = k.drift;
    if (!d.aktiv && inp.drift && Math.abs(k.styr) > 0.25 && k.fart > 10 && !k.iLuften && k.snurr <= 0) {
      d.aktiv = true; d.dir = Math.sign(k.styr); d.ladd = 0; d.niva = 0;
      k.vy = 3.2; k.iLuften = true;  // litet skutt när driften börjar
      handelse("driftStart", { kart: k });
    }
    if (d.aktiv) {
      if (!inp.drift || k.fart < 7 || k.snurr > 0) {
        if (d.niva > 0 && k.snurr <= 0) { k.boost = Math.max(k.boost, [0, 0.7, 1.15, 1.7][d.niva]); handelse("miniturbo", { kart: k, niva: d.niva }); }
        d.aktiv = false; d.niva = 0; d.ladd = 0;
      } else {
        d.ladd += dt * (0.75 + 0.75 * Math.max(0, k.styr * d.dir));
        const ny = d.ladd > 2.7 ? 3 : d.ladd > 1.7 ? 2 : d.ladd > 0.85 ? 1 : 0;
        if (ny > d.niva) { d.niva = ny; handelse("driftNiva", { kart: k, niva: ny }); }
      }
    }

    // Svängning
    let vrid;
    if (d.aktiv) vrid = d.dir * (1.05 + 0.75 * k.styr * d.dir) * 1.25;
    else {
      const f = Math.min(1, Math.abs(k.fart) / 6) * (1 - 0.3 * Math.min(1, Math.abs(k.fart) / niva.maxfart));
      vrid = k.styr * 2.3 * f * Math.sign(k.fart || 1);
      if (!k.ai) vrid *= 0.82;   // spelarens kart svänger lite lugnare i hög fart
    }
    if (k.iLuften) vrid *= 0.5;
    if (k.snurr > 0) vrid = 0;
    k.yaw -= vrid * dt;
    // Styrhjälp: när spelaren inte styr rätas kartan upp längs vägen, och den dras bort från kanten
    if (!k.ai && inp.hjalp && !d.aktiv && k.snurr <= 0 && !k.iLuften && k.fart > 4) {
      const langs = Math.atan2(-bana.tx[k.idx], -bana.tz[k.idx]);
      let dv = langs - k.yaw; dv = Math.atan2(Math.sin(dv), Math.cos(dv));
      if (Math.abs(k.off) > bana.halv - 2) dv += Math.sign(k.off) * 0.14 * Math.min(1, (Math.abs(k.off) - bana.halv + 2) / 2);
      const fri = 1 - Math.min(1, Math.abs(k.styr) * 2.2);   // mindre hjälp ju mer spelaren styr själv
      if (Math.abs(dv) < 0.8) k.yaw += dv * Math.min(1, dt * 1.8 * fri);
    }

    // Fart
    let mal = gas * maxfart;
    if (k.offroad && k.boost <= 0) mal *= bana.def.tema === "sno" ? 0.55 : 0.5;
    if (k.boost > 0) mal = Math.max(mal, niva.maxfart * 1.45);
    if (broms) mal = k.fart > 1 ? 0 : -9;
    const acc = k.boost > 0 ? 45 : broms ? 22 : k.fart < mal ? 15 * (1 - 0.5 * Math.max(0, k.fart) / niva.maxfart) : 10;
    if (!k.iLuften || k.boost > 0) k.fart += Math.max(-acc * dt, Math.min(acc * dt, mal - k.fart));
    if (d.aktiv) k.fart *= 1 - 0.04 * dt;

    // Hastighet: följer nosen, glider mer i drift och i luften
    const fx = -Math.sin(k.yaw), fz = -Math.cos(k.yaw);
    const grepp = k.snurr > 0 ? 1.5 : d.aktiv ? 3.4 : k.iLuften ? 0.6 : 10;
    const a = Math.min(1, grepp * dt);
    k.vx += (fx * k.fart - k.vx) * a;
    k.vz += (fz * k.fart - k.vz) * a;
    k.x += k.vx * dt; k.z += k.vz * dt;

    // Var på banan?
    const q = bana.fraga(k.x, k.z, k.idx);
    k.idx = q.i; k.prevS = k.s; k.s = q.s; k.off = q.off;
    k.offroad = Math.abs(q.off) > bana.halv + 0.4;
    // Barriären
    const grans = bana.KANT - 0.85;
    if (Math.abs(q.off) > grans) {
      const sida = Math.sign(q.off), over = Math.abs(q.off) - grans;
      const nx = -q.tz * sida, nz = q.tx * sida;       // utåt
      k.x -= nx * over; k.z -= nz * over;
      const vn = k.vx * nx + k.vz * nz;
      if (vn > 0) {
        k.vx -= 1.6 * vn * nx; k.vz -= 1.6 * vn * nz;
        if (vn > 4) { k.fart *= 0.72; if (k.krockTid <= 0) { handelse("barriar", { kart: k, styrka: vn, x: k.x, y: k.y, z: k.z }); k.krockTid = 0.25; } }
        // vrid nosen längs väggen
        const langs = Math.atan2(-q.tx, -q.tz);
        let dv = langs - k.yaw; dv = Math.atan2(Math.sin(dv), Math.cos(dv));
        if (Math.abs(dv) < 1.75) k.yaw += dv * Math.min(1, dt * 6);   // vänd aldrig kartan baklänges
      }
      k.off = sida * grans;
    }

    // Höjd: följ vägen, eller flyg om vägen faller bort snabbare än tyngden drar
    const mark = q.y;
    const forut = k.y + k.vy * dt - 0.5 * G * dt * dt;
    if (k.iLuften) {
      k.vy -= G * dt; k.y += k.vy * dt; k.luftTid += dt;
      if (k.y <= mark) {
        if (k.luftTid > 0.25 || k.vy < -6) { k.landning = Math.min(1, -k.vy / 14); handelse("landning", { kart: k, styrka: -k.vy }); }
        k.y = mark; k.vy = 0; k.iLuften = false; k.luftTid = 0;
      }
    } else if (forut > mark + 0.05 && k.fart > 18) {
      k.iLuften = true; k.y = forut; k.vy -= G * dt; k.luftTid = 0;
    } else {
      k.vy = (mark - k.y) / Math.max(dt, 1e-4); k.vy = Math.max(-20, Math.min(20, k.vy)); k.y = mark;
    }
    k.lutning = Math.atan(q.ty);

    // Turboplattor
    for (const t of bana.def.turbo) {
      const ds = Math.abs(((k.s - t[0] * L + L * 1.5) % L) - L / 2);
      if (ds < 3.6 && Math.abs(k.off - t[1]) < 2.3 && !k.iLuften) { if (k.boost < 0.3) handelse("turboplatta", { kart: k }); k.boost = Math.max(k.boost, 1.25); }
    }
    // Kristaller
    for (const l of lador) {
      if (!l.aktiv) continue;
      const dx = k.x - l.pos.x, dy = k.y + 0.6 - l.pos.y, dz = k.z - l.pos.z;
      if (dx * dx + dy * dy + dz * dz < 2.4 * 2.4) {
        l.aktiv = false; l.tid = 2.8;
        handelse("kristall", { kart: k, lada: l });
        if (!k.foremal && k.rulett <= 0) k.rulett = k.ai ? 0.6 : 1.1;
      }
    }
    // Oljefläckar
    for (const o of oljor) {
      const dx = k.x - o.x, dz = k.z - o.z;
      if (dx * dx + dz * dz < 1.7 * 1.7 && Math.abs(k.y - o.y) < 1.5 && !k.iLuften && (o.agare !== k.id || o.alder > 0.6) && o.liv > 0) {
        traffad(k, "olja"); o.liv = 0;
      }
    }

    // Varv
    if (k.prevS > L * 0.8 && k.s < L * 0.2) { if (k.halvvags) { k.varv++; k.halvvags = false; nyttVarv(k); } }
    else if (k.prevS < L * 0.2 && k.s > L * 0.8) { k.varv--; k.halvvags = true; }
    if (k.s > L * 0.4 && k.s < L * 0.6) k.halvvags = true;
    k.prog = (k.varv - 1) * L + k.s;
  }

  function nyttVarv(k) {
    if (k.varv > bana.def.varv && !k.klar) {
      k.klar = true; k.tid = tid; klara++;
      k.slutPlacering = klara;
      handelse("mal", { kart: k });
    } else if (k.varv >= 2) handelse("varv", { kart: k });
  }

  function gummiband(k) {
    // Datorförarna kör lite fortare när de ligger efter spelaren och lite saktare när de leder stort
    const diff = spelare.prog - k.prog;
    if (diff > 30) return Math.min(1.1, 1 + (diff - 30) / 600);
    if (diff < -40) return Math.max(0.92, 1 + (diff + 40) / 900);
    return 1;
  }

  function slumpaForemal(k) {
    const p = k.placering, n = karts.length;
    let tabell;
    if (p === 1) tabell = { olja: 40, boll: 35, skold: 25 };
    else if (p <= Math.ceil(n / 2)) tabell = { boll: 30, olja: 20, turbo: 20, raket: 18, skold: 12 };
    else tabell = { raket: 38, turbo: 40, boll: 12, skold: 10 };
    let sum = 0; for (const v of Object.values(tabell)) sum += v;
    let r = Math.random() * sum;
    for (const [namn, v] of Object.entries(tabell)) { r -= v; if (r <= 0) return namn; }
    return "turbo";
  }

  function anvandForemal(k) {
    const f = k.foremal;
    if (!f || k.snurr > 0) return;
    k.foremal = null;
    const fx = -Math.sin(k.yaw), fz = -Math.cos(k.yaw);
    if (f === "turbo") { k.boost = Math.max(k.boost, 1.6); handelse("turbo", { kart: k }); }
    else if (f === "skold") { k.skold = 10; handelse("skold", { kart: k }); }
    else if (f === "olja") {
      oljor.push({ x: k.x - fx * 2.6, y: k.y, z: k.z - fz * 2.6, liv: 30, alder: 0, agare: k.id, rot: Math.random() * 6 });
      handelse("olja", { kart: k });
    } else if (f === "boll") {
      projektiler.push({ typ: "boll", x: k.x + fx * 2.2, y: k.y + 0.5, z: k.z + fz * 2.2, vx: fx * (Math.max(k.fart, 0) + 32), vz: fz * (Math.max(k.fart, 0) + 32),
        idx: k.idx, liv: 7, agare: k.id, studs: 0 });
      handelse("skott", { kart: k, typ: "boll" });
    } else if (f === "raket") {
      // mål: kartan närmast framför
      const fore = karts.filter((x) => x !== k && !x.klar && x.prog > k.prog).sort((a, b) => a.prog - b.prog)[0] || null;
      projektiler.push({ typ: "raket", s: k.s, off: k.off, y: k.y + 1.0, x: k.x, z: k.z, varv: k.varv, mal: fore, liv: 12, agare: k.id, idx: k.idx, fart: Math.max(k.fart, 20) + 30 });
      handelse("skott", { kart: k, typ: "raket" });
    }
  }

  function traffad(k, orsak) {
    if (k.skold > 0) { k.skold = 0; handelse("skoldBrast", { kart: k }); return; }
    if (k.snurr > 0) return;
    k.snurr = orsak === "olja" ? 1.1 : 1.4;
    k.fart *= orsak === "olja" ? 0.45 : 0.25;
    k.drift.aktiv = false; k.boost = 0;
    if (orsak !== "olja") { k.vy = 7; k.iLuften = true; }
    handelse("traff", { kart: k, orsak });
  }

  // ---------- Projektiler ----------
  function stegProjektiler(dt) {
    for (const p of projektiler) {
      p.liv -= dt;
      if (p.typ === "boll") {
        p.x += p.vx * dt; p.z += p.vz * dt;
        const q = bana.fraga(p.x, p.z, p.idx);
        p.idx = q.i;
        const grans = bana.KANT - 0.5;
        if (Math.abs(q.off) > grans) {
          const sida = Math.sign(q.off), nx = -q.tz * sida, nz = q.tx * sida;
          const over = Math.abs(q.off) - grans;
          p.x -= nx * over; p.z -= nz * over;
          const vn = p.vx * nx + p.vz * nz;
          if (vn > 0) { p.vx -= 2 * vn * nx; p.vz -= 2 * vn * nz; p.studs++; handelse("studs", { x: p.x, y: p.y, z: p.z }); }
        }
        p.y += (q.y + 0.55 - p.y) * Math.min(1, dt * 12);
      } else {
        // Raketen följer banan och svänger in mot målet
        p.s += p.fart * dt;
        if (p.s >= L) { p.s -= L; p.varv++; }
        let malOff = p.off * 0.98;
        const m = p.mal;
        if (m && !m.klar) {
          let avst = (m.varv - 1) * L + m.s - ((p.varv - 1) * L + p.s);
          if (avst < 45) malOff = m.off;
          if (avst < -2 || m.prog < (p.varv - 1) * L + p.s - 3) {
            // passerat: styr rakt mot målet
            p.s -= p.fart * dt * 0.5;
          }
        }
        p.off += (malOff - p.off) * Math.min(1, dt * 3);
        bana.punkt(p.s, p.off, tmp);
        const q = bana.fraga(tmp.x, tmp.z, p.idx);
        p.idx = q.i;
        p.x = tmp.x; p.z = tmp.z; p.y = q.y + 1.0;
        if (m && !m.klar) {
          const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz);
          if (d < 12) { p.x += dx * Math.min(1, dt * 8); p.z += dz * Math.min(1, dt * 8); }
        }
      }
      // träff?
      for (const k of karts) {
        if (k.id === p.agare && (p.typ === "raket" || p.liv > 6.6)) continue;
        const dx = k.x - p.x, dy = k.y + 0.6 - p.y, dz = k.z - p.z;
        if (dx * dx + dy * dy + dz * dz < 1.9 * 1.9) {
          traffad(k, p.typ); p.liv = 0;
          handelse("explosion", { x: p.x, y: p.y, z: p.z, typ: p.typ });
          break;
        }
      }
      if (p.liv <= 0 && !p.exploderad) { p.exploderad = true; if (p.typ === "raket") handelse("explosion", { x: p.x, y: p.y, z: p.z, typ: "raket" }); }
    }
    for (let i = projektiler.length - 1; i >= 0; i--) if (projektiler[i].liv <= 0) projektiler.splice(i, 1);
    for (const o of oljor) { o.liv -= dt; o.alder += dt; }
    for (let i = oljor.length - 1; i >= 0; i--) if (oljor[i].liv <= 0) oljor.splice(i, 1);
    // Olja mot projektiler (bollen stannar i oljan? nej) – kristaller tänds igen
    for (const l of lador) if (!l.aktiv) { l.tid -= dt; if (l.tid <= 0) { l.aktiv = true; handelse("kristallTillbaka", { lada: l }); } }
  }

  // ---------- Datorförare ----------
  function aiStyr(k, dt) {
    const inp = { styr: 0, gas: 1, broms: false, drift: false, foremal: false };
    k.aiLinjeTid -= dt;
    if (k.aiLinjeTid <= 0) { k.aiLinjeTid = 2 + Math.random() * 4; k.aiLinje = (Math.random() - 0.5) * (bana.halv * 0.9); }
    const fram = 5 + Math.max(0, k.fart) * 0.3;
    // undvik oljefläckar framför
    let linje = k.aiLinje;
    for (const o of oljor) {
      const q = bana.fraga(o.x, o.z, k.idx, 60);
      const ds = ((q.s - k.s) + L) % L;
      if (ds > 2 && ds < 30 && Math.abs(q.off - linje) < 3) linje = q.off + (q.off > 0 ? -4 : 4);
    }
    // ta kristaller om föraren inte har något
    if (!k.foremal && k.rulett <= 0) {
      for (const l of lador) {
        if (!l.aktiv) continue;
        const ds = ((l.s - k.s) + L) % L;
        if (ds > 3 && ds < 35) { linje = l.off; break; }
      }
    }
    // i kurvor: håll dig närmare mitten så att genandet inte tar kartan av vägen
    const kr = bana.krok[Math.floor(((k.s + fram) % L) / bana.steg) % bana.N];
    linje = Math.max(-bana.halv + 2, Math.min(bana.halv - 2, linje)) - Math.sign(kr) * Math.min(3, Math.abs(kr) * 150);
    const p = bana.punkt(k.s + fram, linje, tmp);
    const onskad = Math.atan2(-(p.x - k.x), -(p.z - k.z));
    let diff = onskad - k.yaw; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    inp.styr = Math.max(-1, Math.min(1, -diff * 2.6));
    // Bromsa inför skarpa kurvor
    let maxKrok = 0;
    for (let d = 6; d <= 40; d += 4) maxKrok = Math.max(maxKrok, Math.abs(bana.krok[Math.floor(((k.s + d) % L) / bana.steg) % bana.N]));
    const saker = Math.sqrt(24 / Math.max(maxKrok, 1e-4));
    if (k.fart > saker + 2 && !k.drift.aktiv) inp.gas = 0.4;
    if (k.fart > saker + 8) inp.broms = true;
    // Åt fel håll? Sväng runt
    if (Math.abs(diff) > 1.9) {
      k.felTid = (k.felTid || 0) + dt;
      inp.styr = -Math.sign(diff); inp.drift = false;
      if (k.fart > 9) inp.broms = true;
      if (k.felTid > 1.2) k.yaw += diff * Math.min(1, dt * 2.5);
      return inp;
    }
    k.felTid = 0;
    // drift i kurvor
    const iFram = Math.floor(((k.s + 14) % L) / bana.steg) % bana.N;
    const krok = bana.krok[iFram];
    // Kurvan vänder åt samma håll som vi redan styr? Då kan vi drifta.
    // (höger kurva har krok > 0 och behöver styr > 0)
    if (!k.aiDrift && Math.abs(krok) > 0.014 && k.fart > 17 && Math.sign(inp.styr) === Math.sign(krok) && Math.abs(diff) > 0.08 && Math.abs(k.off) < bana.halv - 2) k.aiDrift = true;
    if (k.aiDrift && (Math.abs(krok) < 0.005 || k.fart < 12)) k.aiDrift = false;
    if (k.aiDrift && k.drift.aktiv) {
      // välj styrning så att svängen i driften blir precis lagom
      const dir = k.drift.dir;
      const onskadRate = diff * 3.2;                 // önskad ändring av yaw per sekund
      const s2 = (-onskadRate / (dir * 1.25) - 1.05) / 0.75;   // styr*dir som ger det
      if (s2 < -1.15 || s2 > 1.6 || Math.abs(k.off) > bana.halv + 0.5) k.aiDrift = false;   // klarar inte linjen i driften
      inp.styr = Math.max(-1, Math.min(1, s2 * dir));
    }
    inp.drift = k.aiDrift;
    // föremål
    if (k.foremal) {
      k.aiForemalTid -= dt;
      if (k.aiForemalTid <= 0) {
        const f = k.foremal;
        let anvand = false;
        if (f === "turbo" || f === "skold") anvand = Math.abs(krok) < 0.01 || f === "skold";
        else if (f === "olja") anvand = karts.some((x) => x !== k && k.prog - x.prog > 2 && k.prog - x.prog < 25) || Math.random() < 0.01;
        else if (f === "raket") anvand = true;
        else if (f === "boll") anvand = karts.some((x) => x !== k && x.prog - k.prog > 4 && x.prog - k.prog < 45 && Math.abs(x.off - k.off) < 4) || Math.random() < 0.004;
        if (anvand) { inp.foremal = true; k.aiForemalTid = 1 + Math.random() * 3; }
      }
    } else k.aiForemalTid = 1 + Math.random() * 3;
    return inp;
  }

  // ---------- Hela steget ----------
  function steg(dt, spelarInp, startat) {
    if (startat) tid += dt;
    for (const k of karts) {
      const inp = k.ai || k.klar ? aiStyr(k, dt) : spelarInp;
      stegKart(k, inp, dt, startat);
      if (startat && inp.foremal) anvandForemal(k);
    }
    // Krockar mellan kartar
    for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz;
      if (d2 > 4 * KART_R * KART_R || Math.abs(a.y - b.y) > 1.5 || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, over = (2 * KART_R - d) / 2;
      a.x -= nx * over; a.z -= nz * over; b.x += nx * over; b.z += nz * over;
      const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (vn < 0) {
        const j2 = -vn * 0.9;
        a.vx -= nx * j2; a.vz -= nz * j2; b.vx += nx * j2; b.vz += nz * j2;
        if (-vn > 3) handelse("kartKrock", { a, b, styrka: -vn, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 0.5, z: (a.z + b.z) / 2 });
      }
    }
    stegProjektiler(dt);
    // Placeringar
    const ordning = karts.slice().sort((a, b) => {
      if (a.klar && b.klar) return a.slutPlacering - b.slutPlacering;
      if (a.klar) return -1; if (b.klar) return 1;
      return b.prog - a.prog;
    });
    ordning.forEach((k, i) => (k.placering = i + 1));
  }

  // Startboost: gas i rätt ögonblick under nedräkningen
  function startBoost(k, styrka) { k.boost = Math.max(k.boost, styrka); }

  return { karts, spelare, oljor, projektiler, lador, steg, anvandForemal, startBoost, get tid() { return tid; }, niva };
}
