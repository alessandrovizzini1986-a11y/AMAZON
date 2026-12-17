"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type Scheda = { href: string; label: string; exact?: boolean };

/** Schede che prendono il posto di quelle del layout su alcune pagine (es. le tre pagine del carburante, che stanno in cartelle diverse). */
export type Invece = { su: string[]; schede: Scheda[]; etichetta: string };

export function Tabs({ schede, etichetta = "Sezioni Fatture Amazon", invece }: { schede: Scheda[]; etichetta?: string; invece?: Invece | null }) {
  const p = usePathname();
  const qui = (h: string) => p === h || p.startsWith(`${h}/`);
  const altro = invece && invece.su.some(qui) ? invece : null;
  const lista = altro ? altro.schede : schede;
  return (
    <nav className="mb-6 flex flex-wrap gap-2 print:hidden" aria-label={altro ? altro.etichetta : etichetta}>
      {lista.map((t) => {
        const on = t.exact ? p === t.href : qui(t.href);
        return (
          <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined}
            className={`inline-flex h-10 items-center rounded-full border px-4 text-sm font-semibold transition-colors ${on ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
