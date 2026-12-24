/**
 * Motore della neve della pagina di accesso: un solo <canvas> sopra la pagina (non blocca i clic), nessuna libreria.
 * - I fiocchi cadono, il mouse o il dito li spingono, un clic o un tocco li fa schizzare via.
 * - La neve si posa a terra e sul riquadro di accesso ([data-neve]): due "mappe delle altezze" a colonne da 4 px,
 *   che si livellano da sole; dal bordo del riquadro ogni tanto scivola giù.
 * - Toccando lo sfondo (non il riquadro) si lancia una palla di neve: cinque palle e il pupazzo prende vita.
 * - Fase "vola": il pupazzo saluta e sale in cielo, risucchiando tutta la neve.
 * Il tutto si ferma quando la scheda non è in vista o dopo un minuto senza mouse, tasti o tocchi (riparte al primo movimento);
 * al massimo 30 fotogrammi al secondo, 60 mentre succede qualcosa. Con "riduci animazioni" i fiocchi sono pochi e lenti.
 * Pillola e fumetto sono decorativi: nascosti ai lettori di schermo (non annunciano niente mentre si scrive la password).
 */
import type { Fase } from "./fase";
import { festaDi } from "./feste";

import {
  FRASI_ATTERRA, FRASI_BLOCCATO, FRASI_CADUTA, FRASI_CAPPELLO, FRASI_GRAZIE, FRASI_HMPF, FRASI_NOIA, FRASI_NUOVA_SCALA, FRASI_PASSI, FRASI_SALGO, FRASI_SCAVO, FRASI_SCENDO,
  FRASI_SCOCCIATO, FRASI_SOPRA, FRASI_VOLO, FRASI_VADO_CAPPELLO, FRASI_SALGO_CAPPELLO, FRASI_MAGIA, FRASI_TADA, aCaso, aperturaScala, cimaScala, distanzaSegmento, geometriaScala, latoScala,
  limita, pallaGiocoliere, posizioneLibera, puoStareSopra, spazioScala, voloMagico, xSullaScala, daSaltare, daFermare, type GeoScala,
} from "./gioco";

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
  "Margine positivo? Guarda «Quanto ci resta»",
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
  "Malattie e infortuni: dato un'occhio?",
  "Le buste del mese sono arrivate?",
  "Straordinari a forfait: nessuno pagato?",
  "Le fatture Amazon le hai caricate?",
  "Fatturato per DS: chi è salito?",
  "Rimborsi di pedaggi e parcheggi ok?",
  "Forecast nuovo caricato? 📈",
  "Documenti da mandare: cosa manca?",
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
  "Un dubbio? Ci sono le Istruzioni 📖",
  "Una sigla strana? Prova il Glossario",
  "Hai finito il corso? Bravo! 🎓",
  "Rifai il tour quando vuoi",
  "Chi ha fatto cosa? C'è scritto nel sito",
  "Quali pagine si usano davvero?",
  "Il 7 gennaio volo via, ricordatelo ❄",
  "Hai visto l'albero dall'8 dicembre? 🎄",
  // l'unico indizio dell'easter egg (il mini gioco)
  "Psst… prova un doppio clic su di me 🎮",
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

/** berretto da corriere: premio del mini gioco (voto "Top DSP"), vedi ./consegna.ts */
const CHIAVE_BERRETTO = "fleet:pupazzo-berretto";

