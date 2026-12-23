import { Guida } from "@/components/Guida";
import Link from "next/link";
import { meseScelto } from "@/lib/meseServer";
import { SelettoreMese } from "@/components/SelettoreMese";
import { MeseIncompleto } from "@/components/MeseIncompleto";
import { SchedePagina } from "@/components/SchedePagina";
import { PageHeader } from "@/components/ui";
import { Quota } from "@/components/Quota";
import { ETICHETTA_VOCE, VOCI_RIMBORSO } from "@/domain/fatture/rimborsi";
import { can } from "@/lib/rbac";
import { puoAprire } from "@/components/navModel";
import { stationUtente, utenteCon } from "../dati";
import { ExportRimborsi } from "./ExportRimborsi";
import { caricaRimborsi } from "./dati";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rimborsi Amazon — FleetDSP" };

const MESI = ["", "Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
const eur = (x: number | null) => (x === null ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const mesePrec = (m: string) => { const [a, b] = m.split("-").map(Number); return b === 1 ? `${a - 1}-12` : `${a}-${String(b - 1).padStart(2, "0")}`; };

/** Pagina da cui viene il costo della voce (la stessa fonte scritta in notaCosto). */
function fonteCosto(voce: string, nota: string, mese: string): { href: string; nome: string } | null {
  if (nota.includes("consuntivo")) return null; // il consuntivo contabile non ha una pagina di consultazione
  if (voce === "PARCHEGGI") return { href: "/costi/parametri", nome: "Costo del personale → Parametri" };
  if (voce === "PEDAGGI") return { href: "/carburante-telepass/telepass", nome: "Telepass" };
  if (voce === "CARBURANTE") return nota.includes("ultimo giorno") ? { href: `/fatture-amazon/carburante?mese=${mese}`, nome: "Carburante e km" } : { href: "/carburante-telepass/q8", nome: "Q8" };
  return null;
}

function Diff({ v }: { v: number | null }) {
  if (v === null) return <span className="text-ink-muted">—</span>;
  return <span className={v < -0.5 ? "font-semibold text-danger" : v > 0.5 ? "text-ok" : ""}>{eur(v)}</span>;
}

export default async function RimborsiPage({ searchParams }: { searchParams: Promise<{ mese?: string }> }) {
  const user = await utenteCon("fatturato.view");
  const solo = await stationUtente(user);
  const q = (await searchParams).mese;
  const mese = await meseScelto(q, mesePrec(new Date().toISOString().slice(0, 7)));
  const { anno, dsList, tutti, tuttiPrec, qui, fatturato } = await caricaRimborsi(solo, mese);
  // base delle percentuali: fatturato Amazon della stessa DS e dello stesso mese (tutte le DS della pagina per i totali)
  const fattDs = (m: string, ds: string) => fatturato[m]?.[ds] ?? null;
  const fattMese = (m: string) => (fatturato[m] ? dsList.reduce((s, ds) => s + (fatturato[m][ds] ?? 0), 0) : null);
  const nomeMese = `${MESI[Number(mese.slice(5, 7))]} ${anno}`;
  // i collegamenti solo verso le pagine che questo utente può aprire (il responsabile mezzi vede Rimborsi ma non il registro, Telepass o Costi)
  const puoRegistro = puoAprire(user, "/fatture-amazon/registro");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/fatture-amazon/rimborsi" title="Rimborsi"
        subtitle="Per ogni DS quanto Amazon ci ha rimborsato in fattura (parcheggi, pedaggi, carburante e training) e quanto abbiamo speso, IVA esclusa. Differenza in rosso = rimborsato meno del costo: da controllare o contestare." />
      <MeseIncompleto mesi={[mese]} domini={["fatturato", "carburante", "pedaggi", "consuntivo"]} cosa="rimborsi e costi" />
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <SelettoreMese value={mese} href="/fatture-amazon/rimborsi" />
        <ExportRimborsi anno={anno} />
        {can(user, "import.run") && <Link href="/fatture-amazon/rimborsi/consuntivo" className="btn-secondary">Carica consuntivo contabile</Link>}
      </div>

      <SchedePagina schede={[{ id: "mese", label: `${nomeMese} per DS` }, { id: "andamento", label: `Andamento ${anno} e ${anno - 1}` }, { id: "settimane", label: "Carburante per settimana" }]} />
      {qui.map((r) => (
        <section key={r.voce} data-scheda="mese" className="card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">{ETICHETTA_VOCE[r.voce]} — {nomeMese}<Guida cosa={"Per ogni station quanto Amazon ha rimborsato in fattura per questa voce e quanto ci è costata, nel mese scelto. Il numero di ogni fattura apre la fattura nel registro."} da={"Il rimborsato dalle fatture Amazon (PDF importati). Il costo dalla fonte scritta sotto il titolo: consuntivo contabile, file Telepass del mese, fatture Q8 oppure Costo del personale → Parametri."} come={"Differenza = rimborsato − costo. Le note credito vanno nella voce della fattura che stornano. Per il training al posto del costo c'è l'atteso: nuovi somministrati del mese × l'importo per training. La percentuale in piccolo è l'importo sul fatturato Amazon della stessa station nello stesso mese (tutte le righe di fattura, come in Fatturato e nel Conto economico); nel totale, sul fatturato del mese di tutte le station della tabella. Se il mese non ha fatture non c'è percentuale."} perche={"In rosso dove Amazon ha rimborsato meno del costo: è da controllare o contestare."} /></h2>
          <p className="mt-1 text-xs text-ink-muted">{r.notaCosto}{(() => { const f = fonteCosto(r.voce, r.notaCosto, mese); return f && puoAprire(user, f.href.split("?")[0]) && <> · Fonte del costo: <Link className="underline" href={f.href}>{f.nome}</Link></>; })()}{r.voce === "CARBURANTE" && r.notaCosto.includes("consuntivo") && <> · Attenzione: <Link className="underline" href={`/fatture-amazon/carburante?mese=${mese}`}>Carburante e km</Link> usa sempre le fatture Q8 fino all&apos;ultimo giorno fatturato, quindi lì la differenza può essere diversa.</>} · In piccolo sotto gli importi: % del fatturato Amazon della stessa DS nel mese (nel totale, di tutte le DS).</p>
          <div className="mt-2 overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr><th>DS</th><th className="text-right">{r.voce === "TRAINING" ? "Atteso" : "Nostro costo"}</th><th className="text-right">Rimborsato</th><th className="text-right">Differenza</th>{r.voce === "TRAINING" && <th className="text-right">Giornate</th>}<th>Fatture</th></tr></thead>
              <tbody>
                {dsList.map((ds) => { const c = r.perDs[ds]; return (
                  <tr key={ds}><td>{ds}</td><td className="text-right font-mono">{eur(c.costo)}<Quota valore={c.costo} base={fattDs(mese, ds)} su="" className="block" /></td><td className="text-right font-mono">{eur(c.rimborsato)}<Quota valore={c.rimborsato} base={fattDs(mese, ds)} su="" className="block" /></td><td className="text-right font-mono"><Diff v={c.differenza} /><Quota valore={c.differenza} base={fattDs(mese, ds)} su="" className="block" /></td>{r.voce === "TRAINING" && <td className="text-right">{c.quantita}</td>}<td className="text-xs">{c.fatture.map((n, i) => <span key={n}>{i > 0 && ", "}{puoRegistro ? <Link className="underline" href={`/fatture-amazon/registro/${encodeURIComponent(n)}`}>{n}</Link> : n}</span>)}{c.storni ? ` (${c.storni} storno)` : ""}</td></tr>
                ); })}
                <tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{eur(r.totale.costo)}<Quota valore={r.totale.costo} base={fattMese(mese)} su="" className="block" /></td><td className="text-right font-mono">{eur(r.totale.rimborsato)}<Quota valore={r.totale.rimborsato} base={fattMese(mese)} su="" className="block" /></td><td className="text-right font-mono"><Diff v={r.totale.differenza} /><Quota valore={r.totale.differenza} base={fattMese(mese)} su="" className="block" /></td>{r.voce === "TRAINING" && <td className="text-right">{r.totale.quantita}</td>}<td /></tr>
              </tbody>
            </table>
          </div>
        </section>
      ))}

      {[{ y: anno, righe: tutti }, { y: anno - 1, righe: tuttiPrec }].map(({ y, righe: rr }) => (
        <section key={y} data-scheda="andamento" className="card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">Andamento {y} (tutte le DS)<Guida cosa={"Mese per mese costo, rimborso e differenza di parcheggi, pedaggi, carburante e training, sommando tutte le station."} da={"Il rimborsato dalle fatture Amazon (PDF importati). I costi dal consuntivo contabile dove c'è; altrimenti dal file Telepass, dalle fatture Q8 e da Costo del personale → Parametri."} come={"Il mese è quello della data della riga in fattura. Differenza = rimborsato − costo. La differenza dell'anno conta solo i mesi che hanno un costo. La percentuale in piccolo è l'importo sul fatturato Amazon del mese di tutte le station (tutte le righe di fattura, come in Fatturato e nel Conto economico); nella riga Anno, sul fatturato dei mesi che entrano nel numero (per costo e differenza solo i mesi con un costo)."} perche={"Per capire se una voce è rimborsata poco tutti i mesi o solo ogni tanto."} /></h2>
          <p className="mt-1 text-xs text-ink-muted">In piccolo sotto gli importi: % del fatturato Amazon del mese, di tutte le DS (nella riga Anno, dei mesi che entrano nel numero).</p>
          <div className="mt-2 overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr><th>Mese</th>{VOCI_RIMBORSO.map((v) => <th key={v} colSpan={3} className="text-center">{ETICHETTA_VOCE[v]}</th>)}</tr>
                <tr><th />{VOCI_RIMBORSO.map((v) => [<th key={v + "c"} className="text-right">costo</th>, <th key={v + "r"} className="text-right">rimb.</th>, <th key={v + "d"} className="text-right">diff.</th>])}</tr></thead>
              <tbody>
                {rr.map((m) => (
                  <tr key={m.mese}><td><Link className="underline" href={`/fatture-amazon/rimborsi?mese=${m.mese}`}>{MESI[Number(m.mese.slice(5, 7))]}</Link></td>
                    {m.recap.map((r) => [<td key={r.voce + "c"} className="text-right font-mono">{eur(r.totale.costo)}<Quota valore={r.totale.costo} base={fattMese(m.mese)} su="" className="block" /></td>, <td key={r.voce + "r"} className="text-right font-mono">{eur(r.totale.rimborsato)}<Quota valore={r.totale.rimborsato} base={fattMese(m.mese)} su="" className="block" /></td>, <td key={r.voce + "d"} className="text-right font-mono"><Diff v={r.totale.differenza} /><Quota valore={r.totale.differenza} base={fattMese(m.mese)} su="" className="block" /></td>])}
                  </tr>
                ))}
                <tr className="font-semibold"><td>Anno</td>
                  {VOCI_RIMBORSO.map((v) => { const x = rr.map((m) => ({ ...m.recap.find((r) => r.voce === v)!.totale, f: fattMese(m.mese) ?? 0 })); const c = x.filter((t) => t.costo !== null); const cs = c.reduce((s, t) => s + t.costo!, 0), rs = x.reduce((s, t) => s + t.rimborsato, 0), rc = c.reduce((s, t) => s + t.rimborsato, 0);
                    // base: fatturato dei mesi che entrano nel numero (per costo e differenza solo i mesi con un costo)
                    const fc = c.reduce((s, t) => s + t.f, 0), fr = x.reduce((s, t) => s + t.f, 0);
                    return [<td key={v + "c"} className="text-right font-mono">{c.length ? <>{eur(cs)}<Quota valore={cs} base={fc} su="" className="block" /></> : "—"}</td>, <td key={v + "r"} className="text-right font-mono">{eur(rs)}<Quota valore={rs} base={fr} su="" className="block" /></td>, <td key={v + "d"} className="text-right font-mono"><Diff v={c.length ? Math.round((rc - cs) * 100) / 100 : null} />{c.length > 0 && <Quota valore={rc - cs} base={fc} su="" className="block" />}</td>]; })}
                </tr>
              </tbody>
            </table>
          </div>
          {y === anno && <p className="mt-2 text-xs text-ink-muted">Il mese è quello della data della riga in fattura (i parcheggi Amazon sono datati il 1° del mese). Le note credito vanno nella voce della fattura che stornano. Pedaggi: da fine aprile 2026 Amazon li rimborsa come &quot;OTR Services&quot;. La differenza dell&apos;anno conta solo i mesi con un costo. Costi parcheggio e € per training si cambiano in Costo del personale → Parametri (PARCHEGGIO_DS, TRAINING_EURO).</p>}
          {y === anno - 1 && <p className="mt-2 text-xs text-ink-muted">Costi {y} dal consuntivo contabile (Costo Effettivo, CDC 5569; parcheggi = Affitti Amazon), per mese di registrazione: possono esserci sfasamenti di un mese e conguagli.</p>}
        </section>
      ))}

      <section data-scheda="settimane" className="card p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">Carburante per settimana<Guida cosa={"Il confronto settimana per settimana tra il rimborso carburante di Amazon e la spesa Q8 sta in una pagina sola: Carburante e km → Settimane."} da={"le fatture Amazon (rimborso carburante) e i rifornimenti Q8 caricati in Carburante → Spesa Q8 del mese"} come={"Lì la settimana Amazon si calcola dalla data e i rifornimenti Q8 si contano solo fino all'ultimo giorno fatturato di ogni station. Il costo carburante di questa pagina è uguale solo quando viene dalle fatture Q8: se viene dal consuntivo contabile, lo dice la riga sotto il titolo della voce."} perche={"Un solo conto, così i numeri delle due pagine non si contraddicono."} fonte={{ href: `/fatture-amazon/carburante?mese=${mese}&sezione=settimane`, nome: "Carburante e km → Settimane" }} /></h2>
        <p className="mt-2 text-sm">Il confronto settimanale rimborso meno Q8 è in <Link className="underline" href={`/fatture-amazon/carburante?mese=${mese}&sezione=settimane`}>Carburante e km → Settimane</Link>, mese per mese e allineato ai giorni fatturati.</p>
      </section>
    </div>
  );
}
