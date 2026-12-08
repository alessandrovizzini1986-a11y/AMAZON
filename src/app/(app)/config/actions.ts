"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { audit } from "@/lib/audit";

export async function updateConfigAction(key: string, formData: FormData) {
  const user = await requireUser();
  assertCan(user, "config.manage");

  const row = await db.appConfig.findUniqueOrThrow({ where: { key } });
  const value = String(formData.get("value") ?? "").trim();

  // validazione per tipo dichiarato
  // un valore sbagliato torna alla pagina con un messaggio, non alla pagina di errore
  const errore = (msg: string) => redirect(`/config?errore=${encodeURIComponent(msg)}&chiave=${encodeURIComponent(key)}`);
  if (row.type === "number" && (value === "" || Number.isNaN(Number(value)))) {
    errore(`"${value}" non è un numero valido`);
  }
  if (row.type === "number[]") {
    let ok = false;
    try {
      const arr = JSON.parse(value);
      ok = Array.isArray(arr) && !arr.some((n) => typeof n !== "number");
    } catch { ok = false; }
    if (!ok) errore(`"${value}" non è un elenco di numeri valido (es. [30,15,7])`);
  }

  await db.appConfig.update({ where: { key }, data: { value, updatedById: user.id } });
  await audit({
    userId: user.id,
    action: "config.update",
    entity: "AppConfig",
    entityId: key,
    meta: { before: row.value, after: value },
  });
  revalidatePath("/config");
  redirect(`/config?salvato=${encodeURIComponent(key)}`);
}
