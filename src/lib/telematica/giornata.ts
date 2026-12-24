/** Giornata di consegna di una station: ogni furgone con telematica, cosa ha fatto quel giorno e cosa c'è da guardare. */
import { db } from "@/lib/db";
import { avvisiMezzo, basi, giornataMezzo, luogo, mediana, tappeDelGiorno, type Avviso, type Rifornimento, type Tappa } from "@/domain/telematica";
import { targaPulita } from "./posizioni";
import { chiaveLuogo, parcheggiConCivico, tappeConParcheggi, unisciNomi } from "@/domain/telematicaCase";
import { parcheggiDelMese, type CasaVicina } from "@/domain/telematicaVicine";
import { caseVicine } from "./mappa";
import { versioniForecast } from "@/lib/forecastVersioni";
import { codiciDs, dsAmazon } from "@/domain/fatture/fatturato";
import { previsteGiorno, type PrevisteGiorno } from "@/domain/forecast/previsteGiorno";

/**
 * Case dei lavoratori della station (segnate a mano nei luoghi + quelle dalle buste, chi è ancora in forza) e officine
 * (a mano + centri autorizzati del file Ayvens), con le chiavi "via|comune" per riconoscerle scritte in modo diverso.
 */
export async function caseEOfficine(station: string, luoghi: { luogo: string; tipo: string; nota: string | null }[]) {
  const [case2, centri] = await Promise.all([
    db.casaLavoratore.findMany({ where: { station, cessatoIl: null }, select: { luogo: true, nome: true } }),
    db.serviceCenter.findMany({ select: { indirizzo: true, localita: true } }),
  ]);
  const case_: Record<string, string> = {};
  const metti = (l: string, chi: string) => { for (const k of [l, chiaveLuogo(l)]) if (k) case_[k] = unisciNomi(case_[k], chi); };
  for (const l of luoghi.filter((x) => x.tipo === "CASA")) metti(l.luogo, l.nota ?? "");
  for (const c of case2) metti(c.luogo, c.nome);
  const officine = [...luoghi.filter((l) => l.tipo === "OFFICINA").flatMap((l) => [l.luogo, chiaveLuogo(l.luogo)]), ...centri.map((c) => chiaveLuogo(c.indirizzo, c.localita))].filter((x): x is string => !!x);
  return { case_, officine };
}

export type RigaGiornata = {
  targa: string; fonte: string; km: number; partenza: string | null; rientro: string | null; fuoriMin: number; guidaMin: number; soste: number; sosteMin: number;
  sostaLunga: { min: number; dove: string | null; da: string } | null; fermoAccesoMin: number; velMax: number | null; rifornimenti: number; litri: number; rifDett: Rifornimento[] | null; parteDa: string | null; finisceA: string | null; avvisi: Avviso[]; tappe: Tappa[];
};
export type Giornata = {
  station: string; giorno: string; scaricato: boolean; definitivo: boolean; basi: string[]; luoghi: { luogo: string; tipo: string; nota: string | null }[]; inFlotta: number; conTelematica: number;
  righe: RigaGiornata[];
  /** luoghi della sera o del mattino in una via vicina a una casa (entro il raggio): chi ci abita e a quanti metri */
  vicine: Record<string, CasaVicina>;
};

/** le station che hanno almeno un furgone sui portali di telematica */
export async function stationConTelematica(): Promise<string[]> {
  const [targhe, mezzi] = await Promise.all([
    db.telematicaGiorno.findMany({ distinct: ["targa"], select: { targa: true } }),
    db.vehicle.findMany({ where: { stato: { not: "DISMESSO" } }, select: { targa: true, station: { select: { code: true } } } }),
  ]);
  const viste = new Set(targhe.map((t) => t.targa));
  return [...new Set(mezzi.filter((m) => viste.has(targaPulita(m.targa))).map((m) => m.station.code))].sort();
}

/**
 * Rotte previste da Amazon quel giorno, dal forecast in uso (conto in `previsteGiorno`). Sta a parte da `datiGiornata` perché
 * serve solo alla pagina: il controllo delle 20 non la legge.
 */
export async function previsteDelGiorno(station: string, giorno: string): Promise<PrevisteGiorno | null> {
  const [files, righe] = await Promise.all([
    versioniForecast(),
    db.forecastRoute.findMany({ where: { station: { in: codiciDs(dsAmazon(station)) }, data: new Date(`${giorno}T00:00:00Z`) }, select: { fileId: true, station: true, cycle: true, classe: true, routes: true } }),
  ]);
  return previsteGiorno(files, righe.map((r) => ({ ...r, data: giorno })), station, giorno);
}

