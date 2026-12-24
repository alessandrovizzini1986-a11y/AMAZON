/**
 * Di quali station il sito ha davvero il conto del monte ore (MOG) di un mese, e fino a che giorno. Verifica tracking,
 * controllo settimanale e Fine mese salvano solo le station con il tracking arrivato fino in fondo (`mogDaSalvare`), quindi un mese contato a metà è normale:
 * finché manca una station non si può dire «nessuno sotto il monte ore», né che i tracking possono partire. Puro.
 */
import { STATIONS_COSTI } from "@/domain/costi/festivi";
import { meseSpostato } from "@/lib/mesi";
import { mogChiuso } from "./confronto";

export type ContoStation = { station: string; finoA: string | null };
export type CoperturaMog = {
  /** conto di tutto il mese */
  chiuse: string[];
  /** il conto c'è ma si ferma prima: della fine del mese, se è finito; della station più avanti, se è in corso */
  ferme: { station: string; finoA: string }[];
  /** nessuna riga del mese */
  mancano: string[];
};

/** `finito` = il mese va guardato per intero (prima dell'invio dei tracking, contro la fattura); falso per il mese in corso. */
export function coperturaMog(mese: string, conti: readonly ContoStation[], finito: boolean, attese: readonly string[] = STATIONS_COSTI): CoperturaMog {
  const per = new Map(conti.map((c) => [c.station, c.finoA]));
  const chiuse = [...per].filter(([, f]) => mogChiuso(mese, f)).map(([s]) => s).sort();
  const aperte = [...per].filter(([, f]) => !mogChiuso(mese, f)).map(([station, f]) => ({ station, finoA: f! })).sort((a, b) => a.station.localeCompare(b.station));
  const avanti = aperte.reduce((max, c) => (c.finoA > max ? c.finoA : max), "");
  return { chiuse, ferme: finito || chiuse.length ? aperte : aperte.filter((c) => c.finoA < avanti), mancano: attese.filter((s) => !per.has(s)) };
}

const elenco = (xs: readonly string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);
const gm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Cosa manca al conto, da mettere dentro una frase: «manca il conto di DER2 e DLO2, il conto di DLO4 è fermo al 27/12». Vuoto = c'è tutto. */
export function buchiMog(c: CoperturaMog): string {
  const giorni = [...new Set(c.ferme.map((f) => f.finoA))].sort();
  return [
    c.mancano.length ? `manca il conto di ${elenco(c.mancano)}` : "",
    ...giorni.map((g) => `il conto di ${elenco(c.ferme.filter((f) => f.finoA === g).map((f) => f.station))} è fermo al ${gm(g)}`),
  ].filter(Boolean).join(", ");
}

/** I casi di un semaforo del monte ore: zero solo se sono state contate tutte le station; altrimenti il sito non lo sa (null). */
export const casiMog = (persone: number, completo: boolean): number | null => persone || (completo ? 0 : null);

/**
 * Il mese da chiudere prima di mandare i tracking: l'ultimo senza la fattura di Adecco (ADIT) di cui almeno una station ha il
 * conto fino a fine mese. `scoperto` = il mese scorso, quando non ha né la fattura né il conto di tutto il mese: finché è così
 * non si dice che non c'è niente da chiudere. Un mese già fatturato non si sollecita (titolare 20/12/2026).
 */
export function mogDaMandare(mesi: readonly { mese: string; copertura: CoperturaMog; aditCaricato: boolean }[], conAdit: ReadonlySet<string>, oggi: string): { mese: string | null; scoperto: string | null } {
  const mese = mesi.filter((m) => !m.aditCaricato && m.copertura.chiuse.length > 0).map((m) => m.mese).sort().at(-1) ?? null;
  const scorso = meseSpostato(oggi.slice(0, 7), -1);
  return { mese, scoperto: conAdit.has(scorso) || (mese !== null && mese >= scorso) ? null : scorso };
}

/**
 * Contro la fattura si confrontano solo le station di cui c'è il conto: un'integrazione fatturata in una station mai contata
 * non è «per il sito non dovuta», il sito non lo sa. Chi il conto ce l'ha in un'altra station resta.
 */
export function fattureConfrontabili<F extends { station: string; cf: string }>(fatturate: readonly F[], esiti: readonly { cf: string }[], c: CoperturaMog): F[] {
  const k = (cf: string) => cf.trim().toUpperCase(), noti = new Set(esiti.map((e) => k(e.cf)));
  return fatturate.filter((f) => !c.mancano.includes(f.station) || noti.has(k(f.cf)));
}
