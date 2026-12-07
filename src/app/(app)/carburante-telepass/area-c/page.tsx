import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { controllaAreaC } from "@/domain/telepass/areaC";
import { AreaCClient } from "./AreaCClient";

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
  const ultimo = righe.length ? righe.reduce((a, b) => (a.caricatoIl > b.caricatoIl ? a : b)) : null;
  return (
    <div>
      <PageHeader
        eyebrow="Soldi · Carburante e Telepass"
        title="Area C"
        subtitle="Confronta lo scarico del portale Telepass con la flotta del sito: targhe restituite che hanno ancora l'Area C attiva e mezzi che entrano a Milano senza attivazione."
      />
      <AreaCClient canEdit={can(user, "telepass.anagrafiche")} controllo={controllo} ultimo={ultimo ? { nomeFile: ultimo.nomeFile, da: ultimo.caricatoDa, il: ultimo.caricatoIl.toISOString() } : null} />
    </div>
  );
}
