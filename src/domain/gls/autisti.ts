/**
 * Chi guidava ogni furgone di GLS, dal «GLS Log Giornaliero» (richiesta n. 13 del sito): la telematica non lo dice mai, il log sì,
 * ma con un nome scritto a mano. Qui il nome si confronta con le persone GLS che il sito conosce già (cedolini, case e
 * contratti dei somministrati) e si tiene **solo la chiave** della persona riconosciuta: il nome del file non si salva, non si
 * mostra e non va in nessun messaggio. Per questo sta a parte dal lettore del log e lo usa solo il server. Puro.
 */
import { chiaveNome } from "@/domain/personale/organico";
import { corpoLog, interoCella, type Cella } from "./lettoriXlsx";

export type AutistaLog = { data: string; pda: number; giro: number; targa: string | null; nome: string };

/** Una riga per ogni riga letta da `leggiLogGiornaliero`, nello stesso ordine. */
export const autistiDelLog = (m: readonly Cella[][]): AutistaLog[] =>
  corpoLog(m).flatMap(({ data, pda, targa, celle }) => (pda === null ? [] : [{ data, pda, giro: interoCella(celle[5]) || 1, targa, nome: typeof celle[2] === "string" ? celle[2].trim() : "" }]));

/** Una persona GLS che il sito conosce. `cf` serve solo a capire che due codici in busta sono la stessa persona. */
export type PersonaGls = { chiave: string; nome: string; cf: string; dal: string | null; al: string | null };

export type FontiPersone = {
  /** cedolini GLS dei dipendenti */
  cedolini: { meseBusta: string; codice: string; cf: string; nome: string; dataAssunzione: string | null; dataCessazione: string | null }[];
  /** case dei lavoratori della station GLS */
  case_: { chiave: string; nome: string }[];
  /** contratti GLS del file dei somministrati, di tutte le versioni */
  std: { matricola: string; cognome: string; nome: string; dataInizio: string | null; primaFine: string | null; fineProroga: string | null; dataRealeFine: string | null }[];
};
export function personeGls({ cedolini, case_, std }: FontiPersone): PersonaGls[] {
  const per = new Map<string, PersonaGls>();
  // vale il cedolino più recente: la data di cessazione compare solo negli ultimi
  for (const c of [...cedolini].sort((a, b) => a.meseBusta.localeCompare(b.meseBusta))) per.set(`SIC:${c.codice}`, { chiave: `SIC:${c.codice}`, nome: c.nome, cf: c.cf.trim().toUpperCase(), dal: c.dataAssunzione, al: c.dataCessazione });
  for (const c of case_) if (!per.has(c.chiave)) per.set(c.chiave, { chiave: c.chiave, nome: c.nome, cf: "", dal: null, al: null });
  const min = (a: string | null, b: string | null) => (a === null || b === null ? null : a < b ? a : b), max = (a: string | null, b: string | null) => (a === null || b === null ? null : a > b ? a : b);
  const somministrati = new Map<string, PersonaGls>();
  for (const c of std) {
    const chiave = `STD:${c.matricola}`, dal = c.dataInizio, al = c.dataRealeFine ?? c.fineProroga ?? c.primaFine, p = somministrati.get(chiave);
    if (p) { p.dal = min(p.dal, dal); p.al = max(p.al, al); } else somministrati.set(chiave, { chiave, nome: `${c.cognome} ${c.nome}`, cf: "", dal, al });
  }
  for (const [k, p] of somministrati) per.set(k, p);
  return [...per.values()];
}

/** Il nome senza ordine, accenti e apostrofi: «D'Angelo Niccolò» = «NICCOLO' DANGELO». Vuoto se non c'è nessuna lettera. */
const nomeUniforme = (n: string) => chiaveNome(n.replace(/[’'`´]/g, ""));
const inForza = (p: PersonaGls, giorno: string) => (!p.dal || p.dal <= giorno) && (!p.al || p.al >= giorno);

/**
 * Dal nome del log alla chiave della persona. Le parole devono essere tutte e sole quelle, in qualunque ordine: non si tira a
 * indovinare, perché con la chiave si guarda la casa di quella persona. Se il nome è di due persone vale chi quel giorno era
 * in forza (chi da somministrato è diventato dipendente ha due chiavi); se restano in due non è riconosciuto.
 */
export function abbinaAutista(persone: readonly PersonaGls[]): (nome: string, giorno: string) => string | null {
  const per = new Map<string, PersonaGls[]>();
  for (const p of persone) { const k = nomeUniforme(p.nome); if (k) per.set(k, [...(per.get(k) ?? []), p]); }
  return (nome, giorno) => {
    let c = per.get(nomeUniforme(nome)) ?? [];
    if (c.length > 1) c = c.filter((p) => inForza(p, giorno));
    // due codici in busta con lo stesso codice fiscale: è la stessa persona, vale l'ultimo
    const stessa = c.length > 1 && !!c[0].cf && c.every((p) => p.cf === c[0].cf);
    return c.length === 1 || stessa ? c[c.length - 1].chiave : null;
  };
}

/** Cosa si salva di una riga del log: la chiave se riconosciuta, altrimenti che c'era un nome sconosciuto. */
export function autistaDaSalvare(r: AutistaLog, abbina: (nome: string, giorno: string) => string | null): { persona: string | null; autistaIgnoto: boolean } {
  if (!nomeUniforme(r.nome)) return { persona: null, autistaIgnoto: false };
  const persona = abbina(r.nome, r.data);
  return { persona, autistaIgnoto: persona === null };
}
