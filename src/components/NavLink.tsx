"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavIcon, type IconName } from "./icons";
import { comeVoceMenu, destinazioneGruppo, gruppoAttivo, type NavGroup } from "./navModel";

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Voce della barra in alto (desktop) con stato attivo a pill blu chiaro. */
export function TopNavLink({ href, label, short }: { href: string; label: string; short?: string; icon?: IconName }) {
  const active = isActive(usePathname(), href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      title={short ? label : undefined}
      className={`whitespace-nowrap rounded-control px-2.5 py-2.5 text-[15px] transition-colors ${
        active ? "bg-brand-light font-semibold text-brand" : "font-medium text-[#3c4a5c] hover:bg-surface hover:text-ink"
      }`}
    >
      {short ?? label}
    </Link>
  );
}

/** Voce della bottom nav mobile con stato attivo colorato. */
export function BottomNavLink({ href, label, short, icon }: { href: string; label: string; short?: string; icon: IconName }) {
  const active = isActive(usePathname(), href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium transition-colors ${
        active ? "text-brand" : "text-ink-faint"
      }`}
    >
      <NavIcon name={icon} className="h-5 w-5" />
      {short ?? label}
    </Link>
  );
}

/** Voce della barra in basso per un gruppo: apre la prima voce del gruppo, è attiva su tutte le sue pagine. */
export function BottomGruppoLink({ gruppo, tutti }: { gruppo: NavGroup; tutti: NavGroup[] }) {
  const active = gruppoAttivo(usePathname(), tutti)?.id === gruppo.id;
  // chi di un gruppo vede una pagina sola ne legge il nome, se è corto («Da fare»): uno lungo in un pulsante stretto va su tre righe.
  // Con un gruppo solo in tutto il menu il nome della pagina c'è sempre («Documenti da mandare», non «Amazon»)
  const voci = comeVoceMenu(gruppo).items, sola = voci.length === 1 && (voci[0].label.length <= 16 || tutti.length === 1) ? voci[0] : null;
  return (
    <Link href={destinazioneGruppo(gruppo, tutti)} aria-current={active ? "page" : undefined}
      className={`flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium transition-colors ${active ? "text-brand" : "text-ink-faint"}`}>
      <NavIcon name={sola?.icon ?? gruppo.icon} className="h-5 w-5" />
      <span className="text-center leading-tight">{sola ? sola.label : gruppo.label}</span>
    </Link>
  );
}
