"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import crypto from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser, requireSuperAdmin, hashPassword, type SessionUser } from "@/lib/auth";
import { nascostiDaSalvare } from "@/components/navModel";
import { assertCan } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { stationsOperations } from "@/domain/presenze/operations";
import { eRuoloGls } from "@/domain/ruoli";

const ROLES = ["ADMIN", "RESP_MEZZI", "DRIVER", "CONTROLLO", "STAGISTA", "COMPLIANCE", "OPERATIONS", "GLS_PENALI", "GLS_COMPLETO"] as const;

const userSchema = z.object({
  email: z.string().email().transform((v) => v.toLowerCase().trim()),
  firstName: z.string().min(2),
  lastName: z.string().min(2),
  role: z.enum(ROLES),
  stationId: z.string().optional(),
  licenseNo: z.string().optional(),
  phone: z.string().optional(),
});

const errore = (m: string): never => redirect(`/users?error=${encodeURIComponent(m)}`);
/** Un errore del modulo «Crea un utente»: la pagina si riapre con il modulo aperto (gli altri errori della pagina no). */
const erroreCrea = (m: string): never => redirect(`/users?error=${encodeURIComponent(m)}&nuovo=1`);
/**
 * Solo il super admin tocca un super admin e solo lui dà il ruolo Admin: altrimenti un Admin potrebbe prendersi tutto. Lo stesso per
 * i due ruoli di GLS, che aprono pagine riservate al titolare: con un'utenza creata da sé, o con una password rifatta, un Admin le vedrebbe.
 */
async function proteggi(admin: SessionUser, x: { bersaglio?: string; nuovoRuolo?: string }, no = errore) {
  if (admin.superAdmin) return;
  if (x.nuovoRuolo === "ADMIN") no("Il ruolo Fleet Manager lo può dare solo il titolare.");
  if (x.nuovoRuolo && eRuoloGls(x.nuovoRuolo)) no("I ruoli di GLS li può dare solo il titolare: aprono pagine riservate.");
  if (x.bersaglio) {
    const u = await db.user.findUnique({ where: { id: x.bersaglio }, select: { superAdmin: true, role: true } });
    if (u?.superAdmin) errore("Questo è l'utente del titolare: non si può cambiare.");
    if (u && eRuoloGls(u.role)) errore("Questo accesso lo gestisce solo il titolare: apre pagine riservate.");
    if (x.nuovoRuolo && u?.role === "ADMIN") errore("Il ruolo di un Fleet Manager lo può cambiare solo il titolare.");
  }
}

export async function createUserAction(formData: FormData) {
  const admin = await requireUser();
  assertCan(admin, "users.manage");

  const raw = Object.fromEntries(formData.entries());
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) clean[k] = v === "" ? undefined : v;
  const data = userSchema.parse(clean);
  await proteggi(admin, { nuovoRuolo: data.role }, erroreCrea);
  if ((data.role === "DRIVER" || data.role === "RESP_MEZZI") && !data.stationId) erroreCrea("Non ho salvato: a un Driver e a un Responsabile Mezzi serve una station. Sceglila accanto al ruolo.");

  const existing = await db.user.findUnique({ where: { email: data.email } });
  if (existing) erroreCrea(`C'è già un utente con l'email ${data.email}.`);

  // gli operations seguono una o più station (caselle «stazioni»): senza, non vedrebbero niente
  const stazioni = data.role === "OPERATIONS" ? stationsOperations(formData.getAll("stazioni").map(String)) : [];
  if (data.role === "OPERATIONS" && !stazioni.length) erroreCrea("Per un Operations scegli almeno una station.");
  const tempPassword = crypto.randomBytes(6).toString("base64url");
  const user = await db.user.create({
    // la password temporanea la conosce chi crea l'utenza: al primo accesso va cambiata
    data: { ...data, stationId: data.stationId ?? null, stazioni, passwordHash: await hashPassword(tempPassword), deveCambiarePassword: true },
  });
  await audit({ userId: admin.id, action: "user.create", entity: "User", entityId: user.id, meta: { email: data.email, role: data.role, ...(stazioni.length ? { stazioni } : {}) } });
  revalidatePath("/users");
  redirect(`/users?created=${encodeURIComponent(`${data.email} — password per il primo accesso: ${tempPassword}`)}`);
}

export async function toggleUserActiveAction(userId: string) {
  const admin = await requireUser();
  assertCan(admin, "users.manage");
  if (userId === admin.id) throw new Error("Non puoi togliere l'accesso a te stesso.");
  await proteggi(admin, { bersaglio: userId });
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  await db.user.update({ where: { id: userId }, data: { active: !user.active } });
  await audit({ userId: admin.id, action: user.active ? "user.deactivate" : "user.activate", entity: "User", entityId: userId, meta: { email: user.email } });
  revalidatePath("/users");
}

