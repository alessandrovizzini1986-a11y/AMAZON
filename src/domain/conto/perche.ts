/**
 * Perché si muove il margine di una DS da un mese all'altro, in una frase fatta solo con i dati (prompt «sito intelligente»,
 * fase 4): niente di inventato, ogni pezzo è un conto che si rifà a mano.
 *
 * Scomposizione (esatta: i pezzi sommati danno la differenza del margine, al centesimo):
 * - effetto rotte = (rotte dopo − rotte prima) × margine per rotta del mese prima: più rotte con gli stessi numeri per rotta;
 * - effetto ricavo per rotta = rotte dopo × (ricavo per rotta dopo − prima): prezzo e mix delle rotte;
 * - per ogni voce di costo, effetto = − rotte dopo × (costo per rotta dopo − prima): la voce costa di più o di meno per rotta.
 * Nella frase vanno i due pezzi più grandi tra quelli che spingono nello stesso verso del margine, e a parte («ma») il più grande che
 * spinge al contrario, se pesa: «è salito perché i furgoni costano il 74% in più» non vuol dire niente. Gli altri restano nella tabella.
 */
export type ContoDs = { ricavi: number; costi: Record<string, number>; rotte: number };
export type Pezzo = { chiave: string; testo: string; effetto: number };
export type Spiegazione = { prima: number; dopo: number; delta: number; pezzi: Pezzo[]; frase: string };

const eur = (x: number) => `${Math.round(Math.abs(x)).toLocaleString("it-IT", { useGrouping: "always" })} €`;
const pct = (a: number, b: number) => (a ? `${b >= a ? "+" : "−"}${Math.abs(Math.round(((b - a) / a) * 100))}%` : "");
const margine = (c: ContoDs) => c.ricavi - Object.values(c.costi).reduce((a, x) => a + x, 0);

export function spiegaMargine(ds: string, prima: ContoDs, dopo: ContoDs, nomi: Record<string, string>): Spiegazione | null {
  if (!prima.rotte || !dopo.rotte) return null;
  const mP = margine(prima), mD = margine(dopo), delta = mD - mP;
  const pezzi: Pezzo[] = [];
  pezzi.push({ chiave: "rotte", testo: `rotte ${pct(prima.rotte, dopo.rotte)}, da ${Math.round(prima.rotte).toLocaleString("it-IT", { useGrouping: "always" })} a ${Math.round(dopo.rotte).toLocaleString("it-IT", { useGrouping: "always" })}`, effetto: (dopo.rotte - prima.rotte) * (mP / prima.rotte) });
  const rrP = prima.ricavi / prima.rotte, rrD = dopo.ricavi / dopo.rotte;
  pezzi.push({ chiave: "ricavi", testo: `ricavo per rotta ${pct(rrP, rrD)}`, effetto: dopo.rotte * (rrD - rrP) });
  for (const v of new Set([...Object.keys(prima.costi), ...Object.keys(dopo.costi)])) {
    const cP = (prima.costi[v] ?? 0) / prima.rotte, cD = (dopo.costi[v] ?? 0) / dopo.rotte;
    if (!cP && !cD) continue;
    pezzi.push({ chiave: v, testo: `${(nomi[v] ?? v).toLowerCase()} per rotta ${cP ? pct(cP, cD) : "nuovo"}`, effetto: -dopo.rotte * (cD - cP) });
  }
  pezzi.sort((a, b) => Math.abs(b.effetto) - Math.abs(a.effetto));
  const verso = Math.abs(delta) < 1 ? "è rimasto uguale" : delta > 0 ? `è salito di ${eur(delta)}` : `è sceso di ${eur(delta)}`;
  const pesano = pezzi.filter((p) => Math.abs(p.effetto) >= 1), fermoTutto = Math.abs(delta) < 1;
  const forti = fermoTutto ? [] : pesano.filter((p) => p.effetto > 0 === delta > 0).slice(0, 2);
  const contro = fermoTutto ? undefined : pesano.find((p) => p.effetto > 0 !== delta > 0 && Math.abs(p.effetto) >= Math.abs(forti[0]?.effetto ?? 0) * 0.1);
  // «a costo del personale per rotta quasi invariato» solo se il suo effetto è sotto un decimo della differenza
  const pers = pezzi.find((p) => p.chiave === "personale");
  const fermo = pers && !forti.includes(pers) && pers !== contro && Math.abs(pers.effetto) < Math.abs(delta) * 0.1 ? ", a costo del personale per rotta quasi invariato" : "";
  const scritto = (p: Pezzo) => `${p.testo} (${p.effetto >= 0 ? "+" : "−"}${eur(p.effetto)})`;
  const frase = forti.length
    ? `Il margine di ${ds} ${verso} perché ${forti.map(scritto).join(" e ")}${fermo}.${contro ? ` In senso contrario: ${scritto(contro)}.` : ""}`
    : `Il margine di ${ds} ${verso}.`;
  return { prima: mP, dopo: mD, delta, pezzi, frase };
}
