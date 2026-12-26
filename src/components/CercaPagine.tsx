"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { NavIcon } from "./icons";
import type { Pagina } from "./navModel";
import { luoghiCercabili, trova } from "./ricerca";
import { TITOLO_TIPO, daCercare, normalizza, type Risultato } from "@/domain/cerca";

type Voce = { href: string; label: string; descr: string; icon: Parameters<typeof NavIcon>[0]["name"]; gruppo: string };
const TIPI = Object.values(TITOLO_TIPO);
const ICONA = { station: "dashboard", targa: "fleet", sim: "settings", persona: "user", fattura: "receipt", fornitore: "euro", portale: "settings" } as const;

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
export function RicercaPagine({ pagine, autoFocus = false, suggerimento = false, onScrivi, onVai, segnaposto = "Cosa cerchi?" }: { pagine: Pagina[]; autoFocus?: boolean; /** sotto la casella vuota, due esempi di cosa si può scrivere */ suggerimento?: boolean; onScrivi?: (q: string) => void; onVai?: () => void; segnaposto?: string }) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const router = useRouter();
  const id = useId();
  const { r: server, risposto } = useRisultatiServer(q);
  const luoghi = useMemo(() => luoghiCercabili(pagine), [pagine]);
  // finché il server non ha risposto (o se ha trovato qualcosa) solo le pagine che hanno proprio quelle parole: un nome e cognome
  // non deve aprire una pagina che gli somiglia. Poi si correggono gli errori di battitura e si propongono le più vicine
  const e = trova(q, luoghi, { max: server.length ? 6 : 8, prudente: server.length > 0 || !risposto });
  const daPagine = e.risultati.map((p) => ({ href: p.href, label: p.label, descr: p.descr ?? "", icon: p.icon, gruppo: p.gruppo }));
  const daServer = server.map((r) => ({ href: r.href, label: r.label, descr: r.descr, icon: ICONA[r.tipo], gruppo: TITOLO_TIPO[r.tipo] }));
  // chi scrive una cifra cerca proprio quella targa, quel numero o quella fattura; chi scrive un cognome quella persona («rossi»
  // non è la pagina dei controlli in rosso), a meno che la parola sia nel nome di una pagina: vengono prima
  const scritta = normalizza(q), persona = server.some((r) => r.tipo === "persona") && !normalizza(daPagine[0]?.label ?? "").split(/[^a-z0-9]+/).includes(scritta);
  const risultati: Voce[] = /\d{3}/.test(q) || persona ? [...daServer, ...daPagine] : [...daPagine, ...daServer];
  const tuttePagine = pagine.some((p) => p.href === "/home");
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
          {e.sigla && (
            <li role="presentation" className="mb-1 rounded-control bg-surface px-3 py-2 text-sm">
              <b>{e.sigla.sigla}</b> = {e.sigla.nome}. <span className="text-ink-muted">{e.sigla.spiega}</span>
            </li>
          )}
          {e.corretta && e.risultati.length > 0 && <li role="presentation" className="px-3 py-2 text-sm text-ink-muted">Ho cercato «{e.corretta}».</li>}
          {!e.corretta && e.vicine && e.risultati.length > 0 && <li role="presentation" className="px-3 py-2 text-sm text-ink-muted">Niente con tutte queste parole. Forse cercavi:</li>}
          {risultati.map((p, i) => (
            <li key={`${p.href} ${p.label}`} id={`${id}-${i}`} role="option" aria-selected={i === sel}>
              {/* titolo del tipo sopra il primo risultato del server di ogni tipo */}
              {(i === 0 || p.gruppo !== risultati[i - 1].gruppo) && TIPI.includes(p.gruppo) && <div className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">{p.gruppo}</div>}
              {i > 0 && !TIPI.includes(p.gruppo) && TIPI.includes(risultati[i - 1].gruppo) && <div className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">Pagine</div>}
              <Link href={p.href} onMouseEnter={() => setSel(i)} onClick={() => onVai?.()}
                className={`flex min-h-[44px] items-start gap-3 rounded-control px-3 py-2 text-sm ${i === sel ? "bg-brand-light text-brand" : "text-ink hover:bg-surface"}`}>
                <NavIcon name={p.icon} className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="flex flex-col">
                  <span className="font-medium">{p.label}</span>
                  <span className="text-xs text-ink-muted">{TIPI.includes(p.gruppo) ? p.descr : `${p.gruppo}${p.descr ? ` · ${p.descr}` : ""}`}</span>
                </span>
              </Link>
            </li>
          ))}
          {!risultati.length && (!risposto ? <li role="presentation" className="px-3 py-2 text-sm text-ink-muted">Cerco…</li> : !e.sigla && (
            <li role="presentation" className="px-3 py-2 text-sm text-ink-muted">
              Non trovo niente con «{q.trim()}». Prova con una parola sola, per esempio «gasolio» o «ferie».
              {tuttePagine && <> Oppure guarda <Link href="/home#sezioni" className="text-brand underline" onClick={() => onVai?.()}>tutte le pagine del sito</Link>.</>}
            </li>
          ))}
        </ul>
      )}
      {!q.trim() && suggerimento && <p className="px-3 pb-1 pt-2 text-[13px] text-ink-muted">Scrivi come parli: «busta paga», «furgoni da restituire», «cos&apos;è il MOG». Anche una targa o un codice station.</p>}
    </div>
  );
}

/** Pulsante "Cerca" nella barra in alto (telefono compreso, dal 26/12/2026: prima lì stava solo dentro il Menu): apre la ricerca, anche con Ctrl+K o ⌘K. */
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
        className="flex h-9 min-w-9 items-center justify-center gap-2 rounded-control border border-line px-2.5 text-sm text-ink-muted transition-colors hover:border-brand hover:text-ink">
        <NavIcon name="search" className="h-4 w-4" />
        <span className="hidden xl:inline">Cerca</span>
        <kbd className="hidden font-sans text-xs text-ink-faint 2xl:inline">Ctrl K</kbd>
      </button>
      <dialog ref={ref} aria-label="Cerca" onClose={() => setAperto(false)} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
        className="mx-auto mt-3 w-[min(560px,calc(100vw-32px))] rounded-2xl bg-surface-raised p-3 shadow-xl backdrop:bg-black/40 md:mt-[12vh]">
        {/* rimontata a ogni apertura: la casella riparte vuota */}
        {aperto && <RicercaPagine pagine={pagine} segnaposto={segnaposto} autoFocus suggerimento onVai={() => ref.current?.close()} />}
      </dialog>
    </>
  );
}
