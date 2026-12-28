import type { GruppoMezzo } from "@/domain/gls/controllo";
import { MOTIVI_CONSEGNE, inFila, sommaMotivi, type Conteggi } from "@/domain/gls/motivi";
import type { FamigliaPenale, Traccia } from "@/domain/gls/penali";

/**
 * Come vanno gli autisti di GLS (titolare 28/12/2026: «una pagina di recap dove vedono l'andamento, i top offender e l'andamento dei
 * lavoratori, se migliorano o no, proprio come abbiamo per Amazon»). Regole pure: niente database, niente nomi, niente soldi.
 *
 * Una riga = un palmare in un giorno di lavoro (la regola delle rotte), con i pacchi del mandato. Chi guidava lo dice il log di GLS,
 * solo quando quel palmare quel giorno ha un autista solo e riconosciuto: gli altri pacchi restano «senza autista», e si contano.
 */
export type RottaAutista = {
  data: string; pda: number; /** SIC:<codice> | STD:<matricola>; null = non si sa chi guidava */ chi: string | null; gruppo: GruppoMezzo;
  affidate: number; consegnate: number; ritiriFatti: number; ritiriNon: number;
  /** non consegnate per motivo, dalla stampa delle consegne; null = la stampa di quel giorno manca */
  motivi: Conteggi | null;
  /** minuti dalla partenza al rientro, se nel log i quattro orari ci sono e sono in ordine */
  inGiro: number | null;
};

const DA_GUARDARE = new Set(MOTIVI_CONSEGNE.filter((m) => m.daGuardare).map((m) => m.id));
/** Le non consegnate che dipendono da chi consegna o restano senza spiegazione. */
export const senzaMotivo = (m: Conteggi | null): number | null => (m === null ? null : Object.entries(m).reduce((s, [k, v]) => s + (DA_GUARDARE.has(k) ? v : 0), 0));

export type Resa = { giorni: number; affidate: number; consegnate: number; resa: number | null; /** quanto può ballare per caso (varianza della resa, giorno per giorno) */ varianza: number };
/** Resa = consegnati ÷ affidati, sommati. La varianza guarda quanto ogni giorno si scosta dalla resa del periodo. */
export function resaDi(giorni: readonly { affidate: number; consegnate: number }[]): Resa {
  const con = giorni.filter((g) => g.affidate > 0), affidate = con.reduce((s, g) => s + g.affidate, 0), consegnate = con.reduce((s, g) => s + g.consegnate, 0), n = con.length;
  if (!affidate) return { giorni: n, affidate: 0, consegnate: 0, resa: null, varianza: 0 };
  const resa = consegnate / affidate;
  return { giorni: n, affidate, consegnate, resa, varianza: n > 1 ? (n / (n - 1)) * con.reduce((s, g) => s + (g.consegnate - resa * g.affidate) ** 2, 0) / affidate ** 2 : 0 };
}

/**
 * Migliora o peggiora? Solo se la resa cambia di almeno un punto **e** più di quanto balla da sola da un giorno all'altro.
 * Provato sui dati veri (aprile–dicembre 2026): con la sola soglia di un punto 7 autisti su 10 risultano «cambiati» anche mescolando
 * i giorni a caso; con questa regola 1 su 10. Con meno di sei giornate in uno dei due periodi non si dice niente.
 */
export const MIN_PUNTI = 0.01, OSCILLAZIONI = 1.64, MIN_GIORNATE = 6;
/** «pochi» = ha poche giornate adesso; «manca» = adesso ne ha, ma nel periodo prima no: non c'è con cosa confrontarlo. */
export type Verso = "migliora" | "peggiora" | "stabile" | "pochi" | "manca";
export function verso(ora: Resa, prima: Resa): Verso {
  if (ora.resa === null || ora.giorni < MIN_GIORNATE) return "pochi";
  if (prima.resa === null || prima.giorni < MIN_GIORNATE) return "manca";
  const d = ora.resa - prima.resa;
  if (Math.abs(d) < MIN_PUNTI - 1e-9 || Math.abs(d) < OSCILLAZIONI * Math.sqrt(ora.varianza + prima.varianza)) return "stabile";
  return d > 0 ? "migliora" : "peggiora";
}
export const NOME_VERSO: Record<Verso, { segno: string; nome: string; plurale: string }> = {
  migliora: { segno: "▲", nome: "migliora", plurale: "migliorano" }, peggiora: { segno: "▼", nome: "peggiora", plurale: "peggiorano" },
  stabile: { segno: "＝", nome: "stabile", plurale: "sono stabili" }, pochi: { segno: "–", nome: "poche giornate", plurale: "hanno poche giornate" },
  manca: { segno: "–", nome: "manca il prima", plurale: "non hanno un prima" },
};

