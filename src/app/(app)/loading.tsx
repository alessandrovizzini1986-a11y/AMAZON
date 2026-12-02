/**
 * Schermata di attesa mostrata subito dopo un clic, mentre il server prepara la pagina:
 * il menu resta, al posto del contenuto compaiono dei riquadri grigi. Senza questo file il clic
 * non dava nessun segno finché la pagina non era pronta.
 */
export default function Caricamento() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Caricamento della pagina…</span>
      <div className="flex flex-col gap-3" aria-hidden>
        <div className="h-3 w-28 animate-pulse rounded bg-line" />
        <div className="h-8 w-2/3 max-w-[420px] animate-pulse rounded bg-line" />
        <div className="h-4 w-full max-w-[640px] animate-pulse rounded bg-line/70" />
      </div>
      <div className="grid gap-3 md:grid-cols-2" aria-hidden>
        {[0, 1, 2, 3].map((i) => <div key={i} className="card h-28 animate-pulse bg-surface" />)}
      </div>
      <div className="card h-64 animate-pulse bg-surface" aria-hidden />
    </div>
  );
}
