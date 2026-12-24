"use client";

import Link from "next/link";
import { Guida } from "@/components/Guida";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { parseInvoice, type Fattura } from "@/domain/fatture/parser";
import { deltaDaControllare, riepilogoDescrizioni, statiCaricamento, type EsitoFile, type Lettura } from "@/domain/fatture/importa";
import { daRigaPdf, ordinaRighe, tsv, type RigaFatt } from "@/domain/fatture/righe";
import { espandiFile, pagineDaPdf } from "@/lib/fatture/pdf";
import { scarica } from "@/lib/presenze/excelUtil";
import { Dropzone } from "@/components/Dropzone";
import { registraEsportazione, rottePagateMenoIn, verificaNumeri } from "./actions";
import { fatturaDaRegistrare, lottiFatture, type FatturaDaRegistrare } from "@/domain/fatture/daRegistrare";
import { Aiuto } from "@/components/Aiuto";
import { useDaConfermare } from "@/components/InVista";
import { fraseDaRegistrare, fraseNienteDaRegistrare, fraseRegistrate } from "./sintesi";

const eur = (x: number | null) => (x === null ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const isoD = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const ggmm = (d: Date | null) => (d ? d.toLocaleDateString("it-IT", { timeZone: "UTC" }) : "—");

const BADGE: Record<EsitoFile["stato"], string> = {
  nuova: "badge-ok",
  "da sostituire": "badge-warn",
  "già presente": "badge-neutral",
  "doppione nel caricamento": "badge-warn",
  errore: "badge-danger",
};

const GUIDA_STATO: Record<EsitoFile["stato"], string> = {
  nuova: "Quanti PDF sono fatture che il sito non aveva ancora.",
  "da sostituire": "Quanti PDF sono fatture già registrate ma con righe o importi diversi: Amazon le ha riviste.",
  "già presente": "Quanti PDF sono fatture già registrate e uguali: non portano righe nuove.",
  "doppione nel caricamento": "Quanti PDF hai trascinato due volte in questo stesso caricamento.",
  errore: "Quanti file non si sono potuti leggere.",
};

export function ImportaClient({ ultimo, prossimo, note, macro }: {
  ultimo: string | null; prossimo: number | null; note: string[]; macro: Record<string, { macroarea: string; microarea: string }>;
}) {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [stato, setStato] = useState("");
  const [esiti, setEsiti] = useState<EsitoFile[]>([]);
  const [registrato, setRegistrato] = useState(false);
  const [precompila, setPrecompila] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [meno, setMeno] = useState<{ casi: number; euro: number; esempi: string[]; tariffe: string[] } | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  const carica = async (files: File[]) => {
    if (!files.length) return;
    setLavoro(true); setEsiti([]); setRegistrato(false); setMsg(null); setMeno(null); setErrore(null);
    try {
      setStato("Apertura dei file…");
      const lista = await espandiFile(files);
      const letture: Lettura[] = [];
      for (const [i, f] of lista.entries()) {
        setStato(`Lettura PDF ${i + 1}/${lista.length}: ${f.nome}`);
        if (f.errore) { letture.push({ file: f.nome, sha256: f.sha256, errore: f.errore }); continue; }
        try {
          letture.push({ file: f.nome, sha256: f.sha256, fattura: parseInvoice(await pagineDaPdf(f.data), f.nome) });
        } catch {
          letture.push({ file: f.nome, sha256: f.sha256, errore: "PDF illeggibile" });
        }
      }
      setStato("Controllo nel registro…");
      const numeri = [...new Set(letture.map((l) => l.fattura?.numero).filter((n): n is string => !!n).map((n) => n.trim().toUpperCase().replace(/^N?V-/, "INV-")))];
      const reg = numeri.length ? await verificaNumeri(numeri) : {};
      setEsiti(statiCaricamento(letture, reg));
      setStato("");
    } catch (e) {
      setErrore(e instanceof Error ? e.message : String(e));
      setStato("");
    } finally {
      setLavoro(false);
    }
  };

  const nuove = esiti.filter((e) => (e.stato === "nuova" || e.stato === "da sostituire") && e.fattura) as (EsitoFile & { fattura: Fattura; numero: string })[];
  const righe: RigaFatt[] = useMemo(() => {
    const r = ordinaRighe(nuove.flatMap((e) => e.fattura.righe.map((x) => daRigaPdf(x, e.numero, e.fattura.ds!))));
    return precompila ? r.map((x) => ({ ...x, microarea: macro[x.descrizione]?.microarea ?? null, macroarea: macro[x.descrizione]?.macroarea ?? null })) : r;
  }, [nuove, precompila, macro]);
  const nonMappate = precompila ? [...new Set(righe.filter((r) => !r.macroarea).map((r) => r.descrizione))] : [];
  const descrizioni = useMemo(() => riepilogoDescrizioni(nuove.map((e) => e.fattura), new Set(note)), [nuove, note]);
  const daSostituire = esiti.filter((e) => e.stato === "da sostituire").map((e) => e.numero!);
  const quanti = (s: EsitoFile["stato"]) => esiti.filter((e) => e.stato === s).length;
  const conteggi = (["nuova", "da sostituire", "già presente", "doppione nel caricamento", "errore"] as const).map((s) => [s, quanti(s)] as const);

  const daSalvare = righe.length > 0 && !registrato;
  const daConfermare = useDaConfermare<HTMLDivElement>(daSalvare);

  /** Al primo Scarica / Copia: salva fatture e righe nel registro, a lotti di massimo 500 righe. Dà la frase con quante ne ha registrate. */
  const registra = async (): Promise<string> => {
    if (registrato || !nuove.length) return "";
    const daInviare: FatturaDaRegistrare[] = nuove.map((e) => fatturaDaRegistrare(e.numero, e.fattura, e.file, e.sha256, righe.filter((r) => r.numero === e.numero), e.stato === "da sostituire"));
    const lotti = lottiFatture(daInviare);
    let reg = 0;
    for (const [i, l] of lotti.entries()) {
      setStato(`Registrazione ${i + 1}/${lotti.length}…`);
      reg += (await registraEsportazione({ fatture: l })).registrate;
    }
    setStato("");
    setRegistrato(true);
    // rotte pagate meno della tariffa nelle fatture appena registrate: vanno contestate subito
    try { const m = await rottePagateMenoIn(daInviare.map((f) => f.numero)); setMeno(m.casi || m.tariffe.length ? m : null); } catch { /* il controllo resta comunque in Fatture → Da contestare */ }
    const fatte = fraseRegistrate(reg);
    setMsg(`${fatte} Righe: ${righe.length}.${daSostituire.length ? ` ${daSostituire.length === 1 ? "Una è stata sostituita" : `${daSostituire.length} sono state sostituite`}: in fatt_2026 cancella prima le righe vecchie di ${daSostituire.join(", ")}.` : ""}`);
    router.refresh();
    return fatte;
  };

  const excel = async () => {
    setLavoro(true);
    try {
      await registra();
      const fatture = esiti.filter((e) => e.fattura).map((e) => ({
        numero: e.numero ?? "", ds: e.fattura!.ds ?? "", tipo: e.fattura!.tipoDoc, dataFattura: isoD(e.fattura!.dataFattura), periodoDa: isoD(e.fattura!.periodoDa), periodoA: isoD(e.fattura!.periodoA),
        importoDovuto: e.fattura!.importoDovuto, sommaTotale: e.fattura!.sommaTotale, sommaAvere: e.fattura!.sommaAvere, delta: e.fattura!.delta, nRighe: e.fattura!.righe.length,
        stato: e.motivo ? `${e.stato} (${e.motivo})` : e.stato, file: e.file,
      }));
      const scartate = esiti.filter((e) => e.stato !== "nuova" && e.stato !== "da sostituire").map((e) => ({ file: e.file, stato: e.stato, motivo: e.motivo }));
      const { excelImport, nomeFileImport } = await import("@/lib/fatture/excelImport");
      await scarica(excelImport(righe, fatture, scartate, descrizioni), nomeFileImport());
    } catch (e) {
      setErrore(e instanceof Error ? e.message : String(e));
    } finally {
      setLavoro(false);
    }
  };

  const copia = async () => {
    setLavoro(true);
    try {
      const fatte = await registra();
      const testo = tsv(righe);
      try {
        await navigator.clipboard.writeText(testo);
      } catch {
        const ta = document.createElement("textarea");
        ta.value = testo;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      setMsg(`${fatte ? `${fatte} ` : ""}${righe.length} righe copiate: incollale in fondo a fatt_2026 (prima colonna DS).${daSostituire.length ? ` Prima cancella in fatt_2026 le righe vecchie di ${daSostituire.join(", ")}.` : ""}`);
    } catch (e) {
      setErrore(e instanceof Error ? e.message : String(e));
    } finally {
      setLavoro(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <p className="rounded-control border border-line bg-surface-raised px-4 py-3 text-sm">
        Ultima fattura registrata: <b className="font-mono">{ultimo ?? "nessuna"}</b>{prossimo !== null && <> · prossimo numero da scaricare: <b className="font-mono">{prossimo}</b></>}
      </p>
      <Dropzone titolo="Trascina qui i PDF delle fatture" tipi={["fatture"]} aiuto="fatture.importa" accept=".pdf,.zip" multiple lavoro={lavoro} onFiles={carica}
        testo={<>Solo se una fattura non è arrivata dal giro del portale (o è stata rivista da Amazon): anche 80 PDF insieme, o uno zip. I PDF si leggono qui nel browser: al sito arrivano solo le righe.</>} />
      {stato && <p className="text-sm text-ink-muted">{stato}</p>}
      {errore && <p className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger">{errore}</p>}

      {esiti.length > 0 && (
        <div ref={daConfermare} tabIndex={-1} className="flex scroll-mt-24 flex-col gap-6 outline-none">
          <section className={`card p-4 md:p-5 ${daSalvare ? "border-2 border-warn" : ""}`}>
            {daSalvare ? <p className="mb-3 text-sm font-semibold text-warn">{fraseDaRegistrare(nuove.length, quanti("errore"))}</p>
              : !nuove.length && <p className="mb-3 text-sm text-ink-muted">{fraseNienteDaRegistrare(quanti("già presente"), quanti("errore"))}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={precompila} onChange={(e) => setPrecompila(e.target.checked)} /> MICRO/MACROAREA precompilate</label>
              <button type="button" className="btn-primary h-10" disabled={lavoro || !righe.length} onClick={excel}>Scarica Excel</button> <Aiuto k="fatture.excel" />
              <button type="button" className="btn-secondary h-10" disabled={lavoro || !righe.length} onClick={copia}>Copia righe</button> <Aiuto k="fatture.copia" />
              {daSalvare && <button type="button" className="btn-secondary h-10" disabled={lavoro} onClick={() => { setEsiti([]); setMsg(null); setMeno(null); setErrore(null); }}>Togli i file letti</button>}
            </div>
            <div className="mt-3 empty:hidden">
              {daSostituire.length > 0 && <p role="alert" className="mb-3 rounded-control bg-warn-soft px-3 py-2 text-sm text-warn"><b>{daSostituire.length === 1 ? "1 fattura rivista" : `${daSostituire.length} fatture riviste`} da Amazon</b> ({daSostituire.join(", ")}): con Scarica o Copia il sito sostituisce righe e importi vecchi con quelli nuovi. In fatt_2026 cancella le righe vecchie di questi numeri prima di incollare le nuove, poi fai Allinea.</p>}
              {msg && <p className="mb-3 rounded-control bg-ok-soft px-3 py-2 text-sm text-ok">{msg}</p>}
              {meno && meno.tariffe.length > 0 && (
                <div className="mb-3 rounded-control border border-warn bg-warn-soft px-3 py-2 text-sm" role="status">
                  <p className="font-semibold">Tariffe cambiate in queste fatture:</p>
                  <ul className="mt-1 list-disc pl-5">{meno.tariffe.map((e) => <li key={e}>{e}</li>)}</ul>
                  <Link href="/fatture-amazon/tariffe" className="mt-1 inline-block font-semibold underline">Apri le tariffe delle rotte</Link>
                </div>
              )}
              {meno && meno.casi > 0 && (
                <div className="mb-3 rounded-control border border-danger bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">
                  <p className="font-semibold">Da contestare: {meno.casi} {meno.casi === 1 ? "gruppo di rotte pagate" : "gruppi di rotte pagate"} meno della tariffa, {meno.euro.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} € in meno.</p>
                  <ul className="mt-1 list-disc pl-5">{meno.esempi.map((e) => <li key={e}>{e}</li>)}</ul>
                  <Link href="/fatture-amazon/contestare" className="mt-1 inline-block font-semibold underline">Apri l&apos;elenco con fatture, giorni e importi</Link>
                </div>
              )}
              {nonMappate.length > 0 && <p className="mb-3 rounded-control bg-warn-soft px-3 py-2 text-sm text-warn">{nonMappate.length} descrizioni senza MICRO/MACROAREA nel mapping: restano vuote ({nonMappate.slice(0, 5).join("; ")}{nonMappate.length > 5 ? "…" : ""}).</p>}
            </div>
          </section>

          <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {conteggi.map(([s, n]) => <div key={s} className="card p-4"><div className="text-xs font-medium text-ink-muted">{s}<Guida cosa={GUIDA_STATO[s]} da={"i PDF che hai appena trascinato, confrontati con il registro delle fatture"} come={"Ogni file è contato una volta sola, nello stato scritto in fondo al suo rigo, nella tabella qui sotto."} perche={"Per sapere subito quanti PDF portano righe nuove e quanti no."} /></div><div className="text-2xl font-bold">{n}</div></div>)}
            <div className="card p-4"><div className="text-xs font-medium text-ink-muted">Righe nuove<Guida cosa={"Quante righe di fattura verranno scaricate o copiate."} da={"i PDF appena trascinati"} come={"Somma delle righe delle fatture nuove e di quelle da sostituire."} perche={"Sono le righe da incollare in fondo a fatt_2026."} /></div><div className="text-2xl font-bold">{righe.length}</div></div>
          </section>

          <section className="card p-4 md:p-5">
            <div className="mb-3">
              <h2 className="text-[19px] font-semibold">File letti ({esiti.length})<Guida cosa={"Un rigo per ogni PDF trascinato: numero, station, periodo, importi e stato rispetto al registro."} da={"i PDF delle fatture Amazon appena trascinati (si leggono nel browser)"} come={"Delta = importo dovuto del PDF − somma delle righe: tra −3 e +3 € è normale."} perche={"Per controllare che ogni fattura sia stata letta bene prima di scaricare o copiare le righe."} /></h2>
            </div>
            <div className="overflow-x-auto">
              <table className="table-base text-sm">
                <thead><tr><th>File</th><th>Numero</th><th>DS</th><th>Tipo</th><th>Data fattura</th><th>Periodo</th><th className="text-right">Importo PDF</th><th className="text-right">Somma righe</th><th className="text-right">Delta</th><th>N righe</th><th>Stato</th></tr></thead>
                <tbody>
                  {esiti.map((e, i) => {
                    const f = e.fattura;
                    return (
                      <tr key={i}>
                        <td className="text-xs">{e.file}</td><td className="font-mono text-xs">{e.numero ?? "—"}</td><td className="font-mono">{f?.ds ?? ""}</td><td>{f?.tipoDoc ?? ""}</td>
                        <td>{f ? ggmm(f.dataFattura) : ""}</td><td className="whitespace-nowrap">{f ? `${ggmm(f.periodoDa)} – ${ggmm(f.periodoA)}` : ""}</td>
                        <td className="text-right font-mono">{f ? eur(f.importoDovuto) : ""}</td><td className="text-right font-mono">{f ? eur(f.sommaTotale) : ""}</td>
                        <td className="text-right font-mono">{f ? <>{eur(f.delta)}{deltaDaControllare(f.delta) && <span className="ml-1 badge-warn">controllare</span>}</> : ""}</td>
                        <td>{f?.righe.length ?? ""}</td>
                        <td><span className={BADGE[e.stato]}>{e.stato}</span>{e.motivo && <div className="text-xs text-ink-muted">{e.motivo}</div>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-ink-faint">Delta = importo dovuto del PDF − somma delle righe: tra −3 e +3 € è normale (IVA arrotondata da Amazon sul riepilogo).</p>
          </section>

          {descrizioni.length > 0 && (
            <section className="card overflow-x-auto p-4 md:p-5">
              <h2 className="mb-3 text-[19px] font-semibold">Descrizioni delle fatture nuove ({descrizioni.length})<Guida cosa={"Le descrizioni che compaiono nelle fatture nuove, con la classe assegnata, quante righe e quanto valgono."} da={"i PDF delle fatture Amazon appena trascinati"} come={"Per ogni descrizione: numero di righe e somma dell'imponibile. \"Nuova\" = mai vista nelle fatture già sul sito."} perche={"Una descrizione nuova è una voce che Amazon non aveva mai fatturato: va guardata."} /></h2>
              <table className="table-base text-sm">
                <thead><tr><th>Descrizione</th><th>Classe</th><th>N righe</th><th className="text-right">Somma AVERE</th><th></th></tr></thead>
                <tbody>{descrizioni.map((d) => <tr key={d.descrizione}><td>{d.descrizione}</td><td className="font-mono text-xs">{d.classe}</td><td>{d.nRighe}</td><td className="text-right font-mono">{eur(d.avere)}</td><td>{d.nuova && <span className="badge-warn">nuova</span>}</td></tr>)}</tbody>
              </table>
              {note.length === 0 && <p className="mt-2 text-xs text-ink-faint">Lo storico non è ancora caricato: le descrizioni &quot;nuove&quot; si vedono dopo il carica storico.</p>}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
