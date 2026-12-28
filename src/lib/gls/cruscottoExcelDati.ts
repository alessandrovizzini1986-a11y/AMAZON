import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { settimanaScritta } from "@/lib/mesi";
import { SOCIETA_NOSTRE } from "@/domain/gls/rotte";
import { MOTIVI_CONSEGNE } from "@/domain/gls/motivi";
import type { GruppoMezzo } from "@/domain/gls/controllo";
import { lunediGrafico, senzaMotivo, type RottaAutista } from "@/domain/gls/autistiKpi";
import { datiCruscottoGls, nomiAutisti, penaliConPalmare, rotteAutisti } from "./autistiKpi";
import { pdaFuori } from "./mandati";
import type { DatiExcelCruscotto, GiornataXls } from "./cruscottoExcel";

/**
 * Quello che serve all'Excel del cruscotto GLS. I numeri della pagina (`datiCruscottoGls`) entrano solo nella prova del nove: tutto il
 * resto si rilegge qui, riga per riga, e il mandato intero di ogni giorno si legge con una somma a parte. Niente costi e niente
 * telematica: il file è lo stesso per tutti quelli che aprono il cruscotto.
 */
const somma = <T,>(xs: readonly T[], g: (x: T) => number) => xs.reduce((s, x) => s + g(x), 0);

/** Una riga per autista e giorno (con due palmari si sommano); senza autista una riga per palmare. */
export function giornateXls(rotte: readonly RottaAutista[], dal: string): GiornataXls[] {
  const m = new Map<string, RottaAutista[]>(); for (const r of rotte) { const k = `${r.data}|${r.chi ?? `pda${r.pda}`}`; m.set(k, [...(m.get(k) ?? []), r]); }
  return [...m.values()].map((xs) => {
    const stampe = xs.filter((r) => r.motivi), ore = xs.filter((r) => r.inGiro && r.inGiro > 0), gruppi = new Map<GruppoMezzo, { affidate: number; consegnate: number }>();
    for (const r of xs) { const g = gruppi.get(r.gruppo) ?? { affidate: 0, consegnate: 0 }; g.affidate += r.affidate; g.consegnate += r.consegnate; gruppi.set(r.gruppo, g); }
    return { chi: xs[0].chi, data: xs[0].data, adesso: xs[0].data >= dal, palmari: xs.map((r) => r.pda).join(" e "), parti: [...gruppi].map(([gruppo, g]) => ({ gruppo, ...g })), rotte: xs.length,
      affidate: somma(xs, (r) => r.affidate), consegnate: somma(xs, (r) => r.consegnate), ritiri: somma(xs, (r) => r.ritiriFatti + r.ritiriNon), ritiriFatti: somma(xs, (r) => r.ritiriFatti),
      senzaMotivo: stampe.length ? somma(stampe, (r) => senzaMotivo(r.motivi)!) : null, conStampa: somma(stampe, (r) => r.affidate), minuti: ore.length ? somma(ore, (r) => r.inGiro!) : null, consegnateConOre: somma(ore, (r) => r.consegnate) };
  });
}

