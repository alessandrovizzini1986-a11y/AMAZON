/**
 * Cosa succede alla parte GLS del payroll trascinato in Costi GLS: si conserva solo se il nome del file dice il mese della
 * pagina. La pagina lo dice sempre, e se non l'ha conservato dice perché; se ne ha sostituito uno dice di quale mese.
 */
const it = (m: string) => m.split("-").reverse().join("/");

export function esitoPayrollGls(x: {
  /** righe di GLS nel file */
  righe: number; dipendenti: number;
  /** il mese scritto nel nome del file, null se non c'è */
  meseFile: string | null; mesePagina: string; puoSalvare: boolean;
  /** per il mese della pagina ce n'era già uno conservato */
  cera: boolean;
}): { conserva: boolean; /** il mese lo deve dire chi carica */ chiedi: boolean; frase: string } {
  const no = (frase: string, chiedi = false) => ({ conserva: false, chiedi, frase });
  if (!x.righe) return no("Non ho conservato niente: nel file non c'è nessuna riga di GLS (CDC 5565).");
  if (!x.puoSalvare) return no("Non l'ho conservato: lo uso per i conti di questa pagina, ma può conservarlo solo chi calcola i costi.");
  if (!x.meseFile) return no("Non l'ho conservato: nel nome del file non c'è il mese.", true);
  if (x.meseFile !== x.mesePagina) return no(`Non l'ho conservato: il nome del file dice ${it(x.meseFile)}, la pagina è su ${it(x.mesePagina)}. Lo uso per i conti di questa pagina; per conservarlo scegli ${it(x.meseFile)} qui sopra e trascinalo di nuovo.`);
  return { conserva: true, chiedi: false, frase: `Payroll GLS di ${it(x.mesePagina)} conservato, ${x.dipendenti} ${x.dipendenti === 1 ? "dipendente" : "dipendenti"}: la prossima volta non serve ricaricarlo.${x.cera ? ` Ha preso il posto di quello di ${it(x.mesePagina)} che c'era già.` : ""}` };
}
