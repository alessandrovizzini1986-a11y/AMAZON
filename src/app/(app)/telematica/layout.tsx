import { requireUser } from "@/lib/auth";
import { schedeSezione } from "@/components/navModel";
import { schedeCarburante } from "../schedeCarburante";
import { Tabs } from "../fatture-amazon/Tabs";
import { SuPagine } from "@/components/SuPagine";

/**
 * «Dove sono i furgoni» (la telematica): una sola voce di menu e, in cima a ogni pagina, le schede.
 * Le schede sono le voci della sezione "telematica" che l'utente vede (permessi e voci nascoste compresi).
 * Il collegamento GPS (/telematica) non è una scheda: è fuori menu, si trova con la ricerca, e lì le schede non compaiono.
 */
export default async function TelematicaLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const schede = schedeSezione(user.role, user.nascosti ?? [], "telematica");
  // «Gasolio pagato e gasolio messo» sta nella sezione Gasolio: qui torna tra le schede solo per chi non vede le altre due pagine
  const carb = schedeCarburante(user);
  const tutte = [...schede.map((v) => ({ href: v.href, label: v.short ?? v.label })), ...carb.sola.filter((x) => x.href.startsWith("/telematica"))];
  return (
    <div>
      {(tutte.length > 1 || carb.invece) && <SuPagine tranne={["/telematica"]}><Tabs etichetta="Dove sono i furgoni" schede={tutte} invece={carb.invece} /></SuPagine>}
      {children}
    </div>
  );
}
