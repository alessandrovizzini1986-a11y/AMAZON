import { SchedeCosti } from "../costi/schede";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { parametriAlla, SIC_MOLT_ONERI_RISERVA } from "@/domain/costi/parametri";
import { costoMalattia } from "@/domain/personale/malattiaCosto";
import { parametri, payrollPerStation } from "../costi/dati";
import { MalattiaClient } from "./MalattiaClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Costo della malattia — FleetDSP" };

/** Costo della malattia a carico dell'azienda per persona (SIC), dal report payroll. Solo il super admin. */
export default async function PersonaleMalattiaPage() {
  await requireSuperAdmin();
  const oggi = new Date().toISOString().slice(0, 10);
  const [righe, assenze, par] = await Promise.all([
    db.payrollRiga.findMany({
      where: { OR: [{ componente: "CARENZA_INTEGR" }, { descrizione: { startsWith: "Integr.ricovero" } }, { descrizione: { in: ["Assenza per malattia", "Assenza malattia"] } }] },
      select: { mesePaga: true, matr: true, dipe: true, station: true, descrizione: true, componente: true, importo: true },
    }),
    db.personaleAssenzaPersona.findMany({ where: { gruppo: "SIC" }, select: { mese: true, codice: true, ggMalattia: true, eventiMalattia: true } }),
    parametri(),
  ]);
  const molt = parametriAlla(par.map((p) => ({ chiave: p.chiave, validaDal: p.validaDal, valore: p.valore })), oggi).SIC_MOLT_ONERI ?? SIC_MOLT_ONERI_RISERVA;
  const dati = costoMalattia(righe.map((r) => ({ ...r, importo: Number(r.importo) })), assenze, molt);
  // costo del personale Amazon degli stessi payroll, per station (stessa funzione del Consuntivo): la base delle percentuali
  const costoPersonale = Object.fromEntries(await Promise.all(dati.perMese.map(async (m) => {
    const p = await payrollPerStation(m.mesePaga);
    return [m.mesePaga, Object.fromEntries(Object.entries(p).map(([st, x]) => [st, x.TOTALE]))] as const;
  })));
  return (
    <div className="flex flex-col gap-5">
      <SchedeCosti />
      <PageHeader eyebrow="Soldi · Costo del personale" title="Costo della malattia"
        subtitle="Quanto costa all'azienda la malattia dei SIC, persona per persona, dal report payroll: carenza (i primi 3 giorni di ogni evento, al 100%) e integrazione. Chi costa di più non è chi ha più giorni, ma chi ha più eventi. La vedi solo tu." />
      <MalattiaClient {...dati} molt={molt} costoPersonale={costoPersonale} />
    </div>
  );
}
