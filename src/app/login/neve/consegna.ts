/**
 * Mini gioco di Natale "L'ultima consegna della Vigilia" (easter egg: doppio clic su Fiocco nella pagina di accesso).
 * Arcade anni '90 a un solo tasto, come una rotta vera: si parte dalla station con il furgone carico, ogni porta è una
 * fermata, a fine rotta si torna in station e si vede il DCR (consegnati / caricati). Sotto il 50% la rotta è bocciata.
 * 3 vite, una rotta per livello (ROTTA COMPLETATA e bonus), SERIE di consegne che moltiplica i punti,
 * 1UP ogni 5.000 punti, GAME OVER e classifica con la sigla di 3 lettere (vedi /api/arcade).
 * Menu con opzioni (musica, effetti, vibrazione, scossa, righe CRT, suggerimenti, ritmo rilassato, tasto in più),
 * pausa, come si gioca, classifica. Musica ed effetti generati con Web Audio (./arcade/audio), vibrazione di
 * telefono e controller (./arcade/vibra), controller supportato (A = salta/consegna, Start = pausa).
 * Si scarica solo quando si apre (import dinamico da Neve.tsx): zero peso sulla pagina di accesso. Niente librerie né file.
 */
import { DCR_MINIMO, PUNTI_VITA, VITE_INIZIALI, VITE_MAX, bonusRotta, dcr, entraInClassifica, fasciaDcr, nomeLivello, pacchiRotta, siglaPulita, siglaValida, voto, type Riga } from "@/domain/arcade";
import { creaAudio, type Effetto } from "./arcade/audio";
import { CHIAVE_OPZIONI, leggiOpzioni, nomeTasto, type Opzioni } from "./arcade/opzioni";
import { vibra, vibrazioneDisponibile, type Scossa } from "./arcade/vibra";

const ALTO = 360, SUOLO = 292, X = 70, LV = 104, AV = 46;
const CHIAVE_RECORD = "fleet:arcade-record";
/** tutorial fatto (o saltato) su questo computer: dalla seconda volta GIOCA parte subito */
export const CHIAVE_TUTORIAL = "fleet:arcade-tutorial";
export const CHIAVE_BERRETTO = "fleet:pupazzo-berretto";
const SERIE_MAX = 5, CAFFE_MS = 5000, BUFFER_MS = 130;
/** le station Amazon: a ogni rotta se ne pesca una a caso (partenza e rientro nella stessa) */
const STATIONS = ["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1"];
/** cielo di ogni livello: Via Emilia, centro, tangenziale, colli, bufera */
const CIELI: [string, string, string][] = [["#061a36", "#123e73", "#1d4f8c"], ["#120a2e", "#3a1f5c", "#6b3a75"], ["#04121f", "#0d3b4f", "#1f6b75"], ["#0a1a12", "#1d4a36", "#4f7f6a"], ["#1a1f2b", "#4a5468", "#9aa6b8"]];

type Ostacolo = { tipo: "cumulo" | "buca" | "velox" | "ztl"; x: number; fatto: boolean; guida?: boolean };
type Oggetto = { tipo: "stella" | "caffe"; x: number; y: number; preso: boolean };
/** una fermata della rotta: aspetta il pacco, consegnata (finestre verdi) o mancata (finestre spente, il pacco torna in station) */
type Porta = { x: number; stato: "attesa" | "consegnata" | "mancata"; colore: string; prime: boolean; guida?: boolean };
/**
 * Tutorial (come il primo schema dei videogiochi): una rotta corta e sempre uguale. Il gioco si ferma davanti al primo
 * ostacolo e alla prima porta e aspetta che tu prema; poi lo rifai da solo, con la strada che rallenta. Se sbagli si riprova
 * subito, senza perdere vite. Copione: dove compare ogni cosa (distanza dalla partenza) e se il gioco si ferma lì.
 */
