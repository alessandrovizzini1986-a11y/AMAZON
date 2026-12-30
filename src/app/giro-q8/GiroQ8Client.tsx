"use client";
import { useEffect, useRef, useState } from "react";
import type { Carta } from "@/domain/telepass/anagrafiche";
import { elaboraQ8, type EsitoQ8 } from "@/domain/telepass/q8";
import { partiDaInviare, transazioniDaEsito } from "@/domain/carburante/q8Righe";
import { PAGINA_CARTE_Q8, PORTALE_Q8, VERSIONE_PREFERITO_Q8, type MessaggioQ8, type Periodo, type RichiestaQ8, type RispostaQ8 } from "@/domain/q8/giro";
import { leggiFile } from "@/lib/telepass/riconosci";
import { erroreSalvando } from "@/lib/erroreClient";
import { meseScritto } from "@/lib/mesi";
import { salvaQ8Run, salvaTransazioniQ8, type EsitoParteQ8 } from "@/app/(app)/carburante-telepass/actions";
import { carteDaExport, carteDaTesto, fraseCarte, ritrattoFile } from "@/domain/q8/carte";
import { Q8 } from "@/domain/q8/giro";
import { workbookToGrids } from "@/lib/presenze/excelGrid";
import { aggiornaCarteDaQ8 } from "./actions";
import { giroQ8, type EsitoMese, type FileQ8 } from "./giro";
import { fraseFine, fraseMese, PERCHE_FERMO } from "./sintesi";

type Riga = { testo: string; tipo: "ok" | "errore" | "info" };
type Aperto = FileQ8 & { esito: EsitoQ8; nome: string; hash: string };
/** Secondi di attesa di una risposta dalla pagina di Q8 prima di dire che non risponde. */
const ATTESA_MS = 120_000;

/** Salva un mese come fa «Carburante Q8 del mese»: prima il riepilogo, poi i rifornimenti a parti (l'ultima toglie quelli che nel file non ci sono più). */
async function salvaMese(a: Aperto): Promise<{ nuovi: number; tolti: number } | { errore: string }> {
  const e = a.esito;
  try {
    const r = await salvaQ8Run({
      nomeFile: a.nome, hash: a.hash, anno: e.anno, mese: e.mese, righeExport: e.righeExport, tenute: e.tenute,
      scartate: e.scartate.reduce((s, x) => s + x.n, 0), nonCensite: e.nonCensite.length, perIdentificativo: e.perIdentificativo.length,
      totale: e.totale, totali: e.totali, anomalie: e.anomalie.map((x) => ({ ...x })),
    });
    if ("errore" in r) return r;
    const { parti, chiavi } = partiDaInviare(transazioniDaEsito(e), 1000, 800_000);
    const caricamento = crypto.randomUUID();
    let nuovi = 0, tolti = 0;
    for (let parte = 0; parte < parti.length; parte++) {
      const ultima = parte === parti.length - 1;
      // una parte che non va si riprova: le righe già arrivate non si raddoppiano
      let p: EsitoParteQ8 = { errore: "" };
      for (let t = 0; t < 3 && "errore" in p; t++) {
        try { p = await salvaTransazioniQ8({ caricamento, nomeFile: a.nome, hash: a.hash, anno: e.anno, mese: e.mese, parte, totaleParti: parti.length, righe: parti[parte], inseriteFinora: nuovi, ...(ultima ? { chiaviFile: chiavi } : {}) }); }
        catch (x) { p = { errore: erroreSalvando(x) }; }
      }
      if ("errore" in p) return { errore: `i rifornimenti si sono fermati a metà (${p.errore}). Quelli di prima restano: premi di nuovo il preferito.` };
      nuovi += p.inserite; if (ultima) tolti = p.tolte ?? 0;
    }
    return { nuovi, tolti };
  } catch (x) { return { errore: erroreSalvando(x) }; }
}

