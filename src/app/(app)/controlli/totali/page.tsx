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

const num = (x: number | null) => (x === null ? "—" : x.toLocaleString("it-IT"));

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
  const nonTornano = blocchi.flatMap((b) => b.voci.filter((v) => residuo(v, riferimentoDi(b)))).length;
  const risposta = fraseTotali(blocchi), mancano = confrontiMancanti(blocchi); // con un confronto che manca niente zeri verdi
  const diverse = rh.righe.filter((r) => r.differenza !== 0);
  const tot3 = (lato: "harmony" | "fattura") => (["next", "mfn", "same"] as const).map((k) => num(rh.righe.reduce((a, r) => a + r[lato][k], 0))).join(" · ");
  const diffTot = rh.righe.reduce((a, r) => a + r.differenza, 0);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Controlli · Tutti i controlli" title="Totali a confronto"
        subtitle="Persone e mezzi si contano in modo diverso nelle varie pagine. Per ogni cosa c'è un totale di riferimento; ogni altro totale è raccordato a quello con pezzi che hanno un nome. Quello che i dati non spiegano diventa un'eccezione, con la causa probabile e cosa fare. La vedi solo tu." />
      <p className={`-mt-3 text-base font-semibold ${risposta.tono === "ok" ? "text-ok" : risposta.tono === "danger" ? "text-danger" : ""}`}>{risposta.testo}</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <NumeroDettaglio etichetta="Totali raccordati" valore={blocchi.reduce((a, b) => a + b.voci.filter((v) => !v.riferimento && !v.aParte).length, 0) - mancano} href="#totali" sotto={mancano ? `a ${mancano} manca un dato` : undefined}
          guida={{ cosa: "Quanti totali di pagina sono raccordati a un totale di riferimento.", da: "le stesse regole delle pagine, rifatte qui dagli stessi dati", come: "Un totale per ogni pagina che conta la stessa cosa in un altro modo." }} />
        <NumeroDettaglio etichetta="Eccezioni aperte" valore={ecc.length} href="#eccezioni" tono={ecc.length ? "warn" : mancano ? undefined : "ok"} totaleRighe={ecc.length}
          anteprima={ecc.length && ecc.length <= 15 ? ecc.map((e) => [e.testo, `${e.quanti}`]) : undefined}
          sotto={ecc.length ? `${persone} tra persone e righe` : undefined}
          guida={{ cosa: "Pezzi di differenza che non hanno una ragione buona (codice fiscale diverso, persona senza scheda HR, persona in forza senza busta…) e differenze che i dati non spiegano.", da: "il raccordo di questa pagina", come: "Una riga per tipo di eccezione; il numero sotto conta le persone o le righe coinvolte.", perche: "Sono le cose da sistemare: una volta corrette spariscono da sole." }} />
        <NumeroDettaglio etichetta="Totali che non tornano" valore={nonTornano} href="#totali" tono={nonTornano ? "danger" : mancano ? undefined : "ok"}
          guida={{ cosa: "Totali di pagina per cui i pezzi conosciuti non spiegano tutta la differenza con il riferimento.", da: "il raccordo di questa pagina", come: "Totale della pagina − riferimento − somma dei pezzi ≠ 0." }} />
        <NumeroDettaglio etichetta="Doppioni da guardare" valore={daGuardare.length} href="#doppioni" tono={daGuardare.length ? "warn" : "ok"} totaleRighe={daGuardare.length}
          anteprima={daGuardare.length ? daGuardare.map((d) => [d.titolo, `${d.quanti}`]) : undefined}
          guida={{ cosa: "Doppioni, doppi conteggi e righe che non si sommano ai totali per station che chiedono una tua decisione.", da: "archivio buste, presenze, contabilità, fatture, Q8 e Telepass", come: "Una riga per tipo di controllo con almeno un caso da decidere.", perche: "Il sito propone, non cancella e non corregge niente da solo." }} />
      </div>

      <div id="totali" className="flex scroll-mt-4 flex-col gap-5">
        {blocchi.map((b) => {
          const rif = riferimentoDi(b);
          return (
            <Esplodi key={b.id} aperto={esitoBlocco(b).nonTornano > 0} titolo={b.titolo} riassunto={<>{rif ? <>Riferimento: <b>{num(rif.valore)}</b> {rif.etichetta} · </> : null}{fraseBlocco(b)}</>}>
              <p className="flex items-center text-sm text-ink-muted">Come si legge<Guida cosa={`I totali di «${b.titolo}» come li mostrano le varie pagine, raccordati al totale di riferimento.`} da={b.periodo} come="Ogni riga rifà il conto con la regola della pagina indicata; sotto il totale, il raccordo: riferimento più o meno i pezzi che spiegano la differenza." perche="Perché due numeri diversi non sembrino un errore, e perché un errore vero salti fuori." /></p>
              <p className="mb-2 text-xs text-ink-muted">Periodo: {b.periodo}</p>
              <div><table className="table-base text-sm">
                <thead><tr>
                  <ThSpiegato cosa="La pagina che mostra il totale." da="Menu del sito.">Pagina</ThSpiegato>
                  <ThSpiegato className="text-right" cosa="Il totale con la regola di quella pagina, calcolato adesso." come="Stessa regola della pagina.">Totale</ThSpiegato>
                  <ThSpiegato cosa="Cosa conta e cosa lascia fuori, e il raccordo con il totale di riferimento." come="Totale = riferimento ± pezzi; se resta qualcosa, è «non spiegato».">Regola e raccordo</ThSpiegato>
                  <ThSpiegato cosa="Se i pezzi spiegano tutta la differenza." come="Totale − riferimento − somma dei pezzi.">Torna?</ThSpiegato>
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
                        {v.pezzi.some((p) => p.eccezione && p.valore) && <span className="badge-warn ml-1">con eccezioni</span>}</td>
                    </tr>
                  );
                })}</tbody>
              </table></div>
            </Esplodi>
          );
        })}
      </div>

      <Esplodi id="eccezioni" titolo={`Eccezioni (${ecc.length})`} riassunto={ecc.length ? `${persone.toLocaleString("it-IT")} tra persone e righe: cosa non torna, perché e cosa fare` : mancano ? "nessuna tra i totali che si sono potuti confrontare" : "nessuna: tutte le differenze hanno una ragione"}>
        <p className="flex items-center text-sm text-ink-muted">Come si legge<Guida cosa="Le differenze tra i totali che non hanno una ragione buona, con chi c'è dentro." da="il raccordo dei totali di questa pagina" come="Per le persone si abbinano organico HR, tracking e buste per codice fiscale; due codici fiscali diversi di al massimo 4 caratteri nella stessa station (o con lo stesso nome) sono probabilmente la stessa persona." perche="Ogni eccezione ha la causa probabile, quanto pesa e cosa fare: il sito propone, la correzione la fai tu sul file." /></p>
        {ecc.length === 0 ? <p className="mt-2 text-sm text-ok">{mancano ? "Nessuna eccezione tra i totali che si sono potuti confrontare." : "Nessuna eccezione: tutte le differenze tra i totali hanno una ragione."}</p> : (
          <div className="mt-2"><table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="Il totale e la pagina in cui si vede la differenza." da="il raccordo">Dove</ThSpiegato>
              <ThSpiegato cosa="Che cosa non torna." da="il raccordo">Cosa</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Quante persone o righe." da="il raccordo">Quanti</ThSpiegato>
              <ThSpiegato cosa="Perché probabilmente succede." da="le regole del raccordo">Causa probabile</ThSpiegato>
              <ThSpiegato cosa="Cosa cambia nei numeri del sito finché non si corregge." da="le regole del raccordo">Impatto</ThSpiegato>
              <ThSpiegato cosa="Cosa fare per sistemarla: il sito non corregge da solo." da="le regole del raccordo">Cosa fare</ThSpiegato>
            </tr></thead>
            <tbody>{ecc.map((e, i) => (
              <tr key={i}>
                <td className="text-xs">{e.blocco}<br /><span className="text-ink-muted">{e.voce}</span></td>
                <td className="font-semibold">{e.testo}{e.nomi.length > 0 && <details className="mt-1 text-xs font-normal"><summary className="cursor-pointer text-brand">chi</summary>{e.nomi.join(" · ")}</details>}</td>
                <td className="text-right font-mono font-bold">{num(e.quanti)}</td>
                <td className="text-xs">{e.causa}</td>
                <td className="text-xs text-ink-muted">{e.impatto}</td>
                <td className="text-xs">{e.azione} <Link className="text-brand underline" href={e.href}>Apri</Link></td>
              </tr>
            ))}</tbody>
            <tfoot><tr className="font-semibold"><td>Totale</td><td>{ecc.length} {ecc.length === 1 ? "eccezione" : "eccezioni"}</td><td className="text-right font-mono">{num(persone)}</td><td colSpan={3} /></tr></tfoot>
          </table></div>
        )}
      </Esplodi>

      <Esplodi id="doppioni" titolo="Doppioni e righe che non si sommano" riassunto={`${daGuardare.length} da guardare su ${dop.length} controlli`}>
        <p className="flex items-center text-sm text-ink-muted">Come si legge<Guida cosa="Cose contate due volte o righe che entrano in un totale ma in nessuna station, con la proposta di cosa fare." da="archivio buste, presenze, consuntivo contabile, fatture, Q8 e Telepass" come="Conteggi fatti dal database: stessa persona con più cedolini nel mese, più versioni dello stesso file, righe senza DS o senza station, fornitori scritti in modi diversi." perche="Un doppione gonfia un totale. Il sito propone, tu decidi: niente si cancella o si corregge da solo." /></p>
        <div className="mt-2"><table className="table-base text-sm">
          <thead><tr>
            <ThSpiegato cosa="Il tipo di controllo." da="le regole di questa sezione">Controllo</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Quanti casi." da="il database">Quanti</ThSpiegato>
            <ThSpiegato cosa="Da guardare = serve una tua decisione; gestito = il sito lo tratta già bene; ok = niente." da="le regole di questa sezione">Stato</ThSpiegato>
            <ThSpiegato cosa="Cosa vuol dire e cosa propone il sito." da="le regole di questa sezione">Spiegazione e proposta</ThSpiegato>
          </tr></thead>
          <tbody>{dop.map((d) => (
            <tr key={d.id}>
              <td className="font-semibold"><Link className="text-brand underline" href={d.href}>{d.titolo}</Link></td>
              <td className="text-right font-mono font-bold">{num(d.quanti)}</td>
              <td>{d.stato === "guardare" ? <span className="badge-warn">da guardare</span> : d.stato === "gestito" ? <span className="badge-info">gestito dal sito</span> : <span className="badge-ok">ok</span>}</td>
              <td className="text-xs"><span className="text-ink-muted">{d.spiegazione}</span> <b>Proposta:</b> {d.proposta}
                {d.righe.length > 0 && <details className="mt-1"><summary className="cursor-pointer text-brand">quali</summary><ul className="mt-1 list-disc pl-4">{d.righe.map((r) => <li key={r}>{r}</li>)}</ul></details>}</td>
            </tr>
          ))}</tbody>
          <tfoot><tr className="font-semibold"><td>Totale</td><td /><td>{daGuardare.length} da guardare</td><td>su {dop.length} controlli</td></tr></tfoot>
        </table></div>
      </Esplodi>

      <Esplodi id="rotte-harmony" titolo="Rotte: Harmony contro fattura" riassunto={rh.righe.length === 0 ? "manca il dato: nessuna settimana ha ancora sia Harmony sia la fattura" : fraseRotteHarmony(rh.righe.length, diverse.length)}>
        <p className="flex items-center text-sm text-ink-muted">Come si legge<Guida
          cosa="Per ogni settimana già fatturata e ogni DS: le rotte che Harmony mostrava il giorno dopo, contro le rotte che Amazon ha messo in fattura."
          da="Harmony (Dati Amazon → Rotte e km pagati, letto dal giro) e le righe delle fatture Amazon."
          come="Solo i giorni che hanno tutti e due. Stessa regola da una parte e dall'altra: next day a blocco pieno, SWA/Micro (i ritiri MFN più la micro cargo: cargo bike 2 blocchi = 1 rotta, e Micro Oversize), same day = A + il maggiore tra B e C. Differenza = fattura − Harmony: negativa = Amazon ha pagato meno rotte di quelle che Harmony mostrava."
          perche="Harmony è il dato del giorno dopo, la fattura il consuntivo: se non coincidono o Harmony non è affidabile per quella DS, o c'è una rotta da contestare." /></p>
        {rh.righe.length === 0 ? (
          <p className="mt-1 text-sm text-ink-muted">Nessuna settimana ha ancora sia Harmony sia la fattura{rh.harmonyDal ? <> (Harmony va dal {gm(rh.harmonyDal)} al {gm(rh.harmonyAl!)}: il confronto compare quando arriva la fattura di quei giorni)</> : <> (Harmony non è ancora stato salvato dal giro)</>}. Manca il dato, non vuol dire che torna.</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr>
                <ThSpiegato cosa="Domenica di inizio della settimana Amazon.">Settimana</ThSpiegato>
                <ThSpiegato cosa="La DS (le station esterne nella loro DS, come in fattura).">DS</ThSpiegato>
                <ThSpiegato cosa="Quanti giorni della settimana hanno sia Harmony sia la fattura.">Giorni</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Rotte secondo Harmony: next day · SWA/Micro · same day." da="Harmony">Harmony</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Rotte in fattura negli stessi giorni: next day · SWA/Micro · same day." da="Fatture Amazon">Fattura</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Fattura meno Harmony, tutte le rotte." come="Negativa = pagate meno rotte di quelle che Harmony mostrava: da guardare e, se serve, contestare.">Differenza</ThSpiegato>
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
            <p className="mt-2 text-xs text-ink-muted">Uguale = Harmony è affidabile per quella DS. Fattura sotto Harmony = rotte mostrate e non pagate. Fattura sopra Harmony = rotte entrate dopo (per esempio SWA confermate tardi).</p>
          </div>
        )}
      </Esplodi>
    </div>
  );
}
