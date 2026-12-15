import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { totaliAConfronto } from "@/lib/riconciliazione";

export const dynamic = "force-dynamic";
export const metadata = { title: "Totali a confronto — FleetDSP" };

const num = (x: number | null) => (x === null ? "—" : x.toLocaleString("it-IT"));

/** Gli stessi totali nelle varie pagine, con la regola di ognuna e la differenza spiegata (review del 15/12/2026). */
export default async function TotaliPage() {
  await requireSuperAdmin();
  const blocchi = await totaliAConfronto();
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Controlli" title="Totali a confronto"
        subtitle="Persone e mezzi si contano in modo diverso nelle varie pagine: chi è in forza oggi, chi ha avuto una busta il mese scorso, i furgoni per le rotte o tutta la flotta. Qui ogni totale è rifatto con la regola della sua pagina, dagli stessi dati, e le differenze hanno un nome." />
      <p className="text-sm"><Link className="text-brand underline" href="/controlli">← Tutti i controlli</Link></p>
      {blocchi.map((b) => (
        <section key={b.titolo} className="card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">{b.titolo}<Guida cosa={`I totali di «${b.titolo}» come li mostrano le varie pagine.`} da={b.periodo} come="Ogni riga rifà il conto con la regola della pagina indicata; sotto, quanto pesa ogni motivo di differenza." perche="Perché due numeri diversi non sembrino un errore: contano cose diverse." /></h2>
          <p className="mb-2 text-xs text-ink-muted">Periodo: {b.periodo}</p>
          <div className="overflow-x-auto"><table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="La pagina che mostra il totale." da="Menu del sito.">Pagina</ThSpiegato>
              <ThSpiegato cosa="Come lo chiama la pagina.">Etichetta</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Il totale con la regola di quella pagina, calcolato adesso." come="Stessa funzione della pagina.">Totale</ThSpiegato>
              <ThSpiegato cosa="Cosa conta e cosa lascia fuori.">Regola</ThSpiegato>
            </tr></thead>
            <tbody>{b.voci.map((v) => (
              <tr key={v.pagina + v.etichetta}><td><Link className="text-brand underline" href={v.href}>{v.pagina}</Link></td><td>{v.etichetta}</td><td className="text-right font-mono text-base font-bold">{num(v.valore)}</td><td className="text-xs text-ink-muted">{v.regola}</td></tr>
            ))}</tbody>
          </table></div>
          {b.differenze.length > 0 && (
            <div className="mt-3">
              <h3 className="text-sm font-semibold">Da cosa vengono le differenze</h3>
              <ul className="mt-1 flex flex-col gap-0.5 text-sm">{b.differenze.map((d) => <li key={d.testo} className="flex gap-2"><span className="w-12 shrink-0 text-right font-mono font-semibold">{num(d.valore)}</span><span>{d.testo}</span></li>)}</ul>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
