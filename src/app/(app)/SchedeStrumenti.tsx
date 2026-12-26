import { requireUser } from "@/lib/auth";
import { SEZIONI, schedeSezione } from "@/components/navModel";
import { Tabs } from "./fatture-amazon/Tabs";

/**
 * Schede in cima a Spedire un pacco con GLS, Portali fornitori e Segnalibri: nel menu sono una voce sola («Siti dei fornitori»).
 * Le schede sono le voci della sezione "strumenti" che l'utente vede (permessi e voci nascoste compresi).
 */
export async function SchedeStrumenti() {
  const user = await requireUser();
  const schede = schedeSezione(user.role, user.nascosti ?? [], "strumenti");
  if (schede.length < 2) return null;
  return <Tabs etichetta={`Schede di ${SEZIONI.strumenti.label}`} schede={schede.map((v) => ({ href: v.href, label: v.short ?? v.label }))} />;
}
