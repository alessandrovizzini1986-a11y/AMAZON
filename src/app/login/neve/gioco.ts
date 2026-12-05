/**
 * Il pupazzo che si sposta e gioca: frasi e piccoli calcoli puri (testati), usati dal motore della neve.
 */

export const FRASI_VOLO = ["Ehi! Dove mi porti? ☃", "Wooo, si vola! ❄", "Piano, piano… mi sciolgo!", "Mi gira la testa!", "Tienimi bene, eh!"];
export const FRASI_ATTERRA = ["Atterrato! ❄", "Ecco, qui va bene.", "Uff, che viaggio.", "Bel posto, grazie ☃"];
export const FRASI_CAPPELLO = ["Il mio cappello! Me lo riporti?", "Oh no, il cappello! Mi aiuti?", "Brr, senza cappello! Me lo ridai?"];
export const FRASI_GRAZIE = ["Grazie! Senza cappello mi sentivo nudo ☃", "Che gentile! ❄", "Grazie, ora sono di nuovo elegante 🎩"];
export const FRASI_SCOCCIATO = ["Va be', faccio da solo…", "Grazie dell'aiuto, eh. 😒", "Uffa! Me lo prendo io.", "Tutto io devo fare qui…"];
export const FRASI_HMPF = ["Hmpf.", "Adesso sì che mi tocchi, eh?", "Non ti parlo per tre secondi."];
export const FRASI_NOIA = ["Mi annoio… guarda cosa so fare! ☃", "Un po' di allenamento ❄", "Ta-daaa! Il giocoliere di neve"];
export const FRASI_PASSI = ["Sgranchisco le gambe… ah no, non le ho.", "Faccio due passi ❄", "Giro di ronda ☃"];

export const aCaso = <T>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];
export const limita = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/**
 * Dove può stare il pupazzo: dentro lo schermo e non dietro il riquadro del login
 * (se c'è posto a sinistra o a destra, va dal lato più vicino; altrimenti resta dov'è).
 */
export function posizioneLibera(x: number, W: number, riquadro: { l: number; r: number } | null, margine = 40, bordo = 30): number {
  const dentro = limita(x, bordo, W - bordo);
  if (!riquadro || dentro <= riquadro.l - margine || dentro >= riquadro.r + margine) return dentro;
  const sx = riquadro.l - margine, dx = riquadro.r + margine;
  const okSx = sx >= bordo, okDx = dx <= W - bordo;
  if (okSx && okDx) return dentro - sx < dx - dentro ? sx : dx;
  if (okSx) return sx;
  if (okDx) return dx;
  return dentro;
}

/**
 * Palla i (0..2) del giocoliere al tempo ms: cascata a tre palle tra le due mani.
 * Restituisce lo spostamento dal centro delle mani (dx tra -1 e 1, in, mano larga 1) e l'altezza (0..1).
 */
export function pallaGiocoliere(ms: number, i: number, periodo = 850): { dx: number; su: number } {
  const g = ms / periodo + i / 3;
  const ph = g - Math.floor(g);
  const da = Math.floor(g) % 2 === 0 ? -1 : 1;
  return { dx: da * (1 - 2 * ph), su: Math.sin(ph * Math.PI) };
}

// ── scaletta per salire e scendere dal riquadro del login
export const FRASI_SOPRA = ["Che vista da quassù! ❄", "Il re del login ☃", "Da quassù controllo chi entra ☃"];
export const FRASI_SCENDO = ["Scendo un attimo ☃", "Giù dalla scaletta…", "Vado a fare un giro di sotto"];
export const FRASI_SALGO = ["Torno su, si sta meglio ☃", "Su per la scaletta!", "Vado a vedere il panorama"];
export const FRASI_NUOVA_SCALA = ["Tiro fuori la mia scaletta 🪜", "Per fortuna ho la scaletta!"];
export const FRASI_BLOCCATO = ["La mia scaletta! E adesso come scendo?", "Ehi, chi ha buttato giù la scaletta?", "Sono bloccato quassù… portami giù tu?"];
export const FRASI_SCAVO = ["Dov'era la mia scaletta… eccola!", "Scavo, scavo… ☃", "Neve dappertutto, la ritrovo io"];
export const FRASI_CADUTA = ["Aaaah!", "Ehi! C'ero sopra io!", "Ahia… la prossima volta avvisa!"];

/** Il pupazzo può stare sopra il riquadro solo se sopra c'è posto per tutta la sua altezza (sul telefono di solito no). */
export const puoStareSopra = (riqTop: number, scala: number) => riqTop > 125 * scala + 20;

