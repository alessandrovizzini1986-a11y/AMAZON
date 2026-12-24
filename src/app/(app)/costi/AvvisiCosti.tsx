"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Gli avvisi di «Costo del personale Amazon» (tariffe in cambio, file MOG vecchio, anagrafica CDL che manca o è vecchia) stanno nel
 * layout, quindi comparivano uguali in cima a tutte le schede (giro del 18/12/2026). Per intero si leggono solo nella
 * prima scheda (`dove`, «Costo del personale Amazon»); nelle altre resta una riga con di cosa si tratta e il collegamento.
 * Se la persona non vede quella scheda (`dove` null) restano per intero ovunque: un avviso non deve sparire.
 */
export function AvvisiCosti({ brevi, grave, dove, nome, children }: { brevi: string[]; grave: boolean; dove: string | null; nome: string; children: React.ReactNode }) {
  const p = usePathname();
  if (!brevi.length) return null;
  if (!dove || p === dove) return <div id="avvisi" className="scroll-mt-4">{children}</div>;
  return (
    <p role="status" className={`mb-3 flex items-baseline gap-x-2 rounded-control px-4 py-1.5 text-sm print:hidden ${grave ? "bg-danger-soft text-danger" : "bg-warn-soft text-warn"}`}>
      <span className="min-w-0 flex-1 truncate"><b>{brevi.length === 1 ? "1 avviso" : `${brevi.length} avvisi`}</b>: {brevi.join(", ")}</span>
      <Link href={`${dove}#avvisi`} className="shrink-0 whitespace-nowrap font-semibold underline">Leggi<span className="hidden sm:inline"> in {nome}</span></Link>
    </p>
  );
}
