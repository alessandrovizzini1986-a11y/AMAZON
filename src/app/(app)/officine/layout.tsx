import { SchedeSezione } from "../SchedeSezione";

/** «Officine» è una scheda di Mezzi (giro del sito del 18/12/2026): in cima le schede della sezione. */
export default function OfficineLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <SchedeSezione sez="mezzi" esatte={["/vehicles"]} soloSu={["/officine"]} />
      {children}
    </div>
  );
}
