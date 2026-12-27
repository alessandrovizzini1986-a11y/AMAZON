"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { segnaCaso } from "@/app/(app)/controlli/actions";
import { erroreSalvando } from "@/lib/erroreClient";

/**
 * Pulsante di un caso di controllo: "Segna gestito" (chiede una nota) oppure, se è già gestito, la nota e "Riapri".
 * Un caso gestito resta in elenco ma non conta più tra quelli aperti.
 */
export function SegnaCaso({ controllo, chiave, titolo, stato, domanda }: { controllo: string; chiave: string; titolo: string; stato?: { stato: string; nota: string | null; gestitoDa?: string | null }; /** cosa chiedere, se gli esempi di sempre non c'entrano */ domanda?: string }) {
  const router = useRouter();
  const [attesa, parti] = useTransition();
  const [errore, setErrore] = useState("");
  const gestito = stato?.stato === "GESTITO";
  const vai = () => {
    const nota = gestito ? undefined : window.prompt(domanda ?? "Cosa hai deciso? (per esempio: segnalato all'ufficio paghe, era dovuto, recuperato in busta)", "");
    if (!gestito && nota === null) return;
    parti(async () => { try { setErrore(""); await segnaCaso({ controllo, chiave, titolo, stato: gestito ? "APERTO" : "GESTITO", nota: nota ?? undefined }); router.refresh(); } catch (e) { setErrore(erroreSalvando(e)); } });
  };
  return (
    <span className="inline-flex flex-col items-start gap-1">
      {gestito && <span className="text-xs text-emerald-700">✓ gestito{stato?.gestitoDa ? ` da ${stato.gestitoDa}` : ""}{stato?.nota ? `: ${stato.nota}` : ""}</span>}
      <button type="button" className="btn-secondary whitespace-nowrap" disabled={attesa} onClick={vai}>{attesa ? "Salvo…" : gestito ? "Riapri" : "Segna gestito"}</button>
      {errore && <span className="text-xs text-danger" role="alert">{errore}</span>}
    </span>
  );
}
