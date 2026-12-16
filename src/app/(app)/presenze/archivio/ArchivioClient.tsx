"use client";

import { SelettoreMese } from "@/components/SelettoreMese";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { STATIONS } from "@/domain/presenze/regole";
import type { FileLocale } from "@/lib/presenze/riconosci";
import { eliminaFile, elencoFile, salvaFile } from "@/lib/presenze/archivioLocale";
import type { EsitoSync } from "@/lib/presenze/condivisi";
import { registraFile, type FileMeta } from "../actions";
import { togliCondiviso } from "@/lib/presenze/condivisiServer";
import { Aiuto, DoveFinisce } from "@/components/Aiuto";
import { Guida } from "@/components/Guida";
import { ZONA_PRESENZE } from "@/domain/riconosciFile";
import type { CoperturaMese } from "@/domain/presenze/csvAddetti";

// codice di lettura dei file (papaparse, tracking, sincronizzazione): si carica quando serve, dopo il primo disegno
const sincronizzaCondivisi = async (...a: Parameters<typeof import("@/lib/presenze/condivisi").sincronizzaCondivisi>) => (await import("@/lib/presenze/condivisi")).sincronizzaCondivisi(...a);
const riconosci = async (...a: Parameters<typeof import("@/lib/presenze/riconosci").riconosci>) => (await import("@/lib/presenze/riconosci")).riconosci(...a);

export type Registrato = { tipo: string; station: string; giorno: number; nomeFile: string; caricatoDa: string; caricatoIl: string };
type Meta = Omit<FileLocale, "buffer" | "flexRows">;
type Stato = { nome: string; esito: "attesa" | "ok" | "errore"; msg: string };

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
const FMT_DT = new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
const giorno = (iso: string) => FMT_GIORNO.format(new Date(iso));
const dt = (iso: string) => FMT_DT.format(new Date(iso));
/** File mostrati subito nell'elenco: gli altri si aprono con un pulsante. */
const FILE_SUBITO = 60;

