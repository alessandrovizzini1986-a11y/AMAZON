import type { Role } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { bloccato, menuPer, nascostiMenu } from "@/components/navModel";
import { Tabs, type Invece, type Scheda } from "./fatture-amazon/Tabs";

/**
 * Le schede di GLS (titolare 23/12/2026: «devo trovare bene le cose GLS»). Le pagine di GLS stanno in cartelle diverse
 * (/gls, /costi/gls, /presenze/gls): su ognuna c'è la stessa riga di schede, così da una si passa a tutte le altre.
 * Sono le voci del gruppo GLS che l'utente vede nel menu (permessi, voci nascoste e «File GLS» solo per chi carica), più il
 * costo di una rotta di GLS.
 */
export function schedeGls(user: { role: Role; nascosti?: string[]; fuoriMenu?: string[] }): Scheda[] {
  const voci = menuPer(user.role, nascostiMenu(user)).find((g) => g.id === "gls")?.items ?? [];
  const schede: Scheda[] = voci.map((v) => ({ href: v.href, label: v.short ?? v.label, exact: v.href === "/costi/gls" }));
  if (schede.length && can(user, "costi.view") && !bloccato("/conto-economico/rotta", user.nascosti ?? [])) schede.push({ href: "/conto-economico/rotta?cliente=gls", label: "Costo di una rotta" });
  return schede;
}

/** Le schede di GLS al posto di quelle della cartella, sulle pagine di GLS che stanno in /costi (`invece` di `Tabs`). */
export function inveceGls(user: { role: Role; nascosti?: string[]; fuoriMenu?: string[] }): Invece | null {
  const schede = schedeGls(user);
  return schede.length >= 2 ? { su: ["/costi/gls"], schede, etichetta: "Pagine di GLS" } : null;
}

/** La riga di schede, per le pagine sotto /gls e /presenze/gls. Con una pagina sola non c'è niente da scegliere. */
export async function SchedeGls() {
  const schede = schedeGls(await requireUser());
  return schede.length >= 2 ? <Tabs etichetta="Pagine di GLS" schede={schede} /> : null;
}
