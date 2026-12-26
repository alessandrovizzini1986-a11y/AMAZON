import { Guida } from "@/components/Guida";
import Link from "next/link";
import { meseScelto } from "@/lib/meseServer";
import { SelettoreMese } from "@/components/SelettoreMese";
import { AvvisiMese } from "@/components/AvvisiMese";
import { Esplodi } from "@/components/Esplodi";
import { NumeroDettaglio } from "@/components/NumeroDettaglio";
import { SchedePagina } from "@/components/SchedePagina";
import { PageHeader } from "@/components/ui";
import { Quota } from "@/components/Quota";
import { db } from "@/lib/db";
import { aMese, meseScritto, meseSpostato } from "@/lib/mesi";
import { registroCompletezza } from "@/lib/completezza";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { fineMese } from "@/domain/fatture/carburanteKm";
import { ETICHETTA_VOCE, VOCI_RIMBORSO, type RecapVoce } from "@/domain/fatture/rimborsi";
import { can } from "@/lib/rbac";
import { puoAprire } from "@/components/navModel";
import { stationUtente, utenteCon } from "../dati";
import { ExportRimborsi } from "./ExportRimborsi";
import { caricaRimborsi } from "./dati";
import { ANCORA, contoInBreve, costoIncompleto, eurCent as eur, finora, fonteInParole, fraseRimborsi, notaParziale, percheUguale, rispostaVoce, vocePerAnno } from "./sintesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rimborsi Amazon — FleetDSP" };