export async function resetUserPasswordAction(userId: string) {
  const admin = await requireUser();
  assertCan(admin, "users.manage");
  await proteggi(admin, { bersaglio: userId });
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const tempPassword = crypto.randomBytes(6).toString("base64url");
  await db.user.update({ where: { id: userId }, // (non per sé stessi: la password nuova si legge in questa pagina, che con l'obbligo acceso non si aprirebbe)
    data: { passwordHash: await hashPassword(tempPassword), deveCambiarePassword: userId !== admin.id } });
  await audit({ userId: admin.id, action: "user.resetPassword", entity: "User", entityId: userId, meta: { email: user.email } });
  redirect(`/users?created=${encodeURIComponent(`${user.email} — password nuova: ${tempPassword}`)}`);
}

/** Cambia ruolo (e stazione) di un utente. Vale subito: `requireUser` lo rilegge a ogni pagina. */
export async function changeUserRoleAction(userId: string, formData: FormData) {
  const admin = await requireUser();
  assertCan(admin, "users.manage");
  const role = z.enum(ROLES).parse(formData.get("role"));
  const stationId = (formData.get("stationId") as string) || null;
  await proteggi(admin, { bersaglio: userId, nuovoRuolo: role });
  if (userId === admin.id && role !== "ADMIN") redirect(`/users?error=${encodeURIComponent("Non puoi togliere a te stesso il ruolo Fleet Manager.")}`);
  if ((role === "DRIVER" || role === "RESP_MEZZI") && !stationId) redirect(`/users?error=${encodeURIComponent("Non ho salvato: a un Driver e a un Responsabile Mezzi serve una station. Sceglila accanto al ruolo.")}`);
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const stazioni = role === "OPERATIONS" ? stationsOperations(formData.getAll("stazioni").map(String)) : [];
  if (role === "OPERATIONS" && !stazioni.length) redirect(`/users?error=${encodeURIComponent("Per un Operations scegli almeno una station (le caselle accanto al ruolo).")}`);
  // le voci nascoste restano: un ruolo con poche pagine non le guarda (`requireUser`), e se torna quello di prima le ritrova.
  // i ruoli di GLS aprono pagine riservate: la password di prima può averla data un altro, quindi se ne fa una nuova che vede solo il titolare
  const nuova = eRuoloGls(role) && !eRuoloGls(user.role) ? crypto.randomBytes(6).toString("base64url") : null;
  await db.user.update({ where: { id: userId }, data: { role, stationId, stazioni, ...(nuova ? { passwordHash: await hashPassword(nuova), deveCambiarePassword: true } : {}) } });
  await audit({ userId: admin.id, action: "user.role", entity: "User", entityId: userId, meta: { email: user.email, da: user.role, a: role, stationId, ...(stazioni.length ? { stazioni } : {}) } });
  revalidatePath("/users");
  if (nuova) redirect(`/users?created=${encodeURIComponent(`${user.email}, ruolo salvato — password nuova: ${nuova}`)}`);
  redirect(`/users?ok=${encodeURIComponent(`${user.email}: ruolo salvato ✓. Vale subito.`)}`);
}

/** Imposta una password scelta dall'admin (la password non viene mai salvata in chiaro). */
export async function setUserPasswordAction(userId: string, formData: FormData) {
  const admin = await requireUser();
  assertCan(admin, "users.manage");
  const pw = String(formData.get("password") ?? "");
  if (pw.length < 8 || pw.length > 100) redirect(`/users?error=${encodeURIComponent("La password non è cambiata: deve avere almeno 8 caratteri.")}`);
  await proteggi(admin, { bersaglio: userId });
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  // una password scelta da un altro si cambia al primo accesso (non per sé stessi)
  await db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(pw), deveCambiarePassword: userId !== admin.id } });
  await audit({ userId: admin.id, action: "user.setPassword", entity: "User", entityId: userId, meta: { email: user.email } });
  redirect(`/users?ok=${encodeURIComponent(`${user.email}: password cambiata ✓.${userId !== admin.id ? " Al primo accesso dovrà cambiarla." : ""}`)}`);
}

/** Flag dei menu: il super admin decide quali voci vede un utente. Le voci non spuntate spariscono dal menu e non si aprono. Vale subito. */
export async function setUserMenuAction(userId: string, formData: FormData) {
  const admin = await requireSuperAdmin();
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.superAdmin) errore("Il titolare vede sempre tutto.");
  const visibili = new Set(formData.getAll("v").map(String));
  const nascosti = nascostiDaSalvare(user.role, user.menuNascosti, visibili);
  await db.user.update({ where: { id: userId }, data: { menuNascosti: nascosti } });
  await audit({ userId: admin.id, action: "user.menu", entity: "User", entityId: userId, meta: { email: user.email, nascosti } });
  revalidatePath("/users");
  redirect(`/users?ok=${encodeURIComponent(`${user.firstName} ${user.lastName}: menu salvato ✓, ${nascosti.length === 1 ? "1 voce nascosta" : `${nascosti.length} voci nascoste`}. Vale da subito.`)}`);
}
