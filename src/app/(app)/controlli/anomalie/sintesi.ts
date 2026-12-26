/**
 * La risposta in testa ad Anomalie. Tre casi: ci sono, non ci sono, non si può dire (nessun mese completo, o nel mese troppo poche
 * station da confrontare: è un dato che manca, non zero). `mese` è già scritto in parole; `giudicate` = le station confrontate
 * davvero, `nonGiudicate` = le altre delle 7 (GLS non è mai giudicata qui e non conta).
 */
export function fraseAnomalie(x: { mese: string; quante: number; giudicate: number; nonGiudicate: number } | null): string {
  if (!x) return "Non so dirlo: non c'è ancora un mese con i dati completi.";
  const quando = `${/^a/i.test(x.mese) ? "ad" : "a"} ${x.mese}`; // «ad aprile», «ad agosto»
  if (!x.giudicate) return `Non so dirlo: ${quando} troppo poche station hanno i dati completi per fare il confronto.`;
  const fuori = x.nonGiudicate ? ` Di ${x.nonGiudicate === 1 ? "una station" : `${x.nonGiudicate} station`} non lo so: i dati non sono completi.` : "";
  if (x.quante) return `${quando[0].toUpperCase()}${quando.slice(1)} ${x.quante === 1 ? "c'è 1 numero" : `ci sono ${x.quante} numeri`} fuori dal solito.${fuori}`;
  const tra = !x.nonGiudicate ? "" : x.giudicate === 1 ? "nell'unica station con i dati completi, " : `tra le ${x.giudicate} station con i dati completi, `;
  return `No: ${tra}${quando} non c'è niente fuori dal solito.${fuori}`;
}
