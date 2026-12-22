// Rotte contro forecast per il connettore di Claude (widget del telefono): per DS e in totale, rotte, forecast e differenza in
// numero e in %. I conti sono quelli di `confrontoSettimana`: qui si scelgono le DS e si dice cosa manca. Puro.

import { dsAmazon } from '@/domain/fatture/fatturato';
import { CATEGORIE, confronto, type Categoria, type Confronto, type SettimanaVsForecast } from './rotte-vs-forecast';
import type { SoglieRotte } from '@/domain/forecast/soglieRotte';

/** Tutto null = la DS non è stata letta: non è zero. */
export interface DeltaRotte { rotte: number | null; forecast: number | null; differenza: number | null; differenzaPct: number | null }
/**
 * Rotte annullate in ritardo da Amazon («Annullamento AMZL in ritardo» di Harmony). Non c'è un dato in diretta (titolare
 * 17/12/2026: «non le vedo live, ho solo lo storico dal giorno prima»): per oggi è quasi sempre null, il dato più fresco
 * è quello di ieri. null = non ancora scaricato: mai 0 al suo posto. In fattura sono la voce «AMZL Late Cancel».
 */
export interface Annullate { lateCancel: number | null }
/** Un tipo di rotta senza il confronto con il forecast: quante rotte e quante annullate in ritardo. */
export interface TipoRotte { rotte: number | null; lateCancel: number | null }
/**
 * Le rotte divise per tipo di servizio (titolare 21/12/2026). Ogni tipo ha la sua tariffa e si confronta con sé stesso
 * (titolare 22/12/2026: «questo tipo di separazione vale per tutto, anche per il widget»):
 * - `next` = Next Day a blocco pieno, **senza** la micro cargo (fino al 22/12/2026 la comprendeva);
 * - `same` = Same Day; `swa` = MFN pickup (anche quelle tra i «servizi esclusi» di Harmony);
 * - `cargo` = micro cargo: cargo bike (2 blocchi = 1 rotta) più Micro Oversize, che a DLO4 sono la stessa cosa (titolare
 *   22/12/2026). Le previste sono quelle che Amazon scrive nel forecast per il cargo bike (il Micro Oversize non c'è);
 * - `altro` = rotte contate nel totale con un tipo che il sito non riconosce (di solito il tipo vuoto sul portale).
 * next + same + swa + cargo + altro = `rotte` della stessa riga. Differenza e % di `next` e di `cargo` sono sul forecast
 * dello stesso tipo. `next.lateCancel` sono le annullate di tutte le next day, micro cargo compresa (Harmony non le divide
 * oltre). Tutto null = dato mancante, mai zero.
 */
