import { SchedeAmazon } from "../schedeAmazon";

/** Costo di un pacco Amazon e le sue pagine (Driver, Collegamento driver, Dati del portale): in cima le schede di Amazon, le stesse di tutto il gruppo. */
export default function CostoPaccoLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SchedeAmazon />
      {children}
    </>
  );
}
