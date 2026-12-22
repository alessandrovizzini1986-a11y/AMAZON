/**
 * Compilare lo Zucchetti di GLS del mese nuovo dagli orari standard del mese prima (titolare 22/12/2026: «quando carico il
 * file Zucchetti vanno messi gli orari standard: devi leggerti lo Zucchetti del mese precedente e, considerando le date e i
 * giorni, compilarmi quello nuovo; se cambia una persona il sito si ferma e mi chiede i giorni di lavoro e l'orario da
 * mettere per ogni giorno»).
 *
 * Regole, tutte qui e senza server:
 *  - l'orario standard di una persona è, per ogni giorno della settimana, l'orario che nel mese prima ha avuto più spesso
 *    in quel giorno (i festivi del mese prima non contano, se ci sono altri giorni uguali da guardare);
 *  - nel mese nuovo ogni data prende l'orario del suo giorno della settimana;
 *  - il sito SI FERMA e chiede, persona per persona, quando: la persona è nuova (nel mese prima non c'è o non ha orari),
 *    il suo orario del mese prima non è regolare (lo stesso giorno della settimana con orari diversi), o è cambiato il
 *    part-time. Finché ne resta una da decidere il file non si scarica;
 *  - cosa mettere nei festivi lo decide chi compila (vuoti, oppure l'orario di un giorno qualsiasi): il sito non sceglie;
 *  - una persona che nel file nuovo ha già degli orari scritti non si tocca.
 */
import type { MappaZucchetti, PersonaZucchetti, Zucchetti } from "./verifica";

/** Un orario di giornata in minuti dalla mezzanotte: prima fascia (e1–u1) e, se c'è, seconda (e2–u2). */
export type Fascia = { e1: number | null; u1: number | null; e2: number | null; u2: number | null };
/** L'orario di una settimana: sette posti, 0 = domenica … 6 = sabato; null = non lavora. */
export type Settimana = (Fascia | null)[];
export const GIORNI_SETTIMANA = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
/** L'ordine in cui si mostrano: da lunedì a domenica. */
export const ORDINE_GIORNI = [1, 2, 3, 4, 5, 6, 0];
export const SETTIMANA_VUOTA = (): Settimana => [null, null, null, null, null, null, null];

/** Sotto questa quota un giorno della settimana non ha un orario «solito»: la persona va guardata a mano. */
export const QUOTA_REGOLARE = 0.75;

