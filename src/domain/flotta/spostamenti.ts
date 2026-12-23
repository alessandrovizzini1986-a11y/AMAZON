/**
 * Spostamenti dei mezzi tra le station letti dalle note della scheda (titolare 23/12/2026: «anche se sono stati spostati,
 * che lo leggi dalle note, cambia da lì il costo»).
 *
 * Chi segue i mezzi scrive nelle note quando un furgone ha cambiato station: «IN GLS FINO AL 22/12/2026», «FINO AL 7/12/2026
 * IN DLO5», «spostata da DVN1 a GLS in data 07/04/2026», «presa da DLO5 in data 11/12/2025». Il sito lo spostamento lo
 * registra da solo nella storia delle station, ma con la data in cui ha letto la Lista Targhe, che arriva giorni dopo.
 * Qui la data della nota **corregge il giorno dello spostamento già registrato**: il mezzo costa alla station (e
 * all'appalto) di prima fino al giorno scritto, a quella nuova dal giorno dopo.
 *
 * Quello che una nota non dice non si inventa: una nota senza data, o che parla di una station in cui per la storia il
 * mezzo non è mai stato (non si sa da quando c'era), non cambia niente e finisce nell'elenco delle note non usate.
 */
export type PeriodoStation = { station: string; da: string; a: string | null };
/** Il mezzo era nella station `prima` e dal giorno `dal` è nella station `dopo` (null = quella che viene dopo nella storia). */
export type Spostamento = { prima: string; dopo: string | null; dal: string | null; /** giorno e mese scritti senza l'anno */ senzaAnno?: { giorno: number; mese: number; giornoDopo: boolean } };

const piu = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const distanza = (a: string, b: string) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000);
const valida = (a: number, m: number, g: number) => { const d = new Date(Date.UTC(a, m - 1, g)); return d.getUTCFullYear() === a && d.getUTCMonth() === m - 1 && d.getUTCDate() === g; };

/** Una nota parla di uno spostamento? (serve a contare quelle che il sito non è riuscito a usare) */
export const parlaDiSpostamento = (nota: string | null | undefined) => /fino\s+(al|il)\b|spostat|trasferit|passat\w*\s+da\b|pres[ao]\s+da\b/i.test(nota ?? "");

const DATA = String.raw`(\d{1,2})\s*[\/.\-]\s*(\d{1,2})(?:\s*[\/.\-]\s*(\d{2,4}))?`;

/**
 * Gli spostamenti scritti in una nota. `stationDi` riconosce una station dal testo (codice, o «gls», «castelmaggiore»):
 * null se non è una delle nostre. Una data senza anno resta da completare (`senzaAnno`): lo fa `storiaConNote`, che sa
 * quando il sito ha registrato lo spostamento.
 */
