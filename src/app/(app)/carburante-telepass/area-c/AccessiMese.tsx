import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Quota } from "@/components/Quota";
import { Esplodi } from "@/components/Esplodi";
import { ColonnePezzi } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { MESI } from "@/domain/telepass/comune";

export type MeseAreaC = { mese: string; accessi: number; euro: number; targhe: number; corretti: number; fatturato: number | null };
export type TargaAreaC = { targa: string; accessi: number; euro: number };
/** Lo scarico del portale Telepass in tre numeri, per la sintesi in testa: null = nessuno scarico caricato. */
export type ScaricoAreaC = { daSistemare: number; aPosto: number; il: string } | null;

// con il punto delle migliaia anche sotto diecimila («1.904 accessi», «4.762,50 €»), come nei grafici
const eur = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" } as Intl.NumberFormatOptions);
const num = (x: number) => x.toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions);
const pl = (n: number, uno: string, piu: string) => `${num(n)} ${n === 1 ? uno : piu}`;
const nomeMese = (m: string) => `${MESI[Number(m.slice(5, 7))]} ${m.slice(0, 4)}`;
const giorno = (iso: string) => new Date(iso).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Rome" });
/** Mesi disegnati nel grafico in testa: gli ultimi, il resto è nella tabella «Accessi mese per mese». */
const MESI_GRAFICO = 12;

const meseDopo = (m: string) => { const [a, b] = m.split("-").map(Number); return b === 12 ? `${a + 1}-01` : `${a}-${String(b + 1).padStart(2, "0")}`; };
const totale = (mesi: MeseAreaC[]) => mesi.reduce((a, m) => ({ accessi: a.accessi + m.accessi, euro: a.euro + m.euro }), { accessi: 0, euro: 0 });
/** Fatturato di DLO4 degli stessi mesi: solo se ogni mese è fatturato fino alla fine, altrimenti la percentuale non c'è. */
const fatturato = (mesi: MeseAreaC[]) => (mesi.length && mesi.every((m) => m.fatturato) ? mesi.reduce((a, m) => a + (m.fatturato ?? 0), 0) : null);

/** Un numero di sintesi in testa alla pagina: porta alla sezione che lo spiega (un collegamento a una sezione chiusa la apre). */
function Numero({ href, etichetta, valore, unita, children }: { href: string; etichetta: string; valore: string | null; unita?: string; children?: React.ReactNode }) {
  return (
    <a href={href} className="flex flex-col gap-0.5 rounded-control border border-line bg-surface p-3 hover:bg-surface-sunken md:p-4">
      <span className="text-sm text-ink-muted">{etichetta}</span>
      <span className="whitespace-nowrap text-[24px] font-semibold leading-tight tracking-tight tabular-nums md:text-[32px]">{valore ?? <span className="text-ink-faint">—</span>}{valore !== null && unita ? <span className="ml-1 text-sm font-normal tracking-normal text-ink-muted">{unita}</span> : null}</span>
      {children}
    </a>
  );
}

/**
 * La sintesi in testa alla pagina (titolare 18/12/2026: prima i numeri e un grafico, il resto si apre): accessi e spesa
 * dell'ultimo mese salvato e dell'anno, le targhe da sistemare sul portale e la targa che entra di più. Nessun conto nuovo:
 * sono le somme delle righe delle tabelle qui sotto.
 */
