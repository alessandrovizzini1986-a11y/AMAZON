"use client";

import { Aggiornato } from "@/components/Aggiornato";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type ExcelJS from "exceljs";
import { Dropzone } from "@/components/Dropzone";
import { Aiuto } from "@/components/Aiuto";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Esplodi } from "@/components/Esplodi";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";
import { BarrePezzi } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { fogliDelFile, matriceFoglio } from "@/lib/fatture/xlsxStream";
import { scarica } from "@/lib/presenze/excelUtil";
import { avvisa } from "@/lib/avvisi";
import { erroreLeggendo, erroreSalvando } from "@/lib/erroreClient";
import { abbina, ETICHETTA_SITUAZIONE, SITUAZIONI, leggiWind, rangoFoglio, righeLocali, type RigaLocale, type Situazione } from "@/domain/telefoni/censimento";
import { elencoCompleto, impostaSituazione, mostraCodici, salvaCensimento } from "./actions";
import { conSituazione, RIGHE_SUBITO, STATIONS, type Riepilogo, type RigaStation, type SimVista, type TelVista } from "./riepilogo";
import { sintesiTelefoni } from "./sintesi";

const PROV = { tutte: "Tutte", wind: "Tutte quelle che paghiamo a Wind", abbinate: "Le paghiamo e sappiamo dove sono", soloWind: "Le paghiamo ma non sappiamo dove sono", soloCens: "Le abbiamo ma non le paghiamo a Wind" } as const;
type Prov = keyof typeof PROV;
const it = (d: string | null) => (d ? d.split("-").reverse().join("/") : "—");
const BADGE: Record<Situazione, string> = { ASSEGNATO: "badge-ok", ROTAZIONE: "badge-ok", SCORTA: "badge-neutral", ATTIVO: "badge-neutral", DISMESSO: "badge-warn" };
const SIT_FILTRO = { attivi: "Solo attivi", dismessi: "Solo dismessi", tutti: "Tutti", ...ETICHETTA_SITUAZIONE } as const;

type Apri = (o: { scheda: "sim" | "tel"; st?: string; prov?: Prov; sit?: keyof typeof SIT_FILTRO }) => void;

/**
 * Apre una sezione chiusa e la porta in vista. Dal DOM e non con lo stato: una sezione chiusa a mano deve potersi riaprire.
 * I collegamenti dentro la pagina la usano senza scrivere l'ancora nell'indirizzo: con l'ancora `TabelleMobile` riaprirebbe
 * la sezione (e ci tornerebbe sopra) a ogni cambio dell'elenco, anche dopo che l'utente l'ha chiusa.
 */
