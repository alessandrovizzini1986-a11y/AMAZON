"use server";

import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { leggiTarghe, type RigaRiconsegna, type StatoRiconsegna } from "@/domain/flotta/riconsegne";
import { pianoRiconsegne } from "@/lib/flotta/riconsegne";

// Ogni azione restituisce il piano riletto dal database: la pagina lo mostra subito (vedi ./Modulo.tsx e ./Vista.tsx).
const riletto = async () => (await pianoRiconsegne()).righe;
const STATI: StatoRiconsegna[] = ["DA_FARE", "FATTO", "PROBLEMA"];

/** L'esito di una riga del piano: restituiti (tutti o solo alcuni), problema, o di nuovo da fare. Anche le targhe. */
export async function segnaRiconsegna(fd: FormData): Promise<RigaRiconsegna[]> {
  const user = await requireUser();
  assertCan(user, "vehicle.manage");
  const id = String(fd.get("id") ?? ""), stato = String(fd.get("stato") ?? "") as StatoRiconsegna;
  const riga = await db.riconsegnaPrevista.findUnique({ where: { id } });
  if (!riga || !STATI.includes(stato)) return riletto();
  const n = Number(fd.get("fatti")), fatti = stato === "DA_FARE" ? null : Number.isFinite(n) && String(fd.get("fatti") ?? "") !== "" ? Math.max(0, Math.min(riga.quantita, Math.round(n))) : null;
  const nota = String(fd.get("nota") ?? "").trim().slice(0, 300) || null;
  const { targhe } = leggiTarghe(String(fd.get("targhe") ?? ""));
  await db.riconsegnaPrevista.update({ where: { id }, data: { stato, fatti, esitoNota: stato === "DA_FARE" ? null : nota, targhe: targhe.slice(0, 40), esitoDa: stato === "DA_FARE" ? null : user.name, esitoIl: stato === "DA_FARE" ? null : new Date() } });
  await audit({ userId: user.id, action: "riconsegna.esito", entity: "RiconsegnaPrevista", entityId: id, meta: { giorno: riga.giorno, station: riga.station, noleggiatore: riga.noleggiatore, quantita: riga.quantita, stato, fatti, targhe: targhe.length } });
  return riletto();
}

/** Tutto il giorno confermato in un colpo: le righe ancora da fare diventano «restituiti tutti». Le altre non si toccano. */
export async function segnaGiorno(fd: FormData): Promise<RigaRiconsegna[]> {
  const user = await requireUser();
  assertCan(user, "vehicle.manage");
  const giorno = String(fd.get("giorno") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(giorno)) return riletto();
  const righe = await db.riconsegnaPrevista.findMany({ where: { giorno, stato: "DA_FARE" }, select: { id: true } });
  for (const r of righe) await db.riconsegnaPrevista.update({ where: { id: r.id }, data: { stato: "FATTO", fatti: null, esitoDa: user.name, esitoIl: new Date() } });
  await audit({ userId: user.id, action: "riconsegna.giorno", entity: "RiconsegnaPrevista", meta: { giorno, righe: righe.length } });
  return riletto();
}
