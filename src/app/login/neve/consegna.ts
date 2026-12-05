/**
 * Mini gioco di Natale "L'ultima consegna della Vigilia" (easter egg: doppio clic su Fiocco nella pagina di accesso).
 * Arcade anni '90 a un solo tasto: Fiocco sul tetto del furgone raccoglie i pacchi per strada e li consegna alle porte.
 * 3 vite, livelli con una quota di consegne (STAGE CLEAR e bonus), SERIE di consegne che moltiplica i punti,
 * 1UP ogni 5.000 punti, GAME OVER e classifica con la sigla di 3 lettere (vedi /api/arcade).
 * Menu con opzioni (musica, effetti, vibrazione, scossa, righe CRT, suggerimenti, ritmo rilassato, tasto in più),
 * pausa, come si gioca, classifica. Musica ed effetti generati con Web Audio (./arcade/audio), vibrazione di
 * telefono e controller (./arcade/vibra), controller supportato (A = salta/consegna, Start = pausa).
 * Si scarica solo quando si apre (import dinamico da Neve.tsx): zero peso sulla pagina di accesso. Niente librerie né file.
 */
import { PUNTI_VITA, VITE_INIZIALI, VITE_MAX, bonusLivello, entraInClassifica, nomeLivello, quotaLivello, siglaPulita, siglaValida, voto, type Riga } from "@/domain/arcade";
import { creaAudio, type Effetto } from "./arcade/audio";
import { CHIAVE_OPZIONI, leggiOpzioni, nomeTasto, type Opzioni } from "./arcade/opzioni";
import { vibra, vibrazioneDisponibile, type Scossa } from "./arcade/vibra";

const ALTO = 360, SUOLO = 292, X = 70, LV = 104, AV = 46;
const CHIAVE_RECORD = "fleet:arcade-record";
export const CHIAVE_BERRETTO = "fleet:pupazzo-berretto";
const SERIE_MAX = 5, CAFFE_MS = 5000, BUFFER_MS = 130;
/** cielo di ogni livello: Via Emilia, centro, tangenziale, colli, bufera */
const CIELI: [string, string, string][] = [["#061a36", "#123e73", "#1d4f8c"], ["#120a2e", "#3a1f5c", "#6b3a75"], ["#04121f", "#0d3b4f", "#1f6b75"], ["#0a1a12", "#1d4a36", "#4f7f6a"], ["#1a1f2b", "#4a5468", "#9aa6b8"]];

type Ostacolo = { tipo: "cumulo" | "buca" | "velox" | "ztl"; x: number; fatto: boolean };
type Oggetto = { tipo: "pacco" | "prime" | "caffe"; x: number; y: number; preso: boolean };
type Porta = { x: number; servita: boolean; colore: string };
type Scritta = { x: number; y: number; testo: string; t0: number; colore: string; grande?: boolean };
type Lancio = { x0: number; y0: number; x1: number; y1: number; t0: number };
type Scintilla = { x: number; y: number; vx: number; vy: number; vita: number; colore: string; peso: number };
type Rett = { x: number; y: number; w: number; h: number };
type RigaTop = Riga & { voto?: string; livello?: number };

const tocca = (a: Rett, b: Rett) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const leggi = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const scrivi = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* niente */ } };
const cifre = (n: number, k = 6) => String(n).padStart(k, "0");

