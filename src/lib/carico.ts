import "server-only";
import { db } from "@/lib/db";
import { oggiRoma } from "@/lib/compliance/dati";
import { ultimaQueryStd } from "@/lib/personale/std";
import { cessato } from "@/domain/personale/std";
import { scadenzeMezzi } from "@/lib/flotta/scadenze";
import { chiusa } from "@/domain/compliance/stato";
import { addGiorni, inizioSettimana } from "@/domain/forecast/settimane";
import { carico, type Evento } from "@/domain/carico";

export const SETTIMANE_CARICO = 8;
const iso = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

/** Scadenze delle prossime 8 settimane per tipo (regola in src/domain/carico.ts): poche righe lette, solo date. */
export async function caricoScadenze(oggi = oggiRoma()) {
  const w0 = inizioSettimana(oggi), fine = addGiorni(w0, 7 * SETTIMANE_CARICO - 1);
  const settimane = Array.from({ length: SETTIMANE_CARICO }, (_, i) => addGiorni(w0, 7 * i));
  const [std, orgV, comp, mezzi] = await Promise.all([
    ultimaQueryStd().catch(() => null),
    db.organicoPersona.findFirst({ orderBy: { versione: "desc" }, select: { versione: true } }),
    db.complianceRiga.findMany({ where: { scadenzaPortale: { gte: new Date(`${w0}T00:00:00Z`), lte: new Date(`${fine}T00:00:00Z`) } }, select: { scadenzaPortale: true, stato: true, template: { select: { workflow: true } } } }).catch(() => []),
    scadenzeMezzi().catch(() => []),
  ]);
  const sic = orgV ? await db.organicoPersona.findMany({ where: { versione: orgV.versione, dataCessazione: null, scadenzaTd: { gte: new Date(`${w0}T00:00:00Z`), lte: new Date(`${fine}T00:00:00Z`) } }, select: { scadenzaTd: true } }) : [];
  const eventi: Evento[] = [
    ...(std?.contratti ?? []).filter((c) => !cessato(c, oggi) && c.dataRealeFine && c.dataRealeFine >= w0 && c.dataRealeFine <= fine).map((c) => ({ giorno: c.dataRealeFine!, tipo: "std" as const })),
    ...sic.map((p) => ({ giorno: iso(p.scadenzaTd)!, tipo: "sic" as const })),
    ...comp.filter((r) => !chiusa(r.stato, r.template.workflow) && r.stato !== "CARICATO").map((r) => ({ giorno: iso(r.scadenzaPortale)!, tipo: "compliance" as const })),
    ...mezzi.filter((m) => m.scadenza >= w0 && m.scadenza <= fine).map((m) => ({ giorno: m.scadenza, tipo: "mezzi" as const })),
  ];
  return { settimane, righe: carico(eventi, settimane) };
}