/** `cerca` = quante vie nuove si possono cercare sulla mappa (0 nelle pagine: si usa solo quello che è già salvato) */
export async function datiGiornata(station: string, giorno: string, { cerca = 0 }: { cerca?: number } = {}): Promise<Giornata> {
  // letture indipendenti insieme: prima mezzi e luoghi, poi tutto quello che ne dipende
  const [mezzi, luoghi] = await Promise.all([
    db.vehicle.findMany({ where: { stato: { not: "DISMESSO" }, station: { code: station } }, select: { targa: true } }),
    db.telematicaLuogo.findMany({ where: { station }, select: { luogo: true, tipo: true, nota: true }, orderBy: { luogo: "asc" } }),
  ]);
  const targhe = mezzi.map((m) => targaPulita(m.targa));
  const mese = giorno.slice(0, 7);
  const [delGiorno0, delMese0, scarico, { case_, officine }] = await Promise.all([
    db.telematicaGiorno.findMany({ where: { giorno, targa: { in: targhe } }, orderBy: { targa: "asc" } }),
    // le basi si ricavano da dove partono i furgoni della station in tutto il mese: un giorno solo è troppo poco
    db.telematicaGiorno.findMany({ where: { giorno: { startsWith: mese }, targa: { in: targhe }, km: { gte: 1 } }, select: { tappe: true, targa: true, km: true } }),
    db.telematicaScarico.findUnique({ where: { giorno } }),
    caseEOfficine(station, luoghi),
  ]);
  // un parcheggio segnato con il civico ("Via Emilia 221, Rimini") si riconosce dall'indirizzo del GPS prima di togliere il civico
  const conCivico = parcheggiConCivico(luoghi), segnati = luoghi.filter((l) => l.tipo === "PARCHEGGIO").map((l) => l.luogo);
  const delGiorno = delGiorno0.map((r) => ({ ...r, tappe: tappeConParcheggi(r.tappe as Tappa[] | null, conCivico) }));
  const delMese = delMese0.map((r) => ({ ...r, tappe: tappeConParcheggi(r.tappe as Tappa[] | null, conCivico) }));
  const partenze = delMese.map((r) => { const t = tappeDelGiorno(r.tappe as Tappa[] | null); const i = t.findIndex((x) => x.t === "G"); return i <= 0 ? null : luogo(t[i - 1].dove); });
  // base = dove partono i furgoni nel mese + i parcheggi segnati a mano; le officine sono a parte
  const basiStation = [...new Set([...basi(partenze).filter((b) => !officine.includes(b) && !(b in case_)), ...luoghi.filter((l) => l.tipo === "PARCHEGGIO").map((l) => l.luogo)])];
  const medianaKm = mediana(delGiorno.filter((r) => r.km >= 1).map((r) => r.km));
  const gg = delGiorno.map((r) => giornataMezzo(r.tappe as Tappa[] | null, basiStation));
  // via vicina a una casa: solo per i posti della sera e del mattino che non sono basi, officine o già case
  const parcheggi = parcheggiDelMese(delMese);
  const giaNoto = (l: string) => basiStation.includes(l) || parcheggi.has(chiaveLuogo(l) ?? "\u0000") || officine.includes(l) || officine.includes(chiaveLuogo(l) ?? "\u0000") || case_[l] !== undefined || case_[chiaveLuogo(l) ?? "\u0000"] !== undefined;
  const candidati = [...new Set(gg.filter((_, i) => delGiorno[i].km >= 1).flatMap((g) => [g.finisceA, g.parteDa]).filter((l): l is string => !!l && !giaNoto(l)))];
  const vicine = await caseVicine(case_, candidati, cerca);
  const righe: RigaGiornata[] = delGiorno.map((r, i) => {
    const g = gg[i];
    return {
      targa: r.targa, fonte: r.fonte, km: r.km, partenza: g.partenza, rientro: g.rientro, fuoriMin: g.fuoriMin, guidaMin: Math.round(r.guidaSec / 60), soste: g.soste, sosteMin: g.sosteMin, sostaLunga: g.sostaLunga,
      fermoAccesoMin: Math.round(r.fermoMotoreAccSec / 60), velMax: r.velMax, rifornimenti: r.rifornimenti, litri: r.litri, rifDett: (r.rifornimentiDett as Rifornimento[] | null) ?? null, parteDa: g.parteDa, finisceA: g.finisceA,
      avvisi: avvisiMezzo({ km: r.km, velMax: r.velMax, fermoMotoreAccSec: r.fermoMotoreAccSec }, g, basiStation, medianaKm, officine, case_, vicine, segnati), tappe: r.km >= 1 ? g.tappe : [],
    };
  });
  return { station, giorno, scaricato: !!scarico, definitivo: scarico?.definitivo ?? false, basi: basiStation, luoghi, inFlotta: mezzi.length, conTelematica: delGiorno.length, righe, vicine };
}
