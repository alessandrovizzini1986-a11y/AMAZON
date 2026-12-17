import { SchedeCosti } from "../costi/schede";
import { ricaviPerDsMese } from "@/lib/fatture/ricaviMese";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { caricaCostoPerRotta } from "@/lib/personale/costoRotta";
import { contaRotte, dsAmazon } from "@/domain/fatture/fatturato";
import { meseSpostato } from "@/lib/mesi";
import { RottaClient, type FattRotte } from "./RottaClient";
import { compatta } from "./compatta";

export const dynamic = "force-dynamic";
export const metadata = { title: "Costo per rotta — FleetDSP" };

/**
 * Fatturato e rotte fatturate per «AAAA-MM|DS» dei mesi di lavoro della pagina: imponibile (avere) delle righe di fattura
 * Amazon e rotte con `contaRotte` (stessa regola di Fatturato e Cruscotto), mese dal giorno di servizio come nel Cruscotto.
 */
async function fatturatoERotte(mesi: string[]): Promise<FattRotte> {
  if (!mesi.length) return {};
  const ord = [...mesi].sort();
  const righe = await db.amazonInvoiceLine.groupBy({ by: ["ds", "data", "classe"], where: { data: { gte: new Date(`${ord[0]}-01T00:00:00Z`), lt: new Date(`${meseSpostato(ord.at(-1)!, 1)}-01T00:00:00Z`) } }, _sum: { avere: true, quantita: true } }).catch(() => []);
  const per = new Map<string, { fatturato: number; righe: { ds: string; classe: string; quantita: number; data: string }[] }>();
  for (const r of righe) {
    const ds = dsAmazon(r.ds), data = r.data.toISOString().slice(0, 10), k = `${data.slice(0, 7)}|${ds}`;
    const x = per.get(k) ?? per.set(k, { fatturato: 0, righe: [] }).get(k)!;
    x.fatturato += Number(r._sum.avere ?? 0);
    x.righe.push({ ds, classe: r.classe, quantita: r._sum.quantita ?? 0, data });
  }
  // solo i mesi fatturati fino alla fine (src/lib/fatture/ricaviMese.ts): in un mese aperto la percentuale sarebbe gonfiata
  const completi = new Set((await ricaviPerDsMese([...new Set(ord.map((m) => Number(m.slice(0, 4))))]).catch(() => ({ completi: [] as string[] }))).completi);
  return Object.fromEntries([...per].filter(([k]) => completi.has(k)).map(([k, x]) => [k, { fatturato: Math.round(x.fatturato * 100) / 100, rotte: contaRotte(x.righe) }]));
}

/** Costo di ogni driver SIC per rotta fatta: costo pieno del mese (payroll) ÷ rotte (calendario del LUL). Solo il super admin. */
export default async function PersonaleRottaPage() {
  await requireSuperAdmin();
  const d = await caricaCostoPerRotta();
  const fatt = await fatturatoERotte(d.mesi);
  return (
    <div className="flex flex-col gap-5">
      <SchedeCosti />
      <PageHeader eyebrow="Soldi · Costo del personale" title="Costo per rotta"
        subtitle="Quanto ci costa ogni driver SIC per ogni rotta che fa davvero: costo pieno del mese (payroll) diviso le rotte del calendario delle buste. Le assenze non abbassano il costo quanto abbassano le rotte. La vedi solo tu." />
      {/* le righe vanno al browser in forma compatta (compatta.ts): stessi dati, un sesto del peso */}
      <RottaClient compatte={compatta(d.righe)} mesi={d.mesi} mesiPayroll={d.mesiPayroll} mesiBuste={d.mesiBuste} esclusi={d.esclusi} fatt={fatt} />
    </div>
  );
}
