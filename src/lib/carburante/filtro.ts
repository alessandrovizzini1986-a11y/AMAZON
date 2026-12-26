/**
 * Filtri della pagina "Gasolio pagato e gasolio messo" (e del suo export Excel/CSV): stessi parametri nell'indirizzo,
 * stessa scelta delle righe. Puro: niente database, si usa dal server, dal browser e nei test.
 */
import { ELENCO_FLOTTE, ORDINE_STATI, riepiloga, type Flotta, type Riepilogo, type Riga } from "@/domain/carburante/riconciliazione";
import type { Archiviata } from "./riconciliazione";

export type FlottaFiltro = "TUTTE" | Flotta;
export type FiltroCarburante = {
  mese: string;
  flotta: FlottaFiltro;
  /** solo le righe di questo furgone (null = tutti) */
  targa: string | null;
  /** mostra anche le righe regolari */
  regolari: boolean;
  /** mostra anche le righe non verificabili */
  nonVerificabili: boolean;
  /** mostra anche le righe già giustificate */
  archiviate: boolean;
};
/** quello che serve di una riga per filtrarla (la pagina passa RigaPagina) */
export type RigaFiltrabile = Pick<Riga, "stato" | "flotta" | "targa" | "abituale"> & { archiviata: Archiviata | null };

export const isMeseValido = (m: string | null | undefined): m is string => !!m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);

