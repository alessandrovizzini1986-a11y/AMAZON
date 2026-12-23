import Link from "next/link";
import type { PassoSotto } from "@/domain/percorsi/percorso";

/** Sotto l'esito di un lavoro finito, il passo dopo: stesse parole e stesso indirizzo del percorso in testa (`PASSO`). */
export function PassoDopo({ quando = "Il passo dopo", passo }: { quando?: string; passo: PassoSotto }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
      <span className="text-ink-muted">{quando}:</span>
      <Link href={passo.href} className="btn-secondary px-3 py-1.5 text-sm">{passo.titolo} <span aria-hidden>→</span></Link>
    </p>
  );
}
