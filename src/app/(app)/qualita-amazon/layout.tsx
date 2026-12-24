import { SchedeAmazon } from "../schedeAmazon";

/** Come ci giudica Amazon: in cima la riga di schede di Amazon, la stessa di tutte le pagine del gruppo. */
export default function QualitaAmazonLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SchedeAmazon />
      {children}
    </>
  );
}
