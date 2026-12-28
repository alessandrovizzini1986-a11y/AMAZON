import Link from "next/link";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { LineeSerie } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { addGiorni, numeroSettimana } from "@/domain/forecast/settimane";
import { confrontoSettimane, versoStation } from "@/domain/forecast/confrontoSettimane";
import type { Backtest } from "@/domain/forecast/previsione";

const n0 = (x: number) => Math.round(x).toLocaleString("it-IT", { useGrouping: "always" });
const n1 = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: "always" });
const pct = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${n1(Math.abs(x))}%`;
/** cifre da dire a voce: 10,6 milioni, 435 mila */
const tondo = (x: number) => (Math.abs(x) >= 1e6 ? `${(x / 1e6).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" })} milioni` : `${n0(x / 1000)} mila`);
const gg = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const periodo = (w: string) => `sett. ${numeroSettimana(w)}, ${gg(w)}–${gg(addGiorni(w, 6))}`;
const piuMeno = (x: number) => (x >= 0 ? "in più" : "in meno");

/** «Ci abbiamo preso?»: la risposta, quanto entra di solito quando la stima dice X, e dove si sbaglia. `questa` = la stima della settimana in corso. */
export function Confronto({ righe, ds, questa, linkDs, linkMese }: { righe: Backtest[]; ds: string | null; questa: { settimana: string; previsto: number } | null; linkDs: (ds: string) => string; linkMese: string }) {
  const c = confrontoSettimane(righe, ds);
  if (!c) return <section className="card p-5 text-sm">Non lo so ancora: serve almeno una settimana chiusa, con le rotte previste e la fattura.</section>;
  const dove = ds ? ` a ${ds}` : "", n = c.settimane.length;
  const risposta = { si: "Sì.", quasi: "Quasi.", no: "No." }[c.giudizio];
  return (
    <>
      <section className="card flex flex-col gap-4 p-4 md:p-5">
        <div>
          <h2 className="text-[19px] font-semibold">Ci abbiamo preso{dove}?<Guida cosa="Quanto avevamo previsto di fatturare e quanto è entrato davvero, nelle ultime settimane in fattura." da="le rotte previste da Amazon e le fatture Amazon" come="Previsto = le ultime rotte scritte da Amazon per quella settimana × le tariffe delle settimane prima, più gli extra per rotta. Premi e voci una tantum restano fuori da tutti e due. «Sì» = di solito si sbaglia al massimo del 3% a settimana, «Quasi» fino al 7%." perche="Per sapere quanto ti puoi fidare di «Quanto entrerà»." /></h2>
          <p className="mt-1 text-base"><b>{risposta} Di solito sbagliamo del {n1(c.medio)}% a settimana.</b> Nelle ultime {n} settimane in fattura avevamo previsto {tondo(c.previsto)} di euro e ne sono entrati {tondo(c.fatturato)}: {n0(Math.abs(c.diff))} € {piuMeno(c.diff)}.</p>
        </div>
        <div className="rounded-control bg-surface-sunken p-3 md:p-4">
          <h3 className="font-semibold">E la settimana in corso?<Guida cosa="La stima di questa settimana, e tra quali cifre finisce di solito." da="le rotte previste da Amazon, le tariffe e le settimane già in fattura" come={c.fascia ? `Per le ultime ${c.fascia.su} settimane: fatturato diviso previsto. Si tolgono il 10% più basso e il 10% più alto.` : "Servono almeno otto settimane in fattura."} perche="Una cifra sola sembra certa: la forchetta dice quanto può cambiare." /></h3>
          {questa && c.fascia ? <p className="mt-1 text-base">La stima dice <b>{n0(questa.previsto)} €</b> ({periodo(questa.settimana)}). Di solito, 8 volte su 10, entrano <b>tra {n0(questa.previsto * c.fascia.da)} e {n0(questa.previsto * c.fascia.a)} €</b>.</p>
            : <p className="mt-1 text-sm">{questa ? `La stima dice ${n0(questa.previsto)} €. Di quanto può cambiare non lo so ancora: servono più settimane in fattura.` : "Non lo so ancora: per questa settimana mancano le rotte previste."}</p>}
          <p className="mt-1 text-sm text-ink-muted">Il mese intero è in <Link className="underline" href={linkMese}>Quanto entrerà</Link>.</p>
        </div>
      </section>

      <section className="card flex flex-col gap-3 p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">Come è andata, settimana per settimana</h2>
        <p className="text-sm">La settimana più sbagliata è la {periodo(c.peggiore.settimana)}: {n0(Math.abs(c.peggiore.diff))} € {piuMeno(c.peggiore.diff)} del previsto ({pct(c.peggiore.pct)}).</p>
        <LineeSerie formato="euro" descrizione={`Previsto e fatturato${dove}, ultime ${n} settimane in fattura`}
          periodi={c.settimane.map((x, i) => ({ chiave: x.settimana, etichetta: String(numeroSettimana(x.settimana)), stretta: i % 2 === 0 ? String(numeroSettimana(x.settimana)) : "", nome: periodo(x.settimana), nota: `${n0(Math.abs(x.diff))} € ${piuMeno(x.diff)} del previsto (${pct(x.pct)})` }))} differenza={false}
          serie={[{ nome: "Fatturato", colore: COLORI.arancio, valori: c.settimane.map((x) => x.fatturato) }, { nome: "Previsto", colore: COLORI.blu, valori: c.settimane.map((x) => x.previsto), tratteggio: true }]} />
      </section>

      {!ds && <section id="dove" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">Dove sbagliamo di più</h2>
        <p className="mb-3 text-sm text-ink-muted">Ultime {n} settimane. Tocca una station per vedere solo i suoi numeri.</p>
        <div className="overflow-x-auto"><table className="table-base text-sm">
          <thead><tr>
            <ThSpiegato cosa="La station, da quella in cui si sbaglia di più.">Station</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Di quanto si sbaglia in media in una settimana, in più o in meno." come="Media delle differenze settimanali, senza segno, in % del previsto.">Di solito sbaglia</ThSpiegato>
            <ThSpiegato cosa="Se quella station fattura quasi sempre più o meno del previsto." come="Si dice solo se succede almeno due volte su tre.">Da che parte</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Quanto avevamo previsto in queste settimane." da="le rotte previste da Amazon e le tariffe">Previsto €</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Quanto è entrato, senza premi e voci una tantum." da="le fatture Amazon">Fatturato €</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Fatturato meno previsto: con il più è entrato di più.">Differenza €</ThSpiegato>
          </tr></thead>
          <tbody>{c.station.map((x) => <tr key={x.ds}><td className="font-semibold"><Link className="text-brand underline" href={linkDs(x.ds)}>{x.ds}</Link></td><td className="text-right font-mono">{n1(x.medio)}%</td><td>{versoStation(x)}</td><td className="text-right font-mono">{n0(x.previsto)}</td><td className="text-right font-mono">{n0(x.fatturato)}</td><td className="text-right font-mono font-semibold">{x.diff > 0 ? "+" : x.diff < 0 ? "−" : ""}{n0(Math.abs(x.diff))} <span data-quota className="text-xs font-normal text-ink-muted">{pct(x.pct)}</span></td></tr>)}</tbody>
          <tfoot><tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{n1(c.medio)}%</td><td className="font-normal text-ink-muted">gli errori delle station si compensano</td><td className="text-right font-mono">{n0(c.previsto)}</td><td className="text-right font-mono">{n0(c.fatturato)}</td><td className="text-right font-mono">{c.diff > 0 ? "+" : c.diff < 0 ? "−" : ""}{n0(Math.abs(c.diff))} <span data-quota className="text-xs font-normal text-ink-muted">{pct(c.pct)}</span></td></tr></tfoot>
        </table></div>
      </section>}
    </>
  );
}
