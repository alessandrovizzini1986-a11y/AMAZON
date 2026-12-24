/**
 * Il widget delle rotte di «In breve» (titolare 21/12/2026: «una sorta di widget come quello che ho nel telefono, che legge
 * anche le rotte live dal giro del portale… e poi sotto un grafico di andamento»). Prompt in
 * docs/ux-guida/PROMPT_widget_rotte_in_breve.md. Qui non si conta niente: si mettono in riga i numeri del connettore
 * (`RotteWidget`: rotte, forecast delle sole Next, tipi, annullate, soglie) e, per il grafico, le settimane dello storico.
 * Puro: niente database.
 */
import type { RotteWidget, TipiRotte } from "@/lib/portale-sync/rotte-widget";
import { coloreDi, type Colore, type Soglia, type SogliaConNext } from "@/domain/forecast/soglieRotte";
import { storicoDiTipo, type GiornoStorico } from "@/domain/forecast/previsioneRotte";
import { addGiorni, inizioSettimana } from "@/domain/forecast/settimane";
import { GIORNI_ANNO_PRIMA, rotteSettimana } from "@/domain/inizio";

/** Una riga del widget: una station, o il totale. Tutto null = non letta: «—», mai zero. */
export type RigaWidget = {
  ds: string;
  /** rotte Next Day a blocco pieno (senza la micro cargo) e quelle previste da Amazon (forecast delle sole Next) */
  next: number | null; previste: number | null; differenza: number | null; pct: number | null;
  same: number | null; /** SWA/Micro: i ritiri SWA (DER1) e la micro cargo (DLO4) */ swa: number | null; /** rotte con un tipo che il sito non riconosce */ altre: number | null;
  /** tutte le rotte della riga: next + same + SWA/Micro + altre */ totale: number | null;
  /** annullate in ritardo da Amazon; null = non ancora scaricate */ annullate: number | null;
  /** il semaforo del telefono, sulle sole Next; null = manca il numero o la soglia */ colore: Colore | null;
};
export type VistaWidget = {
  chi: "oggi" | "settimana";
  /** oggi: il giorno; settimana: l'ultimo giorno chiuso (null = settimana appena cominciata) */ giorno: string | null;
  righe: RigaWidget[]; totale: RigaWidget;
  /** oggi: l'ora dell'ultimo giro (ISO); settimana: quanti giorni chiusi sono dentro */ alle?: string | null; giorniChiusi?: number;
  /** le station senza numero: finché ce ne sono il totale è di una parte sola, e la risposta non è «sì» né «no» */ mancano: string[];
  /** settimana: le station con meno giorni letti delle altre (i giorni che mancano restano fuori anche dalle previste) */ indietro?: string[];
  /** oggi: quante delle rotte contate non avevano ancora l'autista sul portale quando il giro le ha lette */ daAssegnare?: number;
};

const NIENTE = (ds: string): RigaWidget => ({ ds, next: null, previste: null, differenza: null, pct: null, same: null, swa: null, altre: null, totale: null, annullate: null, colore: null });
const senzaNumero = (righe: RigaWidget[]) => righe.filter((r) => r.totale === null).map((r) => r.ds);
/** Con una station che manca il semaforo del totale si spegne: sarebbe il giudizio di una parte. */
const giudica = (t: RigaWidget, mancano: string[]): RigaWidget => (mancano.length ? { ...t, colore: null } : t);
const sogliaNext = (s: SogliaConNext | undefined): Soglia | null => s?.next ?? null;

function riga(ds: string, x: { rotte: number | null; lateCancel: number | null; tipi: TipiRotte }, soglia: SogliaConNext | undefined): RigaWidget {
  if (x.rotte === null) return NIENTE(ds);
  const n = x.tipi.next;
  return { ds, next: n.rotte, previste: n.forecast, differenza: n.differenza, pct: n.differenzaPct, same: x.tipi.same.rotte, swa: x.tipi.swa.rotte, altre: x.tipi.altro, totale: x.rotte, annullate: x.lateCancel, colore: coloreDi(n.differenzaPct, sogliaNext(soglia)) };
}

/**
 * Le due viste del widget. `solo` = chi ha una station vede la sua: una riga sola, che fa anche da totale (i numeri delle
 * altre non escono dal server). «Oggi» è null finché il giro di oggi non è stato fatto.
 */
