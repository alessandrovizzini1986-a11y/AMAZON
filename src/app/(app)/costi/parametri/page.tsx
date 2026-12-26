import { fmtDateTime } from "@/lib/format";
import { Guida } from "@/components/Guida";
import { can } from "@/lib/rbac";
import { SchedePagina } from "@/components/SchedePagina";
import { PageHeader } from "@/components/ui";
import { PARAMETRI } from "@/domain/costi/parametri";
import { prossimoCambio, valoreAlla } from "@/domain/costi/tariffe";
import { STATIONS_COSTI } from "@/domain/costi/festivi";
import { GIORNI_FILE_MOG } from "@/domain/mog/fileMog";
import { consolidamentiPrevisti } from "@/domain/mog/mog";
import { contrattiMog, festivi, oggiIso, parametri, tariffe, utenteCosti, variazioniMog, versioniCDL, versioniMog } from "../dati";
import { AumentiMog, ConsolidamentiMog, MogClient, VariazioneMog } from "./MogClient";
import { AnagraficaCDLClient, EliminaFestivo, NuovoFestivo, NuovoParametro, NuovaTariffa } from "./ParametriClient";
import { meseScritto } from "@/lib/mesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Parametri e anagrafica — FleetDSP" };

const it = (s: string) => s.split("-").reverse().join("/");
const num = (v: number, unita = "") => (unita === "%" ? `${(v * 100).toLocaleString("it-IT", { maximumFractionDigits: 3, useGrouping: "always" })} %` : v.toLocaleString("it-IT", { maximumFractionDigits: 4, useGrouping: "always" }));
const eur = (v: number) => v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });

