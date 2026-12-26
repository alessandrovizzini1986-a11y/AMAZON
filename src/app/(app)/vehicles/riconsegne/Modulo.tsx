"use client";

import { useEffect, useState } from "react";
import { erroreSalvando } from "@/lib/erroreClient";
import type { RigaRiconsegna } from "@/domain/flotta/riconsegne";

/**
 * Un modulo che salva e mostra subito il risultato: l'azione restituisce il piano riletto dal database e `fatto` lo
 * mette in pagina. Non si affida a una rilettura della pagina (provata il 19/12/2026: ogni tanto arrivava in ritardo e
 * il dato, salvato, non si vedeva). Mentre salva i campi sono fermi, così non parte due volte; e restano fermi finché
 * la pagina non è pronta: un tocco troppo presto ricaricherebbe la pagina senza salvare.
 */
export function Modulo({ azione, fatto, children, className }: { azione: (fd: FormData) => Promise<RigaRiconsegna[]>; fatto: (righe: RigaRiconsegna[]) => void; children: React.ReactNode; className?: string }) {
  const [inCorso, setInCorso] = useState(false), [errore, setErrore] = useState<string | null>(null), [pronto, setPronto] = useState(false);
  useEffect(() => setPronto(true), []);
  async function invia(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (inCorso) return;
    const fd = new FormData(ev.currentTarget);
    setInCorso(true); setErrore(null);
    try { fatto(await azione(fd)); } catch (e) { setErrore(erroreSalvando(e)); }
    setInCorso(false);
  }
  return (
    <form onSubmit={invia} className={className} aria-busy={inCorso}>
      <fieldset disabled={inCorso || !pronto} className="contents">{children}</fieldset>
      {inCorso && <p className="mt-2 text-sm text-ink-muted" role="status">Salvo…</p>}
      {errore && <p className="mt-2 text-sm text-danger" role="alert">{errore}</p>}
    </form>
  );
}
