"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ORDINE_STATI, type Stato } from "@/domain/carburante/riconciliazione";
import { bloccato } from "@/components/navModel";
import { datiRiconciliazioneTenuti, svuotaIncrocioCarburante } from "@/lib/carburante/riconciliazione";
import { GRUPPI_NASCOSTI, isMeseValido, type GruppoNascosto } from "@/lib/carburante/filtro";
import { CHIAVE_GUIDA, MOTIVI_GIUSTIFICA, MOTIVO_CON_NOTA, rigaVista, type MotivoGiustifica, type RigaVista } from "./testi";

// un file "use server" esporta solo funzioni async: le costanti stanno in testi.ts
const PAGINA = "/telematica/carburante";

const numero = z.number().finite().nullable();
const Giustifica = z.object({
  chiave: z.string().trim().min(3).max(300),
  mese: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  motivo: z.enum(MOTIVI_GIUSTIFICA),
  nota: z.string().trim().max(500).optional().nullable(),
  // stato e numeri della riga al momento dell'archiviazione: se poi la riga peggiora, torna tra quelle da guardare
  stato: z.enum(ORDINE_STATI as [Stato, ...Stato[]]),
  deltaLitri: numero,
  euro: numero,
}).refine((x) => x.motivo !== MOTIVO_CON_NOTA || !!x.nota, { message: "Con «Altro» la nota è obbligatoria.", path: ["nota"] });

/** Segna una riga dell'incrocio Q8 / telematica come verificata: sparisce dall'elenco e dai conteggi. Solo ADMIN. */
export async function giustifica(input: { chiave: string; mese: string; motivo: MotivoGiustifica; nota?: string | null; stato: Stato; deltaLitri: number | null; euro: number | null }) {
  const user = await requireRole("ADMIN");
  const x = Giustifica.parse(input);
  const nota = x.nota ? x.nota : null;
  const dati = { mese: x.mese, motivo: x.motivo, nota, stato: x.stato, deltaLitri: x.deltaLitri, euro: x.euro, creatoDa: user.name };
  await db.carburanteGiustifica.upsert({
    where: { chiave: x.chiave },
    create: { chiave: x.chiave, ...dati },
    update: { ...dati, creatoIl: new Date() },
  });
  await audit({ userId: user.id, action: "carburante.giustifica", entity: "CarburanteGiustifica", entityId: x.chiave, meta: { mese: x.mese, motivo: x.motivo, conNota: !!nota, stato: x.stato } });
  svuotaIncrocioCarburante(x.mese);
  revalidatePath(PAGINA);
}

/** Toglie la giustificazione: la riga torna tra quelle da guardare. Solo ADMIN. */
export async function riapri(chiave: string) {
  const user = await requireRole("ADMIN");
  const k = z.string().trim().min(3).max(300).parse(chiave);
  const tolte = await db.carburanteGiustifica.deleteMany({ where: { chiave: k } });
  await audit({ userId: user.id, action: "carburante.riapri", entity: "CarburanteGiustifica", entityId: k, meta: { tolte: tolte.count } });
  // il mese della riga non lo sappiamo qui: si svuota la cache di tutti i mesi
  svuotaIncrocioCarburante();
  revalidatePath(PAGINA);
}

/**
 * Righe di un gruppo nascosto all'apertura (regolari o non verificabili) del mese, per quando si accende l'interruttore:
 * vengono dalla stessa cache dell'incrocio della pagina, quindi non si rifà il calcolo. Solo ADMIN con la pagina abilitata.
 */
export async function righeNascoste(mese: string, gruppo: GruppoNascosto): Promise<RigaVista[]> {
  const user = await requireRole("ADMIN");
  if (bloccato(PAGINA, user.nascosti ?? [])) throw new Error("Questa pagina non è tra quelle che puoi aprire.");
  if (!isMeseValido(mese)) throw new Error("Mese non valido.");
  const g = z.enum(GRUPPI_NASCOSTI).parse(gruppo);
  const dati = await datiRiconciliazioneTenuti(mese);
  return dati.righe.filter((r) => r.stato === g).map(rigaVista);
}

/** Guida della pagina vista fino in fondo o saltata: non riparte più da sola per questo utente. */
export async function segnaGuida(esito: "completato" | "saltato") {
  const user = await requireRole("ADMIN");
  const e = esito === "completato" ? "completato" : "saltato";
  await db.tourVisto.upsert({
    where: { userId_chiave: { userId: user.id, chiave: CHIAVE_GUIDA } },
    create: { userId: user.id, chiave: CHIAVE_GUIDA, esito: e },
    update: { esito: e, il: new Date() },
  });
}
