import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { personeCollegabili } from "@/lib/costoPacco/dati";
import { ThSpiegato } from "@/components/ThSpiegato";
import { int } from "../comune";
import { salvaCollegamento } from "../actions";
import { CollegaAuto } from "./CollegaAuto";
import { TabellaCorta } from "@/components/TabellaCorta";
import { sommaDi } from "@/domain/righeTotale";

export const dynamic = "force-dynamic";
export const metadata = { title: "Autisti da collegare — FleetDSP" };

/** Driver Amazon (transporter_id) ↔ persone del sito (SIC per codice busta, STD per matricola). Solo super admin. */
export default async function CollegamentoPage({ searchParams }: { searchParams: Promise<{ tutti?: string }> }) {
  await requireSuperAdmin();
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
      <PageHeader pagina="/costo-pacco/collegamento" title="Autisti da collegare" subtitle="Di' chi sono gli autisti di Amazon che il sito non ha riconosciuto: senza, non sa quanto costano." />
      <section className="card p-4 md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">{liberi.length ? `${int(liberi.length)} ${liberi.length === 1 ? "autista" : "autisti"} da collegare` : "Tutti gli autisti sono collegati"}<Guida cosa="Quanti autisti di Amazon il sito ha riconosciuto e quanti no." da="Il portale Amazon, i cedolini dei dipendenti e il file dei somministrati." come="Il sito collega da solo chi ha lo stesso nome di una sola persona, in qualsiasi ordine e senza accenti. Gli altri si collegano a mano." perche="Senza collegamento non si sa quanto costa un suo pacco." /></h2>
        <p className="text-sm">{int(trasp.length - liberi.length)} su {int(trasp.length)} sono già collegati.{liberi.length > 0 && <> Agli altri vanno {int(pacchiLiberi)} pacchi, il {pacchiTot ? ((pacchiLiberi / pacchiTot) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" }) : 0}% del totale.</>}</p>
        <div className="mt-3 flex flex-wrap gap-2"><CollegaAuto /><a className="btn-secondary" href={tutti ? "/costo-pacco/collegamento" : "/costo-pacco/collegamento?tutti=1"}>{tutti ? "Mostra solo quelli da collegare" : "Mostra anche i collegati"}</a></div>
      </section>
      <section className="card p-4 md:p-5">
        <h2 className="mb-3 text-[19px] font-semibold">{tutti ? "Tutti gli autisti" : "Chi sono?"}<Guida cosa="Gli autisti di Amazon, da chi ha più pacchi." da="Il portale Amazon e le persone del sito." come="Scrivi il nome, scegli la persona dall'elenco e premi Salva: nel campo resta il suo codice. Per scollegare svuota il campo e salva." perche="Serve a mettere il costo della persona accanto ai suoi pacchi." /></h2>
        <datalist id="persone">{opzioni.map((p) => <option key={p.chiave} value={p.chiave}>{`${p.nome}${p.station ? ` · ${p.station}` : ""}`}</option>)}</datalist>
        <TabellaCorta righe={elenco.length}><div className="overflow-x-auto"><table className="table-base text-sm" data-tabella-intera>
          <thead><tr><ThSpiegato cosa="Nome e codice dell'autista come li scrive Amazon." da="Il portale Amazon.">Autista</ThSpiegato><ThSpiegato cosa="Le station dove ha consegnato." come="Come nel portale, con DLZ3, DVN5 e DVN6 a parte." da="Il portale Amazon.">Station</ThSpiegato><ThSpiegato cosa="L'ultimo giorno in cui ha avuto pacchi." da="Il portale Amazon.">Ultimo giorno</ThSpiegato><ThSpiegato className="text-right" cosa="Pacchi affidati in tutto." come="Somma di tutti i giorni nel sito." da="Il portale Amazon.">Pacchi</ThSpiegato><ThSpiegato cosa="La persona del sito: SIC è un dipendente, STD un somministrato." come="Scegli dall'elenco e salva. Per scollegare svuota il campo e salva." da="Cedolini e file dei somministrati.">Chi è nel sito</ThSpiegato><th><span className="sr-only">Azione</span></th></tr></thead>
          <tbody>{elenco.map((t) => (
            <tr key={t.transporterId}>
              <td>{t.nomeAmazon}<div className="text-xs text-ink-muted">{t.transporterId}</div></td>
              <td>{t.stazioni.replaceAll(",", ", ")}</td>
              <td className="whitespace-nowrap">{t.ultimoGiorno.split("-").reverse().join("/")}</td>
              <td className="text-right font-mono">{int(pp.get(t.transporterId) ?? 0)}</td>
              <td colSpan={2}>
                <form action={salvaCollegamento} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="transporterId" value={t.transporterId} />
                  <input name="persona" list="persone" defaultValue={t.persona ?? ""} placeholder="Scrivi il nome e sceglilo dall'elenco" className="input w-72 max-w-full" aria-label={`Persona di ${t.nomeAmazon}`} />
                  <button className="btn-secondary">Salva</button>
                  {t.persona && <span className="text-xs text-ink-muted">{t.nomePersona} · {t.metodo === "auto" ? "dal sito" : "a mano"}</span>}
                </form>
              </td>
            </tr>
          ))}</tbody>
          {elenco.length > 0 && <tfoot><tr className="font-semibold"><td>Totale<span data-quota className="block text-xs font-normal text-ink-muted">{int(elenco.length)} {elenco.length === 1 ? "autista" : "autisti"}</span></td><td></td><td></td><td className="text-right font-mono">{int(sommaDi(elenco, (t) => pp.get(t.transporterId)))}</td><td></td><td></td></tr></tfoot>}
        </table></div></TabellaCorta>
      </section>
    </div>
  );
}
