import Link from "next/link";
import { fraseAnnoPrima } from "@/domain/annoDaAprire";

/** «Nel 2027 non c'è ancora un mese completo: questi sono i numeri del 2026.» Niente, se la pagina mostra l'anno di oggi. */
export function AnnoPrima({ vuoto, anno, href, manca, className = "" }: { vuoto: string | null; anno: string; href: string; manca?: string; className?: string }) {
  if (!vuoto) return null;
  return <p className={`rounded-control bg-surface-sunken px-4 py-2.5 text-sm ${className}`}>{fraseAnnoPrima(vuoto, anno, manca)} <Link className="underline" href={href}>Vedi il {vuoto}</Link></p>;
}
