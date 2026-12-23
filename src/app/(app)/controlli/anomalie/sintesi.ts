/**
 * La risposta in testa ad Anomalie. Tre casi: ci sono, non ci sono, non si può dire (nessun mese con i dati completi: è un dato
 * che manca, non zero). `mese` è già scritto in parole; `nonGiudicate` = le station di quel mese con i dati incompleti.
 */
export function fraseAnomalie(x: { mese: string; quante: number; nonGiudicate: number } | null): string {
  if (!x) return "Non so dirlo: non c'è ancora un mese con i dati completi.";
  const fuori = x.nonGiudicate ? ` ${x.nonGiudicate} station non ${x.nonGiudicate === 1 ? "è giudicata" : "sono giudicate"}: i dati di quel mese non sono completi.` : "";
  const quando = `${/^a/i.test(x.mese) ? "ad" : "a"} ${x.mese}`; // «ad aprile», «ad agosto»
  return (x.quante ? `Sì: ${quando} ${x.quante === 1 ? "c'è 1 numero" : `ci sono ${x.quante} numeri`} fuori dal solito.` : `No: ${quando} non c'è niente fuori dal solito.`) + fuori;
}