const MESI = ["", "Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
const mesePrec = (m: string) => { const [a, b] = m.split("-").map(Number); return b === 1 ? `${a - 1}-12` : `${a}-${String(b - 1).padStart(2, "0")}`; };

/** Pagina da cui viene il costo della voce (la stessa fonte scritta in notaCosto). */
function fonteCosto(voce: string, nota: string, mese: string): { href: string; nome: string } | null {
  if (nota.includes("consuntivo")) return null; // il consuntivo contabile non ha una pagina di consultazione
  if (voce === "PARCHEGGI") return { href: "/costi/parametri#parcheggi", nome: "Parametri, parcheggi" };
  if (voce === "PEDAGGI") return { href: "/carburante-telepass/telepass", nome: "Telepass" };
  if (voce === "CARBURANTE") return nota.includes("ultimo giorno") ? { href: `/fatture-amazon/carburante?mese=${mese}`, nome: "Gasolio: spesa e rimborso" } : { href: "/carburante-telepass/q8", nome: "Q8" };
  return null;
}

/** Il registro di completezza che ha dentro il mese scelto: quello di oggi, o com'era alla fine di quell'anno per i mesi più vecchi. */
async function registroDi(mese: string) {
  const r = await registroCompletezza().catch(() => null);
  return !r || r.mesi.includes(mese) || mese >= r.mesi[0] ? r : registroCompletezza(`${mese.slice(0, 4)}-12-31`).catch(() => null);
}

const conSegno = (x: number | null) => (x === null ? "—" : `${x > 0.5 ? "+" : x < -0.5 ? "−" : ""}${Math.round(Math.abs(x)).toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions)} €`);

function Diff({ v }: { v: number | null }) {
  if (v === null) return <span className="text-ink-muted">—</span>;
  return <span className={v < -0.5 ? "font-semibold text-danger" : v > 0.5 ? "text-ok" : ""}>{eur(v)}</span>;
}

export default async function RimborsiPage({ searchParams }: { searchParams: Promise<{ mese?: string }> }) {
  const user = await utenteCon("fatturato.view");
  const solo = await stationUtente(user);
  const q = (await searchParams).mese;
  const mese = await meseScelto(q, mesePrec(new Date().toISOString().slice(0, 7)));
  const [{ anno, nonLette, telepass, versioneContratti, dsList, tutti, tuttiPrec, qui, fatturato }, registro, ultimi] = await Promise.all([
    caricaRimborsi(solo, mese), registroDi(mese),
    db.amazonInvoiceLine.groupBy({ by: ["ds"], _max: { data: true } }).catch(() => null),
  ]);
  // la risposta voce per voce: «No» solo a dati completi (rimborsi/sintesi.ts)
  const ultimoFatturato = (ds: string) => (ultimi ?? []).filter((u) => dsAmazon(u.ds) === ds).map((u) => u._max.data?.toISOString().slice(0, 10) ?? "").sort().at(-1) ?? "";
  const fattureFinoA = (giorno: string) => dsList.every((ds) => ultimoFatturato(ds) >= giorno);
  const fattureMese = fattureFinoA(fineMese(mese)), fattureMeseDopo = fattureFinoA(fineMese(meseSpostato(mese, 1)));
  const risposte = qui.map((r) => { const contabilita = r.notaCosto.includes("consuntivo"); return rispostaVoce(r, { fattureMese, fattureMeseDopo, contabilita,
    costoIncompleto: costoIncompleto(r.voce, { mese, dsList, contabilita, versioneContratti, telepass, registro: registro?.nonLetti.includes(r.voce === "PEDAGGI" ? "pedaggi" : "carburante") ? null : registro }), nonLetto: nonLette[r.voce] ?? (ultimi ? null : "fino a che giorno arrivano le fatture Amazon") }); });
  const detto = !!percheUguale(risposte); // il perché è già nella frase in testa: nelle quattro voci non si ripete
  // base delle percentuali: fatturato Amazon della stessa DS e dello stesso mese (tutte le DS della pagina per i totali)
  const fattDs = (m: string, ds: string) => fatturato[m]?.[ds] ?? null;
  const fattMese = (m: string) => (fatturato[m] ? dsList.reduce((s, ds) => s + (fatturato[m][ds] ?? 0), 0) : null);
  // un totale parziale si pesa sul fatturato delle sole station che confronta
  const fattConfronto = (m: string, r: RecapVoce) => (r.parziale && fatturato[m] ? dsList.reduce((s, ds) => s + (r.parziale!.mancano.includes(ds) ? 0 : fatturato[m][ds] ?? 0), 0) : fattMese(m));
  const nomeMese = meseScritto(mese);
  // i collegamenti solo verso le pagine che questo utente può aprire (il responsabile mezzi vede Rimborsi ma non il registro, Telepass o Costi)
  const puoRegistro = puoAprire(user, "/fatture-amazon/registro");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/fatture-amazon/rimborsi" title="Rimborsi"
        subtitle="Quanto spendiamo per parcheggi, pedaggi, carburante e formazione, e quanto Amazon ci ridà. Senza IVA." />
      <p className="text-[17px] font-semibold">{fraseRimborsi(risposte, qui, mese, solo)}</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {qui.map((r, i) => { const x = risposte[i], incerto = x.stato === "non-si-sa"; return (
          <NumeroDettaglio key={r.voce} etichetta={ETICHETTA_VOCE[r.voce]} valore={nonLette[r.voce] || incerto ? "—" : conSegno(r.totale.differenza)} href={`#${ANCORA[r.voce]}`} tono={x.stato === "no" ? "danger" : x.stato === "si" ? "ok" : undefined}
            sotto={incerto ? finora(r, x, detto) : x.stato === "no" ? "No, mancano" : x.stato === "niente" ? "Niente da rimborsare" : x.sotto.length ? `Sì in totale, ma non a ${x.sotto.map((q) => q.ds).join(", ")}` : "Sì, rimborsato"}
            anteprima={dsList.length > 1 && !nonLette[r.voce] ? dsList.map((ds): [string, string] => [ds, conSegno(r.perDs[ds].differenza)]) : undefined}
            guida={{ cosa: `Rimborsato da Amazon meno ${r.voce === "TRAINING" ? "atteso" : "nostro costo"} di ${ETICHETTA_VOCE[r.voce].toLowerCase()}, nel mese scelto.`, da: "le fatture Amazon e la fonte del costo scritta nella tabella", come: `«No» si dice solo quando le fatture del mese e il costo ci sono tutti${r.voce === "PARCHEGGI" ? "; i parcheggi arrivano in una fattura del mese dopo, quindi si aspettano anche quelle" : r.voce === "PEDAGGI" ? "; il rimborso dei pedaggi può arrivare in una fattura del mese dopo, quindi si aspettano anche quelle" : r.voce === "TRAINING" ? "; i nuovi si contano solo se il file dei contratti arriva alla fine del mese" : ""}.`, perche: "Per sapere subito se c'è da contestare." }} />
        ); })}
      </div>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <SelettoreMese value={mese} href="/fatture-amazon/rimborsi" />
        <ExportRimborsi anno={anno} />
        {can(user, "import.run") && <Link href="/fatture-amazon/rimborsi/consuntivo" className="btn-secondary">Carica i dati della contabilità</Link>}
      </div>
      <AvvisiMese mese={mese} domini={["fatturato", "carburante", "pedaggi", "consuntivo"]} cosa="rimborsi e costi" />

      <SchedePagina schede={[{ id: "mese", label: `${nomeMese[0].toUpperCase()}${nomeMese.slice(1)}` }, { id: "andamento", label: `Mese per mese, ${anno} e ${anno - 1}` }]} />
      {qui.map((r, i) => (
        <div key={r.voce} data-scheda="mese">
        <Esplodi id={ANCORA[r.voce]} titolo={`${ETICHETTA_VOCE[r.voce]}, ${nomeMese}`} riassunto={nonLette[r.voce] ? risposte[i].testo : `${detto ? "" : `${risposte[i].testo} `}${contoInBreve(r)}`}>
          <p className="text-xs text-ink-muted">{fonteInParole(r.notaCosto)}{(() => { const f = fonteCosto(r.voce, r.notaCosto, mese); return f && puoAprire(user, f.href.split(/[?#]/)[0]) && <> <Link className="underline" href={f.href}>{f.nome} →</Link></>; })()}{r.voce === "CARBURANTE" && <> <Link className="underline" href={`/fatture-amazon/carburante?mese=${mese}&sezione=settimane`}>Settimana per settimana →</Link></>}<Guida cosa={"Per ogni station quanto ci è costata questa voce nel mese e quanto Amazon ha rimborsato. Il numero di una fattura la apre."} da={"Il rimborsato dalle fatture Amazon. Il costo da quello scritto qui accanto."} come={`Differenza = rimborsato − costo. Un «—» vuol dire che il costo della station manca, non che è zero: la differenza del totale confronta solo le altre. Zero nei pedaggi = la station non ha Telepass. Le note di credito stanno nella voce che stornano. In piccolo, la % del fatturato Amazon della station nel mese.${r.voce === "TRAINING" ? " Per il training al posto del costo c'è quello che ci aspettiamo: nuovi somministrati × l'importo di un training." : r.voce === "CARBURANTE" ? " In «Gasolio: spesa e rimborso» la differenza può essere diversa: lì si contano solo i giorni già in fattura." : ""}`} perche={"In rosso dove Amazon ha rimborsato meno del costo: è da controllare o contestare."} /></p>
          {nonLette[r.voce] ? <p className="mt-2 text-sm font-semibold text-danger">Non riesco a leggere {nonLette[r.voce]} adesso, quindi non mostro numeri sbagliati. Ricarica la pagina.</p> : <>{r.parziale && <p className="mt-2 text-sm font-semibold text-warn">{notaParziale(r)}</p>}<div className="mt-2 overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr><th>Station</th><th className="text-right">{r.voce === "TRAINING" ? "Atteso" : "Nostro costo"}</th><th className="text-right">Rimborsato</th><th className="text-right">Differenza</th>{r.voce === "TRAINING" && <th className="text-right">Giornate</th>}<th>Fatture</th></tr></thead>
              <tbody>
                {dsList.map((ds) => { const c = r.perDs[ds]; return (
                  <tr key={ds}><td>{ds}</td><td className="text-right font-mono">{eur(c.costo)}<Quota valore={c.costo} base={fattDs(mese, ds)} su="" className="block" /></td><td className="text-right font-mono">{eur(c.rimborsato)}<Quota valore={c.rimborsato} base={fattDs(mese, ds)} su="" className="block" /></td><td className="text-right font-mono"><Diff v={c.differenza} /><Quota valore={c.differenza} base={fattDs(mese, ds)} su="" className="block" /></td>{r.voce === "TRAINING" && <td className="text-right">{c.quantita}</td>}<td className="text-xs">{c.fatture.map((n, i) => <span key={n}>{i > 0 && ", "}{puoRegistro ? <Link className="underline" href={`/fatture-amazon/registro/${encodeURIComponent(n)}`}>{n}</Link> : n}</span>)}{c.storni ? ` (${c.storni} storno)` : ""}</td></tr>
                ); })}
                <tr className="font-semibold"><td>Totale{r.parziale && <>{" "}<span data-quota className="block text-xs font-normal text-warn">costo e differenza senza {r.parziale.mancano.join(", ")}</span></>}</td><td className="text-right font-mono">{eur(r.totale.costo)}<Quota valore={r.totale.costo} base={fattConfronto(mese, r)} su="" className="block" /></td><td className="text-right font-mono">{eur(r.totale.rimborsato)}<Quota valore={r.totale.rimborsato} base={fattMese(mese)} su="" className="block" /></td><td className="text-right font-mono"><Diff v={r.totale.differenza} /><Quota valore={r.totale.differenza} base={fattConfronto(mese, r)} su="" className="block" /></td>{r.voce === "TRAINING" && <td className="text-right">{r.totale.quantita}</td>}<td /></tr>
              </tbody>
            </table>
          </div></>}
        </Esplodi>
        </div>
      ))}

      {[{ y: anno, righe: tutti }, { y: anno - 1, righe: tuttiPrec }].map(({ y, righe: rr }) => (
        <section key={y} data-scheda="andamento" className="card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">Mese per mese nel {y}<Guida cosa={"Mese per mese costo, rimborso e differenza di ogni voce, tutte le station insieme."} da={"Il rimborsato dalle fatture Amazon. I costi dalla contabilità dove ci sono; altrimenti da Telepass, Q8 e Parametri."} come={"Vale la data scritta nella riga di fattura. Differenza = rimborsato − costo; quella dell'anno conta solo i mesi che hanno un costo. Asterisco nei pedaggi = in quel mese manca il Telepass di qualche station, quindi si confrontano solo le altre. In piccolo, la % del fatturato Amazon del mese."} perche={"Per capire se una voce è rimborsata poco tutti i mesi o solo ogni tanto."} /></h2>
          {Object.keys(nonLette).length > 0 && <p className="mt-1 text-sm font-semibold text-danger">Non riesco a leggere {[...new Set(Object.values(nonLette))].join(", ")} adesso: i numeri qui sotto possono essere sbagliati. Ricarica la pagina.</p>}
          <div className="mt-2 overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr><th>Mese</th>{VOCI_RIMBORSO.map((v) => <th key={v} colSpan={3} className="text-center">{ETICHETTA_VOCE[v]}</th>)}</tr>
                <tr><th />{VOCI_RIMBORSO.map((v) => [<th key={v + "c"} className="text-right">costo</th>, <th key={v + "r"} className="text-right">rimb.</th>, <th key={v + "d"} className="text-right">diff.</th>])}</tr></thead>
              <tbody>
                {rr.map((m) => (
                  <tr key={m.mese}><td><Link className="underline" href={`/fatture-amazon/rimborsi?mese=${m.mese}`}>{MESI[Number(m.mese.slice(5, 7))]}</Link></td>
                    {m.recap.map((r) => [<td key={r.voce + "c"} className="text-right font-mono">{eur(r.totale.costo)}{r.parziale && "*"}<Quota valore={r.totale.costo} base={fattConfronto(m.mese, r)} su="" className="block" /></td>, <td key={r.voce + "r"} className="text-right font-mono">{eur(r.totale.rimborsato)}<Quota valore={r.totale.rimborsato} base={fattMese(m.mese)} su="" className="block" /></td>, <td key={r.voce + "d"} className="text-right font-mono"><Diff v={r.totale.differenza} />{r.parziale && "*"}<Quota valore={r.totale.differenza} base={fattConfronto(m.mese, r)} su="" className="block" /></td>])}
                  </tr>
                ))}
                <tr className="font-semibold"><td>Anno</td>
                  {VOCI_RIMBORSO.map((v) => { const x = rr.map((m) => m.recap.find((r) => r.voce === v)!), t = vocePerAnno(x), c = x.filter((r) => r.totale.costo !== null);
                    // base: fatturato dei mesi che entrano nel numero (per costo e differenza solo i mesi, e le station, con un costo)
                    const fc = c.reduce((s, r) => s + (fattConfronto(r.mese, r) ?? 0), 0), fr = x.reduce((s, r) => s + (fattMese(r.mese) ?? 0), 0);
                    return [<td key={v + "c"} className="text-right font-mono">{eur(t.costo)}{t.parziali.length > 0 && "*"}<Quota valore={t.costo} base={fc} su="" className="block" /></td>, <td key={v + "r"} className="text-right font-mono">{eur(t.rimborsato)}<Quota valore={t.rimborsato} base={fr} su="" className="block" /></td>, <td key={v + "d"} className="text-right font-mono"><Diff v={t.differenza} />{t.parziali.length > 0 && "*"}<Quota valore={t.differenza} base={fc} su="" className="block" /></td>]; })}
                </tr>
              </tbody>
            </table>
          </div>
          {(() => { const p = vocePerAnno(rr.map((m) => m.recap.find((r) => r.voce === "PEDAGGI")!)).parziali; return p.length > 0 && <p className="mt-2 text-xs text-warn">* Manca il Telepass di {p.map((x) => `${x.mancano.join(", ")} ${aMese(x.mese)}`).join("; ")}. In quei mesi costo e differenza sono solo delle altre station.</p>; })()}
          {y === anno && <p className="mt-2 text-xs text-ink-muted">In fattura i pedaggi si chiamano «OTR Services». Il costo dei parcheggi e l&apos;importo di un training si cambiano in Parametri.</p>}
          {y === anno - 1 && <p className="mt-2 text-xs text-ink-muted">Nel {y} i costi vengono dalla contabilità: possono essere spostati di un mese.</p>}
        </section>
      ))}
    </div>
  );
}
