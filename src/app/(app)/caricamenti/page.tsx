import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { PallinoSemaforo } from "@/components/Semaforo";
import { dataLeggibile } from "@/domain/semafori";
import { caricamenti } from "@/lib/caricamenti";

export const dynamic = "force-dynamic";
export const metadata = { title: "Caricamenti del mese — FleetDSP" };

const CHI = { tu: "Lo carichi tu", sessione: "Lo dai a Claude", "da solo": "Si aggiorna da solo" } as const;

export default async function CaricamentiPage() {
  await requireSuperAdmin();
  const c = await caricamenti();
  const gruppi = [...new Set(c.map((x) => x.gruppo))];
  const indietro = c.filter((x) => x.stato === "guarda").length, mai = c.filter((x) => x.stato === "nd").length;
  const da = "l'ultimo periodo salvato da ogni caricamento";
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Archivio e impostazioni" title="Caricamenti del mese" subtitle="Tutti i file che entrano nel sito, in un posto solo: fino a quando è caricato ognuno e dove si carica. La vedi solo tu." />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="card p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">File seguiti<Guida cosa="Quanti file diversi alimentano il sito." da={da} come="Conta le righe di questa pagina." /></div><div className="mt-1 text-2xl font-bold tabular-nums">{c.length}</div></div>
        <div className="card p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">A posto<Guida cosa="File caricati di recente." da={da} come="L'ultimo periodo coperto è dentro la tolleranza del file (per esempio 45 giorni per un file mensile)." /></div><div className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">{c.length - indietro - mai}</div></div>
        <div className="card p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Indietro<Guida cosa="File il cui ultimo periodo è vecchio." da={da} come="Giorni passati dalla fine dell'ultimo periodo oltre la tolleranza del file." perche="Le pagine che usano quel file mostrano dati non aggiornati o una stima." /></div><div className={`mt-1 text-2xl font-bold tabular-nums ${indietro ? "text-amber-700" : ""}`}>{indietro}</div></div>
        <div className="card p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Mai caricati<Guida cosa="File di cui il sito non ha nessun dato." da={da} come="Nessuna riga salvata per quel caricamento." /></div><div className="mt-1 text-2xl font-bold tabular-nums">{mai}</div></div>
      </div>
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
  );
}
