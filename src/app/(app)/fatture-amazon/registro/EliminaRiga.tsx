"use client";

import { conAnnulla, nascondi } from "@/lib/avvisi";
import { useState, useTransition } from "react";
import { erroreSalvando } from "@/lib/erroreClient";
import { eliminaRiga } from "./actions";

/** Elimina una riga (con 6 secondi per annullare) e ricalcola i totali della fattura. */
export function EliminaRiga({ id, descrizione, importo }: { id: string; descrizione: string; importo: string }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <button type="button" className="btn-danger px-2 py-1 text-xs" disabled={pending}
        onClick={(e) => { const rimetti = nascondi(e.currentTarget); conAnnulla({ testo: `Riga "${descrizione}" eliminata: i totali della fattura si ricalcolano`, ripristina: rimetti, esegui: () => new Promise<void>((ok, ko) => start(async () => { try { await eliminaRiga(id); ok(); } catch (x) { setErr(erroreSalvando(x)); ko(x); } })) }); }}>
        {pending ? "Elimino…" : "Elimina la riga"}
      </button>
      {err && <span className="text-xs text-danger">{err}</span>}
    </span>
  );
}
