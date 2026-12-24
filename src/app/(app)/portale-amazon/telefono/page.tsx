import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { NOME_PREFERITO_TELEFONO } from "@/lib/portale-sync/giro";
import { requireGiro } from "@/lib/portale-sync/server";
import { db } from "@/lib/db";
import { statoApp } from "@/lib/portale-sync/statoApp";
import { Installa } from "./Installa";

export const dynamic = "force-dynamic";
// Il titolo è il nome con cui il telefono salva il preferito: una parola sola, che si ritrova scrivendo «giro» nella barra dell'indirizzo.
export const metadata = { title: NOME_PREFERITO_TELEFONO };

/**
 * Mettere il preferito del giro sul telefono (titolare 20/12/2026: «non so come mettere il preferito, trova una soluzione
 * one click»). Un sito non può salvare da solo un preferito in nessun browser: qui i passi sono ridotti al minimo (un
 * tocco per copiare, la pagina ha già il nome giusto) e alla fine il preferito si prova su questa stessa pagina, che
 * diventa verde quando è salvato bene.
 *
 * Su Android c'è anche l'app «FleetDSP Giro» (titolare 20/12/2026: «fai l'app Android»): si scarica da qui, e dopo basta
 * aprirla. Il preferito resta, per chi non vuole installare niente e per l'iPhone.
 */
export default async function PreferitoTelefonoPage() {
  const utente = await requireGiro();

  // solo versione e data: il file si scarica dall'indirizzo qui accanto (./app)
  const app = await db.appAndroid.findUnique({ where: { id: "apk" }, select: { versione: true, nome: true, sha256: true, aggiornatoIl: true, dati: false } }).catch(() => null);
  const stato = await statoApp(utente.id, app?.versione ?? 1).catch(() => ({ scaricata: null, aperta: null, giro: null, aggiornamento: false }));
  const infoApp = app ? { versione: app.versione, nome: app.nome, del: app.aggiornatoIl.toLocaleDateString("it-IT", { timeZone: "Europe/Rome" }) } : null;
  return (
    <div className="max-w-2xl">
      <PageHeader title="Il giro dal telefono" subtitle="Un passo alla volta: quello dopo si apre quando quello prima è fatto" />
      <Installa app={infoApp} stato={stato} />
      <p className="mt-4 text-sm"><Link className="underline" href="/portale-amazon">← Torna a Rotte fatte</Link></p>
    </div>
  );
}