export function visteWidget(w: RotteWidget, solo: string | null = null, daAssegnare: Record<string, number> = {}): { oggi: VistaWidget | null; settimana: VistaWidget } {
  const tieni = <T extends { ds: string }>(xs: T[]) => (solo ? xs.filter((x) => x.ds === solo) : xs);
  const s = w.soglie;
  const settRighe = tieni(w.settimana.ds).map((x) => riga(x.ds, x, s?.settimana.ds.find((y) => y.ds === x.ds)));
  const settMancano = w.settimana.finoAl ? senzaNumero(settRighe) : [];
  const settimana: VistaWidget = {
    chi: "settimana", giorno: w.settimana.finoAl, righe: settRighe, mancano: settMancano,
    indietro: tieni(w.settimana.ds).filter((x) => x.giorni > 0 && x.giorni < Math.max(...w.settimana.ds.map((y) => y.giorni))).map((x) => x.ds),
    totale: solo ? { ...(settRighe[0] ?? NIENTE(solo)) } : giudica(riga("Totale", w.settimana.totale, s?.settimana.totale), settMancano),
    giorniChiusi: Math.max(0, ...tieni(w.settimana.ds).map((x) => x.giorni)),
  };
  if (!w.oggi) return { oggi: null, settimana };
  const oggiRighe = tieni(w.oggi.ds).map((x) => riga(x.ds, x, s?.giorno.ds.find((y) => y.ds === x.ds)));
  const senzaAutista = oggiRighe.reduce((t, x) => t + (x.totale === null ? 0 : daAssegnare[x.ds] ?? 0), 0);
  const oggiMancano = senzaNumero(oggiRighe);
  const oggi: VistaWidget = { chi: "oggi", giorno: w.oggi.data, alle: w.oggi.alle, daAssegnare: senzaAutista, righe: oggiRighe, mancano: oggiMancano, totale: solo ? { ...(oggiRighe[0] ?? NIENTE(solo)) } : giudica(riga("Totale", w.oggi.totale, s?.giorno.totale), oggiMancano) };
  // la station di chi guarda non è stata letta oggi: per lui «oggi» non c'è
  return { oggi: solo && oggi.totale.totale === null ? null : oggi, settimana };
}

// ───────────────────────── i tipi di rotta del grafico di andamento ─────────────────────────
// Titolare 22/12/2026: «dobbiamo comparare next con next, same con same e SWA con SWA, e su DLO4 c'è la micro cargo…
// ogni categoria di rotta ha una tariffa»; «cargo e micro su DLO4 sono la stessa cosa»; «visto che le SWA ce le abbiamo
// soltanto in DER1 e le micro solo in DLO4, fai SWA/micro: non c'è bisogno di un'altra colonna». Tre tipi, gli stessi di
// tutto il sito (`NOMI_CATEGORIA`), ognuno confrontato con sé stesso; sommati danno il totale.
// Prompt in docs/ux-guida/PROMPT_andamento_per_tipo.md.
export const TIPI_ANDAMENTO = ["next", "same", "swa"] as const;
export type TipoAndamento = (typeof TIPI_ANDAMENTO)[number];
export const NOME_TIPO_ANDAMENTO: Record<TipoAndamento, string> = { next: "Next", same: "Same day", swa: "SWA/Micro" };
/** Come si dice in una frase («le rotte Next»). */
export const FRASE_TIPO_ANDAMENTO: Record<TipoAndamento, string> = { next: "rotte Next", same: "rotte Same day", swa: "rotte SWA/Micro" };

/**
 * Lo storico di un tipo solo, con la stessa forma dello storico di tutte le rotte: così `rotteSettimana` e
 * `andamentoRotte` fanno gli stessi conti di sempre. È `storicoDiTipo` della previsione (stesse rotte e stesso forecast
 * per tipo di tutto il sito): Next = le next a blocco pieno; SWA/Micro = i ritiri più la micro cargo.
 */
export const storicoPerTipo = (storico: GiornoStorico[], tipo: TipoAndamento): GiornoStorico[] => storicoDiTipo(storico, tipo === "swa" ? "mfn" : tipo);

/** Una settimana del grafico di andamento. Una linea c'è solo se copre gli stessi giorni delle rotte (mele con mele). */
export type PuntoAndamento = { domenica: string; rotte: number | null; previste: number | null; unAnnoFa: number | null; /** cosa manca in questa settimana, in parole */ nota: string | null };

