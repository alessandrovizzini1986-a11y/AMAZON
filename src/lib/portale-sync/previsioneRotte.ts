import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { versioneDati } from "@/lib/versioneDati";
import { versioniForecast } from "@/lib/forecastVersioni";
import { datiTagli } from "@/lib/fatture/tagli";
import { oggiRoma, rotteForecastSettimana } from "@/lib/portale-sync/server";
import { DS_FATTURATO, dsAmazon } from "@/domain/fatture/fatturato";
import { addGiorni, inizioSettimana } from "@/domain/forecast/settimane";
import { settimanaAmazon } from "@/lib/costo-pacco/periods";
import { forecastPerGiorno, type FonteRotte, type GiornoStorico, type GruppoForecast, type PerTipo } from "@/domain/forecast/previsioneRotte";

// Lo storico per la previsione delle rotte: per ogni giorno e station le rotte vere (una sola fonte, nell'ordine del sito:
// fattura, poi Harmony, poi giro) e il forecast com'era. Le somme le fa il database; il risultato sta in cache.

export type StoricoRotte = { oggi: string; giorni: GiornoStorico[]; /** ultimo giorno in fattura per station */ fatturatoFinoAl: Record<string, string>; /** fino a che giorno ci sono le rotte vere */ rotteFinoAl: string | null };

/** Fin dove si legge il forecast: undici settimane, quante ne guarda «Guarda avanti», e sempre oltre la fine del mese prossimo (pagina Riunione). */
export const GIORNI_AVANTI = 76;

async function leggi(oggi: string): Promise<StoricoRotte> {
  // quasi due anni indietro: servono le stesse settimane di un anno fa, anche per provare sullo storico la stima «un anno fa × andamento»
  const da = addGiorni(oggi, -660), a = addGiorni(inizioSettimana(oggi), GIORNI_AVANTI); // un po' dell'anno prima per i primi rapporti; oltre la prossima settimana per sapere fin dove arriva il forecast (un giorno dentro l'orizzonte senza righe è un festivo, non un dato che manca)
  const [vers, gruppi, tagli] = await Promise.all([
    versioniForecast(),
    db.$queryRaw<{ fileId: string; station: string; data: Date; nd: number; swa: number; cargo: number; sda: number; sdb: number; sdc: number }[]>`
      select "fileId", station, data,
        coalesce(sum(routes) filter (where left(classe, 3) <> 'SD_'), 0)::float8 nd,
        coalesce(sum(routes) filter (where classe = 'ND_SWA'), 0)::float8 swa,
        coalesce(sum(routes) filter (where classe = 'ND_CARGOBIKE'), 0)::float8 cargo,
        coalesce(sum(routes) filter (where left(classe, 3) = 'SD_' and (cycle ~* 'SD_A' or (cycle !~* 'SD_[ABC]' and substr(classe, 4, 1) = 'A'))), 0)::float8 sda,
        coalesce(sum(routes) filter (where left(classe, 3) = 'SD_' and (cycle ~* 'SD_B' or (cycle !~* 'SD_[ABC]' and substr(classe, 4, 1) = 'B'))), 0)::float8 sdb,
        coalesce(sum(routes) filter (where left(classe, 3) = 'SD_' and not (cycle ~* 'SD_[AB]' or (cycle !~* 'SD_[ABC]' and substr(classe, 4, 1) in ('A', 'B')))), 0)::float8 sdc
      from "ForecastRoute" where classe <> 'NON_MAPPATO' and data >= ${new Date(`${da}T00:00:00Z`)} and data <= ${new Date(`${a}T00:00:00Z`)}
      group by 1, 2, 3`,
    datiTagli(null),
  ]);
  const fc = forecastPerGiorno(vers, gruppi.map((g): GruppoForecast => ({ fileId: g.fileId, ds: dsAmazon(g.station), data: g.data.toISOString().slice(0, 10), nd: g.nd, swa: g.swa, cargo: g.cargo, sdA: g.sda, sdB: g.sdb, sdC: g.sdc })));

  // 1. fattura: le rotte fatturate per giorno e station (le stesse di «Tagli della mattina» e di Fatturato)
  const rotte = new Map<string, { rotte: number; fonte: FonteRotte; tipi: PerTipo; furgoni?: PerTipo }>(), fino: Record<string, string> = {};
  for (const r of tagli.righe) {
    if (r.data < da || r.fatturate <= 0) continue;
    rotte.set(`${r.ds}|${r.data}`, { rotte: r.fatturate, fonte: "fattura", tipi: r.tipi, furgoni: r.furgoni });
    if (!fino[r.ds] || r.data > fino[r.ds]) fino[r.ds] = r.data;
  }
  // 2. dopo l'ultima fattura: Harmony dove c'è, altrimenti il giro (stessi conti di «Rotte contro forecast»), settimana per settimana
  const primaScoperta = Object.values(fino).length ? addGiorni(Object.values(fino).sort()[0], 1) : addGiorni(oggi, -21);
  const questa = inizioSettimana(oggi), settimane: string[] = [];
  for (let s = inizioSettimana(primaScoperta < addGiorni(oggi, -35) ? addGiorni(oggi, -35) : primaScoperta); s <= questa; s = addGiorni(s, 7)) settimane.push(s);
  const lette = await Promise.all(settimane.map((s) => rotteForecastSettimana(oggi, s === questa ? undefined : settimanaAmazon(s).etichetta).catch(() => null)));
  for (const w of lette) {
    if (!w) continue;
    for (const st of w.stazioni) for (const g of st.dettaglio) {
      const k = `${st.stazione}|${g.data}`;
      if (!rotte.has(k)) rotte.set(k, { rotte: g.rotte.next + g.rotte.same + g.rotte.mfn, fonte: g.fonte === "giro" ? "giro" : "harmony", tipi: { next: g.rotte.next, mfn: g.rotte.mfn, same: g.rotte.same } });
    }
    // oggi: rotte in programma, provvisorie
    if (w.oggi) for (const x of w.oggi.perStazione) { const k = `${x.stazione}|${w.oggi.data}`; if (!rotte.has(k)) rotte.set(k, { rotte: x.rotte.next + x.rotte.same + x.rotte.mfn, fonte: "oggi", tipi: { next: x.rotte.next, mfn: x.rotte.mfn, same: x.rotte.same } }); }
  }

  const giorni: GiornoStorico[] = [];
  for (const ds of DS_FATTURATO) for (let d = da; d <= a; d = addGiorni(d, 1)) {
    const k = `${ds}|${d}`, r = rotte.get(k), f = fc.get(k);
    if (!r && !f) continue;
    giorni.push({ data: d, ds, rotte: r?.rotte ?? null, fonte: r?.fonte ?? null, rotteTipi: r?.tipi ?? null, furgoniTipi: r?.furgoni ?? null, uso: f?.uso ?? null, settimana: f?.settimana ?? null, prima: f?.prima ?? null, tipi: f?.tipi, furgoni: f?.furgoni });
  }
  const conRotte = giorni.filter((g) => g.rotte !== null && g.fonte !== "oggi").map((g) => g.data).sort();
  return { oggi, giorni, fatturatoFinoAl: fino, rotteFinoAl: conRotte.at(-1) ?? null };
}

/** Lo storico delle rotte e del forecast, in cache finché non cambiano i dati (al massimo un'ora). */
export async function storicoRotte(oggi = oggiRoma()): Promise<StoricoRotte> {
  const v = await versioneDati();
  return unstable_cache(() => leggi(oggi), ["previsione-rotte", "9", oggi, v], { revalidate: 3600 })();
}
