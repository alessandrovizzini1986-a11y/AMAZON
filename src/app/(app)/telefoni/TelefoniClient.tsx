"use client";

import { Aggiornato } from "@/components/Aggiornato";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type ExcelJS from "exceljs";
import { Dropzone } from "@/components/Dropzone";
import { Aiuto } from "@/components/Aiuto";
import { Guida } from "@/components/Guida";
import { fogliDelFile, matriceFoglio } from "@/lib/fatture/xlsxStream";
import { scarica } from "@/lib/presenze/excelUtil";
import { abbina, ETICHETTA_SITUAZIONE, SITUAZIONI, leggiWind, rangoFoglio, righeLocali, type RigaLocale, type Situazione } from "@/domain/telefoni/censimento";
import { elencoCompleto, impostaSituazione, mostraCodici, salvaCensimento } from "./actions";
import { conSituazione, RIGHE_SUBITO, STATIONS, type Riepilogo, type RigaStation, type SimVista, type TelVista } from "./riepilogo";

const PROV = { tutte: "Tutte", wind: "Wind: tutte quelle a canone", abbinate: "Wind e censimento", soloWind: "Solo Wind: paghiamo, non censite", soloCens: "Solo censimento: non a canone Wind" } as const;
type Prov = keyof typeof PROV;
const it = (d: string | null) => (d ? d.split("-").reverse().join("/") : "—");
const BADGE: Record<Situazione, string> = { ASSEGNATO: "badge-ok", ROTAZIONE: "badge-ok", SCORTA: "badge-neutral", ATTIVO: "badge-neutral", DISMESSO: "badge-warn" };
const SIT_FILTRO = { attivi: "Solo attivi", dismessi: "Solo dismessi", tutti: "Tutti", ...ETICHETTA_SITUAZIONE } as const;

/** Telefoni e SIM attivi per station: totale, assegnati, a rotazione, scorta, stato non indicato. */
type Apri = (o: { scheda: "sim" | "tel"; st?: string; prov?: Prov; sit?: keyof typeof SIT_FILTRO }) => void;

function TabellaStation({ righe, apri }: { righe: RigaStation[]; apri: Apri }) {
  const tot = (k: keyof (typeof righe)[number]) => righe.reduce((a, r) => a + (r[k] as number), 0);
  // ogni numero apre l'elenco con station e situazione già scelte
  const cella = (v: number, o: Parameters<Apri>[0]) => (v ? <button type="button" className="text-brand hover:underline" onClick={() => apri(o)}>{v.toLocaleString("it-IT")}</button> : "—");
  return (
    <section className="card overflow-x-auto p-4 md:p-5">
      <h2 className="mb-1 text-[19px] font-semibold">Telefoni attivi per station<Guida cosa="Per ogni station: i telefoni attivi divisi per situazione (assegnati, a rotazione, scorta, stato non indicato), i dismessi e le SIM attive." da="Il file Wind ufficiale e i file delle station, caricati nella scheda «Carica i file»." come="Attivi = tutto tranne i dismessi. La situazione viene da stato e note dei file delle station; dove lo stato manca si guarda l'assegnatario. Se per Wind la linea o il noleggio è attivo, non conta come dismesso. Le correzioni fatte a mano vincono." perche="Per sapere quanti telefoni e quante SIM ha davvero ogni station. Ogni numero apre l'elenco già filtrato." /></h2>
      <p className="mb-3 text-xs text-ink-muted">Attivi = tutto tranne i dismessi (rotti, restituiti, spediti, smarriti, da cessare). Lo stato viene dai file delle station; dove manca si guarda l&apos;assegnatario.</p>
      <table className="table-base text-sm">
        <thead><tr><th>Station</th><th className="text-right">Telefoni attivi</th><th className="text-right">Assegnati</th><th className="text-right">A rotazione</th><th className="text-right">Scorta</th><th className="text-right">Stato non indicato</th><th className="text-right">Dismessi</th><th className="text-right">SIM attive</th></tr></thead>
        <tbody>
          {righe.map((r) => <tr key={r.s}><td className="font-semibold">{r.s === "?" ? "senza station" : r.s}</td><td className="text-right font-mono font-semibold">{cella(r.att, { scheda: "tel", st: r.s, sit: "attivi" })}</td><td className="text-right font-mono">{cella(r.ass, { scheda: "tel", st: r.s, sit: "ASSEGNATO" })}</td><td className="text-right font-mono">{cella(r.rot, { scheda: "tel", st: r.s, sit: "ROTAZIONE" })}</td><td className="text-right font-mono">{cella(r.sco, { scheda: "tel", st: r.s, sit: "SCORTA" })}</td><td className="text-right font-mono text-ink-muted">{cella(r.nd, { scheda: "tel", st: r.s, sit: "ATTIVO" })}</td><td className="text-right font-mono text-ink-muted">{cella(r.dis, { scheda: "tel", st: r.s, sit: "dismessi" })}</td><td className="text-right font-mono">{cella(r.sim, { scheda: "sim", st: r.s, sit: "attivi" })}</td></tr>)}
          <tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{cella(tot("att"), { scheda: "tel", sit: "attivi" })}</td><td className="text-right font-mono">{cella(tot("ass"), { scheda: "tel", sit: "ASSEGNATO" })}</td><td className="text-right font-mono">{cella(tot("rot"), { scheda: "tel", sit: "ROTAZIONE" })}</td><td className="text-right font-mono">{cella(tot("sco"), { scheda: "tel", sit: "SCORTA" })}</td><td className="text-right font-mono">{cella(tot("nd"), { scheda: "tel", sit: "ATTIVO" })}</td><td className="text-right font-mono">{cella(tot("dis"), { scheda: "tel", sit: "dismessi" })}</td><td className="text-right font-mono">{cella(tot("sim"), { scheda: "sim", sit: "attivi" })}</td></tr>
        </tbody>
      </table>
    </section>
  );
}

