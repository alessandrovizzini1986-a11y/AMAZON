import { SchedeGls } from "../schedeGls";
import { PercorsoGls } from "../PercorsoGls";

/**
 * Le pagine di GLS sotto /gls: controllo giornaliero e giornata tipo (solo super admin) e File GLS (anche chi carica).
 * In cima la riga di schede di GLS, la stessa di Mandati, Costi e Presenze GLS: ognuno ci trova le pagine che può aprire. Sotto,
 * i passi del mese di GLS.
 */
export default function GlsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SchedeGls />
      <PercorsoGls />
      {children}
    </>
  );
}
