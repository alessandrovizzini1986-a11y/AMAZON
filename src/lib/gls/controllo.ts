import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { SOCIETA_NOSTRA, SOCIETA_NOSTRE, conVolumiInPiu } from "@/domain/gls/rotte";
import { volumiPerMese, type VolumiMese } from "@/domain/gls/volumi";
import { pdaFuori, soloRotte } from "@/lib/gls/mandati";
import { getConfigStringArray } from "@/lib/config";
import { giornateAutista } from "@/domain/gls/giornataTipo";
import { controlloGiornaliero, errorePrevisione, gruppiConVolumiInPiu, sogliePerformance, type ReportDelGiorno, type RigaGiorno, type GruppoMezzo, type SogliePerformance, type TotaleGruppo, type TotaleMandato } from "@/domain/gls/controllo";

/**
 * Controllo giornaliero di GLS: le letture. I conti li fa il database (una riga per giorno): dal mandato che vale per ogni
 * giorno i volumi e le rotte, dal report giornaliero backlog e assenze, dal forecast le spedizioni previste, dal log i
 * palmari presenti. Regole in `src/domain/gls/controllo.ts`. Nessun numero si salva già calcolato.
 */

/** I volumi di ogni giorno dal mandato: tutte le righe con il palmare (anche dei terzi); le rotte con la regola unica. */
export async function totaliMandato(): Promise<TotaleMandato[]> {
  const fuoriSql = await soloRotte();
  return conVolumiInPiu(await db.$queryRaw<TotaleMandato[]>`
    select data,
      (count(*) filter (where gg > 0 and societa_cod in (${Prisma.join(SOCIETA_NOSTRE)}) ${fuoriSql}))::int as rotte,
      sum(cons_affid)::int as affidate, sum(cons_fatte + cons_shop)::int as consegnate, sum(cons_non_fatte)::int as "nonConsegnate",
      sum(rit_fatti)::int as "ritiriFatti", sum(rit_non_fatti)::int as "ritiriNonFatti", sum(cons_stop_tot)::int as "stopConsegne", sum(rit_stop_tot)::int as "stopRitiri"
    from "MandatoRiga" where pda <> 0 group by data order by data`);
}

/** I volumi mese per mese della pagina Mandati: gli stessi totali giornalieri di qui sopra; le sanzioni della nostra società. */
export async function volumiGls(): Promise<VolumiMese[]> {
  const [giorni, sanzioni] = await Promise.all([
    totaliMandato(),
    db.$queryRaw<{ mese: string; tot: number; n: number }[]>`select left(data, 7) as mese, sum(totale)::float8 as tot, count(*)::int as n from "MandatoSanzione" where "societaCod" = ${SOCIETA_NOSTRA} group by 1`,
  ]);
  return volumiPerMese(giorni, sanzioni);
}

export type DatiControlloGls = {
  righe: RigaGiorno[]; soglie: SogliePerformance; errore: { medio: number | null; giorni: number };
  /** fino a che giorno arriva ogni dato; null = non c'è ancora */
  finoAl: { mandato: string | null; report: string | null; log: string | null; forecast: string | null };
};

export async function datiControlloGls(oggi: string): Promise<DatiControlloGls> {
  const [totali, report, forecast, presenti] = await Promise.all([
    totaliMandato(),
    db.glsReportGiorno.findMany({ select: { data: true, giri_report: true, backlog_9002: true, malattie: true, ferie: true, permessi: true, altro: true, aut_indeterminati: true, aut_determinati: true, tot_autisti: true, mezzi_van: true, mezzi_cassonati: true, mezzi_sponda: true, mezzi_motrici: true } }),
    db.glsForecastGiorno.findMany({ select: { data: true, fcast: true } }),
    db.$queryRaw<{ data: string; presenti: number }[]>`select data, count(distinct pda)::int as presenti from "GlsLogGiro" group by data`,
  ]);
  const rep: ReportDelGiorno[] = report.map((r) => ({ data: r.data, giri: r.giri_report, backlog9002: r.backlog_9002, malattie: r.malattie, ferie: r.ferie, permessi: r.permessi, altro: r.altro, autIndeterminati: r.aut_indeterminati, autDeterminati: r.aut_determinati, totAutisti: r.tot_autisti, mezzi: { VAN: r.mezzi_van, CASSONATO: r.mezzi_cassonati, SPONDA: r.mezzi_sponda, MOTRICE: r.mezzi_motrici } }));
  const righe = controlloGiornaliero(totali, rep, forecast, presenti);
  const ultimo = (xs: { data: string }[]) => xs.reduce<string | null>((m, x) => (m === null || x.data > m ? x.data : m), null);
  return {
    righe, soglie: sogliePerformance(righe, oggi), errore: errorePrevisione(righe, oggi),
    finoAl: { mandato: ultimo(totali), report: ultimo(rep.filter((r) => r.giri || r.totAutisti)), log: ultimo(presenti), forecast: ultimo(forecast) },
  };
}

