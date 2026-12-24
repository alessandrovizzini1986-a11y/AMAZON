import { SchedeSezione } from "../SchedeSezione";

/**
 * «Buste paga» è una voce sola del menu con tre schede (24/12/2026): costi, ferie e multe; i cedolini; i controlli. Prima l'archivio
 * stava in Archivio e i controlli in Controlli, e chi cercava la busta di una persona sbagliava tre volte su quattro. Le Tredicesime
 * sono una pagina dell'archivio. L'anagrafica ha la sua voce e non ha queste schede. Ogni pagina controlla da sé chi la apre.
 */
export default function BusteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SchedeSezione sez="buste" esatte={["/personale-buste"]} conSotto={{ "/personale-buste/archivio": ["/personale-buste/tredicesime"] }} soloSu={["/personale-buste", "/personale-buste/archivio", "/personale-buste/tredicesime", "/personale-buste/controlli"]} />
      {children}
    </>
  );
}
