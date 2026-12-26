import { SchedeGls } from "../schedeGls";
import { PercorsoGls } from "../PercorsoGls";
import { SuPagine } from "@/components/SuPagine";

/**
 * Le pagine di GLS sotto /gls: controllo giornaliero e giornata tipo (solo super admin) e File GLS (anche chi carica).
 * In cima la riga di schede di GLS, la stessa di Mandati, Costi e Presenze GLS: ognuno ci trova le pagine che può aprire. I
 * passi del mese di GLS stanno solo dove si fa quel lavoro (26/12/2026): qui la pagina dei file, e poi Costi e Presenze GLS. Sulle pagine
 * dei numeri venivano prima della risposta. Restano tutti in «Da fare».
 */
export default function GlsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SchedeGls />
      <SuPagine solo={["/gls/file"]}><PercorsoGls /></SuPagine>
      {children}
    </>
  );
}
