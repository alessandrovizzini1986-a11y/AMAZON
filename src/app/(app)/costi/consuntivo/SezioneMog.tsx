import Link from "next/link";
import { Esplodi } from "@/components/Esplodi";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { TabellaCorta } from "@/components/TabellaCorta";
import { NOME_ESITO_MOG, TOLLERANZA_MOG_EURO } from "@/domain/mog/confronto";
import { confrontoMogMese, mesiMog, rischioMogMese } from "@/lib/costi/mogControllo";
import { oggiRoma } from "@/lib/compliance/dati";

const it = (m: string) => m.split("-").reverse().join("/");
const gm = (d: string | null) => (d ? `${d.slice(8)}/${d.slice(5, 7)}` : "—");
const eur = (v: number) => `${v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const pl = (n: number, uno: string, piu: string) => `${n.toLocaleString("it-IT")} ${n === 1 ? uno : piu}`;
const DA = "il conto del MOG che il sito salva da solo a ogni controllo delle presenze (settimanale e di fine mese) e le righe «INTEGRAZIONE MOG» dell'ADIT di Adecco";

/**
 * Integrazioni MOG: il conto del sito contro la fattura di Adecco, mese per mese e persona per persona, e chi è a rischio
 * nel mese in corso (titolare 20/12/2026: «occhio alle integrazioni MOG, anche lì va messo un controllo automatico»).
 * Regole in src/domain/mog/confronto.ts, letture in src/lib/costi/mogControllo.ts. Gli stessi numeri fanno i due semafori.
 */
export async function SezioneMog({ mese }: { mese: string | null }) {
  const oggi = oggiRoma();
  const mesi = await mesiMog(8).catch(() => []);
  const conConto = mesi.filter((m) => m.calcolato?.chiuso);
  const scelto = (mese && conConto.find((m) => m.mese === mese)?.mese) || conConto.find((m) => m.aditCaricato)?.mese || conConto[0]?.mese || null;
  const aperto = mesi.find((m) => m.calcolato && !m.calcolato.chiuso && m.mese === oggi.slice(0, 7)) ?? null;
  const [c, r] = await Promise.all([scelto ? confrontoMogMese(scelto).catch(() => null) : null, aperto ? rischioMogMese(aperto.mese).catch(() => null) : null]);
  const insieme = mesi.filter((m) => m.calcolato?.chiuso && m.aditCaricato);
  const senzaConto = mesi.filter((m) => !m.calcolato && m.fatturato);
  const riassunto = c && scelto
    ? <>{it(scelto)}: il sito calcola {eur(c.calcolato)} per {pl(c.personeCalcolate, "persona", "persone")}, Adecco fattura {eur(c.fatturato)} per {c.personeFatturate} · <b>{c.daGuardare.length ? `${eur(c.inPiu)} chiesti oltre il conto` : "niente oltre il conto"}</b>{r?.persone ? <> · a rischio questo mese: {pl(r.persone, "persona", "persone")}, circa {eur(r.stima)}</> : null}</>
    : "Il sito non ha ancora un conto del MOG di un mese chiuso: si salva da solo al primo controllo di fine mese delle presenze";
  return (
    <Esplodi id="mog" titolo="Integrazioni MOG: conto del sito contro fattura di Adecco" riassunto={riassunto}>
      <div className="mb-3 text-sm text-ink-muted">L&apos;integrazione MOG sono le ore che Adecco fattura quando un somministrato ha fatto meno del suo monte ore garantito: ore pagate senza essere lavorate.<Guida
        cosa="mese per mese, quanto il sito calcola di integrazione MOG e quanto ne fattura Adecco; poi persona per persona, e chi è a rischio nel mese in corso"
        da={DA}
        come={`il sito calcola l'integrazione con le regole di Adecco (ore mancanti al monte ore × tariffa Standard; la malattia vale le ore MOG di ogni giorno) e la confronta per codice fiscale con quella fatturata per lo stesso mese di competenza. Da guardare: fatturata più del conto di oltre ${TOLLERANZA_MOG_EURO} €, o fatturata a chi per il sito era a posto`}
        perche="per contestare con il conto in mano quello che Adecco chiede in più, e per dare rotte a chi è sotto il monte ore finché il mese è aperto" /></div>

      <h3 className="mb-1 text-sm font-bold">Mese per mese</h3>
      <div className="overflow-x-auto">
        <table className="table text-sm" data-tabella-intera>
          <thead><tr>
            <ThSpiegato cosa="il mese di competenza" da={DA}>Mese</ThSpiegato>
            <ThSpiegato className="text-right" cosa="le persone per cui il sito calcola un'integrazione" come="stato «sotto MOG» o «zero ore» nel conto di fine mese" da="il conto del MOG salvato dal sito">Persone (sito)</ThSpiegato>
            <ThSpiegato className="text-right" cosa="l'integrazione calcolata dal sito" come="ore mancanti al monte ore × tariffa Standard dell'ADIT" da="il conto del MOG salvato dal sito">Calcolata</ThSpiegato>
            <ThSpiegato className="text-right" cosa="le persone a cui Adecco ha fatturato un'integrazione" da="l'ADIT, righe «INTEGRAZIONE MOG» con quel mese di competenza">Persone (Adecco)</ThSpiegato>
            <ThSpiegato className="text-right" cosa="l'integrazione fatturata da Adecco" da="l'ADIT, righe «INTEGRAZIONE MOG» con quel mese di competenza">Fatturata</ThSpiegato>
            <ThSpiegato className="text-right" cosa="fatturata meno calcolata" come="solo dove ci sono tutti e due i numeri: un dato che manca non è zero" da="conto di questa tabella">Differenza</ThSpiegato>
            <ThSpiegato cosa="cosa manca per fare il confronto" da="il sito">Nota</ThSpiegato>
          </tr></thead>
          <tbody>
            {mesi.map((m) => {
              const tutti = m.calcolato?.chiuso && m.aditCaricato;
              return (
                <tr key={m.mese}>
                  <td className="font-semibold">{m.calcolato?.chiuso ? <Link className="underline" href={`?mese=${m.mese}#mog`}>{it(m.mese)}</Link> : it(m.mese)}</td>
                  <td className="text-right tabular-nums">{m.calcolato ? m.calcolato.persone : "—"}</td>
                  <td className="text-right tabular-nums">{m.calcolato ? eur(m.calcolato.euro) : "—"}</td>
                  <td className="text-right tabular-nums">{m.aditCaricato ? m.fatturato?.persone ?? 0 : "—"}</td>
                  <td className="text-right tabular-nums">{m.aditCaricato ? eur(m.fatturato?.euro ?? 0) : "—"}</td>
                  <td className="text-right tabular-nums">{tutti ? eur((m.fatturato?.euro ?? 0) - m.calcolato!.euro) : "—"}</td>
                  <td className="text-ink-muted">{!m.calcolato ? "manca il conto del sito: nessun controllo delle presenze lo ha salvato" : !m.calcolato.chiuso ? `mese in corso: conto al ${gm(m.calcolato.finoA)}, è una proiezione` : !m.aditCaricato ? "manca l'ADIT di questo mese" : ""}</td>
                </tr>
              );
            })}
            {!mesi.length && <tr><td colSpan={7} className="text-ink-muted">Nessun conto del MOG e nessuna integrazione fatturata.</td></tr>}
          </tbody>
          {insieme.length > 0 && <tfoot><tr className="font-bold"><td>Totale dei mesi con i due numeri</td><td className="text-right tabular-nums">{insieme.reduce((t, m) => t + m.calcolato!.persone, 0)}</td><td className="text-right tabular-nums">{eur(insieme.reduce((t, m) => t + m.calcolato!.euro, 0))}</td><td className="text-right tabular-nums">{insieme.reduce((t, m) => t + (m.fatturato?.persone ?? 0), 0)}</td><td className="text-right tabular-nums">{eur(insieme.reduce((t, m) => t + (m.fatturato?.euro ?? 0), 0))}</td><td className="text-right tabular-nums">{eur(insieme.reduce((t, m) => t + (m.fatturato?.euro ?? 0) - m.calcolato!.euro, 0))}</td><td></td></tr></tfoot>}
        </table>
      </div>
      {senzaConto.length > 0 && <p className="mt-2 rounded-control border border-warn/40 bg-warn-soft p-2 text-sm">Per {senzaConto.map((m) => it(m.mese)).join(", ")} Adecco ha fatturato integrazioni ({eur(senzaConto.reduce((t, m) => t + (m.fatturato?.euro ?? 0), 0))} in tutto) che il sito non ha mai calcolato: allora il conto si salvava solo a mano. Per confrontarli serve rifare il controllo di fine mese delle presenze di quei mesi, con i loro tracking.</p>}

      {c && scelto && (<>
        <h3 className="mb-1 mt-4 text-sm font-bold">{it(scelto)}, persona per persona</h3>
        <TabellaCorta righe={c.righe.length}><div className="overflow-x-auto">
          <table className="table text-sm" data-tabella-intera>
            <thead><tr>
              <ThSpiegato cosa="la station" da={DA}>Station</ThSpiegato>
              <ThSpiegato cosa="il somministrato" da={DA}>Persona</ThSpiegato>
              <ThSpiegato cosa="come il sito ha chiuso il mese per questa persona" come="sotto MOG = meno ore del monte ore; zero ore = contratto attivo e nessuna ora; vuoto = il sito non l'aveva nel conto" da="il conto del MOG salvato dal sito">Per il sito</ThSpiegato>
              <ThSpiegato className="text-right" cosa="l'integrazione calcolata dal sito" come="ore mancanti × tariffa Standard" da="il conto del MOG salvato dal sito">Calcolata</ThSpiegato>
              <ThSpiegato className="text-right" cosa="l'integrazione fatturata da Adecco per questo mese" da="l'ADIT, righe «INTEGRAZIONE MOG»">Fatturata</ThSpiegato>
              <ThSpiegato className="text-right" cosa="fatturata meno calcolata" da="conto di questa tabella">Differenza</ThSpiegato>
              <ThSpiegato cosa="l'esito del confronto" come={`entro ${TOLLERANZA_MOG_EURO} € torna; in rosso quello che Adecco chiede oltre il conto del sito`} da="regola del sito">Esito</ThSpiegato>
            </tr></thead>
            <tbody>
              {c.righe.map((x) => <tr key={x.cf}><td className="font-semibold">{x.station}</td><td>{x.nome}</td><td>{x.stato ? x.stato.toLowerCase() : "—"}</td><td className="text-right tabular-nums">{eur(x.calcolato)}</td><td className="text-right tabular-nums">{eur(x.fatturato)}</td><td className="text-right tabular-nums">{eur(x.differenza)}</td><td className={x.esito === "IN_PIU" || x.esito === "NON_PREVISTA" ? "font-semibold text-danger" : x.esito === "UGUALE" ? "text-ok" : ""}>{NOME_ESITO_MOG[x.esito]}</td></tr>)}
              {!c.righe.length && <tr><td colSpan={7} className="text-ok">Nessuna integrazione, né calcolata né fatturata.</td></tr>}
            </tbody>
            {c.righe.length > 0 && <tfoot><tr className="font-bold"><td>Totale</td><td>{pl(c.righe.length, "persona", "persone")}</td><td></td><td className="text-right tabular-nums">{eur(c.calcolato)}</td><td className="text-right tabular-nums">{eur(c.fatturato)}</td><td className="text-right tabular-nums">{eur(c.fatturato - c.calcolato)}</td><td>{c.daGuardare.length ? `${eur(c.inPiu)} oltre il conto` : ""}</td></tr></tfoot>}
          </table>
        </div></TabellaCorta>
        <p className="mt-2 text-xs text-ink-muted">«Calcolata, non fatturata» non è un errore a nostro danno: può arrivare in una fattura dopo, e il confronto si aggiorna da solo quando arriva.</p>
      </>)}

      <div id="mog-rischio" className="scroll-mt-28">
        <h3 className="mb-1 mt-4 text-sm font-bold">A rischio nel mese in corso</h3>
        {r ? (<>
          <p className="mb-2 text-sm text-ink-muted">{it(r.mese)}, conto fatto sul tracking fino al {gm(r.finoA)}: {r.persone ? <>mancano {r.ore.toLocaleString("it-IT")} ore al monte ore, circa <b>{eur(r.stima)}</b> di integrazione se non si danno rotte entro fine mese (tariffa {r.tariffa.toLocaleString("it-IT")} €/h).</> : "nessuno è sotto la proiezione."}</p>
          {r.persone > 0 && (
            <TabellaCorta righe={r.righe.length}><div className="overflow-x-auto">
              <table className="table text-sm" data-tabella-intera>
                <thead><tr>
                  <ThSpiegato cosa="la station" da="il conto del MOG dell'ultimo controllo settimanale">Station</ThSpiegato>
                  <ThSpiegato cosa="il somministrato" da="il conto del MOG dell'ultimo controllo settimanale">Persona</ThSpiegato>
                  <ThSpiegato cosa="a rischio = la proiezione a fine mese resta sotto il monte ore; zero ore = contratto attivo e nessuna ora nel tracking" da="il conto del MOG">Stato</ThSpiegato>
                  <ThSpiegato className="text-right" cosa="le ore che mancano al monte ore, secondo la proiezione" come="monte ore del mese meno le ore previste a fine mese" da="il conto del MOG">Ore mancanti</ThSpiegato>
                  <ThSpiegato className="text-right" cosa="quanto Adecco fatturerebbe di integrazione" come="ore mancanti × tariffa Standard" da="il conto del MOG e l'ultimo ADIT">Stima</ThSpiegato>
                </tr></thead>
                <tbody>{r.righe.map((x) => <tr key={x.cf + x.station}><td className="font-semibold">{x.station}</td><td>{x.nome}</td><td>{x.stato.toLowerCase()}</td><td className="text-right tabular-nums">{x.oreMancanti.toLocaleString("it-IT")}</td><td className="text-right tabular-nums">{eur(x.stima)}</td></tr>)}</tbody>
                <tfoot><tr className="font-bold"><td>Totale</td><td>{pl(r.persone, "persona", "persone")}</td><td></td><td className="text-right tabular-nums">{r.ore.toLocaleString("it-IT")}</td><td className="text-right tabular-nums">{eur(r.stima)}</td></tr></tfoot>
              </table>
            </div></TabellaCorta>
          )}
        </>) : <p className="text-sm text-ink-muted">Per {it(oggi.slice(0, 7))} il sito non ha ancora un conto del MOG: si salva da solo al primo controllo settimanale delle presenze fatto con i tracking STD del mese.</p>}
      </div>
    </Esplodi>
  );
}
