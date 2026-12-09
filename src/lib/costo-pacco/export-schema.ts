// Lettura e validazione del file prodotto da estrattore/estrai_portale_amazon.js (formato fleetdsp-amazon-portale/v1).
// Gira nel browser: il file non va mai caricato sul server, solo le righe validate.

export const FORMATO = 'fleetdsp-amazon-portale/v1';

export const COLONNE = {
  stazione_giorno: ['data', 'stazione', 'spediti', 'consegnati', 'dnr', 'rotte_completate', 'rotte_next_day', 'rts', 'tentativi', 'rts_cliente_assente', 'rts_attivita_chiusa', 'rts_accesso', 'rts_indirizzo', 'non_sul_furgone', 'rifiutati'],
  stazione_settimana: ['anno', 'settimana_amazon', 'stazione', 'spediti', 'consegnati', 'dnr', 'rotte_completate', 'rotte_next_day', 'rts', 'tentativi', 'rts_cliente_assente', 'rts_attivita_chiusa', 'rts_accesso', 'rts_indirizzo', 'non_sul_furgone', 'rifiutati'],
  driver_giorno: ['data', 'stazione', 'transporter_id', 'nome', 'spediti', 'consegnati', 'dnr', 'rts', 'rts_cliente_assente', 'rts_attivita_chiusa', 'rifiutati', 'pod_opportunita', 'pod_ok'],
  driver_settimana: ['anno', 'settimana_amazon', 'stazione', 'transporter_id', 'nome', 'spediti', 'consegnati', 'dnr', 'rts', 'rts_cliente_assente', 'rts_attivita_chiusa', 'rifiutati', 'pod_opportunita', 'pod_ok'],
  rotte_giorno: ['data', 'stazione', 'route_code', 'tipo_servizio', 'transporter_id', 'n_driver', 'stop_totali', 'stop_completati', 'stop_tentati', 'stop_annullati', 'consegne_totali', 'consegne_completate', 'consegne_riuscite', 'pickup_totali', 'pickup_completati', 'pacchi_consegnati', 'pacchi_resi', 'pacchi_rimanenti', 'durata_rotta', 'durata_blocco_min', 'partenza_pianificata_utc', 'inizio_itinerario_utc', 'stato_itinerario'],
} as const;
export type NomeTabella = keyof typeof COLONNE;
export const TABELLE_OBBLIGATORIE: NomeTabella[] = ['stazione_giorno', 'stazione_settimana'];

export interface Tabella { colonne: string[]; righe: (string | number)[][]; nota?: string }
export interface ExportPortale {
  formato: string; versione_estrattore: string; generato_il: string;
  periodo: { da: string; a: string };
  dsp: { codice: string; nome: string; companyId: string; providerId?: string };
  stazioni: { codice: string; nome: string; serviceAreaId: string; spediti_periodo: number }[];
  tabelle: Partial<Record<NomeTabella, Tabella>>;
  controlli: Record<string, unknown>;
}

export type Riga<T extends NomeTabella> = { [K in (typeof COLONNE)[T][number]]: string | number };

export interface EsitoValidazione { ok: boolean; errori: string[]; avvisi: string[] }

const TESTO = new Set(['data', 'stazione', 'transporter_id', 'nome', 'route_code', 'tipo_servizio', 'partenza_pianificata_utc', 'inizio_itinerario_utc', 'stato_itinerario']);

export function validaExport(x: unknown): EsitoValidazione {
  const errori: string[] = [], avvisi: string[] = [];
  const e = x as ExportPortale;
  if (!e || typeof e !== 'object') return { ok: false, errori: ['File non JSON o vuoto'], avvisi };
  if (e.formato !== FORMATO) errori.push(`Formato "${e.formato}" non supportato (atteso ${FORMATO})`);
  if (!e.periodo?.da || !e.periodo?.a) errori.push('Periodo mancante');
  if (!e.dsp?.codice) errori.push('Codice DSP mancante');
  for (const t of TABELLE_OBBLIGATORIE) if (!e.tabelle?.[t]) errori.push(`Tabella obbligatoria mancante: ${t}`);
  for (const [nome, tab] of Object.entries(e.tabelle ?? {}) as [NomeTabella, Tabella][]) {
    const attese = COLONNE[nome];
    if (!attese) { avvisi.push(`Tabella sconosciuta ignorata: ${nome}`); continue; }
    if (JSON.stringify(tab.colonne) !== JSON.stringify(attese)) { errori.push(`Colonne di ${nome} diverse da quelle attese`); continue; }
    tab.righe.forEach((r, i) => {
      if (r.length !== attese.length) { errori.push(`${nome} riga ${i + 1}: ${r.length} valori invece di ${attese.length}`); return; }
      attese.forEach((c, j) => {
        const v = r[j];
        if (TESTO.has(c)) { if (typeof v !== 'string') errori.push(`${nome} riga ${i + 1} ${c}: atteso testo`); }
        else if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) errori.push(`${nome} riga ${i + 1} ${c}: atteso numero >= 0`);
      });
      if (errori.length > 50) return;
    });
    if (tab.righe.length === 0) avvisi.push(`Tabella ${nome} vuota`);
  }
  const err = (e.controlli?.errori as unknown[] | undefined) ?? [];
  if (err.length) avvisi.push(`L'estrattore ha registrato ${err.length} chiamate fallite: alcuni periodi potrebbero mancare`);
  return { ok: errori.length === 0, errori: errori.slice(0, 50), avvisi };
}

export function righe<T extends NomeTabella>(e: ExportPortale, nome: T): Riga<T>[] {
  const t = e.tabelle[nome]; if (!t) return [];
  return t.righe.map(r => Object.fromEntries(t.colonne.map((c, i) => [c, r[i]])) as Riga<T>);
}
