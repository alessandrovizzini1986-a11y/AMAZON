"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { calcolaStorico, type DatiStorico } from "./dati";
import { comprimi, type PuntiCompatti } from "./compatta";

/**
 * Tutto lo storico (tutte le versioni e tutte le settimane): la pagina parte con le settimane recenti e chiede il resto
 * solo quando serve (periodi più lunghi, settimane indietro, Excel). Stessi conti della pagina.
 */
export async function storicoCompleto(n: number, oggi: string): Promise<{ punti: PuntiCompatti; reale: DatiStorico["reale"] }> {
  const user = await requireUser();
  assertCan(user, "forecast.view");
  const nn = Math.min(12, Math.max(1, Number(n) || 5));
  const giorno = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(oggi);
  const d = await calcolaStorico(nn, giorno);
  return { punti: comprimi(d.punti), reale: d.reale };
}