const gs = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const chiave = (f: Fascia | null) => (f ? `${f.e1}|${f.u1}|${f.e2}|${f.u2}` : "");
const durata = (e: number, u: number) => (u >= e ? u - e : u + 1440 - e);
/** Ore di una giornata (la seconda fascia conta solo se è completa). */
export const oreFascia = (f: Fascia | null) => (!f ? 0 : ((f.e1 !== null && f.u1 !== null ? durata(f.e1, f.u1) : 0) + (f.e2 !== null && f.u2 !== null ? durata(f.e2, f.u2) : 0)) / 60);
export const oreSettimana = (s: Settimana) => Math.round(s.reduce((a, f) => a + oreFascia(f), 0) * 100) / 100;
/** «08:30». */
export const hhmm = (m: number | null) => (m === null ? "" : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
/** «08:30» → minuti; testo vuoto → null; testo sbagliato → undefined. */
export function minutiDaTesto(t: string): number | null | undefined {
  if (!t.trim()) return null;
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(t.trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return undefined;
  return Number(m[1]) * 60 + Number(m[2]);
}
/** «08:30–12:30 e 13:30–17:30», «riposo». */
export const fasciaScritta = (f: Fascia | null) => (!f ? "riposo" : [f.e1 !== null && f.u1 !== null ? `${hhmm(f.e1)}–${hhmm(f.u1)}` : "", f.e2 !== null && f.u2 !== null ? `${hhmm(f.e2)}–${hhmm(f.u2)}` : ""].filter(Boolean).join(" e "));

/** Cosa non va in un orario scritto a mano, in parole; null = va bene. Un giorno tutto vuoto è riposo e va bene. */
export function erroreFascia(f: Fascia | null): string | null {
  if (!f || (f.e1 === null && f.u1 === null && f.e2 === null && f.u2 === null)) return null;
  if (f.e1 === null || f.u1 === null) return "manca l'entrata o l'uscita della prima fascia";
  if (f.e1 === f.u1) return "entrata e uscita uguali";
  if ((f.e2 === null) !== (f.u2 === null)) return "la seconda fascia è scritta a metà";
  if (f.e2 !== null && f.u2 !== null) {
    if (f.u1 < f.e1) return "con il turno a cavallo della mezzanotte la seconda fascia non si usa";
    if (f.e2 < f.u1) return "la seconda fascia comincia prima che finisca la prima";
    if (f.u2 <= f.e2) return "nella seconda fascia l'uscita è prima dell'entrata";
  }
  if (oreFascia(f) > 13) return "più di 13 ore in un giorno";
  return null;
}
/** Una fascia tutta vuota è un giorno di riposo. */
export const pulita = (f: Fascia | null): Fascia | null => (!f || (f.e1 === null && f.u1 === null && f.e2 === null && f.u2 === null) ? null : f);

export type OrarioSolito = {
  settimana: Settimana;
  /** per ogni giorno della settimana: in quanti giorni del mese prima c'era proprio quell'orario, su quanti guardati */
  seguiti: [number, number][];
  regolare: boolean;
};

/** L'orario solito di una persona, giorno della settimana per giorno della settimana, dal suo mese prima. */
export function orarioSolito(p: Pick<PersonaZucchetti, "giorni">, date: readonly string[], festivi: ReadonlySet<string> = new Set()): OrarioSolito {
  const settimana = SETTIMANA_VUOTA(), seguiti: [number, number][] = [];
  let regolare = true;
  for (let g = 0; g < 7; g++) {
    const tutti = date.filter((d) => gs(d) === g), feriali = tutti.filter((d) => !festivi.has(d));
    const giorni = feriali.length ? feriali : tutti;
    const conta = new Map<string, { n: number; ultimo: string; f: Fascia | null }>();
    for (const d of giorni) {
      const x = p.giorni[d], f: Fascia | null = x ? { e1: x.e1, u1: x.u1, e2: x.e2, u2: x.u2 } : null, k = chiave(f);
      const c = conta.get(k) ?? { n: 0, ultimo: d, f };
      c.n++; if (d > c.ultimo) c.ultimo = d;
      conta.set(k, c);
    }
    // il più frequente; a pari merito quello visto più di recente
    const scelto = [...conta.values()].sort((a, b) => b.n - a.n || b.ultimo.localeCompare(a.ultimo))[0];
    settimana[g] = scelto?.f ?? null;
    seguiti[g] = [scelto?.n ?? 0, giorni.length];
    if (giorni.length && (scelto?.n ?? 0) / giorni.length < QUOTA_REGOLARE) regolare = false;
  }
  return { settimana, seguiti, regolare };
}

export type StatoPersona =
  | "COPIATA" // orario regolare nel mese prima: si copia, niente da chiedere
  | "GIA" // nel file nuovo ha già orari scritti: non si tocca
  | "NUOVA" // nel mese prima non c'è (o non aveva orari): l'orario va scritto
  | "IRREGOLARE" // nel mese prima lo stesso giorno della settimana ha orari diversi: va confermato
  | "PT_CAMBIATO"; // part-time diverso dal mese prima: va confermato
export const STATO_SCRITTO: Record<StatoPersona, string> = {
  COPIATA: "copiata dal mese prima", GIA: "già compilata nel file", NUOVA: "persona nuova", IRREGOLARE: "orario non regolare nel mese prima", PT_CAMBIATO: "part-time cambiato",
};
/** Gli stati per cui il sito si ferma e chiede. */
export const DA_CHIEDERE: readonly StatoPersona[] = ["NUOVA", "IRREGOLARE", "PT_CAMBIATO"];

export type Scelta = { settimana: Settimana; ok: boolean };
export type PersonaPiano = {
  cf: string; matricola: string; nome: string; pct: number | null; pctPrima: number | null;
  stato: StatoPersona; perche: string;
  /** l'orario che verrà scritto (quello proposto, o quello deciso a mano) */
  settimana: Settimana;
  seguiti: [number, number][] | null;
  /** vero se non c'è più niente da decidere per questa persona */
  risolta: boolean;
  /** errori nell'orario scritto a mano, per giorno della settimana */
  errori: (string | null)[];
  /** l'orario di ogni data del mese nuovo (null = riposo o festivo lasciato vuoto) */
  giorni: Record<string, Fascia | null>;
  oreMese: number;
};
export type NeiFestivi = "VUOTO" | "NORMALE";
export type PianoZucchetti = {
  mese: string; mesePrima: string | null;
  /** il mese prima è proprio quello che precede il mese nuovo */
  consecutivi: boolean;
  persone: PersonaPiano[];
  /** nel mese prima avevano un orario, nel file nuovo non ci sono più */
  uscite: { matricola: string; nome: string }[];
  /** i festivi del mese nuovo in cui, con l'orario della settimana, qualcuno lavorerebbe */
  festivi: string[];
  serveSceltaFestivi: boolean;
  daDecidere: number;
  pronto: boolean;
  /** perché non è pronto, in parole (vuoto se è pronto) */
  manca: string[];
};

const mesePrimaDi = (mese: string) => { const [a, m] = mese.split("-").map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`; };
const conOrari = (p: Pick<PersonaZucchetti, "giorni">) => Object.keys(p.giorni).length > 0;
const pctUguale = (a: number | null, b: number | null) => a === null || b === null || Math.abs(a - b) <= 0.005;

/**
 * Il piano di compilazione: per ogni persona del file nuovo cosa verrà scritto e se c'è ancora qualcosa da decidere.
 * `festiviPrima` e `festivi` = i giorni festivi dei due mesi (AAAA-MM-GG); `scelte` = quello che ha deciso chi compila.
 */
export function pianoZucchetti(x: { prima: Zucchetti | null; nuovo: Zucchetti; festiviPrima?: readonly string[]; festivi?: readonly string[]; neiFestivi?: NeiFestivi | null; scelte?: Readonly<Record<string, Scelta>> }): PianoZucchetti {
  const { prima, nuovo } = x, scelte = x.scelte ?? {};
  const festPrima = new Set(x.festiviPrima ?? []), fest = new Set((x.festivi ?? []).filter((d) => nuovo.date.includes(d)));
  const vecchi = new Map((prima?.persone ?? []).map((p) => [p.cf, p]));
  const persone = nuovo.persone.map((p): PersonaPiano => {
    const v = vecchi.get(p.cf), base = { cf: p.cf, matricola: p.matricola, nome: p.nome, pct: p.pct, pctPrima: v?.pct ?? null };
    if (conOrari(p)) {
      const giorni = Object.fromEntries(nuovo.date.map((d) => { const g = p.giorni[d]; return [d, g ? { e1: g.e1, u1: g.u1, e2: g.e2, u2: g.u2 } : null]; }));
      return { ...base, stato: "GIA", perche: "nel file nuovo ha già degli orari: non li tocco", settimana: SETTIMANA_VUOTA(), seguiti: null, risolta: true, errori: [], giorni, oreMese: Math.round(Object.values(p.giorni).reduce((a, g) => a + g.ore, 0) * 100) / 100 };
    }
    const solito = v && conOrari(v) ? orarioSolito(v, prima!.date, festPrima) : null;
    const stato: StatoPersona = !solito ? "NUOVA" : !pctUguale(p.pct, v!.pct) ? "PT_CAMBIATO" : !solito.regolare ? "IRREGOLARE" : "COPIATA";
    const perche = stato === "NUOVA" ? (v ? "nel mese prima c'era, ma senza orari" : prima ? "nel mese prima non c'era" : "manca lo Zucchetti del mese prima")
      : stato === "PT_CAMBIATO" ? `il part-time era ${pct(v!.pct)}, adesso è ${pct(p.pct)}`
      : stato === "IRREGOLARE" ? ORDINE_GIORNI.filter((g) => solito!.seguiti[g][1] && solito!.seguiti[g][0] / solito!.seguiti[g][1] < QUOTA_REGOLARE).map((g) => `${g === 0 ? "la" : "il"} ${GIORNI_SETTIMANA[g]} ha avuto lo stesso orario solo ${solito!.seguiti[g][0]} volte su ${solito!.seguiti[g][1]}`).join(", ")
      : "stesso orario del mese prima";
    const scelta = scelte[p.cf];
    const settimana = (scelta?.settimana ?? solito?.settimana ?? SETTIMANA_VUOTA()).map(pulita);
    const errori = settimana.map(erroreFascia);
    const chiede = DA_CHIEDERE.includes(stato);
    // chi è da chiedere è a posto solo con un «va bene» esplicito e un orario senza errori; un orario cambiato a mano di una persona copiata vale se non ha errori
    const risolta = errori.every((e) => !e) && (chiede ? !!scelta?.ok : true);
    const giorni = Object.fromEntries(nuovo.date.map((d) => [d, fest.has(d) && x.neiFestivi !== "NORMALE" ? null : settimana[gs(d)]]));
    return { ...base, stato, perche, settimana, seguiti: solito?.seguiti ?? null, risolta, errori, giorni, oreMese: Math.round(Object.values(giorni).reduce((a, f) => a + oreFascia(f), 0) * 100) / 100 };
  });
  const nuoviCf = new Set(nuovo.persone.map((p) => p.cf));
  const uscite = (prima?.persone ?? []).filter((p) => conOrari(p) && !nuoviCf.has(p.cf)).map((p) => ({ matricola: p.matricola, nome: p.nome }));
  // un festivo conta solo se, con l'orario della settimana, quel giorno qualcuno lavorerebbe (un festivo di domenica di solito no)
  const festivi = [...fest].filter((d) => persone.some((p) => p.stato !== "GIA" && p.settimana[gs(d)])).sort();
  const serveSceltaFestivi = festivi.length > 0 && !x.neiFestivi;
  const daDecidere = persone.filter((p) => !p.risolta).length;
  const manca: string[] = [];
  if (!prima && persone.some((p) => p.stato !== "GIA")) manca.push("manca lo Zucchetti del mese prima: senza, l'orario di ogni persona va scritto a mano");
  if (daDecidere) manca.push(`${daDecidere === 1 ? "c'è una persona" : `ci sono ${daDecidere} persone`} da decidere`);
  if (serveSceltaFestivi) manca.push("va scelto cosa scrivere nei festivi");
  return { mese: nuovo.mese, mesePrima: prima?.mese ?? null, consecutivi: !prima || prima.mese === mesePrimaDi(nuovo.mese), persone, uscite, festivi, serveSceltaFestivi, daDecidere, pronto: daDecidere === 0 && !serveSceltaFestivi, manca };
}
const pct = (p: number | null) => (p === null ? "non scritto" : `${Math.round(p * 1000) / 10}%`.replace(".", ","));

/** Una cella da scrivere nel file: riga e colonna come in Excel (da 1), valore in minuti (null = vuota). */
export type CellaOrario = { r: number; c: number; minuti: number | null };

/**
 * Le celle da scrivere nel file nuovo: le quattro righe dell'orario di ogni persona non già compilata, per ogni giorno, e
 * il totale del giorno (la formula c'è già: si aggiorna il valore che Excel ha in memoria). Chi è «già compilata» non si tocca.
 */
export function celleDaScrivere(piano: PianoZucchetti, mappa: MappaZucchetti): { orari: CellaOrario[]; totali: CellaOrario[]; senzaRiga: string[] } {
  const orari: CellaOrario[] = [], totali: CellaOrario[] = [], senzaRiga: string[] = [];
  for (const p of piano.persone) {
    if (p.stato === "GIA") continue;
    const righe = mappa.righe[p.cf];
    if (!righe || righe.E1 === undefined || righe.U1 === undefined || righe.E2 === undefined || righe.U2 === undefined) { senzaRiga.push(p.nome); continue; }
    for (const { d, c } of mappa.colonne) {
      const f = p.giorni[d] ?? null;
      for (const v of ["E1", "U1", "E2", "U2"] as const) orari.push({ r: righe[v]! + 1, c: c + 1, minuti: f ? f[v.toLowerCase() as keyof Fascia] : null });
      if (righe.TOTALE !== undefined) totali.push({ r: righe.TOTALE + 1, c: c + 1, minuti: Math.round(oreFascia(f) * 60) });
    }
  }
  return { orari, totali, senzaRiga };
}

/** La frase di sintesi del piano, per chi compila. */
export function frasePiano(p: PianoZucchetti): string {
  const n = (st: StatoPersona) => p.persone.filter((x) => x.stato === st).length;
  const pezzi = [
    n("COPIATA") ? `${n("COPIATA")} con l'orario del mese prima` : "",
    n("GIA") ? `${n("GIA")} già ${n("GIA") === 1 ? "compilata" : "compilate"} nel file` : "",
    n("NUOVA") ? `${n("NUOVA")} ${n("NUOVA") === 1 ? "nuova" : "nuove"}` : "",
    n("IRREGOLARE") ? `${n("IRREGOLARE")} con l'orario non regolare` : "",
    n("PT_CAMBIATO") ? `${n("PT_CAMBIATO")} con il part-time cambiato` : "",
  ].filter(Boolean);
  return `${p.persone.length} ${p.persone.length === 1 ? "persona" : "persone"}: ${pezzi.join(", ")}.`;
}
