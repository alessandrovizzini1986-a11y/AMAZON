// Tredicesima: quanti mesi ci si aspetta di vedere pagati, contro quelli scritti nel cedolino.
// Regola: un mese conta se la persona è in forza per almeno 15 giorni di calendario; i mesi si riducono con il part-time
// (61,54% → 12 mesi diventano 7,385, come li scrive il cedolino). Dall'organico non si vedono i cambi di orario in corso
// d'anno né le assenze che non maturano la tredicesima (aspettativa, assenze non retribuite): una differenza è un segnale
// da guardare, non un errore certo.

export const TOLLERANZA_MESI = 0.15;

function giorno(a: number, m: number, g: number) { return Date.UTC(a, m, g) / 86_400_000; }
function daData(d: Date | string | null | undefined): number | null {
  if (!d) return null;
  const s = typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? giorno(+m[1], +m[2] - 1, +m[3]) : null;
}

/** Mesi dell'anno in cui la persona è in forza per almeno 15 giorni. */
export function mesiInForza(anno: number, assunzione: Date | string | null | undefined, cessazione: Date | string | null | undefined): number {
  const a = daData(assunzione), c = daData(cessazione);
  let n = 0;
  for (let m = 0; m < 12; m++) {
    const inizio = Math.max(giorno(anno, m, 1), a ?? -Infinity), fine = Math.min(giorno(anno, m + 1, 0), c ?? Infinity);
    if (fine - inizio + 1 >= 15) n++;
  }
  return n;
}

/** Mesi attesi in cedolino: mesi in forza × percentuale di orario (0 o mancante = tempo pieno). */
export function mesiAttesi(anno: number, assunzione: Date | string | null | undefined, cessazione: Date | string | null | undefined, pctPt: number | null | undefined): number {
  const quota = pctPt && pctPt > 0 && pctPt < 100 ? pctPt / 100 : 1;
  return Math.round(mesiInForza(anno, assunzione, cessazione) * quota * 1000) / 1000;
}

export type EsitoTredicesima = "in linea" | "meno mesi" | "più mesi" | "non confrontabile";

/** Confronto tra i mesi pagati e quelli attesi. Senza uno dei due non si confronta (mancante non è zero). */
export function esitoTredicesima(pagati: number | null | undefined, attesi: number | null | undefined): EsitoTredicesima {
  if (pagati == null || attesi == null) return "non confrontabile";
  const d = pagati - attesi;
  return Math.abs(d) <= TOLLERANZA_MESI ? "in linea" : d < 0 ? "meno mesi" : "più mesi";
}
