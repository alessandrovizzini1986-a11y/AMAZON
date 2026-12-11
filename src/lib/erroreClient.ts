/** Manda al registro un errore del browser (api/errore-client). Non fa mai fallire chi lo chiama. */
export function segnalaErrore(dove: string, e: unknown, digest?: string) {
  try {
    const err = e instanceof Error ? e : new Error(String(e));
    void fetch("/api/errore-client", {
      method: "POST", headers: { "content-type": "application/json" }, keepalive: true,
      body: JSON.stringify({ dove, messaggio: err.message, stack: err.stack?.split("\n").slice(0, 12).join("\n"), url: location.pathname, digest }),
    }).catch(() => null);
  } catch { /* niente */ }
}

/**
 * Errore da versione vecchia: il telefono aveva una pagina di prima dell'ultima pubblicazione e cerca pezzi di
 * programma che non ci sono più. Si ricarica la pagina una volta (non di più: niente giri infiniti).
 */
export function ricaricaSeVersioneVecchia(e: unknown): boolean {
  const m = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  if (!/ChunkLoadError|Loading chunk|Loading CSS chunk|dynamically imported module|Importing a module script failed|Failed to load module script/i.test(m)) return false;
  try {
    if (sessionStorage.getItem("ricaricata-per-versione")) return false;
    sessionStorage.setItem("ricaricata-per-versione", "1");
  } catch { return false; }
  location.reload();
  return true;
}
