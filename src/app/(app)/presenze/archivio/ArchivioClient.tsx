"use client";

import { SelettoreMese } from "@/components/SelettoreMese";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { STATIONS } from "@/domain/presenze/regole";
import type { FileLocale } from "@/lib/presenze/riconosci";
import { eliminaFile, elencoFile, salvaFile } from "@/lib/presenze/archivioLocale";
import type { EsitoSync } from "@/lib/presenze/condivisi";
import { registraFile, type FileMeta } from "../actions";
import { togliCondiviso } from "@/lib/presenze/condivisiServer";
import { Aiuto, DoveFinisce } from "@/components/Aiuto";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Esplodi } from "@/components/Esplodi";
import { BadgeDato } from "@/components/BadgeDato";
import { BarrePezzi, VediNumeri } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { fmt } from "@/components/panoramica/formati";
import { ZONA_PRESENZE } from "@/domain/riconosciFile";
import { FILE_TOLTO } from "@/domain/presenze/condivisi";
import { PASSO } from "@/domain/percorsi/percorso";
import { periodoMese } from "@/domain/statoDato";
import type { CoperturaMese } from "@/domain/presenze/csvAddetti";
import { etichettaMese, meseScritto } from "@/lib/mesi";
import { avvisa } from "@/lib/avvisi";
import { erroreLeggendo, erroreSalvando } from "@/lib/erroreClient";
import { FILE_DEL_MESE, elencoGiorni, giorniNelMese, giorniPassati, grigliaMese, nonPiuQui, ordinaFile, rispostaArchivio, sintesiArchivio, sintesiGriglia, type RigaGriglia, type SintesiGriglia, type Spunta } from "./sintesi";

// codice di lettura dei file (papaparse, tracking, sincronizzazione): si carica quando serve, dopo il primo disegno
const sincronizzaCondivisi = async (...a: Parameters<typeof import("@/lib/presenze/condivisi").sincronizzaCondivisi>) => (await import("@/lib/presenze/condivisi")).sincronizzaCondivisi(...a);
const riconosci = async (...a: Parameters<typeof import("@/lib/presenze/riconosci").riconosci>) => (await import("@/lib/presenze/riconosci")).riconosci(...a);

export type Registrato = { tipo: string; station: string; giorno: number; nomeFile: string; caricatoDa: string; caricatoIl: string };
type Meta = Omit<FileLocale, "buffer" | "flexRows">;
type Stato = { nome: string; esito: "attesa" | "ok" | "errore" | "tolto"; msg: string; /** tolto dal sito a mano: serve per «Caricalo lo stesso» */ file?: File };

const KIND_LABEL: Record<string, string> = { TRACKING: "Tracking", FLEX: "CSV Amazon", ZUCCHETTI: "Zucchetti" };

function metasDi(f: FileLocale): FileMeta[] {
  const base = { nomeFile: f.nome, hashSha256: f.hash };
  if (f.kind === "FLEX") {
    // i CSV delle station non nostre (DVN5, DVN6, DLZ3) si usano nel controllo ma non entrano nel registro dei file
    return (f.giorniFlex ?? []).flatMap((g) => { const st = STATIONS.find((x) => x === g.station); return st ? [{ ...base, tipo: "FLEX_CSV" as const, station: st, anno: Number(g.data.slice(0, 4)), mese: Number(g.data.slice(5, 7)), giorno: Number(g.data.slice(8, 10)), righe: g.righe }] : []; });
  }
  return f.mesi.map((m) => ({
    ...base, tipo: f.kind === "ZUCCHETTI" ? "ZUCCHETTI" : f.tipo === "SIC" ? "TRACKING_SIC" : "TRACKING_STD",
    station: f.station!, anno: Number(m.slice(0, 4)), mese: Number(m.slice(5, 7)), giorno: 0, righe: f.righe,
  }));
}

// ora italiana fissa: server (UTC) e browser devono scrivere la stessa ora, altrimenti React segnala un errore di idratazione
// i formati si preparano una volta sola: crearne uno a ogni data (toLocaleString) è lento sul telefono quando i file sono tanti
const FMT_GIORNO = new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "2-digit", timeZone: "Europe/Rome" });
const FMT_ORA = new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
const FMT_DT = new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
const giorno = (iso: string) => FMT_GIORNO.format(new Date(iso));
const ora = (iso: string) => FMT_ORA.format(new Date(iso));
const dt = (iso: string) => FMT_DT.format(new Date(iso));
const itg = (d: string) => d.slice(5).split("-").reverse().join("/");
/** File mostrati subito nell'elenco: gli altri si aprono con un pulsante. */
const FILE_SUBITO = 60;
/** Gli stessi colori nel grafico e nella griglia: verde = c'è il CSV, blu = pacchi letti dal giro del portale. */
const VERDE = COLORI.verde, BLU = COLORI.blu;

/** porta a una sezione e la apre (una sezione chiusa è un <details>) */
const vai = (id: string) => requestAnimationFrame(() => { const el = document.getElementById(id); if (!el) return; if (el instanceof HTMLDetailsElement) el.open = true; el.scrollIntoView({ behavior: "smooth", block: "start" }); });

