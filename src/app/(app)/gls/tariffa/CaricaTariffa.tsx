"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";
import { ACCETTA, CATEGORIE, PEZZO, erroreFile, pesoScritto, type Categoria } from "@/domain/gls/tariffa";
import { classificaTesto, decodificaGls } from "@/domain/gls/lettoriTxt";
import { classificaXlsx, type Cella } from "@/domain/gls/lettoriXlsx";
import { NOME_TIPO, type TipoFile } from "@/domain/gls/fileGls";
import { fogliDelFile, matriceFoglio } from "@/lib/fatture/xlsxStream";
import { caricaParteTariffa } from "./actions";

/** Un file di ogni giorno trascinato qui resterebbe un documento e i numeri non cambierebbero: si ferma e si dice dove va. */
async function fileDelGiorno(f: File): Promise<string | null> {
  try {
    const b = new Uint8Array(await f.arrayBuffer());
    let tipo: string | null = null;
    if (/\.txt$/i.test(f.name)) tipo = classificaTesto(decodificaGls(b.subarray(0, 12000)).testo);
    else if (/\.xls[xm]$/i.test(f.name)) { const nomi = await fogliDelFile(b); tipo = classificaXlsx(nomi, nomi.includes("LOG_GIORNALIERO") || nomi.length > 4 ? [] : ((await matriceFoglio(b, nomi[0])).slice(0, 8) as Cella[][])); }
    return !tipo || tipo === "STATO_PARCO" ? null : `è un file di ogni giorno (${(NOME_TIPO[tipo as TipoFile] ?? "ritiri").toLowerCase()}). Caricalo qui sopra, in «I file di ogni giorno»: solo da lì entra nei numeri.`;
  } catch { return null; }
}

const sha256 = async (b: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b as BufferSource))].map((x) => x.toString(16).padStart(2, "0")).join("");
const gzip = async (b: Uint8Array) => new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());

