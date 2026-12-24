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
  assertCan(user, "telepass.view");
  const percorso = can(user, "telepass.run") ? await percorsoTelepassOra() : null;
  // schede = voci della sezione "spese" del menu che l'utente vede: stessi nomi del menu, permessi e voci nascoste compresi
  const schede = schedeSezione(user.role, user.nascosti ?? [], "spese");
  // «Carburante Q8 del mese» sta nella sezione Carburante: qui torna tra le schede solo per chi non vede le altre due pagine
  const carb = schedeCarburante(user);
  const tutte = [...schede.map((v) => ({ href: v.href, label: v.short ?? v.label })), ...carb.sola.filter((x) => x.href.startsWith("/carburante-telepass"))];
  return (
    <div>
      {(tutte.length > 1 || carb.invece) && <SuPagine tranne={["/carburante-telepass", "/carburante-telepass/storico"]}><Tabs etichetta="Sezioni Telepass, fuel card e Area C" schede={tutte} invece={carb.invece} /></SuPagine>}
      <PrimaVolta id="telepass" titolo="Telepass e carburante" passi={["A inizio mese trascina il CSV Telepass, aggiungi il file RMPP del mese se c'è, scarica l'Excel e premi Salva elaborazione.", `Poi fai lo stesso con l'export Q8: la pagina sta in ${percorsoMenu("/carburante-telepass/q8")}.`, "Le anagrafiche si aggiornano solo quando arriva una mail di cambio dispositivo o carta."]} />
      {percorso && <Percorso p={percorso} />}
      {children}
    </div>
  );
}