export function GiroQ8Client({ periodi, censimento: censimentoIniziale, prima, puoCarte }: { periodi: Periodo[]; censimento: Carta[]; /** può cambiare l'elenco delle fuel card */ puoCarte: boolean; prima: Record<string, { rifornimenti: number; ultimo: string | null }> | null }) {
  const [righe, setRighe] = useState<Riga[]>([]);
  const [fine, setFine] = useState<{ testo: string; ok: boolean } | null>(null);
  const partito = useRef(false);
  // l'app Android scrive queste righe nel suo diario
  const log = (testo: string, tipo: Riga["tipo"] = "info") => { console.info(`[giro] ${testo}`); setRighe((x) => [...x.slice(-30), { testo, tipo }]); };

  // l'app Android non legge la pagina: sa com'è andata dall'ancora dell'indirizzo, come per il giro di Amazon
  useEffect(() => {
    if (fine && new URLSearchParams(window.location.search).get("app") === "1") try { window.history.replaceState(null, "", `#${fine.ok ? "fine" : "fermato"}`); } catch { /* resta com'è */ }
  }, [fine]);

  useEffect(() => {
    if (partito.current) return;
    partito.current = true;
    const portale = window.opener as Window | null;
    if (!portale) { setFine({ ok: false, testo: "Questa finestra si apre dal preferito «FleetDSP – Gasolio Q8», premuto sulla pagina del portale delle carte Q8." }); return; }
    if (!prima) { setFine({ ok: false, testo: "Non riesco a leggere i rifornimenti già salvati: non parto, per non togliere niente. Premi di nuovo il preferito tra poco." }); return; }
    let censimento = censimentoIniziale;
    if (!censimento.length && !puoCarte) { setFine({ ok: false, testo: "L'elenco delle fuel card è vuoto: senza, non so di quale station è ogni rifornimento. Caricalo in Fuel card e Telepass." }); return; }
    const attesa = new Map<number, (m: RispostaQ8) => void>();
    let id = 0, versione = 0;
    const ascolta = (ev: MessageEvent) => {
      if (ev.origin !== PORTALE_Q8 || ev.source !== portale) return;
      const m = ev.data as MessaggioQ8;
      if (m?.tipo === "ciao") versione = Number(m.versione) || 0;
      if (m?.tipo === "risposta") { attesa.get(m.id)?.(m); attesa.delete(m.id); }
    };
    window.addEventListener("message", ascolta);
    const leggi = (r: RichiestaQ8) => new Promise<RispostaQ8>((ok) => {
      const n = ++id;
      const t = setTimeout(() => { attesa.delete(n); ok({ tipo: "risposta", id: n, status: 0 }); }, ATTESA_MS);
      attesa.set(n, (m) => { clearTimeout(t); ok(m); });
      portale.postMessage({ tipo: "chiama", id: n, ...r }, PORTALE_Q8);
    });
    const apri = async (buf: ArrayBuffer, nome: string): Promise<Aperto> => {
      const f = await leggiFile(new File([buf], nome));
      if (f.tipo !== "Q8") throw new Error("il file del portale non è un export dei rifornimenti");
      const esito = elaboraQ8(f.sheets, censimento);
      return { esito, nome, hash: f.hash, anno: esito.anno, mese: esito.mese, righeExport: esito.righeExport, tenute: esito.tenute, totale: esito.totale, giorni: transazioniDaEsito(esito).map((t) => t.giorno) };
    };
    (async () => {
      for (let i = 0; i < 20 && !versione; i++) { portale.postMessage({ tipo: "ciao" }, PORTALE_Q8); await new Promise((r) => setTimeout(r, 300)); }
      if (!versione) { setFine({ ok: false, testo: "La pagina di Q8 non risponde. Torna sul portale delle carte Q8 e premi di nuovo il preferito." }); return; }
      if (versione < VERSIONE_PREFERITO_Q8) log("Il preferito è di una versione vecchia: rifallo dalla pagina «Carburante Q8 del mese».", "errore");
      // prima le carte: una carta nuova deve avere la sua station quando arrivano i suoi rifornimenti
      if (puoCarte) {
        log("Leggo l'elenco delle carte…");
        // l'Excel; se il portale non lo dà come Excel si prova a leggerlo come testo, e poi il CSV
        let letto: ReturnType<typeof carteDaExport> = null, perche = "", vuoti = 0;
        try {
          // l'export dà l'ultima ricerca della sessione: prima va aperta la pagina delle carte (dal preferito 3)
          if (versione >= 3) await leggi({ percorso: PAGINA_CARTE_Q8, formato: "pagina" });
          for (const percorso of [Q8.carte, Q8.carteCsv]) {
            const r = await leggi({ percorso, formato: "file" });
            if (r.blocco) { portale.postMessage({ tipo: "fine" }, PORTALE_Q8); setFine({ ok: false, testo: PERCHE_FERMO[r.blocco] }); return; }
            try { if (r.file) letto = carteDaExport(await workbookToGrids(r.file)); } catch { /* non è un Excel che so aprire */ }
            const bytes = r.altro ?? (letto ? undefined : r.file);
            if (!letto && bytes) letto = carteDaTesto(new TextDecoder("utf-8").decode(bytes));
            if (letto) break;
            if (bytes?.byteLength === 0) vuoti++;
            perche += `${perche ? "; " : ""}${percorso.endsWith("csv") ? "CSV" : "Excel"}: ${bytes ? ritrattoFile(bytes, r.contenuto) : r.errore ?? (r.status ? "nessun file" : "nessuna risposta")}`;
            if (versione < 2) break;
          }
          if (!letto && vuoti) log("Carte: Q8 ha dato un elenco vuoto. Sul portale apri «Carte → Le tue carte», aspetta l'elenco e premi lì il preferito. Vado avanti con i rifornimenti.", "errore");
          else if (!letto) log(`Carte: non lette (${perche}). Vado avanti con i rifornimenti.`, "errore");
          else {
            const c = await aggiornaCarteDaQ8({ righe: letto.carte });
            if ("errore" in c) log(`Carte: ${c.errore}. Vado avanti con i rifornimenti.`, "errore");
            else { censimento = c.censimento as Carta[]; log(fraseCarte(c), "ok"); }
          }
        } catch (x) { log(`Carte: non aggiornate (${erroreSalvando(x)}). Vado avanti con i rifornimenti.`, "errore"); }
      }
      if (!censimento.length) { portale.postMessage({ tipo: "fine" }, PORTALE_Q8); setFine({ ok: false, testo: "L'elenco delle fuel card è vuoto: senza, non so di quale station è ogni rifornimento. Caricalo in Fuel card e Telepass." }); return; }
      let esiti: EsitoMese[] = [];
      try {
        esiti = await giroQ8<Aperto>(periodi, {
          leggi, apri, salva: salvaMese, dice: (t) => log(t),
          tenutePrima: (a, m) => prima[`${a}-${String(m).padStart(2, "0")}`]?.rifornimenti ?? null,
        });
      } catch (x) { log(erroreSalvando(x), "errore"); }
      portale.postMessage({ tipo: "fine" }, PORTALE_Q8);
      for (const e of esiti) log(fraseMese(e, prima[`${e.periodo.anno}-${String(e.periodo.mese).padStart(2, "0")}`] ?? null), e.stato === "salvato" ? "ok" : "errore");
      const fermo = esiti.find((e) => e.stato === "fermo");
      setFine(fermo && fermo.stato === "fermo" ? { ok: false, testo: PERCHE_FERMO[fermo.blocco] } : fraseFine(esiti, periodi.length));
    })();
    return () => window.removeEventListener("message", ascolta);
    // parte una volta sola, all'apertura della finestra
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-muted">Oggi leggo: {periodi.map((p) => `${meseScritto(`${p.anno}-${String(p.mese).padStart(2, "0")}`)}${p.intero ? " (tutto)" : `, fino al ${p.al.slice(0, 5)}`}`).join(" e ")}.</p>
      <ul className="flex flex-col gap-1 text-sm" aria-live="polite">
        {righe.map((r, i) => <li key={i} className={r.tipo === "ok" ? "text-ok" : r.tipo === "errore" ? "text-warn" : "text-ink-muted"}>{r.tipo === "ok" ? "✓ " : ""}{r.testo}</li>)}
      </ul>
      {!fine && <p className="text-sm font-semibold" role="status">Sto lavorando: non chiudere le due finestre…</p>}
      {fine && (
        <div className={`rounded-control px-4 py-3 text-sm ${fine.ok ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn"}`} role="status">
          <p className="font-semibold">{fine.testo}</p>
          {fine.ok && <p className="mt-2 flex flex-wrap gap-3"><a className="font-semibold underline" href="/carburante-telepass/tessere" target="_blank" rel="noreferrer">Tessere da controllare →</a><a className="font-semibold underline" href="/carburante-telepass/q8" target="_blank" rel="noreferrer">Gasolio del mese →</a></p>}
        </div>
      )}
    </div>
  );
}