const pulita = Prisma.sql`upper(regexp_replace(targa, '[^A-Za-z0-9]', '', 'g'))`;

/** Le targhe senza scheda nel sito che il titolare ha detto di contare come furgoni (Configurazione `gls.mezzi.furgoni`). */
const furgoniDetti = async () => (await getConfigStringArray("gls.mezzi.furgoni").catch(() => [] as string[])).map((t) => t.toUpperCase().replace(/[^A-Z0-9]/g, "")).filter(Boolean);
/** Targa → tipo di mezzo: dalla scheda del mezzo; per le targhe senza un tipo nella scheda, «furgone» se il titolare l'ha detto. */
const anagraficaSql = (furgoni: string[]) => Prisma.sql`
  select ${pulita} as targa, max("tipoMezzo") as tipo from "Vehicle" where "tipoMezzo" is not null group by 1
  union all
  select f.targa, 'FURGONE' from unnest(${furgoni}::text[]) as f(targa) where not exists (select 1 from "Vehicle" v where upper(regexp_replace(v.targa, '[^A-Za-z0-9]', '', 'g')) = f.targa and v."tipoMezzo" is not null)`;

/**
 * I volumi di ogni giorno divisi per gruppo di mezzo, tra due giorni compresi. La regola è `gruppoDellaRiga`
 * (src/domain/gls/controllo.ts), scritta qui in SQL perché il conto lo faccia il database: al sito arrivano al massimo
 * sei righe per giorno. `tipi` = le targhe con il loro tipo al posto della scheda dei mezzi (serve alle prove).
 */
export async function totaliPerMezzo(dal: string, al: string, tipi?: { targa: string; tipo: string }[]): Promise<TotaleGruppo[]> {
  const [fuori, solo] = await Promise.all([pdaFuori(), soloRotte()]);
  const nostra = fuori.length ? Prisma.sql`(r.societa_cod in (${Prisma.join(SOCIETA_NOSTRE)}) and r.pda not in (${Prisma.join(fuori)}))` : Prisma.sql`(r.societa_cod in (${Prisma.join(SOCIETA_NOSTRE)}))`;
  const anagrafica = tipi
    ? Prisma.sql`select * from unnest(${tipi.map((t) => t.targa)}::text[], ${tipi.map((t) => t.tipo)}::text[]) as x(targa, tipo)`
    : anagraficaSql(await furgoniDetti());
  const righe = await db.$queryRaw<TotaleGruppo[]>`
    with ${cteGruppi(dal, al, nostra, anagrafica)}
    select data, gruppo, (count(*) filter (where gg > 0 and nostra ${solo}))::int as rotte,
      sum(cons_affid)::int as affidate, sum(cons_fatte + cons_shop)::int as consegnate, sum(cons_non_fatte)::int as "nonConsegnate",
      sum(rit_fatti)::int as "ritiriFatti", sum(rit_non_fatti)::int as "ritiriNonFatti", sum(cons_stop_tot)::int as "stopConsegne", sum(rit_stop_tot)::int as "stopRitiri"
    from g group by data, gruppo order by data`;
  return gruppiConVolumiInPiu(righe);
}

/** Il gruppo di mezzo di ogni palmare in ogni giorno (stessa regola di `totaliPerMezzo`): serve alla giornata tipo. */
export async function gruppiPerPalmare(dal: string, al: string, tipi?: { targa: string; tipo: string }[]): Promise<{ data: string; pda: number; gruppo: GruppoMezzo }[]> {
  const fuori = await pdaFuori();
  const nostra = fuori.length ? Prisma.sql`(r.societa_cod in (${Prisma.join(SOCIETA_NOSTRE)}) and r.pda not in (${Prisma.join(fuori)}))` : Prisma.sql`(r.societa_cod in (${Prisma.join(SOCIETA_NOSTRE)}))`;
  const anagrafica = tipi ? Prisma.sql`select * from unnest(${tipi.map((t) => t.targa)}::text[], ${tipi.map((t) => t.tipo)}::text[]) as x(targa, tipo)` : anagraficaSql(await furgoniDetti());
  // lo stesso palmare può avere due righe nel giorno (due società): come nel calcolo di riferimento vale l'ultima
  return db.$queryRaw`with ${cteGruppi(dal, al, nostra, anagrafica)} select distinct on (data, pda) data, pda, gruppo from g order by data, pda, societa_cod desc`;
}

