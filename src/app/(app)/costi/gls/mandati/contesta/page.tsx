import Link from "next/link";
import { requirePenaliGls } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { db } from "@/lib/db";
import { statoPerChiave } from "@/domain/casi";
import { datiContestazioni } from "@/lib/gls/contestaPenali";
import { oggiRoma } from "@/lib/compliance/dati";
import { Contesta } from "./Contesta";
import { rispostaContesta } from "./sintesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Contesta le penali GLS — FleetDSP" };

/** Contestare le penali di GLS (titolare 27/12/2026): da dove nasce ognuna, dove si vede la prova, il testo e il pacchetto per la mail. */
export default async function ContestaPenaliPage() {
  const titolare = !!(await requirePenaliGls()).superAdmin;
  const oggi = oggiRoma(), non = (e: unknown) => { console.error("[penali GLS] contestazioni non lette", e); return null; };
  // senza le decisioni già prese una penale mandata tornerebbe tra quelle da mandare: meglio dire che non si legge
  const [letti, salvati] = await Promise.all([datiContestazioni().catch(non), db.controlloCaso.findMany({ where: { controllo: "PENALE_GLS" } }).catch(non)]), d = salvati ? letti : null;
  const stati = statoPerChiave(salvati ?? [], "PENALE_GLS"), aperte = d?.xs.filter((x) => stati[x.id]?.stato !== "GESTITO") ?? [], r = rispostaContesta(aperte, oggi, d?.senzaProva.length);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/costi/gls/mandati/contesta" title="Contesta le penali GLS" subtitle="Per ogni penale: da dove nasce, dove si vede la prova e il testo da mandare." />
      {!d ? <p className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">In questo momento non riesco a leggere le penali: ricarica la pagina.</p> : <>
        <section className="card p-4 md:p-5">
          <p className="text-[26px] font-bold leading-tight">{r.grande}</p>
          <p className="mt-1 text-sm">{r.frase}<Guida cosa="Le penali dei mandati che le stampe di GLS smentiscono, non ancora decise." da="Mandati GLS, stampe di consegne e ritiri." come="Il contratto (art. 16) dà 30 giorni. Il giorno in cui il mandato arriva non è scritto: li conto dalla fine del suo mese." perche="Passati i 30 giorni, per contratto l'importo si dà per accettato." /></p>
          <h2 className="mt-4 text-[17px] font-semibold">Come si fa</h2>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm">
            <li>Leggi le penali qui sotto. Sono già scelte quelle con la prova che basta.</li>
            <li>Scarica il pacchetto: la lettera, l&apos;Excel con le prove e le righe dei file.</li>
            <li>{titolare ? "Firma la lettera." : "Fai firmare la lettera a chi può firmare per l'azienda."} Controlla sul contratto a quale società di GLS va mandata.</li>
            <li>Mandala con la <b>PEC</b> o con raccomandata: per il contratto una mail normale non vale. La PEC di GLS nel sito non c&apos;è: cercala nel contratto o chiedila al referente.</li>
            <li>Manda la stessa cosa al referente di GLS. Chiedigli se può aprire lui lo storno su ServiceNow, il loro programma.<Guida cosa="La strada interna di GLS per restituire una penale." da="Procedura PO.00 di GLS, come spiegata nel corso «Penali GLS»." come="Lo storno intero andava chiesto in 5 giorni lavorativi, in 2 giorni per le penali tra sedi, come i ritiri. Dopo, GLS può dire di no." perche="Al prossimo mandato conviene muoversi subito. Passati quei giorni resta la PEC." /></li>
            <li>{titolare ? "Torna qui e segna quelle che hai mandato." : "Di' al titolare quali sono partite, e quando: le segna lui."}</li>
          </ol>
        </section>
        <Contesta xs={d.xs} stati={stati} societa={d.societa} oggi={oggi} decide={titolare} />
      </>}
      <p className="text-sm"><Link className="text-brand underline" href="/costi/gls/mandati#non-tornano">← Penali e mandati GLS</Link></p>
    </div>
  );
}
