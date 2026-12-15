// Rotte dell'ultimo giorno scaricato dal giro del portale, per DS: solo quante sono. Serve al widget del telefono.
// Stessa regola di «Rotte contro forecast» (`rottePerGiorno`): qui non si conta in un altro modo. Puro: niente rete, niente database.

import { dsAmazon } from '@/domain/fatture/fatturato';
import { CATEGORIE, rottePerGiorno, type Categoria, type RigaRotta } from './rotte-vs-forecast';

/** Una riga del registro del giro (PortaleSyncPeriodo), fonti rotte_oggi e rotte_giorno. */
export interface RigaRegistro { stazione: string; periodo: string; esito: string; aggiornatoIl: string }
/** null = il giro non ha letto quella DS: non è zero */
export interface RotteDs { ds: string; rotte: number | null }
/** `provvisorie` = almeno una DS ha ancora le rotte assegnate del giro delle 14, non quelle definitive. `alle` = ultimo aggiornamento. */
export interface RotteGiorno { data: string; alle: string; provvisorie: boolean; ds: RotteDs[] }

const letto = (r: RigaRegistro) => r.esito === 'ok' || r.esito === 'vuoto';

/** L'ultimo giorno che il giro ha letto, con il momento dell'ultimo aggiornamento; null se negli ultimi giorni non c'è niente. */
export function ultimoGiornoLetto(registro: RigaRegistro[]): { data: string; alle: string } | null {
  const ok = registro.filter(letto);
  if (!ok.length) return null;
  const data = ok.map((r) => r.periodo).sort().at(-1)!;
  return { data, alle: ok.filter((r) => r.periodo === data).map((r) => r.aggiornatoIl).sort().at(-1)! };
}

/**
 * Rotte di `data` per ogni DS richiesta. Le station sono quelle del portale (DLZ3, DVN5…): per ognuna valgono le rotte
 * definitive se ci sono, altrimenti quelle provvisorie del giro; poi si sommano nella DS di fattura (`dsAmazon`).
 * Una DS con una sua station non letta (errore, o mai provata) resta null: un totale monco sembrerebbe un calo.
 */
export function rotteDelGiorno({ data, ds, definitive, live, registro, mappa, soglia }: {
  data: string; ds: readonly string[]; definitive: RigaRotta[]; live: RigaRotta[]; registro: RigaRegistro[]; mappa?: Map<string, Categoria>; soglia?: number;
}): Pick<RotteGiorno, 'provvisorie' | 'ds'> {
  const delGiorno = (r: RigaRotta) => r.data === data;
  const conDefinitive = new Set(definitive.filter(delGiorno).map((r) => r.stazione));
  const prov = live.filter((r) => delGiorno(r) && !conDefinitive.has(r.stazione));
  const inDs = (r: RigaRotta): RigaRotta => ({ ...r, stazione: dsAmazon(r.stazione) });
  const a = rottePerGiorno(definitive.filter(delGiorno).map(inDs), { soglia, mappa });
  const b = rottePerGiorno(prov.map(inDs), { soglia, mappa, assegnate: true });

  const lette = new Set<string>(), errori = new Set<string>();
  const oggi = registro.filter((r) => r.periodo === data), buone = new Set(oggi.filter(letto).map((r) => r.stazione));
  for (const r of oggi) (buone.has(r.stazione) ? lette : errori).add(dsAmazon(r.stazione));
  const somma = (s: string) => CATEGORIE.reduce((t, c) => t + (a.get(`${data}|${s}|${c}`) ?? 0) + (b.get(`${data}|${s}|${c}`) ?? 0), 0);
  return { provvisorie: prov.length > 0, ds: ds.map((s) => ({ ds: s, rotte: lette.has(s) && !errori.has(s) ? somma(s) : null })) };
}
