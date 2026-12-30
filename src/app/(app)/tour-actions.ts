"use server";

import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { chiaveTour, haTour } from "@/content/tour";
import { chiaveNovita } from "@/content/novita";
import { CHIAVE_TOUR_GASOLIO } from "@/content/tourGasolio";
import { apreTessere } from "@/domain/carburante/accesso";
import { CHIAVE_TOUR_PROPOSTA } from "@/content/tourProposta";
import { CHIAVE_TOUR_OPERATIONS } from "@/content/tourOperations";

/** Segna il tour di benvenuto come fatto (o come "non mostrarlo più") per l'utente e il suo ruolo. */
export async function segnaTour(esito: "completato" | "saltato", variante: "benvenuto" | "novita" | "operations" | "gasolio" | "proposta" = "benvenuto") {
  const user = await requireUser();
  // gli operations hanno il loro giro (src/content/tourOperations.ts), segnato con la sua chiave
  const operations = variante === "operations" && user.role === "OPERATIONS";
  const gasolio = variante === "gasolio" && apreTessere(user);
  const proposta = variante === "proposta" && !!user.proposta;
  if (!operations && !gasolio && !proposta && !haTour(user.role)) return;
  const e = esito === "completato" ? "completato" : "saltato";
  // il giro delle novità si segna a parte: chi lo finisce non rivede il benvenuto, e viceversa
  const chiave = proposta ? CHIAVE_TOUR_PROPOSTA : gasolio ? CHIAVE_TOUR_GASOLIO : operations ? CHIAVE_TOUR_OPERATIONS : variante === "novita" ? chiaveNovita() : chiaveTour(user.role);
  await db.tourVisto.upsert({ where: { userId_chiave: { userId: user.id, chiave } }, create: { userId: user.id, chiave, esito: e }, update: { esito: e, il: new Date() } });
}