/** Un numero della testa: tutto il riquadro porta alla sezione che lo spiega, e la apre. `valore` null = non c'è ancora: «—», mai zero. */
function Numero({ etichetta, valore, unita, sotto, porta, href, onClick, tono = "text-ink" }: {
  etichetta: string; valore: string | null; unita?: string; sotto?: React.ReactNode; porta: string; href: string; onClick: (e: React.MouseEvent) => void; tono?: string;
}) {
  return (
    <a href={href} onClick={onClick} className="flex min-w-0 flex-col rounded-control border border-line bg-surface p-2.5 hover:bg-surface-sunken focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand sm:p-3">
      <span className="flex items-baseline justify-between gap-2 text-[13px] font-semibold leading-snug text-ink-muted">{etichetta}<span aria-hidden className="text-brand sm:hidden">→</span></span>
      <span className={`mt-0.5 text-[26px] font-bold leading-[1.1] tracking-[-0.02em] tabular-nums md:text-[32px] ${valore === null ? "text-ink-faint" : tono}`}>
        {valore ?? "—"}{valore !== null && unita && <span className="ml-1 text-[0.5em] font-semibold tracking-normal text-ink-muted">{unita}</span>}
      </span>
      {sotto && <span className="mt-0.5 block min-w-0 break-words text-[13px] leading-snug text-ink-muted sm:mt-1">{sotto}</span>}
      <span className="mt-auto pt-1.5 text-xs font-semibold text-brand max-sm:hidden">{porta} <span aria-hidden>→</span></span>
    </a>
  );
}

