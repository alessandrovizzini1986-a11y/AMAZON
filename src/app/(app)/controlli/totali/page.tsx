import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { NumeroDettaglio } from "@/components/NumeroDettaglio";
import { Esplodi } from "@/components/Esplodi";
import { totaliAConfronto } from "@/lib/riconciliazione";
import { doppioni } from "@/lib/doppioni";
import { raccordoRotteHarmony } from "@/lib/portale-sync/raccordoRotte";
import { confrontiMancanti, eccezioni, fraseRaccordo, residuo, riferimentoDi } from "@/domain/raccordo";
import { esitoBlocco, fraseBlocco, fraseRotteHarmony, fraseTotali } from "./sintesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Totali a confronto — FleetDSP" };

const num = (x: number | null) => (x === null ? "—" : x.toLocaleString("it-IT", { useGrouping: "always" }));

/**
 * Gli stessi totali nelle varie pagine, ognuno raccordato al totale di riferimento con pezzi che hanno un nome; quello che i
 * dati non spiegano è un'eccezione con causa probabile, impatto e cosa fare (review del 15/12/2026, prompt «sito intelligente» fase 2).
 */
export default async function TotaliPage() {
  await requireSuperAdmin();
  const [blocchi, dop, rh] = await Promise.all([totaliAConfronto(), doppioni(), raccordoRotteHarmony().catch(() => ({ righe: [], harmonyDal: null, harmonyAl: null }))]);
  const gm = (d: string) => d.slice(5).split("-").reverse().join("/");
  const daGuardare = dop.filter((d) => d.stato === "guardare");
  const ecc = eccezioni(blocchi);
  const persone = ecc.reduce((a, e) => a + e.quanti, 0);
  const personeORighe = persone === 1 ? "una persona o riga" : `${num(persone)} persone o righe`;
  const nonTornano = blocchi.flatMap((b) => b.voci.filter((v) => residuo(v, riferimentoDi(b)))).length;
  const risposta = fraseTotali(blocchi), mancano = confrontiMancanti(blocchi); // con un confronto che manca niente zeri verdi
  const diverse = rh.righe.filter((r) => r.differenza !== 0);
  const tot3 = (lato: "harmony" | "fattura") => (["next", "mfn", "same"] as const).map((k) => num(rh.righe.reduce((a, r) => a + r[lato][k], 0))).join(" · ");
  const diffTot = rh.righe.reduce((a, r) => a + r.differenza, 0);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/controlli/totali" title="Totali a confronto"
        subtitle="Persone e furgoni cambiano da una pagina all'altra: qui c'è il perché, e cosa va corretto." />
      <p className={`text-base font-semibold ${risposta.tono === "ok" ? "text-ok" : risposta.tono === "danger" ? "text-danger" : ""}`}>{risposta.testo}</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <NumeroDettaglio etichetta="Totali confrontati" valore={blocchi.reduce((a, b) => a + b.voci.filter((v) => !v.riferimento && !v.aParte).length, 0) - mancano} href="#totali" sotto={mancano ? `a ${mancano} manca un dato` : undefined}
          guida={{ cosa: "Quanti totali delle pagine sono stati confrontati con quello di riferimento.", da: "Gli stessi dati delle pagine.", come: "Un totale per ogni pagina che conta la stessa cosa in un altro modo." }} />
        <NumeroDettaglio etichetta="Differenze da sistemare" valore={ecc.length} href="#eccezioni" tono={ecc.length ? "warn" : mancano ? undefined : "ok"} totaleRighe={ecc.length}
          anteprima={ecc.length && ecc.length <= 15 ? ecc.map((e) => [e.testo, `${e.quanti}`]) : undefined}
          sotto={ecc.length ? `in tutto ${personeORighe}` : undefined}
          guida={{ cosa: "Differenze che non dovrebbero esserci: un codice fiscale diverso, una persona in forza senza busta, o una differenza senza spiegazione.", da: "I confronti di questa pagina.", come: "Una riga per tipo; sotto, quante persone o righe riguarda.", perche: "Una volta corrette spariscono da sole." }} />
        <NumeroDettaglio etichetta="Totali che non tornano" valore={nonTornano} sotto={nonTornano ? "la differenza non la so spiegare" : undefined} href="#totali" tono={nonTornano ? "danger" : mancano ? undefined : "ok"}
          guida={{ cosa: "Totali per cui il sito non sa spiegare tutta la differenza con il riferimento.", da: "I confronti di questa pagina.", come: "Totale della pagina meno il riferimento, meno le differenze che si spiegano." }} />
        <NumeroDettaglio etichetta="Doppioni da guardare" valore={daGuardare.length} href="#doppioni" tono={daGuardare.length ? "warn" : "ok"} totaleRighe={daGuardare.length}
          anteprima={daGuardare.length ? daGuardare.map((d) => [d.titolo, `${d.quanti}`]) : undefined}
          guida={{ cosa: "Cose contate due volte, o righe che non sono di nessuna station, su cui devi decidere tu.", da: "Buste, presenze, contabilità, fatture, Q8 e Telepass.", come: "Una riga per tipo di controllo con almeno un caso.", perche: "Il sito propone, non corregge niente da solo." }} />
      </div>

      <div id="totali" className="flex scroll-mt-4 flex-col gap-5">
        {blocchi.map((b) => {
          const rif = riferimentoDi(b);
          return (
            <Esplodi key={b.id} aperto={esitoBlocco(b).nonTornano > 0} titolo={b.titolo} riassunto={<>{rif ? <>Si parte da <b>{num(rif.valore)}</b> {rif.etichetta} · </> : null}{fraseBlocco(b)}</>}>
              <p className="mb-2 text-xs text-ink-muted">Periodo: {b.periodo}<Guida cosa={`I totali di «${b.titolo}» come li mostrano le varie pagine.`} da={b.periodo} come="Ogni riga rifà il conto di quella pagina. Sotto c'è da dove viene la differenza: il riferimento, più o meno quello che la spiega." perche="Perché due numeri diversi non sembrino un errore, e perché un errore vero salti fuori." /></p>
              <div><table className="table-base text-sm">
                <thead><tr>
                  <ThSpiegato cosa="La pagina che mostra il totale." da="Menu del sito.">Pagina</ThSpiegato>
                  <ThSpiegato className="text-right" cosa="Il totale con la regola di quella pagina, calcolato adesso." come="Stessa regola della pagina.">Totale</ThSpiegato>
                  <ThSpiegato cosa="Cosa conta quella pagina, e perché è diverso dal riferimento.">Cosa conta, e perché è diverso</ThSpiegato>
                  <ThSpiegato cosa="Se la differenza si spiega tutta.">Torna?</ThSpiegato>
                </tr></thead>
                <tbody>{b.voci.map((v) => {
                  const r = residuo(v, rif);
                  return (
                    <tr key={v.pagina + v.etichetta} className={v.riferimento ? "bg-surface-sunken" : ""}>
                      <td><Link className="text-brand underline" href={v.href}>{v.pagina}</Link><br /><span className="text-xs text-ink-muted">{v.etichetta}</span></td>
                      <td className="text-right font-mono text-base font-bold">{num(v.valore)}</td>
                      <td className="text-xs">
                        <span className="text-ink-muted">{v.regola}</span>
                        {!v.riferimento && !v.aParte && rif && v.valore !== null && rif.valore !== null && <span className="mt-1 block font-mono text-[12px] text-ink">{fraseRaccordo(v, rif)}</span>}
                      </td>
                      <td>{v.riferimento ? <span className="badge-neutral">riferimento</span> : v.aParte ? <span className="badge-neutral">a parte</span> : r === null ? <span className="badge-neutral">manca un dato</span> : r === 0 ? <span className="badge-ok">torna</span> : <span className="badge-danger">{num(Math.abs(r))} non spiegati</span>}
                        {v.pezzi.some((p) => p.eccezione && p.valore) && <span className="badge-warn ml-1">da sistemare</span>}</td>
                    </tr>
                  );
                })}</tbody>
              </table></div>
            </Esplodi>
          );
        })}
      </div>

      <Esplodi id="eccezioni" titolo={`Differenze da sistemare (${ecc.length})`} riassunto={ecc.length ? personeORighe : mancano ? "nessuna, tra i totali che si sono potuti confrontare" : "nessuna: tutte le differenze hanno una ragione"}>
        <p className="flex items-center text-sm text-ink-muted">Come si legge<Guida cosa="Le differenze che non dovrebbero esserci, con chi c'è dentro." da="I confronti di questa pagina." come="Le persone si riconoscono dal codice fiscale. Due codici quasi uguali nella stessa station, o con lo stesso nome, sono probabilmente la stessa persona." perche="Il sito propone, la correzione la fai tu sul file." /></p>
        {ecc.length === 0 ? <p className="mt-2 text-sm text-ok">{mancano ? "Nessuna, tra i totali che si sono potuti confrontare." : "✓ Tutte le differenze tra i totali hanno una ragione."}</p> : (
          <div className="mt-2"><table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="Il totale e la pagina in cui si vede la differenza." da="I confronti di questa pagina">Dove</ThSpiegato>
              <ThSpiegato cosa="Che cosa non torna." da="I confronti di questa pagina">Cosa</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Quante persone o righe." da="I confronti di questa pagina">Quanti</ThSpiegato>
              <ThSpiegato cosa="Perché probabilmente succede." da="I confronti di questa pagina">Perché, probabilmente</ThSpiegato>
              <ThSpiegato cosa="Cosa c'è di sbagliato finché non si corregge." da="I confronti di questa pagina">Cosa cambia</ThSpiegato>
              <ThSpiegato cosa="Come si sistema: il sito non corregge da solo." da="I confronti di questa pagina">Cosa fare</ThSpiegato>
            </tr></thead>
            <tbody>{ecc.map((e, i) => (
              <tr key={i}>
                <td className="text-xs">{e.blocco}<br /><span className="text-ink-muted">{e.voce}</span></td>
                <td className="font-semibold">{e.testo}{e.nomi.length > 0 && <details className="mt-1 text-xs font-normal"><summary className="cursor-pointer text-brand">chi</summary>{e.nomi.join(" · ")}</details>}</td>
                <td className="text-right font-mono font-bold">{num(e.quanti)}</td>
                <td className="text-xs">{e.causa}</td>
                <td className="text-xs text-ink-muted">{e.impatto}</td>
                <td className="text-xs">{e.azione} <Link className="text-brand underline" href={e.href}>Apri la pagina →</Link></td>
              </tr>
            ))}</tbody>
            <tfoot><tr className="font-semibold"><td>Totale</td><td>{ecc.length} {ecc.length === 1 ? "differenza" : "differenze"}</td><td className="text-right font-mono">{num(persone)}</td><td colSpan={3} /></tr></tfoot>
          </table></div>
        )}
      </Esplodi>

      <Esplodi id="doppioni" titolo="Doppioni, e righe che non sono di nessuna station" riassunto={`${daGuardare.length} da guardare su ${dop.length} controlli`}>
        <p className="flex items-center text-sm text-ink-muted">Come si legge<Guida cosa="Cose contate due volte, o righe che sono in un totale ma in nessuna station." da="Buste, presenze, contabilità, fatture, Q8 e Telepass." come="Per esempio la stessa persona con due cedolini nel mese, o un fornitore scritto in due modi." perche="Un doppione gonfia un totale. Il sito propone, tu decidi." /></p>
        <div className="mt-2"><table className="table-base text-sm">
          <thead><tr>
            <ThSpiegato cosa="Il tipo di controllo." da="le regole di questa sezione">Controllo</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Quanti casi." da="I dati del sito">Quanti</ThSpiegato>
            <ThSpiegato cosa="Da guardare = devi decidere tu; ci pensa il sito = è già contato bene; a posto = nessun caso." da="le regole di questa sezione">Stato</ThSpiegato>
            <ThSpiegato cosa="Cosa vuol dire e cosa propone il sito." da="le regole di questa sezione">Cosa vuol dire, e cosa fare</ThSpiegato>
          </tr></thead>
          <tbody>{dop.map((d) => (
            <tr key={d.id}>
              <td className="font-semibold"><Link className="text-brand underline" href={d.href}>{d.titolo}</Link></td>
              <td className="text-right font-mono font-bold">{num(d.quanti)}</td>
              <td>{d.stato === "guardare" ? <span className="badge-warn">da guardare</span> : d.stato === "gestito" ? <span className="badge-info">ci pensa il sito</span> : <span className="badge-ok">a posto</span>}</td>
              <td className="text-xs"><span className="text-ink-muted">{d.spiegazione}</span> <b>Proposta:</b> {d.proposta}
                {d.righe.length > 0 && <details className="mt-1"><summary className="cursor-pointer text-brand">quali</summary><ul className="mt-1 list-disc pl-4">{d.righe.map((r) => <li key={r}>{r}</li>)}</ul></details>}</td>
            </tr>
          ))}</tbody>
          <tfoot><tr className="font-semibold"><td>Totale</td><td /><td>{daGuardare.length} da guardare</td><td>su {dop.length} controlli</td></tr></tfoot>
        </table></div>
      </Esplodi>

      <Esplodi id="rotte-harmony" titolo="Rotte: Harmony contro fattura" riassunto={rh.righe.length === 0 ? "non si può ancora confrontare: nessuna settimana ha sia Harmony sia la fattura" : fraseRotteHarmony(rh.righe.length, diverse.length)}>
        <p className="flex items-center text-sm text-ink-muted">Come si legge<Guida
          cosa="Per ogni settimana e station: le rotte che Harmony dava il giorno dopo, e quelle che Amazon ha messo in fattura."
          da="Harmony, letto dal giro del portale, e le fatture di Amazon."
          come="Solo i giorni che hanno tutti e due, contati allo stesso modo. Con il meno davanti, Amazon ha pagato meno rotte di quelle che Harmony dava."
          perche="Se non coincidono, o di quella station Harmony non ci si può fidare, o c'è una rotta da contestare." /></p>
        {rh.righe.length === 0 ? (
          <p className="mt-1 text-sm text-ink-muted">{rh.harmonyDal ? <>Harmony va dal {gm(rh.harmonyDal)} al {gm(rh.harmonyAl!)}: il confronto arriva con la fattura di quei giorni.</> : "Di Harmony non c'è ancora niente: arriva con il giro del portale."}</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr>
                <ThSpiegato cosa="La domenica in cui comincia la settimana di Amazon.">Settimana</ThSpiegato>
                <ThSpiegato cosa="La station.">Station</ThSpiegato>
                <ThSpiegato cosa="Quanti giorni hanno sia Harmony sia la fattura.">Giorni</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Rotte secondo Harmony: next day · SWA/Micro · same day." da="Harmony">Harmony</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Rotte in fattura negli stessi giorni: next day · SWA/Micro · same day." da="Fatture Amazon">Fattura</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Fattura meno Harmony, tutte le rotte." come="Con il meno: pagate meno rotte di quelle che Harmony dava. Da guardare e, se serve, contestare.">Differenza</ThSpiegato>
              </tr></thead>
              <tbody>{rh.righe.map((r) => (
                <tr key={`${r.settimana}${r.ds}`}>
                  <td>{gm(r.settimana)}</td><td className="font-mono">{r.ds}</td><td>{r.giorni.length}</td>
                  <td className="text-right tabular-nums">{num(r.harmony.next)} · {num(r.harmony.mfn)} · {num(r.harmony.same)}</td>
                  <td className="text-right tabular-nums">{num(r.fattura.next)} · {num(r.fattura.mfn)} · {num(r.fattura.same)}</td>
                  <td className={`text-right tabular-nums font-semibold ${r.differenza < 0 ? "text-danger" : r.differenza > 0 ? "text-warn" : "text-ok"}`}>{r.differenza > 0 ? "+" : ""}{num(r.differenza)}</td>
                </tr>
              ))}</tbody>
              <tfoot><tr className="font-semibold"><td>Totale</td><td /><td /><td className="text-right tabular-nums">{tot3("harmony")}</td><td className="text-right tabular-nums">{tot3("fattura")}</td><td className="text-right tabular-nums">{diffTot > 0 ? "+" : ""}{num(diffTot)}</td></tr></tfoot>
            </table>
            <p className="mt-2 text-xs text-ink-muted">Con il meno: rotte non pagate. Con il più: rotte entrate dopo, per esempio SWA confermate tardi.</p>
          </div>
        )}
      </Esplodi>
    </div>
  );
}
