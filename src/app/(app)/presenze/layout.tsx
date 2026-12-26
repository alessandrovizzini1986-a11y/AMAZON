import { requireUser } from "@/lib/auth";
import { assertCan, can } from "@/lib/rbac";
import { BarraOperations, PresenzeTabs } from "./PresenzeTabs";
import { SePagina } from "@/components/SuPagine";
import { schedeGls } from "../schedeGls";
import { Tabs } from "../fatture-amazon/Tabs";
import { percorsoPresenzeOra } from "@/lib/percorsi";
import { Percorso } from "@/components/Percorso";
import { PrimaVolta } from "@/components/PrimaVolta";

export default async function PresenzeLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  // gli operations: solo le loro due pagine (le altre le ferma requireUser), con la loro barra
  if (user.role === "OPERATIONS") return <div><BarraOperations />{children}</div>;
  assertCan(user, "presenze.view");
  const percorso = can(user, "presenze.run") ? await percorsoPresenzeOra() : null;
  // chi di GLS vede solo le presenze tiene le schede delle presenze
  const gls = schedeGls(user), presenze = <PresenzeTabs config={can(user, "presenze.config")} />;
  return (
    <div>
      {/* le presenze di GLS stanno nel gruppo GLS del menu: lì la riga di schede è quella di GLS */}
      <SePagina inizia={["/presenze/gls"]} allora={gls.length >= 2 ? <Tabs etichetta="Pagine di GLS" schede={gls} /> : presenze} altrimenti={presenze} />
      {/* i passi sono quelli dei tracking di Amazon: nelle presenze di GLS, nelle impostazioni e nel controllo settimanale (che non è un passo) non c'entrano */}
      <SePagina inizia={["/presenze/gls", "/presenze/configurazione", "/presenze/settimanale"]} allora={null} altrimenti={<>
        <PrimaVolta id="presenze" passi={["In Archivio file carichi i tracking, i fogli delle ore delle station: uno per i dipendenti e uno per i somministrati. A fine mese anche i file di Zucchetti.", "In Verifica tracking premi «Fai la verifica», mandi le richieste alle station e segni le risposte.", "A mese finito, in Fine mese fai il controllo con Zucchetti e premi «Salva il controllo»."]} />
        {percorso && <Percorso p={percorso} />}
      </>} />
      {children}
    </div>
  );
}