/** targa scritta in modo uniforme: maiuscole, senza spazi né trattini */
export const targaUniforme = (t: string | null | undefined) => String(t ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

type Parametri = URLSearchParams | Record<string, string | string[] | undefined>;
const leggi = (p: Parametri, k: string): string | null => {
  if (p instanceof URLSearchParams) return p.get(k);
  const v = p[k];
  return Array.isArray(v) ? v[0] ?? null : v ?? null;
};
const si = (v: string | null) => v === "1" || v === "si" || v === "true";

/** Filtri dall'indirizzo. Il mese non valido diventa `meseDefault`; flotta sconosciuta → TUTTE. */
export function leggiFiltro(p: Parametri, meseDefault: string): FiltroCarburante {
  const mese = leggi(p, "mese");
  const flotta = (leggi(p, "flotta") ?? "").toUpperCase();
  const targa = targaUniforme(leggi(p, "targa")).slice(0, 12);
  return {
    mese: isMeseValido(mese) ? mese : meseDefault,
    flotta: (ELENCO_FLOTTE as string[]).includes(flotta) ? (flotta as Flotta) : "TUTTE",
    targa: targa || null,
    regolari: si(leggi(p, "regolari")),
    nonVerificabili: si(leggi(p, "nonverificabili")),
    archiviate: si(leggi(p, "archiviate")),
  };
}

/**
 * Filtri della pagina letti dall'indirizzo, che è l'unica fonte: così «Indietro», ricarica, link ed export vedono gli stessi
 * filtri. Il mese è sempre quello che il server ha caricato (l'indirizzo può non averlo o averlo sbagliato).
 */
export function filtroDaIndirizzo(p: Parametri, meseCaricato: string): FiltroCarburante {
  return { ...leggiFiltro(p, meseCaricato), mese: meseCaricato };
}

/** Parametri dell'indirizzo per questi filtri (solo quelli diversi dal normale), es. "mese=2026-10&flotta=DER2&regolari=1". */
export function queryFiltro(f: FiltroCarburante, extra: Record<string, string> = {}): string {
  const q = new URLSearchParams();
  q.set("mese", f.mese);
  if (f.flotta !== "TUTTE") q.set("flotta", f.flotta);
  if (f.targa) q.set("targa", f.targa);
  if (f.regolari) q.set("regolari", "1");
  if (f.nonVerificabili) q.set("nonverificabili", "1");
  if (f.archiviate) q.set("archiviate", "1");
  for (const [k, v] of Object.entries(extra)) q.set(k, v);
  return q.toString();
}

/** La riga è di questo furgone? Per i pagamenti senza furgone vale il furgone abituale della carta. */
export function diTarga(r: Pick<Riga, "targa" | "abituale">, targa: string): boolean {
  const t = targaUniforme(targa);
  return targaUniforme(r.targa) === t || (!r.targa && targaUniforme(r.abituale?.targa) === t);
}

/** Righe di flotta e furgone scelti, archiviate comprese (base delle schede e del filtro). */
export function righeDiScope<R extends RigaFiltrabile>(righe: R[], f: Pick<FiltroCarburante, "flotta" | "targa">): R[] {
  return righe.filter((r) => (f.flotta === "TUTTE" || r.flotta === f.flotta) && (!f.targa || diTarga(r, f.targa)));
}

/** Le righe da mostrare (e da esportare), nell'ordine in cui arrivano (già per gravità ed euro). */
export function filtraRighe<R extends RigaFiltrabile>(righe: R[], f: Omit<FiltroCarburante, "mese">): R[] {
  return righeDiScope(righe, f).filter((r) =>
    (f.regolari || r.stato !== "REGOLARE") && (f.nonVerificabili || r.stato !== "NON_VERIFICABILE") && (f.archiviate || !r.archiviata));
}

/** Cambio della flotta: la targa scelta resta solo se ha righe anche nella nuova flotta. */
export function conFlotta(f: FiltroCarburante, flotta: FlottaFiltro, righe: RigaFiltrabile[]): FiltroCarburante {
  return { ...f, flotta, targa: f.targa && targhePresenti(righe, flotta).includes(f.targa) ? f.targa : null };
}

/** Targhe presenti nelle righe della flotta scelta (furgone abbinato o abituale della carta), in ordine. */
export function targhePresenti(righe: RigaFiltrabile[], flotta: FlottaFiltro): string[] {
  const s = new Set<string>();
  for (const r of righe) {
    if (flotta !== "TUTTE" && r.flotta !== flotta) continue;
    const t = r.targa ?? r.abituale?.targa;
    if (t) s.add(t);
  }
  return [...s].sort();
}

/**
 * Numeri delle schede per flotta e furgone scelti: come il riepilogo del server (le archiviate non contano tra le
 * anomalie, ma i loro pagamenti sì tra quelli analizzati).
 */
export function riepilogoScope(righe: (RigaFiltrabile & Pick<Riga, "deltaLitri" | "euro"> & { q8: readonly unknown[] })[], f: Pick<FiltroCarburante, "flotta" | "targa">): Riepilogo {
  const scope = righeDiScope(righe, f);
  // riepiloga legge solo stato, numero di pagamenti, delta litri ed euro
  const r = riepiloga(scope.filter((x) => !x.archiviata) as unknown as Riga[]);
  return { ...r, pagamentiQ8: scope.reduce((s, x) => s + x.q8.length, 0) };
}

/** Quante righe archiviate ci sono nello scope (per dire "N archiviate" accanto all'interruttore). */
export const quanteArchiviate = (righe: RigaFiltrabile[], f: Pick<FiltroCarburante, "flotta" | "targa">) => righeDiScope(righe, f).filter((r) => r.archiviata).length;

/** Cambio della flotta con l'elenco delle targhe della nuova flotta già pronto (la pagina non ha tutte le righe). */
export function conFlottaDaElenco(f: FiltroCarburante, flotta: FlottaFiltro, targheFlotta: readonly string[]): FiltroCarburante {
  return { ...f, flotta, targa: f.targa && targheFlotta.includes(f.targa) ? f.targa : null };
}

// ---------------------------------------------------------------------------------------------------------------------
// Pagina leggera: al browser vanno subito solo le righe da guardare; regolari e non verificabili si caricano al clic.
// Schede, conteggi e targhe si calcolano qui, sul server, su TUTTE le righe del mese.

/** i due gruppi di righe nascosti all'apertura (sono la maggior parte del mese) */
export const GRUPPI_NASCOSTI = ["REGOLARE", "NON_VERIFICABILE"] as const;
export type GruppoNascosto = (typeof GRUPPI_NASCOSTI)[number];
/** gruppi accesi da questi filtri */
export const gruppiAccesi = (f: Pick<FiltroCarburante, "regolari" | "nonVerificabili">): GruppoNascosto[] =>
  GRUPPI_NASCOSTI.filter((g) => (g === "REGOLARE" ? f.regolari : f.nonVerificabili));

type RigaConteggio = RigaFiltrabile & Pick<Riga, "deltaLitri" | "euro"> & { q8: readonly unknown[] };
/** numeri di uno scope (flotta + targa): schede e conteggi accanto agli interruttori */
export type ConteggiScope = {
  riepilogo: Riepilogo;
  /** righe archiviate dello scope, per tipo (non contano nel riepilogo) */
  archiviatePerStato: Partial<Record<Riga["stato"], number>>;
};
export type IndiceScope = {
  /** quante righe ha il mese, archiviate e nascoste comprese */
  totaleRighe: number;
  /** targhe presenti per flotta (come targhePresenti) */
  targhe: Record<FlottaFiltro, string[]>;
  /** conteggi per chiaveScope */
  scope: Record<string, ConteggiScope>;
};
export const chiaveScope = (f: Pick<FiltroCarburante, "flotta" | "targa">) => `${f.flotta}|${f.targa ?? ""}`;

/** Conteggi di ogni flotta e di ogni furgone, calcolati su tutte le righe con le stesse funzioni della pagina. */
export function indiceScope(righe: RigaConteggio[]): IndiceScope {
  const flotte: FlottaFiltro[] = ["TUTTE", ...ELENCO_FLOTTE];
  const targhe = Object.fromEntries(flotte.map((fl) => [fl, targhePresenti(righe, fl)])) as Record<FlottaFiltro, string[]>;
  const scope: Record<string, ConteggiScope> = {};
  for (const flotta of flotte) {
    for (const targa of [null, ...targhe[flotta]]) {
      const f = { flotta, targa };
      const archiviatePerStato: ConteggiScope["archiviatePerStato"] = {};
      for (const r of righeDiScope(righe, f)) if (r.archiviata) archiviatePerStato[r.stato] = (archiviatePerStato[r.stato] ?? 0) + 1;
      scope[chiaveScope(f)] = { riepilogo: riepilogoScope(righe, f), archiviatePerStato };
    }
  }
  return { totaleRighe: righe.length, targhe, scope };
}

/**
 * Numeri per i filtri scelti, letti dall'indice: schede, archiviate dello scope e quante righe regolari e non verificabili
 * ci sono (con le archiviate solo se sono accese, come l'elenco). Uno scope senza righe dà tutto a zero.
 */
export function conteggiDaIndice(indice: IndiceScope, f: Omit<FiltroCarburante, "mese">) {
  const c = indice.scope[chiaveScope(f)] ?? { riepilogo: riepiloga([]), archiviatePerStato: {} };
  const arch = (s: Riga["stato"]) => c.archiviatePerStato[s] ?? 0;
  const conArch = (s: Riga["stato"]) => c.riepilogo.perStato[s] + (f.archiviate ? arch(s) : 0);
  return {
    riepilogo: c.riepilogo,
    archiviate: Object.values(c.archiviatePerStato).reduce((s, n) => s + (n ?? 0), 0),
    regolari: conArch("REGOLARE"),
    nonVerificabili: conArch("NON_VERIFICABILE"),
  };
}

/** Righe da mandare al browser all'apertura: tutte tranne i gruppi nascosti non accesi. */
export const righeIniziali = <R extends Pick<Riga, "stato">>(righe: R[], accesi: readonly GruppoNascosto[]): R[] =>
  righe.filter((r) => !(GRUPPI_NASCOSTI as readonly string[]).includes(r.stato) || accesi.includes(r.stato as GruppoNascosto));

/** Unisce le righe arrivate dopo (un gruppo intero per tipo) a quelle già presenti, tenendo l'ordine per gravità. */
export function unisciRighe<R extends Pick<Riga, "stato">>(base: R[], aggiunte: R[]): R[] {
  const peso = (r: R) => ORDINE_STATI.indexOf(r.stato);
  // ordinamento stabile: dentro lo stesso tipo resta l'ordine del server (euro, poi giorno e ora)
  return [...base, ...aggiunte].map((r, i) => ({ r, i })).sort((a, b) => peso(a.r) - peso(b.r) || a.i - b.i).map((x) => x.r);
}
