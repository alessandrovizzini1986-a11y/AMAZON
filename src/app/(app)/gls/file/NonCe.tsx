"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { erroreSalvando } from "@/lib/erroreClient";
import { segnaAssenti } from "./actions";

/**
 * Pulsante per dire che un file di un giorno non esiste (per esempio le stampe di consegne e ritiri di un giorno in cui non
 * sono state fatte), o per rimetterlo tra i mancanti. Non tocca nessun file: cambia solo se il giorno risulta incompleto.
 */
export function NonCe({ giorno, tipi, assente, children, piccolo = false }: { giorno: string; tipi: string[]; assente: boolean; children: React.ReactNode; piccolo?: boolean }) {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false), [errore, setErrore] = useState("");
  const vai = async () => {
    if (lavoro) return;
    setLavoro(true); setErrore("");
    try { const r = await segnaAssenti(giorno, tipi, assente); if (r.ok) router.refresh(); else setErrore(r.errore); }
    catch (e) { setErrore(erroreSalvando(e)); }
    finally { setLavoro(false); }
  };
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" className={piccolo ? "rounded-full border border-line px-2.5 py-1 text-xs font-semibold hover:border-brand hover:text-brand disabled:opacity-60" : "btn-secondary h-10"} disabled={lavoro} onClick={() => void vai()}>{lavoro ? "Salvo…" : children}</button>
      {errore && <span className="text-xs text-danger" role="alert">{errore}</span>}
    </span>
  );
}
