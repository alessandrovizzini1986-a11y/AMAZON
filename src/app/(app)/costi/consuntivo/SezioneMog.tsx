import Link from "next/link";
import { Esplodi } from "@/components/Esplodi";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { TabellaCorta } from "@/components/TabellaCorta";
import { NOME_ESITO_MOG, TOLLERANZA_MOG_EURO } from "@/domain/mog/confronto";
import { buchiMog } from "@/domain/mog/coperturaConto";
import { confrontoMogMese, mesiMog, mogPrimaDellInvio, rischioMogMese } from "@/lib/costi/mogControllo";
import { oggiRoma } from "@/lib/compliance/dati";
import { meseScritto as it } from "@/lib/mesi";

const gm = (d: string | null) => (d ? `${d.slice(8)}/${d.slice(5, 7)}` : "—");
const eur = (v: number) => `${v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" })} €`;
const pl = (n: number, uno: string, piu: string) => `${n.toLocaleString("it-IT", { useGrouping: "always" })} ${n === 1 ? uno : piu}`;
const DA = "il conto del monte ore che il sito salva da solo a ogni controllo delle presenze dell'ufficio, e le righe «INTEGRAZIONE MOG» della fattura dell'agenzia (ADIT)";

/**
 * Integrazioni MOG: il conto del sito contro la fattura di Adecco, mese per mese e persona per persona, e chi è a rischio
 * nel mese in corso (titolare 20/12/2026: «occhio alle integrazioni MOG, anche lì va messo un controllo automatico»).
 * Regole in src/domain/mog/confronto.ts, letture in src/lib/costi/mogControllo.ts. Gli stessi numeri fanno i due semafori.
 */
