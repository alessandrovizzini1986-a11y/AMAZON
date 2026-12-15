import { CaricaQualsiasi } from "./CaricaQualsiasi";
import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { PallinoSemaforo } from "@/components/Semaforo";
import { dataLeggibile } from "@/domain/semafori";
import { caricamenti, type Caricamento } from "@/lib/caricamenti";
import { NumeroDettaglio } from "@/components/NumeroDettaglio";
import { SchedePagina } from "@/components/SchedePagina";
import { registroCompletezza } from "@/lib/completezza";
import { RegistroCompletezza } from "./Registro";

export const dynamic = "force-dynamic";
export const metadata = { title: "Caricamenti del mese — FleetDSP" };

const CHI = { tu: "Lo carichi tu", sessione: "Lo dai a Claude", "da solo": "Si aggiorna da solo" } as const;

const STATI = { ok: "A posto", indietro: "Indietro", mai: "Mai caricati" } as const;
type StatoFiltro = keyof typeof STATI;
const nelFiltro = (x: Caricamento, f: StatoFiltro) => (f === "indietro" ? x.stato === "guarda" : f === "mai" ? x.stato === "nd" : x.stato !== "guarda" && x.stato !== "nd");

export default async function CaricamentiPage({ searchParams }: { searchParams: Promise<{ stato?: string }> }) {
  await requireSuperAdmin();
  const [tutti, registro] = await Promise.all([caricamenti(), registroCompletezza()]);
  const sp = await searchParams;
  const filtro = sp.stato && sp.stato in STATI ? (sp.stato as StatoFiltro) : null;
  const c = filtro ? tutti.filter((x) => nelFiltro(x, filtro)) : tutti;
  const gruppi = [...new Set(c.map((x) => x.gruppo))];
  const di = (f: StatoFiltro) => tutti.filter((x) => nelFiltro(x, f));
  const indietro = di("indietro").length, mai = di("mai").length, aPosto = di("ok").length;
  // anteprima al passaggio: nome del file e fin dove è caricato (solo se sono pochi)
  const anteprima = (f: StatoFiltro): [string, string][] | undefined => { const l = di(f); return l.length && l.length <= 15 ? l.map((x) => [x.file, dataLeggibile(x.finoA)]) : undefined; };
  const href = (f: StatoFiltro | null) => (f && f !== filtro ? `/caricamenti?sezione=file&stato=${f}#elenco` : "/caricamenti?sezione=file#elenco");
  const da = "l'ultimo periodo salvato da ogni caricamento";
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Archivio" title="Caricamenti del mese" subtitle="Tutti i file che entrano nel sito, in un posto solo: fino a quando è caricato ognuno e dove si carica, e il registro di completezza di ogni dato per station e mese. La vedi solo tu." />
      <CaricaQualsiasi />
      <SchedePagina etichetta="Parti della pagina" schede={[{ id: "registro", label: "Registro di completezza" }, { id: "file", label: "File, uno per uno" }]} />
      <div data-scheda="registro"><RegistroCompletezza r={registro} /></div>
      <div data-scheda="file" className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <NumeroDettaglio etichetta="File seguiti" valore={tutti.length} href={href(null)} attivo={!filtro} guida={{ cosa: "Quanti file diversi alimentano il sito.", da, come: "Conta le righe di questa pagina. Tocca il numero per vederli tutti." }} />
        <NumeroDettaglio etichetta="A posto" valore={aPosto} href={href("ok")} attivo={filtro === "ok"} anteprima={anteprima("ok")} totaleRighe={aPosto} tono={aPosto ? "ok" : undefined} guida={{ cosa: "File caricati di recente.", da, come: "L'ultimo periodo coperto è dentro la tolleranza del file (per esempio 45 giorni per un file mensile). Tocca il numero per vedere solo questi file." }} />
        <NumeroDettaglio etichetta="Indietro" valore={indietro} href={href("indietro")} attivo={filtro === "indietro"} anteprima={anteprima("indietro")} totaleRighe={indietro} tono={indietro ? "warn" : undefined} guida={{ cosa: "File il cui ultimo periodo è vecchio.", da, come: "Giorni passati dalla fine dell'ultimo periodo oltre la tolleranza del file. Tocca il numero per vedere solo questi file.", perche: "Le pagine che usano quel file mostrano dati non aggiornati o una stima." }} />
        <NumeroDettaglio etichetta="Mai caricati" valore={mai} href={href("mai")} attivo={filtro === "mai"} anteprima={anteprima("mai")} totaleRighe={mai} guida={{ cosa: "File di cui il sito non ha nessun dato.", da, come: "Nessuna riga salvata per quel caricamento. Tocca il numero per vedere solo questi file." }} />
      </div>
      <div id="elenco" className="-mb-2 scroll-mt-4">{filtro && <p className="text-sm text-ink-muted"><b className="text-ink">{STATI[filtro]} — {c.length} file</b><Link href="/caricamenti?sezione=file#elenco" className="ml-3 text-brand underline">togli il filtro</Link></p>}</div>
      {gruppi.map((gr) => (
        <section key={gr} className="card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">{gr}<Guida cosa={`I file della parte "${gr}" del sito, con l'ultimo periodo caricato.`} da={da} come="Per ogni file si legge il mese o il giorno più recente tra i dati salvati." perche="Per sapere a colpo d'occhio cosa manca prima di guardare i numeri." /></h2>
          <div className="mt-2">
            <table className="table-base text-sm">
              <thead><tr><th>File</th><th>Ogni</th><th>Caricato fino a</th><th>Stato</th><th>Chi</th><th>Dove si carica</th><th /></tr></thead>
              <tbody>
                {c.filter((x) => x.gruppo === gr).map((x) => (
                  <tr key={x.id}>
                    <td className="font-semibold">{x.file}<Guida {...x.guida} /></td>
                    <td>{x.ogni}</td>
                    <td className="font-semibold">{dataLeggibile(x.finoA)}</td>
                    <td><PallinoSemaforo livello={x.stato} etichetta={x.stato === "guarda" ? "indietro" : x.stato === "nd" ? "mai caricato" : "a posto"} /></td>
                    <td className="text-xs">{CHI[x.chi]}</td>
                    <td className="text-xs text-ink-muted">{x.dove}</td>
                    <td>{x.href && <Link className="btn-secondary" href={x.href}>{x.chi === "tu" ? "Carica" : "Apri"}</Link>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      </div>
    </div>
  );
}
