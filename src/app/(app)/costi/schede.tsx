import { requireUser, type SessionUser } from "@/lib/auth";
import { can, type Action } from "@/lib/rbac";
import { bloccato } from "@/components/navModel";
import { Tabs, type Scheda } from "../fatture-amazon/Tabs";

/**
 * Le schede di «Costo del personale Amazon». Dal 17/12/2026 ci sono anche «Quanto costa un autista per rotta» e «Costo della malattia» (titolare: una
 * porta sola per il costo delle persone): le due pagine stanno in altre cartelle e mettono le stesse schede con `SchedeCosti`.
 * Dal 18/12/2026 «Ferie, ROL ed ex festività» (/costi/ferie) non è più una scheda (giro del sito, punto 8): dal
 * 24/12/2026 è la voce «Ferie e permessi» del gruppo Persone. Gli stessi conti, persona per persona, sono in Buste paga.
 */
const SCHEDE: (Scheda & { perm: Action; soloSuper?: boolean })[] = [
  { href: "/costi", label: "Costo del personale Amazon", exact: true, perm: "costi.view" },
  { href: "/costi/meta-mese", label: "Stima di metà mese", perm: "costi.view" },
  { href: "/costi/fine-mese", label: "Fine mese", perm: "costi.view" },
  { href: "/costi/consuntivo", label: "Consuntivo", perm: "costi.view" },
  { href: "/costi/gls", label: "GLS", perm: "costi.view" },
  { href: "/personale-rotta", label: "Autista per rotta", perm: "users.manage", soloSuper: true },
  { href: "/personale-malattia", label: "Costo della malattia", perm: "users.manage", soloSuper: true },
  { href: "/costi/parametri", label: "Parametri e anagrafica", perm: "costi.view" },
];

export function schedeCosti(user: SessionUser): Scheda[] {
  return SCHEDE.filter((s) => can(user, s.perm) && (!s.soloSuper || user.superAdmin) && !bloccato(s.href, user.nascosti ?? [])).map(({ perm: _p, soloSuper: _s, ...s }) => s);
}

/** Le stesse schede, per le pagine della sezione che non stanno nella cartella /costi. */
export async function SchedeCosti() {
  const schede = schedeCosti(await requireUser());
  return schede.length > 1 ? <Tabs etichetta="Sezioni Costo del personale Amazon" schede={schede} /> : null;
}
