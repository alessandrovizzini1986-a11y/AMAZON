import type { Livello } from "@/domain/semafori";

const STILE: Record<Livello, { punto: string; testo: string; nome: string }> = {
  rosso: { punto: "bg-danger", testo: "text-danger", nome: "da sistemare" },
  guarda: { punto: "bg-amber-500", testo: "text-amber-700", nome: "da guardare" },
  ok: { punto: "bg-emerald-500", testo: "text-emerald-700", nome: "a posto" },
  nd: { punto: "bg-slate-300", testo: "text-ink-muted", nome: "dato mancante" },
};
/** Pallino colorato con il suo nome scritto: il colore non è mai l'unica informazione. */
export function PallinoSemaforo({ livello, etichetta }: { livello: Livello; etichetta?: string }) {
  const s = STILE[livello];
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold ${s.testo}`}><span aria-hidden className={`inline-block h-2.5 w-2.5 rounded-full ${s.punto}`} />{etichetta ?? s.nome}</span>;
}
