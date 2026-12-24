import { requireSuperAdmin } from "@/lib/auth";
import { datiRiunione } from "@/lib/riunione";
import { Riunione } from "./Riunione";

export const dynamic = "force-dynamic";
// a freddo rifà previsione, forecast e panoramica: gli si dà tempo; poi resta in cache finché i dati non cambiano
export const maxDuration = 60;
export const metadata = { title: "Numeri per la riunione — FleetDSP" };

/**
 * La riunione di ogni settimana, in una pagina sola (titolare 24/12/2026). Solo super admin: ci sono euro, persone e GLS.
 * Regole in src/domain/riunione.ts, letture in src/lib/riunione.ts, frasi in sintesi.ts.
 */
export default async function RiunionePage({ searchParams }: { searchParams: Promise<{ cliente?: string; ds?: string }> }) {
  await requireSuperAdmin();
  const [q, dati] = await Promise.all([searchParams, datiRiunione()]);
  return <Riunione dati={dati} cliente={q.cliente === "gls" ? "GLS" : "AMAZON"} ds={q.ds && dati.flotta.some((f) => f.ds === q.ds) ? q.ds : null} />;
}
