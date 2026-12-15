import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader, EmptyState } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { BadgeDato } from "@/components/BadgeDato";
import { vistaStazioni } from "@/lib/costoPacco/dati";
import { sensibilita } from "@/lib/costo-pacco/calcolo";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { ThSpiegato } from "@/components/ThSpiegato";
import { NumeroDettaglio } from "@/components/NumeroDettaglio";
import { Quota, fmtQuota, quota } from "@/components/Quota";
import { riepilogoMese } from "@/domain/costoPacco/voci";
import { EsportaExcel } from "@/components/EsportaExcel";
import { GraficoCpp } from "./Grafico";
import { SchedeCpp, VISTE, vistaValida, eur, cpp, int, etichettaPeriodo, dataIt } from "./comune";

export const dynamic = "force-dynamic";
export const metadata = { title: "Costo per pacco — FleetDSP" };

const ETICHETTA_CAT: Record<string, string> = { personale: "Personale", mezzi: "Furgoni", carburante: "Carburante", pedaggi: "Pedaggi", parcheggi: "Parcheggi", altri: "Altri" };

export default async function CostoPaccoPage({ searchParams }: { searchParams: Promise<{ vista?: string; anno?: string; ds?: string; mese?: string }> }) {
  const user = await requireUser();
  if (!can(user, "costi.view")) redirect("/");
  const sp = await searchParams;
  const tipo = vistaValida(sp.vista);
  const anno = /^\d{4}$/.test(sp.anno ?? "") ? sp.anno! : new Date().toISOString().slice(0, 4);
  const ds = DS_FATTURATO.includes(sp.ds ?? "") ? sp.ds! : "";
  const [v, vm] = await Promise.all([vistaStazioni(tipo, `${anno}-01-01`, `${anno}-12-31`), tipo === "mese" ? null : vistaStazioni("mese", `${anno}-01-01`, `${anno}-12-31`)]);

  const testa = (
    <>
      <PageHeader eyebrow="Soldi · Amazon" title="Costo per pacco"
        subtitle="Quanto ci costa consegnare un pacco Amazon, per DS e periodo, con ricavo e margine per pacco. Pacchi dal portale Amazon, costi dal Conto economico, ricavi dalle fatture: nessun dato da inserire due volte." />
      <SchedeCpp attiva="/costo-pacco" superAdmin={!!user.superAdmin} />
    </>
  );
  if (!v) return <div className="flex flex-col gap-5">{testa}<EmptyState message="Nessun dato del portale Amazon: fai il giro del portale in Soldi → Amazon → Dati Amazon." /></div>;

  const buone = v.righe.filter((r) => r.completo && r.costiCompleti && r.rotteComplete);
  const totali = buone.filter((r) => r.stazione === "TOTALE");
  const rm = riepilogoMese((vm ?? v).righe, /^\d{4}-\d{2}$/.test(sp.mese ?? "") ? sp.mese : null);
  const nomeM = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("it-IT", { timeZone: "Europe/Rome", month: "long", year: "numeric" });
  const qs = (o: Record<string, string>) => `/costo-pacco?${new URLSearchParams({ vista: tipo, anno, ...(ds ? { ds } : {}), ...(rm ? { mese: rm.mese } : {}), ...o })}`;
  const dett = (m: string) => (user.superAdmin ? `/costo-pacco/driver?mese=${m}${ds ? `&ds=${ds}` : ""}` : `${qs({ mese: m })}#tabella`);
  const righe = v.righe.filter((r) => (ds ? r.stazione === ds : true));
  const anno$ = totali.reduce((a, r) => ({ costo: a.costo + r.costo, spediti: a.spediti + r.spediti, consegnati: a.consegnati + r.consegnati }), { costo: 0, spediti: 0, consegnati: 0 });
  const sens = anno$.spediti > 0 ? sensibilita(anno$.costo, anno$.spediti) : null;
  const pct = (x: number) => `${x >= 0 ? "+" : ""}${(x * 100).toLocaleString("it-IT", { maximumFractionDigits: 1 })} %`;
  const completeTutte = v.righe.filter((r) => r.completo && r.costiCompleti);
  const periodi = [...new Set(completeTutte.map((r) => r.periodo))].sort();
  const serie = (ds ? [ds] : ["TOTALE", ...DS_FATTURATO]).map((d) => ({ ds: d, punti: periodi.map((p) => { const r = completeTutte.find((x) => x.periodo === p && x.stazione === d); return { periodo: p, etichetta: etichettaPeriodo(p, tipo, r?.da ?? "", r?.a ?? "").replace(/ \(.*\)$/, ""), costo: r?.cppSpediti ?? null, ricavo: r?.ricavoPerPacco ?? null }; }) })).filter((x) => x.punti.some((p) => p.costo != null));
  const excel = [{ foglio: "Costo per pacco", colonne: [{ name: "Periodo" }, { name: "Dal", date: true }, { name: "Al", date: true }, { name: "DS" }, { name: "Spediti" }, { name: "Consegnati" }, { name: "Rotte fatturate" }, { name: "Pacchi a rotta", numFmt: "0.0" }, { name: "Costi €", numFmt: "#,##0.00" }, ...["personale", "mezzi", "carburante", "pedaggi", "parcheggi", "altri"].map((c) => ({ name: `di cui ${ETICHETTA_CAT[c]} €`, numFmt: "#,##0.00" })), { name: "Ricavi €", numFmt: "#,##0.00" }, { name: "Costo per pacco €", numFmt: "0.000" }, { name: "Costo per consegnato €", numFmt: "0.000" }, { name: "Fatturato per pacco spedito €", numFmt: "0.000" }, { name: "Fatturato per pacco consegnato €", numFmt: "0.000" }, { name: "Margine per pacco €", numFmt: "0.000" }, { name: "Margine % del fatturato", numFmt: "0.0" }, { name: "Costi % del fatturato", numFmt: "0.0" }, { name: "Stato" }],
    righe: righe.map((r) => [r.periodo, r.da, r.a, r.stazione === "TOTALE" ? "Totale" : r.stazione, r.spediti, r.consegnati, r.rotte, r.pacchiPerRotta, r.costo, ...["personale", "mezzi", "carburante", "pedaggi", "parcheggi", "altri"].map((c) => r.costoPerCategoria[c] ?? 0), r.ricavo, r.cppSpediti, r.cppConsegnati, r.ricavoPerPacco, r.ricavoPerPacco != null && r.consegnati ? r.ricavo / r.consegnati : null, r.marginePerPacco, r.ricavoPerPacco != null ? quota(r.ricavo - r.costo, r.ricavo) : null, r.ricavoPerPacco != null ? quota(r.costo, r.ricavo) : null, !r.completo ? "periodo incompleto" : !r.costiCompleti ? "costi incompleti" : !r.rotteComplete ? "fatture da arrivare" : "completo"]) }];
  const giorniVecchi = v.ultimo ? Math.floor((Date.now() - Date.parse(v.ultimo.creatoIl)) / 864e5) : null;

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

      {rm && (
        <section className="card p-4 md:p-5">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="text-[19px] font-semibold">Mese e da inizio anno<Guida cosa="A sinistra il mese scelto, a destra da gennaio a quel mese: costo, ricavo e margine per pacco di tutte le DS Amazon." da="Pacchi: il portale Amazon. Costi: il Conto economico. Ricavi e rotte: le fatture Amazon." come="Costo per pacco = costi ÷ pacchi spediti; ricavo per pacco = imponibile delle fatture ÷ pacchi spediti; margine = ricavo − costo. Da inizio anno somma costi, ricavi e pacchi dei soli mesi completi (pacchi, costi e fatture), poi divide. Senza scelta vale l'ultimo mese completo: un mese con le fatture ancora da arrivare avrebbe il ricavo troppo basso." perche="Per vedere il mese e l'anno insieme e capire se il pacco sta costando di più o di meno." /></h2>
            <span className="text-sm text-ink-muted">Scegli il mese:</span>
            {rm.mesi.map((x) => <Link key={x.mese} href={qs({ mese: x.mese })} className={`inline-flex h-8 items-center rounded-full border px-3 text-xs font-semibold ${x.mese === rm.mese ? "border-brand bg-brand text-white" : x.completo ? "border-[#d5dbe3] hover:border-brand" : "border-dashed border-[#d5dbe3] text-ink-muted hover:border-brand"}`} title={x.completo ? "mese completo" : "mese non completo (pacchi, costi o fatture)"}>{nomeM(x.mese).replace(/ \d{4}$/, "").slice(0, 3)}</Link>)}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <div className="mb-2 text-sm font-semibold">{nomeM(rm.mese)} <BadgeDato info={{ stato: rm.completo ? "definitivo" : "parziale", periodo: nomeM(rm.mese), fonte: "pacchi dal portale Amazon, ricavi dalle fatture, costi dal Conto economico", nota: "Nei mesi senza consuntivo contabile i costi del personale e dei furgoni sono la stima di Costi: vedi il Conto economico." }} />{!rm.completo && <span className="ml-2 text-xs font-normal text-warn">mese non completo: ricavo e margine si vedono quando arrivano tutte le fatture</span>}</div>
              <div className="grid grid-cols-2 gap-3">
                <NumeroDettaglio etichetta="Costo per pacco assegnato" valore={cpp(rm.riga.spediti ? rm.riga.costo / rm.riga.spediti : null)} href={dett(rm.mese)} anteprima={rm.perDs.map((r) => [r.stazione, rm.riga.rotteComplete ? `${cpp(r.spediti ? r.costo / r.spediti : null)} · ${fmtQuota(quota(r.costo, r.ricavo), "fatt.")}` : cpp(r.spediti ? r.costo / r.spediti : null)] as [string, string])} sotto={<>consegnato <b>{cpp(rm.riga.consegnati ? rm.riga.costo / rm.riga.consegnati : null)}</b>{!rm.riga.rotteComplete ? null : <> · {fmtQuota(quota(rm.riga.costo, rm.riga.ricavo))}</>}</>} />
                <NumeroDettaglio etichetta="Fatturato per pacco spedito" valore={!rm.riga.rotteComplete ? "—" : cpp(rm.riga.spediti ? rm.riga.ricavo / rm.riga.spediti : null)} href={`${qs({ mese: rm.mese })}#tabella`} anteprima={!rm.riga.rotteComplete ? [] : rm.perDs.map((r) => [r.stazione, cpp(r.spediti ? r.ricavo / r.spediti : null)] as [string, string])} sotto={!rm.riga.rotteComplete ? "fatture da arrivare" : <>per consegnato <b>{cpp(rm.riga.consegnati ? rm.riga.ricavo / rm.riga.consegnati : null)}</b></>} />
                <NumeroDettaglio etichetta="Margine per pacco" valore={!rm.riga.rotteComplete ? "—" : cpp(rm.riga.spediti ? (rm.riga.ricavo - rm.riga.costo) / rm.riga.spediti : null)} href={`${qs({ mese: rm.mese })}#tabella`} tono={!rm.riga.rotteComplete ? undefined : rm.riga.ricavo - rm.riga.costo < 0 ? "danger" : "ok"} anteprima={!rm.riga.rotteComplete ? [] : rm.perDs.map((r) => [r.stazione, `${cpp(r.spediti ? (r.ricavo - r.costo) / r.spediti : null)} · ${fmtQuota(quota(r.ricavo - r.costo, r.ricavo), "")}`] as [string, string])} sotto={!rm.riga.rotteComplete ? undefined : <>per consegnato <b>{cpp(rm.riga.consegnati ? (rm.riga.ricavo - rm.riga.costo) / rm.riga.consegnati : null)}</b> · {fmtQuota(quota(rm.riga.ricavo - rm.riga.costo, rm.riga.ricavo))}</>} />
                <NumeroDettaglio etichetta="Pacchi spediti" valore={int(rm.riga.spediti)} href={dett(rm.mese)} anteprima={rm.perDs.map((r) => [r.stazione, int(r.spediti)] as [string, string])} sotto={`${rm.riga.spediti ? ((rm.riga.consegnati / rm.riga.spediti) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1 }) : "—"} % consegnati · ${int(rm.riga.rotte)} rotte fatturate`} />
              </div>
            </div>
            <div>
              <div className="mb-2 text-sm font-semibold">Da inizio anno: {rm.inclusi.length ? `${nomeM(rm.inclusi[0]).split(" ")[0]}–${nomeM(rm.inclusi.at(-1)!)}` : "nessun mese completo"} {rm.inclusi.length > 0 && <BadgeDato info={{ stato: "definitivo", periodo: `${nomeM(rm.inclusi[0]).split(" ")[0]}–${nomeM(rm.inclusi.at(-1)!)}`, fonte: "solo i mesi completi (pacchi, fatture e costi)", nota: rm.esclusi.length ? "I mesi non completi restano fuori." : undefined }} />}{rm.esclusi.length > 0 && <span className="ml-2 text-xs font-normal text-ink-muted">esclusi perché non completi: {rm.esclusi.map((m) => nomeM(m).split(" ")[0]).join(", ")}</span>}</div>
              <div className="grid grid-cols-2 gap-3">
                <NumeroDettaglio etichetta="Costo per pacco assegnato" valore={cpp(rm.ytd.spediti ? rm.ytd.costo / rm.ytd.spediti : null)} href={`${qs({ vista: "mese" })}#tabella`} anteprima={rm.ytdPerDs.map((r) => [r.stazione, `${cpp(r.spediti ? r.costo / r.spediti : null)} · ${fmtQuota(quota(r.costo, r.ricavo), "fatt.")}`] as [string, string])} sotto={<>consegnato <b>{cpp(rm.ytd.consegnati ? rm.ytd.costo / rm.ytd.consegnati : null)}</b>{false ? null : <> · {fmtQuota(quota(rm.ytd.costo, rm.ytd.ricavo))}</>}</>} />
                <NumeroDettaglio etichetta="Fatturato per pacco spedito" valore={false ? "—" : cpp(rm.ytd.spediti ? rm.ytd.ricavo / rm.ytd.spediti : null)} href={`${qs({ vista: "mese" })}#tabella`} anteprima={rm.ytdPerDs.map((r) => [r.stazione, cpp(r.spediti ? r.ricavo / r.spediti : null)] as [string, string])} sotto={false ? "fatture da arrivare" : <>per consegnato <b>{cpp(rm.ytd.consegnati ? rm.ytd.ricavo / rm.ytd.consegnati : null)}</b></>} />
                <NumeroDettaglio etichetta="Margine per pacco" valore={false ? "—" : cpp(rm.ytd.spediti ? (rm.ytd.ricavo - rm.ytd.costo) / rm.ytd.spediti : null)} href={`${qs({ vista: "mese" })}#tabella`} tono={false ? undefined : rm.ytd.ricavo - rm.ytd.costo < 0 ? "danger" : "ok"} anteprima={rm.ytdPerDs.map((r) => [r.stazione, `${cpp(r.spediti ? (r.ricavo - r.costo) / r.spediti : null)} · ${fmtQuota(quota(r.ricavo - r.costo, r.ricavo), "")}`] as [string, string])} sotto={false ? undefined : <>per consegnato <b>{cpp(rm.ytd.consegnati ? (rm.ytd.ricavo - rm.ytd.costo) / rm.ytd.consegnati : null)}</b> · {fmtQuota(quota(rm.ytd.ricavo - rm.ytd.costo, rm.ytd.ricavo))}</>} />
                <NumeroDettaglio etichetta="Pacchi spediti" valore={int(rm.ytd.spediti)} href={`${qs({ vista: "mese" })}#tabella`} anteprima={rm.ytdPerDs.map((r) => [r.stazione, int(r.spediti)] as [string, string])} sotto={`${rm.ytd.spediti ? ((rm.ytd.consegnati / rm.ytd.spediti) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1 }) : "—"} % consegnati · ${int(rm.ytd.rotte)} rotte fatturate`} />
              </div>
            </div>
          </div>
          {rm.inArrivo && rm.inArrivo.mese !== rm.mese && <p className="mt-3 text-xs text-ink-muted">{nomeM(rm.inArrivo.mese)}: costo per pacco {cpp(rm.inArrivo.cpp)} su {int(rm.inArrivo.spediti)} pacchi; ricavo e margine quando arrivano tutte le fatture. <Link className="underline" href={qs({ mese: rm.inArrivo.mese })}>apri</Link></p>}
        </section>
      )}

      {serie.length > 0 && (
        <section className="card p-4 md:p-5">
          <h2 className="mb-3 text-[19px] font-semibold">Andamento {anno}: costo e ricavo per pacco<Guida cosa="Costo per pacco (linea blu) e ricavo per pacco (linea arancio tratteggiata) nel tempo, un riquadro per DS e uno per tutte le DS. Lo spazio tra le due linee è il margine." da="Pacchi: il portale Amazon. Costi: il Conto economico. Ricavi: le fatture Amazon." come="Gli stessi numeri della tabella qui sotto, solo i periodi completi. Tutti i riquadri hanno la stessa scala, così si confrontano a colpo d'occhio. Passa sopra un punto per leggere i valori." perche="Per vedere se il pacco costa sempre di più o di meno, e in quale DS." /></h2>
          <GraficoCpp serie={serie} />
        </section>
      )}

      <section id="tabella" className="card overflow-x-auto p-4 md:p-5">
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
            <ThSpiegato className="text-right" cosa="Quanto ci paga Amazon per ogni pacco spedito." come="Imponibile (AVERE) delle righe di fattura dei giorni del periodo ÷ pacchi spediti. Le ultime settimane possono non essere ancora fatturate." da="Le fatture Amazon.">Fatturato / spedito</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Quanto ci paga Amazon per ogni pacco consegnato davvero." come="Imponibile delle righe di fattura dei giorni del periodo ÷ pacchi consegnati. «—» finché le fatture non coprono il periodo." da="Fatture Amazon e portale Amazon.">Fatturato / consegnato</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Quanto guadagniamo su ogni pacco. In rosso se si perde." come="Fatturato per pacco spedito − costo per pacco spedito; sotto, in piccolo, il margine in % del fatturato." da="Fatture, Conto economico e portale Amazon.">Margine / pacco</ThSpiegato>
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
                  <td className="text-right font-mono" title={Object.entries(r.costoPerCategoria).map(([k, x]) => `${ETICHETTA_CAT[k] ?? k}: ${eur(x)} € (${fmtQuota(quota(x, r.costo), "del costo")})`).join("\n")}>{eur(r.costo)}{r.ricavoPerPacco != null && <Quota valore={r.costo} base={r.ricavo} su="del fatt." className="block" />}</td>
                  <td className={`text-right font-mono ${alto ? "font-semibold text-danger" : ""}`}>{cpp(r.cppSpediti)}</td>
                  <td className="text-right font-mono">{cpp(r.cppConsegnati)}</td>
                  <td className="text-right font-mono">{cpp(r.ricavoPerPacco)}</td>
                  <td className="text-right font-mono">{cpp(r.ricavoPerPacco != null && r.consegnati ? r.ricavo / r.consegnati : null)}</td>
                  <td className={`text-right font-mono ${r.marginePerPacco != null && r.marginePerPacco < 0 ? "text-danger" : ""}`}>{cpp(r.marginePerPacco)}{r.marginePerPacco != null && <Quota valore={r.ricavo - r.costo} base={r.ricavo} su="del fatt." className="block" />}</td>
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

