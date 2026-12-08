import { db } from "@/lib/db";
import type { Situazione } from "@/domain/telefoni/censimento";
import type { SimVista, TelVista } from "./riepilogo";

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

/** Tutto il censimento, nell'ordine della pagina. PIN e PUK non escono mai: si leggono uno alla volta con "Mostra". */
export async function leggiCensimento(): Promise<{ sim: SimVista[]; telefoni: TelVista[]; ultimo: Date | null }> {
  const [sim, tel, man] = await Promise.all([
    db.sim.findMany({ orderBy: [{ inWind: "desc" }, { station: "asc" }, { numero: "asc" }] }),
    db.telefono.findMany({ orderBy: [{ inWind: "desc" }, { station: "asc" }, { imei: "asc" }] }),
    db.situazioneManuale.findMany({ select: { tipo: true, chiave: true, situazione: true } }),
  ]);
  const manuale = new Map(man.map((m) => [`${m.tipo}:${m.chiave}`, m.situazione as Situazione]));
  const simV: SimVista[] = sim.map(({ pin, puk, id: _id, aggiornatoIl: _a, attivazione, fonti, ...x }) => ({ ...x, attivazione: iso(attivazione), haPin: !!pin, haPuk: !!puk, fonti: fonti ?? "", manuale: manuale.get(`SIM:${x.numero}`) ?? null }));
  const telV: TelVista[] = tel.map(({ id: _id, aggiornatoIl: _a, attivazione, fonti, ...x }) => ({ ...x, attivazione: iso(attivazione), fonti: fonti ?? "", manuale: manuale.get(`TEL:${x.imei}`) ?? null }));
  const ultimo = [...sim, ...tel].reduce<Date | null>((m, x) => (!m || x.aggiornatoIl > m ? x.aggiornatoIl : m), null);
  return { sim: simV, telefoni: telV, ultimo };
}