export function apriGioco(o: { ridotto: boolean; chiudi: () => void }): () => void {
  const ridotto = o.ridotto;
  const prima = document.activeElement as HTMLElement | null;
  const opz: Opzioni = leggiOpzioni(leggi(CHIAVE_OPZIONI), ridotto);
  const audio = creaAudio();
  audio.prepara(); audio.imposta(opz);
  const scuoti = (s: Scossa) => vibra(s, opz.vibrazione);
  const suono = (e: Effetto, k = 1) => audio.effetto(e, k);

  // ── finestra del gioco
  const stile = document.createElement("style");
  stile.textContent = STILE;
  const fin = document.createElement("div");
  fin.className = "ac";
  fin.setAttribute("role", "dialog"); fin.setAttribute("aria-modal", "true"); fin.setAttribute("aria-label", "Mini gioco: l'ultima consegna della Vigilia");
  const cv = document.createElement("canvas");
  cv.setAttribute("aria-hidden", "true"); cv.tabIndex = -1;
  const crt = document.createElement("div");
  crt.className = "ac-crt"; crt.setAttribute("aria-hidden", "true"); crt.hidden = !opz.crt;
  const esci = document.createElement("button");
  esci.type = "button"; esci.className = "ac-esci"; esci.textContent = "✕ Torna al login";
  const pausaBtn = document.createElement("button");
  pausaBtn.type = "button"; pausaBtn.className = "ac-pausa"; pausaBtn.textContent = "❚❚ Pausa"; pausaBtn.hidden = true;
  const pan = document.createElement("div");
  pan.className = "ac-pan";
  // per i lettori di schermo: cosa succede di importante (livello, vite, game over)
  const annuncio = document.createElement("div");
  annuncio.className = "ac-sr"; annuncio.setAttribute("role", "status");
  fin.append(cv, crt, esci, pausaBtn, pan, annuncio);
  document.head.appendChild(stile); document.body.appendChild(fin);
  const g = cv.getContext("2d")!;
  const annuncia = (s: string) => { annuncio.textContent = s; };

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
  type Fase = "intro" | "via" | "gioco" | "pausa" | "clear" | "gameover" | "fine";
  let fase: Fase = "intro", tg = 0, faseT0 = 0, dist = 0, vel = 0, ripresa = false;
  let ostacoli: Ostacolo[] = [], oggetti: Oggetto[] = [], porte: Porta[] = [], scritte: Scritta[] = [], lanci: Lancio[] = [], scintille: Scintilla[] = [];
  let prossimo = 0, prossimaPorta = 0, punti = 0, serie = 1, scorta = 0, pacchi = 0, consegne = 0, multe = 0, caffeFino = 0, immuneFino = 0, scossa = 0, lampo = 0, fermoFino = 0;
  let vite = VITE_INIZIALI, livello = 1, consegneLiv = 0, multeLiv = 0, prossimaVita = PUNTI_VITA, bonus = 0, record = Number(leggi(CHIAVE_RECORD)) || 0;
  const salto = { y: 0, vy: 0, t0: 0 };
  let tenuto = false, bufferFino = 0, qualita = 1, mediaMs = 16, rilassatoPartita = false;
  // codice Konami nel menu iniziale: Fiocco invincibile, ma la partita non va in classifica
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
  const inClassifica = () => !trucco && !rilassatoPartita;

  /** strada pulita per un livello che parte */
  function pulisciStrada() {
    ostacoli = []; oggetti = []; porte = []; scritte = []; lanci = [];
    prossimo = dist + 420; prossimaPorta = dist + 650;
    salto.y = 0; salto.vy = 0; tenuto = false; caffeFino = 0;
  }
  function nuovaPartita() {
    scintille = [];
    tg = 0; dist = 0; punti = 0; serie = 1; scorta = 1; pacchi = 0; consegne = 0; multe = 0; immuneFino = 0;
    vite = VITE_INIZIALI; livello = 1; consegneLiv = 0; multeLiv = 0; prossimaVita = PUNTI_VITA; rilassatoPartita = opz.rilassato;
    colora(); pulisciStrada();
    avviaConto(false);
    void prendiGettone();
  }
  function avviaConto(dopoPausa: boolean) {
    ripresa = dopoPausa; fase = "via"; faseT0 = performance.now(); ultimoBip = 4;
    pan.innerHTML = ""; pan.hidden = true; pausaBtn.hidden = false; menuIndietro = null;
    cv.focus({ preventScroll: true }); audio.abbassa(false);
    if (!dopoPausa) { audio.daCapo(livello); annuncia(`Livello ${livello}, ${nomeLivello(livello)}: ${quotaLivello(livello)} consegne da fare. Vite: ${vite}.`); }
  }

  function aggiungiPunti(v: number) {
    punti += v;
    // 1UP: una vita in più ogni 5.000 punti
    while (punti >= prossimaVita) {
      prossimaVita += PUNTI_VITA;
      if (vite < VITE_MAX) { vite++; scritte.push({ x: X + LV / 2, y: SUOLO - 160, testo: "1UP!", t0: tg, colore: "#3ddc84", grande: true }); suono("unoUp"); scuoti("unoUp"); annuncia(`Vita in più: ${vite} vite`); }
    }
  }
  const molt = () => serie * (tg < caffeFino ? 2 : 1);

  // ── un solo tasto: salta; davanti a una porta con lo zerbino acceso consegna. Tenuto premuto = salto più alto
  const inZona = () => porte.find((p) => !p.servita && Math.abs(p.x + 20 - (X + LV / 2)) < 48);
  function azione() {
    if (fase !== "gioco") return;
    const p = inZona();
    if (p && scorta > 0) {
      p.servita = true; scorta--; consegne++; consegneLiv++;
      const perfetta = Math.abs(p.x + 20 - (X + LV / 2)) < 16;
      const v = (perfetta ? 60 : 30) * molt();
      aggiungiPunti(v);
      lanci.push({ x0: X + LV * 0.5, y0: SUOLO - salto.y - AV - 20, x1: p.x + 20, y1: SUOLO - 50, t0: tg });
      scritte.push({ x: p.x + 20, y: SUOLO - 84, testo: perfetta ? `PERFETTA! +${v}` : `CONSEGNATO +${v}`, t0: tg, colore: "#ffd34d", grande: perfetta });
      coriandoli(p.x + 20, SUOLO - 60, perfetta ? 26 : 12);
      suono(perfetta ? "perfetta" : "consegna"); scuoti(perfetta ? "perfetta" : "consegna");
      serie = Math.min(SERIE_MAX, serie + 1);
      if (consegneLiv >= quotaLivello(livello)) stageClear();
      return;
    }
    if (p && scorta === 0) { scritte.push({ x: p.x + 20, y: SUOLO - 84, testo: "NIENTE PACCHI A BORDO!", t0: tg, colore: "#ff6b6b" }); suono("vuoto"); }
    if (salto.y <= 0.5) salta(); else bufferFino = tg + BUFFER_MS; // premuto un attimo prima di atterrare: salta appena tocca terra
  }
  function salta() { salto.vy = 10; salto.y = 0.6; salto.t0 = tg; bufferFino = 0; suono("salto"); scuoti("salto"); }
  const eSalto = (k: string) => k === " " || k === "Spacebar" || k === "ArrowUp" || k === "Enter" || k.toLowerCase() === opz.tasto.toLowerCase();

  // ── generazione della strada: a ogni livello più ostacoli, più vicini, e nuovi tipi
  const COLORI_PORTA = ["#c0392b", "#1d7a4b", "#7b2d8b", "#b5651d"];
  function genera() {
    const x = WL + 60;
    if (dist >= prossimaPorta) { porte.push({ x, servita: false, colore: COLORI_PORTA[porte.length % 4] }); prossimaPorta = dist + 520 + Math.random() * 380; prossimo = Math.max(prossimo, dist + 180); return; }
    if (dist < prossimo) return;
    const r = Math.random();
    if (r < Math.min(0.6, 0.26 + livello * 0.07)) {
      const tipi: Ostacolo["tipo"][] = livello === 1 ? ["cumulo", "buca"] : livello === 2 ? ["cumulo", "buca", "velox"] : ["cumulo", "buca", "velox", "ztl", "ztl", "velox"];
      const tipo = tipi[Math.floor(Math.random() * tipi.length)];
      ostacoli.push({ tipo, x, fatto: false });
      // un pacco sopra il cumulo: premia il salto
      if (tipo === "cumulo" && Math.random() < 0.5) oggetti.push({ tipo: "pacco", x: x + 10, y: SUOLO - 150, preso: false });
      // dal livello 4 a volte due ostacoli di fila
      if (livello >= 4 && Math.random() < 0.3) ostacoli.push({ tipo: Math.random() < 0.5 ? "buca" : "cumulo", x: x + 160 + vel * 10, fatto: false });
    } else if (r < 0.8) {
      const y = SUOLO - (Math.random() < 0.5 ? 72 : 125);
      for (let k = 0; k < 3; k++) oggetti.push({ tipo: "pacco", x: x + k * 34, y, preso: false });
    } else if (r < 0.93) oggetti.push({ tipo: "prime", x, y: SUOLO - 175 - Math.random() * 20, preso: false });
    else oggetti.push({ tipo: "caffe", x, y: SUOLO - 110, preso: false });
    prossimo = dist + Math.max(150, 250 - livello * 12) + vel * 18 + Math.random() * 150;
  }

  // ── hitbox (un po' più piccole del disegno: si perdona chi sfiora)
  const furgone = (): Rett => ({ x: X + 16, y: SUOLO - salto.y - AV + 8, w: LV - 32, h: AV - 8 });
  const fiocco = (): Rett => ({ x: X + LV * 0.38 + 2, y: SUOLO - salto.y - AV - 48, w: 22, h: 48 });
  const rettOst = (q: Ostacolo): Rett =>
    q.tipo === "cumulo" ? { x: q.x + 6, y: SUOLO - 20, w: 34, h: 20 } : q.tipo === "buca" ? { x: q.x + 10, y: SUOLO - 3, w: 26, h: 6 }
      : q.tipo === "velox" ? { x: q.x + 2, y: SUOLO - 42, w: 10, h: 42 } : { x: q.x, y: SUOLO - 32, w: 20, h: 32 };

  /** colpito: una vita in meno (con l'autovelox e la ZTL anche la multa); senza vite, GAME OVER */
  function colpito(q: Ostacolo) {
    q.fatto = true;
    if (tg < immuneFino) return;
    if (trucco) { scritte.push({ x: X + LV / 2, y: SUOLO - 120, testo: "★ INVINCIBILE ★", t0: tg, colore: "#ffd34d" }); immuneFino = tg + 600; return; }
    const multa = q.tipo === "velox" || q.tipo === "ztl";
    if (multa) { multe++; multeLiv++; }
    vite--; serie = 1; scorta = Math.max(0, scorta - 1); immuneFino = tg + 1600;
    if (opz.scossa) scossa = 12;
    lampo = 1; fermoFino = performance.now() + 90; // un attimo di fermo: il colpo si sente
    scritte.push({ x: X + LV / 2, y: SUOLO - 120, testo: multa ? "📸 MULTA! −1 VITA" : "OUCH! −1 VITA", t0: tg, colore: multa ? "#ff6b6b" : "#ffffff", grande: true });
    suono(multa ? "multa" : "colpo"); if (multa) suono("colpo"); scuoti(multa ? "multa" : "colpo");
    if (vite <= 0) { fase = "gameover"; faseT0 = performance.now(); pausaBtn.hidden = true; audio.ferma(); suono("gameover"); scuoti("gameover"); annuncia(`Game over. Punti ${punti}, livello ${livello}.`); }
    else annuncia(`${multa ? "Multa! " : ""}Colpito: restano ${vite} vite`);
  }

  /** quota di consegne fatta: STAGE CLEAR, bonus, fuochi, e si passa al livello dopo */
  function stageClear() {
    bonus = bonusLivello(livello, multeLiv, scorta);
    aggiungiPunti(bonus);
    fase = "clear"; faseT0 = performance.now(); pausaBtn.hidden = true;
    for (let i = 0; i < 4; i++) fuochi();
    audio.ferma(); suono("clear"); scuoti("clear");
    annuncia(`Livello ${livello} completato! Bonus ${bonus}.`);
  }
  function prossimoLivello() {
    livello++; consegneLiv = 0; multeLiv = 0; scorta = Math.max(scorta, 1);
    colora(); pulisciStrada(); avviaConto(false);
  }

  function aggiorna(dt: number, ms: number) {
    tg += ms;
    // più veloce a ogni livello (e un po' anche dentro il livello); il ritmo rilassato va più piano
    vel = Math.min(9.5, 3.8 + 0.55 * (livello - 1) + 0.12 * consegneLiv) * (rilassatoPartita || ridotto ? 0.8 : 1);
    const dx = vel * dt;
    dist += dx;
    for (const a of [ostacoli, oggetti, porte] as { x: number }[][]) for (const q of a) q.x -= dx;
    ostacoli = ostacoli.filter((q) => q.x > -80); oggetti = oggetti.filter((q) => q.x > -40 && !q.preso);
    // porta passata senza consegna con pacchi a bordo: la serie si azzera
    for (const p of porte) if (!p.servita && p.x + 20 < X - 10) { p.servita = true; if (scorta > 0) { if (serie > 1) scritte.push({ x: X + 30, y: SUOLO - 110, testo: "PORTA SALTATA: SERIE ×1", t0: tg, colore: "#9fb3d1" }); serie = 1; } }
    porte = porte.filter((p) => p.x > -140);
    genera();
    // salto: tenendo premuto si sale più in alto; all'atterraggio, se avevi premuto un attimo prima, risalta
    if (salto.y > 0) {
      const gr = tenuto && salto.vy > 0 && tg - salto.t0 < 220 ? 0.3 : 0.55;
      salto.vy -= gr * dt; salto.y += salto.vy * dt;
      if (salto.y <= 0) {
        salto.y = 0; salto.vy = 0;
        polvere();
        if (tg < bufferFino) salta();
      }
    }
    const fu = furgone(), fi = fiocco();
    for (const q of ostacoli) if (!q.fatto && fase === "gioco") { const r = rettOst(q); if (tocca(r, fu) || tocca(r, fi)) colpito(q); }
    for (const q of oggetti) {
      if (q.preso || !(tocca({ x: q.x - 2, y: q.y - 2, w: 22, h: 20 }, fu) || tocca({ x: q.x - 2, y: q.y - 2, w: 22, h: 20 }, fi))) continue;
      q.preso = true;
      if (q.tipo === "caffe") { caffeFino = tg + CAFFE_MS; scritte.push({ x: q.x, y: q.y - 10, testo: "☕ PUNTI ×2", t0: tg, colore: "#ffd34d", grande: true }); suono("caffe"); scuoti("pacco"); continue; }
      const prime = q.tipo === "prime";
      const v = (prime ? 50 : 10) * molt();
      aggiungiPunti(v); pacchi += prime ? 3 : 1; scorta = Math.min(9, scorta + (prime ? 2 : 1));
      scritte.push({ x: q.x, y: q.y - 8, testo: prime ? `PRIME +${v}` : `+${v}`, t0: tg, colore: prime ? "#4cc9f0" : "#ffffff" });
      suono(prime ? "prime" : "pacco", 1 + (serie - 1) * 0.06); scuoti("pacco");
    }
    scritte = scritte.filter((s) => tg - s.t0 < 1200); lanci = lanci.filter((l) => tg - l.t0 < 450);
  }

  // ── effetti: polvere, coriandoli, fuochi (niente con "riduci animazioni")
  function polvere() { if (ridotto) return; for (let i = 0; i < 6; i++) scintille.push({ x: X + 20 + Math.random() * (LV - 40), y: SUOLO - 2, vx: (Math.random() - 0.7) * 2, vy: -Math.random() * 1.2, vita: 0.6, colore: "#e8eef7", peso: 0.05 }); }
  function coriandoli(x: number, y: number, n: number) { if (ridotto) return; const c = ["#ffd34d", "#4cc9f0", "#ff4d5e", "#3ddc84", "#f72585"]; for (let i = 0; i < n; i++) scintille.push({ x, y, vx: (Math.random() - 0.5) * 5, vy: -2 - Math.random() * 3, vita: 1, colore: c[i % 5], peso: 0.12 }); }
  function fuochi() {
    if (ridotto || scintille.length > 300) return;
    const x = 80 + Math.random() * (WL - 160), y = 50 + Math.random() * 100, c = ["#ffd34d", "#4cc9f0", "#ff4d5e", "#3ddc84", "#f72585"][Math.floor(Math.random() * 5)];
    for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283; scintille.push({ x, y, vx: Math.cos(a) * (1 + Math.random() * 2), vy: Math.sin(a) * (1 + Math.random() * 2), vita: 1, colore: c, peso: 0.04 }); }
  }

  // ── disegno
  function disegna(t: number) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = CIELI[(livello - 1) % CIELI.length][0]; g.fillRect(0, 0, cv.width, cv.height);
    const sx = scossa ? (Math.random() - 0.5) * scossa : 0, sy = scossa ? (Math.random() - 0.5) * scossa * 0.5 : 0;
    g.setTransform(dpr * sc, 0, 0, dpr * sc, sx * dpr, (oy + sy) * dpr);
    g.fillStyle = cielo!; g.fillRect(0, 0, WL, ALTO);
    g.fillStyle = "#fff";
    for (const [a, b, c] of stelle) { g.globalAlpha = c * 0.8; g.fillRect(a * WL, b * ALTO, 1.4, 1.4); }
    // la luna, lontana dall'HUD (vite in alto a destra, serie al centro)
    const lx = WL * 0.74, ly = 118;
    g.globalAlpha = 1; g.fillStyle = "#f4f1de"; g.beginPath(); g.arc(lx, ly, 20, 0, 6.283); g.fill();
    g.fillStyle = CIELI[(livello - 1) % CIELI.length][1]; g.beginPath(); g.arc(lx + 9, ly - 6, 18, 0, 6.283); g.fill();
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
      // zerbino che si illumina quando sei nel punto giusto (e il campanello che oscilla)
      const z = !p.servita && Math.abs(p.x + 20 - (X + LV / 2)) < 48;
      g.fillStyle = z ? (scorta > 0 ? "#ffd34d" : "#ff6b6b") : "#6b4423"; g.fillRect(p.x - 4, SUOLO - 3, 48, 4);
      if (!p.servita) { g.font = "16px system-ui, sans-serif"; g.textAlign = "center"; g.save(); g.translate(p.x + 20, SUOLO - 150); g.rotate(z ? Math.sin(t / 60) * 0.4 : 0); g.fillText("🔔", 0, 0); g.restore(); }
    }
    // strada (fino in fondo allo schermo sul telefono in verticale)
    g.fillStyle = "#e8eef7"; g.fillRect(0, SUOLO - 4, WL, 6);
    g.fillStyle = "#1c2433"; g.fillRect(0, SUOLO + 2, WL, ALTO - SUOLO + oy / sc + 2);
    g.fillStyle = "#f4f1de"; const off2 = dist % 60;
    for (let x = -off2; x < WL; x += 60) g.fillRect(x, SUOLO + 34, 30, 3);
    if (H > W * 1.2) { g.fillStyle = "#9fb3d1"; g.font = "12px system-ui, sans-serif"; g.textAlign = "center"; g.fillText("📱 Gira il telefono per vederlo più grande", WL / 2, ALTO + Math.min(60, oy / sc / 2)); }
    for (const q of ostacoli) disegnaOstacolo(q, t);
    for (const q of oggetti) {
      if (q.tipo === "caffe") { g.fillStyle = "#fff"; g.fillRect(q.x + 2, q.y + 2, 13, 14); g.fillStyle = "#6b4423"; g.fillRect(q.x + 2, q.y + 2, 13, 4); g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.arc(q.x + 16, q.y + 9, 4, -1.4, 1.4); g.stroke(); g.fillStyle = "#ffd34d"; g.font = "bold 9px ui-monospace, monospace"; g.textAlign = "center"; g.fillText("×2", q.x + 9, q.y - 3); continue; }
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
      if (fase !== "pausa") { f.y += 0.6 + f.r * 0.3; f.x -= vel * (bufera ? 0.6 : 0.25) + 0.2; }
      if (f.y > ALTO) { f.y = -4; f.x = Math.random() * WL; } if (f.x < -4) f.x = WL + 4;
      g.globalAlpha = 0.8; g.beginPath(); g.arc(f.x, f.y, f.r, 0, 6.283); g.fill();
    }
    g.globalAlpha = 1;
    for (const s of scintille) { g.globalAlpha = Math.max(0, s.vita); g.fillStyle = s.colore; g.fillRect(s.x, s.y, 2.6, 2.6); }
    g.globalAlpha = 1;
    if (opz.aiuti && livello === 1 && fase === "gioco") suggerimenti(t);
    for (const s of scritte) {
      const u = (tg - s.t0) / 1200;
      g.globalAlpha = Math.min(1, 2 - u * 2); g.textAlign = "center"; g.font = `bold ${s.grande ? 17 : 13}px ui-monospace, monospace`;
      g.fillStyle = "rgba(0,0,0,.6)"; g.fillText(s.testo, s.x + 1.5, s.y - u * 30 + 1.5); g.fillStyle = s.colore; g.fillText(s.testo, s.x, s.y - u * 30);
    }
    g.globalAlpha = 1;
    if (lampo > 0) { g.fillStyle = `rgba(255,255,255,${lampo * 0.45})`; g.fillRect(0, 0, WL, ALTO); }
    hud(t);
  }

  /** livello 1 con i suggerimenti accesi: dice cosa fare nel momento giusto */
  function suggerimenti(t: number) {
    const fumetto = (s: string, x: number, y: number, c = "#ffd34d") => {
      g.font = "bold 13px ui-monospace, monospace"; const w = g.measureText(s).width + 16;
      const cx = Math.max(w / 2 + 6, Math.min(WL - w / 2 - 6, x));
      g.fillStyle = "rgba(6,26,54,.88)"; g.fillRect(cx - w / 2, y - 16, w, 22); g.strokeStyle = c; g.lineWidth = 1.5; g.strokeRect(cx - w / 2, y - 16, w, 22);
      g.fillStyle = c; g.textAlign = "center"; g.fillText(s, cx, y);
    };
    g.globalAlpha = 0.85 + Math.sin(t / 120) * 0.15;
    const p = porte.find((q) => !q.servita && q.x + 20 - (X + LV / 2) < 160 && q.x + 20 > X);
    const q = ostacoli.find((o2) => !o2.fatto && o2.x > X + LV - 10 && o2.x < X + LV + 150);
    const alto = oggetti.find((o2) => !o2.preso && o2.y < SUOLO - 160 && o2.x > X + LV && o2.x < X + LV + 170);
    if (p && inZona()) fumetto(scorta > 0 ? "PREMI ORA: CONSEGNA!" : "NIENTE PACCHI: RACCOGLILI!", p.x + 20, SUOLO - 180, scorta > 0 ? "#ffd34d" : "#ff6b6b");
    else if (p && scorta > 0) fumetto("PORTA IN ARRIVO: PREMI SULLO ZERBINO", p.x + 20, SUOLO - 180, "#4cc9f0");
    else if (q) fumetto("SALTA! ⬆", q.x + 10, SUOLO - 70);
    else if (alto) fumetto("TIENI PREMUTO = SALTO ALTO", alto.x + 9, alto.y - 14, "#4cc9f0");
    g.globalAlpha = 1;
  }

  function disegnaOstacolo(q: Ostacolo, t: number) {
    if (q.tipo === "cumulo") { g.fillStyle = "#f4f8fd"; g.beginPath(); g.moveTo(q.x, SUOLO); g.quadraticCurveTo(q.x + 10, SUOLO - 30, q.x + 23, SUOLO - 24); g.quadraticCurveTo(q.x + 38, SUOLO - 30, q.x + 46, SUOLO); g.fill(); return; }
    if (q.tipo === "buca") { g.fillStyle = "#05080f"; g.beginPath(); g.ellipse(q.x + 23, SUOLO + 4, 20, 5, 0, 0, 6.283); g.fill(); g.strokeStyle = "#ffd34d"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(q.x + 2, SUOLO - 8); g.lineTo(q.x + 2, SUOLO); g.moveTo(q.x + 44, SUOLO - 8); g.lineTo(q.x + 44, SUOLO); g.stroke(); return; }
    if (q.tipo === "velox") {
      g.fillStyle = "#8a95a5"; g.fillRect(q.x + 5, SUOLO - 42, 4, 42);
      g.fillStyle = "#f4f1de"; g.fillRect(q.x, SUOLO - 50, 14, 16); g.fillStyle = "#1c2433"; g.fillRect(q.x + 3, SUOLO - 46, 8, 8);
      if (!q.fatto && Math.floor(t / 300) % 2) { g.fillStyle = "#ff6b6b"; g.beginPath(); g.arc(q.x + 7, SUOLO - 53, 2.5, 0, 6.283); g.fill(); }
      return;
    }
    // sbarra del varco ZTL con la telecamera: si salta
    g.fillStyle = "#5b6778"; g.fillRect(q.x + 14, SUOLO - 52, 5, 52);
    g.fillStyle = "#f4f1de"; g.fillRect(q.x + 8, SUOLO - 62, 16, 11); g.fillStyle = "#1c2433"; g.fillRect(q.x + 11, SUOLO - 59, 6, 5);
    g.fillStyle = "#c0392b"; g.font = "bold 8px ui-monospace, monospace"; g.textAlign = "center"; g.fillText("ZTL", q.x + 16, SUOLO - 66);
    for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? "#fff" : "#c0392b"; g.fillRect(q.x - 6 + k * 7, SUOLO - 32, 7, 6); }
  }

  /** Fiocco piccolo (anche per le vite nell'HUD) */
  function pupazzetto(fx: number, base: number, k: number, t: number, braccio: boolean) {
    const r0 = 11, r1 = 8, r2 = 6.5;
    const c0 = base - r0 * k, c1 = c0 - (r0 + r1 * 0.8) * k, c2 = c1 - (r1 + r2 * 0.8) * k;
    g.fillStyle = "#fff";
    for (const [cy, r] of [[c0, r0 * k], [c1, r1 * k], [c2, r2 * k]] as const) { g.beginPath(); g.arc(fx, cy, r, 0, 6.283); g.fill(); }
    g.fillStyle = "#c0392b"; g.fillRect(fx - 6 * k, c2 + r2 * k - 1, 12 * k, 2.6 * k);
    g.fillStyle = "#1f2937"; g.fillRect(fx + 1 * k, c2 - 2 * k, 1.8 * k, 1.8 * k); g.fillRect(fx + 4 * k, c2 - 2 * k, 1.8 * k, 1.8 * k);
    g.fillStyle = "#f08a24"; g.beginPath(); g.moveTo(fx + 4 * k, c2); g.lineTo(fx + 11 * k, c2 + 1 * k); g.lineTo(fx + 4 * k, c2 + 2 * k); g.fill();
    if (braccio) { g.strokeStyle = "#6b4423"; g.lineWidth = 1.6; g.beginPath(); g.moveTo(fx - r1, c1); g.lineTo(fx - r1 - 9, c1 - 6 - Math.sin(t / 120) * 3); g.stroke(); }
    if (leggi(CHIAVE_BERRETTO) === "1") { g.fillStyle = "#123e73"; g.beginPath(); g.arc(fx, c2 - r2 * k + 1, 6.5 * k, Math.PI, 0); g.fill(); g.fillRect(fx, c2 - r2 * k, 10 * k, 2.2 * k); }
    else { g.fillStyle = "#1f2937"; g.fillRect(fx - 7 * k, c2 - r2 * k - 1, 14 * k, 2 * k); g.fillRect(fx - 4.5 * k, c2 - r2 * k - 9 * k, 9 * k, 8 * k); }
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
    pupazzetto(X + LV * 0.38 + 13, y0 - AV, 1, t, true);
    // pacchi a bordo, sul tetto: si vede quanti ne hai
    g.fillStyle = "#c8975a";
    for (let i = 0; i < Math.min(scorta, 9); i++) g.fillRect(X + 4 + (i % 3) * 11, y0 - AV - 9 - Math.floor(i / 3) * 9, 10, 8);
    g.globalAlpha = 1;
  }

  /** testo grande con l'ombra rossa, come sui cabinati */
  function titolo(s: string, y: number, px: number, colore = "#ffd34d") {
    g.textAlign = "center"; g.font = `900 ${px}px ui-monospace, monospace`;
    g.fillStyle = "#c0392b"; g.fillText(s, WL / 2 + 3, y + 3);
    g.fillStyle = colore; g.fillText(s, WL / 2, y);
  }
  function hud(t: number) {
    if (fase === "intro" || fase === "fine") return;
    // punteggi
    g.textAlign = "left"; g.font = "bold 14px ui-monospace, monospace";
    g.fillStyle = "#ff6b6b"; g.fillText("1UP", 14, 22); g.fillStyle = "#fff"; g.fillText(cifre(punti), 50, 22);
    g.fillStyle = "#ff6b6b"; g.fillText("HI", 130, 22); g.fillStyle = "#ffd34d"; g.fillText(cifre(hiScore()), 152, 22);
    // livello e quota di consegne con la barra
    const q = quotaLivello(livello), fatte = Math.min(consegneLiv, q);
    g.fillStyle = "#4cc9f0"; g.fillText(`LV ${livello}`, 14, 44); g.fillStyle = "#dbe7f5"; g.font = "bold 11px ui-monospace, monospace"; g.fillText(nomeLivello(livello), 60, 44);
    g.fillStyle = "rgba(255,255,255,.15)"; g.fillRect(14, 52, 150, 8); g.fillStyle = "#3ddc84"; g.fillRect(14, 52, 150 * fatte / q, 8);
    g.fillStyle = "#fff"; g.font = "bold 11px ui-monospace, monospace"; g.fillText(`🔔 CONSEGNE ${fatte}/${q}`, 170, 60);
    g.fillText(`📦 A BORDO ${scorta}/9${multe ? `   📸 MULTE ${multe}` : ""}`, 14, 78);
    if (rilassatoPartita) { g.fillStyle = "#9fb3d1"; g.fillText("RITMO RILASSATO · FUORI CLASSIFICA", 14, 94); }
    // vite in alto a destra (sotto i pulsanti)
    g.textAlign = "right"; g.font = "bold 11px ui-monospace, monospace"; g.fillStyle = "#dbe7f5"; g.fillText("VITE", WL - 14, 52);
    for (let i = 0; i < vite; i++) pupazzetto(WL - 22 - i * 20, 100, 0.6, t, false);
    // serie: il moltiplicatore, al centro
    const cx = WL / 2;
    g.textAlign = "center"; g.font = `900 ${serie > 1 ? 17 : 14}px ui-monospace, monospace`; g.fillStyle = serie > 1 ? "#4cc9f0" : "rgba(255,255,255,.5)";
    g.fillText(`SERIE ×${serie}`, cx, 24);
    for (let i = 0; i < SERIE_MAX; i++) { g.fillStyle = i < serie ? "#4cc9f0" : "rgba(255,255,255,.18)"; g.fillRect(cx - 44 + i * 18, 31, 14, 5); }
    if (tg < caffeFino) { g.fillStyle = "#ffd34d"; g.font = "bold 12px ui-monospace, monospace"; g.fillText(`☕ PUNTI ×2 · ${Math.ceil((caffeFino - tg) / 1000)}s`, cx, 52); }
    if (fase === "via") {
      const n = 3 - Math.floor((t - faseT0) / 700);
      if (ripresa) titolo("PRONTI?", ALTO / 2 - 40, 28, "#4cc9f0");
      else {
        titolo(`LIVELLO ${livello}`, ALTO / 2 - 62, 26, "#4cc9f0");
        g.fillStyle = "#fff"; g.font = "bold 13px ui-monospace, monospace"; g.textAlign = "center"; g.fillText(nomeLivello(livello), WL / 2, ALTO / 2 - 40);
        g.fillText(`Consegne da fare: ${q}`, WL / 2, ALTO / 2 - 22);
      }
      titolo(n > 0 ? String(n) : "VIA!", ALTO / 2 + 18, 40);
    }
    if (fase === "clear") {
      titolo("STAGE CLEAR!", ALTO / 2 - 50, 32);
      g.fillStyle = "#fff"; g.font = "bold 13px ui-monospace, monospace"; g.textAlign = "center";
      g.fillText(`BONUS LIVELLO    ${cifre(1000 * livello, 5)}`, WL / 2, ALTO / 2 - 20);
      g.fillText(multeLiv === 0 ? "NESSUNA MULTA    00500" : `MULTE ${multeLiv}          00000`, WL / 2, ALTO / 2);
      g.fillText(`PACCHI A BORDO   ${cifre(20 * scorta, 5)}`, WL / 2, ALTO / 2 + 20);
      g.fillStyle = "#ffd34d"; g.fillText(`TOTALE          +${cifre(bonus, 5)}`, WL / 2, ALTO / 2 + 44);
    }
    if (fase === "gameover") titolo("GAME OVER", ALTO / 2 - 20, 40, "#ff6b6b");
  }

  // ── menu (pannello HTML): iniziale, pausa, opzioni, come si gioca, classifica, fine partita
  let menuIndietro: (() => void) | null = null;
  const schermata = (html: string, indietro: (() => void) | null) => {
    pan.hidden = false; pan.innerHTML = html; menuIndietro = indietro;
    (pan.querySelector<HTMLElement>("[data-primo]") ?? pan.querySelector<HTMLElement>("button"))?.focus();
  };
  const tastoMenu = (az: string, testo: string, primo = false) => `<button type="button" class="ac-m" data-az="${az}"${primo ? " data-primo" : ""}>${testo}</button>`;
  pan.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("[data-az]");
    if (!b) return;
    audio.prepara(); suono("scegli"); scuoti("menu");
    const az = b.dataset.az!;
    if (az === "gioca" || az === "ricomincia") nuovaPartita();
    else if (az === "riprendi") riprendi();
    else if (az === "opzioni") menuOpzioni(fase === "pausa" ? menuPausa : intro);
    else if (az === "aiuto") menuAiuto(fase === "pausa" ? menuPausa : intro);
    else if (az === "classifica") menuClassifica(intro);
    else if (az === "esci") chiudi();
    else if (az === "indietro") menuIndietro?.();
    else if (az.startsWith("o:")) cambiaOpzione(az.slice(2), b);
  });
  pan.addEventListener("input", (e) => {
    const i = e.target as HTMLInputElement;
    if (i.dataset.vol === "musica") opz.volMusica = Number(i.value) / 10;
    else if (i.dataset.vol === "effetti") { opz.volEffetti = Number(i.value) / 10; audio.imposta(opz); suono("pacco"); }
    salvaOpzioni();
  });

  function intro() {
    fase = "intro"; pausaBtn.hidden = true; audio.abbassa(false);
    schermata(`
      <h2 class="ac-tit">L'ULTIMA CONSEGNA<br>DELLA VIGILIA</h2>
      <p class="ac-sub">Raccogli i pacchi per strada e consegnali alle porte. Ogni livello ha la sua quota di consegne. Hai 3 vite.</p>
      <p class="ac-hi">HI-SCORE ${top[0] ? `${top[0].sigla} ${cifre(top[0].punti)}` : "------"}${record ? ` · TUO RECORD ${cifre(record)}` : ""}</p>
      ${trucco ? `<p class="ac-trucco">★ TRUCCO ATTIVO: FIOCCO INVINCIBILE (niente classifica) ★</p>` : ""}
      <div class="ac-menu">${tastoMenu("gioca", "▶ GIOCA", true)}${tastoMenu("aiuto", "❓ COME SI GIOCA")}${tastoMenu("opzioni", "⚙ OPZIONI")}${tastoMenu("classifica", "🏆 CLASSIFICA")}</div>
      <p class="ac-aiuto">Frecce per scegliere, Invio per confermare · controller: croce e A</p>`, null);
  }
  function menuPausa() {
    schermata(`<h2 class="ac-tit">PAUSA</h2>
      <p class="ac-sub">LV ${livello} · ${cifre(punti)} punti · ${vite} ${vite === 1 ? "vita" : "vite"}</p>
      <div class="ac-menu">${tastoMenu("riprendi", "▶ RIPRENDI", true)}${tastoMenu("aiuto", "❓ COME SI GIOCA")}${tastoMenu("opzioni", "⚙ OPZIONI")}${tastoMenu("ricomincia", "↻ RICOMINCIA")}${tastoMenu("esci", "✕ ESCI AL LOGIN")}</div>`, riprendi);
  }
  function pausa() {
    if (fase !== "gioco" && fase !== "via") return;
    fase = "pausa"; tenuto = false; pausaBtn.hidden = true; audio.abbassa(true); menuPausa(); annuncia("Pausa");
  }
  function riprendi() { if (fase === "pausa") avviaConto(true); }

  const onOff = (v: boolean) => (v ? "ON" : "OFF");
  let aspettoTasto = false;
  function menuOpzioni(indietro: () => void) {
    const vib = vibrazioneDisponibile();
    const riga = (et: string, ctrl: string, nota = "") => `<div class="ac-riga"><span>${et}${nota ? `<small>${nota}</small>` : ""}</span>${ctrl}</div>`;
    const tog = (k: string, v: boolean, et: string) => `<button type="button" class="ac-tog" data-az="o:${k}" aria-pressed="${v}" aria-label="${et}">${onOff(v)}</button>`;
    schermata(`<h2 class="ac-tit">OPZIONI</h2><div class="ac-opz">
      ${riga("Musica", `<span class="ac-ctrl">${tog("musica", opz.musica, "Musica")}<input type="range" min="0" max="10" value="${Math.round(opz.volMusica * 10)}" data-vol="musica" aria-label="Volume musica"></span>`)}
      ${riga("Effetti sonori", `<span class="ac-ctrl">${tog("effetti", opz.effetti, "Effetti sonori")}<input type="range" min="0" max="10" value="${Math.round(opz.volEffetti * 10)}" data-vol="effetti" aria-label="Volume effetti"></span>`)}
      ${riga("Vibrazione", `<button type="button" class="ac-tog" data-az="o:vibrazione" aria-label="Vibrazione: ${opz.vibrazione}">${opz.vibrazione.toUpperCase()}</button>`, vib ? "telefono Android e controller" : "non disponibile su questo dispositivo")}
      ${riga("Scossa dello schermo", tog("scossa", opz.scossa, "Scossa dello schermo"))}
      ${riga("Righe da vecchio monitor", tog("crt", opz.crt, "Righe da vecchio monitor"))}
      ${riga("Suggerimenti nel livello 1", tog("aiuti", opz.aiuti, "Suggerimenti nel livello 1"))}
      ${riga("Ritmo rilassato", tog("rilassato", opz.rilassato, "Ritmo rilassato"), "più lento, fuori classifica")}
      ${riga("Tasto in più per saltare", `<button type="button" class="ac-tog" data-az="o:tasto" aria-label="Tasto in più per saltare: ${nomeTasto(opz.tasto)}. Premi per cambiarlo">${nomeTasto(opz.tasto)}</button>`, "Spazio, ↑ e Invio vanno sempre")}
      </div><div class="ac-menu">${tastoMenu("indietro", "← INDIETRO", true)}</div>`, indietro);
  }
  function salvaOpzioni() { scrivi(CHIAVE_OPZIONI, JSON.stringify(opz)); audio.imposta(opz); crt.hidden = !opz.crt; }
  function cambiaOpzione(k: string, b: HTMLElement) {
    if (k === "vibrazione") { opz.vibrazione = opz.vibrazione === "off" ? "leggera" : opz.vibrazione === "leggera" ? "forte" : "off"; b.textContent = opz.vibrazione.toUpperCase(); b.setAttribute("aria-label", `Vibrazione: ${opz.vibrazione}`); salvaOpzioni(); scuoti("colpo"); return; }
    if (k === "tasto") { aspettoTasto = true; b.textContent = "Premi un tasto…"; return; }
    const kk = k as "musica" | "effetti" | "scossa" | "crt" | "aiuti" | "rilassato";
    opz[kk] = !opz[kk];
    b.textContent = onOff(opz[kk]); b.setAttribute("aria-pressed", String(opz[kk]));
    salvaOpzioni();
    if (kk === "musica" && opz.musica) audio.daCapo(livello);
  }
  function menuAiuto(indietro: () => void) {
    schermata(`<h2 class="ac-tit">COME SI GIOCA</h2><div class="ac-help">
      <p><b>Un solo tasto</b>: Spazio (o ↑, Invio, il tasto scelto nelle opzioni, un tocco sullo schermo, A sul controller).<br>Serve a <b>saltare</b>; tienilo premuto per saltare più in alto. Davanti a una porta serve a <b>consegnare</b>.</p>
      <ol>
        <li><b>Raccogli i pacchi 📦</b> lungo la strada, anche saltando: li vedi sul tetto del furgone (al massimo 9).</li>
        <li><b>Consegna</b>: quando arriva una porta con il campanello 🔔 e lo zerbino diventa giallo, premi. Al centro dello zerbino è <b>PERFETTA</b> (punti doppi). Zerbino rosso = non hai pacchi.</li>
        <li><b>Fai la quota</b> del livello (la barra verde in alto): STAGE CLEAR, bonus e livello dopo, più veloce.</li>
      </ol>
      <p><b>SERIE ×1…×5</b>: ogni consegna di fila alza il moltiplicatore, che vale per <b>tutti</b> i punti (pacchi e consegne). Se ti colpiscono o salti una porta con pacchi a bordo, torna a ×1.</p>
      <p><b>Ostacoli</b> (si saltano): cumulo di neve, buca, autovelox 📸, sbarra ZTL 📸. Se li prendi perdi una vita e un pacco; autovelox e ZTL danno anche la multa. Senza vite: GAME OVER.</p>
      <p><b>Bonus</b>: <span class="ac-prime">Prime</span> = 50 punti e 2 pacchi · ☕ caffè = punti ×2 per 5 secondi · una vita in più ogni ${PUNTI_VITA.toLocaleString("it-IT")} punti (massimo ${VITE_MAX}).</p>
      <p><b>Fine livello</b>: 1.000 × livello, +500 se nessuna multa, +20 per ogni pacco rimasto a bordo.</p>
      <p><b>Pausa</b>: P o Esc (Start sul controller).</p>
      </div><div class="ac-menu">${tastoMenu("indietro", "← INDIETRO", true)}</div>`, indietro);
  }
  const tabellaTop = (mio: number | null) => (top.length ? top.map((r, i) => `<tr class="${mio === i + 1 ? "ac-mio" : ""}"><td>${i + 1}°</td><td>${r.sigla}</td><td>${cifre(r.punti)}</td><td>LV ${r.livello ?? 1}</td></tr>`).join("") : `<tr><td colspan="4">Ancora nessuno: sii il primo!</td></tr>`);
  function menuClassifica(indietro: () => void) {
    schermata(`<h2 class="ac-tit">HIGH SCORES</h2><table class="ac-tab"><tbody>${tabellaTop(null)}</tbody></table>
      <p class="ac-aiuto">I 10 migliori della stagione · tuo record su questo computer: ${cifre(record)}</p>
      <div class="ac-menu">${tastoMenu("indietro", "← INDIETRO", true)}</div>`, indietro);
  }

  // ── fine partita: risultati, sigla arcade, classifica
  const sigla = { attiva: false, lettere: ["A", "A", "A"], pos: 0 };
  function fine() {
    fase = "fine"; pausaBtn.hidden = true;
    const v = voto(livello);
    if (v === "Top DSP" && inClassifica()) scrivi(CHIAVE_BERRETTO, "1");
    const nuovoRecord = punti > record && inClassifica();
    if (nuovoRecord) { record = punti; scrivi(CHIAVE_RECORD, String(punti)); }
    schermata(`
      <h2 class="ac-tit ac-rosso">GAME OVER</h2>
      <div class="ac-stat"><div><b>${punti}</b><span>punti</span></div><div><b>${livello}</b><span>livello</span></div><div><b>${consegne}</b><span>consegne</span></div><div><b>${pacchi}</b><span>pacchi</span></div><div><b>${multe}</b><span>multe</span></div></div>
      <p class="ac-voto">Voto: <b>${v}</b>${nuovoRecord ? " · nuovo record su questo computer!" : ""}</p>
      ${v === "Top DSP" && inClassifica() ? `<p class="ac-premio">🎁 Fiocco ha guadagnato il berretto da corriere!</p>` : ""}
      <div class="ac-dopo"></div>`, intro);
    const dopo = pan.querySelector<HTMLDivElement>(".ac-dopo")!;
    if (gettone && inClassifica() && entraInClassifica(top, punti)) chiediSigla(dopo);
    else mostraClassifica(dopo, null, trucco ? "Partita con il trucco: niente classifica." : rilassatoPartita ? "Ritmo rilassato: niente classifica." : gettone ? null : "Classifica non raggiungibile: vale il record di questo computer.");
  }
  function chiediSigla(dove: HTMLElement) {
    sigla.attiva = true; sigla.pos = 0; menuIndietro = null;
    dove.innerHTML = `<p class="ac-lamp">NUOVO HIGH SCORE! INSERISCI LE TUE INIZIALI</p>
      <div class="ac-sigla">${[0, 1, 2].map((i) => `<div class="ac-slot" data-i="${i}"><button type="button" data-d="1" aria-label="Lettera ${i + 1} su">▲</button><span>${sigla.lettere[i]}</span><button type="button" data-d="-1" aria-label="Lettera ${i + 1} giù">▼</button></div>`).join("")}</div>
      <p class="ac-aiuto">Scrivi 3 lettere o usa ▲▼ e ◀▶, poi Invio</p>
      <div class="ac-menu"><button type="button" class="ac-m ac-ok">OK</button></div>`;
    dove.querySelectorAll<HTMLButtonElement>(".ac-slot button").forEach((b) => b.addEventListener("click", () => { sigla.pos = Number(b.closest<HTMLElement>(".ac-slot")!.dataset.i); cambiaLettera(Number(b.dataset.d)); }));
    dove.querySelector<HTMLButtonElement>(".ac-ok")!.addEventListener("click", () => void confermaSigla(dove));
    disegnaSigla(); dove.querySelector<HTMLButtonElement>(".ac-ok")!.focus();
  }
  const ALFA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  function cambiaLettera(d: number) { const i = ALFA.indexOf(sigla.lettere[sigla.pos]); sigla.lettere[sigla.pos] = ALFA[(i + d + 26) % 26]; disegnaSigla(); suono("menu"); }
  function disegnaSigla() {
    pan.querySelectorAll<HTMLElement>(".ac-slot").forEach((s, i) => { s.querySelector("span")!.textContent = sigla.lettere[i]; s.classList.toggle("ac-qui", i === sigla.pos); });
  }
  function tastoSigla(e: KeyboardEvent) {
    const l = siglaPulita(e.key);
    if (l.length === 1 && e.key.length === 1) { e.preventDefault(); sigla.lettere[sigla.pos] = l; sigla.pos = Math.min(2, sigla.pos + 1); disegnaSigla(); suono("menu"); return; }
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
    sigla.attiva = false; suono("scegli");
    dove.innerHTML = `<p class="ac-aiuto">Salvo…</p>`;
    try {
      const r = await fetch("/api/arcade", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sigla: s, punti, pacchi, consegne, multe, livello, gettone }) });
      const j = await r.json();
      if (r.ok) { top = j.top; mostraClassifica(dove, j.posizione || null, null); }
      else mostraClassifica(dove, null, j.errore ? `Non salvato: ${j.errore}.` : "Non salvato.");
    } catch { mostraClassifica(dove, null, "Classifica non raggiungibile: vale il record di questo computer."); }
  }
  function mostraClassifica(dove: HTMLElement, mio: number | null, nota: string | null) {
    menuIndietro = intro;
    dove.innerHTML = `<h3 class="ac-hs">HIGH SCORES</h3><table class="ac-tab"><tbody>${tabellaTop(mio)}</tbody></table>
      ${nota ? `<p class="ac-aiuto">${nota} Record qui: ${cifre(record)}</p>` : ""}
      <div class="ac-menu">${tastoMenu("ricomincia", "▶ NUOVA PARTITA", true)}${tastoMenu("esci", "✕ TORNA AL LOGIN")}</div>`;
    dove.querySelector<HTMLElement>("[data-primo]")?.focus();
  }

  // ── tastiera
  /** il tab resta dentro la finestra del gioco; frecce su/giù per muoversi nei menu */
  const focusabili = () => [...fin.querySelectorAll<HTMLElement>("button, input")].filter((x) => !x.hidden && x.offsetParent !== null);
  function spostaFocus(d: number) {
    const f = focusabili(); if (!f.length) return;
    const i = f.indexOf(document.activeElement as HTMLElement);
    f[(i + d + f.length) % f.length].focus(); suono("menu");
  }
  const tastoGiu = (e: KeyboardEvent) => {
    audio.prepara();
    if (aspettoTasto) {
      e.preventDefault();
      if (e.key !== "Escape" && e.key !== "Tab" && e.key.length <= 12) { opz.tasto = e.key; salvaOpzioni(); }
      aspettoTasto = false; const b = pan.querySelector<HTMLElement>('[data-az="o:tasto"]'); if (b) b.textContent = nomeTasto(opz.tasto);
      return;
    }
    if (e.key === "Tab") { e.preventDefault(); spostaFocus(e.shiftKey ? -1 : 1); return; }
    if (fase === "fine" && sigla.attiva) { tastoSigla(e); return; }
    if (fase === "gioco" || fase === "via") {
      if (e.key === "Escape" || e.key === "p" || e.key === "P") { e.preventDefault(); pausa(); return; }
      if (eSalto(e.key)) { e.preventDefault(); if (!e.repeat) { tenuto = true; azione(); } }
      return;
    }
    // menu
    if (fase === "intro" && !trucco) {
      konami = e.key.toLowerCase() === KONAMI[konami].toLowerCase() ? konami + 1 : e.key === KONAMI[0] ? 1 : 0;
      if (konami === KONAMI.length) { trucco = true; suono("unoUp"); intro(); return; }
    }
    if (e.key === "Escape" || ((e.key === "p" || e.key === "P") && fase === "pausa")) { e.preventDefault(); if (menuIndietro) menuIndietro(); else if (e.key === "Escape") chiudi(); return; }
    const suRange = (document.activeElement as HTMLElement | null)?.tagName === "INPUT";
    if (e.key === "ArrowDown" || (e.key === "ArrowRight" && !suRange)) { e.preventDefault(); spostaFocus(1); }
    else if (e.key === "ArrowUp" || (e.key === "ArrowLeft" && !suRange)) { e.preventDefault(); spostaFocus(-1); }
  };
  const tastoSu = (e: KeyboardEvent) => { if (eSalto(e.key)) tenuto = false; };
  const ditoGiu = (e: PointerEvent) => { audio.prepara(); if (fase !== "gioco") return; e.preventDefault(); tenuto = true; azione(); };
  const ditoSu = () => { tenuto = false; };

  // ── controller: A = salta/consegna/conferma, Start = pausa, croce = muoversi nei menu
  const prec: Record<number, boolean> = {};
  function controller() {
    const gp = [...(navigator.getGamepads?.() ?? [])].find((x) => x && x.connected);
    if (!gp) return;
    const premuto = (i: number) => !!gp.buttons[i]?.pressed;
    const giu = (i: number) => premuto(i) && !prec[i];
    if (fase === "gioco" || fase === "via") {
      if (giu(0)) { audio.prepara(); tenuto = true; azione(); }
      if (!premuto(0) && prec[0]) tenuto = false;
      if (giu(9)) pausa();
    } else if (!(fase === "fine" && sigla.attiva)) {
      if (giu(0) || (giu(9) && fase === "pausa")) (document.activeElement as HTMLElement | null)?.click();
      if (giu(13) || giu(15)) spostaFocus(1);
      if (giu(12) || giu(14)) spostaFocus(-1);
      if (giu(1) && menuIndietro) menuIndietro();
    } else {
      if (giu(12)) cambiaLettera(1);
      if (giu(13)) cambiaLettera(-1);
      if (giu(14)) { sigla.pos = Math.max(0, sigla.pos - 1); disegnaSigla(); }
      if (giu(15)) { sigla.pos = Math.min(2, sigla.pos + 1); disegnaSigla(); }
      if (giu(0)) void confermaSigla(pan.querySelector<HTMLElement>(".ac-dopo")!);
    }
    for (const i of [0, 1, 9, 12, 13, 14, 15]) prec[i] = premuto(i);
  }

  // ── ciclo: gira solo mentre la finestra è aperta, si ferma se la scheda non si vede
  let raf = 0, ultimo = performance.now(), chiuso = false, ultimoBip = 4;
  function passo(t: number) {
    const ms = Math.min(50, t - ultimo); ultimo = t;
    const dt = ms / 16.67;
    // se il computer fatica, meno dettagli
    mediaMs = mediaMs * 0.95 + ms * 0.05; if (mediaMs > 26) qualita = 0;
    controller();
    if (fase === "via") {
      const n = 3 - Math.floor((t - faseT0) / 700);
      if (n !== ultimoBip && n >= 0) { ultimoBip = n; suono(n > 0 ? "bip" : "via"); }
      if (t - faseT0 > 2800) fase = "gioco";
    }
    if (fase === "gioco" && t >= fermoFino) aggiorna(dt, ms);
    if (fase === "clear") { if (Math.random() < 0.06 * dt) fuochi(); if (t - faseT0 > (ridotto ? 2200 : 3400)) prossimoLivello(); }
    if (fase === "gameover" && t - faseT0 > 2400) fine();
    for (const s of scintille) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += s.peso * dt; s.vita -= 0.014 * dt; }
    scintille = scintille.filter((s) => s.vita > 0);
    if (scossa > 0) scossa = Math.max(0, scossa - dt * 1.2);
    if (lampo > 0) lampo = Math.max(0, lampo - dt * 0.12);
    if (fase !== "gameover" && fase !== "clear" && fase !== "fine") audio.suona();
    disegna(t);
    raf = requestAnimationFrame(passo);
  }
  const visibile = () => {
    cancelAnimationFrame(raf);
    if (document.hidden) { pausa(); audio.sospendi(true); return; }
    if (!chiuso) { audio.sospendi(false); ultimo = performance.now(); raf = requestAnimationFrame(passo); }
  };
  const ridimensiona = () => misura();

  function chiudi() {
    if (chiuso) return;
    chiuso = true; cancelAnimationFrame(raf);
    window.removeEventListener("keydown", tastoGiu); window.removeEventListener("keyup", tastoSu); window.removeEventListener("resize", ridimensiona);
    document.removeEventListener("visibilitychange", visibile);
    audio.chiudi();
    try { navigator.vibrate?.(0); } catch { /* niente */ }
    fin.remove(); stile.remove();
    try { prima?.focus({ preventScroll: true }); } catch { /* niente */ }
    o.chiudi();
  }
  esci.addEventListener("click", chiudi);
  pausaBtn.addEventListener("click", pausa);
  cv.addEventListener("pointerdown", ditoGiu);
  cv.addEventListener("pointerup", ditoSu); cv.addEventListener("pointercancel", ditoSu);
  window.addEventListener("keydown", tastoGiu); window.addEventListener("keyup", tastoSu); window.addEventListener("resize", ridimensiona);
  document.addEventListener("visibilitychange", visibile);
  void prendiGettone().then(() => { if (fase === "intro" && !chiuso && !pan.querySelector(".ac-opz, .ac-help, .ac-tab")) intro(); });
  intro(); audio.daCapo(1);
  raf = requestAnimationFrame(passo);
  return chiudi;
}