/**
 * Le righe del mandato con il loro gruppo (`g`): la regola `gruppoDellaRiga` scritta in SQL, in un punto solo.
 * `m` = per ogni palmare e giorno, il tipo del primo giro del log che ha un mezzo con il tipo.
 */
function cteGruppi(dal: string, al: string, nostra: Prisma.Sql, anagrafica: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`a as (${anagrafica}),
    m as (select distinct on (l.data, l.pda) l.data, l.pda, a.tipo from "GlsLogGiro" l join a on a.targa = l.targa where l.data >= ${dal} and l.data <= ${al} order by l.data, l.pda, l.giro, l.n),
    g as (select r.*, ${nostra} as nostra,
      case when not ${nostra} then 'TERZI'
           when m.tipo in ('FURGONE', 'ELETTRICO') then 'VAN'
           when m.tipo in ('CASSONATO', 'SPONDA', 'MOTRICE') then m.tipo
           when upper(r.descrizione) like '%SPONDA%' then 'SPONDA'
           when upper(r.descrizione) like '%MOTRICE%' then 'MOTRICE'
           else 'NON ABBINATO' end as gruppo
      from "MandatoRiga" r left join m on m.data = r.data and m.pda = r.pda
      where r.pda <> 0 and r.data >= ${dal} and r.data <= ${al} and (r.gg > 0 or r.cons_affid <> 0 or r.rit_fatti <> 0 or r.rit_non_fatti <> 0))`;
}

/** Le targhe uscite con un palmare di GLS che non hanno il tipo nella scheda (o non hanno una scheda), con le giornate. */
export async function targheSenzaTipo(dal: string, al: string): Promise<{ targa: string; giornate: number; ultima: string; id: string | null; modello: string | null }[]> {
  const furgoni = await furgoniDetti();
  return db.$queryRaw`
    with l as (select targa, count(distinct (data, pda))::int as giornate, max(data) as ultima from "GlsLogGiro" where targa is not null and data >= ${dal} and data <= ${al} group by targa),
    v as (select distinct on (${pulita}) ${pulita} as targa, id, modello, "tipoMezzo" from "Vehicle" order by ${pulita}, ("tipoMezzo" is null), "updatedAt" desc)
    select l.targa, l.giornate, l.ultima, v.id, v.modello from l left join v on v.targa = l.targa where v."tipoMezzo" is null and not (l.targa = any(${furgoni}::text[])) order by l.giornate desc, l.targa`;
}

/**
 * Giornata tipo dell'autista: quello che serve per un periodo (di norma un mese). Dal database escono solo numeri per
 * palmare, zona e giorno (mai nomi): orari del log, orari delle consegne già contati al caricamento, ore dei ritiri per
 * zona, pannello zona → palmare, gruppo di mezzo. La mediana la fa `giornataTipo` (src/domain/gls/giornataTipo.ts).
 */
export async function datiGiornataTipo(dal: string, al: string, tipi?: { targa: string; tipo: string }[]) {
  const dove = { data: { gte: dal, lte: al } };
  const [log, consegne, ritiri, pannello, gruppi] = await Promise.all([
    db.glsLogGiro.findMany({ where: dove, select: { data: true, pda: true, e1: true, u1: true, e2: true, u2: true } }),
    db.glsConsegneGiorno.findMany({ where: dove, select: { data: true, pda: true, conOra: true, prima: true, meta: true, fine95: true, fasce: true } }),
    db.glsRitiriZona.findMany({ where: dove, select: { data: true, zona: true, ore: true } }),
    db.glsPannelloGiorno.findMany({ where: dove, select: { data: true, pda: true, zona: true } }),
    gruppiPerPalmare(dal, al, tipi),
  ]);
  const giornate = giornateAutista(log, consegne.map((c) => ({ ...c, fasce: (c.fasce ?? {}) as Record<string, number> })), ritiri, pannello, new Map(gruppi.map((g) => [`${g.data}|${g.pda}`, g.gruppo])));
  const giorni = (xs: { data: string }[]) => new Set(xs.map((x) => x.data)).size;
  return { giornate, giorniCon: { log: giorni(log), consegne: giorni(consegne), ritiri: giorni(ritiri), pannello: giorni(pannello) } };
}

/** I mesi che hanno almeno un giorno di consegne o di log caricato (per scegliere il periodo). */
export async function mesiGiornataTipo(): Promise<{ mese: string; consegne: number; log: number }[]> {
  return db.$queryRaw`select mese, sum(c)::int as consegne, sum(l)::int as log from (
    select left(data, 7) as mese, count(distinct data) as c, 0 as l from "GlsConsegneGiorno" group by 1
    union all select left(data, 7), 0, count(distinct data) from "GlsLogGiro" group by 1) x group by mese order by mese`;
}
