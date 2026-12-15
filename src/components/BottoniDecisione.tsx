"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { decidiCoda } from "@/app/(app)/home/actions";

/**
 * Fatto / Rimanda / Non serve di una voce della coda. Rimanda e Non serve chiedono il motivo: si registra, e il sito impara
 * quali tipi di voce contano meno. «Fatto» non nasconde la voce: sparisce solo quando il dato cambia davvero.
 */
export function BottoniDecisione({ chiave, tipo, impronta }: { chiave: string; tipo: string; impronta: string }) {
  const router = useRouter();
  const [attesa, parti] = useTransition();
  const [aperto, setAperto] = useState<null | "RIMANDATO" | "NON_SERVE">(null);
  const [motivo, setMotivo] = useState("");
  const [giorni, setGiorni] = useState(7);
  const [errore, setErrore] = useState("");
  const manda = (azione: "FATTO" | "RIMANDATO" | "NON_SERVE") => parti(async () => {
    try { setErrore(""); await decidiCoda({ chiave, tipo, azione, motivo, giorni: azione === "RIMANDATO" ? giorni : undefined, impronta }); setAperto(null); setMotivo(""); router.refresh(); }
    catch { setErrore("Non riuscito: riprova"); }
  });
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary px-3 py-1.5 text-sm" disabled={attesa} onClick={() => manda("FATTO")} title="Resta in coda finché il dato non cambia: aprire la pagina non basta">Fatto</button>
        <button type="button" className="btn-secondary px-3 py-1.5 text-sm" disabled={attesa} onClick={() => setAperto(aperto === "RIMANDATO" ? null : "RIMANDATO")}>Rimanda</button>
        <button type="button" className="btn-secondary px-3 py-1.5 text-sm" disabled={attesa} onClick={() => setAperto(aperto === "NON_SERVE" ? null : "NON_SERVE")}>Non serve</button>
      </div>
      {aperto && (
        <form className="flex flex-col gap-2 rounded-control bg-surface p-3 text-sm" onSubmit={(e) => { e.preventDefault(); if (motivo.trim()) manda(aperto); }}>
          {aperto === "RIMANDATO" && (
            <label className="flex items-center gap-2">Torna tra
              <select className="input w-auto" value={giorni} onChange={(e) => setGiorni(Number(e.target.value))}>{[3, 7, 14].map((g) => <option key={g} value={g}>{g} giorni</option>)}</select>
            </label>
          )}
          <label className="flex flex-col gap-1">{aperto === "RIMANDATO" ? "Perché rimandi?" : "Perché non serve?"}
            <input className="input" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} required placeholder={aperto === "RIMANDATO" ? "es. aspetto la risposta dell'ufficio paghe" : "es. caso noto, già spiegato"} />
          </label>
          <p className="text-xs text-ink-muted">{aperto === "RIMANDATO" ? "La voce sparisce fino alla data scelta, poi torna se c'è ancora." : "La voce sparisce per 30 giorni, ma torna subito se il dato cambia. Tre «non serve» dello stesso tipo in 90 giorni ne abbassano la gravità."}</p>
          <div><button type="submit" className="btn-primary px-3 py-1.5 text-sm" disabled={attesa || !motivo.trim()}>{attesa ? "Salvo…" : "Conferma"}</button></div>
        </form>
      )}
      {errore && <span className="text-xs text-danger" role="alert">{errore}</span>}
    </div>
  );
}
