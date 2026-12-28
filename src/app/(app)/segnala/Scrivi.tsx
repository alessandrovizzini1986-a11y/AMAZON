"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { allegatiNonValidi, IMMAGINE_DA_RIDURRE, LATO_IMMAGINE, MAX_ALLEGATI, TIPI_MESSAGGIO, type TipoMessaggio } from "@/domain/segnala";
import { SOLO_GUARDARE } from "@/domain/guardaCome";
import { inviaMessaggio } from "./actions";

/** Una foto o una schermata pesante si rimpicciolisce qui, prima di allegarla: si legge lo stesso e l'invio non fallisce. */
async function alleggerisci(f: File): Promise<File> {
  if (!f.type.startsWith("image/") || f.type === "image/gif" || f.size <= IMMAGINE_DA_RIDURRE) return f;
  try {
    const img = await createImageBitmap(f);
    const k = Math.min(1, LATO_IMMAGINE / Math.max(img.width, img.height));
    const tela = document.createElement("canvas");
    tela.width = Math.round(img.width * k); tela.height = Math.round(img.height * k);
    tela.getContext("2d")!.drawImage(img, 0, 0, tela.width, tela.height);
    const blob = await new Promise<Blob | null>((ok) => tela.toBlob(ok, "image/jpeg", 0.82));
    return blob && blob.size < f.size ? new File([blob], f.name.replace(/\.[a-z0-9]+$/i, "") + ".jpg", { type: "image/jpeg" }) : f;
  } catch { return f; }
}

const peso = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/**
 * Il riquadro per mandare una richiesta: di cosa si tratta, il testo, gli allegati (anche una schermata incollata con
 * Ctrl+V). Nessun assistente: quello che scrivi è quello che arriva.
 */
export function Scrivi({ da }: { da: string }) {
  const router = useRouter();
  const [tipo, setTipo] = useState<TipoMessaggio>("ERRORE");
  const [testo, setTesto] = useState("");
  const [file, setFile] = useState<File[]>([]);
  const [errore, setErrore] = useState("");
  const [fatto, setFatto] = useState<number | null>(null);
  const [attesa, parti] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  const aggiungi = async (grezzi: File[]) => {
    if (!grezzi.length) return;
    const nuovi = await Promise.all(grezzi.map(alleggerisci));
    const tutti = [...file, ...nuovi];
    const no = allegatiNonValidi(tutti.map((f) => ({ name: f.name, size: f.size })));
    if (no) { setErrore(no); return; }
    setErrore(""); setFile(tutti);
  };
  // una schermata copiata (Stamp, o Win+Maiusc+S) si incolla direttamente nel testo
  const incolla = (e: React.ClipboardEvent) => {
    const immagini = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"));
    if (!immagini.length) return;
    e.preventDefault();
    void aggiungi(immagini.map((f, i) => new File([f], `schermata-${file.length + i + 1}.${f.type.split("/")[1] || "png"}`, { type: f.type })));
  };
  const manda = () => parti(async () => {
    setErrore(""); setFatto(null);
    const fd = new FormData();
    fd.set("tipo", tipo); fd.set("testo", testo); fd.set("da", da);
    for (const f of file) fd.append("allegati", f);
    try {
      const r = await inviaMessaggio(fd);
      if (!r.ok) { setErrore(r.errore); return; }
      setFatto(r.numero); setTesto(""); setFile([]);
      router.refresh();
    } catch (e) { if (e instanceof Error && e.message === SOLO_GUARDARE) { setErrore(SOLO_GUARDARE); return; } setErrore("Non ho avuto risposta: non so se la richiesta è partita. Ricarica la pagina e guarda se è nell'elenco. Se non c'è, riprova con un allegato in meno."); }
  });

  return (
    <section className="card flex flex-col gap-3 p-4 md:p-5" aria-label="Scrivi una richiesta">
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-1 text-xs font-semibold text-ink-muted">Di cosa si tratta?</legend>
        {(Object.keys(TIPI_MESSAGGIO) as TipoMessaggio[]).map((t) => (
          <label key={t} className={`inline-flex min-h-10 cursor-pointer items-center rounded-full border px-3 text-sm font-semibold ${tipo === t ? "border-brand bg-brand-light text-brand" : "border-[#d5dbe3] bg-surface-raised"}`}>
            <input type="radio" name="tipo" value={t} checked={tipo === t} onChange={() => setTipo(t)} className="sr-only" />{TIPI_MESSAGGIO[t]}
          </label>
        ))}
      </fieldset>
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
        {tipo === "ERRORE" ? "Cosa stavi facendo e cosa è successo? Se hai visto un codice (per esempio E2112-AB3D), scrivilo." : tipo === "MODIFICA" ? "Cosa vorresti diverso, e perché ti servirebbe?" : tipo === "SUGGERIMENTO" ? "Cosa proponi, o su cosa vorresti un consiglio?" : "Scrivi qui"}
        <textarea className="input min-h-32 w-full py-2 text-sm font-normal text-ink" value={testo} maxLength={6000} onChange={(e) => setTesto(e.target.value)} onPaste={incolla}
          placeholder={tipo === "ERRORE" ? "Per esempio: ho caricato il file di ieri e il sito dice che manca, ma l'ho mandato." : ""} />
      </label>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <input ref={input} type="file" multiple className="hidden" accept="image/*,.pdf,.xlsx,.xlsm,.xls,.csv,.txt,.docx" onChange={(e) => { void aggiungi([...(e.target.files ?? [])]); e.target.value = ""; }} />
        <button type="button" className="btn-secondary h-10" onClick={() => input.current?.click()} disabled={file.length >= MAX_ALLEGATI}>Allega una schermata o un file</button>
        <span className="text-[13px] text-ink-muted">Una schermata copiata si incolla anche nel testo, con Ctrl+V. Al massimo {MAX_ALLEGATI} file.</span>
      </div>
      {file.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm">
          {file.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex flex-wrap items-center gap-2 rounded-control bg-surface px-3 py-1.5">
              <span className="min-w-0 break-all font-medium">{f.name}</span><span className="text-ink-muted">{peso(f.size)}</span>
              <button type="button" className="ml-auto text-[13px] font-semibold text-danger underline" onClick={() => setFile(file.filter((_, j) => j !== i))}>Togli</button>
            </li>
          ))}
        </ul>
      )}
      {errore && <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{errore}</p>}
      {fatto !== null && <p role="status" className="rounded-control bg-ok-soft px-3 py-2 text-sm text-ok">Mandata: è la richiesta n. {fatto}. La ritrovi qui sopra, con la risposta quando arriva.</p>}
      <span><button type="button" className="btn-primary h-11" onClick={manda} disabled={attesa || testo.trim().length < 10}>{attesa ? "La mando…" : "Manda la richiesta"}</button></span>
    </section>
  );
}
