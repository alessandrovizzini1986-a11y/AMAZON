import Link from "next/link";
import { scrittaSopra } from "./navModel";
import { ConSigle } from "./Sigle";

export function PageHeader({
  pagina,
  poi,
  title,
  // la voce non si ripete se è già il titolo: «Soldi» sopra «Quanto ci resta», non «Soldi · Quanto ci resta»
  eyebrow = pagina ? scrittaSopra(pagina, poi)?.split(" · ").filter((x) => x !== title).join(" · ") || undefined : undefined,
  subtitle,
  action,
  backHref,
  backLabel = "Indietro",
}: {
  /** Indirizzo della pagina: la scritta piccola sopra il titolo è «Gruppo · voce» presa dal menu, così resta uguale al menu. */
  pagina?: string;
  /** Con `pagina`: un dato in più dopo la voce (station, passo). */
  poi?: string;
  /** La stessa scritta, a mano: solo dove porta un dato (cedolino, lezione) o dove il menu è un altro (operations). */
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  /** Se presente, mostra un link "← backLabel" sopra il titolo — serve soprattutto
   *  nelle pagine di dettaglio raggiunte da una riga di tabella, dove su mobile
   *  non c'è un modo ovvio per tornare all'elenco (la bottom nav non ha "indietro"). */
  backHref?: string;
  backLabel?: string;
}) {
  // in una pagina che è una colonna (`flex-col`) lo spazio sotto il titolo lo dà già la colonna: qui si sommava, e la risposta scendeva
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4 [.flex-col>&]:mb-0">
      <div>
        {backHref && (
          <Link href={backHref} className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
            ← {backLabel}
          </Link>
        )}
        {eyebrow && (
          <div className="text-[13px] font-semibold uppercase tracking-[0.08em] text-ink-muted">{eyebrow}</div>
        )}
        <h1 className={`text-[26px] font-bold tracking-[-0.02em] md:text-[34px] ${eyebrow ? "mt-1.5" : ""}`}>{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-sm text-ink-muted"><ConSigle testo={subtitle} /></p>}
      </div>
      {action}
    </div>
  );
}

const KPI_ACCENT: Record<"neutral" | "ok" | "warn" | "danger", string> = {
  neutral: "bg-line",
  ok: "bg-ok",
  warn: "bg-warn",
  danger: "bg-danger",
};

/**
 * KPI dive-deep: ogni numero è cliccabile e porta al dettaglio filtrato.
 * `source` dichiara da dove viene il dato (tabella/filtro/data) — tracciabilità.
 */
export function KpiCard({
  label,
  value,
  href,
  tone = "neutral",
  source,
}: {
  label: string;
  value: string | number;
  href: string;
  tone?: "neutral" | "ok" | "warn" | "danger";
  source: string;
}) {
  const toneClass = {
    neutral: "text-ink",
    ok: "text-ok",
    warn: "text-warn",
    danger: "text-danger",
  }[tone];
  return (
    <Link
      href={href}
      className="card group relative block overflow-hidden p-4 pl-5 transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-lift"
      title={`Fonte: ${source}`}
    >
      <span aria-hidden className={`absolute inset-y-0 left-0 w-1 ${KPI_ACCENT[tone]}`} />
      <div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</div>
      <div className={`mt-1 text-2xl font-bold tabular-nums tracking-tight md:text-3xl ${toneClass}`}>{value}</div>
      <div className="mt-2 truncate text-xs text-ink-muted transition-colors group-hover:text-brand">
        {source} →
      </div>
    </Link>
  );
}

export function StatusBadge({ tone, children }: { tone: "ok" | "warn" | "danger" | "info" | "neutral"; children: React.ReactNode }) {
  const cls = {
    ok: "badge-ok",
    warn: "badge-warn",
    danger: "badge-danger",
    info: "badge-info",
    neutral: "badge-neutral",
  }[tone];
  return (
    <span className={cls}>
      <span aria-hidden className="badge-dot" />
      {children}
    </span>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="card flex flex-col items-center gap-3 p-12 text-center">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-8 w-8 text-ink-faint"
        aria-hidden="true"
      >
        <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
      </svg>
      <p className="max-w-md text-sm text-ink-muted">{message}</p>
    </div>
  );
}

/** Nota di tracciabilità sotto tabelle/grafici: fonte, filtro, data estrazione. */
export function SourceNote({ children }: { children: React.ReactNode }) {
  return <p className="mt-2 text-xs leading-relaxed text-ink-muted">Fonte dati: {children}</p>;
}
