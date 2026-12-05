/**
 * Mini gioco di Natale "L'ultima consegna della Vigilia", arcade anni '90: Fiocco sul tetto del furgone consegna i pacchi
 * della Vigilia. 3 vite, livelli con una quota di consegne (STAGE CLEAR e bonus), una vita in più ogni 5.000 punti,
 * GAME OVER e classifica con la sigla di 3 lettere (vedi /api/arcade).
 * Si scarica solo quando qualcuno preme "Gioca" (import dinamico da Neve.tsx): zero peso sulla pagina di accesso.
 * Un <canvas> per la strada e un pannello HTML per inizio, fine e classifica. Niente librerie, immagini o suoni.
 * Gira solo mentre la finestra del gioco è aperta; con "riduci animazioni" è più lento, senza scosse né fuochi d'artificio.
 */
import { PUNTI_VITA, VITE_INIZIALI, VITE_MAX, bonusLivello, entraInClassifica, nomeLivello, quotaLivello, siglaPulita, siglaValida, voto, type Riga } from "@/domain/arcade";

const ALTO = 360, SUOLO = 292, X = 70, LV = 104, AV = 46;
const CHIAVE_RECORD = "fleet:arcade-record";
export const CHIAVE_BERRETTO = "fleet:pupazzo-berretto";
/** cielo di ogni livello: Via Emilia, centro, tangenziale, colli, bufera */
const CIELI: [string, string, string][] = [["#061a36", "#123e73", "#1d4f8c"], ["#120a2e", "#3a1f5c", "#6b3a75"], ["#04121f", "#0d3b4f", "#1f6b75"], ["#0a1a12", "#1d4a36", "#4f7f6a"], ["#1a1f2b", "#4a5468", "#9aa6b8"]];

type Ostacolo = { tipo: "cumulo" | "buca" | "velox" | "ztl"; x: number; fatto: boolean };
type Oggetto = { tipo: "pacco" | "prime" | "caffe"; x: number; y: number; preso: boolean };
type Porta = { x: number; servita: boolean; colore: string };
type Scritta = { x: number; y: number; testo: string; t0: number; colore: string };
type Lancio = { x0: number; y0: number; x1: number; y1: number; t0: number };
type Scintilla = { x: number; y: number; vx: number; vy: number; vita: number; colore: string };
type Rett = { x: number; y: number; w: number; h: number };
type RigaTop = Riga & { voto?: string; livello?: number };

const tocca = (a: Rett, b: Rett) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const leggi = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const scrivi = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* niente */ } };
const cifre = (n: number, k = 6) => String(n).padStart(k, "0");

