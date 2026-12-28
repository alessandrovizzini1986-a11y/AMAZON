"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { logoutAction } from "@/app/login/actions";
import { NavIcon } from "./icons";
import { RicercaPagine } from "./CercaPagine";
import { comeVoceMenu, gruppoAttivo, voceAccesa, voceCorrente, type NavGroup, type NavItem, type Pagina } from "./navModel";

/**
 * Voce «Menu» della barra in basso (telefono), rifatta il 24/12/2026 (docs/ux-guida/PROPOSTA_menu_2026-12-24.md): un gruppo per riga
 * con scritto cosa c'è dentro, tutti in una schermata; toccandone uno si aprono le sue voci, ognuna con la riga che la spiega.
 * Si apre già aperto il gruppo della pagina in cui si è, e sempre dall'inizio. Dialog nativo: Esc chiude, il focus torna al pulsante.
 */
export function MenuMobile({ gruppi, attivo, utente, pagine, segnaposto }: { gruppi: NavGroup[]; attivo: boolean; utente: { nome: string; ruolo: string }; pagine: Pagina[]; segnaposto?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [cerca, setCerca] = useState(""), [giro, setGiro] = useState(0), [aperto, setAperto] = useState<string | null>(null);
  const pathname = usePathname();
  const corrente = voceCorrente(pathname, gruppi.flatMap((g) => g.items));
  useEffect(() => { ref.current?.close(); }, [pathname]);
  // il gruppo in cui sta la voce accesa: le panoramiche di Soldi o Persone accendono il pulsante in basso, ma la loro voce è in Oggi
  const suo = gruppi.find((g) => g.items.some((v) => v.href === corrente?.href)) ?? gruppoAttivo(pathname, gruppi);
  // con uno o due gruppi (chi vede poche pagine) non c'è niente da aprire: le voci si vedono subito
  const pochi = gruppi.length <= 2;
  const chiudi = () => ref.current?.close();
  const apri = () => { flushSync(() => { setCerca(""); setAperto(suo?.id ?? null); setGiro((n) => n + 1); }); ref.current?.showModal(); };
  return (
    <>
      <button type="button" data-tour="cerca" onClick={apri} aria-haspopup="dialog" aria-current={attivo ? "page" : undefined}
        className={`flex flex-1 flex-col items-center gap-1 py-2 text-xs font-medium transition-colors ${attivo ? "text-brand" : "text-ink-muted"}`}>
        <NavIcon name="menu" className="h-5 w-5" />
        Menu
      </button>
      <dialog ref={ref} aria-label="Menu" onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
        className="m-0 mt-auto w-full max-w-none rounded-t-2xl bg-surface-raised p-0 shadow-xl backdrop:bg-black/40">
        {/* il contenuto si disegna alla prima apertura: chiuso, il menu non pesa sull'apertura delle pagine. La chiave lo rifà a ogni
            apertura: riparte dall'inizio (prima si riapriva dov'era rimasto, e i primi gruppi sembravano spariti) */}
        {giro > 0 && <div key={giro} className="flex max-h-[92dvh] flex-col overflow-y-auto overscroll-contain px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-2">
          <div className="flex items-center justify-between">
            <span className="text-xl font-bold">Menu</span>
            <button type="button" className="flex h-11 w-11 items-center justify-center rounded-control text-ink-muted" aria-label="Chiudi il menu" onClick={() => ref.current?.close()}>✕</button>
          </div>
          {/* la casella riparte vuota a ogni apertura; mentre si cerca il menu lascia il posto ai risultati */}
          {/* chi apre solo poche pagine non ha la ricerca */}
          {pagine.length > 0 && <div className="mb-3"><RicercaPagine pagine={pagine} segnaposto={segnaposto} onScrivi={setCerca} onVai={() => ref.current?.close()} /></div>}
          <nav aria-label="Tutte le sezioni" className={`flex flex-col divide-y divide-line border-y border-line ${cerca.trim() ? "hidden" : ""}`}>
            {gruppi.map(comeVoceMenu).map((g) => {
              // un gruppo con una voce sola si chiama come la voce: toccando un nome si apre la pagina con quel nome
              const sola = g.items.length === 1 ? g.items[0] : null, on = pochi || aperto === g.id;
              if (sola) return <VoceMobile key={g.id} v={sola} on={voceAccesa(sola, corrente, g.items)} vai={chiudi} icona />;
              return (
                <div key={g.id}>
                  <button type="button" aria-expanded={on} aria-controls={`menu-${g.id}`} disabled={pochi} onClick={() => setAperto(on ? null : g.id)} className="flex min-h-[60px] w-full items-center gap-3 py-2 text-left">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${on ? "bg-brand text-white" : "bg-brand-light text-brand"}`}><NavIcon name={g.icon} className="h-5 w-5" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[17px] font-semibold leading-tight">{g.label}</span>
                      {g.descr && <span className="block text-[13px] leading-snug text-ink-muted">{g.descr}</span>}
                    </span>
                    {!pochi && <span aria-hidden className={`text-xs text-ink-muted transition-transform ${on ? "rotate-180" : ""}`}>▼</span>}
                  </button>
                  {on && <div id={`menu-${g.id}`} className="mb-3 ml-12 flex flex-col divide-y divide-line border-t border-line">
                    {g.items.map((v) => <VoceMobile key={v.href} v={v} on={voceAccesa(v, corrente, g.items)} vai={chiudi} />)}
                  </div>}
                </div>
              );
            })}
          </nav>
          <p className="mt-3 text-[13px] text-ink-muted">{utente.nome} · {utente.ruolo}</p>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <Link href="/account" onClick={chiudi} className="flex min-h-[48px] items-center gap-3 rounded-control px-1 text-[15px] text-ink"><NavIcon name="user" className="h-5 w-5" />Il mio account</Link>
            <form action={logoutAction}><button className="flex min-h-[48px] w-full items-center gap-3 rounded-control px-1 text-[15px] text-ink"><NavIcon name="logout" className="h-5 w-5" />Esci</button></form>
          </div>
        </div>}
      </dialog>
    </>
  );
}

/** Una voce nel menu del telefono: il nome e, sotto, la riga che dice cosa ci trovi. Una sezione a schede è una voce sola, accesa su ogni sua pagina. */
function VoceMobile({ v, on, vai, icona = false }: { v: NavItem; on: boolean; /** chiude il menu anche se la pagina è già questa */ vai: () => void; icona?: boolean }) {
  return (
    <Link href={v.href} onClick={vai} aria-current={on ? "page" : undefined} className={`flex min-h-[52px] items-center gap-3 py-2 ${on ? "rounded-control bg-brand-light px-2" : ""}`}>
      {icona && <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-light text-brand"><NavIcon name={v.icon} className="h-5 w-5" /></span>}
      <span className="min-w-0 flex-1">
        <span className={`block text-[16px] leading-snug text-brand ${on ? "font-semibold" : "font-medium"}`}>{v.label}</span>
        {v.descr && <span className="block text-[13px] leading-snug text-ink-muted">{v.descr}</span>}
      </span>
    </Link>
  );
}

/**
 * Barra in alto: un gruppo con più voci è una tendina (voce + descrizione breve); con una sola voce è un link.
 * Con più gruppi insieme ("Altro" sul tablet) le voci sono divise per gruppo.
 */
export function GruppoMenu({ gruppi, etichetta, tutti, allineaDestra = false }: { gruppi: NavGroup[]; etichetta: string; tutti: NavGroup[]; allineaDestra?: boolean }) {
  const pathname = usePathname();
  const [aperto, setAperto] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { setAperto(false); }, [pathname]);
  useEffect(() => {
    if (!aperto) return;
    const fuori = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setAperto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAperto(false); };
    document.addEventListener("mousedown", fuori); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fuori); document.removeEventListener("keydown", esc); };
  }, [aperto]);
  const corrente = voceCorrente(pathname, tutti.flatMap((g) => g.items));
  // acceso è il gruppo che contiene la voce accesa: aprendolo la si trova
  const attivo = tutti.find((g) => g.items.some((v) => v.href === corrente?.href)) ?? gruppoAttivo(pathname, tutti);
  const on = !!attivo && gruppi.some((g) => g.id === attivo.id);
  const stile = `whitespace-nowrap rounded-control px-2 py-2.5 text-[15px] transition-colors ${on ? "bg-brand-light font-semibold text-brand" : "font-medium text-[#3c4a5c] hover:bg-surface hover:text-ink"}`;
  if (gruppi.length === 1 && gruppi[0].items.length === 1) {
    const v = gruppi[0].items[0];
    return <Link href={v.href} aria-current={on ? "page" : undefined} className={stile}>{v.label}</Link>;
  }
  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={aperto} aria-haspopup="menu" onClick={() => setAperto(!aperto)} className={stile}>
        {etichetta} <span aria-hidden className="text-xs">▾</span>
      </button>
      {aperto && (
        <div role="menu" className={`absolute top-full z-30 mt-1 max-h-[calc(100vh-88px)] w-72 overflow-y-auto overscroll-contain rounded-control border border-line bg-surface-raised p-1.5 shadow-lg ${allineaDestra ? "right-0" : "left-0"}`}>
          {gruppi.map((g) => (
            <div key={g.id} className="py-0.5">
              {gruppi.length > 1 && <div className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">{g.label}</div>}
              {g.items.map((v) => {
                // una sezione a schede (Telematica, Amazon, …) è una voce sola: è accesa su qualunque sua pagina
                const sel = voceAccesa(v, corrente, g.items);
                return (
                  <Link key={v.href} role="menuitem" href={v.href} aria-current={sel ? "page" : undefined}
                    className={`flex min-h-[44px] items-start gap-3 rounded-control px-3 py-2 text-sm ${sel ? "bg-brand-light text-brand" : "text-ink hover:bg-surface"}`}>
                    <NavIcon name={v.icon} className="mt-0.5 h-4 w-4 shrink-0" />
                    <span className="flex flex-col">
                      <span className={sel ? "font-semibold" : "font-medium"}>{v.label}</span>
                      {v.descr && <span className="text-xs text-ink-muted">{v.descr}</span>}
                    </span>
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
