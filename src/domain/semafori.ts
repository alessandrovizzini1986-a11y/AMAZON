/**
 * Semafori della pagina Controlli e ritardi della pagina Caricamenti del mese.
 * Solo regole: i numeri arrivano dalle sezioni del sito (src/lib/semafori.ts e src/lib/caricamenti.ts).
 */
export type Livello = "ok" | "guarda" | "rosso" | "nd";
export type Spiegazione = { cosa: string; da: string; come?: string; perche?: string };
/** `copertura`: su quanti record il controllo ha potuto lavorare e quanti erano senza dato (prompt «sito intelligente», fase 2). */
export type Semaforo = { id: string; gruppo: string; titolo: string; casi: number | null; livello: Livello; dettaglio: string; href: string; /** ultimo giorno utile (AAAA-MM-GG), se il controllo ne ha uno */ scadenza?: string; guida: Spiegazione; copertura?: string;
  /** soldi in gioco, dove il controllo li calcola (€ pagati in più, da recuperare, da contestare): ordina la coda di Da fare */
  impattoEuro?: number;
  /** i buchi del registro di completezza che questo controllo dice già (senza `mese` = tutti i mesi di quel dato): in Da fare
      il controllo e il dato che manca fanno una voce sola (`unaVocePerBuco` in src/domain/coda.ts) */
  copre?: { dominio: string; mese?: string }[];
  /** il controllo è stato fatto su dati letti a metà: la copia dei semafori non si tiene un'ora, si riprova dopo tre minuti */
  aMeta?: true };

/** null = il dato non c'è (nd); 0 = verde; da 1 in su giallo, oppure rosso se il controllo è di quelli gravi. */
export function livello(casi: number | null, grave = false): Livello {
  if (casi === null) return "nd";
  if (casi <= 0) return "ok";
  return grave ? "rosso" : "guarda";
}
export const ORDINE_LIVELLO: Record<Livello, number> = { rosso: 0, guarda: 1, nd: 2, ok: 3 };
/** Prima i rossi, poi i gialli, poi quelli senza dato, in fondo i verdi; a parità resta l'ordine di partenza. */
export const ordinaSemafori = <T extends { livello: Livello }>(xs: T[]) => xs.map((x, i) => ({ x, i })).sort((a, b) => ORDINE_LIVELLO[a.x.livello] - ORDINE_LIVELLO[b.x.livello] || a.i - b.i).map((y) => y.x);

/** Ultimo giorno coperto da un dato scritto come anno ("2026"), mese ("2026-11") o giorno ("2026-11-28"). */
export function fineDato(finoA: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}/.test(finoA)) return finoA.slice(0, 10);
  const m = /^(\d{4})-(\d{2})$/.exec(finoA);
  if (m) return `${finoA}-${String(new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate()).padStart(2, "0")}`;
  return /^\d{4}$/.test(finoA) ? `${finoA}-12-31` : null;
}
/** Giorni passati dalla fine del dato a oggi (0 se il dato arriva a oggi o oltre); null se manca. */
export function giorniIndietro(finoA: string | null, oggi: string): number | null {
  const f = finoA ? fineDato(finoA) : null;
  if (!f) return null;
  return Math.max(0, Math.round((Date.parse(oggi + "T12:00:00Z") - Date.parse(f + "T12:00:00Z")) / 864e5));
}
/** Stato di un caricamento: manca, in ritardo (oltre la tolleranza in giorni) o a posto. */
export function statoCaricamento(finoA: string | null, oggi: string, tolleranza: number): Livello {
  const g = giorniIndietro(finoA, oggi);
  return g === null ? "nd" : g > tolleranza ? "guarda" : "ok";
}
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
/** "2026-11" → "novembre 2026"; "2026-11-28" → "28/11/2026". */
export function dataLeggibile(s: string | null): string {
  if (!s) return "mai caricato";
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10).split("-").reverse().join("/");
  const m = /^(\d{4})-(\d{2})$/.exec(s);
  return m ? `${MESI[Number(m[2]) - 1]} ${m[1]}` : s;
}
