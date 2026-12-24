"use client";

import { Guida } from "@/components/Guida";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { SelettoreMese } from "@/components/SelettoreMese";
import { elencoFile, salvaFile } from "@/lib/presenze/archivioLocale";
import { workbookToGrids } from "@/lib/presenze/excelGrid";
import { scarica } from "@/lib/presenze/excelUtil";
import { leggiLavoratori } from "@/domain/presenze/lavoratori";
import { isPresenzeGls, leggiPresenzeGls, mesePresenzeGls, type PresenzeGls } from "@/domain/gls/presenze";
import type { Festivo } from "@/domain/costi/festivi";
import type { ValorePerData } from "@/domain/costi/tariffe";
import { ETICHETTE_META, NOME_FILE_STIMA, PERCORSO_FILE_STIMA, PERCORSO_PRESENZE_GLS, VOCI_COSTO, VOCI_META, costiCambiati, costiOraBase, giorniDelMese, nomePresenzeGls, oreMetaGls, oreMetaStation, totaliMeta, type CostiOra, type OreMeta, type StimaMeta } from "@/domain/costi/metaMese";
import { nomeFoglioMeta, STATION_ORDINE } from "@/lib/costi/stimaPersonale";
import { FILE_RIFIUTATO } from "@/domain/presenze/condivisi";
import { condividi } from "@/lib/fileCondivisi";
import { riprendiPresenzeGls } from "@/lib/gls/ultimiFile";
import { useAlRitorno } from "@/components/useAlRitorno";
import { firmaTracking, sitoNonLetto, statoTracking, type TrackingArchivio } from "@/domain/costi/trackingArchivio";
import { PASSO } from "@/domain/percorsi/percorso";
import { registraFoglioMeta } from "../actions";

// codice di lettura dei file (papaparse, tracking, sincronizzazione): si carica quando serve, dopo il primo disegno
const sincronizzaCondivisi = async (...a: Parameters<typeof import("@/lib/presenze/condivisi").sincronizzaCondivisi>) => (await import("@/lib/presenze/condivisi")).sincronizzaCondivisi(...a);
const riconosci = async (...a: Parameters<typeof import("@/lib/presenze/riconosci").riconosci>) => (await import("@/lib/presenze/riconosci")).riconosci(...a);
const caricaDatiMese = async (...a: Parameters<typeof import("@/lib/presenze/carica").caricaDatiMese>) => (await import("@/lib/presenze/carica")).caricaDatiMese(...a);

type Props = {
  mese: string; oggi: string; canRun: boolean; tariffe: ValorePerData[]; festivi: Festivo[];
  /** i tracking li carica in Presenze → Archivio file: chi non può aprirla li trascina ancora qui */ puoArchivio: boolean;
  /** può aprire File GLS (chi carica i file del giorno) */ puoFile: boolean;
};
type Ris = { sic: Record<string, OreMeta>; std: Record<string, OreMeta>; glsSic: OreMeta | null; glsStd: OreMeta | null; sesto: number; giorno: number; mancano: string[] };

const eur = (v: number) => v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
const ore = (v: number) => v.toLocaleString("it-IT", { maximumFractionDigits: 2, useGrouping: "always" });
const it = (m: string) => m.split("-").reverse().join("/");
const CHIAVE = "fleetdsp.metaMese.costiOra";
/** Il titolo della zona è anche la sezione dell'archivio dei file (e la chiave di «Portalo lì»): non cambiarlo. */
const ZONA = "Tracking del mese e presenze GLS";

