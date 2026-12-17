import "server-only";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/auth";
import { getConfigStringArray } from "@/lib/config";
import { qualitaStazioni } from "@/lib/portale-sync/qualita";
import { GIRO_SICURO } from "@/content/corsi/sicurezza";
import { DOMANDE_RIPASSO, DOMANDE_VERIFICA, chiave, pesca, semeDi, type Versione } from "@/domain/corsi/percorso";

/**
 * Letture del «giro sicuro» (docs/corsi/PROMPT_corso_sicurezza_hse.md). L'avanzamento sta in CorsoProgresso, come gli
 * altri corsi (chiavi in `chiave`): nessuna tabella nuova. I dati del sito (infortuni, nuovi arrivati, controllo del
 * furgone) sono totali fatti dal database: niente persone, niente mesi singoli.
 */

const ID = GIRO_SICURO.id;
export const AMAZON = ["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1"];
export const COOKIE_VERSIONE = "giro-versione";

export type StatoGiro = {
  fatte: Set<string>;
  verifica: { tentativi: number; superataIl: string | null };
  firme: Map<string, string>;
  /** ripassi: avvisato (riga creata) e fatto (superataIl) */
  ripassi: Map<number, { fattoIl: string | null }>;
};

export async function statoGiro(userId: string): Promise<StatoGiro> {
  const righe = await db.corsoProgresso.findMany({ where: { userId, lezione: { startsWith: `${ID}/` } } }).catch(() => []);
  const s: StatoGiro = { fatte: new Set(), verifica: { tentativi: 0, superataIl: null }, firme: new Map(), ripassi: new Map() };
  for (const r of righe) {
    const k = r.lezione.slice(ID.length + 1), il = r.superataIl?.toISOString() ?? null;
    if (k === "_verifica") s.verifica = { tentativi: r.tentativi, superataIl: il };
    else if (k.startsWith("_firma-")) { if (il) s.firme.set(k.slice(7), il); }
    else if (k.startsWith("_ripasso-")) s.ripassi.set(Number(k.slice(9)), { fattoIl: il });
    else if (il) s.fatte.add(k);
  }
  return s;
}

export type Contesto = {
  versione: Versione;
  /** può scegliere tra Amazon e GLS (chi non è legato a una station) */
  sceglie: boolean;
  /** station di cui può vedere i dati del sito: null = nessuna */
  station: string[] | null;
};

/** Chi sta facendo il giro: quale versione vede e di quali station può vedere i numeri (titolare 17/12/2026: lui, chi coordina la station e Sara). */
export async function contesto(user: SessionUser): Promise<Contesto> {
  const [st, sara, jar] = await Promise.all([
    user.stationId ? db.station.findUnique({ where: { id: user.stationId }, select: { code: true } }).catch(() => null) : Promise.resolve(null),
    getConfigStringArray("portale.utenti").catch(() => [] as string[]),
    cookies(),
  ]);
  const tutte = !!user.superAdmin || sara.includes(user.id);
  if (st?.code) {
    const gls = st.code === "GLS";
    return { versione: gls ? "gls" : "amazon", sceglie: false, station: user.role === "DRIVER" ? null : [st.code] };
  }
  const scelta = jar.get(COOKIE_VERSIONE)?.value === "gls" ? "gls" : "amazon";
  return { versione: scelta, sceglie: true, station: tutte ? [...AMAZON, "GLS"] : null };
}

export type RigaInfortuni = { station: string; giorni: number | null; persone: number | null };
export type DatiSito = {
  anno: number;
  infortuni: { righe: RigaInfortuni[]; finoAl: string | null } | null;
  nuovi: { righe: { station: string; sic: number; std: number | null }[]; dal: string; organico: string | null; std: string | null } | null;
  dvic: { righe: { station: string; valore: number | null; giudizio: string | null }[]; settimana: string } | null;
};

const MINIMO_PERSONE = 3;

/**
 * I numeri del sito per le fermate, solo delle station che la persona può vedere e solo della sua versione (Amazon o GLS).
 * Un totale di giorni di infortunio con meno di 3 persone non si mostra: si riconoscerebbe la persona.
 */
