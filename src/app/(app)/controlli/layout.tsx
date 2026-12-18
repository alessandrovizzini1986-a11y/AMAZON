import { SchedeSezione } from "../SchedeSezione";

/**
 * «Tutti i controlli» è una voce sola del menu con tre schede: i controlli con i semafori, le anomalie dei numeri per rotta
 * e i totali a confronto (giro del sito del 18/12/2026). Ogni pagina controlla da sé chi la può aprire.
 */
export default function ControlliLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <SchedeSezione sez="controlli" esatte={["/controlli"]} />
      {children}
    </div>
  );
}
