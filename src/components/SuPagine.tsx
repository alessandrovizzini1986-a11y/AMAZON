"use client";

import { usePathname } from "next/navigation";

/**
 * Mostra i figli solo su alcune pagine (`solo`) o su tutte tranne alcune (`tranne`): indirizzi esatti.
 * Serve alle schede messe da un layout: il layout vale per tutta la cartella, anche per le pagine che non sono schede
 * (la scheda di un mezzo sotto /vehicles, il collegamento GPS sotto /telematica), e lì la barra non deve comparire.
 */
export function SuPagine({ solo, tranne, children }: { solo?: string[]; tranne?: string[]; children: React.ReactNode }) {
  const p = usePathname();
  if (solo && !solo.includes(p)) return null;
  if (tranne?.includes(p)) return null;
  return <>{children}</>;
}

/**
 * Su alcune pagine una cosa, sulle altre un'altra: `inizia` = inizi di indirizzo (la pagina e quelle sotto di lei).
 * Serve dove un layout ha le sue schede ma alcune sue pagine appartengono a un altro gruppo del menu (le presenze di GLS
 * stanno sotto /presenze e hanno le schede di GLS).
 */
export function SePagina({ inizia, allora, altrimenti }: { inizia: string[]; allora: React.ReactNode; altrimenti: React.ReactNode }) {
  const p = usePathname();
  return <>{inizia.some((h) => p === h || p.startsWith(`${h}/`)) ? allora : altrimenti}</>;
}
