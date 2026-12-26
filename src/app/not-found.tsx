import Link from "next/link";

export const metadata = { title: "Pagina non trovata — FleetDSP" };

/** Indirizzo sbagliato o cosa che non c'è più: prima usciva la pagina inglese di Next. */
export default function NonTrovata() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <div className="card max-w-md p-8 text-center">
        <h1 className="mb-2 text-lg font-bold">Questa pagina non c&apos;è</h1>
        <p className="mb-6 text-sm text-ink-muted">L&apos;indirizzo è sbagliato, oppure quello che cercavi non c&apos;è più. Torna all&apos;inizio e cercalo con la lente in alto.</p>
        <Link href="/" className="btn-primary">Torna alla prima pagina</Link>
      </div>
    </div>
  );
}