/** C'è spazio per la scaletta su quel lato del riquadro? (sul telefono il riquadro occupa quasi tutta la larghezza) */
export const spazioScala = (riq: { l: number; r: number }, W: number, lato: -1 | 0 | 1, spazio = 70) => (lato < 0 ? riq.l > spazio : lato > 0 ? W - riq.r > spazio : false);
/** Da che lato appoggiare la scaletta: dove c'è spazio (prima a sinistra), 0 se non c'è da nessuna parte. */
export function latoScala(riq: { l: number; r: number }, W: number, spazio = 70): -1 | 0 | 1 {
  if (spazioScala(riq, W, -1, spazio)) return -1;
  if (spazioScala(riq, W, 1, spazio)) return 1;
  return 0;
}

/**
 * Scaletta pieghevole che si apre: u (0..1) del tempo di apertura → quanta lunghezza si vede (da ripiegata a tutta)
 * e quanto sono ancora piegate le stanghe (zig-zag, 1 = chiusa).
 */
export function aperturaScala(u: number): { lungo: number; piega: number } {
  const v = limita(u, 0, 1), e = 1 - (1 - v) * (1 - v);
  return { lungo: 0.18 + 0.82 * e, piega: 1 - e };
}

/** Il cappello che torna per magia: spirale che si stringe mentre sale e scende sulla testa (u 0..1). */
export function voloMagico(u: number, da: { x: number; y: number }, a: { x: number; y: number }, s = 1): { x: number; y: number; rot: number } {
  const v = limita(u, 0, 1), e = v * v * (3 - 2 * v);
  return { x: da.x + (a.x - da.x) * e + Math.sin(v * Math.PI * 4) * 34 * s * (1 - v), y: da.y + (a.y - da.y) * e - Math.sin(v * Math.PI) * 110 * s, rot: v * Math.PI * 4 };
}

export const FRASI_VADO_CAPPELLO = ["Va be', scendo a riprendermelo ☃", "Il mio cappello! Arrivo…", "Tiro fuori la scaletta e vado 🎩"];
export const FRASI_SALGO_CAPPELLO = ["Il cappello è lassù… salgo!", "Su a riprendermi il cappello 🎩"];
export const FRASI_MAGIA = ["Abracadabra… cappello, torna! ✨", "Per i poteri del freddo polare! ❄", "Sim sala bim, cappello a me! ✨"];
export const FRASI_TADA = ["Ta-dà! Mago di neve 🎩", "Visto? Magia ✨", "E nessuno ha visto il trucco ☃"];

export type GeoScala = { xp: number; yp: number; xt: number; yt: number; L: number; a0: number };
/** Scaletta appoggiata: piede sulla neve a 34 px dal riquadro, cima sul bordo. a0 = inclinazione dalla verticale. */
export function geometriaScala(lato: -1 | 1, riq: { l: number; t: number; r: number }, yPiede: number): GeoScala {
  const xp = lato < 0 ? riq.l - 34 : riq.r + 34, xt = lato < 0 ? riq.l - 4 : riq.r + 4, yt = riq.t - 2;
  return { xp, yp: yPiede, xt, yt, L: Math.hypot(xt - xp, yPiede - yt), a0: Math.atan2(xt - xp, yPiede - yt) };
}
/** Cima della scaletta ruotata di `ang` sul piede (0 = in verticale, ±π/2 = sdraiata). */
export const cimaScala = (g: GeoScala, ang: number) => ({ x: g.xp + Math.sin(ang) * g.L, y: g.yp - Math.cos(ang) * g.L });
/** Dove sta in orizzontale un punto della scaletta in piedi a quell'altezza. */
export const xSullaScala = (g: GeoScala, y: number) => g.xp + (g.xt - g.xp) * limita((g.yp - y) / (g.yp - g.yt), 0, 1);

/** Distanza di un punto da un segmento: serve a capire se il clic ha preso la scaletta. */
export function distanzaSegmento(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const u = l2 ? limita(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
  return Math.hypot(px - (ax + u * dx), py - (ay + u * dy));
}

/**
 * Ritmo dei fotogrammi: al massimo 60 al secondo mentre succede qualcosa (trascini, palle in volo, il pupazzo cammina),
 * 30 quando nevica e basta. Sugli schermi a 120/144 Hz requestAnimationFrame arriva più spesso: i giri in più si saltano.
 */
export const MS_VIVACE = 1000 / 60, MS_CALMO = 1000 / 30;
export const daSaltare = (t: number, ultimo: number, vivace: boolean) => t - ultimo < (vivace ? MS_VIVACE : MS_CALMO) - 2;
/** Dopo un minuto senza mouse, tasti o tocchi (e niente in corso) la neve si ferma; riparte al primo movimento. */
export const PAUSA_INATTIVO_MS = 60_000;
export const daFermare = (t: number, ultimoInput: number, occupato: boolean) => !occupato && t - ultimoInput > PAUSA_INATTIVO_MS;
