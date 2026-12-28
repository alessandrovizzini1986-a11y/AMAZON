import { eRuoloGls } from "./ruoli";

/** «Guarda come»: nomi e regole usati da server, middleware e browser. Niente database e niente segreti. */
export const COOKIE_GUARDA = "fleet_guarda", ORE_GUARDA = 1;
/** POST = comincia; `FINE_GUARDA` = torna al proprio accesso. */
export const PAGINA_GUARDA = "/guarda-come", FINE_GUARDA = `${PAGINA_GUARDA}/fine`;
export const SOLO_GUARDARE = "Stai solo guardando: qui non si salva e non si manda niente. Per farlo davvero torna al tuo accesso.";

/** Le uniche chiamate che passano mentre si guarda: cominciare con un'altra persona e registrare un guasto della pagina. */
const PASSANO: readonly string[] = [PAGINA_GUARDA, "/api/errore-client"];
export const siFerma = (metodo: string, percorso: string): boolean => !["GET", "HEAD"].includes(metodo.toUpperCase()) && !PASSANO.includes(percorso);

/** Come chi può guardare il titolare: per ora solo chi segue GLS (l'unica cosa chiesta). Un altro ruolo va prima provato pagina per pagina. */
export const siPuoGuardare = (u: { role: string; active: boolean; superAdmin?: boolean }): boolean => u.active && !u.superAdmin && eRuoloGls(u.role);

/** Dove si torna alla fine: solo un indirizzo del sito, mai uno di fuori. */
export const tornaA = (p: string | null | undefined): string => (p && /^\/(?!\/)[\w/.-]*$/.test(p) && !p.startsWith(PAGINA_GUARDA) ? p : "/");
