import { chiave, quantitaOrdine, somma, TAGLIE_VESTIARIO, VESTIARIO, type GiacenzaStation, type Ordine, type Prodotto, type Quantita } from "@/domain/dpi/dpi";

/**
 * La sintesi in testa a Divise e DPI (titolare 18/12/2026: prima i numeri e un grafico, il resto si apre). Nessun conto
 * nuovo: sono le somme delle righe che la pagina mostra già (giacenze per station, ordini, scorta dell'ultimo ordine).
 * Amazon e GLS restano separati. Una station senza form è un dato che manca, non uno zero.
 */
export const GIORNI_FORM_VECCHIO = 35;

export type BarraGiacenza = { station: string; /** contati nell'ultimo form + arrivati dopo; null = nessun form */ pezzi: number | null; giorni: number | null; vecchio: boolean; inArrivo: number };

export type SintesiDpi = {
  /** pezzi nelle station Amazon che hanno un form: contati + arrivati dopo. null = nessuna station Amazon ha un form */
  pezzi: number | null;
  /** di cui arrivati con un ordine dopo l'ultimo form */
  arrivatiDopo: number;
  /** quante station Amazon hanno almeno un form, su quante */
  conForm: number; stationAmazon: number;
  /** GLS a parte; null = nessun form */
  gls: number | null;
  /** pezzi di ordini richiesti o confermati (solo gli articoli riconosciuti, come nella tabella) */
  inArrivoAmazon: number; inArrivoGls: number;
  ordiniAperti: number;
  /** l'ordine più recente non annullato */
  ultimoOrdine: Ordine | null;
  /** una barra per station, GLS compresa */
  barre: BarraGiacenza[];
  /** la station Amazon con il form più vecchio */
  piuVecchio: { station: string; giorni: number } | null;
};

const pezziDi = (x: GiacenzaStation) => somma(x.contato) + somma(x.arrivatoDopo);

/** `g` = le righe di `giacenze`; `ordini` dal più recente, come li legge la pagina. */
export function sintesiDpi(g: GiacenzaStation[], ordini: Ordine[]): SintesiDpi {
  const amazon = g.filter((x) => x.station !== "GLS"), gls = g.find((x) => x.station === "GLS");
  const conForm = amazon.filter((x) => x.ultimo);
  const vecchi = conForm.filter((x) => x.giorni !== null).sort((a, b) => b.giorni! - a.giorni!);
  return {
    pezzi: conForm.length ? conForm.reduce((a, x) => a + pezziDi(x), 0) : null,
    arrivatiDopo: amazon.reduce((a, x) => a + somma(x.arrivatoDopo), 0),
    conForm: conForm.length, stationAmazon: amazon.length,
    gls: gls?.ultimo ? pezziDi(gls) : null,
    inArrivoAmazon: amazon.reduce((a, x) => a + somma(x.inArrivo), 0), inArrivoGls: gls ? somma(gls.inArrivo) : 0,
    ordiniAperti: ordini.filter((o) => o.stato === "RICHIESTO" || o.stato === "CONFERMATO").length,
    ultimoOrdine: ordini.find((o) => o.stato !== "ANNULLATO") ?? null,
    barre: g.map((x) => ({ station: x.station, pezzi: x.ultimo ? pezziDi(x) : null, giorni: x.giorni, vecchio: x.giorni !== null && x.giorni > GIORNI_FORM_VECCHIO, inArrivo: somma(x.inArrivo) })),
    piuVecchio: vecchi[0] ? { station: vecchi[0].station, giorni: vecchi[0].giorni! } : null,
  };
}

/** Le taglie delle divise confrontate con l'ordine della scorta (tutte tranne la XS, che l'ordine grande non aveva). */
export const TAGLIE_SCORTA = TAGLIE_VESTIARIO.slice(1);

export type RestoScorta = { prodotti: Prodotto[]; ordinati: number; giacenza: number; usciti: number };

/**
 * L'ultimo ordine grande contro la giacenza di oggi, sulle divise e sulle taglie della tabella: quanto era stato ordinato,
 * quanto ce n'è e quanto è uscito. «Usciti» = ordinati − giacenza, taglia per taglia e mai sotto zero: è una stima per
 * difetto, perché nelle station c'erano già pezzi prima dell'ordine.
 */
export function restoScorta(scorta: { righe: Ordine["righe"] }, rete: Quantita): RestoScorta {
  const q = quantitaOrdine(scorta);
  const prodotti = VESTIARIO.filter((p) => somma(q, p) > 0);
  let ordinati = 0, giacenza = 0, usciti = 0;
  for (const p of prodotti) for (const t of TAGLIE_SCORTA) {
    const o = q[chiave(p, t)] ?? 0, c = rete[chiave(p, t)] ?? 0;
    ordinati += o; giacenza += c; usciti += Math.max(0, o - c);
  }
  return { prodotti, ordinati, giacenza, usciti };
}
