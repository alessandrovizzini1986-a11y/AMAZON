import { situazioneConWind, type Sim, type Situazione, type Telefono } from "@/domain/telefoni/censimento";

// Conti della pagina Telefoni e SIM. Si fanno sul server su TUTTE le righe: alla pagina arrivano
// i numeri già pronti e solo le prime righe dell'elenco (il resto si carica quando serve).

export type SimVista = Omit<Sim, "pin" | "puk" | "fonti"> & { haPin: boolean; haPuk: boolean; fonti: string; manuale: Situazione | null };
export type TelVista = Omit<Telefono, "fonti"> & { fonti: string; manuale: Situazione | null };

export const STATIONS = ["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1", "GLS"];

/** Righe mostrate subito in ogni elenco: le altre si aprono con il pulsante, con i filtri o con la ricerca. */
export const RIGHE_SUBITO = 40;

/** Situazione calcolata dai file (auto) e quella che vale (sit): la correzione a mano vince. */
export function conSituazione<T extends { inWind: boolean; statoWind: string | null; stato: string | null; note: string | null; assegnatario: string | null; manuale: Situazione | null }>(x: T): T & { auto: Situazione; sit: Situazione } {
  const auto = situazioneConWind(x);
  return { ...x, auto, sit: x.manuale ?? auto };
}

type Conta = { station: string | null; sit: Situazione };
export type RigaStation = { s: string; att: number; ass: number; rot: number; sco: number; nd: number; dis: number; sim: number };

/** Telefoni e SIM attivi per station: totale, assegnati, a rotazione, scorta, stato non indicato. */
export function righeStation(telefoni: Conta[], sim: Conta[]): RigaStation[] {
  const sta = [...STATIONS, "?"];
  const conta = (xs: Conta[], s: string, f: (x: Situazione) => boolean) => xs.filter((x) => (x.station ?? "?") === s && f(x.sit)).length;
  return sta.map((s) => ({ s, att: conta(telefoni, s, (x) => x !== "DISMESSO"), ass: conta(telefoni, s, (x) => x === "ASSEGNATO"), rot: conta(telefoni, s, (x) => x === "ROTAZIONE"), sco: conta(telefoni, s, (x) => x === "SCORTA"), nd: conta(telefoni, s, (x) => x === "ATTIVO"), dis: conta(telefoni, s, (x) => x === "DISMESSO"), sim: conta(sim, s, (x) => x !== "DISMESSO") })).filter((r) => r.att || r.dis || r.sim);
}

export type Riepilogo = {
  sim: number; telefoni: number;
  simWind: number; simWindCensite: number; simWindNonCensite: number;
  telAttivi: number; telWind: number; telWindNonCensiti: number; telDismessi: number;
  conPin: number; conPuk: number;
  /** quante SIM e quanti telefoni passano i filtri di partenza ("Solo attivi") */
  simAttive: number;
  station: RigaStation[];
  /** valori della tendina "Stato nel file", per scheda */
  statiSim: string[]; statiTel: string[];
};

export function riepiloga(simDb: SimVista[], telDb: TelVista[]): { riepilogo: Riepilogo; subito: { sim: SimVista[]; telefoni: TelVista[] } } {
  const sim = simDb.map(conSituazione), telefoni = telDb.map(conSituazione);
  const simW = sim.filter((x) => x.inWind), telW = telefoni.filter((x) => x.inWind);
  const stati = (xs: { stato: string | null }[]) => [...new Set(xs.map((x) => x.stato ?? "—"))].sort();
  const attive = (i: number) => sim[i].sit !== "DISMESSO", attivi = (i: number) => telefoni[i].sit !== "DISMESSO";
  const telAttivi = telefoni.filter((x) => x.sit !== "DISMESSO").length;
  return {
    riepilogo: {
      sim: sim.length, telefoni: telefoni.length,
      simWind: simW.length, simWindCensite: simW.filter((x) => x.fonti).length, simWindNonCensite: simW.filter((x) => !x.fonti).length,
      telAttivi, telWind: telW.length, telWindNonCensiti: telW.filter((x) => !x.fonti).length, telDismessi: telefoni.length - telAttivi,
      conPin: sim.filter((x) => x.haPin).length, conPuk: sim.filter((x) => x.haPuk).length,
      simAttive: sim.filter((x) => x.sit !== "DISMESSO").length,
      station: righeStation(telefoni, sim),
      statiSim: stati(sim), statiTel: stati(telefoni),
    },
    subito: { sim: simDb.filter((_, i) => attive(i)).slice(0, RIGHE_SUBITO), telefoni: telDb.filter((_, i) => attivi(i)).slice(0, RIGHE_SUBITO) },
  };
}
