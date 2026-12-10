/**
 * Motore del meteo della pagina di accesso (docs/ux-guida/PROMPT_meteo_login.md): nessuna libreria, due <canvas>
 * decorativi che non bloccano i clic.
 * - Dietro il riquadro di accesso: sole e raggi, luna e stelle, nuvole, pioggia con schizzi, neve, grandine che rimbalza,
 *   lampi. Gocce e chicchi si fermano anche sul bordo alto del riquadro ([data-neve]).
 * - Davanti: la nebbia, che il mouse o il dito diradano dove passano (poi si richiude piano). Sopra il riquadro è sempre
 *   leggera: il login si legge sempre.
 * Al massimo 30 fotogrammi al secondo; pausa quando la scheda non è in vista o dopo un minuto senza movimenti.
 * Con «riduci animazioni»: poche particelle, lente, e niente lampi.
 * Sole, luna e stelle li disegna il cielo (../cielo/motore.ts). Nelle feste: coriandoli e stelle filanti a Carnevale,
 * petali a Pasqua.
 */
import type { Meteo } from "./meteo";

type Goccia = { x: number; y: number; v: number; l: number };
type Schizzo = { x: number; y: number; vx: number; vy: number; vita: number };
type Chicco = { x: number; y: number; vx: number; vy: number; r: number; rimbalzi: number };
type Fiocco = { x: number; y: number; r: number; v: number; f: number };
type Nuvola = { x: number; y: number; s: number; v: number; scura: number };
type Banco = { x: number; y: number; r: number; v: number; a: number };
type Varco = { x: number; y: number; t: number };

