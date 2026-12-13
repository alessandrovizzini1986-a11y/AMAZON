import { redirect } from "next/navigation";

/** Il caricamento del file dell'estrattore è passato in Dati Amazon (in fondo): i dati ora arrivano dal giro del portale. */
export default function ImportaPage() {
  redirect("/portale-amazon#file");
}
