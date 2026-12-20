"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { EV_AVVISO, EV_NON_LETTI, EV_PRONTO, avvisa, conAnnulla, lavoroInCorso, notificaComputer, type Avviso } from "@/lib/avvisi";

const DOMANDA = "Hai un lavoro non salvato in questa pagina: se esci lo perdi. Uscire lo stesso?";

/**
 * Le piccole cose comuni a tutte le pagine (vedi lib/avvisi.ts):
 * messaggi a comparsa con "Annulla", striscia "Sei senza connessione", titolo della scheda che parla,
 * conferma prima di uscire da una pagina con un lavoro non salvato, riga appena salvata evidenziata,
 * precaricamento al passaggio del mouse, filtri dell'ultima volta. Va dentro <Suspense> (legge l'indirizzo).
 */
export function Interfaccia() {
  const [lista, setLista] = useState<Avviso[]>([]);
  const [offline, setOffline] = useState(false);
  const togli = (id: number) => setLista((l) => l.filter((x) => x.id !== id));
  useEvidenziaSalvati();
  usePrecarica();
  useRicordaScelte();

  // messaggi a comparsa: al massimo tre, i più recenti
  useEffect(() => {
    const h = (e: Event) => {
      const a = (e as CustomEvent<Avviso>).detail;
      setLista((l) => [...l.filter((x) => !(x.testo === a.testo && !x.annulla)), a].slice(-3));
      setTimeout(() => togli(a.id), a.durata);
    };
    window.addEventListener(EV_AVVISO, h);
    return () => window.removeEventListener(EV_AVVISO, h);
  }, []);

  // connessione
  useEffect(() => {
    const giu = () => setOffline(true);
    const su = () => { setOffline(false); avvisa("Connessione tornata", { tipo: "ok" }); };
    setOffline(!navigator.onLine);
    window.addEventListener("offline", giu); window.addEventListener("online", su);
    return () => { window.removeEventListener("offline", giu); window.removeEventListener("online", su); };
  }, []);

  // lavoro non salvato: avviso del browser chiudendo la scheda, conferma cliccando un link interno
  useEffect(() => {
    const chiudi = (e: BeforeUnloadEvent) => { if (lavoroInCorso()) { e.preventDefault(); e.returnValue = ""; } };
    const clic = (e: MouseEvent) => {
      if (!lavoroInCorso() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
      if (!window.confirm(DOMANDA)) { e.preventDefault(); e.stopPropagation(); return; }
      window.dispatchEvent(new Event("fleet:parti-barra"));
    };
    window.addEventListener("beforeunload", chiudi);
    document.addEventListener("click", clic, true);
    return () => { window.removeEventListener("beforeunload", chiudi); document.removeEventListener("click", clic, true); };
  }, []);

  return (
    <>
      {offline && (
        <div role="alert" className="fixed inset-x-0 top-0 z-[90] bg-[#7a2e0e] px-4 py-2 text-center text-sm font-semibold text-white shadow print:hidden">
          Sei senza connessione: quello che fai non arriva al sito finché torna la rete.
        </div>
      )}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[80] flex flex-col items-center gap-2 px-4 md:bottom-6 print:hidden">
        {lista.map((a) => (
          <div key={a.id} role={a.tipo === "errore" ? "alert" : "status"}
            className={`avviso-entra pointer-events-auto flex max-w-[560px] items-center gap-3 rounded-control px-4 py-3 text-sm text-white shadow-lg ${a.tipo === "errore" ? "bg-[#b42318]" : a.tipo === "ok" ? "bg-[#0f5132]" : "bg-[#1f2937]"}`}>
            <span aria-hidden className="text-base">{a.tipo === "errore" ? "⚠" : a.tipo === "ok" ? "✓" : "ℹ"}</span>
            <span className="flex-1">{a.testo}</span>
            {a.annulla && <button type="button" className="rounded px-2 py-1 font-semibold text-[#9ecbff] underline-offset-2 hover:underline" onClick={() => { a.annulla!(); togli(a.id); }}>Annulla</button>}
            {a.azione && <button type="button" className="rounded bg-white/15 px-2 py-1 font-semibold text-white hover:bg-white/25" onClick={() => { a.azione!.fai(); togli(a.id); }}>{a.azione.etichetta}</button>}
            <button type="button" aria-label="Chiudi" className="px-1 text-white/70 hover:text-white" onClick={() => togli(a.id)}>×</button>
            {a.annulla && <span aria-hidden className="avviso-tempo" style={{ animationDuration: `${a.durata}ms` }} />}
          </div>
        ))}
      </div>
      <TitoloScheda />
    </>
  );
}

/** "(2) …" con gli avvisi personali non letti; "✓ Pronto · …" quando un'elaborazione finisce mentre sei su un'altra scheda. */
function TitoloScheda() {
  const nonLetti = useRef(0);
  const pronto = useRef(false);
  useEffect(() => {
    const PREFISSO = /^(\(\d+\) |✓ Pronto · )+/;
    const applica = () => {
      const base = document.title.replace(PREFISSO, "");
      // una pagina che si salva tra i preferiti con il suo titolo (il preferito del giro sul telefono) lo tiene pulito: il nome del preferito è quello
      if (document.querySelector("[data-titolo-pulito]")) { if (document.title !== base) document.title = base; return; }
      const voluto = `${pronto.current ? "✓ Pronto · " : ""}${nonLetti.current ? `(${nonLetti.current}) ` : ""}${base}`;
      if (document.title !== voluto) document.title = voluto;
    };
    const suNonLetti = (e: Event) => { nonLetti.current = (e as CustomEvent<number>).detail; applica(); };
    const suPronto = () => { if (document.hidden) { pronto.current = true; applica(); notificaComputer(`Pronto: ${document.title.replace(PREFISSO, "").replace(/ — FleetDSP$/, "")}`); } };
    const visibile = () => { if (!document.hidden && pronto.current) { pronto.current = false; applica(); } };
    // Next.js riscrive il titolo a ogni pagina: lo si risistema subito dopo
    const oss = new MutationObserver(applica);
    const titolo = () => document.querySelector("head > title");
    const t = titolo(); if (t) oss.observe(t, { childList: true, characterData: true, subtree: true });
    const testa = new MutationObserver(() => { const n = titolo(); if (n && n !== t) { oss.disconnect(); oss.observe(n, { childList: true, characterData: true, subtree: true }); applica(); } });
    testa.observe(document.head, { childList: true });
    window.addEventListener(EV_NON_LETTI, suNonLetti); window.addEventListener(EV_PRONTO, suPronto); document.addEventListener("visibilitychange", visibile);
    return () => { oss.disconnect(); testa.disconnect(); window.removeEventListener(EV_NON_LETTI, suNonLetti); window.removeEventListener(EV_PRONTO, suPronto); document.removeEventListener("visibilitychange", visibile); };
  }, []);
  return null;
}

/**
 * Riga appena salvata: per 2,5 secondi dopo un messaggio "✓ …" le righe di tabella o di elenco che compaiono o cambiano
 * si colorano un attimo. Se cambiano più di 8 righe insieme (tabella ricaricata da capo) non si colora niente.
 */
function useEvidenziaSalvati() {
  useEffect(() => {
    let fino = 0;
    let coda: Element[] = [];
    let timer: ReturnType<typeof setTimeout> | null = null;
    const suAvviso = (e: Event) => { if ((e as CustomEvent<Avviso>).detail.tipo === "ok") fino = Date.now() + 2500; };
    const oss = new MutationObserver((ms) => {
      if (Date.now() > fino) return;
      for (const m of ms) {
        const nodi = m.type === "characterData" ? [m.target.parentElement] : [...m.addedNodes].map((n) => (n instanceof Element ? n : n.parentElement));
        for (const n of nodi) { const r = n?.closest("tbody tr, ul > li, ol > li"); if (r && !r.closest("[aria-live]") && !coda.includes(r)) coda.push(r); }
      }
      if (timer) return;
      timer = setTimeout(() => {
        if (coda.length && coda.length <= 8) for (const r of coda) { r.classList.remove("appena-salvato"); void (r as HTMLElement).offsetWidth; r.classList.add("appena-salvato"); setTimeout(() => r.classList.remove("appena-salvato"), 1800); }
        coda = []; timer = null;
      }, 250);
    });
    const main = document.querySelector("main");
    if (main) oss.observe(main, { childList: true, subtree: true, characterData: true });
    window.addEventListener(EV_AVVISO, suAvviso);
    return () => { oss.disconnect(); window.removeEventListener(EV_AVVISO, suAvviso); if (timer) clearTimeout(timer); };
  }, []);
}

/**
 * Precaricamento: se il mouse resta 120 ms su un link interno (o il dito lo tocca), la pagina si prepara prima del clic.
 * Ogni indirizzo al massimo una volta al minuto; la copia preparata vale un minuto (next.config.ts, staleTimes).
 */
function usePrecarica() {
  const router = useRouter();
  useEffect(() => {
    const fatti = new Map<string, number>();
    let attesa: ReturnType<typeof setTimeout> | null = null;
    const indirizzo = (t: EventTarget | null) => {
      const a = (t as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download") || a.dataset.noPrecarica !== undefined) return null;
      const u = new URL(a.href, location.href);
      if (u.origin !== location.origin || u.pathname.startsWith("/api/") || /\.[a-z0-9]{2,5}$/i.test(u.pathname)) return null;
      if (u.pathname === location.pathname && u.search === location.search) return null;
      return u.pathname + u.search;
    };
    const prepara = (h: string) => { const t = fatti.get(h); if (t && Date.now() - t < 60000) return; fatti.set(h, Date.now()); router.prefetch(h); };
    const sopra = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; const h = indirizzo(e.target); if (attesa) clearTimeout(attesa); attesa = h ? setTimeout(() => prepara(h), 120) : null; };
    const tocco = (e: TouchEvent) => { const h = indirizzo(e.target); if (h) prepara(h); };
    document.addEventListener("pointerover", sopra, { passive: true });
    document.addEventListener("touchstart", tocco, { passive: true });
    return () => { document.removeEventListener("pointerover", sopra); document.removeEventListener("touchstart", tocco); if (attesa) clearTimeout(attesa); };
  }, [router]);
}

/**
 * Filtri dell'ultima volta, su questo computer: station, DS, vista, stato, cliente, numero di settimane restano sempre;
 * mese, anno e date solo per la giornata (il giorno dopo si riparte dal periodo di default). Si riprendono solo arrivando
 * da un'altra pagina senza filtri nell'indirizzo; se li togli tu nella stessa pagina, il sito li dimentica.
 */
const SEMPRE = ["station", "ds", "vista", "stato", "cliente", "tipo", "n"];
const IN_GIORNATA = ["mese", "anno", "da", "a", "settimana", "giorno"];
const CHIAVE_SCELTE = "fleet:scelte:";
function useRicordaScelte() {
  const percorso = usePathname();
  const ricerca = useSearchParams().toString();
  const router = useRouter();
  const prima = useRef<{ percorso: string; ricerca: string } | null>(null);
  useEffect(() => {
    const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
    const leggi = (): { q: string; giorno: string } | null => { try { return JSON.parse(localStorage.getItem(CHIAVE_SCELTE + percorso) ?? "null"); } catch { return null; } };
    const scrivi = (v: { q: string; giorno: string } | null) => { try { if (v) localStorage.setItem(CHIAVE_SCELTE + percorso, JSON.stringify(v)); else localStorage.removeItem(CHIAVE_SCELTE + percorso); } catch { /* niente memoria: pazienza */ } };
    const da = prima.current;
    prima.current = { percorso, ricerca };
    const q = new URLSearchParams(ricerca);
    const utili = new URLSearchParams([...q].filter(([k]) => SEMPRE.includes(k) || IN_GIORNATA.includes(k)));
    if (utili.toString()) { scrivi({ q: utili.toString(), giorno: oggi }); return; }
    if (q.toString()) return; // altri parametri (per esempio un tour): non si tocca niente
    if (da && da.percorso === percorso) { scrivi(null); return; } // filtri tolti qui: dimenticati
    const salvato = leggi();
    if (!salvato) return;
    const riprendi = new URLSearchParams([...new URLSearchParams(salvato.q)].filter(([k]) => SEMPRE.includes(k) || (IN_GIORNATA.includes(k) && salvato.giorno === oggi)));
    if (!riprendi.toString()) return;
    const descr = [...riprendi].map(([k, v]) => (k === "mese" ? v.split("-").reverse().join("/") : v)).join(", ");
    conAnnulla({ testo: `Filtri dell'ultima volta: ${descr}`, avvisoUscita: false, secondi: 5, esegui: async () => {},
      prima: () => router.replace(`${percorso}?${riprendi}`, { scroll: false }),
      ripristina: () => { scrivi(null); prima.current = null; router.replace(percorso, { scroll: false }); } });
  }, [percorso, ricerca, router]);
}
