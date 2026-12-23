import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { MappaClient } from "./MappaClient";
import { db } from "@/lib/db";
import { STATI_FUORI_FLOTTA } from "@/domain/flotta/stati";

export const dynamic = "force-dynamic";

export default async function MappaPage({ searchParams }: { searchParams: Promise<{ station?: string }> }) {
  const user = await requireRole("ADMIN");
  // ?station=DER1 (dal widget del telefono): la mappa si apre già filtrata
  const chiesta = (await searchParams).station ?? "";
  // la flotta (senza dismessi e sostitutivi, come i canoni): serve a dire in testa quanti mezzi la mappa vede davvero
  const flotta = await db.vehicle.findMany({ where: { stato: { notIn: [...STATI_FUORI_FLOTTA] } }, select: { targa: true, station: { select: { code: true } } } }).catch(() => []);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader eyebrow="Mezzi · Telematica" title="Mappa dei furgoni" subtitle="Dove sono adesso i mezzi di Targa Telematics e FlottaWeb. Si aggiorna da sola ogni minuto." />
      <MappaClient superAdmin={!!user.superAdmin} iniziale={/^[A-Z0-9]{2,6}$/.test(chiesta) ? chiesta : "TUTTE"} flotta={flotta.map((v) => ({ targa: v.targa.toUpperCase(), station: v.station.code }))} />
    </div>
  );
}
