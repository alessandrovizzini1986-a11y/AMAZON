import { PercorsoGls } from "@/app/(app)/PercorsoGls";

/** Le pagine di GLS di questa cartella: schede e avvisi li mette il layout sopra, qui i passi del mese di GLS. */
export default function PagineGlsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PercorsoGls />
      {children}
    </>
  );
}
