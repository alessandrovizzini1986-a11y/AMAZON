"use client";

import Link from "next/link";
import { PASSO } from "@/domain/percorsi/percorso";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SelettoreMese } from "@/components/SelettoreMese";
import { Guida } from "@/components/Guida";
import type { FileLocale } from "@/lib/presenze/riconosci";
import { elencoFile, salvaFile } from "@/lib/presenze/archivioLocale";
import type { EsitoSync } from "@/lib/presenze/condivisi";
import type { CoperturaMese } from "@/domain/presenze/csvAddetti";
import { etichettaMese } from "@/lib/mesi";
import { erroreLeggendo } from "@/lib/erroreClient";
import { registraFile, type FileMeta } from "../actions";
import { AttivaNotifiche } from "@/components/AttivaNotifiche";
import { PAGINA_ZUCCHETTI } from "@/domain/presenze/operations";
import { FILE_TOLTO } from "@/domain/presenze/condivisi";
import { rispostaOps } from "./sintesi";
import { cosaServe, giornoScritto, mancaPerScadenza, NOME_FILE, prossimeScadenze, type FileAtteso } from "@/domain/presenze/scadenzeOperations";

// il codice che legge i file si carica quando serve, dopo il primo disegno
const sincronizzaCondivisi = async (...a: Parameters<typeof import("@/lib/presenze/condivisi").sincronizzaCondivisi>) => (await import("@/lib/presenze/condivisi")).sincronizzaCondivisi(...a);
const riconosci = async (...a: Parameters<typeof import("@/lib/presenze/riconosci").riconosci>) => (await import("@/lib/presenze/riconosci")).riconosci(...a);

type Meta = Omit<FileLocale, "buffer" | "flexRows">;
type Esito = { nome: string; esito: "attesa" | "ok" | "errore" | "tolto"; msg: string; zucchetti?: boolean; /** tolto dal sito a mano: serve per «Caricalo lo stesso» */ file?: File };

const FMT = new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
const quando = (iso: string) => FMT.format(new Date(iso));
const ggmm = (d: string) => d.slice(5).split("-").reverse().join("/");
const elenco = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);
const maiuscola = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const TIPI = [["SIC", "dipendenti (SIC)"], ["STD", "somministrati (STD)"]] as const;

/**
 * L'archivio visto da un operations (richiesta n. 10 del sito): solo i tracking delle sue station e, dal 22/12/2026, gli
 * export Zucchetti per il controllo di fine mese. Trascina i file, vede cosa c'è e cosa manca, le prossime scadenze,
 * fino a che giorno ci sono i pacchi di Amazon e scarica il CSV. Niente da togliere: un file
 * nuovo prende il posto di quello vecchio della stessa station e dello stesso mese. I filtri veri sono sul server.
 */
