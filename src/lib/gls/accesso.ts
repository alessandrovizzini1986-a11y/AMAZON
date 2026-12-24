import "server-only";
import type { SessionUser } from "@/lib/auth";
import { bloccato } from "@/components/navModel";
import { getConfigStringArray } from "@/lib/config";

/** Chi apre File GLS. Sta da solo perché lo chiede anche il guscio di tutte le pagine, che non deve portarsi dietro i lettori dei file. */

/** Chi carica i file di GLS: il titolare e gli utenti di AppConfig `gls.file.utenti` (deciso dal titolare il 23/12/2026). */
export async function puoCaricareGls(user: Pick<SessionUser, "id" | "superAdmin">): Promise<boolean> {
  if (user.superAdmin) return true;
  return (await getConfigStringArray("gls.file.utenti").catch(() => [] as string[])).includes(user.id);
}
/** Può arrivarci da un collegamento o portarci un file: è tra chi carica e la pagina non gli è stata nascosta (chi non può tiene la zona dov'è). */
export const apreFileGls = async (user: Pick<SessionUser, "id" | "superAdmin" | "nascosti">): Promise<boolean> => !bloccato("/gls/file", user.nascosti ?? []) && (await puoCaricareGls(user));
