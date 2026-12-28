import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { tieniSeCompleto } from "@/lib/tieniSeCompleto";
import { versioneDati } from "@/lib/versioneDati";
import { SOCIETA_NOSTRE } from "@/domain/gls/rotte";
import { chiaveWeek, type GruppoMezzo } from "@/domain/gls/controllo";
import { giornateAutista, giornataTipo, type GiornataAutista, type GiornataTipo } from "@/domain/gls/giornataTipo";
import { affidateConStampa, dovePenale, giornoPiu, lunediGrafico, metroMezzi, motiviDi, nomeScritto, periodi, perSettimana, resaDi, resaGruppi, righeAutisti, topOffender, verso, volumi, type Resa, type RigaAutista, type RottaAutista, type Verso, type Volumi } from "@/domain/gls/autistiKpi";
import type { Conteggi } from "@/domain/gls/motivi";
import type { Tappa } from "@/domain/telematica";
import { giornoGps, type GiornoGps } from "@/domain/gls/gpsGiornata";
import { personeGlsNote } from "./autisti";
import { datiGiornataTipo, gruppiPerPalmare } from "./controllo";
import { pdaFuori } from "./mandati";
import { datiPenaliGls } from "./penali";
import { festiviGls } from "./file";

/**
 * Letture del cruscotto GLS e della pagina di un autista (regole in src/domain/gls/autistiKpi.ts). Dal database escono solo numeri per
 * palmare e giorno e la chiave di chi guidava; il nome viene dalle buste e dai contratti (`personeGlsNote`), mai dal log.
 */
type Riga = Omit<RottaAutista, "gruppo" | "motivi"> & { motivi: Conteggi | null };

/** Le rotte nostre tra due giorni, con chi guidava. Un palmare con due autisti, o con un nome che non si conosce, resta senza autista. */
export async function rotteAutisti(dal: string, al: string, chi: string | null = null): Promise<RottaAutista[]> {
  const fuori = await pdaFuori(), senza = fuori.length ? Prisma.sql`and r.pda not in (${Prisma.join(fuori)})` : Prisma.empty;
  const [righe, gruppi] = await Promise.all([
    db.$queryRaw<Riga[]>`
      with l as (select data, pda, case when count(distinct persona) = 1 and not bool_or("autistaIgnoto") then min(persona) end as chi,
          min(e1) as e1, min(u1) as u1, max(e2) as e2, max(u2) as u2 from "GlsLogGiro" where data >= ${dal} and data <= ${al} group by data, pda),
        m as (select r.data, r.pda, sum(r.cons_affid)::int as affidate, sum(r.cons_fatte + r.cons_shop)::int as consegnate, sum(r.rit_fatti)::int as "ritiriFatti", sum(r.rit_non_fatti)::int as "ritiriNon"
          from "MandatoRiga" r where r.data >= ${dal} and r.data <= ${al} and r.gg > 0 and r.pda <> 0 and r.societa_cod in (${Prisma.join(SOCIETA_NOSTRE)}) ${senza} group by r.data, r.pda)
      select m.*, l.chi, g.motivi, case when l.e1 <= l.u1 and l.u1 <= l.e2 and l.e2 <= l.u2 then l.e2 - l.u1 end as "inGiro"
      from m left join l using (data, pda) left join "GlsConsegneGiorno" g using (data, pda)
      where ${chi}::text is null or l.chi = ${chi} order by m.data, m.pda`,
    gruppiPerPalmare(dal, al),
  ]);
  const g = new Map(gruppi.map((x) => [`${x.data}|${x.pda}`, x.gruppo]));
  return righe.map((r) => ({ ...r, gruppo: g.get(`${r.data}|${r.pda}`) ?? ("NON ABBINATO" as GruppoMezzo) }));
}

export const ultimoMandato = async (oggi: string) => (await db.mandatoRiga.findFirst({ where: { data: { lt: oggi }, gg: { gt: 0 } }, orderBy: { data: "desc" }, select: { data: true } }))?.data ?? null;
export const nomiAutisti = async () => new Map((await personeGlsNote()).map((p) => [p.chiave, nomeScritto(p.nome)]));

