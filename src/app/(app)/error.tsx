"use client";

import { useEffect, useState } from "react";
import { eVersioneVecchia, ricaricaSeVersioneVecchia, segnalaErrore } from "@/lib/erroreClient";

import { SOLO_GUARDARE } from "@/domain/guardaCome";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  // il codice da mandare a chi sistema il sito: con quello si trova l'errore nel registro
  const [codice, setCodice] = useState<string | null>(null);
  const guarda = error.message === SOLO_GUARDARE;
  useEffect(() => {
    if (guarda) return; // «Guarda come»: il pulsante era fermo apposta, non è un guasto
    console.error(error);
    setCodice(segnalaErrore("pagina", error, error.digest));
    ricaricaSeVersioneVecchia(error);
  }, [error, guarda]);
  if (guarda) return <div className="card mx-auto mt-10 max-w-md p-8 text-center"><p className="mb-6">{SOLO_GUARDARE}</p><button type="button" className="btn-primary" onClick={() => reset()}>Torna alla pagina</button></div>;

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <div className="card max-w-md p-8 text-center">
        <h1 className="text-lg font-bold mb-2">Questa pagina non si è aperta</h1>
        <p className="text-sm text-ink-muted mb-6">
          Premi Riprova: di solito basta. Se succede ancora, manda questo codice al titolare: con quello si trova il guasto. Se stavi salvando, controlla prima se è stato salvato.
        </p>
        {eVersioneVecchia(error) && (
          <p className="text-sm font-medium mb-6">Il sito è stato aggiornato mentre questa pagina era aperta: premi Riprova per avere la versione nuova.</p>
        )}
        {(codice || error.digest) && (
          <p className="mb-6 select-all font-mono text-sm font-semibold">Codice: {codice ?? error.digest}</p>
        )}
        <div className="flex justify-center gap-3">
          <button type="button" className="btn-secondary" onClick={() => (window.location.href = "/")}>
            Torna alla prima pagina
          </button>
          <button type="button" className="btn-primary" onClick={() => (eVersioneVecchia(error) ? window.location.reload() : reset())}>
            Riprova
          </button>
        </div>
      </div>
    </div>
  );
}