type PassoTutorial = { d: number; cosa: "cumulo" | "buca" | "porta" | "stelle"; guida?: boolean };
const COPIONE: PassoTutorial[] = [
  { d: 420, cosa: "cumulo", guida: true },
  { d: 1000, cosa: "porta", guida: true },
  { d: 1500, cosa: "stelle" },
  { d: 1950, cosa: "buca" },
  { d: 2450, cosa: "porta" },
  { d: 3000, cosa: "porta" },
];
const PACCHI_TUTORIAL = COPIONE.filter((c) => c.cosa === "porta").length;
/** salto guidato: il gioco si ferma con il cumulo qui (davanti al furgone, giusto per scavalcarlo) */
const X_SALTO = X + 92;
type Scritta = { x: number; y: number; testo: string; t0: number; colore: string; grande?: boolean };
type Lancio = { x0: number; y0: number; x1: number; y1: number; t0: number };
type Scintilla = { x: number; y: number; vx: number; vy: number; vita: number; colore: string; peso: number };
type Rett = { x: number; y: number; w: number; h: number };
type RigaTop = Riga & { voto?: string; livello?: number; dcr?: number; il?: string };
/** data e ora della partita, all'ora italiana (es. «10/12 16:44») */
const quando = (il?: string) => (il ? new Date(il).toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", "") : "");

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
  const saltaBtn = document.createElement("button");
  saltaBtn.type = "button"; saltaBtn.className = "ac-salta"; saltaBtn.textContent = "⏭ Salta il tutorial"; saltaBtn.hidden = true;
  const pan = document.createElement("div");
  pan.className = "ac-pan";
  // per i lettori di schermo: cosa succede di importante (livello, vite, game over)
  const annuncio = document.createElement("div");
  annuncio.className = "ac-sr"; annuncio.setAttribute("role", "status");
  fin.append(cv, crt, esci, pausaBtn, saltaBtn, pan, annuncio);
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
  let prossimo = 0, prossimaPorta = 0, punti = 0, serie = 1, pacchi = 0, consegne = 0, multe = 0, caffeFino = 0, immuneFino = 0, scossa = 0, lampo = 0, fermoFino = 0;
  let vite = VITE_INIZIALI, livello = 1, multeLiv = 0, prossimaVita = PUNTI_VITA, bonus = 0, record = Number(leggi(CHIAVE_RECORD)) || 0;
  // la rotta: pacchi caricati in station, consegnati, mancati (tornano in station), danneggiati (colpi); porte ancora da incontrare
  let caricati = 0, consegnati = 0, mancati = 0, danneggiati = 0, fermateDaFare = 0, dcrRotta = 0, bocciata = false;
  let station: { x: number; ritorno: boolean } | null = null, codiceStation = STATIONS[0];
  const aBordo = () => caricati - consegnati - mancati - danneggiati;
  const salto = { y: 0, vy: 0, t0: 0 };
  let tenuto = false, bufferFino = 0, qualita = 1, mediaMs = 16, rilassatoPartita = false;
  // codice Konami nel menu iniziale: Fiocco invincibile, ma la partita non va in classifica
  const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
  let trucco = false, konami = 0;
  let gettone: string | null = null, top: RigaTop[] = [];
  // tutorial in corso: prossimo passo del copione e, se il gioco è fermo, cosa aspetta che tu faccia
  let tut: { i: number; attesa: "salto" | "consegna" | null; saltati: number; consegnate: number } | null = null;
  const tocco = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  const tastoDaPremere = () => (tocco ? "👆 TOCCA LO SCHERMO" : `PREMI ${nomeTasto(" ").toUpperCase()}`);
  const fiocchi = Array.from({ length: ridotto ? 20 : 45 }, () => ({ x: Math.random() * 900, y: Math.random() * ALTO, r: 0.6 + Math.random() * 1.6 }));
  misura();

  async function prendiGettone() {
    gettone = null;
    try { const r = await fetch("/api/arcade?inizio=1", { cache: "no-store" }); const j = await r.json(); gettone = j.gettone ?? null; top = j.top ?? []; } catch { /* senza rete: vale il record del computer */ }
  }
  const hiScore = () => Math.max(record, top[0]?.punti ?? 0, punti);
  const inClassifica = () => !trucco && !rilassatoPartita;

  /** strada pulita per un livello che parte */
  /** rotta nuova: si parte dalla station con il furgone carico */
  function pulisciStrada() {
    ostacoli = []; oggetti = []; porte = []; scritte = []; lanci = [];
    prossimo = dist + 520; prossimaPorta = dist + 700;
    salto.y = 0; salto.vy = 0; tenuto = false; caffeFino = 0;
    caricati = tut ? PACCHI_TUTORIAL : pacchiRotta(livello); consegnati = 0; mancati = 0; danneggiati = 0; fermateDaFare = caricati; multeLiv = 0; bocciata = false;
    pacchi += caricati;
    codiceStation = STATIONS[Math.floor(Math.random() * STATIONS.length)];
    station = { x: X - 110, ritorno: false };
  }
  function nuovaPartita() {
    scintille = []; tut = null; saltaBtn.hidden = true;
    tg = 0; dist = 0; punti = 0; serie = 1; pacchi = 0; consegne = 0; multe = 0; immuneFino = 0;
    vite = VITE_INIZIALI; livello = 1; prossimaVita = PUNTI_VITA; rilassatoPartita = opz.rilassato;
    colora(); pulisciStrada();
    avviaConto(false);
    void prendiGettone();
  }
  /** il tutorial: una rotta corta e guidata, senza vite da perdere e fuori classifica */
  function avviaTutorial() {
    nuovaPartita();
    tut = { i: 0, attesa: null, saltati: 0, consegnate: 0 };
    rilassatoPartita = true; dist = 0; pacchi = 0;
    pulisciStrada(); saltaBtn.hidden = false;
    avviaConto(false);
  }
  /** tutorial finito o saltato: non si ripropone più su questo computer, e parte la partita vera */
  function chiudiTutorial() { scrivi(CHIAVE_TUTORIAL, "1"); nuovaPartita(); }
  function avviaConto(dopoPausa: boolean) {
    ripresa = dopoPausa; fase = "via"; faseT0 = performance.now(); ultimoBip = 4; saltaBtn.hidden = !tut;
    pan.innerHTML = ""; pan.hidden = true; pausaBtn.hidden = false; menuIndietro = null;
    cv.focus({ preventScroll: true }); audio.abbassa(false);
    if (!dopoPausa && tut) { audio.daCapo(1); annuncia(`Tutorial: la tua prima rotta, ${caricati} pacchi. Il furgone va da solo: tu salti e consegni.`); }
    else if (!dopoPausa) { audio.daCapo(livello); annuncia(`Rotta ${livello}, ${nomeLivello(livello)}: partenza da ${codiceStation} con ${caricati} pacchi. Vite: ${vite}.`); }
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
  /** la zona di consegna: davanti alla porta, larga quanto il furgone (si consegna anche in salto) */
  const ZONA = 52;
  const inZona = () => porte.find((p) => p.stato === "attesa" && Math.abs(p.x + 20 - (X + LV / 2)) < ZONA);
  function azione() {
    if (fase !== "gioco") return;
    // tutorial fermo: il tasto fa proprio la mossa che il gioco aspetta, poi si riparte
    if (tut?.attesa) {
      const a = tut.attesa; tut.attesa = null;
      if (a === "salto") { salta(); tut.saltati++; scritte.push({ x: X + LV / 2, y: SUOLO - 150, testo: "BRAVO! 👍", t0: tg, colore: "#3ddc84", grande: true }); annuncia("Bravo!"); return; }
    }
    const p = inZona();
    if (p && aBordo() > 0) {
      p.stato = "consegnata"; consegnati++; consegne++;
      const perfetta = Math.abs(p.x + 20 - (X + LV / 2)) < 18;
      const v = (perfetta ? 60 : 30) * (p.prime ? 2 : 1) * molt();
      aggiungiPunti(v);
      lanci.push({ x0: X + LV * 0.5, y0: SUOLO - salto.y - AV - 20, x1: p.x + 20, y1: SUOLO - 50, t0: tg });
      scritte.push({ x: p.x + 20, y: SUOLO - 84, testo: `${perfetta ? "PERFETTA!" : "CONSEGNATO"}${p.prime ? " PRIME" : ""} +${v}`, t0: tg, colore: p.prime ? "#4cc9f0" : "#ffd34d", grande: perfetta || p.prime });
      coriandoli(p.x + 20, SUOLO - 60, perfetta ? 26 : 12);
      suono(perfetta ? "perfetta" : "consegna"); if (p.prime) suono("prime"); scuoti(perfetta ? "perfetta" : "consegna");
      serie = Math.min(SERIE_MAX, serie + 1);
      if (tut) { tut.consegnate++; if (tut.consegnate === 1) scritte.push({ x: p.x + 20, y: SUOLO - 110, testo: "OGNI CONSEGNA ALZA IL DCR", t0: tg, colore: "#3ddc84" }); }
      return;
    }
    if (salto.y <= 0.5) salta(); else bufferFino = tg + BUFFER_MS; // premuto un attimo prima di atterrare: salta appena tocca terra
  }
  function salta() { salto.vy = 10; salto.y = 0.6; salto.t0 = tg; bufferFino = 0; suono("salto"); scuoti("salto"); }
  const eSalto = (k: string) => k === " " || k === "Spacebar" || k === "ArrowUp" || k === "Enter" || k.toLowerCase() === opz.tasto.toLowerCase();

  // ── generazione della strada: a ogni livello più ostacoli, più vicini, e nuovi tipi
  const COLORI_PORTA = ["#c0392b", "#1d7a4b", "#7b2d8b", "#b5651d"];
  /** tutorial: le cose arrivano sempre nello stesso ordine (copione), niente a caso */
  function generaTutorial(x: number) {
    const c = COPIONE[tut!.i];
    if (c && dist >= c.d) {
      tut!.i++;
      if (c.cosa === "porta") { porte.push({ x, stato: "attesa", colore: COLORI_PORTA[porte.length % 4], prime: false, guida: c.guida }); fermateDaFare--; }
      else if (c.cosa === "stelle") for (let k = 0; k < 3; k++) oggetti.push({ tipo: "stella", x: x + k * 34, y: SUOLO - 110, preso: false });
      else ostacoli.push({ tipo: c.cosa, x, fatto: false, guida: c.guida });
      return;
    }
    if (!c && !station && !porte.some((p) => p.stato === "attesa" || p.x + 20 > X - 10)) station = { x: WL + 80, ritorno: true };
  }
  function genera() {
    const x = WL + 60;
    if (tut) { generaTutorial(x); return; }
    // le fermate della rotta; finite quelle, si torna in station
    if (fermateDaFare > 0 && dist >= prossimaPorta) {
      porte.push({ x, stato: "attesa", colore: COLORI_PORTA[porte.length % 4], prime: Math.random() < 0.2 });
      fermateDaFare--; prossimaPorta = dist + 480 + Math.random() * 360; prossimo = Math.max(prossimo, dist + 180); return;
    }
    if (fermateDaFare === 0 && !station && !porte.some((p) => p.x + 20 > X - 10)) { station = { x: WL + 80, ritorno: true }; return; }
    if (station?.ritorno || dist < prossimo) return;
    const r = Math.random();
    if (r < Math.min(0.6, 0.26 + livello * 0.07)) {
      const tipi: Ostacolo["tipo"][] = livello === 1 ? ["cumulo", "buca"] : livello === 2 ? ["cumulo", "buca", "velox"] : ["cumulo", "buca", "velox", "ztl", "ztl", "velox"];
      const tipo = tipi[Math.floor(Math.random() * tipi.length)];
      ostacoli.push({ tipo, x, fatto: false });
      // una stella sopra il cumulo: premia il salto
      if (tipo === "cumulo" && Math.random() < 0.5) oggetti.push({ tipo: "stella", x: x + 10, y: SUOLO - 150, preso: false });
      // dal livello 4 a volte due ostacoli di fila
      if (livello >= 4 && Math.random() < 0.3) ostacoli.push({ tipo: Math.random() < 0.5 ? "buca" : "cumulo", x: x + 160 + vel * 10, fatto: false });
    } else if (r < 0.85) {
      // stelle del feedback dei clienti: basse, a mezz'aria o in alto (salto lungo)
      const y = SUOLO - [72, 125, 180][Math.floor(Math.random() * 3)];
      for (let k = 0; k < 3; k++) oggetti.push({ tipo: "stella", x: x + k * 34, y, preso: false });
    } else oggetti.push({ tipo: "caffe", x, y: SUOLO - 110, preso: false });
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
    // nel tutorial non si perde niente: si vede cosa succederebbe e l'ostacolo torna, per riprovare subito
    if (tut) {
      immuneFino = tg + 900; lampo = 0.6; suono("colpo"); scuoti("colpo");
      scritte.push({ x: X + LV / 2, y: SUOLO - 120, testo: "OUCH! NEL GIOCO VERO COSTA UNA VITA", t0: tg, colore: "#ff6b6b", grande: true });
      scritte.push({ x: X + LV / 2, y: SUOLO - 96, testo: "RIPROVA: TORNA TRA UN ATTIMO", t0: tg, colore: "#ffd34d" });
      ostacoli.push({ tipo: q.tipo, x: WL + 160, fatto: false });
      annuncia("Colpito. Nel gioco vero costa una vita: riprova.");
      return;
    }
    if (trucco) { scritte.push({ x: X + LV / 2, y: SUOLO - 120, testo: "★ INVINCIBILE ★", t0: tg, colore: "#ffd34d" }); immuneFino = tg + 600; return; }
    const multa = q.tipo === "velox" || q.tipo === "ztl";
    if (multa) { multe++; multeLiv++; }
    vite--; serie = 1; immuneFino = tg + 1600;
    // nell'urto un pacco si rompe: quella fermata salta e il DCR scende
    const rotto = fermateDaFare > 0 && aBordo() > 0;
    if (rotto) { danneggiati++; fermateDaFare--; }
    if (opz.scossa) scossa = 12;
    lampo = 1; fermoFino = performance.now() + 90; // un attimo di fermo: il colpo si sente
    scritte.push({ x: X + LV / 2, y: SUOLO - 120, testo: multa ? "📸 MULTA! −1 VITA" : "OUCH! −1 VITA", t0: tg, colore: multa ? "#ff6b6b" : "#ffffff", grande: true });
    if (rotto) scritte.push({ x: X + LV / 2, y: SUOLO - 96, testo: "📦 PACCO DANNEGGIATO", t0: tg, colore: "#ffb36b" });
    suono(multa ? "multa" : "colpo"); if (multa) suono("colpo"); scuoti(multa ? "multa" : "colpo");
    if (vite <= 0) { fase = "gameover"; faseT0 = performance.now(); pausaBtn.hidden = true; audio.ferma(); suono("gameover"); scuoti("gameover"); annuncia(`Game over. Punti ${punti}, livello ${livello}.`); }
    else annuncia(`${multa ? "Multa! " : ""}Colpito: restano ${vite} vite`);
  }

  /** rientro in station: DCR della rotta, bonus, fuochi; sotto il 50% la rotta è bocciata (una vita in meno, si rifà) */
  function fineRotta() {
    dcrRotta = dcr(consegnati, caricati);
    bocciata = dcrRotta < DCR_MINIMO;
    bonus = bocciata ? 0 : bonusRotta(livello, dcrRotta, multeLiv);
    if (bonus) aggiungiPunti(bonus);
    fase = "clear"; faseT0 = performance.now(); pausaBtn.hidden = true; saltaBtn.hidden = true; audio.ferma();
    if (bocciata) { vite--; suono("gameover"); scuoti("colpo"); }
    else { for (let i = 0; i < 4; i++) fuochi(); suono("clear"); scuoti("clear"); }
    annuncia(`Rientro in station. DCR ${dcrRotta.toLocaleString("it-IT", { useGrouping: "always" })} per cento, ${fasciaDcr(dcrRotta)}. ${bocciata ? `Rotta bocciata: restano ${vite} vite.` : `Bonus ${bonus}.`}`);
  }
  function prossimoLivello() {
    if (tut) { chiudiTutorial(); return; }
    if (bocciata && vite <= 0) { fase = "gameover"; faseT0 = performance.now(); suono("gameover"); scuoti("gameover"); return; }
    if (!bocciata) livello++;
    colora(); pulisciStrada(); avviaConto(false);
  }

  function aggiorna(dt: number, ms: number) {
    // tutorial fermo: tutto immobile finché non premi
    if (tut?.attesa) return;
    tg += ms;
    // più veloce a ogni livello (e un po' anche dentro il livello); il ritmo rilassato va più piano
    vel = Math.min(9.5, 3.8 + 0.55 * (livello - 1) + 0.08 * consegnati) * (rilassatoPartita || ridotto ? 0.8 : 1);
    // tutorial: andatura fissa, e rallenta quando una porta da fare da solo si avvicina
    if (tut) vel = porte.some((p) => !p.guida && p.stato === "attesa" && p.x + 20 - (X + LV / 2) < 230) ? 2.2 : 3.6;
    const dx = vel * dt;
    dist += dx;
    for (const a of [ostacoli, oggetti, porte] as { x: number }[][]) for (const q of a) q.x -= dx;
    if (tut) {
      // il gioco si ferma nel punto giusto e aspetta la mossa
      const q = ostacoli.find((o2) => o2.guida && !o2.fatto && o2.x <= X_SALTO);
      if (q) { q.guida = false; q.x = X_SALTO; salto.y = 0; salto.vy = 0; tut.attesa = "salto"; annuncia(`Salta: ${tocco ? "tocca lo schermo" : "premi la barra spaziatrice"}`); return; }
      const p = porte.find((p2) => p2.guida && p2.stato === "attesa" && p2.x + 20 <= X + LV / 2);
      if (p) { p.guida = false; p.x = X + LV / 2 - 20; tut.attesa = "consegna"; annuncia(`Sei alla porta: ${tocco ? "tocca lo schermo" : "premi la barra spaziatrice"} per consegnare`); return; }
    }
    if (station) { station.x -= dx; if (!station.ritorno && station.x < -400) station = null; else if (station.ritorno && station.x < X + LV - 30) { fineRotta(); return; } }
    ostacoli = ostacoli.filter((q) => q.x > -80); oggetti = oggetti.filter((q) => q.x > -40 && !q.preso);
    // fermata passata senza consegna: il pacco resta a bordo e torna in station (DCR più basso), la serie si azzera
    for (const p of porte) if (p.stato === "attesa" && p.x + 20 < X + LV / 2 - ZONA) {
      // nel tutorial la porta mancata torna davanti: si riprova subito
      if (tut) { p.x = WL + 160; serie = 1; scritte.push({ x: X + LV, y: SUOLO - 110, testo: "MANCATA! RIPROVA: PREMI QUANDO LA STRADA SI ILLUMINA", t0: tg, colore: "#ffd34d" }); suono("vuoto"); annuncia("Consegna mancata: la porta torna, riprova"); continue; }
      p.stato = "mancata"; mancati++; serie = 1;
      scritte.push({ x: p.x + 20, y: SUOLO - 110, testo: "CONSEGNA MANCATA", t0: tg, colore: "#ff6b6b" }); suono("vuoto");
    }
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
      const v = 10 * molt();
      aggiungiPunti(v);
      scritte.push({ x: q.x, y: q.y - 8, testo: `⭐ +${v}`, t0: tg, colore: "#ffd34d" });
      suono("pacco", 1 + (serie - 1) * 0.06); scuoti("pacco");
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
    if (station) disegnaStation(station.x, station.ritorno);
    // case con la porta (alla velocità della strada): finestre gialle = aspetta il pacco, verdi = consegnato, spente = mancato
    for (const p of porte) {
      g.fillStyle = "#e9e4d8"; g.fillRect(p.x - 40, SUOLO - 130, 120, 130);
      g.fillStyle = "#8b3a2e"; g.beginPath(); g.moveTo(p.x - 50, SUOLO - 128); g.lineTo(p.x + 20, SUOLO - 170); g.lineTo(p.x + 90, SUOLO - 128); g.fill();
      g.fillStyle = "#fff"; g.fillRect(p.x - 50, SUOLO - 132, 140, 6);
      g.fillStyle = p.colore; g.fillRect(p.x + 6, SUOLO - 62, 28, 62);
      g.fillStyle = "#ffd34d"; g.beginPath(); g.arc(p.x + 29, SUOLO - 30, 2.2, 0, 6.283); g.fill();
      g.fillStyle = p.stato === "consegnata" ? "#3ddc84" : p.stato === "mancata" ? "#2b3340" : "#ffd98a";
      g.fillRect(p.x - 26, SUOLO - 100, 20, 18); g.fillRect(p.x + 50, SUOLO - 100, 20, 18);
      if (p.stato === "consegnata") { g.fillStyle = "#3ddc84"; g.font = "bold 20px system-ui, sans-serif"; g.textAlign = "center"; g.fillText("✓", p.x + 20, SUOLO - 74); }
      if (p.stato === "mancata") { g.fillStyle = "#ff6b6b"; g.font = "bold 20px system-ui, sans-serif"; g.textAlign = "center"; g.fillText("✗", p.x + 20, SUOLO - 74); }
      if (p.stato !== "attesa") continue;
      // zona di consegna sulla strada: si accende quando il furgone è nel punto giusto; campanello che suona
      const z = Math.abs(p.x + 20 - (X + LV / 2)) < ZONA;
      g.fillStyle = z ? "rgba(255, 211, 77, .35)" : "rgba(255, 211, 77, .12)"; g.fillRect(p.x + 20 - ZONA, SUOLO + 4, ZONA * 2, 24);
      g.fillStyle = z ? "#ffd34d" : "#6b4423"; g.fillRect(p.x - 4, SUOLO - 3, 48, 4);
      g.font = "16px system-ui, sans-serif"; g.textAlign = "center"; g.save(); g.translate(p.x + 20, SUOLO - 150); g.rotate(z ? Math.sin(t / 60) * 0.4 : 0); g.fillText("🔔", 0, 0); g.restore();
      if (p.prime) { g.fillStyle = "#4cc9f0"; g.fillRect(p.x - 2, SUOLO - 196, 44, 16); g.fillStyle = "#061a36"; g.font = "bold 10px ui-monospace, monospace"; g.fillText("PRIME", p.x + 20, SUOLO - 184); }
    }
    // strada (fino in fondo allo schermo sul telefono in verticale)
    g.fillStyle = "#e8eef7"; g.fillRect(0, SUOLO - 4, WL, 6);
    g.fillStyle = "#1c2433"; g.fillRect(0, SUOLO + 2, WL, ALTO - SUOLO + oy / sc + 2);
    g.fillStyle = "#f4f1de"; const off2 = dist % 60;
    for (let x = -off2; x < WL; x += 60) g.fillRect(x, SUOLO + 34, 30, 3);
    if (H > W * 1.2) { g.fillStyle = "#9fb3d1"; g.font = "12px system-ui, sans-serif"; g.textAlign = "center"; g.fillText("📱 Gira il telefono per vederlo più grande", WL / 2, ALTO + Math.min(60, oy / sc / 2)); }
    for (const q of ostacoli) disegnaOstacolo(q, t);
    for (const q of oggetti) {
      if (q.tipo === "stella") { const bob = Math.sin((t + q.x * 20) / 220) * 2; stella(q.x + 9, q.y + 8 + bob, 9, "#ffd34d"); continue; }
      if (q.tipo === "caffe") { g.fillStyle = "#fff"; g.fillRect(q.x + 2, q.y + 2, 13, 14); g.fillStyle = "#6b4423"; g.fillRect(q.x + 2, q.y + 2, 13, 4); g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.arc(q.x + 16, q.y + 9, 4, -1.4, 1.4); g.stroke(); g.fillStyle = "#ffd34d"; g.font = "bold 9px ui-monospace, monospace"; g.textAlign = "center"; g.fillText("×2", q.x + 9, q.y - 3); continue; }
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
    if (tut && (fase === "gioco" || fase === "pausa")) guidaTutorial(t);
    else if (opz.aiuti && livello === 1 && fase === "gioco") suggerimenti(t);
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
    const p = porte.find((q) => q.stato === "attesa" && q.x + 20 - (X + LV / 2) < 170 && q.x + 20 > X);
    const q = ostacoli.find((o2) => !o2.fatto && o2.x > X + LV - 10 && o2.x < X + LV + 150);
    const alto = oggetti.find((o2) => !o2.preso && o2.y < SUOLO - 160 && o2.x > X + LV && o2.x < X + LV + 170);
    if (p && inZona()) fumetto("PREMI ORA: CONSEGNA!", p.x + 20, SUOLO - 212);
    else if (p) fumetto("FERMATA IN ARRIVO: PREMI QUANDO LA STRADA SI ILLUMINA", p.x + 20, SUOLO - 212, "#4cc9f0");
    else if (q) fumetto("SALTA! ⬆", q.x + 10, SUOLO - 70);
    else if (alto) fumetto("TIENI PREMUTO = SALTO ALTO", alto.x + 9, alto.y - 14, "#4cc9f0");
    g.globalAlpha = 1;
  }

  /** tutorial: quando il gioco è fermo, schermo scuro, la cosa da guardare cerchiata e cosa premere; poi aiuti brevi */
  function guidaTutorial(t: number) {
    const fumetto = (righe: string[], y: number, c = "#ffd34d", px = 15) => {
      g.font = `bold ${px}px ui-monospace, monospace`;
      const w = Math.min(WL - 16, Math.max(...righe.map((r) => g.measureText(r).width)) + 24), h = righe.length * (px + 8) + 10;
      g.fillStyle = "rgba(6,26,54,.94)"; g.fillRect(WL / 2 - w / 2, y, w, h); g.strokeStyle = c; g.lineWidth = 2; g.strokeRect(WL / 2 - w / 2, y, w, h);
      g.textAlign = "center"; righe.forEach((r, i) => { g.fillStyle = i === righe.length - 1 && righe.length > 1 ? "#fff" : c; g.fillText(r, WL / 2, y + 6 + (i + 1) * (px + 8) - 6); });
    };
    const anello = (cx: number, cy: number, r: number) => {
      const k = 1 + Math.sin(t / 160) * 0.12;
      g.strokeStyle = "#ffd34d"; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, r * k, 0, 6.283); g.stroke();
    };
    if (tut!.attesa) {
      // fermo: tutto in penombra tranne il furgone e la cosa da fare
      g.fillStyle = "rgba(0,0,0,.45)"; g.fillRect(0, 0, WL, ALTO);
      const premi = tastoDaPremere();
      g.globalAlpha = 0.75 + Math.sin(t / 140) * 0.25;
      if (tut!.attesa === "salto") {
        const q = ostacoli.find((o2) => !o2.fatto && Math.abs(o2.x - X_SALTO) < 1);
        if (q) anello(q.x + 23, SUOLO - 12, 34);
        g.globalAlpha = 1; fumetto(["UN CUMULO DI NEVE! SALTALO", premi], 120);
      } else {
        // la strada illuminata davanti alla porta: è il segnale da aspettare quando lo farai da solo
        g.globalAlpha = 1; g.fillStyle = "rgba(255, 211, 77, .55)"; g.fillRect(X + LV / 2 - ZONA, SUOLO + 4, ZONA * 2, 24);
        g.globalAlpha = 0.75 + Math.sin(t / 140) * 0.25; anello(X + LV / 2, SUOLO - 40, 70);
        g.globalAlpha = 1; fumetto(["STRADA ILLUMINATA = SEI ALLA PORTA", `CONSEGNA IL PACCO: ${premi}`], 120);
      }
      g.globalAlpha = 1;
      return;
    }
    // aiuti brevi mentre lo fai da solo
    const p = porte.find((q) => q.stato === "attesa" && q.x + 20 - (X + LV / 2) < 230 && q.x + 20 > X);
    const q = ostacoli.find((o2) => !o2.fatto && o2.x > X + LV - 10 && o2.x < X + LV + 180);
    const st = oggetti.find((o2) => !o2.preso && o2.x > X + LV && o2.x < X + LV + 200);
    g.globalAlpha = 0.85 + Math.sin(t / 120) * 0.15;
    if (dist < 300 && tut!.saltati === 0) fumetto(["IL FURGONE VA DA SOLO", "TU SALTI E CONSEGNI, CON UN SOLO TASTO"], 112, "#4cc9f0", 13);
    else if (p && inZona()) fumetto(["ORA! " + tastoDaPremere()], 112, "#3ddc84");
    else if (p) fumetto(["ORA DA SOLO: PREMI QUANDO", "LA STRADA DAVANTI ALLA PORTA SI ILLUMINA"], 112, "#4cc9f0", 13);
    else if (q) fumetto(["ORA DA SOLO: SALTA LA BUCA!"], 112, "#4cc9f0");
    else if (st) fumetto(["⭐ SALTA PER PRENDERE LE STELLE: PUNTI IN PIÙ"], 112, "#ffd34d", 13);
    g.globalAlpha = 1;
  }

  function stella(cx: number, cy: number, r: number, c: string) {
    g.fillStyle = c; g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    g.closePath(); g.fill();
  }
  /** la station: capannone con le baie di carico (partenza a inizio rotta, arrivo alla fine) */
  function disegnaStation(x: number, ritorno: boolean) {
    g.fillStyle = "#5b6778"; g.fillRect(x, SUOLO - 150, 250, 150);
    g.fillStyle = "#47515f"; g.fillRect(x - 6, SUOLO - 158, 262, 12);
    g.fillStyle = "#1c2433"; g.fillRect(x + 50, SUOLO - 144, 150, 26);
    g.fillStyle = "#ffd34d"; g.font = "900 16px ui-monospace, monospace"; g.textAlign = "center"; g.fillText(`STATION ${codiceStation}`, x + 125, SUOLO - 125);
    for (let k = 0; k < 3; k++) {
      const bx = x + 18 + k * 78;
      g.fillStyle = "#c7cfdb"; g.fillRect(bx, SUOLO - 92, 62, 92);
      g.fillStyle = "#9aa6b8"; for (let r = 0; r < 9; r++) g.fillRect(bx, SUOLO - 92 + r * 10, 62, 2);
      g.fillStyle = "#ffd34d"; g.fillRect(bx, SUOLO - 98, 62, 5);
    }
    g.fillStyle = ritorno ? "#3ddc84" : "#4cc9f0"; g.font = "bold 12px ui-monospace, monospace";
    g.fillText(ritorno ? "ARRIVO · FINE ROTTA" : `PARTENZA · ${caricati} PACCHI`, x + 125, SUOLO - 104);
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
    // pacchi ancora a bordo, sul tetto (fino a 12 disegnati)
    g.fillStyle = "#c8975a";
    for (let i = 0; i < Math.min(aBordo(), 12); i++) g.fillRect(X + 2 + (i % 3) * 11, y0 - AV - 9 - Math.floor(i / 3) * 9, 10, 8);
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
    // la rotta: barra dei pacchi (verde consegnati, rosso mancati o danneggiati), a bordo, DCR fin qui
    g.fillStyle = "#4cc9f0"; g.fillText(tut ? "TUTORIAL" : `ROTTA ${livello}`, 14, 44); g.fillStyle = "#dbe7f5"; g.font = "bold 11px ui-monospace, monospace"; g.fillText(tut ? "LA TUA PRIMA ROTTA" : nomeLivello(livello), tut ? 100 : 92, 44);
    const bw = 160, persi = mancati + danneggiati;
    g.fillStyle = "rgba(255,255,255,.15)"; g.fillRect(14, 52, bw, 8);
    g.fillStyle = "#3ddc84"; g.fillRect(14, 52, bw * consegnati / caricati, 8);
    g.fillStyle = "#ff6b6b"; g.fillRect(14 + bw * consegnati / caricati, 52, bw * persi / caricati, 8);
    const tentati = consegnati + persi;
    g.fillStyle = "#fff"; g.font = "bold 11px ui-monospace, monospace";
    g.fillText(`✓ ${consegnati}  ✗ ${persi}  📦 A BORDO ${aBordo()}/${caricati}`, 182, 60);
    g.fillStyle = tentati === 0 || dcr(consegnati, tentati) >= 90 ? "#3ddc84" : dcr(consegnati, tentati) >= 75 ? "#ffd34d" : "#ff6b6b";
    g.fillText(`DCR ${tentati ? dcr(consegnati, tentati).toLocaleString("it-IT", { useGrouping: "always" }) : "100"}%`, 14, 78);
    if (multe) { g.fillStyle = "#ff6b6b"; g.fillText(`📸 MULTE ${multe}`, 110, 78); }
    if (rilassatoPartita && !tut) { g.fillStyle = "#9fb3d1"; g.fillText("RITMO RILASSATO · FUORI CLASSIFICA", 14, 94); }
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
      else if (tut) {
        titolo("TUTORIAL", ALTO / 2 - 62, 26, "#4cc9f0");
        g.fillStyle = "#fff"; g.font = "bold 13px ui-monospace, monospace"; g.textAlign = "center"; g.fillText("La tua prima rotta: ti fermo io quando devi premere", WL / 2, ALTO / 2 - 40);
        g.fillText(`Partenza da ${codiceStation}: ${caricati} pacchi · nessuna vita in gioco`, WL / 2, ALTO / 2 - 22);
      } else {
        titolo(`ROTTA ${livello}`, ALTO / 2 - 62, 26, "#4cc9f0");
        g.fillStyle = "#fff"; g.font = "bold 13px ui-monospace, monospace"; g.textAlign = "center"; g.fillText(nomeLivello(livello), WL / 2, ALTO / 2 - 40);
        g.fillText(`Partenza da ${codiceStation}: ${caricati} pacchi · ${caricati} fermate`, WL / 2, ALTO / 2 - 22);
      }
      titolo(n > 0 ? String(n) : "VIA!", ALTO / 2 + 18, 40);
    }
    if (fase === "clear" && tut) {
      // fine del tutorial: cosa hai imparato, poi la partita vera
      g.fillStyle = "rgba(6,26,54,.88)"; g.fillRect(WL / 2 - 185, ALTO / 2 - 104, 370, 200);
      titolo("TUTORIAL COMPLETATO!", ALTO / 2 - 74, 22, "#3ddc84");
      g.fillStyle = "#fff"; g.font = "bold 13px ui-monospace, monospace"; g.textAlign = "center";
      g.fillText(`RIENTRO IN STATION ${codiceStation} · CONSEGNATI ${consegnati}/${caricati}`, WL / 2, ALTO / 2 - 48);
      g.font = "900 24px ui-monospace, monospace"; g.fillStyle = "#3ddc84"; g.fillText(`DCR ${dcrRotta.toLocaleString("it-IT", { useGrouping: "always" })}%`, WL / 2, ALTO / 2 - 18);
      g.font = "bold 12px ui-monospace, monospace"; g.fillStyle = "#dbe7f5";
      g.fillText("DCR = PACCHI CONSEGNATI ÷ PACCHI CARICATI", WL / 2, ALTO / 2 + 6);
      g.fillText("NEL GIOCO VERO HAI 3 VITE: OGNI OSTACOLO NE COSTA UNA", WL / 2, ALTO / 2 + 26);
      g.fillText("E SOTTO IL 50% DI DCR LA ROTTA È BOCCIATA", WL / 2, ALTO / 2 + 44);
      g.fillStyle = "#ffd34d"; g.font = "900 15px ui-monospace, monospace"; g.fillText("ORA SI FA SUL SERIO!", WL / 2, ALTO / 2 + 74);
    } else if (fase === "clear") {
      // riepilogo della rotta al rientro in station, con il DCR
      g.fillStyle = "rgba(6,26,54,.82)"; g.fillRect(WL / 2 - 175, ALTO / 2 - 104, 350, 196);
      titolo(bocciata ? "ROTTA BOCCIATA" : "ROTTA COMPLETATA!", ALTO / 2 - 74, 24, bocciata ? "#ff6b6b" : "#ffd34d");
      g.fillStyle = "#4cc9f0"; g.font = "bold 12px ui-monospace, monospace"; g.textAlign = "center"; g.fillText(`RIENTRO IN STATION ${codiceStation}`, WL / 2, ALTO / 2 - 58);
      g.fillStyle = "#fff"; g.font = "bold 13px ui-monospace, monospace"; g.textAlign = "center";
      g.fillText(`CARICATI ${caricati} · CONSEGNATI ${consegnati}`, WL / 2, ALTO / 2 - 38);
      g.fillText(`MANCATI (TORNANO IN STATION) ${mancati} · DANNEGGIATI ${danneggiati}`, WL / 2, ALTO / 2 - 21);
      const f = fasciaDcr(dcrRotta);
      g.font = "900 26px ui-monospace, monospace"; g.fillStyle = f === "FANTASTIC" ? "#3ddc84" : f === "GREAT" ? "#4cc9f0" : f === "FAIR" ? "#ffd34d" : "#ff6b6b";
      g.fillText(`DCR ${dcrRotta.toLocaleString("it-IT", { useGrouping: "always" })}% · ${f}`, WL / 2, ALTO / 2 + 6);
      g.font = "bold 13px ui-monospace, monospace"; g.fillStyle = "#fff";
      if (bocciata) g.fillText(`Sotto il ${DCR_MINIMO}%: −1 VITA, la rotta si rifà`, WL / 2, ALTO / 2 + 34);
      else {
        g.fillText(`${multeLiv === 0 ? "NESSUNA MULTA +500" : `MULTE ${multeLiv}`}${dcrRotta >= 100 ? " · 100% +1000" : ""}`, WL / 2, ALTO / 2 + 32);
        g.fillStyle = "#ffd34d"; g.fillText(`BONUS ROTTA +${cifre(bonus, 5)}`, WL / 2, ALTO / 2 + 56);
      }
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
    if (az === "gioca") { if (leggi(CHIAVE_TUTORIAL) === "1") nuovaPartita(); else avviaTutorial(); }
    else if (az === "ricomincia") nuovaPartita();
    else if (az === "tutorial") avviaTutorial();
    else if (az === "regole") menuAiuto(fase === "pausa" ? menuPausa : intro);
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
      <p class="ac-sub">Parti dalla station con il furgone carico, consegna a ogni fermata e torna con il DCR più alto che puoi. Hai 3 vite.${leggi(CHIAVE_TUTORIAL) === "1" ? "" : " La prima volta si parte con un tutorial di un minuto: ti fermo io quando devi premere."}</p>
      <p class="ac-hi">HI-SCORE ${top[0] ? `${top[0].sigla} ${cifre(top[0].punti)}` : "------"}${record ? ` · TUO RECORD ${cifre(record)}` : ""}</p>
      ${trucco ? `<p class="ac-trucco">★ TRUCCO ATTIVO: FIOCCO INVINCIBILE (niente classifica) ★</p>` : ""}
      <div class="ac-menu">${tastoMenu("gioca", "▶ GIOCA", true)}${tastoMenu("tutorial", "🎓 COME SI GIOCA (TUTORIAL)")}${tastoMenu("opzioni", "⚙ OPZIONI")}${tastoMenu("classifica", "🏆 CLASSIFICA")}</div>
      <p class="ac-aiuto">Frecce per scegliere, Invio per confermare · controller: croce e A</p>`, null);
  }
  function menuPausa() {
    schermata(`<h2 class="ac-tit">PAUSA</h2>
      <p class="ac-sub">Rotta ${livello} · ${cifre(punti)} punti · ${vite} ${vite === 1 ? "vita" : "vite"} · consegnati ${consegnati}/${caricati}</p>
      <div class="ac-menu">${tastoMenu("riprendi", "▶ RIPRENDI", true)}${tastoMenu("aiuto", "❓ COME SI GIOCA")}${tastoMenu("opzioni", "⚙ OPZIONI")}${tastoMenu("ricomincia", "↻ RICOMINCIA")}${tastoMenu("esci", "✕ ESCI AL LOGIN")}</div>`, riprendi);
  }
  function pausa() {
    if (fase !== "gioco" && fase !== "via") return;
    fase = "pausa"; tenuto = false; pausaBtn.hidden = true; saltaBtn.hidden = true; audio.abbassa(true); menuPausa(); annuncia("Pausa");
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
        <li><b>Si parte dalla station</b> con il furgone carico: ogni rotta ha i suoi pacchi (10 nella prima, poi 2 in più a rotta), uno per fermata. Li vedi sul tetto e in alto a sinistra.</li>
        <li><b>Consegna</b>: a ogni porta con il campanello 🔔 la strada davanti si illumina: premi in quel momento (anche in salto). Al centro è <b>PERFETTA</b> (punti doppi). Le porte <span class="ac-prime">PRIME</span> valgono il doppio. Finestre verdi ✓ = consegnato; spente ✗ = consegna mancata, il pacco torna in station.</li>
        <li><b>Rientro in station</b>: il riepilogo della rotta con il tuo <b>DCR</b> (consegnati ÷ caricati): FANTASTIC dal 98%, GREAT dal 90%, FAIR dal 75%, sotto POOR. Sotto il ${DCR_MINIMO}% la rotta è bocciata: una vita in meno e la rifai.</li>
      </ol>
      <p><b>SERIE ×1…×5</b>: ogni consegna di fila alza il moltiplicatore, che vale per <b>tutti</b> i punti. Una consegna mancata o un colpo la riportano a ×1.</p>
      <p><b>Ostacoli</b> (si saltano): cumulo di neve, buca, autovelox 📸, sbarra ZTL 📸. Se li prendi perdi una vita e un pacco si danneggia (DCR più basso); autovelox e ZTL danno anche la multa. Senza vite: GAME OVER.</p>
      <p><b>Per strada</b>: ⭐ stelle del feedback dei clienti (punti, anche in alto: salto lungo) · ☕ caffè = punti ×2 per 5 secondi · una vita in più ogni ${PUNTI_VITA.toLocaleString("it-IT", { useGrouping: "always" })} punti (massimo ${VITE_MAX}).</p>
      <p><b>Fine rotta</b>: 1.000 × rotta in proporzione al DCR, +1.000 con il 100%, +500 senza multe.</p>
      <p><b>Pausa</b>: P o Esc (Start sul controller).</p>
      </div><div class="ac-menu">${tastoMenu("indietro", "← INDIETRO", true)}</div>`, indietro);
  }
  const tabellaTop = (mio: number | null) => (top.length ? top.map((r, i) => `<tr class="${mio === i + 1 ? "ac-mio" : ""}"><td>${i + 1}°</td><td>${r.sigla}</td><td>${cifre(r.punti)}</td><td>LV ${r.livello ?? 1}</td><td>DCR ${(r.dcr ?? 0).toLocaleString("it-IT", { useGrouping: "always" })}%</td><td class="ac-quando">${quando(r.il)}</td></tr>`).join("") : `<tr><td colspan="6">Ancora nessuno: sii il primo!</td></tr>`);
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
      <div class="ac-stat"><div><b>${punti}</b><span>punti</span></div><div><b>${livello}</b><span>rotta</span></div><div><b>${consegne}/${pacchi}</b><span>consegnati</span></div><div><b>${dcr(consegne, pacchi).toLocaleString("it-IT", { useGrouping: "always" })}%</b><span>DCR · ${fasciaDcr(dcr(consegne, pacchi))}</span></div><div><b>${multe}</b><span>multe</span></div></div>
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
      const r = await fetch("/api/arcade", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sigla: s, punti, pacchi, consegne, multe, livello, dcr: dcr(consegne, pacchi), gettone }) });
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
    if (fase === "clear") { if (!bocciata && Math.random() < 0.06 * dt) fuochi(); if (t - faseT0 > (tut ? 6500 : ridotto ? 3000 : 4200)) prossimoLivello(); }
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
  saltaBtn.addEventListener("click", () => { audio.prepara(); suono("scegli"); chiudiTutorial(); });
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
.ac-crt[hidden],.ac-pausa[hidden],.ac-salta[hidden]{display:none}
.ac-salta{position:absolute;bottom:14px;right:10px;z-index:2;background:#061a36;color:#ffd34d;border:1px solid rgba(255,211,77,.6);border-radius:999px;padding:8px 14px;font:700 13px/1.2 system-ui,sans-serif;cursor:pointer}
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
.ac-tab td.ac-quando{font-size:12px;color:#9fb3d1;white-space:nowrap}
@media (max-width:480px){.ac-tab{font-size:13px}.ac-tab td{padding:3px 6px}.ac-tab td.ac-quando{font-size:10px}}
.ac-tab td:nth-child(5){color:#3ddc84;font-size:13px}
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
