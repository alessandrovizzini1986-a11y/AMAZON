import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { SOCIETA_NOSTRE } from "@/domain/gls/rotte";
import { pdaFuori } from "@/lib/gls/mandati";
import { controlloGiornaliero, errorePrevisione, sogliePerformance, type ReportDelGiorno, type RigaGiorno, type SogliePerformance, type TotaleMandato } from "@/domain/gls/controllo";

/**
 * Controllo giornaliero di GLS: le letture. I conti li fa il database (una riga per giorno): dal mandato che vale per ogni
 * giorno i volumi e le rotte, dal report giornaliero backlog e assenze, dal forecast le spedizioni previste, dal log i
 * palmari presenti. Regole in `src/domain/gls/controllo.ts`. Nessun numero si salva già calcolato.
 */

/** I volumi di ogni giorno dal mandato: tutte le righe con il palmare (anche dei terzi); le rotte con la regola unica. */
export async function totaliMandato(): Promise<TotaleMandato[]> {
  const fuori = await pdaFuori();
  const fuoriSql = fuori.length ? Prisma.sql`and pda not in (${Prisma.join(fuori)})` : Prisma.empty;
  return db.$queryRaw<TotaleMandato[]>`
    select data,
      (count(*) filter (where gg > 0 and societa_cod in (${Prisma.join(SOCIETA_NOSTRE)}) ${fuoriSql}))::int as rotte,
      sum(cons_affid)::int as affidate, sum(cons_fatte + cons_shop)::int as consegnate, sum(cons_non_fatte)::int as "nonConsegnate",
      sum(rit_fatti)::int as "ritiriFatti", sum(rit_non_fatti)::int as "ritiriNonFatti", sum(cons_stop_tot)::int as "stopConsegne", sum(rit_stop_tot)::int as "stopRitiri"
    from "MandatoRiga" where pda <> 0 group by data order by data`;
}

export type DatiControlloGls = {
  righe: RigaGiorno[]; soglie: SogliePerformance; errore: { medio: number | null; giorni: number };
  /** fino a che giorno arriva ogni dato; null = non c'è ancora */
  finoAl: { mandato: string | null; report: string | null; log: string | null; forecast: string | null };
};

export async function datiControlloGls(oggi: string): Promise<DatiControlloGls> {
  const [totali, report, forecast, presenti] = await Promise.all([
    totaliMandato(),
    db.glsReportGiorno.findMany({ select: { data: true, giri_report: true, backlog_9002: true, malattie: true, ferie: true, permessi: true, altro: true, aut_indeterminati: true, aut_determinati: true, tot_autisti: true } }),
    db.glsForecastGiorno.findMany({ select: { data: true, fcast: true } }),
    db.$queryRaw<{ data: string; presenti: number }[]>`select data, count(distinct pda)::int as presenti from "GlsLogGiro" group by data`,
  ]);
  const rep: ReportDelGiorno[] = report.map((r) => ({ data: r.data, giri: r.giri_report, backlog9002: r.backlog_9002, malattie: r.malattie, ferie: r.ferie, permessi: r.permessi, altro: r.altro, autIndeterminati: r.aut_indeterminati, autDeterminati: r.aut_determinati, totAutisti: r.tot_autisti }));
  const righe = controlloGiornaliero(totali, rep, forecast, presenti);
  const ultimo = (xs: { data: string }[]) => xs.reduce<string | null>((m, x) => (m === null || x.data > m ? x.data : m), null);
  return {
    righe, soglie: sogliePerformance(righe, oggi), errore: errorePrevisione(righe, oggi),
    finoAl: { mandato: ultimo(totali), report: ultimo(rep.filter((r) => r.giri || r.totAutisti)), log: ultimo(presenti), forecast: ultimo(forecast) },
  };
}
