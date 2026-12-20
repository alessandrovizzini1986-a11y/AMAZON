import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { NOME_PREFERITO_TELEFONO } from "@/lib/portale-sync/giro";
import { requireGiro } from "@/lib/portale-sync/server";
import { Installa } from "./Installa";

export const dynamic = "force-dynamic";
// Il titolo è il nome con cui il telefono salva il preferito: una parola sola, che si ritrova scrivendo «giro» nella barra dell'indirizzo.
export const metadata = { title: NOME_PREFERITO_TELEFONO };

/**
 * Mettere il preferito del giro sul telefono (titolare 20/12/2026: «non so come mettere il preferito, trova una soluzione
 * one click»). Un sito non può salvare da solo un preferito in nessun browser: qui i passi sono ridotti al minimo (un
 * tocco per copiare, la pagina ha già il nome giusto) e alla fine il preferito si prova su questa stessa pagina, che
 * diventa verde quando è salvato bene.
 */
export default async function PreferitoTelefonoPage() {
  await requireGiro();
  return (
    <div className="max-w-2xl">
      <PageHeader title="Preferito del giro sul telefono" subtitle="Si fa una volta sola: tre passi e una prova" />
      <Installa />
      <p className="mt-4 text-sm"><Link className="underline" href="/portale-amazon">← Torna a Dati Amazon</Link></p>
    </div>
  );
}