export function ArchivioClient({ mese, registrati, canRun, portale }: { mese: string; registrati: Registrato[]; canRun: boolean; portale: CoperturaMese }) {
  const router = useRouter();
  const [locali, setLocali] = useState<Meta[]>([]);
  // i file di questo PC sono stati letti: prima di allora i numeri della griglia non si scrivono (né «manca» né zero)
  const [pronto, setPronto] = useState(false);
  const [stati, setStati] = useState<Stato[]>([]);
  const [lavoro, setLavoro] = useState(false);
  const [drag, setDrag] = useState(false);
  const [sync, setSync] = useState<EsitoSync | null>(null);
  const [sincro, setSincro] = useState("");
  const [tutti, setTutti] = useState(false);
  const [ordine, setOrdine] = useState<"nome" | "recenti">("nome");
  const input = useRef<HTMLInputElement>(null);
  const primaLettura = useRef(true);

  // prima i file che questo PC ha già (subito), poi prende dal sito quelli caricati dagli altri PC (e manda quelli che ha solo questo)
  const ricarica = useCallback(async (forza = false, appena: string[] = [], rimetti = false) => {
    setSincro("Controllo i file sul sito…");
    if (primaLettura.current) {
      primaLettura.current = false;
      try { setLocali(await elencoFile()); } catch { /* si riprova dopo il controllo sul sito */ }
      setPronto(true);
    }
    const r = await sincronizzaCondivisi({ forza, progress: setSincro, appena, rimetti });
    try { setLocali(await elencoFile()); } catch { setLocali([]); }
    setSync(r); setSincro(""); setPronto(true);
    return r;
  }, []);
  useEffect(() => { ricarica(); }, [ricarica]);
  // arrivato dal riconoscimento dei file (Archivio → Caricamenti, ?file=…&zona=Presenze): si carica da solo, una volta
  const arrivato = useRef(false);
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const h = sp.get("file");
    if (arrivato.current || !h || sp.get("zona") !== ZONA_PRESENZE) return;
    arrivato.current = true;
    sp.delete("file"); sp.delete("zona");
    window.history.replaceState(null, "", `${window.location.pathname}${sp.size ? `?${sp}` : ""}`);
    import("@/lib/archivioFile").then(({ riprendi }) => riprendi([h], ZONA_PRESENZE)).then((f) => { if (f.length) void carica(f); }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const carica = async (files: File[], rimetti = false) => {
    if (!files.length || lavoro) return;
    setLavoro(true);
    setStati(files.map((f) => ({ nome: f.name, esito: "attesa", msg: "lo sto leggendo…" })));
    const metas: FileMeta[] = [];
    const letti: { i: number; hash: string; nome: string }[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      try {
        const r = await riconosci(f);
        await salvaFile(r);
        letti.push({ i, hash: r.hash, nome: r.nome });
        metas.push(...metasDi(r));
        const cosa = r.kind === "FLEX"
          ? `CSV di Amazon: ${new Set(r.giorniFlex!.map((g) => g.station)).size} station, ${new Set(r.giorniFlex!.map((g) => g.data)).size} giorni, ${r.righe} righe`
          : `${r.kind === "ZUCCHETTI" ? "Zucchetti" : `Tracking dei ${r.tipo === "SIC" ? "dipendenti" : "somministrati"}`} di ${r.station}, ${r.mesi.map(meseScritto).join(", ")}${r.parziali?.length ? `. Attenzione: ${r.parziali.map((p) => `${meseScritto(p.mese)} ha solo ${p.giorni} giorni (dal ${p.dal.slice(8)}/${p.dal.slice(5, 7)} al ${p.al.slice(8)}/${p.al.slice(5, 7)}), i controlli non lo usano`).join("; ")}` : ""}`;
        setStati((s) => s.map((x, j) => (j === i ? { ...x, esito: "ok", msg: cosa } : x)));
      } catch (e) {
        setStati((s) => s.map((x, j) => (j === i ? { ...x, esito: "errore", msg: erroreLeggendo(e) } : x)));
      }
    }
    if (metas.length && canRun) {
      try { await registraFile(metas); } catch { /* il registro sul server è facoltativo: i file restano locali */ }
    }
    // un file appena trascinato si manda anche se il sito lo aveva segnato «sostituito»: torna in vigore lui
    const esito = await ricarica(true, letti.map((x) => x.hash), rimetti);
    // tolto a mano dal sito in passato: si avvisa, e con «Caricalo lo stesso» torna
    for (const x of letti) if (esito.rifiutati?.includes(x.nome)) setStati((s) => s.map((y, j) => (j === x.i ? { ...y, esito: "tolto", msg: "", file: files[x.i] } : y)));
    setLavoro(false);
    router.refresh();
  };

  const sulSito = useMemo(() => new Map((sync?.sito ?? []).map((f) => [f.hash, f])), [sync]);
  const rimuovi = async (f: Meta) => {
    const condiviso = sulSito.get(f.hash);
    if (condiviso) {
      if (!window.confirm(`Tolgo «${f.nome}» dal sito: sparisce anche dagli altri computer. Lo faccio?`)) return;
      try { await togliCondiviso(f.hash); } catch (e) { avvisa(erroreSalvando(e), { tipo: "errore" }); return; }
    }
    await eliminaFile(f.hash);
    await ricarica(true);
  };

  // griglia del mese e numeri in testa: la stessa regola (sintesi.ts), dagli stessi dati
  const m = Number(mese.slice(5, 7));
  const nGiorni = giorniNelMese(mese), passati = giorniPassati(portale);
  const griglia = useMemo(() => grigliaMese(mese, registrati, locali, portale, STATIONS), [registrati, locali, mese, portale]);
  const sg = useMemo(() => sintesiGriglia(griglia, passati), [griglia, passati]);
  // i file che i controlli possono leggere davvero: solo quelli arrivati su questo PC, senza le righe del registro
  const leggibili = useMemo(() => sintesiGriglia(grigliaMese(mese, [], locali, portale, STATIONS), passati), [mese, locali, portale, passati]);
  const sa = useMemo(() => sintesiArchivio(locali, sulSito, STATIONS), [locali, sulSito]);
  const inElenco = useMemo(() => ordinaFile(locali, ordine), [locali, ordine]);

  const NomeMese = etichettaMese(mese), nomeMese = NomeMese.toLowerCase();
  const finito = passati === nGiorni, cominciato = passati > 0;
  /** i numeri dell'archivio (quanti file, l'ultimo) si scrivono solo dopo il controllo sul sito: prima sarebbero provvisori */
  const controllato = sync !== null;
  const soloQui = controllato && !!sync.errore && !sync.sito.length;
  const conBuchi = sg.perStation.filter((s) => s.senzaDati.length);
  const chiHaCaricato = sa.ultimo ? sulSito.get(sa.ultimo.hash)?.caricatoDa : undefined;
  const apri = (id: string, prima?: () => void) => (e: React.MouseEvent) => { e.preventDefault(); prima?.(); vai(id); };
  // quanti file del mese mancano, per tipo: «dipendenti 1, Zucchetti 6»
  const mancaPerTipo = ([["dipendenti", sg.sic], ["somministrati", sg.std], ...(sg.finito ? [["Zucchetti", sg.zuc] as const] : [])] as const).filter(([, n]) => n < griglia.length).map(([nome, n]) => `${nome} ${griglia.length - n}`).join(", ");
  const cosaServe = sg.finito ? "Tracking e Zucchetti" : "Tracking";
  const risposta = rispostaArchivio({ sito: !sync || sincro ? "leggo" : sync.errore ? "errore" : "ok", leggibili, registro: sg, nomeMese });
  const persi = controllato && !sync.errore && !sincro ? nonPiuQui(leggibili, sg) : 0;
  const errori = stati.filter((s) => s.esito === "errore"), tolti = stati.filter((s) => s.esito === "tolto"), letti = stati.filter((s) => s.esito !== "errore" && s.esito !== "tolto");

  return (
    <div className="flex flex-col gap-4">
      <section className="card p-4 md:p-5" aria-label="L'archivio in sintesi">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold leading-snug md:text-[19px]">{NomeMese} in sintesi<Guida
              cosa="Quanti file del mese ci sono, quanti giorni sono senza i pacchi di Amazon, quanti file ci sono in tutto e quando è arrivato l'ultimo."
              da="I file trascinati qui, da te o da un collega, e i pacchi che il giro del portale Amazon salva ogni giorno."
              come="Ogni station ha due tracking, dipendenti (SIC) e somministrati (STD): sono 14 file. A mese finito serve anche il file di Zucchetti e diventano 21. Un giorno è senza pacchi se è già passato e la station non ha né il CSV né i pacchi letti dal giro. «File in tutto» e «Ultimo file» contano tutti i mesi."
              perche="Per vedere se c'è tutto prima di fare i controlli." /></h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-muted">
              {!cominciato ? "Il mese non è ancora cominciato: non manca niente."
                : finito ? `Mese finito: conto tutti i ${nGiorni} giorni.`
                  : <><BadgeDato info={{ stato: "parziale", periodo: periodoMese(mese, portale.ultimoAtteso, () => nomeMese), fonte: "File trascinati in questa pagina e giro del portale Amazon", nota: "Il mese non è finito: conto i giorni fino a ieri." }} /><span>conto i giorni fino a ieri</span></>}
            </p>
          </div>
          <SelettoreMese value={mese} href="/presenze/archivio" />
        </div>
        {cominciato && (
          <p className={`mt-3 text-[17px] font-semibold leading-snug ${risposta.tono === "attesa" ? "text-ink-muted" : risposta.tono === "ok" ? "text-ok" : risposta.tono === "avviso" ? "text-warn" : finito ? "text-danger" : "text-ink"}`} role="status">
            {risposta.testo}{risposta.pronti && <> <Link href={PASSO.verifica(mese).href} className="text-brand underline">Passa alla verifica</Link></>}
          </p>
        )}

        <div className="mt-3 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          <Numero etichetta={`${cosaServe} di ${nomeMese}`} href="#cosa-manca" onClick={apri("cosa-manca")} porta="Vedi cosa manca"
            valore={pronto ? fmt(sg.fileCheCiSono, "numero") : null} unita={`su ${sg.fileAttesi}`} tono={sg.fileMancanti.length && finito ? "text-danger" : "text-ink"}
            sotto={!cominciato ? "il mese non è ancora cominciato" : !pronto ? "sto leggendo i file…" : sg.fileMancanti.length
              ? <>{sg.fileMancanti.length === 1 ? "ne manca" : "ne mancano"} {sg.fileMancanti.length}: <b className="font-semibold text-ink">{mancaPerTipo}</b></>
              : persi ? <>{persi} non {persi === 1 ? "c'è più" : "ci sono più"} sul sito</> : <>ci sono tutti{!sg.finito && " · quelli di Zucchetti servono a fine mese"}</>} />
          <Numero etichetta="Giorni senza i pacchi di Amazon" href="#cosa-manca" onClick={apri("cosa-manca")} porta="Vedi giorno per giorno"
            valore={pronto && cominciato ? fmt(sg.senzaDati, "numero") : null} unita={`su ${fmt(sg.caselle, "numero")}`} tono={sg.senzaDati ? "text-danger" : "text-ok"}
            sotto={!cominciato ? "il mese non è ancora cominciato" : !pronto ? "sto leggendo i file…" : sg.senzaDati
              ? <>{STATIONS.length} station × {passati} {passati === 1 ? "giorno" : "giorni"} · mancano a {conBuchi.slice(0, 3).map((s) => `${s.st} (${s.senzaDati.length})`).join(", ")}{conBuchi.length > 3 ? ` e altre ${conBuchi.length - 3}` : ""}</>
              : <>{STATIONS.length} station × {passati} {passati === 1 ? "giorno" : "giorni"}: ci sono tutti</>} />
          <Numero etichetta="File in tutto" href="#file" onClick={apri("file")} porta="Apri l'elenco"
            valore={controllato ? fmt(sa.file, "numero") : null}
            sotto={!controllato ? (sincro || "controllo i file sul sito…") : !sa.file ? "nessun file, né qui né sul sito"
              : <>{soloQui ? "solo quelli di questo computer" : `${fmt(sa.sulSito, "numero")} sul sito`} · {sa.station} station su {STATIONS.length} · {sa.mesi.length} {sa.mesi.length === 1 ? "mese" : "mesi"}</>} />
          <Numero etichetta="Ultimo file" href="#file" onClick={apri("file", () => setOrdine("recenti"))} porta="Vedi gli ultimi file"
            valore={controllato && sa.ultimo ? giorno(sa.ultimo.caricatoIl) : null}
            sotto={!controllato ? "controllo i file sul sito…" : !sa.ultimo ? "nessun file in archivio"
              : <>alle {ora(sa.ultimo.caricatoIl)}{chiHaCaricato ? ` · ${chiHaCaricato}` : ""}<span className="block truncate" title={sa.ultimo.nome}>{sa.ultimo.nome}</span></>} />
        </div>
      </section>

      {canRun && (
        <section
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); carica([...e.dataTransfer.files]); }}
          className={`card flex flex-col items-center gap-3 border-2 border-dashed p-6 text-center transition-colors md:p-8 ${drag ? "border-brand bg-brand-light" : "border-[#c4ccd6]"}`}
        >
          <p className="text-lg font-semibold">Trascina qui i file</p>
          <input ref={input} type="file" multiple accept=".csv,.xlsx,.xlsm" className="hidden" onChange={(e) => carica([...(e.target.files ?? [])])} />
          <span className="flex items-center gap-2">
            <button type="button" className="btn-primary" disabled={lavoro} onClick={() => input.current?.click()}>
              {lavoro ? "Leggo i file…" : "Scegli i file"}
            </button> <Aiuto k="presenze.archivio" />
          </span>
          <p className="max-w-xl text-sm text-ink-muted">I tracking dei dipendenti e dei somministrati e, a fine mese, i file di Zucchetti. Anche tutti insieme. Il CSV di Amazon serve solo per i giorni che il giro del portale non ha letto.</p>
          <DoveFinisce tipo="CONDIVISO" />
        </section>
      )}

      {stati.length > 0 && (
        <section className="card p-4" aria-live="polite">
          <h2 className="mb-2 text-[17px] font-semibold">I file che hai appena trascinato<Guida cosa="Cosa ho trovato in ogni file." da="I file che hai trascinato adesso." come="Un file riconosciuto è già in archivio: non c'è niente da confermare. Uno non riconosciuto non è stato salvato." perche="Per accorgerti subito se un file non va bene." /></h2>
          {tolti.length > 0 && (
            <div role="alert" className="mb-2 rounded-control border border-warn bg-warn-soft px-3 py-2 text-sm">
              <ul className="flex flex-col gap-0.5">{tolti.map((s, i) => <li key={i} className="break-words"><b>{s.nome}</b>: {FILE_TOLTO}</li>)}</ul>
              <button type="button" className="btn-secondary mt-2" disabled={lavoro} onClick={() => void carica(tolti.flatMap((s) => (s.file ? [s.file] : [])), true)}>{tolti.length === 1 ? "Caricalo lo stesso" : "Caricali lo stesso"}</button>
            </div>
          )}
          {errori.length > 0 && (
            <div role="alert" className="mb-2 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">
              <p className="font-semibold">{errori.length === 1 ? "Un file non è in archivio." : `${errori.length} file non sono in archivio.`}</p>
              <ul className="mt-1 flex flex-col gap-0.5">{errori.map((s, i) => <li key={i} className="break-words"><b>{s.nome}</b>: {s.msg}</li>)}</ul>
            </div>
          )}
          <ul className="flex flex-col gap-1.5 text-sm">
            {letti.map((s, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className={s.esito === "ok" ? "badge-ok" : "badge-neutral"}>{s.esito === "ok" ? "In archivio" : "…"}</span>
                <span className="min-w-0 break-words font-medium">{s.nome}</span>
                <span className="min-w-0 break-words text-ink-muted">{s.msg}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card p-4 md:p-5" aria-label="I pacchi di Amazon, station per station">
        <h2 className="text-[17px] font-semibold leading-snug">I pacchi di Amazon ci sono per tutti i giorni?<Guida
          cosa="Una barra per station: in quanti dei giorni passati ci sono i pacchi di Amazon. Verde = dal CSV, blu = dal giro del portale. Se la barra arriva al segno scuro, c'è tutto."
          da="I CSV «Addetti alla consegna» trascinati qui e i pacchi che il giro del portale salva ogni giorno."
          come="Conto i giorni dal primo del mese a ieri, o tutto il mese se è finito. Se un giorno ha il CSV vale quello, altrimenti il giro."
          perche="Senza i pacchi di un giorno i controlli non sanno chi era in rotta." /></h2>
        {!cominciato ? <p className="mt-1 text-sm text-ink-muted">Il mese non è ancora cominciato: non manca niente.</p>
          : !pronto ? <p className="mt-1 text-sm text-ink-muted">Sto leggendo i file…</p>
            : (
              <>
                <p className="mb-3 mt-1 text-sm text-ink-muted">
                  {sg.senzaDati === 0 ? <>Sì: {finito ? `per tutti i ${nGiorni} giorni di ${nomeMese}` : `fino al ${itg(portale.ultimoAtteso!)}`}, in tutte le station.</>
                    : <>No: {sg.senzaDati === 1 ? "manca 1 giorno" : `mancano ${fmt(sg.senzaDati, "numero")} giorni`} ({conBuchi.map((s) => `${s.st}: ${elencoGiorni(s.senzaDati, 5)}`).join(" · ")}). Li porta il giro del portale.</>}
                </p>
                <BarrePezzi descrizione={`Giorni di ${nomeMese} con i pacchi di Amazon, station per station: con il CSV caricato e letti dal giro del portale, contro i giorni già passati.`}
                  serie={[{ nome: "CSV Amazon caricato", colore: VERDE }, { nome: "letti dal giro del portale", colore: BLU }]} segnoNome="giorni già passati"
                  righe={sg.perStation.map((s) => ({ nome: s.st, parti: [s.csv || null, s.portale || null], segno: passati, dopo: s.senzaDati.length ? (s.senzaDati.length === 1 ? "ne manca 1" : `ne mancano ${s.senzaDati.length}`) : "tutti",
                    nota: `${s.st}: ${s.csv} giorni con il CSV, ${s.portale} letti dal giro${s.senzaDati.length ? `, senza dati i giorni ${elencoGiorni(s.senzaDati)}` : ", nessun giorno senza dati"} (su ${passati} già passati)` }))} />
                <VediNumeri colonne={["Station", "Con il CSV", "Letti dal giro", "Senza dati", "Giorni passati"]}
                  righe={sg.perStation.map((s) => [s.st, s.csv, s.portale, s.senzaDati.length, passati])}
                  totale={["Totale", sg.csv, sg.portale, sg.senzaDati, sg.caselle]}
                  nota="Giorni dal primo del mese a ieri, o tutto il mese se è finito." />
                <a href="#cosa-manca" onClick={apri("cosa-manca")} className="mt-3 inline-block text-[13px] font-semibold text-brand hover:underline">Vedi giorno per giorno, con tracking e Zucchetti <span aria-hidden>→</span></a>
              </>
            )}
      </section>

      <Esplodi id="cosa-manca" titolo="Cosa c'è e cosa manca, giorno per giorno"
        riassunto={!pronto ? "Sto leggendo i file…" : <>{NomeMese} · pacchi di Amazon: {!cominciato ? "il mese non è ancora cominciato" : sg.senzaDati ? <b>{fmt(sg.senzaDati, "numero")} {sg.senzaDati === 1 ? "giorno" : "giorni"} senza dati</b> : "nessun giorno senza dati"} · {sg.finito ? "tracking e Zucchetti" : "tracking"}: {sg.fileMancanti.length ? <b>{sg.fileCheCiSono} su {sg.fileAttesi}</b> : `tutti e ${sg.fileAttesi}`}</>}>
        <Griglia griglia={griglia} sg={sg} pronto={pronto} mese={m} nGiorni={nGiorni} passati={passati} />
      </Esplodi>

      <CsvDelMese mese={mese} portale={portale} />

      <Esplodi id="file" titolo="File nell'archivio"
        riassunto={!controllato ? (sincro || "Controllo i file sul sito…") : !sa.file ? "Nessun file, né qui né sul sito." : <>{fmt(sa.file, "numero")} file{soloQui ? <> · <b>vedi solo quelli di questo computer</b></> : <> · {fmt(sa.sulSito, "numero")} sul sito, li vedono anche i colleghi</>}{sa.ultimo && <> · ultimo il {giorno(sa.ultimo.caricatoIl)}</>}</>}>
        <p className="text-sm text-ink-muted">I file delle presenze di tutti i mesi.<Guida cosa="Ogni file con station, mesi, quando è stato caricato e fino a quando resta sul sito." da="I file trascinati qui da te e dai colleghi: quelli sul sito arrivano da soli su questo computer." come="Un file che ha solo una parte del mese è scritto in giallo e i controlli non lo usano. Il totale conta tutti i file, anche quelli non in vista." perche="Per sapere quali file usano i controlli e togliere quelli sbagliati." /></p>
        <p className="mt-1 text-xs text-ink-muted" aria-live="polite">
          {sincro || (sync && (soloQui ? <span className="text-warn">{sync.errore}</span> : <>
            {sync.sito.length} sul sito, li vedono anche i colleghi
            {sync.scaricati > 0 && ` · ${sync.scaricati} appena arrivati`}
            {sync.caricati > 0 && ` · ${sync.caricati} appena mandati`}
            {sync.tolti > 0 && ` · ${sync.tolti} tolti anche da qui, perché tolti dal sito`}
            {sync.errore && <span className="text-warn"> · {sync.errore}</span>}
          </>))}
        </p>
        {!pronto ? <p className="mt-3 text-sm text-ink-muted">Sto leggendo l&apos;archivio…</p>
          : locali.length === 0 ? (
            <p className="mt-3 text-sm text-ink-muted">{controllato ? "Nessun file, né qui né sul sito." : "Su questo computer non c'è ancora nessun file: guardo quelli sul sito."}{canRun && controllato ? " Trascinali nel riquadro in alto." : ""}</p>
          ) : (
            <>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Ordine dei file">
                <span className="text-ink-muted">Ordina per:</span>
                {([["nome", "nome"], ["recenti", "più recenti"]] as const).map(([k, nome]) => (
                  <button key={k} type="button" aria-pressed={ordine === k} onClick={() => setOrdine(k)} className={`inline-flex min-h-9 items-center rounded-full border px-3 py-1 text-[13px] font-semibold ${ordine === k ? "border-brand bg-brand-light text-brand" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`}>{nome}</button>
                ))}
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="table-base text-sm">
                  <thead><tr>
                    <ThSpiegato cosa="Il nome del file, com'era quando è stato trascinato.">File</ThSpiegato>
                    <ThSpiegato cosa="Che file è: tracking dei dipendenti (SIC) o dei somministrati (STD), Zucchetti o CSV di Amazon.">Tipo</ThSpiegato>
                    <ThSpiegato cosa="La station del file. Un CSV di Amazon unito può averne più di una." da="Scritta dentro il file.">Station</ThSpiegato>
                    <ThSpiegato cosa="I mesi che il file copre." come="Se ha meno di 15 giorni di un mese, per quel mese non lo uso: è scritto in giallo.">Mesi</ThSpiegato>
                    <ThSpiegato cosa="Quante righe il sito ha letto nel file." come="Le righe di file diversi non si sommano: contano cose diverse.">Righe</ThSpiegato>
                    <ThSpiegato cosa="Giorno e ora in cui il file è stato trascinato, ora italiana.">Caricato</ThSpiegato>
                    <ThSpiegato cosa="Se il file è anche sul sito, chi lo ha caricato e fino a che giorno ci resta." come="I file sul sito arrivano da soli sugli altri computer; dopo la scadenza restano solo dove ci sono già. «Solo qui» = è soltanto su questo computer.">Sul sito</ThSpiegato>
                    <th><span className="sr-only">Azioni</span></th>
                  </tr></thead>
                  <tbody>
                    {(tutti ? inElenco : inElenco.slice(0, FILE_SUBITO)).map((f) => (
                      <tr key={f.hash}>
                        <td className="max-w-[320px] truncate" title={f.nome}>{f.nome}</td>
                        <td>{KIND_LABEL[f.kind]}{f.tipo ? ` ${f.tipo}` : ""}</td>
                        <td className="font-mono">{f.station ?? (f.giorniFlex ? [...new Set(f.giorniFlex.map((g) => g.station))].join(" ") : "—")}</td>
                        <td>{f.mesi.map(meseScritto).join(", ")}{f.parziali?.map((p) => <div key={p.mese} className="text-xs font-semibold text-warn">{meseScritto(p.mese)}: solo {p.giorni} giorni (dal {p.dal.slice(8)}/{p.dal.slice(5, 7)} al {p.al.slice(8)}/{p.al.slice(5, 7)}), i controlli non lo usano</div>)}</td>
                        <td className="tabular-nums">{f.righe}</td>
                        <td className="whitespace-nowrap">{dt(f.caricatoIl)}</td>
                        <td className="whitespace-nowrap text-xs">{(() => { const c = sulSito.get(f.hash); return c ? <span>✔ {c.caricatoDa} · fino al {giorno(c.scadeIl)}</span> : <span className="text-ink-muted">solo qui</span>; })()}</td>
                        <td>{(canRun || !sulSito.has(f.hash)) && <button type="button" className="text-xs font-semibold text-danger hover:underline" onClick={() => rimuovi(f)}>Togli</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="font-semibold">
                      <td>Totale</td>
                      <td>{fmt(sa.file, "numero")} file</td>
                      <td>{sa.station} station su {STATIONS.length}</td>
                      <td>{sa.mesi.length} {sa.mesi.length === 1 ? "mese" : "mesi"}</td>
                      <td></td>
                      <td>{sa.ultimo ? `ultimo ${dt(sa.ultimo.caricatoIl)}` : ""}</td>
                      <td>{controllato && !soloQui ? `${fmt(sa.sulSito, "numero")} sul sito` : ""}</td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              {!tutti && locali.length > FILE_SUBITO && (
                <p className="mt-3 flex flex-wrap items-center gap-3 text-sm text-ink-muted">Vedi i primi {FILE_SUBITO} di {locali.length} file, {ordine === "nome" ? "in ordine di nome" : "dal più recente"}.
                  <button type="button" className="btn-secondary" onClick={() => setTutti(true)}>Mostra tutti i {locali.length} file</button></p>
              )}
            </>
          )}
      </Esplodi>
    </div>
  );
}

/**
 * «Cosa c'è e cosa manca»: per ogni station una striscia con un quadratino per giorno e i tre file del mese. Non è una tabella:
 * sul telefono deve restare una griglia (una tabella diventerebbe una scheda per station con una riga per giorno).
 */
function Griglia({ griglia, sg, pronto, mese, nGiorni, passati }: { griglia: RigaGriglia[]; sg: SintesiGriglia; pronto: boolean; mese: number; nGiorni: number; passati: number }) {
  const colonne = { gridTemplateColumns: `repeat(${nGiorni}, minmax(0, 1fr))` };
  const STRISCIA = "grid w-full max-w-3xl gap-px sm:gap-0.5";
  const spunta = (nome: string, b: Spunta) => b.ok
    ? <span key={nome} className="badge-ok" title={b.locale ? "su questo computer" : "caricato da un altro computer"}>{nome} ✔ {b.quando ? dt(b.quando) : ""}</span>
    : pronto && nome === "Zucchetti" && !sg.finito ? <span key={nome} className="badge-neutral">{nome} a fine mese</span>
    : pronto ? <span key={nome} className="badge-danger">{nome} ✘ manca</span> : <span key={nome} className="badge-neutral">{nome} …</span>;
  return (
    <>
      <p className="text-sm text-ink-muted">
        <span className="mr-1 inline-block h-3 w-3 rounded-sm align-middle" style={{ background: VERDE }} /> dal CSV ·{" "}
        <span className="mx-1 inline-block h-3 w-3 rounded-sm align-middle" style={{ background: BLU }} /> dal giro del portale ·{" "}
        <span className="mx-1 inline-block h-3 w-3 rounded-sm bg-danger align-middle" /> mancano ·{" "}
        <span className="mx-1 inline-block h-3 w-3 rounded-sm border border-line bg-surface-sunken align-middle" /> giorno che deve venire.
        <Guida cosa="Per ogni station un quadratino per giorno: dice se ci sono i pacchi di Amazon. Accanto, se ci sono i tracking dei dipendenti (SIC), dei somministrati (STD) e il file di Zucchetti." da="I file trascinati qui, da te o da un collega, e i pacchi letti dal giro del portale." come="Verde = c'è il CSV. Blu = i pacchi li ha letti il giro, il CSV non serve. Rosso = giorno passato senza pacchi. Grigio = giorno che deve venire. Il file di Zucchetti serve solo a mese finito." perche="Per sapere cosa chiedere alle station." />
      </p>
      <div className={`${STRISCIA} mt-3`} style={colonne} aria-hidden>
        {Array.from({ length: nGiorni }, (_, i) => <span key={i} className={`flex justify-center whitespace-nowrap text-xs font-semibold leading-4 text-ink-muted ${i === 0 || (i + 1) % 5 === 0 ? "" : "max-sm:invisible"}`}>{i + 1}</span>)}
      </div>
      <ul className="m-0 flex list-none flex-col p-0">
        {griglia.map((r, k) => {
          const s = sg.perStation[k];
          const detto = !passati ? "il mese non è ancora cominciato" : `${s.csv} con il CSV, ${s.portale} letti dal giro, ${s.senzaDati.length ? `senza dati i giorni ${elencoGiorni(s.senzaDati, 31)}` : "nessun giorno senza dati"}`;
          return (
            <li key={r.st} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-[#eef1f4] py-2.5">
              <p className="order-1 min-w-[12rem] flex-1 text-sm">
                <b className="font-mono">{r.st}</b>
                {passati > 0 && <span className="text-ink-muted"> · {s.csv > 0 && `${s.csv} CSV · `}{s.portale} dal giro · {s.senzaDati.length && pronto ? <b className="font-semibold text-danger">senza dati: {elencoGiorni(s.senzaDati)}</b> : s.senzaDati.length ? `${s.senzaDati.length} da controllare` : "non manca niente"}</span>}
              </p>
              <div className="order-3 flex w-full flex-wrap gap-1.5 sm:order-2 sm:w-auto">{FILE_DEL_MESE.map(([chiave, nome]) => spunta(nome.replace("Tracking ", ""), r[chiave]))}</div>
              <div className="order-2 w-full basis-full sm:order-3"><div className={STRISCIA} style={colonne} role="img" aria-label={`${r.st}, pacchi di Amazon: ${detto}.`}>
                {r.giorni.map((stato, i) => {
                  const passato = i + 1 <= passati;
                  return <span key={i} title={`${r.st} ${i + 1}/${mese}: ${stato === "csv" ? "CSV caricato" : stato === "portale" ? "pacchi letti dal giro del portale (il CSV non serve)" : passato ? "nessun dato: né CSV né giro del portale" : "giorno non ancora passato"}`}
                    className={`block h-4 rounded-sm sm:h-5 ${stato === "manca" ? (passato ? (pronto ? "bg-danger" : "bg-surface-sunken") : "border border-line bg-surface-sunken") : ""}`} style={stato === "csv" ? { background: VERDE } : stato === "portale" ? { background: BLU } : undefined} />;
                })}
              </div></div>
            </li>
          );
        })}
      </ul>
      <p className="border-t-2 border-line pt-2.5 text-sm font-semibold">
        Totale{passati > 0 ? <>: {fmt(sg.csv, "numero")} giorni con il CSV · {fmt(sg.portale, "numero")} letti dal giro · {pronto ? <span className={sg.senzaDati ? "text-danger" : ""}>{fmt(sg.senzaDati, "numero")} senza dati</span> : "—"} <span className="font-normal text-ink-muted">su {fmt(sg.caselle, "numero")} ({griglia.length} station × {passati} {passati === 1 ? "giorno" : "giorni"})</span></> : <span className="font-normal text-ink-muted">: il mese non è ancora cominciato</span>}
        <span className="mt-0.5 block font-normal text-ink-muted">Tracking dei dipendenti <b className="font-semibold text-ink">{pronto ? sg.sic : "—"} su {griglia.length}</b> · dei somministrati <b className="font-semibold text-ink">{pronto ? sg.std : "—"} su {griglia.length}</b> · Zucchetti <b className="font-semibold text-ink">{pronto ? sg.zuc : "—"} su {griglia.length}</b>{!sg.finito && " (servono a fine mese)"}</span>
      </p>
      <p className="mt-2 text-xs text-ink-muted">I giorni rossi li riempie il giro del portale. SIC = dipendenti, STD = somministrati.</p>
    </>
  );
}

/**
 * Il CSV Amazon «Addetti alla consegna» del mese, rifatto dai dati del giro del portale (titolare 16/12/2026): si scarica in ogni
 * momento, intero o fino a dove si è arrivati. Il nome del file dice se è completo o fino a che giorno arriva.
 * L'id `csv-amazon` è quello a cui portano Dati Amazon e le altre pagine: non cambiarlo.
 */
function CsvDelMese({ mese, portale }: { mese: string; portale: CoperturaMese }) {
  const conDati = portale.station.filter((s) => s.finoAl);
  const buchi = portale.station.filter((s) => s.finoAl && s.mancanti.length);
  const nomeMese = etichettaMese(mese).toLowerCase();
  const nonLetti = buchi.reduce((a, s) => a + s.mancanti.length, 0);
  return (
    <Esplodi id="csv-amazon" titolo="Scarica il CSV di Amazon del mese"
      riassunto={conDati.length === 0 ? `${etichettaMese(mese)}: il giro del portale non ha ancora letto i pacchi.`
        : <>{etichettaMese(mese)} · {portale.completo ? "mese completo, tutte le station" : portale.finoAl ? `parziale, tutte le station fino al ${itg(portale.finoAl)}` : `parziale, solo ${conDati.length} station su ${portale.station.length}`}{nonLetti > 0 && <> · <b>{nonLetti} {nonLetti === 1 ? "giorno non ancora letto" : "giorni non ancora letti"} dal giro</b></>}</>}>
      <p className="text-sm text-ink-muted">Il file «Addetti alla consegna» di tutto il mese, rifatto dai dati del giro del portale.<Guida
        cosa="Una riga per autista e giorno, con i pacchi spediti, consegnati, riportati indietro (RTS) e segnati come non ricevuti (DNR)."
        da="I pacchi che il giro del portale salva ogni giorno."
        come="Stesse colonne del CSV di Amazon, con la station davanti. DVN5 e DVN6 stanno dentro DVN1, DLZ3 dentro DLZ2. Il nome del file dice se il mese è completo o fino a che giorno arriva."
        perche="Per avere il file di qualsiasi mese senza scaricarlo da Amazon." /></p>
      {conDati.length === 0 ? (
        <p className="mt-2 text-sm text-ink-muted">Per {nomeMese} il giro del portale non ha ancora letto i pacchi: mancano, non sono zero.</p>
      ) : (
        <>
          <p className="mt-2 text-sm">
            {portale.completo
              ? <><span className="badge-ok">mese completo</span> {nomeMese}: tutti i giorni di tutte le station.</>
              : <><span className="badge-neutral">parziale</span> {nomeMese}: {portale.finoAl ? <>tutte le station fino al <b>{itg(portale.finoAl)}</b></> : <>dati solo per {conDati.map((s) => s.stazione).join(", ")}</>}{portale.ultimoAtteso && portale.finoAl && portale.finoAl < portale.ultimoAtteso ? <> (il resto arriva con il prossimo giro)</> : null}.</>}
          </p>
          {buchi.length > 0 && <p className="mt-1 text-xs text-warn">Giorni non ancora letti dal giro: {buchi.map((s) => `${s.stazione} ${s.mancanti.slice(0, 10).join(", ")}${s.mancanti.length > 10 ? "…" : ""}`).join(" · ")}. Nel file mancano, non sono a zero.</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <a className="btn-primary" href={`/api/presenze/csv-amazon?mese=${mese}`} download>Scarica {nomeMese} (tutte le station)</a>
            <span className="text-sm text-ink-muted">oppure una station:</span>
            {conDati.map((s) => <a key={s.stazione} className="btn-secondary" href={`/api/presenze/csv-amazon?mese=${mese}&station=${s.stazione}`} download title={`${s.stazione}: fino al ${itg(s.finoAl!)}${s.mancanti.length ? `, ${s.mancanti.length} giorni non ancora letti` : ""}`}>{s.stazione}</a>)}
          </div>
        </>
      )}
    </Esplodi>
  );
}
