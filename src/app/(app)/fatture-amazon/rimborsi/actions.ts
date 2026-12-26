"use server";

import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { stationUtente } from "../dati";
import { caricaRimborsi } from "./dati";

/**
 * Dati dell'Excel dei rimborsi, letti al clic e non al caricamento della pagina
 * (prima viaggiavano nella pagina tutte le righe di fattura dell'anno).
 * Stessi conti della pagina: recap di tutti i mesi, righe di fattura dell'anno. Il carburante per settimana sta in Gasolio: spesa e rimborso → Settimane.
 */
export async function datiExcelRimborsi(anno: number) {
  const user = await requireUser();
  assertCan(user, "fatturato.view");
  if (!Number.isInteger(anno) || anno < 2000 || anno > 2100) throw new Error("L'anno non è giusto.");
  const solo = await stationUtente(user);
  const { tutti, righeAnno } = await caricaRimborsi(solo, `${anno}-01`);
  return { righe: righeAnno, recap: tutti };
}
