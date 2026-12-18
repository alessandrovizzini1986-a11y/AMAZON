"use client";

import { useEffect, useState } from "react";
import { eVersioneVecchia, ricaricaSeVersioneVecchia, segnalaErrore } from "@/lib/erroreClient";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  // il codice da mandare a chi sistema il sito: con quello si trova l'errore nel registro
  const [codice, setCodice] = useState<string | null>(null);
  useEffect(() => {
    console.error(error);
    setCodice(segnalaErrore("pagina", error, error.digest));
    ricaricaSeVersioneVecchia(error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <div className="card max-w-md p-8 text-center">
        <h1 className="text-lg font-bold mb-2">Si è verificato un errore</h1>
        <p className="text-sm text-ink-muted mb-6">
          Qualcosa non ha funzionato durante il caricamento di questa pagina. Riprova — se il
          problema persiste, contatta l&apos;amministratore segnalando cosa stavi facendo.
        </p>
        {eVersioneVecchia(error) && (
          <p className="text-sm font-medium mb-6">Il sito è stato aggiornato mentre questa pagina era aperta: «Riprova» la ricarica con la versione nuova.</p>
        )}
        {(codice || error.digest) && (
          <p className="mb-6 select-all font-mono text-sm font-semibold">Codice errore: {codice ?? error.digest}</p>
        )}
        <div className="flex justify-center gap-3">
          <button type="button" className="btn-secondary" onClick={() => (window.location.href = "/")}>
            Torna alla dashboard
          </button>
          <button type="button" className="btn-primary" onClick={() => (eVersioneVecchia(error) ? window.location.reload() : reset())}>
            Riprova
          </button>
        </div>
      </div>
    </div>
  );
}