/** Trascina i file, scegli che cosa sono, salva. Finché non premi «Salva» non sono sul sito, e la pagina lo dice. */
export function CaricaTariffa() {
  const router = useRouter(), input = useRef<HTMLInputElement>(null);
  const [attesa, setAttesa] = useState<File[]>([]), [scarti, setScarti] = useState<string[]>([]), [sopra, setSopra] = useState(false);
  const [categoria, setCategoria] = useState<Categoria>("CONSEGNA"), [nota, setNota] = useState("");
  const [lavoro, setLavoro] = useState(""), [esiti, setEsiti] = useState<{ nome: string; ok: boolean; frase: string; attenzione?: boolean }[]>([]);
  const riquadro = useDaConfermare<HTMLDivElement>(attesa.length > 0);

  const prendi = async (fs: File[]) => {
    if (!fs.length || lavoro) return;
    setEsiti([]); setLavoro(fs.length === 1 ? "Guardo il file…" : "Guardo i file…");
    const no: string[] = [], si: File[] = [];
    for (const f of fs) { const e = erroreFile(f.name, f.size) ?? (await fileDelGiorno(f)); if (e) no.push(`${f.name}: ${e}`); else si.push(f); }
    setLavoro(""); setScarti(no); setAttesa(si);
  };
  const salva = async () => {
    if (lavoro) return;
    const fatti: typeof esiti = [], restano: File[] = [];
    for (const [i, f] of attesa.entries()) {
      setLavoro(attesa.length === 1 ? `Carico «${f.name}»…` : `Carico ${i + 1} di ${attesa.length}: «${f.name}»`);
      try {
        const b = new Uint8Array(await f.arrayBuffer()), z = await gzip(b), sha = await sha256(b), parti = Math.max(1, Math.ceil(z.length / PEZZO));
        let fileId = "", fine: { ok: boolean; frase: string; attenzione?: boolean } | null = null;
        for (let k = 0; k < parti && !fine; k++) {
          const fd = new FormData();
          fd.append("parte", new Blob([z.subarray(k * PEZZO, (k + 1) * PEZZO) as BlobPart]));
          for (const [c, v] of Object.entries({ sha256: sha, nome: f.name, categoria, nota, dimensione: b.length, n: k, parti, fileId })) fd.append(c, String(v));
          const r = await caricaParteTariffa(fd);
          if ("ok" in r) fine = r; else fileId = r.fileId;
        }
        fatti.push({ nome: f.name, ...(fine ?? { ok: false, frase: "Non ho avuto risposta: riprova. Se era già entrato, il sito se ne accorge." }) });
      } catch { restano.push(f); fatti.push({ nome: f.name, ok: false, frase: "Non ho avuto risposta: premi di nuovo «Salva». Se era già entrato, il sito se ne accorge." }); }
    }
    setLavoro(""); setEsiti(fatti); setAttesa(restano); setScarti([]);
    if (!restano.length) setNota("");
    router.refresh();
  };

  return (
    <div className="card flex flex-col gap-3 p-4 md:p-5" id="carica-offerta">
      <h3 className="font-semibold">Offerta e documenti</h3>
      <p className="text-sm text-ink-muted">L'Excel dell'offerta qui aggiorna anche i numeri della pagina. Le mail, i contratti e gli altri file si conservano.</p>
      <div onDragOver={(e) => { e.preventDefault(); setSopra(true); }} onDragLeave={() => setSopra(false)} onDrop={(e) => { e.preventDefault(); setSopra(false); void prendi([...e.dataTransfer.files]); }}
        className={`flex flex-wrap items-center gap-3 rounded-card border-2 border-dashed px-4 py-4 ${sopra ? "border-brand bg-surface-sunken" : "border-line"}`}>
        <button type="button" className="btn-secondary h-11" disabled={!!lavoro} onClick={() => input.current?.click()}>Scegli il file</button>
        <p className="min-w-0 flex-1 basis-52 text-sm text-ink-muted">Oppure trascinalo qui. Con lo stesso nome diventa la versione nuova, e quella di prima resta. Fino a 25 MB.</p>
        <input ref={input} type="file" multiple accept={ACCETTA} className="hidden" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; void prendi(f); }} />
      </div>
      {scarti.length > 0 && <ul role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{scarti.map((x) => <li key={x} className="[overflow-wrap:anywhere]">{x}</li>)}</ul>}
      {attesa.length > 0 && (
        <div ref={riquadro} className="flex scroll-mt-28 flex-col gap-3 rounded-control border border-warn p-3">
          <NonAncoraSalvato bottone="Salva" piu={attesa.length > 1} />
          <ul className="text-sm">{attesa.map((f) => <li key={f.name + f.size} className="[overflow-wrap:anywhere]"><b>{f.name}</b> <span className="text-ink-muted">· {pesoScritto(f.size)}</span></li>)}</ul>
          <label className="flex flex-col gap-1 text-sm font-semibold">Che cos&apos;è?
            <select className="input h-11 font-normal" value={categoria} onChange={(e) => setCategoria(e.target.value as Categoria)}>{Object.entries(CATEGORIE).map(([k, v]) => <option key={k} value={k}>{v.nome}</option>)}</select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">A cosa serve? (se vuoi)
            <input className="input h-11 font-normal" value={nota} maxLength={400} onChange={(e) => setNota(e.target.value)} placeholder="Per esempio: offerta mandata il 30 dicembre" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary h-11" disabled={!!lavoro} onClick={() => void salva()}>Salva</button>
            <button type="button" className="btn-secondary h-11" disabled={!!lavoro} onClick={() => setAttesa([])}>Annulla</button>
          </div>
        </div>
      )}
      {lavoro && <p role="status" className="text-sm">{lavoro}</p>}
      {esiti.length > 0 && <ul aria-live="polite" className="flex flex-col gap-1 text-sm">{esiti.map((x) => <li key={x.nome} className={`rounded-control px-3 py-2 [overflow-wrap:anywhere] ${x.attenzione ? "bg-warn-soft" : x.ok ? "bg-ok-soft" : "bg-danger-soft text-danger"}`}><b>{x.nome}</b>: {x.frase}</li>)}</ul>}
    </div>
  );
}
