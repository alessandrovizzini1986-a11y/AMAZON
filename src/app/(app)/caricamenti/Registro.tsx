import Link from "next/link";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { NumeroDettaglio } from "@/components/NumeroDettaglio";
import { DOMINI, DOMINIO, ETICHETTA_CELLA, gm, gma, puntiCiechi, type Cella, type StatoCella } from "@/domain/completezza";
import type { Registro } from "@/lib/completezza";

const MESI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const nomeMese = (m: string) => `${MESI[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;
const MESI_LUNGHI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const meseLungo = (m: string) => `${MESI_LUNGHI[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const CLASSE: Record<StatoCella, string> = { ok: "badge-ok", parziale: "badge-ok", utile: "badge-warn", atteso: "badge-neutral", mancante: "badge-danger", prima: "" };

function Casella({ c }: { c: Cella | undefined }) {
  if (!c || c.stato === "prima") return <span className="text-ink-faint" title={c?.nota}>—</span>;
  const testo = c.stato === "parziale" && c.finoAl ? `fino al ${gm(c.finoAl)}` : c.stato === "mancante" && c.finoAl ? `manca dopo il ${gm(c.finoAl)}` : ETICHETTA_CELLA[c.stato];
  return <span className={`${CLASSE[c.stato]} whitespace-nowrap`} title={c.nota}>{testo}</span>;
}

/**
 * Registro di completezza (fase 1 del prompt «sito intelligente»): ogni dato, station e mese, con chi lo deve dare e cosa blocca.
 * In cima i punti ciechi: zero problemi solo se zero punti ciechi.
 */
export function RegistroCompletezza({ r }: { r: Registro }) {
  const ciechi = puntiCiechi(r.righe);
  const corrente = r.mostrati.at(-1)!;
  const attesi = r.righe.filter((x) => ["atteso", "utile"].includes(x.celle[corrente]?.stato));
  const utili = r.righe.filter((x) => x.celle[corrente]?.stato === "utile");
  // nel codice solo il ruolo; il nome arriva dalla configurazione (completezza.responsabili)
  const chi = (id: keyof typeof DOMINIO) => r.responsabili[id] ? `${DOMINIO[id].ruolo} — ${r.responsabili[id]}` : DOMINIO[id].ruolo;
  const da = "le tabelle che ogni caricamento riempie (tracking, buste, fatture, portale, Q8, Telepass, telematica, contabilità, ADIT, payroll)";
  return (
    <section id="registro" className="flex scroll-mt-4 flex-col gap-4">
      <h2 className="text-[21px] font-semibold">Registro di completezza<Guida cosa="Per ogni dato del sito, station per station e mese per mese: c'è, è atteso (non ancora dovuto) o manca (la scadenza è passata). Con chi lo deve dare e quali conti restano bloccati."
        da={da} come="Dati a mese: c'è se il mese è salvato; se no è atteso fino alla scadenza e poi manca. Dati a giorni (fatture, Q8, portale, telematica): ogni giorno è dovuto pochi giorni dopo; «fino al» = arrivati fino a quel giorno e in regola. Giallo «atteso, utile»: il tracking del mese in corso dal 20, perché serve alla stima di metà mese. «—» = mese prima che il sito raccogliesse quel dato."
        perche="Per sapere cosa il sito non sa prima di leggere un numero: un dato che manca non vale zero, e i conti che ne dipendono sono stime o restano bloccati." /></h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <NumeroDettaglio etichetta="Punti ciechi" valore={ciechi.length} href="#punti-ciechi" tono={ciechi.length ? "danger" : "ok"} totaleRighe={ciechi.length}
          anteprima={ciechi.length && ciechi.length <= 15 ? ciechi.map((x) => [`${DOMINIO[x.dominio].nome} · ${x.station === "tutte" ? "tutte le station" : x.station}`, x.mai ? "mai arrivato" : `dal ${nomeMese(x.mancaDal!)}`]) : undefined}
          guida={{ cosa: "Dati che dovevano già esserci e non ci sono, contati per dato e station.", da, come: "Una riga del registro con almeno un mese rosso (scadenza passata). Tocca il numero per l'elenco.", perche: "Finché ci sono punti ciechi, i controlli non possono dire «tutto a posto»." }} />
        <NumeroDettaglio etichetta={`Attesi per ${meseLungo(corrente)}`} valore={attesi.length} href="#registro-tabelle" totaleRighe={attesi.length}
          guida={{ cosa: "Dati del mese in corso non ancora dovuti.", da, come: "Righe con il mese in corso grigio o giallo: la scadenza non è passata." }} />
        <NumeroDettaglio etichetta="Utili già ora (dal 20)" valore={utili.length} href="#registro-tabelle" tono={utili.length ? "warn" : undefined} totaleRighe={utili.length}
          guida={{ cosa: "Tracking del mese in corso che serve già alla stima di metà mese.", da: "il tracking salvato e i file caricati in Presenze", come: "Dal giorno 20 il tracking del mese in corso senza file caricato in Presenze diventa giallo (regola del titolare, 15/12/2026)." }} />
      </div>

      <div id="punti-ciechi" className="card scroll-mt-4 p-4 md:p-5">
        <h3 className="text-[17px] font-semibold">Punti ciechi<Guida cosa="Ogni dato che manca, da quando, chi lo deve dare e quali conti blocca." da={da} come="Le righe del registro con almeno un mese oltre la scadenza; «da» = il primo mese mancante da dicembre dell'anno scorso." perche="È la lista delle cose da recuperare: dopo il caricamento la riga sparisce da sola." /></h3>
        {ciechi.length === 0 ? <p className="mt-2 text-sm text-ok">Nessun punto cieco: tutti i dati dovuti ci sono.</p> : (
          <div className="mt-2">
            <table className="table-base text-sm">
              <thead><tr>
                <ThSpiegato cosa="Il dato che manca." da="il registro qui sotto">Dato</ThSpiegato>
                <ThSpiegato cosa="La station (o «tutte» per i dati che non sono per station)." da="il registro">Station</ThSpiegato>
                <ThSpiegato cosa="Il primo mese in ritardo." come="Primo mese rosso da dicembre dell'anno scorso; «mai» = il sito non l'ha mai ricevuto." da="il registro">Da</ThSpiegato>
                <ThSpiegato cosa="Chi lo deve dare: il ruolo, e il nome se è scritto in Configurazione (completezza.responsabili)." da="le regole del registro e la configurazione">Chi</ThSpiegato>
                <ThSpiegato cosa="I conti che restano stimati o bloccati finché manca." da="le regole del registro">Cosa blocca</ThSpiegato>
                <th />
              </tr></thead>
              <tbody>
                {ciechi.map((x) => {
                  const d = DOMINIO[x.dominio], c = x.celle[x.mancaDal!];
                  return (
                    <tr key={`${x.dominio}|${x.station}`}>
                      <td className="font-semibold">{d.nome}</td>
                      <td>{x.station === "tutte" ? "tutte" : x.station}</td>
                      <td className="whitespace-nowrap" title={c?.nota}>{x.mai ? "mai arrivato" : `${meseLungo(x.mancaDal!)}${c?.finoAl ? ` (dopo il ${gma(c.finoAl)})` : ""}`}</td>
                      <td className="text-xs">{chi(x.dominio)}</td>
                      <td className="text-xs text-ink-muted">{d.blocca.join("; ")}</td>
                      <td><Link className="btn-secondary" href={d.href}>Apri</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div id="registro-tabelle" className="flex scroll-mt-4 flex-col gap-4">
        {(["Persone", "Soldi", "Mezzi"] as const).map((gr) => (
          <div key={gr} className="card p-4 md:p-5">
            <h3 className="text-[17px] font-semibold">{gr}: dati per mese<Guida cosa={`I dati della parte «${gr}», station per station, negli ultimi ${r.mostrati.length} mesi.`} da={da} come="Passa sopra (o tocca) una casella per la spiegazione: scadenza, fin dove è arrivato il dato. La scadenza di ogni dato, a che mese si riferisce la colonna e cosa resta bloccato se manca sono in fondo al riquadro, in «Scadenze e cosa blocca»." perche="Per vedere di colpo quale mese e quale station non sono completi." /></h3>
            <div className="mt-2">
              <table className="table-base text-sm">
                <thead><tr>
                  <ThSpiegato cosa="Il dato e la sua regola di scadenza." da="le regole del registro">Dato</ThSpiegato>
                  <ThSpiegato cosa="La station." da="il registro">Station</ThSpiegato>
                  {r.mostrati.map((m) => <ThSpiegato key={m} cosa={`Stato del dato per ${meseLungo(m)}.`} come="c'è, fino al giorno (in regola), atteso, atteso ma utile, manca." da="il registro">{nomeMese(m)}</ThSpiegato>)}
                  <ThSpiegato cosa="Chi lo deve dare." da="le regole del registro e la configurazione">Chi</ThSpiegato>
                </tr></thead>
                <tbody>
                  {DOMINI.filter((d) => d.gruppo === gr).flatMap((d) => r.righe.filter((x) => x.dominio === d.id).map((x, i) => (
                    <tr key={`${x.dominio}|${x.station}`} className={i === 0 ? "border-t-2 border-line" : ""}>
                      <td className="font-semibold" title={i === 0 ? `Scadenza: ${d.regola}.` : undefined}>{i === 0 ? d.nome : null}</td>
                      <td>{x.station === "tutte" ? "tutte" : x.station}</td>
                      {r.mostrati.map((m) => <td key={m}><Casella c={x.celle[m]} /></td>)}
                      <td className="text-xs text-ink-muted">{i === 0 ? chi(d.id) : null}</td>
                    </tr>
                  )))}
                </tbody>
              </table>
            </div>
            {/* una «i» per riquadro (giro del 18/12/2026): quella di ogni dato è diventata questo elenco chiuso */}
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer font-semibold text-brand">Scadenze e cosa blocca, dato per dato ({DOMINI.filter((d) => d.gruppo === gr).length})</summary>
              <ul className="mt-2 flex flex-col gap-1.5 text-ink-muted">
                {DOMINI.filter((d) => d.gruppo === gr).map((d) => (
                  <li key={d.id}><b className="text-ink">{d.nome}.</b> Il mese della colonna è il {d.mese}. Scadenza: {d.regola}. Se manca restano stimati o bloccati: {d.blocca.join("; ")}.</li>
                ))}
              </ul>
            </details>
            {gr === "Mezzi" && r.senzaTelepass.length > 0 && <p className="mt-2 text-xs text-ink-muted">Telepass: {r.senzaTelepass.join(" e ")} non compaiono in nessuna elaborazione di quest&apos;anno (nessun dispositivo): lì il pedaggio è zero vero, non un dato mancante.</p>}
          </div>
        ))}
      </div>
    </section>
  );
}
