import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { personeCollegabili } from "@/lib/costoPacco/dati";
import { SchedeCpp, int } from "../comune";
import { salvaCollegamento } from "../actions";
import { CollegaAuto } from "./CollegaAuto";

export const dynamic = "force-dynamic";
export const metadata = { title: "Costo per pacco: collegamento driver — FleetDSP" };

/** Driver Amazon (transporter_id) ↔ persone del sito (SIC per codice busta, STD per matricola). Solo super admin. */
export default async function CollegamentoPage({ searchParams }: { searchParams: Promise<{ tutti?: string }> }) {
  const user = await requireSuperAdmin();
  const tutti = (await searchParams).tutti === "1";
  const [trasp, pacchi, persone] = await Promise.all([
    db.transporterAmazon.findMany({ orderBy: { ultimoGiorno: "desc" } }),
    db.volumeDriverGiorno.groupBy({ by: ["transporterId"], _sum: { spediti: true } }),
    personeCollegabili(),
  ]);
  const pp = new Map(pacchi.map((p) => [p.transporterId, p._sum.spediti ?? 0]));
  const liberi = trasp.filter((t) => !t.persona);
  const pacchiLiberi = liberi.reduce((a, t) => a + (pp.get(t.transporterId) ?? 0), 0), pacchiTot = [...pp.values()].reduce((a, b) => a + b, 0);
  const elenco = (tutti ? trasp : liberi).sort((a, b) => (pp.get(b.transporterId) ?? 0) - (pp.get(a.transporterId) ?? 0));
  const opzioni = [...persone].sort((a, b) => a.nome.localeCompare(b.nome));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Soldi · Amazon" title="Collegamento driver" subtitle="Ogni driver Amazon (ID del portale) va collegato alla persona del sito, per mettere il suo costo accanto ai suoi pacchi. Il sito collega da solo chi ha lo stesso nome di una sola persona; qui sistemi gli altri. La vedi solo tu." />
      <SchedeCpp attiva="/costo-pacco/collegamento" superAdmin={!!user.superAdmin} />
      <section className="card p-4 md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">Stato del collegamento<Guida cosa="Quanti driver Amazon sono collegati a una persona del sito e quanti pacchi restano senza persona." da="Il portale Amazon (driver e nomi) e le persone del sito: SIC dall'Archivio buste (codice busta), STD dal file dell'agenzia «Query STD-SL» (matricola)." come="Collegamento automatico: stesso nome, senza accenti e in qualsiasi ordine, e una sola persona con quel nome. Gli altri si collegano a mano." perche="Senza collegamento i pacchi del driver contano nel totale della DS, ma il suo costo per pacco non si può calcolare." /></h2>
        <p className="text-sm">{int(trasp.length - liberi.length)} driver collegati su {int(trasp.length)}; {int(liberi.length)} senza persona, con {int(pacchiLiberi)} pacchi ({pacchiTot ? ((pacchiLiberi / pacchiTot) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1 }) : 0} % del totale).</p>
        <div className="mt-3 flex flex-wrap gap-2"><CollegaAuto /><a className="btn-secondary" href={tutti ? "/costo-pacco/collegamento" : "/costo-pacco/collegamento?tutti=1"}>{tutti ? "Solo i non collegati" : "Mostra anche i collegati"}</a></div>
      </section>
      <section className="card overflow-x-auto p-4 md:p-5">
        <h2 className="mb-3 text-[19px] font-semibold">{tutti ? "Tutti i driver" : "Driver da collegare"} ({elenco.length})<Guida cosa="I driver Amazon, dal più carico di pacchi. Scegli la persona e premi Salva." da="Il portale Amazon e le persone del sito." come="Scrivi il nome e scegli dall'elenco: la persona è salvata come SIC:codice busta o STD:matricola. Per scollegare svuota il campo e salva." perche="Il collegamento serve a mettere il costo della persona accanto ai suoi pacchi." /></h2>
        <datalist id="persone">{opzioni.map((p) => <option key={p.chiave} value={p.chiave}>{`${p.nome}${p.station ? ` · ${p.station}` : ""}`}</option>)}</datalist>
        <table className="table-base text-sm">
          <thead><tr><th>Driver (portale)</th><th>DS</th><th>Ultimo giorno</th><th className="text-right">Pacchi</th><th>Persona</th><th /></tr></thead>
          <tbody>{elenco.map((t) => (
            <tr key={t.transporterId}>
              <td>{t.nomeAmazon}<div className="text-xs text-ink-muted">{t.transporterId}</div></td>
              <td>{t.stazioni.replaceAll(",", ", ")}</td>
              <td className="whitespace-nowrap">{t.ultimoGiorno.split("-").reverse().join("/")}</td>
              <td className="text-right font-mono">{int(pp.get(t.transporterId) ?? 0)}</td>
              <td colSpan={2}>
                <form action={salvaCollegamento} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="transporterId" value={t.transporterId} />
                  <input name="persona" list="persone" defaultValue={t.persona ?? ""} placeholder="SIC:… o STD:…" className="input w-44" aria-label={`Persona di ${t.nomeAmazon}`} />
                  <button className="btn-secondary">Salva</button>
                  {t.persona && <span className="text-xs text-ink-muted">{t.nomePersona} · {t.metodo === "auto" ? "automatico" : "a mano"}</span>}
                </form>
              </td>
            </tr>
          ))}</tbody>
        </table>
      </section>
    </div>
  );
}
