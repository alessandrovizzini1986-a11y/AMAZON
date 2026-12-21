/**
 * Dice se React ha già «acceso» (idratato) il pezzo di pagina in cui sta `el`.
 *
 * Perché serve: il contenuto delle pagine arriva dopo il guscio, a pezzi, e React lo accende un pezzo alla volta, quando
 * ha tempo. Finché un pezzo non è acceso, React si aspetta di trovarlo identico a come l'ha mandato il server: un
 * elemento aggiunto a mano prima (per esempio il pulsante «Mostra tutte le N righe» di `TabelleMobile`) gli fa buttare
 * via il pezzo e ridisegnarlo da capo («Minified React error #418»). Dopo l'accensione React non ricontrolla più, e
 * aggiungere un elemento non dà problemi. Gli attributi (data-…, role) non contano: quelli si possono mettere anche prima.
 *
 * Come lo si sa: React non ha una funzione per chiederlo, ma lo decide lui stesso per ogni evento che riceve. Se un
 * evento «continuo» (passaggio del mouse, cattura del puntatore…) arriva su un pezzo non ancora acceso, React lo mette
 * da parte per dopo e gli ferma la strada (`stopPropagation`, nel suo ascolto sul documento): l'evento non arriva
 * all'elemento. Qui si manda all'elemento un evento finto di quel tipo, uno che nessuno nel sito ascolta
 * (`gotpointercapture`), e si guarda se arriva: se arriva, il pezzo è acceso (oppure React non lo controlla per niente,
 * come il testo dei corsi messo con innerHTML). La risposta è quella di React, anche per un pezzo che ha cominciato ad
 * accendere ma non ha ancora finito. In più, un evento messo da parte dice a React di accendere prima quel pezzo.
 *
 * Se un domani React non fermasse più questi eventi, la funzione risponderebbe sempre «acceso» e si tornerebbe al difetto
 * di prima (errore saltuario sui telefoni lenti), non a uno nuovo: va rimisurato con `scripts/misura-accensione.cjs`
 * a ogni cambio di versione di Next o di React. Nessuno nel sito deve ascoltare `onGotPointerCapture` (c'è un test).
 */
const EVENTO = "gotpointercapture";
/** Un numero di puntatore che un mouse o un dito non hanno mai: React tiene da parte un solo evento per puntatore. */
const PUNTATORE = 2147480000;

export function accesa(el: Element): boolean {
  if (typeof PointerEvent !== "function") return true;
  let arrivato = false;
  const senti = () => { arrivato = true; };
  el.addEventListener(EVENTO, senti);
  try { el.dispatchEvent(new PointerEvent(EVENTO, { bubbles: true, pointerId: PUNTATORE })); } catch { arrivato = true; }
  el.removeEventListener(EVENTO, senti);
  return arrivato;
}