export function SintesiAreaC({ mesi, targhe, scarico, puoCaricare }: { mesi: MeseAreaC[]; targhe: TargaAreaC[]; scarico: ScaricoAreaC; /** vede il caricamento dello scarico in fondo alla pagina */ puoCaricare: boolean }) {
  const ultimo = mesi[mesi.length - 1] ?? null;
  const anno = ultimo?.mese.slice(0, 4) ?? null;
  const delAnno = anno ? mesi.filter((m) => m.mese.startsWith(anno)) : [];
  const totAnno = totale(delAnno);
  // i mesi del grafico vanno di fila: un mese senza file Telepass elaborato resta un posto vuoto, non sparisce e non è zero
  const diFila: string[] = [];
  for (let m = mesi[0]?.mese; m && ultimo && m <= ultimo.mese && diFila.length < 240; m = meseDopo(m)) diFila.push(m);
  const grafico = diFila.slice(-MESI_GRAFICO).map((m) => ({ mese: m, dato: mesi.find((x) => x.mese === m) ?? null }));
  const prima = targhe[0] ?? null;
  return (
    <section className="card p-4 md:p-5" aria-label="Area C in sintesi">
      <h2 className="mb-3 text-[19px] font-semibold">Quanto entriamo in Area C e quanto costa<Guida
        cosa={"Gli ingressi nell'Area C di Milano e il loro costo nell'ultimo mese salvato e nell'anno, quante targhe sono da sistemare sul portale Telepass e la targa che entra di più."}
        da={"le elaborazioni Telepass salvate in Telepass, fuel card e Area C → Telepass del mese (accessi e costo) e lo scarico Area C del portale Telepass confrontato con i mezzi del sito (targhe da sistemare)"}
        come={"Ogni accesso vale 7,50 € e va a DLO4. L'anno è la somma dei mesi salvati di quell'anno. La percentuale è sul fatturato Amazon di DLO4 degli stessi mesi; se un mese non è fatturato fino alla fine non c'è. Un mese non ancora elaborato manca: non è zero."}
        perche={"Per vedere subito quanto costa l'Area C e se c'è qualcosa da sistemare, senza aprire le tabelle."} /></h2>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero href="#mesi" etichetta={ultimo ? `Ultimo mese: ${nomeMese(ultimo.mese).toLowerCase()}` : "Ultimo mese"} valore={ultimo ? num(ultimo.accessi) : null} unita="accessi">
          {ultimo ? <span className="text-sm"><b>{eur(ultimo.euro)} €</b> <Quota valore={ultimo.euro} base={ultimo.fatturato} su="del fatt. DLO4" /></span> : <span className="text-xs text-ink-muted">Nessun accesso salvato.</span>}
          {ultimo ? <span className="text-xs text-ink-muted">{pl(ultimo.targhe, "targa", "targhe diverse")}</span> : null}
        </Numero>
        <Numero href="#mesi" etichetta={anno ? `Anno ${anno}` : "Anno"} valore={anno ? num(totAnno.accessi) : null} unita="accessi">
          {anno ? <span className="text-sm"><b>{eur(totAnno.euro)} €</b> <Quota valore={totAnno.euro} base={fatturato(delAnno)} su="del fatt. DLO4" /></span> : null}
          <span className="text-xs text-ink-muted">{ultimo && anno ? <>{pl(delAnno.length, "mese salvato", "mesi salvati")}, fino a {nomeMese(ultimo.mese).toLowerCase()}</> : "Nessun accesso salvato."}</span>
        </Numero>
        <Numero href="#controllo" etichetta="Targhe da sistemare" valore={scarico ? num(scarico.daSistemare) : null} unita={scarico ? "sul portale" : undefined}>
          <span className="text-xs text-ink-muted">{scarico ? <>{pl(scarico.aPosto, "mezzo", "mezzi")} in flotta a posto · scarico del {giorno(scarico.il)}</> : "Nessuno scarico del portale Telepass caricato."}</span>
        </Numero>
        <Numero href="#targhe" etichetta="La targa che entra di più" valore={prima ? prima.targa : null}>
          {prima ? <span className="text-xs text-ink-muted">{pl(prima.accessi, "accesso", "accessi")} in tutti i mesi salvati · {eur(prima.euro)} €</span> : null}
        </Numero>
      </div>
      {mesi.length > 0 && (
        <figure className="m-0">
          <figcaption className="mb-2 text-sm font-semibold">Accessi mese per mese</figcaption>
          <ColonnePezzi altezza={190} descrizione="Accessi all'Area C di Milano mese per mese." serie={[{ nome: "Accessi (7,50 € l'uno)", colore: COLORI.blu }]}
            periodi={grafico.map(({ mese, dato }) => ({ chiave: mese, etichetta: MESI[Number(mese.slice(5, 7))].slice(0, 3).toLowerCase(), nome: dato ? `${nomeMese(mese)}: ${eur(dato.euro)} €` : `${nomeMese(mese)}: file Telepass non elaborato`, parti: [dato ? dato.accessi : null] }))} />
          <p className="mt-2 text-xs text-ink-muted">Un mese senza colonna non ha ancora il file Telepass elaborato: manca, non è zero. Tutti i numeri sono in <a className="text-brand underline" href="#mesi">Accessi mese per mese</a>.</p>
        </figure>
      )}
      {puoCaricare && <p className="mt-2 text-xs text-ink-muted">Hai uno scarico nuovo del portale Telepass? <a className="text-brand underline" href="#carica">Caricalo in fondo alla pagina</a>.</p>}
    </section>
  );
}

