import { SchedeSezione } from "../SchedeSezione";

/** «Furgoni in arrivo» è una scheda di Mezzi (giro del sito del 18/12/2026): in cima le schede della sezione. */
export default function OrdersLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <SchedeSezione sez="mezzi" esatte={["/vehicles"]} soloSu={["/orders"]} />
      {children}
    </div>
  );
}
