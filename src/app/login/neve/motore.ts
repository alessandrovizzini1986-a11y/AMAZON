/**
 * Motore della neve della pagina di accesso: un solo <canvas> sopra la pagina (non blocca i clic), nessuna libreria.
 * - I fiocchi cadono, il mouse o il dito li spingono, un clic o un tocco li fa schizzare via.
 * - La neve si posa a terra e sul riquadro di accesso ([data-neve]): due "mappe delle altezze" a colonne da 4 px,
 *   che si livellano da sole; dal bordo del riquadro ogni tanto scivola giù.
 * - Toccando lo sfondo (non il riquadro) si lancia una palla di neve: cinque palle e il pupazzo prende vita.
 * - Fase "vola": il pupazzo saluta e sale in cielo, risucchiando tutta la neve.
 * Il tutto si ferma quando la scheda non è in vista; con "riduci animazioni" i fiocchi sono pochi e lenti.
 */
import type { Fase } from "./fase";
import { festaDi } from "./feste";

import { FRASI_ATTERRA, FRASI_CAPPELLO, FRASI_GRAZIE, FRASI_HMPF, FRASI_NOIA, FRASI_PASSI, FRASI_SCOCCIATO, FRASI_VOLO, aCaso, limita, pallaGiocoliere, posizioneLibera } from "./gioco";

type Fiocco = { x: number; y: number; r: number; vx: number; vy: number; f: number; vicino: boolean };
type Grano = { x: number; y: number; r: number; vx: number; vy: number; vita: number; risucchio: boolean };
type Palla = { x0: number; y0: number; x1: number; y1: number; t0: number; r: number };

const COL = 4;
/** Cosa dice il pupazzo se lo tocchi: promemoria sulle pagine del sito (la pagina di accesso è pubblica: niente dati). */
const FRASI = [
  "Buon lavoro!",
  "Che freddo oggi…",
  "Un caffè caldo? ☕",
  "Ciao! ☃",
  "Hai guardato il Da fare di oggi?",
  "Margine positivo? Guarda il Conto economico",
  "Quanti furgoni per station? 🚐",
  "Dov'è finita quella targa?",
  "Furgoni in arrivo: date confermate?",
  "Officina o carrozzeria? C'è l'elenco",
  "Confronta i listini prima di noleggiare",
  "Lista Targhe nuova? Aggiorna i mezzi",
  "Il tracking del lunedì l'hai controllato?",
  "Fine mese: Zucchetti e tracking tornano?",
  "GLS: log, timbrature e presenze ok?",
  "La stima di metà mese è il terzo lunedì",
  "Hai salvato la stima di fine mese?",
  "Costi GLS nel conto economico? ✓",
  "Assenze e infortuni: dato un'occhio?",
  "Le buste del mese sono arrivate?",
  "Straordinari a forfait: nessuno pagato?",
  "Le fatture Amazon le hai caricate?",
  "Fatturato per DS: chi è salito?",
  "Rimborsi di pedaggi e parcheggi ok?",
  "Forecast nuovo caricato? 📈",
  "Compliance: cosa manca da caricare?",
  "Ricordati il Telepass del mese!",
  "Export Q8 elaborato? ⛽",
  "Fuel card nuove nel censimento?",
  "Area C: targhe restituite ancora attive?",
  "RMPP del mese caricati?",
  "Permessi ZTL nuovi da segnare?",
  "Telefoni e SIM dei cessati ritirati?",
  "Una spedizione GLS? C'è il bollettino",
  "Divise: quante felpe M sono rimaste?",
  "Il form DPI del mese l'hanno fatto tutti?",
  "I segnalibri ti aprono i portali al volo",
  "Un dubbio? C'è il Vademecum 📖",
  "Una sigla strana? Prova il Glossario",
  "Hai finito il corso? Bravo! 🎓",
  "Rifai il tour quando vuoi",
  "Chi ha fatto cosa? Registro attività",
  "Quali pagine si usano davvero?",
  "Il 7 gennaio volo via, ricordatelo ❄",
  "Hai visto l'albero dall'8 dicembre? 🎄",
];
/** Frasi in ordine sparso, senza ripetere finché non le ha dette tutte. */
let sacchetto: string[] = [];
const prossimaFrase = () => { if (!sacchetto.length) sacchetto = [...FRASI].sort(() => Math.random() - 0.5); return sacchetto.pop()!; };

/** Saluti all'apertura della pagina, in base all'ora; insieme alle frasi del sito danno sempre un'apertura diversa. */
const SALUTI = {
  mattina: ["Buongiorno! ☀️", "Buongiorno! Caffè già preso? ☕", "Si comincia! Buona giornata ❄", "Mattiniero oggi!"],
  pomeriggio: ["Buon pomeriggio! ☃", "Ben tornato dalla pausa pranzo!", "Pomeriggio intenso? Forza! ❄"],
  sera: ["Buonasera! Ancora al lavoro? 🌙", "Si fa tardi… ultimo giro? 🌙", "Buonasera! ☃"],
  sempre: ["Bentornato! ☃", "Ehi, eccoti di nuovo! 👋", "Che piacere rivederti! ❄", "Sono ancora qui, al freddo ☃", "Ciao! Mi sei mancato ❄"],
};
const CHIAVE_APERTURA = "fleet:pupazzo-apertura";
/** Frase d'apertura sempre diversa dall'ultima volta: un saluto dell'ora, o un promemoria sul sito. */
function fraseApertura(extra: string[] = []): string {
  const h = new Date().getHours();
  const ora = h < 12 ? SALUTI.mattina : h < 18 ? SALUTI.pomeriggio : SALUTI.sera;
  const tutte = [...ora, ...ora, ...SALUTI.sempre, ...extra, ...FRASI];
  let ultima = "";
  try { ultima = localStorage.getItem(CHIAVE_APERTURA) ?? ""; } catch { /* niente */ }
  let f = ultima;
  for (let i = 0; i < 20 && f === ultima; i++) f = tutte[Math.floor(Math.random() * tutte.length)];
  try { localStorage.setItem(CHIAVE_APERTURA, f); } catch { /* niente */ }
  return f;
}

