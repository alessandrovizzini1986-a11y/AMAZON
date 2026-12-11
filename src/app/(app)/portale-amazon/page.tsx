import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { db } from "@/lib/db";
import { FONTI } from "@/lib/portale-sync/catalogo";
import { PORTALE } from "@/lib/portale-sync/giro";
import { impostazioniGiro, oggiRoma, requireGiro, rotteForecastSettimana, scadenzeGiro } from "@/lib/portale-sync/server";
import { Segnalibro } from "./Segnalibro";

export const dynamic = "force-dynamic";
export const metadata = { title: "Portale Amazon — FleetDSP" };

const giorno = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" });
const segno = (n: number) => (n > 0 ? `+${n.toLocaleString("it-IT")}` : n.toLocaleString("it-IT"));
const pct = (p: number | null) => (p === null ? "—" : `${p > 0 ? "+" : ""}${p.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%`);
const colore = (p: number | null) => (p === null ? "" : p <= -5 ? "text-danger" : p >= 5 ? "text-ok" : "");
const quando = (d: Date | string) => new Date(d).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Rome" });
const NOMI: Record<string, string> = Object.fromEntries(FONTI.map((f) => [f.id, f.descrizione]));

export default async function PortaleAmazonPage() {
  await requireGiro();
  const oggi = oggiRoma();
  const [rf, scad, { orario, soglia, budget }, ultimo, errori] = await Promise.all([
    rotteForecastSettimana(oggi),
    scadenzeGiro(oggi),
    impostazioniGiro(),
    db.portaleImport.findFirst({ where: { versioneEstrattore: { startsWith: "giro:" } }, orderBy: { creatoIl: "desc" } }),
    db.portaleSyncPeriodo.findMany({ where: { esito: "errore" }, orderBy: { aggiornatoIl: "desc" }, take: 15 }),
  ]);
  const totale = rf.confronti.find((c) => c.stazione === "*");
  const perDs = rf.confronti.filter((c) => c.stazione !== "*");
  const fattoOggi = !!ultimo?.completato && oggiRoma(ultimo.creatoIl) === oggi;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Soldi · Amazon" title="Portale Amazon" subtitle={`Ogni giorno alle ${orario} il sito vi chiede di fare il giro del portale: entrate in Amazon, premete il segnalibro e il sito si prende da solo i dati che gli mancano e le rotte di oggi.`} />

      <section className="card p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">Rotte di questa settimana contro il forecast<Guida
          cosa="Quante rotte Amazon ci sta dando questa settimana (domenica-sabato) rispetto al forecast, per DS e in totale, in numero e in percentuale."
          da="Le rotte del portale Amazon (giorni chiusi e, per oggi, il giro del portale) e i file di forecast PROF next/same caricati in Forecast."
          come={`Una rotta conta se il driver ha consegnato più di ${soglia} pacchi (un driver su due rotte conta una volta). Il forecast è quello dell'ultimo file per DS e giorno, con la stessa regola della pagina Forecast. Oggi è parziale: vale l'ultimo giro.`}
          perche="Per sapere subito se Amazon ci dà più o meno rotte del previsto, senza aspettare le fatture." /></h2>
        {totale ? (
          <>
            <p className="mb-3 text-sm">Settimana <b>{totale.settimana}</b>, fino a {rf.includiOggi ? "oggi (parziale)" : "ieri"}: <b>{totale.settimanaFinoAOggi.rotte.toLocaleString("it-IT")}</b> rotte contro <b>{totale.settimanaFinoAOggi.forecast.toLocaleString("it-IT")}</b> di forecast, <b className={colore(totale.settimanaFinoAOggi.differenzaPct)}>{segno(totale.settimanaFinoAOggi.differenza)} ({pct(totale.settimanaFinoAOggi.differenzaPct)})</b>.{" "}
              {rf.ultimoLive ? <span className="text-ink-muted">Rotte di oggi dal giro delle {quando(rf.ultimoLive).slice(-5)}.</span> : <span className="text-warn">Le rotte di oggi non ci sono ancora: fate il giro.</span>}
              {!totale.affidabile && <span className="text-warn"> Mancano le rotte di qualche giorno passato: il giro le recupera.</span>}</p>
            <div className="overflow-x-auto">
              <table className="table-base text-sm">
                <thead><tr>
                  <ThSpiegato cosa="La DS (le station del portale DLZ3, DVN5 e DVN6 sono sommate a DLZ2 e DVN1, come in fattura).">DS</ThSpiegato>
                  <ThSpiegato cosa="Rotte date da Amazon dalla domenica a oggi." come={`Driver con più di ${soglia} pacchi consegnati, per giorno.`} da="portale Amazon, rotte">Rotte</ThSpiegato>
                  <ThSpiegato cosa="Rotte del forecast negli stessi giorni." da="file PROF next/same, pagina Forecast">Forecast</ThSpiegato>
                  <ThSpiegato cosa="Rotte meno forecast." come="Rotte − forecast; la percentuale è sul forecast.">Differenza</ThSpiegato>
                  {totale.giorni.map((g) => <ThSpiegato key={g.data} cosa={`Rotte e forecast di ${giorno(g.data)}${g.parziale ? " (oggi, parziale)" : ""}.`}>{giorno(g.data)}{g.parziale ? "*" : ""}</ThSpiegato>)}
                  <ThSpiegato cosa="Forecast di tutta la settimana, domenica-sabato, anche i giorni che devono ancora venire." da="file PROF next/same">Forecast settimana</ThSpiegato>
                </tr></thead>
                <tbody>
                  {[...perDs, totale].map((c) => (
                    <tr key={c.stazione} className={c.stazione === "*" ? "font-semibold" : ""}>
                      <td>{c.stazione === "*" ? "Totale" : c.stazione}</td>
                      <td>{c.settimanaFinoAOggi.rotte}</td><td>{c.settimanaFinoAOggi.forecast}</td>
                      <td className={colore(c.settimanaFinoAOggi.differenzaPct)}>{segno(c.settimanaFinoAOggi.differenza)} ({pct(c.settimanaFinoAOggi.differenzaPct)})</td>
                      {c.giorni.map((g) => <td key={g.data} className={g.senzaDati && !g.parziale ? "text-warn" : colore(g.differenzaPct)} title={`${g.rotte} rotte su ${g.forecast} di forecast`}>{g.rotte}/{g.forecast}</td>)}
                      <td>{c.forecastSettimanaIntera}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-ink-muted">Nei giorni: rotte/forecast. * = oggi, parziale. In arancione i giorni passati con forecast ma senza rotte scaricate.</p>
          </>
        ) : <p className="text-sm text-ink-muted">Nessun forecast per questa settimana: caricalo in <Link className="underline" href="/fatture-amazon/forecast">Forecast</Link>.</p>}
      </section>

      <section className="card p-4 text-sm md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">Il giro di oggi {fattoOggi ? <span className="text-sm font-normal text-ok">fatto alle {quando(ultimo!.creatoIl).slice(-5)}</span> : <span className="text-sm font-normal text-warn">da fare</span>}<Guida
          cosa="Come si fa il giro del portale Amazon: tre passi, circa 3 minuti."
          da="Il portale logistics.amazon.it, con la vostra sessione: il sito non vede password né codici."
          come={`Il segnalibro apre una finestra del sito, che chiede al portale solo quello che manca (al massimo ${budget} letture per giro, una ogni 1,5 secondi) e lo salva: pacchi e DNR per station e driver, rotte, qualità e sicurezza, più le rotte di oggi.`}
          perche="Il portale cancella i dati dopo qualche settimana (rotte dopo 92 giorni, driver dopo 53 settimane): con il giro di ogni giorno il sito li tiene tutti e i confronti sono sempre aggiornati." /></h2>
        <ol className="mb-3 list-decimal pl-5">
          <li>La prima volta, su ogni computer: trascina il pulsante qui sotto nella barra dei preferiti (o copialo e crea un preferito con quell&apos;indirizzo).</li>
          <li>Apri il portale: <a className="font-semibold underline" href={`${PORTALE}/performance`} target="_blank" rel="noopener noreferrer">logistics.amazon.it</a> e fai il login come sempre (password e 2FA solo lì).</li>
          <li>Sulla pagina del portale premi il preferito <b>«FleetDSP – Giro portale»</b>: si apre una finestra del sito con la barra di avanzamento. Tieni aperte tutte e due finché non dice «Giro finito».</li>
        </ol>
        <Segnalibro />
        <p className="mt-2 text-xs text-ink-muted">Se il browser blocca la finestra, consenti i popup per logistics.amazon.it. Se Amazon chiede di rifare il login o mostra una verifica, il giro si ferma da solo e lo dice: si riprende con il giro dopo, da dove si era fermato.</p>
        {ultimo && <p className="mt-2 text-xs text-ink-muted">Ultimo giro: {quando(ultimo.creatoIl)}{ultimo.completato ? `, ${ultimo.nuove.toLocaleString("it-IT")} righe salvate` : ", non finito"}.</p>}
      </section>

      <section className="card p-4 text-sm md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">Dati in scadenza e errori<Guida
          cosa="I dati che il portale cancellerà nei prossimi 14 giorni e che il sito non ha ancora, e le ultime letture andate in errore."
          da="Il registro dei giri (cosa è stato scaricato, per fonte, station e giorno)."
          come="Per ogni fonte: periodi che escono dalla finestra del portale entro 14 giorni e non sono nel registro. Il giro li scarica per primi."
          perche="Se una riga resta qui, quei dati si perdono: basta fare il giro." /></h2>
        {scad.length === 0 ? <p className="text-ok">Nessun dato in scadenza.</p> : (
          <ul className="list-disc pl-5">{scad.map((s) => <li key={`${s.fonte}|${s.stazione}`}><b>{NOMI[s.fonte] ?? s.fonte}</b> · {s.stazione}: {s.periodi.length} periodi (dal {s.periodi[0]})</li>)}</ul>
        )}
        {errori.length > 0 && (
          <table className="table-base mt-3 text-xs">
            <thead><tr><ThSpiegato cosa="Il dato del portale.">Fonte</ThSpiegato><ThSpiegato cosa="La station del portale.">Station</ThSpiegato><ThSpiegato cosa="Giorno o settimana Amazon.">Periodo</ThSpiegato><ThSpiegato cosa="Errori di fila sullo stesso periodo.">Volte</ThSpiegato><ThSpiegato cosa="Cosa ha risposto il portale.">Errore</ThSpiegato></tr></thead>
            <tbody>{errori.map((e) => <tr key={`${e.fonte}|${e.stazione}|${e.periodo}`}><td>{NOMI[e.fonte] ?? e.fonte}</td><td>{e.stazione}</td><td>{e.periodo}</td><td className={e.tentativi >= 3 ? "font-semibold text-danger" : ""}>{e.tentativi}</td><td className="text-ink-muted">{e.errore}</td></tr>)}</tbody>
          </table>
        )}
      </section>
    </div>
  );
}
