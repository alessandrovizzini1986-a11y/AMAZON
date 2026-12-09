import "server-only";
import { db } from "@/lib/db";
import { avvisiDovuti, chiaveAvviso, testoAvviso, type ScadenzaMezzo, type TipoScadenza } from "@/domain/flotta/scadenze";

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

/** Bollo, revisione e assicurazione dei mezzi non dismessi che hanno la data (oggi solo i mezzi di proprietà hanno bollo e assicurazione). */
export async function scadenzeMezzi(): Promise<ScadenzaMezzo[]> {
  const v = await db.vehicle.findMany({
    where: { stato: { not: "DISMESSO" }, OR: [{ scadenzaBollo: { not: null } }, { scadenzaAssicurazione: { not: null } }, { prossimaRevisione: { not: null }, proprieta: true }] },
    select: { id: true, targa: true, proprieta: true, scadenzaBollo: true, scadenzaAssicurazione: true, prossimaRevisione: true, station: { select: { code: true } } },
  });
  return v.flatMap((x) => ([["BOLLO", x.scadenzaBollo], ["REVISIONE", x.proprieta ? x.prossimaRevisione : null], ["ASSICURAZIONE", x.scadenzaAssicurazione]] as [TipoScadenza, Date | null][])
    .filter(([, d]) => d).map(([tipo, d]) => ({ vehicleId: x.id, targa: x.targa, station: x.station.code, tipo, scadenza: iso(d)! })));
}

/** Lavoro notturno: manda ai super admin gli avvisi di scadenza raggiunti (30, 14, 7, 1 giorni prima e alla scadenza), una volta sola per soglia. */
export async function avvisaScadenzeMezzi(ora = new Date()): Promise<number> {
  const oggi = ora.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const scad = await scadenzeMezzi();
  if (!scad.length) return 0;
  const fatti = await db.avvisoScadenzaMezzo.findMany({ where: { vehicleId: { in: [...new Set(scad.map((s) => s.vehicleId))] } }, select: { vehicleId: true, tipo: true, scadenza: true, soglia: true } });
  const gia = new Set(fatti.map((f) => chiaveAvviso({ vehicleId: f.vehicleId, tipo: f.tipo as TipoScadenza, scadenza: iso(f.scadenza)! }, f.soglia)));
  const dovuti = avvisiDovuti(oggi, scad, gia);
  if (!dovuti.length) return 0;
  const capi = await db.user.findMany({ where: { superAdmin: true, active: true }, select: { id: true } });
  await db.$transaction([
    db.notificaUtente.createMany({ data: dovuti.flatMap((a) => capi.map((c) => ({ userId: c.id, titolo: a.giorni < 0 ? `Scaduto: ${testoAvviso(a).split(" di ")[0].toLowerCase()} di ${a.targa}` : `Scadenza: ${testoAvviso(a).split(" di ")[0].toLowerCase()} di ${a.targa}`, testo: testoAvviso(a), href: `/vehicles/${a.vehicleId}`, etichetta: "Apri il mezzo", creataDa: "Scadenze dei mezzi" }))) }),
    db.avvisoScadenzaMezzo.createMany({ data: dovuti.map((a) => ({ vehicleId: a.vehicleId, tipo: a.tipo, scadenza: new Date(`${a.scadenza}T00:00:00Z`), soglia: a.soglia })), skipDuplicates: true }),
  ]);
  return dovuti.length;
}
