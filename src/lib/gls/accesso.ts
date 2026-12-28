import "server-only";
import type { SessionUser } from "@/lib/auth";
import { bloccato } from "@/components/navModel";
import { getConfigStringArray } from "@/lib/config";
import { can } from "@/lib/rbac";

/** Chi apre File GLS. Sta da solo perché lo chiede anche il guscio di tutte le pagine, che non deve portarsi dietro i lettori dei file. */

/** Chi carica i file di GLS: il titolare e gli utenti di AppConfig `gls.file.utenti` (deciso dal titolare il 23/12/2026) e, dal 28/12/2026, chi ha il ruolo «Penali GLS». */
export async function puoCaricareGls(user: Pick<SessionUser, "id" | "superAdmin" | "role">): Promise<boolean> {
  if (user.superAdmin || can(user, "gls.penali")) return true;
  return (await getConfigStringArray("gls.file.utenti").catch(() => [] as string[])).includes(user.id);
}
/** Può arrivarci da un collegamento o portarci un file: è tra chi carica e la pagina non gli è stata nascosta (chi non può tiene la zona dov'è). */
export const apreFileGls = async (user: Pick<SessionUser, "id" | "superAdmin" | "nascosti" | "role">): Promise<boolean> => !bloccato("/gls/file", user.nascosti ?? []) && (await puoCaricareGls(user));
