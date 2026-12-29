import { requireSuperAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { Esplodi } from "@/components/Esplodi";
import { Guida } from "@/components/Guida";
import { renderMarkdown } from "@/lib/vademecum";
import { VademecumContent } from "@/app/(app)/vademecum/VademecumContent";
import { datiTariffa } from "@/lib/gls/tariffa";
import { CATEGORIE, numeriDa, numeriScritti, pesoScritto } from "@/domain/gls/tariffa";
import { CaricaTariffa } from "./CaricaTariffa";
import { ScriviNota, TogliFile } from "./Comandi";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const quando = (d: Date) => d.toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** La tariffa GLS del 2027: a che punto siamo, i file, i ragionamenti (docs/gls/PROMPT_tariffa.md). Solo il titolare. */
export default async function TariffaPage() {
  await requireSuperAdmin();
  const d = await datiTariffa();
  const [prima, ...note] = d.note, numeri = numeriDa(prima?.numeri), quanti = d.gruppi.reduce((s, g) => s + g.file.length, 0);
  const gruppi = d.gruppi.filter((g) => g.file.length);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/gls/tariffa" title="Tariffa GLS" subtitle="L'offerta del 2027: numeri, file da scaricare e il perché. La vedi solo tu." />

      {prima ? (
        <section className="card flex flex-col gap-4 p-5" id="in-breve">
          <div>
            <h2 className="text-[17px] font-semibold">{prima.titolo} <Guida cosa="i numeri della tariffa su cui stai trattando" da="i file qui sotto: li ha scritti chi ha fatto l'analisi, il sito non li ricalcola" perche="prima di una chiamata servono subito, senza aprire l'Excel" /></h2>
            {prima.sintesi && <p className="mt-1 text-sm">{prima.sintesi}</p>}
          </div>
          {numeri.length > 0 && (
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {numeri.map((x) => (
                <div key={x.nome} className="flex flex-col rounded-control border border-line bg-surface-raised p-3">
                  <dt className="text-[13px] font-semibold text-ink-muted">{x.nome}</dt>
                  <dd className="mt-1 text-[22px] font-bold leading-tight tabular-nums md:text-[26px]">{x.valore}</dd>
                  {x.sotto && <dd className="mt-1 text-[13px] leading-snug text-ink-muted">{x.sotto}</dd>}
                </div>
              ))}
            </dl>
          )}
          <VademecumContent html={renderMarkdown(prima.testo)} />
          <p className="flex flex-wrap items-center gap-3 text-xs text-ink-muted">Scritto il {quando(prima.scrittaIl)} da {prima.scrittaDa}. <ScriviNota nota={{ id: prima.id, titolo: prima.titolo, sintesi: prima.sintesi, testo: prima.testo, numeri: numeriScritti(numeri) }} /></p>
        </section>
      ) : <p className="card p-5 text-sm text-ink-muted">Non c&apos;è ancora nessun appunto: scrivi il primo in fondo alla pagina.</p>}

      <section className="flex flex-col gap-4" id="file">
        <h2 className="text-lg font-semibold">{quanti === 0 ? "I file: non ce n'è ancora nessuno" : quanti === 1 ? "Un file da scaricare" : `I ${quanti} file da scaricare`}</h2>
        {gruppi.map((g) => {
          const elenco = (
            <ul className="mt-3 divide-y divide-line">
              {g.file.map((f) => (
                <li key={f.id} className="flex flex-col gap-2 py-3 md:flex-row md:items-center md:gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold [overflow-wrap:anywhere]">{f.nome}</p>
                    {f.nota && <p className="text-sm">{f.nota}</p>}
                    <p className="text-xs text-ink-muted">{quando(f.caricatoIl)} · {pesoScritto(f.dimensione)}</p>
                    {f.prima.length > 0 && (
                      <details className="mt-1 text-sm">
                        <summary className="cursor-pointer text-brand">{f.prima.length === 1 ? "Una versione di prima" : `${f.prima.length} versioni di prima`}</summary>
                        <ul className="mt-1 flex flex-col gap-1">{f.prima.map((v) => <li key={v.id}><a className="text-brand underline" href={`/api/gls/tariffa/${v.id}`} download>{quando(v.caricatoIl)}</a> <span className="text-ink-muted">· {pesoScritto(v.dimensione)}</span></li>)}</ul>
                      </details>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <a className="btn-primary h-11" href={`/api/gls/tariffa/${f.id}`} download aria-label={`Scarica ${f.nome}`}>Scarica</a>
                    <TogliFile id={f.id} nome={f.nome} />
                  </div>
                </li>
              ))}
            </ul>
          );
          // in vista solo quello che si manda: il resto si apre, così i ragionamenti non finiscono in fondo a un elenco lungo
          return g.categoria === "CONSEGNA"
            ? <div key={g.categoria} className="card p-4 md:p-5"><h3 className="font-semibold">{CATEGORIE.CONSEGNA.nome}</h3><p className="text-sm text-ink-muted">{CATEGORIE.CONSEGNA.spiega}</p>{elenco}</div>
            : <Esplodi key={g.categoria} id={`file-${g.categoria.toLowerCase()}`} titolo={CATEGORIE[g.categoria].nome} riassunto={`${g.file.length === 1 ? "Un file" : `${g.file.length} file`}. ${CATEGORIE[g.categoria].spiega}`}>{elenco}</Esplodi>;
        })}
        <CaricaTariffa />
        {d.tolti.length > 0 && (
          <Esplodi id="tolti" titolo="File tolti dall'elenco" riassunto={`${d.tolti.length}: si possono ancora scaricare o rimettere`}>
            <ul className="flex flex-col gap-2 text-sm">{d.tolti.map((f) => <li key={f.id} className="flex flex-wrap items-center gap-x-3 gap-y-1"><a className="text-brand underline [overflow-wrap:anywhere]" href={`/api/gls/tariffa/${f.id}`} download>{f.nome}</a><span className="text-ink-muted">{quando(f.caricatoIl)} · {pesoScritto(f.dimensione)}</span><TogliFile id={f.id} nome={f.nome} rimetti /></li>)}</ul>
          </Esplodi>
        )}
      </section>

      <section className="flex flex-col gap-3" id="ragionamenti">
        <h2 className="text-lg font-semibold">I ragionamenti: perché quei numeri</h2>
        {note.map((x) => (
          <Esplodi key={x.id} id={`nota-${x.id}`} titolo={x.titolo} riassunto={x.sintesi || undefined}>
            <VademecumContent html={renderMarkdown(x.testo)} />
            <p className="mt-3 flex flex-wrap items-center gap-3 text-xs text-ink-muted">Scritto il {quando(x.scrittaIl)} da {x.scrittaDa}. <ScriviNota nota={{ id: x.id, titolo: x.titolo, sintesi: x.sintesi, testo: x.testo, numeri: numeriScritti(numeriDa(x.numeri)) }} togliere /></p>
          </Esplodi>
        ))}
        <ScriviNota nota={null} />
      </section>
    </div>
  );
}