export function avviaNeve(o: {
  fase: Fase; vivo: boolean; oggi: Date; salva: (s: { vivo: boolean; volato: boolean }) => void;
  /** doppio tocco sul pupazzo: apre il mini gioco (easter egg) */
  gioca?: () => void;
  /** nevica davvero fuori (meteo della sede): il pupazzo lo fa notare */
  nevicaFuori?: Promise<boolean>;
}): () => void {
  let berretto = false;
  try { berretto = localStorage.getItem(CHIAVE_BERRETTO) === "1"; } catch { /* niente */ }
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
  suggerimento.setAttribute("aria-hidden", "true");
  Object.assign(suggerimento.style, {
    position: "fixed", left: "50%", bottom: "max(20px, 6vh)", transform: "translateX(-50%)", zIndex: "6", pointerEvents: "none",
    background: "rgba(10, 30, 60, .72)", color: "#fff", font: "600 13px/1.3 'IBM Plex Sans', system-ui, sans-serif", padding: "8px 14px",
    borderRadius: "18px", boxShadow: "0 6px 18px rgba(0,0,0,.25)", opacity: "0", transition: "opacity .6s", width: "max-content", maxWidth: "min(92vw, 440px)", textAlign: "center",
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
    alza: 0, vAlza: 0, incl: 0, scocciatoFino: 0, magiaFino: 0,
    // dove sta: a terra, sopra il riquadro del login (xRel = distanza dal bordo sinistro), o sulla scaletta (yScala = altezza dei piedi)
    posto: "terra" as "terra" | "riquadro" | "scala", xRel: 0, yScala: 0 };
  // la scaletta: mai usata, appoggiata, che cade, a terra (la neve la seppellisce), che si rialza
  // yTerra: altezza fissa del piede da quando cade (se seguisse la neve, la neve non la coprirebbe mai)
  // apre = scala pieghevole tirata fuori adesso (da sopra si apre verso il basso)
  const scala = { lato: 0 as -1 | 0 | 1, stato: "via" as "via" | "su" | "cade" | "terra" | "alza", t0: 0, yTerra: 0, apre: false, daSopra: false };
  // una sequenza di azioni del pupazzo: scendere, salire, recuperare la scaletta
  let missione: { fasi: string[]; t0: number } | null = null;
  // il cappello: in testa, in volo, a terra, o che torna in testa con un salto
  const cap = { stato: "testa" as "testa" | "cade" | "terra" | "torna", x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, t0: 0, x0: 0, y0: 0, r0: 0, aTerraDa: 0, chiesto: false, cadra: false, solo: false, magia: false, magiaDa: 0 };
  // trascinamento (tieni premuto e sposta), passeggiata a saltelli, giochi da fermo
  const tr = { premuto: false, attivo: false, id: -1, t0: 0, x0: 0, y0: 0, dx: 0, dy: 0, vx: 0, px: 0 };
  let verso: { a: number; t0: number } | null = null;
  let gioco: { tipo: "giocoliere" | "passi"; t0: number; fino: number; da: number; ritorno: boolean } | null = null;
  let fermoDa = performance.now(), turnoGioco = 0;
  const CHIAVE_POSTO = "fleet:pupazzo-posto";
  const tempoOra = () => performance.now();
  // ultimo segno di vita di chi usa la pagina: dopo un minuto di nulla il motore si ferma (pausa) e riparte al primo movimento
  let ultimoInput = tempoOra(), pausa = false;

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
    try {
      const raw = localStorage.getItem(CHIAVE_POSTO) ?? "";
      const v = raw.startsWith("{") ? JSON.parse(raw) as { f?: number; sopra?: boolean; xRel?: number; lato?: number; scala?: string } : { f: Number(raw) };
      if (v.f && v.f > 0 && v.f < 1) pz.x = libera(v.f * W);
      if ((v.lato === -1 || v.lato === 1) && v.scala !== "via" && spazioScala(riq, W, v.lato)) { scala.lato = v.lato; scala.stato = v.scala === "terra" ? "terra" : "su"; }
      if (v.sopra && riq.ok && puoStareSopra(riq.t, pz.s)) { pz.posto = "riquadro"; pz.xRel = limita(v.xRel ?? 40, 22, riq.r - riq.l - 22); pz.x = riq.l + pz.xRel; }
    } catch { /* niente */ }
  }
  /** Dietro il riquadro il pupazzo non si vede: conta solo se il riquadro arriva all'altezza del pupazzo. */
  function libera(x: number) {
    const alto = H - 125 * pz.s;
    return posizioneLibera(x, W, riq.ok && riq.b > alto ? riq : null, 40 * pz.s + 10, 30);
  }
  const salvaPosto = () => {
    if (pz.posto === "riquadro") pz.xRel = pz.x - riq.l;
    const v = { f: +(pz.x / W).toFixed(3), sopra: pz.posto === "riquadro", xRel: Math.round(pz.xRel), lato: scala.lato, scala: scala.stato === "terra" || scala.stato === "cade" ? "terra" : scala.stato === "via" ? "via" : "su" };
    try { localStorage.setItem(CHIAVE_POSTO, JSON.stringify(v)); } catch { /* niente */ }
  };
  function leggiRiquadro(nuovaMappa = false) {
    const el = document.querySelector("[data-neve]");
    if (!el) { riq.ok = false; return; }
    const b = el.getBoundingClientRect();
    const cambiato = Math.abs(b.width - (riq.r - riq.l)) > 1;
    riq = { l: b.left, t: b.top, r: b.right, b: b.bottom, ok: b.width > 0 };
    // sopra il riquadro il pupazzo si sposta con lui (finestra ridimensionata)
    if (pz.posto === "riquadro") { if (riq.ok && puoStareSopra(riq.t, pz.s)) pz.x = riq.l + limita(pz.xRel, 22, riq.r - riq.l - 22); else { pz.posto = "terra"; pz.x = libera(pz.x); } }
    // la finestra è cambiata e su quel lato non c'è più posto (telefono, finestra stretta): la scaletta si rimette via
    if (scala.lato && riq.ok && W && !spazioScala(riq, W, scala.lato)) {
      if (pz.posto === "scala") { pz.posto = "terra"; pz.alza = Math.max(0, H - pz.yScala); pz.vAlza = 0; missione = null; verso = null; }
      scala.lato = 0; scala.stato = "via";
    }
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
    sveglia();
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

  /** Altezza dei piedi: sulla neve a terra, sulla neve del riquadro, o sul gradino della scaletta. */
  const suRiqA = (x: number) => suRiq[limita(Math.round((x - riq.l) / COL), 0, suRiq.length - 1)] || 0;
  const cimaRiq = (x: number) => riq.t - Math.min(suRiqA(x), 12) + 3;
  function basePiedi() {
    if (pz.posto === "riquadro") return cimaRiq(pz.x);
    if (pz.posto === "scala") return pz.yScala;
    return H - Math.min(hTerra(pz.x), 22) + 4 - pz.alza;
  }
  const interattivo = (t: EventTarget | null) => !!(t as Element | null)?.closest?.("[data-neve], form, a, button, input, label, select, textarea");
  // centro di ogni palla del pupazzo, in base alla tappa (1 base, 2 corpo, 3 testa)
  const parti = () => {
    const s = pz.s, base = basePiedi() + pz.voloY - pz.salto;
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
    // la scaletta appoggiata: un clic e cade
    if (scala.stato === "su") { const gs = geoScala(); if (gs && distanzaSegmento(x, y, gs.xp, gs.yp, gs.xt, gs.yt) < 16) { faiCadereScala(); return; } }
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
  let ultimoTocco = 0;
  const prendi = (e: PointerEvent) => {
    if (!pz.vivo || pz.voloT0) return;
    e.preventDefault();
    try { presa.setPointerCapture(e.pointerId); } catch { /* niente */ }
    fermoDa = tempoOra(); gioco = null; verso = null; missione = null;
    const base = basePiedi();
    if (pz.posto !== "terra") { pz.posto = "terra"; pz.alza = Math.max(0, baseTerra() - base); }
    Object.assign(tr, { premuto: true, attivo: false, id: e.pointerId, t0: tempoOra(), x0: e.clientX, y0: e.clientY, dx: pz.x - e.clientX, dy: e.clientY - base, vx: 0, px: e.clientX });
  };
  const trascina = (e: PointerEvent) => {
    if (!tr.premuto || e.pointerId !== tr.id) return;
    muovi(e);
    if (!tr.attivo && Math.hypot(e.clientX - tr.x0, e.clientY - tr.y0) > 6) {
      tr.attivo = true; presa.style.cursor = "grabbing";
      if (pz.posto !== "terra") { const base = basePiedi(); pz.posto = "terra"; pz.alza = Math.max(0, baseTerra() - base); }
      cv.style.zIndex = "11"; // mentre lo porti in giro passa davanti al riquadro del login, non dietro
      cap.cadra = cap.stato === "testa" && Math.random() < 0.5; // a volte il cappello cade, a volte no
      parla(aCaso(FRASI_VOLO), 1800);
    }
    if (!tr.attivo) return;
    tr.vx = tr.vx * 0.6 + (e.clientX - tr.px) * 0.4; tr.px = e.clientX;
    pz.x = limita(e.clientX + tr.dx, 24, W - 24);
    pz.alza = limita(H - Math.min(hTerra(pz.x), 22) + 4 + tr.dy - e.clientY, 0, H - 40);
    pz.vAlza = 0;
  };
  const lascia = (e: PointerEvent) => {
    if (!tr.premuto || e.pointerId !== tr.id) return;
    tr.premuto = false; presa.style.cursor = "grab"; fermoDa = tempoOra();
    if (!tr.attivo) {
      if (pz.alza > 0) siPosa();
      // doppio tocco: "Mi accompagni nell'ultimo giro?" e si apre il mini gioco
      if (o.gioca && tempoOra() - ultimoTocco < 380) { ultimoTocco = 0; parla("Mi accompagni nell'ultimo giro? 🚐", 1500); o.gioca(); return; }
      ultimoTocco = tempoOra(); tocca(); return;
    }
    tr.attivo = false;
    if (pz.alza < 1) atterra();
  };
  /** Tocco breve sul pupazzo che stava sopra il riquadro o sulla scaletta: torna dov'era senza cadere. */
  function siPosa() {
    if (riq.ok && puoStareSopra(riq.t, pz.s) && pz.x > riq.l + 10 && pz.x < riq.r - 10 && Math.abs(baseTerra() - pz.alza - cimaRiq(pz.x)) < 20) { pz.posto = "riquadro"; pz.alza = 0; pz.xRel = pz.x - riq.l; }
  }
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
    Object.assign(cap, { stato: "cade", x: te.x, y: te.y - te.r * 0.82, vx: tr.vx * 0.7 + (Math.random() - 0.5) * 3, vy: -3 - Math.random() * 2, rot: pz.incl, vr: (Math.random() < 0.5 ? -1 : 1) * (0.12 + Math.random() * 0.1), chiesto: false, cadra: false, magia: false, magiaDa: 0 });
  }
  /** Il cappello torna in testa con un salto: grazie se l'hai ridato tu, scocciato se è andato a prenderselo. */
  function cappelloInTesta(daSolo: boolean) {
    Object.assign(cap, { stato: "torna", t0: tempoOra(), x0: cap.x, y0: cap.y, r0: cap.rot, solo: daSolo, magia: false, magiaDa: 0 });
    // stava andando a prenderlo: se camminava verso il cappello si ferma, se era a metà scaletta finisce il giro
    if (missione) { if (missione.fasi[0] === "cappello") { missione = null; verso = null; } else { missione.fasi = missione.fasi.filter((f) => f !== "cappello"); if (!missione.fasi.length) missione = null; } }
    else verso = null;
    gioco = null; fermoDa = tempoOra();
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
    } else if (!tr.premuto && pz.posto === "terra" && pz.alza > 0) {
      // (mentre lo tieni premuto non cade: prima che il dito si muova ricadrebbe sul riquadro e non si staccherebbe più)
      const prima = baseTerra() - pz.alza;
      pz.vAlza += 0.7 * dt; pz.alza -= pz.vAlza * dt;
      const ora2 = baseTerra() - Math.max(0, pz.alza), cima = cimaRiq(pz.x);
      // lasciato più in alto del riquadro e dentro la sua larghezza: ci atterra sopra e ci resta
      if (riq.ok && puoStareSopra(riq.t, pz.s) && pz.x > riq.l + 12 && pz.x < riq.r - 12 && prima <= cima && ora2 >= cima) {
        pz.posto = "riquadro"; pz.alza = 0; pz.vAlza = 0; pz.xRel = pz.x - riq.l; cv.style.zIndex = "5";
        scava(suRiq, riq.l, pz.x, riq.t - 4, 18, 3); salvaPosto();
        if (cap.stato === "testa") parla(aCaso(FRASI_SOPRA), 2600);
      } else if (pz.alza <= 0) atterra();
    }
    muoviScala(t, dt);
    // cappello in volo, a terra, che torna
    if (cap.stato === "cade") {
      cap.vy += 0.35 * dt; cap.x += cap.vx * dt; cap.y += cap.vy * dt; cap.rot += cap.vr * dt;
      if (cap.x < 14 || cap.x > W - 14) { cap.x = limita(cap.x, 14, W - 14); cap.vx *= -0.5; }
      // la tesa appoggiata sulla neve: a terra, o sopra il riquadro se ci cade dall'alto
      const sulRiq = riq.ok && cap.x > riq.l && cap.x < riq.r && cap.y < riq.t;
      const suolo = sulRiq ? cimaRiq(cap.x) - 3 - 3 * pz.s : H - hTerra(cap.x) - 3 * pz.s;
      if (cap.vy > 0 && cap.y >= suolo) { cap.y = suolo; cap.stato = "terra"; cap.rot = (Math.random() - 0.5) * 0.6; cap.aTerraDa = t; spruzzo(cap.x, suolo - 2, 8, 2); }
    } else if (cap.stato === "terra") {
      const capSopra = riq.ok && cap.x > riq.l && cap.x < riq.r && cap.y < riq.t + 4;
      cap.y = capSopra ? cimaRiq(cap.x) - 3 - 3 * pz.s : H - hTerra(cap.x) - 3 * pz.s;
      if (!cap.chiesto && !tr.premuto && pz.alza === 0) { cap.chiesto = true; cap.aTerraDa = t; parla(`${aCaso(FRASI_CAPPELLO)} ${tocco ? "Toccalo" : "Cliccalo"} 🎩`, 5500); }
      // nessuno lo aiuta: va a prenderselo da solo
      if (cap.chiesto && !tr.premuto && !verso && !missione && t - cap.aTerraDa > 8000) {
        // stesso piano: va a prenderlo a saltelli; altrimenti ci va con la scaletta (o, se non può, la magia)
        if (capSopra === (pz.posto === "riquadro") && pz.posto !== "scala") verso = { a: pz.posto === "riquadro" ? limita(cap.x, riq.l + 22, riq.r - 22) : limita(cap.x, 24, W - 24), t0: t };
        else if (!cap.magiaDa) vaAlCappello(t);
      }
      // bloccato sopra senza scaletta: dopo essersi lamentato, la magia
      if (cap.magiaDa && t > cap.magiaDa && !tr.premuto) magia(t);
    } else if (cap.stato === "torna") {
      const u = (t - cap.t0) / (cap.magia ? 1300 : 450);
      // la magia lascia una scia di fiocchi
      if (cap.magia && u > 0 && u < 1 && Math.random() < 0.7 * dt) { const c = capMagico(t); grani.push({ x: c.x + (Math.random() - 0.5) * 10, y: c.y - 6, r: 1 + Math.random() * 1.4, vx: (Math.random() - 0.5) * 1.6, vy: -Math.random() * 1.5, vita: 1, risucchio: false }); }
      if (u >= 1) { cap.stato = "testa"; if (!cap.solo || cap.magia) pz.salto = 10; if (cap.magia) parla(aCaso(FRASI_TADA), 2600); cap.magia = false; }
    }
    // a saltelli verso una meta (lontano dal riquadro, dal cappello, o due passi da fermo)
    if (verso && !tr.premuto && pz.alza === 0) {
      const d = verso.a - pz.x, passo1 = Math.min(Math.abs(d), (ridotto ? 3 : 1.8) * dt);
      pz.x += Math.sign(d) * passo1;
      pz.salto = ridotto ? 0 : Math.abs(Math.sin((t - verso.t0) / 140)) * 9 * pz.s;
      if (pz.posto === "riquadro") pz.xRel = pz.x - riq.l;
      if (Math.abs(d) < 1) {
        verso = null; pz.salto = 0; salvaPosto();
        const capSopra = riq.ok && cap.x > riq.l && cap.x < riq.r && cap.y < riq.t + 4;
        if (cap.stato === "terra" && Math.abs(pz.x - cap.x) < 30 && pz.posto !== "scala" && capSopra === (pz.posto === "riquadro")) { missione = null; cappelloInTesta(true); return; }
        if (missione) { avanzaMissione(t); return; }
        else if (gioco?.tipo === "passi") { if (!gioco.ritorno) { gioco.ritorno = true; verso = { a: pz.posto === "riquadro" ? limita(gioco.da, riq.l + 22, riq.r - 22) : libera(gioco.da), t0: t }; } else { gioco = null; fermoDa = t; } }
      }
    }
    // da fermo troppo a lungo: fa qualcosa da solo, a turno
    if (missione) faiMissione(t, dt);
    if (!ridotto && !gioco && !verso && !missione && !tr.premuto && cap.stato === "testa" && pz.alza === 0 && pz.posto !== "scala" && t - fermoDa > 25000) {
      turnoGioco++;
      const lato = scala.lato || latoScala(riq, W);
      const sopra = pz.posto === "riquadro";
      // a turno: due passi, giocoliere, scendere o salire (se c'è dove appoggiare la scaletta)
      const giro = turnoGioco % 3;
      if (giro === 1 || (giro === 2 && (!lato || !riq.ok || !puoStareSopra(riq.t, pz.s)))) { gioco = { tipo: "giocoliere", t0: t, fino: t + 7000, da: pz.x, ritorno: false }; parla(aCaso(FRASI_NOIA), 2600); }
      else if (giro === 2) { if (sopra) scendi(t); else sali(t); }
      else {
        const centro = sopra ? (riq.l + riq.r) / 2 : W / 2, dir = pz.x > centro ? -1 : 1, lontano = pz.x + dir * (70 + Math.random() * 60) * pz.s;
        const meta = sopra ? limita(lontano, riq.l + 22, riq.r - 22) : libera(lontano);
        // due passi a saltelli e ritorno (a terra o sopra il riquadro)
        if (Math.abs(meta - pz.x) > 20) { gioco = { tipo: "passi", t0: t, fino: t + 20000, da: pz.x, ritorno: false }; verso = { a: meta, t0: t }; parla(aCaso(FRASI_PASSI), 2200); }
        else fermoDa = t;
      }
    }
    if (gioco && t > gioco.fino) { if (gioco.tipo === "giocoliere") parla("Ta-dà! ☃", 1800); gioco = null; fermoDa = t; }
    aggiornaPresa();
  }

  // ── scaletta
  const yPiedeOra = () => H - hTerra(scala.lato < 0 ? riq.l - 34 : riq.r + 34) + 2;
  const geoScala = (): GeoScala | null => (scala.lato && riq.ok ? geometriaScala(scala.lato, riq, scala.stato !== "su" && scala.yTerra ? scala.yTerra : yPiedeOra()) : null);
  /** Pezzo di terreno sotto la scaletta sdraiata (colonne della mappa della neve). */
  function sottoScala(gs: GeoScala): [number, number] {
    const c = cimaScala(gs, scala.lato * Math.PI / 2);
    return [Math.max(0, Math.round(Math.min(gs.xp, c.x) / COL)), Math.min(terra.length - 1, Math.round(Math.max(gs.xp, c.x) / COL))];
  }
  /** Scaletta lasciata a terra in una visita precedente: la si ritrova già sepolta. */
  function seppellisciSubito() {
    if (scala.stato !== "terra" || !riq.ok) return;
    scala.yTerra = yPiedeOra();
    const gs = geoScala()!, [da, a] = sottoScala(gs);
    for (let i = da; i <= a; i++) terra[i] = Math.min(maxTerra(), Math.max(terra[i], H - gs.yp + 27));
  }
  /** Angolo attuale della scaletta: appoggiata (a0), sdraiata verso l'esterno (±90°), o in mezzo mentre cade o si rialza. */
  function angoloScala(gs: GeoScala, t: number) {
    const giu = scala.lato * Math.PI / 2;
    if (scala.stato === "su") return gs.a0;
    if (scala.stato === "terra") return giu;
    const u = Math.min(1, (t - scala.t0) / (scala.stato === "cade" ? 700 : 900));
    return scala.stato === "cade" ? gs.a0 + (giu - gs.a0) * u * u : giu + (gs.a0 - giu) * (1 - (1 - u) * (1 - u));
  }
  function faiCadereScala() {
    scala.yTerra = yPiedeOra(); scala.stato = "cade"; scala.t0 = tempoOra(); fermoDa = tempoOra();
    if (pz.posto === "scala") {
      // c'era sopra: cade anche lui
      pz.posto = "terra"; pz.alza = Math.max(0, baseTerra() - pz.yScala); pz.vAlza = 0; missione = null; verso = null;
      parla(aCaso(FRASI_CADUTA), 2500);
    } else if (missione) missione = null;
  }
  function muoviScala(t: number, dt: number) {
    const gs = geoScala();
    if (!gs) return;
    if ((scala.stato === "cade" || scala.stato === "alza") && t - scala.t0 > (scala.stato === "cade" ? 700 : scala.apre ? 1100 : 900)) {
      scala.apre = false;
      if (scala.stato === "cade") { scala.stato = "terra"; const c = cimaScala(gs, scala.lato * Math.PI / 2); for (let k = 0; k <= 6; k++) spruzzo(gs.xp + (c.x - gs.xp) * k / 6, gs.yp - 4, 4, 2.5); }
      else { scala.stato = "su"; if (missione) avanzaMissione(t); }
      salvaPosto();
    }
    // sdraiata: la neve la copre piano piano (in circa un minuto non si vede più)
    if (scala.stato === "terra" && nevica) {
      const [da, a] = sottoScala(gs);
      for (let i = da; i <= a; i++) if (H - terra[i] > gs.yp - 26 && terra[i] < maxTerra()) terra[i] += 0.008 * dt;
    }
  }
  function disegnaScala(t: number) {
    const gs = geoScala();
    if (!gs || scala.stato === "via") return;
    // pieghevole che si apre: appoggiata già inclinata, si allunga (da sopra verso il basso, da terra verso l'alto) e le stanghe si raddrizzano
    const ap = scala.stato === "alza" && scala.apre ? aperturaScala((t - scala.t0) / 1100) : null;
    const ang = ap ? gs.a0 : angoloScala(gs, t), cc = cimaScala(gs, ang);
    let x0 = gs.xp, y0 = gs.yp, c = cc;
    if (ap) { if (scala.daSopra) { x0 = cc.x; y0 = cc.y; c = { x: cc.x + (gs.xp - cc.x) * ap.lungo, y: cc.y + (gs.yp - cc.y) * ap.lungo }; } else c = { x: gs.xp + (cc.x - gs.xp) * ap.lungo, y: gs.yp + (cc.y - gs.yp) * ap.lungo }; }
    const lx = c.x - x0, ly = c.y - y0, L = Math.hypot(lx, ly) || 1, nx = -ly / L * 9, ny = lx / L * 9;
    // sdraiata sta appoggiata sulla neve: si alza di un pelo perché la ringhiera di sotto non entri nel terreno
    const su = scala.stato === "terra" ? -11 : 0;
    g.strokeStyle = "#8a5a2b"; g.lineCap = "round"; g.lineWidth = 3;
    g.beginPath();
    if (ap && ap.piega > 0.02) {
      // stanghe ancora piegate a fisarmonica
      const n = Math.max(2, Math.round(L / 11)), z = ap.piega * 6;
      for (const lato2 of [1, -1]) for (let k = 0; k <= n; k++) { const q = k / n, w = lato2 + (k % 2 ? z / 9 : -z / 9); const x = x0 + lx * q + nx * w, y = y0 + ly * q + ny * w; if (k) g.lineTo(x, y); else g.moveTo(x, y); }
    } else {
      g.moveTo(x0 + nx, y0 + ny + su); g.lineTo(c.x + nx, c.y + ny + su);
      g.moveTo(x0 - nx, y0 - ny + su); g.lineTo(c.x - nx, c.y - ny + su);
    }
    g.stroke();
    g.lineWidth = 2.2; g.beginPath();
    for (let d = 14; d < L - 4; d += 22) { const x = x0 + lx * d / L, y = y0 + ly * d / L + su; g.moveTo(x + nx, y + ny); g.lineTo(x - nx, y - ny); }
    g.stroke();
  }
  /** Scendere dal riquadro: va sul lato della scaletta e scende. Senza scaletta in piedi la tira fuori o resta bloccato. */
  function scendi(t: number, frase?: string) {
    const lato = scala.lato || latoScala(riq, W);
    if (!lato) { fermoDa = t; return; }
    if (scala.stato === "terra" || scala.stato === "cade") { parla(aCaso(FRASI_BLOCCATO), 4000); pz.scocciatoFino = t + 4000; fermoDa = t; return; }
    scala.lato = lato;
    parla(frase ?? aCaso(FRASI_SCENDO), 2400);
    missione = { fasi: ["bordo", "scala-giu", "giu"], t0: t };
    verso = { a: lato < 0 ? riq.l + 22 : riq.r - 22, t0: t };
  }
  /** Salire sul riquadro: va al piede della scaletta (se è a terra la dissotterra e la rialza), poi sale. */
  function sali(t: number, frase?: string) {
    const lato = scala.lato || latoScala(riq, W);
    if (!lato) { fermoDa = t; return; }
    scala.lato = lato;
    const gs = geoScala()!;
    const fasi = scala.stato === "terra" ? ["piede", "scava", "rialza", "scala-su", "sopra"] : scala.stato === "via" ? ["piede", "nuova", "scala-su", "sopra"] : ["piede", "scala-su", "sopra"];
    parla(frase ?? aCaso(scala.stato === "terra" ? FRASI_SCAVO : FRASI_SALGO), 2600);
    missione = { fasi, t0: t };
    verso = { a: limita(gs.xp - scala.lato * 18, 24, W - 24), t0: t };
  }
  function avanzaMissione(t: number) {
    if (!missione) return;
    missione.fasi.shift(); missione.t0 = t;
    const f = missione.fasi[0], gs = geoScala();
    if (!f || !gs) { missione = null; fermoDa = t; salvaPosto(); return; }
    if (f === "scala-giu") {
      // non c'è ancora: la tira fuori, e quando è in piedi (fine di "alza") la missione riparte da qui
      if (scala.stato === "via") { scala.yTerra = yPiedeOra(); scala.stato = "alza"; scala.t0 = t; scala.apre = true; scala.daSopra = true; parla(aCaso(FRASI_NUOVA_SCALA), 2200); missione.fasi.unshift("attesa"); return; }
      pz.posto = "scala"; pz.yScala = cimaRiq(pz.x); pz.x = gs.xt;
    } else if (f === "scala-su") { pz.posto = "scala"; pz.yScala = gs.yp; pz.x = gs.xp; }
    else if (f === "nuova") { scala.yTerra = yPiedeOra(); scala.stato = "alza"; scala.t0 = t; scala.apre = true; scala.daSopra = false; parla(aCaso(FRASI_NUOVA_SCALA), 2200); }
    else if (f === "cappello") {
      // sceso o salito: cammina fino al cappello (se nel frattempo non gliel'ha già ridato nessuno)
      if (cap.stato !== "terra") { missione = null; fermoDa = t; return; }
      verso = { a: pz.posto === "riquadro" ? limita(cap.x, riq.l + 22, riq.r - 22) : limita(cap.x, 24, W - 24), t0: t };
    }
    else if (f === "rialza") { scala.stato = "alza"; scala.t0 = t; }
  }
  /** Ogni fotogramma della missione in corso (le camminate le fa `verso`). */
  function faiMissione(t: number, dt: number) {
    const f = missione!.fasi[0], gs = geoScala();
    if (!gs) { missione = null; return; }
    if (f === "scava") {
      // scava sopra la scaletta sepolta: la neve schizza, la scaletta torna fuori
      const c = cimaScala(gs, scala.lato * Math.PI / 2), u = (t - missione!.t0) / 2200;
      const x = gs.xp + (c.x - gs.xp) * Math.min(1, u);
      if (Math.random() < 0.4 * dt) scava(terra, 0, x, gs.yp, 26, 5);
      pz.salto = Math.abs(Math.sin(t / 90)) * 4;
      if (u >= 1) {
        const [da, a] = sottoScala(gs);
        for (let i = da; i <= a; i++) terra[i] = Math.min(terra[i], H - gs.yp + 2);
        pz.salto = 0; avanzaMissione(t);
      }
      return;
    }
    if (f === "scala-su" || f === "scala-giu") {
      // a gradini: un passo ogni 22 px, con un piccolo saltello
      const fine = f === "scala-su" ? gs.yt + 2 : gs.yp, dir = Math.sign(fine - pz.yScala);
      pz.yScala += dir * Math.min(Math.abs(fine - pz.yScala), 2.2 * dt);
      pz.x = xSullaScala(gs, pz.yScala);
      pz.salto = ridotto ? 0 : Math.abs(Math.sin((t - missione!.t0) / 160)) * 3;
      if (Math.abs(fine - pz.yScala) < 0.5) {
        pz.salto = 0;
        if (f === "scala-su") { pz.posto = "riquadro"; pz.x = scala.lato < 0 ? riq.l + 22 : riq.r - 22; pz.xRel = pz.x - riq.l; avanzaMissione(t); verso = { a: scala.lato < 0 ? riq.l + 70 : riq.r - 70, t0: t }; }
        else { pz.posto = "terra"; pz.alza = 0; pz.x = gs.xp; avanzaMissione(t); verso = { a: libera(gs.xp + scala.lato * 50), t0: t }; }
      }
    }
  }

  // ── un fotogramma
  let ultimo = tempoOra(), raf = 0, contaRiq = 0;
  /** Sta succedendo qualcosa che merita 60 fotogrammi al secondo (o che non deve fermarsi per inattività). */
  const vivace = (t: number) => tr.premuto || palle.length > 0 || !!verso || !!missione || !!gioco || cap.stato !== "testa" || !!pz.voloT0 || pz.alza > 0 || t - p.ultimo < 400;
  function passo(t: number) {
    if (daSaltare(t, ultimo, vivace(t))) { raf = requestAnimationFrame(passo); return; }
    const dt = Math.min(3, (t - ultimo) / 16.67); ultimo = t;
    if (++contaRiq % 20 === 0) leggiRiquadro();
    const vento = Math.sin(t / 4000) * 0.35 + Math.sin(t / 1700) * 0.15;
    const fermo = t - p.ultimo > 120;
    if (fermo) { p.vx *= 0.85; p.vy *= 0.85; }
    const R = tocco ? 70 : 95;

    // ogni volta da capo: se il telefono ricrea il disegno della pagina (schede in secondo piano) la scala si perde
    // e una parte dello schermo non si pulirebbe più (neve a mezz'aria, righe bianche)
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.setTransform(dpr, 0, 0, dpr, 0, 0);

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

    if (scala.stato === "terra") disegnaScala(t); // sdraiata: la neve a terra la copre
    disegnaMappa(terra, 0, H, W);
    if (riq.ok) disegnaMappa(suRiq, riq.l, riq.t, riq.r - riq.l);
    if (scala.stato !== "terra") disegnaScala(t);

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
    // un minuto senza nessuno davanti: si ferma (il fumetto sparisce), riparte con sveglia()
    if (o.fase !== "vola" && daFermare(t, ultimoInput, vivace(t))) { pausa = true; pz.fumettoFino = 0; fumetto(t); return; }
    raf = requestAnimationFrame(passo);
  }
  function sveglia() {
    ultimoInput = tempoOra();
    if (!pausa || document.hidden || pz.finito) return;
    pausa = false; ultimo = tempoOra(); raf = requestAnimationFrame(passo);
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
    // alone azzurrino: un tratto morbido sotto il riempimento (shadowBlur costava una sfocatura a ogni fotogramma)
    g.strokeStyle = "rgba(140, 180, 230, .4)"; g.lineWidth = 5; g.lineJoin = "round"; g.stroke();
    g.fillStyle = gr; g.fill();
  }
  function palla(x: number, y: number, r: number) {
    const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    gr.addColorStop(0, "#ffffff"); gr.addColorStop(1, "#cfdcec");
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
  }
  /** Cappello lontano, su un altro piano: ci va a piedi con la scaletta; se non può (niente spazio, movimento ridotto) fa la magia. */
  function vaAlCappello(t: number) {
    const sopra = pz.posto === "riquadro", lato = scala.lato || latoScala(riq, W);
    if (ridotto || pz.posto === "scala" || !lato || !riq.ok || !puoStareSopra(riq.t, pz.s)) { magia(t); return; }
    // sopra con la scaletta caduta: si lamenta, poi la magia
    if (sopra && (scala.stato === "terra" || scala.stato === "cade")) { parla(aCaso(FRASI_BLOCCATO), 2600); cap.magiaDa = t + 2800; return; }
    if (sopra) scendi(t, aCaso(FRASI_VADO_CAPPELLO)); else sali(t, aCaso(FRASI_SALGO_CAPPELLO));
    missione?.fasi.push("cappello");
  }
  /** Il gesto epico: braccia al cielo, una frase da mago, e il cappello torna in testa volando a spirale. */
  function magia(t: number) {
    cap.magiaDa = 0;
    if (ridotto) { cappelloInTesta(true); return; }
    Object.assign(cap, { stato: "torna", t0: t + 700, x0: cap.x, y0: cap.y, r0: cap.rot, solo: true, magia: true });
    pz.magiaFino = t + 2000; gioco = null; fermoDa = t;
    if (pz.posto !== "scala") { verso = null; missione = null; } // a metà scaletta finisce il giro
    parla(aCaso(FRASI_MAGIA), 2600);
  }
  /** Dove sta il cappello che torna per magia. */
  const capMagico = (t: number) => { const te = parti()[2]; return voloMagico((t - cap.t0) / 1300, { x: cap.x0, y: cap.y0 }, { x: te.x, y: te.y - te.r * 0.82 }, pz.s); };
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
      } else if (t < pz.magiaFino) {
        // braccia al cielo che vibrano: sta facendo la magia
        braccio(-1, 1.25 + Math.sin(t / 60) * 0.12); braccio(1, 1.25 - Math.sin(t / 60) * 0.12);
      } else { braccio(-1, tr.attivo ? 0.9 - Math.sin(t / 90) * 0.3 : 0.35); braccio(1, 0.55 + saluto); }
      // sciarpa rossa
      g.fillStyle = "#c0392b"; g.beginPath(); g.ellipse(testa.x, testa.y + testa.r * 0.92, testa.r * 0.95, 3.4 * s, 0, 0, 6.283); g.fill();
      g.fillRect(testa.x + 4 * s, testa.y + testa.r * 0.92, 5 * s, 15 * s);
      if (cap.stato === "testa") cappello(testa.x, testa.y - testa.r * 0.82, 0);
    }
    if (pz.incl) g.restore();
    // cappello fuori dalla testa: in volo, a terra, o che torna con un salto
    if (pz.tappe >= 5 && cap.stato !== "testa") {
      if (cap.stato === "torna" && cap.magia) { const c = capMagico(t); cappello(c.x, c.y, cap.r0 * (1 - limita((t - cap.t0) / 1300, 0, 1)) + c.rot); }
      else if (cap.stato === "torna") {
        const u = Math.min(1, (t - cap.t0) / 450), e = u * (2 - u), x1 = testa.x, y1 = testa.y - testa.r * 0.82;
        cappello(cap.x0 + (x1 - cap.x0) * e, cap.y0 + (y1 - cap.y0) * e - Math.sin(u * Math.PI) * 70 * s, cap.r0 * (1 - u) + Math.sin(u * Math.PI) * 6.283 * (cap.solo ? 0 : 1));
      } else cappello(cap.x, cap.y, cap.rot);
    }
  }
  /** Cappello a cilindro con la tesa in (x, y). */
  function cappello(x: number, y: number, rot: number) {
    const s = pz.s;
    if (rot) { g.save(); g.translate(x, y); g.rotate(rot); g.translate(-x, -y); }
    if (berretto) {
      // berretto da corriere blu con la visiera (premio "Top DSP" del mini gioco)
      g.fillStyle = "#123e73"; g.beginPath(); g.arc(x, y + 2 * s, 12 * s, Math.PI, 0); g.fill();
      g.fillRect(x, y, 19 * s, 3.5 * s);
      g.fillStyle = "#ffd34d"; g.fillRect(x - 4 * s, y - 6 * s, 8 * s, 3 * s);
    } else {
      g.fillStyle = "#1f2937"; g.fillRect(x - 13 * s, y, 26 * s, 3.5 * s); g.fillRect(x - 8.5 * s, y - 15 * s, 17 * s, 15 * s);
      g.fillStyle = "#c0392b"; g.fillRect(x - 8.5 * s, y - 4.5 * s, 17 * s, 3 * s);
    }
    if (rot) g.restore();
  }
  /** Fumetto in HTML sopra tutto: sul telefono il pupazzo sta sotto il riquadro e un fumetto nel canvas finirebbe dietro. */
  const fum = document.createElement("div");
  fum.setAttribute("aria-hidden", "true");
  // sotto il riquadro del login (z-10): il fumetto non copre mai i campi né il pulsante Accedi
  Object.assign(fum.style, {
    position: "fixed", left: "0", top: "0", zIndex: "9", pointerEvents: "none", background: "#fff", color: "#123e73",
    font: "600 13px/1.35 'IBM Plex Sans', system-ui, sans-serif", padding: "6px 11px", borderRadius: "12px",
    boxShadow: "0 2px 8px rgba(0,0,0,.25)", opacity: "0", display: "none", width: "max-content",
  });
  const coda = document.createElement("div");
  coda.setAttribute("aria-hidden", "true");
  Object.assign(coda.style, { position: "fixed", zIndex: "9", pointerEvents: "none", width: "10px", height: "10px", background: "#fff", transform: "rotate(45deg)", display: "none" });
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
  // neve vera fuori dalla finestra (meteo della sede): lo dice il pupazzo, o il fumetto se non è ancora costruito
  let timerFuori: ReturnType<typeof setTimeout> | null = null;
  o.nevicaFuori?.then((si) => {
    if (!si || o.fase === "vola") return;
    timerFuori = setTimeout(() => {
      const f = "Toh, nevica anche fuori dallo schermo! 👉 Guarda dalla finestra 🪟";
      if (pz.vivo) parla(f, 7000);
      else { suggerimento.textContent = f; suggerimento.style.opacity = "1"; setTimeout(() => { suggerimento.style.opacity = "0"; }, 7000); }
    }, 6500);
  });

  const visibile = () => { cancelAnimationFrame(raf); pausa = false; ultimoInput = tempoOra(); if (!document.hidden && !pz.finito) { ultimo = tempoOra(); raf = requestAnimationFrame(passo); } };
  const ridimensiona = () => { misura(); sveglia(); };
  // anche chi scrive nei campi o si muove con il tab conta come "c'è qualcuno"
  const tasto = () => sveglia();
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
  window.addEventListener("keydown", tasto, { passive: true });
  window.addEventListener("focusin", tasto);
  seppellisciSubito();
  raf = requestAnimationFrame(passo);

  function ferma() {
    cancelAnimationFrame(raf); clearTimeout(timerSugg); if (timerFuori) clearTimeout(timerFuori);
    window.removeEventListener("pointermove", muovi); window.removeEventListener("pointerdown", giu); window.removeEventListener("pointerleave", via);
    document.removeEventListener("pointerleave", via); window.removeEventListener("resize", ridimensiona); document.removeEventListener("visibilitychange", visibile);
    window.removeEventListener("keydown", tasto); window.removeEventListener("focusin", tasto);
    cv.remove(); suggerimento.remove(); presa.remove(); fum.remove(); coda.remove();
  }
  return ferma;
}
