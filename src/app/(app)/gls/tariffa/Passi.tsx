import Link from "next/link";
import { Guida } from "@/components/Guida";
import { CaricaFileGls } from "../file/CaricaFileGls";
import { NonCe } from "../file/NonCe";
import { CaricaTariffa } from "./CaricaTariffa";
import { daFareQui, inFrase, type Passo } from "./sintesi";

const DOVE: Partial<Record<Passo["id"], { href: string; nome: string }>> = { TARGHE: { href: "/gls/controllo?mezzi=1#targhe", nome: "Vedi le targhe" }, OFFERTA: { href: "#carica-offerta", nome: "Carica l'Excel" } };

/** I file da caricare, uno dopo l'altro: il sito dice quale serve adesso, con il nome già scritto, e riconosce da solo quello che arriva. */
export function Passi({ passi, daGuardare }: { passi: Passo[]; daGuardare: number }) {
  const aperti = daFareQui(passi), adesso = aperti[0] ?? null;
  return (
    <div className="flex flex-col gap-5" id="carica">
      <section className="card flex flex-col gap-4 p-4 md:p-5">
        <div>
          <h2 className="text-[19px] font-semibold">Che file servono adesso?<Guida cosa="I file che tengono aggiornata questa pagina, dal più importante, e cosa manca." da="I file di GLS già caricati, dal primo giorno del mese scorso fino a ieri." come="Per ogni giorno di lavoro il sito guarda se il file c'è. Un file si riconosce da quello che ha dentro, mai dal nome: se è quello sbagliato non entra e il sito dice perché. Lo stesso file due volte non fa danni." perche="Così si carica sempre il file giusto e non resta un giorno vuoto." /></h2>
          <p className="mt-1">{adesso ? <>Da fare: <b>{inFrase(adesso.titolo)}</b>. {adesso.stato}.</> : "✓ Hai tutto: la pagina è aggiornata fino a ieri."}</p>
          {daGuardare > 0 && <p className="mt-2 rounded-control bg-warn-soft px-3 py-2 text-sm">{daGuardare === 1 ? "Un file non torna con i suoi totali e resta" : `${daGuardare} file non tornano con i loro totali e restano`} fuori dai numeri. <Link className="font-semibold underline" href="/gls/file#verificare">Guarda</Link></p>}
        </div>
        <ol className="flex flex-col gap-2">
          {passi.map((p, i) => (
            <li key={p.id} className={`rounded-control border p-3 ${p.fatto ? "border-line" : p === adesso ? "border-brand bg-brand-light" : "border-warn"}`}>
              <div className="flex items-start gap-3">
                <span aria-hidden className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${p.fatto ? "bg-ok-soft text-ok" : "bg-surface-raised"}`}>{p.fatto ? "✓" : i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p><b>{p.titolo}</b> <span className={p.fatto ? "text-ink-muted" : "font-semibold"}>· {p.stato}</span></p>
                  <p className="text-sm text-ink-muted">{p.serve}</p>
                  {!p.fatto && DOVE[p.id] && (DOVE[p.id]!.href.startsWith("#") ? <a className="mt-1 inline-block text-sm font-semibold text-brand underline" href={DOVE[p.id]!.href}>{DOVE[p.id]!.nome}</a> : <Link className="mt-1 inline-block text-sm font-semibold text-brand underline" href={DOVE[p.id]!.href}>{DOVE[p.id]!.nome}</Link>)}
                  {p.mancano.length > 0 && (
                    <details open={p === adesso} className="mt-1 text-sm">
                      <summary className="cursor-pointer font-semibold text-brand">Quali file cercare</summary>
                      <ul className="mt-1 flex flex-col gap-1.5">
                        {p.mancano.slice(0, 12).map((f) => <li key={`${f.giorno}${f.tipo}`} className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="[overflow-wrap:anywhere]"><b>{f.nome}</b> per il {f.giorno.slice(8)}/{f.giorno.slice(5, 7)}: {f.cosa}.</span><NonCe giorno={f.giorno} tipi={[f.tipo]} assente piccolo>Non c&apos;è</NonCe></li>)}
                        {p.mancano.length > 12 && <li className="text-ink-muted">…e altri {p.mancano.length - 12}. <Link className="underline" href="/gls/file#manca">Vedi tutto</Link></li>}
                      </ul>
                    </details>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section className="card scroll-mt-28 p-4 md:p-5" id="carica-giorno">
        <h3 className="font-semibold">I file di ogni giorno</h3>
        <p className="mb-3 text-sm text-ink-muted">Stanno nelle cartelle di OneDrive. Trascinali tutti insieme: il sito mette ognuno al suo posto.</p>
        <CaricaFileGls offertaA="Offerta e documenti" />
      </section>
      <CaricaTariffa />
    </div>
  );
}
