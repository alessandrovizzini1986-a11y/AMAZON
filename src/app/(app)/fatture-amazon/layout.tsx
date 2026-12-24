import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can, type Action } from "@/lib/rbac";
import { SchedeAmazon } from "../schedeAmazon";
import { percorsoFattureSettimana } from "@/lib/percorsi";
import { Percorso } from "@/components/Percorso";
import { PrimaVolta } from "@/components/PrimaVolta";
import { SuPagine } from "@/components/SuPagine";

/** Le pagine dove si lavorano le fatture della settimana: solo lì stanno «Prima volta» e i passi (titolare 18/12/2026: prima i numeri). */
const PAGINE_FATTURE = ["/fatture-amazon", "/fatture-amazon/importa", "/fatture-amazon/registro", "/fatture-amazon/allinea"];

/** Chi non può aprire nessuna pagina di questa cartella torna alla sua prima pagina. */
const PERMESSI: Action[] = ["fatture.registro", "fatture.import", "fatture.allinea", "fatturato.view", "forecast.view"];

export default async function FattureLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!PERMESSI.some((a) => can(user, a))) redirect("/");
  const percorso = can(user, "fatture.import") ? await percorsoFattureSettimana() : null;
  return (
    <div>
      <SchedeAmazon />
      <SuPagine solo={PAGINE_FATTURE}><PrimaVolta id="fatture" titolo="Fatture Amazon" passi={["Le fatture nuove le porta il giro del portale Amazon. Se ne manca una, trascina il PDF in Importa PDF.", "Se tieni il tuo file fatt_2026, in Importa PDF prendi le righe nuove (Scarica Excel o Copia righe) e incollale in fondo: è facoltativo.", "Sempre facoltativo: in Controllo con il tuo file premi Allinea e il registro sa quali fatture hai già nel file."]} /></SuPagine>
      {percorso && <SuPagine solo={PAGINE_FATTURE}><Percorso p={percorso} /></SuPagine>}
      {children}
    </div>
  );
}