export async function SezioneMog({ mese }: { mese: string | null }) {
  const oggi = oggiRoma();
  // una lettura non riuscita non è «nessun mese da chiudere»: si dice
  let rotta = false;
  const leggi = <T,>(x: Promise<T>): Promise<T | null> => x.catch(() => { rotta = true; return null; });
  const { mesi, aperto, daMandare, scoperto } = (await leggi(mesiMog(oggi))) ?? { mesi: [], aperto: null, daMandare: null, scoperto: null };
  // il confronto con la fattura si fa solo sui mesi che hanno sia il conto del sito sia l'ADIT: senza fattura non c'è niente da confrontare
  const insieme = mesi.filter((m) => m.calcolato?.chiuso && m.aditCaricato);
  const scelto = (mese && insieme.find((m) => m.mese === mese)?.mese) || insieme[0]?.mese || null;
  // il totale e le differenze solo sui mesi in cui il sito ha contato tutte le station
  const pieni = insieme.filter((m) => !m.copertura.mancano.length);
  const [c, r, pr] = await Promise.all([scelto ? leggi(confrontoMogMese(scelto)) : null, aperto ? leggi(rischioMogMese(aperto)) : null, daMandare ? leggi(mogPrimaDellInvio(daMandare)) : null]);
  // finché manca il conto di una station non si dice «nessuno», né che i tracking possono partire
  const buchiP = pr ? buchiMog(pr.copertura) : "", buchiR = r ? buchiMog(r.copertura) : "", buchiC = c ? buchiMog(c.copertura) : "";
  const manca = scoperto ? `per ${it(scoperto)} il conto fino a fine mese non c'è ancora` : "";
  const riassunto = <>
    {rotta ? "Non riesco a leggere tutto adesso: ricarica la pagina. " : null}
    {pr ? <>Prima di mandare i tracking di {it(pr.mese)}: <b>{pr.persone ? `${pl(pr.persone, "persona", "persone")} da chiudere, circa ${eur(pr.costo)}` : buchiP ? "non posso ancora dirlo" : "nessuno sotto il monte ore"}</b>{buchiP ? ` (${buchiP})` : ""}</> : manca || rotta ? null : "nessun mese in attesa di fattura"}
    {manca ? <>{pr ? ". Attenzione: " : ""}{manca}</> : null}
    {r ? <>. Questo mese: {r.persone ? `${pl(r.persone, "persona", "persone")} a rischio, circa ${eur(r.stima)}` : r.copertura.mancano.length ? "non posso ancora dire se qualcuno è a rischio" : "nessuno a rischio"}{buchiR ? ` (${buchiR})` : ""}</> : null}
    {c && scelto ? <>. Nella fattura di {it(scelto)}: {c.daGuardare.length ? `${eur(c.inPiu)} oltre il nostro conto` : "niente oltre il nostro conto"}{buchiC ? ` (${buchiC})` : ""}</> : null}
  </>;
  return (
    <Esplodi id="mog" titolo="Integrazioni MOG: le ore garantite non lavorate" riassunto={riassunto}>
      <div className="mb-3 text-sm text-ink-muted">Ogni somministrato ha un monte ore garantito (MOG). Se ne fa di meno, Adecco ci fattura le ore che mancano.<Guida
        cosa="chi è sotto il monte ore nel mese che sta per partire (da chiudere prima di mandare i tracking), chi è a rischio nel mese in corso, e in fondo quanto Adecco ha poi fatturato"
        da={DA}
        come={`il sito calcola l'integrazione con le regole di Adecco (ore mancanti al monte ore × tariffa Standard; la malattia vale le ore MOG di ogni giorno, evento per evento; le ore di Accordo non contano) e la confronta per codice fiscale con quella fatturata per lo stesso mese di competenza. Da guardare: fatturata più del conto di oltre ${TOLLERANZA_MOG_EURO} €, o fatturata a chi per il sito era a posto`}
        perche="per chiudere il MOG prima che i tracking partano (ferie o assenze non giustificate nei giorni vuoti) invece di rifare il lavoro dopo la mail di Adecco, e per dare rotte a chi è sotto finché il mese è aperto" /></div>

      <div id="mog-prima" className="scroll-mt-28">
        <h3 className="mb-1 text-sm font-bold">Prima di mandare i tracking: da chiudere</h3>
        {pr ? (<>
          <p className="mb-2 text-sm text-ink-muted">Per {it(pr.mese)}: {pr.persone ? <>se i tracking partono così Adecco addebita circa <b>{eur(pr.costo)}</b> ({pr.ore.toLocaleString("it-IT", { useGrouping: "always" })} ore). Si evita scrivendo ferie o assenze non giustificate nei giorni vuoti del tracking. Quali giorni, e il messaggio per la station, sono in Fine mese.</> : buchiP ? "non posso ancora dire se per il MOG i tracking possono partire." : "nessuno è sotto il monte ore: per il MOG i tracking possono partire."}</p>
          {buchiP && <p className="mb-2 rounded-control bg-warn-soft px-3 py-2 text-sm text-warn">Il conto non è ancora di tutte le station: {buchiP}. Si completa rifacendo la Verifica tracking fino all&apos;ultimo giorno del mese, con i loro tracking dei somministrati compilati fino in fondo.</p>}
          {pr.persone > 0 && <p className="mb-3"><Link className="btn-secondary text-sm" href={`/presenze/fine-mese?mese=${pr.mese}`}>Vedi i giorni vuoti di {it(pr.mese)} →</Link></p>}
          {pr.persone > 0 && (
            <TabellaCorta righe={pr.righe.length}><div className="overflow-x-auto">
              <table className="table text-sm" data-tabella-intera>
                <thead><tr>
                  <ThSpiegato cosa="la station" da="il conto del MOG dell'ultima Verifica tracking dell'ufficio, o dell'ultimo controllo di fine mese">Station</ThSpiegato>
                  <ThSpiegato cosa="il somministrato" da="il conto del MOG dell'ultima Verifica tracking dell'ufficio, o dell'ultimo controllo di fine mese">Persona</ThSpiegato>
                  <ThSpiegato cosa="sotto MOG = meno ore del monte ore; zero ore = contratto attivo e nessuna riga nel tracking" da="il conto del MOG">Stato</ThSpiegato>
                  <ThSpiegato className="text-right" cosa="le ore che mancano al monte ore del mese" come="monte ore meno ore del tracking (lavoro e assenze)" da="il conto del MOG">Ore mancanti</ThSpiegato>
                  <ThSpiegato className="text-right" cosa="quanto Adecco addebita se il tracking parte così" come="ore mancanti × tariffa Standard" da="il conto del MOG e l'ultima fattura dell'agenzia">Se parte così</ThSpiegato>
                </tr></thead>
                <tbody>{pr.righe.map((x) => <tr key={x.cf + x.station}><td className="font-semibold">{x.station}</td><td>{x.nome}</td><td>{x.stato.toLowerCase()}</td><td className="text-right tabular-nums">{x.oreMancanti.toLocaleString("it-IT", { useGrouping: "always" })}</td><td className="text-right tabular-nums">{eur(x.costo)}</td></tr>)}</tbody>
                <tfoot><tr className="font-bold"><td>Totale</td><td>{pl(pr.persone, "persona", "persone")}</td><td></td><td className="text-right tabular-nums">{pr.ore.toLocaleString("it-IT", { useGrouping: "always" })}</td><td className="text-right tabular-nums">{eur(pr.costo)}</td></tr></tfoot>
              </table>
            </div></TabellaCorta>
          )}
        </>) : <p className="text-sm text-ink-muted">{rotta ? "Non riesco a leggere il conto adesso. Ricarica la pagina. " : scoperto ? "" : "Nessun mese in attesa di fattura. "}Il prossimo compare da solo quando fai la Verifica tracking fino all&apos;ultimo giorno del mese.</p>}
        {manca && <p className="mt-2 rounded-control bg-warn-soft px-3 py-2 text-sm text-warn">Attenzione: {manca}. Prima di mandare quei tracking fai la Verifica tracking fino all&apos;ultimo giorno del mese.</p>}
      </div>

      <div id="mog-rischio" className="scroll-mt-28">
        <h3 className="mb-1 mt-4 text-sm font-bold">Mese in corso: chi è a rischio, e si rimedia dando rotte</h3>
        {r ? (<>
          <p className="mb-2 text-sm text-ink-muted">Con il tracking fino al {gm(r.finoA)}: {r.persone ? <>a fine mese mancherebbero {r.ore.toLocaleString("it-IT", { useGrouping: "always" })} ore, circa <b>{eur(r.stima)}</b> da pagare ad Adecco.</> : r.copertura.mancano.length ? "non posso ancora dire se qualcuno è a rischio." : "nessuno è a rischio."}{buchiR && <> <span className="text-warn">Non tutte le station sono allo stesso punto: {buchiR}.</span></>}</p>
          {r.persone > 0 && (
            <TabellaCorta righe={r.righe.length}><div className="overflow-x-auto">
              <table className="table text-sm" data-tabella-intera>
                <thead><tr>
                  <ThSpiegato cosa="la station" da="il conto del MOG dell'ultima Verifica tracking dell'ufficio, o dell'ultimo controllo settimanale">Station</ThSpiegato>
                  <ThSpiegato cosa="il somministrato" da="il conto del MOG dell'ultima Verifica tracking dell'ufficio, o dell'ultimo controllo settimanale">Persona</ThSpiegato>
                  <ThSpiegato cosa="a rischio = la stima a fine mese resta sotto il monte ore; zero ore = contratto attivo e nessuna ora nel tracking" da="il conto del MOG">Stato</ThSpiegato>
                  <ThSpiegato className="text-right" cosa="le ore che mancherebbero a fine mese" come="monte ore del mese meno le ore previste a fine mese" da="il conto del MOG">Ore mancanti</ThSpiegato>
                  <ThSpiegato className="text-right" cosa="quanto Adecco fatturerebbe di integrazione" come="ore mancanti × tariffa Standard" da="il conto del MOG e l'ultima fattura dell'agenzia">Stima</ThSpiegato>
                </tr></thead>
                <tbody>{r.righe.map((x) => <tr key={x.cf + x.station}><td className="font-semibold">{x.station}</td><td>{x.nome}</td><td>{x.stato.toLowerCase()}</td><td className="text-right tabular-nums">{x.oreMancanti.toLocaleString("it-IT", { useGrouping: "always" })}</td><td className="text-right tabular-nums">{eur(x.stima)}</td></tr>)}</tbody>
                <tfoot><tr className="font-bold"><td>Totale</td><td>{pl(r.persone, "persona", "persone")}</td><td></td><td className="text-right tabular-nums">{r.ore.toLocaleString("it-IT", { useGrouping: "always" })}</td><td className="text-right tabular-nums">{eur(r.stima)}</td></tr></tfoot>
              </table>
            </div></TabellaCorta>
          )}
        </>) : rotta ? <p className="text-sm text-ink-muted">Non riesco a leggere il conto adesso. Ricarica la pagina.</p> : <p className="text-sm text-ink-muted">Questo mese non c&apos;è ancora il conto del monte ore: si salva da solo quando l&apos;ufficio fa la Verifica tracking.</p>}
      </div>
      <h3 className="mb-1 mt-5 text-sm font-bold">Dopo la fattura, mese per mese</h3>
      <div className="overflow-x-auto">
        <table className="table text-sm" data-tabella-intera>
          <thead><tr>
            <ThSpiegato cosa="il mese di lavoro" da={DA}>Mese</ThSpiegato>
            <ThSpiegato className="text-right" cosa="le persone per cui il sito calcola un'integrazione" come="stato «sotto MOG» o «zero ore» nel conto di fine mese" da="il conto del MOG salvato dal sito">Persone, per noi</ThSpiegato>
            <ThSpiegato className="text-right" cosa="l'integrazione calcolata dal sito" come="ore mancanti al monte ore × tariffa Standard della fattura dell'agenzia" da="il conto del MOG salvato dal sito">Calcolata</ThSpiegato>
            <ThSpiegato className="text-right" cosa="le persone a cui Adecco ha fatturato un'integrazione" da="la fattura dell'agenzia (ADIT), righe «INTEGRAZIONE MOG» di quel mese">Persone, per Adecco</ThSpiegato>
            <ThSpiegato className="text-right" cosa="l'integrazione fatturata da Adecco" da="la fattura dell'agenzia (ADIT), righe «INTEGRAZIONE MOG» di quel mese">Fatturata</ThSpiegato>
            <ThSpiegato className="text-right" cosa="fatturata meno calcolata" come="solo dove ci sono tutti e due i numeri: un dato che manca non è zero" da="conto di questa tabella">Differenza</ThSpiegato>
            <ThSpiegato cosa="cosa manca per fare il confronto" da="il sito">Nota</ThSpiegato>
          </tr></thead>
          <tbody>
            {mesi.map((m) => {
              const tutti = m.calcolato?.chiuso && m.aditCaricato && !m.copertura.mancano.length;
              return (
                <tr key={m.mese}>
                  <td className="font-semibold">{m.calcolato?.chiuso && m.aditCaricato ? <Link className="underline" href={`?mese=${m.mese}#mog`}>{it(m.mese)}</Link> : it(m.mese)}</td>
                  <td className="text-right tabular-nums">{m.calcolato ? m.calcolato.persone : "—"}</td>
                  <td className="text-right tabular-nums">{m.calcolato ? eur(m.calcolato.euro) : "—"}</td>
                  <td className="text-right tabular-nums">{m.aditCaricato ? m.fatturato?.persone ?? 0 : "—"}</td>
                  <td className="text-right tabular-nums">{m.aditCaricato ? eur(m.fatturato?.euro ?? 0) : "—"}</td>
                  <td className="text-right tabular-nums">{tutti ? eur((m.fatturato?.euro ?? 0) - m.calcolato!.euro) : "—"}</td>
                  <td className="text-ink-muted">{!m.calcolato ? "manca il nostro conto" : !m.calcolato.chiuso && m.mese === oggi.slice(0, 7) ? `mese in corso, è una stima con il tracking fino al ${gm(m.calcolato.finoA)}` : !m.calcolato.chiuso || m.copertura.mancano.length ? buchiMog(m.copertura) : !m.aditCaricato ? "la fattura non è ancora arrivata" : ""}</td>
                </tr>
              );
            })}
            {!mesi.length && !rotta && <tr><td colSpan={7} className="text-ink-muted">Ancora nessun conto e nessuna fattura con integrazioni.</td></tr>}
          </tbody>
          {pieni.length > 0 && <tfoot><tr className="font-bold"><td>Totale dei mesi con tutti e due i numeri</td><td className="text-right tabular-nums">{pieni.reduce((t, m) => t + m.calcolato!.persone, 0)}</td><td className="text-right tabular-nums">{eur(pieni.reduce((t, m) => t + m.calcolato!.euro, 0))}</td><td className="text-right tabular-nums">{pieni.reduce((t, m) => t + (m.fatturato?.persone ?? 0), 0)}</td><td className="text-right tabular-nums">{eur(pieni.reduce((t, m) => t + (m.fatturato?.euro ?? 0), 0))}</td><td className="text-right tabular-nums">{eur(pieni.reduce((t, m) => t + (m.fatturato?.euro ?? 0) - m.calcolato!.euro, 0))}</td><td></td></tr></tfoot>}
        </table>
      </div>

      {c && scelto && (<>
        <h3 className="mb-1 mt-4 text-sm font-bold">Persona per persona, {it(scelto)}</h3>
        <TabellaCorta righe={c.righe.length}><div className="overflow-x-auto">
          <table className="table text-sm" data-tabella-intera>
            <thead><tr>
              <ThSpiegato cosa="la station" da={DA}>Station</ThSpiegato>
              <ThSpiegato cosa="il somministrato" da={DA}>Persona</ThSpiegato>
              <ThSpiegato cosa="come il sito ha chiuso il mese per questa persona" come="sotto MOG = meno ore del monte ore; zero ore = contratto attivo e nessuna ora; vuoto = il sito non l'aveva nel conto" da="il conto del MOG salvato dal sito">Per il sito</ThSpiegato>
              <ThSpiegato className="text-right" cosa="l'integrazione calcolata dal sito" come="ore mancanti × tariffa Standard" da="il conto del MOG salvato dal sito">Calcolata</ThSpiegato>
              <ThSpiegato className="text-right" cosa="l'integrazione fatturata da Adecco per questo mese" da="la fattura dell'agenzia (ADIT), righe «INTEGRAZIONE MOG»">Fatturata</ThSpiegato>
              <ThSpiegato className="text-right" cosa="fatturata meno calcolata" da="conto di questa tabella">Differenza</ThSpiegato>
              <ThSpiegato cosa="l'esito del confronto" come={`entro ${TOLLERANZA_MOG_EURO} € torna; in rosso quello che Adecco chiede oltre il conto del sito`} da="regola del sito">Esito</ThSpiegato>
            </tr></thead>
            <tbody>
              {c.righe.map((x) => <tr key={x.cf}><td className="font-semibold">{x.station}</td><td>{x.nome}</td><td>{x.stato ? x.stato.toLowerCase() : "—"}</td><td className="text-right tabular-nums">{eur(x.calcolato)}</td><td className="text-right tabular-nums">{eur(x.fatturato)}</td><td className="text-right tabular-nums">{eur(x.differenza)}</td><td className={x.esito === "IN_PIU" || x.esito === "NON_PREVISTA" ? "font-semibold text-danger" : x.esito === "UGUALE" ? "text-ok" : ""}>{NOME_ESITO_MOG[x.esito]}</td></tr>)}
              {!c.righe.length && <tr><td colSpan={7} className="text-ok">✓ Nessuna integrazione, né per noi né in fattura.</td></tr>}
            </tbody>
            {c.righe.length > 0 && <tfoot><tr className="font-bold"><td>Totale</td><td>{pl(c.righe.length, "persona", "persone")}</td><td></td><td className="text-right tabular-nums">{eur(c.calcolato)}</td><td className="text-right tabular-nums">{eur(c.fatturato)}</td><td className="text-right tabular-nums">{eur(c.fatturato - c.calcolato)}</td><td>{c.daGuardare.length ? `${eur(c.inPiu)} oltre il conto` : ""}</td></tr></tfoot>}
          </table>
        </div></TabellaCorta>
        {buchiC && <p className="mt-2 text-sm text-warn">Per {it(scelto)} {buchiC}: quello che Adecco ha fatturato lì non si può confrontare e non è in tabella.</p>}
        <p className="mt-2 text-xs text-ink-muted">«Calcolata, non fatturata» non è un errore: può arrivare in una fattura dopo.</p>
      </>)}

    </Esplodi>
  );
}
