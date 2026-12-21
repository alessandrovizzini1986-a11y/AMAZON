/**
 * Sigle della riga RIPOSO del tracking (richiesta n. 9 del sito, 21/12/2026).
 *
 * - Più sigle nella stessa cella («P+VM») si leggono una per una; basta una che giustifica.
 * - La cella intera si prova per prima: «C1+» è una sigla, non una somma.
 * - Una sigla che il sito non conosce non decide niente: la riga resta tra gli errori e la pagina chiede a chi fa la
 *   verifica cosa vuol dire. Il titolare approva; solo dopo il controllo la usa.
 */
import { NON_GIUSTIFICATIVI } from "./regole";

/**
 * I segni con cui gli Ops mettono più sigle nella stessa cella: + , ; &. Un «+» in fondo fa parte della sigla («L1+» non è
 * «L1»), e la barra non separa («N/D» non è il turno «N»).
 */
const SEPARATORI = /[,;&]|\+(?=\s*[^\s+,;&])/;

/** Sigle che il sito conosce da sempre e che non giustificano una giornata senza rotta: turni, riposi e assenze. */
export const SIGLE_NOTE_DI_BASE = [
  ...NON_GIUSTIFICATIVI,
  // riposi e assenze: le stesse sigle che la verifica delle ore legge come assenza (SIGLE_ASSENZA, SIGLE_NON_RETRIB)
  "RIPOSO", "RIP", "FERIE", "ROL", "EXF", "EX", "M", "MAL", "MALATTIA", "I", "INF", "INFORTUNIO",
  "S", "SC", "SCI", "SCIOP", "SCIOPERO", "PNR", "PNR.", "P.N.R.", "PERMESSO",
];

/** È scritta come una sigla? Corta, comincia con una lettera o una cifra, non è solo un numero. */
export function eSigla(s: string): boolean {
  return s.length <= 20 && /^[A-Z0-9][A-Z0-9 .'\-+/]*$/.test(s) && !/^[\d .,:]+$/.test(s);
}

export type LetturaRiposo = {
  /** la sigla che giustifica il giorno, se ce n'è una */
  giust: string | null;
  /** sigle della cella che il sito non conosce */
  ignote: string[];
};

/**
 * Legge la cella RIPOSO. `codici` = sigle che giustificano; `note` = sigle conosciute che non giustificano.
 * Tutto in maiuscolo.
 */
export function leggiRiposo(riposo: string, codici: Set<string>, note: Set<string>): LetturaRiposo {
  const rip = riposo.trim().toUpperCase();
  if (!rip) return { giust: null, ignote: [] };
  if (codici.has(rip)) return { giust: rip, ignote: [] };
  if (note.has(rip)) return { giust: null, ignote: [] };
  const parti = [...new Set(rip.split(SEPARATORI).map((p) => p.trim()).filter(Boolean))];
  const giust = parti.find((p) => codici.has(p)) ?? null;
  const ignote = parti.filter((p) => !codici.has(p) && !note.has(p) && eSigla(p));
  return { giust, ignote };
}

/** Come si scrive una sigla nel database e nei confronti. */
export const sigla = (s: string) => s.trim().toUpperCase().replace(/\s+/g, " ").slice(0, 20);

export type EsempioSigla = { station: string; giorno: string; cella: string };
export type SiglaTrovata = { sigla: string; volte: number; esempi: EsempioSigla[] };

/** Mette insieme le sigle sconosciute trovate da un controllo: una riga per sigla, con quante volte e tre esempi. */
export function raccogliSigle(trovate: { sigla: string; station: string; giorno: string; cella: string }[]): SiglaTrovata[] {
  const per = new Map<string, SiglaTrovata>();
  for (const t of trovate) {
    const k = sigla(t.sigla);
    if (!k) continue;
    const r = per.get(k) ?? { sigla: k, volte: 0, esempi: [] };
    r.volte++;
    if (r.esempi.length < 3) r.esempi.push({ station: t.station, giorno: t.giorno, cella: t.cella.slice(0, 40) });
    per.set(k, r);
  }
  return [...per.values()].sort((a, b) => b.volte - a.volte || a.sigla.localeCompare(b.sigla));
}

export type StatoSigla = "DA_APPROVARE" | "APPROVATA" | "RIFIUTATA";
export const ETICHETTA_SIGLA: Record<StatoSigla, string> = { DA_APPROVARE: "Aspetta il titolare", APPROVATA: "Approvata", RIFIUTATA: "Non approvata" };
