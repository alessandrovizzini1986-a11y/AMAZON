"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type Scheda = { href: string; label: string; exact?: boolean };

/** Schede che prendono il posto di quelle del layout su alcune pagine (es. le tre pagine del carburante, che stanno in cartelle diverse). */
export type Invece = { su: string[]; schede: Scheda[]; etichetta: string };

/**
 * `unaRiga` (giro del 18/12/2026, panoramiche): sul telefono le schede stanno su una riga sola che scorre di lato (solo
 * la riga, non la pagina) e la scheda in cui si è viene portata in vista. Da `sm` in su tornano ad andare a capo.
 * `attiva` = l'indirizzo della scheda accesa, quando non si capisce dal percorso (una scheda con un parametro, «?cliente=gls»).
 */
export function Tabs({ schede, etichetta = "Sezioni Fatture Amazon", invece, unaRiga = true, attiva }: { schede: Scheda[]; etichetta?: string; invece?: Invece | null; unaRiga?: boolean; attiva?: string }) {
  const p = usePathname();
  const riga = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!unaRiga) return;
    const nav = riga.current, accesa = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !accesa || nav.scrollWidth <= nav.clientWidth) return;
    // si sposta solo la riga (scrollIntoView muoverebbe anche la pagina): la scheda accesa al centro
    const a = nav.getBoundingClientRect(), b = accesa.getBoundingClientRect();
    nav.scrollLeft += b.left - a.left - (a.width - b.width) / 2;
  }, [p, unaRiga, attiva]); // `attiva`: a parità di percorso può cambiare solo il parametro («?scheda=»)
  const qui = (h: string) => p === h || p.startsWith(`${h}/`);
  const altro = invece && invece.su.some(qui) ? invece : null;
  const lista = altro ? altro.schede : schede;
  return (
    <nav ref={riga} aria-label={altro ? altro.etichetta : etichetta}
      className={`flex gap-2 print:hidden ${unaRiga ? "mb-3 flex-nowrap overflow-x-auto overscroll-x-contain py-1 [scrollbar-width:none] sm:mb-6 sm:flex-wrap sm:overflow-visible sm:py-0 [&::-webkit-scrollbar]:hidden" : "mb-6 flex-wrap"}`}>
      {lista.map((t) => {
        const on = attiva !== undefined ? t.href === attiva : t.exact ? p === t.href : qui(t.href);
        return (
          <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined}
            className={`inline-flex h-10 items-center rounded-full border px-4 ${unaRiga ? "shrink-0 whitespace-nowrap" : ""} text-sm font-semibold transition-colors ${on ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