export async function datiExcelCruscotto(oggi: string, settimane: number): Promise<DatiExcelCruscotto | null> {
  const c = await datiCruscottoGls(oggi, settimane); if (!c) return null;
  const p = c.periodo, da26 = lunediGrafico(p.al), dal = p.primaDal < da26 ? p.primaDal : da26, fuori = await pdaFuori(), senza = fuori.length ? Prisma.sql`and pda not in (${Prisma.join(fuori)})` : Prisma.empty, nostra = Prisma.sql`(gg > 0 and societa_cod in (${Prisma.join(SOCIETA_NOSTRE)}) ${senza})`;
  const [tutte, chiSono, pen, mandato] = await Promise.all([
    rotteAutisti(dal, p.al), nomiAutisti(), penaliConPalmare(da26).catch((e) => { console.error("[cruscotto GLS] excel, penali", e); return null; }),
    db.$queryRaw<{ data: string; affidate: number; consegnate: number; altreAffidate: number; altreConsegnate: number }[]>`
      select data, sum(cons_affid)::int as affidate, sum(cons_fatte + cons_shop)::int as consegnate, coalesce(sum(cons_affid) filter (where not ${nostra}), 0)::int as "altreAffidate", coalesce(sum(cons_fatte + cons_shop) filter (where not ${nostra}), 0)::int as "altreConsegnate"
      from "MandatoRiga" where pda <> 0 and data >= ${p.primaDal} and data <= ${p.al} group by data order by data`,
  ]);
  const vicine = tutte.filter((r) => r.data >= p.primaDal), diChi = new Map(tutte.map((r) => [`${r.data}|${r.pda}`, r.chi])), ids = [...new Set([...Object.keys(c.motivi), ...Object.keys(c.motiviPrima)])], nomeMotivo = new Map(MOTIVI_CONSEGNE.map((m) => [m.id, m])), nome = (chi: string) => chiSono.get(chi) ?? "Nome non trovato";
  const quanti = (xs: readonly RottaAutista[], id: string) => somma(xs, (r) => r.motivi?.[id] ?? 0), ora = vicine.filter((r) => r.data >= p.dal), prima = vicine.filter((r) => r.data < p.dal), q = (v: string) => c.righe.filter((r) => r.verso === v).length;
  return {
    settimane, ...p, scaricatoIl: new Date().toISOString(), autisti: c.righe.map((r) => ({ chi: r.chi, nome: nome(r.chi), gruppo: r.gruppo })), altriNomi: Object.fromEntries([...new Set(tutte.flatMap((r) => r.chi ?? []))].map((k) => [k, nome(k)])), top: c.top,
    giornate: giornateXls(vicine, p.dal), perSettimana: c.settimane.map((s) => ({ nome: settimanaScritta(s.settimana, s.dal, s.al), rotte: s.rotte, affidate: s.affidate, consegnate: s.consegnate, ritiri: s.ritiri, ritiriFatti: s.ritiriFatti })),
    motivi: ids.map((id) => ({ nome: nomeMotivo.get(id)?.nome ?? id, noi: !!nomeMotivo.get(id)?.daGuardare, ora: quanti(ora, id), prima: quanti(prima, id) })).filter((m) => m.ora || m.prima).sort((a, b) => Number(b.noi) - Number(a.noi) || b.ora - a.ora),
    penali: pen && pen.sue.map((x) => ({ ...x, palmare: x.pda, chi: diChi.get(`${x.giorno}|${x.pda}`) ?? null })).sort((a, b) => b.giorno.localeCompare(a.giorno)),
    mandato: mandato.map((x) => ({ ...x, adesso: x.data >= p.dal })),
    sito: [
      { voce: "Pacchi affidati, adesso", valore: c.ora.affidate, di: "affidati" }, { voce: "Pacchi consegnati, adesso", valore: c.ora.consegnate, di: "consegnati" }, { voce: "Pacchi affidati, prima", valore: c.prima.affidate, di: "affidatiPrima" }, { voce: "Pacchi consegnati, prima", valore: c.prima.consegnate, di: "consegnatiPrima" },
      { voce: "Ritiri, adesso", valore: c.ora.ritiri, di: "ritiri" }, { voce: "Ritiri fatti, adesso", valore: c.ora.ritiriFatti, di: "ritiriFatti" }, { voce: "Rotte, adesso", valore: c.ora.rotte, di: "rotte" }, { voce: "Riportati senza un motivo, adesso", valore: senzaMotivo(c.motivi) ?? 0, di: "senzaMotivo" },
      { voce: "Autisti usciti", valore: c.righe.length, di: "autisti" }, { voce: "Autisti che migliorano", valore: q("migliora"), di: "migliorano" }, { voce: "Autisti che peggiorano", valore: q("peggiora"), di: "peggiorano" },
      ...(pen && c.penali ? [{ voce: "Penali con un autista, 26 settimane", valore: somma(Object.values(c.penali), (x) => x.quante), di: "penali" as const }] : []),
    ],
  };
}
