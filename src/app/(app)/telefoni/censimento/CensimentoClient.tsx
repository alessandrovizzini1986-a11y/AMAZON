"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { FASI, leggiFileCensimento, type Fase } from "@/domain/telefoni/censimentoSim";
import { salvaCensimentoSim, segnaFaseSim } from "./actions";

type Valore = string | number | boolean | Date | null | undefined;
/** Caricamento del file compilato: si legge nel browser, al server vanno solo le risposte. */
export function CaricaCensimento() {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [problemi, setProblemi] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const leggi = async (files: File[]) => {
    const f = files[0]; if (!f) return;
    setLavoro(true); setMsg(null); setErr(null); setProblemi([]);
    try {
      // lettura diretta dell'XML (non ExcelJS): i file passati da Excel online o SharePoint hanno note e commenti che ExcelJS non sempre legge
      const { fogliDelFile, matriceFoglio } = await import("@/lib/fatture/xlsxStream");
      const dati = new Uint8Array(await f.arrayBuffer());
      const fogli = await Promise.all((await fogliDelFile(dati)).map(async (nome) => ({ nome, righe: (await matriceFoglio(dati, nome)) as Valore[][] })));
      const { risposte, problemi: p } = leggiFileCensimento(fogli);
      setProblemi(p);
      if (!risposte.length) throw new Error("Nel file non ho trovato le schede del censimento (DER1, … GLS, Numeri in più). È il file giusto?");
      const r = await salvaCensimentoSim({ risposte, file: f.name.slice(0, 300) });
      setMsg(`Letto: ${risposte.filter((x) => x.uso).length} numeri con l'uso compilato, ${r.numeri} salvati, ${r.novita} ${r.novita === 1 ? "aggiornamento nuovo" : "aggiornamenti nuovi"} rispetto al sito.`);
      // il gattino del censimento (components/gattino) mangia o annusa la ciotola vuota
      if (r.gattino) window.dispatchEvent(new CustomEvent("gattino:pasto", { detail: r.gattino }));
      router.refresh();
    } catch (e) { setErr((e as Error).message); } finally { setLavoro(false); }
  };
  return (
    <div className="flex flex-col gap-2">
      <Dropzone compatta condividi={false} titolo="File del censimento compilato" tipi={["censimento-sim"]} testo="Trascina qui il file scaricato da SharePoint (anche a metà lavoro: si può ricaricare quante volte vuoi)" accept=".xlsx" lavoro={lavoro} onFiles={leggi} />
      {msg && <p className="rounded-control bg-ok-soft px-3 py-2 text-sm text-ok">{msg}</p>}
      {err && <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{err}</p>}
      {problemi.length > 0 && (
        <details className="rounded-control bg-warn-soft px-3 py-2 text-sm"><summary className="cursor-pointer font-semibold">{problemi.length} righe da sistemare nel file (le altre sono salvate)</summary>
          <ul className="mt-1 list-disc pl-5">{problemi.slice(0, 50).map((p) => <li key={p}>{p}</li>)}</ul></details>
      )}
    </div>
  );
}

/** I pulsanti dei passi di chiusura di un numero: solo quelli permessi adesso. */
export function PassiChiusura({ numero, fasi }: { numero: string; fasi: Fase[] }) {
  const router = useRouter();
  const [attesa, parti] = useTransition();
  const [err, setErr] = useState("");
  if (!fasi.length) return null;
  const vai = (fase: Fase) => {
    const chiedi = fase === "RISPONDE" || fase === "RIATTIVATA" ? "Chi ce l'ha? (nome e station)" : fase === "SOSPESA" ? "Quando l'hai chiesta a Wind? (data, numero di pratica…)" : fase === "CESSATA" ? "Confermi la cessazione? Scrivi una nota (es. pratica Wind)" : null;
    const nota = chiedi ? window.prompt(chiedi, "") : undefined;
    if (chiedi && nota === null) return;
    parti(async () => { try { setErr(""); const r = await segnaFaseSim({ numero, fase, nota: nota ?? undefined }); if (r.gattino?.mangiato) window.dispatchEvent(new CustomEvent("gattino:pasto", { detail: r.gattino })); router.refresh(); } catch (e) { setErr((e as Error).message); } });
  };
  return (
    <span className="flex flex-wrap gap-1">
      {fasi.map((f) => <button key={f} type="button" disabled={attesa} onClick={() => vai(f)} className={`btn-secondary whitespace-nowrap text-xs ${f === "CESSATA" || f === "SOSPESA" ? "border-danger text-danger" : ""}`}>{FASI[f]}</button>)}
      {err && <span className="text-xs text-danger" role="alert">{err}</span>}
    </span>
  );
}
