/** Quante persone possono entrare e quante hanno ancora la password data da altri (contano solo gli attivi). */
export function fraseUtenti(utenti: { active: boolean; deveCambiarePassword: boolean }[], filtrati = false): string {
  const attivi = utenti.filter((u) => u.active), daCambiare = attivi.filter((u) => u.deveCambiarePassword).length;
  if (!utenti.length) return filtrati ? "Nessun utente con questi filtri." : "Non c'è ancora nessun utente.";
  const testa = `${attivi.length} ${attivi.length === 1 ? "persona può entrare" : "persone possono entrare"}${filtrati ? " tra quelle trovate" : ""}`;
  return `${testa}, ${daCambiare === 0 ? "e nessuno deve ancora cambiare la password" : `${daCambiare} ${daCambiare === 1 ? "deve" : "devono"} ancora cambiare la password`}.`;
}