/** Il periodo in vista e quello prima, lungo uguale: settimane intere all'indietro dall'ultimo giorno con il mandato. */
export const SETTIMANE_SCELTE = [4, 8, 13] as const;
export type SettimaneScelte = (typeof SETTIMANE_SCELTE)[number];
export const giornoPiu = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export function periodi(al: string, settimane: number) {
  const dal = giornoPiu(al, 1 - settimane * 7);
  return { dal, al, primaDal: giornoPiu(dal, -settimane * 7), primaAl: giornoPiu(dal, -1) };
}

/** Il lunedì da cui partono i grafici: 26 settimane intere, compresa quella dell'ultimo giorno. */
export const SETTIMANE_GRAFICO = 26;
export const lunediGrafico = (al: string) => giornoPiu(al, -((new Date(`${al}T12:00:00Z`).getUTCDay() + 6) % 7) - (SETTIMANE_GRAFICO - 1) * 7);
/** «ROSSI MARIO» e «Rossi mario» si scrivono allo stesso modo: «Rossi Mario». */
export const nomeScritto = (n: string) => n.trim().toLowerCase().replace(/\s+/g, " ").replace(/(^|[\s'’`-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());

export type RigaAutista = {
  chi: string; giornate: number; /** il mezzo con cui è uscito più spesso */ gruppo: GruppoMezzo;
  affidate: number; consegnate: number; resa: number | null; primaResa: number | null; verso: Verso;
  ritiri: number; ritiriFatti: number; primaRitiriPct: number | null;
  /** non consegnate senza un motivo del cliente, e su quante giornate la stampa c'è */ senzaMotivo: number; conStampa: number;
  /**
   * Pacchi riportati indietro in più di quanti ne riporta di solito chi guida lo stesso tipo di mezzo (con il meno: ne riporta di
   * meno). È la misura dei «top offender»: tiene conto sia della resa sia di quanti pacchi ha avuto.
   */
  inPiu: number;
  /** pacchi consegnati per ora in giro, sulle sole giornate con gli orari del log */ allOra: number | null;
};

const raggruppa = <T,>(xs: readonly T[], k: (x: T) => string) => { const m = new Map<string, T[]>(); for (const x of xs) { const c = k(x); const l = m.get(c); if (l) l.push(x); else m.set(c, [x]); } return m; };
const somma = <T,>(xs: readonly T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0);
/** Un autista con due palmari nello stesso giorno ha lavorato una giornata sola. */
const perGiorno = (xs: readonly RottaAutista[]) => [...raggruppa(xs, (r) => r.data).values()].map((g) => ({ affidate: somma(g, (r) => r.affidate), consegnate: somma(g, (r) => r.consegnate) }));
export const consegneAllOra = (xs: readonly RottaAutista[]): number | null => { const c = xs.filter((r) => r.inGiro && r.inGiro > 0), m = somma(c, (r) => r.inGiro!); return m ? somma(c, (r) => r.consegnate) / (m / 60) : null; };

/** La resa di ogni tipo di mezzo nel periodo: è il metro con cui si guarda un autista. */
export function resaGruppi(rotte: readonly RottaAutista[]): Map<GruppoMezzo, number> {
  const out = new Map<GruppoMezzo, number>();
  for (const [g, xs] of raggruppa(rotte, (r) => r.gruppo)) { const a = somma(xs, (r) => r.affidate); if (a) out.set(g as GruppoMezzo, somma(xs, (r) => r.consegnate) / a); }
  return out;
}

/** Con chi si confronta: chi guida lo stesso tipo di mezzo. Se il mezzo non si conosce, con tutti: un altro mezzo sconosciuto non dice niente. */
export function metroMezzi(rotte: readonly RottaAutista[]): Map<GruppoMezzo, number> {
  const m = resaGruppi(rotte), a = somma(rotte, (r) => r.affidate);
  if (a) m.set("NON ABBINATO", somma(rotte, (r) => r.consegnate) / a);
  return m;
}

export function righeAutisti(ora: readonly RottaAutista[], prima: readonly RottaAutista[]): RigaAutista[] {
  const metro = metroMezzi(ora), vecchie = raggruppa(prima.filter((r) => r.chi), (r) => r.chi!);
  return [...raggruppa(ora.filter((r) => r.chi), (r) => r.chi!)].map(([chi, xs]) => {
    const pp = vecchie.get(chi) ?? [], a = resaDi(perGiorno(xs)), b = resaDi(perGiorno(pp)), stampe = xs.filter((r) => r.motivi), rp = somma(pp, (r) => r.ritiriFatti + r.ritiriNon);
    const gruppi = [...raggruppa(xs, (r) => r.gruppo)].sort((x, y) => y[1].length - x[1].length);
    return {
      chi, giornate: new Set(xs.map((r) => r.data)).size, gruppo: gruppi[0][0] as GruppoMezzo, affidate: a.affidate, consegnate: a.consegnate, resa: a.resa, primaResa: b.resa, verso: verso(a, b),
      ritiri: somma(xs, (r) => r.ritiriFatti + r.ritiriNon), ritiriFatti: somma(xs, (r) => r.ritiriFatti), primaRitiriPct: rp ? somma(pp, (r) => r.ritiriFatti) / rp : null,
      senzaMotivo: somma(stampe, (r) => senzaMotivo(r.motivi)!), conStampa: new Set(stampe.map((r) => r.data)).size,
      inPiu: somma(xs, (r) => r.affidate * (metro.get(r.gruppo) ?? 0) - r.consegnate), allOra: consegneAllOra(xs),
    };
  }).sort((x, y) => y.inPiu - x.inPiu || x.chi.localeCompare(y.chi));
}

/** I peggiori: chi riporta più pacchi del solito del suo mezzo. Con meno di tre giornate non si giudica nessuno. */
export const MIN_GIORNATE_TOP = 3, QUANTI_TOP = 8;
export const topOffender = (righe: readonly RigaAutista[]): RigaAutista[] => righe.filter((r) => r.giornate >= MIN_GIORNATE_TOP && r.inPiu >= 1).slice(0, QUANTI_TOP);

export type Volumi = { giorni: number; rotte: number; affidate: number; consegnate: number; ritiri: number; ritiriFatti: number };
export const volumi = (rotte: readonly RottaAutista[]): Volumi => ({ giorni: new Set(rotte.map((r) => r.data)).size, rotte: rotte.length, affidate: somma(rotte, (r) => r.affidate), consegnate: somma(rotte, (r) => r.consegnate), ritiri: somma(rotte, (r) => r.ritiriFatti + r.ritiriNon), ritiriFatti: somma(rotte, (r) => r.ritiriFatti) });
export const quota = (a: number, b: number): number | null => (b ? a / b : null);
/** Pacchi affidati nelle rotte che hanno la stampa delle consegne: la base giusta per contare i motivi. */
export const affidateConStampa = (rotte: readonly RottaAutista[]): number => somma(rotte.filter((r) => r.motivi), (r) => r.affidate);
/** I motivi da mostrare: sempre tutti quelli da guardare, poi i più frequenti, e il resto in una riga sola. La somma torna. */
export function motiviInVista(c: Conteggi, quanti = 8): { nome: string; quanti: number; id: string | null }[] {
  const f = inFila(c, MOTIVI_CONSEGNE).filter((m) => m.quanti), guarda = f.filter((m) => m.daGuardare), altri = f.filter((m) => !m.daGuardare && m.id !== "altro"), tieni = new Set([...guarda, ...altri.slice(0, Math.max(0, quanti - guarda.length))].map((m) => m.id)), resto = somma(f.filter((m) => !tieni.has(m.id)), (m) => m.quanti);
  return [...f.filter((m) => tieni.has(m.id)).map((m) => ({ nome: m.daGuardare ? `${m.nome} (da guardare)` : m.nome, quanti: m.quanti, id: m.id })), ...(resto ? [{ nome: "Tutti gli altri motivi", quanti: resto, id: null }] : [])];
}

/**
 * Il giorno e il palmare (o la zona, per i ritiri) in cui è nata una penale. Di solito il primo passaggio; per un reso o un documento
 * di ritorno il giorno in cui la spedizione risulta consegnata: chi il giorno prima non l'aveva consegnata non c'entra.
 */
export function dovePenale(t: Traccia, famiglia: FamigliaPenale): { giorno: string; pda: number | null; zona: string | null } {
  const fatta = famiglia === "reso" || famiglia === "documento" ? t.righe?.find((r) => r.fatto) : null;
  return fatta ? { giorno: fatta.giorno, pda: fatta.pda, zona: fatta.zona } : { giorno: t.giorno, pda: t.pda, zona: t.zona };
}

export const motiviDi = (rotte: readonly RottaAutista[]): Conteggi => sommaMotivi(rotte.map((r) => r.motivi));

/** Settimana per settimana (chiave della settimana ISO), per i grafici. Una settimana senza rotte non c'è: non vale zero. */
export function perSettimana<T extends { data: string }>(xs: readonly T[], settimana: (d: string) => string): { settimana: string; xs: T[] }[] {
  return [...raggruppa(xs, (r) => settimana(r.data))].sort(([a], [b]) => a.localeCompare(b)).map(([s, l]) => ({ settimana: s, xs: l }));
}

/** L'indirizzo di un autista: `SIC:0012` → `SIC-0012`. Null = non è un autista. */
export const indirizzoAutista = (chi: string) => `/gls/cruscotto/${encodeURIComponent(chi.replace(":", "-"))}`;
export function chiDaIndirizzo(x: string): string | null { const m = /^(SIC|STD)-([A-Za-z0-9_.-]{1,40})$/.exec(x); return m ? `${m[1]}:${m[2]}` : null; }

