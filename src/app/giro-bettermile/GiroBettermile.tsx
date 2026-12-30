"use client";
import { useEffect, useRef, useState } from "react";
import { PORTALE_BM, VERSIONE_API_BM, type MessaggioBm, type RichiestaBm, type RispostaBm } from "@/domain/gls/bettermile";
import { erroreSalvando } from "@/lib/erroreClient";
import { chiudiGiornoBm, salvaGiriBm, salvaOggiBm } from "./actions";
import { leggiGiornoBm, leggiOggiBm, type MotivoFermo } from "./giro";
import { fraseFine, fraseGiorno, fraseLive, fraseOggi } from "./sintesi";

type Riga = { testo: string; ok: boolean };
/** Il lettore aspetta 30 secondi, riprova una volta e può avere altre letture davanti: oltre, è la pagina che non c'è più. */
const ATTESA_MS = 120_000;

/** Un salvataggio che non riesce si riprova: rimandare gli stessi giri non li raddoppia. */
async function riprova<T extends object>(f: () => Promise<T>): Promise<T | { errore: string }> {
  for (let t = 1; ; t++) try { return await f(); } catch (e) { if (t === 3) return { errore: erroreSalvando(e) }; await new Promise((r) => setTimeout(r, 2000 * t)); }
}

export function GiroBettermile({ oggi, giorni, fatti, alMassimo }: { oggi: string; giorni: string[]; fatti: Record<string, number[]>; alMassimo: number }) {
  const [righe, setRighe] = useState<Riga[]>([]), [ora, setOra] = useState("Parlo con la pagina di Bettermile…"), [fine, setFine] = useState<{ testo: string; ok: boolean } | null>(null), [fermando, setFermando] = useState(false);
  const partito = useRef(false), basta = useRef(false);

  // l'app Android non legge la pagina: sa com'è andata dall'ancora dell'indirizzo
  useEffect(() => { if (fine) console.info(`[giro] ${fine.testo}`); if (fine && new URLSearchParams(window.location.search).get("app") === "1") try { window.history.replaceState(null, "", `#${fine.ok ? "fine" : "fermato"}`); } catch { /* resta com'è */ } }, [fine]);

  useEffect(() => {
    if (partito.current) return;
    partito.current = true;
    const log = (testo: string, ok: boolean) => { if (testo) console.info(`[giro] ${testo}`); if (testo) setRighe((x) => [...x, { testo, ok }]); };
    const portale = window.opener as Window | null;
    if (!portale) { setFine({ ok: false, testo: "Questa finestra si apre dal preferito «FleetDSP – Giri GLS», premuto sulla pagina di Bettermile." }); return; }
    const attesa = new Map<number, (m: RispostaBm) => void>();
    let id = 0, versione = 0;
    const ascolta = (ev: MessageEvent) => {
      if (ev.origin !== PORTALE_BM || ev.source !== portale) return;
      const m = ev.data as MessaggioBm;
      if (m?.tipo === "ciao") versione = Number(m.versione) || 0;
      if (m?.tipo === "risposta") { attesa.get(m.id)?.(m); attesa.delete(m.id); }
    };
    window.addEventListener("message", ascolta);
    const leggi = (r: RichiestaBm) => new Promise<RispostaBm>((ok) => {
      const n = ++id, t = setTimeout(() => { attesa.delete(n); ok({ tipo: "risposta", id: n, status: 0 }); }, ATTESA_MS);
      attesa.set(n, (m) => { clearTimeout(t); ok(m); });
      portale.postMessage({ tipo: "chiama", id: n, ...r }, PORTALE_BM);
    });
    const d = { leggi, dice: (x: string) => { console.info(`[giro] ${x}`); setOra(x); }, basta: () => basta.current, insieme: 1 };
    void (async () => {
      for (let i = 0; i < 20 && !versione; i++) { portale.postMessage({ tipo: "ciao" }, PORTALE_BM); await new Promise((r) => setTimeout(r, 300)); }
      if (!versione) { setFine({ ok: false, testo: "La pagina di Bettermile non risponde. Torna lì e premi di nuovo il preferito." }); return; }
      const app = new URLSearchParams(window.location.search).get("app") === "1", veloce = versione >= VERSIONE_API_BM;
      if (veloce) d.insieme = 2;
      else log(app ? "Questa app legge ancora un giro per volta, piano. Ce n'è una più nuova." : "Questo preferito è quello lento. Prendi quello nuovo in GLS → Carica i file GLS.", false);
      let okOggi = false, fermo: MotivoFermo | null = null, chiusi = 0;
      const e = await leggiOggiBm(oggi, d);
      if ("fermo" in e) fermo = e.fermo;
      else if (e.ok) {
        const s = await riprova(() => salvaOggiBm({ giorno: oggi, righe: e.righe }));
        if ("errore" in s) log(`Oggi: non salvato, ${s.errore}.`, false); else { okOggi = true; log(fraseLive(s.live), true); }
      }
      log(fraseOggi(e), false);
      for (const giorno of giorni.slice(0, veloce || !app ? alMassimo : 1)) {
        if (fermo || basta.current) break;
        const x = await leggiGiornoBm(giorno, new Set(fatti[giorno] ?? []), { ...d, salva: (giri) => riprova(() => salvaGiriBm({ giorno, giri })) });
        if ("fermo" in x) { fermo = x.fermo; log(fraseGiorno(x), false); break; }
        if (basta.current && x.stato === "letto" && x.letti < x.attesi) { log(fraseGiorno(x), true); break; }
        if (x.stato === "letto" || x.stato === "vuoto") {
          const c = await riprova(() => chiudiGiornoBm({ giorno, attesi: x.stato === "letto" ? x.attesi : 0 }));
          if ("errore" in c) { log(`${fraseGiorno(x)} Il sito non l'ha segnato: lo rifaccio la prossima volta.`, false); continue; }
          chiusi++;
        } else if (x.stato === "sparito") chiusi++;
        log(fraseGiorno(x), x.stato !== "errore");
      }
      portale.postMessage({ tipo: "fine" }, PORTALE_BM);
      setFine(fraseFine({ oggi: okOggi, fermo, restano: Math.max(0, giorni.length - chiusi), basta: basta.current }));
    })();
    return () => window.removeEventListener("message", ascolta);
    // parte una volta sola, all'apertura della finestra
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex flex-col gap-3">
      {!!giorni.length && <p className="text-sm text-ink-muted">Prima i numeri di oggi. Poi i giorni passati che mancano: {giorni.length}. {alMassimo < giorni.length ? `Dal telefono ne leggo ${alMassimo} per volta.` : "Ogni giorno richiede circa mezzo minuto: puoi fermarti quando vuoi, riprendo da lì."}</p>}
      <ul className="flex flex-col gap-1 text-sm" aria-live="polite">
        {righe.map((r, i) => <li key={i} className={r.ok ? "text-ok" : "text-warn"}>{r.ok ? "✓ " : ""}{r.testo}</li>)}
      </ul>
      {!fine && <div className="flex flex-wrap items-center gap-3"><p className="text-sm font-semibold" role="status">{fermando ? "Mi fermo appena finito questo giro…" : ora}</p><button type="button" className="btn-secondary" disabled={fermando} onClick={() => { basta.current = true; setFermando(true); }}>Basta così</button></div>}
      {fine && <div className={`rounded-control px-4 py-3 text-sm ${fine.ok ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn"}`} role="status"><p className="font-semibold">{fine.testo}</p></div>}
    </div>
  );
}
