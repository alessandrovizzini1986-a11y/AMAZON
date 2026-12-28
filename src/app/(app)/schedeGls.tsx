import type { Role } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { bloccato, menuPer, nascostiMenu } from "@/components/navModel";
import { Tabs, type Invece, type Scheda } from "./fatture-amazon/Tabs";

/** L'indirizzo della scheda «Costo di una rotta» di GLS. */
export const ROTTA_GLS = "/conto-economico/rotta?cliente=gls";

/**
 * Le schede di GLS (titolare 23/12/2026: «devo trovare bene le cose GLS»). Le pagine di GLS stanno in cartelle diverse
 * (/gls, /costi/gls, /presenze/gls): su ognuna c'è la stessa riga di schede, così da una si passa a tutte le altre.
 * Sono le voci del gruppo GLS che l'utente vede nel menu (permessi, voci nascoste e «Carica i file GLS» solo per chi carica), più il
 * costo di una rotta di GLS.
 */
export function schedeGls(user: { role: Role; nascosti?: string[]; fuoriMenu?: string[] }): Scheda[] {
  const voci = menuPer(user.role, nascostiMenu(user)).find((g) => g.id === "gls")?.items ?? [];
  const schede: Scheda[] = voci.map((v) => ({ href: v.href, label: v.short ?? v.label, exact: v.href === "/costi/gls" }));
  if (schede.length && can(user, "costi.view") && !bloccato("/conto-economico/rotta", user.nascosti ?? [])) schede.push({ href: ROTTA_GLS, label: "Costo di una rotta" });
  return schede;
}

/** Le schede di GLS al posto di quelle della cartella, sulle pagine di GLS che stanno in /costi (`invece` di `Tabs`). */
export function inveceGls(user: { role: Role; nascosti?: string[]; fuoriMenu?: string[] }): Invece | null {
  const schede = schedeGls(user);
  return schede.length >= 2 ? { su: ["/costi/gls"], schede, etichetta: "Pagine di GLS" } : null;
}

/**
 * La riga di schede, per le pagine sotto /gls e /presenze/gls e per il costo di una rotta di GLS (`attiva`: lì la scheda accesa
 * non si capisce dall'indirizzo). Con una pagina sola non c'è niente da scegliere.
 */
export async function SchedeGls({ attiva }: { attiva?: string }) {
  const schede = schedeGls(await requireUser());
  return schede.length >= 2 ? <Tabs etichetta="Pagine di GLS" schede={schede} attiva={attiva} /> : null;
}

/**
 * Dei pulsanti verso le altre pagine di GLS restano solo quelli che l'utente non ha già nella riga di schede in cima: chi di GLS
 * vede una pagina sola la riga non ce l'ha, e li tiene tutti.
 */
export function pulsantiGls<T extends { href: string }>(user: { role: Role; nascosti?: string[]; fuoriMenu?: string[] }, pulsanti: T[]): T[] {
  // chi segue le penali apre solo le quattro pagine del suo menu: un pulsante in più lo rimanderebbe indietro
  if (can(user, "gls.penali")) return [];
  const schede = schedeGls(user);
  return schede.length >= 2 ? pulsanti.filter((p) => !schede.some((s) => s.href === p.href)) : pulsanti;
}
