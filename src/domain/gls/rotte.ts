/**
 * Le rotte di GLS (Castel Maggiore, filiale E3), contate dai mandati: le regole che la specifica dei mandati tiene fuori
 * dalla lettura e mette nelle viste (docs/gls/MANDATI_E3_formato.md, sezioni 11.2 e 11.3).
 *
 *  - **Rotta** = una riga del mandato con GG > 0: un PDA che in quel giorno ha fatto la giornata. GG = 0,5 è solo una regola
 *    di fatturazione di GLS: vale una rotta intera.
 *  - **Perimetro**: solo la nostra società (91); mai il PDA 0 (la riga della società); fuori i PDA che non sono autisti.
 *    Le motrici di terzi (770, 775, 780) sono di altre società e quindi restano fuori da sole.
 *  - **Elettrica o no**: dal furgone con cui il PDA è uscito quel giorno («GLS Log Giornaliero») e dall'alimentazione scritta
 *    nella scheda del mezzo. Una rotta è elettrica se quel giorno il PDA ha usato almeno un furgone elettrico; se del giorno
 *    non c'è la targa, la rotta è «senza targa»: non si indovina.
 * Puro.
 */

/** La nostra società nel mandato. */
export const SOCIETA_NOSTRA = 91;
/**
 * PDA fuori dalle rotte: 628 (ritiri annullati), 1000, 8900 e 9002 (backlog) non sono autisti; 8510 (city depot 2) è «da
 * decidere» e resta fuori finché il titolare non decide. In più tutti i PDA da 9000 in su («altri 9xxx»).
 * Il **280** la specifica lo metteva tra i non autisti, ma nei mandati ha giornate con consegne: il titolare ha deciso il
 * 21/12/2026 che **si conta** («il 280 contalo»). Si cambia da Configurazione (`gls.rotte.pdaFuori`) senza toccare il codice.
 */
export const PDA_FUORI = [628, 1000, 8510, 8900, 9002];

export type RigaRotta = { data: string; societa_cod: number; pda: number; gg: number };

/** Una riga del mandato è una rotta di GLS? */
export function eRotta(r: RigaRotta, fuori: readonly number[] = PDA_FUORI): boolean {
  return r.societa_cod === SOCIETA_NOSTRA && r.pda !== 0 && r.gg > 0 && r.pda < 9000 && !fuori.includes(r.pda);
}

export type TipoRotta = "elettrica" | "normale" | "senzaTarga";
/**
 * Elettrica, normale o senza targa. `targhe`: i furgoni del PDA in quel giorno (dal log); `elettriche`: le targhe con
 * alimentazione elettrica nella scheda del mezzo.
 */
export function tipoRotta(targhe: readonly string[] | undefined, elettriche: ReadonlySet<string>): TipoRotta {
  if (!targhe?.length) return "senzaTarga";
  return targhe.some((t) => elettriche.has(t)) ? "elettrica" : "normale";
}

export type RotteMese = {
  mese: string; giorni: number; primo: string; ultimo: string;
  rotte: number; elettriche: number; normali: number; senzaTarga: number;
  /** quota di rotte con la targa: sotto `COPERTURA_MINIMA` la divisione tra elettriche e normali non si usa */
  copertura: number;
};
/** Sotto questa quota di rotte con la targa nel log, quante sono elettriche non si può dire (aprile 2026: 77%). */
export const COPERTURA_MINIMA = 0.9;

/** Rotte per mese, con la divisione per tipo. `conteggi`: una riga per mese e tipo, già sommata dal database. */
export function rotteMese(conteggi: { mese: string; tipo: TipoRotta; rotte: number; giorni?: number; primo?: string; ultimo?: string }[], giorniMese: Map<string, { giorni: number; primo: string; ultimo: string }>): RotteMese[] {
  const per = new Map<string, RotteMese>();
  for (const c of conteggi) {
    const g = giorniMese.get(c.mese) ?? { giorni: 0, primo: "", ultimo: "" };
    const x = per.get(c.mese) ?? { mese: c.mese, ...g, rotte: 0, elettriche: 0, normali: 0, senzaTarga: 0, copertura: 0 };
    x.rotte += c.rotte;
    if (c.tipo === "elettrica") x.elettriche += c.rotte; else if (c.tipo === "normale") x.normali += c.rotte; else x.senzaTarga += c.rotte;
    per.set(c.mese, x);
  }
  return [...per.values()].map((x) => ({ ...x, copertura: x.rotte ? (x.rotte - x.senzaTarga) / x.rotte : 0 })).sort((a, b) => a.mese.localeCompare(b.mese));
}
/** La divisione tra elettriche e normali si può usare? Solo se quasi tutte le rotte del mese hanno la targa. */
export const divisioneNota = (r: Pick<RotteMese, "copertura" | "rotte">) => r.rotte > 0 && r.copertura >= COPERTURA_MINIMA;

/**
 * Il mese è coperto per intero dai mandati? Sì se l'ultimo giorno caricato è negli ultimi 3 giorni del mese (il mese può
 * finire di domenica o con un festivo) o se c'è già un giorno del mese dopo.
 */
export function meseIntero(mese: string, ultimoGiorno: string, ultimoInAssoluto: string): boolean {
  const [a, m] = mese.split("-").map(Number);
  const fine = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return ultimoInAssoluto.slice(0, 7) > mese || Number(ultimoGiorno.slice(8, 10)) >= fine - 2;
}

/** Targa italiana scritta bene (AA999AA), senza spazi e in maiuscolo; null per «AFFIANCAMENTO», «RIMINI» e simili. */
export function targaPulita(v: unknown): string | null {
  const t = String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[A-Z]{2}\d{3}[A-Z]{2}$/.test(t) ? t : null;
}

export type MezzoGiorno = { giorno: string; pda: number; targa: string };
type Cella = string | number | boolean | Date | null | undefined;

/**
 * «GLS Log Giornaliero», foglio LOG_GIORNALIERO: con che furgone è uscito ogni PDA ogni giorno (colonne DATA, COD, TARGA).
 * Si tengono solo giorno, PDA e targa: il nome dell'autista non si legge. null se il foglio non è quello.
 */
export function leggiLogMezzi(m: Cella[][]): { righe: MezzoGiorno[]; scartate: number } | null {
  const t = (v: Cella) => String(v ?? "").trim().toUpperCase();
  const hr = m.findIndex((r) => r.some((v) => t(v) === "DATA") && r.some((v) => t(v) === "COD") && r.some((v) => t(v) === "TARGA"));
  if (hr < 0) return null;
  const h = m[hr].map(t), cd = h.indexOf("DATA"), cp = h.indexOf("COD"), ct = h.indexOf("TARGA");
  const visti = new Set<string>(), righe: MezzoGiorno[] = [];
  let scartate = 0;
  for (const r of m.slice(hr + 1)) {
    const d = r[cd];
    if (d === null || d === undefined || d === "") continue;
    const pda = Number(r[cp]), targa = targaPulita(r[ct]);
    // le date di Excel arrivano a mezzanotte UTC: mezza giornata in più le tiene nel giorno giusto con qualunque fuso
    const giorno = d instanceof Date ? new Date(d.getTime() + 12 * 3600_000).toISOString().slice(0, 10) : /^\d{4}-\d{2}-\d{2}/.test(String(d)) ? String(d).slice(0, 10) : null;
    if (!giorno || !Number.isInteger(pda) || pda <= 0 || !targa) { scartate++; continue; }
    const k = `${giorno}|${pda}|${targa}`;
    if (visti.has(k)) continue;
    visti.add(k); righe.push({ giorno, pda, targa });
  }
  return { righe, scartate };
}
