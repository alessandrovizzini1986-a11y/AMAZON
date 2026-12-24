"use client";

import { usePathname } from "next/navigation";
import { righeSchede, sullaPagina, type Scheda } from "@/domain/schede";
import { Tabs, type Invece } from "./fatture-amazon/Tabs";

/**
 * Una riga di schede uguale su tutte le pagine di un gruppo e, sotto, una riga corta con le pagine della scheda accesa (solo
 * per le schede che ne hanno più di una). Le due righe insieme restano basse: sul telefono i numeri devono stare nella prima
 * schermata. Con una riga sola l'aspetto è quello di sempre.
 */
export function SchedeDoppie({ schede, etichetta, invece }: { schede: Scheda[]; etichetta: string; invece?: Invece | null }) {
  const p = usePathname();
  if (invece?.su.some((h) => sullaPagina(p, h))) return <Tabs etichetta={invece.etichetta} schede={invece.schede} />;
  const { sopra, sotto, di } = righeSchede(p, schede);
  const due = sopra.length > 0 && sotto.length > 0;
  return (
    <>
      {sopra.length > 0 && <Tabs etichetta={etichetta} schede={sopra} posto={due ? "sopra" : undefined} />}
      {sotto.length > 0 && <Tabs etichetta={`Pagine di «${di}»`} schede={sotto} posto={due ? "sotto" : undefined} />}
    </>
  );
}
