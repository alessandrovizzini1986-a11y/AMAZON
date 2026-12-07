/** Mentre la pagina si prepara: il menu resta dov'è e al posto del contenuto c'è una traccia, così il tocco ha subito una risposta. */
export default function Caricamento() {
  return (
    <div className="flex animate-pulse flex-col gap-5" role="status" aria-live="polite">
      <span className="sr-only">Sto caricando la pagina…</span>
      <div className="h-4 w-40 rounded bg-slate-200" />
      <div className="h-9 w-2/3 max-w-xl rounded bg-slate-200" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-24 rounded-xl bg-slate-200/70" />)}</div>
      <div className="h-72 rounded-xl bg-slate-200/60" />
    </div>
  );
}
