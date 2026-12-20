"use server";

import { audit } from "@/lib/audit";
import { requireGiro } from "@/lib/portale-sync/server";

/**
 * L'app Android «FleetDSP Giro» dice al sito a che punto è (titolare 20/12/2026: «il processo deve essere guidato, e
 * non andare avanti se non eseguito»): la pagina «Il giro dal telefono» apre il passo dopo solo quando quello prima è
 * avvenuto davvero. "aperta" = l'app ha aperto la finestra del giro e chi la usa è entrato nel sito; "giro" = un giro
 * fatto dall'app è arrivato in fondo. Solo due righe nel registro: nessun dato del telefono.
 */
export async function registraApp(passo: "aperta" | "giro"): Promise<void> {
  const utente = await requireGiro();
  if (passo !== "aperta" && passo !== "giro") return;
  await audit({ userId: utente.id, action: `app.android.${passo}`, entity: "AppAndroid", entityId: "apk" });
}
