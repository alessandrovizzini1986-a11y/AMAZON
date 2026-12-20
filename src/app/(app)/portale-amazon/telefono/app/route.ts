import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { requireGiro } from "@/lib/portale-sync/server";

export const dynamic = "force-dynamic";

/**
 * Il file dell'app Android «FleetDSP Giro» (titolare 20/12/2026). Lo scarica solo chi può fare il giro; il file sta nel
 * database (riga "apk" di AppAndroid) e lo carica la sessione dopo averlo costruito: vedi android/giro/LEGGIMI.md.
 * Da qui esce solo l'app: la chiave della firma (riga "chiave") non la legge nessuna pagina.
 */
export async function GET() {
  const utente = await requireGiro();
  const app = await db.appAndroid.findUnique({ where: { id: "apk" } });
  if (!app) return new NextResponse("L'app non è ancora stata caricata nel sito.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  await audit({ userId: utente.id, action: "app.android.scaricata", entity: "AppAndroid", entityId: "apk", meta: { versione: app.versione, nome: app.nome } });
  return new NextResponse(new Uint8Array(app.dati), {
    headers: {
      "content-type": "application/vnd.android.package-archive",
      "content-disposition": `attachment; filename="FleetDSP-Giro-${app.versione}.apk"`,
      "content-length": String(app.dati.length),
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
