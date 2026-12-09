import "server-only";
import { db } from "@/lib/db";
import { costoPerRotta } from "@/domain/personale/costoRotta";

/** Costo per rotta di ogni driver SIC (payroll, o buste × coefficiente): lo usano la pagina Costo per rotta e il Costo per pacco. */
export async function caricaCostoPerRotta() {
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
  return costoPerRotta({
    payroll: pay.map((r) => ({ mesePaga: r.mesePaga, matr: r.matr, dipe: r.dipe, station: r.station, componente: r.componente, importo: Number(r._sum.importo ?? 0) })),
    buste: buste.map((b) => ({ ...b, categorie: (b.categorie ?? {}) as Record<string, number> })),
    lavoro, assenze, anagrafica,
  });
}
