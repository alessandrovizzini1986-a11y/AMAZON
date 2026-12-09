import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { costoPerRotta } from "@/domain/personale/costoRotta";
import { RottaClient } from "./RottaClient";
import { compatta } from "./compatta";

export const dynamic = "force-dynamic";
export const metadata = { title: "Costo per rotta — FleetDSP" };

/** Costo di ogni driver SIC per rotta fatta: costo pieno del mese (payroll) ÷ rotte (calendario del LUL). Solo il super admin. */
export default async function PersonaleRottaPage() {
  await requireSuperAdmin();
  // mansione e part-time: per ogni persona l'ultima versione dell'organico in cui compare, così chi è uscito
  // non diventa un driver a tempo pieno nei mesi passati
  const organico = async () => {
    const tutte = await db.organicoPersona.findMany({ orderBy: { versione: "desc" }, select: { matricola: true, mansione: true, pctPt: true } });
    const viste = new Set<string>();
    return tutte.filter((o) => (viste.has(o.matricola) ? false : (viste.add(o.matricola), true)));
  };
  const [pay, buste, lavoro, assenze, anagrafica] = await Promise.all([
    db.payrollRiga.groupBy({ by: ["mesePaga", "matr", "dipe", "station", "componente"], _sum: { importo: true } }),
    db.bustaCostoPersona.findMany({ where: { gruppo: "SIC", station: { not: "GLS" } }, select: { meseBusta: true, station: true, codice: true, nome: true, categorie: true, tfr: true } }),
    db.bustaLavoroPersona.findMany({ where: { gruppo: "SIC" }, select: { meseLavoro: true, codice: true, oreOrdinarie: true, ggFerie: true, oreRol: true, oreExf: true } }),
    db.personaleAssenzaPersona.findMany({ where: { gruppo: "SIC" }, select: { mese: true, codice: true, ggLavorati: true, ggMalattia: true, ggInfortunio: true, ggAltre: true } }),
    organico(),
  ]);
  const d = costoPerRotta({
    payroll: pay.map((r) => ({ mesePaga: r.mesePaga, matr: r.matr, dipe: r.dipe, station: r.station, componente: r.componente, importo: Number(r._sum.importo ?? 0) })),
    buste: buste.map((b) => ({ ...b, categorie: (b.categorie ?? {}) as Record<string, number> })),
    lavoro, assenze, anagrafica,
  });
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Soldi" title="Costo per rotta"
        subtitle="Quanto ci costa ogni driver SIC per ogni rotta che fa davvero: costo pieno del mese (payroll) diviso le rotte del calendario delle buste. Le assenze non abbassano il costo quanto abbassano le rotte. La vedi solo tu." />
      {/* le righe vanno al browser in forma compatta (compatta.ts): stessi dati, un sesto del peso */}
      <RottaClient compatte={compatta(d.righe)} mesi={d.mesi} mesiPayroll={d.mesiPayroll} mesiBuste={d.mesiBuste} esclusi={d.esclusi} />
    </div>
  );
}
