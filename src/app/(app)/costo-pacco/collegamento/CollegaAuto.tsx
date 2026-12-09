"use client";
import { useState, useTransition } from "react";
import { collegaAutomaticoAzione } from "../actions";

export function CollegaAuto() {
  const [pending, start] = useTransition();
  const [esito, setEsito] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-2">
      <button className="btn-primary" disabled={pending} onClick={() => start(async () => { const n = await collegaAutomaticoAzione(); setEsito(n ? `${n} driver collegati` : "nessun nuovo collegamento sicuro"); })}>{pending ? "Collego…" : "Collega in automatico"}</button>
      {esito && <span className="text-sm text-ink-muted" role="status">{esito}</span>}
    </span>
  );
}
