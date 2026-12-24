import { Prisma } from "@prisma/client";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { recidiva } from "@/domain/telematicaCase";
import { stationCase } from "@/lib/telematica/notti";
import { NottiClient, type Notte, type Persona } from "./NottiClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Furgoni a casa — FleetDSP" };

/** Furgoni che la sera si fermano a casa di un lavoratore: chi, quante volte, quando. Solo il super admin. */
export default async function FurgoniCasaPage({ searchParams }: { searchParams: Promise<{ giorno?: string }> }) {
  await requireSuperAdmin();
  const q = await searchParams;
  const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const [notti, stations, case_, tappe] = await Promise.all([
    db.notteFuoriBase.findMany({ where: { giorno: { gte: new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10) } }, orderBy: [{ giorno: "desc" }, { station: "asc" }] }),
    stationCase(),
    db.casaLavoratore.groupBy({ by: ["station"], where: { cessatoIl: null }, _count: { _all: true } }),
    db.telematicaGiorno.findFirst({ where: { tappe: { not: Prisma.DbNull } }, orderBy: { giorno: "asc" }, select: { giorno: true } }),
  ]);
  const manuali = await db.telematicaLuogo.groupBy({ by: ["station"], where: { tipo: "CASA", station: { in: stations } }, _count: { _all: true } });
  const storico = notti.map((n) => ({ giorno: n.giorno, persona: n.persona, stato: n.stato }));
  const persone: Persona[] = [...new Set(notti.map((n) => n.persona))].map((p) => {
    const sue = notti.filter((n) => n.persona === p);
    const r = recidiva(storico, p, oggi);
    return { persona: p, station: [...new Set(sue.map((n) => n.station))].join(", "), notti: sue.filter((n) => n.stato !== "GIUSTIFICATO").length, giustificate: sue.filter((n) => n.stato === "GIUSTIFICATO").length, n30: r.n30, n90: r.n90, recidivo: r.recidivo, ultima: sue[0].giorno, targhe: [...new Set(sue.map((n) => n.targa))].join(", "), date: sue.map((n) => n.giorno).sort() };
  }).sort((a, b) => Number(b.recidivo) - Number(a.recidivo) || b.n90 - a.n90 || b.notti - a.notti);
  const righe: Notte[] = notti.map((n) => ({ id: n.id, giorno: n.giorno, station: n.station, targa: n.targa, luogo: n.luogo, metri: n.metri, persona: n.persona, autista: n.autista, dalle: n.dalle, alle: n.alle, stato: n.stato, nota: n.nota }));
  const conta = (st: string) => (case_.find((c) => c.station === st)?._count._all ?? 0) + (manuali.find((c) => c.station === st)?._count._all ?? 0);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/telematica/furgoni-casa" title="Furgoni la notte a casa" subtitle="Chi la sera si porta a casa il furgone, quante volte e quando. La vedi solo tu." />
      <NottiClient persone={persone} notti={righe} giorno={q.giorno ?? null} primoGiorno={tappe?.giorno ?? null} oggi={oggi}>
        <div className="flex flex-col gap-1 text-sm text-ink-muted">
          <p>Sono i furgoni che la sera si fermano nella via di un lavoratore (case dalle buste o segnate a mano). Officine e centri autorizzati non contano.</p>
          <p>Station controllate: {stations.map((s) => `${s} (${conta(s)} case)`).join(", ")}<Guida cosa="Le station su cui si cercano le notti a casa e quante case di lavoratori il sito conosce per ognuna." da="Le case prese dalle buste paga (via e comune, senza civico) e quelle segnate a mano nei luoghi della telematica." come="Case dalle buste ancora valide (non cessate) più i luoghi «casa» segnati a mano nella station." perche="Se una station ha poche case, il controllo vede poco: le notti a casa di chi non è in elenco non si trovano." />. Recidivo = almeno 2 notti in 30 giorni o 3 in 90 (le giustificate non contano). L&apos;avviso arriva ogni mattina dopo lo scarico notturno della telematica.</p>
        </div>
      </NottiClient>
    </div>
  );
}
