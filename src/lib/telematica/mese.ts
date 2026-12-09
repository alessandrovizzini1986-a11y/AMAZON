/** Dati del mese dalla tabella dei giorni: riepilogo per targa e stato dello scarico giorno per giorno. */
import { pacchiPerTarga } from "@/domain/costoPacco/voci";
import { db } from "@/lib/db";
import { giorniDelMese, giornoRoma, riepilogoMese, type RigaGiorno } from "@/domain/telematica";
import { targaPulita } from "./posizioni";
import { rifornimentiDaRiscaricare } from "./scarico";

/** i soli campi che servono al riepilogo: tappe e rifornimentiDett (JSON pesanti, decine di MB in un mese) restano nel database */
const CAMPI_GIORNO = {
  fonte: true, targa: true, giorno: true, km: true, inizio: true, fine: true, guidaSec: true, motoreSec: true, fermoMotoreAccSec: true,
  velMax: true, punteggioSicurezza: true, soste: true, rifornimenti: true, litri: true,
} as const;

export async function datiMese(mese: string) {
  const [righe, scarichi, mezzi, rifSenzaDettaglio, [spazio]] = await Promise.all([
    db.telematicaGiorno.findMany({ where: { giorno: { startsWith: mese } }, select: CAMPI_GIORNO, orderBy: [{ targa: "asc" }, { giorno: "asc" }] }),
    db.telematicaScarico.findMany({ where: { giorno: { startsWith: mese } } }),
    db.vehicle.findMany({ where: { stato: { not: "DISMESSO" } }, select: { targa: true, station: { select: { code: true } } } }),
    // rifornimenti senza ora, luogo o coordinate (stessa condizione dello scarico che li completa)
    rifornimentiDaRiscaricare(mese),
    db.$queryRaw<{ byte: bigint }[]>`select pg_total_relation_size('"TelematicaGiorno"') as byte`,
  ]);
  const station = new Map(mezzi.map((m) => [targaPulita(m.targa), m.station.code]));
  const giorni: RigaGiorno[] = righe.map((r) => ({ fonte: r.fonte, targa: r.targa, giorno: r.giorno, km: r.km, inizio: r.inizio?.toISOString() ?? null, fine: r.fine?.toISOString() ?? null, guidaSec: r.guidaSec, motoreSec: r.motoreSec, fermoMotoreAccSec: r.fermoMotoreAccSec, velMax: r.velMax, punteggioSicurezza: r.punteggioSicurezza, soste: r.soste, rifornimenti: r.rifornimenti, litri: r.litri }));
  const oggi = giornoRoma(new Date());
  const stato = new Map(scarichi.map((s) => [s.giorno, s]));
  const calendario = giorniDelMese(mese).filter((g) => g <= oggi).map((g) => ({ giorno: g, scaricato: stato.has(g), definitivo: stato.get(g)?.definitivo ?? false, errori: stato.get(g)?.errori ?? 0 }));
  // pacchi per furgone dal portale Amazon: autista della telematica = driver del portale con lo stesso nome, stesso giorno
  const [aut, vol, trasp] = await Promise.all([
    db.telematicaGiorno.findMany({ where: { giorno: { startsWith: mese }, autista: { not: null } }, select: { targa: true, giorno: true, autista: true, km: true } }),
    db.volumeDriverGiorno.findMany({ where: { data: { startsWith: mese } }, select: { data: true, transporterId: true, spediti: true } }),
    db.transporterAmazon.findMany({ select: { transporterId: true, nomeAmazon: true } }),
  ]);
  const pt = pacchiPerTarga(aut.map((a) => ({ ...a, autista: a.autista ?? null })), vol, new Map(trasp.map((t) => [t.transporterId, t.nomeAmazon])));
  const riepilogo = riepilogoMese(giorni, (t) => station.get(t) ?? null).map((r) => { const p = pt.get(r.targa); return { ...r, pacchi: p?.pacchi ?? null, giorniConPacchi: p?.giorniAbbinati ?? null, pacchiKm: p && p.kmAbbinati > 0 ? Math.round((p.pacchi / p.kmAbbinati) * 100) / 100 : null }; });
  return { giorni, riepilogo, calendario, rifSenzaDettaglio, spazioMb: Math.round((Number(spazio?.byte ?? 0) / 1048576) * 10) / 10, stationDi: (t: string) => station.get(t) ?? null };
}
