/**
 * Meteo della pagina di accesso fuori dalle feste (docs/ux-guida/PROMPT_meteo_login.md). Puro: niente rete né browser.
 * Dati da Open-Meteo (codici WMO). Si legge al massimo ogni 30 minuti; senza posizione vale la sede (Bologna).
 */
export const TIPI = ["sole", "nuvole", "pioggia", "neve", "grandine", "temporale", "nebbia"] as const;
export type TipoMeteo = (typeof TIPI)[number];
export type Meteo = { tipo: TipoMeteo; notte: boolean; forza: number; vento: number; temperatura: number | null; dove: string };

export const SEDE = { lat: 44.49, lon: 11.34, nome: "Bologna" };
export const CHIAVE_METEO = "fleet:meteo";
export const CHIAVE_POSIZIONE = "fleet:meteo-posizione"; // "si" | "no": la risposta data, per non richiedere
export const VALIDO_MINUTI = 30;

/** Dal codice WMO al tipo di meteo della pagina, con la forza (0,3 leggera … 1 forte). */
export function daCodice(codice: number): { tipo: TipoMeteo; forza: number } {
  if (codice <= 1) return { tipo: "sole", forza: codice === 0 ? 1 : 0.7 };
  if (codice <= 3) return { tipo: "nuvole", forza: codice === 2 ? 0.5 : 1 };
  if (codice === 45 || codice === 48) return { tipo: "nebbia", forza: codice === 48 ? 1 : 0.75 };
  if (codice >= 51 && codice <= 57) return { tipo: "pioggia", forza: 0.3 + ((codice - 51) % 4) * 0.1 }; // pioviggine
  if (codice >= 61 && codice <= 67) return { tipo: "pioggia", forza: codice <= 61 || codice === 66 ? 0.5 : codice <= 63 ? 0.75 : 1 };
  if (codice >= 80 && codice <= 82) return { tipo: "pioggia", forza: codice === 80 ? 0.55 : codice === 81 ? 0.8 : 1 };
  if (codice >= 71 && codice <= 77) return { tipo: "neve", forza: codice <= 71 ? 0.5 : codice <= 73 ? 0.75 : 1 };
  if (codice === 85 || codice === 86) return { tipo: "neve", forza: codice === 85 ? 0.7 : 1 };
  if (codice === 95) return { tipo: "temporale", forza: 1 };
  if (codice === 96 || codice === 99) return { tipo: "grandine", forza: codice === 99 ? 1 : 0.75 };
  return { tipo: "nuvole", forza: 0.6 };
}

/** Risposta di Open-Meteo (campo `current`) → meteo della pagina; null se la risposta non è quella attesa. */
export function daRisposta(r: unknown, dove: string): Meteo | null {
  const c = (r as { current?: Record<string, unknown> } | null)?.current;
  if (!c || typeof c.weather_code !== "number") return null;
  const { tipo, forza } = daCodice(c.weather_code);
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  return { tipo, forza, notte: c.is_day === 0, vento: n(c.wind_speed_10m) ?? 0, temperatura: n(c.temperature_2m), dove };
}

/** Indirizzo della chiamata: coordinate arrotondate a 2 decimali (circa 1 km), mai di più. */
export function urlMeteo(lat: number, lon: number): string {
  const r = (x: number) => (Math.round(x * 100) / 100).toFixed(2);
  return `https://api.open-meteo.com/v1/forecast?latitude=${r(lat)}&longitude=${r(lon)}&current=weather_code,is_day,temperature_2m,wind_speed_10m&timezone=auto`;
}

/** Copia nel browser ancora buona? (stesso posto e meno di 30 minuti) */
export const copiaValida = (c: { ora: number; dove: string } | null, dove: string, ora: number) => !!c && c.dove === dove && ora - c.ora < VALIDO_MINUTI * 60_000;

/** Per provarlo: /login?meteo=sole|nuvole|pioggia|neve|grandine|temporale|nebbia|notte (anche con «-notte», es. pioggia-notte). */
export function meteoDiProva(v: string | null): Meteo | null {
  if (!v) return null;
  const [t, n] = v.toLowerCase().split("-");
  if (t === "notte") return { tipo: "sole", forza: 1, notte: true, vento: 5, temperatura: null, dove: "prova" };
  if (!(TIPI as readonly string[]).includes(t)) return null;
  return { tipo: t as TipoMeteo, forza: 1, notte: n === "notte", vento: t === "pioggia" || t === "temporale" ? 25 : 8, temperatura: null, dove: "prova" };
}

/** Il tema di luce della pagina: più luminosa con il sole, più scura con pioggia e temporale, scura di notte. */
export function temaDi(m: Meteo): string {
  if (m.notte) return "notte";
  if (m.tipo === "sole") return "sole";
  if (m.tipo === "nuvole" || m.tipo === "nebbia") return m.tipo;
  if (m.tipo === "neve") return "neve";
  return "pioggia"; // pioggia, grandine, temporale
}