export function ArchivioClient({ mese, registrati, canRun, portale }: { mese: string; registrati: Registrato[]; canRun: boolean; portale: CoperturaMese }) {
  const router = useRouter();
  const [locali, setLocali] = useState<Meta[]>([]);
  const [stati, setStati] = useState<Stato[]>([]);
  const [lavoro, setLavoro] = useState(false);
  const [drag, setDrag] = useState(false);
  const [sync, setSync] = useState<EsitoSync | null>(null);
  const [sincro, setSincro] = useState("");
  const [tutti, setTutti] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // prima prende dal sito i file caricati dagli altri PC (e manda quelli che ha solo questo), poi mostra l'archivio
  const ricarica = useCallback(async (forza = false) => {
    setSincro("Controllo i file sul sito…");
    const r = await sincronizzaCondivisi({ forza, progress: setSincro });
    setSync(r); setSincro("");
    try { setLocali(await elencoFile()); } catch { setLocali([]); }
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

  const carica = async (files: File[]) => {
    if (!files.length || lavoro) return;
    setLavoro(true);
    setStati(files.map((f) => ({ nome: f.name, esito: "attesa", msg: "in lettura…" })));
    const metas: FileMeta[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      try {
        const r = await riconosci(f);
        await salvaFile(r);
        metas.push(...metasDi(r));
        const cosa = r.kind === "FLEX"
          ? `CSV Amazon: ${new Set(r.giorniFlex!.map((g) => g.station)).size} station, ${new Set(r.giorniFlex!.map((g) => g.data)).size} giorni, ${r.righe} righe`
          : `${KIND_LABEL[r.kind]}${r.tipo ? " " + r.tipo : ""} ${r.station} · mesi ${r.mesi.join(", ")}${r.parziali?.length ? ` · ATTENZIONE: ${r.parziali.map((p) => `${p.mese} ha solo ${p.giorni} giorni (dal ${p.dal.slice(8)}/${p.dal.slice(5, 7)} al ${p.al.slice(8)}/${p.al.slice(5, 7)}), non vale per il controllo`).join("; ")}` : ""}`;
        setStati((s) => s.map((x, j) => (j === i ? { ...x, esito: "ok", msg: cosa } : x)));
      } catch (e) {
        setStati((s) => s.map((x, j) => (j === i ? { ...x, esito: "errore", msg: e instanceof Error ? e.message : "non leggibile" } : x)));
      }
    }
    if (metas.length && canRun) {
      try { await registraFile(metas); } catch { /* il registro sul server è facoltativo: i file restano locali */ }
    }
    await ricarica(true);
    setLavoro(false);
    router.refresh();
  };

  const sulSito = useMemo(() => new Map((sync?.sito ?? []).map((f) => [f.hash, f])), [sync]);
  const rimuovi = async (f: Meta) => {
    const condiviso = sulSito.get(f.hash);
    if (condiviso) {
      if (!window.confirm(`Tolgo "${f.nome}" anche dal sito: sparisce anche dagli altri PC. Va bene?`)) return;
      try { await togliCondiviso(f.hash); } catch { window.alert("Non riesco a toglierlo dal sito: riprova tra poco."); return; }
    }
    await eliminaFile(f.hash);
    await ricarica(true);
  };

  // griglia del mese: CSV Amazon per station e giorno (server + locali), badge tracking/Zucchetti
  const [anno, m] = mese.split("-").map(Number);
  const nGiorni = new Date(Date.UTC(anno, m, 0)).getUTCDate();
  const griglia = useMemo(() => {
    const flex = new Set<string>();
    for (const r of registrati) if (r.tipo === "FLEX_CSV") flex.add(`${r.station}|${r.giorno}`);
    for (const f of locali) for (const g of f.giorniFlex ?? []) if (g.data.startsWith(mese)) flex.add(`${g.station}|${Number(g.data.slice(8))}`);
    const badge = (st: string, tipo: string) => {
      const loc = locali.find((f) => f.station === st && f.mesi.includes(mese) && (tipo === "ZUCCHETTI" ? f.kind === "ZUCCHETTI" : f.kind === "TRACKING" && `TRACKING_${f.tipo}` === tipo));
      const srv = registrati.find((r) => r.station === st && r.tipo === tipo);
      return loc ? { ok: true, quando: dt(loc.caricatoIl), locale: true } : srv ? { ok: true, quando: dt(srv.caricatoIl), locale: false } : { ok: false, quando: "", locale: false };
    };
    return STATIONS.map((st) => ({
      st,
      // per ogni giorno: c'è il CSV caricato, oppure i pacchi li ha già letti il giro del portale (non è un CSV mancante)
      giorni: Array.from({ length: nGiorni }, (_, i) => (flex.has(`${st}|${i + 1}`) ? "csv" : portale.station.find((p) => p.stazione === st)?.coperti.includes(i + 1) ? "portale" : "manca") as "csv" | "portale" | "manca"),
      sic: badge(st, "TRACKING_SIC"), std: badge(st, "TRACKING_STD"), zuc: badge(st, "ZUCCHETTI"),
    }));
  }, [registrati, locali, mese, nGiorni, portale]);

  const oggi = new Date();
  const ultimoGiorno = oggi.getFullYear() === anno && oggi.getMonth() + 1 === m ? oggi.getDate() - 1 : nGiorni;

  return (
    <div className="flex flex-col gap-6">
      {canRun && (
        <section
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); carica([...e.dataTransfer.files]); }}
          className={`card flex flex-col items-center gap-3 border-2 border-dashed p-8 text-center transition-colors ${drag ? "border-brand bg-brand-light" : "border-[#c4ccd6]"}`}
        >
          <p className="text-lg font-semibold">Trascina qui i file</p>
        <DoveFinisce tipo="CONDIVISO" />
          <p className="max-w-xl text-sm text-ink-muted">.csv Amazon (singoli o uniti), tracking .xlsx/.xlsm SIC e STD, export Zucchetti <code>Amazon_AAAA_MM_Città_*.xlsm</code>. Puoi trascinarne quanti vuoi insieme.</p>
          <input ref={input} type="file" multiple accept=".csv,.xlsx,.xlsm" className="hidden" onChange={(e) => carica([...(e.target.files ?? [])])} />
          <button type="button" className="btn-primary" disabled={lavoro} onClick={() => input.current?.click()}>
            {lavoro ? "Lettura in corso…" : "Oppure scegli i file"}
          </button> <Aiuto k="presenze.archivio" />
        </section>
      )}

      {stati.length > 0 && (
        <section className="card p-4">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-[0.06em] text-ink-muted">Ultimo caricamento<Guida cosa="L'esito dei file che hai appena trascinato: riconosciuto oppure no, e cosa c'era dentro." da="I file trascinati in questa pagina adesso, letti nel tuo browser." perche="Per accorgerti subito se un file non è stato riconosciuto." /></h2>
          <ul className="flex flex-col gap-1 text-sm">
            {stati.map((s, i) => (
              <li key={i} className="flex gap-2">
                <span className={s.esito === "ok" ? "badge-ok" : s.esito === "errore" ? "badge-danger" : "badge-neutral"}>{s.esito === "ok" ? "OK" : s.esito === "errore" ? "Non riconosciuto" : "…"}</span>
                <span className="font-medium">{s.nome}</span>
                <span className="text-ink-muted">— {s.msg}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card p-4 md:p-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[19px] font-semibold">Cosa c&apos;è e cosa manca<Guida cosa="Per ogni station e per ogni giorno del mese, se c'è il CSV di Amazon; a destra, se ci sono i tracking SIC e STD e lo Zucchetti del mese." da="I file trascinati in questa pagina, da questo PC o da quello di un collega." come="Verde = il CSV del giorno c'è. Rosso = giorno già passato senza CSV. Grigio = giorno non ancora passato. Per tracking e Zucchetti: la spunta con la data di caricamento, oppure «manca»." perche="I controlli delle presenze partono solo se i file ci sono tutti: qui vedi cosa chiedere alle station." /></h2>
            <p className="text-sm text-ink-muted"><span className="mr-1 inline-block h-3 w-3 rounded bg-[#17663f] align-middle" /> CSV Amazon caricato · <span className="mx-1 inline-block h-3 w-3 rounded bg-[#1f6feb] align-middle" /> pacchi letti dal giro del portale (il CSV non serve) · <span className="mx-1 inline-block h-3 w-3 rounded bg-danger-soft align-middle" /> giorno passato senza dati. A destra i tracking e Zucchetti del mese.</p>
          </div>
          <SelettoreMese value={mese} href="/presenze/archivio" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 bg-surface-raised px-2 py-1 text-left">Station</th>
                {Array.from({ length: nGiorni }, (_, i) => <th key={i} className="w-6 px-0 py-1 text-center font-semibold text-ink-muted">{i + 1}</th>)}
                <th className="px-2 py-1 text-left">Tracking SIC</th>
                <th className="px-2 py-1 text-left">Tracking STD</th>
                <th className="px-2 py-1 text-left">Zucchetti</th>
              </tr>
            </thead>
            <tbody>
              {griglia.map((r) => (
                <tr key={r.st} className="border-t border-[#eef1f4]">
                  <td className="sticky left-0 bg-surface-raised px-2 py-1.5 font-mono font-semibold">{r.st}</td>
                  {r.giorni.map((stato, i) => (
                    <td key={i} className="px-0.5 py-1.5" title={`${r.st} ${i + 1}/${m}: ${stato === "csv" ? "CSV caricato" : stato === "portale" ? "pacchi letti dal giro del portale (il CSV non serve)" : i + 1 <= ultimoGiorno ? "nessun dato: né CSV né giro del portale" : "giorno non ancora passato"}`}>
                      <span className={`mx-auto block h-5 w-5 rounded ${stato === "csv" ? "bg-[#17663f]" : stato === "portale" ? "bg-[#1f6feb]" : i + 1 <= ultimoGiorno ? "bg-danger-soft" : "bg-surface-sunken"}`} />
                    </td>
                  ))}
                  {[r.sic, r.std, r.zuc].map((b, i) => (
                    <td key={i} className="whitespace-nowrap px-2 py-1.5">
                      {b.ok ? <span className="badge-ok" title={b.locale ? "su questo PC" : "caricato da un altro PC"}>✔ {b.quando}</span> : <span className="badge-danger">✘ manca</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-ink-faint">Rosso = giorno già passato senza CSV e non ancora letto dal giro del portale: basta fare il giro. I file caricati da un altro PC arrivano da soli in questo archivio, se sono ancora sul sito.</p>
      </section>

      <CsvDelMese mese={mese} portale={portale} />

      <section className="card p-4 md:p-6">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[19px] font-semibold">File nell&apos;archivio ({locali.length})<Guida cosa="Tutti i file delle presenze che questo PC ha in archivio: tipo, station, mesi coperti, righe, quando sono stati caricati e fino a quando restano sul sito." da="I file trascinati in questa pagina da te e dai colleghi: quelli ancora sul sito arrivano da soli su questo PC." come="Un file che copre solo una parte del mese è segnato in giallo e non vale per il controllo." perche="Per sapere quali file usano i controlli e togliere quelli sbagliati." /></h2>
          <p className="text-xs text-ink-muted" aria-live="polite">
            {sincro || (sync && (sync.errore && !sync.sito.length ? <span className="text-warn">Sito non raggiungibile: vedi solo i file di questo PC.</span> : <>
              {sync.sito.length} sul sito, condivisi con gli altri PC
              {sync.scaricati > 0 && ` · ${sync.scaricati} appena arrivati`}
              {sync.caricati > 0 && ` · ${sync.caricati} appena mandati`}
              {sync.tolti > 0 && ` · ${sync.tolti} tolti perché tolti dal sito`}
              {sync.errore && <span className="text-warn"> · {sync.errore}</span>}
            </>))}
          </p>
        </div>
        {locali.length === 0 ? (
          <p className="text-sm text-ink-muted">Nessun file, né qui né sul sito. Trascinali nel riquadro in alto.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr><th>File</th><th>Tipo</th><th>Station</th><th>Mesi</th><th>Righe</th><th>Caricato</th><th>Sul sito</th><th></th></tr></thead>
              <tbody>
                {(tutti ? locali : locali.slice(0, FILE_SUBITO)).map((f) => (
                  <tr key={f.hash}>
                    <td className="max-w-[320px] truncate" title={f.nome}>{f.nome}</td>
                    <td>{KIND_LABEL[f.kind]}{f.tipo ? ` ${f.tipo}` : ""}</td>
                    <td className="font-mono">{f.station ?? (f.giorniFlex ? [...new Set(f.giorniFlex.map((g) => g.station))].join(" ") : "—")}</td>
                    <td>{f.mesi.join(", ")}{f.parziali?.map((p) => <div key={p.mese} className="text-xs font-semibold text-warn">{p.mese}: solo {p.giorni} giorni (dal {p.dal.slice(8)}/{p.dal.slice(5, 7)} al {p.al.slice(8)}/{p.al.slice(5, 7)}), non vale per il controllo</div>)}</td>
                    <td className="tabular-nums">{f.righe}</td>
                    <td className="whitespace-nowrap">{dt(f.caricatoIl)}</td>
                    <td className="whitespace-nowrap text-xs">{(() => { const c = sulSito.get(f.hash); return c ? <span title={`Caricato da ${c.caricatoDa}; si cancella dal sito il ${giorno(c.scadeIl)}`}>✔ {c.caricatoDa} · fino al {giorno(c.scadeIl)}</span> : <span className="text-ink-muted">solo qui</span>; })()}</td>
                    <td>{(canRun || !sulSito.has(f.hash)) && <button type="button" className="text-xs font-semibold text-danger hover:underline" onClick={() => rimuovi(f)}>Rimuovi</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!tutti && locali.length > FILE_SUBITO && (
          <p className="mt-3 flex flex-wrap items-center gap-3 text-sm text-ink-muted">Vedi i primi {FILE_SUBITO} di {locali.length} file, in ordine di nome.
            <button type="button" className="btn-secondary" onClick={() => setTutti(true)}>Mostra tutti i {locali.length} file</button></p>
        )}
      </section>
    </div>
  );
}

const itg = (d: string) => d.slice(5).split("-").reverse().join("/");

/**
 * Il CSV Amazon «Addetti alla consegna» del mese, rifatto dai dati del giro del portale (titolare 16/12/2026): si scarica in ogni
 * momento, intero o fino a dove si è arrivati. Il nome del file dice se è completo o fino a che giorno arriva.
 */
function CsvDelMese({ mese, portale }: { mese: string; portale: CoperturaMese }) {
  const conDati = portale.station.filter((s) => s.finoAl);
  const buchi = portale.station.filter((s) => s.finoAl && s.mancanti.length);
  const nomeMese = new Date(`${mese}-15T12:00:00Z`).toLocaleDateString("it-IT", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <section id="csv-amazon" className="card scroll-mt-20 p-4 md:p-6">
      <h2 className="text-[19px] font-semibold">CSV Amazon del mese, da scaricare<Guida
        cosa="Il file «Addetti alla consegna» di Amazon per tutto il mese scelto: una riga per driver e giorno con pacchi consegnati, spediti, DCR, RTS e DNR."
        da="I pacchi per driver che il giro del portale Amazon salva ogni giorno (gli stessi che usano le Presenze nei giorni senza CSV)."
        come="Stesse colonne del CSV di Amazon, con la station davanti. DVN5 e DVN6 stanno dentro DVN1 e DLZ3 dentro DLZ2: lo stesso driver si somma, come nei vecchi file. Il mese in corso arriva fino all'ultimo giorno letto dal giro: il nome del file lo dice («fino_al_15-12» oppure «completo»)."
        perche="I CSV non passano più da chi faceva lo scarico a mano: qui si prende in ogni momento il mese intero o il parziale, per qualsiasi mese." /></h2>
      {conDati.length === 0 ? (
        <p className="mt-1 text-sm text-ink-muted">Per {nomeMese} il giro del portale non ha ancora pacchi per driver: manca, non è zero. Cambia mese qui sopra o fai il giro del portale.</p>
      ) : (
        <>
          <p className="mt-1 text-sm">
            {portale.completo
              ? <><span className="badge-ok">mese completo</span> {nomeMese}: tutti i giorni di tutte le DS.</>
              : <><span className="badge-neutral">parziale</span> {nomeMese}: {portale.finoAl ? <>tutte le DS fino al <b>{itg(portale.finoAl)}</b></> : <>dati solo per {conDati.map((s) => s.stazione).join(", ")}</>}{portale.ultimoAtteso && portale.finoAl && portale.finoAl < portale.ultimoAtteso ? <> (si aspettava fino al {itg(portale.ultimoAtteso)}: il resto arriva con il prossimo giro)</> : null}.</>}
          </p>
          {buchi.length > 0 && <p className="mt-1 text-xs text-warn">Giorni non ancora letti dal giro: {buchi.map((s) => `${s.stazione} ${s.mancanti.slice(0, 10).join(", ")}${s.mancanti.length > 10 ? "…" : ""}`).join(" · ")}. Nel file mancano, non sono a zero.</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <a className="btn-primary" href={`/api/presenze/csv-amazon?mese=${mese}`} download>Scarica {nomeMese} (tutte le DS)</a>
            <span className="text-sm text-ink-muted">oppure una DS:</span>
            {conDati.map((s) => <a key={s.stazione} className="btn-secondary" href={`/api/presenze/csv-amazon?mese=${mese}&station=${s.stazione}`} download title={`${s.stazione}: fino al ${itg(s.finoAl!)}${s.mancanti.length ? `, ${s.mancanti.length} giorni non ancora letti` : ""}`}>{s.stazione}</a>)}
          </div>
        </>
      )}
    </section>
  );
}
