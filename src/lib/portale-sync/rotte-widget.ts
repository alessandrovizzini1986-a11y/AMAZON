// Rotte contro forecast per il connettore di Claude (widget del telefono): per DS e in totale, rotte, forecast e differenza in
// numero e in %. I conti sono quelli di `confrontoSettimana`: qui si scelgono le DS e si dice cosa manca. Puro.

import { dsAmazon } from '@/domain/fatture/fatturato';
import { CATEGORIE, confronto, type Confronto, type SettimanaVsForecast } from './rotte-vs-forecast';
import type { SoglieRotte } from '@/domain/forecast/soglieRotte';

/** Tutto null = la DS non è stata letta: non è zero. */
export interface DeltaRotte { rotte: number | null; forecast: number | null; differenza: number | null; differenzaPct: number | null }
/**
 * Rotte annullate in ritardo da Amazon («Annullamento AMZL in ritardo» di Harmony). Non c'è un dato in diretta (titolare
 * 17/12/2026: «non le vedo live, ho solo lo storico dal giorno prima»): per oggi è quasi sempre null, il dato più fresco
 * è quello di ieri. null = non ancora scaricato: mai 0 al suo posto. In fattura sono la voce «AMZL Late Cancel».
 */
export interface Annullate { lateCancel: number | null }
export interface RotteWidget {
  /** settimana Amazon in corso, solo giorni chiusi e scaricati, contro il forecast degli stessi giorni */
  settimana: { nome: string; finoAl: string | null; totale: DeltaRotte & Annullate; ds: (DeltaRotte & Annullate & { ds: string; giorni: number; giorniMancanti: number })[] };
  /** rotte assegnate al giro di oggi, provvisorie; null = giro non ancora fatto. Il totale conta solo le DS lette */
  oggi: { data: string; alle: string | null; totale: DeltaRotte & Annullate; ds: (DeltaRotte & Annullate & { ds: string })[] } | null;
  /** i tagli del giorno prima, il dato più fresco che esiste: per station e totale (il totale solo se tutte le station hanno il dato) */
  ieri: { data: string; totale: Annullate; ds: (Annullate & { ds: string })[] };
  /**
   * Soglie del semaforo (titolare 17/12/2026), in % di scostamento dal forecast, dallo storico dell'ultimo anno: `giorno` per il
   * numero di oggi, `settimana` per quello della settimana (contata fino allo stesso giorno). Gialla sotto `giallo`, rossa sotto
   * `rosso`. null = non calcolate (o storico troppo corto, dentro): il widget resta senza colore, mai verde al posto di un dato che manca.
   */
  soglie: SoglieRotte | null;
}
const NIENTE: DeltaRotte = { rotte: null, forecast: null, differenza: null, differenzaPct: null };
const delta = (c: Confronto): DeltaRotte => ({ rotte: c.rotte, forecast: c.forecast, differenza: c.differenza, differenzaPct: c.differenzaPct });

/** La somma solo se ogni pezzo c'è: un pezzo che manca rende null tutto (un conto monco sembrerebbe un numero vero). */
const sommaSeTutti = (xs: (number | null | undefined)[]): number | null => (xs.length && xs.every((x) => x != null) ? xs.reduce<number>((t, x) => t + x!, 0) : null);

export function rotteWidget({ settimana: s, registroOggi, ds, alle, lateCancel, ieri, soglie }: {
  /** soglie del semaforo già calcolate (`soglieRotte`); senza, il campo è null */
  soglie?: SoglieRotte | null;
  /** il giorno prima di oggi (AAAA-MM-GG) */
  ieri: string;
  /** rotte annullate in ritardo da Amazon per «giorno|DS» (Harmony): solo i giorni in cui il dato c'è */
  lateCancel?: Map<string, number>;
  settimana: Pick<SettimanaVsForecast, 'settimana' | 'stazioni' | 'totale' | 'oggi'>; registroOggi: { stazione: string; esito: string }[]; ds: readonly string[]; alle: string | null;
}): RotteWidget {
  // una DS con una sua station in errore (DVN1 con DVN6 non letta) resta senza numero: un conto monco sembrerebbe un calo
  const lette = new Set<string>(), errori = new Set<string>();
  for (const r of registroOggi) (r.esito === 'ok' || r.esito === 'vuoto' ? lette : errori).add(dsAmazon(r.stazione));
  const oggi = ds.map((d) => {
    const x = s.oggi?.perStazione.find((p) => p.stazione === d);
    if (!s.oggi || !lette.has(d) || errori.has(d)) return { ds: d, ...NIENTE, lateCancel: null };
    return { ds: d, ...delta(confronto(x ? CATEGORIE.reduce((t, c) => t + x.rotte[c], 0) : 0, x ? CATEGORIE.reduce((t, c) => t + x.forecast[c], 0) : 0)), lateCancel: lateCancel?.get(`${s.oggi.data}|${d}`) ?? null };
  });
  const conOggi = oggi.filter((x) => x.rotte !== null);
  const sett = ds.map((d) => {
    const x = s.stazioni.find((p) => p.stazione === d);
    return { ds: d, ...(x?.giorni.length ? delta(x.tutte) : NIENTE), lateCancel: x?.giorni.length ? sommaSeTutti(x.giorni.map((g) => lateCancel?.get(`${g}|${d}`))) : null, giorni: x?.giorni.length ?? 0, giorniMancanti: x?.mancanti.length ?? 0 };
  });
  const diIeri = ds.map((d) => ({ ds: d, lateCancel: lateCancel?.get(`${ieri}|${d}`) ?? null }));
  return {
    soglie: soglie ?? null,
    ieri: { data: ieri, totale: { lateCancel: sommaSeTutti(diIeri.map((x) => x.lateCancel)) }, ds: diIeri },
    settimana: {
      nome: s.settimana, finoAl: s.totale.giorni.at(-1) ?? null,
      totale: { ...(s.totale.giorni.length ? delta(s.totale.tutte) : NIENTE), lateCancel: sommaSeTutti(sett.filter((x) => x.giorni > 0).map((x) => x.lateCancel)) },
      ds: sett,
    },
    oggi: s.oggi && conOggi.length ? { data: s.oggi.data, alle, ds: oggi, totale: { ...delta(confronto(conOggi.reduce((t, x) => t + x.rotte!, 0), conOggi.reduce((t, x) => t + x.forecast!, 0))), lateCancel: sommaSeTutti(conOggi.map((x) => x.lateCancel)) } } : null,
  };
}
