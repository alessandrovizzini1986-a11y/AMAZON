import { PercorsoGls } from "@/app/(app)/PercorsoGls";
import { SuPagine } from "@/components/SuPagine";

/** Le pagine di GLS di questa cartella: schede e avvisi li mette il layout sopra, qui i passi del mese di GLS, solo dove si salvano i costi (non sulle penali). */
export default function PagineGlsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SuPagine solo={["/costi/gls"]}><PercorsoGls /></SuPagine>
      {children}
    </>
  );
}
