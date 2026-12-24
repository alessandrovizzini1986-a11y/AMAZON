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
import { abbina, ETICHETTA_SITUAZIONE, SITUAZIONI, leggiWind, rangoFoglio, righeLocali, type RigaLocale, type Situazione } from "@/domain/telefoni/censimento";
import { elencoCompleto, impostaSituazione, mostraCodici, salvaCensimento } from "./actions";
import { conSituazione, RIGHE_SUBITO, STATIONS, type Riepilogo, type RigaStation, type SimVista, type TelVista } from "./riepilogo";
import { sintesiTelefoni } from "./sintesi";

const PROV = { tutte: "Tutte", wind: "Wind: tutte quelle a canone", abbinate: "Wind e file delle station", soloWind: "Solo Wind: paghiamo, non sono nei file delle station", soloCens: "Solo nei file delle station: non a canone Wind" } as const;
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

const DA_FILE = "Il file Wind ufficiale e i file delle station, caricati in fondo a questa pagina.";
const num = (x: number) => x.toLocaleString("it-IT");
/** I pezzi delle barre per station, nell'ordine di `sintesiTelefoni`. Il testo non prende mai il colore della serie. */
const SERIE_SITUAZIONE = [{ nome: "Assegnati", colore: COLORI.blu }, { nome: "A rotazione", colore: COLORI.acqua }, { nome: "Di scorta", colore: COLORI.giallo }, { nome: "Stato non indicato", colore: COLORI.grigio }];

/** Telefoni e SIM attivi per station: totale, assegnati, a rotazione, scorta, stato non indicato. Sta dentro la sezione che si apre. */
function TabellaStation({ righe, apri }: { righe: RigaStation[]; apri: Apri }) {
  const tot = (k: keyof (typeof righe)[number]) => righe.reduce((a, r) => a + (r[k] as number), 0);
  // ogni numero apre l'elenco con station e situazione già scelte
  const cella = (v: number, o: Parameters<Apri>[0]) => (v ? <button type="button" className="text-brand hover:underline" onClick={() => apri(o)}>{v.toLocaleString("it-IT")}</button> : "—");
  return (
    <>
      <h3 className="mb-1 font-semibold">Station per station<Guida cosa="Per ogni station: i telefoni attivi divisi per situazione (assegnati, a rotazione, scorta, stato non indicato), i dismessi e le SIM attive." da={DA_FILE} come="Attivi = tutto tranne i dismessi. La situazione viene da stato e note dei file delle station; dove lo stato manca si guarda l'assegnatario. Se per Wind la linea o il noleggio è attivo, non conta come dismesso. Le correzioni fatte a mano vincono. L'ultima riga somma tutte le station, comprese le righe senza station." perche="Per sapere quanti telefoni e quante SIM ha davvero ogni station. Ogni numero apre l'elenco già filtrato." /></h3>
      <p className="mb-3 text-xs text-ink-muted">Attivi = tutto tranne i dismessi (rotti, restituiti, spediti, smarriti, da cessare). Lo stato viene dai file delle station; dove manca si guarda l&apos;assegnatario. Ogni numero apre l&apos;elenco già filtrato; «—» vuol dire nessuno.</p>
      <div className="overflow-x-auto">
        <table className="table-base text-sm">
          <thead><tr>
            <ThSpiegato cosa="La station scritta nei file delle station. «senza station» = nessun file dice dov'è.">Station</ThSpiegato>
            <ThSpiegato className="text-right" cosa="I telefoni in uso o pronti all'uso." come="Tutti tranne i dismessi: assegnati + a rotazione + scorta + stato non indicato.">Telefoni attivi</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Telefoni dati a una persona precisa." da="Stato, note e assegnatario dei file delle station.">Assegnati</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Telefoni che girano tra più persone della station." da="Stato e note dei file delle station.">A rotazione</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Telefoni funzionanti tenuti di riserva." da="Stato e note dei file delle station.">Scorta</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Telefoni attivi di cui i file non dicono né lo stato né a chi sono assegnati." come="Non sono dismessi, ma non si sa come sono usati: da chiarire con la station.">Stato non indicato</ThSpiegato>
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
        : <button type="button" onClick={vai} aria-label={`${titolo}: ${num(valore)}. Apri l'elenco`} className={`inline-flex min-h-[44px] items-center self-start whitespace-nowrap text-left text-[22px] font-semibold leading-tight tracking-tight tabular-nums hover:underline md:text-[32px] ${tono}`}>{num(valore)}<span aria-hidden className="ml-1.5 text-sm font-semibold text-brand">→</span></button>}
      <span className="text-xs text-ink-muted">{nota}</span>
    </div>
  );
}

