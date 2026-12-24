import { requireUser } from "@/lib/auth";
import { schedeSezione } from "@/components/navModel";
import { Tabs } from "../fatture-amazon/Tabs";

/**
 * Le schede di «Tutta l'azienda» (voce sola del menu dal 24/12/2026): Cruscotto e panoramiche per area. Le usano /panoramica e
 * /cruscotto, che stanno in cartelle diverse. I Mezzi hanno anche la loro voce («Bastano i furgoni?»): qui restano una scheda, al
 * posto di sempre dopo le Persone. Chi vede una scheda sola non ha la riga. Sul telefono stanno su una riga che scorre (`unaRiga`).
 */
const ORDINE = ["/cruscotto", "/panoramica", "/panoramica/soldi", "/panoramica/persone", "/panoramica/mezzi"];
const posto = (h: string) => { const i = ORDINE.indexOf(h); return i < 0 ? ORDINE.length : i; };

export async function SchedePanoramica() {
  const user = await requireUser();
  const schede = schedeSezione(user.role, user.nascosti ?? [], "panoramica").sort((a, b) => posto(a.href) - posto(b.href));
  return schede.length > 1 ? <Tabs unaRiga etichetta="Schede di Tutta l'azienda" schede={schede.map((v) => ({ href: v.href, label: v.short ?? v.label, exact: v.href === "/panoramica" }))} /> : null;
}
