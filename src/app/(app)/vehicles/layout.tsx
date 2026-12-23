import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { SchedeSezione } from "../SchedeSezione";

/**
 * La stagista in training vede solo /training e /vademecum.
 * Mezzi è una voce sola del menu con le schede (giro del sito del 18/12/2026): Elenco, In arrivo, Riconsegne, Officine, Listini,
 * Aggiorna da Lista Targhe. Le schede si vedono solo sulle tre pagine di questa cartella che sono schede: non sulla scheda
 * di un mezzo (/vehicles/[id]) né su «nuovo mezzo».
 */
export default async function VehiclesLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (user.role === "STAGISTA") redirect("/training");
  return (
    <>
      <SchedeSezione sez="mezzi" esatte={["/vehicles"]} soloSu={["/vehicles", "/vehicles/riconsegne", "/vehicles/listini", "/vehicles/costi", "/vehicles/aggiorna"]} />
      {children}
    </>
  );
}
