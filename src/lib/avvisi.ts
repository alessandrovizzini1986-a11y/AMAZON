"use client";
/**
 * Piccole cose dell'interfaccia condivise da tutte le pagine, senza librerie:
 * - avvisa(): messaggio a comparsa in basso ("Salvato ✓"), che sparisce da solo;
 * - conAnnulla(): l'azione parte dopo qualche secondo e intanto si può annullare (al posto di "Sei sicuro?");
 * - segnaLavoro(): c'è un lavoro non salvato, quindi chi esce dalla pagina riceve un avviso;
 * - segnalaPronto(): un'elaborazione è finita, il titolo della scheda lo dice se sei su un'altra scheda.
 * Li mostra components/Interfaccia.tsx.
 */
export type TipoAvviso = "ok" | "errore" | "info";
export type Avviso = { id: number; testo: string; tipo: TipoAvviso; durata: number; annulla?: () => void };
export const EV_AVVISO = "fleet:avviso";
export const EV_PRONTO = "fleet:pronto";
export const EV_NON_LETTI = "fleet:non-letti";

let prossimo = 1;
const manda = (a: Avviso) => { if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<Avviso>(EV_AVVISO, { detail: a })); };

/** Messaggio a comparsa. Gli errori restano più a lungo. */
export function avvisa(testo: string, opz: { tipo?: TipoAvviso; secondi?: number } = {}) {
  const tipo = opz.tipo ?? "ok";
  manda({ id: prossimo++, testo, tipo, durata: (opz.secondi ?? (tipo === "errore" ? 8 : 3.5)) * 1000 });
}

/**
 * Azione con "Annulla": `prima` la mostra subito come fatta (per esempio nasconde la riga), `esegui` parte
 * dopo `secondi`; con Annulla si chiama `ripristina` e l'azione non parte. Se l'azione fallisce si ripristina e si avvisa.
 */
export function conAnnulla(o: { testo: string; esegui: () => Promise<unknown>; prima?: () => void; ripristina?: () => void; dopo?: () => void; secondi?: number; avvisoUscita?: boolean }) {
  const ms = (o.secondi ?? 6) * 1000;
  // un'eliminazione in attesa conta come lavoro non salvato: chiudendo la scheda in quei secondi il browser avvisa
  const uscita = o.avvisoUscita ?? true;
  const segna = (d: number) => { if (uscita) segnaLavoro(d); };
  o.prima?.();
  segna(1);
  let chiuso = false;
  const t = setTimeout(async () => {
    chiuso = true; segna(-1);
    try { await o.esegui(); o.dopo?.(); } catch (e) { o.ripristina?.(); avvisa(`Non riuscito: ${e instanceof Error ? e.message : String(e)}`, { tipo: "errore" }); }
  }, ms);
  manda({ id: prossimo++, testo: o.testo, tipo: "info", durata: ms, annulla: () => { if (chiuso) return; chiuso = true; clearTimeout(t); segna(-1); o.ripristina?.(); avvisa("Annullato", { tipo: "info", secondi: 2 }); } });
}

let lavori = 0;
/** +1 quando inizia un lavoro da non perdere, -1 quando finisce o è salvato. */
export function segnaLavoro(d: number) { lavori = Math.max(0, lavori + d); }
export const lavoroInCorso = () => lavori > 0;

/** Elaborazione finita: se sei su un'altra scheda, il titolo diventa "✓ Pronto · …" finché torni. */
export function segnalaPronto() { if (typeof window !== "undefined") window.dispatchEvent(new Event(EV_PRONTO)); }

/** Nasconde la riga (o la scheda) che contiene l'elemento e restituisce la funzione che la rimette. */
export function nascondi(el: Element | null | undefined, cosa = "tr, li, article, section"): () => void {
  const r = el?.closest(cosa) as HTMLElement | null;
  if (!r) return () => {};
  const prima = r.style.display;
  r.style.display = "none";
  return () => { r.style.display = prima; };
}
