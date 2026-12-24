import type { Role } from "@prisma/client";
import { schedeSezione } from "@/components/navModel";
import type { Invece, Scheda } from "./fatture-amazon/Tabs";

/**
 * Le tre pagine del carburante (rimborso e km di Amazon, spesa Q8 del mese, Q8 contro telematica) sono una sezione sola
 * (titolare 17/12/2026) ma stanno in tre cartelle, ognuna con le schede della sua sezione. Chi ne vede almeno due trova, su
 * quelle pagine, le schede del carburante al posto di quelle della cartella (`invece`). Chi ne vede una sola la ritrova tra le
 * schede della cartella, come prima (`sola`).
 */
export function schedeCarburante(user: { role: Role; nascosti?: string[] }): { invece: Invece | null; sola: Scheda[] } {
  const voci = schedeSezione(user.role, user.nascosti ?? [], "carburante");
  const schede = voci.map((v) => ({ href: v.href, label: v.short ?? v.label }));
  if (voci.length >= 2) return { invece: { su: voci.map((v) => v.href), schede, etichetta: "Schede del gasolio" }, sola: [] };
  return { invece: null, sola: voci.map((v) => ({ href: v.href, label: v.label })) };
}
