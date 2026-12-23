import { SchedeSezione } from "../SchedeSezione";

/**
 * Soldi → GLS: «Controllo giornaliero» e «Giornata tipo» sono due schede di una voce sola del menu (solo super admin).
 * Le schede stanno solo su quelle due pagine: «File GLS» (/gls/file) la apre anche chi carica i file, e non le ha.
 */
export default function GlsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SchedeSezione sez="gls" soloSu={["/gls/controllo", "/gls/giornata"]} />
      {children}
    </>
  );
}
