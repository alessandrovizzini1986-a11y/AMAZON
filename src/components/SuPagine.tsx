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
