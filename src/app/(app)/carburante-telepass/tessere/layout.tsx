import { Tour } from "@/components/Tour";
import { CHIAVE_TOUR_GASOLIO, passiGasolio } from "@/content/tourGasolio";
import { PAGINA_TESSERE, assertTessere } from "@/domain/carburante/accesso";
import { requireUser } from "@/lib/auth";

/** Il giro guidato sta qui e non nella pagina: togliendo «?tour=gasolio» dall'indirizzo Next rifà la pagina da capo, e il giro si chiudeva appena aperto. */
export default async function TessereLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  assertTessere(user);
  return <>{children}<Tour variante="gasolio" passi={passiGasolio(user.name.trim().split(/\s+/)[0] || user.name)} chiave={CHIAVE_TOUR_GASOLIO} auto={false} home={PAGINA_TESSERE} /></>;
}
