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
import { etichettaMese, meseScritto } from "@/lib/mesi";
import { fraseAnomalie } from "./sintesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Anomalie dei numeri per rotta — FleetDSP" };

const eur = (x: number) => `${x.toLocaleString("it-IT", { maximumFractionDigits: 0, useGrouping: "always" })} €`;
const pct = (x: number) => `${x > 0 ? "+" : ""}${Math.round(x * 100)}%`.replace("-", "−");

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
  const come = `Ricavo, personale, furgoni e carburante divisi per le rotte in fattura. Un numero è fuori dal solito se è lontano almeno ${Math.round(SOGLIE_ANOMALIA.storico * 100)}% dagli ultimi ${SOGLIE_ANOMALIA.finestra} mesi della station (ne servono almeno ${SOGLIE_ANOMALIA.mesiStorico}) e almeno ${Math.round(SOGLIE_ANOMALIA.station * 100)}% dalle altre station dello stesso mese. Le soglie sono proposte: nessun avviso parte da solo finché non le confermi.`;
  const da = "Quanto ci resta e le fatture di Amazon.";
  const guidaMese = (m: string) => <Guida cosa={`I numeri fuori dal solito di ${meseScritto(m)}.`} da={da} come={come} perche="Per ogni numero c'è scritto da cosa viene: dal costo o dalle rotte." />;
  const tabella = (m: string) => !r.giudicate[m].length ? <p className="mt-2 text-sm text-ink-muted">Non lo so dire: troppo poche station hanno i dati completi per fare il confronto.</p>
    : r.perMese[m].length === 0 ? <p className="mt-2 text-sm text-ok">✓ Niente fuori dal solito{r.giudicate[m].length < DS_FATTURATO.length ? ` tra le station con i dati completi (${r.giudicate[m].join(", ")})` : ""}.</p> : (
            <div className="mt-2"><table className="table-base text-sm">
              <thead><tr>
                <ThSpiegato cosa="La station.">Station</ThSpiegato>
                <ThSpiegato cosa="Il costo o il ricavo per rotta che esce dal solito.">Cosa</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Il valore del mese." come="Il costo o il ricavo ÷ le rotte in fattura.">In quel mese</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Il solito della station." come={`Il valore di mezzo degli ultimi ${SOGLIE_ANOMALIA.finestra} mesi completi della station.`}>Di solito</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Le altre station nello stesso mese." come="Il valore di mezzo delle altre station.">Le altre station</ThSpiegato>
                <ThSpiegato cosa="Il perché in una riga, con i numeri.">Perché</ThSpiegato>
              </tr></thead>
              <tbody>{r.perMese[m].map((a) => (
                <tr key={a.ds + a.metrica}>
                  <td className="font-semibold">{a.ds}</td><td>{NOME_METRICA[a.metrica]}</td>
                  <td className="text-right font-mono">{eur(a.valore)}</td>
                  <td className="text-right font-mono">{eur(a.storico)} <span className="block text-xs text-ink-muted">{pct(a.scostStorico)}</span></td>
                  <td className="text-right font-mono">{eur(a.altre)} <span className="block text-xs text-ink-muted">{pct(a.scostAltre)}</span></td>
                  <td className="text-xs">{a.perche} <Link className="text-brand underline" href={`/conto-economico?mese=${m}#per-ds`}>Vedi il mese →</Link></td>
                </tr>
              ))}</tbody>
            </table></div>
          );
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/controlli/anomalie" title="Anomalie dei numeri per rotta"
        subtitle="Le station con un costo o un ricavo per rotta lontano dal solito, e perché." />
      <p className="text-base font-semibold">{fraseAnomalie(ultimo ? { mese: etichettaMese(ultimo).toLowerCase(), quante: r.perMese[ultimo].length, giudicate, nonGiudicate: DS_FATTURATO.length - giudicate } : null)}</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <NumeroDettaglio etichetta={ultimo ? `Fuori dal solito a ${etichettaMese(ultimo).toLowerCase()}` : "Fuori dal solito"} valore={ultimo && giudicate ? r.perMese[ultimo].length : "—"} href={ultimo ? "#ultimo" : "#esclusi"} tono={ultimo && giudicate ? (r.perMese[ultimo].length ? "warn" : "ok") : undefined}
          anteprima={ultimo && giudicate ? r.perMese[ultimo].map((a) => [`${a.ds} · ${NOME_METRICA[a.metrica]}`, pct(a.scostStorico)]) : undefined} guida={{ cosa: "I numeri lontani dal solito nell'ultimo mese con i dati completi.", da, come }} />
        <NumeroDettaglio etichetta="Nei mesi prima" valore={provati.length ? nBt : "—"} href="#backtest" sotto={provati.length ? `fuori dal solito in ${provati.length} ${provati.length === 1 ? "mese" : "mesi"}, ${(nBt / provati.length).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })} al mese` : undefined}
          guida={{ cosa: "Quanti casi il sito avrebbe trovato nei mesi prima, con quello che sapeva allora.", da, come: "Stessa regola, mese per mese. Serve a capire se le soglie vanno bene." }} />
        <NumeroDettaglio etichetta="Confronti che non ho potuto fare" valore={r.esclusi.length} href="#esclusi" sotto={r.esclusi.length ? "ognuno è una station in un mese con i dati incompleti" : undefined}
          guida={{ cosa: "Quante volte di una station non si può dire niente, perché i dati del mese non sono completi.", da: "Quanto ci resta.", come: "Mese non ancora tutto in fattura, o un costo che manca." }} />
      </div>

      {ultimo && (
        <section id="ultimo" className="card scroll-mt-4 p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">{etichettaMese(ultimo)}{guidaMese(ultimo)}</h2>
          {tabella(ultimo)}
        </section>
      )}
      <Esplodi id="backtest" titolo="Cosa era fuori dal solito nei mesi prima" riassunto={provati.length ? `${nBt} ${nBt === 1 ? "caso" : "casi"} in ${provati.length} ${provati.length === 1 ? "mese" : "mesi"}` : "non c'è ancora un mese prima con i dati completi"}>
        <p className="text-sm text-ink-muted">Serve a capire se le soglie vanno bene: guarda il perché e di&apos; quali erano falsi allarmi.</p>
        {prova.slice().reverse().map((m) => (
          <section key={m} className="mt-4">
            <h2 className="text-[17px] font-semibold">{etichettaMese(m)}{guidaMese(m)}</h2>
            {tabella(m)}
          </section>
        ))}
      </Esplodi>
      <Esplodi id="esclusi" titolo="Confronti che non ho potuto fare" riassunto={r.esclusi.length ? `${r.esclusi.length} ${r.esclusi.length === 1 ? "volta" : "volte"} i dati di una station non erano completi` : "i dati ci sono tutti"}>
        <p className="mt-1 text-sm">{r.esclusi.length ? r.esclusi.map((e) => `${e.ds} ${meseScritto(e.mese)}: ${e.motivo}`).join(" · ") : "I dati ci sono tutti."}</p>
      </Esplodi>
    </div>
  );
}
