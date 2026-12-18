import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { controllaAreaC } from "@/domain/telepass/areaC";
import { CaricaAreaC, ControlloScarico } from "./AreaCClient";
import { AccessiMese, SintesiAreaC, type MeseAreaC } from "./AccessiMese";
import { ricaviPerDsMese, ricavoMese } from "@/lib/fatture/ricaviMese";

export const dynamic = "force-dynamic";
export const metadata = { title: "Area C — FleetDSP" };

export default async function AreaCPage() {
  const user = await requireUser();
  const [righe, mezzi, dispositivi] = await Promise.all([
    db.telepassAreaC.findMany().catch(() => []),
    db.vehicle.findMany({ select: { targa: true, stato: true, leasingCompany: true, contrattoDataFine: true, station: { select: { code: true } } } }),
    db.telepassDispositivo.findMany({ select: { codice: true, station: true } }).catch(() => []),
  ]);
  const controllo = righe.length
    ? controllaAreaC(righe, mezzi.map((m) => ({ targa: m.targa, stato: m.stato, station: m.station.code, noleggiatore: m.leasingCompany, fineContratto: m.contrattoDataFine ? m.contrattoDataFine.toISOString().slice(0, 10) : null })), Object.fromEntries(dispositivi.map((d) => [d.codice, d.station])))
    : null;
  // accessi Area C salvati con le elaborazioni Telepass: mese per mese e le targhe che entrano di più
  const [perMese, perMeseTarga, corretti, perTarga] = await Promise.all([
    db.telepassAreaCAccesso.groupBy({ by: ["mese"], _count: { idTransazione: true }, _sum: { importo: true }, orderBy: { mese: "asc" } }).catch(() => []),
    db.telepassAreaCAccesso.groupBy({ by: ["mese", "targa"] }).catch(() => []),
    db.telepassAreaCAccesso.groupBy({ by: ["mese"], where: { importoFile: { not: null } }, _count: { idTransazione: true } }).catch(() => []),
    db.telepassAreaCAccesso.groupBy({ by: ["targa"], _count: { idTransazione: true }, _sum: { importo: true }, orderBy: { _count: { idTransazione: "desc" } }, take: 10 }).catch(() => []),
  ]);
  const anni = [...new Set(perMese.map((m) => Number(m.mese.slice(0, 4))))];
  const ricavi = anni.length ? await ricaviPerDsMese(anni).catch(() => null) : null;
  const mesiAreaC: MeseAreaC[] = perMese.map((m) => ({
    mese: m.mese, accessi: m._count.idTransazione, euro: Number(m._sum.importo ?? 0), targhe: perMeseTarga.filter((x) => x.mese === m.mese).length,
    corretti: corretti.find((x) => x.mese === m.mese)?._count.idTransazione ?? 0, fatturato: ricavi ? ricavoMese(ricavi, m.mese, "DLO4") : null,
  }));
  const ultimo = righe.length ? righe.reduce((a, b) => (a.caricatoIl > b.caricatoIl ? a : b)) : null;
  const targhe = perTarga.map((t) => ({ targa: t.targa, accessi: t._count.idTransazione, euro: Number(t._sum.importo ?? 0) }));
  const canEdit = can(user, "telepass.anagrafiche");
  return (
    <div>
      <PageHeader
        eyebrow="Soldi · Telepass, fuel card e Area C"
        title="Area C"
        subtitle="Quante volte entriamo nell'Area C di Milano, quanto costa e quali targhe sono da sistemare sul portale Telepass."
      />
      <div className="flex flex-col gap-6">
        <SintesiAreaC puoCaricare={canEdit} mesi={mesiAreaC} targhe={targhe} scarico={controllo && ultimo ? { daSistemare: controllo.voci.length, aPosto: controllo.inFlottaAttive, il: ultimo.caricatoIl.toISOString() } : null} />
        <AccessiMese mesi={mesiAreaC} targhe={targhe} />
        <ControlloScarico canEdit={canEdit} controllo={controllo} ultimo={ultimo ? { nomeFile: ultimo.nomeFile, da: ultimo.caricatoDa, il: ultimo.caricatoIl.toISOString() } : null} />
        {canEdit && <CaricaAreaC />}
      </div>
    </div>
  );
}