export interface TipiRotte { next: DeltaRotte & Annullate; same: TipoRotte; swa: TipoRotte; cargo: DeltaRotte; altro: number | null }
export type AnnullatePerTipo = { next: number; same: number; swa: number };
export interface RotteWidget {
  /** settimana Amazon in corso, solo giorni chiusi e scaricati, contro il forecast degli stessi giorni */
  settimana: { nome: string; finoAl: string | null; totale: DeltaRotte & Annullate & { tipi: TipiRotte }; ds: (DeltaRotte & Annullate & { ds: string; giorni: number; giorniMancanti: number; tipi: TipiRotte })[] };
  /** rotte in programma al giro di oggi (con l'autista o non ancora partite), provvisorie; null = giro non ancora fatto. Il totale conta solo le DS lette */
  oggi: { data: string; alle: string | null; totale: DeltaRotte & Annullate & { tipi: TipiRotte }; ds: (DeltaRotte & Annullate & { ds: string; tipi: TipiRotte })[] } | null;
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
const TIPI_NIENTE: TipiRotte = { next: { ...NIENTE, lateCancel: null }, same: { rotte: null, lateCancel: null }, swa: { rotte: null, lateCancel: null }, cargo: { ...NIENTE }, altro: null };

/** La somma solo se ogni pezzo c'è: un pezzo che manca rende null tutto (un conto monco sembrerebbe un numero vero). */
const sommaSeTutti = (xs: (number | null | undefined)[]): number | null => (xs.length && xs.every((x) => x != null) ? xs.reduce<number>((t, x) => t + x!, 0) : null);

/** La micro cargo dentro le next di una riga (cargo bike più Micro Oversize), e quella prevista da Amazon. */
type Dentro = { cargo: number; micro: number; forecastCargo: number };
const SENZA: Dentro = { cargo: 0, micro: 0, forecastCargo: 0 };
/** I tipi di una riga: le next a blocco pieno (senza la micro cargo e senza quelle di tipo non riconosciuto, che vanno in `altro`). */
function tipiDi(rotte: Record<Categoria, number>, forecastNext: number, ignote: number, lc: (t: keyof AnnullatePerTipo) => number | null, dentro: Dentro = SENZA): TipiRotte {
  const cargo = Math.min(Math.max(0, dentro.cargo + dentro.micro), rotte.next);
  const altro = Math.min(Math.max(0, ignote), rotte.next - cargo), fCargo = Math.min(Math.max(0, dentro.forecastCargo), forecastNext);
  return { next: { ...delta(confronto(rotte.next - cargo - altro, forecastNext - fCargo)), lateCancel: lc("next") }, same: { rotte: rotte.same, lateCancel: lc("same") }, swa: { rotte: rotte.mfn, lateCancel: lc("swa") },
    cargo: delta(confronto(cargo, fCargo)), altro };
}
/** I tipi di più righe sommati (il totale): solo righe con il dato. */
function sommaTipi(righe: TipiRotte[]): TipiRotte {
  if (!righe.length) return TIPI_NIENTE;
  const som = (f: (t: TipiRotte) => number | null) => righe.reduce((t, x) => t + (f(x) ?? 0), 0);
  return {
    next: { ...delta(confronto(som((t) => t.next.rotte), som((t) => t.next.forecast))), lateCancel: sommaSeTutti(righe.map((t) => t.next.lateCancel)) },
    same: { rotte: som((t) => t.same.rotte), lateCancel: sommaSeTutti(righe.map((t) => t.same.lateCancel)) },
    swa: { rotte: som((t) => t.swa.rotte), lateCancel: sommaSeTutti(righe.map((t) => t.swa.lateCancel)) },
    cargo: delta(confronto(som((t) => t.cargo.rotte), som((t) => t.cargo.forecast))),
    altro: som((t) => t.altro),
  };
}

export function rotteWidget({ settimana: s, registroOggi, ds, alle, lateCancel, lateCancelTipi, ieri, soglie }: {
  /** soglie del semaforo già calcolate (`soglieRotte`); senza, il campo è null */
  soglie?: SoglieRotte | null;
  /** il giorno prima di oggi (AAAA-MM-GG) */
  ieri: string;
  /** rotte annullate in ritardo da Amazon per «giorno|DS» (Harmony): solo i giorni in cui il dato c'è */
  lateCancel?: Map<string, number>;
  /** le stesse, divise per tipo di rotta: solo i giorni in cui Harmony le ha salvate divise */
  lateCancelTipi?: Map<string, AnnullatePerTipo>;
  settimana: Pick<SettimanaVsForecast, 'settimana' | 'stazioni' | 'totale' | 'oggi'>; registroOggi: { stazione: string; esito: string }[]; ds: readonly string[]; alle: string | null;
}): RotteWidget {
  // una DS con una sua station in errore (DVN1 con DVN6 non letta) resta senza numero: un conto monco sembrerebbe un calo
  const lette = new Set<string>(), errori = new Set<string>();
  for (const r of registroOggi) (r.esito === 'ok' || r.esito === 'vuoto' ? lette : errori).add(dsAmazon(r.stazione));
  const zero = { next: 0, same: 0, mfn: 0 };
  const oggi = ds.map((d) => {
    const x = s.oggi?.perStazione.find((p) => p.stazione === d);
    if (!s.oggi || !lette.has(d) || errori.has(d)) return { ds: d, ...NIENTE, lateCancel: null, tipi: TIPI_NIENTE };
    const k = `${s.oggi.data}|${d}`;
    return { ds: d, ...delta(confronto(x ? CATEGORIE.reduce((t, c) => t + x.rotte[c], 0) : 0, x ? CATEGORIE.reduce((t, c) => t + x.forecast[c], 0) : 0)), lateCancel: lateCancel?.get(k) ?? null,
      tipi: tipiDi(x?.rotte ?? zero, x?.forecast.next ?? 0, x?.ignote ?? 0, (t) => lateCancelTipi?.get(k)?.[t] ?? null, { cargo: x?.dentroNext?.cargo ?? 0, micro: x?.dentroNext?.micro ?? 0, forecastCargo: x?.forecastCargo ?? 0 }) };
  });
  const conOggi = oggi.filter((x) => x.rotte !== null);
  const sett = ds.map((d) => {
    const x = s.stazioni.find((p) => p.stazione === d);
    const tipi = x?.giorni.length ? tipiDi({ next: x.next.rotte, same: x.same.rotte, mfn: x.mfn.rotte }, x.next.forecast, x.ignote ?? 0, (t) => sommaSeTutti(x.giorni.map((g) => lateCancelTipi?.get(`${g}|${d}`)?.[t])), { cargo: x.dentroNext?.cargo ?? 0, micro: x.dentroNext?.micro ?? 0, forecastCargo: x.forecastCargo ?? 0 }) : TIPI_NIENTE;
    return { ds: d, ...(x?.giorni.length ? delta(x.tutte) : NIENTE), lateCancel: x?.giorni.length ? sommaSeTutti(x.giorni.map((g) => lateCancel?.get(`${g}|${d}`))) : null, giorni: x?.giorni.length ?? 0, giorniMancanti: x?.mancanti.length ?? 0, tipi };
  });
  const diIeri = ds.map((d) => ({ ds: d, lateCancel: lateCancel?.get(`${ieri}|${d}`) ?? null }));
  // il totale della settimana è quello di `confrontoSettimana` (tutte le station del confronto): i tipi lo seguono; le annullate
  // per tipo, come quelle totali, solo se tutte le station confrontate le hanno
  const conSett = sett.filter((x) => x.giorni > 0);
  const tipiSett: TipiRotte = s.totale.giorni.length ? {
    ...tipiDi({ next: s.totale.next.rotte, same: s.totale.same.rotte, mfn: s.totale.mfn.rotte }, s.totale.next.forecast, s.totale.ignote ?? 0, (t) => sommaSeTutti(conSett.map((x) => x.tipi[t].lateCancel)), { cargo: s.totale.dentroNext?.cargo ?? 0, micro: s.totale.dentroNext?.micro ?? 0, forecastCargo: s.totale.forecastCargo ?? 0 }),
  } : TIPI_NIENTE;
  return {
    soglie: soglie ?? null,
    ieri: { data: ieri, totale: { lateCancel: sommaSeTutti(diIeri.map((x) => x.lateCancel)) }, ds: diIeri },
    settimana: {
      nome: s.settimana, finoAl: s.totale.giorni.at(-1) ?? null,
      totale: { ...(s.totale.giorni.length ? delta(s.totale.tutte) : NIENTE), lateCancel: sommaSeTutti(conSett.map((x) => x.lateCancel)), tipi: tipiSett },
      ds: sett,
    },
    oggi: s.oggi && conOggi.length ? { data: s.oggi.data, alle, ds: oggi, totale: { ...delta(confronto(conOggi.reduce((t, x) => t + x.rotte!, 0), conOggi.reduce((t, x) => t + x.forecast!, 0))), lateCancel: sommaSeTutti(conOggi.map((x) => x.lateCancel)), tipi: sommaTipi(conOggi.map((x) => x.tipi)) } } : null,
  };
}
