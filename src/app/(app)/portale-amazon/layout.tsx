import { SchedeAmazon } from "../schedeAmazon";

/** Rotte fatte e il giro del portale dal telefono: in cima la riga di schede di Amazon, la stessa di tutte le pagine del gruppo. */
export default function PortaleAmazonLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SchedeAmazon />
      {children}
    </>
  );
}
