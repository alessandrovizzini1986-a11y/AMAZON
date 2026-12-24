import Link from "next/link";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Esplodi } from "@/components/Esplodi";
import { DOMINI, DOMINIO, ETICHETTA_CELLA, gm, gma, hrefBuco, nonLettiInParole, puntiCiechi, type Cella, type IdDominio, type StatoCella } from "@/domain/completezza";
import type { Registro } from "@/lib/completezza";
import { eAltri, gruppiConDati, mancantiNelMese, pl, type SintesiRegistro } from "./sintesi";

const MESI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const nomeMese = (m: string) => `${MESI[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;
const MESI_LUNGHI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
export const meseLungo = (m: string) => `${MESI_LUNGHI[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const COLORE: Record<StatoCella, string> = {
  ok: "bg-ok-soft text-ok", parziale: "bg-ok-soft text-ok", utile: "bg-warn-soft text-warn", atteso: "bg-surface-sunken text-ink-muted",
  mancante: "bg-danger-soft font-semibold text-danger", prima: "text-ink-faint",
};

/** Una casella della griglia: lo stato in parole (mai solo il colore); la spiegazione completa al passaggio. */
function Casella({ c }: { c: Cella | undefined }) {
  const stato: StatoCella = c?.stato ?? "prima";
  const testo = !c || stato === "prima" ? "—" : stato === "parziale" && c.finoAl ? `fino al ${gm(c.finoAl)}` : stato === "mancante" && c.finoAl ? `manca dopo il ${gm(c.finoAl)}` : ETICHETTA_CELLA[stato];
  return <span role="cell" title={c?.nota} className={`flex min-h-7 min-w-0 items-center justify-center rounded-[5px] px-0.5 py-1 text-center text-[11px] leading-tight sm:text-xs ${COLORE[stato]}`}>{testo}</span>;
}

/**
 * Registro di completezza (fase 1 del prompt «sito intelligente»): ogni dato, station e mese, con chi lo deve dare e cosa blocca.
 * I numeri di sintesi stanno in testa alla pagina; qui ci sono le sezioni da aprire (titolare 18/12/2026): i punti ciechi e,
 * per ogni parte del sito, la griglia dei mesi. `aperto` = la pagina è stata aperta sul registro (`?sezione=registro`).
 * `r` e `visibili` sono già quelli di chi guarda (`registroVisibile`, `dominiVisibili`): per il titolare, tutti.
 */
export function RegistroCompletezza({ r, s, aperto, visibili, titolare }: { r: Registro; s: SintesiRegistro; aperto: boolean; visibili: IdDominio[]; titolare: boolean }) {
  const ciechi = puntiCiechi(r.righe), nonLetti = nonLettiInParole(r.nonLetti);
  const corrente = r.mostrati.at(-1)!;
  // nel codice solo il ruolo; il nome arriva dalla configurazione (completezza.responsabili)
  const chi = (id: keyof typeof DOMINIO) => r.responsabili[id] ? `${DOMINIO[id].ruolo} — ${r.responsabili[id]}` : DOMINIO[id].ruolo;
  const da = titolare ? "le tabelle che ogni caricamento riempie (tracking, buste, fatture, portale, Q8, Telepass, telematica, contabilità, ADIT, Report ore di Adecco, payroll, mandati e file del giorno di GLS)" : "le tabelle che ogni caricamento riempie";
  // chi non è il titolare vede una parte dei dati: «ci sono tutti» vale solo per quelli
  const tutti = titolare ? "tutti i dati dovuti ci sono" : "i dati dovuti delle pagine che apri ci sono";
  const primoCieco = ciechi.filter((x) => !x.mai && x.mancaDal).map((x) => x.mancaDal!).sort()[0];
  return (
    <section id="registro" className="flex scroll-mt-28 flex-col gap-3">
      <h2 className="text-[19px] font-semibold">Registro di completezza<Guida cosa={`Per ogni dato ${titolare ? "del sito" : "delle pagine che apri"}, station per station e mese per mese: c'è, è atteso (non ancora dovuto) o manca (la scadenza è passata). Con chi lo deve dare e quali conti restano bloccati.`}
        da={da} come="Dati a mese: c'è se il mese è salvato; se no è atteso fino alla scadenza e poi manca. Dati a giorni (fatture, Q8, portale, telematica): ogni giorno è dovuto pochi giorni dopo; «fino al» = arrivati fino a quel giorno e in regola. I file di GLS si contano con le stesse caselle di «Carica i file GLS», dal 1° dicembre 2026, e sono dovuti entro 3 giorni lavorativi. Giallo «atteso, utile»: il tracking del mese in corso dal 20, perché serve alla stima di metà mese. «—» = mese prima che il sito raccogliesse quel dato."
        perche="Per sapere cosa il sito non sa prima di leggere un numero: un dato che manca non vale zero, e i conti che ne dipendono sono stime o restano bloccati." /></h2>

      <Esplodi id="punti-ciechi" aperto={aperto} titolo="Punti ciechi: i dati che mancano"
        riassunto={ciechi.length === 0 ? (nonLetti ? `Non lo so: adesso non riesco a leggere ${nonLetti}.` : `Nessuno: ${tutti}.`) : <>{pl(ciechi.length, "riga", "righe")} oltre la scadenza · {s.datiCiechi.slice(0, 3).join(" · ")}{eAltri(s.datiCiechi.length - 3)}{primoCieco ? <> · il più vecchio da {meseLungo(primoCieco)}</> : null}</>}>
        <p className="mb-2 text-sm text-ink-muted">Ogni dato che doveva già esserci e non c&apos;è: da quando, chi lo deve dare e quali conti blocca.<Guida cosa="Ogni dato che manca, da quando, chi lo deve dare e quali conti blocca." da={da} come="Le righe del registro con almeno un mese oltre la scadenza; «da» = il primo mese mancante da dicembre dell'anno scorso." perche="È la lista delle cose da recuperare: dopo il caricamento la riga sparisce da sola." /></p>
        {nonLetti && <p className="mb-2 text-sm text-warn">Adesso non riesco a leggere: {nonLetti}. Qui non ci sono: riprova tra qualche minuto.</p>}
        {ciechi.length === 0 ? <p className={`text-sm ${nonLetti ? "text-ink-muted" : "text-ok"}`}>{nonLetti ? "Tra i dati che ho letto non ne manca nessuno." : `Nessun punto cieco: ${tutti}.`}</p> : (
          <table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="Il dato che manca." da="il registro qui sotto">Dato</ThSpiegato>
              <ThSpiegato cosa="La station (o «tutte» per i dati che non sono per station)." da="il registro">Station</ThSpiegato>
              <ThSpiegato cosa="Il primo mese in ritardo." come="Primo mese rosso da dicembre dell'anno scorso; «mai» = il sito non l'ha mai ricevuto." da="il registro">Da</ThSpiegato>
              <ThSpiegato cosa={titolare ? "Chi lo deve dare: il ruolo, e il nome se è scritto in Configurazione (completezza.responsabili)." : "Chi lo deve dare."} da={titolare ? "le regole del registro e la configurazione" : "le regole del registro"}>Chi</ThSpiegato>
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
                    <td><Link className="btn-secondary" href={hrefBuco(x.dominio, x.mancaDal)}>Apri</Link></td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot><tr><td colSpan={6} className="font-semibold">Totale: {pl(ciechi.length, "punto cieco", "punti ciechi")}, in {pl(s.datiCiechi.length, "dato", "dati")}</td></tr></tfoot>
          </table>
        )}
      </Esplodi>

      <div id="registro-tabelle" className="flex scroll-mt-28 flex-col gap-3">
        {gruppiConDati(s).map((n) => {
          const gr = n.gruppo, domini = DOMINI.filter((d) => d.gruppo === gr && visibili.includes(d.id));
          const righeGr = r.righe.filter((x) => DOMINIO[x.dominio]?.gruppo === gr);
          return (
            <Esplodi key={gr} id={`registro-${gr.toLowerCase()}`} aperto={aperto} titolo={`${gr}: dati per mese`}
              riassunto={<>{pl(domini.length, "dato", "dati")}, {pl(n.righe, "riga", "righe")} · {n.ciechi ? <b className="text-danger">{pl(n.ciechi, "manca", "mancano")} oltre la scadenza</b> : n.nonLetti ? "non lo so: qualche dato adesso non si legge" : "niente manca"} · {pl(n.attesi, "atteso", "attesi")} per {nomeMese(corrente)}</>}>
              <p className="mb-2 text-sm text-ink-muted">Una riga per station, una colonna per mese (gli ultimi {r.mostrati.length}).<Guida cosa={`I dati della parte «${gr}», station per station, negli ultimi ${r.mostrati.length} mesi.`} da={da} come="Ogni casella dice lo stato in parole: c'è, fino al giorno (in regola), atteso, atteso ma utile, manca. Passa sopra una casella per la spiegazione: scadenza, fin dove è arrivato il dato. Accanto al nome del dato c'è chi lo deve dare. L'ultima riga conta le righe oltre la scadenza in ogni mese. La scadenza di ogni dato, a che mese si riferisce la colonna e cosa resta bloccato se manca sono in fondo, in «Scadenze e cosa blocca»." perche="Per vedere di colpo quale mese e quale station non sono completi." /></p>
              {/* griglia fatta di riquadri e non una tabella: sul telefono le tabelle diventano schede, e questa deve restare una griglia */}
              <div role="table" aria-label={`${gr}: dati per mese`} className="grid max-w-3xl items-stretch gap-1 text-sm" style={{ gridTemplateColumns: `minmax(3.25rem, auto) repeat(${r.mostrati.length}, minmax(0, 1fr))` }}>
                <div role="row" className="contents">
                  <span role="columnheader" className="self-end text-xs font-semibold uppercase tracking-wide text-ink-muted">Station</span>
                  {r.mostrati.map((m) => <span role="columnheader" key={m} title={`Stato del dato per ${meseLungo(m)}`} className="self-end text-center text-xs font-semibold text-ink-muted">{nomeMese(m)}</span>)}
                </div>
                {domini.map((d) => {
                  const righe = righeGr.filter((x) => x.dominio === d.id);
                  if (!righe.length) return null;
                  return (
                    <div key={d.id} role="rowgroup" className="contents">
                      <div role="row" className="col-span-full mt-2 border-t border-line pt-2">
                        <span role="cell" aria-colspan={r.mostrati.length + 1} className="block leading-snug" title={`Scadenza: ${d.regola}.`}><b>{d.nome}</b> <span className="text-xs text-ink-muted">· {chi(d.id)}</span></span>
                      </div>
                      {righe.map((x) => (
                        <div key={x.station} role="row" className="contents">
                          <span role="rowheader" className="self-center text-[13px] font-semibold">{x.station === "tutte" ? "tutte" : x.station}</span>
                          {r.mostrati.map((m) => <Casella key={m} c={x.celle[m]} />)}
                        </div>
                      ))}
                    </div>
                  );
                })}
                {/* l'ultima riga è il conto, non una somma di caselle: quante righe sono oltre la scadenza in ogni mese */}
                <span aria-hidden className="col-span-full mt-2 border-t-2 border-line" />
                <div role="row" className="contents">
                  <span role="rowheader" title="Righe con il mese oltre la scadenza" className="self-center text-[13px] font-semibold">Mancano</span>
                  {r.mostrati.map((m) => { const k = mancantiNelMese(righeGr, m); return <span role="cell" key={m} className={`text-center text-[13px] tabular-nums ${k ? "font-semibold text-danger" : "text-ink-muted"}`}>{k}</span>; })}
                </div>
              </div>
              {/* una «i» per riquadro (giro del 18/12/2026): quella di ogni dato è diventata questo elenco chiuso */}
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer font-semibold text-brand">Scadenze e cosa blocca, dato per dato ({domini.length})</summary>
                <ul className="mt-2 flex flex-col gap-1.5 text-ink-muted">
                  {domini.map((d) => (
                    <li key={d.id}><b className="text-ink">{d.nome}.</b> Il mese della colonna è il {d.mese}. Scadenza: {d.regola}. Se manca restano stimati o bloccati: {d.blocca.join("; ")}.</li>
                  ))}
                </ul>
              </details>
              {gr === "Mezzi" && r.senzaTelepass.length > 0 && <p className="mt-2 text-xs text-ink-muted">Telepass: {r.senzaTelepass.join(" e ")} non compaiono in nessuna elaborazione di quest&apos;anno (nessun dispositivo): lì il pedaggio è zero vero, non un dato mancante.</p>}
            </Esplodi>
          );
        })}
      </div>
    </section>
  );
}