export default async function ParametriPage({ searchParams }: { searchParams: Promise<{ anno?: string }> }) {
  const user = await utenteCosti();
  const edit = can(user, "costi.parametri");
  const oggi = oggiIso();
  const anno = Number((await searchParams).anno) || Number(oggi.slice(0, 4));
  const [tar, par, fest, versioni, vMog, cMog, varMog] = await Promise.all([tariffe(), parametri(), festivi(anno), versioniCDL(), versioniMog(), contrattiMog(), variazioniMog()]);
  const voci = [...new Set(tar.map((t) => t.voce))];
  const chiavi = [...new Set([...Object.keys(PARAMETRI), ...par.map((p) => p.chiave)])];
  // #parcheggi: ci arrivano il costo dei parcheggi del Conto economico e quello dei Rimborsi
  const primoParcheggio = chiavi.find((k) => k.startsWith("PARCHEGGIO_"));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/costi/parametri" title="Parametri e anagrafica"
        subtitle="Le tariffe, i festivi e i costi delle persone che il sito usa per i conti." />
      <SchedePagina schede={[{ id: "tariffe", label: "Tariffe trasferta" }, { id: "coefficienti", label: "Coefficienti e rimborsi" }, { id: "festivi", label: "Festivi" }, { id: "mog", label: "File MOG" }, { id: "anagrafica", label: "Costi delle persone (CDL)" }]} />

      <section id="tariffe" data-scheda="tariffe" className="card p-4 md:p-5">
        <h2 className="mb-3 text-[19px] font-semibold">Tariffe trasferta<Guida cosa={"Quanto vale un giorno di trasferta, con la data da cui vale ogni importo."} da={"valori inseriti a mano in questa pagina"} come={"Il calcolo di fine mese prende, per ogni giorno, la tariffa valida a quella data. Contano le ore ordinarie, straordinarie, supplementari e di Accordo; la domenica è feriale + extra."} perche={"Le tariffe cambiano a date fisse: qui vedi quella di oggi e il prossimo cambio."} /></h2>
        <p className="mb-3 text-sm text-ink-muted">La somma al giorno che spetta a chi lavora più di 4 ore. Ti avviso 60, 30 e 7 giorni prima di ogni cambio.</p>
        <div className="grid gap-4 md:grid-cols-2">
          {voci.map((v) => {
            const pc = prossimoCambio(tar, v, oggi);
            return (
              <div key={v}>
                <h3 className="mb-2 font-semibold">{v === "TRASFERTA" ? "Trasferta feriale" : v === "TRASFERTA_GLS" ? "Trasferta GLS (tutti i giorni, nessun extra)" : "Extra domenica"}: oggi {eur(valoreAlla(tar, v, oggi) ?? 0)} €</h3>
                <table className="table-base text-sm"><thead><tr><th>Valida dal</th><th className="text-right">€/giorno</th><th>Fonte</th></tr></thead>
                  <tbody>{tar.filter((t) => t.voce === v).map((t) => <tr key={t.validaDal} className={t.validaDal === pc?.validaDal ? "bg-warn-soft" : ""}><td>{it(t.validaDal)}</td><td className="text-right font-mono">{eur(t.valore)}</td><td className="text-ink-muted">{t.fonte ?? ""}</td></tr>)}</tbody>
                </table>
                {pc && <p className="mt-2 text-sm">Cambia il <b>{it(pc.validaDal)}</b>, tra {pc.giorni === 1 ? "un giorno" : `${pc.giorni} giorni`}: da {eur(pc.precedente ?? 0)} a {eur(pc.valore)} €</p>}
              </div>
            );
          })}
        </div>
        {edit && <NuovaTariffa />}
      </section>

      <section id="coefficienti" data-scheda="coefficienti" className="card p-4 md:p-5">
        <h2 className="mb-3 text-[19px] font-semibold">Coefficienti<Guida cosa={"I numeri che la stima dei costi usa: costi orari, percentuali di oneri, rimborsi e simili, con il loro storico."} da={"Rifatti in Consuntivo con le paghe (Costi del personale PS), oppure inseriti a mano qui. Le tariffe dei somministrati si prendono dall'ultima fattura dell'agenzia (ADIT)."} come={"Vale sempre l'ultimo valore con data di validità non successiva al giorno che si sta calcolando."} perche={"Se un coefficiente è sbagliato o vecchio, la stima dei costi viene sbagliata."} /></h2>
        <p className="mb-3 text-sm text-ink-muted">Di solito si rifanno in Consuntivo, con le paghe vere. Qui puoi aggiungere un valore a mano.</p>
        <div className="overflow-x-auto"><table className="table-base text-sm">
          <thead><tr><th>Gruppo</th><th>Coefficiente</th><th className="text-right">Valore oggi</th><th>Dal</th><th>Prima e dopo</th></tr></thead>
          <tbody>{chiavi.map((k) => {
            const st = par.filter((p) => p.chiave === k);
            const att = [...st].reverse().find((p) => p.validaDal <= oggi);
            const fut = st.filter((p) => p.validaDal > oggi);
            const u = PARAMETRI[k]?.unita ?? "";
            return <tr key={k} id={k === primoParcheggio ? "parcheggi" : undefined} className="scroll-mt-32"><td>{PARAMETRI[k]?.gruppo ?? "—"}</td><td>{PARAMETRI[k]?.etichetta ?? k} <span className="font-mono text-xs text-ink-muted">{k}</span></td>
              <td className="text-right font-mono font-semibold">{att ? `${num(att.valore, u)}${u && u !== "%" ? ` ${u}` : ""}` : "—"}</td><td>{att ? it(att.validaDal) : ""}</td>
              <td className="text-xs text-ink-muted">{st.filter((p) => p !== att).map((p) => `${it(p.validaDal)}: ${num(p.valore, u)}${fut.includes(p) ? " (non ancora in uso)" : ""}`).join(" · ")}</td></tr>;
          })}</tbody>
        </table></div>
        {edit && <NuovoParametro chiavi={chiavi} />}
      </section>

      <section id="festivi" data-scheda="festivi" className="card p-4 md:p-5">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="text-[19px] font-semibold">Festivi {anno}<Guida cosa={"I giorni festivi dell'anno: quelli nazionali e il patrono di ogni station."} da={"elenco inserito a mano in questa pagina"} come={"Nella stima i festivi contano come la domenica per le maggiorazioni (MAGG50, STR65, SUPP65) e servono per le festività. Il sabato non conta mai come domenica. Tra i nazionali ci sono anche il 24 e il 31 dicembre, semifestivi (art. 10 dell'Accordo)."} perche={"Se manca un festivo, le ore di quel giorno vengono valutate come un giorno normale."} /></h2>
          {[anno - 1, anno + 1].map((a) => <a key={a} className="btn-secondary px-3 py-1 text-xs" href={`?anno=${a}#festivi`}>{a}</a>)}
        </div>
        <p className="mb-3 text-sm text-ink-muted">Nazionali e patrono di ogni station. Nei conti valgono come la domenica.</p>
        <div className="overflow-x-auto"><table className="table-base text-sm">
          <thead><tr><th>Data</th><th>Giorno</th><th>Descrizione</th><th>Station</th>{edit && <th />}</tr></thead>
          <tbody>{fest.map((f) => <tr key={f.id}><td>{it(f.data)}</td><td>{new Date(f.data + "T12:00:00Z").toLocaleDateString("it-IT", { weekday: "long", timeZone: "UTC" })}</td><td>{f.descrizione}</td><td>{f.station}</td>{edit && <td><EliminaFestivo id={f.id} /></td>}</tr>)}</tbody>
        </table></div>
        {fest.length === 0 && <p className="text-sm text-warn">Mancano i festivi del {anno}. Aggiungili: quelli nazionali con station TUTTE, i patroni con la loro station.</p>}
        {edit && <NuovoFestivo stations={[...STATIONS_COSTI, "GLS"]} />}
      </section>

      <section id="mog" data-scheda="mog" className="card p-4 md:p-5">
        <h2 className="mb-3 text-[19px] font-semibold">File MOG: il monte ore dei somministrati<Guida cosa={"Le versioni caricate del file dell'agenzia con il monte ore garantito di ogni somministrato."} da={"il file MOG di Adecco, caricato da questa pagina"} perche={"Serve ai controlli MOG di Presenze Amazon e alla riga Integrazione MOG dei costi: sotto le ore garantite l'agenzia fattura la differenza."} /></h2>
        <p className="mb-3 text-sm text-ink-muted">Se un somministrato fa meno ore di quelle garantite, Adecco ci fattura la differenza. Il file va aggiornato ogni mese: oltre {GIORNI_FILE_MOG} giorni il sito lo segnala.</p>
        {vMog.length > 0 && (
          <table className="table-base mb-4 text-sm"><thead><tr><th>File del</th><th className="text-right">Persone</th><th>Per station</th><th>Caricato il</th></tr></thead>
            <tbody>{vMog.map((v, i) => <tr key={v.versione} className={i === 0 ? "font-semibold" : ""}><td>{it(v.versione)}{i === 0 ? " (in uso)" : ""}</td><td className="text-right font-mono">{v.teste}</td><td className="text-xs">{Object.entries(v.perStation).sort().map(([s, n]) => `${s} ${n}`).join(" · ")}</td><td>{v.caricatoIl ? fmtDateTime(v.caricatoIl) : ""}</td></tr>)}</tbody>
          </table>
        )}
        {cMog.contratti.length > 0 && <ConsolidamentiMog cons={consolidamentiPrevisti(cMog.contratti, oggiIso().slice(0, 7), varMog)} />}
        {edit && <MogClient />}
        <h3 className="mb-1 mt-5 font-semibold">Aumenti comunicati dopo il file<Guida cosa={"Gli aumenti della percentuale MOG comunicati dopo l'ultimo file, con la data da cui valgono."} da={"i PDF di cambio MOG e l'Excel degli aumenti dell'agenzia, oppure inseriti a mano"} come={"Dalla data indicata il MOG del mese si ricalcola con la nuova percentuale × 169 ore, in proporzione ai giorni."} perche={"Così il controllo MOG è giusto anche prima che arrivi il file nuovo."} /></h3>
        <p className="text-sm text-ink-muted">Trascina insieme il PDF «Mog_Cambio…» e l&apos;Excel «Aumenti MOG PS»: dal primo prendo la data e la percentuale, dal secondo il codice fiscale.</p>
        {varMog.length > 0 && <table className="table-base mt-2 text-sm"><thead><tr><th>Persona</th><th className="text-right">Nuova %</th><th>Dal</th><th>Fonte</th></tr></thead><tbody>{varMog.map((v) => <tr key={v.id}><td>{v.nome}</td><td className="text-right font-mono">{v.pctNuova}</td><td>{it(v.validaDal)}</td><td>{v.fonte ?? ""}</td></tr>)}</tbody></table>}
        {edit && cMog.contratti.length > 0 && <AumentiMog />}
        {edit && cMog.contratti.length > 0 && <p className="mt-3 text-sm text-ink-muted">Oppure a mano, una persona per volta:</p>}
        {edit && cMog.contratti.length > 0 && <VariazioneMog lavoratori={cMog.contratti.map((c) => ({ cf: c.cf, nome: `${c.cognome} ${c.nome}`, station: c.station, pct: c.pctMog }))} />}
      </section>

      <section id="anagrafica" data-scheda="anagrafica" className="card p-4 md:p-5">
        <h2 className="mb-3 text-[19px] font-semibold">Costi delle persone (file CDL)<Guida cosa={"I file di HR caricati, con il costo mensile pieno (CDL) di ogni dipendente."} da={"il file di HR DB_CDL_base, caricato da questa pagina"} come={"Costo totale = somma del costo mensile di tutti. Un file nuovo dello stesso mese prende il posto di quello di prima."} perche={"È la base della stima del costo dei dipendenti: la stima usa l'ultimo."} /></h2>
        <p className="mb-3 text-sm text-ink-muted">Quanto costa ogni dipendente al mese. Lo manda HR; la stima usa sempre l&apos;ultimo file.</p>
        {versioni.length > 0 && (
          <table className="table-base mb-4 text-sm"><thead><tr><th>File di</th><th className="text-right">Persone</th><th className="text-right">Costo totale al mese €</th><th>Caricato il</th></tr></thead>
            <tbody>{versioni.map((v, i) => <tr key={v.mese} className={i === 0 ? "font-semibold" : ""}><td>{meseScritto(v.mese)}{i === 0 ? " (in uso)" : ""}</td><td className="text-right font-mono">{v.teste}</td><td className="text-right font-mono">{eur(v.cdl)}</td><td>{v.caricatoIl ? fmtDateTime(v.caricatoIl) : ""}</td></tr>)}</tbody>
          </table>
        )}
        {edit ? <AnagraficaCDLClient /> : <p className="text-sm text-ink-muted">Questo file lo può caricare solo chi gestisce i parametri dei costi.</p>}
      </section>
    </div>
  );
}
