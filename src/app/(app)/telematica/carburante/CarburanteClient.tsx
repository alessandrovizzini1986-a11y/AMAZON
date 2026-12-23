"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SelettoreMese } from "@/components/SelettoreMese";
import { SPIEGAZIONI } from "@/content/spiegazioni";
import { Guida } from "@/components/Guida";

const DA_CARBURANTE = "Il file Q8 delle carte carburante e la telematica Targa dei furgoni (rifornimenti visti dal sensore del serbatoio).";
/** la "i" dei riquadri: i testi già scritti in spiegazioni.ts, più da dove arriva il dato */
function GuidaK({ k, tocca }: { k: string; /** «Tocca il numero per …», aggiunto al «come» */ tocca?: string }) {
  const v = SPIEGAZIONI[k];
  return v ? <Guida cosa={v.cosa} da={DA_CARBURANTE} come={tocca ? `${v.come} ${tocca}` : v.come} perche={v.leggi} /> : null;
}
import { etichettaMese } from "@/lib/mesi";
import { conFlottaDaElenco, conteggiDaIndice, filtraRighe, filtroDaIndirizzo, gruppiAccesi, queryFiltro, unisciRighe, type FiltroCarburante, type FlottaFiltro, type GruppoNascosto } from "@/lib/carburante/filtro";
import { ESITO_LUOGO } from "@/lib/carburante/esporta";
import type { Stato } from "@/domain/carburante/riconciliazione";
import { giustifica, riapri, righeNascoste } from "./actions";
import { GuidaCarburante } from "./GuidaCarburante";
import { LinkPagina } from "./LinkPagina";
import { PannelloDati } from "./PannelloDati";
import { fraseCarburante } from "./sintesi";
import {
  abilitata, EVENTO_DATI, EVENTO_GUIDA, MOTIVI_GIUSTIFICA, MOTIVO_CON_NOTA, NOME_PANNELLO, PAGINE, percorsoMenu, STILE_STATO,
  euro, giornoBreve, giornoLungo, litri, litriConSegno, quando, type DatiVista, type MotivoGiustifica, type RigaVista,
} from "./testi";

const PAGINA = "/telematica/carburante";
const PASSO_RIGHE = 200;
/** righe disegnate subito (ognuna c'è due volte: scheda per il telefono e riga di tabella per il PC); le altre con «Mostra altre» */
const RIGHE_SUBITO = 60;
const num = (x: number) => x.toLocaleString("it-IT");
const apriDati = () => window.dispatchEvent(new Event(EVENTO_DATI));
const BREVE: Record<"SERBATOIO_FERMO" | "LITRI" | "LUOGO" | "SENZA_Q8", string> = { SERBATOIO_FERMO: "serbatoio fermo", LITRI: "discrepanza litri", LUOGO: "luogo diverso", SENZA_Q8: "senza Q8" };
/** giornate = un furgone in un giorno: è l'unità che Furgoni → Il mese riscarica */
const giornate = (n: number) => `${num(n)} ${n === 1 ? "giornata" : "giornate"}`;
/** dal numero delle schede all'elenco (docs/ux-guida/PROMPT_dettaglio_numeri.md): Q8 = righe con un pagamento Q8; ANOMALIE = i quattro tipi gravi; AMMANCO = litri pagati e non entrati, dal valore più alto */
type VistaNumero = Stato | "Q8" | "ANOMALIE" | "AMMANCO";
const ANOMALIE = ["SERBATOIO_FERMO", "LITRI", "LUOGO", "SENZA_Q8"] as const;
const conAmmanco = (r: RigaVista) => (r.stato === "LITRI" || r.stato === "SERBATOIO_FERMO") && (r.deltaLitri ?? 0) < 0;
const NOME_VISTA: Record<VistaNumero, string> = { Q8: "solo le righe con un pagamento Q8", ANOMALIE: "solo le anomalie", AMMANCO: "solo i litri non giustificati, dal valore più alto", SERBATOIO_FERMO: `solo «${BREVE.SERBATOIO_FERMO}»`, LITRI: `solo «${BREVE.LITRI}»`, LUOGO: `solo «${BREVE.LUOGO}»`, SENZA_Q8: `solo «${BREVE.SENZA_Q8}»`, REGOLARE: "solo i regolari", NON_VERIFICABILE: "solo i non verificabili" };
const ID_RIGHE = "righe-carburante";
const vaiAlleRighe = () => requestAnimationFrame(() => document.getElementById(ID_RIGHE)?.scrollIntoView({ behavior: "smooth", block: "start" }));

/** Pulsanti dell'intestazione: aprono guida e pannello (che vivono nella parte interattiva della pagina). */
export function PulsantiIntestazione() {
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <button type="button" className="btn-secondary" onClick={() => window.dispatchEvent(new Event(EVENTO_GUIDA))}>Rivedi guida</button>
      <button type="button" className="btn-secondary" data-guida="alimenta" onClick={apriDati}>{NOME_PANNELLO}</button>
    </div>
  );
}

export function BadgeStato({ stato }: { stato: Stato }) {
  const s = STILE_STATO[stato];
  return <span className={`${s.classe} whitespace-nowrap`} title={`Tipo: ${s.testo} (${s.colore})`}><span aria-hidden>{s.icona}</span>{s.testo}</span>;
}

/** Riga archiviata quando era meno grave: con i dati nuovi è peggiorata, quindi torna tra quelle da guardare. */
function BadgeCambiato({ prima }: { prima: Stato }) {
  return <span className="badge-warn whitespace-nowrap" title={`Era stata archiviata come «${STILE_STATO[prima].testo}»`}><span aria-hidden>⚠️</span>stato cambiato dopo l&apos;archiviazione</span>;
}
const testoCambiato = (prima: Stato) => <>Era stata archiviata come «{STILE_STATO[prima].testo}»: con i dati nuovi è peggiorata, va ricontrollata.</>;

type Avviso = { tono: "warn" | "info"; testo: React.ReactNode };

