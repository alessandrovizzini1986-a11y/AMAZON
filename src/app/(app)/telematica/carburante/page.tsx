import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { datiRiconciliazioneTenuti, meseIniziale } from "@/lib/carburante/riconciliazione";
import { gruppiAccesi, isMeseValido, leggiFiltro } from "@/lib/carburante/filtro";
import { CarburanteClient, PulsantiIntestazione } from "./CarburanteClient";
import { CHIAVE_GUIDA, perVista } from "./testi";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Q = { mese?: string; flotta?: string; targa?: string; regolari?: string; nonverificabili?: string; archiviate?: string };

export default async function CarburantePage({ searchParams }: { searchParams: Promise<Q> }) {
  const user = await requireRole("ADMIN");
  const q = await searchParams;
  const mese = isMeseValido(q.mese) ? q.mese : await meseIniziale();
  const [dati, visto] = await Promise.all([
    datiRiconciliazioneTenuti(mese),
    db.tourVisto.findUnique({ where: { userId_chiave: { userId: user.id, chiave: CHIAVE_GUIDA } }, select: { esito: true } }),
  ]);
  // gli altri filtri (flotta, targa, interruttori) il client li legge dall'indirizzo: non serve ricaricare il mese.
  // Al browser vanno solo le righe da guardare (più regolari e non verificabili se l'indirizzo li chiede); i numeri su tutte
  const accesi = gruppiAccesi(leggiFiltro(q, mese));
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        pagina="/telematica/carburante"
        title="Carburante: Q8 e telematica"
        subtitle="Ogni pagamento con le carte Q8 di DER2 e GLS confrontato con il gasolio che la telematica Targa ha visto entrare nei furgoni: ora, litri e luogo."
        action={<PulsantiIntestazione />}
      />
      <CarburanteClient key={mese} dati={perVista(dati, accesi)} guidaVista={!!visto} utente={user.id} nascosti={user.nascosti ?? []} />
    </div>
  );
}
