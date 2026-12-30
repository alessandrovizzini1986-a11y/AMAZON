/**
 * I paesi e le frazioni di E3 com'è scritta la colonna «Località» nella stampa dei ritiri (tagliata a 13 lettere). Serve a dare un
 * nome alle zone di GLS, che nei file sono solo un codice. È un elenco chiuso: quello che non c'è (un ritiro fuori zona, un testo
 * scritto male) non si salva. Un paese nuovo si aggiunge qui e si rileggono le stampe (scripts/rileggi-file-gls-neon.mts). Puro.
 */
const NOMI: Record<string, string> = {
  "BOLOGNA": "Bologna", "SAN LAZZARO D": "San Lazzaro", "SAN LAZZARO": "San Lazzaro", "CASTEL MAGGIO": "Castel Maggiore", "VILLANOVA": "Villanova", "VILLANOVA DI": "Villanova",
  "CENTERGROSS": "Centergross", "PIANORO": "Pianoro", "PIANORO VECCH": "Pianoro", "CADRIANO": "Cadriano", "CASTENASO": "Castenaso", "FUNO": "Funo", "FUNO DI ARGEL": "Funo", "QUARTO INFERI": "Quarto Inferiore",
  "GRANAROLO DEL": "Granarolo", "GRANAROLO": "Granarolo", "MINERBIO": "Minerbio", "BENTIVOGLIO": "Bentivoglio", "INTERPORTO BE": "Interporto", "INTERPORTO": "Interporto", "ARGELATO": "Argelato", "ALTEDO": "Altedo",
  "RASTIGNANO": "Rastignano", "MALALBERGO": "Malalbergo", "BARICELLA": "Baricella", "MONTERENZIO": "Monterenzio", "MONGHIDORO": "Monghidoro", "LOIANO": "Loiano", "PONTICELLA": "Ponticella", "CARTERIA DI S": "Carteria di Sesto",
  "PIAN DI MACIN": "Pian di Macina", "TREBBO": "Trebbo", "TREBBO DI REN": "Trebbo", "BUDRIO": "Budrio", "MEZZOLARA": "Mezzolara", "MOLINELLA": "Molinella", "SAN BENEDETTO": "San Benedetto", "CALDERARA DI": "Calderara",
  "SALA BOLOGNES": "Sala Bolognese", "SAN GIORGIO D": "San Giorgio di Piano", "SAN PIETRO IN": "San Pietro in Casale", "OZZANO DELL'E": "Ozzano", "FARNETO": "Farneto", "LIVERGNANO": "Livergnano", "GALLIERA": "Galliera",
};
export const localitaDi = (scritta: string): string | null => { const k = scritta.trim().toUpperCase(); return Object.hasOwn(NOMI, k) ? NOMI[k] : null; };

/** Sotto questi ritiri il nome sarebbe tirato a caso. */
export const MIN_RITIRI_NOME = 10;
/**
 * Il nome di una zona dai suoi ritiri: il paese con più ritiri, e il secondo se ne ha almeno un quarto. Null = pochi ritiri, o
 * sparsi (nessun paese arriva a quattro su dieci).
 */
export function nomeDaRitiri(c: Readonly<Record<string, number>>): string | null {
  const f = Object.entries(c).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])), tot = f.reduce((s, [, n]) => s + n, 0);
  if (tot < MIN_RITIRI_NOME || f[0][1] / tot < 0.4) return null;
  return f[1] && f[1][1] / tot >= 0.25 ? `${f[0][0]} e ${f[1][0]}` : f[0][0];
}
