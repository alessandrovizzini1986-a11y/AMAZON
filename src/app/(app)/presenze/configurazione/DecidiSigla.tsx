"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { decidiSigla } from "../sigleActions";
import { erroreSalvando } from "@/lib/erroreClient";

/** I tre pulsanti del titolare su una sigla spiegata da chi fa la verifica: giustifica, la conosco ma non giustifica, non va usata. */
export function DecidiSigla({ sigla, significato }: { sigla: string; significato: string }) {
  const router = useRouter();
  const [testo, setTesto] = useState(significato);
  const [nota, setNota] = useState("");
  const [errore, setErrore] = useState("");
  const [attesa, parti] = useTransition();
  const decidi = (esito: "GIUSTIFICA" | "NON_GIUSTIFICA" | "RIFIUTA") => parti(async () => {
    setErrore("");
    if (esito === "RIFIUTA" && !nota.trim()) { setErrore("Scrivi due parole sul perché: le legge chi l'ha proposta."); return; }
    try { const r = await decidiSigla({ sigla, esito, significato: testo, nota }); if (r?.errore) setErrore(r.errore); else router.refresh(); }
    catch (e) { setErrore(erroreSalvando(e)); }
  });
  return (
    <div className="mt-2 flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-semibold text-ink-muted">Cosa vuol dire
          <input className="input h-10 w-full" value={testo} maxLength={100} onChange={(e) => setTesto(e.target.value)} />
        </label>
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-semibold text-ink-muted">Se la rifiuti, il perché
          <input className="input h-10 w-full" value={nota} maxLength={300} onChange={(e) => setNota(e.target.value)} placeholder="per esempio: scrivete VM" />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={attesa} className="btn-primary h-10" onClick={() => decidi("GIUSTIFICA")}>Sì, giustifica la giornata</button>
        <button type="button" disabled={attesa} className="btn-secondary h-10" onClick={() => decidi("NON_GIUSTIFICA")}>La conosco, ma non giustifica</button>
        <button type="button" disabled={attesa} className="btn-secondary h-10 text-danger" onClick={() => decidi("RIFIUTA")}>Non va usata</button>
      </div>
      {errore && <p role="alert" className="text-sm text-danger">{errore}</p>}
    </div>
  );
}