export function avviaNeve(o: { fase: Fase; vivo: boolean; oggi: Date; salva: (s: { vivo: boolean; volato: boolean }) => void }): () => void {
  // nei giorni di festa il pupazzo saluta per la festa e dice prima le frasi del giorno
  const festa = festaDi(o.oggi);
  if (festa) sacchetto = [...FRASI].sort(() => Math.random() - 0.5).concat([...festa.frasi].sort(() => Math.random() - 0.5));
  const ridotto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tocco = matchMedia("(pointer: coarse)").matches;
  const cv = document.createElement("canvas");
  cv.setAttribute("aria-hidden", "true");
  Object.assign(cv.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "5" });
  document.body.appendChild(cv);
  const g = cv.getContext("2d")!;
  const suggerimento = document.createElement("div");
  suggerimento.setAttribute("aria-live", "polite");
  Object.assign(suggerimento.style, {
    position: "fixed", left: "50%", bottom: "max(20px, 6vh)", transform: "translateX(-50%)", zIndex: "6", pointerEvents: "none",
    background: "rgba(10, 30, 60, .72)", color: "#fff", font: "600 13px/1.3 'IBM Plex Sans', system-ui, sans-serif", padding: "8px 14px",
    borderRadius: "999px", boxShadow: "0 6px 18px rgba(0,0,0,.25)", opacity: "0", transition: "opacity .6s", whiteSpace: "nowrap", maxWidth: "92vw",
  });
  document.body.appendChild(suggerimento);

  let W = 0, H = 0, dpr = 1;
  let terra = new Float32Array(1);
  let riq = { l: 0, t: 0, r: 0, b: 0, ok: false };
  let suRiq = new Float32Array(1);
  const maxTerra = () => Math.max(26, Math.min(64, H * 0.07));
  const MAX_RIQ = 15;

  const fiocchi: Fiocco[] = [];
  const grani: Grano[] = [];
  const palle: Palla[] = [];
  const N = ridotto ? 35 : tocco ? 70 : 140;
  let nevica = o.fase !== "vola";
  let intensita = o.fase === "saluta" ? 0.35 : 1;

  const nuovo = (alto: boolean): Fiocco => {
    const vicino = Math.random() < 0.65;
    const r = vicino ? 1.4 + Math.random() * 2 : 0.6 + Math.random() * 0.8;
    return { x: Math.random() * W, y: alto ? -10 - Math.random() * 40 : Math.random() * H, r, vx: 0, vy: (0.75 + r * 0.42) * (ridotto ? 0.5 : 1), f: Math.random() * 6.28, vicino };
  };

  // ── pupazzo
  const pz = { x: 0, s: 1, tappe: o.vivo ? 5 : 0, pop: [0, 0, 0, 0, 0] as number[], vivo: o.vivo, battito: 0, salto: 0, fumetto: "", fumettoFino: 0, voloT0: 0, voloY: 0, finito: false,
    alza: 0, vAlza: 0, incl: 0, scocciatoFino: 0 };
  // il cappello: in testa, in volo, a terra, o che torna in testa con un salto
  const cap = { stato: "testa" as "testa" | "cade" | "terra" | "torna", x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, t0: 0, x0: 0, y0: 0, r0: 0, aTerraDa: 0, chiesto: false, cadra: false, solo: false };
  // trascinamento (tieni premuto e sposta), passeggiata a saltelli, giochi da fermo
  const tr = { premuto: false, attivo: false, id: -1, t0: 0, x0: 0, y0: 0, dx: 0, dy: 0, vx: 0, px: 0 };
  let verso: { a: number; t0: number } | null = null;
  let gioco: { tipo: "giocoliere" | "passi"; t0: number; fino: number; da: number; ritorno: boolean } | null = null;
  let fermoDa = performance.now(), turnoGioco = 0;
  const CHIAVE_POSTO = "fleet:pupazzo-posto";
  const tempoOra = () => performance.now();

  function misura() {
    dpr = Math.min(window.devicePixelRatio || 1, tocco ? 1.5 : 2);
    const nW = window.innerWidth, nH = window.innerHeight;
    const vecchia = terra;
    W = nW; H = nH;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    terra = new Float32Array(Math.ceil(W / COL) + 2);
    terra.set(vecchia.subarray(0, Math.min(vecchia.length, terra.length)));
    leggiRiquadro(true);
    pz.s = W >= 700 ? 1 : 0.72;
    pz.x = W >= 700 ? Math.max(80, (riq.ok ? riq.l : W / 2) - 150) : W - 50;
    // il posto dove l'hai lasciato l'ultima volta (in proporzione alla larghezza), mai dietro il riquadro
    try { const f = Number(localStorage.getItem(CHIAVE_POSTO)); if (f > 0 && f < 1) pz.x = libera(f * W); } catch { /* niente */ }
  }
  /** Dietro il riquadro il pupazzo non si vede: conta solo se il riquadro arriva all'altezza del pupazzo. */
  function libera(x: number) {
    const alto = H - 125 * pz.s;
    return posizioneLibera(x, W, riq.ok && riq.b > alto ? riq : null, 40 * pz.s + 10, 30);
  }
  const salvaPosto = () => { try { localStorage.setItem(CHIAVE_POSTO, (pz.x / W).toFixed(3)); } catch { /* niente */ } };
  function leggiRiquadro(nuovaMappa = false) {
    const el = document.querySelector("[data-neve]");
    if (!el) { riq.ok = false; return; }
    const b = el.getBoundingClientRect();
    const cambiato = Math.abs(b.width - (riq.r - riq.l)) > 1;
    riq = { l: b.left, t: b.top, r: b.right, b: b.bottom, ok: b.width > 0 };
    if (nuovaMappa || cambiato) { const v = suRiq; suRiq = new Float32Array(Math.ceil(b.width / COL) + 1); suRiq.set(v.subarray(0, Math.min(v.length, suRiq.length))); }
  }
  misura();
  for (let i = 0; i < N; i++) fiocchi.push(nuovo(false));
  // a terra c'è sempre una spolverata; chi torna a trovare il pupazzo trova già un po' di neve
  for (let i = 0; i < terra.length; i++) terra[i] = 4 + Math.sin(i / 7) * 1.5;
  if (o.vivo || o.fase !== "nevica") {
    for (let i = 0; i < terra.length; i++) terra[i] = 10 + Math.sin(i / 9) * 3 + Math.random() * 2;
    for (let i = 0; i < suRiq.length; i++) suRiq[i] = 5 + Math.sin(i / 6) * 1.5;
  }

  const hTerra = (x: number) => terra[Math.max(0, Math.min(terra.length - 1, Math.round(x / COL)))] || 0;

  // ── puntatore
  const p = { x: -999, y: -999, vx: 0, vy: 0, ultimo: 0 };
  const muovi = (e: PointerEvent) => {
    const t = tempoOra();
    if (p.ultimo && t - p.ultimo < 100) { p.vx = p.vx * 0.6 + (e.clientX - p.x) * 0.4; p.vy = p.vy * 0.6 + (e.clientY - p.y) * 0.4; }
    p.x = e.clientX; p.y = e.clientY; p.ultimo = t;
  };
  const via = () => { p.x = -999; p.y = -999; p.vx = 0; p.vy = 0; };

  const spruzzo = (x: number, y: number, n: number, forza = 3) => {
    for (let i = 0; i < n && grani.length < 450; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      grani.push({ x, y, r: 0.8 + Math.random() * 1.8, vx: Math.cos(a) * forza * Math.random(), vy: Math.sin(a) * forza * (0.5 + Math.random()), vita: 1, risucchio: false });
    }
  };
  /** Toglie neve da una mappa intorno a x e la fa volare. */
  const scava = (mappa: Float32Array, x0: number, cx: number, yBase: number, raggio: number, quanto: number) => {
    let preso = 0;
    for (let i = Math.max(0, Math.floor((cx - raggio - x0) / COL)); i <= Math.min(mappa.length - 1, Math.ceil((cx + raggio - x0) / COL)); i++) {
      const d = Math.min(mappa[i], quanto * (1 - Math.abs(x0 + i * COL - cx) / (raggio + 1)));
      if (d > 0) { mappa[i] -= d; preso += d; }
    }
    if (preso > 0.5) spruzzo(cx, yBase, Math.min(30, Math.round(preso / 2)), 3.5);
    return preso;
  };

  const interattivo = (t: EventTarget | null) => !!(t as Element | null)?.closest?.("[data-neve], form, a, button, input, label, select, textarea");
  // centro di ogni palla del pupazzo, in base alla tappa (1 base, 2 corpo, 3 testa)
  const parti = () => {
    const s = pz.s, base = H - Math.min(hTerra(pz.x), 22) + 4 + pz.voloY - pz.salto - pz.alza;
    const r0 = 30 * s, r1 = 22 * s, r2 = 16 * s;
    const y0 = base - r0 * 0.9, y1 = y0 - r0 - r1 * 0.75, y2 = y1 - r1 - r2 * 0.75;
    return [{ x: pz.x, y: y0, r: r0 }, { x: pz.x, y: y1, r: r1 }, { x: pz.x, y: y2, r: r2 }];
  };
  const parla = (testo: string, ms = 4500) => { pz.fumetto = testo; pz.fumettoFino = tempoOra() + ms; };
  const scriviSuggerimento = () => {
    if (pz.vivo || o.fase !== "nevica") { suggerimento.style.opacity = "0"; return; }
    const manca = 5 - pz.tappe - palle.length;
    suggerimento.textContent = pz.tappe === 0 && !palle.length
      ? `❄ ${tocco ? "Tocca" : "Clicca"} lo schermo: con un po' di neve si dà vita a un pupazzo`
      : manca > 0 ? `❄ Ancora ${manca} ${manca === 1 ? "palla" : "palle"} di neve…` : "❄ Ci siamo quasi…";
    suggerimento.style.opacity = "1";
  };
  const timerSugg = setTimeout(scriviSuggerimento, 2500);

  const giu = (e: PointerEvent) => {
    muovi(e);
    if (e.target === presa) return; // il pupazzo lo gestisce la sua presa (tocco breve o trascinamento)
    fermoDa = tempoOra();
    const x = e.clientX, y = e.clientY;
    // il cappello a terra: un tocco e torna in testa
    if (cap.stato === "terra" && Math.hypot(x - cap.x, y - (cap.y - 8 * pz.s)) < 30) { cappelloInTesta(false); return; }
    // la neve vicina schizza via
    for (const f of fiocchi) { const dx = f.x - x, dy = f.y - y, d = Math.hypot(dx, dy); if (d < 150 && d > 0) { const k = (1 - d / 150) * 6; f.vx += (dx / d) * k; f.y += (dy / d) * k * 0.6; } }
    if (y > H - hTerra(x) - 30) scava(terra, 0, x, H - hTerra(x), 28, 10);
    if (riq.ok && x > riq.l && x < riq.r && Math.abs(y - (riq.t - 6)) < 18) scava(suRiq, riq.l, x, riq.t - 4, 26, 8);
    // pupazzo vivo: se lo tocchi salta e parla
    const pt = parti();
    if (pz.vivo && pt.some((c) => Math.hypot(c.x - x, c.y - y) < c.r + 6)) { tocca(); return; }
    // costruzione: ogni tocco sullo sfondo lancia una palla di neve verso il pupazzo
    if (o.fase === "nevica" && !pz.vivo && !interattivo(e.target) && pz.tappe + palle.length < 5) {
      const i = Math.min(2, pz.tappe + palle.length);
      const dest = pt[i];
      palle.push({ x0: x, y0: y, x1: dest.x, y1: dest.y, t0: tempoOra(), r: Math.max(6, dest.r * 0.5) });
      scriviSuggerimento();
    }
  };

  // ── presa invisibile sopra il pupazzo: col dito il trascinamento non fa scorrere la pagina
  const presa = document.createElement("div");
  presa.setAttribute("aria-hidden", "true");
  Object.assign(presa.style, { position: "fixed", left: "0", top: "0", width: "0", height: "0", zIndex: "6", touchAction: "none", userSelect: "none", webkitUserSelect: "none", cursor: "grab", display: "none" });
  presa.style.setProperty("-webkit-touch-callout", "none");
  document.body.appendChild(presa);
  let presaStile = "";
  function aggiornaPresa() {
    const su = pz.vivo && !pz.voloT0;
    let st = "none";
    if (su) { const [b, , te] = parti(); const l = Math.round(pz.x - b.r * 1.3), tp = Math.round(te.y - te.r - 22 * pz.s); st = `${l},${tp},${Math.round(b.r * 2.6)},${Math.round(b.y + b.r - tp)}`; }
    if (st === presaStile) return;
    presaStile = st;
    if (st === "none") { presa.style.display = "none"; return; }
    const [l, tp, w, h] = st.split(",");
    Object.assign(presa.style, { display: "block", left: `${l}px`, top: `${tp}px`, width: `${w}px`, height: `${h}px` });
  }
  const baseTerra = () => H - Math.min(hTerra(pz.x), 22) + 4;
  function tocca() {
    if (tempoOra() < pz.scocciatoFino) { pz.salto = 6; parla(aCaso(FRASI_HMPF), 2200); return; }
    gioco = null; pz.salto = 14; parla(prossimaFrase(), 3000);
  }
  const prendi = (e: PointerEvent) => {
    if (!pz.vivo || pz.voloT0) return;
    e.preventDefault();
    try { presa.setPointerCapture(e.pointerId); } catch { /* niente */ }
    fermoDa = tempoOra(); gioco = null; verso = null;
    Object.assign(tr, { premuto: true, attivo: false, id: e.pointerId, t0: tempoOra(), x0: e.clientX, y0: e.clientY, dx: pz.x - e.clientX, dy: e.clientY - (baseTerra() - pz.alza), vx: 0, px: e.clientX });
  };
  const trascina = (e: PointerEvent) => {
    if (!tr.premuto || e.pointerId !== tr.id) return;
    muovi(e);
    if (!tr.attivo && Math.hypot(e.clientX - tr.x0, e.clientY - tr.y0) > 6) {
      tr.attivo = true; presa.style.cursor = "grabbing";
      cv.style.zIndex = "11"; // mentre lo porti in giro passa davanti al riquadro del login, non dietro
      cap.cadra = cap.stato === "testa" && Math.random() < 0.5; // a volte il cappello cade, a volte no
      parla(aCaso(FRASI_VOLO), 1800);
    }
    if (!tr.attivo) return;
    tr.vx = tr.vx * 0.6 + (e.clientX - tr.px) * 0.4; tr.px = e.clientX;
    pz.x = limita(e.clientX + tr.dx, 24, W - 24);
    pz.alza = limita(H - Math.min(hTerra(pz.x), 22) + 4 + tr.dy - e.clientY, 0, H * 0.75);
    pz.vAlza = 0;
  };
  const lascia = (e: PointerEvent) => {
    if (!tr.premuto || e.pointerId !== tr.id) return;
    tr.premuto = false; presa.style.cursor = "grab"; fermoDa = tempoOra();
    if (!tr.attivo) { tocca(); return; }
    tr.attivo = false;
    if (pz.alza < 1) atterra();
  };
  function atterra() {
    pz.alza = 0; pz.vAlza = 0; cv.style.zIndex = "5";
    spruzzo(pz.x, H - hTerra(pz.x), 14, 3);
    const x = libera(pz.x);
    if (Math.abs(x - pz.x) > 2) verso = { a: x, t0: tempoOra() };
    else salvaPosto();
    if (cap.stato === "testa") parla(aCaso(FRASI_ATTERRA), 2200);
  }
  function lanciaCappello() {
    const te = parti()[2];
    Object.assign(cap, { stato: "cade", x: te.x, y: te.y - te.r * 0.82, vx: tr.vx * 0.7 + (Math.random() - 0.5) * 3, vy: -3 - Math.random() * 2, rot: pz.incl, vr: (Math.random() < 0.5 ? -1 : 1) * (0.12 + Math.random() * 0.1), chiesto: false, cadra: false });
  }
  /** Il cappello torna in testa con un salto: grazie se l'hai ridato tu, scocciato se è andato a prenderselo. */
  function cappelloInTesta(daSolo: boolean) {
    Object.assign(cap, { stato: "torna", t0: tempoOra(), x0: cap.x, y0: cap.y, r0: cap.rot, solo: daSolo });
    verso = null; gioco = null; fermoDa = tempoOra();
    if (daSolo) { pz.scocciatoFino = tempoOra() + 7000; pz.salto = 10; parla(aCaso(FRASI_SCOCCIATO), 3500); }
    else parla(aCaso(FRASI_GRAZIE), 3000);
  }
  /** Ogni fotogramma: trascinamento, caduta, cappello, passeggiate e giochi da fermo. */
  function muoviPupazzo(t: number, dt: number) {
    if (!pz.vivo || pz.voloT0) return;
    // dondola secondo la velocità mentre lo porti in giro
    const verso2 = tr.attivo && !ridotto ? limita(-tr.vx * 0.05, -0.55, 0.55) : 0;
    pz.incl += (verso2 - pz.incl) * 0.18 * dt;
    if (tr.attivo) {
      tr.vx *= 0.92;
      if (cap.cadra && cap.stato === "testa" && (Math.abs(tr.vx) > 6 || t - tr.t0 > 900)) lanciaCappello();
    } else if (pz.alza > 0) {
      pz.vAlza += 0.7 * dt; pz.alza -= pz.vAlza * dt;
      if (pz.alza <= 0) atterra();
    }
    // cappello in volo, a terra, che torna
    if (cap.stato === "cade") {
      cap.vy += 0.35 * dt; cap.x += cap.vx * dt; cap.y += cap.vy * dt; cap.rot += cap.vr * dt;
      if (cap.x < 14 || cap.x > W - 14) { cap.x = limita(cap.x, 14, W - 14); cap.vx *= -0.5; }
      const suolo = H - hTerra(cap.x) - 3 * pz.s; // la tesa appoggiata sulla neve
      if (cap.vy > 0 && cap.y >= suolo) { cap.y = suolo; cap.stato = "terra"; cap.rot = (Math.random() - 0.5) * 0.6; cap.aTerraDa = t; spruzzo(cap.x, suolo - 2, 8, 2); }
    } else if (cap.stato === "terra") {
      cap.y = H - hTerra(cap.x) - 3 * pz.s;
      if (!cap.chiesto && !tr.premuto && pz.alza === 0) { cap.chiesto = true; cap.aTerraDa = t; parla(`${aCaso(FRASI_CAPPELLO)} ${tocco ? "Toccalo" : "Cliccalo"} 🎩`, 5500); }
      // nessuno lo aiuta: va a prenderselo da solo
      if (cap.chiesto && !tr.premuto && !verso && t - cap.aTerraDa > 8000) verso = { a: limita(cap.x, 24, W - 24), t0: t };
    } else if (cap.stato === "torna") {
      const u = Math.min(1, (t - cap.t0) / 450);
      if (u >= 1) { cap.stato = "testa"; if (!cap.solo) pz.salto = 10; }
    }
    // a saltelli verso una meta (lontano dal riquadro, dal cappello, o due passi da fermo)
    if (verso && !tr.premuto && pz.alza === 0) {
      const d = verso.a - pz.x, passo1 = Math.min(Math.abs(d), (ridotto ? 3 : 1.8) * dt);
      pz.x += Math.sign(d) * passo1;
      pz.salto = ridotto ? 0 : Math.abs(Math.sin((t - verso.t0) / 140)) * 9 * pz.s;
      if (Math.abs(d) < 1) {
        verso = null; pz.salto = 0; salvaPosto();
        if (cap.stato === "terra" && Math.abs(pz.x - cap.x) < 30) cappelloInTesta(true);
        else if (gioco?.tipo === "passi") { if (!gioco.ritorno) { gioco.ritorno = true; verso = { a: libera(gioco.da), t0: t }; } else { gioco = null; fermoDa = t; } }
      }
    }
    // da fermo troppo a lungo: fa qualcosa da solo, a turno
    if (!ridotto && !gioco && !verso && !tr.premuto && cap.stato === "testa" && pz.alza === 0 && t - fermoDa > 25000) {
      turnoGioco++;
      if (turnoGioco % 2) { gioco = { tipo: "giocoliere", t0: t, fino: t + 7000, da: pz.x, ritorno: false }; parla(aCaso(FRASI_NOIA), 2600); }
      else {
        const dir = pz.x > W / 2 ? -1 : 1, meta = libera(pz.x + dir * (70 + Math.random() * 60) * pz.s);
        if (Math.abs(meta - pz.x) > 20) { gioco = { tipo: "passi", t0: t, fino: t + 20000, da: pz.x, ritorno: false }; verso = { a: meta, t0: t }; parla(aCaso(FRASI_PASSI), 2200); }
        else fermoDa = t;
      }
    }
    if (gioco && t > gioco.fino) { if (gioco.tipo === "giocoliere") parla("Ta-dà! ☃", 1800); gioco = null; fermoDa = t; }
    aggiornaPresa();
  }

  // ── un fotogramma
  let ultimo = tempoOra(), raf = 0, contaRiq = 0;
  function passo(t: number) {
    const dt = Math.min(3, (t - ultimo) / 16.67); ultimo = t;
    if (++contaRiq % 20 === 0) leggiRiquadro();
    const vento = Math.sin(t / 4000) * 0.35 + Math.sin(t / 1700) * 0.15;
    const fermo = t - p.ultimo > 120;
    if (fermo) { p.vx *= 0.85; p.vy *= 0.85; }
    const R = tocco ? 70 : 95;

    g.clearRect(0, 0, W, H);

    // fiocchi
    for (let k = 0; k < fiocchi.length; k++) {
      const f = fiocchi[k];
      f.f += 0.02 * dt;
      const dx = f.x - p.x, dy = f.y - p.y, d2 = dx * dx + dy * dy;
      if (!ridotto && d2 < R * R) { const d = Math.sqrt(d2) || 1, k2 = (1 - d / R); f.vx += ((dx / d) * k2 * 0.9 + p.vx * 0.05) * dt; f.y += ((dy / d) * k2 * 0.6 + p.vy * 0.03) * dt; }
      if (pz.voloT0) { const c = parti()[1], ax = c.x - f.x, ay = c.y - f.y, d = Math.hypot(ax, ay) || 1; f.vx += (ax / d * 0.5 + ay / d * 0.8) * dt; f.y += (ay / d * 2.2 - ax / d * 0.4) * dt; if (d < 30) { fiocchi.splice(k--, 1); continue; } }
      f.vx += (vento - f.vx) * 0.02 * dt;
      const py = f.y;
      f.x += (f.vx + Math.sin(f.f) * 0.3 * f.r * 0.5) * dt;
      f.y += f.vy * dt * (pz.voloT0 ? 0.3 : 1);
      if (f.x < -10) f.x = W + 8; else if (f.x > W + 10) f.x = -8;
      // si posa sul riquadro (solo i fiocchi vicini: i lontani gli passano dietro)
      if (f.vicino && riq.ok && f.x > riq.l && f.x < riq.r) {
        const i = Math.floor((f.x - riq.l) / COL), top = riq.t - suRiq[i];
        if (py < top && f.y >= top) {
          if (suRiq[i] < MAX_RIQ) posa(suRiq, i, f.r * 1.6, MAX_RIQ); else if (i < 3 || i > suRiq.length - 4) grani.push({ x: f.x, y: top, r: f.r, vx: i < 3 ? -0.6 : 0.6, vy: 0.5, vita: 1, risucchio: false });
          rinasci(f); continue;
        }
      }
      // si posa a terra
      const h = hTerra(f.x);
      if (f.y >= H - h) { posa(terra, Math.round(f.x / COL), f.r * 1.8 * (f.vicino ? 1 : 0.6), maxTerra()); rinasci(f); continue; }
      disegnaFiocco(f.x, f.y, f.r, f.vicino ? 0.9 : 0.5);
    }
    function rinasci(f: Fiocco) { if (nevica && Math.random() < intensita) Object.assign(f, nuovo(true)); else f.y = -9999; }
    while (nevica && fiocchi.length < N) fiocchi.push(nuovo(true));

    // la neve si livella; dal bordo del riquadro ogni tanto scivola giù
    livella(terra, 1.6); livella(suRiq, 1.1);
    if (riq.ok && Math.random() < 0.04 * dt) {
      for (const lato of [0, suRiq.length - 1]) if (suRiq[lato] > 6) { suRiq[lato] -= 0.6; grani.push({ x: lato ? riq.r : riq.l, y: riq.t - 3, r: 1.2 + Math.random(), vx: lato ? 0.5 : -0.5, vy: 0.3, vita: 1, risucchio: false }); }
    }
    // mouse che passa veloce sulla neve: la spazza
    if (!ridotto && Math.hypot(p.vx, p.vy) > 7) {
      if (p.y > H - hTerra(p.x) - 8) scava(terra, 0, p.x, H - hTerra(p.x), 10, 1.2);
      if (riq.ok && p.x > riq.l && p.x < riq.r && Math.abs(p.y - riq.t + 4) < 10) scava(suRiq, riq.l, p.x, riq.t - 4, 10, 1);
    }

    disegnaMappa(terra, 0, H, W);
    if (riq.ok) disegnaMappa(suRiq, riq.l, riq.t, riq.r - riq.l);

    // granelli (spruzzi, neve che scivola, neve risucchiata)
    for (let k = grani.length - 1; k >= 0; k--) {
      const q = grani[k];
      if (q.risucchio || pz.voloT0) { const c = parti()[1], ax = c.x - q.x, ay = c.y - q.y, d = Math.hypot(ax, ay) || 1; q.vx = q.vx * 0.94 + (ax / d * 1.1 + ay / d * 1.6); q.vy = q.vy * 0.94 + (ay / d * 1.1 - ax / d * 1.6); if (d < 26) { grani.splice(k, 1); continue; } }
      else q.vy += 0.12 * dt;
      q.x += q.vx * dt; q.y += q.vy * dt;
      if (!q.risucchio && !pz.voloT0 && q.vy > 0 && q.y >= H - hTerra(q.x)) { const i = Math.round(q.x / COL); if (i >= 0 && i < terra.length && terra[i] < maxTerra()) terra[i] += q.r * 0.3; grani.splice(k, 1); continue; }
      if (q.y > H + 20 || q.x < -30 || q.x > W + 30) { grani.splice(k, 1); continue; }
      disegnaFiocco(q.x, q.y, q.r, 0.95);
    }

    // palle di neve in volo verso il pupazzo
    for (let k = palle.length - 1; k >= 0; k--) {
      const b = palle[k], u = Math.min(1, (t - b.t0) / 520), e = u * (2 - u);
      const x = b.x0 + (b.x1 - b.x0) * e, y = b.y0 + (b.y1 - b.y0) * e - Math.sin(u * Math.PI) * 90;
      palla(x, y, b.r * (0.6 + u * 0.4));
      if (u >= 1) {
        palle.splice(k, 1);
        pz.pop[pz.tappe] = t; pz.tappe++;
        spruzzo(b.x1, b.y1, 10, 2.5);
        if (pz.tappe >= 5 && !pz.vivo) { pz.vivo = true; o.salva({ vivo: true, volato: false }); parla(festa ? `Ciao! Sono Fiocco. ${festa.saluto}` : "Ciao! Sono Fiocco ☃ Resto qui fino al 7 gennaio", 6000); }
        scriviSuggerimento();
      }
    }

    muoviPupazzo(t, dt);
    disegnaPupazzo(t);
    fumetto(t);

    // fase "vola": prima saluta, poi sale portando via la neve
    if (o.fase === "vola" && !pz.voloT0 && t > partenza) {
      pz.voloT0 = t; nevica = false; pzX0 = pz.x;
      for (const [mappa, x0, y0] of [[terra, 0, H], [suRiq, riq.l, riq.t]] as const) {
        for (let i = 0; i < mappa.length; i++) { const n = Math.round(mappa[i] / 4); for (let j = 0; j < n && grani.length < 900; j++) grani.push({ x: x0 + i * COL, y: y0 - Math.random() * mappa[i], r: 1 + Math.random() * 1.6, vx: 0, vy: -Math.random(), vita: 1, risucchio: true }); mappa[i] = 0; }
      }
    }
    if (pz.voloT0) {
      const s = (t - pz.voloT0) / 1000;
      pz.voloY = -((Math.max(0, s - 0.5)) ** 2) * 140;
      pz.x = pzX0 + Math.sin(s * 3) * 18 * Math.min(1, s);
      if (s > 1.2) cv.style.opacity = String(Math.max(0, 1 - (s - 4.5) / 1.5));
      if (s > 6 || (parti()[2].y < -80 && !grani.length && !fiocchi.some((f) => f.y > -50 && f.y < H))) { pz.finito = true; o.salva({ vivo: true, volato: true }); ferma(); return; }
    }
    if (pz.salto > 0 && !verso) pz.salto = Math.max(0, pz.salto - 1.2 * dt);
    raf = requestAnimationFrame(passo);
  }

  /** Un fiocco che si posa allarga il mucchio su tre colonne. */
  function posa(m: Float32Array, i: number, q: number, max: number) {
    for (const [d, k] of [[0, 1], [-1, 0.55], [1, 0.55]] as const) { const j = i + d; if (j >= 0 && j < m.length && m[j] < max) m[j] = Math.min(max, m[j] + q * k); }
  }
  function livella(m: Float32Array, soglia: number) {
    for (let i = 0; i < m.length - 1; i++) { const d = m[i] - m[i + 1]; if (Math.abs(d) > soglia) { const x = d * 0.25; m[i] -= x; m[i + 1] += x; } }
  }
  function disegnaFiocco(x: number, y: number, r: number, a: number) {
    g.globalAlpha = a; g.fillStyle = "#fff"; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill(); g.globalAlpha = 1;
  }
  function disegnaMappa(m: Float32Array, x0: number, base: number, larg: number) {
    if (!m.some((v) => v > 0.3)) return;
    g.beginPath(); g.moveTo(x0, base);
    for (let i = 0; i < m.length; i++) { const x = Math.min(x0 + i * COL, x0 + larg); g.lineTo(x, base - m[i]); }
    g.lineTo(x0 + larg, base); g.closePath();
    const gr = g.createLinearGradient(0, base - 40, 0, base);
    gr.addColorStop(0, "#ffffff"); gr.addColorStop(1, "#dfe9f6");
    g.fillStyle = gr; g.shadowColor = "rgba(140, 180, 230, .55)"; g.shadowBlur = 6; g.fill(); g.shadowBlur = 0;
  }
  function palla(x: number, y: number, r: number) {
    const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    gr.addColorStop(0, "#ffffff"); gr.addColorStop(1, "#cfdcec");
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
  }
  function disegnaPupazzo(t: number) {
    if (!pz.tappe) return;
    const pt = parti(), s = pz.s;
    const piede = pt[0].y + pt[0].r;
    if (pz.incl) { g.save(); g.translate(pz.x, piede); g.rotate(pz.incl); g.translate(-pz.x, -piede); }
    const scala = (i: number) => { const u = Math.min(1, (t - pz.pop[i]) / 320); return pz.pop[i] ? 0.4 + 0.7 * u - 0.1 * Math.max(0, u - 0.7) / 0.3 : 1; };
    for (let i = 0; i < Math.min(3, pz.tappe); i++) palla(pt[i].x, pt[i].y, pt[i].r * scala(i));
    const [, corpo, testa] = pt;
    if (pz.tappe >= 4) {
      // occhi che guardano il puntatore, sbattono ogni tanto
      // guarda il cappello caduto, altrimenti il puntatore
      const mx = cap.stato === "terra" || cap.stato === "cade" ? cap.x : p.x, my = cap.stato === "terra" || cap.stato === "cade" ? cap.y : p.y;
      const gx = mx > -900 ? Math.max(-1.6, Math.min(1.6, (mx - testa.x) / 120)) : 0, gy = my > -900 ? Math.max(-1.2, Math.min(1.2, (my - testa.y) / 160)) : 0;
      const chiusi = pz.vivo && (t % 4200) < 140;
      g.fillStyle = "#1f2937";
      for (const dx of [-5.5, 5.5]) { if (chiusi) g.fillRect(testa.x + dx * s - 2 * s, testa.y - 3 * s, 4 * s, 1.2 * s); else { g.beginPath(); g.arc(testa.x + dx * s + gx * s, testa.y - 3 * s + gy * s, 1.9 * s, 0, 6.283); g.fill(); } }
      if (t < pz.scocciatoFino) {
        // sopracciglia aggrottate: è un po' scocciato
        g.strokeStyle = "#1f2937"; g.lineWidth = 1.4 * s; g.lineCap = "round"; g.beginPath();
        g.moveTo(testa.x - 8.5 * s, testa.y - 8.5 * s); g.lineTo(testa.x - 3 * s, testa.y - 6.3 * s);
        g.moveTo(testa.x + 3 * s, testa.y - 6.3 * s); g.lineTo(testa.x + 8.5 * s, testa.y - 8.5 * s); g.stroke();
      }
      for (let k = 0; k < 5; k++) { const a = Math.PI * (0.25 + k * 0.125); g.beginPath(); g.arc(testa.x + Math.cos(a) * 7.5 * s, testa.y + 2 * s + Math.sin(a) * 5 * s, 1 * s, 0, 6.283); g.fill(); }
      for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(corpo.x, corpo.y - 8 * s + k * 8 * s, 1.8 * s, 0, 6.283); g.fill(); }
      // naso a carota
      g.fillStyle = "#f08a24"; g.beginPath(); g.moveTo(testa.x, testa.y - 0.5 * s); g.lineTo(testa.x + 14 * s, testa.y + 1.5 * s); g.lineTo(testa.x, testa.y + 3 * s); g.closePath(); g.fill();
    }
    if (pz.tappe >= 5) {
      // braccia di rametto: la destra saluta quando è vivo
      g.strokeStyle = "#6b4423"; g.lineWidth = 2.2 * s; g.lineCap = "round";
      const giocoliere = gioco?.tipo === "giocoliere";
      const saluto = giocoliere ? 0 : tr.attivo ? 0.9 + Math.sin(t / 90) * 0.3 : pz.vivo ? Math.sin(t / 180) * 0.45 : 0;
      const braccio = (lato: number, ang: number) => {
        const x0 = corpo.x + lato * corpo.r * 0.85, y0 = corpo.y - 4 * s, L = 26 * s;
        const x1 = x0 + Math.cos(ang) * L * lato, y1 = y0 - Math.sin(ang) * L;
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1);
        g.moveTo(x0 + (x1 - x0) * 0.65, y0 + (y1 - y0) * 0.65); g.lineTo(x0 + (x1 - x0) * 0.65 + lato * 6 * s, y0 + (y1 - y0) * 0.65 - 7 * s); g.stroke();
      };
      if (giocoliere) {
        // giocoliere: braccia su che si alternano, tre palle di neve in cascata
        braccio(-1, 0.95 + Math.sin(t / 140) * 0.18); braccio(1, 0.95 - Math.sin(t / 140) * 0.18);
        const mani = corpo.r * 0.85 + Math.cos(0.95) * 26 * s, yMani = corpo.y - 4 * s - Math.sin(0.95) * 26 * s;
        for (let i = 0; i < 3; i++) { const b = pallaGiocoliere(t - gioco!.t0, i); palla(corpo.x + b.dx * mani, yMani - b.su * 62 * s, 5 * s); }
      } else { braccio(-1, tr.attivo ? 0.9 - Math.sin(t / 90) * 0.3 : 0.35); braccio(1, 0.55 + saluto); }
      // sciarpa rossa
      g.fillStyle = "#c0392b"; g.beginPath(); g.ellipse(testa.x, testa.y + testa.r * 0.92, testa.r * 0.95, 3.4 * s, 0, 0, 6.283); g.fill();
      g.fillRect(testa.x + 4 * s, testa.y + testa.r * 0.92, 5 * s, 15 * s);
      if (cap.stato === "testa") cappello(testa.x, testa.y - testa.r * 0.82, 0);
    }
    if (pz.incl) g.restore();
    // cappello fuori dalla testa: in volo, a terra, o che torna con un salto
    if (pz.tappe >= 5 && cap.stato !== "testa") {
      if (cap.stato === "torna") {
        const u = Math.min(1, (t - cap.t0) / 450), e = u * (2 - u), x1 = testa.x, y1 = testa.y - testa.r * 0.82;
        cappello(cap.x0 + (x1 - cap.x0) * e, cap.y0 + (y1 - cap.y0) * e - Math.sin(u * Math.PI) * 70 * s, cap.r0 * (1 - u) + Math.sin(u * Math.PI) * 6.283 * (cap.solo ? 0 : 1));
      } else cappello(cap.x, cap.y, cap.rot);
    }
  }
  /** Cappello a cilindro con la tesa in (x, y). */
  function cappello(x: number, y: number, rot: number) {
    const s = pz.s;
    if (rot) { g.save(); g.translate(x, y); g.rotate(rot); g.translate(-x, -y); }
    g.fillStyle = "#1f2937"; g.fillRect(x - 13 * s, y, 26 * s, 3.5 * s); g.fillRect(x - 8.5 * s, y - 15 * s, 17 * s, 15 * s);
    g.fillStyle = "#c0392b"; g.fillRect(x - 8.5 * s, y - 4.5 * s, 17 * s, 3 * s);
    if (rot) g.restore();
  }
  /** Fumetto in HTML sopra tutto: sul telefono il pupazzo sta sotto il riquadro e un fumetto nel canvas finirebbe dietro. */
  const fum = document.createElement("div");
  fum.setAttribute("aria-live", "polite");
  Object.assign(fum.style, {
    position: "fixed", left: "0", top: "0", zIndex: "12", pointerEvents: "none", background: "#fff", color: "#123e73",
    font: "600 13px/1.35 'IBM Plex Sans', system-ui, sans-serif", padding: "6px 11px", borderRadius: "12px",
    boxShadow: "0 2px 8px rgba(0,0,0,.25)", opacity: "0", display: "none", width: "max-content",
  });
  const coda = document.createElement("div");
  Object.assign(coda.style, { position: "fixed", zIndex: "12", pointerEvents: "none", width: "10px", height: "10px", background: "#fff", transform: "rotate(45deg)", display: "none" });
  document.body.append(fum, coda);
  let testoFum = "", larghFum = 0, altFum = 0, statoFum = "";
  function fumetto(t: number) {
    const visibile = !!pz.fumetto && t < pz.fumettoFino && !pz.finito;
    if (!visibile) { if (statoFum !== "no") { fum.style.display = coda.style.display = "none"; statoFum = "no"; } return; }
    if (testoFum !== pz.fumetto) { testoFum = pz.fumetto; fum.textContent = testoFum; fum.style.maxWidth = `${Math.min(W - 16, 300)}px`; fum.style.display = "block"; larghFum = fum.offsetWidth; altFum = fum.offsetHeight; }
    const testa = parti()[2];
    const x = Math.round(Math.max(8, Math.min(W - larghFum - 8, testa.x - larghFum / 2)));
    const y = Math.round(testa.y - testa.r - 30 * pz.s - altFum - 6);
    const a = Math.min(1, (pz.fumettoFino - t) / 400).toFixed(2);
    const st = `${x},${y},${a},${Math.round(testa.x)}`;
    if (st === statoFum) return;
    statoFum = st;
    Object.assign(fum.style, { display: "block", transform: `translate(${x}px, ${y}px)`, opacity: a });
    Object.assign(coda.style, { display: "block", left: `${Math.round(testa.x) - 5}px`, top: `${y + altFum - 5}px`, opacity: a });
  }

  // saluti all'arrivo
  const partenza = tempoOra() + 3200;
  let pzX0 = pz.x;
  if (o.fase === "vola") parla("Devo andare: mi porto via la neve. Ci vediamo a dicembre! ❄", 3000);
  else if (festa && (o.vivo || o.fase === "saluta")) parla(festa.saluto, 5000);
  else if (o.fase === "saluta") parla(fraseApertura(["Buon anno! Resto qui fino al 7 gennaio ☃", "Ancora qualche giorno e volo via ❄", "Le feste finiscono, io resisto ☃"]), 5000);
  else if (o.vivo) parla(fraseApertura(), 4500);

  const visibile = () => { cancelAnimationFrame(raf); if (!document.hidden && !pz.finito) { ultimo = tempoOra(); raf = requestAnimationFrame(passo); } };
  const ridimensiona = () => misura();
  window.addEventListener("pointermove", muovi, { passive: true });
  window.addEventListener("pointerdown", giu, { passive: true });
  const noMenu = (e: Event) => e.preventDefault();
  presa.addEventListener("pointerdown", prendi, { passive: false });
  presa.addEventListener("pointermove", trascina, { passive: true });
  presa.addEventListener("pointerup", lascia);
  presa.addEventListener("pointercancel", lascia);
  presa.addEventListener("contextmenu", noMenu);
  window.addEventListener("pointerleave", via);
  document.addEventListener("pointerleave", via);
  window.addEventListener("resize", ridimensiona);
  document.addEventListener("visibilitychange", visibile);
  raf = requestAnimationFrame(passo);

  function ferma() {
    cancelAnimationFrame(raf); clearTimeout(timerSugg);
    window.removeEventListener("pointermove", muovi); window.removeEventListener("pointerdown", giu); window.removeEventListener("pointerleave", via);
    document.removeEventListener("pointerleave", via); window.removeEventListener("resize", ridimensiona); document.removeEventListener("visibilitychange", visibile);
    cv.remove(); suggerimento.remove(); presa.remove(); fum.remove(); coda.remove();
  }
  return ferma;
}
