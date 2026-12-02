"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";

/** "Ho letto": l'avviso non compare più. Ognuno chiude solo i propri. */
export async function segnaLetta(id: string): Promise<void> {
  const user = await requireUser();
  await db.notificaUtente.updateMany({ where: { id, userId: user.id, lettaIl: null }, data: { lettaIl: new Date() } });
  revalidatePath("/", "layout");
}
