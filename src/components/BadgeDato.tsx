import { ETICHETTA_STATO, type InfoDato } from "@/domain/statoDato";

const CLASSE = { definitivo: "badge-ok", parziale: "badge-warn", stima: "badge-info", mancante: "badge-danger" } as const;

/**
 * Badge accanto a un numero importante: stato (definitivo, parziale, stima, manca), periodo e, passandoci sopra, la fonte.
 * Regola in src/domain/statoDato.ts (review del 15/12/2026).
 */
export function BadgeDato({ info, className = "" }: { info: InfoDato; className?: string }) {
  const testo = [ETICHETTA_STATO[info.stato], info.periodo].filter(Boolean).join(" · ");
  const titolo = [info.periodo && `Periodo: ${info.periodo}`, info.fonte && `Fonte: ${info.fonte}`, info.nota].filter(Boolean).join(" — ");
  return <span className={`${CLASSE[info.stato]} max-w-full whitespace-normal align-middle font-normal leading-snug ${className}`} title={titolo || undefined} aria-label={titolo ? `${testo}. ${titolo}` : testo}>{testo}</span>;
}
