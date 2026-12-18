/**
 * Sintesi di «Furgoni: il mese» (titolare 18/12/2026: prima i numeri e un grafico, il resto si apre). Regole pure, senza
 * letture: tutto si ricava dalle righe che la pagina ha già (i giorni della telematica, il riepilogo per targa, lo stato
 * dello scarico). Un dato che manca resta null (si scrive «—»), mai zero.
 */
import { usato, type RiepilogoTarga } from "@/domain/telematica";

export const SENZA_STATION = "Senza station";
export const TUTTE = "TUTTE";

export type GiornoScarico = { giorno: string; scaricato: boolean; definitivo: boolean; errori: number };
/** km e furgoni di una station in un giorno; `usati` = furgoni con almeno 1 km (stessa regola dei «giorni usati») */
export type KmGiorno = { giorno: string; station: string; km: number; usati: number };

const r1 = (x: number) => Math.round(x * 10) / 10;

/** Km e furgoni usati per giorno e station, dalle stesse righe che fanno il riepilogo per targa. */
export function kmPerGiorno(giorni: { targa: string; giorno: string; km: number }[], stationDi: (targa: string) => string | null): KmGiorno[] {
  const per = new Map<string, KmGiorno>();
  for (const g of giorni) {
    const station = stationDi(g.targa) ?? SENZA_STATION, k = `${g.giorno}|${station}`;
    const x = per.get(k) ?? { giorno: g.giorno, station, km: 0, usati: 0 };
    x.km += g.km; if (usato(g)) x.usati++;
    per.set(k, x);
  }
  return [...per.values()].map((x) => ({ ...x, km: r1(x.km) })).sort((a, b) => a.giorno.localeCompare(b.giorno) || a.station.localeCompare(b.station));
}

export type SintesiFurgoni = {
  /** targhe viste dalla telematica nel mese */ targhe: number; /** con almeno un giorno usato */ usati: number; /** mai usate nel mese */ fermi: number;
  km: number | null; kmPerUsato: number | null; litri: number | null;
  /** litri ÷ km × 100 sulle sole targhe che hanno sia litri sia km (come la colonna della tabella) */ litri100km: number | null;
};

/** I numeri in testa alla pagina, dalle righe del riepilogo (già filtrate sulla station scelta). Senza righe non c'è niente da dire. */
export function sintesiFurgoni(righe: RiepilogoTarga[]): SintesiFurgoni {
  if (!righe.length) return { targhe: 0, usati: 0, fermi: 0, km: null, kmPerUsato: null, litri: null, litri100km: null };
  const usati = righe.filter((r) => r.giorniUsati > 0).length, km = righe.reduce((a, r) => a + r.km, 0);
  const conConsumo = righe.filter((r) => r.litri > 0 && r.km > 0), kmC = conConsumo.reduce((a, r) => a + r.km, 0);
  return {
    targhe: righe.length, usati, fermi: righe.length - usati, km: r1(km), kmPerUsato: usati ? r1(km / usati) : null,
    litri: r1(righe.reduce((a, r) => a + r.litri, 0)), litri100km: kmC > 0 ? r1((conConsumo.reduce((a, r) => a + r.litri, 0) / kmC) * 100) : null,
  };
}

export type StatoScarico = {
  /** giorni del mese */ giorniMese: number; /** giorni già arrivati (fino a oggi) */ passati: number; /** scaricati a giornata finita, senza errori */ definitivi: number;
  /** scaricati prima che la giornata finisse, o con errori */ provvisori: number; /** mai scaricati */ daScaricare: number;
  /** ultimo giorno con uno scarico, anche provvisorio */ finoAl: string | null; /** il mese non è finito */ inCorso: boolean; /** tutti i giorni del mese scaricati e definitivi */ completo: boolean;
};

export function statoScarico(calendario: GiornoScarico[], giorniMese: number): StatoScarico {
  const definitivi = calendario.filter((g) => g.definitivo).length, scaricati = calendario.filter((g) => g.scaricato || g.definitivo);
  return {
    giorniMese, passati: calendario.length, definitivi, provvisori: scaricati.length - definitivi, daScaricare: calendario.length - scaricati.length,
    finoAl: scaricati.length ? scaricati[scaricati.length - 1].giorno : null, inCorso: calendario.length < giorniMese, completo: giorniMese > 0 && definitivi === giorniMese,
  };
}

export type PuntoGiorno = {
  giorno: string; km: number | null; usati: number | null;
  /** definitivo = scaricato a giornata finita; provvisorio = scaricato prima o con errori; manca = già passato e senza dati; futuro = non ancora arrivato */
  stato: "definitivo" | "provvisorio" | "manca" | "futuro";
};

/**
 * Un punto per ogni giorno del mese, per il grafico dei km: la station scelta o tutte. Un giorno senza righe non ha km
 * (null, non zero); un giorno scaricato prima che finisse è provvisorio e si disegna diverso.
 */
export function serieGiorni(giorniMese: string[], calendario: GiornoScarico[], perGiorno: KmGiorno[], station: string): PuntoGiorno[] {
  const cal = new Map(calendario.map((g) => [g.giorno, g]));
  const somma = new Map<string, { km: number; usati: number }>();
  for (const x of perGiorno) {
    if (station !== TUTTE && x.station !== station) continue;
    const s = somma.get(x.giorno) ?? { km: 0, usati: 0 };
    s.km += x.km; s.usati += x.usati; somma.set(x.giorno, s);
  }
  return giorniMese.map((giorno) => {
    const c = cal.get(giorno), s = somma.get(giorno) ?? null;
    const stato = c?.definitivo ? "definitivo" : s || c?.scaricato ? "provvisorio" : c ? "manca" : "futuro";
    return { giorno, km: s ? r1(s.km) : null, usati: s ? s.usati : null, stato };
  });
}
