// Rotte contro forecast per il connettore di Claude (widget del telefono): per DS e in totale, rotte, forecast e differenza in
// numero e in %. I conti sono quelli di `confrontoSettimana`: qui si scelgono le DS e si dice cosa manca. Puro.

import { dsAmazon } from '@/domain/fatture/fatturato';
import { CATEGORIE, confronto, type Confronto, type SettimanaVsForecast } from './rotte-vs-forecast';

/** Tutto null = la DS non è stata letta: non è zero. */
export interface DeltaRotte { rotte: number | null; forecast: number | null; differenza: number | null; differenzaPct: number | null }
export interface RotteWidget {
  /** settimana Amazon in corso, solo giorni chiusi e scaricati, contro il forecast degli stessi giorni */
  settimana: { nome: string; finoAl: string | null; totale: DeltaRotte; ds: (DeltaRotte & { ds: string; giorni: number; giorniMancanti: number })[] };
  /** rotte assegnate al giro di oggi, provvisorie; null = giro non ancora fatto. Il totale conta solo le DS lette */
  oggi: { data: string; alle: string | null; totale: DeltaRotte; ds: (DeltaRotte & { ds: string })[] } | null;
}
const NIENTE: DeltaRotte = { rotte: null, forecast: null, differenza: null, differenzaPct: null };
const delta = (c: Confronto): DeltaRotte => ({ rotte: c.rotte, forecast: c.forecast, differenza: c.differenza, differenzaPct: c.differenzaPct });

export function rotteWidget({ settimana: s, registroOggi, ds, alle }: {
  settimana: Pick<SettimanaVsForecast, 'settimana' | 'stazioni' | 'totale' | 'oggi'>; registroOggi: { stazione: string; esito: string }[]; ds: readonly string[]; alle: string | null;
}): RotteWidget {
  // una DS con una sua station in errore (DVN1 con DVN6 non letta) resta senza numero: un conto monco sembrerebbe un calo
  const lette = new Set<string>(), errori = new Set<string>();
  for (const r of registroOggi) (r.esito === 'ok' || r.esito === 'vuoto' ? lette : errori).add(dsAmazon(r.stazione));
  const oggi = ds.map((d) => {
    const x = s.oggi?.perStazione.find((p) => p.stazione === d);
    if (!s.oggi || !lette.has(d) || errori.has(d)) return { ds: d, ...NIENTE };
    return { ds: d, ...delta(confronto(x ? CATEGORIE.reduce((t, c) => t + x.rotte[c], 0) : 0, x ? CATEGORIE.reduce((t, c) => t + x.forecast[c], 0) : 0)) };
  });
  const conOggi = oggi.filter((x) => x.rotte !== null);
  return {
    settimana: {
      nome: s.settimana, finoAl: s.totale.giorni.at(-1) ?? null, totale: s.totale.giorni.length ? delta(s.totale.tutte) : NIENTE,
      ds: ds.map((d) => { const x = s.stazioni.find((p) => p.stazione === d); return { ds: d, ...(x?.giorni.length ? delta(x.tutte) : NIENTE), giorni: x?.giorni.length ?? 0, giorniMancanti: x?.mancanti.length ?? 0 }; }),
    },
    oggi: s.oggi && conOggi.length ? { data: s.oggi.data, alle, ds: oggi, totale: delta(confronto(conOggi.reduce((t, x) => t + x.rotte!, 0), conOggi.reduce((t, x) => t + x.forecast!, 0))) } : null,
  };
}
