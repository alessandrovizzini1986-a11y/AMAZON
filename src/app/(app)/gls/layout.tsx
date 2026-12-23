import { SchedeGls } from "../schedeGls";

/**
 * Le pagine di GLS sotto /gls: controllo giornaliero e giornata tipo (solo super admin) e File GLS (anche chi carica).
 * In cima la riga di schede di GLS, la stessa di Mandati, Costi e Presenze GLS: ognuno ci trova le pagine che può aprire.
 */
export default function GlsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SchedeGls />
      {children}
    </>
  );
}
