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
