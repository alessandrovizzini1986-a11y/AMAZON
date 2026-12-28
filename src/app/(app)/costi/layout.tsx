import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { meseScritto } from "@/lib/mesi";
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

const eur = (v: number) => v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
const it = (s: string) => s.split("-").reverse().join("/");
const tariffa = (voce: string) => (voce === "TRASFERTA" ? "Trasferta" : voce === "TRASFERTA_GLS" ? "Trasferta GLS" : "Extra domenica");
const giorni = (n = 0) => `${n} ${n === 1 ? "giorno" : "giorni"}`;

export default async function CostiLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  // chi segue le penali di GLS qui apre solo quella pagina (`soloPenaliGls`): niente schede, avvisi e letture dei costi
  if (can(user, "gls.penali")) return children;
  if (!can(user, "costi.view")) redirect("/");
  const [allerte, versioni, mog, percorsi, metaMese] = await Promise.all([allerteTariffe(), versioniCDL(), versioniMog(), can(user, "costi.run") ? percorsiCosti() : Promise.resolve([]), percorsoMetaMeseOra(user)]);
  const ultima = versioni[0];
  const vecchia = ultima && etaMesi(ultima.mese) > 3;
  const schede = schedeCosti(user);
  // ogni avviso ha anche il suo nome corto: nelle schede dopo la prima si legge solo quello, con il collegamento (AvvisiCosti)
  const avvisi: (Avviso & { breve: string })[] = [
    ...allerte.map((a) => ({ id: `tar-${a.voce}`, breve: `${tariffa(a.voce)}: da ${eur(a.precedente ?? 0)} a ${eur(a.valore!)} € al giorno dal ${it(a.validaDal!)}`, testo: <><b>{tariffa(a.voce)}: da {eur(a.precedente ?? 0)} a {eur(a.valore!)} € al giorno dal {it(a.validaDal!)}</b>, tra {giorni(a.giorni)}. Il conto usa già la tariffa giusta per ogni giorno: non devi fare niente. <Link className="underline" href="/costi/parametri?sezione=tariffe">Vedi le tariffe</Link></> })),
    ...(mog[0] && (Date.now() - Date.parse(mog[0].versione)) / 864e5 > GIORNI_FILE_MOG ? [{ id: "mog", breve: "File MOG di Adecco: vecchio", testo: <>Il file MOG di Adecco è del {it(mog[0].versione)}, più di {GIORNI_FILE_MOG} giorni fa. Chiedi quello nuovo al referente dell&apos;agenzia e <Link className="underline" href="/costi/parametri?sezione=mog">caricalo</Link>.</> }] : []),
    ...(!ultima ? [{ id: "cdl", grave: true, breve: "Manca il file dei costi delle persone (CDL)", testo: <>Manca il file dei costi delle persone (CDL): senza, non posso stimare la busta dei dipendenti. <Link className="underline" href="/costi/parametri?sezione=anagrafica">Caricalo</Link>.</> }] : []),
    ...(vecchia ? [{ id: "cdl-vecchia", breve: "File dei costi delle persone (CDL): vecchio", testo: <>Il file dei costi delle persone (CDL) è di {meseScritto(ultima.mese)}, più di 3 mesi fa. Chiedi a HR quello nuovo e <Link className="underline" href="/costi/parametri?sezione=anagrafica">caricalo</Link>.</> }] : []),
  ];
  // chi ha una pagina nascosta legge il passo, ma senza un collegamento che lo rimanderebbe indietro
  const stimaMeta = metaMese && { ...metaMese, passi: metaMese.passi.map((x) => (x.href && !puoAprire(user, x.href.split(/[?#]/)[0]) ? { ...x, href: undefined } : x)) };
  const passiDi = (id: string) => { const p = percorsi.find((x) => x.id === id); return p ? <Percorso p={p} /> : null; };
  const riepilogo = schede.find((x) => x.href === "/costi") ?? null;
  return (
    <div>
      <SuPagine tranne={["/costi/ferie"]}><Tabs etichetta="Sezioni Costo del personale Amazon" schede={schede} invece={inveceGls(user)} /></SuPagine>
      {/* sotto /costi/gls (Mandati compresi) passi e avvisi di Amazon non c'entrano: resta, per intero, la tariffa di trasferta di GLS.
          In Ferie e permessi non serve niente di tutto questo */}
      <SePagina inizia={["/costi/gls"]} allora={<Avvisi avvisi={avvisi.filter((a) => a.id === "tar-TRASFERTA_GLS")} />} altrimenti={null} />
      <SePagina inizia={["/costi/gls", "/costi/ferie"]} allora={null} altrimenti={<>
        {/* ogni lavoro ha i suoi passi solo nella pagina in cui si fa: sulle altre venivano prima della risposta (26/12/2026) */}
        <SuPagine solo={["/costi/fine-mese"]}>
          <PrimaVolta id="costi" passi={["Prima guarda in Parametri e anagrafica che il file dei costi delle persone (CDL) e le tariffe siano aggiornati.", "Qui premi Calcola costi, guarda cosa è rosso e salva le due stime: somministrati e dipendenti.", "Quando arrivano la fattura dell'agenzia e le paghe, caricale in Consuntivo e guarda di quanto si è sbagliata la stima."]} />
          {passiDi("costi-fine-mese")}
        </SuPagine>
        <SuPagine solo={["/costi/consuntivo"]}>{passiDi("costi-consuntivo")}</SuPagine>
        {/* solo dal venerdì prima del terzo lunedì, e finché non è scaricato un foglio con tutti i file */}
        {stimaMeta && <SuPagine solo={["/costi/meta-mese"]}><Percorso p={stimaMeta} /></SuPagine>}
        <AvvisiCosti brevi={avvisi.map((a) => a.breve)} grave={avvisi.some((a) => a.grave)} dove={riepilogo?.href ?? null} nome={riepilogo?.label ?? ""}>
          <Avvisi avvisi={avvisi} />
        </AvvisiCosti>
      </>} />
      {children}
    </div>
  );
}
