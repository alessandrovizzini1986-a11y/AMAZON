"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { NavIcon } from "./icons";
import { cercaPagine, type Pagina } from "./navModel";
import { TITOLO_TIPO, daCercare, type Risultato } from "@/domain/cerca";

type Voce = { href: string; label: string; descr: string; icon: Parameters<typeof NavIcon>[0]["name"]; gruppo: string };
const ICONA = { station: "dashboard", targa: "fleet", sim: "settings", persona: "user" } as const;

/** Station, targhe e (solo super admin) persone dal server, 250 ms dopo l'ultimo tasto; la richiesta vecchia si annulla. */
function useRisultatiServer(q: string): { r: Risultato[]; risposto: boolean } {
  const [ris, setRis] = useState<{ q: string; r: Risultato[] }>({ q: "", r: [] });
  useEffect(() => {
    if (!daCercare(q)) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/cerca?q=${encodeURIComponent(q.trim())}`, { signal: ctl.signal })
        .then((r) => (r.ok ? r.json() : { risultati: [] }))
        .then((j: { risultati?: Risultato[] }) => setRis({ q, r: j.risultati ?? [] }))
        .catch((e: unknown) => { if ((e as Error)?.name !== "AbortError") setRis({ q, r: [] }); });
    }, 250);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [q]);
  const risposto = !daCercare(q) || ris.q === q;
  return { r: daCercare(q) && ris.q === q ? ris.r : [], risposto };
}

/**
 * Casella di ricerca delle pagine con l'elenco dei risultati: frecce per scegliere, Invio per aprire.
 * `onScrivi` avvisa chi la contiene (il pannello del telefono nasconde il menu mentre si cerca); `onVai` chiude il pannello quando si apre una pagina.
 */
export function RicercaPagine({ pagine, autoFocus = false, onScrivi, onVai, segnaposto = "Cerca pagine, station, targhe…" }: { pagine: Pagina[]; autoFocus?: boolean; onScrivi?: (q: string) => void; onVai?: () => void; segnaposto?: string }) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const router = useRouter();
  const id = useId();
  const { r: server, risposto } = useRisultatiServer(q);
  // prima le pagine, poi station, targhe, numeri SIM e persone: una lista sola per frecce e Invio
  const esatte = cercaPagine(q, pagine, server.length ? 6 : 8);
  // le pagine che hanno solo una parte delle parole escono quando non c'è altro: mai prima di una persona o di una targa
  const vicine = !esatte.length && !server.length && risposto ? cercaPagine(q, pagine, 5, true) : [];
  const risultati: Voce[] = [
    ...[...esatte, ...vicine].map((p) => ({ href: p.href, label: p.label, descr: p.descr ?? "", icon: p.icon, gruppo: p.gruppo })),
    ...server.map((r) => ({ href: r.href, label: r.label, descr: r.descr, icon: ICONA[r.tipo], gruppo: TITOLO_TIPO[r.tipo] })),
  ];
  const scrivi = (v: string) => { setQ(v); setSel(0); onScrivi?.(v); };
  const tasto = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, risultati.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
    else if (e.key === "Enter" && risultati[sel]) { e.preventDefault(); router.push(risultati[sel].href); onVai?.(); }
  };
  return (
    <div>
      <label className="relative block">
        <span className="sr-only">Cerca una pagina, una station o una targa</span>
        <NavIcon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
        <input type="text" inputMode="search" enterKeyHint="go" value={q} onChange={(e) => scrivi(e.target.value)} onKeyDown={tasto} autoFocus={autoFocus} autoComplete="off"
          placeholder={segnaposto} role="combobox" aria-expanded={risultati.length > 0} aria-controls={id}
          aria-activedescendant={risultati[sel] ? `${id}-${sel}` : undefined}
          className="min-h-[44px] w-full rounded-control border border-line bg-surface-raised pl-9 pr-3 text-[15px] text-ink placeholder:text-ink-faint focus:border-brand focus:outline-none" />
      </label>
      {q.trim() && (
        <ul id={id} role="listbox" aria-label="Risultati" className="mt-2 flex max-h-[60vh] flex-col gap-0.5 overflow-y-auto">
          {vicine.length > 0 && <li role="presentation" className="px-3 py-2 text-sm text-ink-muted">Niente con tutte queste parole. Forse cercavi:</li>}
          {risultati.map((p, i) => (
            <li key={p.href} id={`${id}-${i}`} role="option" aria-selected={i === sel}>
              {/* titolo del tipo sopra il primo risultato del server di ogni tipo */}
              {(i === 0 || p.gruppo !== risultati[i - 1].gruppo) && Object.values(TITOLO_TIPO).includes(p.gruppo) && <div className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">{p.gruppo}</div>}
              <Link href={p.href} onMouseEnter={() => setSel(i)} onClick={() => onVai?.()}
                className={`flex min-h-[44px] items-start gap-3 rounded-control px-3 py-2 text-sm ${i === sel ? "bg-brand-light text-brand" : "text-ink hover:bg-surface"}`}>
                <NavIcon name={p.icon} className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="flex flex-col">
                  <span className="font-medium">{p.label}</span>
                  <span className="text-xs text-ink-muted">{Object.values(TITOLO_TIPO).includes(p.gruppo) ? p.descr : `${p.gruppo}${p.descr ? ` · ${p.descr}` : ""}`}</span>
                </span>
              </Link>
            </li>
          ))}
          {!risultati.length && <li role="presentation" className="px-3 py-2 text-sm text-ink-muted">{risposto ? "Niente con queste parole." : "Cerco…"}</li>}
        </ul>
      )}
    </div>
  );
}

/** Pulsante "Cerca" nella barra in alto (computer e tablet): apre la ricerca, anche con Ctrl+K o ⌘K. */
export function CercaPagine({ pagine, segnaposto }: { pagine: Pagina[]; segnaposto?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [aperto, setAperto] = useState(false);
  const pathname = usePathname();
  const apri = () => { ref.current?.showModal(); setAperto(true); };
  useEffect(() => { ref.current?.close(); }, [pathname]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); if (ref.current?.open) ref.current.close(); else apri(); } };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, []);
  return (
    <>
      <button type="button" data-tour="cerca" onClick={apri} aria-haspopup="dialog" title="Cerca pagine, station, targhe e altro (Ctrl+K)" aria-label="Cerca"
        className="hidden h-9 items-center gap-2 rounded-control border border-line px-2.5 text-sm text-ink-muted transition-colors hover:border-brand hover:text-ink md:flex">
        <NavIcon name="search" className="h-4 w-4" />
        <kbd className="hidden font-sans text-xs text-ink-faint 2xl:inline">Ctrl K</kbd>
      </button>
      <dialog ref={ref} aria-label="Cerca" onClose={() => setAperto(false)} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
        className="mx-auto mt-[12vh] w-[min(560px,calc(100vw-32px))] rounded-2xl bg-surface-raised p-3 shadow-xl backdrop:bg-black/40">
        {/* rimontata a ogni apertura: la casella riparte vuota */}
        {aperto && <RicercaPagine pagine={pagine} segnaposto={segnaposto} autoFocus onVai={() => ref.current?.close()} />}
      </dialog>
    </>
  );
}
