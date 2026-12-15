"use client";

import { useEffect, useState } from "react";
import { anteprimaConfig } from "./actions";

/**
 * Campo di un'impostazione con l'anteprima: mentre scrivi il sito dice cosa cambierebbe (nomi, station, effetto sui dati
 * di oggi) e se il valore è sbagliato. Il pulsante Salva resta quello del modulo; con un errore è spento.
 */
export function RigaConfig({ chiave, valore }: { chiave: string; valore: string }) {
  const [v, setV] = useState(valore);
  const [a, setA] = useState<{ errore: string | null; righe: string[] } | null>(null);
  const [attesa, setAttesa] = useState(false);
  useEffect(() => {
    if (v.trim() === valore) { setA(null); return; }
    setAttesa(true);
    const t = setTimeout(() => { anteprimaConfig(chiave, v).then(setA).catch(() => setA(null)).finally(() => setAttesa(false)); }, 450);
    return () => clearTimeout(t);
  }, [v, valore, chiave]);
  const cambiato = v.trim() !== valore;
  return (
    <>
      <input className="input max-w-44 font-mono" name="value" value={v} onChange={(e) => setV(e.target.value)} required aria-describedby={`ant-${chiave}`} />
      <button className="btn-secondary" disabled={!cambiato || !!a?.errore || attesa}>Salva</button>
      {cambiato && (
        <div id={`ant-${chiave}`} className={`basis-full rounded-control px-3 py-2 text-xs ${a?.errore ? "bg-danger-soft text-danger" : "bg-surface-sunken text-ink-soft"}`} aria-live="polite">
          {attesa ? "Controllo cosa cambia…" : a?.errore ? <>Non si può salvare: {a.errore}.</> : <><b>Se salvi:</b> {a?.righe.length ? a.righe.join(" ") : "nessun effetto da mostrare."}</>}
          {!attesa && <button type="button" className="ml-2 underline" onClick={() => setV(valore)}>Rimetti com&apos;era</button>}
        </div>
      )}
    </>
  );
}
