/**
 * Panoramiche per area (titolare 16/12/2026, prompt docs/ux-guida/PROMPT_ricognizione_apple_amazon.md): una schermata che
 * risponde alla domanda dell'area con pochi numeri grandi e un grafico, e sotto le porte verso le pagine che ci sono già.
 * Qui solo regole pure: nessun conto nuovo, si riordinano i numeri che il sito ha già (Conto economico, Cruscotto, Controlli).
 * Regole che non si toccano: un mese parziale o con voci mancanti non si confronta con un mese pieno; un dato che manca
 * resta null (si disegna vuoto, mai a zero).
 */
import { VOCI_COSTO, type RigaConto, type VoceCosto } from "@/domain/conto/economico";
import type { Stato } from "@/domain/statoDato";

export type MeseConto = {
  mese: string;
  ricavi: number | null; costi: number | null; margine: number | null; marginePct: number | null;
  stato: Stato; ricaviFinoAl: string | null;
  /** voci stimate e voci mancanti del mese, come le dice il Conto economico */
  stime: string[]; mancanti: string[];
  voci: Record<VoceCosto, number | null>;
};

/** Una riga del Conto economico (Amazon, GLS o una DS) ridotta a quello che una panoramica disegna. */
export function meseDaRiga(mese: string, r: RigaConto): MeseConto {
  const voci = Object.fromEntries(VOCI_COSTO.map((v) => [v, r.costi[v].valore])) as Record<VoceCosto, number | null>;
  const nessunCosto = VOCI_COSTO.every((v) => r.costi[v].valore === null);
  return {
    mese, ricavi: r.ricavi.valore, costi: nessunCosto ? null : r.totaleCosti, margine: r.margine, marginePct: r.marginePct,
    stato: r.completezza?.stato ?? "definitivo", ricaviFinoAl: r.completezza?.ricaviFinoAl ?? null,
    stime: r.completezza?.stime ?? [], mancanti: r.completezza?.mancanti ?? [], voci,
  };
}

/** Un mese è «pieno» se si può leggere come mese intero: ricavi di tutto il mese e nessuna voce mancante (può avere stime). */
export const mesePieno = (m: Pick<MeseConto, "stato" | "ricavi">) => m.ricavi !== null && (m.stato === "definitivo" || m.stato === "stima");

/**
 * Dalla panoramica a «Quanto costa una rotta?», dove i numeri sono mese per mese: la pagina non ha un mese da scegliere, quindi
 * si porta l'anno di quel mese (e la station) e si arriva ai mesi, dove c'è la sua riga. Senza mese l'anno lo sceglie la pagina.
 */
export function versoRotta(mese: string | null | undefined, ds: string | null = null): string {
  const q = new URLSearchParams({ cliente: "amazon" });
  if (ds) q.set("ds", ds);
  if (mese) q.set("anno", mese.slice(0, 4));
  return `/conto-economico/rotta?${q}#mesi`;
}

/** L'ultimo mese pieno e quello pieno subito prima (per il confronto alla pari). */
export function ultimiPieni<T extends Pick<MeseConto, "stato" | "ricavi">>(mesi: T[]): { ultimo: T | null; prima: T | null } {
  const pieni = mesi.filter(mesePieno);
  return { ultimo: pieni.at(-1) ?? null, prima: pieni.at(-2) ?? null };
}

/** Variazione percentuale con un decimale; null se manca uno dei due o la base è zero. */
export function variazionePct(ora: number | null | undefined, prima: number | null | undefined): number | null {
  if (ora === null || ora === undefined || prima === null || prima === undefined || !prima) return null;
  return Math.round(((ora - prima) / Math.abs(prima)) * 1000) / 10;
}

/**
 * Tacche «tonde» di un asse: al più `quante` intervalli. Di norma l'asse parte da zero (le barre lo vogliono sempre);
 * con `daZero` falso, per le linee che stanno tutte lontane dallo zero, parte dalla tacca tonda sotto il minimo.
 */
export function tacche(min: number, max: number, quante = 4, daZero = true): number[] {
  const lo = daZero ? Math.min(0, min) : min, hi = daZero ? Math.max(0, max) : max;
  if (hi === lo) return daZero || lo === 0 ? [0] : [lo];
  const grezzo = (hi - lo) / quante, pot = 10 ** Math.floor(Math.log10(grezzo));
  const passo = [1, 2, 2.5, 5, 10].map((k) => k * pot).find((p) => p >= grezzo)!;
  const out: number[] = [];
  for (let v = Math.floor(lo / passo) * passo; v < hi + passo * 0.999; v += passo) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

/** Numero corto per assi ed etichette: 1,2 mln · 850 mila · 320. */
export function corto(x: number | null | undefined, euro = false): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return "—";
  const a = Math.abs(x), s = x < 0 ? "−" : "";
  const f = (n: number, d: number) => n.toLocaleString("it-IT", { minimumFractionDigits: 0, maximumFractionDigits: d });
  const t = a >= 1e6 ? `${f(a / 1e6, 2)} mln` : a >= 1e4 ? `${f(a / 1e3, 0)} mila` : a >= 1e3 ? `${f(a / 1e3, 1)} mila` : f(a, 0);
  return `${s}${t}${euro ? " €" : ""}`;
}

