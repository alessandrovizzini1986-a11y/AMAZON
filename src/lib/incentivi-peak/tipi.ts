// Tipi del modulo Incentivi Peak. Date sempre 'YYYY-MM-DD' (giorno di servizio, nessun fuso).

export type Linea = 'ND' | 'SD';
/** Da dove arriva il numero di rotte del giorno. Ordine di affidabilita': fattura > portale > forecast > manuale. */
export type Fonte = 'fattura' | 'portale' | 'forecast' | 'manuale';

export interface RotteGiorno { data: string; ds: string; linea: Linea; rotte: number; fonte: Fonte }

/** Capacity Reliability del giorno. Se manca, il calcolo assume CR 100% e lo segnala. */
export interface CrGiorno { data: string; ds: string; linea: Linea; cr100: boolean }

export interface Livello { livello: number; da: number; euroCr100: number; euroCrSotto: number }

export interface ParametriPeak {
  nome: string;
  p1: { da: string; a: string };
  p2: { da: string; a: string };
  /** Chiave "DS LINEA", es. "DLO4 ND". Una DS senza baseline ha solo il P1 (es. DVN5, DVN6). */
  baseline: Record<string, number>;
  p1EuroRotta: Record<Linea, number>;
  livelli: Record<Linea, Livello[]>;
  arrotondamento: 'eccesso' | 'difetto' | 'matematico';
  regolaCrP1: 'giornaliera' | 'settimanale';
  /** |delta| sotto questa cifra = OK */
  sogliaEsitoEuro: number;
  /** FAQ D16: ricorso entro N giorni dall'emissione */
  giorniRicorso: number;
  /** FAQ D15: la fattura incentivo arriva N settimane dopo */
  settimaneRitardoFattura: number;
  /** Descrizioni della riga fattura che identificano l'incentivo Peak */
  descrizioniFatturaIncentivo: string[];
  /** DS da calcolare. Le altre si scartano con avviso. */
  stazioni: string[];
}

export interface RigaCalcolo {
  settimana: string;          // "2026-W42" settimana Amazon (dom-sab)
  inizio: string;             // domenica
  ds: string; linea: Linea; chiave: string;
  fonte: Fonte | 'misto';
  giorniLavorati: number; rotteSettimana: number; media: number;
  baseline: number | null; fattore: number | null; livello: number;
  euroCr100: number; euroCrSotto: number;
  giorniCr100: number; rotteCr100: number; incrementaliCr100: number;
  giorniCrSotto: number; rotteCrSotto: number; incrementaliCrSotto: number;
  p2: number; rotteP1: number; p1: number; totale: number;
  /** rotte da aggiungere nella settimana per salire di livello (null se gia' al massimo o senza baseline) */
  rottePerLivelloSu: number | null;
  /** rotte che basta perdere per scendere di livello (null se livello 0) */
  rottePerLivelloGiu: number | null;
  avvisi: string[];
}

export interface FatturaIncentivo {
  numero: string; ds: string;
  /** "Data" della riga fattura: per gli incentivi e' la domenica di inizio settimana di servizio */
  dataPeriodo: string;
  dataEmissione: string | null;
  importoNetto: number;
  stato?: string | null;      // stato portale; "in revisione" = provvisoria
  descrizione?: string;
}

export type Esito =
  | 'OK' | 'Stima: rotte non fatturate' | 'In attesa di fattura' | 'Fattura mancante'
  | 'P1 non ancora pagato' | 'Pagato in meno: valuta ricorso' | 'Pagato in più: controlla rotte'
  | 'Dati rotte provvisori';

export interface RigaVerifica {
  settimana: string; inizio: string; ds: string;
  calcolatoP1: number; calcolatoP2: number; calcolato: number;
  pagato: number | null; delta: number | null; deltaPct: number | null;
  esito: Esito;
  fatture: string[];
  dataFatturaAttesa: string;
  scadenzaRicorso: string | null;
  /** delta tradotto in rotte ND/SD equivalenti (indicativo) */
  rotteEquivalentiDelta: number | null;
  fonte: Fonte | 'misto' | 'nessuna';
  note: string[];
}
