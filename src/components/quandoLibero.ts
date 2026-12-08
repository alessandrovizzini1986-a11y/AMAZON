/**
 * Esegue `fai` quando il browser ha finito il lavoro più urgente (primo disegno, hydration), al più tardi dopo `entro` ms.
 * Serve ai componenti comuni (addobbi, bordi delle tabelle, elenco dei file) per non allungare l'apertura della pagina
 * sui telefoni lenti. Restituisce la funzione che annulla.
 */
export function quandoLibero(fai: () => void, entro = 1000): () => void {
  if (typeof window === "undefined") return () => {};
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
  if (typeof w.requestIdleCallback === "function") {
    const id = w.requestIdleCallback(fai, { timeout: entro });
    return () => w.cancelIdleCallback?.(id);
  }
  const t = setTimeout(fai, Math.min(entro, 200));
  return () => clearTimeout(t);
}
