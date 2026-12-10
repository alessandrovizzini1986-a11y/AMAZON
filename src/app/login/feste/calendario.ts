/**
 * Le feste dell'anno sulla pagina di accesso, oltre al Natale (che ha la neve e il pupazzo): Carnevale, Pasqua e
 * Ferragosto. In quei giorni il furgoncino si traveste e scendono coriandoli o petali. Puro, nel browser e nei test.
 * A Carnevale il furgoncino porta la maschera della regione: quella della sede (Balanzone, Bologna) oppure, se la
 * persona ha già dato la posizione per il meteo, quella del posto più vicino (nessuna nuova richiesta, nessuna rete).
 */
export type Festa = "carnevale" | "pasqua" | "ferragosto";

/** Domenica di Pasqua (calcolo gregoriano di Meeus/Jones/Butcher). */
export function pasqua(anno: number): Date {
  const a = anno % 19, b = Math.floor(anno / 100), c = anno % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mese = Math.floor((h + l - 7 * m + 114) / 31), giorno = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(anno, mese - 1, giorno, 12);
}
const piuGiorni = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
const stessoGiornoODopo = (d: Date, x: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()) >= new Date(x.getFullYear(), x.getMonth(), x.getDate());
const entro = (d: Date, da: Date, a: Date) => stessoGiornoODopo(d, da) && stessoGiornoODopo(a, d);

/** La festa del giorno: Carnevale dal giovedì grasso al martedì grasso, Pasqua dal venerdì santo a Pasquetta, Ferragosto dal 14 al 16 agosto. */
export function festaDelGiorno(d: Date): Festa | null {
  const p = pasqua(d.getFullYear());
  if (entro(d, piuGiorni(p, -52), piuGiorni(p, -47))) return "carnevale";
  if (entro(d, piuGiorni(p, -2), piuGiorni(p, 1))) return "pasqua";
  if (d.getMonth() === 7 && d.getDate() >= 14 && d.getDate() <= 16) return "ferragosto";
  return null;
}

