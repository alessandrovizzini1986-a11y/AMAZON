/**
 * Cosa succede caricando uno o più mandati di GLS, prima di caricarli: la stessa anteprima in File GLS (la casa dei file di
 * GLS) e nella zona di riserva di Mandati GLS. Le regole sono quelle del salvataggio (`controlliMandato`, `giorniDaScrivere`).
 */
import { controlliMandato, decodificaMandato, giorniDaScrivere, leggiMandato, valoriControllo, type Mandato } from "./mandato";
import { eRotta } from "./rotte";

export type SintesiMandato = { valori: ReturnType<typeof valoriControllo>; rotte: number; giorni: string[]; periodoAl: string };
export type EffettoMandato = ReturnType<typeof giorniDaScrivere>;

/** I giorni di cui un mandato dice qualcosa: consegne e ritiri, sanzioni o magazzino. */
export const giorniMandato = (o: Mandato) => [...new Set([...o.righe.map((r) => r.data), ...o.sanzioni.map((r) => r.data), ...o.magazzino.righe.map((r) => r.data)])].sort();

/** Legge e controlla un mandato: i numeri per l'anteprima, oppure perché non entrerebbe. */
export function sintesiMandato(bytes: Uint8Array, nome: string): { sintesi: SintesiMandato } | { errori: string[] } {
  let o: Mandato;
  try { o = leggiMandato(decodificaMandato(bytes).testo, nome); } catch (e) { return { errori: [`C0: ${e instanceof Error ? e.message : "il file non si legge"}`] }; }
  const errori = controlliMandato(o).errori;
  if (errori.length) return { errori };
  return { sintesi: { valori: valoriControllo(o), rotte: o.righe.filter((r) => eRotta(r)).length, giorni: giorniMandato(o), periodoAl: o.periodo_al! } };
}

/**
 * Per ogni mandato, nell'ordine in cui si caricano, quali giorni sono nuovi, quali si sostituiscono e quali non si toccano.
 * Un file tiene conto di quelli caricati prima di lui nello stesso trascinamento.
 */
export function effettoMandati(file: Pick<SintesiMandato, "giorni" | "periodoAl">[], giaCaricati: ReadonlyMap<string, string>): EffettoMandato[] {
  const ora = new Map(giaCaricati);
  return file.map((f) => {
    const e = giorniDaScrivere(f.giorni, f.periodoAl, ora);
    for (const g of [...e.nuovi, ...e.sostituiti]) ora.set(g, f.periodoAl);
    return e;
  });
}

/** Tanti mandati insieme: ogni giorno una volta sola, rispetto a com'è il sito adesso. */
export function effettoInsieme(effetti: EffettoMandato[]): EffettoMandato {
  const unici = (f: (e: EffettoMandato) => string[]) => [...new Set(effetti.flatMap(f))].sort();
  const nuovi = unici((e) => e.nuovi), sostituiti = unici((e) => e.sostituiti).filter((g) => !nuovi.includes(g));
  return { nuovi, sostituiti, saltati: unici((e) => e.saltati).filter((g) => !nuovi.includes(g) && !sostituiti.includes(g)) };
}
