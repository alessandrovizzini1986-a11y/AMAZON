import { quante, sommaDi } from "@/domain/righeTotale";
import Link from "next/link";
import { Guida } from "@/components/Guida";
import { NumeroDettaglio } from "@/components/NumeroDettaglio";
import type { RigaMeseAdecco } from "@/domain/personale/oreAdecco";

const h = (x: number) => x.toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" });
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
    <h2 className="text-[19px] font-semibold">Ore pagate da Adecco e ore del tracking<Guida cosa={"Per ogni somministrato, le ore che Adecco paga nel mese (lavorate, straordinario, supplementare) contro le stesse ore scritte dalla station nel tracking."} da={"il Report ore lavorate di Adecco (Costo del personale Amazon → Consuntivo) e le ore del tracking salvate da Presenze Amazon → Fine mese"} come={"Persone abbinate per codice fiscale, poi per nome. Differenza = ore pagate − ore del tracking; sotto un'ora non conta. Le ore di Accordo del tracking non si confrontano (le paga l'azienda a parte, non Adecco): sono nell'ultima colonna. Nelle domeniche e nei festivi lavorati Adecco paga la Maggiorazione al 50% invece dello Stipendio: quelle ore contano come lavorate. Il dettaglio giorno per giorno è in Presenze Amazon → Fine mese."} perche={"Ore pagate e non lavorate si contestano ad Adecco; ore lavorate e non pagate vanno date alla persona."}  /></h2>
  );
  if (!d.mese) return <section id="adecco" className="card p-4 text-sm">{titolo}<p className="mt-1 text-ink-muted">Manca un mese con tutti e due: il Report ore lavorate di Adecco (si carica in <Link className="underline" href="/costi/consuntivo">Costo del personale Amazon → Consuntivo</Link>) e il tracking salvato in Presenze Amazon → Fine mese.</p></section>;
  const conta = (e: RigaMeseAdecco["esito"]) => d.righe.filter((r) => r.esito === e);
  const piu = [...conta("PAGA_DI_PIU"), ...conta("SOLO_ADECCO")], meno = [...conta("PAGA_DI_MENO"), ...conta("SOLO_TRACKING")];
  const ore = (xs: RigaMeseAdecco[]) => Math.abs(xs.reduce((t, r) => t + r.differenza, 0));
  const diverse = d.righe.filter((r) => r.esito !== "UGUALE").sort((a, b) => ORDINE.indexOf(a.esito) - ORDINE.indexOf(b.esito) || Math.abs(b.differenza) - Math.abs(a.differenza));
  // la tabella ha due blocchi, «paga di più» e «paga di meno», con la loro ancora: le tessere portano lì; l'anteprima sono le prime righe del blocco
  const ePiu = (r: RigaMeseAdecco) => r.esito === "PAGA_DI_PIU" || r.esito === "SOLO_ADECCO";
  const prime = (xs: RigaMeseAdecco[]) => xs.slice(0, 12).map((r) => [`${r.nome}${r.station ? ` (${r.station})` : ""}`, `${r.differenza > 0 ? "+" : ""}${h(r.differenza)} h`] as [string, string]);
  const blocchi: [string, string, RigaMeseAdecco[]][] = [["adecco-piu", "Adecco paga di più", diverse.filter(ePiu)], ["adecco-meno", "Adecco paga di meno", diverse.filter((r) => !ePiu(r))]];
  const DA = "il Report ore lavorate di Adecco (Costo del personale Amazon → Consuntivo) e le ore del tracking salvate da Presenze Amazon → Fine mese";
  return (
    <section id="adecco" className="card flex flex-col gap-3 p-4 md:p-5">
      {titolo}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {d.mesi.map((m) => <Link key={m} href={url(m)} aria-current={m === d.mese ? "true" : undefined} className={`inline-flex min-h-9 items-center rounded-full border px-3 font-semibold ${m === d.mese ? "border-brand bg-brand-light text-brand" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`}>{nomeMese(m)}</Link>)}
        {d.trackingSalvatoIl && <span className="text-xs text-ink-muted">tracking salvato il {new Date(d.trackingSalvatoIl).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}: se dopo hai caricato file nuovi, rifai Fine mese</span>}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <NumeroDettaglio etichetta="Persone confrontate" valore={d.righe.length} href="#adecco-tabella" sotto={`${conta("UGUALE").length} uguali`} anteprima={[["Uguali", String(conta("UGUALE").length)], ["Adecco paga di più", String(piu.length)], ["Adecco paga di meno", String(meno.length)]]} guida={{ cosa: "Quanti somministrati del mese hanno ore sia nel Report di Adecco sia nel tracking, o in uno solo dei due.", da: DA, come: "Una persona per riga del confronto; uguali = differenza sotto un'ora. Tocca il numero per la tabella delle persone con ore diverse.", perche: "Dà la misura del confronto prima delle differenze." }} />
        <NumeroDettaglio etichetta="Adecco paga di più" valore={piu.length} href="#adecco-piu" tono={piu.length ? "danger" : undefined} sotto={`${h(ore(piu))} h in più`} anteprima={prime(blocchi[0][2])} totaleRighe={piu.length} guida={{ cosa: "Persone a cui Adecco paga più ore di quelle scritte nel tracking, o che il tracking non ha.", da: DA, come: "Differenza = ore pagate − ore del tracking, sopra un'ora. Tocca il numero per le loro righe nella tabella.", perche: "Sono ore da contestare ad Adecco." }} />
        <NumeroDettaglio etichetta="Adecco paga di meno" valore={meno.length} href="#adecco-meno" tono={meno.length ? "warn" : undefined} sotto={`${h(ore(meno))} h in meno`} anteprima={prime(blocchi[1][2])} totaleRighe={meno.length} guida={{ cosa: "Persone a cui Adecco paga meno ore di quelle scritte nel tracking, o che Adecco non paga.", da: DA, come: "Differenza = ore pagate − ore del tracking, sotto meno un'ora. Tocca il numero per le loro righe nella tabella.", perche: "Sono ore da far pagare ad Adecco." }} />
        <div className="rounded-control border border-line p-3"><div className="text-xs text-ink-muted">Giorno per giorno</div><Link className="text-sm text-brand underline" href="/presenze/fine-mese">Presenze Amazon → Fine mese</Link></div>
      </div>
      {!diverse.length ? <p className="text-sm text-ok">✓ Nessuna differenza, su {d.righe.length} persone confrontate.</p> : (
        <div id="adecco-tabella" className="scroll-mt-4 overflow-x-auto"><table className="table-base text-sm">
          <thead><tr><th>Station</th><th>Lavoratore</th><th>Esito</th><th className="text-right">Tracking h</th><th className="text-right">Adecco h</th><th className="text-right">Differenza h</th><th className="text-right">di cui straord. + suppl. Adecco</th><th className="text-right">Accordo nel tracking h</th></tr></thead>
          {blocchi.filter(([, , xs]) => xs.length).map(([id, nome, xs]) => <tbody key={id}><tr id={id} className="scroll-mt-4"><td colSpan={8} className="bg-surface text-xs font-semibold uppercase tracking-wide text-ink-muted">{nome} — {xs.length} {xs.length === 1 ? "persona" : "persone"}</td></tr>{xs.map((r) => (
            <tr key={`${r.cf}|${r.nome}`}>
              <td>{r.station || "—"}</td><td>{r.nome}</td><td><span className={ESITO[r.esito][1]}>{ESITO[r.esito][0]}</span></td>
              <td className="text-right font-mono">{h(pagate(r.tracking))}</td><td className="text-right font-mono">{h(pagate(r.adecco))}</td>
              <td className="text-right font-mono">{r.differenza > 0 ? "+" : ""}{h(r.differenza)}</td><td className="text-right font-mono">{h(r.adecco.straord + r.adecco.suppl)}</td><td className="text-right font-mono text-ink-muted">{r.accordo ? h(r.accordo) : ""}</td>
            </tr>
          ))}</tbody>)}
          {(() => { const p = sommaDi(diverse, (r) => pagate(r.tracking)), a = sommaDi(diverse, (r) => pagate(r.adecco)), dif = Math.round(sommaDi(diverse, (r) => r.differenza) * 100) / 100, acc = sommaDi(diverse, (r) => r.accordo); return (
            <tfoot><tr className="font-semibold"><td>Totale</td><td>{quante(diverse.length, "persona", "persone")}</td><td></td><td className="text-right font-mono">{h(p)}</td><td className="text-right font-mono">{h(a)}</td><td className="text-right font-mono">{dif > 0 ? "+" : ""}{h(dif)}</td><td className="text-right font-mono">{h(sommaDi(diverse, (r) => r.adecco.straord + r.adecco.suppl))}</td><td className="text-right font-mono text-ink-muted">{acc ? h(acc) : ""}</td></tr></tfoot>); })()}
        </table></div>
      )}
    </section>
  );
}