export type Cappello = "bicorno" | "tricorno" | "cono" | "feluca" | "piuma" | "berretto" | "nessuno";
export type Maschera = { id: string; nome: string; dove: string; corpo: string; motivo?: "rombi" | "scacchi" | "righe" | "toppe"; secondo?: string; cappello: Cappello; coloreCappello: string; mascherina: string | null; frase: string };
/** Le maschere tradizionali, ciascuna con un posto: si sceglie quella del posto più vicino. */
export const MASCHERE: (Maschera & { lat: number; lon: number })[] = [
  { id: "balanzone", nome: "Balanzone", dove: "Bologna", lat: 44.49, lon: 11.34, corpo: "#1b1b1f", secondo: "#ffffff", cappello: "feluca", coloreCappello: "#111", mascherina: "#111", frase: "Sono il dottor Balanzone, la maschera di Bologna 🎓" },
  { id: "arlecchino", nome: "Arlecchino", dove: "Bergamo", lat: 45.7, lon: 9.67, corpo: "#e2574c", motivo: "rombi", secondo: "#2a9d8f", cappello: "bicorno", coloreCappello: "#1b1b1f", mascherina: "#1b1b1f", frase: "Arlecchino servitore di due padroni… e di otto station!" },
  { id: "meneghino", nome: "Meneghino", dove: "Milano", lat: 45.46, lon: 9.19, corpo: "#7a5230", secondo: "#2e7d4f", cappello: "tricorno", coloreCappello: "#1b1b1f", mascherina: null, frase: "Meneghino, la maschera di Milano: ghe pensi mi!" },
  { id: "gianduja", nome: "Gianduja", dove: "Torino", lat: 45.07, lon: 7.69, corpo: "#8a5a35", secondo: "#c9302c", cappello: "tricorno", coloreCappello: "#2b2b2b", mascherina: null, frase: "Gianduja da Torino: un gianduiotto per il lavoro? 🍫" },
  { id: "pantalone", nome: "Pantalone", dove: "Venezia", lat: 45.44, lon: 12.33, corpo: "#b3261e", secondo: "#1b1b1f", cappello: "berretto", coloreCappello: "#b3261e", mascherina: "#5a3a22", frase: "Pantalone da Venezia: i conti devono tornare, eh! 💰" },
  { id: "spaventa", nome: "Capitan Spaventa", dove: "Genova", lat: 44.41, lon: 8.93, corpo: "#c9302c", motivo: "righe", secondo: "#f5b700", cappello: "piuma", coloreCappello: "#1b1b1f", mascherina: "#7a4a2a", frase: "Capitan Spaventa: non ho paura di nessuna consegna!" },
  { id: "stenterello", nome: "Stenterello", dove: "Firenze", lat: 43.77, lon: 11.25, corpo: "#2e5fa8", secondo: "#f5c518", cappello: "tricorno", coloreCappello: "#1b1b1f", mascherina: null, frase: "Stenterello da Firenze: icché si consegna oggi?" },
  { id: "burlamacco", nome: "Burlamacco", dove: "Viareggio", lat: 43.87, lon: 10.25, corpo: "#e2574c", motivo: "scacchi", secondo: "#ffffff", cappello: "bicorno", coloreCappello: "#1b1b1f", mascherina: null, frase: "Burlamacco dal Carnevale di Viareggio! 🎭" },
  { id: "rugantino", nome: "Rugantino", dove: "Roma", lat: 41.9, lon: 12.5, corpo: "#f4f1ea", secondo: "#c9302c", cappello: "berretto", coloreCappello: "#1b1b1f", mascherina: null, frase: "Rugantino da Roma: annamo a consegna'!" },
  { id: "pulcinella", nome: "Pulcinella", dove: "Napoli", lat: 40.85, lon: 14.27, corpo: "#ffffff", secondo: "#e9e9e9", cappello: "cono", coloreCappello: "#ffffff", mascherina: "#111", frase: "Pulcinella da Napoli: 'a consegna è sacra! 🍕" },
  { id: "farinella", nome: "Farinella", dove: "Putignano", lat: 40.85, lon: 17.12, corpo: "#f5c518", motivo: "toppe", secondo: "#3f9b4f", cappello: "cono", coloreCappello: "#3f9b4f", mascherina: null, frase: "Farinella dal Carnevale di Putignano, Puglia!" },
  { id: "giangurgolo", nome: "Giangurgolo", dove: "Calabria", lat: 38.91, lon: 16.59, corpo: "#c9302c", motivo: "righe", secondo: "#f5c518", cappello: "cono", coloreCappello: "#c9302c", mascherina: "#7a4a2a", frase: "Giangurgolo dalla Calabria: che fame di pacchi!" },
  { id: "peppenappa", nome: "Peppe Nappa", dove: "Sicilia", lat: 38.12, lon: 13.36, corpo: "#8ec5e8", secondo: "#ffffff", cappello: "berretto", coloreCappello: "#ffffff", mascherina: null, frase: "Peppe Nappa dalla Sicilia: piano piano, ma ci arrivo!" },
  { id: "mamuthones", nome: "Mamuthones", dove: "Sardegna", lat: 40.2, lon: 9.2, corpo: "#2b2420", motivo: "toppe", secondo: "#3a302a", cappello: "nessuno", coloreCappello: "#111", mascherina: "#1b1b1f", frase: "I Mamuthones di Mamoiada: senti i campanacci? 🔔" },
];
export const MASCHERA_SEDE = MASCHERE[0];

/** La maschera del posto più vicino (distanza approssimata: bastano i gradi). */
export function mascheraVicina(lat: number, lon: number): Maschera {
  let best = MASCHERE[0], dist = Infinity;
  for (const m of MASCHERE) { const d = (m.lat - lat) ** 2 + ((m.lon - lon) * Math.cos((lat * Math.PI) / 180)) ** 2; if (d < dist) { dist = d; best = m; } }
  return best;
}

export const FRASI_FESTA: Record<Festa, string[]> = {
  carnevale: ["A Carnevale ogni scherzo vale! 🎭", "Coriandoli nel furgone? Poi si puliscono…", "Martedì grasso: chiacchiere per tutti!"],
  pasqua: ["Buona Pasqua! 🐣", "Uova di cioccolato in consegna? 🥚", "Pasquetta: i furgoni fanno la gita?"],
  ferragosto: ["Buon Ferragosto! 🏖️", "Chi lavora oggi merita un gelato 🍦", "Acqua e crema solare in cabina!"],
};
