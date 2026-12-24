import { SchedeAmazon } from "../schedeAmazon";

/** Incentivi Peak: in cima la riga di schede di Amazon, la stessa di tutte le pagine del gruppo. */
export default function IncentiviPeakLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SchedeAmazon />
      {children}
    </>
  );
}
