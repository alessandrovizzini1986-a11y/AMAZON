"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";
import { classificaTesto, decodificaGls } from "@/domain/gls/lettoriTxt";
import { FRASE_STAMPA_SBAGLIATA, NOME_TIPO, type EsitoFile, type TipoFile, type Verdetto } from "@/domain/gls/fileGls";
import { effettoInsieme, effettoMandati, sintesiMandato, type EffettoMandato, type SintesiMandato } from "@/domain/gls/anteprimaMandati";
import { eOfferta } from "@/domain/gls/offerta";
import { fogliDelFile } from "@/lib/fatture/xlsxStream";
import { riprendi } from "@/lib/archivioFile";
import { EffettoGiorni, RiepilogoMandato } from "./AnteprimaMandato";
import { caricaParteGls, fileGiaCaricati, fineCaricamentoGls, giorniMandatiNelSito } from "./actions";

/**
 * Trascina qui i file di GLS: uno, tanti, o uno zip con dentro le cartelle (serve per lo storico). Il browser li apre solo
 * per dire subito che cosa sono e quali il sito ha già; poi, con «Carica», ogni file parte intero e il sito lo riconosce
 * dal contenuto, lo rilegge, lo controlla e risponde in chiaro. Un file letto e non ancora caricato non sembra caricato.
 * Per i mandati l'anteprima dice prima quali giorni sono nuovi, quali si sostituiscono e quali non si toccano.
 */
/** Il titolo della zona è anche la chiave di «Portalo lì e caricalo» (`DESTINAZIONI`): non cambiarlo. */
const ZONA = "Trascina qui i file di GLS";
/** Un mandato letto: cosa c'è e cosa cambia, oppure perché non entrerebbe. */
type MandatoLetto = { sintesi: SintesiMandato; effetto: EffettoMandato | null } | { errori: string[] };

type InAttesa = { nome: string; bytes: Uint8Array; sha: string; cosa: string; gia: boolean; scarto: string | null; mandato?: MandatoLetto };
const PARTE = 2_500_000;
const n = (x: number) => x.toLocaleString("it-IT", { useGrouping: "always" } as unknown as Intl.NumberFormatOptions);
const eZip = (b: Uint8Array) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
const estensione = (nome: string) => (/\.([a-z0-9]+)$/i.exec(nome)?.[1] ?? "").toLowerCase();
const sha256 = async (b: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b as BufferSource))].map((x) => x.toString(16).padStart(2, "0")).join("");

