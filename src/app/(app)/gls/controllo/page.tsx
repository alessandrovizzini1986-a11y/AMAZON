import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import { ThSpiegato } from "@/components/ThSpiegato";
import { SelettoreMese } from "@/components/SelettoreMese";
import { LineeSerie, ColonneAffiancate, ScaricaExcel } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { requirePenaliGls } from "@/lib/auth";
import { etichettaMese, isMese, settimanaScritta } from "@/lib/mesi";
import { datiControlloGls, targheSenzaTipo, totaliPerMezzo } from "@/lib/gls/controllo";
import { NOME_GRUPPO, chiaveWeek, colorePerformance, confrontoGiorno, confrontoPeriodo, frecciaDi, giorniCheNonTornano, giornoAnnoPrima, gruppiSommati, meseAnnoPrima, mesiConRotte, perMezzo, riepilogo, settimanaAnnoPrima, type ConfrontoAnno, type Freccia, type Riepilogo, type RigaGiorno, type RigaGruppo, type Scarto } from "@/domain/gls/controllo";
import type { Colore } from "@/domain/forecast/soglieRotte";
import { ROTTA_GLS, pulsantiGls } from "../../schedeGls";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = { title: "Com'è andata GLS — FleetDSP" };

const oggiRoma = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
const n = (x: number | null | undefined, d = 0) => (x == null ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" } as unknown as Intl.NumberFormatOptions));
const pc = (x: number | null | undefined, d = 1) => (x == null ? "—" : `${n(x * 100, d)}%`);
const segno = (x: number, d = 1) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${n(Math.abs(x), d)}`;
const corta = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const lunga = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const NOME_GIORNO: Record<string, string> = { lun: "lunedì", mar: "martedì", mer: "mercoledì", gio: "giovedì", ven: "venerdì", sab: "sabato", dom: "domenica" };
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const scritta = (g: RigaGiorno) => `${NOME_GIORNO[g.giorno]} ${Number(g.data.slice(8))} ${MESI[Number(g.data.slice(5, 7)) - 1]}`;

const STATO: Record<Colore, { segno: string; parola: string; classe: string }> = {
  verde: { segno: "✓", parola: "nella norma", classe: "bg-ok-soft text-ok" }, giallo: { segno: "!", parola: "sotto il solito", classe: "bg-warn-soft text-warn" }, rosso: { segno: "✕", parola: "molto sotto", classe: "bg-danger-soft text-danger" },
};
/** Il semaforo della performance: un segno in un tondo e la parola; senza soglia non c'è niente (mai verde al posto di un dato che manca). */
function Semaforo({ colore, conParola = false }: { colore: Colore | null; conParola?: boolean }) {
  if (!colore) return null;
  const s = STATO[colore];
  return conParola
    ? <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${s.classe}`}><span aria-hidden>{s.segno}</span>{s.parola}</span>
    : <span title={s.parola} className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold leading-none ${s.classe}`}><span aria-hidden>{s.segno}</span><span className="sr-only">{s.parola}</span></span>;
}
const FRECCIA: Record<Freccia, { segno: string; parola: string }> = { su: { segno: "↗", parola: "in salita" }, giu: { segno: "↘", parola: "in discesa" }, stabile: { segno: "→", parola: "stabile" } };
function Tendenza({ g }: { g: Pick<RigaGiorno, "perfMedia5" | "perfTendenza"> }) {
  const f = frecciaDi(g.perfTendenza);
  if (g.perfMedia5 === null) return <>—</>;
  return <span title={g.perfTendenza === null ? "Servono dieci giorni di lavoro per dire se sale o scende" : `${FRECCIA[f!].parola}: ${segno(g.perfTendenza * 100)} punti rispetto ai cinque giorni prima`}>{pc(g.perfMedia5)}{f && <span className="ml-1 whitespace-nowrap text-ink-muted"><span aria-hidden>{FRECCIA[f].segno}</span><span className="sr-only">{FRECCIA[f].parola}</span></span>}</span>;
}

/** La riga piccola sotto un numero: la differenza sull'anno prima (stessa settimana e stesso giorno della settimana). */
function SuAnno({ x, dec = 0 }: { x: Scarto | null | undefined; dec?: number }) {
  if (!x) return null;
  return <span className="block text-xs font-normal text-ink-muted" data-quota title="Rispetto all'anno prima: stessa settimana e stesso giorno della settimana">{segno(x.diff, dec)}{x.pct !== null ? ` (${segno(x.pct * 100)}%)` : ""}</span>;
}
function SuAnnoPunti({ x }: { x: number | null | undefined }) {
  return x == null ? null : <span className="block text-xs font-normal text-ink-muted" data-quota title="Punti di differenza sull'anno prima">{segno(x * 100)} punti</span>;
}
const ND = <span className="block text-xs font-normal text-ink-muted" data-quota title="L'anno prima quel giorno il deposito non ha lavorato (festa o sciopero)">n.d.</span>;

type Stato = "fatto" | "futuro" | "oggi" | "chiuso" | "manca";
/** Che cosa è un giorno per la pagina: con il mandato, chiuso (forecast 0), di oggi o futuro, oppure passato e senza mandato. */
const statoDi = (g: RigaGiorno, oggi: string): Stato => (g.haMandato ? "fatto" : g.fcast === 0 ? "chiuso" : g.data > oggi ? "futuro" : g.data === oggi ? "oggi" : "manca");
const assenze = (g: RigaGiorno) => { const r = g.report; return r && (r.malattie ?? r.ferie ?? r.permessi ?? r.altro) != null ? r : null; };
/** Sul telefono le assenze si scrivono con i nomi: tre numeri in fila non li capisce nessuno. */
const assenzeScritte = (g: RigaGiorno) => { const r = assenze(g); return r ? `malattie ${n(r.malattie)}, ferie ${n(r.ferie)}, permessi ${n(r.permessi)}` : "assenze non scritte nel report"; };
const testoAssenze = (g: RigaGiorno) => { const r = assenze(g); return r ? `${n(r.malattie)} · ${n(r.ferie)} · ${n(r.permessi)}${r.altro ? ` · ${n(r.altro)}` : ""}` : "—"; };
function dettaglioAssenze(g: RigaGiorno): string[] {
  const r = assenze(g); if (!r) return [];
  const voce = (nome: string, v: number | null, q: number | null) => (v == null ? null : `${nome} ${n(v)}${r.totAutisti ? ` su ${n(r.totAutisti)}` : ""}${q !== null ? ` = ${pc(q)}` : ""}`);
  return [voce("Malattie", r.malattie, g.assenzePct.malattie), voce("Ferie", r.ferie, g.assenzePct.ferie), voce("Permessi", r.permessi, g.assenzePct.permessi), voce("Altro", r.altro, g.assenzePct.altro),
    r.autIndeterminati != null || r.autDeterminati != null ? `Presenti: ${n(r.autIndeterminati)} a tempo indeterminato, ${n(r.autDeterminati)} a termine` : null].filter((x): x is string => !!x);
}
const dettaglioRotte = (g: RigaGiorno) => [g.report?.giri != null ? `Giri scritti nel report: ${n(g.report.giri)}` : "Nel report mancano i giri di questo giorno", g.presentiLog !== null ? `Palmari nel log: ${n(g.presentiLog)}` : "Nel log manca questo giorno"];
const dettaglioPerf = (g: RigaGiorno) => (g.volumi ? [`Consegnati ${n(g.volumi.consegnate)}`, `Non consegnati ${n(g.volumi.nonConsegnate)}`, `Affidati ${n(g.volumi.affidate)}`, ...(g.perfPrevista !== null ? [`La sera prima il sito prevedeva ${pc(g.perfPrevista)}`] : []), ...(g.anomalo ? ["Giorno con meno della metà delle rotte di solito: non entra nelle medie"] : [])] : []);

export default async function ControlloGlsPage({ searchParams }: { searchParams: Promise<{ mese?: string; week?: string; mezzi?: string }> }) {
  const user = await requirePenaliGls();
  const oggi = oggiRoma(), sp = await searchParams;
  const d = await datiControlloGls(oggi);
  const conDati = d.righe.filter((g) => g.haMandato), ultimo = conDati.at(-1) ?? null;
  const predefinito = d.righe.some((g) => g.data.startsWith(oggi.slice(0, 7))) ? oggi.slice(0, 7) : (ultimo?.data.slice(0, 7) ?? oggi.slice(0, 7));
  const mese = isMese(sp.mese) ? sp.mese : predefinito;
  const delMese = d.righe.filter((g) => g.data.startsWith(mese));
  const settimane = [...new Set(delMese.map((g) => chiaveWeek(g.data)))];
  const week = settimane.includes(sp.week ?? "") ? sp.week! : null;
  const periodo = week ? d.righe.filter((g) => chiaveWeek(g.data) === week) : delMese;
  const giorni = [...periodo].reverse();
  const tot = riepilogo(periodo), nomePeriodo = week ? `la settimana ${week.slice(6)}` : etichettaMese(mese).toLowerCase();
  const errore = d.errore.medio !== null ? Math.max(1, Math.round(d.errore.medio * 100)) : null;
  const prevista = (g: RigaGiorno) => (g.perfPrevista === null ? "—" : `${n(g.perfPrevista * 100)}%${errore !== null ? ` ± ${errore}` : ""}`);
  // un giorno passato da lunedì a venerdì senza mandato (il sabato solo se GLS aveva previsto dei pacchi); i giorni chiusi no
  const mancano = d.righe.filter((g) => statoDi(g, oggi) === "manca" && g.giorno !== "dom" && (g.giorno !== "sab" || !!g.fcast) && g.data >= (conDati[0]?.data ?? oggi));
  const mesi = mesiConRotte(d.righe), anno = mese.slice(0, 4), mesiAnno = mesi.filter((m) => m.mese.startsWith(anno));
  const totAnno = riepilogo(d.righe.filter((g) => g.data.startsWith(anno)));
  const oggiRiga = d.righe.find((g) => g.data === oggi) ?? null;
  const diviso = sp.mezzi === "1";
  const href = (m: string, w?: string | null, mezzi = diviso) => `/gls/controllo?mese=${m}${w ? `&week=${w}` : ""}${mezzi ? "&mezzi=1" : ""}`;
  // divisione per tipo di mezzo: solo quando si chiede, e solo per i giorni in vista
  const conMandato = periodo.filter((g) => g.haMandato);
  const [gruppiRighe, senzaTipo] = diviso && conMandato.length ? await Promise.all([totaliPerMezzo(conMandato[0].data, conMandato.at(-1)!.data), targheSenzaTipo(conMandato[0].data, conMandato.at(-1)!.data)]) : [[], []];
  const gruppi = perMezzo(gruppiRighe), gruppiPeriodo = gruppiSommati(periodo.map((g) => gruppi.get(g.data) ?? []));
  const nonTorna = diviso ? giorniCheNonTornano(periodo, gruppi) : [];
  const nonAbbinate = gruppiPeriodo.find((g) => g.gruppo === "NON ABBINATO")?.rotte ?? 0;
  /** I mezzi usciti scritti nel report per quel tipo, se il report li ha: per dire quando sono diversi dalle rotte. */
  const delReport = (g: RigaGiorno, x: RigaGruppo) => (x.gruppo === "NON ABBINATO" || x.gruppo === "TERZI" ? null : g.report?.mezzi?.[x.gruppo] ?? null);
  const col = (g: RigaGiorno) => colorePerformance(g.volumi?.performance, d.soglie);
  // confronto con l'anno prima: c'è solo quando del giorno, della settimana o del mese di un anno prima il mandato è nel sito
  const perData = new Map(d.righe.map((g) => [g.data, g]));
  const suAnno = (g: RigaGiorno) => confrontoGiorno(g, perData);
  const totPrima = confrontoPeriodo(tot, week ? d.righe.filter((g) => chiaveWeek(g.data) === settimanaAnnoPrima(week)) : d.righe.filter((g) => g.data.startsWith(meseAnnoPrima(mese))));
  const haAnnoPrima = periodo.some((g) => { const c = suAnno(g); return c !== null; }) || totPrima !== null;
  const disegno = periodo.filter((g) => g.operativo && g.volumi), passo = Math.max(1, Math.ceil(disegno.length / 8));
  const etichetta = (g: RigaGiorno, i: number) => (i % passo === 0 ? corta(g.data) : "");
  // le settimane del periodo, dalla più recente: i giorni e poi la loro riga di riepilogo
  const blocchi = [...new Set(giorni.map((g) => chiaveWeek(g.data)))].map((w) => ({ w, giorni: giorni.filter((g) => chiaveWeek(g.data) === w), tot: riepilogo(periodo.filter((g) => chiaveWeek(g.data) === w)) }));

  const excel = {
    colonne: ["Week", "Data", "Giorno", "Forecast", "Scostamento dal forecast", "Rotte", "Pacchi affidati", "Pacchi per rotta", "Ritiri affidati", "Ritiri per rotta", "Totale per rotta", "Backlog 9002", "Consegnate", "Performance", "Media 5 giorni", "Tendenza (punti)", "Previsione", "Malattie", "Ferie", "Permessi", "Altro", "Organico del giorno", "Giri nel report", "Palmari nel log"],
    righe: periodo.map((g) => [`W${g.week}`, lunga(g.data), g.giorno, g.fcast, g.scostamentoPct === null ? null : g.scostamentoPct * 100, g.volumi?.rotte ?? null, g.volumi?.affidate ?? null, g.volumi?.affidatePerRotta ?? null, g.volumi?.ritiriAffidati ?? null, g.volumi?.ritiriPerRotta ?? null, g.volumi?.totalePerRotta ?? null, g.report?.backlog9002 ?? null, g.volumi?.consegnate ?? null,
      g.volumi?.performance == null ? null : g.volumi.performance * 100, g.perfMedia5 === null ? null : g.perfMedia5 * 100, g.perfTendenza === null ? null : g.perfTendenza * 100, g.perfPrevista === null ? null : g.perfPrevista * 100, g.report?.malattie ?? null, g.report?.ferie ?? null, g.report?.permessi ?? null, g.report?.altro ?? null, g.report?.totAutisti ?? null, g.report?.giri ?? null, g.presentiLog]),
    totale: ["Totale", "", `${n(tot.giorniOperativi)} giorni operativi`, tot.fcast, tot.scostamentoPct === null ? null : tot.scostamentoPct * 100, tot.rotte, tot.affidate, tot.affidatePerRotta, tot.ritiriAffidati, tot.ritiriPerRotta, tot.totalePerRotta, null, tot.consegnate, tot.performance === null ? null : tot.performance * 100, null, null, null, null, null, null, null, null, null, null],
    formati: [null, null, null, "numero", "pct", "numero", "numero", "numero1", "numero", "numero1", "numero1", "numero", "numero", "pct", "pct", "numero1", "pct", "numero", "numero", "numero", "numero", "numero", "numero", "numero"] as ("numero" | "numero1" | "pct" | null)[],
    nota: "Un dato che manca è una cella vuota, non zero. Le medie sono somma diviso somma. Il forecast del totale conta solo i giorni che hanno anche il mandato.",
    file: `GLS_controllo_giornaliero_${week ?? mese}`,
  };

  const Riga = ({ g }: { g: RigaGiorno }) => {
    const st = statoDi(g, oggi), v = g.volumi, ca = suAnno(g);
    return (
      <tr className={st === "fatto" ? "" : "text-ink-muted"}>
        <td>{g.week}</td><td className="whitespace-nowrap">{g.giorno} {corta(g.data)}</td>
        <td className="text-right">{g.fcast === 0 ? "chiuso" : n(g.fcast)}{g.scostamentoPct !== null && <span className="block text-xs text-ink-muted" data-quota>{segno(g.scostamentoPct * 100)}%</span>}</td>
        {v ? (<>
          <td className="text-right font-semibold" title={dettaglioRotte(g).join("\n") || undefined}>{n(v.rotte)}{ca === "nd" ? ND : <SuAnno x={ca?.rotte} />}</td>
          <td className="text-right">{n(v.affidate)}{ca === "nd" ? ND : <SuAnno x={ca?.affidate} />}</td><td className="text-right">{n(v.affidatePerRotta, 1)}{ca !== "nd" && <SuAnno x={ca?.perRotta} dec={1} />}</td>
          <td className="text-right">{n(v.ritiriAffidati)}{ca === "nd" ? ND : <SuAnno x={ca?.ritiri} />}</td><td className="text-right">{n(v.ritiriPerRotta, 1)}</td><td className="text-right">{n(v.totalePerRotta, 1)}</td>
        </>) : (
          <td colSpan={6} className="text-center">{st === "manca" ? <Link href={`/gls/file?mese=${g.data.slice(0, 7)}`} className="font-semibold text-brand underline">— manca il mandato: caricalo</Link> : st === "chiuso" ? "— deposito chiuso" : st === "oggi" ? "— il mandato di oggi arriva domani" : "— deve ancora venire"}</td>
        )}
        <td className="text-right">{n(g.report?.backlog9002)}</td>
        <td className="text-right" title={dettaglioPerf(g).join("\n") || undefined}>{v ? <span className="inline-flex items-center justify-end gap-1.5"><Semaforo colore={col(g)} />{pc(v.performance)}</span> : "—"}{ca === "nd" ? ND : <SuAnnoPunti x={ca?.performance} />}</td>
        <td className="text-right"><Tendenza g={g} /></td>
        <td className="text-right">{(st === "futuro" || st === "oggi") ? prevista(g) : ""}</td>
        <td className="whitespace-nowrap text-right" title={dettaglioAssenze(g).join("\n") || undefined}>{testoAssenze(g)}</td>
      </tr>
    );
  };
  const RigheGruppi = ({ g }: { g: RigaGiorno }) => (<>{(gruppi.get(g.data) ?? []).map((x) => {
    const rep = delReport(g, x), diverso = rep !== null && rep !== x.rotte;
    return (
      <tr key={`${g.data}${x.gruppo}`} className={`bg-surface/60 text-[12px] ${x.gruppo === "NON ABBINATO" ? "text-warn" : "text-ink-muted"}`}>
        <td></td><td className="pl-4">{NOME_GRUPPO[x.gruppo]}</td><td></td>
        <td className="text-right" title={rep !== null ? `Mezzi usciti scritti nel report: ${n(rep)}` : undefined}>{n(x.rotte)}{diverso && <span className="ml-1 text-warn" aria-label={`nel report ${n(rep)}`}>≠{n(rep)}</span>}</td>
        <td className="text-right">{n(x.affidate)}</td><td className="text-right">{n(x.affidatePerRotta, 1)}</td><td className="text-right">{n(x.ritiriAffidati)}</td><td className="text-right">{n(x.ritiriPerRotta, 1)}</td><td className="text-right">{n(x.totalePerRotta, 1)}</td>
        <td></td><td className="text-right">{pc(x.performance)}</td><td></td><td></td><td></td>
      </tr>
    );
  })}</>);
  const RigaTotale = ({ t, nome, classe, c = null }: { t: Riepilogo; nome: string; classe: string; c?: ConfrontoAnno | null }) => (
    <tr className={classe}>
      <td colSpan={2}>{nome} <span className="font-normal text-ink-muted">· {n(t.giorniOperativi)} {t.giorniOperativi === 1 ? "giorno di lavoro" : "giorni di lavoro"}</span></td>
      <td className="text-right">{n(t.fcast)}{t.scostamentoPct !== null && <span className="block text-xs font-normal text-ink-muted" data-quota>{segno(t.scostamentoPct * 100)}%</span>}</td>
      <td className="text-right">{t.giorniConMandato ? n(t.rotte) : "—"}<SuAnno x={c?.rotte} /></td><td className="text-right">{t.giorniConMandato ? n(t.affidate) : "—"}<SuAnno x={c?.affidate} /></td><td className="text-right">{n(t.affidatePerRotta, 1)}<SuAnno x={c?.perRotta} dec={1} /></td>
      <td className="text-right">{t.giorniConMandato ? n(t.ritiriAffidati) : "—"}<SuAnno x={c?.ritiri} /></td><td className="text-right">{n(t.ritiriPerRotta, 1)}</td><td className="text-right">{n(t.totalePerRotta, 1)}</td>
      <td></td><td className="text-right">{pc(t.performance)}<SuAnnoPunti x={c?.performance} /></td><td></td><td></td><td></td>
    </tr>
  );
  /** Sul telefono: una scheda per giorno, con i numeri che contano e il resto da aprire. */
  const Scheda = ({ g }: { g: RigaGiorno }) => {
    const st = statoDi(g, oggi), v = g.volumi, ca = suAnno(g);
    return (
      <li className={`rounded-control border border-line p-3 ${st === "fatto" ? "" : "text-ink-muted"}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <b>{g.giorno} {corta(g.data)} <span className="font-normal text-ink-muted">· sett. {g.week}</span></b>
          {v ? <span className="inline-flex items-center gap-1.5 font-semibold"><Semaforo colore={col(g)} />{pc(v.performance)}</span> : null}
        </div>
        {v ? (<>
          <p className="mt-1 text-sm"><b>{n(v.rotte)}</b> rotte · <b>{n(v.affidate)}</b> pacchi{g.scostamentoPct !== null ? <> ({segno(g.scostamentoPct * 100)}% sul previsto)</> : null} · <b>{n(v.ritiriAffidati)}</b> ritiri</p>
          <p className="text-sm text-ink-muted">Per rotta: {n(v.affidatePerRotta, 1)} pacchi, {n(v.ritiriPerRotta, 1)} ritiri, {n(v.totalePerRotta, 1)} in tutto</p>
          {ca === "nd" ? <p className="text-sm text-ink-muted">Un anno prima ({lunga(giornoAnnoPrima(g.data)!)}) il deposito non ha lavorato.</p> : ca ? <p className="text-sm text-ink-muted">Sull&apos;anno prima ({corta(giornoAnnoPrima(g.data)!)}): {segno(ca.rotte.diff, 0)} rotte, {segno(ca.affidate.diff, 0)} pacchi{ca.affidate.pct !== null ? ` (${segno(ca.affidate.pct * 100)}%)` : ""}{ca.performance !== null ? `, consegnato ${segno(ca.performance * 100)} punti` : ""}</p> : null}
          <details className="mt-1 text-sm">
            <summary className="cursor-pointer text-brand">Media 5 giorni <Tendenza g={g} /> · fermi in magazzino {n(g.report?.backlog9002)} · {assenzeScritte(g)}</summary>
            <ul className="mt-1 flex flex-col gap-0.5 text-ink-muted">{[...dettaglioPerf(g), ...dettaglioRotte(g), ...dettaglioAssenze(g)].map((x) => <li key={x}>{x}</li>)}</ul>
          </details>
          {diviso && (gruppi.get(g.data) ?? []).length > 0 && (
            <ul className="mt-1 flex flex-col gap-0.5 border-t border-line pt-1 text-sm">{(gruppi.get(g.data) ?? []).map((x) => { const rep = delReport(g, x); return (
              <li key={x.gruppo} className={x.gruppo === "NON ABBINATO" ? "text-warn" : ""}><b>{NOME_GRUPPO[x.gruppo]}</b>: {n(x.rotte)} rotte{rep !== null && rep !== x.rotte ? ` (nel report ${n(rep)})` : ""}, {n(x.affidate)} pacchi{x.affidatePerRotta !== null ? ` (${n(x.affidatePerRotta, 1)} per rotta)` : ""}, {n(x.ritiriAffidati)} ritiri{x.performance !== null ? `, consegnato ${pc(x.performance)}` : ""}</li>); })}</ul>
          )}
        </>) : (
          <p className="mt-1 text-sm">{g.fcast ? <>Previsti da GLS <b>{n(g.fcast)}</b> pacchi. </> : null}
            {st === "manca" ? <Link href={`/gls/file?mese=${g.data.slice(0, 7)}`} className="font-semibold text-brand underline">Manca il mandato: caricalo</Link> : st === "chiuso" ? "Deposito chiuso." : st === "oggi" ? <>Il mandato di oggi arriva domani. Consegnato, mi aspetto <b>{prevista(g)}</b>.</> : <>Consegnato, mi aspetto <b>{prevista(g)}</b>.</>}
            {assenze(g) ? <span className="block text-ink-muted">Fermi in magazzino {n(g.report?.backlog9002)} · {assenzeScritte(g)}</span> : null}</p>
        )}
      </li>
    );
  };
  const PRIME = 6;
  const pulsanti = pulsantiGls(user, [{ href: "/gls/file", nome: "Quali file mancano" }, { href: "/costi/gls/mandati", nome: "Penali e mandati GLS" }, { href: "/costi/gls", nome: "Costo del personale GLS" }, { href: ROTTA_GLS, nome: "Quanto costa una rotta?" }]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/gls/controllo" title="Com'è andata GLS"
        subtitle="Rotte, pacchi e consegnato di ogni giorno, dal mandato: il file con cui GLS conta il nostro lavoro." />

      {ultimo && ultimo.volumi ? (
        <section id="ultimo" className="card scroll-mt-28 p-4 md:p-5">
          <h2 className="mb-1 text-[19px] font-semibold">L&apos;ultimo giorno: {scritta(ultimo)}<Guida cosa="I numeri dell'ultimo giorno che ha il mandato di GLS." da="Il mandato di pagamento di GLS (rotte, pacchi, ritiri, consegnato), le previsioni di GLS, il report giornaliero del deposito." come="Rotte = palmari della nostra società con la giornata, senza le motrici di terzi. Consegnato = pacchi consegnati (anche al GLS Point) diviso pacchi affidati. Media 5 giorni = gli ultimi cinque giorni da lunedì a venerdì, somma dei consegnati diviso somma degli affidati; i sabati e i giorni di sciopero restano fuori." perche="La mattina si vede subito com'è andata ieri e se la settimana sale o scende." /></h2>
          <p className="mb-3 text-[15px]">
            <b>{n(ultimo.volumi.rotte)} rotte</b> e <b>{n(ultimo.volumi.affidate)} pacchi</b> affidati{ultimo.scostamentoPct !== null ? <>, {ultimo.scostamentoPct < 0 ? <>{n(Math.abs(ultimo.scostamentoPct) * 100, 1)}% in meno</> : <>{n(ultimo.scostamentoPct * 100, 1)}% in più</>} di quanto GLS aveva previsto ({n(ultimo.fcast)})</> : null}.
            {" "}Consegnati: <b>{pc(ultimo.volumi.performance)}</b>{col(ultimo) ? <>, {STATO[col(ultimo)!].parola}.</> : "."}
          </p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <a href="#giorni" className="card flex flex-col gap-0.5 p-4 hover:border-brand"><span className="text-sm font-semibold text-ink-muted">Rotte uscite</span><span className="text-[26px] font-bold leading-tight">{n(ultimo.volumi.rotte)}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></span><span className="text-xs text-ink-muted">{ultimo.report?.giri != null ? ultimo.report.giri === ultimo.volumi.rotte ? "come nel report del deposito" : `il report del deposito ne scrive ${n(ultimo.report.giri)}` : "dal mandato di GLS"}</span></a>
            <a href="#giorni" className="card flex flex-col gap-0.5 p-4 hover:border-brand"><span className="text-sm font-semibold text-ink-muted">Pacchi per rotta</span><span className="text-[26px] font-bold leading-tight">{n(ultimo.volumi.affidatePerRotta, 1)}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></span><span className="text-xs text-ink-muted">più {n(ultimo.volumi.ritiriPerRotta, 1)} ritiri: {n(ultimo.volumi.totalePerRotta, 1)} in tutto</span></a>
            <a href="#andamento" className="card flex flex-col gap-0.5 p-4 hover:border-brand"><span className="text-sm font-semibold text-ink-muted">Consegnato</span><span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[26px] font-bold leading-tight">{pc(ultimo.volumi.performance)} <Semaforo colore={col(ultimo)} conParola /><span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></span><span className="text-xs text-ink-muted">{d.soglie.giallo !== null ? `giallo sotto ${pc(d.soglie.giallo)}, rosso sotto ${pc(d.soglie.rosso)}` : "servono 30 giorni per dire se va bene o male"}</span></a>
            <a href="#andamento" className="card flex flex-col gap-0.5 p-4 hover:border-brand"><span className="text-sm font-semibold text-ink-muted">Media degli ultimi 5 giorni</span><span className="text-[26px] font-bold leading-tight"><Tendenza g={ultimo} /><span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></span><span className="text-xs text-ink-muted">{oggiRiga && !oggiRiga.haMandato && oggiRiga.fcast !== 0 && oggiRiga.perfPrevista !== null ? `per oggi mi aspetto ${prevista(oggiRiga)}` : ultimo.perfTendenza !== null ? `${segno(ultimo.perfTendenza * 100)} punti sui cinque giorni prima` : "consegnati diviso affidati"}</span></a>
          </div>
          {mancano.length > 0 && <p className="mt-3 rounded-control border border-warn bg-warn-soft px-3 py-2 text-sm"><b>{mancano.length === 1 ? "Manca il mandato di un giorno" : `Manca il mandato di ${n(mancano.length)} giorni`}</b>: {mancano.slice(-6).map((g) => `${g.giorno} ${corta(g.data)}`).join(", ")}{mancano.length > 6 ? "…" : ""}. <Link href="/gls/file" className="font-semibold text-brand underline">Carica i file GLS →</Link></p>}
          <p className="mt-3 text-xs text-ink-muted">I file arrivano al: mandato {d.finoAl.mandato ? corta(d.finoAl.mandato) : "—"} · report {d.finoAl.report ? corta(d.finoAl.report) : "manca"} · log {d.finoAl.log ? corta(d.finoAl.log) : "manca"} · previsioni di GLS {d.finoAl.forecast ? corta(d.finoAl.forecast) : "mancano"}.</p>
        </section>
      ) : (
        <section className="card p-4 md:p-5"><p>Ancora nessun mandato: si carica in <Link href="/gls/file" className="font-semibold text-brand underline">Carica i file GLS</Link>.</p></section>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <SelettoreMese value={mese} href={diviso ? "/gls/controllo?mezzi=1" : "/gls/controllo"} da={mesi[0]?.mese ?? "2026-01"} mesiAvanti={1} ricorda={false} />
        {pulsanti.length > 0 && <div className="flex flex-wrap gap-2 text-sm">{pulsanti.map((p) => <Link key={p.href} href={p.href} className="btn-secondary">{p.nome}</Link>)}</div>}
      </div>
      {settimane.length > 1 && (
        <nav aria-label="Settimana" className="-mt-2 flex gap-2 overflow-x-auto pb-1 text-sm">
          <Link href={href(mese)} className={`shrink-0 rounded-full border px-3 py-1.5 ${week ? "border-line" : "border-brand bg-brand-light font-semibold text-brand"}`}>Tutto il mese</Link>
          {settimane.map((w) => <Link key={w} href={href(mese, w)} className={`shrink-0 rounded-full border px-3 py-1.5 ${week === w ? "border-brand bg-brand-light font-semibold text-brand" : "border-line"}`}>{settimanaScritta(w)}</Link>)}
        </nav>
      )}

      <section id="periodo" className="scroll-mt-28">
        <h2 className="mb-2 text-[19px] font-semibold">{week ? `La settimana ${Number(week.slice(6))}` : etichettaMese(mese)}, in breve<Guida cosa="Il riassunto del mese o della settimana scelti." da="Gli stessi giorni della tabella qui sotto." come="Somme dei giorni che hanno il mandato; ogni media è somma diviso somma, mai media di medie. Il confronto con le previsioni di GLS conta solo i giorni che hanno tutti e due i numeri." perche="Per vedere se il mese sta andando come gli altri." /></h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <a href="#giorni" className="card flex flex-col gap-0.5 p-4 hover:border-brand"><span className="text-sm font-semibold text-ink-muted">Rotte</span><span className="text-[26px] font-bold leading-tight">{tot.giorniConMandato ? n(tot.rotte) : "—"}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></span><span className="text-xs text-ink-muted">in {n(tot.giorniOperativi)} {tot.giorniOperativi === 1 ? "giorno di lavoro" : "giorni di lavoro"}</span></a>
          <a href="#giorni" className="card flex flex-col gap-0.5 p-4 hover:border-brand"><span className="text-sm font-semibold text-ink-muted">Pacchi affidati</span><span className="text-[26px] font-bold leading-tight">{tot.giorniConMandato ? n(tot.affidate) : "—"}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></span><span className="text-xs text-ink-muted">{tot.scostamentoPct !== null ? `${segno(tot.scostamentoPct * 100)}% su quanto previsto da GLS` : "mancano le previsioni di GLS"}</span></a>
          <a href="#andamento" className="card flex flex-col gap-0.5 p-4 hover:border-brand"><span className="text-sm font-semibold text-ink-muted">Consegnato</span><span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[26px] font-bold leading-tight">{pc(tot.performance)} <Semaforo colore={colorePerformance(tot.performance, d.soglie)} /><span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></span><span className="text-xs text-ink-muted">{tot.giorniConMandato ? `${n(tot.consegnate)} su ${n(tot.affidate)}` : "nessun giorno con il mandato"}</span></a>
          <a href="#giorni" className="card flex flex-col gap-0.5 p-4 hover:border-brand"><span className="text-sm font-semibold text-ink-muted">Pacchi e ritiri per rotta</span><span className="text-[26px] font-bold leading-tight">{n(tot.totalePerRotta, 1)}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></span><span className="text-xs text-ink-muted">{n(tot.affidatePerRotta, 1)} pacchi e {n(tot.ritiriPerRotta, 1)} ritiri</span></a>
        </div>
      </section>

      <section id="andamento" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">Quanto è stato consegnato, giorno per giorno<Guida cosa="Quanto è stato consegnato ogni giorno di lavoro del periodo e la media degli ultimi cinque giorni." da="Il mandato di GLS." come="Consegnato = consegnati diviso affidati. La linea tratteggiata è la media a cinque giorni (lunedì–venerdì, senza i giorni di sciopero). Il semaforo usa lo storico dell'ultimo anno, come per le rotte Amazon: giallo sotto il valore in cui è finito il 30% dei giorni, rosso sotto quello del 10%. La previsione del giorno dopo è la media degli ultimi cinque giorni di lavoro." perche="Un giorno storto capita; conta se la linea tratteggiata scende." /></h2>
        <p className="mb-3 text-sm text-ink-muted">{d.soglie.giallo !== null ? <>Di solito {pc(d.soglie.mediana)}: giallo sotto {pc(d.soglie.giallo)}, rosso sotto {pc(d.soglie.rosso)}.</> : <>Per il giallo e il rosso servono almeno 30 giorni: per ora sono {n(d.soglie.campione)}.</>}{d.errore.medio !== null ? <> La mia previsione sbaglia in media di {n(d.errore.medio * 100, 1)} punti.</> : null}</p>
        {disegno.length >= 2 ? (
          <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
            <LineeSerie formato="pct" differenza={false} descrizione={`Consegnato giorno per giorno, ${nomePeriodo}`}
              periodi={disegno.map((g, i) => ({ chiave: g.data, etichetta: etichetta(g, i), stretta: i % (passo * 2) === 0 ? corta(g.data) : "", nome: `${g.giorno} ${lunga(g.data)}`, nota: g.anomalo ? "meno della metà delle rotte di solito: fuori dalle medie" : undefined }))}
              serie={[{ nome: "Consegnato nel giorno", colore: COLORI.blu, valori: disegno.map((g) => (g.volumi!.performance === null ? null : g.volumi!.performance * 100)) }, { nome: "Media degli ultimi 5 giorni", colore: COLORI.arancio, tratteggio: true, valori: disegno.map((g) => (g.perfMedia5 === null ? null : g.perfMedia5 * 100)) }]} />
            <ColonneAffiancate etichetteValori={false} descrizione={`Pacchi affidati contro previsti da GLS, ${nomePeriodo}`}
              periodi={disegno.map((g, i) => ({ chiave: g.data, etichetta: etichetta(g, i), nome: `${g.giorno} ${lunga(g.data)}`, valori: [g.fcast || null, g.volumi!.affidate] }))}
              serie={[{ nome: "Previsti da GLS", colore: COLORI.grigio }, { nome: "Affidati", colore: COLORI.blu }]} />
          </div>
        ) : <p className="text-sm text-ink-muted">Servono almeno due giorni con il mandato per disegnare l&apos;andamento.</p>}
      </section>

      <section id="giorni" className="card scroll-mt-28 p-4 md:p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[19px] font-semibold">Giorno per giorno<Guida cosa="Una riga per giorno, dal più recente; dopo i giorni di ogni settimana la sua riga di riepilogo, in fondo il totale." da="Mandato di GLS (rotte, pacchi, ritiri, consegnato), previsioni di GLS, report giornaliero del deposito (pacchi fermi in magazzino e assenze), log giornaliero (palmari presenti)." come="Ogni colonna ha la sua «i». I giorni che devono ancora venire hanno le previsioni di GLS e il consegnato che mi aspetto. Un giorno senza mandato ha un trattino: non è zero." perche="È il controllo di ogni mattina." /></h2>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={href(mese, week, !diviso) + "#giorni"} className={diviso ? "btn-secondary border-brand bg-brand-light text-sm text-brand" : "btn-secondary text-sm"} aria-pressed={diviso}>{diviso ? "✓ Diviso per mezzo" : "Dividi per mezzo"}</Link>
            <ScaricaExcel {...excel} />
          </div>
        </div>
        {diviso && (
          <div id="mezzi" className="mb-3 scroll-mt-28 rounded-control border border-line p-3 text-sm">
            <p className="font-semibold">{week ? `La settimana ${Number(week.slice(6))}` : etichettaMese(mese)} per tipo di mezzo<Guida cosa="Le rotte e i volumi del periodo divisi per tipo di mezzo: Van (furgoni, anche elettrici), Cassonati, Sponde, Motrici. «Non abbinato» = rotte di cui non si sa il mezzo. «Terzi» = volumi delle motrici di altre società (zero rotte)." da="Il mandato di GLS per i volumi; il log giornaliero per sapere che targa aveva ogni palmare; il tipo di mezzo scritto nella scheda del mezzo." come="Per ogni palmare e giorno vale il mezzo del primo giro. Se la targa non ha il tipo, si guarda la descrizione del palmare nel mandato (solo se dice sponda o motrice). Se non si trova niente la rotta va in «Non abbinato»: il tipo non si indovina. La somma dei gruppi è sempre uguale al totale." perche="Un cassonato e un furgone non portano gli stessi pacchi: le medie per rotta si leggono per tipo." /></p>
            {nonTorna.length > 0 && <p className="mt-1 rounded-control border border-danger bg-danger-soft px-2 py-1 font-semibold text-danger">La somma dei gruppi non è uguale al totale in {n(nonTorna.length)} {nonTorna.length === 1 ? "giorno" : "giorni"} ({nonTorna.slice(0, 5).map(corta).join(", ")}): è un errore del sito, da segnalare.</p>}
            {gruppiPeriodo.length ? (
              <div className="mt-2 overflow-x-auto">
                <table className="table-base text-[13px] [&_td]:px-2 [&_th]:px-2" data-tabella-intera>
                  <thead><tr>
                    <ThSpiegato cosa="Il gruppo di mezzi, come nel report giornaliero del deposito.">Mezzo</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="Le rotte fatte con quel tipo di mezzo.">Rotte</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="I pacchi affidati a quelle rotte.">Pacchi</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="Pacchi ÷ rotte dello stesso gruppo.">Per rotta</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="I ritiri affidati a quelle rotte.">Ritiri</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="Ritiri ÷ rotte dello stesso gruppo.">Per rotta</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="Pacchi e ritiri ÷ rotte dello stesso gruppo.">Totale</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="Consegnati ÷ affidati del gruppo.">Consegnato</ThSpiegato>
                  </tr></thead>
                  <tbody>{gruppiPeriodo.map((x) => <tr key={x.gruppo} className={x.gruppo === "NON ABBINATO" ? "text-warn" : ""}><td>{NOME_GRUPPO[x.gruppo]}</td><td className="text-right">{n(x.rotte)}</td><td className="text-right">{n(x.affidate)}</td><td className="text-right">{n(x.affidatePerRotta, 1)}</td><td className="text-right">{n(x.ritiriAffidati)}</td><td className="text-right">{n(x.ritiriPerRotta, 1)}</td><td className="text-right">{n(x.totalePerRotta, 1)}</td><td className="text-right">{pc(x.performance)}</td></tr>)}</tbody>
                  <tfoot><tr className="font-bold"><td>Totale</td><td className="text-right">{n(tot.rotte)}</td><td className="text-right">{n(tot.affidate)}</td><td className="text-right">{n(tot.affidatePerRotta, 1)}</td><td className="text-right">{n(tot.ritiriAffidati)}</td><td className="text-right">{n(tot.ritiriPerRotta, 1)}</td><td className="text-right">{n(tot.totalePerRotta, 1)}</td><td className="text-right">{pc(tot.performance)}</td></tr></tfoot>
                </table>
              </div>
            ) : <p className="mt-1 text-ink-muted">Per questo periodo non c&apos;è un mandato da dividere.</p>}
            {nonAbbinate > 0 && <p className="mt-2 text-ink-muted"><b className="text-warn">{n(nonAbbinate)} rotte non abbinate</b> ({pc(tot.rotte ? nonAbbinate / tot.rotte : null)}): manca il tipo di mezzo nella scheda o la targa nel log{d.finoAl.log && conMandato[0] && conMandato[0].data < "2026-03-17" ? ", che prima del 17 marzo 2026 non c'era" : ""}. {senzaTipo.length > 0 ? <a href="#targhe" className="font-semibold text-brand underline">Vedi le {n(senzaTipo.length)} targhe senza tipo</a> : null}</p>}
            <p className="mt-1 text-xs text-ink-muted">«≠ N» accanto alle rotte = nel report del deposito i mezzi usciti di quel tipo sono N.</p>
          </div>
        )}
        <p className="mb-3 hidden text-xs text-ink-muted md:block">Passa sopra rotte, consegnato e assenze per il dettaglio.</p>
        {haAnnoPrima && <p id="anno-prima" className="mb-3 rounded-control border border-line bg-surface px-3 py-2 text-sm"><b>In piccolo, sotto ogni numero, la differenza sull&apos;anno prima</b>: stessa settimana e stesso giorno della settimana, non la stessa data. «n.d.» = un anno prima quel giorno il deposito non ha lavorato.</p>}

        <div className="relative hidden overflow-x-auto md:block">
          <table className="table-base text-[13px] [&_td]:px-1.5 [&_th]:px-1.5 [&_th]:normal-case [&_th]:tracking-normal" data-tabella="larga" data-tabella-intera>
            <thead><tr>
              <ThSpiegato cosa="La settimana dell'anno (ISO): il 2026 ne ha 53.">Sett.</ThSpiegato>
              <ThSpiegato cosa="Il giorno di lavoro, quello scritto dentro il mandato, con il giorno della settimana.">Giorno</ThSpiegato>
              <ThSpiegato className="text-right" cosa="I pacchi che GLS aveva previsto per quel giorno; sotto, di quanto quelli affidati sono stati di più o di meno." come="(Affidati − previsti) ÷ previsti. Zero previsti = deposito chiuso." da="Il file delle previsioni di GLS.">Previsti</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Le rotte uscite." come="Palmari della nostra società (codici 91 e 94) con la giornata, anche mezza; fuori le motrici di terzi 770, 775 e 780. Dal 1° gennaio 2027 fuori anche i dedicati ai clienti (900 e 950), perché li fa un camion già uscito: nel 2026 contavano, circa 30 rotte al mese. Sabato 1° agosto 2026 ha i volumi di Engineer: 14 rotte e 713 pacchi. Nel mandato sono 10 e 356." da="Il mandato di GLS. Passandoci sopra: i giri scritti a mano nel report e i palmari del log, per confronto.">Rotte</ThSpiegato>
              <ThSpiegato className="text-right" cosa="I pacchi affidati in consegna quel giorno." come="Somma di tutte le righe del mandato del giorno." da="Il mandato di GLS.">Pacchi</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Quanti pacchi per rotta, in media." come="Pacchi affidati ÷ rotte.">Per rotta</ThSpiegato>
              <ThSpiegato className="text-right" cosa="I ritiri affidati quel giorno." come="Ritiri fatti + ritiri non fatti." da="Il mandato di GLS.">Ritiri</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Quanti ritiri per rotta, in media." come="Ritiri affidati ÷ rotte.">Per rotta</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Il carico di una rotta: pacchi e ritiri insieme." come="(Pacchi affidati + ritiri affidati) ÷ rotte.">Totale</ThSpiegato>
              <ThSpiegato className="text-right" cosa="I pacchi rimasti in magazzino, sul palmare 9002." come="Com'è scritto nel report. Vuoto = non compilato, non zero." da="Il report giornaliero del deposito.">Fermi (9002)</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Quanto è stato consegnato, con il semaforo." come="Consegnati (anche al GLS Point) ÷ affidati. Giallo e rosso dallo storico dell'ultimo anno: sotto il valore del 30% e del 10% dei giorni." da="Il mandato di GLS.">Consegnato</ThSpiegato>
              <ThSpiegato className="text-right" cosa="La media degli ultimi cinque giorni e se sta salendo o scendendo." come="Ultimi cinque giorni di lavoro (lunedì–venerdì, niente scioperi), somma ÷ somma. La freccia confronta con i cinque giorni prima: stabile entro mezzo punto.">Media 5 giorni</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Il consegnato che mi aspetto, per oggi e per i prossimi giorni che hanno le previsioni di GLS." come="La media degli ultimi cinque giorni di lavoro già noti. Il «±» è di quanto questa previsione ha sbagliato in media nell'ultimo anno.">Previsione</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Malattie · ferie · permessi (· altro) degli autisti quel giorno." come="Come sono scritti nel report. Passandoci sopra: ogni voce in % sull'organico del giorno, e i presenti. «Altro» comprende anche cose che non sono assenze (affiancamenti)." da="Il report giornaliero del deposito.">Assenze</ThSpiegato>
            </tr></thead>
            <tbody>
              {blocchi.map((b) => [...b.giorni.flatMap((g) => [<Riga key={g.data} g={g} />, diviso ? <RigheGruppi key={`${g.data}-m`} g={g} /> : null]), !week && b.tot.giorniConMandato > 0 ? <RigaTotale key={b.w} t={b.tot} nome={`Settimana ${Number(b.w.slice(6))}`} classe="bg-surface font-semibold" c={confrontoPeriodo(b.tot, d.righe.filter((g) => chiaveWeek(g.data) === settimanaAnnoPrima(b.w)))} /> : null])}
              {!giorni.length && <tr><td colSpan={14} className="py-6 text-center text-ink-muted">Per questo periodo non c&apos;è ancora niente.</td></tr>}
            </tbody>
            <tfoot><RigaTotale t={tot} nome="Totale" classe="font-bold" c={totPrima} /></tfoot>
          </table>
        </div>

        <div className="md:hidden">
          <ul className="flex flex-col gap-2">{giorni.slice(0, PRIME).map((g) => <Scheda key={g.data} g={g} />)}</ul>
          {giorni.length > PRIME && (
            <details className="mt-2">
              <summary className="btn-secondary cursor-pointer text-sm">Mostra gli altri {n(giorni.length - PRIME)} giorni</summary>
              <ul className="mt-2 flex flex-col gap-2">{giorni.slice(PRIME).map((g) => <Scheda key={g.data} g={g} />)}</ul>
            </details>
          )}
          {!giorni.length && <p className="text-sm text-ink-muted">Per questo periodo non c&apos;è ancora niente.</p>}
          <p className="mt-3 rounded-control border border-line p-3 text-sm"><b>Totale</b> · {n(tot.giorniOperativi)} giorni di lavoro: {tot.giorniConMandato ? n(tot.rotte) : "—"} rotte, {tot.giorniConMandato ? n(tot.affidate) : "—"} pacchi, {tot.giorniConMandato ? n(tot.ritiriAffidati) : "—"} ritiri; consegnato {pc(tot.performance)}; {n(tot.totalePerRotta, 1)} per rotta.</p>
        </div>
      </section>

      {diviso && senzaTipo.length > 0 && (
        <Esplodi id="targhe" titolo="Targhe senza il tipo di mezzo" riassunto={<>{n(senzaTipo.length)} targhe, {n(senzaTipo.reduce((t, x) => t + x.giornate, 0))} giornate: le loro rotte sono in «Non abbinato».</>}>
          <p className="mb-2 text-sm text-ink-muted">{user.superAdmin ? "Tocca la targa e scegli il tipo nella scheda del mezzo: le rotte passano da sole nel gruppo giusto." : "Il tipo lo mette il titolare nella scheda del mezzo: scrivigli quale è in «Richieste modifica»."}<Guida cosa="Le targhe che nel log giornaliero di GLS sono uscite con un palmare e che non hanno il tipo di mezzo." da="Il log giornaliero di GLS e le schede dei mezzi del sito." come="Una riga per targa, con quante giornate (palmare e giorno) ha fatto nel periodo e l'ultima volta che è uscita." perche="Il tipo non si indovina dal modello quando lo stesso modello esiste furgone e cassonato (Daily, Transit, Master): lo deve dire chi conosce il mezzo." /></p>
          <table className="table-base text-sm" data-tabella-intera>
            <thead><tr><ThSpiegato cosa="La targa scritta nel log.">Targa</ThSpiegato><ThSpiegato cosa="Il modello nella scheda del sito, se la scheda c'è.">Modello</ThSpiegato><ThSpiegato className="text-right" cosa="Quante giornate (un palmare in un giorno) ha fatto nel periodo.">Giornate</ThSpiegato><ThSpiegato cosa="L'ultimo giorno in cui è uscita nel periodo.">Ultima uscita</ThSpiegato></tr></thead>
            <tbody>{senzaTipo.map((x) => <tr key={x.targa}><td className="font-mono">{x.id && user.superAdmin ? <Link href={`/vehicles/${x.id}`} className="text-brand underline">{x.targa}</Link> : x.targa}</td><td>{x.modello ?? <span className="text-ink-muted">non c&apos;è tra i mezzi del sito</span>}</td><td className="text-right">{n(x.giornate)}</td><td>{lunga(x.ultima)}</td></tr>)}</tbody>
            <tfoot><tr className="font-bold"><td>Totale</td><td>{n(senzaTipo.length)} targhe</td><td className="text-right">{n(senzaTipo.reduce((t, x) => t + x.giornate, 0))}</td><td></td></tr></tfoot>
          </table>
        </Esplodi>
      )}

      <Esplodi id="mesi" titolo={`Mese per mese, ${anno}`} riassunto={<>{n(totAnno.rotte)} rotte in {n(totAnno.giorniOperativi)} giorni di lavoro, consegnato {pc(totAnno.performance)}.</>}>
        <p className="mb-2 text-sm text-ink-muted">Solo i mesi che hanno il mandato.<Guida cosa="Per ogni mese: rotte, giorni di lavoro, pacchi affidati e consegnato." da="I mandati di GLS caricati." come="Giorno di lavoro = giorno con almeno una rotta; i sabati lavorati contano. Il consegnato del mese è somma dei consegnati diviso somma degli affidati." perche="Per confrontarla con il conto delle rotte fatto a mano." /></p>
        <table className="table-base text-sm" data-tabella-intera>
          <thead><tr>
            <ThSpiegato cosa="Il mese; toccandolo si apre giorno per giorno.">Mese</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Le rotte uscite nel mese." come="Stessa regola della tabella dei giorni.">Rotte</ThSpiegato>
            <ThSpiegato className="text-right" cosa="I giorni con almeno una rotta.">Giorni di lavoro</ThSpiegato>
            <ThSpiegato className="text-right" cosa="I pacchi affidati nel mese.">Pacchi affidati</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Consegnati ÷ affidati del mese.">Consegnato</ThSpiegato>
          </tr></thead>
          <tbody>{mesiAnno.map((m) => <tr key={m.mese} className={m.mese === mese ? "font-semibold" : ""}><td><Link href={href(m.mese)} className="text-brand underline">{etichettaMese(m.mese)}</Link></td><td className="text-right">{n(m.rotte)}</td><td className="text-right">{n(m.giorniOperativi)}</td><td className="text-right">{n(m.affidate)}</td><td className="text-right">{pc(m.performance)}</td></tr>)}</tbody>
          <tfoot><tr className="font-bold"><td>Totale</td><td className="text-right">{n(totAnno.rotte)}</td><td className="text-right">{n(totAnno.giorniOperativi)}</td><td className="text-right">{n(totAnno.affidate)}</td><td className="text-right">{pc(totAnno.performance)}</td></tr></tfoot>
        </table>
      </Esplodi>

      {/* buste e assenze di GLS stanno in Persone, dietro la scelta del cliente: da qui ci si arriva già su GLS */}
      {user.superAdmin && <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-ink-muted">Le persone di GLS:</span>
        <Link href="/personale-buste?cliente=gls" className="btn-secondary">Buste degli autisti</Link>
        <Link href="/personale-assenze?cliente=gls" className="btn-secondary">Assenze degli autisti</Link>
      </div>}
    </div>
  );
}