export function CarburanteClient({ dati, guidaVista, utente, nascosti }: { dati: DatiVista; guidaVista: boolean; utente: string; nascosti: string[] }) {
  const router = useRouter();
  // i filtri stanno solo nell'indirizzo (export, link, ricarica e «Indietro» li vedono uguali); il mese invece ricarica dal server
  const params = useSearchParams();
  const f = useMemo(() => filtroDaIndirizzo(params, dati.mese), [params, dati.mese]);
  const [cambioMese, startCambioMese] = useTransition();
  const [quante, setQuante] = useState(RIGHE_SUBITO);
  const [daGiustificare, setDaGiustificare] = useState<RigaVista | null>(null);
  const [riaprendo, setRiaprendo] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const nomeMese = etichettaMese(dati.mese);
  const meseMin = nomeMese.toLowerCase();
  const giornataOk = abilitata(PAGINE.giornata, nascosti);

  // senza passare dal server (ricalcolare il mese a ogni interruttore costa secondi): Next aggiorna useSearchParams da solo
  const scrivi = (nuovo: FiltroCarburante) => { window.history.replaceState(null, "", `${PAGINA}?${queryFiltro(nuovo)}`); setQuante(RIGHE_SUBITO); };
  const cambia = (x: Partial<FiltroCarburante>) => scrivi({ ...f, ...x });
  const cambiaMese = (m: string) => { if (m === f.mese) return; startCambioMese(() => router.replace(`${PAGINA}?${queryFiltro({ ...f, mese: m })}`, { scroll: false })); };

  // regolari e non verificabili non arrivano con la pagina (sono quasi tutto il mese): si chiedono al server quando si accendono.
  // Dopo un'archiviazione il server rimanda la pagina: le righe chieste prima si buttano e, se servono ancora, si richiedono.
  const [extra, setExtra] = useState<Partial<Record<GruppoNascosto, RigaVista[]>>>({});
  const [erroreCarico, setErroreCarico] = useState(false);
  useEffect(() => { setExtra({}); setErroreCarico(false); }, [dati]);
  const mancanti = gruppiAccesi(f).filter((g) => !dati.caricati.includes(g) && !extra[g]);
  const chiaveMancanti = mancanti.join(",");
  useEffect(() => {
    if (!chiaveMancanti || erroreCarico) return;
    let vivo = true;
    Promise.all(chiaveMancanti.split(",").map(async (g) => [g, await righeNascoste(dati.mese, g as GruppoNascosto)] as const))
      .then((xs) => { if (vivo) setExtra((e) => ({ ...e, ...Object.fromEntries(xs) })); })
      .catch(() => { if (vivo) setErroreCarico(true); });
    return () => { vivo = false; };
  }, [chiaveMancanti, erroreCarico, dati.mese]);
  const caricandoRighe = mancanti.length > 0 && !erroreCarico;
  const tutteRighe = useMemo(() => {
    const aggiunte = (Object.keys(extra) as GruppoNascosto[]).filter((g) => !dati.caricati.includes(g)).flatMap((g) => extra[g] ?? []);
    return aggiunte.length ? unisciRighe(dati.righe, aggiunte) : dati.righe;
  }, [dati.righe, dati.caricati, extra]);

  const targhe = useMemo(() => {
    const t = dati.indice.targhe[f.flotta] ?? [];
    return f.targa && !t.includes(f.targa) ? [f.targa, ...t] : t;
  }, [dati.indice, f.flotta, f.targa]);
  const filtrate = useMemo(() => filtraRighe(tutteRighe, f), [tutteRighe, f]);
  // il numero toccato in una scheda restringe l'elenco (si toglie con «togli il filtro» o cambiando mese)
  const [vista, setVista] = useState<VistaNumero | null>(null);
  useEffect(() => { setVista(null); }, [dati.mese]);
  const righe = useMemo(() => {
    if (!vista) return filtrate;
    if (vista === "Q8") return filtrate.filter((r) => r.q8.length > 0);
    if (vista === "ANOMALIE") return filtrate.filter((r) => (ANOMALIE as readonly Stato[]).includes(r.stato));
    if (vista === "AMMANCO") return filtrate.filter(conAmmanco).sort((a, b) => (b.euro ?? 0) - (a.euro ?? 0));
    return filtrate.filter((r) => r.stato === vista);
  }, [filtrate, vista]);
  /** tocca un numero: accende i gruppi nascosti che servono, filtra l'elenco e ci porta */
  const apriVista = (v: VistaNumero) => {
    const servono: Partial<FiltroCarburante> = v === "Q8" ? { regolari: true, nonVerificabili: true } : v === "REGOLARE" ? { regolari: true } : v === "NON_VERIFICABILE" ? { nonVerificabili: true } : {};
    if (Object.entries(servono).some(([k, x]) => f[k as keyof FiltroCarburante] !== x)) cambia(servono); else setQuante(RIGHE_SUBITO);
    setVista(v); vaiAlleRighe();
  };
  /** anteprima al passaggio di un tipo con poche righe: targa e giorno */
  const anteprimaTipo = (s: Stato) => { const xs = filtrate.filter((r) => r.stato === s); return xs.length > 0 && xs.length <= 10 ? xs.map((r) => [r.targa ?? "furgone non trovato", giornoBreve(r.giorno)] as [string, string]) : null; };
  // schede e conteggi: calcolati sul server su tutte le righe del mese (anche quelle non ancora caricate)
  const conteggi = useMemo(() => conteggiDaIndice(dati.indice, f), [dati.indice, f]);
  const riepilogo = conteggi.riepilogo;
  const archiviate = conteggi.archiviate;
  const nascoste = { regolari: conteggi.regolari, nonVerificabili: conteggi.nonVerificabili };
  const scopeCopertura = useMemo(() => dati.copertura.filter((c) => f.flotta === "TUTTE" || c.flotta === f.flotta), [dati.copertura, f.flotta]);
  // zero anomalie non è "tutto a posto" se mancano i pagamenti Q8 o dei giorni di telematica
  const incompleto = riepilogo.pagamentiQ8 === 0 ? "nessuna transazione Q8 da confrontare" : scopeCopertura.some((c) => c.targa.giorniScaricati < c.targa.giorniDaScaricare) ? "mancano giorni di telematica" : null;
  const tonoAnomalie = riepilogo.anomalie ? "danger" : incompleto ? "neutro" : "ok";

  // avvisi su quello che manca per un incrocio completo
  const avvisi = useMemo(() => {
    const out: Avviso[] = [];
    const [a, m] = dati.mese.split("-").map(Number);
    const ultimoDelMese = `${dati.mese}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0")}`;
    const meseFinito = new Date().toISOString().slice(0, 10) > ultimoDelMese;
    // un file che finisce 1-2 giorni prima può essere solo un fine mese senza rifornimenti: si avvisa da 3 giorni in su
    const sogliaFile = new Date(Date.UTC(a, m - 1, new Date(Date.UTC(a, m, 0)).getUTCDate() - 2)).toISOString().slice(0, 10);
    const versoQ8 = (testo: string) => <LinkPagina href={PAGINE.q8} nascosti={nascosti}>{testo}</LinkPagina>;
    const versoMese = (testo: string) => <LinkPagina href={`${PAGINE.mese}?mese=${dati.mese}`} nascosti={nascosti}>{testo}</LinkPagina>;
    for (const c of scopeCopertura) {
      if (c.q8.transazioni === 0) out.push({ tono: "warn", testo: <><b>{c.flotta}</b>: il file Q8 di {meseMin} non è caricato. {versoQ8(`Caricalo da ${percorsoMenu(PAGINE.q8)}`)}</> });
      else if (meseFinito && c.q8.ultimoGiorno && c.q8.ultimoGiorno < sogliaFile) out.push({ tono: "info", testo: <><b>{c.flotta}</b>: il file Q8 caricato arriva al {giornoLungo(c.q8.ultimoGiorno)}: i rifornimenti dopo quel giorno risultano non verificabili. {versoQ8(`Carica il file completo da ${percorsoMenu(PAGINE.q8)}`)}</> });
      const giorni = c.targa.giorniDaScaricare - c.targa.giorniScaricati;
      if (giorni > 0) out.push({ tono: "warn", testo: <><b>{c.flotta}</b>: {num(giorni)} {giorni === 1 ? "giorno" : "giorni"} di {meseMin} senza telematica scaricata. {versoMese(`Scaricali da ${percorsoMenu(PAGINE.mese)}`)}</> });
      // "da completare" con la stessa regola del pulsante di Furgoni → Il mese: dettaglio assente o senza coordinate
      const senzaOra = Math.max(0, c.targa.rifornimenti - c.targa.conOra), senzaCoordinate = Math.max(0, c.targa.conOra - c.targa.conCoordinate);
      if (c.targa.daCompletare > 0) {
        out.push({ tono: senzaOra > 0 ? "warn" : "info", testo: <><b>{c.flotta}</b>: {giornate(c.targa.daCompletare)} di {meseMin} con rifornimenti senza ora, luogo o coordinate. {versoMese(`Completale da ${percorsoMenu(PAGINE.mese)}`)} con «Scarica ora, luogo e coordinate…»: con l&apos;ora il pagamento si può abbinare, con le coordinate il luogo si confronta a distanza (entro {num(dati.tolleranze.raggioKm)} km) invece che per comune e via.</> });
      } else {
        // niente da riscaricare: il dato manca perché il portale Targa non lo dà
        if (senzaOra > 0) out.push({ tono: "info", testo: <><b>{c.flotta}</b>: per {num(senzaOra)} {senzaOra === 1 ? "rifornimento" : "rifornimenti"} di {meseMin} il portale Targa non dà l&apos;ora: non si possono abbinare e restano non verificabili.</> });
        if (senzaCoordinate > 0) out.push({ tono: "info", testo: <><b>{c.flotta}</b>: per {num(senzaCoordinate)} {senzaCoordinate === 1 ? "rifornimento" : "rifornimenti"} di {meseMin} il portale Targa non dà le coordinate: il luogo si confronta per comune e via.</> });
      }
      if (c.nota) out.push({ tono: "info", testo: <><b>{c.flotta}</b>: {c.nota}</> });
    }
    for (const x of dati.avvisi ?? []) out.push({ tono: "info", testo: x });
    return out;
  }, [scopeCopertura, dati.avvisi, dati.mese, dati.tolleranze.raggioKm, meseMin, nascosti]);

  const onRiapri = async (chiave: string) => {
    setErrore(null); setRiaprendo(chiave);
    try { await riapri(chiave); } catch { setErrore("Non sono riuscito a riaprire la riga. Riprova."); }
    setRiaprendo(null);
  };

  const exportHref = (formato: "xlsx" | "csv") => `/api/carburante/riconciliazione?${queryFiltro(f, { formato })}`;
  const mostrate = righe.slice(0, quante);
  const perStato = riepilogo.perStato;
  const azioni = (r: RigaVista) => ({ riaprendo: riaprendo === r.chiave, onGiustifica: () => { setErrore(null); setDaGiustificare(r); }, onRiapri: () => onRiapri(r.chiave) });

  return (
    <div className="flex flex-col gap-4">
      {/* mese, flotta e targa: tutti i numeri della pagina dipendono da qui, quindi restano sopra */}
      <div className="card flex flex-col gap-3 p-4" data-guida="filtri">
        <div className="flex flex-wrap items-end gap-3">
          <SelettoreMese value={dati.mese} onChange={cambiaMese} ricorda={false} mesiAvanti={0} />
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-ink-muted">Flotta</span>
            <select className="input h-11 w-auto" value={f.flotta} onChange={(e) => { const fl = e.target.value as FlottaFiltro; scrivi(conFlottaDaElenco(f, fl, dati.indice.targhe[fl] ?? [])); }}>
              <option value="TUTTE">Tutte</option>
              {dati.copertura.map((c) => <option key={c.flotta} value={c.flotta}>{c.flotta}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-ink-muted">Targa</span>
            <select className="input h-11 w-auto min-w-[9rem]" value={f.targa ?? ""} onChange={(e) => cambia({ targa: e.target.value || null })}>
              <option value="">Tutte ({targhe.length})</option>
              {targhe.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <div className="flex flex-wrap gap-2 md:ml-auto" data-guida="export">
            <a className="btn-secondary" href={exportHref("xlsx")}>Excel</a>
            <a className="btn-secondary" href={exportHref("csv")}>CSV</a>
          </div>
        </div>
        {cambioMese && <p className="text-sm text-ink-muted" role="status">Carico il mese scelto: il calcolo richiede qualche secondo…</p>}
      </div>

      {/* la risposta: cosa c'è da guardare e su quante righe il controllo ha potuto lavorare (copertura dichiarata in testa) */}
      <p className="text-[19px] font-bold leading-snug md:text-[22px]">{fraseCarburante({ mese: meseMin, anomalie: riepilogo.anomalie, litriMancanti: riepilogo.litriMancanti, euroMancanti: riepilogo.euroMancanti, righe: Object.values(perStato).reduce((t, n) => t + n, 0), nonVerificabili: perStato.NON_VERIFICABILE, incompleto: incompleto ?? (scopeCopertura.some((c) => c.q8.transazioni === 0) ? "manca il file Q8 di una delle due flotte" : null) })}</p>
      {/* schede: riepilogo della flotta (e targa) scelta; le righe archiviate non contano */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-guida="schede">
        <div className="card p-3 md:p-4">
          <div className="flex items-center text-xs font-semibold uppercase tracking-wide text-ink-muted">Transazioni Q8 analizzate<GuidaK k="carburante.transazioni" tocca="Tocca il numero per l'elenco delle righe con un pagamento Q8, regolari e non verificabili compresi." /></div>
          <button type="button" className="mt-1 text-2xl font-bold tabular-nums hover:text-brand hover:underline" aria-pressed={vista === "Q8"} aria-label={`Transazioni Q8 analizzate: ${num(riepilogo.pagamentiQ8)}. Apri l'elenco`} onClick={() => apriVista("Q8")}>{num(riepilogo.pagamentiQ8)}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></button>
          <div className="text-xs text-ink-muted">{f.flotta === "TUTTE" ? "DER2 e GLS" : f.flotta}{f.targa ? ` · ${f.targa}` : ""} · {nomeMese}</div>
        </div>
        <div className="card relative overflow-hidden p-3 pl-4 md:p-4 md:pl-5">
          <span aria-hidden className={`absolute inset-y-0 left-0 w-1 ${tonoAnomalie === "danger" ? "bg-danger" : tonoAnomalie === "ok" ? "bg-ok" : "bg-ink-faint"}`} />
          <div className="flex items-center text-xs font-semibold uppercase tracking-wide text-ink-muted">Anomalie<GuidaK k="carburante.anomalie" tocca="Tocca il numero per l'elenco delle sole anomalie, o il numero di un tipo per vedere solo quel tipo." /></div>
          <button type="button" className={`mt-1 text-2xl font-bold tabular-nums hover:underline ${tonoAnomalie === "danger" ? "text-danger" : tonoAnomalie === "ok" ? "text-ok" : "text-ink"}`} aria-pressed={vista === "ANOMALIE"} aria-label={`Anomalie: ${num(riepilogo.anomalie)}. Apri l'elenco`} onClick={() => apriVista("ANOMALIE")}>{num(riepilogo.anomalie)}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></button>
          {incompleto && <div className="text-xs font-medium text-ink-muted">Dati incompleti: {incompleto}</div>}
          <ul className="mt-1 flex flex-col text-xs text-ink-muted">
            {ANOMALIE.map((s) => { const a = anteprimaTipo(s); return (
              <li key={s} className="group relative">
                <button type="button" className={`text-left hover:text-brand hover:underline ${vista === s ? "font-semibold text-ink" : ""}`} aria-pressed={vista === s} onClick={() => apriVista(s)}><span aria-hidden>{STILE_STATO[s].icona}</span> {num(perStato[s])} {BREVE[s]}</button>
                {a && <span role="tooltip" className="pointer-events-none absolute left-0 top-full z-30 mt-1 hidden w-[min(300px,80vw)] rounded-control border border-line bg-surface-raised p-2 text-sm text-ink shadow-lg group-focus-within:block group-hover:block">{a.map(([t, g], i) => <span key={`${t}|${i}`} className="flex justify-between gap-4"><span>{t}</span><span className="font-mono">{g}</span></span>)}</span>}
              </li>
            ); })}
          </ul>
        </div>
        <div className="card p-3 md:p-4">
          <div className="flex items-center text-xs font-semibold uppercase tracking-wide text-ink-muted">Litri non giustificati<GuidaK k="carburante.litri" tocca="Tocca il numero per l'elenco delle righe con litri mancanti, dal valore più alto." /></div>
          <button type="button" className={`mt-1 text-2xl font-bold tabular-nums hover:underline ${riepilogo.litriMancanti ? "text-warn" : ""}`} aria-pressed={vista === "AMMANCO"} aria-label={`Litri non giustificati: ${litri(riepilogo.litriMancanti)}. Apri l'elenco`} onClick={() => apriVista("AMMANCO")}>{litri(riepilogo.litriMancanti)}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></button>
          <div className="text-xs text-ink-muted">pagati ma non entrati nel serbatoio</div>
        </div>
        <div className="card p-3 md:p-4">
          <div className="flex items-center text-xs font-semibold uppercase tracking-wide text-ink-muted">Valore stimato dell&apos;ammanco<GuidaK k="carburante.euro" tocca="Tocca il numero per l'elenco delle righe con litri mancanti, dal valore più alto." /></div>
          <button type="button" className={`mt-1 text-2xl font-bold tabular-nums hover:underline ${riepilogo.euroMancanti ? "text-danger" : ""}`} aria-pressed={vista === "AMMANCO"} aria-label={`Valore stimato dell'ammanco: ${euro(riepilogo.euroMancanti)}. Apri l'elenco`} onClick={() => apriVista("AMMANCO")}>{euro(riepilogo.euroMancanti)}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></button>
          <div className="text-xs text-ink-muted">IVA esclusa, al prezzo pagato</div>
        </div>
        <div className="card flex flex-wrap items-center justify-between gap-2 p-3">
          <span className="flex items-center text-sm text-ink-muted"><span aria-hidden className="mr-1">{STILE_STATO.REGOLARE.icona}</span>Regolari<GuidaK k="carburante.regolari" tocca="Tocca il numero per vedere solo i regolari; ritoccalo per nasconderli." /></span>
          <button type="button" className="flex items-center gap-2 hover:text-brand" aria-pressed={f.regolari} aria-label={`Regolari: ${num(perStato.REGOLARE)}. ${f.regolari ? "Nascondi" : "Mostra"}`} onClick={() => { if (f.regolari) { cambia({ regolari: false }); if (vista === "REGOLARE") setVista(null); } else apriVista("REGOLARE"); }}>
            <span className="text-lg font-semibold tabular-nums hover:underline">{num(perStato.REGOLARE)}</span>
            <span className="text-xs font-medium text-brand underline">{f.regolari ? "nascondi" : "mostra"}</span>
          </button>
        </div>
        <div className="card flex flex-wrap items-center justify-between gap-2 p-3">
          <span className="flex items-center text-sm text-ink-muted"><span aria-hidden className="mr-1">{STILE_STATO.NON_VERIFICABILE.icona}</span>Non verificabili<GuidaK k="carburante.nonVerificabili" tocca="Tocca il numero per vedere solo i non verificabili; ritoccalo per nasconderli." /></span>
          <button type="button" className="flex items-center gap-2 hover:text-brand" aria-pressed={f.nonVerificabili} aria-label={`Non verificabili: ${num(perStato.NON_VERIFICABILE)}. ${f.nonVerificabili ? "Nascondi" : "Mostra"}`} onClick={() => { if (f.nonVerificabili) { cambia({ nonVerificabili: false }); if (vista === "NON_VERIFICABILE") setVista(null); } else apriVista("NON_VERIFICABILE"); }}>
            <span className="text-lg font-semibold tabular-nums hover:underline">{num(perStato.NON_VERIFICABILE)}</span>
            <span className="text-xs font-medium text-brand underline">{f.nonVerificabili ? "nascondi" : "mostra"}</span>
          </button>
        </div>
        <p className="col-span-2 self-center text-xs text-ink-muted">
          Il sito ha riconosciuto il furgone abituale di {num(dati.appreso.carteAbituali)} {dati.appreso.carteAbituali === 1 ? "carta" : "carte"} e il posto di {num(dati.appreso.distributoriLocalizzati)} {dati.appreso.distributoriLocalizzati === 1 ? "distributore" : "distributori"}. Le righe archiviate non contano nei totali.
        </p>
      </div>

      {/* la copertura per esteso, accanto ai numeri (prompt «sito intelligente», fase 1) */}
      {(() => {
        const tutte = Object.values(perStato).reduce((t, n) => t + n, 0), nv = perStato.NON_VERIFICABILE;
        if (!tutte) return null;
        return (
          <p className={`rounded-control px-3 py-2 text-sm ${nv / tutte > 0.25 ? "bg-warn-soft" : "bg-surface-sunken"}`}>
            <b>Copertura: {num(tutte - nv)} righe su {num(tutte)} si possono verificare ({Math.round(((tutte - nv) / tutte) * 100)}%)</b>; le altre {num(nv)} non sono verificabili (furgone senza telematica, giorno non scaricato, ora mancante o file Q8 che non arriva fin lì). Anomalie e regolari valgono solo per le righe verificabili.
            <Guida cosa="Su quante righe del mese il confronto tra Q8 e telematica ha potuto lavorare." da="Le stesse righe delle schede qui sopra: pagamenti Q8 e rifornimenti visti dalla telematica." come="Righe verificabili = tutte le righe meno le non verificabili; percentuale sulle righe totali della flotta e del mese scelti." perche="Zero anomalie su poche righe verificabili non vuol dire che è tutto a posto." />
          </p>
        );
      })()}

      {avvisi.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label="Cosa manca per un incrocio completo">
          {avvisi.map((a, k) => (
            <li key={k} className={`flex gap-2 rounded-control border px-3 py-2 text-sm ${a.tono === "warn" ? "border-warn/30 bg-warn-soft text-[#6b4000]" : "border-info/30 bg-info-soft text-ink"}`}>
              <span aria-hidden>{a.tono === "warn" ? "⚠️" : "ℹ️"}</span><span>{a.testo}</span>
            </li>
          ))}
          <li className="text-xs text-ink-muted">Passi e mesi caricati: <button type="button" className="font-medium text-brand underline" onClick={apriDati}>{NOME_PANNELLO}</button></li>
        </ul>
      )}

      {errore && <p className="text-sm text-danger" role="alert">{errore}</p>}

      {/* quali righe si vedono nell'elenco: le caselle stanno accanto all'elenco che cambiano */}
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <label className="inline-flex cursor-pointer items-center gap-2"><input type="checkbox" checked={f.regolari} onChange={(e) => cambia({ regolari: e.target.checked })} />Mostra anche i regolari <span className="text-ink-muted">({num(nascoste.regolari)})</span></label>
        <label className="inline-flex cursor-pointer items-center gap-2"><input type="checkbox" checked={f.nonVerificabili} onChange={(e) => cambia({ nonVerificabili: e.target.checked })} />Mostra i non verificabili <span className="text-ink-muted">({num(nascoste.nonVerificabili)})</span></label>
        <label className="inline-flex cursor-pointer items-center gap-2"><input type="checkbox" checked={f.archiviate} onChange={(e) => cambia({ archiviate: e.target.checked })} />Mostra archiviate <span className="text-ink-muted">({num(archiviate)})</span></label>
      </div>

      <div id={ID_RIGHE} className="flex scroll-mt-4 flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="text-ink-muted">{vista && <><b className="text-ink">{NOME_VISTA[vista]}</b> <button type="button" className="font-medium text-brand underline" onClick={() => setVista(null)}>togli il filtro</button> · </>}{righe.length === 0 ? "Nessuna riga" : `${num(righe.length)} ${righe.length === 1 ? "riga" : "righe"}`}{caricandoRighe ? " (altre in arrivo)" : erroreCarico ? " (mancano le righe non caricate)" : ""}, {vista === "AMMANCO" ? "dal valore più alto" : "dalla più grave"}; {f.regolari ? "regolari inclusi" : "regolari nascosti"}, {f.nonVerificabili ? "non verificabili inclusi" : "non verificabili nascosti"}.<Guida cosa="L'elenco qui sotto: una riga per ogni pagamento Q8 o rifornimento visto dalla telematica, con giorno e ora, furgone, tipo, litri pagati, litri entrati nel serbatoio, differenza e luogo." da="Le transazioni delle carte Q8, dal file del portale Q8 Flotte caricato nel sito, e i rifornimenti rilevati dalla telematica Targa, scaricata ogni notte." come="Un pagamento e un rifornimento sono lo stesso se ora, litri e luogo coincidono entro le tolleranze, scritte in «Prerequisiti e file da caricare». In cima le righe più gravi." perche="Per trovare il gasolio pagato che non è entrato nei furgoni." /></span>
      </div>

      {/* stato vuoto: è anche il bersaglio delle tappe "tabella" e "azioni" della guida (con "vuoto" la guida lo dice) */}
      {erroreCarico && (
        <p className="text-sm text-danger" role="alert">Non sono riuscito a caricare le righe nascoste. <button type="button" className="font-medium underline" onClick={() => setErroreCarico(false)}>Riprova</button></p>
      )}
      {caricandoRighe && <p className="text-sm text-ink-muted" role="status">Carico le righe {mancanti.map((g) => (g === "REGOLARE" ? "regolari" : "non verificabili")).join(" e ")}…</p>}

      {dati.indice.totaleRighe === 0 ? (
        <p className="card p-4 text-sm text-ink-muted" data-guida="tabella azioni vuoto">Per {meseMin} non ci sono né pagamenti Q8 né rifornimenti di DER2 e GLS. Carica il file Q8 e scarica la telematica: <button type="button" className="font-medium text-brand underline" onClick={apriDati}>{NOME_PANNELLO.toLowerCase()}</button>.</p>
      ) : righe.length === 0 && caricandoRighe ? (
        <p className="card p-4 text-sm text-ink-muted" data-guida="tabella azioni vuoto">Carico le righe…</p>
      ) : righe.length === 0 ? (
        <p className="card p-4 text-sm text-ink-muted" data-guida="tabella azioni vuoto">{vista ? <>Nessuna riga: {NOME_VISTA[vista]}. <button type="button" className="font-medium text-brand underline" onClick={() => setVista(null)}>Togli il filtro</button>. </> : null}Con questi filtri non c&apos;è niente da guardare. Accendi «Mostra anche i regolari» o «Mostra i non verificabili» per vedere tutte le righe.</p>
      ) : (
        <>
          {/* telefono e tablet: una scheda per riga, tutto leggibile senza scorrere di lato */}
          <ul className="flex flex-col gap-3 lg:hidden" data-guida="tabella">
            {mostrate.map((r, k) => <SchedaRiga key={r.chiave} r={r} prima={k === 0} giornataOk={giornataOk} {...azioni(r)} />)}
          </ul>
          <div className="card hidden overflow-x-auto p-0 lg:block" data-guida="tabella">
            <table className="w-full min-w-[1080px] text-sm">
              <thead>
                <tr className="text-left text-xs text-ink-muted">
                  <th className="whitespace-nowrap bg-[#f9fafb] px-3 py-2">Data e ora</th>
                  <th className="whitespace-nowrap px-3 py-2">Targa e flotta</th>
                  <th className="px-3 py-2">Tipo</th>
                  <th className="whitespace-nowrap px-3 py-2 text-right">Litri Q8</th>
                  <th className="whitespace-nowrap px-3 py-2 text-right">Litri Targa</th>
                  <th className="whitespace-nowrap px-3 py-2 text-right">Delta litri e €</th>
                  <th className="px-3 py-2">Luogo Q8 e posizione Targa</th>
                  <th className="px-3 py-2">Azioni</th>
                </tr>
              </thead>
              {mostrate.map((r, k) => <RigaTabella key={r.chiave} r={r} prima={k === 0} giornataOk={giornataOk} {...azioni(r)} />)}
            </table>
          </div>
        </>
      )}
      {righe.length > quante && (
        <button type="button" className="btn-secondary self-start" onClick={() => setQuante((q) => q + PASSO_RIGHE)}>Mostra altre {num(Math.min(PASSO_RIGHE, righe.length - quante))} (ne restano {num(righe.length - quante)})</button>
      )}

      {daGiustificare && <DialogGiustifica key={daGiustificare.chiave} riga={daGiustificare} mese={dati.mese} onChiudi={() => setDaGiustificare(null)} />}
      <PannelloDati dati={dati} nascosti={nascosti} />
      <GuidaCarburante vista={guidaVista} tolleranze={dati.tolleranze} utente={utente} nascosti={nascosti} />
    </div>
  );
}

type PropsRiga = { r: RigaVista; prima: boolean; giornataOk: boolean; riaprendo: boolean; onGiustifica: () => void; onRiapri: () => void };

const hrefGiornata = (r: RigaVista) => (r.targa ? `${PAGINE.giornata}?station=${encodeURIComponent(r.flotta)}&giorno=${r.giorno}&targa=${encodeURIComponent(r.targa)}` : null);

/** "Apri la giornata" se la pagina è abilitata per l'utente; altrimenti lo dice, senza link */
function ApriGiornata({ r, giornataOk, className }: { r: RigaVista; giornataOk: boolean; className: string }) {
  const href = hrefGiornata(r);
  if (!href) return null;
  if (!giornataOk) return <span className="text-xs text-ink-muted">Giornata: pagina non abilitata per il tuo utente</span>;
  return <Link className={className} href={href}>Apri la giornata</Link>;
}

function RigaTabella({ r, prima, giornataOk, riaprendo, onGiustifica, onRiapri }: PropsRiga) {
  const carte = [...new Set(r.q8.map((q) => q.identificativo).filter(Boolean))];
  const ammanco = (r.stato === "LITRI" || r.stato === "SERBATOIO_FERMO") && (r.deltaLitri ?? 0) < 0;
  return (
    <tbody className={`border-t border-line ${r.archiviata ? "bg-surface text-ink-muted" : ""}`}>
      <tr className="align-top">
        <td className="whitespace-nowrap px-3 pb-1 pt-2 tabular-nums">
          <div className="font-medium text-ink">{giornoBreve(r.giorno)}</div>
          <div className="text-xs">Q8 {r.oraQ8 ?? "—"}</div>
          <div className="text-xs">Targa {r.oraTarga ?? "—"}</div>
        </td>
        <td className="whitespace-nowrap px-3 pb-1 pt-2">
          <div className="font-medium text-ink">{r.targa ?? <span className="font-normal text-ink-muted">furgone non trovato</span>}</div>
          <div className="text-xs text-ink-muted">{r.flotta}</div>
        </td>
        <td className="px-3 pb-1 pt-2">
          <div className="flex flex-col items-start gap-1"><BadgeStato stato={r.stato} />{r.statoCambiato && <BadgeCambiato prima={r.statoCambiato.prima} />}</div>
        </td>
        <td className="whitespace-nowrap px-3 pb-1 pt-2 text-right tabular-nums">{litri(r.litriQ8)}</td>
        <td className="whitespace-nowrap px-3 pb-1 pt-2 text-right tabular-nums">{litri(r.litriTarga)}</td>
        <td className="whitespace-nowrap px-3 pb-1 pt-2 text-right tabular-nums">
          <div className={ammanco ? "font-semibold text-danger" : ""}>{litriConSegno(r.deltaLitri)}</div>
          {r.euro !== null && <div className="text-xs">≈ {euro(r.euro)}</div>}
        </td>
        <td className="min-w-[15rem] max-w-[22rem] px-3 pb-1 pt-2">
          <div><span className="text-xs text-ink-muted">Q8: </span>{r.luogoQ8 ?? "—"}</div>
          <div><span className="text-xs text-ink-muted">Targa: </span>{r.luogoTarga ?? "—"}</div>
          {r.luogo !== "IGNOTO" && <div className={`text-xs ${r.luogo === "DIVERSO" ? "font-medium text-warn" : "text-ink-muted"}`}>{ESITO_LUOGO[r.luogo]}{r.distanzaKm !== null ? `, ${r.distanzaKm.toLocaleString("it-IT")} km` : ""}</div>}
        </td>
        <td className="px-3 pb-1 pt-2" data-guida={prima ? "azioni" : undefined}>
          <div className="flex flex-col items-start gap-1.5">
            <ApriGiornata r={r} giornataOk={giornataOk} className="whitespace-nowrap text-sm font-medium text-brand underline" />
            {r.archiviata
              ? <button type="button" className="btn-secondary whitespace-nowrap px-2.5 py-1 text-xs" disabled={riaprendo} onClick={onRiapri}>{riaprendo ? "Riapro…" : "Riapri"}</button>
              : <button type="button" className="btn-secondary whitespace-nowrap px-2.5 py-1 text-xs" onClick={onGiustifica}>Giustifica / Archivia</button>}
          </div>
        </td>
      </tr>
      <tr>
        <td aria-hidden className="px-3 pb-2" />
        <td colSpan={7} className="px-3 pb-2 text-[13px]">
          <span className="text-ink">{r.motivo}</span>
          {(carte.length > 0 || r.abituale) && (
            <span className="ml-2 text-xs text-ink-muted">
              {carte.length > 0 && <>Carta {carte.join(", ")}</>}
              {carte.length > 0 && r.abituale && " · "}
              {r.abituale && <>furgone abituale {r.abituale.targa} ({r.abituale.volte} rifornimenti su {r.abituale.su})</>}
            </span>
          )}
          {r.statoCambiato && <div className="mt-1 text-xs text-[#6b4000]">{testoCambiato(r.statoCambiato.prima)}</div>}
          {r.archiviata && (
            <div className="mt-1 text-xs">
              <span className="badge-neutral mr-1.5">Archiviata</span>
              <b>{r.archiviata.motivo}</b>{r.archiviata.nota ? ` — ${r.archiviata.nota}` : ""} · da {r.archiviata.da}, il {quando(r.archiviata.il)}
            </div>
          )}
        </td>
      </tr>
    </tbody>
  );
}

/** La stessa riga come scheda, per telefono e tablet. */
function SchedaRiga({ r, prima, giornataOk, riaprendo, onGiustifica, onRiapri }: PropsRiga) {
  const carte = [...new Set(r.q8.map((q) => q.identificativo).filter(Boolean))];
  const ammanco = (r.stato === "LITRI" || r.stato === "SERBATOIO_FERMO") && (r.deltaLitri ?? 0) < 0;
  return (
    <li className={`card flex flex-col gap-2 p-3 text-sm ${r.archiviata ? "bg-surface text-ink-muted" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex flex-wrap items-center gap-1.5"><BadgeStato stato={r.stato} />{r.statoCambiato && <BadgeCambiato prima={r.statoCambiato.prima} />}</span>
        <span className="tabular-nums text-xs text-ink-muted">{giornoBreve(r.giorno)} · Q8 {r.oraQ8 ?? "—"} · Targa {r.oraTarga ?? "—"}</span>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-semibold text-ink">{r.targa ?? <span className="font-normal text-ink-muted">furgone non trovato</span>} <span className="text-xs font-normal text-ink-muted">{r.flotta}</span></span>
        <span className="tabular-nums">Q8 {litri(r.litriQ8)} · Targa {litri(r.litriTarga)}</span>
      </div>
      {r.deltaLitri !== null && (
        <div className={`tabular-nums ${ammanco ? "font-semibold text-danger" : ""}`}>Delta {litriConSegno(r.deltaLitri)}{r.euro !== null ? ` ≈ ${euro(r.euro)}` : ""}</div>
      )}
      <div className="text-[13px] text-ink">{r.motivo}</div>
      {r.statoCambiato && <div className="text-xs text-[#6b4000]">{testoCambiato(r.statoCambiato.prima)}</div>}
      <div className="text-xs text-ink-muted">
        <div>Q8: {r.luogoQ8 ?? "—"}</div>
        <div>Targa: {r.luogoTarga ?? "—"}</div>
        {r.luogo !== "IGNOTO" && <div className={r.luogo === "DIVERSO" ? "font-medium text-warn" : ""}>{ESITO_LUOGO[r.luogo]}{r.distanzaKm !== null ? `, ${r.distanzaKm.toLocaleString("it-IT")} km` : ""}</div>}
        {(carte.length > 0 || r.abituale) && <div>{carte.length > 0 && <>Carta {carte.join(", ")}</>}{carte.length > 0 && r.abituale && " · "}{r.abituale && <>furgone abituale {r.abituale.targa}</>}</div>}
      </div>
      {r.archiviata && (
        <div className="text-xs"><span className="badge-neutral mr-1.5">Archiviata</span><b>{r.archiviata.motivo}</b>{r.archiviata.nota ? ` — ${r.archiviata.nota}` : ""} · da {r.archiviata.da}, il {quando(r.archiviata.il)}</div>
      )}
      <div className="flex flex-wrap items-center gap-3" data-guida={prima ? "azioni" : undefined}>
        <ApriGiornata r={r} giornataOk={giornataOk} className="text-sm font-medium text-brand underline" />
        {r.archiviata
          ? <button type="button" className="btn-secondary px-2.5 py-1 text-xs" disabled={riaprendo} onClick={onRiapri}>{riaprendo ? "Riapro…" : "Riapri"}</button>
          : <button type="button" className="btn-secondary px-2.5 py-1 text-xs" onClick={onGiustifica}>Giustifica / Archivia</button>}
      </div>
    </li>
  );
}

/** Riquadro "Giustifica / Archivia": motivo e note; dialog nativo (Esc chiude, il fuoco resta dentro). */
function DialogGiustifica({ riga, mese, onChiudi }: { riga: RigaVista; mese: string; onChiudi: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  // il clic chiude sullo sfondo solo se anche la pressione è cominciata lì (non quando si seleziona del testo e si esce)
  const premutoSfondo = useRef(false);
  const [motivo, setMotivo] = useState<MotivoGiustifica>(MOTIVI_GIUSTIFICA[0]);
  const [nota, setNota] = useState("");
  const [errore, setErrore] = useState<string | null>(null);
  const [salvo, startSalvo] = useTransition();
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);

  const salva = (e: React.FormEvent) => {
    e.preventDefault();
    if (motivo === MOTIVO_CON_NOTA && !nota.trim()) { setErrore("Con «Altro» scrivi una nota: serve a chi ricontrolla."); return; }
    setErrore(null);
    startSalvo(async () => {
      try {
        // con lo stato e i numeri di adesso: se la riga poi peggiora, torna da sola tra quelle da guardare
        await giustifica({ chiave: riga.chiave, mese, motivo, nota: nota.trim() || null, stato: riga.stato, deltaLitri: riga.deltaLitri, euro: riga.euro });
        ref.current?.close();
      } catch { setErrore("Non sono riuscito a salvare. Riprova tra poco."); }
    });
  };

  return (
    <dialog ref={ref} aria-labelledby="giustifica-titolo" onClose={onChiudi}
      onCancel={(e) => { if (salvo) e.preventDefault(); }}
      onPointerDown={(e) => { premutoSfondo.current = e.target === ref.current; }}
      onClick={(e) => { const sfondo = e.target === ref.current && premutoSfondo.current; premutoSfondo.current = false; if (sfondo && !salvo) ref.current?.close(); }}
      className="w-[min(520px,calc(100vw-24px))] max-w-none rounded-card border border-line bg-surface-raised p-0 text-ink shadow-lift backdrop:bg-black/40">
      <form onSubmit={salva} className="flex max-h-[85vh] flex-col gap-3 overflow-y-auto p-5">
        <h2 id="giustifica-titolo" className="text-lg font-semibold">Giustifica / Archivia</h2>
        <div className="rounded-control bg-surface px-3 py-2 text-sm">
          <div className="flex flex-wrap items-center gap-2"><BadgeStato stato={riga.stato} /><span>{giornoBreve(riga.giorno)} · {riga.targa ?? "furgone non trovato"} · {riga.flotta}</span></div>
          {(riga.deltaLitri !== null || riga.euro !== null) && <div className="mt-1 tabular-nums">Delta {litriConSegno(riga.deltaLitri)}{riga.euro !== null ? ` · ≈ ${euro(riga.euro)}` : ""}</div>}
          <div className="mt-1 text-ink-muted">{riga.motivo}</div>
          {riga.statoCambiato && <div className="mt-1 text-xs text-[#6b4000]">{testoCambiato(riga.statoCambiato.prima)}</div>}
        </div>
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-semibold">Motivo</legend>
          {MOTIVI_GIUSTIFICA.map((m) => (
            <label key={m} className="inline-flex cursor-pointer items-center gap-2 text-sm">
              <input type="radio" name="motivo" value={m} checked={motivo === m} onChange={() => setMotivo(m)} />{m}
            </label>
          ))}
        </fieldset>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">Note {motivo === MOTIVO_CON_NOTA ? "(obbligatorie)" : "(facoltative)"}</span>
          <textarea className="input min-h-[80px]" maxLength={500} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Es. furgone sostitutivo dal 3 al 10, telematica non montata" />
          <span className="self-end text-xs text-ink-muted">{nota.length}/500</span>
        </label>
        <p className="text-xs text-ink-muted">La riga sparisce dall&apos;elenco e non conta più nei totali. La ritrovi con «Mostra archiviate» e la puoi riaprire. Se con dati nuovi diventa più grave, torna da sola tra quelle da guardare.</p>
        {errore && <p className="text-sm text-danger" role="alert">{errore}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-secondary" disabled={salvo} onClick={() => ref.current?.close()}>Annulla</button>
          <button type="submit" className="btn-primary" disabled={salvo}>{salvo ? "Salvo…" : "Archivia"}</button>
        </div>
      </form>
    </dialog>
  );
}
