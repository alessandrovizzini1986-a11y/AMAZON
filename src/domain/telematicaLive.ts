/**
 * Furgoni in movimento adesso: la regola della mappa, in un posto solo (mappa della Telematica e widget del telefono).
 * Funzioni pure, usabili nel browser e sul server.
 */
import { dsAmazon } from "@/domain/fatture/fatturato";
import { STATI_FUORI_FLOTTA } from "@/domain/flotta/stati";

/** sotto questa velocità il mezzo è fermo: il GPS di un furgone parcheggiato balla di qualche km/h */
export const KMH_FERMO = 3;
/** senza segnale da più di un giorno = muto: la sua ultima posizione non dice più niente */
export const MUTO_MS = 24 * 3600 * 1000;

type ConOra = { quando: string | null };
export const muto = (p: ConOra, adesso = Date.now()) => !p.quando || adesso - new Date(p.quando).getTime() > MUTO_MS;
export const inMovimento = (p: ConOra & { velocita: number }, adesso = Date.now()) => p.velocita > KMH_FERMO && !muto(p, adesso);

export type PosizioneLive = ConOra & { targa: string; velocita: number; station: string | null };
export type ContoMezzi = { station: string; stato: string; n: number };
/** null = il dato manca (la telematica non ha risposto): non è zero */
export type StationLive = { ds: string; amazon: boolean; flotta: number; officina: number; visti: number | null; inMoto: number | null; muti: number | null };

/**
 * Riepilogo per station, solo conteggi: niente targhe, posizioni, autisti o importi. Amazon e gli altri appalti restano
 * distinti (campo `amazon`), prima Amazon. `flotta` = Situazione per stazione (senza dismessi e sostitutivi).
 * Una targa letta da tutti e due i portali conta una volta, con il segnale più recente.
 */
export function riepilogoLive({ mezzi, posizioni, nonAmazon, adesso }: { mezzi: ContoMezzi[]; posizioni: PosizioneLive[] | null; nonAmazon: string[]; adesso: number }): StationLive[] {
  const righe = new Map<string, StationLive>();
  const riga = (codice: string) => {
    const ds = dsAmazon(codice);
    if (!righe.has(ds)) righe.set(ds, { ds, amazon: !nonAmazon.includes(ds), flotta: 0, officina: 0, visti: posizioni ? 0 : null, inMoto: posizioni ? 0 : null, muti: posizioni ? 0 : null });
    return righe.get(ds)!;
  };
  for (const m of mezzi) {
    const r = riga(m.station);
    if (!(STATI_FUORI_FLOTTA as readonly string[]).includes(m.stato)) r.flotta += m.n;
    if (m.stato === "IN_OFFICINA") r.officina += m.n;
  }
  const ultima = new Map<string, PosizioneLive>();
  for (const p of posizioni ?? []) {
    const prima = ultima.get(p.targa);
    if (p.station && (!prima || Date.parse(p.quando ?? "1970-01-01") > Date.parse(prima.quando ?? "1970-01-01"))) ultima.set(p.targa, p);
  }
  for (const p of ultima.values()) {
    const r = riga(p.station!);
    r.visti! += 1;
    if (muto(p, adesso)) r.muti! += 1;
    else if (inMovimento(p, adesso)) r.inMoto! += 1;
  }
  // le station senza nessun mezzo (per esempio solo dismessi) non servono
  return [...righe.values()].filter((r) => r.flotta > 0 || (r.visti ?? 0) > 0).sort((a, b) => Number(b.amazon) - Number(a.amazon) || a.ds.localeCompare(b.ds));
}

/**
 * Finestra di lettura: chi chiama nella stessa finestra riceve gli stessi numeri, senza rileggere portali e database.
 * Di giorno 2 minuti, di notte (22–5, ora di Roma) 30: una pagina senza login non deve poter consumare niente.
 */
export function finestraLive(adesso: Date): string {
  const ora = Number(adesso.toLocaleString("en-GB", { timeZone: "Europe/Rome", hour: "2-digit", hour12: false })) % 24;
  const minuti = ora >= 22 || ora < 5 ? 30 : 2;
  return `${minuti}:${Math.floor(adesso.getTime() / (minuti * 60_000))}`;
}
