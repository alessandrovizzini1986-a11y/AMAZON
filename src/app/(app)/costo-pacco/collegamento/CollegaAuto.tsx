"use client";
import { useState, useTransition } from "react";
import { collegaAutomaticoAzione } from "../actions";

export function CollegaAuto() {
  const [pending, start] = useTransition();
  const [esito, setEsito] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-2">
      <button className="btn-primary" disabled={pending} onClick={() => start(async () => { const n = await collegaAutomaticoAzione(); setEsito(n ? `✓ ${n === 1 ? "Un autista collegato" : `${n} autisti collegati`}` : "Non ne ho trovati altri con lo stesso nome."); })}>{pending ? "Collego…" : "Collega chi ha lo stesso nome"}</button>
      {esito && <span className="text-sm text-ink-muted" role="status">{esito}</span>}
    </span>
  );
}
