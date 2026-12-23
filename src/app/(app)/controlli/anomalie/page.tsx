import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { NumeroDettaglio } from "@/components/NumeroDettaglio";
import { Esplodi } from "@/components/Esplodi";
import { anomalieRotte } from "@/lib/anomalie";
import { NOME_METRICA, SOGLIE_ANOMALIA } from "@/domain/anomalie";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { etichettaMese } from "@/lib/mesi";
import { fraseAnomalie } from "./sintesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Anomalie dei numeri per rotta — FleetDSP" };

const eur = (x: number) => `${x.toLocaleString("it-IT", { maximumFractionDigits: 0 })} €`;
const pct = (x: number) => `${x > 0 ? "+" : ""}${Math.round(x * 100)}%`;

/**
 * Anomalie dei numeri per rotta (prompt «sito intelligente», fase 3): solo quelle che si scostano insieme dalla storia della
 * DS e dalle altre DS, con il perché in una riga. Il mese più recente e, chiusi sotto, i mesi di prova. Nessun avviso
 * automatico finché il titolare non ha confermato le soglie.
 */
export default async function AnomaliePage() {
  await requireSuperAdmin();
  const r = await anomalieRotte();
  const ultimo = r.mesi.at(-1);
  const giudicate = ultimo ? r.giudicate[ultimo].length : 0; // zero = troppo poche station complete: il numero manca, non è zero
  const prova = r.mesi.slice(0, -1);
  const provati = prova.filter((m) => r.giudicate[m].length > 0); // un mese che non si può giudicare non entra nella media
  const nBt = provati.reduce((a, m) => a + r.perMese[m].length, 0);
  const come = `Per ogni DS e mese chiuso: ricavo, personale, furgoni e carburante divisi per le rotte fatturate. Anomalia = scostamento di almeno ${Math.round(SOGLIE_ANOMALIA.storico * 100)}% dalla mediana degli ultimi ${SOGLIE_ANOMALIA.finestra} mesi della stessa DS (ne servono almeno ${SOGLIE_ANOMALIA.mesiStorico}) e di almeno ${Math.round(SOGLIE_ANOMALIA.station * 100)}% dalla mediana delle altre DS nello stesso mese, nello stesso verso. Soglie proposte, da confermare. Mesi parziali o con una voce mancante esclusi.`;
  const da = "Conto economico (stesse voci e stessa regola della pagina) e fatture Amazon (rotte fatturate, regola di Fatturato)";
  const guidaMese = (m: string) => <Guida cosa={`Le anomalie di ${etichettaMese(m).toLowerCase()}, calcolate con la storia fino al mese prima.`} da={da} come={come} perche="Ogni anomalia dice da cosa viene (costo o rotte) e con quali numeri: se non si spiega in una riga, non è un'anomalia." />;
  const tabella = (m: string) => !r.giudicate[m].length ? <p className="mt-2 text-sm text-ink-muted">Non si può dire: troppo poche station hanno i dati completi, di questo mese e dei mesi prima, per fare il confronto.</p>
    : r.perMese[m].length === 0 ? <p className="mt-2 text-sm text-ok">Niente fuori dal solito{r.giudicate[m].length < DS_FATTURATO.length ? ` nelle station che si possono giudicare (${r.giudicate[m].join(", ")})` : ""}.</p> : (
            <div className="mt-2"><table className="table-base text-sm">
              <thead><tr>
                <ThSpiegato cosa="La station.">DS</ThSpiegato>
                <ThSpiegato cosa="Il numero per rotta che esce dal solito.">Numero</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Il valore del mese." come="Voce del Conto economico ÷ rotte fatturate.">Mese</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Il solito della station." come={`Mediana degli ultimi ${SOGLIE_ANOMALIA.finestra} mesi completi della stessa DS.`}>Di solito</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Le altre station nello stesso mese." come="Mediana delle altre DS.">Altre DS</ThSpiegato>
                <ThSpiegato cosa="Il perché in una riga, con i numeri.">Perché</ThSpiegato>
              </tr></thead>
              <tbody>{r.perMese[m].map((a) => (
                <tr key={a.ds + a.metrica}>
                  <td className="font-semibold">{a.ds}</td><td>{NOME_METRICA[a.metrica]}</td>
                  <td className="text-right font-mono">{eur(a.valore)}</td>
                  <td className="text-right font-mono">{eur(a.storico)} <span className="block text-[11px] text-ink-muted">{pct(a.scostStorico)}</span></td>
                  <td className="text-right font-mono">{eur(a.altre)} <span className="block text-[11px] text-ink-muted">{pct(a.scostAltre)}</span></td>
                  <td className="text-xs">{a.perche} <Link className="text-brand underline" href={`/conto-economico?mese=${m}#per-ds`}>Conto economico</Link></td>
                </tr>
              ))}</tbody>
            </table></div>
          );
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Controlli · Tutti i controlli" title="Anomalie dei numeri per rotta"
        subtitle="Costi e ricavi per rotta che escono dal solito della station e insieme da quello delle altre station, con il perché in una riga e i numeri che lo reggono. Il sito segnala, non decide: le soglie sono proposte e nessun avviso parte da solo finché non le hai confermate. La vedi solo tu." />
      <p className="-mt-3 text-base font-semibold">{fraseAnomalie(ultimo ? { mese: etichettaMese(ultimo).toLowerCase(), quante: r.perMese[ultimo].length, giudicate, nonGiudicate: DS_FATTURATO.length - giudicate } : null)}</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <NumeroDettaglio etichetta={ultimo ? `Fuori dal solito a ${etichettaMese(ultimo).toLowerCase()}` : "Fuori dal solito"} valore={ultimo && giudicate ? r.perMese[ultimo].length : "—"} href={ultimo ? "#ultimo" : "#esclusi"} tono={ultimo && giudicate ? (r.perMese[ultimo].length ? "warn" : "ok") : undefined}
          anteprima={ultimo && giudicate ? r.perMese[ultimo].map((a) => [`${a.ds} · ${NOME_METRICA[a.metrica]}`, pct(a.scostStorico)]) : undefined} guida={{ cosa: "Le anomalie dell'ultimo mese chiuso con dati completi.", da, come }} />
        <NumeroDettaglio etichetta="Mesi di prova" valore={provati.length ? nBt : "—"} href="#backtest" sotto={provati.length ? `segnalazioni in ${provati.length} ${provati.length === 1 ? "mese" : "mesi"}, ${(nBt / provati.length).toLocaleString("it-IT", { maximumFractionDigits: 1 })} al mese` : undefined}
          guida={{ cosa: "Quante anomalie il sito avrebbe segnalato nei mesi prima, ognuno con la sola storia di allora.", da, come: "Stessa regola, mese per mese. Quali sono falsi allarmi lo decidi tu guardando il perché: serve a tarare le soglie prima di attivare gli avvisi." }} />
        <NumeroDettaglio etichetta="Non giudicati" valore={r.esclusi.length} href="#esclusi"
          guida={{ cosa: "Quante volte una station non si giudica in un mese perché i dati non sono completi.", da: "il Conto economico (completezza della riga)", come: "Mese non ancora fatturato tutto, o una voce mancante: un numero a metà non è un'anomalia." }} />
      </div>

      {ultimo && (
        <section id="ultimo" className="card scroll-mt-4 p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">{etichettaMese(ultimo)}{guidaMese(ultimo)}</h2>
          {tabella(ultimo)}
        </section>
      )}
      <Esplodi id="backtest" titolo="Mesi di prova" riassunto={provati.length ? `${nBt} ${nBt === 1 ? "segnalazione" : "segnalazioni"} in ${provati.length} ${provati.length === 1 ? "mese" : "mesi"}: cosa avrebbe segnalato il sito nei mesi prima` : "non c'è ancora un mese prima che si possa giudicare"}>
        <p className="text-sm text-ink-muted">Servono a provare le soglie: guarda il perché e di&apos; quali erano falsi allarmi. Le soglie sono proposte, da confermare, e finché non le confermi nessun avviso parte da solo.</p>
        {prova.slice().reverse().map((m) => (
          <section key={m} className="mt-4">
            <h2 className="text-[17px] font-semibold">{etichettaMese(m)}{guidaMese(m)}</h2>
            {tabella(m)}
          </section>
        ))}
      </Esplodi>
      <Esplodi id="esclusi" titolo="Non giudicati" riassunto={r.esclusi.length ? `${r.esclusi.length} ${r.esclusi.length === 1 ? "volta" : "volte"} una station non si giudica in un mese, perché i dati non sono completi` : "nessuno"}>
        <p className="flex items-center text-sm text-ink-muted">Come si legge<Guida cosa="Station e mesi esclusi dal confronto." da="il Conto economico" come="Mese parziale o con una voce mancante." /></p>
        <p className="mt-1 text-sm">{r.esclusi.length ? r.esclusi.map((e) => `${e.ds} ${etichettaMese(e.mese).toLowerCase()}: ${e.motivo}`).join(" · ") : "Nessuno."}</p>
      </Esplodi>
    </div>
  );
}