function Codici({ numero }: { numero: string }) {
  const [c, setC] = useState<{ pin: string | null; puk: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  if (c) return <span className="whitespace-nowrap font-mono text-xs">PIN {c.pin ?? "—"} · PUK {c.puk ?? "—"}</span>;
  return <button type="button" className="btn-secondary px-2 py-1 text-xs" disabled={busy} onClick={async () => { setBusy(true); try { setC(await mostraCodici(numero)); } finally { setBusy(false); } }}>Mostra</button>;
}

/** Situazione: badge; chi può caricare i file la corregge a mano (resta anche dopo un nuovo caricamento). */
function CellaSituazione({ tipo, chiave, sit, auto, manuale, puo }: { tipo: "SIM" | "TEL"; chiave: string; sit: Situazione; auto: Situazione; manuale: Situazione | null; puo: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const badge = <span className={BADGE[sit]} title={manuale ? `Corretta a mano (dai file sarebbe: ${ETICHETTA_SITUAZIONE[auto]})` : "Calcolata da stato e note dei file"}>{ETICHETTA_SITUAZIONE[sit]}{manuale ? " ✎" : ""}</span>;
  if (!puo) return badge;
  return (
    <div className="flex flex-col gap-1">
      {badge}
      <select aria-label="Correggi situazione" className="input h-8 w-40 px-1 py-0 text-xs" disabled={busy} value={manuale ?? ""}
        onChange={async (e) => { setBusy(true); try { await impostaSituazione({ tipo, chiave, situazione: (e.target.value || null) as Situazione | null }); router.refresh(); } finally { setBusy(false); } }}>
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
    ? <p className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger">Non riesco a leggere l&apos;elenco completo. <button type="button" className="font-semibold underline" onClick={() => caricaTutto().catch(() => setErroreElenco(true))}>Riprova</button></p>
    : <p className="text-sm text-ink-muted">Leggo l&apos;elenco completo…</p>;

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
        out.push(tot ? `${f.name}: file delle station, ${tot} righe` : `${f.name}: nessuna riga con IMEI, ICCID o numero`);
      } catch (e) { out.push(`${f.name}: ${(e as Error).message}`); }
    }
    setMsg(out);
    if (!wind) setErr("Manca il file Wind ufficiale (fogli \"Mobile Ricaricabile\" e \"terminali\"): è quello che dice cosa paghiamo.");
    else setAnteprima({ file: files.map((f) => f.name), esito: abbina(wind, locali.sort((a, b) => a.rango - b.rango)) });
    setLavoro(false);
  };
  const salva = async () => {
    if (!anteprima) return;
    setLavoro(true); setErr(null);
    try {
      const r = await salvaCensimento({ file: anteprima.file, sim: anteprima.esito.sim.map((x) => ({ ...x, fonti: x.fonti.slice(0, 40) })), telefoni: anteprima.esito.telefoni.map((x) => ({ ...x, fonti: x.fonti.slice(0, 40) })) });
      setMsg([`Salvati ${r.sim} SIM e ${r.telefoni} telefoni.`]); setAnteprima(null); router.refresh(); setScheda("sim");
    } catch (e) { setErr((e as Error).message); } finally { setLavoro(false); }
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
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted max-sm:w-full">Station<select className="input h-10 w-full sm:w-32" value={st} onChange={(e) => setSt(e.target.value)}><option value="">Tutte</option>{STATIONS.map((s) => <option key={s}>{s}</option>)}<option value="?">senza station</option></select></label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted max-sm:w-full">Provenienza<select className="input h-10 w-full sm:w-72" value={prov} onChange={(e) => setProv(e.target.value as Prov)}>{Object.entries(PROV).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted max-sm:w-full">Situazione<select className="input h-10 w-full sm:w-56" value={sitF} onChange={(e) => setSitF(e.target.value as keyof typeof SIT_FILTRO)}>{Object.entries(SIT_FILTRO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted max-sm:w-full">Stato nel file<select className="input h-10 w-full sm:w-56" value={stato} onChange={(e) => setStato(e.target.value)}><option value="">Tutti</option>{stati.map((s) => <option key={s}>{s}</option>)}</select></label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted max-sm:w-full">Cerca<input className="input h-10 w-full sm:w-64" placeholder="numero, IMEI, TAG, nome…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <button type="button" className="btn-secondary h-10" onClick={esporta}>Scarica Excel (filtrato)</button>
    </div>
  );
  const schede = (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Cosa vedere nell'elenco">
      {([["sim", `SIM (${num(R.sim)})`], ["tel", `Telefoni (${num(R.telefoni)})`]] as const).map(([k, l]) => (
        <button key={k} type="button" aria-pressed={scheda === k} className={`min-h-[44px] rounded-full border px-4 text-sm font-semibold ${scheda === k ? "border-brand bg-brand text-white" : "border-line bg-surface-raised"}`} onClick={() => { setScheda(k); setStato(""); setN(RIGHE_SUBITO); }}>{l}</button>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      {/* in testa: i numeri che contano e un grafico; tutto il resto si apre (titolare 18/12/2026) */}
      <section className="card p-4 md:p-5" aria-label="Telefoni e SIM in sintesi">
        <h2 className="mb-1 text-[19px] font-semibold">Quanti telefoni e quante SIM abbiamo<Guida cosa="I numeri che contano su telefoni e SIM: quanti sono attivi, quante SIM paghiamo senza sapere dove sono, quanti non hanno una station. Sotto, i telefoni attivi station per station." da={DA_FILE} come="Attivi = tutto tranne i dismessi (rotti, restituiti, spediti, smarriti, da cessare). Fuori dai file delle station = è nel file Wind ma nessuna station ce l'ha nel suo file. Senza station = nessun file dice in che station è. Sono gli stessi conti della tabella «Telefoni attivi per station» e dell'elenco, più sotto." perche="Per vedere subito la situazione senza aprire le tabelle: ogni numero apre l'elenco già filtrato." /></h2>
        <p className="mb-3 text-xs text-ink-muted">Ultimo caricamento: <Aggiornato il={aggiornatoIl} prefisso="" vecchioDopo={40} />.{puoCaricare && <> Hai i file nuovi? <a className="text-brand underline" href="#carica">Caricali in fondo alla pagina</a>.</>}</p>
        {S.vuoto && <p className="mb-3 rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">Non è ancora stato caricato nessun file: i numeri qui sotto mancano, non sono a zero. {puoCaricare ? <a className="font-semibold underline" href="#carica">Carica il file Wind e i file delle station</a> : "Li carica chi gestisce telefoni e SIM."}</p>}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi vai={() => apri({ scheda: "tel", sit: "attivi" })} titolo="Telefoni attivi" valore={S.vuoto ? null : R.telAttivi}
            nota={S.vuoto ? "nessun file caricato" : `${num(R.telWind)} a noleggio Wind (${num(R.telWindNonCensiti)} non sono nei file delle station) · ${num(R.telDismessi)} dismessi`}
            guida={{ cosa: "I telefoni in uso o pronti all'uso.", come: "Tutti i telefoni tranne quelli segnati come dismessi (rotti, restituiti, smarriti). Se per Wind è attivo, conta come attivo.", perche: "Per sapere quanti telefoni abbiamo davvero. Sotto vedi quanti sono a noleggio Wind e quanti dismessi. Il numero apre l'elenco dei telefoni attivi." }} />
          <Kpi vai={() => apri({ scheda: "sim", sit: "attivi" })} titolo="SIM attive" valore={S.vuoto ? null : R.simAttive}
            nota={S.vuoto ? "nessun file caricato" : `su ${num(R.sim)} SIM in elenco · ${num(S.simDismesse)} dismesse`}
            guida={{ cosa: "Le SIM in uso o pronte all'uso.", come: "Tutte le SIM tranne quelle segnate come dismesse. Se per Wind la linea è attiva, non conta come dismessa. Le correzioni fatte a mano vincono.", perche: "Per sapere quante SIM abbiamo davvero in giro. Il numero apre l'elenco delle SIM attive." }} />
          <Kpi vai={() => apri({ scheda: "sim", prov: "soloWind", sit: "tutti" })} titolo="SIM Wind che non sono nei file delle station" valore={S.vuoto ? null : R.simWindNonCensite} tono={R.simWindNonCensite > 0 ? "text-warn" : ""}
            nota={S.vuoto ? "nessun file caricato" : R.simWindNonCensite > 0 ? "paghiamo ma non sappiamo dove sono: da cercare o cessare" : "tutte le SIM che paghiamo a Wind sono in un file delle station"}
            guida={{ cosa: "SIM che paghiamo ma che nessuna station ha nel suo file.", come: "SIM del file Wind non trovate in nessun file delle station.", perche: "Ognuna è un costo senza padrone: va cercata oppure cessata. Il numero apre l'elenco di queste SIM." }} />
          <Kpi vai={() => apri({ scheda: S.senzaStation.telefoni >= S.senzaStation.sim ? "tel" : "sim", st: "?", sit: "attivi" })} titolo="Attivi senza station" valore={S.vuoto ? null : S.senzaStation.telefoni + S.senzaStation.sim} tono={S.senzaStation.telefoni + S.senzaStation.sim > 0 ? "text-warn" : ""}
            nota={S.vuoto ? "nessun file caricato" : S.senzaStation.telefoni + S.senzaStation.sim === 0 ? "tutti i telefoni e le SIM attivi hanno una station" : <><button type="button" className="font-semibold text-brand hover:underline" onClick={() => apri({ scheda: "tel", st: "?", sit: "attivi" })}>{num(S.senzaStation.telefoni)} telefoni</button> e <button type="button" className="font-semibold text-brand hover:underline" onClick={() => apri({ scheda: "sim", st: "?", sit: "attivi" })}>{num(S.senzaStation.sim)} SIM</button>: nessun file dice in che station sono</>}
            guida={{ cosa: "Telefoni e SIM attivi che nessun file mette in una station.", come: "La riga «senza station» della tabella per station: telefoni attivi più SIM attive. Sono due cose diverse sommate solo per dire quante righe sono da sistemare; sotto il numero ci sono i due conti separati.", perche: "Un telefono o una SIM senza station non ha nessuno che ne risponde: va attribuito o dismesso. Ogni numero apre il suo elenco." }} />
        </div>
        {!S.vuoto && (
          <p className="mt-3 text-sm text-ink-muted">
            SIM a canone Wind: <button type="button" className="font-semibold text-brand hover:underline" onClick={() => apri({ scheda: "sim", prov: "wind", sit: "tutti" })}>{num(R.simWind)}</button> ({num(R.simWindCensite)} trovate nei file delle station): è il numero che deve tornare con la fattura Wind.
            {" "}PIN / PUK noti: <button type="button" className="font-semibold text-brand hover:underline" onClick={() => apri({ scheda: "sim", sit: "tutti" })}>{num(R.conPin)} / {num(R.conPuk)}</button> su {num(R.sim)} SIM; i codici si leggono uno alla volta con «Mostra».
          </p>
        )}
        {S.barre.length > 0 && (
          <figure className="m-0 mt-4">
            <figcaption className="mb-2 text-sm font-semibold">Telefoni attivi, station per station</figcaption>
            <BarrePezzi descrizione="Telefoni attivi per station, divisi per situazione: assegnati, a rotazione, di scorta, stato non indicato." serie={SERIE_SITUAZIONE}
              righe={S.barre.map((b) => ({ nome: b.station, parti: b.parti, dopo: `${num(b.sim)} SIM` }))} />
            <p className="mt-2 text-xs text-ink-muted">In grande i telefoni attivi della station, sotto le sue SIM attive. <a className="text-brand underline" href="#station" onClick={(e) => { e.preventDefault(); apriSezione("station"); }}>Tutti i numeri per station</a>: ognuno apre l&apos;elenco già filtrato.</p>
          </figure>
        )}
      </section>

      {!S.vuoto && (
        <Esplodi id="station" titolo="Telefoni attivi per station"
          riassunto={<>{num(S.totale.attivi)} telefoni attivi: {num(S.totale.assegnati)} assegnati, {num(S.totale.rotazione)} a rotazione, {num(S.totale.scorta)} di scorta, {num(S.totale.nonIndicato)} senza stato · {num(S.totale.dismessi)} dismessi · {num(S.totale.sim)} SIM attive</>}>
          <TabellaStation righe={R.station} apri={apri} />
        </Esplodi>
      )}

      <Esplodi id="elenco-telefoni" aperto={!!cercato} titolo="Elenco delle SIM e dei telefoni"
        riassunto={S.vuoto ? "Nessun file caricato: l'elenco è vuoto." : <>{num(R.sim)} SIM e {num(R.telefoni)} telefoni, dismessi compresi · ricerca, filtri{puoCaricare ? ", correzioni a mano" : ""} ed Excel</>}>
        {scheda === "sim" && <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[17px] font-semibold">{serveTutto ? "" : `${quanteSim.toLocaleString("it-IT")} `}SIM<Guida cosa="L'elenco delle SIM con i filtri scelti: il numero nel titolo dice quante sono. In giallo le SIM che paghiamo a Wind ma che non sono in nessun file delle station." da={DA_FILE} come="Una riga per numero di telefono. All'inizio si vedono solo le SIM attive: per le dismesse cambia il filtro Situazione. La pagina mostra le prime righe: le altre si aprono con il pulsante in fondo; filtri, ricerca ed Excel lavorano sempre su tutte." perche="Per trovare una SIM e sapere dov'è, a chi è assegnata e se la paghiamo." /></h3>
            {schede}
          </div>
          {filtri}
          {serveTutto ? attesa : <>
          {erroreElenco && attesa}
          <div className="overflow-x-auto">
          {/* l'elenco ha già il suo «Mostra altre»: non si accorcia una seconda volta */}
          <table className="table-base text-sm" data-tabella-intera>
            <thead><tr>
              <ThSpiegato cosa="Il numero di telefono della SIM: è la chiave con cui il file Wind e i file delle station si abbinano.">Numero</ThSpiegato>
              <ThSpiegato cosa="Come è usata la SIM: assegnata, a rotazione, scorta, attiva senza altre indicazioni, dismessa." come="Viene da stato e note dei file delle station; una linea attiva per Wind non conta come dismessa. Con la matita (✎) è stata corretta a mano, e resta così anche dopo un nuovo caricamento.">Situazione</ThSpiegato>
              <ThSpiegato cosa="Se la SIM è nel file Wind, cioè se la paghiamo, e in che stato è la linea per Wind." da="Il file Wind ufficiale.">Wind</ThSpiegato>
              <ThSpiegato cosa="La station che ha la SIM nel suo file." da="I file delle station.">Station</ThSpiegato>
              <ThSpiegato cosa="L'etichetta scritta sul telefono o sulla SIM dalla station." da="I file delle station.">TAG</ThSpiegato>
              <ThSpiegato cosa="A chi è assegnata, secondo il file della station." da="I file delle station.">Assegnatario</ThSpiegato>
              <ThSpiegato cosa="Lo stato scritto dalla station nel suo file, così com'è." da="I file delle station.">Stato</ThSpiegato>
              <ThSpiegato cosa="Il numero di serie stampato sulla SIM.">ICCID</ThSpiegato>
              <ThSpiegato cosa="Il piano tariffario Wind e la data di attivazione della linea." da="Il file Wind ufficiale.">Piano / attivazione</ThSpiegato>
              <ThSpiegato cosa="Se conosciamo i codici della SIM. Non si vedono in tabella." come="Chi ha il permesso li legge uno alla volta con «Mostra»; ogni lettura resta nel registro.">PIN / PUK</ThSpiegato>
              <ThSpiegato cosa="Le note scritte dalla station. Passando sopra si vede da quali file viene la riga.">Note</ThSpiegato>
            </tr></thead>
            <tbody>{simF.slice(0, n).map((x) => (
              <tr key={x.numero} className={x.inWind && !x.fonti ? "bg-warn-soft" : ""}>
                <td className="font-mono">{x.numero}</td><td><CellaSituazione tipo="SIM" chiave={x.numero} sit={x.sit} auto={x.auto} manuale={x.manuale} puo={puoCaricare} /></td>
                <td>{x.inWind ? <span className={x.statoWind === "Attivo" ? "badge-ok" : "badge-warn"}>{x.statoWind}</span> : <span className="badge-neutral">no</span>}</td>
                <td>{x.station ?? "—"}</td><td className="font-mono text-xs">{x.tag ?? ""}</td><td>{x.assegnatario ?? ""}</td><td className="text-xs">{x.stato ?? ""}</td>
                <td className="font-mono text-xs">{x.iccid ?? ""}</td><td className="text-xs">{x.piano ?? ""}{x.attivazione ? ` · ${it(x.attivazione)}` : ""}</td>
                <td>{x.haPin || x.haPuk ? (puoCodici ? <Codici numero={x.numero} /> : <span className="text-xs">presenti</span>) : <span className="text-xs text-ink-muted">—</span>}</td>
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
            <h3 className="text-[17px] font-semibold">{serveTutto ? "T" : `${quantiTel.toLocaleString("it-IT")} t`}elefoni<Guida cosa="L'elenco dei telefoni con i filtri scelti: il numero nel titolo dice quanti sono. In giallo i telefoni a noleggio Wind che non sono in nessun file delle station." da={DA_FILE} come="Una riga per IMEI. All'inizio si vedono solo i telefoni attivi: per i dismessi cambia il filtro Situazione. La pagina mostra le prime righe: le altre si aprono con il pulsante in fondo; filtri, ricerca ed Excel lavorano sempre su tutte." perche="Per trovare un telefono e sapere dov'è, a chi è assegnato e se lo paghiamo." /></h3>
            {schede}
          </div>
          {filtri}
          {serveTutto ? attesa : <>
          {erroreElenco && attesa}
          <div className="overflow-x-auto">
          {/* l'elenco ha già il suo «Mostra altre»: non si accorcia una seconda volta */}
          <table className="table-base text-sm" data-tabella-intera>
            <thead><tr>
              <ThSpiegato cosa="Il numero di serie del telefono: è la chiave con cui il file Wind e i file delle station si abbinano.">IMEI</ThSpiegato>
              <ThSpiegato cosa="Come è usato il telefono: assegnato, a rotazione, scorta, attivo senza altre indicazioni, dismesso." come="Viene da stato e note dei file delle station; un noleggio attivo per Wind non conta come dismesso. Con la matita (✎) è stata corretta a mano, e resta così anche dopo un nuovo caricamento.">Situazione</ThSpiegato>
              <ThSpiegato cosa="Se il telefono è nel file Wind, cioè se è a noleggio da Wind, e in che stato è." da="Il file Wind ufficiale.">Wind</ThSpiegato>
              <ThSpiegato cosa="La station che ha il telefono nel suo file." da="I file delle station.">Station</ThSpiegato>
              <ThSpiegato cosa="L'etichetta scritta sul telefono dalla station." da="I file delle station.">TAG</ThSpiegato>
              <ThSpiegato cosa="Marca e modello del telefono.">Modello</ThSpiegato>
              <ThSpiegato cosa="A chi è assegnato, secondo il file della station." da="I file delle station.">Assegnatario</ThSpiegato>
              <ThSpiegato cosa="Lo stato scritto dalla station nel suo file, così com'è." da="I file delle station.">Stato</ThSpiegato>
              <ThSpiegato cosa="Il numero della SIM che i file dicono essere dentro il telefono.">SIM</ThSpiegato>
              <ThSpiegato cosa="Le note scritte dalla station. Passando sopra si vede da quali file viene la riga.">Note</ThSpiegato>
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
            testo={<>Trascina insieme il <b>file Wind ufficiale</b> del mese (fogli Mobile Ricaricabile e terminali) e i file locali: <b>&lt;DS&gt;_GESTIONE_BYOD</b>, QUERY_BYOD, planning_DEVICE. Se un file è protetto, aprilo e salvalo senza password prima di trascinarlo.</>} />
          {msg.length > 0 && <ul className="text-sm text-ink-muted">{msg.map((m) => <li key={m}>{m}</li>)}</ul>}
          {err && <p className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger">{err}</p>}
          {anteprima && (
            <section ref={daConfermare} tabIndex={-1} className="card scroll-mt-24 border-2 border-warn p-4 outline-none md:p-5">
              <NonAncoraSalvato bottone="Salva e sostituisci i file" piu={anteprima.file.length > 1} />
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button type="button" className="btn-primary" disabled={lavoro} onClick={salva}>{lavoro ? "Salvo…" : "Salva e sostituisci i file"}</button>
                <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => { setAnteprima(null); setMsg([]); }}>Annulla</button>
                <Aiuto k="telefoni.salva" />
              </div>
              <h2 className="mb-2 mt-4 text-[19px] font-semibold">Anteprima<Guida cosa="Il risultato dell'abbinamento tra il file Wind e i file delle station appena letti, prima di salvarlo." da="I file che hai appena trascinato: non sono ancora salvati." come="SIM e telefoni del file Wind si cercano nei file delle station: chi c'è è «trovato», chi manca è contato come «non è nei file delle station». Quelli che stanno solo nei file delle station sono contati a parte." perche="Per controllare i numeri prima di sostituire l'elenco salvato." /></h2>
              <table className="table-base text-sm" data-tabella-intera><tbody>
                <tr><td>SIM nel file Wind</td><td className="text-right font-mono">{anteprima.esito.riepilogo.simWind}</td><td className="text-xs text-ink-muted">{anteprima.esito.riepilogo.simWindTrovate} trovate nei file delle station, {anteprima.esito.riepilogo.simWindSenzaCensimento} no</td></tr>
                <tr><td>SIM solo nei file delle station</td><td className="text-right font-mono">{anteprima.esito.riepilogo.simSoloCensimento}</td><td className="text-xs text-ink-muted">non sono a canone Wind: cessate, restituite o di altri contratti</td></tr>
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
