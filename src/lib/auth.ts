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
import { CHI_PROVA_TESSERE, soloTessere } from "@/domain/carburante/accesso";
import { CASA_PENALI, CHI_VEDE_PROPOSTA, soloPenaliGls, soloProposta } from "@/domain/gls/accessoPenali";
import { eRuoloGls, ruoloChiuso } from "@/domain/ruoli";
import { can } from "./rbac";
import { getConfigStringArray } from "./config";
import { COOKIE_GUARDA, FINE_GUARDA, ORE_GUARDA, siPuoGuardare } from "@/domain/guardaCome";
import { creaGuarda, leggiGuarda } from "./guardaCome";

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
  /** un operations che apre anche le tessere del gasolio (AppConfig `gasolio.tessere.utenti`), di tutte le station */
  gasolio?: boolean;
  /** chi segue GLS con i costi e apre anche la proposta di tariffa (AppConfig `gls.tariffa.utenti`) */
  proposta?: boolean;
  /** password data da altri: finché non la cambia apre solo «Il mio account» */
  deveCambiarePassword?: boolean;
  /** «Guarda come»: il titolare sta vedendo il sito come questa persona, in sola lettura (il blocco è nel middleware). È il suo id */
  guardaTitolare?: string;
};

/** Dove si cambia la password: l'unica pagina aperta a chi deve ancora cambiarla. */
const PAGINA_ACCOUNT = "/account";

export async function createSession(user: SessionUser) {
  (await cookies()).delete(COOKIE_GUARDA);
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
  (await cookies()).delete(COOKIE_GUARDA);
}

/** «Guarda come»: comincia. Null = chi chiede non è il titolare, o quella persona non si può guardare. */
export async function comincia(come: string): Promise<{ titolare: string; come: string } | null> {
  const io = await getSession(), f = io && (await permessiFreschi(io.id));
  if (!io || !f?.active || !f.superAdmin) return null;
  const u = await db.user.findUnique({ where: { id: come }, select: { role: true, active: true, superAdmin: true } });
  if (!u || !siPuoGuardare(u)) return null;
  (await cookies()).set(COOKIE_GUARDA, await creaGuarda(io.id, come), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: ORE_GUARDA * 3600, path: "/" });
  return { titolare: io.id, come };
}
export async function smettiDiGuardare() { (await cookies()).delete(COOKIE_GUARDA); }

/** Come chi sta guardando chi è entrato (solo l'id scritto nel cookie). Fuori da una richiesta non c'è nessun cookie: null. */
export const guardaAdesso = cache(async (): Promise<{ titolare: string; come: string } | null> => {
  try {
    const t = (await cookies()).get(COOKIE_GUARDA)?.value, io = t ? await getSession() : null, come = await leggiGuarda(t, io?.id);
    return io && come ? { titolare: io.id, come } : null;
  } catch { return null; }
});
/**
 * L'altra persona al posto del titolare: da qui in poi valgono il suo ruolo, il suo menu e i suoi dati, letti adesso dal database.
 * Se quella persona non si può più guardare, o chi è entrato non è più il titolare, si torna al proprio accesso.
 */
