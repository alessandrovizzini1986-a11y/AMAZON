"use server";

import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { datiMog } from "../costi/dati";
import { giorniAdecco } from "@/lib/personale/oreAdecco";

/** Dati MOG (contratti e variazioni) letti solo quando si esegue il controllo, e solo per chi può eseguirlo. */
export async function caricaMog() {
  const user = await requireUser();
  assertCan(user, "presenze.run");
  return datiMog();
}

/** Ore pagate da Adecco giorno per giorno, per il confronto con il tracking di Fine mese. */
export async function caricaOreAdecco(mese: string, stations: string[]) {
  const user = await requireUser();
  assertCan(user, "presenze.run");
  if (!/^\d{4}-\d{2}$/.test(mese)) throw new Error("mese non valido");
  return giorniAdecco(mese, stations.filter((s) => /^[A-Z0-9]{3,4}$/.test(s)).slice(0, 20));
}
