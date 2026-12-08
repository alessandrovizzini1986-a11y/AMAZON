/**
 * Carenza di malattia ridotta: CCNL Logistica, Trasporto Merci e Spedizione, Testo Unico del 6/12/2024, art. 54 bis
 * (misure contro l'assenteismo del personale viaggiante e operativo).
 *
 * Per le malattie che iniziano il giorno prima o il giorno dopo una giornata non lavorativa, il trattamento dei primi
 * tre giorni a carico dell'azienda è: 4° evento 75%, 5° 50%, 6° 25%, dal 7° niente. Gli eventi si contano nell'anno di
 * calendario (1/1–31/12). Non vale per ricoveri, day hospital, patologie gravi (circ. INPS 95/2016) né per gli eventi
 * con prognosi iniziale di almeno 7 giorni. Sono fatti salvi gli accordi aziendali o territoriali.
 *
 * Dai calendari dei LUL non si vedono né la prognosi iniziale né i ricoveri: come prognosi si usa la durata
 * dell'evento (dal primo all'ultimo giorno di malattia). Per questo il risultato è un segnale, non un conteggio certo.
 */
import { eMalattia, type GiornoLul } from "./eventiMalattia";
import { percentualeCarenza, type VoceCarenza } from "./controlliBuste";

/** Percentuale dovuta sui primi tre giorni, per numero d'ordine dell'evento a ridosso di un giorno non lavorativo. */
export const percentualeDovuta = (n: number) => (n <= 3 ? 100 : n === 4 ? 75 : n === 5 ? 50 : n === 6 ? 25 : 0);
/** Prognosi da cui la regola non si applica (giorni). */
export const PROGNOSI_ESCLUSA = 7;

export type EventoMalattia = {
  /** primo giorno di malattia, AAAA-MM-GG */
  inizio: string;
  /** giorni di calendario dal primo all'ultimo giorno di malattia */
  durata: number;
  /** giorni di malattia segnati nei primi tre giorni di calendario dell'evento */
  giorniCarenza: number;
  /** comincia il giorno prima o il giorno dopo una giornata non lavorativa */
  aRidosso: boolean;
};

type Giorno = { data: string; tipo: "M" | "R" | "L" };
const piu = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);

/**
 * Eventi di malattia di una persona dai calendari mensili (mese di lavoro "AAAA-MM"), anche a cavallo di due mesi.
 * Giorni di malattia di fila = un evento; i riposi in mezzo non lo spezzano, un giorno lavorato o un'altra assenza sì.
 * Riposo = giorno senza ore e senza giustificativi: è la "giornata non lavorativa" della regola.
 */
export function eventiDaCalendari(mesi: { mese: string; giorni: GiornoLul[] }[]): EventoMalattia[] {
  const tutti = new Map<string, Giorno>();
  for (const m of mesi) for (const d of m.giorni) {
    const data = `${m.mese}-${String(d.g).padStart(2, "0")}`;
    const tipo = d.giust.some(([c]) => eMalattia(c)) ? "M" : d.ore > 0 || (d.str ?? 0) > 0 || d.giust.length > 0 ? "L" : "R";
    tutti.set(data, { data, tipo });
  }
  const giorni = [...tutti.values()].sort((a, b) => a.data.localeCompare(b.data));
  const eventi: EventoMalattia[] = [];
  let i = 0;
  while (i < giorni.length) {
    if (giorni[i].tipo !== "M") { i++; continue; }
    // l'evento va avanti finché ci sono giorni di malattia o riposi consecutivi nel calendario; si chiude sull'ultimo giorno di malattia
    let j = i, ultimo = i;
    while (j + 1 < giorni.length && giorni[j + 1].data === piu(giorni[j].data, 1) && giorni[j + 1].tipo !== "L") { j++; if (giorni[j].tipo === "M") ultimo = j; }
    const inizio = giorni[i].data, prima = tutti.get(piu(inizio, -1)), dopo = tutti.get(piu(inizio, 1));
    const primiTre = [0, 1, 2].map((k) => tutti.get(piu(inizio, k))).filter((g) => g?.tipo === "M").length;
    eventi.push({ inizio, durata: Math.round((Date.parse(giorni[ultimo].data) - Date.parse(inizio)) / 864e5) + 1, giorniCarenza: primiTre, aRidosso: prima?.tipo === "R" || dopo?.tipo === "R" });
    i = ultimo + 1;
  }
  return eventi;
}