/** Accessi all'Area C di Milano mese per mese e targhe che entrano di più, dalle elaborazioni Telepass salvate: due sezioni da aprire. */
export function AccessiMese({ mesi, targhe }: { mesi: MeseAreaC[]; targhe: TargaAreaC[] }) {
  const tot = totale(mesi);
  const fattTot = fatturato(mesi);
  const totTarghe = targhe.reduce((a, t) => ({ accessi: a.accessi + t.accessi, euro: a.euro + t.euro }), { accessi: 0, euro: 0 });
  return (
    <>
      <Esplodi id="mesi" titolo="Accessi mese per mese" riassunto={mesi.length ? <>{pl(mesi.length, "mese", "mesi")} · {pl(tot.accessi, "accesso", "accessi")} · {eur(tot.euro)} €</> : "Nessun accesso salvato."}>
        <h3 className="mb-1 font-semibold">Accessi e costo di ogni mese<Guida
          cosa={"Quante volte i nostri furgoni sono entrati nell'Area C di Milano ogni mese e quanto è costato, con le targhe che entrano di più."}
          da={"le elaborazioni Telepass salvate in Telepass, fuel card e Area C → Telepass del mese: ogni transazione pagata con la targa è un accesso Area C."}
          come={"Ogni accesso vale 7,50 € e va a DLO4 (regola del 3/11/2026): anche quelli che Telepass ha scritto a 4,50 € si contano a 7,50 €. La percentuale è sul fatturato Amazon di DLO4 dello stesso mese."}
          perche={"Per avere il costo dell'Area C mese per mese senza aspettare il consuntivo contabile, e per sapere quali furgoni entrano più spesso a Milano."} /></h3>
        {mesi.length === 0 ? <p className="text-sm text-ink-muted">Nessun accesso salvato: si salvano elaborando il file Telepass del mese.</p> : (
          <>
            <p className="mb-3 text-sm text-ink-muted">{num(tot.accessi)} accessi in {mesi.length} mesi = {eur(tot.euro)} € <Quota valore={tot.euro} base={fattTot} su="del fatturato DLO4" /></p>
            <div className="overflow-x-auto"><table className="table-base text-sm">
              <thead><tr>
                <ThSpiegato cosa="Il mese delle transazioni Telepass.">Mese</ThSpiegato>
                <ThSpiegato cosa="Gli ingressi nell'Area C del mese." come="Transazioni pagate con la targa nel file Telepass del mese." da="elaborazioni Telepass salvate">Accessi</ThSpiegato>
                <ThSpiegato cosa="Il costo dell'Area C del mese." come="Accessi × 7,50 €." da="elaborazioni Telepass salvate">Costo €</ThSpiegato>
                <ThSpiegato cosa="Quanti furgoni diversi sono entrati almeno una volta." come="Targhe distinte tra gli accessi del mese." da="elaborazioni Telepass salvate">Targhe</ThSpiegato>
                <ThSpiegato cosa="Accessi che Telepass ha fatturato a un importo diverso da 7,50 €, contati comunque a 7,50 €." come="Accessi con l'importo del file diverso da 7,50 €." da="elaborazioni Telepass salvate">Importo corretto</ThSpiegato>
              </tr></thead>
              <tbody>
                {mesi.map((m) => (
                  <tr key={m.mese}><td className="font-semibold">{nomeMese(m.mese)}</td><td>{num(m.accessi)}</td><td className="font-mono">{eur(m.euro)} <Quota valore={m.euro} base={m.fatturato} su="del fatt. DLO4" /></td><td>{m.targhe}</td><td className={m.corretti ? "text-warn" : "text-ink-faint"}>{m.corretti || "—"}</td></tr>
                ))}
                <tr className="font-semibold"><td>Totale</td><td>{num(tot.accessi)}</td><td className="font-mono">{eur(tot.euro)}</td><td /><td>{mesi.reduce((a, m) => a + m.corretti, 0) || "—"}</td></tr>
              </tbody>
            </table></div>
          </>
        )}
      </Esplodi>

      <Esplodi id="targhe" titolo="Le targhe che entrano di più" riassunto={targhe.length ? <>Le prime {targhe.length} in tutti i mesi salvati · {pl(totTarghe.accessi, "accesso", "accessi")} · {eur(totTarghe.euro)} €</> : "Nessun accesso salvato."}>
        <h3 className="mb-2 font-semibold">Le prime {targhe.length || 10} targhe (tutti i mesi salvati)<Guida
          cosa={"Le targhe che sono entrate più volte nell'Area C di Milano, sommando tutti i mesi salvati."}
          da={"le elaborazioni Telepass salvate in Telepass, fuel card e Area C → Telepass del mese: ogni transazione pagata con la targa è un accesso Area C."}
          come={"Accessi della targa in tutti i mesi salvati; costo = accessi × 7,50 €. In piccolo la quota sul costo dell'Area C di tutti i mesi. La riga Totale somma solo le targhe dell'elenco, non tutte."}
          perche={"Per sapere quali furgoni entrano più spesso a Milano."} /></h3>
        {targhe.length === 0 ? <p className="text-sm text-ink-muted">Nessun accesso salvato: si salvano elaborando il file Telepass del mese.</p> : (
          <div className="overflow-x-auto"><table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="La targa del furgone che è entrato in Area C.">Targa</ThSpiegato>
              <ThSpiegato cosa="Gli ingressi della targa in tutti i mesi salvati." da="elaborazioni Telepass salvate">Accessi</ThSpiegato>
              <ThSpiegato cosa="Il costo degli ingressi della targa." come="Accessi × 7,50 €." da="elaborazioni Telepass salvate">Costo €</ThSpiegato>
            </tr></thead>
            <tbody>
              {targhe.map((t) => <tr key={t.targa}><td className="font-mono">{t.targa}</td><td>{t.accessi}</td><td className="font-mono">{eur(t.euro)} <Quota valore={t.euro} base={tot.euro} su="dell'Area C" /></td></tr>)}
              <tr className="font-semibold"><td>Totale delle prime {targhe.length}</td><td>{num(totTarghe.accessi)}</td><td className="font-mono">{eur(totTarghe.euro)} <Quota valore={totTarghe.euro} base={tot.euro} su="dell'Area C" /></td></tr>
            </tbody>
          </table></div>
        )}
      </Esplodi>
    </>
  );
}