const apriSezione = (id: string) => setTimeout(() => {
  const el = document.getElementById(id);
  if (el instanceof HTMLDetailsElement) el.open = true;
  el?.scrollIntoView({ behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}, 0);

const DA_FILE = "Il file di Wind e i file delle station, caricati in fondo a questa pagina.";
const num = (x: number) => x.toLocaleString("it-IT", { useGrouping: "always" });
/** I pezzi delle barre per station, nell'ordine di `sintesiTelefoni`. Il testo non prende mai il colore della serie. */
const SERIE_SITUAZIONE = [{ nome: "Assegnati", colore: COLORI.blu }, { nome: "A rotazione", colore: COLORI.acqua }, { nome: "Di scorta", colore: COLORI.giallo }, { nome: "Stato non indicato", colore: COLORI.grigio }];

/** Telefoni e SIM attivi per station: totale, assegnati, a rotazione, scorta, stato non indicato. Sta dentro la sezione che si apre. */
function TabellaStation({ righe, apri }: { righe: RigaStation[]; apri: Apri }) {
  const tot = (k: keyof (typeof righe)[number]) => righe.reduce((a, r) => a + (r[k] as number), 0);
  // ogni numero apre l'elenco con station e situazione già scelte
  const cella = (v: number, o: Parameters<Apri>[0]) => (v ? <button type="button" className="text-brand hover:underline" onClick={() => apri(o)}>{v.toLocaleString("it-IT", { useGrouping: "always" })}</button> : "—");
  return (
    <>
      <h3 className="mb-1 font-semibold">Station per station<Guida cosa="Quanti telefoni e quante SIM ha ogni station, e come sono usati." da={DA_FILE} come="Attivi = tutto tranne i dismessi (rotti, restituiti, spediti, smarriti, da cessare). Come sono usati lo dicono i file delle station; quello che per Wind è attivo non conta come dismesso. Le correzioni fatte a mano vincono." perche="Per sapere cosa ha davvero ogni station. Ogni numero apre il suo elenco." /></h3>
      <p className="mb-3 text-xs text-ink-muted">Ogni numero apre il suo elenco.</p>
      <div className="overflow-x-auto">
        <table className="table-base text-sm">
          <thead><tr>
            <ThSpiegato cosa="La station scritta nei file delle station. «senza station» = nessun file dice dov'è.">Station</ThSpiegato>
            <ThSpiegato className="text-right" cosa="I telefoni in uso o pronti all'uso." come="Tutti tranne i dismessi: assegnati + a rotazione + scorta + stato non indicato.">Telefoni attivi</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Telefoni dati a una persona precisa." da="Stato, note e assegnatario dei file delle station.">Assegnati</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Telefoni che girano tra più persone della station." da="Stato e note dei file delle station.">A rotazione</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Telefoni funzionanti tenuti di riserva." da="Stato e note dei file delle station.">Scorta</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Telefoni attivi di cui i file non dicono né lo stato né a chi sono." come="Da chiedere alla station.">Stato non indicato</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Telefoni rotti, restituiti, spediti, smarriti o da cessare." come="Non contano tra gli attivi. Se per Wind il noleggio è ancora attivo, il telefono non conta come dismesso.">Dismessi</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Le SIM della station non dismesse." come="Tutte tranne le dismesse; una linea attiva per Wind non conta come dismessa.">SIM attive</ThSpiegato>
          </tr></thead>
          <tbody>
            {righe.map((r) => <tr key={r.s}><td className="font-semibold">{r.s === "?" ? "senza station" : r.s}</td><td className="text-right font-mono font-semibold">{cella(r.att, { scheda: "tel", st: r.s, sit: "attivi" })}</td><td className="text-right font-mono">{cella(r.ass, { scheda: "tel", st: r.s, sit: "ASSEGNATO" })}</td><td className="text-right font-mono">{cella(r.rot, { scheda: "tel", st: r.s, sit: "ROTAZIONE" })}</td><td className="text-right font-mono">{cella(r.sco, { scheda: "tel", st: r.s, sit: "SCORTA" })}</td><td className="text-right font-mono text-ink-muted">{cella(r.nd, { scheda: "tel", st: r.s, sit: "ATTIVO" })}</td><td className="text-right font-mono text-ink-muted">{cella(r.dis, { scheda: "tel", st: r.s, sit: "dismessi" })}</td><td className="text-right font-mono">{cella(r.sim, { scheda: "sim", st: r.s, sit: "attivi" })}</td></tr>)}
            <tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{cella(tot("att"), { scheda: "tel", sit: "attivi" })}</td><td className="text-right font-mono">{cella(tot("ass"), { scheda: "tel", sit: "ASSEGNATO" })}</td><td className="text-right font-mono">{cella(tot("rot"), { scheda: "tel", sit: "ROTAZIONE" })}</td><td className="text-right font-mono">{cella(tot("sco"), { scheda: "tel", sit: "SCORTA" })}</td><td className="text-right font-mono">{cella(tot("nd"), { scheda: "tel", sit: "ATTIVO" })}</td><td className="text-right font-mono">{cella(tot("dis"), { scheda: "tel", sit: "dismessi" })}</td><td className="text-right font-mono">{cella(tot("sim"), { scheda: "sim", sit: "attivi" })}</td></tr>
          </tbody>
        </table>
      </div>
    </>
  );
}

/**
 * Un numero di sintesi in testa alla pagina: il numero è un pulsante che apre l'elenco già filtrato.
 * `valore` null = il dato non c'è (nessun file caricato): si scrive «—», mai zero.
 */
function Kpi({ titolo, valore, nota, tono = "", guida, vai }: { titolo: string; valore: number | null; nota: React.ReactNode; tono?: string; guida: { cosa: string; come: string; perche: string }; vai: () => void }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-control border border-line bg-surface p-3 md:p-4">
      <span className="text-sm text-ink-muted">{titolo}<Guida cosa={guida.cosa} da={DA_FILE} come={guida.come} perche={guida.perche} /></span>
      {valore === null
        ? <span className="text-[22px] font-semibold leading-tight text-ink-faint md:text-[32px]">—</span>
        : <button type="button" onClick={vai} aria-label={`${titolo}: ${num(valore)}. Apri l'elenco`} className={`inline-flex min-h-[44px] items-center self-start whitespace-nowrap text-left text-[22px] font-semibold leading-tight tracking-tight tabular-nums hover:underline md:text-[32px] ${tono}`}>{num(valore)}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></button>}
      <span className="text-xs text-ink-muted">{nota}</span>
    </div>
  );
}

function Codici({ numero }: { numero: string }) {
  const [c, setC] = useState<{ pin: string | null; puk: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  if (c) return <span className="whitespace-nowrap font-mono text-xs">PIN {c.pin ?? "—"} · PUK {c.puk ?? "—"}</span>;
  return <button type="button" className="btn-secondary px-2 py-1 text-xs" disabled={busy} onClick={async () => { setBusy(true); try { setC(await mostraCodici(numero)); } catch { avvisa("Non riesco a leggerlo adesso: riprova.", { tipo: "errore" }); } finally { setBusy(false); } }}>Mostra PIN e PUK</button>;
}

/** Situazione: badge; chi può caricare i file la corregge a mano (resta anche dopo un nuovo caricamento). */
function CellaSituazione({ tipo, chiave, sit, auto, manuale, puo }: { tipo: "SIM" | "TEL"; chiave: string; sit: Situazione; auto: Situazione; manuale: Situazione | null; puo: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const badge = <span className={BADGE[sit]} title={manuale ? `Corretta a mano (nei file è: ${ETICHETTA_SITUAZIONE[auto]})` : "Letta dai file delle station"}>{ETICHETTA_SITUAZIONE[sit]}{manuale ? " ✎" : ""}</span>;
  if (!puo) return badge;
  return (
    <div className="flex flex-col gap-1">
      {badge}
      <select aria-label="Correggi come è usato" className="input h-8 w-40 px-1 py-0 text-xs" disabled={busy} value={manuale ?? ""}
        onChange={async (e) => { setBusy(true); try { await impostaSituazione({ tipo, chiave, situazione: (e.target.value || null) as Situazione | null }); router.refresh(); } catch (x) { avvisa(erroreSalvando(x), { tipo: "errore" }); } finally { setBusy(false); } }}>
        <option value="">Dai file ({ETICHETTA_SITUAZIONE[auto]})</option>
        {SITUAZIONI.map((s) => <option key={s} value={s}>{ETICHETTA_SITUAZIONE[s]}</option>)}
      </select>
    </div>
  );
}

type Elenco = { sim: SimVista[]; telefoni: TelVista[] };

export function TelefoniClient({ subito, riepilogo: R, aggiornatoIl, puoCaricare, puoCodici, cercato = "" }: { subito: Elenco; riepilogo: Riepilogo; aggiornatoIl: string | null; puoCaricare: boolean; puoCodici: boolean; /** dalla ricerca del sito (?q=numero): l'elenco si apre già filtrato */ cercato?: string }) {
  const router = useRouter();
  const S = useMemo(() => sintesiTelefoni(R), [R]);
  // All'apertura arrivano i numeri già contati sul server e le prime righe. L'elenco completo si carica
  // una volta sola, appena serve: un filtro, la ricerca, "Mostra altre" o l'Excel lavorano sempre su tutto.
  const [tutto, setTutto] = useState<Elenco | null>(null);
  const [erroreElenco, setErroreElenco] = useState(false);
  const inCorso = useRef<Promise<Elenco> | null>(null);
  const caricaTutto = useCallback((): Promise<Elenco> => {
    if (!inCorso.current) {
      setErroreElenco(false);
      const p: Promise<Elenco> = elencoCompleto().then((x) => { setTutto(x); return x; }).finally(() => { if (inCorso.current === p) inCorso.current = null; });
      inCorso.current = p;
    }
    return inCorso.current;
  }, []);
  // dopo una correzione o un nuovo caricamento il server rimanda le prime righe: se l'elenco completo è aperto, si rilegge
  const completo = useRef(false); completo.current = tutto !== null;
  useEffect(() => { if (completo.current) caricaTutto().catch(() => setErroreElenco(true)); }, [subito, caricaTutto]);

  const sim = useMemo(() => (tutto?.sim ?? subito.sim).map(conSituazione), [tutto, subito]);
  const telefoni = useMemo(() => (tutto?.telefoni ?? subito.telefoni).map(conSituazione), [tutto, subito]);
  const [sitF, setSitF] = useState<keyof typeof SIT_FILTRO>(cercato ? "tutti" : "attivi");
  const okSit = (x: Situazione) => sitF === "tutti" || (sitF === "attivi" ? x !== "DISMESSO" : sitF === "dismessi" ? x === "DISMESSO" : x === sitF);
  const [scheda, setScheda] = useState<"sim" | "tel">("sim");
  const [st, setSt] = useState(""); const [prov, setProv] = useState<Prov>("tutte"); const [stato, setStato] = useState(""); const [q, setQ] = useState(cercato); const [n, setN] = useState(RIGHE_SUBITO);
  // l'elenco sta in una sezione che si apre: chi arriva da un numero o dalla ricerca la trova aperta e in vista
  const mostraElenco = () => apriSezione("elenco-telefoni");
  // dalla ricerca del sito (?q=numero, anche quando si è già su questa pagina): tutte le situazioni, scheda SIM, elenco aperto
  useEffect(() => {
    if (!cercato) return;
    setQ(cercato); setSitF("tutti"); setScheda("sim"); setSt(""); setProv("tutte"); setStato(""); setN(RIGHE_SUBITO); mostraElenco();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cercato]);
  const prov_ = (inWind: boolean, censita: boolean) => prov === "tutte" || (prov === "wind" && inWind) || (prov === "abbinate" && inWind && censita) || (prov === "soloWind" && inWind && !censita) || (prov === "soloCens" && !inWind);
  const cerca = (xs: (string | null)[]) => !q.trim() || xs.some((v) => v?.toLowerCase().includes(q.trim().toLowerCase()));
  const filtraSim = (xs: typeof sim) => xs.filter((x) => okSit(x.sit) && (!st || (st === "?" ? !x.station : x.station === st)) && prov_(x.inWind, !!x.fonti) && (!stato || (x.stato ?? "—") === stato) && cerca([x.numero, x.iccid, x.tag, x.assegnatario, x.imei, x.note]));
  const filtraTel = (xs: typeof telefoni) => xs.filter((x) => okSit(x.sit) && (!st || (st === "?" ? !x.station : x.station === st)) && prov_(x.inWind, !!x.fonti) && (!stato || (x.stato ?? "—") === stato) && cerca([x.imei, x.tag, x.modello, x.assegnatario, x.numero, x.note]));
  const simF = useMemo(() => filtraSim(sim), [sim, st, prov, stato, q, sitF]); // eslint-disable-line react-hooks/exhaustive-deps
  const telF = useMemo(() => filtraTel(telefoni), [telefoni, st, prov, stato, q, sitF]); // eslint-disable-line react-hooks/exhaustive-deps
  const stati = scheda === "tel" ? R.statiTel : R.statiSim;
  // dal numero all'elenco: scheda e filtri già impostati, poi scorre all'elenco
  const apri: Apri = (o) => {
    setScheda(o.scheda); setSt(o.st ?? ""); setProv(o.prov ?? "tutte"); setSitF(o.sit ?? "attivi"); setStato(""); setQ(""); setN(RIGHE_SUBITO);
    mostraElenco();
  };
  // con i filtri di partenza e le prime righe bastano i dati arrivati con la pagina; per tutto il resto serve l'elenco completo
  const bastaSubito = sitF === "attivi" && !st && prov === "tutte" && !stato && !q.trim() && n <= RIGHE_SUBITO;
  const serveTutto = !bastaSubito && !tutto;
  useEffect(() => { if (serveTutto) caricaTutto().catch(() => setErroreElenco(true)); }, [serveTutto, caricaTutto]);
  // quante righe passano i filtri: su tutto l'elenco, anche quando in pagina ci sono solo le prime
  const quanteSim = tutto ? simF.length : R.simAttive, quantiTel = tutto ? telF.length : R.telAttivi;
  const attesa = erroreElenco
    ? <p className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger">Non riesco a leggere l&apos;elenco adesso. <button type="button" className="font-semibold underline" onClick={() => caricaTutto().catch(() => setErroreElenco(true))}>Riprova</button></p>
    : <p className="text-sm text-ink-muted">Leggo l&apos;elenco…</p>;

  // ── carica file
  const [lavoro, setLavoro] = useState(false); const [msg, setMsg] = useState<string[]>([]); const [err, setErr] = useState<string | null>(null);
  const [anteprima, setAnteprima] = useState<{ file: string[]; esito: ReturnType<typeof abbina> } | null>(null);
  // un file letto che aspetta la conferma non deve sembrare caricato: l'anteprima viene in vista e uscire senza salvare avvisa
  const daConfermare = useDaConfermare<HTMLElement>(!!anteprima);
  const leggi = async (files: File[]) => {
    setLavoro(true); setErr(null); setAnteprima(null);
    const out: string[] = []; let wind: ReturnType<typeof leggiWind> | null = null; const locali: (RigaLocale & { rango: number })[] = [];
    for (const f of files) {
      try {
        const buf = await f.arrayBuffer(); const fogli = await fogliDelFile(buf);
        const fs = fogli.map((x) => x.trim().toLowerCase());
        if (fs.includes("mobile ricaricabile") && fs.includes("terminali")) {
          wind = leggiWind((await matriceFoglio(buf, "Mobile Ricaricabile")) as never, (await matriceFoglio(buf, "terminali")) as never);
          out.push(`${f.name}: file Wind, ${wind.sim.length} SIM e ${wind.terminali.length} telefoni`);
          continue;
        }
        let tot = 0;
        for (const s of fogli) { const r = righeLocali(f.name, s, (await matriceFoglio(buf, s)) as never); tot += r.length; locali.push(...r.map((x) => ({ ...x, rango: rangoFoglio(f.name, s) }))); }
        out.push(tot ? `${f.name}: file delle station, ${tot} righe` : `${f.name}: qui non trovo né IMEI né ICCID né numeri di telefono`);
      } catch (e) { out.push(`${f.name}: ${erroreLeggendo(e)}`); }
    }
    setMsg(out);
    if (!wind) setErr("Manca il file di Wind, quello con i fogli Mobile Ricaricabile e terminali: dice cosa paghiamo. Trascinalo insieme agli altri.");
    else setAnteprima({ file: files.map((f) => f.name), esito: abbina(wind, locali.sort((a, b) => a.rango - b.rango)) });
    setLavoro(false);
  };
  const salva = async () => {
    if (!anteprima) return;
    setLavoro(true); setErr(null);
    try {
      const r = await salvaCensimento({ file: anteprima.file, sim: anteprima.esito.sim.map((x) => ({ ...x, fonti: x.fonti.slice(0, 40) })), telefoni: anteprima.esito.telefoni.map((x) => ({ ...x, fonti: x.fonti.slice(0, 40) })) });
      setMsg([`Salvato ✓ ${r.sim} SIM e ${r.telefoni} telefoni.`]); setAnteprima(null); router.refresh(); setScheda("sim");
    } catch (e) { setErr(erroreSalvando(e)); } finally { setLavoro(false); }
  };

  const esporta = async () => {
    // l'Excel prende sempre tutte le righe che passano i filtri, non solo quelle in pagina
    let simX = simF, telX = telF;
    if (!tutto) { const t = await caricaTutto().catch(() => null); if (!t) { setErroreElenco(true); return; } simX = filtraSim(t.sim.map(conSituazione)); telX = filtraTel(t.telefoni.map(conSituazione)); }
    const wb = new (await import("exceljs")).default.Workbook();
    const foglio = (nome: string, col: string[], rows: (string | number | null)[][]) => {
      const ws = wb.addWorksheet(nome); ws.addRow(col).font = { bold: true }; rows.forEach((r) => ws.addRow(r)); ws.columns.forEach((c) => { c.width = 18; }); ws.views = [{ state: "frozen", ySplit: 1 }]; ws.autoFilter = { from: "A1", to: { row: 1, column: col.length } };
    };
    foglio("SIM", ["Numero", "Situazione", "ICCID", "Wind", "Stato Wind", "Attivazione", "Piano", "Contratto", "Station", "TAG", "Assegnatario", "Stato", "IMEI", "PIN presente", "PUK presente", "Note", "Fonti"],
      simX.map((x) => [x.numero, ETICHETTA_SITUAZIONE[x.sit], x.iccid, x.inWind ? "sì" : "no", x.statoWind, x.attivazione, x.piano, x.contratto, x.station, x.tag, x.assegnatario, x.stato, x.imei, x.haPin ? "sì" : "no", x.haPuk ? "sì" : "no", x.note, x.fonti]));
    foglio("Telefoni", ["IMEI", "Situazione", "Wind", "Stato Wind", "Attivazione", "Contratto", "Station", "TAG", "Modello", "Assegnatario", "Stato", "Numero SIM", "Note", "Fonti"],
      telX.map((x) => [x.imei, ETICHETTA_SITUAZIONE[x.sit], x.inWind ? "sì" : "no", x.statoWind, x.attivazione, x.contratto, x.station, x.tag, x.modello, x.assegnatario, x.stato, x.numero, x.note, x.fonti]));
    await scarica(wb, `Telefoni_e_SIM_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const filtri = (
    <div className="mb-3 flex flex-wrap items-end gap-3 rounded-control border border-line bg-surface p-3 text-sm">
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted max-sm:w-full">Station<select className="input h-10 w-full sm:w-32" value={st} onChange={(e) => setSt(e.target.value)}><option value="">Tutte</option>{STATIONS.map((s) => <option key={s}>{s}</option>)}<option value="?">Senza station</option></select></label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted max-sm:w-full">Le paghiamo?<select className="input h-10 w-full sm:w-72" value={prov} onChange={(e) => setProv(e.target.value as Prov)}>{Object.entries(PROV).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted max-sm:w-full">Come è usato<select className="input h-10 w-full sm:w-56" value={sitF} onChange={(e) => setSitF(e.target.value as keyof typeof SIT_FILTRO)}>{Object.entries(SIT_FILTRO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted max-sm:w-full">Scritto nel file<select className="input h-10 w-full sm:w-56" value={stato} onChange={(e) => setStato(e.target.value)}><option value="">Tutti</option>{stati.map((s) => <option key={s}>{s}</option>)}</select></label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted max-sm:w-full">Cerca<input className="input h-10 w-full sm:w-64" placeholder="numero, IMEI, etichetta, nome…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <button type="button" className="btn-secondary h-10" onClick={esporta}>Scarica questo elenco in Excel</button>
    </div>
  );
  // la ricerca in testa alla pagina: apre l'elenco già filtrato, dismessi compresi (un IMEI ha 14-16 cifre)
  const [testo, setTesto] = useState(cercato);
  const cercaSubito = (e: React.FormEvent) => {
    e.preventDefault();
    if (!testo.trim()) return;
    setScheda(/^\d{14,16}$/.test(testo.trim()) ? "tel" : "sim"); setSt(""); setProv("tutte"); setSitF("tutti"); setStato(""); setQ(testo.trim()); setN(RIGHE_SUBITO);
    mostraElenco();
  };
  const schede = (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Cosa vedere nell'elenco">
      {([["sim", `SIM (${num(R.sim)})`], ["tel", `Telefoni (${num(R.telefoni)})`]] as const).map(([k, l]) => (
        <button key={k} type="button" aria-pressed={scheda === k} className={`min-h-[44px] rounded-full border px-4 text-sm font-semibold ${scheda === k ? "border-brand bg-brand-light text-brand" : "border-line bg-surface-raised"}`} onClick={() => { setScheda(k); setStato(""); setN(RIGHE_SUBITO); }}>{l}</button>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      {!S.vuoto && (
        <form onSubmit={cercaSubito} role="search" className="flex max-w-xl gap-2">
          <input type="search" className="input h-12 min-w-0 flex-1" value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Numero, IMEI o nome di chi ce l'ha" aria-label="Cerca un telefono o una SIM" />
          <button className="btn-secondary h-12 shrink-0">Cerca</button>
        </form>
      )}
      {/* in testa: i numeri che contano e un grafico; tutto il resto si apre (titolare 18/12/2026) */}
      <section className="card p-4 md:p-5" aria-label="Telefoni e SIM in sintesi">
        <h2 className="mb-1 text-[19px] font-semibold">Quanti telefoni e quante SIM abbiamo<Guida cosa="Quanti telefoni e SIM sono attivi, quante SIM paghiamo senza sapere dove sono e quanti non hanno una station." da={DA_FILE} come="Attivi = tutto tranne i dismessi (rotti, restituiti, spediti, smarriti, da cessare)." perche="Ogni numero apre il suo elenco." /></h2>
        <p className="mb-3 text-xs text-ink-muted">Ultimo caricamento: <Aggiornato il={aggiornatoIl} prefisso="" vecchioDopo={40} />.{puoCaricare && <> Hai i file nuovi? <a className="text-brand underline" href="#carica">Caricali in fondo</a>.</>}</p>
        {S.vuoto && <p className="mb-3 rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">Manca il file di Wind: i numeri qui sotto non sono a zero, mancano. {puoCaricare ? <a className="font-semibold underline" href="#carica">Carica i file</a> : "Li carica chi gestisce telefoni e SIM."}</p>}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi vai={() => apri({ scheda: "tel", sit: "attivi" })} titolo="Telefoni attivi" valore={S.vuoto ? null : R.telAttivi}
            nota={S.vuoto ? "manca il file" : `${num(R.telWind)} a noleggio da Wind, ${num(R.telWindNonCensiti)} non sappiamo dove`}
            guida={{ cosa: "I telefoni in uso o pronti all'uso.", come: "Tutti tranne i dismessi. Se per Wind è attivo, conta come attivo.", perche: "Per sapere quanti telefoni abbiamo davvero." }} />
          <Kpi vai={() => apri({ scheda: "sim", sit: "attivi" })} titolo="SIM attive" valore={S.vuoto ? null : R.simAttive}
            nota={S.vuoto ? "manca il file" : `altre ${num(S.simDismesse)} sono dismesse`}
            guida={{ cosa: "Le SIM in uso o pronte all'uso.", come: "Tutte tranne le dismesse. Se per Wind è attiva, conta come attiva.", perche: "Per sapere quante SIM abbiamo davvero in giro." }} />
          <Kpi vai={() => apri({ scheda: "sim", prov: "soloWind", sit: "tutti" })} titolo="SIM pagate, ma non sappiamo dove" valore={S.vuoto ? null : R.simWindNonCensite} tono={R.simWindNonCensite > 0 ? "text-warn" : ""}
            nota={S.vuoto ? "manca il file" : R.simWindNonCensite > 0 ? "da cercare, o da chiudere" : "✓ ogni SIM che paghiamo è nel file di una station"}
            guida={{ cosa: "SIM che paghiamo ma che nessuna station ha nel suo file.", come: "SIM del file Wind non trovate in nessun file delle station.", perche: "Ognuna è un costo senza padrone." }} />
          <Kpi vai={() => apri({ scheda: S.senzaStation.telefoni >= S.senzaStation.sim ? "tel" : "sim", st: "?", sit: "attivi" })} titolo="Attivi senza station" valore={S.vuoto ? null : S.senzaStation.telefoni + S.senzaStation.sim} tono={S.senzaStation.telefoni + S.senzaStation.sim > 0 ? "text-warn" : ""}
            nota={S.vuoto ? "manca il file" : S.senzaStation.telefoni + S.senzaStation.sim === 0 ? "✓ hanno tutti una station" : <><button type="button" className="font-semibold text-brand hover:underline" onClick={() => apri({ scheda: "tel", st: "?", sit: "attivi" })}>{num(S.senzaStation.telefoni)} telefoni</button> e <button type="button" className="font-semibold text-brand hover:underline" onClick={() => apri({ scheda: "sim", st: "?", sit: "attivi" })}>{num(S.senzaStation.sim)} SIM</button></>}
            guida={{ cosa: "Telefoni e SIM attivi che nessun file mette in una station.", come: "Telefoni più SIM: sotto ci sono i due conti separati.", perche: "Senza station non ha nessuno che ne risponde." }} />
        </div>
        {!S.vuoto && (
          <p className="mt-3 text-sm text-ink-muted">
            SIM che paghiamo a Wind: <button type="button" className="font-semibold text-brand hover:underline" onClick={() => apri({ scheda: "sim", prov: "wind", sit: "tutti" })}>{num(R.simWind)}</button> di {num(R.simWindCensite)} sappiamo dove sono. È il numero da ritrovare nella fattura Wind.
            {" "}PIN e PUK li abbiamo per <button type="button" className="font-semibold text-brand hover:underline" onClick={() => apri({ scheda: "sim", sit: "tutti" })}>{num(R.conPin)} e {num(R.conPuk)}</button> SIM su {num(R.sim)}.
          </p>
        )}
        {S.barre.length > 0 && (
          <figure className="m-0 mt-4">
            <figcaption className="mb-2 text-sm font-semibold">Telefoni attivi, station per station</figcaption>
            <BarrePezzi descrizione="Telefoni attivi per station, divisi per situazione: assegnati, a rotazione, di scorta, stato non indicato." serie={SERIE_SITUAZIONE}
              righe={S.barre.map((b) => ({ nome: b.station, parti: b.parti, dopo: `${num(b.sim)} SIM` }))} />
            <p className="mt-2 text-xs text-ink-muted">Sotto ogni station, le sue SIM attive. <a className="text-brand underline" href="#station" onClick={(e) => { e.preventDefault(); apriSezione("station"); }}>Tutti i numeri</a></p>
          </figure>
        )}
      </section>

      {!S.vuoto && (
        <Esplodi id="station" titolo="Telefoni attivi per station"
          riassunto={<>{num(S.totale.attivi)} telefoni attivi, {num(S.totale.dismessi)} dismessi, {num(S.totale.sim)} SIM attive</>}>
          <TabellaStation righe={R.station} apri={apri} />
        </Esplodi>
      )}

      <Esplodi id="elenco-telefoni" aperto={!!cercato} titolo="Elenco delle SIM e dei telefoni"
        riassunto={S.vuoto ? "Manca il file di Wind." : <>{num(R.sim)} SIM e {num(R.telefoni)} telefoni, dismessi compresi</>}>
        {scheda === "sim" && <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[17px] font-semibold">{serveTutto ? "" : `${quanteSim.toLocaleString("it-IT", { useGrouping: "always" })} `}SIM<Guida cosa="Una riga per SIM. In giallo quelle che paghiamo e non sappiamo dove sono." da={DA_FILE} come="All'inizio ci sono solo le attive: per le altre cambia «Come è usato». La ricerca e l'Excel lavorano sempre su tutte." perche="Per trovare una SIM e sapere dov'è, a chi è assegnata e se la paghiamo." /></h3>
            {schede}
          </div>
          {filtri}
          {serveTutto ? attesa : <>
          {erroreElenco && attesa}
          <div className="overflow-x-auto">
          {/* l'elenco ha già il suo «Mostra altre»: non si accorcia una seconda volta */}
          <table className="table-base text-sm" data-tabella-intera>
            <thead><tr>
              <ThSpiegato cosa="Il numero di telefono della SIM.">Numero</ThSpiegato>
              <ThSpiegato cosa="Come è usata la SIM: assegnata, a rotazione, scorta, attiva senza altre indicazioni, dismessa." come="Viene da stato e note dei file delle station; una linea attiva per Wind non conta come dismessa. Con la matita (✎) è stata corretta a mano, e resta così anche dopo un nuovo caricamento.">Come è usato</ThSpiegato>
              <ThSpiegato cosa="Se la SIM è nel file Wind, cioè se la paghiamo, e in che stato è la linea per Wind." da="Il file Wind ufficiale.">Wind</ThSpiegato>
              <ThSpiegato cosa="La station che ha la SIM nel suo file." da="I file delle station.">Station</ThSpiegato>
              <ThSpiegato cosa="L'etichetta scritta sul telefono o sulla SIM dalla station." da="I file delle station.">Etichetta</ThSpiegato>
              <ThSpiegato cosa="A chi è assegnata, secondo il file della station." da="I file delle station.">A chi</ThSpiegato>
              <ThSpiegato cosa="Lo stato scritto dalla station nel suo file, così com'è." da="I file delle station.">Scritto nel file</ThSpiegato>
              <ThSpiegato cosa="Il numero di serie stampato sulla SIM.">ICCID</ThSpiegato>
              <ThSpiegato cosa="Il piano tariffario Wind e la data di attivazione della linea." da="Il file Wind ufficiale.">Piano / attivazione</ThSpiegato>
              <ThSpiegato cosa="Se conosciamo i codici della SIM. Non si vedono in tabella." come="Chi può li legge uno alla volta; ogni lettura resta scritta nel registro.">PIN / PUK</ThSpiegato>
              <ThSpiegato cosa="Le note scritte dalla station.">Note</ThSpiegato>
            </tr></thead>
            <tbody>{simF.slice(0, n).map((x) => (
              <tr key={x.numero} className={x.inWind && !x.fonti ? "bg-warn-soft" : ""}>
                <td className="font-mono">{x.numero}</td><td><CellaSituazione tipo="SIM" chiave={x.numero} sit={x.sit} auto={x.auto} manuale={x.manuale} puo={puoCaricare} /></td>
                <td>{x.inWind ? <span className={x.statoWind === "Attivo" ? "badge-ok" : "badge-warn"}>{x.statoWind}</span> : <span className="badge-neutral">no</span>}</td>
                <td>{x.station ?? "—"}</td><td className="font-mono text-xs">{x.tag ?? ""}</td><td>{x.assegnatario ?? ""}</td><td className="text-xs">{x.stato ?? ""}</td>
                <td className="font-mono text-xs">{x.iccid ?? ""}</td><td className="text-xs">{x.piano ?? ""}{x.attivazione ? ` · ${it(x.attivazione)}` : ""}</td>
                <td>{x.haPin || x.haPuk ? (puoCodici ? <Codici numero={x.numero} /> : <span className="text-xs">li abbiamo</span>) : <span className="text-xs text-ink-muted">—</span>}</td>
                <td className="max-w-[260px] text-xs" title={x.fonti}>{x.note ?? ""}</td>
              </tr>
            ))}</tbody>
          </table>
          </div>
          {quanteSim === 0 && <p className="mt-2 text-sm text-ink-muted">Nessuna SIM con questi filtri.</p>}
          {quanteSim > n && <button type="button" className="btn-secondary mt-3" onClick={() => setN(n + 500)}>Mostra altre {Math.min(500, quanteSim - n)}</button>}
          </>}
        </>}

        {scheda === "tel" && <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[17px] font-semibold">{serveTutto ? "T" : `${quantiTel.toLocaleString("it-IT", { useGrouping: "always" })} t`}elefoni<Guida cosa="Una riga per telefono. In giallo quelli che paghiamo e non sappiamo dove sono." da={DA_FILE} come="All'inizio ci sono solo gli attivi: per gli altri cambia «Come è usato». La ricerca e l'Excel lavorano sempre su tutti." perche="Per trovare un telefono e sapere dov'è, a chi è assegnato e se lo paghiamo." /></h3>
            {schede}
          </div>
          {filtri}
          {serveTutto ? attesa : <>
          {erroreElenco && attesa}
          <div className="overflow-x-auto">
          {/* l'elenco ha già il suo «Mostra altre»: non si accorcia una seconda volta */}
          <table className="table-base text-sm" data-tabella-intera>
            <thead><tr>
              <ThSpiegato cosa="Il numero di serie del telefono.">IMEI</ThSpiegato>
              <ThSpiegato cosa="Come è usato il telefono: assegnato, a rotazione, scorta, attivo senza altre indicazioni, dismesso." come="Viene da stato e note dei file delle station; un noleggio attivo per Wind non conta come dismesso. Con la matita (✎) è stata corretta a mano, e resta così anche dopo un nuovo caricamento.">Come è usato</ThSpiegato>
              <ThSpiegato cosa="Se il telefono è nel file Wind, cioè se è a noleggio da Wind, e in che stato è." da="Il file Wind ufficiale.">Wind</ThSpiegato>
              <ThSpiegato cosa="La station che ha il telefono nel suo file." da="I file delle station.">Station</ThSpiegato>
              <ThSpiegato cosa="L'etichetta scritta sul telefono dalla station." da="I file delle station.">Etichetta</ThSpiegato>
              <ThSpiegato cosa="Marca e modello del telefono.">Modello</ThSpiegato>
              <ThSpiegato cosa="A chi è assegnato, secondo il file della station." da="I file delle station.">A chi</ThSpiegato>
              <ThSpiegato cosa="Lo stato scritto dalla station nel suo file, così com'è." da="I file delle station.">Scritto nel file</ThSpiegato>
              <ThSpiegato cosa="Il numero della SIM che i file dicono essere dentro il telefono.">SIM</ThSpiegato>
              <ThSpiegato cosa="Le note scritte dalla station.">Note</ThSpiegato>
            </tr></thead>
            <tbody>{telF.slice(0, n).map((x) => (
              <tr key={x.imei} className={x.inWind && !x.fonti ? "bg-warn-soft" : ""}>
                <td className="font-mono text-xs">{x.imei}</td><td><CellaSituazione tipo="TEL" chiave={x.imei} sit={x.sit} auto={x.auto} manuale={x.manuale} puo={puoCaricare} /></td>
                <td>{x.inWind ? <span className={x.statoWind === "Attivo" ? "badge-ok" : "badge-warn"}>{x.statoWind}</span> : <span className="badge-neutral">no</span>}</td>
                <td>{x.station ?? "—"}</td><td className="font-mono text-xs">{x.tag ?? ""}</td><td>{x.modello ?? ""}</td><td>{x.assegnatario ?? ""}</td><td className="text-xs">{x.stato ?? ""}</td>
                <td className="font-mono text-xs">{x.numero ?? ""}</td><td className="max-w-[260px] text-xs" title={x.fonti}>{x.note ?? ""}</td>
              </tr>
            ))}</tbody>
          </table>
          </div>
          {quantiTel === 0 && <p className="mt-2 text-sm text-ink-muted">Nessun telefono con questi filtri.</p>}
          {quantiTel > n && <button type="button" className="btn-secondary mt-3" onClick={() => setN(n + 500)}>Mostra altri {Math.min(500, quantiTel - n)}</button>}
          </>}
        </>}
      </Esplodi>

      {/* il caricamento sta in fondo, in una riga: non è il motivo per cui si apre la pagina */}
      {puoCaricare && (
        <div id="carica" className="flex scroll-mt-28 flex-col gap-3">
          <Dropzone compatta condividi={false} titolo="File Wind e file delle station" tipi={["wind"]} multiple accept=".xlsx,.xlsm" lavoro={lavoro} onFiles={leggi} aiuto="telefoni.file"
            testo={<>Trascina insieme il <b>file di Wind</b> del mese e quelli delle station (<b>&lt;DS&gt;_GESTIONE_BYOD</b>, QUERY_BYOD, planning_DEVICE). Se uno ha la password, prima salvalo senza.</>} />
          {msg.length > 0 && <ul className="text-sm text-ink-muted">{msg.map((m) => <li key={m}>{m}</li>)}</ul>}
          {err && <p className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger">{err}</p>}
          {anteprima && (
            <section ref={daConfermare} tabIndex={-1} className="card scroll-mt-24 border-2 border-warn p-4 outline-none md:p-5">
              <NonAncoraSalvato bottone="Salva il nuovo elenco" piu={anteprima.file.length > 1} />
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button type="button" className="btn-primary" disabled={lavoro} onClick={salva}>{lavoro ? "Salvo…" : "Salva il nuovo elenco"}</button>
                <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => { setAnteprima(null); setMsg([]); }}>Annulla</button>
                <Aiuto k="telefoni.salva" />
              </div>
              <h2 className="mb-2 mt-4 text-[19px] font-semibold">Cosa c&apos;è nei file<Guida cosa="Le SIM e i telefoni letti nei file, prima di salvarli." da="I file che hai appena trascinato." come="Ogni SIM e ogni telefono di Wind si cerca nei file delle station." perche="Per guardare i numeri prima di sostituire l'elenco." /></h2>
              <table className="table-base text-sm" data-tabella-intera><tbody>
                <tr><td>SIM nel file Wind</td><td className="text-right font-mono">{anteprima.esito.riepilogo.simWind}</td><td className="text-xs text-ink-muted">{anteprima.esito.riepilogo.simWindTrovate} trovate nei file delle station, {anteprima.esito.riepilogo.simWindSenzaCensimento} no</td></tr>
                <tr><td>SIM solo nei file delle station</td><td className="text-right font-mono">{anteprima.esito.riepilogo.simSoloCensimento}</td><td className="text-xs text-ink-muted">non le paghiamo a Wind: chiuse, restituite o di altri contratti</td></tr>
                <tr><td>Telefoni nel file Wind</td><td className="text-right font-mono">{anteprima.esito.riepilogo.telWind}</td><td className="text-xs text-ink-muted">{anteprima.esito.riepilogo.telWindTrovati} trovati nei file delle station, {anteprima.esito.riepilogo.telWindSenzaCensimento} no</td></tr>
                <tr><td>Telefoni solo nei file delle station</td><td className="text-right font-mono">{anteprima.esito.riepilogo.telSoloCensimento}</td><td className="text-xs text-ink-muted">di proprietà, di altri noleggi o restituiti</td></tr>
                <tr><td>SIM con PIN / PUK</td><td className="text-right font-mono">{anteprima.esito.riepilogo.simConPin} / {anteprima.esito.riepilogo.simConPuk}</td><td /></tr>
              </tbody></table>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
