/**
 * Collegamento ai due portali di telematica (Targa Telematics e FlottaWeb) con l'utente salvato in "Portali fornitori".
 * Regola di sicurezza: dal sito si LEGGE soltanto. I portali hanno anche comandi sui mezzi (blocco motore, porte…):
 * qui passano solo richieste GET su percorsi dell'elenco consentito, mai un comando.
 */
import { db } from "@/lib/db";
import { decifra } from "@/lib/credenziali";

export type Fonte = "TARGA" | "FLOTTAWEB";
export const NOME_PORTALE: Record<Fonte, string> = { TARGA: "Targa Telematics", FLOTTAWEB: "FlottaWeb" };
export const ETICHETTA_FONTE = NOME_PORTALE;

export class ErroreTelematica extends Error {
  constructor(public passo: string, messaggio: string, public stato?: number) { super(messaggio); }
}

/** Lettura non riuscita: a chi legge si dice cosa fare; numero e indirizzo vanno nel registro del server (401 e 403 no: è il gettone scaduto, si rientra da soli). */
export function nonLetto(portale: string, percorso: string, stato: number): ErroreTelematica {
  if (stato !== 401 && stato !== 403) console.error(`telematica: ${portale} ha risposto ${stato} a ${percorso}`);
  return new ErroreTelematica("lettura", `${portale} non ha dato questo dato: riprova più tardi.`, stato);
}

/** utente e password del portale, da "Portali fornitori" (il nome deve contenere "targa" o "flottaweb") */
export async function credenziali(fonte: Fonte): Promise<{ username: string; password: string }> {
  const chiave = fonte === "TARGA" ? "targa" : "flottaweb";
  const p = (await db.portaleCredenziale.findMany()).find((x) => x.portale.toLowerCase().replace(/\s+/g, "").includes(chiave));
  if (!p?.username || !p.passwordCifrata) throw new ErroreTelematica("credenziali", `Mancano utente e password di ${NOME_PORTALE[fonte]}: si mettono in Portali fornitori.`);
  try { return { username: p.username, password: decifra(p.passwordCifrata) }; } catch { throw new ErroreTelematica("credenziali", "La password salvata non si legge più: riscrivila in Portali fornitori."); }
}

/** percorsi dei comandi sui mezzi: non devono mai partire, nemmeno per sbaglio */
const VIETATI = /lock|unlock|engine|reset|impulse|startTracking|stopTracking|Monitoring|delete|remove|update|create|add|insert|assign|set[A-Z]|send|activate|\/out/i;
export function soloLettura(percorso: string) {
  if (VIETATI.test(percorso)) throw new ErroreTelematica("sicurezza", `Percorso non consentito (non è una lettura): ${percorso}`);
}

export async function conTempo(url: string, init: RequestInit, ms = 20000): Promise<Response> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...init, signal: c.signal, cache: "no-store" }); }
  catch (e) {
    if ((e as Error).name === "AbortError") throw new ErroreTelematica("rete", "Il portale non ha risposto in tempo: riprova più tardi.");
    console.error(`telematica: portale non raggiungibile, ${(e as Error).message}`);
    throw new ErroreTelematica("rete", "Non riesco a raggiungere il portale: riprova più tardi.");
  }
  finally { clearTimeout(t); }
}