export type PuntoSettimana = { settimana: string; dal: string; al: string } & Volumi;
const aSettimane = (rotte: readonly RottaAutista[]): PuntoSettimana[] => perSettimana(rotte, chiaveWeek).map(({ settimana, xs }) => ({ settimana, dal: xs[0].data, al: xs[xs.length - 1].data, ...volumi(xs) }));
export type PenaliAutista = { quante: number; euro: number };
export type CruscottoGls = {
  periodo: ReturnType<typeof periodi>; ora: Volumi; prima: Volumi; resaOra: Resa; resaPrima: Resa; verso: Verso;
  /** quanti pacchi hanno un autista riconosciuto, e le rotte che non ce l'hanno */ conAutista: Volumi;
  motivi: Conteggi; motiviPrima: Conteggi; giorniStampa: number;
  righe: RigaAutista[]; top: string[]; nomi: Record<string, string>; gruppi: { gruppo: GruppoMezzo; resa: number }[]; /** la resa con cui si confronta un autista, per tipo di mezzo */ metro: Partial<Record<GruppoMezzo, number>>; settimane: PuntoSettimana[];
  /** pacchi affidati nelle rotte con la stampa delle consegne, adesso e prima */ stampate: { ora: number; prima: number };
  /** giorni di lavoro del periodo senza il mandato */ mancano: string[];
  /** penali ritrovate nelle stampe, per autista, nelle ultime 26 settimane (arrivano uno o due mesi dopo); null = non si leggono adesso */
  penali: Record<string, PenaliAutista> | null; /** penali ritrovate, ma non so di chi */ penaliSenza: number;
};

export type PenaleSua = { giorno: string; pda: number; numero: string; causale: string; euro: number };
/**
 * Le penali ritrovate nelle stampe, con il giorno e il palmare. Una penale di ritiro porta la zona e mai il palmare: si prende dal
 * pannello di quel giorno, solo se quella zona è di un palmare solo (la stessa regola della giornata tipo). `senzaPalmare` = le altre.
 */
export async function penaliConPalmare(dal: string): Promise<{ sue: PenaleSua[]; senzaPalmare: number }> {
  const trovate = (await datiPenaliGls()).pezzi.flatMap((x) => { const d = x.traccia && dovePenale(x.traccia, x.famiglia); return d && d.giorno >= dal ? [{ ...d, numero: x.chiave ?? "", causale: x.causale, euro: x.euro }] : []; });
  const ritiri = trovate.filter((x) => x.pda === null && x.zona), zone = new Map<string, Set<number>>();
  if (ritiri.length) for (const r of await db.glsPannelloGiorno.findMany({ where: { data: { in: [...new Set(ritiri.map((x) => x.giorno))] }, zona: { in: [...new Set(ritiri.map((x) => x.zona!))] }, pda: { not: null } }, select: { data: true, zona: true, pda: true } })) { const k = `${r.data}|${r.zona}`; zone.set(k, (zone.get(k) ?? new Set()).add(r.pda!)); }
  const sue: PenaleSua[] = []; let senzaPalmare = 0;
  for (const { zona, ...x } of trovate) { const z = zone.get(`${x.giorno}|${zona}`), pda = x.pda ?? (z?.size === 1 ? [...z][0] : null); if (pda === null) senzaPalmare++; else sue.push({ ...x, pda }); }
  return { sue, senzaPalmare };
}
/** I giorni da lunedì a venerdì, non festivi, senza il mandato: la pagina li dice, perché il periodo non è intero. */
async function giorniSenza(dal: string, al: string): Promise<string[]> {
  const ci = new Set((await db.$queryRaw<{ data: string }[]>`select distinct data from "MandatoRiga" where data >= ${dal} and data <= ${al}`).map((x) => x.data)), out: string[] = [];
  for (let d = dal; d <= al; d = giornoPiu(d, 1)) { const g = new Date(`${d}T12:00:00Z`).getUTCDay(); if (g > 0 && g < 6 && !ci.has(d) && !festiviGls(Number(d.slice(0, 4))).has(d)) out.push(d); }
  return out;
}

