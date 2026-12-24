import { requireUser } from "@/lib/auth";
import { SEZIONI, schedeSezione } from "@/components/navModel";
import { SuPagine } from "@/components/SuPagine";
import { Tabs } from "./fatture-amazon/Tabs";

/**
 * Le schede di una sezione del menu (`sez` in navModel.ts) in cima alle sue pagine: nel menu la sezione è una voce sola.
 * Sono le voci della sezione che l'utente vede (permessi e voci nascoste compresi); con una sola non c'è niente da scegliere.
 * `esatte` = schede il cui indirizzo è l'inizio di altri (es. /vehicles): accese solo sulla loro pagina.
 * `conSotto` = altre pagine su cui una scheda resta accesa (le Tredicesime per i Cedolini).
 * `soloSu` = quando le mette un layout che vale anche per altre pagine: si vedono solo su questi indirizzi.
 */
export async function SchedeSezione({ sez, esatte = [], soloSu, conSotto = {} }: { sez: string; esatte?: string[]; soloSu?: string[]; conSotto?: Record<string, string[]> }) {
  const user = await requireUser();
  const schede = schedeSezione(user.role, user.nascosti ?? [], sez);
  if (schede.length < 2) return null;
  const tabs = <Tabs etichetta={`Schede di ${SEZIONI[sez].label}`} schede={schede.map((v) => ({ href: v.href, label: v.short ?? v.label, exact: esatte.includes(v.href), ...(conSotto[v.href] ? { sotto: [v.href, ...conSotto[v.href]].map((href) => ({ href, label: "" })) } : {}) }))} />;
  return soloSu ? <SuPagine solo={soloSu}>{tabs}</SuPagine> : tabs;
}