async function gzip(b: Uint8Array): Promise<Uint8Array> {
  const s = new Blob([b as BlobPart]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

/** Che cos'è, a occhio, prima di mandarlo: serve solo all'elenco. Decide il sito, dal contenuto. */
function aOcchio(nome: string, b: Uint8Array): { cosa: string; scarto: string | null } {
  if (eZip(b)) return { cosa: "File Excel", scarto: null };
  const t = classificaTesto(decodificaGls(b.subarray(0, 12000)).testo);
  if (t === "RITIRI_ALTRA_STAMPA") return { cosa: "Ritiri (stampa sbagliata)", scarto: FRASE_STAMPA_SBAGLIATA };
  if (t) return { cosa: NOME_TIPO[t as TipoFile], scarto: null };
  return { cosa: "Non lo riconosco", scarto: "Non è un file di GLS che conosco: non lo carico." };
}

const COLORE: Record<EsitoFile, string> = {
  CARICATO: "border-ok bg-ok-soft", SOSTITUITO: "border-ok bg-ok-soft", GIA_CARICATO: "border-line bg-surface-sunken",
  DA_VERIFICARE: "border-warn bg-warn-soft", STAMPA_SBAGLIATA: "border-danger bg-danger-soft", NON_CONSERVATO: "border-line bg-surface-sunken",
  NON_RICONOSCIUTO: "border-danger bg-danger-soft", NON_ENTRATO: "border-danger bg-danger-soft",
};
const TITOLO: Record<EsitoFile, string> = {
  CARICATO: "Salvato ✓", SOSTITUITO: "Salvato ✓ al posto di quello di prima", GIA_CARICATO: "C'era già", DA_VERIFICARE: "Da guardare",
  STAMPA_SBAGLIATA: "Stampa sbagliata: non salvato", NON_CONSERVATO: "Non conservato", NON_RICONOSCIUTO: "Non salvato", NON_ENTRATO: "Non salvato",
};
const DA_GUARDARE: EsitoFile[] = ["DA_VERIFICARE", "STAMPA_SBAGLIATA", "NON_RICONOSCIUTO", "NON_ENTRATO", "NON_CONSERVATO"];

/** `offertaA` = dove va il file della tariffa, se chi carica può aprire quella pagina: qui non entra. */
export function CaricaFileGls({ offertaA }: { offertaA?: string } = {}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [sopra, setSopra] = useState(false), [lavoro, setLavoro] = useState(""), [errore, setErrore] = useState("");
  const [attesa, setAttesa] = useState<InAttesa[] | null>(null);
  const [esiti, setEsiti] = useState<Verdetto[]>([]), [fatti, setFatti] = useState<{ di: number; n: number } | null>(null);
  // la domanda «uscire lo stesso?» vale solo se c'è davvero qualcosa che aspetta di essere caricato
  const daConfermare = useDaConfermare<HTMLDivElement>(!!attesa && !fatti && attesa.some((x) => !x.gia && !x.scarto));
  const ferma = useRef(false);

  const leggi = async (files: File[]) => {
    if (!files.length || lavoro) return;
    setErrore(""); setEsiti([]); setFatti(null); setAttesa(null); setLavoro("Apro i file…");
    try {
      const grezzi: { nome: string; bytes: Uint8Array }[] = [];
      for (const f of files) {
        const bytes = new Uint8Array(await f.arrayBuffer());
        if (estensione(f.name) === "zip") {
          setLavoro(`Apro «${f.name}»…`);
          const JSZip = (await import("jszip")).default;
          const zip = await JSZip.loadAsync(bytes);
          for (const e of Object.values(zip.files)) {
            const corto = e.name.split("/").pop() ?? e.name;
            // cartelle, file nascosti del sistema e file aperti da Excel non sono file da caricare
            if (e.dir || !corto || corto.startsWith(".") || corto.startsWith("~$") || e.name.startsWith("__MACOSX/")) continue;
            if (!["txt", "xlsx", "xlsm"].includes(estensione(corto))) continue;
            grezzi.push({ nome: corto, bytes: await e.async("uint8array") });
          }
        } else grezzi.push({ nome: f.name, bytes });
      }
      if (!grezzi.length) { setErrore("Qui dentro non trovo file di GLS: servono file di testo (.txt) o di Excel."); return; }
      if (grezzi.length > 2000) { setErrore(`Sono ${n(grezzi.length)} file: caricane al massimo 2.000 per volta.`); return; }
      setLavoro(`Guardo ${n(grezzi.length)} file…`);
      const visti = new Set<string>(), lista: InAttesa[] = [];
      for (const g of grezzi) {
        const sha = await sha256(g.bytes);
        if (visti.has(sha)) continue; // lo stesso file due volte nello stesso trascinamento
        visti.add(sha);
        const offerta = offertaA && eZip(g.bytes) && eOfferta(await fogliDelFile(g.bytes).catch(() => []));
        lista.push({ ...g, sha, ...(offerta ? { cosa: "Offerta", scarto: `È l'offerta della tariffa: caricala in «${offertaA}».` } : aOcchio(g.nome, g.bytes)), gia: false });
      }
      const gia = new Set(await fileGiaCaricati(lista.map((x) => x.sha)));
      const tutti: InAttesa[] = lista.map((x) => ({ ...x, gia: gia.has(x.sha) }));
      // i mandati nuovi, nell'ordine in cui si caricano: cosa c'è dentro e cosa cambia nei giorni che il sito ha già
      const mandati = tutti.filter((x) => !x.gia && x.cosa === NOME_TIPO.MANDATO);
      if (mandati.length) {
        setLavoro(mandati.length === 1 ? "Controllo il mandato…" : `Controllo ${n(mandati.length)} mandati…`);
        await new Promise((r) => setTimeout(r, 0));
        const letti = mandati.map((x) => ({ x, r: sintesiMandato(x.bytes, x.nome) }));
        const buoni = letti.flatMap(({ x, r }) => ("sintesi" in r ? [{ x, sintesi: r.sintesi }] : []));
        const nelSito = buoni.length ? await giorniMandatiNelSito([...new Set(buoni.flatMap((b) => b.sintesi.giorni))]).catch(() => null) : [];
        const effetti = nelSito && effettoMandati(buoni.map((b) => b.sintesi), new Map(nelSito));
        for (const { x, r } of letti) if ("errori" in r) x.mandato = r;
        buoni.forEach((b, i) => { b.x.mandato = { sintesi: b.sintesi, effetto: effetti ? effetti[i] : null }; });
      }
      setAttesa(tutti);
    } catch { setErrore("Non riesco ad aprire questi file. Se è uno zip molto grande, prova con una cartella per volta."); }
    finally { setLavoro(""); }
  };

  // arrivato da «Portalo lì e caricalo» (?file=…&zona=…): il file si prende dall'archivio di questo PC, una volta sola
  const arrivato = useRef(false);
  useEffect(() => {
    if (arrivato.current) return;
    const sp = new URLSearchParams(window.location.search), h = sp.get("file");
    if (!h || sp.get("zona") !== ZONA) return;
    arrivato.current = true;
    sp.delete("file"); sp.delete("zona");
    window.history.replaceState(null, "", `${window.location.pathname}${sp.size ? `?${sp}` : ""}${window.location.hash}`);
    const nonTrovato = () => setErrore("Il file non è più su questo computer: trascinalo qui.");
    riprendi([h], ZONA).then((f) => (f.length ? leggi(f) : nonTrovato())).catch(nonTrovato);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const carica = async () => {
    if (!attesa || lavoro) return;
    const lista = attesa.filter((x) => !x.gia && !x.scarto);
    ferma.current = false; setErrore(""); setEsiti([]); setFatti({ di: lista.length, n: 0 });
    const out: Verdetto[] = [];
    try {
      for (let i = 0; i < lista.length; i++) {
        if (ferma.current) break;
        const f = lista[i];
        setLavoro(`Carico ${n(i + 1)} di ${n(lista.length)}: «${f.nome}»`);
        try {
          const z = await gzip(f.bytes), parti = Math.max(1, Math.ceil(z.length / PARTE));
          let fileId = "", v: Verdetto | null = null;
          for (let k = 0; k < parti; k++) {
            const fd = new FormData();
            fd.append("parte", new Blob([z.subarray(k * PARTE, (k + 1) * PARTE) as BlobPart]));
            fd.append("sha256", f.sha); fd.append("nome", f.nome); fd.append("dimensione", String(f.bytes.length)); fd.append("n", String(k)); fd.append("parti", String(parti)); fd.append("fileId", fileId);
            const r = await caricaParteGls(fd);
            if ("esito" in r) v = r; else fileId = r.fileId;
          }
          out.push(v ?? { esito: "NON_RICONOSCIUTO", nome: f.nome, tipo: null, dal: null, al: null, giorni: 0, righe: 0, frasi: ["Non ho avuto risposta: trascinalo di nuovo. Se era già entrato, il sito se ne accorge."] });
        } catch {
          out.push({ esito: "NON_RICONOSCIUTO", nome: f.nome, tipo: null, dal: null, al: null, giorni: 0, righe: 0, frasi: ["Non ho avuto risposta: trascinalo di nuovo. Se era già entrato, il sito se ne accorge."] });
        }
        setEsiti([...out]); setFatti({ di: lista.length, n: i + 1 });
      }
      await fineCaricamentoGls().catch(() => null);
      router.refresh();
    } finally { setLavoro(""); setAttesa(null); }
  };

  const daCaricare = attesa?.filter((x) => !x.gia && !x.scarto) ?? [], gia = attesa?.filter((x) => x.gia) ?? [], scarti = attesa?.filter((x) => x.scarto && !x.gia) ?? [];
  const mandati = daCaricare.flatMap((x) => (x.mandato && "sintesi" in x.mandato ? [{ ...x, letto: x.mandato }] : [])), rotti = daCaricare.flatMap((x) => (x.mandato && "errori" in x.mandato ? [{ ...x, errori: x.mandato.errori }] : []));
  const perTipo = [...daCaricare.reduce((m, x) => m.set(x.cosa, (m.get(x.cosa) ?? 0) + 1), new Map<string, number>())];
  const guardare = esiti.filter((e) => DA_GUARDARE.includes(e.esito)), bene = esiti.filter((e) => !DA_GUARDARE.includes(e.esito));
  const conta = (e: EsitoFile) => esiti.filter((x) => x.esito === e).length;
  const finito = !!fatti && !lavoro;

  return (
    <div className="flex flex-col gap-3">
      <div
        onDragOver={(e) => { e.preventDefault(); setSopra(true); }} onDragLeave={() => setSopra(false)}
        onDrop={(e) => { e.preventDefault(); setSopra(false); void leggi([...e.dataTransfer.files]); }}
        className={`flex flex-col items-center gap-2 rounded-card border-2 border-dashed px-4 py-8 text-center ${sopra ? "border-brand bg-surface-sunken" : "border-line"}`}>
        <p className="text-base font-semibold">{ZONA}</p>
        <p className="max-w-xl text-sm text-ink-muted">Anche tanti insieme, anche uno zip. Non serve rinominarli: il sito capisce da solo che file sono.</p>
        <button type="button" className="btn-secondary h-11" disabled={!!lavoro} onClick={() => input.current?.click()}>Scegli i file</button>
        <input ref={input} type="file" multiple accept=".txt,.xlsx,.xlsm,.zip" className="hidden" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; void leggi(f); }} />
      </div>

      {lavoro && <p className="rounded-control bg-surface-sunken px-4 py-3 text-sm" role="status">{lavoro}{fatti && fatti.di > 20 ? <> <button type="button" className="ml-2 underline" onClick={() => { ferma.current = true; }}>Fermati dopo questo file</button></> : null}</p>}
      {errore && <p className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">{errore}</p>}

      {attesa && !fatti && (
        <div ref={daConfermare} className={`card flex scroll-mt-28 flex-col gap-3 p-4 ${daCaricare.length ? "border-warn" : ""}`}>
          {daCaricare.length > 0 && <NonAncoraSalvato bottone={daCaricare.length === 1 ? "Carica il file" : `Carica ${n(daCaricare.length)} file`} piu={daCaricare.length > 1} />}
          <div className="flex flex-wrap gap-2">
            {daCaricare.length > 0 && <button type="button" className="btn-primary h-11" disabled={!!lavoro} onClick={() => void carica()}>{daCaricare.length === 1 ? "Carica il file" : `Carica ${n(daCaricare.length)} file`}</button>}
            <button type="button" className="btn-secondary h-11" disabled={!!lavoro} onClick={() => setAttesa(null)}>{daCaricare.length ? "Annulla" : "Chiudi"}</button>
          </div>
          <p className="text-sm">
            {daCaricare.length ? <>Da caricare: <b>{n(daCaricare.length)}</b> ({perTipo.map(([k, v]) => `${n(v)} ${k.toLowerCase()}`).join(", ")}). </> : <>Non c&apos;è niente di nuovo da caricare. </>}
            {gia.length > 0 && <>C&apos;erano già: <b>{n(gia.length)}</b>. </>}
            {scarti.length > 0 && <>Che non carico: <b>{n(scarti.length)}</b>.</>}
          </p>
          {scarti.length > 0 && <ul className="flex flex-col gap-1 text-sm">{scarti.slice(0, 20).map((x) => <li key={x.sha} className="rounded-control bg-danger-soft px-3 py-2 text-danger"><b>{x.nome}</b>: {x.scarto}</li>)}{scarti.length > 20 && <li className="text-ink-muted">…e altri {n(scarti.length - 20)}.</li>}</ul>}
          {rotti.length > 0 && (
            <div role="alert" className="flex flex-col gap-1 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">
              <p className="font-semibold">{rotti.length === 1 ? "Un mandato non passa i controlli" : `${n(rotti.length)} mandati non passano i controlli`}: {rotti.length === 1 ? "il sito non lo userà" : "il sito non li userà"}.</p>
              <ul>{rotti.slice(0, 5).map((x) => <li key={x.sha} className="[overflow-wrap:anywhere]"><b>{x.nome}</b>: {x.errori.slice(0, 3).join(" ")}</li>)}{rotti.length > 5 && <li>…e altri {n(rotti.length - 5)}.</li>}</ul>
            </div>
          )}
          {mandati.length > 0 && mandati.length <= 3 && mandati.map((x) => <div key={x.sha} className="flex flex-col gap-2 rounded-control border border-line p-3"><RiepilogoMandato nome={x.nome} sintesi={x.letto.sintesi} effetto={x.letto.effetto} /></div>)}
          {mandati.length > 3 && (
            <div className="flex flex-col gap-1 rounded-control border border-line p-3">
              <p className="text-sm font-semibold">I {n(mandati.length)} mandati, tutti insieme</p>
              <EffettoGiorni effetto={mandati.every((x) => x.letto.effetto) ? effettoInsieme(mandati.map((x) => x.letto.effetto!)) : null} />
            </div>
          )}
          {daCaricare.length > 0 && daCaricare.length <= 12 && <ul className="flex flex-col gap-0.5 text-sm text-ink-muted">{daCaricare.map((x) => <li key={x.sha}>{x.nome} · {x.cosa}</li>)}</ul>}
          {daCaricare.length > 40 && <p className="text-sm text-ink-muted">Ci vorrà qualche minuto: non chiudere la pagina. Se si interrompe, trascina di nuovo gli stessi file: quelli già entrati non si ricaricano.</p>}
        </div>
      )}

      {fatti && (
        <div className="flex flex-col gap-2" aria-live="polite">
          <p className="text-sm font-semibold">{finito ? `Finito: ${n(fatti.n)} di ${n(fatti.di)} file.` : `${n(fatti.n)} di ${n(fatti.di)} file…`} {esiti.length > 0 && <span className="font-normal text-ink-muted">Salvati {n(conta("CARICATO") + conta("SOSTITUITO"))}{conta("GIA_CARICATO") ? `, c'erano già ${n(conta("GIA_CARICATO"))}` : ""}{guardare.length ? `, da guardare ${n(guardare.length)}` : ""}.</span>}</p>
          {guardare.map((e, i) => <Esito key={`g${i}`} e={e} />)}
          {bene.length > 0 && bene.length <= 8 && bene.map((e, i) => <Esito key={`b${i}`} e={e} />)}
          {bene.length > 8 && (
            <details className="rounded-control border border-line px-3 py-2 text-sm">
              <summary className="cursor-pointer font-semibold">I {n(bene.length)} file andati bene</summary>
              <div className="mt-2 flex flex-col gap-2">{bene.slice(-60).reverse().map((e, i) => <Esito key={`b${i}`} e={e} />)}{bene.length > 60 && <p className="text-ink-muted">Qui gli ultimi 60.</p>}</div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}

function Esito({ e }: { e: Verdetto }) {
  return (
    <div className={`rounded-control border px-3 py-2 text-sm ${COLORE[e.esito]}`}>
      <p><b>{TITOLO[e.esito]}</b> · <span className="break-all">{e.nome}</span></p>
      {e.frasi.map((f, i) => <p key={i} className={i ? "text-ink-muted" : ""}>{f}</p>)}
    </div>
  );
}