async function comeUnAltro(superAdmin: boolean | undefined): Promise<SessionUser | null> {
  const g = await guardaAdesso();
  if (!g) return null;
  const u = superAdmin ? await db.user.findUnique({ where: { id: g.come }, select: { id: true, email: true, firstName: true, lastName: true, role: true, stationId: true, active: true, superAdmin: true } }) : null;
  if (!u || !siPuoGuardare(u)) redirect(FINE_GUARDA);
  return { id: u.id, email: u.email, name: `${u.firstName} ${u.lastName}`, role: u.role, stationId: u.stationId, guardaTitolare: g.titolare };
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

/** Gli operations che aprono anche le tessere del gasolio (domain/carburante/accesso.ts). Se la lettura non riesce, la pagina resta chiusa. */
const provaTessere = cache(async (id: string): Promise<boolean> => { try { return (await getConfigStringArray(CHI_PROVA_TESSERE)).includes(id); } catch { return false; } });

/** Chi segue GLS e apre anche la proposta di tariffa (domain/gls/accessoPenali.ts). Se la lettura non riesce, la pagina resta chiusa. */
const vedeProposta = cache(async (id: string): Promise<boolean> => { try { return (await getConfigStringArray(CHI_VEDE_PROPOSTA)).includes(id); } catch { return false; } });

/** Da usare nelle pagine/azioni protette: redirect a /login se non autenticato, e fuori subito chi non ha più l'accesso. */
export async function requireUser(): Promise<SessionUser> {
  const entrato = await getSession();
  if (!entrato) redirect("/login");
  const suoi = await permessiFreschi(entrato.id);
  if (accessoTolto(suoi)) await mandaFuori();
  // «Guarda come»: tutto quello che segue è deciso sull'altra persona, con le stesse regole di quando entra lei
  const altro = suoi ? await comeUnAltro(suoi.superAdmin) : null, cookie = altro ?? entrato, f = altro ? await permessiFreschi(altro.id) : suoi;
  // ruolo e station valgono come sono adesso, non com'erano all'accesso (28/12/2026): chi passa a un ruolo con poche pagine perde le altre subito
  const session: SessionUser = f ? { ...cookie, role: f.role, stationId: f.stationId } : cookie;
  const vedeForecast = !f?.superAdmin && can({ role: session.role }, "forecast.view");
  const fuori = [...(vedeForecast && (await fuoriFileGls(session.id)) ? ["/gls/file"] : []), ...(vedeForecast && (await fuoriGiro(session.id)) ? PAGINE_GIRO : [])];
  // il super admin non ha voci nascoste (apre tutto); alcune però non gli si mostrano nel menu: FUORI_MENU_SUPER.
  // Nemmeno un operations o chi segue le penali di GLS: le loro pagine le decidono soloOperations e soloPenaliGls, più sotto (voci nascoste rimaste dal ruolo di prima lo chiuderebbero fuori)
  const user: SessionUser = { ...session, superAdmin: f?.superAdmin ?? false, nascosti: f?.superAdmin || ruoloChiuso(session.role) ? [] : [...(f?.menuNascosti ?? []), ...SOLO_SUPER], fuoriMenu: f?.superAdmin ? FUORI_MENU_SUPER : fuori, stazioni: f?.stazioni ?? [], gasolio: session.role === "OPERATIONS" && (await provaTessere(session.id)), proposta: session.role === "GLS_COMPLETO" && (await vedeProposta(session.id)), // chi guarda non deve cambiare la password di un altro
    deveCambiarePassword: !altro && (f?.deveCambiarePassword ?? false) };
  // voce di menu tolta dal super admin: la pagina (e le sue chiamate) non si apre nemmeno scrivendo l'indirizzo a mano
  const percorso = (await headers()).get("x-percorso");
  if (percorso && bloccato(percorso, user.nascosti ?? [])) redirect("/");
  // chi ha il solo ruolo Compliance vede il registro e il proprio account, nient'altro (anche scrivendo l'indirizzo a mano)
  // password data da altri (utenza nuova, reset): prima di tutto il resto va cambiata, e si apre solo quella pagina
  if (percorso && user.deveCambiarePassword && percorso !== PAGINA_ACCOUNT && !percorso.startsWith(`${PAGINA_ACCOUNT}/`)) redirect(`${PAGINA_ACCOUNT}?cambia=1`);
  if (percorso && user.role === "COMPLIANCE" && !soloCompliance(percorso)) redirect("/compliance");
  // gli operations: le due pagine dei tracking, le richieste di modifica e il proprio account, nient'altro
  if (percorso && user.role === "OPERATIONS" && !soloOperations(percorso) && !(user.gasolio && soloTessere(percorso))) redirect(CASA_OPERATIONS);
  if (percorso && eRuoloGls(user.role) && !soloPenaliGls(percorso, user.role) && !(user.proposta && soloProposta(percorso))) redirect(CASA_PENALI);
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

/** La proposta di tariffa GLS: il titolare e chi è nell'elenco. Il resto della trattativa è `requireSuperAdmin`. */
export async function requireProposta(): Promise<SessionUser> {
  const user = await requireUser();
  if (!user.superAdmin && !user.proposta) redirect("/");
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
