"use client";
/** Un pulsante di modulo che chiede conferma prima di partire. */
export function BottoneConferma({ domanda, className, children }: { domanda: string; className?: string; children: React.ReactNode }) {
  return <button className={className} onClick={(e) => { if (!confirm(domanda)) e.preventDefault(); }}>{children}</button>;
}
