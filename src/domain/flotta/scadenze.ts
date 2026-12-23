/**
 * Scadenze dei mezzi (bollo, revisione, assicurazione) e avvisi: un mese prima, poi a 2 settimane, 1 settimana e
 * 1 giorno (indicazione del titolare, 9/12/2026), e una volta quando è scaduta. Se il lavoro notturno salta un giorno
 * si manda solo l'avviso più recente, non tutti quelli persi.
 */
export const TIPI_SCADENZA = ["BOLLO", "REVISIONE", "ASSICURAZIONE"] as const;
export type TipoScadenza = (typeof TIPI_SCADENZA)[number];
export const NOME_SCADENZA: Record<TipoScadenza, string> = { BOLLO: "Bollo", REVISIONE: "Revisione", ASSICURAZIONE: "Assicurazione" };
/** Giorni prima della scadenza in cui parte l'avviso. */
export const SOGLIE = [30, 14, 7, 1] as const;
export const SCADUTA = -1;

const giorno = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
export const giorniA = (oggi: string, scadenza: string) => Math.round((giorno(scadenza) - giorno(oggi)) / 864e5);

/** La soglia raggiunta oggi (la più vicina alla scadenza), o null se mancano più di 30 giorni. */
export function sogliaRaggiunta(oggi: string, scadenza: string): number | null {
  const g = giorniA(oggi, scadenza);
  if (g < 0) return SCADUTA;
  const s = [...SOGLIE].sort((a, b) => a - b).find((x) => g <= x);
  return s ?? null;
}

export type ScadenzaMezzo = { vehicleId: string; targa: string; station: string; tipo: TipoScadenza; scadenza: string };

export type MezzoConDate = {
  id: string; targa: string; station: string; stato: string; proprieta: boolean;
  /** date AAAA-MM-GG, null = non scritta nella scheda */
  scadenzaBollo: string | null; prossimaRevisione: string | null; scadenzaAssicurazione: string | null;
};

/**
 * Quali scadenze contano per un mezzo: la regola unica per il semaforo, gli avvisi e l'elenco dei Mezzi. Solo i non dismessi;
 * bollo e assicurazione di chi ha la data; la revisione solo dei mezzi di proprietà (quella dei mezzi a noleggio la segue il
 * noleggiatore). Un mezzo senza date non compare: manca, non è «a posto». La scheda del mezzo mostra la revisione di tutti.
 */
export const scadenzeDeiMezzi = (mezzi: MezzoConDate[]): ScadenzaMezzo[] =>
  mezzi.filter((m) => m.stato !== "DISMESSO").flatMap((m) =>
    ([["BOLLO", m.scadenzaBollo], ["REVISIONE", m.proprieta ? m.prossimaRevisione : null], ["ASSICURAZIONE", m.scadenzaAssicurazione]] as [TipoScadenza, string | null][])
      .filter((x): x is [TipoScadenza, string] => !!x[1])
      .map(([tipo, d]) => ({ vehicleId: m.id, targa: m.targa, station: m.station, tipo, scadenza: d.slice(0, 10) })));

/** Avvisi da mandare oggi: soglia raggiunta e non ancora avvisata per quella scadenza. */
export function avvisiDovuti(oggi: string, scadenze: ScadenzaMezzo[], gia: Set<string>): (ScadenzaMezzo & { soglia: number; giorni: number })[] {
  return scadenze.flatMap((s) => {
    const soglia = sogliaRaggiunta(oggi, s.scadenza);
    if (soglia === null || gia.has(chiaveAvviso(s, soglia))) return [];
    return [{ ...s, soglia, giorni: giorniA(oggi, s.scadenza) }];
  });
}
export const chiaveAvviso = (s: Pick<ScadenzaMezzo, "vehicleId" | "tipo" | "scadenza">, soglia: number) => `${s.vehicleId}|${s.tipo}|${s.scadenza.slice(0, 10)}|${soglia}`;

/** Frase dell'avviso: "Bollo di GD076DP (DLO2) scade tra 14 giorni, il 31/12/2026". */
export function testoAvviso(a: { targa: string; station: string; tipo: TipoScadenza; scadenza: string; giorni: number }): string {
  const data = a.scadenza.slice(0, 10).split("-").reverse().join("/");
  const quando = a.giorni < 0 ? `è ${a.tipo === "BOLLO" ? "scaduto" : "scaduta"} il ${data}` : a.giorni === 0 ? `scade oggi (${data})` : a.giorni === 1 ? `scade domani (${data})` : `scade tra ${a.giorni} giorni, il ${data}`;
  return `${NOME_SCADENZA[a.tipo]} di ${a.targa} (${a.station}) ${quando}`;
}