export function avviaMeteo(m: Meteo, opz: { festa?: "carnevale" | "pasqua" | null } = {}): () => void {
  const ridotto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tocco = matchMedia("(pointer: coarse)").matches;
  const tela = (z: string) => {
    const c = document.createElement("canvas");
    c.setAttribute("aria-hidden", "true");
    Object.assign(c.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: z });
    document.body.appendChild(c);
    return c;
  };
  const dietro = tela("5"), g = dietro.getContext("2d")!;
  const nebbia = m.tipo === "nebbia" ? tela("20") : null, gn = nebbia?.getContext("2d") ?? null;

  let W = 0, H = 0, dpr = 1;
  let riq = { l: 0, t: 0, r: 0, b: 0, ok: false };
  const misuraRiquadro = () => {
    const el = document.querySelector("[data-neve]");
    if (el) { const b = el.getBoundingClientRect(); riq = { l: b.left, t: b.top, r: b.right, b: b.bottom, ok: true }; }
  };
  const misura = () => {
    dpr = Math.min(window.devicePixelRatio || 1, tocco ? 1.5 : 2);
    W = innerWidth; H = innerHeight;
    for (const c of [dietro, nebbia]) if (c) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); gn?.setTransform(dpr, 0, 0, dpr, 0, 0);
    misuraRiquadro();
  };
  misura();

  const piu = (n: number) => Math.round((ridotto ? n * 0.3 : tocco ? n * 0.55 : n) * (0.5 + 0.5 * m.forza));
  const vento = Math.max(-1, Math.min(1, (m.vento - 8) / 30)); // inclinazione di pioggia e neve
  const R = Math.random;

  // nuvole: tante con il cielo coperto, poche con il sole, scure con pioggia e temporale
  const quanteNuvole = m.tipo === "sole" ? (m.forza < 1 ? 3 : 0) : m.tipo === "nebbia" ? 0 : m.tipo === "nuvole" ? 9 : 7;
  const scura = m.tipo === "nuvole" ? 0.25 : m.tipo === "sole" ? 0 : m.tipo === "neve" ? 0.35 : 0.65;
  const nuvole: Nuvola[] = Array.from({ length: ridotto ? Math.min(3, quanteNuvole) : quanteNuvole }, () => ({ x: R() * 1.4 - 0.2, y: R() * 0.32, s: 0.6 + R() * 0.9, v: (0.004 + R() * 0.006) * (1 + Math.abs(vento)), scura }));

  const gocce: Goccia[] = [], schizzi: Schizzo[] = [], chicchi: Chicco[] = [], fiocchi: Fiocco[] = [];
  const nGocce = m.tipo === "pioggia" || m.tipo === "temporale" || m.tipo === "grandine" ? piu(m.tipo === "grandine" ? 90 : 260) : 0;
  const nChicchi = m.tipo === "grandine" ? piu(45) : 0;
  const nFiocchi = m.tipo === "neve" ? piu(170) : 0;
  const goccia = (alto: boolean): Goccia => ({ x: R() * (W + 200) - 100, y: alto ? R() * H : -20 - R() * 60, v: (13 + R() * 7) * (ridotto ? 0.45 : 1), l: 10 + R() * 14 });
  const chicco = (alto: boolean): Chicco => ({ x: R() * W, y: alto ? R() * H * 0.6 : -10 - R() * 80, vx: vento * 2 + (R() - 0.5), vy: 6 + R() * 5, r: 1.6 + R() * 2.4, rimbalzi: 0 });
  const fiocco = (alto: boolean): Fiocco => ({ x: R() * W, y: alto ? R() * H : -10, r: 1 + R() * 2.6, v: (0.6 + R() * 1.1) * (ridotto ? 0.5 : 1), f: R() * 6 });
  for (let i = 0; i < nGocce; i++) gocce.push(goccia(true));
  for (let i = 0; i < nChicchi; i++) chicchi.push(chicco(true));
  for (let i = 0; i < nFiocchi; i++) fiocchi.push(fiocco(true));

  // nebbia: grandi banchi morbidi che scorrono; varchi aperti dal mouse che si richiudono in 3 secondi
  const banchi: Banco[] = gn ? Array.from({ length: ridotto ? 8 : 16 }, () => ({ x: R() * 1.2 - 0.1, y: R(), r: 0.25 + R() * 0.3, v: (R() - 0.5) * 0.004, a: 0.35 + R() * 0.3 })) : [];
  const varchi: Varco[] = [];
  const DURATA_VARCO = 3000;

  // feste: coriandoli (Carnevale) e petali (Pasqua) che scendono piano
  type Pezzetto = { x: number; y: number; v: number; f: number; c: string; w: number; h: number; filante: boolean };
  const COLORI = opz.festa === "pasqua" ? ["#ffd6e5", "#fff", "#ffe8a3", "#e8d6ff"] : ["#e2574c", "#f5b700", "#2a9d8f", "#3d7dd8", "#c45ab3", "#7bc043"];
  const pezzetto = (alto: boolean): Pezzetto => ({ x: R() * W, y: alto ? R() * H : -10, v: 0.5 + R() * 1.2, f: R() * 6, c: COLORI[Math.floor(R() * COLORI.length)], w: opz.festa === "pasqua" ? 5 + R() * 4 : 3 + R() * 3, h: opz.festa === "pasqua" ? 3 + R() * 2 : 3 + R() * 3, filante: opz.festa === "carnevale" && R() < 0.12 });
  const pezzetti: Pezzetto[] = opz.festa ? Array.from({ length: piu(opz.festa === "pasqua" ? 40 : 90) }, () => pezzetto(true)) : [];
  function festa(k: number) {
    for (const p of pezzetti) {
      p.f += 0.05 * k; p.y += p.v * k * (ridotto ? 0.5 : 1); p.x += Math.sin(p.f) * 0.8 * k;
      if (p.y > H + 10) Object.assign(p, pezzetto(false));
      g.save(); g.translate(p.x, p.y); g.rotate(p.f); g.fillStyle = p.c; g.strokeStyle = p.c;
      if (p.filante) { g.lineWidth = 2; g.beginPath(); g.moveTo(-14, 0); g.bezierCurveTo(-7, -8, 0, 8, 7, 0); g.bezierCurveTo(10, -4, 13, 3, 16, 0); g.stroke(); }
      else if (opz.festa === "pasqua") { g.beginPath(); g.ellipse(0, 0, p.w, p.h, 0, 0, 7); g.fill(); }
      else g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      g.restore();
    }
  }

  let lampo = 0, prossimoLampo = performance.now() + 4000 + R() * 6000, saetta: [number, number][] = [];
  const nuovaSaetta = () => { const p: [number, number][] = []; let x = W * (0.15 + R() * 0.7), y = 0; while (y < H * (0.45 + R() * 0.3)) { p.push([x, y]); x += (R() - 0.5) * 70; y += 18 + R() * 40; } return p; };

  let ultimoMovimento = performance.now(), fermo = false, raf = 0, ultimo = 0;
  const muovi = (x: number, y: number) => {
    ultimoMovimento = performance.now();
    if (fermo) { fermo = false; raf = requestAnimationFrame(passo); }
    if (gn) { const v = varchi[varchi.length - 1]; if (!v || Math.hypot(v.x - x, v.y - y) > 14) varchi.push({ x, y, t: performance.now() }); if (varchi.length > 160) varchi.shift(); }
  };
  const suPuntatore = (e: PointerEvent) => muovi(e.clientX, e.clientY);
  const suVisibilita = () => { if (!document.hidden && fermo) { fermo = false; ultimoMovimento = performance.now(); raf = requestAnimationFrame(passo); } };
  addEventListener("pointermove", suPuntatore, { passive: true });
  addEventListener("pointerdown", suPuntatore, { passive: true });
  addEventListener("resize", misura);
  document.addEventListener("visibilitychange", suVisibilita);

  const sulRiquadro = (x: number, y: number, dy: number) => riq.ok && x > riq.l + 4 && x < riq.r - 4 && y <= riq.t && y + dy >= riq.t;

  function cielo() {
    // nuvole: tre sfere morbide ciascuna
    for (const n of nuvole) {
      n.x += n.v * (ridotto ? 0.3 : 1) * (vento >= 0 ? 1 : -1) * 0.033; if (n.x > 1.3) n.x = -0.3; if (n.x < -0.3) n.x = 1.3;
      const cx = n.x * W, cy = n.y * H + 30, s = n.s * Math.min(W, 900) * 0.14;
      const base = m.notte ? 70 : Math.round(255 - 140 * n.scura);
      for (const [dx, dy, k] of [[-0.9, 0.15, 0.75], [0, -0.1, 1], [0.95, 0.12, 0.7], [0.4, 0.3, 0.8], [-0.4, 0.32, 0.75]] as const) {
        const x = cx + dx * s, y = cy + dy * s, r = s * k;
        const gr = g.createRadialGradient(x, y, r * 0.1, x, y, r);
        gr.addColorStop(0, `rgba(${base},${base + 5},${base + 12},${m.notte ? 0.55 : 0.92})`); gr.addColorStop(1, `rgba(${base},${base + 5},${base + 12},0)`);
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
    }
  }

  function precipitazioni(k: number) {
    // pioggia: righe inclinate dal vento; a terra e sul riquadro fanno schizzi
    if (gocce.length) {
      g.strokeStyle = m.notte ? "rgba(190, 210, 240, .45)" : "rgba(200, 220, 245, .65)"; g.lineWidth = 1.1; g.beginPath();
      for (const d of gocce) {
        const dx = vento * d.v * 0.45 * k, dy = d.v * k;
        if (sulRiquadro(d.x, d.y, dy) || d.y + dy >= H - 2) {
          const suR = sulRiquadro(d.x, d.y, dy), y = suR ? riq.t : H - 2;
          if (schizzi.length < 160 && !ridotto) for (let i = 0; i < 2; i++) schizzi.push({ x: d.x, y, vx: (R() - 0.5) * 2.4, vy: -1.5 - R() * 1.6, vita: 1 });
          // sul riquadro la goccia fa lo schizzo e continua a cadere sotto: niente zona asciutta sotto il login
          if (suR) d.y = riq.b + 2 + R() * 30; else Object.assign(d, goccia(false));
          continue;
        }
        d.x += dx; d.y += dy; if (d.x < -120) d.x = W + 100; if (d.x > W + 120) d.x = -100;
        g.moveTo(d.x, d.y); g.lineTo(d.x - vento * d.l * 0.45, d.y - d.l);
      }
      g.stroke();
      g.fillStyle = "rgba(210, 228, 250, .7)";
      for (let i = schizzi.length - 1; i >= 0; i--) { const s = schizzi[i]; s.x += s.vx * k; s.y += s.vy * k; s.vy += 0.25 * k; s.vita -= 0.06 * k; if (s.vita <= 0) { schizzi.splice(i, 1); continue; } g.globalAlpha = s.vita; g.fillRect(s.x, s.y, 1.6, 1.6); }
      g.globalAlpha = 1;
    }
    // grandine: chicchi bianchi che rimbalzano due volte e spariscono
    for (const c of chicchi) {
      c.vy += 0.35 * k; c.x += c.vx * k; const dy = c.vy * k;
      const suR = sulRiquadro(c.x, c.y, dy);
      if (suR || c.y + dy >= H - c.r) {
        c.y = suR ? riq.t - c.r : H - c.r; c.vy = -c.vy * 0.38; c.vx += (R() - 0.5) * 2; c.rimbalzi++;
        if (c.rimbalzi > 2) { if (suR) { c.y = riq.b + 2; c.vy = 3; c.rimbalzi = 2; } else Object.assign(c, chicco(false)); }
      } else c.y += dy;
      const gr = g.createRadialGradient(c.x - c.r * 0.3, c.y - c.r * 0.3, 0, c.x, c.y, c.r);
      gr.addColorStop(0, "#ffffff"); gr.addColorStop(1, "rgba(205, 225, 245, .85)");
      g.fillStyle = gr; g.beginPath(); g.arc(c.x, c.y, c.r, 0, 7); g.fill();
    }
    // neve: fiocchi che ondeggiano
    if (fiocchi.length) {
      g.fillStyle = "rgba(255,255,255,.92)"; g.beginPath();
      for (const f of fiocchi) {
        f.f += 0.02 * k; f.y += f.v * k; f.x += (Math.sin(f.f) * 0.5 + vento * 1.2) * k;
        if (f.y > H + 5) Object.assign(f, fiocco(false)); if (f.x > W + 5) f.x = -5; if (f.x < -5) f.x = W + 5;
        g.moveTo(f.x + f.r, f.y); g.arc(f.x, f.y, f.r, 0, 7);
      }
      g.fill();
    }
  }

  function lampi(t: number) {
    if (m.tipo !== "temporale" || ridotto) return;
    if (t > prossimoLampo) { lampo = 1; saetta = nuovaSaetta(); prossimoLampo = t + 6000 + R() * 9000; }
    if (lampo > 0) {
      g.fillStyle = `rgba(235, 240, 255, ${0.35 * lampo})`; g.fillRect(0, 0, W, H);
      if (lampo > 0.55 && saetta.length) { g.strokeStyle = `rgba(255,255,255,${lampo})`; g.lineWidth = 2.5; g.beginPath(); saetta.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
      lampo -= 0.06;
    }
  }

  function nebbiaPasso(t: number, k: number) {
    if (!gn) return;
    gn.clearRect(0, 0, W, H);
    gn.globalCompositeOperation = "source-over";
    gn.fillStyle = `rgba(222, 227, 232, ${0.34 * m.forza})`; gn.fillRect(0, 0, W, H);
    for (const b of banchi) {
      b.x += b.v * k * 0.2; if (b.x > 1.4) b.x = -0.4; if (b.x < -0.4) b.x = 1.4;
      const x = b.x * W, y = b.y * H, r = b.r * Math.max(W, H);
      const gr = gn.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(235, 238, 242, ${b.a * m.forza})`); gr.addColorStop(1, "rgba(235, 238, 242, 0)");
      gn.fillStyle = gr; gn.beginPath(); gn.arc(x, y, r, 0, 7); gn.fill();
    }
    // il mouse apre varchi che si richiudono piano
    gn.globalCompositeOperation = "destination-out";
    for (let i = varchi.length - 1; i >= 0; i--) {
      const v = varchi[i], eta = (t - v.t) / DURATA_VARCO;
      if (eta >= 1) { varchi.splice(i, 1); continue; }
      const r = tocco ? 110 : 140, gr = gn.createRadialGradient(v.x, v.y, 0, v.x, v.y, r);
      gr.addColorStop(0, `rgba(0,0,0,${0.9 * (1 - eta)})`); gr.addColorStop(1, "rgba(0,0,0,0)");
      gn.fillStyle = gr; gn.beginPath(); gn.arc(v.x, v.y, r, 0, 7); gn.fill();
    }
    // sopra il riquadro di accesso la nebbia resta leggera: il login si legge sempre
    if (riq.ok) { gn.fillStyle = "rgba(0,0,0,.72)"; gn.beginPath(); gn.roundRect(riq.l - 6, riq.t - 6, riq.r - riq.l + 12, riq.b - riq.t + 12, 22); gn.fill(); }
    gn.globalCompositeOperation = "source-over";
  }

  function passo(t: number) {
    if (document.hidden || t - ultimoMovimento > 60_000) { fermo = true; return; }
    raf = requestAnimationFrame(passo);
    if (t - ultimo < 1000 / 30) return;
    const k = Math.min(3, (t - (ultimo || t)) / (1000 / 60)) || 1;
    ultimo = t;
    g.clearRect(0, 0, W, H);
    cielo(); precipitazioni(k); festa(k); lampi(t); nebbiaPasso(t, k);
  }
  raf = requestAnimationFrame(passo);
  // il riquadro può spostarsi (caratteri caricati, tastiera del telefono): si rimisura ogni tanto
  const rimisura = setInterval(misuraRiquadro, 2000);

  return () => {
    cancelAnimationFrame(raf); clearInterval(rimisura);
    removeEventListener("pointermove", suPuntatore); removeEventListener("pointerdown", suPuntatore); removeEventListener("resize", misura);
    document.removeEventListener("visibilitychange", suVisibilita);
    dietro.remove(); nebbia?.remove();
  };
}