export function spostamentiDaNota(nota: string | null | undefined, stationDi: (testo: string) => string | null): Spostamento[] {
  const t = nota ?? "", out: Spostamento[] = [];
  const ST = String.raw`([A-Za-z]{3}\d|gls|castel\s?maggiore)`;
  const data = (g: string, m: string, a: string | undefined, giornoDopo: boolean): Pick<Spostamento, "dal" | "senzaAnno"> | null => {
    const gg = Number(g), mm = Number(m);
    if (!(gg >= 1 && gg <= 31 && mm >= 1 && mm <= 12)) return null;
    if (!a) return { dal: null, senzaAnno: { giorno: gg, mese: mm, giornoDopo } };
    const aa = a.length === 2 ? 2000 + Number(a) : Number(a);
    if (!valida(aa, mm, gg)) return null;
    const d = `${aa}-${String(mm).padStart(2, "0")}-${String(gg).padStart(2, "0")}`;
    return { dal: giornoDopo ? piu(d, 1) : d };
  };
  const aggiungi = (prima: string | null, dopo: string | null, d: ReturnType<typeof data>) => { if (prima && d && prima !== dopo) out.push({ prima, dopo, ...d }); };
  // «IN GLS FINO AL 22/12/2026»: lì fino a quel giorno compreso
  for (const m of t.matchAll(new RegExp(String.raw`\bin\s+${ST}\s+fino\s+(?:al|il)(?:\s+gio\w+)?\s+${DATA}`, "gi"))) aggiungi(stationDi(m[1]), null, data(m[2], m[3], m[4], true));
  // «FINO AL 7/12/2026 IN DLO5», «fino al 16.12 su DLO5», «FINO IL GIORNO 12/11/2026 IN DER2»
  for (const m of t.matchAll(new RegExp(String.raw`fino\s+(?:al|il)(?:\s+gio\w+)?\s+${DATA}\s+(?:in|su|a)\s+${ST}`, "gi"))) aggiungi(stationDi(m[4]), null, data(m[1], m[2], m[3], true));
  // «spostata da DVN1 a GLS in data 07/04/2026», «trasferito da DLO2 A GLS 24/04/2026»: dal giorno scritto è nella nuova
  for (const m of t.matchAll(new RegExp(String.raw`(?:spostat\w*|trasferit\w*|passat\w*)\s+da\s+${ST}\s+a\s+${ST}(?:\s+in\s+data|\s+il)?\s+${DATA}`, "gi"))) aggiungi(stationDi(m[1]), stationDi(m[2]), data(m[3], m[4], m[5], false));
  // «presa da DLO5 in data 11/12/2025»
  for (const m of t.matchAll(new RegExp(String.raw`pres[ao]\s+da\s+${ST}(?:\s+in\s+data|\s+il)?\s+${DATA}`, "gi"))) aggiungi(stationDi(m[1]), null, data(m[2], m[3], m[4], false));
  return out;
}

/** Quanti giorni al massimo tra la data della nota e quella registrata dal sito perché siano lo stesso spostamento. */
export const FINESTRA_SPOSTAMENTO = 62;

export type StoriaLetta = {
  periodi: PeriodoStation[];
  /** spostamenti della nota usati per correggere una data (con il giorno dal quale il mezzo è nella station nuova) */
  usati: { prima: string; dal: string }[];
  /** spostamenti letti nella nota che nella storia non hanno un passaggio da correggere */
  nonUsati: Spostamento[];
  /** la nota parla di uno spostamento ma non c'è una station e una data da leggere */
  senzaData: boolean;
};

/**
 * La storia delle station di un mezzo con i giorni degli spostamenti presi dalle note. Per ogni spostamento della nota si
 * cerca nella storia il passaggio dalla stessa station di partenza (alla station di arrivo, se la nota la dice) registrato
 * entro `FINESTRA_SPOSTAMENTO` giorni: se c'è, il periodo di prima finisce il giorno prima e quello dopo comincia il
 * giorno della nota. Se non c'è, la storia resta com'è.
 */
export function storiaConNote(storia: readonly PeriodoStation[], nota: string | null | undefined, stationDi: (testo: string) => string | null): StoriaLetta {
  const periodi = [...storia].sort((x, y) => x.da.localeCompare(y.da)).map((p) => ({ ...p }));
  const letti = spostamentiDaNota(nota, stationDi);
  const usati: StoriaLetta["usati"] = [], nonUsati: Spostamento[] = [];
  for (const s of letti) {
    let scelto: { i: number; dal: string; lontano: number } | null = null;
    for (let i = 0; i + 1 < periodi.length; i++) {
      const p = periodi[i], q = periodi[i + 1];
      if (p.station !== s.prima || q.station === s.prima || (s.dopo && q.station !== s.dopo) || !p.a || Math.abs(distanza(q.da, p.a)) > 1) continue;
      // una data senza anno: l'anno che la porta più vicino al giorno registrato dal sito
      const candidati = s.dal ? [s.dal] : [Number(q.da.slice(0, 4)) - 1, Number(q.da.slice(0, 4)), Number(q.da.slice(0, 4)) + 1].filter((a) => valida(a, s.senzaAnno!.mese, s.senzaAnno!.giorno))
        .map((a) => { const d = `${a}-${String(s.senzaAnno!.mese).padStart(2, "0")}-${String(s.senzaAnno!.giorno).padStart(2, "0")}`; return s.senzaAnno!.giornoDopo ? piu(d, 1) : d; });
      for (const dal of candidati) {
        const lontano = Math.abs(distanza(q.da, dal));
        if (lontano <= FINESTRA_SPOSTAMENTO && dal > p.da && (!q.a || dal <= q.a) && (!scelto || lontano < scelto.lontano)) scelto = { i, dal, lontano };
      }
    }
    if (!scelto) { nonUsati.push(s); continue; }
    periodi[scelto.i].a = piu(scelto.dal, -1); periodi[scelto.i + 1].da = scelto.dal; usati.push({ prima: s.prima, dal: scelto.dal });
  }
  return { periodi, usati, nonUsati, senzaData: parlaDiSpostamento(nota) && !letti.length };
}