const STILE = `
.ac{position:fixed;inset:0;z-index:60;background:#061a36;color:#fff;font-family:ui-monospace,'IBM Plex Mono',monospace;touch-action:none;user-select:none}
.ac canvas{position:absolute;inset:0;width:100%;height:100%;outline:none}
.ac-crt{position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(to bottom,rgba(0,0,0,.12) 0,rgba(0,0,0,.12) 1px,transparent 1px,transparent 4px);box-shadow:inset 0 0 120px rgba(0,0,0,.45)}
.ac-crt[hidden],.ac-pausa[hidden]{display:none}
.ac-esci,.ac-pausa{position:absolute;top:10px;z-index:2;background:rgba(255,255,255,.12);color:#fff;border:1px solid rgba(255,255,255,.4);border-radius:999px;padding:6px 12px;font:600 13px/1.2 system-ui,sans-serif;cursor:pointer}
.ac-esci{right:10px}.ac-pausa{right:150px}
.ac-esci:hover,.ac-pausa:hover{background:rgba(255,255,255,.22)}
.ac button:focus-visible,.ac input:focus-visible{outline:3px solid #ffd34d;outline-offset:2px}
.ac-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.ac-pan{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:1;width:min(94vw,540px);max-height:90vh;overflow:auto;background:rgba(6,26,54,.95);border:2px solid #4cc9f0;border-radius:14px;padding:20px 18px;text-align:center;box-shadow:0 0 0 4px rgba(76,201,240,.15),0 20px 50px rgba(0,0,0,.5)}
.ac-pan[hidden]{display:none}
.ac-tit{margin:0 0 10px;font-size:clamp(20px,4.5vw,28px);line-height:1.15;color:#ffd34d;letter-spacing:.06em;text-shadow:0 0 10px rgba(255,211,77,.45),3px 3px 0 #c0392b}
.ac-rosso{color:#ff6b6b;text-shadow:0 0 10px rgba(255,107,107,.45),3px 3px 0 #5e1010}
.ac-sub{margin:0 0 10px;font:500 14px/1.45 system-ui,sans-serif;color:#dbe7f5}
.ac-hi{margin:4px 0;color:#4cc9f0;letter-spacing:.08em;font-weight:700}
.ac-trucco{margin:4px 0;color:#ffd34d;font-weight:700;font-size:12px}
.ac-prime{color:#4cc9f0;font-weight:700}
.ac-menu{display:flex;flex-direction:column;align-items:center;gap:8px;margin:12px 0 4px}
.ac-m{min-width:230px;background:rgba(255,255,255,.06);color:#fff;border:2px solid rgba(76,201,240,.5);border-radius:10px;padding:10px 16px;font:800 15px/1 ui-monospace,monospace;letter-spacing:.06em;cursor:pointer}
.ac-m:hover,.ac-m:focus-visible{background:#ffd34d;color:#061a36;border-color:#ffd34d}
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
.ac-opz{display:flex;flex-direction:column;gap:6px;text-align:left;font:14px system-ui,sans-serif}
.ac-riga{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:6px 8px;border-radius:8px;background:rgba(255,255,255,.05)}
.ac-riga small{display:block;font-size:11px;color:#9fb3d1}
.ac-ctrl{display:flex;align-items:center;gap:8px}
.ac-ctrl input{width:90px;accent-color:#ffd34d}
.ac-tog{min-width:64px;background:rgba(255,255,255,.1);color:#fff;border:1px solid rgba(255,255,255,.4);border-radius:8px;padding:6px 8px;font:800 12px ui-monospace,monospace;cursor:pointer}
.ac-tog[aria-pressed="true"]{background:#3ddc84;color:#061a36;border-color:#3ddc84}
.ac-help{text-align:left;font:14px/1.5 system-ui,sans-serif;color:#dbe7f5}
.ac-help b{color:#fff}
.ac-help ol{padding-left:20px;margin:6px 0}
.ac-help p{margin:6px 0}
@media (max-width:560px){.ac-pausa{right:auto;left:10px}}
@media (prefers-reduced-motion:reduce){.ac-lamp{animation:none}}
`;
