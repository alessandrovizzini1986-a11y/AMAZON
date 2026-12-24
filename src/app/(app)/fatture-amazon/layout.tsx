import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can, type Action } from "@/lib/rbac";
import { Tabs, type Scheda } from "./Tabs";
import { schedeCarburante } from "../schedeCarburante";
import { percorsoFattureSettimana } from "@/lib/percorsi";
import { Percorso } from "@/components/Percorso";
import { PrimaVolta } from "@/components/PrimaVolta";
import { SuPagine } from "@/components/SuPagine";

/** Le pagine dove si lavorano le fatture della settimana: solo lì stanno «Prima volta» e i passi (titolare 18/12/2026: prima i numeri). */
const PAGINE_FATTURE = ["/fatture-amazon", "/fatture-amazon/importa", "/fatture-amazon/registro", "/fatture-amazon/allinea"];

const SCHEDE: (Scheda & { perm: Action })[] = [
  { href: "/fatture-amazon", label: "Fatture", exact: true, perm: "fatture.registro" },
  { href: "/fatture-amazon/importa", label: "Importa PDF", perm: "fatture.import" },
  { href: "/fatture-amazon/registro", label: "Registro", perm: "fatture.registro" },
  { href: "/fatture-amazon/allinea", label: "Controllo con il tuo file", perm: "fatture.allinea" },
  { href: "/fatture-amazon/fatturato", label: "Fatturato", perm: "fatturato.view" },
  { href: "/fatture-amazon/contestare", label: "Da contestare", perm: "fatturato.view" },
  { href: "/fatture-amazon/tagli", label: "Tagli della mattina", perm: "fatturato.view" },
  { href: "/fatture-amazon/tariffe", label: "Tariffe", perm: "fatturato.view" },
  { href: "/fatture-amazon/rimborsi", label: "Rimborsi", perm: "fatturato.view" },
  { href: "/fatture-amazon/forecast", label: "Forecast", exact: true, perm: "forecast.view" },
  { href: "/fatture-amazon/forecast/storico", label: "Storico forecast e furgoni", perm: "forecast.view" },
  { href: "/portale-amazon", label: "Dati Amazon (giro del portale)", perm: "forecast.view" },
];

export default async function FattureLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  // «Carburante e km» sta nella sezione Carburante: qui torna tra le schede solo per chi non vede le altre due pagine
  const carb = schedeCarburante(user);
  const schede = [...SCHEDE.filter((s) => can(user, s.perm) && !user.fuoriMenu?.includes(s.href)).map(({ perm: _perm, ...s }) => s), ...carb.sola.filter((s) => s.href.startsWith("/fatture-amazon"))];
  if (!schede.length) redirect("/");
  const percorso = can(user, "fatture.import") ? await percorsoFattureSettimana() : null;
  return (
    <div>
      <Tabs schede={schede} invece={carb.invece} />
      <SuPagine solo={PAGINE_FATTURE}><PrimaVolta id="fatture" titolo="Fatture Amazon" passi={["Le fatture nuove le porta il giro del portale Amazon. Se ne manca una, trascina il PDF in Importa PDF.", "Se tieni il tuo file fatt_2026, in Importa PDF prendi le righe nuove (Scarica Excel o Copia righe) e incollale in fondo: è facoltativo.", "Sempre facoltativo: in Controllo con il tuo file premi Allinea e il registro sa quali fatture hai già nel file."]} /></SuPagine>
      {percorso && <SuPagine solo={PAGINE_FATTURE}><Percorso p={percorso} /></SuPagine>}
      {children}
    </div>
  );
}