export function MetaMeseClient(p: Props) {
  const router = useRouter();
  const gMese = giorniDelMese(p.mese);
  // giorno proposto: ieri se il mese è quello in corso, altrimenti l'ultimo del mese
  const proposto = p.oggi.startsWith(p.mese) ? Math.max(1, Number(p.oggi.slice(8)) - 1) : gMese;
  const [giorno, setGiorno] = useState(proposto);
  const [archivio, setArchivio] = useState<TrackingArchivio[]>([]);
  /** l'archivio del mese si è già letto: prima non si dice «non ce n'è nessuno» */
  const [archivioLetto, setArchivioLetto] = useState(false);
  /** com'è andata con i file sul sito: l'errore, e se qualcuno non si è letto (allora non si dice che manca) */
  const [sito, setSito] = useState<{ errore?: string; nonLetti?: boolean }>({});
  const [gls, setGls] = useState<{ nome: string; dati: PresenzeGls; /** chi l'ha caricato e quando, se è stato ripreso da solo */ chi?: string } | null>(null);
  const [ripresa, setRipresa] = useState<{ cerco: boolean; nonAperti: string[] }>({ cerco: true, nonAperti: [] });
  const [lavoro, setLavoro] = useState(false);
  const [stato, setStato] = useState("");
  const [msg, setMsg] = useState<string[]>([]);
  /** file appena trascinati che non sono entrati, con il motivo */
  const [nonPresi, setNonPresi] = useState<string[]>([]);
  const [errore, setErrore] = useState<string | null>(null);
  const [ris, setRis] = useState<Ris | null>(null);
  const base = useMemo(() => costiOraBase(p.tariffe, `${p.mese}-01`), [p.tariffe, p.mese]);
  const [costi, setCosti] = useState<CostiOra>(base);

  useEffect(() => { setGiorno(proposto); setRis(null); setGls(null); }, [p.mese]); // eslint-disable-line react-hooks/exhaustive-deps
  // il file presenze GLS del mese si riapre da solo se qualcuno l'ha già caricato (qui, in Presenze GLS o in Costi GLS): i
  // tracking hanno il loro archivio e arrivano come sempre. Un file trascinato a mano vince
  useEffect(() => {
    let vivo = true;
    setRipresa({ cerco: true, nonAperti: [] });
    riprendiPresenzeGls([p.mese], () => vivo)
      .then((x) => { if (!vivo) return; const y = x.trovati[p.mese]; if (y) setGls((g) => g ?? y); setRipresa({ cerco: false, nonAperti: x.nonAperti }); })
      .catch(() => { if (vivo) setRipresa({ cerco: false, nonAperti: [] }); });
    return () => { vivo = false; };
  }, [p.mese]);
  useEffect(() => {
    // i costi orari cambiati a mano si ricordano su questo PC; le trasferte seguono sempre le tariffe del sito
    try { const s = JSON.parse(localStorage.getItem(CHIAVE) ?? "null"); if (s) setCosti({ ...base, ...s, trasfOrd: base.trasfOrd, trasfDom: base.trasfDom, trasfGls: base.trasfGls }); else setCosti(base); } catch { setCosti(base); }
  }, [base]);

  // i tracking caricati da un altro PC arrivano dal sito; dopo un caricamento (forza) si mandano subito
  // dal sito scarica solo i tracking: CSV Amazon e Zucchetti qui non servono, e su un telefono con l'archivio vuoto
  // scaricarli tutti blocca la pagina. Senza filtro sul mese: a metà mese un tracking con meno di 15 giorni non ha ancora
  // il mese tra i suoi mesi, ma deve arrivare lo stesso, altrimenti si perde l'avviso "contiene solo N giorni"
  const soloTracking = { kind: "TRACKING" };
  // chi può mettere file sul sito lo dice il sito (chi guarda soltanto li tiene in questo browser)
  const [suSito, setSuSito] = useState(p.canRun);
  const aggiorna = async (forza = false, appena: string[] = []) => {
    const e = await sincronizzaCondivisi({ forza, solo: soloTracking, appena }).catch(sitoNonLetto);
    if (e.puoCaricare !== undefined) setSuSito(e.puoCaricare);
    const qui = await trackingQui();
    if (qui) setArchivio(qui);
    setSito({ errore: e.errore, nonLetti: e.nonLetti || !qui }); setArchivioLetto(true);
    return e;
  };
  /** i tracking del mese che sono in questo browser; null = l'archivio del browser non si legge */
  const trackingQui = async (): Promise<TrackingArchivio[] | null> => (await elencoFile().catch(() => null))?.filter((x) => x.kind === "TRACKING" && x.mesi.includes(p.mese)).map((x) => ({ station: x.station!, tipo: x.tipo!, hash: x.hash })) ?? null;
  // tornando da Presenze → Archivio file, aperta in un'altra scheda, i tracking si rileggono da soli
  useAlRitorno(() => { if (!lavoro) void aggiorna(); });
  useEffect(() => { setArchivioLetto(false); aggiorna(); }, [p.mese]); // eslint-disable-line react-hooks/exhaustive-deps

  const aggiungi = async (files: File[]) => {
    setLavoro(true); setErrore(null); setRis(null); setMsg([]); setNonPresi([]);
    const out: string[] = [], no: string[] = [], letti: { hash: string; nome: string; msg: string }[] = [], fileGls: File[] = [];
    for (const f of files) {
      try {
        const g = await workbookToGrids(await f.arrayBuffer());
        if (isPresenzeGls(g)) {
          if (/magazzino/i.test(f.name)) throw new Error("è il file presenze GLS del Magazzino: per la stima serve solo quello Delivery");
          const m = mesePresenzeGls(g);
          if (m !== p.mese) throw new Error(`è il file presenze GLS di ${m ? it(m) : "un mese non riconosciuto"}, serve quello di ${it(p.mese)}`);
          setGls({ nome: f.name, dati: leggiPresenzeGls(g, m) });
          fileGls.push(f);
          out.push(`${f.name}: presenze GLS di ${it(m)}`);
        } else {
          const r = await riconosci(f);
          if (r.kind !== "TRACKING") throw new Error("non è un tracking né il file presenze GLS");
          await salvaFile(r);
          letti.push({ hash: r.hash, nome: r.nome, msg: `${f.name}: tracking ${r.station} ${r.tipo}, mesi ${r.mesi.map(it).join(", ")}` });
        }
      } catch (e) { no.push(`${f.name}: ${e instanceof Error ? e.message : String(e)}`); }
    }
    // i tracking hanno il loro archivio, quello delle Presenze: nell'archivio dei file va solo il file presenze GLS
    if (fileGls.length) await condividi(fileGls, { sezione: ZONA, pagina: "/costi/meta-mese", riservato: true });
    // come nell'Archivio delle Presenze: un file sostituito, se lo si ritrascina, torna in vigore; uno tolto a mano no, e va detto
    const e = await aggiorna(true, letti.map((x) => x.hash));
    const rifiutato = (x: { nome: string }) => !!e.rifiutati?.includes(x.nome);
    setMsg([...out, ...letti.filter((x) => !rifiutato(x)).map((x) => x.msg), ...(letti.length && e.errore ? [`Qualcosa non è andato con i file sul sito (${e.errore}): i tracking letti sono comunque su questo PC.`] : [])]);
    setNonPresi([...no, ...letti.filter(rifiutato).map((x) => `${x.nome}: ${FILE_RIFIUTATO}`)]);
    setLavoro(false);
  };

  const tracking = statoTracking(archivio, STATION_ORDINE, sito.nonLetti);
  // i tracking con cui è fatta la stima a schermo: se poi in archivio ce ne sono altri, va rifatta
  const [calcolatoCon, setCalcolatoCon] = useState("");
  const daRicalcolare = !!ris && !lavoro && firmaTracking(archivio) !== calcolatoCon;

  const calcola = async () => {
    setLavoro(true); setErrore(null); setRis(null);
    try {
      const [anno, mm] = p.mese.split("-").map(Number);
      const finoA = `${p.mese}-${String(giorno).padStart(2, "0")}`;
      const dati = await caricaDatiMese(p.mese, setStato, soloTracking);
      const sic: Record<string, OreMeta> = {}, std: Record<string, OreMeta> = {};
      let sesto = 0;
      for (const t of dati.tracking) {
        setStato(`Calcolo ${t.station} ${t.tipo}…`);
        const { lavoratori } = leggiLavoratori(t.sheets, anno, mm, true);
        // i dispatcher dipendenti non prendono la trasferta in busta (come nella stima di fine mese)
        const r = oreMetaStation(t.station, lavoratori, p.festivi, p.tariffe, { mese: p.mese, finoA, dispatcherTrasferta: t.tipo !== "SIC" });
        (t.tipo === "SIC" ? sic : std)[t.station] = r.ore; sesto += r.sestoFestivo;
      }
      if (!Object.keys(sic).length && !Object.keys(std).length) throw new Error(tracking.incerto ? `non sono riuscito a leggere dal sito i tracking di ${it(p.mese)}: ricarica la pagina e riprova` : `nessun tracking di ${it(p.mese)} nell'archivio: ${p.puoArchivio ? "si caricano in Presenze → Archivio file" : "trascinali nella zona qui sopra"}`);
      const mancano = [...STATION_ORDINE.filter((s) => !sic[s]).map((s) => `${s} SIC`), ...STATION_ORDINE.filter((s) => !std[s]).map((s) => `${s} STD`), ...(gls ? [] : ["presenze GLS"])];
      const usati = (await trackingQui()) ?? archivio;
      setArchivio(usati); setCalcolatoCon(firmaTracking(usati));
      setRis({ sic, std, glsSic: gls ? oreMetaGls(gls.dati, "SIC", p.festivi, p.tariffe, finoA) : null, glsStd: gls ? oreMetaGls(gls.dati, "STD", p.festivi, p.tariffe, finoA) : null, sesto, giorno, mancano });
      setMsg(dati.avvisi);
    } catch (e) { setErrore(e instanceof Error ? e.message : String(e)); }
    setStato(""); setLavoro(false);
  };

  const stima: StimaMeta | null = ris ? { mese: p.mese, giorno: ris.giorno, giorniMese: gMese, costi, sic: ris.sic, std: ris.std, glsSic: ris.glsSic, glsStd: ris.glsStd } : null;
  const tot = stima ? totaliMeta(stima) : null;
  const scaricaFoglio = async () => {
    if (!stima || !ris) return;
    await scarica((await import("@/lib/costi/excelMetaMese")).excelMetaMese(stima), `Stima_Costi_${nomeFoglioMeta(p.mese)}_al_${String(ris.giorno).padStart(2, "0")}.xlsx`);
    // resta scritto che la stima di metà mese è fatta (mese, giorno e quanti file mancavano): se non riesce, il foglio vale lo stesso
    void registraFoglioMeta({ mese: p.mese, giorno: ris.giorno, mancano: ris.mancano.length }).then(() => router.refresh()).catch(() => undefined);
  };
  const cambia = (v: keyof CostiOra, s: string) => {
    const n = Number(s.replace(",", "."));
    if (!Number.isFinite(n) || n < 0) return;
    const nuovi = { ...costi, [v]: n };
    setCosti(nuovi);
    try { localStorage.setItem(CHIAVE, JSON.stringify(Object.fromEntries(Object.entries(nuovi).filter(([k]) => !k.startsWith("trasf"))))); } catch { /* ok */ }
  };

  const cambiati = costiCambiati(costi, base);
  const rimetti = () => { setCosti(base); try { localStorage.removeItem(CHIAVE); } catch { /* ok */ } };
  const bottoneRimetti = <button type="button" className="btn-secondary mt-2" onClick={rimetti}>Rimetti quelli di partenza</button>;

  const tabella = (titolo: string, per: Record<string, OreMeta>, voci: readonly (keyof OreMeta)[], glsOre: OreMeta | null, guida: { cosa: string; da: string; come?: string; perche?: string }) => (
    <section className="card p-4 md:p-5">
      <h2 className="text-[19px] font-semibold">{titolo}<Guida {...guida} /></h2>
      <div className="mt-2 overflow-x-auto">
        <table className="table-base text-sm">
          <thead><tr><th>Voce</th><th className="text-right">Totale</th>{STATION_ORDINE.map((s) => <th key={s} className="text-right">{s}</th>)}<th className="text-right">GLS</th></tr></thead>
          <tbody>
            {voci.map((v) => (
              <tr key={v}>
                <td>{ETICHETTE_META[v]}</td>
                <td className="text-right font-semibold">{ore(STATION_ORDINE.reduce((a, s) => a + (per[s]?.[v] ?? 0), 0))}</td>
                {STATION_ORDINE.map((s) => <td key={s} className="text-right">{per[s] ? ore(per[s][v]) : "—"}</td>)}
                <td className="text-right">{glsOre ? ore(glsOre[v]) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );

  return (
    <div className="flex flex-col gap-5">
      <section className="card flex flex-wrap items-end gap-4 p-4">
        <SelettoreMese value={p.mese} href="/costi/meta-mese" />
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-ink-muted">Stima fino al giorno</span>
          <input type="number" min={1} max={gMese} className="input h-11 w-24" value={giorno} onChange={(e) => { const n = Math.min(gMese, Math.max(1, Number(e.target.value) || 1)); setGiorno(n); setRis(null); }} />
        </label>
        <p className="max-w-md text-sm text-ink-muted">Metti l&apos;ultimo giorno che i tracking coprono per intero (di solito la domenica prima del terzo lunedì). Il mese ha {gMese} giorni.</p>
      </section>

      <section className="card p-4 text-sm">
        <h2 className="text-[19px] font-semibold">Cosa serve<Guida cosa={"Quali file ci sono già e quali mancano per fare la stima di metà mese."} da={p.puoArchivio ? "i tracking caricati in Presenze → Archivio file, e il file presenze GLS" : "i tracking già caricati in Presenze o trascinati qui, e il file presenze GLS"} perche={"Se manca una station la stima esce più bassa del vero."} /></h2>
        <h3 className="mt-2 font-semibold">1. I tracking, dopo la verifica</h3>
        <ul className="mt-1 flex flex-col gap-1">
          <li className="flex items-start gap-2"><span className={`mt-1.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full ${!archivioLetto ? "bg-warn" : !tracking.mancano.length ? "bg-ok" : tracking.ci ? "bg-warn" : "bg-danger"}`} aria-hidden />
            <span className="min-w-0"><b>{archivioLetto ? tracking.frase : "Tracking: guardo quali ci sono"}</b>.{archivioLetto && sito.errore && <span className="text-danger [overflow-wrap:anywhere]"> Qualcosa non è andato con i file sul sito: {sito.errore}.</span>}{p.puoArchivio && archivioLetto && <> {tracking.incerto ? "Quali ci sono si vede in" : tracking.mancano.length ? "Caricali in" : "Per cambiarne uno:"} <a className="font-semibold text-brand underline" href={`/presenze/archivio?mese=${p.mese}`} target="_blank" rel="noopener">Presenze → Archivio file</a> <span className="text-ink-muted">(si apre in un&apos;altra scheda: quando torni qui rileggo l&apos;archivio da solo)</span></>}</span></li>
        </ul>
        <p className="mt-1 text-ink-muted">Se non l&apos;hai ancora fatta, prima c&apos;è la <Link className="underline" href={PASSO.verifica(p.mese).href}>Verifica tracking</Link>: un errore nel tracking diventa un errore nella stima.</p>
        <h3 className="mt-3 font-semibold">2. Le presenze GLS</h3>
        <ul className="mt-1 flex flex-col gap-1">
          <li className="flex items-start gap-2"><span className={`mt-1.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full ${gls ? "bg-ok" : "bg-warn"}`} aria-hidden /><span>Presenze GLS di {it(p.mese)} {gls ? `— ${gls.nome}${gls.chi ? `, caricato ${gls.chi}` : ""}` : ripresa.cerco ? "— le cerco tra i file già caricati…" : "— non caricate: la colonna GLS resta vuota"}</span></li>
        </ul>
        {gls?.chi && <p className="mt-2 text-ink-muted">Le presenze GLS le ho aperte da solo: se trascini un file nuovo dello stesso mese, prende il loro posto.</p>}
        {!gls && ripresa.nonAperti.map((x) => <p key={x} role="alert" className="mt-2 text-warn [overflow-wrap:anywhere]">C&apos;è già il file «{x}», ma non sono riuscito ad aprirlo: trascinalo qui sotto.</p>)}
        <p className="mt-2 text-ink-muted">Questo elenco vale solo per la stima di metà mese: sono i file del mese scelto, quindi a mese in corso è normale che manchino. Il tracking dei mesi chiusi si salva con Presenze → Fine mese e il suo stato è nei Controlli («Presenze del mese scorso salvate»).</p>
        <p className="mt-2 text-ink-muted">Il file presenze GLS è <b>{nomePresenzeGls(p.mese)}</b> e si trova qui: <span className="font-mono text-[13px]">{PERCORSO_PRESENZE_GLS.join(" › ")}</span>. Serve solo il file <b>Delivery</b>, non il Magazzino.</p>
      </section>

      <Dropzone riservato condividi="a-parte" titolo={ZONA} scritta={p.puoArchivio ? "File presenze GLS del mese" : undefined} tipi={p.puoArchivio ? ["gls-mese"] : undefined} nonApribili={p.puoFile ? [] : ["file-gls"]} multiple accept=".xlsx,.xlsm" lavoro={lavoro} onFiles={aggiungi}
        testo={p.puoArchivio ? <>Trascina qui il file <b>presenze GLS Delivery</b> di {it(p.mese)}: se qualcuno l&apos;ha già caricato e puoi vederlo, si apre da solo. I tracking si caricano in Presenze → Archivio file.</> : <>Trascina qui i <b>tracking SIC e STD</b> già verificati (se li hai caricati in Presenze sono già qui) e il file <b>presenze GLS Delivery</b> di {it(p.mese)} (anche questo si apre da solo, se qualcuno l&apos;ha già caricato e puoi vederlo). Il tipo si riconosce dal contenuto. {suSito ? "I tracking vanno anche sul sito, come in Presenze, e prendono il posto di quelli della stessa station e degli stessi mesi." : "I tracking restano solo in questo browser: per metterli sul sito serve chi può caricare i file."}</>} />
      {daRicalcolare && <p role="status" className="rounded-control bg-warn-soft px-3 py-2 text-sm text-warn">I tracking in archivio sono cambiati dopo la stima: premi di nuovo «Calcola la stima».</p>}
      {nonPresi.length > 0 && <div role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger"><p className="font-semibold">{nonPresi.length === 1 ? "Un file non è entrato." : `${nonPresi.length} file non sono entrati.`}</p><ul className="mt-1">{nonPresi.map((m) => <li key={m} className="break-words">{m}</li>)}</ul></div>}
      {msg.length > 0 && <ul className="text-sm text-ink-muted">{msg.map((m) => <li key={m}>{m}</li>)}</ul>}

      {cambiati.length > 0 && (
        <div role="status" className="rounded-control bg-warn-soft px-3 py-2 text-sm text-warn">
          <p className="font-semibold">{cambiati.length === 1 ? "Un costo orario cambiato su questo computer." : `${cambiati.length} costi orari cambiati su questo computer.`}</p>
          <p className="mt-1">La stima qui li usa: fatta da un altro computer può dare un numero diverso. {cambiati.map((c) => `${ETICHETTE_META[c.voce]}: ${eur(c.ora)} € invece di ${eur(c.partenza)} €`).join(" · ")}.</p>
          {bottoneRimetti}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <h2 className="w-full text-[19px] font-semibold">3. Calcola la stima</h2>
        <button type="button" className="btn btn-primary" disabled={lavoro || !p.canRun || archivio.length === 0} onClick={calcola}>{lavoro ? stato || "Lavoro…" : `Calcola la stima al ${giorno}/${p.mese.slice(5)}`}</button>
        {!p.canRun && <span className="text-sm text-ink-muted">Il tuo ruolo può solo guardare.</span>}
        {errore && <p role="alert" className="text-sm text-danger">{errore}</p>}
      </div>

      {ris && stima && tot && (
        <>
          {ris.mancano.length > 0 && <p role="alert" className="card border-warn p-3 text-sm"><b>Stima incompleta</b>: mancano {ris.mancano.join(", ")}. I totali qui sotto non li comprendono.{tracking.incerto && <> I file del sito non li ho letti tutti: possono esserci già. Ricarica la pagina e rifai la stima.</>}{gls && !ris.glsSic && <> Il file presenze GLS adesso c&apos;è: premi di nuovo «Calcola la stima» per contarlo.</>}</p>}
          <section className="card p-4 md:p-5">
            <h2 className="text-[19px] font-semibold">Totali stimati di {it(p.mese)}<Guida cosa={"Il costo stimato del personale: fino al giorno scelto e proiettato sul mese intero, per Amazon dipendenti, Amazon somministrati e GLS."} da={"i tracking delle presenze del mese, il file presenze GLS e i costi orari scritti qui sotto"} come={"Ore di ogni voce × il suo costo orario. Mese intero = totale fino al giorno ÷ giorni contati × giorni del mese. L'ultima colonna è il mese intero ÷ 3 × 4. Per i dipendenti Amazon non si contano le ore Standard."} perche={"È il numero da mandare a metà mese, prima di avere i tracking completi."} /></h2>
            <div className="mt-2 overflow-x-auto">
              <table className="table-base text-sm">
                <thead><tr><th /><th className="text-right">Fino al {ris.giorno}</th><th className="text-right">Mese intero ({gMese} gg)</th><th className="text-right">Mese intero /3 ×4</th></tr></thead>
                <tbody>
                  <tr><td>Amazon SIC (parte variabile, senza Standard)</td><td className="text-right">{eur(tot.sic.alGiorno)}</td><td className="text-right font-semibold">{eur(tot.sic.mese)}</td><td className="text-right">{eur(tot.sic.quattroTerzi)}</td></tr>
                  <tr><td>Amazon STD</td><td className="text-right">{eur(tot.std.alGiorno)}</td><td className="text-right font-semibold">{eur(tot.std.mese)}</td><td className="text-right">{eur(tot.std.quattroTerzi)}</td></tr>
                  <tr><td>GLS (dipendenti {eur(tot.glsSic)} + somministrati {eur(tot.glsStd)})</td><td className="text-right">{ris.glsSic ? eur(tot.gls.alGiorno) : "—"}</td><td className="text-right font-semibold">{ris.glsSic ? eur(tot.gls.mese) : "—"}</td><td className="text-right">{ris.glsSic ? eur(tot.gls.quattroTerzi) : "—"}</td></tr>
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-sm text-ink-muted">Mese intero = totale fino al giorno ÷ {ris.giorno} × {gMese}. {ris.sesto > 0 && <>Festivo lavorato come 6° giorno: {ore(ris.sesto)} ore passate dal 50% al 65%.</>}</p>
            <h3 className="mt-4 font-semibold">4. Scarica il foglio e copialo nel file</h3>
            <div className="mt-2 flex flex-wrap gap-3">
              <button type="button" className="btn btn-primary" onClick={scaricaFoglio}>Scarica il foglio {nomeFoglioMeta(p.mese)}</button>
            </div>
            <div className="mt-4 rounded-control border border-line p-3 text-sm">
              <p className="font-semibold">Come metterlo nel file che si allega alla mail</p>
              <ol className="mt-1 list-decimal pl-5">
                <li>Apri il file <b>{NOME_FILE_STIMA}</b>. Si trova qui: <span className="font-mono text-[13px]">{PERCORSO_FILE_STIMA.join(" › ")}</span></li>
                <li>Apri anche il foglio scaricato. Tasto destro sulla linguetta <b>{nomeFoglioMeta(p.mese)}</b> in basso → <b>Sposta o copia</b>.</li>
                <li>In «Nella cartella» scegli <b>{NOME_FILE_STIMA}</b>, in «Prima del foglio» scegli <b>(sposta alla fine)</b>, spunta <b>Crea una copia</b> e premi OK.</li>
                <li>Se nel file c&apos;è già un foglio {nomeFoglioMeta(p.mese)} di una stima precedente, cancellalo prima (tasto destro → Elimina).</li>
                <li>Salva. Colori e formule sono gli stessi dei mesi precedenti: non c&apos;è altro da sistemare.</li>
              </ol>
            </div>
          </section>

          <section className="card p-4 md:p-5">
            <h2 className="text-[19px] font-semibold">Costo orario usato<Guida cosa={"Il costo di un'ora per ogni voce (e di una trasferta) usato per trasformare le ore in euro."} da={"I valori del tuo foglio di stima, che puoi cambiare qui; le trasferte vengono dalle tariffe di Costo del personale → Parametri."} perche={"Se un costo orario cambia lo correggi qui e i totali si aggiornano."} /></h2>
            <p className="text-sm text-ink-muted">Sono i valori del tuo foglio di ottobre. Se li cambi valgono solo su questo computer. Le trasferte vengono dalle tariffe del sito (GLS: {eur(costi.trasfGls)} €).</p>
            <div className="mt-2 flex flex-wrap gap-3">
              {VOCI_COSTO.map((v) => (
                <label key={v} className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">{ETICHETTE_META[v]}
                  <input className="input h-10 w-28" inputMode="decimal" defaultValue={String(costi[v]).replace(".", ",")} key={`${v}-${costi[v]}`} disabled={v.startsWith("trasf")} onBlur={(e) => cambia(v, e.target.value)} />
                  {cambiati.some((c) => c.voce === v) && <span className="font-normal text-warn">di partenza {eur(base[v])}</span>}
                </label>
              ))}
            </div>
            {cambiati.length > 0 && bottoneRimetti}
          </section>

          {tabella("Ore dipendenti (SIC)", ris.sic, VOCI_META, ris.glsSic, { cosa: "Le ore dei dipendenti per voce, in totale, per station e per GLS, fino al giorno scelto.", da: "i tracking delle presenze SIC del mese e il file presenze GLS", come: "Somma delle ore di ogni voce dal 1° del mese al giorno scelto.", perche: "Sono le ore che, moltiplicate per il costo orario, danno la stima." })}
          {tabella("Ore somministrati (STD)", ris.std, VOCI_COSTO, ris.glsStd, { cosa: "Le ore dei somministrati per voce, in totale, per station e per GLS, fino al giorno scelto.", da: "i tracking delle presenze STD del mese e il file presenze GLS", come: "Somma delle ore di ogni voce dal 1° del mese al giorno scelto.", perche: "Sono le ore che, moltiplicate per il costo orario, danno la stima." })}
        </>
      )}
    </div>
  );
}