export async function datiSito(c: Contesto, ora = new Date()): Promise<DatiSito> {
  const anno = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric" }).format(ora));
  const vuoto: DatiSito = { anno, infortuni: null, nuovi: null, dvic: null };
  const visibili = (c.station ?? []).filter((s) => (c.versione === "gls" ? s === "GLS" : s !== "GLS"));
  if (!visibili.length) return vuoto;
  const dal = `${anno}-09-01`;
  const prova = async <T>(f: () => Promise<T>): Promise<T | null> => { try { return await f(); } catch { return null; } };
  const [inf, org, std, q] = await Promise.all([
    prova(() => db.$queryRaw<{ station: string; giorni: number; persone: number; al: string }[]>`
      select station, sum("ggInfortunio")::int giorni, count(distinct case when "ggInfortunio" > 0 then gruppo || ':' || codice end)::int persone, max(mese) al
      from "PersonaleAssenzaPersona" where mese like ${`${anno}-%`} group by station`),
    prova(async () => {
      const v = (await db.organicoPersona.findFirst({ orderBy: { versione: "desc" }, select: { versione: true } }))?.versione ?? null;
      if (!v) return null;
      const r = await db.organicoPersona.groupBy({ by: ["station"], where: { versione: v, dataAssunzione: { gte: new Date(`${dal}T00:00:00Z`) } }, _count: { _all: true } });
      return { versione: v, per: new Map(r.map((x) => [x.station, x._count._all])) };
    }),
    prova(async () => {
      const v = (await db.stdContratto.findFirst({ orderBy: { versione: "desc" }, select: { versione: true } }))?.versione ?? null;
      if (!v) return null;
      const r = await db.$queryRaw<{ station: string; n: number }[]>`
        select coalesce(station, '') station, count(distinct matricola)::int n from "StdContratto"
        where versione = ${v} and "dataInizio" >= ${dal} and (select min(x."dataInizio") from "StdContratto" x where x.versione = ${v} and x.matricola = "StdContratto".matricola) >= ${dal}
        group by 1`;
      return { versione: v, per: new Map(r.map((x) => [x.station, x.n])) };
    }),
    c.versione === "amazon" ? prova(() => qualitaStazioni(4)) : Promise.resolve(null),
  ]);

  const infortuni = inf ? {
    righe: visibili.map((s) => { const r = inf.find((x) => x.station === s); const ok = !!r && r.persone >= MINIMO_PERSONE; return { station: s, giorni: r ? (ok || r.giorni === 0 ? r.giorni : null) : null, persone: r ? (ok || r.persone === 0 ? r.persone : null) : null }; }),
    finoAl: inf.map((x) => x.al).sort().pop() ?? null,
  } : null;
  const nuovi = org ? { righe: visibili.map((s) => ({ station: s, sic: org.per.get(s) ?? 0, std: std ? std.per.get(s) ?? 0 : null })), dal, organico: org.versione, std: std?.versione ?? null } : null;
  let dvic: DatiSito["dvic"] = null;
  if (q?.sicurezzaFinoA) {
    const sett = q.sicurezzaFinoA;
    dvic = { settimana: sett, righe: visibili.map((s) => { const r = q.righe.find((x) => x.stazione === s && x.settimana === sett); return { station: s, valore: r?.metriche.dvic?.valore ?? null, giudizio: r?.metriche.dvic?.giudizio ?? null }; }) };
  }
  return { anno, infortuni, nuovi, dvic };
}

/** Chi ha fatto il giro: una riga per persona (per il titolare e per chi fa da tutor). */
export async function avanzamentoDiTutti() {
  const [righe, utenti] = await Promise.all([
    db.corsoProgresso.findMany({ where: { lezione: { startsWith: `${ID}/` } }, select: { userId: true, lezione: true, superataIl: true, ultimoIl: true } }).catch(() => []),
    db.user.findMany({ where: { active: true, role: { not: "DRIVER" } }, select: { id: true, firstName: true, lastName: true }, orderBy: [{ lastName: "asc" }, { firstName: "asc" }] }).catch(() => []),
  ]);
  const n = GIRO_SICURO.fermate.length, carte = GIRO_SICURO.carte.length;
  return utenti.map((u) => {
    const mie = righe.filter((r) => r.userId === u.id), k = (r: { lezione: string }) => r.lezione.slice(ID.length + 1);
    const verifica = mie.find((r) => r.lezione === chiave.verifica(ID))?.superataIl ?? null;
    return {
      id: u.id, nome: `${u.firstName} ${u.lastName}`,
      fermate: mie.filter((r) => r.superataIl && !k(r).startsWith("_")).length, su: n,
      verifica: verifica?.toISOString() ?? null,
      firme: mie.filter((r) => r.superataIl && k(r).startsWith("_firma-")).length, carte,
      ripassi: mie.filter((r) => r.superataIl && k(r).startsWith("_ripasso-")).length,
      ultima: mie.map((r) => r.ultimoIl.toISOString()).sort().pop() ?? null,
    };
  });
}

/** Le domande di un tentativo della verifica: le stesse per la pagina e per la correzione (seme = persona + numero del tentativo). */
export const domandeVerifica = (userId: string, tentativo: number, versione: Versione) => pesca(GIRO_SICURO.domande, versione, semeDi(`${userId}|verifica|${tentativo}`), DOMANDE_VERIFICA);
/** Le tre domande di un ripasso a distanza. */
export const domandeRipasso = (userId: string, n: number, versione: Versione) => pesca(GIRO_SICURO.domande, versione, semeDi(`${userId}|ripasso|${n}`), DOMANDE_RIPASSO);
