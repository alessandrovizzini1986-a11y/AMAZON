import Link from "next/link";
import { Guida } from "@/components/Guida";
import type { RigaMeseAdecco } from "@/domain/personale/oreAdecco";

const h = (x: number) => x.toLocaleString("it-IT", { maximumFractionDigits: 1 });
const nomeMese = (m: string) => new Date(`${m}-15T00:00:00Z`).toLocaleDateString("it-IT", { month: "long", year: "numeric", timeZone: "UTC" });
const ESITO: Record<RigaMeseAdecco["esito"], [string, string]> = {
  PAGA_DI_PIU: ["Adecco paga più del tracking", "badge-danger"], SOLO_ADECCO: ["Pagato da Adecco, non nel tracking", "badge-danger"],
  PAGA_DI_MENO: ["Adecco paga meno del tracking", "badge-warn"], SOLO_TRACKING: ["Nel tracking, non pagato da Adecco", "badge-warn"], UGUALE: ["Uguale", "badge-ok"],
};
const ORDINE: RigaMeseAdecco["esito"][] = ["SOLO_ADECCO", "PAGA_DI_PIU", "SOLO_TRACKING", "PAGA_DI_MENO"];
const pagate = (o: RigaMeseAdecco["tracking"]) => o.lavoro + o.straord + o.suppl;

/** Ore pagate da Adecco contro il tracking salvato, per persona, nel mese (somministrati STD Amazon). */
export function ConfrontoAdecco({ d, url }: { d: { mesi: string[]; mese: string | null; righe: RigaMeseAdecco[]; trackingSalvatoIl: string | null }; url: (mese: string) => string }) {
  const titolo = (
    <h2 className="text-[19px] font-semibold">Ore pagate da Adecco contro il tracking (STD)<Guida cosa={"Per ogni somministrato, le ore che Adecco paga nel mese (lavorate, straordinario, supplementare) contro le stesse ore scritte dalla station nel tracking."} da={"il Report ore lavorate di Adecco (Costi → Consuntivo) e le ore del tracking salvate da Presenze → Fine mese"} come={"Persone abbinate per codice fiscale, poi per nome. Differenza = ore pagate − ore del tracking; sotto un'ora non conta. Le ore di Accordo del tracking non si confrontano (le paga l'azienda a parte, non Adecco): sono nell'ultima colonna. Nelle domeniche e nei festivi lavorati Adecco paga la Maggiorazione al 50% invece dello Stipendio: quelle ore contano come lavorate. Il dettaglio giorno per giorno è in Presenze → Fine mese."} perche={"Ore pagate e non lavorate si contestano ad Adecco; ore lavorate e non pagate il lavoratore le reclamerà."}  /></h2>
  );
  if (!d.mese) return <section id="adecco" className="card p-4 text-sm">{titolo}<p className="mt-1 text-ink-muted">Serve un mese con il Report ore lavorate di Adecco (caricalo in <Link className="underline" href="/costi/consuntivo">Costi → Consuntivo</Link>) e il tracking salvato da Presenze → Fine mese.</p></section>;
  const conta = (e: RigaMeseAdecco["esito"]) => d.righe.filter((r) => r.esito === e);
  const piu = [...conta("PAGA_DI_PIU"), ...conta("SOLO_ADECCO")], meno = [...conta("PAGA_DI_MENO"), ...conta("SOLO_TRACKING")];
  const ore = (xs: RigaMeseAdecco[]) => Math.abs(xs.reduce((t, r) => t + r.differenza, 0));
  const diverse = d.righe.filter((r) => r.esito !== "UGUALE").sort((a, b) => ORDINE.indexOf(a.esito) - ORDINE.indexOf(b.esito) || Math.abs(b.differenza) - Math.abs(a.differenza));
  return (
    <section id="adecco" className="card flex flex-col gap-3 p-4 md:p-5">
      {titolo}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {d.mesi.map((m) => <Link key={m} href={url(m)} className={m === d.mese ? "btn-primary" : "btn-secondary"}>{nomeMese(m)}</Link>)}
        {d.trackingSalvatoIl && <span className="text-xs text-ink-muted">tracking salvato il {new Date(d.trackingSalvatoIl).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}: se hai ricaricato i file dopo, rifai Presenze → Fine mese</span>}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-control border border-line p-3"><div className="text-xs text-ink-muted">Persone confrontate</div><div className="text-xl font-semibold tabular-nums">{d.righe.length}</div><div className="text-xs text-ink-muted">{conta("UGUALE").length} uguali</div></div>
        <div className="rounded-control border border-line p-3"><div className="text-xs text-ink-muted">Adecco paga di più</div><div className="text-xl font-semibold tabular-nums text-danger">{piu.length}</div><div className="text-xs text-ink-muted">{h(ore(piu))} h in più</div></div>
        <div className="rounded-control border border-line p-3"><div className="text-xs text-ink-muted">Adecco paga di meno</div><div className="text-xl font-semibold tabular-nums text-warn">{meno.length}</div><div className="text-xs text-ink-muted">{h(ore(meno))} h in meno</div></div>
        <div className="rounded-control border border-line p-3"><div className="text-xs text-ink-muted">Dettaglio giorno per giorno</div><Link className="text-sm text-brand underline" href="/presenze/fine-mese">Presenze → Fine mese</Link></div>
      </div>
      {!diverse.length ? <p className="text-sm text-ok">Nessuna differenza nel mese.</p> : (
        <div className="overflow-x-auto"><table className="table-base text-sm">
          <thead><tr><th>Station</th><th>Lavoratore</th><th>Esito</th><th className="text-right">Tracking h</th><th className="text-right">Adecco h</th><th className="text-right">Differenza h</th><th className="text-right">di cui straord. + suppl. Adecco</th><th className="text-right">Accordo nel tracking h</th></tr></thead>
          <tbody>{diverse.map((r) => (
            <tr key={`${r.cf}|${r.nome}`}>
              <td>{r.station || "—"}</td><td>{r.nome}</td><td><span className={ESITO[r.esito][1]}>{ESITO[r.esito][0]}</span></td>
              <td className="text-right font-mono">{h(pagate(r.tracking))}</td><td className="text-right font-mono">{h(pagate(r.adecco))}</td>
              <td className="text-right font-mono">{r.differenza > 0 ? "+" : ""}{h(r.differenza)}</td><td className="text-right font-mono">{h(r.adecco.straord + r.adecco.suppl)}</td><td className="text-right font-mono text-ink-muted">{r.accordo ? h(r.accordo) : ""}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </section>
  );
}