async function calcola(al: string, settimane: number): Promise<CruscottoGls> {
  const p = periodi(al, settimane), da26 = lunediGrafico(al), dal = p.primaDal < da26 ? p.primaDal : da26;
  const [tutte, chi, pen, mancano] = await Promise.all([rotteAutisti(dal, al), nomiAutisti(), penaliConPalmare(da26).catch((e) => { console.error("[cruscotto GLS] penali", e); return null; }), giorniSenza(p.dal, al)]);
  const ora = tutte.filter((r) => r.data >= p.dal), prima = tutte.filter((r) => r.data >= p.primaDal && r.data <= p.primaAl), righe = righeAutisti(ora, prima);
  const giorni = (xs: readonly RottaAutista[]) => perSettimana(xs, (d) => d).map(({ xs: g }) => volumi(g));
  const a = resaDi(giorni(ora)), b = resaDi(giorni(prima)), penali: Record<string, PenaliAutista> = {};
  let penaliSenza = pen?.senzaPalmare ?? 0;
  if (pen) { const diChi = new Map(tutte.map((r) => [`${r.data}|${r.pda}`, r.chi])); for (const x of pen.sue) { const k = diChi.get(`${x.giorno}|${x.pda}`); if (!k) { penaliSenza++; continue; } const y = (penali[k] ??= { quante: 0, euro: 0 }); y.quante++; y.euro += x.euro; } }
  return {
    periodo: p, ora: volumi(ora), prima: volumi(prima), resaOra: a, resaPrima: b, verso: verso(a, b), conAutista: volumi(ora.filter((r) => r.chi)),
    motivi: motiviDi(ora), motiviPrima: motiviDi(prima), giorniStampa: new Set(ora.filter((r) => r.motivi).map((r) => r.data)).size,
    righe, top: topOffender(righe).map((r) => r.chi), nomi: Object.fromEntries(righe.map((r) => [r.chi, chi.get(r.chi) ?? "Nome non trovato"])),
    gruppi: [...resaGruppi(ora)].map(([gruppo, resa]) => ({ gruppo, resa })), metro: Object.fromEntries(metroMezzi(ora)), settimane: aSettimane(tutte.filter((r) => r.data >= da26)), penali: pen && penali, penaliSenza, mancano, stampate: { ora: affidateConStampa(ora), prima: affidateConStampa(prima) },
  };
}

/** Null = non c'è ancora nessun mandato. In cache finché i dati non cambiano (al massimo un'ora). */
export async function datiCruscottoGls(oggi: string, settimane: number): Promise<CruscottoGls | null> {
  const [v, al] = await Promise.all([versioneDati(), ultimoMandato(oggi)]);
  return al ? tieniSeCompleto([`cruscotto-gls-${settimane}`, "4", al, v], () => calcola(al, settimane), (x) => x.penali !== null, ["gls"]) : null;
}

/** La giornata tipo di tutti nel periodo, per tipo di mezzo: è il metro accanto a quella di un autista. */
const tipoDiTutti = async (dal: string, al: string) => { const v = await versioneDati(); return tieniSeCompleto([`giornata-tipo-gls-${dal}-${al}`, "1", v], async () => giornataTipo((await datiGiornataTipo(dal, al)).giornate), () => true, ["gls"]); };

/** Le giornate di un autista con gli orari di log, consegne e ritiri: si leggono solo i suoi palmari, e le zone che ha avuto. */
async function giornateDi(rotte: readonly RottaAutista[]): Promise<GiornataAutista[]> {
  if (!rotte.length) return [];
  const pda = [...new Set(rotte.map((r) => r.pda))], data = [...new Set(rotte.map((r) => r.data))], sue = new Map(rotte.map((r) => [`${r.data}|${r.pda}`, r.gruppo])), dove = { data: { in: data }, pda: { in: pda } };
  const mie = await db.glsPannelloGiorno.findMany({ where: dove, select: { data: true, zona: true } }), zone = { data: { in: data }, zona: { in: [...new Set(mie.map((x) => x.zona))] } };
  const [log, consegne, ritiri, pannello] = await Promise.all([
    db.glsLogGiro.findMany({ where: dove, select: { data: true, pda: true, e1: true, u1: true, e2: true, u2: true } }),
    db.glsConsegneGiorno.findMany({ where: dove, select: { data: true, pda: true, conOra: true, prima: true, meta: true, fine95: true, fasce: true } }),
    // tutte le righe di quelle zone: una zona di due palmari non è di nessuno dei due (`giornateAutista`)
    db.glsRitiriZona.findMany({ where: zone, select: { data: true, zona: true, ore: true } }), db.glsPannelloGiorno.findMany({ where: zone, select: { data: true, pda: true, zona: true } }),
  ]);
  return giornateAutista(log, consegne.map((c) => ({ ...c, fasce: (c.fasce ?? {}) as Record<string, number> })), ritiri, pannello, sue).filter((g) => sue.has(`${g.data}|${g.pda}`));
}

