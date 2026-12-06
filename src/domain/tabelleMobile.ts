/**
 * Tabelle su telefono: sotto i 640 px ogni riga diventa una scheda e ogni cella una riga "colonna → valore"
 * (regole in globals.css, etichette messe da components/TabelleMobile). Qui il calcolo puro delle etichette.
 */
export type CellaTesta = { testo: string; colSpan?: number; rowSpan?: number };

/**
 * Etichetta di ogni colonna da un'intestazione anche su più righe, con celle unite in orizzontale e in verticale.
 * Con un gruppo sopra ("Fatturato €" su tre colonne) l'etichetta è "Fatturato € · ottobre".
 */
export function etichetteColonne(righe: CellaTesta[][]): string[] {
  const griglia: (string | undefined)[][] = righe.map(() => []);
  righe.forEach((riga, r) => {
    let c = 0;
    for (const cella of riga) {
      while (griglia[r][c] !== undefined) c++;
      const cs = Math.max(1, cella.colSpan ?? 1), rs = Math.max(1, cella.rowSpan ?? 1);
      for (let i = 0; i < rs && r + i < righe.length; i++) for (let j = 0; j < cs; j++) griglia[r + i][c + j] = cella.testo.trim();
      c += cs;
    }
  });
  const n = Math.max(0, ...griglia.map((g) => g.length));
  return Array.from({ length: n }, (_, c) => {
    const parti: string[] = [];
    for (const g of griglia) { const t = g[c]; if (t && parti.at(-1) !== t) parti.push(t); }
    return parti.join(" · ");
  });
}

/** Etichetta della cella che parte dalla colonna `inizio` (le celle unite prendono la prima colonna). */
export const etichettaCella = (etichette: string[], inizio: number) => etichette[inizio] ?? "";