export type EventoRidotto = { inizio: string; n: number; percentuale: number; giorni: number };
export type RigaCarenza = {
  codice: string; nome: string; station: string;
  /** tutti gli eventi di malattia dell'anno */
  eventi: number;
  /** eventi brevi che iniziano a ridosso di un giorno non lavorativo: sono quelli che la regola conta */
  aRidosso: number;
  /** quelli dal quarto in poi, con la percentuale dovuta */
  daRidurre: EventoRidotto[];
  giorniDaRidurre: number;
  giorniPieni: number; giorniRidotti: number; pagatoPieno: number; pagatoRidotto: number;
  /** valore di un giorno di carenza al 100% (dalle voci in busta); null se non si ricava */
  valoreGiorno: number | null;
  /** quanto si doveva risparmiare con le riduzioni e quanto si è risparmiato davvero in busta */
  risparmioDovuto: number; risparmioInBusta: number;
  /** carenza pagata in più rispetto alla regola (stima) */
  inPiu: number;
  segnale: boolean;
};
const r2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Per persona: eventi dell'anno, quelli che la regola conta, i giorni di carenza che andavano ridotti e quelli ridotti
 * davvero in busta. Segnale = almeno un giorno che andava ridotto e risulta pagato pieno.
 */
export function controlloCarenza(persone: { codice: string; nome: string; station: string; eventi: EventoMalattia[] }[], voci: VoceCarenza[], anno: number): RigaCarenza[] {
  const perCodice = new Map<string, VoceCarenza[]>();
  for (const v of voci) if (percentualeCarenza(v.descrizione) !== null) perCodice.set(v.codice, [...(perCodice.get(v.codice) ?? []), v]);
  const codici = new Map(persone.map((p) => [p.codice, p]));
  for (const [c, vs] of perCodice) if (!codici.has(c)) codici.set(c, { codice: c, nome: vs[0].nome, station: vs[0].station, eventi: [] });
  const righe: RigaCarenza[] = [];
  for (const p of codici.values()) {
    const vs = perCodice.get(p.codice) ?? [];
    let giorniPieni = 0, giorniRidotti = 0, pagatoPieno = 0, pagatoRidotto = 0, equivalenti = 0, risparmiati = 0;
    for (const v of vs) {
      const pct = percentualeCarenza(v.descrizione)!;
      if (pct >= 100) { giorniPieni += v.giorni; pagatoPieno += v.importo; } else { giorniRidotti += v.giorni; pagatoRidotto += v.importo; risparmiati += v.giorni * (1 - pct / 100); }
      if (pct > 0) equivalenti += v.giorni * (pct / 100);
    }
    const valoreGiorno = equivalenti > 0 ? r2((pagatoPieno + pagatoRidotto) / equivalenti) : null;
    const dellAnno = p.eventi.filter((e) => e.inizio.startsWith(`${anno}-`)).sort((a, b) => a.inizio.localeCompare(b.inizio));
    const contati = dellAnno.filter((e) => e.aRidosso && e.durata < PROGNOSI_ESCLUSA);
    const daRidurre = contati.map((e, i) => ({ inizio: e.inizio, n: i + 1, percentuale: percentualeDovuta(i + 1), giorni: e.giorniCarenza })).filter((e) => e.percentuale < 100 && e.giorni > 0);
    const giorniDaRidurre = daRidurre.reduce((a, e) => a + e.giorni, 0);
    const dovuti = daRidurre.reduce((a, e) => a + e.giorni * (1 - e.percentuale / 100), 0);
    if (!vs.length && !dellAnno.length) continue;
    const inPiu = valoreGiorno ? r2(Math.max(0, dovuti - risparmiati) * valoreGiorno) : 0;
    righe.push({
      codice: p.codice, nome: p.nome, station: p.station, eventi: dellAnno.length, aRidosso: contati.length, daRidurre, giorniDaRidurre,
      giorniPieni: r2(giorniPieni), giorniRidotti: r2(giorniRidotti), pagatoPieno: r2(pagatoPieno), pagatoRidotto: r2(pagatoRidotto), valoreGiorno,
      risparmioDovuto: valoreGiorno ? r2(dovuti * valoreGiorno) : 0, risparmioInBusta: valoreGiorno ? r2(risparmiati * valoreGiorno) : 0, inPiu,
      segnale: giorniDaRidurre - giorniRidotti >= 1 && dovuti - risparmiati > 0.2,
    });
  }
  return righe.sort((a, b) => Number(b.segnale) - Number(a.segnale) || b.inPiu - a.inPiu || b.aRidosso - a.aRidosso || b.eventi - a.eventi);
}
