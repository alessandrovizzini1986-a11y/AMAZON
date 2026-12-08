import { Guida } from "@/components/Guida";
import Link from "next/link";
import { meseScelto } from "@/lib/meseServer";
import { SelettoreMese } from "@/components/SelettoreMese";
import { SchedePagina } from "@/components/SchedePagina";
import { PageHeader } from "@/components/ui";
import { ETICHETTA_VOCE, VOCI_RIMBORSO } from "@/domain/fatture/rimborsi";
import { can } from "@/lib/rbac";
import { stationUtente, utenteCon } from "../dati";
import { ExportRimborsi } from "./ExportRimborsi";
import { caricaRimborsi } from "./dati";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rimborsi Amazon — FleetDSP" };

const MESI = ["", "Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
const eur = (x: number | null) => (x === null ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const mesePrec = (m: string) => { const [a, b] = m.split("-").map(Number); return b === 1 ? `${a - 1}-12` : `${a}-${String(b - 1).padStart(2, "0")}`; };

function Diff({ v }: { v: number | null }) {
  if (v === null) return <span className="text-ink-muted">—</span>;
  return <span className={v < -0.5 ? "font-semibold text-danger" : v > 0.5 ? "text-ok" : ""}>{eur(v)}</span>;
}

export default async function RimborsiPage({ searchParams }: { searchParams: Promise<{ mese?: string }> }) {
  const user = await utenteCon("fatturato.view");
  const solo = await stationUtente(user);
  const q = (await searchParams).mese;
  const mese = await meseScelto(q, mesePrec(new Date().toISOString().slice(0, 7)));
  const { anno, dsList, tutti, tuttiPrec, settimane, qui } = await caricaRimborsi(solo, mese);
  const nomeMese = `${MESI[Number(mese.slice(5, 7))]} ${anno}`;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Soldi · Amazon · parcheggi, pedaggi, carburante, training" title="Rimborsi"
        subtitle="Per ogni DS quanto Amazon ci ha rimborsato in fattura e quanto abbiamo speso, IVA esclusa. Differenza in rosso = rimborsato meno del costo: da controllare o contestare." />
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <SelettoreMese value={mese} href="/fatture-amazon/rimborsi" />
        <ExportRimborsi anno={anno} />
        {can(user, "import.run") && <Link href="/fatture-amazon/rimborsi/consuntivo" className="btn-secondary">Carica consuntivo contabile</Link>}
      </div>

      <SchedePagina schede={[{ id: "mese", label: `${nomeMese} per DS` }, { id: "andamento", label: `Andamento ${anno} e ${anno - 1}` }, { id: "settimane", label: "Carburante per settimana" }]} />
      {qui.map((r) => (
        <section key={r.voce} data-scheda="mese" className="card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">{ETICHETTA_VOCE[r.voce]} — {nomeMese}<Guida cosa={"Per ogni station quanto Amazon ha rimborsato in fattura per questa voce e quanto ci è costata, nel mese scelto."} da={"Il rimborsato dalle fatture Amazon (PDF importati). Il costo dalla fonte scritta sotto il titolo: consuntivo contabile, file Telepass del mese, fatture Q8 oppure Costi → Parametri."} come={"Differenza = rimborsato − costo. Le note credito vanno nella voce della fattura che stornano. Per il training al posto del costo c'è l'atteso: nuovi somministrati del mese × l'importo per training."} perche={"In rosso dove Amazon ha rimborsato meno del costo: è da controllare o contestare."} /></h2>
          <p className="mt-1 text-xs text-ink-muted">{r.notaCosto}</p>
          <div className="mt-2 overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr><th>DS</th><th className="text-right">{r.voce === "TRAINING" ? "Atteso" : "Nostro costo"}</th><th className="text-right">Rimborsato</th><th className="text-right">Differenza</th>{r.voce === "TRAINING" && <th className="text-right">Giornate</th>}<th>Fatture</th></tr></thead>
              <tbody>
                {dsList.map((ds) => { const c = r.perDs[ds]; return (
                  <tr key={ds}><td>{ds}</td><td className="text-right font-mono">{eur(c.costo)}</td><td className="text-right font-mono">{eur(c.rimborsato)}</td><td className="text-right font-mono"><Diff v={c.differenza} /></td>{r.voce === "TRAINING" && <td className="text-right">{c.quantita}</td>}<td className="text-xs">{c.fatture.join(", ")}{c.storni ? ` (${c.storni} storno)` : ""}</td></tr>
                ); })}
                <tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{eur(r.totale.costo)}</td><td className="text-right font-mono">{eur(r.totale.rimborsato)}</td><td className="text-right font-mono"><Diff v={r.totale.differenza} /></td>{r.voce === "TRAINING" && <td className="text-right">{r.totale.quantita}</td>}<td /></tr>
              </tbody>
            </table>
          </div>
        </section>
      ))}

      {[{ y: anno, righe: tutti }, { y: anno - 1, righe: tuttiPrec }].map(({ y, righe: rr }) => (
        <section key={y} data-scheda="andamento" className="card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">Andamento {y} (tutte le DS)<Guida cosa={"Mese per mese costo, rimborso e differenza di parcheggi, pedaggi, carburante e training, sommando tutte le station."} da={"Il rimborsato dalle fatture Amazon (PDF importati). I costi dal consuntivo contabile dove c'è; altrimenti dal file Telepass, dalle fatture Q8 e da Costi → Parametri."} come={"Il mese è quello della data della riga in fattura. Differenza = rimborsato − costo. La differenza dell'anno conta solo i mesi che hanno un costo."} perche={"Per capire se una voce è rimborsata poco tutti i mesi o solo ogni tanto."} /></h2>
          <div className="mt-2 overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr><th>Mese</th>{VOCI_RIMBORSO.map((v) => <th key={v} colSpan={3} className="text-center">{ETICHETTA_VOCE[v]}</th>)}</tr>
                <tr><th />{VOCI_RIMBORSO.map((v) => [<th key={v + "c"} className="text-right">costo</th>, <th key={v + "r"} className="text-right">rimb.</th>, <th key={v + "d"} className="text-right">diff.</th>])}</tr></thead>
              <tbody>
                {rr.map((m) => (
                  <tr key={m.mese}><td><Link className="underline" href={`/fatture-amazon/rimborsi?mese=${m.mese}`}>{MESI[Number(m.mese.slice(5, 7))]}</Link></td>
                    {m.recap.map((r) => [<td key={r.voce + "c"} className="text-right font-mono">{eur(r.totale.costo)}</td>, <td key={r.voce + "r"} className="text-right font-mono">{eur(r.totale.rimborsato)}</td>, <td key={r.voce + "d"} className="text-right font-mono"><Diff v={r.totale.differenza} /></td>])}
                  </tr>
                ))}
                <tr className="font-semibold"><td>Anno</td>
                  {VOCI_RIMBORSO.map((v) => { const x = rr.map((m) => m.recap.find((r) => r.voce === v)!.totale); const c = x.filter((t) => t.costo !== null); const cs = c.reduce((s, t) => s + t.costo!, 0), rs = x.reduce((s, t) => s + t.rimborsato, 0), rc = c.reduce((s, t) => s + t.rimborsato, 0);
                    return [<td key={v + "c"} className="text-right font-mono">{c.length ? eur(cs) : "—"}</td>, <td key={v + "r"} className="text-right font-mono">{eur(rs)}</td>, <td key={v + "d"} className="text-right font-mono"><Diff v={c.length ? Math.round((rc - cs) * 100) / 100 : null} /></td>]; })}
                </tr>
              </tbody>
            </table>
          </div>
          {y === anno && <p className="mt-2 text-xs text-ink-muted">Il mese è quello della data della riga in fattura (i parcheggi Amazon sono datati il 1° del mese). Le note credito vanno nella voce della fattura che stornano. Pedaggi: da fine aprile 2026 Amazon li rimborsa come &quot;OTR Services&quot;. La differenza dell&apos;anno conta solo i mesi con un costo. Costi parcheggio e € per training si cambiano in Costi → Parametri (PARCHEGGIO_DS, TRAINING_EURO).</p>}
          {y === anno - 1 && <p className="mt-2 text-xs text-ink-muted">Costi {y} dal consuntivo contabile (Costo Effettivo, CDC 5569; parcheggi = Affitti Amazon), per mese di registrazione: possono esserci sfasamenti di un mese e conguagli.</p>}
        </section>
      ))}

      <section data-scheda="settimane" className="card p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">Carburante per settimana {anno}: FuelAllowance contro Q8<Guida cosa={"Per ogni settimana Amazon il rimborso carburante (allowance), la spesa Q8 e la differenza, in totale e per station."} da={"le fatture Amazon (righe Fuel Allowance) e le fatture Q8 elaborate in Carburante e Telepass"} come={"Settimana Amazon da domenica a sabato. Q8 = importo scontato senza IVA delle carte della station nella stessa settimana. Differenza = allowance − Q8."} perche={"Per vedere in quali settimane il rimborso non copre il carburante."} /></h2>
        <p className="mt-1 text-xs text-ink-muted">Settimana Amazon (domenica–sabato). Q8 = Imp. Scontato no IVA delle carte della DS nella stessa settimana. Differenza in rosso = l&apos;allowance non copre il carburante.</p>
        <div className="mt-2 max-h-[32rem] overflow-auto">
          <table className="table-base text-sm">
            <thead><tr><th>Sett.</th><th className="text-right">Allowance</th><th className="text-right">Q8</th><th className="text-right">Diff.</th>{dsList.map((d) => <th key={d} className="text-right">{d}</th>)}</tr></thead>
            <tbody>
              {settimane.map((w) => (
                <tr key={w.week}><td>{w.week}</td><td className="text-right font-mono">{eur(w.allowance)}</td><td className="text-right font-mono">{eur(w.q8)}</td><td className="text-right font-mono"><Diff v={w.diff} /></td>{dsList.map((d) => <td key={d} className="text-right font-mono"><Diff v={w.perDs[d].diff} /></td>)}</tr>
              ))}
              <tr className="font-semibold"><td>Anno</td><td className="text-right font-mono">{eur(settimane.reduce((s, w) => s + w.allowance, 0))}</td><td className="text-right font-mono">{eur(settimane.reduce((s, w) => s + w.q8, 0))}</td><td className="text-right font-mono"><Diff v={Math.round(settimane.reduce((s, w) => s + w.diff, 0) * 100) / 100} /></td>{dsList.map((d) => <td key={d} className="text-right font-mono"><Diff v={Math.round(settimane.reduce((s, w) => s + w.perDs[d].diff, 0) * 100) / 100} /></td>)}</tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