export function ArchivioOps({ mese, stations, portale, oggi }: { mese: string; stations: string[]; portale: CoperturaMese; /** oggi a Roma (AAAA-MM-GG), dal server */ oggi: string }) {
  const router = useRouter();
  const [locali, setLocali] = useState<Meta[]>([]);
  const [pronto, setPronto] = useState(false);
  const [esiti, setEsiti] = useState<Esito[]>([]);
  const [lavoro, setLavoro] = useState(false);
  const [drag, setDrag] = useState(false);
  const [sync, setSync] = useState<EsitoSync | null>(null);
  const [sincro, setSincro] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const ricarica = useCallback(async (forza = false, appena: string[] = [], rimetti = false) => {
    setSincro("Controllo i file sul sito…");
    const r = await sincronizzaCondivisi({ forza, progress: setSincro, appena, rimetti });
    try { setLocali(await elencoFile()); } catch { setLocali([]); }
    setSync(r); setSincro(""); setPronto(true);
    return r;
  }, []);
  useEffect(() => { void ricarica(); }, [ricarica]);

  const carica = async (files: File[], rimetti = false) => {
    if (!files.length || lavoro) return;
    setLavoro(true);
    setEsiti(files.map((f) => ({ nome: f.name, esito: "attesa", msg: "lo sto leggendo…" })));
    const metas: FileMeta[] = [];
    const letti: { i: number; hash: string; nome: string }[] = [];
    const segna = (i: number, e: Partial<Esito>) => setEsiti((s) => s.map((x, j) => (j === i ? { ...x, ...e } : x)));
    for (let i = 0; i < files.length; i++) {
      try {
        const r = await riconosci(files[i]);
        if (r.kind === "FLEX") throw new Error("questo è un CSV di Amazon: qui servono i tracking e gli export Zucchetti (i pacchi di Amazon li scarica già l'ufficio)");
        const zuc = r.kind === "ZUCCHETTI";
        if (!r.station || !stations.includes(r.station)) throw new Error(`questo ${zuc ? "export Zucchetti" : "tracking"} è di ${r.station ?? "una station che non riconosco"}: tu segui ${elenco(stations)}. Non l'ho caricato`);
        await salvaFile(r);
        letti.push({ i, hash: r.hash, nome: r.nome });
        for (const m of r.mesi) metas.push({ nomeFile: r.nome, hashSha256: r.hash, tipo: zuc ? "ZUCCHETTI" : r.tipo === "SIC" ? "TRACKING_SIC" : "TRACKING_STD", station: r.station as FileMeta["station"], anno: Number(m.slice(0, 4)), mese: Number(m.slice(5, 7)), giorno: 0, righe: r.righe });
        if (zuc) { segna(i, { esito: "attesa", zucchetti: true, msg: `Export Zucchetti di ${r.station}, ${r.mesi.map((m) => etichettaMese(m).toLowerCase()).join(", ")}.` }); continue; }
        const parziale = r.parziali?.length ? ` Attenzione: ${r.parziali.map((p) => `${etichettaMese(p.mese).toLowerCase()} ha solo ${p.giorni} giorni (dal ${ggmm(p.dal)} al ${ggmm(p.al)})`).join("; ")}: per quel mese non lo uso.` : "";
        segna(i, { esito: "attesa", msg: `Tracking dei ${r.tipo === "SIC" ? "dipendenti" : "somministrati"} di ${r.station}, ${r.mesi.map((m) => etichettaMese(m).toLowerCase()).join(", ")}.${parziale}` });
      } catch (e) {
        segna(i, { esito: "errore", msg: erroreLeggendo(e) });
      }
    }
    if (metas.length) { try { await registraFile(metas); } catch { /* il registro è in più: i file sono comunque in archivio */ } }
    // «Caricato» si dice solo quando il file è davvero sul sito: letto e basta non vuol dire arrivato
    const r = await ricarica(true, letti.map((x) => x.hash), rimetti);
    const arrivati = new Set(r.sito.map((f) => f.hash));
    for (const x of letti) {
      if (arrivati.has(x.hash)) segna(x.i, { esito: "ok" });
      else if (r.rifiutati?.includes(x.nome)) segna(x.i, { esito: "tolto", msg: "", file: files[x.i] });
      else segna(x.i, { esito: "errore", msg: `l'ho letto ma non so se è arrivato sul sito: non lo vedo. Controlla la connessione e trascinalo di nuovo.` });
    }
    setLavoro(false);
    router.refresh();
  };

  const sulSito = useMemo(() => new Map((sync?.sito ?? []).map((f) => [f.hash, f])), [sync]);
  /** il tracking più recente di quella station e di quel tipo per il mese scelto */
  const fileDi = (st: string, tipo: string) => locali.filter((f) => f.kind === "TRACKING" && f.station === st && f.tipo === tipo && f.mesi.includes(mese)).sort((a, b) => b.caricatoIl.localeCompare(a.caricatoIl))[0];
  /** l'export Zucchetti più recente di quella station per il mese scelto */
  const zucDi = (st: string) => locali.filter((f) => f.kind === "ZUCCHETTI" && f.station === st && f.mesi.includes(mese)).sort((a, b) => b.caricatoIl.localeCompare(a.caricatoIl))[0];
  /** il mese scelto è già finito: l'export Zucchetti a quel punto serve, prima no */
  const meseFinito = mese < oggi.slice(0, 7);
  const scadenze = prossimeScadenze(oggi);
  /** i file delle sue station per un mese, detti come nelle scadenze */
  const presentiNel = (m: string) => locali.flatMap((f): FileAtteso[] => {
    const cosa = f.kind === "ZUCCHETTI" ? "ZUCCHETTI" as const : f.kind === "TRACKING" && f.tipo ? f.tipo : null;
    return cosa && f.station && f.mesi.includes(m) ? [{ station: f.station, cosa }] : [];
  });
  const nomeMese = etichettaMese(mese).toLowerCase();
  const errori = esiti.filter((e) => e.esito === "errore"), tolti = esiti.filter((e) => e.esito === "tolto"), buoni = esiti.filter((e) => e.esito === "ok");
  const testa = rispostaOps(stations, presentiNel(mese), meseFinito);
  const mancano = pronto ? testa.mancano.map((f) => `${f.station} ${TIPI.find(([t]) => t === f.cosa)![1]}`) : [];

  // cosa manca per la scadenza più vicina, solo se in testa alla pagina non c'è già (e solo se il sito ha risposto)
  const primaScadenza = scadenze[0];
  const mancaPerPrima = pronto && !sync?.errore && primaScadenza
    ? mancaPerScadenza(primaScadenza, stations, presentiNel(primaScadenza.mese), { mese, file: [...testa.mancano, ...testa.senzaZucchetti.map((station) => ({ station, cosa: "ZUCCHETTI" as const }))] }, oggi) : [];

  if (!stations.length) return <p className="card p-5 text-sm text-warn">Alla tua utenza non è ancora stata assegnata una station: scrivilo in «Richieste modifica».</p>;

  return (
    <div className="flex flex-col gap-4">
      <section className="card flex flex-wrap items-end justify-between gap-3 p-4 md:p-5">
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold leading-snug md:text-[19px]">I tracking di {elenco(stations)}, {nomeMese}<Guida
            cosa="I file del mese delle tue station: i tracking e l'export Zucchetti, quali ci sono e quali mancano, e fino a che giorno ci sono i pacchi di Amazon."
            da="I file che trascini qui tu o l'ufficio, e i pacchi per driver che l'ufficio scarica ogni giorno dal portale di Amazon."
            come="Per ogni station servono due file: il tracking dei dipendenti (SIC) e quello dei somministrati (STD). A fine mese serve anche l'export Zucchetti, per il controllo con Zucchetti. Un file nuovo prende il posto di quello vecchio della stessa station e dello stesso mese."
            perche="Per vedere in una schermata se hai tutto quello che serve prima di fare la verifica." /></h2>
          <p className="mt-0.5 text-sm text-ink-muted">
            {!pronto ? (sincro || "Sto controllando i file…") : mancano.length ? <>Manca ancora: <b className="font-semibold text-danger">{mancano.join(", ")}</b>.</> : <>I tracking ci sono tutti. Puoi passare alla <Link href={PASSO.verifica(mese).href} className="font-semibold text-brand underline">verifica</Link>.</>}{pronto && testa.zucchetti && <> {testa.zucchetti}</>}
            {sync?.errore && <span className="block text-warn">{sync.errore}</span>}
          </p>
        </div>
        <SelettoreMese value={mese} href="/presenze/archivio" />
      </section>

      {scadenze.length > 0 && (
        <section data-tour="ops-scadenze" className="card flex flex-col gap-2 p-4 md:p-5" aria-label="Prossime scadenze">
          <h2 className="text-[17px] font-semibold">Le prossime scadenze<Guida
            cosa="I due giorni entro cui i file delle tue station devono essere sul sito, e cosa serve per ognuno."
            da="Le regole date dal titolare: il terzo lunedì di ogni mese e il primo del mese dopo."
            come="Il terzo lunedì servono i tracking del mese aggiornati. Il primo del mese dopo servono i tracking completi del mese appena finito e l'export Zucchetti, con la verifica e il controllo con Zucchetti fatti."
            perche="Per non arrivare al giorno della scadenza con un file che manca: il sito te lo ricorda tre giorni prima e il giorno stesso." /></h2>
          <ul className="flex flex-col gap-1.5 text-sm">
            {scadenze.map((sc) => (
              <li key={sc.giorno} className="rounded-control border border-line px-3 py-2"><b className="font-semibold">{sc.giorno === oggi ? "Oggi" : maiuscola(giornoScritto(sc.giorno))}</b>: {cosaServe(sc, [])}.
                {sc === primaScadenza && mancaPerPrima.length > 0 && <span className="mt-0.5 block">Ti manca ancora: <b className="font-semibold text-danger">{mancaPerPrima.map((f) => `${f.station} ${NOME_FILE[f.cosa]}`).join(", ")}</b>.</span>}</li>
            ))}
          </ul>
          <p className="text-[13px] text-ink-muted">Il sito te lo ricorda tre giorni prima e il giorno stesso, con un avviso qui e una notifica sul telefono o sul computer. Per la notifica:</p>
          <div><AttivaNotifiche /></div>
        </section>
      )}

      <section data-tour="ops-carica"
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); void carica([...e.dataTransfer.files]); }}
        className={`card flex flex-col items-center gap-3 border-2 border-dashed p-6 text-center transition-colors md:p-8 ${drag ? "border-brand bg-brand-light" : "border-[#c4ccd6]"}`}>
        <p className="text-lg font-semibold">Trascina qui i tracking</p>
        <p className="max-w-xl text-sm text-ink-muted">I file Excel dei dipendenti e dei somministrati, anche tutti insieme, e a fine mese l&apos;export di Zucchetti. Il sito capisce da solo station e mese. Se hai corretto un file, ricaricalo: quello nuovo prende il posto di quello vecchio.</p>
        <input ref={input} type="file" multiple accept=".xlsx,.xlsm" className="hidden" onChange={(e) => { void carica([...(e.target.files ?? [])]); e.target.value = ""; }} />
        <button type="button" className="btn-primary" disabled={lavoro} onClick={() => input.current?.click()}>{lavoro ? "Sto leggendo i file…" : "Oppure scegli i file"}</button>
        {lavoro && sincro && <p className="text-xs text-ink-muted" aria-live="polite">{sincro}</p>}
      </section>

      {esiti.length > 0 && (
        <section className="card p-4" aria-live="polite">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-[0.06em] text-ink-muted">I file che hai appena trascinato</h2>
          {tolti.length > 0 && (
            <div role="alert" className="mb-2 rounded-control border border-warn bg-warn-soft px-3 py-2 text-sm">
              <ul className="flex flex-col gap-0.5">{tolti.map((s, i) => <li key={i} className="break-words"><b>{s.nome}</b>: {FILE_TOLTO}</li>)}</ul>
              <button type="button" className="btn-secondary mt-2" disabled={lavoro} onClick={() => void carica(tolti.flatMap((s) => (s.file ? [s.file] : [])), true)}>{tolti.length === 1 ? "Caricalo lo stesso" : "Caricali lo stesso"}</button>
            </div>
          )}
          {errori.length > 0 && (
            <div role="alert" className="mb-2 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">
              <p className="font-semibold">{errori.length === 1 ? "Un file non è stato caricato." : `${errori.length} file non sono stati caricati.`}</p>
              <ul className="mt-1 flex flex-col gap-0.5">{errori.map((s, i) => <li key={i} className="break-words"><b>{s.nome}</b>: {s.msg}</li>)}</ul>
            </div>
          )}
          <ul className="flex flex-col gap-1.5 text-sm">
            {esiti.filter((e) => e.esito !== "errore" && e.esito !== "tolto").map((s, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className={s.esito === "ok" ? "badge-ok" : "badge-neutral"}>{s.esito === "ok" ? "Caricato" : "…"}</span>
                <span className="min-w-0 break-words font-medium">{s.nome}</span>
                <span className="min-w-0 break-words text-ink-muted">{s.msg}</span>
              </li>
            ))}
          </ul>
          {!lavoro && buoni.length > 0 && (
            <p className="mt-3 flex flex-wrap gap-2">
              {buoni.some((b) => !b.zucchetti) && <Link href={PASSO.verifica(mese).href} className="btn-primary">Adesso fai la verifica</Link>}
              {buoni.some((b) => b.zucchetti) && <Link href={PAGINA_ZUCCHETTI} className={buoni.some((b) => !b.zucchetti) ? "btn-secondary" : "btn-primary"}>Fai il controllo con Zucchetti</Link>}
            </p>
          )}
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-2" data-tour="ops-file">
        {stations.map((st, n) => {
          const cop = portale.station.find((s) => s.stazione === st);
          return (
            <section key={st} className="card flex flex-col gap-3 p-4 md:p-5" aria-label={`Station ${st}`}>
              <h3 className="text-[17px] font-semibold">{st}</h3>
              <ul className="flex flex-col gap-2 text-sm">
                {TIPI.map(([tipo, nome]) => {
                  const f = pronto ? fileDi(st, tipo) : undefined;
                  const s = f ? sulSito.get(f.hash) : undefined;
                  return (
                    <li key={tipo} className="rounded-control border border-line px-3 py-2">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                        <span className="font-semibold">Tracking dei {nome}</span>
                        {!pronto ? <span className="text-ink-faint">—</span> : f ? <span className="badge-ok">c&apos;è</span> : <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger">manca</span>}
                      </div>
                      {f && <p className="mt-0.5 break-words text-[13px] text-ink-muted">{f.nome}<span className="block">caricato il {quando(s?.caricatoIl ?? f.caricatoIl)}{s?.caricatoDa ? ` da ${s.caricatoDa}` : ""}{!s && sync && !sync.errore ? " · solo su questo computer" : ""}</span></p>}
                      {pronto && !f && <p className="mt-0.5 text-[13px] text-ink-muted">Per {nomeMese} non c&apos;è ancora: trascinalo qui sopra.</p>}
                    </li>
                  );
                })}
                {(() => {
                  const f = pronto ? zucDi(st) : undefined;
                  const s = f ? sulSito.get(f.hash) : undefined;
                  return (
                    <li className="rounded-control border border-line px-3 py-2" {...(n === 0 ? { "data-tour": "ops-zucchetti-file" } : {})}>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                        <span className="font-semibold">Export Zucchetti</span>
                        {!pronto ? <span className="text-ink-faint">—</span> : f ? <span className="badge-ok">c&apos;è</span> : meseFinito ? <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger">manca</span> : <span className="badge-neutral">a fine mese</span>}
                      </div>
                      {f && <p className="mt-0.5 break-words text-[13px] text-ink-muted">{f.nome}<span className="block">caricato il {quando(s?.caricatoIl ?? f.caricatoIl)}{s?.caricatoDa ? ` da ${s.caricatoDa}` : ""}{!s && sync && !sync.errore ? " · solo su questo computer" : ""}</span><Link href={PAGINA_ZUCCHETTI} className="font-semibold text-brand underline">Fai il controllo con Zucchetti</Link></p>}
                      {pronto && !f && <p className="mt-0.5 text-[13px] text-ink-muted">{meseFinito ? `Per ${nomeMese} non c'è: scaricalo da Zucchetti e trascinalo qui sopra, serve per il controllo di fine mese.` : `Serve a fine mese, per controllare che le ore di ${nomeMese} tornino con Zucchetti.`}</p>}
                    </li>
                  );
                })()}
              </ul>
              <div className="rounded-control bg-surface px-3 py-2 text-sm" {...(n === 0 ? { "data-tour": "ops-csv" } : {})}>
                <p className="font-semibold">Pacchi di Amazon</p>
                <p className="text-[13px] text-ink-muted">
                  {!cop || !cop.finoAl ? `Per ${nomeMese} non ci sono ancora.` : <>Ci sono fino al <b className="font-semibold text-ink">{ggmm(cop.finoAl)}</b>.{cop.mancanti.length ? ` Mancano i giorni ${cop.mancanti.join(", ")}: per quei giorni la verifica non può dire chi era in rotta.` : ""}</>}
                </p>
                {cop?.finoAl && <a className="mt-1.5 inline-block text-[13px] font-semibold text-brand underline" href={`/api/presenze/csv-amazon?mese=${mese}&station=${st}`}>Scarica il CSV Amazon di {st}</a>}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
