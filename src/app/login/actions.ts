"use server";

import { redirect } from "next/navigation";
import { destroySession, getSession } from "@/lib/auth";
import { audit } from "@/lib/audit";

// L'accesso non è più una server action: sta in ./accedi/route.ts, a un indirizzo che non cambia con le pubblicazioni.

export async function logoutAction() {
  const session = await getSession();
  if (session) {
    await audit({ userId: session.id, action: "auth.logout", entity: "User", entityId: session.id });
  }
  await destroySession();
  redirect("/login");
}
