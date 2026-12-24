import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { GIORNI_FILE_MOG } from "@/domain/mog/fileMog";
import { Tabs } from "../fatture-amazon/Tabs";
import { SePagina, SuPagine } from "@/components/SuPagine";
import { puoAprire } from "@/components/navModel";
import { schedeCosti } from "./schede";
import { inveceGls } from "../schedeGls";
import { allerteTariffe, etaMesi, versioniCDL, versioniMog } from "./dati";
import { percorsiCosti, percorsoMetaMeseOra } from "@/lib/percorsi";
import { Percorso } from "@/components/Percorso";
import { PrimaVolta } from "@/components/PrimaVolta";
import { Avvisi, type Avviso } from "@/components/Avvisi";
import { AvvisiCosti } from "./AvvisiCosti";

const eur = (v: number) => v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const it = (s: string) => s.split("-").reverse().join("/");

export default async function CostiLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!can(user, "costi.view")) redirect("/");
  const [allerte, versioni, mog, percorsi, metaMese] = await Promise.all([allerteTariffe(), versioniCDL(), versioniMog(), can(user, "costi.run") ? percorsiCosti() : Promise.resolve([]), can(user, "costi.run") ? percorsoMetaMeseOra() : Promise.resolve(undefined)]);
  const ultima = versioni[0];
  const vecchia = ultima && etaMesi(ultima.mese) > 3;
  const schede = schedeCosti(user);
  // ogni avviso ha anche il suo nome corto: nelle schede dopo la prima si legge solo quello, con il collegamento (AvvisiCosti)
  const avvisi: (Avviso & { breve: string })[] = [
    ...allerte.map((a) => ({ id: `tar-${a.voce}`, grave: a.allerta === 7, breve: `tariffa ${a.voce === "TRASFERTA" ? "trasferta" : a.voce === "TRASFERTA_GLS" ? "trasferta GLS" : "extra domenica"} in cambio tra ${a.giorni} giorni`, testo: <><b>Cambio tariffa {a.voce === "TRASFERTA" ? "trasferta" : a.voce === "TRASFERTA_GLS" ? "trasferta GLS" : "extra domenica"} tra {a.giorni} giorni</b>: dal {it(a.validaDal!)} {eur(a.precedente ?? 0)} → {eur(a.valore!)} €/giorno. Il calcolo usa già la tariffa alla data di ogni giorno. <Link className="underline" href="/costi/parametri?sezione=tariffe">Tariffe</Link></> })),
    ...(mog[0] && (Date.now() - Date.parse(mog[0].versione)) / 864e5 > GIORNI_FILE_MOG ? [{ id: "mog", breve: "file MOG di Adecco vecchio", testo: <>Il file MOG di Adecco è del {it(mog[0].versione)}: ha più di {GIORNI_FILE_MOG} giorni. Chiedi il file aggiornato al referente dell&apos;agenzia. <Link className="underline" href="/costi/parametri?sezione=mog">File MOG</Link></> }] : []),
    ...(!ultima ? [{ id: "cdl", grave: true, breve: "manca l'anagrafica CDL", testo: <>Nessuna anagrafica CDL caricata: la stima SIC non si può fare. <Link className="underline" href="/costi/parametri?sezione=anagrafica">Caricala</Link></> }] : []),
    // l'anagrafica vecchia è già il passo 1 del percorso di chiusura (se lo vedi)
    ...(vecchia && !percorsi.length ? [{ id: "cdl-vecchia", breve: "anagrafica CDL vecchia", testo: <>L&apos;anagrafica CDL più recente è del {it(ultima.mese)}: ha più di 3 mesi. Chiedi a HR quella aggiornata. <Link className="underline" href="/costi/parametri?sezione=anagrafica">Anagrafica</Link></> }] : []),
  ];
  // chi ha una pagina nascosta legge il passo, ma senza un collegamento che lo rimanderebbe indietro
  const stimaMeta = metaMese && { ...metaMese, passi: metaMese.passi.map((x) => (x.href && !puoAprire(user, x.href.split(/[?#]/)[0]) ? { ...x, href: undefined } : x)) };
  const riepilogo = schede.find((x) => x.href === "/costi") ?? null;
  return (
    <div>
      <SuPagine tranne={["/costi/ferie"]}><Tabs etichetta="Sezioni Costo del personale" schede={schede} invece={inveceGls(user)} /></SuPagine>
      {/* sotto /costi/gls (Mandati compresi) passi e avvisi di Amazon non c'entrano: resta, per intero, la tariffa di trasferta di GLS.
          In Ferie, ROL ed ex festività non serve niente di tutto questo */}
      <SePagina inizia={["/costi/gls"]} allora={<Avvisi avvisi={avvisi.filter((a) => a.id === "tar-TRASFERTA_GLS")} />} altrimenti={null} />
      <SePagina inizia={["/costi/gls", "/costi/ferie"]} allora={null} altrimenti={<>
        <PrimaVolta id="costi" titolo="Costo del personale" passi={["A fine mese controlla in Parametri che l'anagrafica CDL e le tariffe siano aggiornate.", "In Fine mese premi Calcola costi, leggi i controlli rossi e salva le stime STD e SIC.", "Quando arrivano ADIT e paga, caricali in Consuntivo e leggi i delta."]} />
        {/* solo dal venerdì prima del terzo lunedì, e finché non è scaricato un foglio con tutti i file */}
        {stimaMeta && <Percorso p={stimaMeta} />}
        {percorsi.map((p) => <Percorso key={p.id} p={p} />)}
        <AvvisiCosti brevi={avvisi.map((a) => a.breve)} grave={avvisi.some((a) => a.grave)} dove={riepilogo?.href ?? null} nome={riepilogo?.label ?? ""}>
          <Avvisi avvisi={avvisi} />
        </AvvisiCosti>
      </>} />
      {children}
    </div>
  );
}