/**
 * Le ultime `n` settimane **complete** (quella in corso sta nel widget, a giorni): rotte fatte, previste da Amazon negli
 * stessi giorni (`rotteSettimana`, gli stessi conti del riquadro di prima) e fatte nella stessa settimana di un anno fa.
 * Un anno fa è la settimana intera di 52 settimane prima, per le stesse station: settimana piena contro settimana piena
 * (lo storico di allora sono le fatture: un giorno senza righe è un giorno senza rotte). Se una station allora non c'era,
 * il confronto manca e la linea si interrompe: non è «zero rotte». Lo stesso se a una station mancano le rotte di giorni in cui
 * Amazon ne aveva previste: la somma delle altre sembrerebbe un crollo.
 */
export function andamentoRotte(storico: GiornoStorico[], oggi: string, ds: readonly string[], n = 12): PuntoAndamento[] {
  const questa = inizioSettimana(oggi), out: PuntoAndamento[] = [];
  const annoFa = (dom: string): { rotte: number | null; senza: string[] } => {
    const da = addGiorni(dom, -GIORNI_ANNO_PRIMA), a = addGiorni(da, 6), per = new Map<string, number>();
    for (const g of storico) if (g.data >= da && g.data <= a && g.rotte !== null && g.fonte !== "oggi" && ds.includes(g.ds)) per.set(g.ds, (per.get(g.ds) ?? 0) + g.rotte);
    const senza = ds.filter((d) => !per.has(d));
    return { rotte: senza.length ? null : [...per.values()].reduce((t, x) => t + x, 0), senza };
  };
  // fin dove una station è in fattura un giorno senza righe è un giorno senza rotte (annullate tutte, o ferma): uno zero vero
  const inFattura = new Map<string, string>();
  for (const g of storico) if (g.fonte === "fattura" && g.data > (inFattura.get(g.ds) ?? "")) inFattura.set(g.ds, g.data);
  const senzaRotte = (dom: string) => {
    const a = addGiorni(dom, 6), giorni = new Map<string, number>();
    for (const g of storico) if (g.data >= dom && g.data <= a && g.rotte === null && (g.fonte !== null || g.data > (inFattura.get(g.ds) ?? "")) && (g.uso ?? 0) > 0 && ds.includes(g.ds)) giorni.set(g.ds, (giorni.get(g.ds) ?? 0) + 1);
    return ds.filter((d) => giorni.has(d)).map((d) => `${d} (${giorni.get(d) === 1 ? "un giorno" : `${giorni.get(d)} giorni`})`);
  };
  for (let i = n; i >= 1; i--) {
    const dom = addGiorni(questa, -7 * i), t = rotteSettimana(storico, dom, oggi, ds).totale;
    const giorni = t.forecast.attese; // giorni-station con le rotte
    if (!giorni) { out.push({ domenica: dom, rotte: null, previste: null, unAnnoFa: null, nota: "Per questa settimana non ho le rotte." }); continue; }
    const buchi = senzaRotte(dom);
    if (buchi.length) { out.push({ domenica: dom, rotte: null, previste: null, unAnnoFa: null, nota: `Non la disegno: mancano le rotte di ${buchi.join(", ")}.` }); continue; }
    const tuttoPrevisto = t.forecast.coppie === giorni, allora = annoFa(dom);
    const note = [tuttoPrevisto ? null : "le rotte previste da Amazon non coprono tutti i giorni", allora.rotte !== null ? null : `di un anno fa non ho le rotte${allora.senza.length < ds.length ? ` di ${allora.senza.join(", ")}` : ""}`].filter(Boolean);
    out.push({ domenica: dom, rotte: t.rotte, previste: tuttoPrevisto ? Math.round(t.forecast.allora ?? 0) : null, unAnnoFa: allora.rotte, nota: note.length ? `Non disegno tutto: ${note.join("; ")}.` : null });
  }
  return out;
}

/** Il grafico di un tipo: le stesse dodici settimane, con le rotte, le previste e un anno fa di quel tipo soltanto. */
export const andamentoTipo = (storico: GiornoStorico[], tipo: TipoAndamento, oggi: string, ds: readonly string[], n = 12): PuntoAndamento[] =>
  andamentoRotte(storicoPerTipo(storico, tipo), oggi, ds, n);

/**
 * Un tipo si mostra solo se lì esiste: almeno una rotta nelle settimane del grafico, oppure un anno fa almeno una a
 * settimana in media (tre mezze rotte di cargo bike in un autunno non fanno un tipo da confrontare).
 */
export const tipoPresente = (punti: PuntoAndamento[]): boolean =>
  punti.some((x) => (x.rotte ?? 0) > 0) || (punti.length > 0 && punti.reduce((t, x) => t + (x.unAnnoFa ?? 0), 0) >= punti.length);
