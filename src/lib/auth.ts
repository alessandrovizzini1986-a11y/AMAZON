import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { db } from "./db";
import type { Role } from "@prisma/client";
import { accessoTolto, COOKIE_TOLTO, PAGINA_USCITA } from "@/domain/accesso";
import { bloccato, FUORI_MENU_SUPER, SOLO_SUPER } from "@/components/navModel";
import { soloCompliance } from "@/domain/compliance/stato";
import { CASA_OPERATIONS, soloOperations } from "@/domain/presenze/operations";
import { CASA_PENALI, soloPenaliGls } from "@/domain/gls/accessoPenali";
import { eRuoloGls, ruoloChiuso } from "@/domain/ruoli";
import { can } from "./rbac";
import { getConfigStringArray } from "./config";

const COOKIE = "fleet_session";
const SESSION_HOURS = 12;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET non configurato (vedi .env.example)");
  return new TextEncoder().encode(s);
}

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  stationId: string | null;
  /** letti dal database a ogni richiesta (non stanno nel cookie): valgono subito, senza uscire e rientrare */
  superAdmin?: boolean;
  nascosti?: string[];
  /** voci che non si disegnano nel menu ma si aprono lo stesso, anche dalla ricerca (per il super admin FUORI_MENU_SUPER; per gli altri le pagine che si proteggono da sole e a loro non si aprono) */
  fuoriMenu?: string[];
  /** ruolo Operations: i codici delle station che segue (dal database a ogni richiesta) */
  stazioni?: string[];
  /** password data da altri: finché non la cambia apre solo «Il mio account» */
  deveCambiarePassword?: boolean;
};

/** Dove si cambia la password: l'unica pagina aperta a chi deve ancora cambiarla. */
const PAGINA_ACCOUNT = "/account";

export async function createSession(user: SessionUser) {
  (await cookies()).delete(COOKIE_TOLTO);
  const token = await new SignJWT(user)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_HOURS * 3600,
    path: "/",
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

/** Fuori chi non ha più l'accesso: via il cookie, e un segno perché la pagina di accesso dica il motivo. */
export async function togliSessione() {
  await destroySession();
  (await cookies()).set(COOKIE_TOLTO, "1", { sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 3600, path: "/" });
}

/**
 * Modalità accesso libero per il pilot in solitaria: se AUTH_BYPASS=true,
 * salta completamente login/cookie e agisce sempre come l'utente indicato
 * da AUTH_BYPASS_EMAIL (default: l'admin del seed). Disattivata a livello di
 * codice quando NODE_ENV=production (vedi getSession sotto): anche se la
 * variabile resta impostata per errore, in produzione non ha alcun effetto.
 */
async function getBypassSession(): Promise<SessionUser | null> {
  const email = process.env.AUTH_BYPASS_EMAIL ?? "admin@fleetdsp.demo";
  const user = await db.user.findUnique({ where: { email } });
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    name: `${user.firstName} ${user.lastName}`,
    role: user.role,
    stationId: user.stationId,
  };
}

export async function getSession(): Promise<SessionUser | null> {
  if (process.env.AUTH_BYPASS === "true" && process.env.NODE_ENV !== "production") return getBypassSession();

  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload as unknown as SessionUser;
  } catch {
    return null;
  }
}

/** Quello che di un utente può cambiare mentre è dentro. `null` = l'utenza non c'è più; `undefined` = non si è riusciti a leggere. */
const permessiFreschi = cache(async (id: string) => {
  try { return await db.user.findUnique({ where: { id }, select: { active: true, role: true, stationId: true, superAdmin: true, menuNascosti: true, stazioni: true, deveCambiarePassword: true } }); } catch { return undefined; }
});

/** Un modulo o una chiamata possono cancellare il cookie qui; una pagina no, e passa da PAGINA_USCITA. */
async function mandaFuori(): Promise<never> {
  let uscito = false;
  try { await togliSessione(); uscito = true; } catch { /* siamo dentro una pagina */ }
  redirect(uscito ? "/login" : PAGINA_USCITA);
}

/** L'accesso di questa sessione è stato tolto dopo che era entrata? */
export const sessioneTolta = async (session: SessionUser): Promise<boolean> => accessoTolto(await permessiFreschi(session.id));

/**
 * «Carica i file GLS» la apre il titolare e chi è in AppConfig `gls.file.utenti` (la pagina si protegge da sola: `requireFileGls`).
 * Agli altri la voce non si disegna nel menu: una riga che porta a una pagina che non si apre non serve a nessuno.
 * Una lettura piccola, una volta per richiesta, e solo per chi la voce potrebbe vederla.
 */
