"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/presenze/archivio", label: "1. Archivio file" },
  { href: "/presenze/verifica", label: "2. Verifica tracking" },
  { href: "/presenze/fine-mese", label: "3. Fine mese" },
  { href: "/presenze/settimanale", label: "Controllo settimanale (facoltativo)" },
  { href: "/presenze/gls", label: "GLS" },
];

/**
 * La barra degli operations: i tre passi, e a destra «Scrivi all'ufficio» e «Rivedi il tour», sempre in vista
 * (richiesta n. 10 del sito). I nomi `data-tour` sono le tappe del giro guidato (src/content/tourOperations.ts).
 */
export function BarraOperations() {
  const p = usePathname();
  const pillola = (on: boolean) => `inline-flex h-10 items-center rounded-full border px-4 text-sm font-semibold transition-colors ${on ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;
  return (
    <nav className="mb-6 flex flex-wrap items-center gap-2 print:hidden" aria-label="I passi e l'aiuto">
      <Link href="/presenze/archivio" aria-current={p.startsWith("/presenze/archivio") ? "page" : undefined} className={pillola(p.startsWith("/presenze/archivio"))}>1. Archivio file</Link>
      <Link href="/presenze/verifica" aria-current={p.startsWith("/presenze/verifica") ? "page" : undefined} className={pillola(p.startsWith("/presenze/verifica"))}>2. Verifica tracking</Link>
      <Link href="/presenze/fine-mese" aria-current={p.startsWith("/presenze/fine-mese") ? "page" : undefined} className={pillola(p.startsWith("/presenze/fine-mese"))}>3. Controllo Zucchetti</Link>
      <span className="ml-auto flex flex-wrap items-center gap-2">
        <Link data-tour="ops-segnala" href={`/segnala?da=${encodeURIComponent(p)}`} className="btn-secondary h-10">Scrivi all&apos;ufficio</Link>
        <Link data-tour="ops-tour" href="/presenze/archivio?tour=1" className="btn-secondary h-10">Rivedi il tour</Link>
      </span>
    </nav>
  );
}

export function PresenzeTabs({ config }: { config: boolean }) {
  const p = usePathname();
  const tabs = config ? [...TABS, { href: "/presenze/configurazione", label: "Configurazione" }] : TABS;
  return (
    <nav className="mb-6 flex flex-wrap gap-2 print:hidden" aria-label="Sezioni presenze">
      {tabs.map((t) => {
        const on = p.startsWith(t.href) || (t.href === "/presenze/settimanale" && p.startsWith("/presenze/esecuzioni"));
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={`inline-flex h-10 items-center rounded-full border px-4 text-sm font-semibold transition-colors ${
              on ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
