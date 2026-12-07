/**
 * Categoria di una voce di cedolino (le categorie di buste.ts), dal codice e dalla descrizione stampata.
 * Serve a ricavare dall'Archivio buste il costo per persona (BustaCostoPersona) senza rileggere i PDF.
 * null = la voce non è né una competenza di costo né un'assenza trattenuta (730, righe figurative, totali).
 */
export function categoriaVoce(codice: string, descrizione: string, v: { competenza?: number; trattenuta?: number }): string | null {
  const d = descrizione.toUpperCase(), c = codice.toUpperCase();
  if (/^L[01]\d{3}$/.test(c) || d.startsWith("730")) return null; // conguagli del 730: non sono costo
  const tratt = !v.competenza && !!v.trattenuta;
  if (tratt) {
    if (/RECUP.*(13|14|MENSIL)|(13|14)\.?MA.*RECUP|LIQ\.? ?MENSILE RECUP/.test(d)) return null; // storno di una mensilità anticipata: non è una trattenuta alla persona
    if (/ASSENZA|ASS\.?ZA|ASS\. ?PER|ASS\. ?INGIUST|SCIOPERO|SOSPENS|NON RETRIB|ASPETTATIVA|RITARD/.test(d)) return "ASSENZE_NON_PAGATE";
    if (/STRADAL|INFRAZ/.test(d)) return "T_MULTE";
    if (/DANN|DISCIPLIN|CONTESTAZ/.test(d)) return "T_DANNI_DISCIPLINARI";
    if (/SINDAC/.test(d)) return "T_SINDACALI";
    if (/PIGNOR|CESSIONE|DELEGA|PROC\.? ?LIQUID/.test(d)) return "T_TERZI";
    return "T_ANTICIPI_ALTRE";
  }
  if (!v.competenza) return null;
  if (/^REST\.? ?PIGNOR/.test(d)) return null; // restituzione di una trattenuta girata a terzi
  if (/TRASFERT|DIARIA/.test(d)) return "TRASFERTE";
  if (/CARENZA|INTEGR.*(MAL|INF)|INTEGRAZIONE INFORT|INTEGR\.MALATTIA|INTEGR\.? ?RICOVERO/.test(d)) return "MALATTIA_AZIENDA";
  if (/\bINPS\b|\bINAIL\b|CONG\.? ?PARENT|MATERNIT|L\.? ?104|ALLATTAM|DONAZ|CONGEDO|ANF|ASSEGN/.test(d) || /^PI/.test(c)) return "ANTICIPI_INPS";
  if (/TREDIC|QUATTORD|13\.?MA|14\.?MA|13A|14A/.test(d)) return "MENSILITA";
  if (/LIQUID|FERIE NON GOD|IND\.? ?SOST\.? ?FERIE|RES\.? ?FERIE/.test(d)) return "FERIE_LIQUIDATE";
  if (/TFR|T\.F\.R|PREAVV|INCENTIV|TRANSAZ|ESODO/.test(d)) return "FINE_RAPPORTO";
  if (/STRAORD|SUPPL/.test(d)) return "STRAORDINARI";
  if (/MAGG/.test(d)) return "MAGGIORAZIONI";
  if (/FESTIVIT/.test(d)) return "FESTIVITA";
  if (/PREMI|PDR|UNA TANTUM|BONUS|TICKET|WELFARE|ARR\. ?RINN/.test(d)) return "PREMI";
  if (/RIMB/.test(d)) return "RIMBORSI";
  if (/INDENN|\bIND\.|REPERIB|CASSA|FLESSIB|SPEZZAT|COORDIN|SUPERMINIMO ASS/.test(d)) return "INDENNITA";
  if (/RETRIBUZ|E\.D\.R|EDR|FERIE|R\.O\.L|ROL|EX ?FEST|PERMESS|SCATT|SUPERMIN|PAGA|CONTING|EPA|E\.P\.A/.test(d)) return "RETRIBUZIONE";
  return "ALTRO";
}
