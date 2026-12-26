"use client";

import { useEffect, useState } from "react";

/** Riga compatta alla prima visita di un modulo: si apre per leggere i passi; «Non mostrarlo più» la nasconde per sempre (per questo browser). */
export function PrimaVolta({ id, passi }: { id: string; passi: string[] }) {
  const chiave = `primavolta:${id}`;
  const [mostra, setMostra] = useState(false);
  useEffect(() => { try { setMostra(localStorage.getItem(chiave) !== "visto"); } catch { setMostra(false); } }, [chiave]);
  if (!mostra) return null;
  const chiudi = () => { setMostra(false); try { localStorage.setItem(chiave, "visto"); } catch { /* ok */ } };
  return (
    <details aria-label="Prima volta qui?" className="mb-3 rounded-control border border-info/30 bg-info-soft px-4 py-2 text-sm text-ink print:hidden">
      <summary className="flex min-h-[32px] cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1">
        <span><b className="font-semibold">Prima volta qui?</b> <span className="text-brand underline">Leggi i {passi.length} passi</span></span>
        <button type="button" className="ml-auto text-xs font-semibold text-ink-muted underline" onClick={(e) => { e.preventDefault(); chiudi(); }}>Non mostrarlo più</button>
      </summary>
      <ol className="mt-2 list-decimal pb-1 pl-5">{passi.map((p) => <li key={p}>{p}</li>)}</ol>
    </details>
  );
}
