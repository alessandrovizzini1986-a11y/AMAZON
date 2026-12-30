import type { Role } from "@prisma/client";
import { can } from "@/lib/rbac";

/**
 * Chi apre «Tessere del gasolio da controllare» (titolare 30/12/2026, per la prova con un operations): l'ufficio con il suo
 * permesso di sempre e gli operations messi in AppConfig `gasolio.tessere.utenti`. A loro si apre solo questa pagina con il
 * dettaglio, per tutte le station: Q8, Telepass, carte e PIN restano chiusi. Chi guidava lo vede solo il titolare.
 */
export const PAGINA_TESSERE = "/carburante-telepass/tessere";
export const CHI_PROVA_TESSERE = "gasolio.tessere.utenti";

type Chi = { role: Role; /** operations in elenco: lo decide `requireUser`, dal database, a ogni richiesta */ gasolio?: boolean };
export const apreTessere = (u: Chi): boolean => can(u, "telepass.run") || (u.role === "OPERATIONS" && !!u.gasolio);
/** In testa alle due pagine e a ogni loro azione. */
export function assertTessere(u: Chi) { if (!apreTessere(u)) throw new Error("Permesso negato: tessere del gasolio"); }
/** Gli indirizzi che si aprono in più a un operations in elenco. */
export const soloTessere = (percorso: string): boolean => percorso === PAGINA_TESSERE || percorso.startsWith(`${PAGINA_TESSERE}/`);