/** Uno spostamento letto in una nota cade nel mese AAAA-MM? (una data senza anno: basta il mese) */
export const nelMese = (s: Spostamento, mese: string) => (s.dal ? s.dal.startsWith(mese) : !!s.senzaAnno && s.senzaAnno.mese === Number(mese.slice(5)));

/**
 * In che station è un mezzo in un giorno: il periodo che lo contiene (se due si toccano, quello che comincia dopo); in un
 * buco della storia, l'ultima station conosciuta prima di quel giorno; prima di tutta la storia, la prima; senza storia,
 * quella della scheda.
 */
export function stationIl(giorno: string, periodi: readonly PeriodoStation[], attuale: string): string {
  let dentro: PeriodoStation | null = null, prima: PeriodoStation | null = null;
  for (const p of periodi) {
    if (p.da <= giorno && (!p.a || giorno <= p.a) && (!dentro || p.da >= dentro.da)) dentro = p;
    if (p.da <= giorno && (!prima || p.da >= prima.da)) prima = p;
  }
  return (dentro ?? prima ?? [...periodi].sort((x, y) => x.da.localeCompare(y.da))[0])?.station ?? attuale;
}

/** Riconosce una station scritta in una nota: il codice, oppure «gls» e «castelmaggiore» per il deposito di GLS. */
export function lettoreStation(codici: Iterable<string>): (testo: string) => string | null {
  const noti = new Map([...codici].map((c) => [c.toUpperCase(), c]));
  return (testo) => { const t = testo.toUpperCase().replace(/\s+/g, ""); return noti.get(t) ?? (t === "CASTELMAGGIORE" ? noti.get("GLS") ?? null : null); };
}

/** Quello che serve di un mezzo per sapere in quale station costa, giorno per giorno. */
export type MezzoConStoria = { stato: string; compagnia: string | null; canone: number; inizio: string | null; fine: string | null; station: string; note: string | null; storia: PeriodoStation[] };

/**
 * I periodi di un mezzo nelle station, per i canoni del Conto economico e del Cruscotto: la storia delle station con i
 * giorni degli spostamenti presi dalle note (`storiaConNote`); senza storia, la station della scheda per la durata del
 * contratto. Un mezzo cessato chiude l'ultimo periodo alla fine del contratto (senza data non conta).
 */
export function periodiDelMezzo(v: MezzoConStoria, stationDi: (testo: string) => string | null, conNote = true): { station: string; da: string; a: string | null; canone: number; sostitutivo: boolean; compagnia: string | null }[] {
  const base = { canone: v.canone, sostitutivo: v.stato === "SOSTITUTIVO", compagnia: v.compagnia };
  const fineDismesso = v.stato === "DISMESSO" ? v.fine ?? "1900-01-01" : null;
  if (v.storia.length) return (conNote ? storiaConNote(v.storia, v.note, stationDi).periodi : v.storia).map((h) => ({ ...base, station: h.station, da: h.da, a: h.a ?? fineDismesso }));
  return [{ ...base, station: v.station, da: v.inizio ?? "2000-01-01", a: fineDismesso ?? v.fine }];
}