const fuoriFileGls = cache(async (id: string): Promise<boolean> => { try { return !(await getConfigStringArray("gls.file.utenti")).includes(id); } catch { return false; } });

/**
 * Rotte fatte, Premi di Natale da Amazon, Come ci giudica Amazon e, dal 24/12/2026, Carica un file le apre chi fa il giro del
 * portale (`requireGiro`: il super admin e chi è in AppConfig `portale.utenti`): agli altri le quattro voci non si disegnano. Se la
 * lettura non riesce restano. «Carica un file» ha il permesso `import.run` e non `forecast.view`: li hanno gli stessi ruoli (c'è un test).
 */
const PAGINE_GIRO = ["/portale-amazon", "/incentivi-peak", "/qualita-amazon", "/caricamenti"];
const fuoriGiro = cache(async (id: string): Promise<boolean> => { try { return !(await getConfigStringArray("portale.utenti")).includes(id); } catch { return false; } });

/** Da usare nelle pagine/azioni protette: redirect a /login se non autenticato, e fuori subito chi non ha più l'accesso. */
export async function requireUser(): Promise<SessionUser> {
  const cookie = await getSession();
  if (!cookie) redirect("/login");
  const f = await permessiFreschi(cookie.id);
  if (accessoTolto(f)) await mandaFuori();
  // ruolo e station valgono come sono adesso, non com'erano all'accesso (28/12/2026): chi passa a un ruolo con poche pagine perde le altre subito
  const session: SessionUser = f ? { ...cookie, role: f.role, stationId: f.stationId } : cookie;
  const vedeForecast = !f?.superAdmin && can({ role: session.role }, "forecast.view");
  const fuori = [...(vedeForecast && (await fuoriFileGls(session.id)) ? ["/gls/file"] : []), ...(vedeForecast && (await fuoriGiro(session.id)) ? PAGINE_GIRO : [])];
  // il super admin non ha voci nascoste (apre tutto); alcune però non gli si mostrano nel menu: FUORI_MENU_SUPER.
  // Nemmeno un operations o chi segue le penali di GLS: le loro pagine le decidono soloOperations e soloPenaliGls, più sotto (voci nascoste rimaste dal ruolo di prima lo chiuderebbero fuori)
  const user: SessionUser = { ...session, superAdmin: f?.superAdmin ?? false, nascosti: f?.superAdmin || ruoloChiuso(session.role) ? [] : [...(f?.menuNascosti ?? []), ...SOLO_SUPER], fuoriMenu: f?.superAdmin ? FUORI_MENU_SUPER : fuori, stazioni: f?.stazioni ?? [], deveCambiarePassword: f?.deveCambiarePassword ?? false };
  // voce di menu tolta dal super admin: la pagina (e le sue chiamate) non si apre nemmeno scrivendo l'indirizzo a mano
  const percorso = (await headers()).get("x-percorso");
  if (percorso && bloccato(percorso, user.nascosti ?? [])) redirect("/");
  // chi ha il solo ruolo Compliance vede il registro e il proprio account, nient'altro (anche scrivendo l'indirizzo a mano)
  // password data da altri (utenza nuova, reset): prima di tutto il resto va cambiata, e si apre solo quella pagina
  if (percorso && user.deveCambiarePassword && percorso !== PAGINA_ACCOUNT && !percorso.startsWith(`${PAGINA_ACCOUNT}/`)) redirect(`${PAGINA_ACCOUNT}?cambia=1`);
  if (percorso && user.role === "COMPLIANCE" && !soloCompliance(percorso)) redirect("/compliance");
  // gli operations: le due pagine dei tracking, le richieste di modifica e il proprio account, nient'altro
  if (percorso && user.role === "OPERATIONS" && !soloOperations(percorso)) redirect(CASA_OPERATIONS);
  if (percorso && eRuoloGls(user.role) && !soloPenaliGls(percorso, user.role)) redirect(CASA_PENALI);
  return user;
}

/** Solo il super admin. */
export async function requireSuperAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (!user.superAdmin) redirect("/");
  return user;
}

/** Cruscotto, controllo di ogni mattina e penali di GLS: il titolare e chi segue GLS (titolare 28/12/2026). */
export async function requirePenaliGls(): Promise<SessionUser> {
  const user = await requireUser();
  if (!user.superAdmin && !can(user, "gls.penali")) redirect("/");
  return user;
}

export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect("/");
  return user;
}

export async function verifyCredentials(email: string, password: string) {
  const user = await db.user.findUnique({ where: { email: email.toLowerCase().trim() } });
  if (!user || !user.active) return null;
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return null;
  return user;
}

export { hashPassword } from "./password";
