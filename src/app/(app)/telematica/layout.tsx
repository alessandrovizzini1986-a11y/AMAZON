import { requireUser } from "@/lib/auth";
import { schedeSezione } from "@/components/navModel";
import { schedeCarburante } from "../schedeCarburante";
import { Tabs } from "../fatture-amazon/Tabs";

/**
 * Telematica come sezione a sé: una sola voce di menu e, in cima a ogni pagina, le schede.
 * Le schede sono le voci della sezione "telematica" che l'utente vede (permessi e voci nascoste compresi).
 */
export default async function TelematicaLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const schede = schedeSezione(user.role, user.nascosti ?? [], "telematica");
  // «Carburante: Q8 e telematica» sta nella sezione Carburante: qui torna tra le schede solo per chi non vede le altre due pagine
  const carb = schedeCarburante(user);
  const tutte = [...schede.map((v) => ({ href: v.href, label: v.short ?? v.label, exact: v.href === "/telematica" })), ...carb.sola.filter((x) => x.href.startsWith("/telematica"))];
  return (
    <div>
      {(tutte.length > 1 || carb.invece) && <Tabs etichetta="Sezioni Telematica" schede={tutte} invece={carb.invece} />}
      {children}
    </div>
  );
}
