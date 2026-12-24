import Link from "next/link";
import type { TipoPeriodo } from "@/lib/costo-pacco/periods";

/** Schede del Costo per pacco: Driver e Collegamento solo per il super admin (nomi dei driver). I dati arrivano da Dati Amazon. */
export function SchedeCpp({ attiva, user }: { attiva: string; user: { superAdmin?: boolean; fuoriMenu?: string[] } }) {
  const schede = [
    { href: "/costo-pacco", label: "Costo per pacco" },
    ...(user.superAdmin ? [{ href: "/costo-pacco/driver", label: "Driver" }, { href: "/costo-pacco/collegamento", label: "Collegamento driver" }] : []),
    { href: "/costo-pacco/qualita", label: "Dati del portale: tornano?" },
    // solo a chi la può aprire (chi fa il giro del portale): la stessa regola del menu
    ...(user.fuoriMenu?.includes("/portale-amazon") ? [] : [{ href: "/portale-amazon", label: "Dati Amazon (giro del portale)" }]),
  ];
  return (
    // sul telefono le schede stanno su una riga che scorre: non spingono giù i numeri e non allargano la pagina
    <nav aria-label="Parti del costo per pacco" className="flex gap-2 overflow-x-auto py-1 text-sm [scrollbar-width:none] print:hidden max-sm:flex-nowrap sm:flex-wrap [&::-webkit-scrollbar]:hidden">
      {schede.map((s) => <Link key={s.href} href={s.href} aria-current={s.href === attiva ? "page" : undefined} className={`shrink-0 whitespace-nowrap ${s.href === attiva ? "btn-primary" : "btn-secondary"}`}>{s.label}</Link>)}
    </nav>
  );
}

export const VISTE: { id: TipoPeriodo; label: string }[] = [
  { id: "mese", label: "Mese" }, { id: "settimana_amazon", label: "Settimana Amazon (dom–sab)" }, { id: "settimana_iso", label: "Settimana ISO (lun–dom)" },
];
export const vistaValida = (v?: string): TipoPeriodo => (VISTE.some((x) => x.id === v) ? (v as TipoPeriodo) : "mese");

export const eur = (n: number | null | undefined, dec = 0) => (n == null ? "—" : n.toLocaleString("it-IT", { minimumFractionDigits: dec, maximumFractionDigits: dec }));
export const cpp = (n: number | null | undefined) => (n == null ? "—" : `${n.toLocaleString("it-IT", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} €`);
export const int = (n: number) => n.toLocaleString("it-IT");
export const dataIt = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** Etichetta del periodo con le date accanto (settimane ISO e Amazon hanno lo stesso numero ma un giorno diverso). */
export const etichettaPeriodo = (p: string, tipo: TipoPeriodo, da: string, a: string) =>
  tipo === "mese" ? new Date(`${p}-15T12:00:00Z`).toLocaleDateString("it-IT", { timeZone: "Europe/Rome", month: "short", year: "numeric" }) : `${p.slice(5)} (${dataIt(da)}–${dataIt(a)})`;
