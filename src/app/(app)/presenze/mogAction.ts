"use server";

import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { datiMog } from "../costi/dati";

/** Dati MOG (contratti e variazioni) letti solo quando si esegue il controllo, e solo per chi può eseguirlo. */
export async function caricaMog() {
  const user = await requireUser();
  assertCan(user, "presenze.run");
  return datiMog();
}
