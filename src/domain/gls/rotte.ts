/**
 * Le rotte di GLS (Castel Maggiore, filiale E3), contate dai mandati: le regole che la specifica dei mandati tiene fuori
 * dalla lettura e mette nelle viste (docs/gls/MANDATI_E3_formato.md, sezioni 11.2 e 11.3).
 *
 *  - **Rotta** = una riga del mandato con GG > 0: un PDA che in quel giorno ha fatto la giornata. GG = 0,5 è solo una regola
 *    di fatturazione di GLS: vale una rotta intera.
 *  - **Perimetro** (docs/gls/SPECIFICA.md, punto 5.1, titolare 23/12/2026): la nostra società, codici 91 e 94 (la taskforce
 *    del 2026); mai il PDA 0 (la riga della società); fuori le motrici di terzi (770, 775, 780). Dentro le taskforce
 *    e il city depot (8500). I dedicati ai clienti (900, 950) contano fino a tutto il 2026 e non più
 *    dal 1° gennaio 2027: li fa un camion già uscito. Le rotte del 2026 per mese sono uguali
 *    alla tabella del titolare e di Engineer, 9 mesi su 9. È la regola di tutto il sito: costo per rotta e controllo giornaliero danno lo stesso numero.
 *  - **Elettrica o no**: dal furgone con cui il PDA è uscito quel giorno («GLS Log Giornaliero») e dall'alimentazione scritta
 *    nella scheda del mezzo. Una rotta è elettrica se quel giorno il PDA ha usato almeno un furgone elettrico; se del giorno
 *    non c'è la targa, la rotta è «senza targa»: non si indovina.
 * Puro.
 */

/** La nostra società nel mandato (Professional Solutions): serve alle sanzioni del mese (i volumi contano tutte le righe, anche dei terzi). */
export const SOCIETA_NOSTRA = 91;
/** Le società le cui giornate sono rotte nostre: 91 Professional Solutions e 94 (la taskforce del 2026). */
export const SOCIETA_NOSTRE: readonly number[] = [91, 94];
/**
 * PDA fuori dalle rotte: le motrici di terzi (770, 775, 780), che hanno i volumi ma non sono rotte nostre. Si cambia da
 * Configurazione (`gls.rotte.pdaFuori`) senza toccare il codice.
 * Fino al 23/12/2026 l'elenco era 628, 1000, 8510, 8900, 9002 più tutti i palmari da 9000 in su: nel 2026 nessuno di
 * quelli ha mai avuto una giornata, quindi i numeri dei due elenchi sono gli stessi, 11 mesi su 11. Se GLS darà una
 * giornata a uno di quei palmari, con la regola di oggi conta come rotta (detto al titolare). Il 280 si conta («il 280
 * contalo», titolare 21/12/2026).
 */
export const PDA_FUORI = [770, 775, 780];

/**
 * I palmari dedicati a un cliente (900 Spandex, 950 Top Paraf): nel mandato hanno la giornata ma zero spedizioni, solo ritiri.
 * Li fa un camion già uscito con il suo palmare (titolare 30/12/2026: «è un camion già uscito, togli quelle rotte dal conto»):
 * contarli voleva dire due rotte per un camion solo. I loro ritiri sono nostri e restano nei totali: cambia solo il numero di
 * rotte. **Solo dal 1° gennaio 2027** (titolare, stesso giorno: «non possiamo cambiare numeri ora»; «tra gennaio e settembre il
 * numero di rotte deve essere 12807»): il 2026 resta com'è sempre stato. L'elenco si cambia da Configurazione (`gls.rotte.pdaStessoCamion`).
 */
export const PDA_STESSO_CAMION = [900, 950];
export const DAL_STESSO_CAMION = "2027-01-01";

/**
 * Volumi in più rispetto al mandato, per giorno. Sabato 1° agosto 2026 Engineer conta 14 rotte, 713 spedizioni e 552 consegnate;
 * il mandato 10, 356 e 276. Vale Engineer (titolare 30/12/2026: «il problema è l'1 agosto, allinea con Engineering», poi «anche
 * spedizioni, stop, tutto quanto»): agosto fa 931 rotte, 54.095 affidate e 44.616 consegnate come nel suo foglio
 * PRODUTTIVITA_2026, e gennaio–settembre 12.807 rotte. Stop e ritiri di agosto erano già uguali ai suoi e non si toccano.
 * Nella divisione per mezzo stanno in «Non abbinato»: di che mezzo fossero non si sa. Le righe del mandato restano com'erano.
 */
export type VolumiInPiu = { rotte: number; affidate: number; consegnate: number; nonConsegnate: number };
export const VOLUMI_IN_PIU: Readonly<Record<string, VolumiInPiu>> = { "2026-08-01": { rotte: 4, affidate: 357, consegnate: 276, nonConsegnate: 81 } };
/** I totali di ogni giorno (una riga per giorno), con i volumi in più dove ci sono. */
export const conVolumiInPiu = <T extends VolumiInPiu & { data: string }>(righe: readonly T[]): T[] => righe.map((r) => {
  const v = VOLUMI_IN_PIU[r.data];
  return v ? { ...r, rotte: r.rotte + v.rotte, affidate: r.affidate + v.affidate, consegnate: r.consegnate + v.consegnate, nonConsegnate: r.nonConsegnate + v.nonConsegnate } : r;
});

export type RigaRotta = { data: string; societa_cod: number; pda: number; gg: number };

/** Una riga del mandato è una rotta di GLS? */
export function eRotta(r: RigaRotta, fuori: readonly number[] = PDA_FUORI, stesso: readonly number[] = PDA_STESSO_CAMION): boolean {
  return SOCIETA_NOSTRE.includes(r.societa_cod) && r.pda !== 0 && r.gg > 0 && !fuori.includes(r.pda) && !(r.data >= DAL_STESSO_CAMION && stesso.includes(r.pda));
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
