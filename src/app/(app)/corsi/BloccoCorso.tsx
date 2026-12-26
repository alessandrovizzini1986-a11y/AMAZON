"use client";

import { useState, useTransition } from "react";
import { impostaBlocco } from "./actions";

/** Apre o chiude un corso a una persona (lo vede solo il titolare). */
export function BloccoCorso({ userId, corso, bloccato, nome }: { userId: string; corso: string; bloccato: boolean; nome: string }) {
  const [chiuso, setChiuso] = useState(bloccato);
  const [attesa, avvia] = useTransition();
  const cambia = () => { const nuovo = !chiuso; setChiuso(nuovo); avvia(async () => { try { await impostaBlocco({ userId, corso, bloccato: nuovo }); } catch { setChiuso(!nuovo); } }); };
  return (
    <button type="button" onClick={cambia} disabled={attesa} aria-pressed={chiuso} title={chiuso ? `Apri il corso a ${nome}` : `Chiudi il corso a ${nome}`}
      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${chiuso ? "bg-red-100 text-red-800" : "bg-surface-sunken text-ink-muted hover:text-ink"}`}>
      {chiuso ? "Chiuso: aprilo" : "Aperto: chiudilo"}
    </button>
  );
}