export function apriGioco(o: { ridotto: boolean; chiudi: () => void }): () => void {
  const ridotto = o.ridotto;
  const prima = document.activeElement as HTMLElement | null;
  // ── finestra del gioco
  const stile = document.createElement("style");
  stile.textContent = STILE;
  const fin = document.createElement("div");
  fin.className = "ac";
  fin.setAttribute("role", "dialog"); fin.setAttribute("aria-modal", "true"); fin.setAttribute("aria-label", "Mini gioco: l'ultima consegna della Vigilia");
  const cv = document.createElement("canvas");
  cv.setAttribute("aria-hidden", "true"); cv.tabIndex = -1;
  const righe = document.createElement("div");
  righe.className = "ac-crt"; righe.setAttribute("aria-hidden", "true");
  const esci = document.createElement("button");
  esci.type = "button"; esci.className = "ac-esci"; esci.textContent = "✕ Torna al login";
  const pan = document.createElement("div");
  pan.className = "ac-pan";
  fin.append(cv, righe, esci, pan);
  document.head.appendChild(stile); document.body.appendChild(fin);
  const g = cv.getContext("2d")!;

  // ── misure: mondo alto 360 unità, largo quanto serve
  let W = 0, H = 0, dpr = 1, sc = 1, WL = 600, oy = 0, cielo: CanvasGradient | null = null;
  const stelle: [number, number, number][] = Array.from({ length: 60 }, () => [Math.random(), Math.random() * 0.55, 0.4 + Math.random() * 0.6]);
  function colora() {
    const c = CIELI[(livello - 1) % CIELI.length];
    cielo = g.createLinearGradient(0, 0, 0, ALTO);
    cielo.addColorStop(0, c[0]); cielo.addColorStop(0.6, c[1]); cielo.addColorStop(1, c[2]);
  }
  function misura() {
    W = window.innerWidth; H = window.innerHeight; dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    // telefono in verticale: un po' più grande (si vede meno strada davanti)
    sc = Math.min(H / ALTO, W / (H > W ? 440 : 560)); WL = W / sc; oy = (H - ALTO * sc) / 2;
    colora();
  }

  // ── stato della partita
  type Fase = "intro" | "via" | "gioco" | "clear" | "gameover" | "fine";
  let fase: Fase = "intro", tg = 0, faseT0 = 0, dist = 0, vel = 0;
  let ostacoli: Ostacolo[] = [], oggetti: Oggetto[] = [], porte: Porta[] = [], scritte: Scritta[] = [], lanci: Lancio[] = [], scintille: Scintilla[] = [];
  let prossimo = 0, prossimaPorta = 0, punti = 0, combo = 1, scorta = 0, pacchi = 0, consegne = 0, multe = 0, turboFino = 0, immuneFino = 0, scossa = 0;
  let vite = VITE_INIZIALI, livello = 1, consegneLiv = 0, multeLiv = 0, prossimaVita = PUNTI_VITA, bonus = 0, record = Number(leggi(CHIAVE_RECORD)) || 0;
  const salto = { y: 0, vy: 0, t0: 0 };
  let tenuto = false, abbassato = false, qualita = 1, mediaMs = 16;
  // codice Konami nella schermata iniziale: Fiocco invincibile, ma la partita non va in classifica
  const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
  let trucco = false, konami = 0;
  let gettone: string | null = null, top: RigaTop[] = [];
  const fiocchi = Array.from({ length: ridotto ? 20 : 45 }, () => ({ x: Math.random() * 900, y: Math.random() * ALTO, r: 0.6 + Math.random() * 1.6 }));
  misura();

  async function prendiGettone() {
    gettone = null;
    try { const r = await fetch("/api/arcade?inizio=1", { cache: "no-store" }); const j = await r.json(); gettone = j.gettone ?? null; top = j.top ?? []; } catch { /* senza rete: vale il record del computer */ }
  }
  const hiScore = () => Math.max(record, top[0]?.punti ?? 0, punti);

  /** strada pulita per un livello che parte (o riparte) */
  function pulisciStrada() {
    ostacoli = []; oggetti = []; porte = []; scritte = []; lanci = [];
    prossimo = dist + 420; prossimaPorta = dist + 700;
    salto.y = 0; salto.vy = 0; tenuto = false; abbassato = false; turboFino = 0;
  }
  function nuovaPartita() {
    scintille = [];
    tg = 0; dist = 0; punti = 0; combo = 1; scorta = 1; pacchi = 0; consegne = 0; multe = 0; immuneFino = 0;
    vite = VITE_INIZIALI; livello = 1; consegneLiv = 0; multeLiv = 0; prossimaVita = PUNTI_VITA;
    colora(); pulisciStrada();
    fase = "via"; faseT0 = performance.now(); pan.innerHTML = ""; pan.hidden = true; cv.focus({ preventScroll: true });
    void prendiGettone();
  }

  function aggiungiPunti(v: number) {
    punti += v;
    // 1UP: una vita in più ogni 5.000 punti
    while (punti >= prossimaVita) {
      prossimaVita += PUNTI_VITA;
      if (vite < VITE_MAX) { vite++; scritte.push({ x: X + LV / 2, y: SUOLO - 150, testo: "1UP!", t0: tg, colore: "#3ddc84" }); }
    }
  }

  // ── comandi: Spazio/↑ (o tocco) = salto o consegna, tieni premuto = più in alto, ↓ (o trascina giù) = abbassati
  const inZona = () => porte.find((p) => !p.servita && Math.abs(p.x + 20 - (X + LV / 2)) < 46);
  function azione() {
    if (fase !== "gioco") return;
    const p = inZona();
    if (p && scorta > 0) {
      p.servita = true; scorta--; consegne++; consegneLiv++;
      const perfetta = Math.abs(p.x + 20 - (X + LV / 2)) < 14;
      combo = Math.min(5, combo + 1);
      const v = (perfetta ? 60 : 30) * combo * (tg < turboFino ? 2 : 1);
      aggiungiPunti(v);
      lanci.push({ x0: X + LV * 0.5, y0: SUOLO - salto.y - AV - 20, x1: p.x + 20, y1: SUOLO - 50, t0: tg });
      scritte.push({ x: p.x + 20, y: SUOLO - 80, testo: perfetta ? `PERFETTA! +${v}` : `CONSEGNATO +${v}`, t0: tg, colore: "#ffd34d" });
      if (consegneLiv >= quotaLivello(livello)) stageClear();
      return;
    }
    if (salto.y <= 0.5) { salto.vy = 10; salto.y = 0.6; salto.t0 = tg; }
  }
  const SU = new Set([" ", "Spacebar", "ArrowUp", "w", "W"]), GIU = new Set(["ArrowDown", "s", "S"]);
  const tastoGiu = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); chiudi(); return; }
    if (e.key === "Tab") { intrappola(e); return; }
    if (fase === "fine" && sigla.attiva) { tastoSigla(e); return; }
    if (fase === "intro" && !trucco) {
      konami = e.key.toLowerCase() === KONAMI[konami].toLowerCase() ? konami + 1 : e.key === KONAMI[0] ? 1 : 0;
      if (konami === KONAMI.length) { trucco = true; const h = pan.querySelector(".ac-hi"); if (h) h.textContent = "★ TRUCCO ATTIVO: FIOCCO INVINCIBILE (niente classifica) ★"; }
    }
    if (fase !== "gioco" && fase !== "via") return;
    if (SU.has(e.key)) { e.preventDefault(); if (!e.repeat) { tenuto = true; azione(); } }
    else if (GIU.has(e.key)) { e.preventDefault(); abbassato = true; }
  };
  const tastoSu = (e: KeyboardEvent) => { if (SU.has(e.key)) tenuto = false; if (GIU.has(e.key)) abbassato = false; };
  let tocco0 = 0;
  const ditoGiu = (e: PointerEvent) => { if (fase !== "gioco") return; e.preventDefault(); tocco0 = e.clientY; tenuto = true; azione(); };
  const ditoMuove = (e: PointerEvent) => { if (tenuto && e.clientY - tocco0 > 28) abbassato = true; };
  const ditoSu = () => { tenuto = false; abbassato = false; };
  /** il tab resta dentro la finestra del gioco */
  function intrappola(e: KeyboardEvent) {
    const f = [...fin.querySelectorAll<HTMLElement>("button, input")].filter((x) => !x.hidden && x.offsetParent !== null);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
  }

  // ── generazione della strada: a ogni livello più ostacoli, più vicini, e nuovi tipi
  const COLORI_PORTA = ["#c0392b", "#1d7a4b", "#7b2d8b", "#b5651d"];
  function genera() {
    const x = WL + 60;
    if (dist >= prossimaPorta) { porte.push({ x, servita: false, colore: COLORI_PORTA[porte.length % 4] }); prossimaPorta = dist + 520 + Math.random() * 380; prossimo = Math.max(prossimo, dist + 170); return; }
    if (dist < prossimo) return;
    const r = Math.random();
    if (r < Math.min(0.6, 0.26 + livello * 0.07)) {
      const tipi: Ostacolo["tipo"][] = livello === 1 ? ["cumulo", "buca"] : livello === 2 ? ["cumulo", "buca", "velox"] : ["cumulo", "buca", "velox", "ztl", "ztl", "velox"];
      const tipo = tipi[Math.floor(Math.random() * tipi.length)];
      ostacoli.push({ tipo, x, fatto: false });
      // un pacco sopra il cumulo: premia il salto
      if (tipo === "cumulo" && Math.random() < 0.5) oggetti.push({ tipo: "pacco", x: x + 10, y: SUOLO - 150, preso: false });
      // dal livello 4 a volte due ostacoli di fila
      if (livello >= 4 && Math.random() < 0.3) ostacoli.push({ tipo: Math.random() < 0.5 ? "buca" : "cumulo", x: x + 150 + vel * 10, fatto: false });
    } else if (r < 0.78) {
      const y = SUOLO - (Math.random() < 0.5 ? 72 : 125);
      for (let k = 0; k < 3; k++) oggetti.push({ tipo: "pacco", x: x + k * 34, y, preso: false });
    } else if (r < 0.92) oggetti.push({ tipo: "prime", x, y: SUOLO - 175 - Math.random() * 20, preso: false });
    else oggetti.push({ tipo: "caffe", x, y: SUOLO - 110, preso: false });
    prossimo = dist + Math.max(150, 250 - livello * 12) + vel * 18 + Math.random() * 150;
  }

  // ── hitbox
  const furgone = (): Rett => ({ x: X + 14, y: SUOLO - salto.y - AV + 6, w: LV - 28, h: AV - 6 });
  const altoFiocco = () => (abbassato ? 22 : 50);
  const fiocco = (): Rett => ({ x: X + LV * 0.38, y: SUOLO - salto.y - AV - altoFiocco(), w: 26, h: altoFiocco() });
  const rettOst = (q: Ostacolo): Rett =>
    q.tipo === "cumulo" ? { x: q.x + 4, y: SUOLO - 22, w: 38, h: 22 } : q.tipo === "buca" ? { x: q.x + 8, y: SUOLO - 3, w: 30, h: 6 }
      : q.tipo === "velox" ? { x: q.x, y: SUOLO - 44, w: 14, h: 44 } : { x: q.x, y: SUOLO - 92, w: 28, h: 14 };

  /** colpito: una vita in meno (con l'autovelox e la ZTL anche la multa); senza vite, GAME OVER */
  function colpito(q: Ostacolo) {
    q.fatto = true;
    if (tg < immuneFino) return;
    if (trucco) { scritte.push({ x: X + LV / 2, y: SUOLO - 120, testo: "★ INVINCIBILE ★", t0: tg, colore: "#ffd34d" }); immuneFino = tg + 600; return; }
    const multa = q.tipo === "velox" || q.tipo === "ztl";
    if (multa) { multe++; multeLiv++; }
    vite--; combo = 1; scorta = Math.max(0, scorta - 1); immuneFino = tg + 1600; if (!ridotto) scossa = 12;
    scritte.push({ x: X + LV / 2, y: SUOLO - 120, testo: multa ? "📸 MULTA! Addebito al driver" : q.tipo === "buca" ? "BUCA! OUCH" : "OUCH! NEVE", t0: tg, colore: multa ? "#ff6b6b" : "#ffffff" });
    if (vite <= 0) { fase = "gameover"; faseT0 = performance.now(); }
  }

  /** quota di consegne fatta: STAGE CLEAR, bonus, fuochi, e si passa al livello dopo */
  function stageClear() {
    bonus = bonusLivello(livello, multeLiv, scorta);
    aggiungiPunti(bonus);
    fase = "clear"; faseT0 = performance.now();
    for (let i = 0; i < 4; i++) fuochi();
  }
  function prossimoLivello() {
    livello++; consegneLiv = 0; multeLiv = 0; scorta = Math.max(scorta, 1);
    colora(); pulisciStrada();
    fase = "via"; faseT0 = performance.now();
  }

  function aggiorna(dt: number, ms: number) {
    tg += ms;
    // più veloce a ogni livello (e un po' anche dentro il livello)
    vel = Math.min(9.5, 3.8 + 0.55 * (livello - 1) + 0.12 * consegneLiv) * (tg < turboFino ? 1.35 : 1) * (ridotto ? 0.8 : 1);
    const dx = vel * dt;
    dist += dx;
    for (const a of [ostacoli, oggetti, porte] as { x: number }[][]) for (const q of a) q.x -= dx;
    ostacoli = ostacoli.filter((q) => q.x > -80); oggetti = oggetti.filter((q) => q.x > -40 && !q.preso);
    // porta passata senza consegna (con pacchi a bordo): la combo si perde
    for (const p of porte) if (!p.servita && p.x + 20 < X - 10) { p.servita = true; if (scorta > 0) { combo = 1; scritte.push({ x: X + 30, y: SUOLO - 110, testo: "CONSEGNA MANCATA", t0: tg, colore: "#9fb3d1" }); } }
    porte = porte.filter((p) => p.x > -140);
    genera();
    // salto: tenendo premuto si sale più in alto
    if (salto.y > 0) {
      const gr = tenuto && salto.vy > 0 && tg - salto.t0 < 220 ? 0.3 : 0.55;
      salto.vy -= gr * dt; salto.y += salto.vy * dt;
      if (salto.y <= 0) { salto.y = 0; salto.vy = 0; }
    }
    const fu = furgone(), fi = fiocco();
    for (const q of ostacoli) if (!q.fatto && fase === "gioco") { const r = rettOst(q); if (tocca(r, fu) || tocca(r, fi)) colpito(q); }
    for (const q of oggetti) {
      if (q.preso || !(tocca({ x: q.x, y: q.y, w: 18, h: 16 }, fu) || tocca({ x: q.x, y: q.y, w: 18, h: 16 }, fi))) continue;
      q.preso = true;
      if (q.tipo === "caffe") { turboFino = tg + 3000; scritte.push({ x: q.x, y: q.y - 10, testo: "☕ TURBO ×2", t0: tg, colore: "#ffd34d" }); continue; }
      const prime = q.tipo === "prime";
      combo = Math.min(5, combo + (prime ? 1 : 0));
      const v = (prime ? 50 : 10) * combo * (tg < turboFino ? 2 : 1);
      aggiungiPunti(v); pacchi += prime ? 3 : 1; scorta = Math.min(9, scorta + (prime ? 2 : 1));
      scritte.push({ x: q.x, y: q.y - 8, testo: `+${v}`, t0: tg, colore: prime ? "#4cc9f0" : "#ffffff" });
    }
    scritte = scritte.filter((s) => tg - s.t0 < 1100); lanci = lanci.filter((l) => tg - l.t0 < 450);
    if (scossa > 0) scossa = Math.max(0, scossa - dt);
  }

  // ── disegno
  function disegna(t: number) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = CIELI[(livello - 1) % CIELI.length][0]; g.fillRect(0, 0, cv.width, cv.height);
    const sx = scossa ? (Math.random() - 0.5) * scossa : 0;
    g.setTransform(dpr * sc, 0, 0, dpr * sc, sx * dpr, oy * dpr);
    g.fillStyle = cielo!; g.fillRect(0, 0, WL, ALTO);
    // stelle e luna
    g.fillStyle = "#fff";
    for (const [a, b, c] of stelle) { g.globalAlpha = c * 0.8; g.fillRect(a * WL, b * ALTO, 1.4, 1.4); }
    g.globalAlpha = 1; g.fillStyle = "#f4f1de"; g.beginPath(); g.arc(WL - 80, 60, 22, 0, 6.283); g.fill();
    g.fillStyle = CIELI[(livello - 1) % CIELI.length][1]; g.beginPath(); g.arc(WL - 70, 54, 20, 0, 6.283); g.fill();
    // palazzi lontani (lenti) con le finestre accese
    const off1 = (dist * 0.25) % 120;
    for (let i = -1; i < WL / 120 + 2; i++) {
      const bx = i * 120 - off1, seme = Math.abs((Math.floor((dist * 0.25) / 120) + i) * 9301 + 49297) % 233280, h = 70 + (seme % 70);
      g.fillStyle = "rgba(4, 14, 30, .55)"; g.fillRect(bx, SUOLO - 30 - h, 92, h + 30);
      if (qualita) { g.fillStyle = "#ffd98a"; for (let r = 0; r < h / 18 - 1; r++) for (let c = 0; c < 4; c++) if ((seme >> ((r * 4 + c) % 16)) & 1) g.fillRect(bx + 10 + c * 20, SUOLO - 20 - h + 10 + r * 18, 8, 9); }
    }
    // case con la porta (alla velocità della strada)
    for (const p of porte) {
      g.fillStyle = "#e9e4d8"; g.fillRect(p.x - 40, SUOLO - 130, 120, 130);
      g.fillStyle = "#8b3a2e"; g.beginPath(); g.moveTo(p.x - 50, SUOLO - 128); g.lineTo(p.x + 20, SUOLO - 170); g.lineTo(p.x + 90, SUOLO - 128); g.fill();
      g.fillStyle = "#fff"; g.fillRect(p.x - 50, SUOLO - 132, 140, 6);
      g.fillStyle = p.colore; g.fillRect(p.x + 6, SUOLO - 62, 28, 62);
      g.fillStyle = "#ffd34d"; g.beginPath(); g.arc(p.x + 29, SUOLO - 30, 2.2, 0, 6.283); g.fill();
      g.fillStyle = p.servita ? "#3ddc84" : "#ffd98a"; g.fillRect(p.x - 26, SUOLO - 100, 20, 18); g.fillRect(p.x + 50, SUOLO - 100, 20, 18);
      // zerbino che si illumina quando sei nel punto giusto
      const z = !p.servita && Math.abs(p.x + 20 - (X + LV / 2)) < 46;
      g.fillStyle = z ? "#ffd34d" : "#6b4423"; g.fillRect(p.x + 2, SUOLO - 3, 36, 4);
      if (z && scorta > 0) { g.fillStyle = "#ffd34d"; g.font = "bold 12px ui-monospace, monospace"; g.textAlign = "center"; g.fillText("🔔 CONSEGNA!", p.x + 20, SUOLO - 142); }
    }
    // strada (fino in fondo allo schermo sul telefono in verticale)
    g.fillStyle = "#e8eef7"; g.fillRect(0, SUOLO - 4, WL, 6);
    g.fillStyle = "#1c2433"; g.fillRect(0, SUOLO + 2, WL, ALTO - SUOLO + oy / sc + 2);
    g.fillStyle = "#f4f1de"; const off2 = dist % 60;
    for (let x = -off2; x < WL; x += 60) g.fillRect(x, SUOLO + 34, 30, 3);
    if (H > W * 1.2) { g.fillStyle = "#9fb3d1"; g.font = "12px system-ui, sans-serif"; g.textAlign = "center"; g.fillText("📱 Gira il telefono per vederlo più grande", WL / 2, ALTO + Math.min(60, oy / sc / 2)); }
    for (const q of ostacoli) disegnaOstacolo(q, t);
    // pacchi, Prime, caffè
    for (const q of oggetti) {
      if (q.tipo === "caffe") { g.fillStyle = "#fff"; g.fillRect(q.x + 2, q.y + 2, 13, 14); g.fillStyle = "#6b4423"; g.fillRect(q.x + 2, q.y + 2, 13, 4); g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.arc(q.x + 16, q.y + 9, 4, -1.4, 1.4); g.stroke(); continue; }
      const prime = q.tipo === "prime", bob = Math.sin((t + q.x * 20) / 220) * 2;
      if (prime && qualita) { g.fillStyle = "rgba(76, 201, 240, .25)"; g.beginPath(); g.arc(q.x + 9, q.y + 8 + bob, 15, 0, 6.283); g.fill(); }
      g.fillStyle = prime ? "#4cc9f0" : "#c8975a"; g.fillRect(q.x, q.y + bob, 18, 16);
      g.fillStyle = prime ? "#123e73" : "#8a6232"; g.fillRect(q.x + 7, q.y + bob, 4, 16);
      g.strokeStyle = prime ? "#123e73" : "#5e3b17"; g.lineWidth = 1.2; g.beginPath(); g.arc(q.x + 9, q.y + 9 + bob, 4, 0.3, 2.8); g.stroke();
    }
    disegnaFurgone(t);
    for (const l of lanci) { const u = (tg - l.t0) / 450, x = l.x0 + (l.x1 - l.x0) * u, y = l.y0 + (l.y1 - l.y0) * u - Math.sin(u * Math.PI) * 60; g.fillStyle = "#c8975a"; g.fillRect(x - 7, y - 6, 14, 12); }
    // neve (nella bufera di più e di traverso)
    const bufera = (livello - 1) % CIELI.length === 4;
    g.fillStyle = "#fff";
    for (const f of fiocchi) {
      f.y += 0.6 + f.r * 0.3; f.x -= vel * (bufera ? 0.6 : 0.25) + 0.2;
      if (f.y > ALTO) { f.y = -4; f.x = Math.random() * WL; } if (f.x < -4) f.x = WL + 4;
      g.globalAlpha = 0.8; g.beginPath(); g.arc(f.x, f.y, f.r, 0, 6.283); g.fill();
    }
    g.globalAlpha = 1;
    g.textAlign = "center"; g.font = "bold 13px ui-monospace, monospace";
    for (const s of scritte) { const u = (tg - s.t0) / 1100; g.globalAlpha = 1 - u; g.fillStyle = s.colore; g.fillText(s.testo, s.x, s.y - u * 30); }
    g.globalAlpha = 1;
    for (const s of scintille) { g.globalAlpha = Math.max(0, s.vita); g.fillStyle = s.colore; g.fillRect(s.x, s.y, 2.4, 2.4); }
    g.globalAlpha = 1;
    hud(t);
  }

  function disegnaOstacolo(q: Ostacolo, t: number) {
    if (q.tipo === "cumulo") { g.fillStyle = "#f4f8fd"; g.beginPath(); g.moveTo(q.x, SUOLO); g.quadraticCurveTo(q.x + 10, SUOLO - 30, q.x + 23, SUOLO - 24); g.quadraticCurveTo(q.x + 38, SUOLO - 30, q.x + 46, SUOLO); g.fill(); return; }
    if (q.tipo === "buca") { g.fillStyle = "#05080f"; g.beginPath(); g.ellipse(q.x + 23, SUOLO + 4, 20, 5, 0, 0, 6.283); g.fill(); return; }
    if (q.tipo === "velox") {
      g.fillStyle = "#8a95a5"; g.fillRect(q.x + 5, SUOLO - 44, 4, 44);
      g.fillStyle = "#f4f1de"; g.fillRect(q.x, SUOLO - 50, 14, 16); g.fillStyle = "#1c2433"; g.fillRect(q.x + 3, SUOLO - 46, 8, 8);
      if (!q.fatto && Math.floor(t / 300) % 2) { g.fillStyle = "#ff6b6b"; g.beginPath(); g.arc(q.x + 7, SUOLO - 53, 2.5, 0, 6.283); g.fill(); }
      return;
    }
    // varco ZTL: palo dietro e cartello appeso all'altezza della testa di Fiocco
    g.fillStyle = "#5b6778"; g.fillRect(q.x + 30, SUOLO - 110, 5, 110); g.fillRect(q.x - 4, SUOLO - 110, 40, 5);
    g.fillStyle = "#f4f1de"; g.fillRect(q.x, SUOLO - 92, 28, 14); g.fillStyle = "#c0392b"; g.font = "bold 9px ui-monospace, monospace"; g.textAlign = "center"; g.fillText("ZTL", q.x + 14, SUOLO - 81);
  }

  /** Fiocco piccolo (anche per le vite nell'HUD) */
  function pupazzetto(fx: number, base: number, k: number, t: number, braccio: boolean) {
    const r0 = 11, r1 = 8, r2 = 6.5;
    const c0 = base - r0 * k, c1 = c0 - (r0 + r1 * 0.8) * k, c2 = c1 - (r1 + r2 * 0.8) * k;
    g.fillStyle = "#fff";
    for (const [cy, r] of [[c0, r0], [c1, r1], [c2, r2]] as const) { g.beginPath(); g.ellipse(fx, cy, r, r * k, 0, 0, 6.283); g.fill(); }
    g.fillStyle = "#c0392b"; g.fillRect(fx - 6, c2 + r2 * k - 1, 12, 2.6);
    g.fillStyle = "#1f2937"; g.fillRect(fx + 1, c2 - 2 * k, 1.8, 1.8); g.fillRect(fx + 4, c2 - 2 * k, 1.8, 1.8);
    g.fillStyle = "#f08a24"; g.beginPath(); g.moveTo(fx + 4, c2); g.lineTo(fx + 11, c2 + 1); g.lineTo(fx + 4, c2 + 2); g.fill();
    if (braccio) { g.strokeStyle = "#6b4423"; g.lineWidth = 1.6; g.beginPath(); g.moveTo(fx - r1, c1); g.lineTo(fx - r1 - 9, c1 - 6 - Math.sin(t / 120) * 3); g.stroke(); }
    if (leggi(CHIAVE_BERRETTO) === "1") { g.fillStyle = "#123e73"; g.beginPath(); g.arc(fx, c2 - r2 * k + 1, 6.5, Math.PI, 0); g.fill(); g.fillRect(fx, c2 - r2 * k, 10, 2.2); }
    else { g.fillStyle = "#1f2937"; g.fillRect(fx - 7, c2 - r2 * k - 1, 14, 2); g.fillRect(fx - 4.5, c2 - r2 * k - 9, 9, 8); }
  }

  function disegnaFurgone(t: number) {
    const y0 = SUOLO - salto.y, lamp = tg < immuneFino && Math.floor(t / 90) % 2;
    if (lamp) g.globalAlpha = 0.35;
    if (qualita) { const fa = g.createLinearGradient(X + LV, 0, X + LV + 150, 0); fa.addColorStop(0, "rgba(255, 240, 180, .35)"); fa.addColorStop(1, "rgba(255, 240, 180, 0)"); g.fillStyle = fa; g.beginPath(); g.moveTo(X + LV - 4, y0 - 16); g.lineTo(X + LV + 150, y0 - 40); g.lineTo(X + LV + 150, y0 + 6); g.closePath(); g.fill(); }
    g.fillStyle = "#f5f7fa"; g.fillRect(X, y0 - AV, LV - 26, AV - 8);
    g.beginPath(); g.moveTo(X + LV - 28, y0 - AV + 6); g.lineTo(X + LV - 8, y0 - AV + 6); g.lineTo(X + LV, y0 - 22); g.lineTo(X + LV, y0 - 8); g.lineTo(X + LV - 28, y0 - 8); g.closePath(); g.fill();
    g.fillStyle = "#123e73"; g.fillRect(X, y0 - 24, LV, 7);
    g.fillStyle = "#9ec9f5"; g.beginPath(); g.moveTo(X + LV - 24, y0 - AV + 10); g.lineTo(X + LV - 10, y0 - AV + 10); g.lineTo(X + LV - 4, y0 - 26); g.lineTo(X + LV - 24, y0 - 26); g.closePath(); g.fill();
    g.fillStyle = "#ffd34d"; g.fillRect(X + LV - 4, y0 - 18, 4, 5);
    g.fillStyle = "#123e73"; g.font = "bold 9px ui-monospace, monospace"; g.textAlign = "left"; g.fillText("FLEETDSP", X + 8, y0 - 30);
    for (const rx of [X + 20, X + LV - 22]) {
      g.fillStyle = "#1c2433"; g.beginPath(); g.arc(rx, y0 - 6, 9, 0, 6.283); g.fill();
      g.strokeStyle = "#8a95a5"; g.lineWidth = 1.5; const a = dist / 9;
      g.beginPath(); g.moveTo(rx + Math.cos(a) * 6, y0 - 6 + Math.sin(a) * 6); g.lineTo(rx - Math.cos(a) * 6, y0 - 6 - Math.sin(a) * 6); g.stroke();
    }
    pupazzetto(X + LV * 0.38 + 13, y0 - AV, abbassato ? 0.45 : 1, t, true);
    g.fillStyle = "#c8975a";
    for (let i = 0; i < Math.min(scorta, 6); i++) g.fillRect(X + 6 + (i % 3) * 11, y0 - AV - 9 - Math.floor(i / 3) * 9, 10, 8);
    g.globalAlpha = 1;
  }

  /** testo grande con l'ombra rossa, come sui cabinati */
  function titolo(s: string, y: number, px: number, colore = "#ffd34d") {
    g.textAlign = "center"; g.font = `900 ${px}px ui-monospace, monospace`;
    g.fillStyle = "#c0392b"; g.fillText(s, WL / 2 + 3, y + 3);
    g.fillStyle = colore; g.fillText(s, WL / 2, y);
  }
  function hud(t: number) {
    g.textAlign = "left"; g.font = "bold 14px ui-monospace, monospace";
    g.fillStyle = "#ff6b6b"; g.fillText("1UP", 14, 22); g.fillStyle = "#fff"; g.fillText(cifre(punti), 50, 22);
    g.fillStyle = "#ff6b6b"; g.fillText("HI", 130, 22); g.fillStyle = "#ffd34d"; g.fillText(cifre(hiScore()), 152, 22);
    g.fillStyle = "#4cc9f0"; g.fillText(`LV ${livello}`, 14, 42); g.fillStyle = "#dbe7f5"; g.font = "bold 11px ui-monospace, monospace"; g.fillText(nomeLivello(livello), 60, 42);
    g.font = "bold 13px ui-monospace, monospace"; g.fillStyle = "#fff";
    g.fillText(`🔔 ${Math.min(consegneLiv, quotaLivello(livello))}/${quotaLivello(livello)}  📦×${scorta}  📸 ${multe}`, 14, 62);
    if (combo > 1) { g.fillStyle = "#4cc9f0"; g.fillText(`COMBO ×${combo}`, 14, 82); }
    if (tg < turboFino) { g.fillStyle = "#ffd34d"; g.fillText("☕ TURBO", 120, 82); }
    // vite: piccoli Fiocco
    for (let i = 0; i < vite; i++) pupazzetto(24 + i * 22, 128, 0.55, t, false);
    if (fase === "via") {
      const n = 3 - Math.floor((t - faseT0) / 700);
      titolo(`LIVELLO ${livello}`, ALTO / 2 - 62, 26, "#4cc9f0");
      g.fillStyle = "#fff"; g.font = "bold 13px ui-monospace, monospace"; g.fillText(nomeLivello(livello), WL / 2, ALTO / 2 - 40);
      g.fillText(`Consegne da fare: ${quotaLivello(livello)}`, WL / 2, ALTO / 2 - 22);
      titolo(n > 0 ? String(n) : "VIA!", ALTO / 2 + 18, 40);
    }
    if (fase === "clear") {
      titolo("STAGE CLEAR!", ALTO / 2 - 50, 32);
      g.fillStyle = "#fff"; g.font = "bold 13px ui-monospace, monospace";
      g.fillText(`BONUS LIVELLO ${cifre(1000 * livello, 5)}`, WL / 2, ALTO / 2 - 20);
      g.fillText(multeLiv === 0 ? "NESSUNA MULTA    00500" : `MULTE ${multeLiv}         00000`, WL / 2, ALTO / 2);
      g.fillText(`PACCHI A BORDO   ${cifre(20 * scorta, 5)}`, WL / 2, ALTO / 2 + 20);
      g.fillStyle = "#ffd34d"; g.fillText(`TOTALE          +${cifre(bonus, 5)}`, WL / 2, ALTO / 2 + 44);
    }
    if (fase === "gameover") titolo("GAME OVER", ALTO / 2 - 20, 40, "#ff6b6b");
  }

  function fuochi() {
    if (ridotto || scintille.length > 300) return;
    const x = 80 + Math.random() * (WL - 160), y = 50 + Math.random() * 100, c = ["#ffd34d", "#4cc9f0", "#ff4d5e", "#3ddc84", "#f72585"][Math.floor(Math.random() * 5)];
    for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283; scintille.push({ x, y, vx: Math.cos(a) * (1 + Math.random() * 2), vy: Math.sin(a) * (1 + Math.random() * 2), vita: 1, colore: c }); }
  }

  // ── fine partita: risultati, sigla arcade, classifica
  const sigla = { attiva: false, lettere: ["A", "A", "A"], pos: 0 };
  function fine() {
    fase = "fine";
    const v = voto(livello);
    if (v === "Top DSP" && !trucco) scrivi(CHIAVE_BERRETTO, "1");
    const nuovoRecord = punti > record && !trucco;
    if (nuovoRecord) { record = punti; scrivi(CHIAVE_RECORD, String(punti)); }
    pan.hidden = false;
    pan.innerHTML = `
      <h2 class="ac-tit ac-rosso">GAME OVER</h2>
      <div class="ac-stat"><div><b>${punti}</b><span>punti</span></div><div><b>${livello}</b><span>livello</span></div><div><b>${consegne}</b><span>consegne</span></div><div><b>${pacchi}</b><span>pacchi</span></div><div><b>${multe}</b><span>multe</span></div></div>
      <p class="ac-voto">Voto: <b>${v}</b>${nuovoRecord ? " · nuovo record su questo computer!" : ""}</p>
      ${v === "Top DSP" ? `<p class="ac-premio">🎁 Fiocco ha guadagnato il berretto da corriere!</p>` : ""}
      <div class="ac-dopo"></div>`;
    const dopo = pan.querySelector<HTMLDivElement>(".ac-dopo")!;
    if (gettone && !trucco && entraInClassifica(top, punti)) chiediSigla(dopo);
    else mostraClassifica(dopo, null, trucco ? "Partita con il trucco: niente classifica." : gettone ? null : "Classifica non raggiungibile: vale il record di questo computer.");
  }
  function chiediSigla(dove: HTMLElement) {
    sigla.attiva = true; sigla.pos = 0;
    dove.innerHTML = `<p class="ac-lamp">NUOVO HIGH SCORE! INSERISCI LE TUE INIZIALI</p>
      <div class="ac-sigla">${[0, 1, 2].map((i) => `<div class="ac-slot" data-i="${i}"><button type="button" data-d="1" aria-label="Lettera ${i + 1} su">▲</button><span>${sigla.lettere[i]}</span><button type="button" data-d="-1" aria-label="Lettera ${i + 1} giù">▼</button></div>`).join("")}</div>
      <p class="ac-aiuto">Scrivi 3 lettere o usa ▲▼ e ◀▶, poi Invio</p>
      <div class="ac-bot"><button type="button" class="ac-ok">OK</button></div>`;
    dove.querySelectorAll<HTMLButtonElement>(".ac-slot button").forEach((b) => b.addEventListener("click", () => { sigla.pos = Number(b.closest<HTMLElement>(".ac-slot")!.dataset.i); cambiaLettera(Number(b.dataset.d)); }));
    dove.querySelector<HTMLButtonElement>(".ac-ok")!.addEventListener("click", () => void confermaSigla(dove));
    disegnaSigla(); dove.querySelector<HTMLButtonElement>(".ac-ok")!.focus();
  }
  const ALFA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  function cambiaLettera(d: number) { const i = ALFA.indexOf(sigla.lettere[sigla.pos]); sigla.lettere[sigla.pos] = ALFA[(i + d + 26) % 26]; disegnaSigla(); }
  function disegnaSigla() {
    pan.querySelectorAll<HTMLElement>(".ac-slot").forEach((s, i) => { s.querySelector("span")!.textContent = sigla.lettere[i]; s.classList.toggle("ac-qui", i === sigla.pos); });
  }
  function tastoSigla(e: KeyboardEvent) {
    const l = siglaPulita(e.key);
    if (l.length === 1 && e.key.length === 1) { e.preventDefault(); sigla.lettere[sigla.pos] = l; sigla.pos = Math.min(2, sigla.pos + 1); disegnaSigla(); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); cambiaLettera(1); }
    else if (e.key === "ArrowDown") { e.preventDefault(); cambiaLettera(-1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); sigla.pos = Math.max(0, sigla.pos - 1); disegnaSigla(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); sigla.pos = Math.min(2, sigla.pos + 1); disegnaSigla(); }
    else if (e.key === "Backspace") { e.preventDefault(); sigla.pos = Math.max(0, sigla.pos - 1); disegnaSigla(); }
    // Invio su un pulsante lo preme il browser (OK conferma da sé); altrove conferma la sigla
    else if (e.key === "Enter" && !(document.activeElement instanceof HTMLButtonElement)) { e.preventDefault(); void confermaSigla(pan.querySelector<HTMLElement>(".ac-dopo")!); }
  }
  async function confermaSigla(dove: HTMLElement) {
    if (!sigla.attiva) return;
    const s = sigla.lettere.join("");
    if (!siglaValida(s)) { dove.querySelector(".ac-aiuto")!.textContent = "Questa sigla non si può usare: scegline un'altra"; return; }
    sigla.attiva = false;
    dove.innerHTML = `<p class="ac-aiuto">Salvo…</p>`;
    try {
      const r = await fetch("/api/arcade", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sigla: s, punti, pacchi, consegne, multe, livello, gettone }) });
      const j = await r.json();
      if (r.ok) { top = j.top; mostraClassifica(dove, j.posizione || null, null); }
      else mostraClassifica(dove, null, j.errore ? `Non salvato: ${j.errore}.` : "Non salvato.");
    } catch { mostraClassifica(dove, null, "Classifica non raggiungibile: vale il record di questo computer."); }
  }
  function mostraClassifica(dove: HTMLElement, mio: number | null, nota: string | null) {
    const righeT = top.length ? top.map((r, i) => `<tr class="${mio === i + 1 ? "ac-mio" : ""}"><td>${i + 1}°</td><td>${r.sigla}</td><td>${cifre(r.punti)}</td><td>LV ${r.livello ?? 1}</td></tr>`).join("") : `<tr><td colspan="4">Ancora nessuno: sii il primo!</td></tr>`;
    dove.innerHTML = `<h3 class="ac-hs">HIGH SCORES</h3><table class="ac-tab"><tbody>${righeT}</tbody></table>
      ${nota ? `<p class="ac-aiuto">${nota} Record qui: ${cifre(record)}</p>` : ""}
      <div class="ac-bot"><button type="button" class="ac-ancora">▶ NUOVA PARTITA</button><button type="button" class="ac-via">Torna al login</button></div>`;
    dove.querySelector<HTMLButtonElement>(".ac-ancora")!.addEventListener("click", nuovaPartita);
    dove.querySelector<HTMLButtonElement>(".ac-via")!.addEventListener("click", chiudi);
    dove.querySelector<HTMLButtonElement>(".ac-ancora")!.focus();
  }

  function intro() {
    fase = "intro"; pan.hidden = false;
    pan.innerHTML = `
      <h2 class="ac-tit">L'ULTIMA CONSEGNA<br>DELLA VIGILIA</h2>
      <p class="ac-sub">Fiocco ha 3 vite e un furgone pieno di pacchi. Fai le consegne di ogni livello e arriva più lontano che puoi.</p>
      <ul class="ac-reg"><li><b>Spazio / ↑ / tocco</b>: salta (tieni premuto per saltare più in alto)</li><li><b>Davanti a una porta</b>: stesso tasto = consegna il pacco 🔔</li><li><b>↓ / trascina giù</b>: Fiocco si abbassa sotto i varchi ZTL</li><li>📦 +10 · <span class="ac-prime">Prime</span> +50 · ☕ turbo ×2 · 1UP ogni ${PUNTI_VITA.toLocaleString("it-IT")} punti</li><li>Cumuli, buche, autovelox e ZTL: una vita in meno (e la multa)</li></ul>
      <p class="ac-hi">HI-SCORE ${top[0] ? `${top[0].sigla} ${cifre(top[0].punti)}` : "------"}${record ? ` · TUO RECORD ${cifre(record)}` : ""}</p>
      <p class="ac-lamp">PREMI START</p>
      <div class="ac-bot"><button type="button" class="ac-parti">▶ START</button></div>`;
    const b = pan.querySelector<HTMLButtonElement>(".ac-parti")!;
    b.addEventListener("click", nuovaPartita); b.focus();
  }

  // ── ciclo: gira solo mentre la finestra è aperta, si ferma se la scheda non si vede
  let raf = 0, ultimo = performance.now(), chiuso = false;
  function passo(t: number) {
    const ms = Math.min(50, t - ultimo); ultimo = t;
    const dt = ms / 16.67;
    // se il computer fatica, meno dettagli
    mediaMs = mediaMs * 0.95 + ms * 0.05; if (mediaMs > 26) qualita = 0;
    if (fase === "via" && t - faseT0 > 2800) fase = "gioco";
    if (fase === "gioco") aggiorna(dt, ms);
    if (fase === "clear") { if (Math.random() < 0.06 * dt) fuochi(); if (t - faseT0 > (ridotto ? 2200 : 3400)) prossimoLivello(); }
    if (fase === "gameover" && t - faseT0 > 2400) fine();
    for (const s of scintille) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 0.04 * dt; s.vita -= 0.012 * dt; }
    scintille = scintille.filter((s) => s.vita > 0);
    if (scossa > 0 && fase !== "gioco") scossa = Math.max(0, scossa - dt);
    disegna(t);
    raf = requestAnimationFrame(passo);
  }
  const visibile = () => { cancelAnimationFrame(raf); if (!document.hidden && !chiuso) { ultimo = performance.now(); raf = requestAnimationFrame(passo); } };
  const ridimensiona = () => misura();

  function chiudi() {
    if (chiuso) return;
    chiuso = true; cancelAnimationFrame(raf);
    window.removeEventListener("keydown", tastoGiu); window.removeEventListener("keyup", tastoSu); window.removeEventListener("resize", ridimensiona);
    document.removeEventListener("visibilitychange", visibile);
    fin.remove(); stile.remove();
    try { prima?.focus({ preventScroll: true }); } catch { /* niente */ }
    o.chiudi();
  }
  esci.addEventListener("click", chiudi);
  cv.addEventListener("pointerdown", ditoGiu); cv.addEventListener("pointermove", ditoMuove, { passive: true });
  cv.addEventListener("pointerup", ditoSu); cv.addEventListener("pointercancel", ditoSu);
  window.addEventListener("keydown", tastoGiu); window.addEventListener("keyup", tastoSu); window.addEventListener("resize", ridimensiona);
  document.addEventListener("visibilitychange", visibile);
  void prendiGettone().then(() => { if (fase === "intro" && !chiuso) intro(); });
  intro();
  raf = requestAnimationFrame(passo);
  return chiudi;
}

