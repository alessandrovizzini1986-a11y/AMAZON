import { salitaTariffe } from "@/lib/fatture/aumento";
import "server-only";
import { db } from "@/lib/db";
import { calibra, finestra, type Calibrazione } from "@/domain/forecast/tariffe";
import { reale, realeGiorni } from "@/domain/forecast/previsione";
import { addGiorni, chiusa, fatturataTutta, inizioSettimana, numeroSettimana } from "@/domain/forecast/settimane";
import { precisione, servonoAdesso, storico, ultimaVersione, type PuntoVersione, type Precisione } from "@/domain/forecast/storico";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { versioniForecast } from "@/lib/forecastVersioni";
import { lettureForecast } from "@/lib/forecast/letture";
import { calibraPrima, righePerSettimana } from "../dati";

export type DatiStorico = {
  oggi: string; settimanaCorrente: string; versioneInUso: { nd: string | null; sd: string | null };
  punti: PuntoVersione[]; reale: Record<string, { eur: number; rotte: number; eurND: number; rotteND: number; eurSD: number; rotteSD: number; giorniND: number[]; giorniSD: number[] }>; precisione: Precisione[];
  flotta: Record<string, { attivi: number; sostitutivi: number; officina: number }>; stations: string[];
  /** furgoni che servono nel giorno più pieno di questa settimana, da oggi in avanti, per station (ultima versione del forecast, ritiri SWA stimati compresi); null = le next finiscono prima */
  daOggi: Record<string, number | null>;
  /** «Ne servono», per station: il numero del Cruscotto, senza ritiri stimati; una station che non c'è = non si sa; parziale = da oggi in avanti c'è solo il same day */
  servono: Record<string, { picco: number; parziale: boolean }>;
};

/** Tutte le versioni dei forecast caricati, con € calcolati con la calibrazione adatta a ogni settimana target. */
export async function calcolaStorico(n: number, oggi: string): Promise<DatiStorico> {
  // prima data del forecast: basta a sapere da quando servono le fatture, così tutte le letture partono insieme
  const prima = (await db.forecastRoute.aggregate({ _min: { data: true } }))._min.data?.toISOString().slice(0, 10) ?? null;
  const primaData = prima !== null && prima < addGiorni(oggi, -14) ? prima : addGiorni(oggi, -14);
  const daQuando = addGiorni(inizioSettimana(primaData), -7 * (n + 8));
  const [vers, { rotte: righeFc, righe }, veicoli, stationsDb] = await Promise.all([
    versioniForecast(),
    lettureForecast(daQuando),
    db.vehicle.groupBy({ by: ["stationId", "stato"], where: { stato: { in: ["ATTIVO", "SOSTITUTIVO", "IN_OFFICINA"] } }, _count: { _all: true } }),
    db.station.findMany({ select: { id: true, code: true } }),
  ]);
  const fin = finestra(righe, n, oggi);
  const calOggi = { ...calibra(righe, fin), salita: await salitaTariffe(fin).catch(() => null) };
  // i conti su una settimana sola (calibrazione di una settimana chiusa, fatturato) si fanno sulle righe di quelle settimane: stesso risultato
  const sett = righePerSettimana(righe);
  const cache = new Map<string, Calibrazione>();
  const calPer = (w: string) => {
    if (!chiusa(w, oggi)) return calOggi;
    if (!cache.has(w)) cache.set(w, calibraPrima(sett, n, oggi, w));
    return cache.get(w)!;
  };
  const punti = storico(vers, righeFc, calPer, oggi);
  // giorni con fattura per DS: la settimana conta come fatturata appena ci sono tutti e 7 (o comunque dopo 14 giorni)
  const giorniDs = new Map<string, Set<string>>();
  for (const r of righe) { if (!giorniDs.has(r.ds)) giorniDs.set(r.ds, new Set()); giorniDs.get(r.ds)!.add(r.data); }
  const conFatturato = (s: string, w: string) => chiusa(w, oggi) || fatturataTutta(w, oggi, giorniDs.get(s) ?? new Set());
  const realeMap: DatiStorico["reale"] = {};
  for (const p of ultimaVersione(punti)) {
    if (!conFatturato(p.station, p.settimana)) continue;
    const dellaSettimana = sett.di([p.settimana]);
    const r = reale(dellaSettimana, p.station, p.settimana);
    if (r) { const g = realeGiorni(dellaSettimana, p.station, p.settimana); realeMap[`${p.station}|${p.settimana}`] = { eur: r.avere, rotte: r.rotte, eurND: r.avereND, rotteND: r.rotteND, eurSD: r.avereSD, rotteSD: r.rotteSD, giorniND: g.nd, giorniSD: g.sd }; }
  }
  const conReale = new Set(Object.keys(realeMap).map((k) => k.slice(k.indexOf("|") + 1)));
  const prec = precisione(punti, (s, w) => realeMap[`${s}|${w}`]?.eur ?? null, (w) => chiusa(w, oggi) || conReale.has(w));
  const code = new Map(stationsDb.map((s) => [s.id, s.code]));
  const flotta: DatiStorico["flotta"] = {};
  for (const v of veicoli) {
    const c = dsAmazon(code.get(v.stationId) ?? "?"); // DLZ3 sta in DLZ2, DVN5 e DVN6 in DVN1: come le rotte e come il Cruscotto
    const f = (flotta[c] ??= { attivi: 0, sostitutivi: 0, officina: 0 });
    if (v.stato === "ATTIVO") f.attivi += v._count._all; else if (v.stato === "SOSTITUTIVO") f.sostitutivi += v._count._all; else f.officina += v._count._all;
  }
  const ultimo = (linea: string) => vers.filter((f) => f.linea === linea).sort((a, b) => `${b.versione}|${b.caricatoIl}`.localeCompare(`${a.versione}|${a.caricatoIl}`))[0];
  const nd = ultimo("ND"), sd = ultimo("SD");
  return {
    oggi, settimanaCorrente: inizioSettimana(oggi), punti, reale: realeMap, precisione: prec, flotta,
    versioneInUso: { nd: nd ? `sett. ${numeroSettimana(nd.versione)} · ${nd.nome}` : null, sd: sd ? `sett. ${numeroSettimana(sd.versione)} · ${sd.nome}` : null },
    stations: [...new Set(punti.map((p) => p.station))].sort(),
    daOggi: Object.fromEntries(ultimaVersione(punti).filter((p) => p.piccoDaOggi !== undefined).map((p) => [p.station, p.piccoDaOggi!])),
    servono: servonoAdesso(vers, righeFc, oggi),
  };
}