const DA_FILE = "Il file Wind ufficiale e i file delle station, caricati nella scheda «Carica i file».";

function Kpi({ titolo, valore, nota, tono = "", guida, vai }: { titolo: string; valore: number | string; nota: string; tono?: string; guida: { cosa: string; come: string; perche: string }; vai: () => void }) {
  return <div className="card flex flex-col gap-0.5 p-4"><span className="text-sm font-semibold text-ink-muted">{titolo}<Guida cosa={guida.cosa} da={DA_FILE} come={guida.come} perche={guida.perche} /></span><button type="button" onClick={vai} className={`self-start text-[26px] font-bold hover:underline ${tono}`}>{typeof valore === "number" ? valore.toLocaleString("it-IT") : valore}</button><span className="text-xs text-ink-muted">{nota}</span></div>;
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

export function TelefoniClient({ subito, riepilogo: R, aggiornatoIl, puoCaricare, puoCodici }: { subito: Elenco; riepilogo: Riepilogo; aggiornatoIl: string | null; puoCaricare: boolean; puoCodici: boolean }) {
  const router = useRouter();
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
  const [sitF, setSitF] = useState<keyof typeof SIT_FILTRO>("attivi");
  const okSit = (x: Situazione) => sitF === "tutti" || (sitF === "attivi" ? x !== "DISMESSO" : sitF === "dismessi" ? x === "DISMESSO" : x === sitF);
  const [scheda, setScheda] = useState<"sim" | "tel" | "carica">(R.sim ? "sim" : "carica");
  const [st, setSt] = useState(""); const [prov, setProv] = useState<Prov>("tutte"); const [stato, setStato] = useState(""); const [q, setQ] = useState(""); const [n, setN] = useState(RIGHE_SUBITO);
  // dalla ricerca del sito (?q=numero): elenco completo, tutte le situazioni, scheda SIM
  useEffect(() => {
    const dato = new URLSearchParams(window.location.search).get("q");
    if (!dato) return;
    setQ(dato); setSitF("tutti"); setScheda("sim"); caricaTutto().catch(() => setErroreElenco(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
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
    setTimeout(() => document.getElementById("elenco-telefoni")?.scrollIntoView({ behavior: "smooth" }), 0);
  };
  // con i filtri di partenza e le prime righe bastano i dati arrivati con la pagina; per tutto il resto serve l'elenco completo
  const bastaSubito = sitF === "attivi" && !st && prov === "tutte" && !stato && !q.trim() && n <= RIGHE_SUBITO;
  const serveTutto = scheda !== "carica" && !bastaSubito && !tutto;
  useEffect(() => { if (serveTutto) caricaTutto().catch(() => setErroreElenco(true)); }, [serveTutto, caricaTutto]);
  // quante righe passano i filtri: su tutto l'elenco, anche quando in pagina ci sono solo le prime
  const quanteSim = tutto ? simF.length : R.simAttive, quantiTel = tutto ? telF.length : R.telAttivi;
  const attesa = erroreElenco
    ? <p className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger">Non riesco a leggere l&apos;elenco completo. <button type="button" className="font-semibold underline" onClick={() => caricaTutto().catch(() => setErroreElenco(true))}>Riprova</button></p>
    : <p className="text-sm text-ink-muted">Leggo l&apos;elenco completo…</p>;

  // ── carica file
  const [lavoro, setLavoro] = useState(false); const [msg, setMsg] = useState<string[]>([]); const [err, setErr] = useState<string | null>(null);
  const [anteprima, setAnteprima] = useState<{ file: string[]; esito: ReturnType<typeof abbina> } | null>(null);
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
        out.push(tot ? `${f.name}: censimento, ${tot} righe` : `${f.name}: nessuna riga con IMEI, ICCID o numero`);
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
    <div className="card flex flex-wrap items-end gap-3 p-4 text-sm">
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Station<select className="input h-10 w-32" value={st} onChange={(e) => setSt(e.target.value)}><option value="">Tutte</option>{STATIONS.map((s) => <option key={s}>{s}</option>)}<option value="?">senza station</option></select></label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Provenienza<select className="input h-10 w-72" value={prov} onChange={(e) => setProv(e.target.value as Prov)}>{Object.entries(PROV).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Situazione<select className="input h-10 w-56" value={sitF} onChange={(e) => setSitF(e.target.value as keyof typeof SIT_FILTRO)}>{Object.entries(SIT_FILTRO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Stato nel file<select className="input h-10 w-56" value={stato} onChange={(e) => setStato(e.target.value)}><option value="">Tutti</option>{stati.map((s) => <option key={s}>{s}</option>)}</select></label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Cerca<input className="input h-10 w-64" placeholder="numero, IMEI, TAG, nome…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <button type="button" className="btn-secondary h-10" onClick={esporta}>Scarica Excel (filtrato)</button>
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-3 md:grid-cols-4">
        <Kpi vai={() => apri({ scheda: "sim", prov: "wind", sit: "tutti" })} titolo="SIM Wind a canone" valore={R.simWind} nota={`${R.simWindCensite} trovate nei file delle station`} guida={{ cosa: "Le SIM che paghiamo a Wind ogni mese.", come: "Sono le righe del file Wind ufficiale. Sotto: quante di queste compaiono anche nei file delle station.", perche: "È il numero che deve tornare con la fattura Wind." }} />
        <Kpi vai={() => apri({ scheda: "sim", prov: "soloWind", sit: "tutti" })} titolo="SIM Wind non censite" valore={R.simWindNonCensite} nota="paghiamo ma non sappiamo dove sono: da cercare o cessare" tono={R.simWindNonCensite > 0 ? "text-warn" : ""} guida={{ cosa: "SIM che paghiamo ma che nessuna station ha nel suo file.", come: "SIM del file Wind non trovate in nessun file delle station.", perche: "Ognuna è un costo senza padrone: va cercata oppure cessata. Il numero apre l'elenco di queste SIM." }} />
        <Kpi vai={() => apri({ scheda: "tel", sit: "attivi" })} titolo="Telefoni attivi" valore={R.telAttivi} nota={`${R.telWind} a noleggio Wind (${R.telWindNonCensiti} non censiti); ${R.telDismessi} dismessi`} guida={{ cosa: "I telefoni in uso o pronti all'uso.", come: "Tutti i telefoni tranne quelli segnati come dismessi (rotti, restituiti, smarriti). Se per Wind è attivo, conta come attivo.", perche: "Per sapere quanti telefoni abbiamo davvero. Sotto vedi quanti sono a noleggio Wind e quanti dismessi." }} />
        <Kpi vai={() => apri({ scheda: "sim", sit: "tutti" })} titolo="PIN / PUK noti" valore={`${R.conPin} / ${R.conPuk}`} nota={`su ${R.sim} SIM; si leggono con "Mostra"`} guida={{ cosa: "Di quante SIM conosciamo PIN e PUK.", come: "Conta le SIM con il codice salvato. I codici ufficiali arrivano dal file Wind.", perche: "I codici non si vedono in tabella: si leggono uno alla volta con Mostra." }} />
      </div>
      {R.sim > 0 && <TabellaStation righe={R.station} apri={apri} />}
      <p className="text-xs text-ink-muted">Ultimo caricamento: <Aggiornato il={aggiornatoIl} prefisso="" vecchioDopo={40} />.</p>
      <div className="flex flex-wrap gap-2">
        {[["sim", `SIM (${R.sim})`], ["tel", `Telefoni (${R.telefoni})`], ...(puoCaricare ? [["carica", "Carica i file"]] : [])].map(([k, l]) => (
          <button key={k} type="button" className={`min-h-[44px] rounded-full border px-4 text-sm font-semibold ${scheda === k ? "border-brand bg-brand text-white" : "border-line bg-surface-raised"}`} onClick={() => { setScheda(k as typeof scheda); setStato(""); setN(RIGHE_SUBITO); }}>{l}</button>
        ))}
      </div>

      <div id="elenco-telefoni" />
      {scheda === "sim" && <>
        {filtri}
        <section className="card overflow-x-auto p-4 md:p-5">
          <h2 className="mb-2 text-[19px] font-semibold">{serveTutto ? "" : `${quanteSim.toLocaleString("it-IT")} `}SIM<Guida cosa="L'elenco delle SIM con i filtri scelti: il numero nel titolo dice quante sono. In giallo le SIM che paghiamo a Wind ma che non sono in nessun file delle station." da="Il file Wind ufficiale e i file delle station, caricati nella scheda «Carica i file»." come="Una riga per numero di telefono. All'inizio si vedono solo le SIM attive: per le dismesse cambia il filtro Situazione. La pagina mostra le prime righe: le altre si aprono con il pulsante in fondo; filtri, ricerca ed Excel lavorano sempre su tutte." perche="Per trovare una SIM e sapere dov'è, a chi è assegnata e se la paghiamo." /></h2>
          {serveTutto ? attesa : <>
          {erroreElenco && attesa}
          <table className="table-base text-sm">
            <thead><tr><th>Numero</th><th>Situazione</th><th>Wind</th><th>Station</th><th>TAG</th><th>Assegnatario</th><th>Stato</th><th>ICCID</th><th>Piano / attivazione</th><th>PIN / PUK</th><th>Note</th></tr></thead>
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
          {quanteSim > n && <button type="button" className="btn-secondary mt-3" onClick={() => setN(n + 500)}>Mostra altre {Math.min(500, quanteSim - n)}</button>}
          </>}
        </section>
      </>}

      {scheda === "tel" && <>
        {filtri}
        <section className="card overflow-x-auto p-4 md:p-5">
          <h2 className="mb-2 text-[19px] font-semibold">{serveTutto ? "T" : `${quantiTel.toLocaleString("it-IT")} t`}elefoni<Guida cosa="L'elenco dei telefoni con i filtri scelti: il numero nel titolo dice quanti sono. In giallo i telefoni a noleggio Wind che non sono in nessun file delle station." da="Il file Wind ufficiale e i file delle station, caricati nella scheda «Carica i file»." come="Una riga per IMEI. All'inizio si vedono solo i telefoni attivi: per i dismessi cambia il filtro Situazione. La pagina mostra le prime righe: le altre si aprono con il pulsante in fondo; filtri, ricerca ed Excel lavorano sempre su tutte." perche="Per trovare un telefono e sapere dov'è, a chi è assegnato e se lo paghiamo." /></h2>
          {serveTutto ? attesa : <>
          {erroreElenco && attesa}
          <table className="table-base text-sm">
            <thead><tr><th>IMEI</th><th>Situazione</th><th>Wind</th><th>Station</th><th>TAG</th><th>Modello</th><th>Assegnatario</th><th>Stato</th><th>SIM</th><th>Note</th></tr></thead>
            <tbody>{telF.slice(0, n).map((x) => (
              <tr key={x.imei} className={x.inWind && !x.fonti ? "bg-warn-soft" : ""}>
                <td className="font-mono text-xs">{x.imei}</td><td><CellaSituazione tipo="TEL" chiave={x.imei} sit={x.sit} auto={x.auto} manuale={x.manuale} puo={puoCaricare} /></td>
                <td>{x.inWind ? <span className={x.statoWind === "Attivo" ? "badge-ok" : "badge-warn"}>{x.statoWind}</span> : <span className="badge-neutral">no</span>}</td>
                <td>{x.station ?? "—"}</td><td className="font-mono text-xs">{x.tag ?? ""}</td><td>{x.modello ?? ""}</td><td>{x.assegnatario ?? ""}</td><td className="text-xs">{x.stato ?? ""}</td>
                <td className="font-mono text-xs">{x.numero ?? ""}</td><td className="max-w-[260px] text-xs" title={x.fonti}>{x.note ?? ""}</td>
              </tr>
            ))}</tbody>
          </table>
          {quantiTel > n && <button type="button" className="btn-secondary mt-3" onClick={() => setN(n + 500)}>Mostra altri {Math.min(500, quantiTel - n)}</button>}
          </>}
        </section>
      </>}

      {scheda === "carica" && puoCaricare && <>
        <Dropzone compatta condividi={false} titolo="File Wind e file delle station" multiple accept=".xlsx,.xlsm" lavoro={lavoro} onFiles={leggi} aiuto="telefoni.file"
          testo={<>Trascina insieme il <b>file Wind ufficiale</b> del mese (fogli Mobile Ricaricabile e terminali) e i file locali: <b>&lt;DS&gt;_GESTIONE_BYOD</b>, QUERY_BYOD, planning_DEVICE. Se un file è protetto, aprilo e salvalo senza password prima di trascinarlo.</>} />
        {msg.length > 0 && <ul className="text-sm text-ink-muted">{msg.map((m) => <li key={m}>{m}</li>)}</ul>}
        {err && <p className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger">{err}</p>}
        {anteprima && (
          <section className="card p-4 md:p-5">
            <h2 className="mb-2 text-[19px] font-semibold">Anteprima<Guida cosa="Il risultato dell'abbinamento tra il file Wind e i file delle station appena letti, prima di salvarlo." da="I file che hai appena trascinato: non sono ancora salvati." come="SIM e telefoni del file Wind si cercano nei file delle station: chi c'è è «trovato», chi manca è «non censito». Quelli che stanno solo nei file delle station sono contati a parte." perche="Per controllare i numeri prima di sostituire l'elenco salvato." /></h2>
            <table className="table-base text-sm"><tbody>
              <tr><td>SIM nel file Wind</td><td className="text-right font-mono">{anteprima.esito.riepilogo.simWind}</td><td className="text-xs text-ink-muted">{anteprima.esito.riepilogo.simWindTrovate} trovate nei file delle station, {anteprima.esito.riepilogo.simWindSenzaCensimento} non censite</td></tr>
              <tr><td>SIM solo nei file delle station</td><td className="text-right font-mono">{anteprima.esito.riepilogo.simSoloCensimento}</td><td className="text-xs text-ink-muted">non sono a canone Wind: cessate, restituite o di altri contratti</td></tr>
              <tr><td>Telefoni nel file Wind</td><td className="text-right font-mono">{anteprima.esito.riepilogo.telWind}</td><td className="text-xs text-ink-muted">{anteprima.esito.riepilogo.telWindTrovati} trovati, {anteprima.esito.riepilogo.telWindSenzaCensimento} non censiti</td></tr>
              <tr><td>Telefoni solo nei file delle station</td><td className="text-right font-mono">{anteprima.esito.riepilogo.telSoloCensimento}</td><td className="text-xs text-ink-muted">di proprietà, di altri noleggi o restituiti</td></tr>
              <tr><td>SIM con PIN / PUK</td><td className="text-right font-mono">{anteprima.esito.riepilogo.simConPin} / {anteprima.esito.riepilogo.simConPuk}</td><td /></tr>
            </tbody></table>
            <div className="mt-3 flex items-center gap-2"><button type="button" className="btn-primary" disabled={lavoro} onClick={salva}>Salva e sostituisci il censimento</button><Aiuto k="telefoni.salva" /></div>
          </section>
        )}
      </>}
    </div>
  );
}
