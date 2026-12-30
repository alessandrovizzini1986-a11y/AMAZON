import { requireUser } from "@/lib/auth";
import { assertCan, can } from "@/lib/rbac";
import { percorsoTelepassOra } from "@/lib/percorsi";
import { Percorso } from "@/components/Percorso";
import { PrimaVolta } from "@/components/PrimaVolta";
import { Tabs } from "../fatture-amazon/Tabs";
import { SuPagine } from "@/components/SuPagine";
import { percorsoMenu, schedeSezione } from "@/components/navModel";
import { schedeCarburante } from "../schedeCarburante";

export default async function CarburanteTelepassLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  // un operations in elenco apre solo le tessere: niente schede né passi di Q8 e Telepass.
  if (user.gasolio) return children;
  assertCan(user, "telepass.view");
  const percorso = can(user, "telepass.run") ? await percorsoTelepassOra() : null;
  // schede = voci della sezione "spese" del menu che l'utente vede: stessi nomi del menu, permessi e voci nascoste compresi
  const schede = schedeSezione(user.role, user.nascosti ?? [], "spese");
  // «Carburante Q8 del mese» sta nella sezione Gasolio: qui torna tra le schede solo per chi non vede le altre due pagine
  const carb = schedeCarburante(user);
  const tutte = [...schede.map((v) => ({ href: v.href, label: v.short ?? v.label })), ...carb.sola.filter((x) => x.href.startsWith("/carburante-telepass"))];
  return (
    <div>
      {(tutte.length > 1 || carb.invece) && <SuPagine tranne={["/carburante-telepass", "/carburante-telepass/storico"]}><Tabs etichetta="Sezioni Telepass e Area C" schede={tutte} invece={carb.invece} /></SuPagine>}
      {/* i passi solo dove si caricano i due file: su Area C e sulle carte venivano prima della risposta */}
      <SuPagine solo={["/carburante-telepass/telepass", "/carburante-telepass/q8"]}>
        <PrimaVolta id="telepass" passi={["A inizio mese trascina il file di Telepass, aggiungi quello degli RMPP se c'è, e salva.", `Poi fai lo stesso con il file di Q8: la pagina sta in ${percorsoMenu("/carburante-telepass/q8")}.`, "Se una mail dice che è cambiato un Telepass o una carta, aggiorna Fuel card e Telepass."]} />
        {percorso && <Percorso p={percorso} />}
      </SuPagine>
      {children}
    </div>
  );
}
