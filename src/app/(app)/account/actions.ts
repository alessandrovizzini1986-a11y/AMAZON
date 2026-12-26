"use server";

import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { requireUser, hashPassword } from "@/lib/auth";
import { audit } from "@/lib/audit";

export type ChangePasswordState = { error?: string; success?: string; /** era un cambio obbligato: adesso si entra nel sito */ entra?: boolean };

export async function changeMyPasswordAction(
  _prev: ChangePasswordState | undefined,
  formData: FormData
): Promise<ChangePasswordState> {
  const user = await requireUser();
  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (newPassword.length < 8) return { error: "La nuova password deve avere almeno 8 caratteri." };
  if (newPassword !== confirmPassword) return { error: "Le due password nuove non sono uguali: riscrivile." };

  const dbUser = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  const ok = await bcrypt.compare(currentPassword, dbUser.passwordHash);
  if (!ok) return { error: "La password di adesso non è giusta: riscrivila." };
  // una password data da altri va cambiata davvero: la stessa non vale
  if (newPassword === currentPassword) return { error: "La nuova password deve essere diversa da quella di adesso." };

  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(newPassword), deveCambiarePassword: false } });
  await audit({ userId: user.id, action: "user.changePassword", entity: "User", entityId: user.id, meta: dbUser.deveCambiarePassword ? { primoAccesso: true } : undefined });
  // era un cambio obbligato: `entra` dice al modulo di aprire il sito da capo. Non un redirect da qui: nella stessa
  // richiesta requireUser ha già letto «deve cambiare la password» e rimanderebbe a questa pagina
  return { success: "Salvato ✓ La password nuova vale da adesso.", entra: dbUser.deveCambiarePassword };
}