export type SchedaAutista = {
  chi: string; nome: string; periodo: ReturnType<typeof periodi>; riga: RigaAutista | null; cruscotto: CruscottoGls;
  rotte: RottaAutista[]; motivi: Conteggi; settimane: PuntoSettimana[]; giornate: GiornataAutista[]; tipo: GiornataTipo | null; tipoAltri: GiornataTipo | null;
  /** nelle ultime 26 settimane */ penali: PenaleSua[] | null;
  /** altre chiavi con lo stesso nome: di solito la stessa persona con un altro contratto (da somministrato a dipendente) */ altroContratto: string[];
};
export async function datiAutista(chi: string, oggi: string, settimane: number): Promise<SchedaAutista | null> {
  const c = await datiCruscottoGls(oggi, settimane);
  if (!c) return null;
  const p = c.periodo, da26 = lunediGrafico(p.al), dal = p.dal < da26 ? p.dal : da26;
  const [tutte, chiSono, altri, pen] = await Promise.all([rotteAutisti(dal, p.al, chi), nomiAutisti(), tipoDiTutti(p.dal, p.al), penaliConPalmare(da26).catch(() => null)]), nome = chiSono.get(chi);
  if (!tutte.length || !nome) return null;
  const rotte = tutte.filter((r) => r.data >= p.dal), riga = c.righe.find((r) => r.chi === chi) ?? null, giornate = await giornateDi(rotte), sue = new Set(tutte.filter((r) => r.data >= da26).map((r) => `${r.data}|${r.pda}`));
  return {
    chi, nome, periodo: p, riga, cruscotto: c, rotte, motivi: motiviDi(rotte), settimane: aSettimane(tutte.filter((r) => r.data >= da26)), giornate,
    tipo: giornataTipo(giornate).find((t) => t.gruppo === "TOTALE") ?? null, tipoAltri: (riga?.gruppo === "NON ABBINATO" ? undefined : altri.find((t) => t.gruppo === (riga?.gruppo ?? "TOTALE"))) ?? altri.find((t) => t.gruppo === "TOTALE") ?? null,
    penali: pen && pen.sue.filter((x) => sue.has(`${x.giorno}|${x.pda}`)).sort((a, b) => b.giorno.localeCompare(a.giorno)),
    altroContratto: [...chiSono].filter(([k, n]) => k !== chi && n === nome).map(([k]) => k),
  };
}

/** I giorni di un autista visti dalla telematica: solo le targhe che quel giorno, nel log, sono di lui e basta. Da chiamare solo per chi ha `gls.telematica`. */
export async function gpsAutista(chi: string, dal: string, al: string): Promise<GiornoGps[]> {
  const righe = await db.$queryRaw<{ data: string; targa: string; u1: number | null; e2: number | null; km: number; guidaSec: number; fermoMotoreAccSec: number; tappe: Tappa[] | null }[]>`
    with l as (select data, targa, min(u1) as u1, max(e2) as e2 from "GlsLogGiro" where data >= ${dal} and data <= ${al} and targa is not null group by data, targa having count(distinct persona) = 1 and not bool_or("autistaIgnoto") and count(persona) = count(*) and min(persona) = ${chi})
    select distinct on (l.data, l.targa) l.data, l.targa, l.u1, l.e2, t.km, t."guidaSec", t."fermoMotoreAccSec", t.tappe from l join "TelematicaGiorno" t on t.giorno = l.data and t.targa = l.targa where t.km >= 1 order by l.data, l.targa, t.km desc`;
  return righe.map(giornoGps);
}
