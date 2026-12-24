import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { SchedeSezione } from "../SchedeSezione";

/**
 * La stagista in training vede solo /training e /vademecum.
 * «Elenco dei furgoni» è una voce sola del menu con le schede: Elenco, In arrivo, Officine, Listini, Costo per noleggiatore,
 * Aggiorna da Lista Targhe. «Furgoni da restituire» dal 24/12/2026 ha la sua voce. Le schede si vedono solo sulle pagine di questa cartella che sono schede: non sulla scheda
 * di un mezzo (/vehicles/[id]) né su «nuovo mezzo».
 */
export default async function VehiclesLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (user.role === "STAGISTA") redirect("/training");
  return (
    <>
      <SchedeSezione sez="mezzi" esatte={["/vehicles"]} soloSu={["/vehicles", "/vehicles/listini", "/vehicles/costi", "/vehicles/aggiorna"]} />
      {children}
    </>
  );
}
