import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader, EmptyState } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { vistaStazioni } from "@/lib/costoPacco/dati";
import { sensibilita } from "@/lib/costo-pacco/calcolo";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { ThSpiegato } from "@/components/ThSpiegato";
import { EsportaExcel } from "@/components/EsportaExcel";
import { GraficoCpp } from "./Grafico";
import { SchedeCpp, VISTE, vistaValida, eur, cpp, int, etichettaPeriodo, dataIt } from "./comune";

export const dynamic = "force-dynamic";
export const metadata = { title: "Costo per pacco — FleetDSP" };

const ETICHETTA_CAT: Record<string, string> = { personale: "Personale", mezzi: "Furgoni", carburante: "Carburante", pedaggi: "Pedaggi", parcheggi: "Parcheggi", altri: "Altri" };

export default async function CostoPaccoPage({ searchParams }: { searchParams: Promise<{ vista?: string; anno?: string; ds?: string }> }) {
  const user = await requireUser();
  if (!can(user, "costi.view")) redirect("/");
  const sp = await searchParams;
  const tipo = vistaValida(sp.vista);
  const anno = /^\d{4}$/.test(sp.anno ?? "") ? sp.anno! : new Date().toISOString().slice(0, 4);
  const ds = DS_FATTURATO.includes(sp.ds ?? "") ? sp.ds! : "";
  const v = await vistaStazioni(tipo, `${anno}-01-01`, `${anno}-12-31`);

  const testa = (
    <>
      <PageHeader eyebrow="Soldi · Amazon" title="Costo per pacco"
        subtitle="Quanto ci costa consegnare un pacco Amazon, per DS e periodo, con ricavo e margine per pacco. Pacchi dal portale Amazon, costi dal Conto economico, ricavi dalle fatture: nessun dato da inserire due volte." />
      <SchedeCpp attiva="/costo-pacco" superAdmin={!!user.superAdmin} />
    </>
  );
  if (!v) return <div className="flex flex-col gap-5">{testa}<EmptyState message="Nessun dato del portale Amazon: carica il file dell'estrattore in «Importa dal portale»." /></div>;

  const buone = v.righe.filter((r) => r.completo && r.costiCompleti && r.rotteComplete);
  const totali = buone.filter((r) => r.stazione === "TOTALE");
  const ultimo = totali.at(-1);
  const righe = v.righe.filter((r) => (ds ? r.stazione === ds : true));
  const anno$ = totali.reduce((a, r) => ({ costo: a.costo + r.costo, spediti: a.spediti + r.spediti, consegnati: a.consegnati + r.consegnati }), { costo: 0, spediti: 0, consegnati: 0 });
  const sens = anno$.spediti > 0 ? sensibilita(anno$.costo, anno$.spediti) : null;
  const pct = (x: number) => `${x >= 0 ? "+" : ""}${(x * 100).toLocaleString("it-IT", { maximumFractionDigits: 1 })} %`;
  const completeTutte = v.righe.filter((r) => r.completo && r.costiCompleti);
  const periodi = [...new Set(completeTutte.map((r) => r.periodo))].sort();
  const serie = (ds ? [ds] : ["TOTALE", ...DS_FATTURATO]).map((d) => ({ ds: d, punti: periodi.map((p) => { const r = completeTutte.find((x) => x.periodo === p && x.stazione === d); return { periodo: p, etichetta: etichettaPeriodo(p, tipo, r?.da ?? "", r?.a ?? "").replace(/ \(.*\)$/, ""), costo: r?.cppSpediti ?? null, ricavo: r?.ricavoPerPacco ?? null }; }) })).filter((x) => x.punti.some((p) => p.costo != null));
  const excel = [{ foglio: "Costo per pacco", colonne: [{ name: "Periodo" }, { name: "Dal", date: true }, { name: "Al", date: true }, { name: "DS" }, { name: "Spediti" }, { name: "Consegnati" }, { name: "Rotte fatturate" }, { name: "Pacchi a rotta", numFmt: "0.0" }, { name: "Costi €", numFmt: "#,##0.00" }, ...["personale", "mezzi", "carburante", "pedaggi", "parcheggi", "altri"].map((c) => ({ name: `di cui ${ETICHETTA_CAT[c]} €`, numFmt: "#,##0.00" })), { name: "Ricavi €", numFmt: "#,##0.00" }, { name: "Costo per pacco €", numFmt: "0.000" }, { name: "Costo per consegnato €", numFmt: "0.000" }, { name: "Ricavo per pacco €", numFmt: "0.000" }, { name: "Margine per pacco €", numFmt: "0.000" }, { name: "Stato" }],
    righe: righe.map((r) => [r.periodo, r.da, r.a, r.stazione === "TOTALE" ? "Totale" : r.stazione, r.spediti, r.consegnati, r.rotte, r.pacchiPerRotta, r.costo, ...["personale", "mezzi", "carburante", "pedaggi", "parcheggi", "altri"].map((c) => r.costoPerCategoria[c] ?? 0), r.ricavo, r.cppSpediti, r.cppConsegnati, r.ricavoPerPacco, r.marginePerPacco, !r.completo ? "periodo incompleto" : !r.costiCompleti ? "costi incompleti" : !r.rotteComplete ? "fatture da arrivare" : "completo"]) }];
  const giorniVecchi = v.ultimo ? Math.floor((Date.now() - v.ultimo.creatoIl.getTime()) / 864e5) : null;

  return (
    <div className="flex flex-col gap-5">
      {testa}
      <form className="flex flex-wrap items-end gap-3 text-sm" action="/costo-pacco">
        <label className="flex flex-col gap-1">Vista<select name="vista" defaultValue={tipo} className="input">{VISTE.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
        <label className="flex flex-col gap-1">Anno<input name="anno" defaultValue={anno} className="input w-24" inputMode="numeric" /></label>
        <label className="flex flex-col gap-1">DS<select name="ds" defaultValue={ds} className="input"><option value="">Tutte con il totale</option>{DS_FATTURATO.map((d) => <option key={d}>{d}</option>)}</select></label>
        <button className="btn-secondary">Mostra</button>
        <EsportaExcel nome={`costo-per-pacco-${anno}-${tipo}${ds ? `-${ds}` : ""}.xlsx`} fogli={excel} />
      </form>

      {(giorniVecchi === null || giorniVecchi > 14) && (
        <p className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">I dati del portale sono fermi al {v.copertura.a.split("-").reverse().join("/")}{giorniVecchi !== null ? ` (ultimo caricamento ${giorniVecchi} giorni fa)` : ""}: riestrai dal portale e caricali. DNR e resi si assestano in circa due settimane, quindi estrai sempre almeno le ultime 4 settimane; oltre 60 giorni tra due estrazioni si perdono rotte.</p>
      )}
      {v.mesiSenzaPersonale.length > 0 && (
        <p className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">Mesi con pacchi ma senza il costo del personale per almeno una DS: {v.mesiSenzaPersonale.join(", ")}. Il costo per pacco di quei periodi è troppo basso: sono segnati «costi incompleti» e restano fuori dai numeri in alto.</p>
      )}

      {ultimo && (
        <section className="card p-4 md:p-5">
          <h2 className="mb-3 text-[19px] font-semibold">Ultimo periodo completo: {etichettaPeriodo(ultimo.periodo, tipo, ultimo.da, ultimo.a)}<Guida cosa="Costo, ricavo e margine per pacco di tutte le DS Amazon nell'ultimo periodo con pacchi e costi completi." da="Pacchi: il portale Amazon (Importa dal portale). Costi: il Conto economico. Ricavi: le fatture Amazon." come="Costo per pacco = costi del periodo ÷ pacchi spediti. I costi del mese si spalmano sui giorni in proporzione ai pacchi. Ricavo per pacco = imponibile delle righe di fattura dei giorni del periodo ÷ pacchi spediti; margine = ricavo − costo." perche="Per sapere quanto rende ogni pacco e dove costa di più." /></h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Numero label="Costo per pacco spedito" valore={cpp(ultimo.cppSpediti)} nota={`consegnato: ${cpp(ultimo.cppConsegnati)}`} />
            <Numero label="Ricavo per pacco" valore={cpp(ultimo.ricavoPerPacco)} nota="imponibile delle fatture" />
            <Numero label="Margine per pacco" valore={cpp(ultimo.marginePerPacco)} nota={ultimo.marginePerPacco != null && ultimo.ricavoPerPacco ? `${((ultimo.marginePerPacco / ultimo.ricavoPerPacco) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1 })} % del ricavo` : ""} tono={ultimo.marginePerPacco != null && ultimo.marginePerPacco < 0 ? "danger" : "ok"} />
            <Numero label="Pacchi spediti" valore={int(ultimo.spediti)} nota={`${int(ultimo.rotte)} rotte fatturate · ${eur(ultimo.pacchiPerRotta, 1)} pacchi a rotta`} />
          </div>
        </section>
      )}

      {serie.length > 0 && (
        <section className="card p-4 md:p-5">
          <h2 className="mb-3 text-[19px] font-semibold">Andamento {anno}: costo e ricavo per pacco<Guida cosa="Costo per pacco (linea blu) e ricavo per pacco (linea arancio tratteggiata) nel tempo, un riquadro per DS e uno per tutte le DS. Lo spazio tra le due linee è il margine." da="Pacchi: il portale Amazon. Costi: il Conto economico. Ricavi: le fatture Amazon." come="Gli stessi numeri della tabella qui sotto, solo i periodi completi. Tutti i riquadri hanno la stessa scala, così si confrontano a colpo d'occhio. Passa sopra un punto per leggere i valori." perche="Per vedere se il pacco costa sempre di più o di meno, e in quale DS." /></h2>
          <GraficoCpp serie={serie} />
        </section>
      )}

      <section className="card overflow-x-auto p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">{tipo === "mese" ? "Mese per mese" : "Settimana per settimana"}, per DS<Guida cosa="Per ogni periodo e DS: pacchi, rotte, costi e costo per pacco, con ricavo e margine per pacco." da="Pacchi: il portale Amazon. Rotte: le fatture Amazon. Costi: il Conto economico (personale, furgoni, carburante, pedaggi, parcheggi, altri). Ricavi: le fatture Amazon." come="DLZ3 è contata in DLZ2, DVN5 e DVN6 in DVN1, come nelle fatture. Un periodo è completo se il portale copre tutti i suoi giorni; un mese coperto solo in parte prende i costi in proporzione ai giorni coperti. Rotte = rotte pagate in fattura (stessa regola di Fatturato)." perche="Per vedere dove e quando il pacco costa di più. Le settimane ISO e Amazon hanno lo stesso numero ma un giorno diverso: guarda le date." /></h2>
        <p className="mb-3 text-xs text-ink-muted">Euro IVA esclusa. Col mouse sul costo vedi le voci. Righe in grigio: periodo incompleto o costi incompleti, fuori dai confronti. In rosso il costo per pacco di una DS oltre il 15 % sopra il totale dello stesso periodo.</p>
        <table className="table-base text-sm">
          <thead><tr>
            <ThSpiegato cosa="Mese o settimana. Accanto alle settimane ci sono le date: la settimana ISO va da lunedì a domenica, quella Amazon da domenica a sabato." come="Tutti i conti si fanno giorno per giorno e poi si sommano nel periodo." da="Calendario.">Periodo</ThSpiegato>
            <ThSpiegato cosa="La delivery station. «Totale» = tutte le DS Amazon insieme." come="DLZ3 è contata in DLZ2, DVN5 e DVN6 in DVN1, come nelle fatture." da="Il portale Amazon.">DS</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Pacchi affidati ai nostri driver (spediti dalla station)." come="Somma dei giorni del periodo." da="Il portale Amazon (Performance, pacchi per station e giorno).">Spediti</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Quota di pacchi spediti che sono stati consegnati." come="Consegnati ÷ spediti × 100." da="Il portale Amazon (Performance, pacchi per station e giorno).">Consegnati</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Rotte pagate da Amazon nel periodo." come="Stessa regola di Fatturato: rotte next day tutte, same day giro A più il maggiore tra B e C dello stesso giorno." da="Le fatture Amazon (righe del giorno di servizio).">Rotte</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Pacchi spediti per ogni rotta pagata." come="Spediti ÷ rotte fatturate. «—» se il periodo non è ancora tutto fatturato. Le DS con molte rotte brevi (DLO2, DLO4, DVN1) hanno meno pacchi a rotta." da="Portale Amazon (pacchi) e fatture Amazon (rotte).">Pacchi a rotta</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Tutti i costi Amazon del periodo, IVA esclusa: personale, furgoni, carburante, pedaggi, parcheggi, altri. Col mouse sul numero vedi le voci." come="Costi del mese del Conto economico, spalmati sui giorni in proporzione ai pacchi spediti; un mese coperto in parte dal portale conta per i giorni coperti." da="Il Conto economico (contabilità dove c'è, altrimenti stime di Costi, canoni, Q8, Telepass).">Costi €</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Quanto ci costa ogni pacco affidato ai driver." come="Costi ÷ pacchi spediti." da="Conto economico e portale Amazon.">Costo / pacco</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Quanto ci costa ogni pacco consegnato davvero." come="Costi ÷ pacchi consegnati: è più alto del costo per pacco spedito di circa 2–6 %." da="Conto economico e portale Amazon.">Costo / consegnato</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Quanto ci paga Amazon per ogni pacco spedito." come="Imponibile (AVERE) delle righe di fattura dei giorni del periodo ÷ pacchi spediti. Le ultime settimane possono non essere ancora fatturate." da="Le fatture Amazon.">Ricavo / pacco</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Quanto guadagniamo su ogni pacco. In rosso se si perde." come="Ricavo per pacco − costo per pacco." da="Fatture, Conto economico e portale Amazon.">Margine / pacco</ThSpiegato>
            <ThSpiegato cosa="Se il periodo si può usare nei confronti." come="«periodo incompleto»: il portale non copre tutti i giorni. «costi incompleti»: manca il costo del personale di una DS. «fatture da arrivare»: le fatture non arrivano ancora alla fine del periodo, quindi rotte, ricavo e margine non si mostrano." da="Portale, Conto economico e fatture.">Stato</ThSpiegato>
          </tr></thead>
          <tbody>
            {righe.map((r) => {
              const ok = r.completo && r.costiCompleti;
              const mediaPer = buone.find((x) => x.periodo === r.periodo && x.stazione === "TOTALE")?.cppSpediti ?? null;
              const alto = ok && r.stazione !== "TOTALE" && mediaPer != null && r.cppSpediti != null && r.cppSpediti > mediaPer * 1.15;
              return (
                <tr key={`${r.periodo}|${r.stazione}`} className={`${r.stazione === "TOTALE" ? "font-semibold" : ""} ${ok ? "" : "text-ink-muted"}`}>
                  <td className="whitespace-nowrap">{etichettaPeriodo(r.periodo, tipo, r.da, r.a)}</td>
                  <td>{r.stazione === "TOTALE" ? "Totale" : r.stazione === "NON_ALLOCATO" ? "Senza pacchi" : r.stazione}</td>
                  <td className="text-right font-mono">{int(r.spediti)}</td>
                  <td className="text-right font-mono">{r.spediti ? `${((r.consegnati / r.spediti) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1 })} %` : "—"}</td>
                  <td className="text-right font-mono">{int(r.rotte)}</td>
                  <td className="text-right font-mono">{eur(r.pacchiPerRotta, 1)}</td>
                  <td className="text-right font-mono" title={Object.entries(r.costoPerCategoria).map(([k, x]) => `${ETICHETTA_CAT[k] ?? k}: ${eur(x)} €`).join("\n")}>{eur(r.costo)}</td>
                  <td className={`text-right font-mono ${alto ? "font-semibold text-danger" : ""}`}>{cpp(r.cppSpediti)}</td>
                  <td className="text-right font-mono">{cpp(r.cppConsegnati)}</td>
                  <td className="text-right font-mono">{cpp(r.ricavoPerPacco)}</td>
                  <td className={`text-right font-mono ${r.marginePerPacco != null && r.marginePerPacco < 0 ? "text-danger" : ""}`}>{cpp(r.marginePerPacco)}</td>
                  <td className="whitespace-nowrap text-xs">{!r.completo ? "periodo incompleto" : !r.costiCompleti ? "costi incompleti" : !r.rotteComplete ? "fatture da arrivare" : "completo"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {sens && (
        <section className="card p-4 md:p-5">
          <h2 className="mb-1 text-[19px] font-semibold">Quanto è solido il numero (stress test {anno})<Guida cosa="Di quanto cambia il costo per pacco se costi o pacchi cambiano del 10 %, e se si divide per i pacchi consegnati invece che spediti." da="Le righe complete della tabella qui sopra (Totale delle DS)." come="Costo per pacco = costi ÷ pacchi: un errore del 10 % sui costi sposta il risultato del 10 %, sui pacchi di circa il 9–11 %." perche="Per sapere quale dato controllare per primo quando un numero non torna." /></h2>
          <p className="mb-3 text-sm">Periodi completi {anno}: {int(anno$.spediti)} pacchi spediti, {eur(anno$.costo)} € di costi, {cpp(anno$.costo / anno$.spediti)} a pacco.</p>
          <table className="table-base text-sm">
            <thead><tr><ThSpiegato cosa="Il dato che cambia." come="Si rifà il costo per pacco con quel dato cambiato." da="Righe complete della tabella sopra.">Se…</ThSpiegato><ThSpiegato className="text-right" cosa="Di quanto cambia il costo per pacco se il dato scende del 10 %." come="Nuovo costo per pacco ÷ costo per pacco di oggi − 1." da="Righe complete della tabella sopra.">−10 %</ThSpiegato><ThSpiegato className="text-right" cosa="Di quanto cambia il costo per pacco se il dato sale del 10 %." come="Nuovo costo per pacco ÷ costo per pacco di oggi − 1." da="Righe complete della tabella sopra.">+10 %</ThSpiegato></tr></thead>
            <tbody>
              <tr><td>i costi cambiano</td><td className="text-right font-mono">{pct(sens.costiMeno)}</td><td className="text-right font-mono">{pct(sens.costiPiu)}</td></tr>
              <tr><td>i pacchi cambiano</td><td className="text-right font-mono">{pct(sens.pacchiMeno)}</td><td className="text-right font-mono">{pct(sens.pacchiPiu)}</td></tr>
              <tr><td>si divide per i consegnati invece che per gli spediti</td><td colSpan={2} className="text-right font-mono">{pct(anno$.spediti / anno$.consegnati - 1)}</td></tr>
            </tbody>
          </table>
          <p className="mt-2 text-xs text-ink-muted">Punti deboli: gli ultimi 7 giorni del portale non sono ancora assestati (DNR e resi); i mesi senza contabilità usano la stima del personale; le fatture a cavallo di due mesi spostano un po&apos; di ricavo tra i mesi. I dettagli sono in <Link className="underline" href="/costo-pacco/qualita">Qualità dei dati</Link>. Pacchi coperti dal portale: {dataIt(v.copertura.da)}/{v.copertura.da.slice(0, 4)} – {dataIt(v.copertura.a)}/{v.copertura.a.slice(0, 4)}.</p>
        </section>
      )}
    </div>
  );
}

function Numero({ label, valore, nota, tono }: { label: string; valore: string; nota?: string; tono?: "ok" | "danger" }) {
  return (
    <div className="rounded-control border border-line p-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</div>
      <div className={`mt-1 text-2xl font-semibold ${tono === "danger" ? "text-danger" : ""}`}>{valore}</div>
      {nota && <div className="text-xs text-ink-muted">{nota}</div>}
    </div>
  );
}