/**
 * I costi da disegnare nell'andamento: solo nei mesi pieni. In un mese parziale i ricavi sono «fino a un giorno» (un fatto,
 * si disegnano con il pallino vuoto), ma i costi sono un pezzo del mese o il mese intero: metterli accanto farebbe
 * sembrare una perdita che non c'è.
 */
export const costiDaDisegnare = (mesi: Pick<MeseConto, "stato" | "ricavi" | "costi">[]) => mesi.map((m) => (mesePieno(m) ? m.costi : null));

/** Quanto pesa ogni voce di costo sul totale dei costi del mese (solo le voci che ci sono), dalla più grande. */
export function partiCosto(m: MeseConto): { voce: VoceCosto; valore: number; quota: number }[] {
  const presenti = VOCI_COSTO.map((v) => ({ voce: v, valore: m.voci[v] ?? 0 })).filter((x) => x.valore > 0);
  const tot = presenti.reduce((a, x) => a + x.valore, 0);
  return presenti.map((x) => ({ ...x, quota: tot ? x.valore / tot : 0 })).sort((a, b) => b.valore - a.valore);
}

export const NOME_VOCE: Record<VoceCosto, string> = { personale: "Personale", mezzi: "Furgoni", carburante: "Carburante", pedaggi: "Pedaggi", parcheggi: "Parcheggi", altri: "Altri costi" };

export type Salute = "ok" | "guarda" | "rosso" | "nd";
/** Lo stato di un'area in una parola: rosso se c'è qualcosa di grave, giallo se c'è da guardare, verde altrimenti. */
export const salute = (x: { rossi: number; gialli: number; senzaDato?: boolean }): Salute => (x.senzaDato ? "nd" : x.rossi > 0 ? "rosso" : x.gialli > 0 ? "guarda" : "ok");

/** Conta i semafori per livello. */
export function contaLivelli(s: { livello: "ok" | "guarda" | "rosso" | "nd" }[]) {
  const n = { ok: 0, guarda: 0, rosso: 0, nd: 0 };
  for (const x of s) n[x.livello] += 1;
  return n;
}

/** La frase in testa alla panoramica dell'azienda: una riga, con i numeri che ci sono. */
export function fraseAzienda(x: { meseNome: string | null; marginePct: number | null; stima?: boolean; rottePct: number | null; /** null = i controlli non sono disponibili: la frase non ne parla */ rossi: number | null; puntiCiechi: number }): string {
  const pezzi: string[] = [];
  if (x.meseNome && x.marginePct !== null) pezzi.push(`A ${x.meseNome} il margine Amazon ${x.stima ? "è stimato al" : "è stato del"} ${x.marginePct.toLocaleString("it-IT", { maximumFractionDigits: 1 })}% ${x.stima ? "del fatturato (alcuni costi sono ancora stime)" : "sul fatturato"}`);
  if (x.rottePct !== null) pezzi.push(`questa settimana le rotte, tutti i tipi insieme, sono ${x.rottePct === 0 ? "in linea con il" : x.rottePct > 0 ? `sopra il forecast del ${Math.abs(x.rottePct).toLocaleString("it-IT", { maximumFractionDigits: 1 })}%` : `sotto il forecast del ${Math.abs(x.rottePct).toLocaleString("it-IT", { maximumFractionDigits: 1 })}%`}${x.rottePct === 0 ? " forecast" : ""}`);
  if (x.rossi !== null) pezzi.push(x.rossi > 0 ? `${x.rossi} ${x.rossi === 1 ? "controllo è rosso" : "controlli sono rossi"}` : "nessun controllo è rosso");
  if (x.puntiCiechi > 0) pezzi.push(`${x.puntiCiechi} ${x.puntiCiechi === 1 ? "dato manca" : "dati mancano"} oltre la scadenza`);
  const t = pezzi.join("; ");
  return t ? `${t[0].toUpperCase()}${t.slice(1)}.` : "";
}

/**
 * Il posto di una station tra le altre su una misura: 1 = la più alta (`verso` alto) o la più bassa (`verso` basso).
 * Contano solo le station che hanno il dato; a pari valore, stesso posto. null se la station scelta non ha il dato.
 */
export function posto(punti: { nome: string; valore: number | null }[], scelto: string, verso: "alto" | "basso"): { posto: number; su: number } | null {
  const con = punti.filter((p): p is { nome: string; valore: number } => p.valore !== null);
  const mio = con.find((p) => p.nome === scelto);
  if (!mio) return null;
  return { posto: 1 + con.filter((p) => (verso === "alto" ? p.valore > mio.valore : p.valore < mio.valore)).length, su: con.length };
}
/** «3ª più alta su 7», «la più bassa delle 7»: in parole, senza dire se è bene o male. */
export function postoScritto(p: { posto: number; su: number } | null, verso: "alto" | "basso"): string | null {
  if (!p) return null;
  const come = verso === "alto" ? "alta" : "bassa";
  return p.su < 2 ? null : p.posto === 1 ? `la più ${come} delle ${p.su}` : `${p.posto}ª più ${come} su ${p.su}`;
}
