import "server-only";
import { db } from "@/lib/db";
import { inviaPush } from "@/lib/push";
import { promemoriaPortale } from "@/domain/costoPacco/promemoria";

const DA = "Promemoria portale Amazon";

/** Avviso ai super admin (campanella e telefono) quando è ora di estrarre il portale Amazon. Lo chiama il controllo delle 20. */
export async function ricordaPortaleAmazon(ora = new Date()): Promise<number> {
  const [imp, avviso, capi] = await Promise.all([
    db.portaleImport.findFirst({ where: { completato: true }, orderBy: { creatoIl: "desc" }, select: { creatoIl: true } }),
    db.notificaUtente.findFirst({ where: { creataDa: DA }, orderBy: { creataIl: "desc" }, select: { creataIl: true } }),
    db.user.findMany({ where: { superAdmin: true, active: true }, select: { id: true } }),
  ]);
  const p = promemoriaPortale({ ora, ultimoImport: imp?.creatoIl ?? null, ultimoAvviso: avviso?.creataIl ?? null });
  if (!p || !capi.length) return 0;
  await db.notificaUtente.createMany({ data: capi.map((c) => ({ userId: c.id, titolo: p.titolo, testo: p.testo, href: "/costo-pacco/importa", etichetta: "Vai a Importa", creataDa: DA })) });
  await inviaPush(capi.map((c) => c.id), { titolo: p.titolo, testo: "Estrattore FleetDSP sul portale, poi Costo per pacco → Importa.", url: "/costo-pacco/importa", tag: "portale-amazon" }).catch(() => 0);
  return capi.length;
}
