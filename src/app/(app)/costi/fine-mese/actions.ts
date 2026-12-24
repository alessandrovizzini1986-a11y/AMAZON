"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { datiCalcolo, ztlDelSito } from "./dati";

const Input = z.object({
  mese: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  anagrafica: z.string().max(20).nullable(),
  mog: z.string().max(40).nullable(),
});

/** Dati per «Calcola costi» (anagrafica CDL, contratti MOG, foglio F.O.): letti al clic. Stesso permesso della pagina. */
export async function datiCalcoloFineMese(input: { mese: string; anagrafica: string | null; mog: string | null }) {
  const user = await requireUser();
  assertCan(user, "costi.view");
  const x = Input.parse(input);
  return datiCalcolo(x.mese, x.anagrafica, x.mog);
}

/** I permessi ZTL del mese salvati sul sito, riletti quando si torna da Telepass del mese dopo aver caricato il file. */
export async function ztlSalvatoMese(mese: string) {
  const user = await requireUser();
  assertCan(user, "costi.view");
  return ztlDelSito(Input.shape.mese.parse(mese));
}
