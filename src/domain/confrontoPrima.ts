/**
 * Confronto con il caricamento di prima, mostrato prima di salvare (prompt «sito intelligente», fase 5): per ogni voce
 * (station, cliente, categoria…) il valore di prima, quello del file nuovo e lo scostamento. Si evidenziano le voci che
 * cambiano più della soglia (10%, confermata dal titolare il 15/12/2026), quelle nuove e quelle sparite. Regole pure: niente si salva da qui.
 */
export type RigaConfronto = { voce: string; prima: number | null; adesso: number | null };
export type Esito = RigaConfronto & { delta: number | null; pct: number | null; segnale: "nuova" | "sparita" | "oltre" | "ok" };

export const SOGLIA_CONFRONTO = 0.1;

export function confronta(righe: RigaConfronto[], soglia = SOGLIA_CONFRONTO): Esito[] {
  return righe.map((r) => {
    if (r.prima === null || r.prima === 0) return { ...r, delta: null, pct: null, segnale: r.adesso ? "nuova" : "ok" };
    if (r.adesso === null || r.adesso === 0) return { ...r, delta: -r.prima, pct: -1, segnale: "sparita" };
    const delta = r.adesso - r.prima, pct = delta / Math.abs(r.prima);
    return { ...r, delta, pct, segnale: Math.abs(pct) > soglia ? "oltre" : "ok" };
  });
}

/** La frase in testa: «3 voci su 8 cambiano più del 10% rispetto a …» oppure «in linea con …». */
export function fraseConfronto(es: Esito[], rispetto: string, soglia = SOGLIA_CONFRONTO): string {
  const d = es.filter((e) => e.segnale !== "ok");
  if (!d.length) return `In linea con ${rispetto}: nessuna voce cambia più del ${Math.round(soglia * 100)}%.`;
  const parti = [
    es.filter((e) => e.segnale === "oltre").length ? `${es.filter((e) => e.segnale === "oltre").length} cambiano più del ${Math.round(soglia * 100)}%` : "",
    es.filter((e) => e.segnale === "nuova").length ? `${es.filter((e) => e.segnale === "nuova").length} nuove` : "",
    es.filter((e) => e.segnale === "sparita").length ? `${es.filter((e) => e.segnale === "sparita").length} sparite` : "",
  ].filter(Boolean);
  return `Rispetto a ${rispetto}, su ${es.length} voci: ${parti.join(", ")}. Controlla le righe evidenziate prima di salvare.`;
}
