// Contratto agente <-> sito. L'agente parla SOLO in uscita verso il sito (HTTPS), il PC di casa non apre porte.
// Endpoint proposti (nomi e percorsi li decide Claude Code):
//   POST /api/portale/agente/stato    -> Battito          (ogni minuto)
//   GET  /api/portale/agente/comandi  -> Comando[]        (ogni minuto; il sito li segna "presi")
//   GET  /api/portale/agente/fatti    -> FattiDto         (all'inizio di ogni giro: cosa ha gia' il sito)
//   POST /api/portale/agente/lotti    -> Lotto            (un lotto per chiamata al portale, max ~2 MB)
// Autenticazione: header `Authorization: Bearer <token agente>`; nel DB si salva solo lo SHA-256 del token.

import { createHash, timingSafeEqual } from 'node:crypto';

export const VERSIONE_CONTRATTO = 1;

export type StatoSessione =
  | 'ok'               // il portale risponde
  | 'login_richiesto'  // sessione scaduta: serve Alessandro al PC
  | 'login_in_corso'   // finestra Amazon aperta sul PC
  | 'bloccato';        // captcha / 403 / risposta strana: l'agente si ferma finche' un umano non guarda

export interface Battito {
  versione: number;
  agenteId: string;
  versioneAgente: string;
  sessione: StatoSessione;
  dettaglio?: string;
  giroInCorso?: { giroId: string; fatte: number; totali: number } | null;
  ultimoGiroOk?: string | null; // ISO
  inviatoIl: string; // ISO
}

export type TipoComando = 'login' | 'sincronizza_ora' | 'pausa' | 'riprendi';
export interface Comando { id: string; tipo: TipoComando; creatoIl: string; creatoDa: string }

export interface FattiDto {
  /** chiave `${fonte}|${stazione}` -> periodi gia' salvati con esito ok o vuoto */
  fatti: Record<string, string[]>;
  /** fatture gia' nel registro del sito: numero -> importo totale (per riconoscere le riemissioni) */
  fatture: Record<string, number>;
  /** stazioni da sincronizzare (codici, es. DER1); vuoto = tutte quelle del portale con volumi */
  stazioniAttive: string[];
  budgetChiamate: number;
  /** orari (HH:MM, ora italiana) del giro live sulle rotte di oggi; default ['14:00'] */
  orariLive: string[];
  pausa: boolean;
}

export type Esito = 'ok' | 'vuoto' | 'errore';

export interface Lotto {
  versione: number;
  agenteId: string;
  giroId: string;
  fonte: string;
  stazione: string;      // '*' per fonti non per stazione
  periodi: string[];     // giorni 'YYYY-MM-DD' o settimane Amazon 'YYYY-Www'
  esito: Esito;
  /** Righe gia' mappate con nomi di colonna stabili (vedi docs/CONTRATTO_DATI.md). Mai PDF, mai cookie. */
  righe: Record<string, unknown>[];
  errore?: string;
  scaricatoIl: string;   // ISO
}

const RE_GIORNO = /^\d{4}-\d{2}-\d{2}$/;
const RE_SETT = /^\d{4}-W\d{2}$/;
const MAX_RIGHE = 20_000;

export function validaLotto(x: unknown): string[] {
  const e: string[] = [];
  const l = x as Partial<Lotto>;
  if (!l || typeof l !== 'object') return ['lotto non e\' un oggetto'];
  if (l.versione !== VERSIONE_CONTRATTO) e.push(`versione ${l.versione} non supportata`);
  for (const k of ['agenteId', 'giroId', 'fonte', 'stazione', 'scaricatoIl'] as const)
    if (typeof l[k] !== 'string' || !(l[k] as string).length) e.push(`${k} mancante`);
  if (!Array.isArray(l.periodi) || !l.periodi.length) e.push('periodi mancanti');
  else if (!l.periodi.every(p => RE_GIORNO.test(p) || RE_SETT.test(p))) e.push('periodo non valido');
  if (!['ok', 'vuoto', 'errore'].includes(l.esito as string)) e.push('esito non valido');
  if (!Array.isArray(l.righe)) e.push('righe mancanti');
  else {
    if (l.righe.length > MAX_RIGHE) e.push(`troppe righe (${l.righe.length})`);
    if (l.esito === 'vuoto' && l.righe.length) e.push('esito vuoto con righe');
    if (l.esito === 'ok' && !l.righe.length) e.push('esito ok senza righe (usare vuoto)');
    if (l.esito === 'errore' && !l.errore) e.push('errore senza messaggio');
  }
  // difesa: nessun binario o cookie deve arrivare al sito
  const testo = JSON.stringify(l.righe ?? []);
  if (/%PDF-|session-token|at-main|x-main/i.test(testo)) e.push('il lotto contiene PDF o cookie: rifiutato');
  return e;
}

export const hashToken = (token: string) => createHash('sha256').update(token, 'utf8').digest('hex');

/** Confronto a tempo costante tra il token ricevuto e l'hash salvato nel DB. */
export function tokenValido(headerAuthorization: string | null | undefined, hashSalvato: string): boolean {
  const m = /^Bearer\s+(\S{32,})$/.exec(headerAuthorization ?? '');
  if (!m) return false;
  const a = Buffer.from(hashToken(m[1]), 'hex');
  const b = Buffer.from(hashSalvato, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