const STILE = `
.ac{position:fixed;inset:0;z-index:60;background:#061a36;color:#fff;font-family:ui-monospace,'IBM Plex Mono',monospace;touch-action:none;user-select:none}
.ac canvas{position:absolute;inset:0;width:100%;height:100%;outline:none}
.ac-crt{position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(to bottom,rgba(0,0,0,.18) 0,rgba(0,0,0,.18) 1px,transparent 1px,transparent 3px);box-shadow:inset 0 0 120px rgba(0,0,0,.55)}
.ac-esci{position:absolute;top:10px;right:10px;z-index:2;background:rgba(255,255,255,.12);color:#fff;border:1px solid rgba(255,255,255,.4);border-radius:999px;padding:6px 12px;font:600 13px/1.2 system-ui,sans-serif;cursor:pointer}
.ac-esci:hover{background:rgba(255,255,255,.22)}
.ac button:focus-visible{outline:2px solid #ffd34d;outline-offset:2px}
.ac-pan{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:1;width:min(92vw,520px);max-height:88vh;overflow:auto;background:rgba(6,26,54,.94);border:2px solid #4cc9f0;border-radius:14px;padding:22px 20px;text-align:center;box-shadow:0 0 0 4px rgba(76,201,240,.15),0 20px 50px rgba(0,0,0,.5)}
.ac-pan[hidden]{display:none}
.ac-tit{margin:0 0 10px;font-size:clamp(20px,4.5vw,28px);line-height:1.15;color:#ffd34d;letter-spacing:.06em;text-shadow:0 0 10px rgba(255,211,77,.45),3px 3px 0 #c0392b}
.ac-rosso{color:#ff6b6b;text-shadow:0 0 10px rgba(255,107,107,.45),3px 3px 0 #5e1010}
.ac-sub{margin:0 0 12px;font:500 14px/1.4 system-ui,sans-serif;color:#dbe7f5}
.ac-reg{margin:0 auto 12px;padding:0;list-style:none;text-align:left;font:13px/1.55 system-ui,sans-serif;color:#dbe7f5;max-width:430px}
.ac-reg b{color:#fff}
.ac-prime{color:#4cc9f0;font-weight:700}
.ac-hi{margin:6px 0 4px;color:#4cc9f0;letter-spacing:.08em;font-weight:700}
.ac-bot{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:12px}
.ac-bot button{background:#ffd34d;color:#061a36;border:0;border-radius:10px;padding:10px 18px;font:800 15px/1 ui-monospace,monospace;letter-spacing:.06em;cursor:pointer;box-shadow:0 4px 0 #b58b16}
.ac-bot button:active{transform:translateY(2px);box-shadow:0 2px 0 #b58b16}
.ac-bot .ac-via{background:transparent;color:#fff;border:1px solid rgba(255,255,255,.5);box-shadow:none}
.ac-stat{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:8px 0}
.ac-stat div{background:rgba(255,255,255,.07);border-radius:8px;padding:8px 2px}
.ac-stat b{display:block;font-size:20px;color:#ffd34d}
.ac-stat span{font:12px system-ui,sans-serif;color:#c7d6ea}
.ac-voto{margin:6px 0;font:14px system-ui,sans-serif}
.ac-voto b{color:#4cc9f0}
.ac-premio{margin:6px 0;color:#3ddc84;font:600 14px system-ui,sans-serif}
.ac-lamp{margin:12px 0 8px;color:#ffd34d;font-weight:800;letter-spacing:.1em;animation:ac-lamp .8s steps(2) 6}
@keyframes ac-lamp{50%{opacity:.25}}
.ac-sigla{display:flex;gap:12px;justify-content:center}
.ac-slot{display:flex;flex-direction:column;align-items:center;gap:4px}
.ac-slot span{display:block;width:48px;padding:6px 0;font-size:34px;font-weight:800;color:#fff;border-bottom:4px solid #4cc9f0}
.ac-slot.ac-qui span{color:#ffd34d;border-color:#ffd34d}
.ac-slot button{width:44px;height:30px;background:rgba(255,255,255,.1);color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:8px;cursor:pointer;font-size:14px}
.ac-aiuto{margin:8px 0 0;font:13px system-ui,sans-serif;color:#c7d6ea}
.ac-hs{margin:10px 0 6px;color:#4cc9f0;letter-spacing:.12em}
.ac-tab{margin:0 auto;border-collapse:collapse;font-size:16px}
.ac-tab td{padding:3px 12px;text-align:left}
.ac-tab td:nth-child(3){text-align:right;color:#ffd34d}
.ac-tab td:nth-child(4){color:#4cc9f0}
.ac-tab .ac-mio td{background:rgba(255,211,77,.18);color:#fff}
@media (prefers-reduced-motion:reduce){.ac-lamp{animation:none}}
`;
