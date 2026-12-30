/**
 * Il giro guidato di chi apre la proposta di tariffa GLS (titolare 30/12/2026: «al primo accesso spiegaglielo nel tour»). Parte da solo
 * la prima volta e si rifà con «Rivedi il giro» (?tour=proposta). Niente cifre qui: stanno nella pagina.
 */
import type { PassoTour } from "./tour";
import { PAGINA_ASSENZE, PAGINA_PROPOSTA } from "@/domain/gls/accessoPenali";

export const CHIAVE_TOUR_PROPOSTA = "proposta-v1";
const pagina = PAGINA_PROPOSTA;

export const passiProposta = ({ nome, chat, password }: { nome: string; /** la chat è accesa sul sito */ chat: boolean; /** ha ancora la password data da altri */ password: boolean }): PassoTour[] => [
  { id: "prop-benvenuto", bersaglio: null, tipo: "benvenuto", titolo: `Ciao ${nome}, ti do il benvenuto`,
    testo: ["Qui trovi la proposta di tariffa per GLS, con i conti che la reggono.", `Ti faccio vedere dove guardare${chat ? " e come fare domande a Claude, l'assistente," : ""} in due minuti.`] },
  { id: "prop-prezzo", bersaglio: "prop-prezzo", pagina, titolo: "Il prezzo che proponiamo",
    testo: ["Quattro riquadri, uno per periodo: il prezzo a spedizione, quello a rotta e quante spedizioni per rotta garantiamo.", "Sotto si apre la tabella completa. L'Excel si scarica dal pulsante in alto."] },
  { id: "prop-resta", bersaglio: "prop-resta", pagina, titolo: "Quanto ci resta",
    testo: ["La stessa proposta vista da noi: quello che rimane ogni mese, con i costi del 2026 e con gli aumenti del 2027.", "Questi numeri sono nostri: a GLS va solo il primo foglio dell'Excel."] },
  { id: "prop-prova", bersaglio: "prop-prova", pagina, titolo: "Prova a cambiare un numero",
    testo: ["Responsabili che escono, malattie, prezzo, volumi: scrivi il tuo numero e il conto si rifà subito.", "È una prova: non salva niente e non cambia la proposta."] },
  { id: "prop-malattie", bersaglio: "assenteismo", pagina: PAGINA_ASSENZE, titolo: "Quanto pesano le malattie",
    testo: ["Malattie e infortuni degli autisti GLS, mese per mese. Tocca un numero per vedere quanti giorni e quante persone.", "La ritrovi nel menu, sotto «Cruscotto GLS»."] },
  ...(chat ? [
    { id: "prop-chiedi", bersaglio: "chiedi", pagina, titolo: "✦ Chiedi: parla con Claude",
      testo: ["Premi «Chiedi» e scrivi come parleresti a un collega. Per esempio: «perché il prezzo scende?», oppure «e se le malattie non scendono?».", "Claude legge la proposta e rifà i conti. Può sbagliare: controlla dal link che ti dà."] },
    { id: "prop-modifica", bersaglio: "chiedi", pagina, titolo: "Vuoi cambiare qualcosa?",
      testo: ["Dillo nella stessa chat. Claude riassume la richiesta, ti chiede conferma e la manda al titolare.", "Quando il titolare decide ti arriva un avviso. Le tue richieste sono anche in «Richieste modifica», nel menu."] },
  ] satisfies PassoTour[] : []),
  ...(password ? [{ id: "prop-password", bersaglio: "account", pagina, titolo: "Scegli una password tua", testo: ["Quella di adesso te l'ha data un altro. Cambiarla è facoltativo, ma te lo consigliamo.", "Tocca il cerchio con le tue iniziali, o l'avviso in alto: ci vuole un minuto."] } satisfies PassoTour] : []),
  { id: "prop-fine", bersaglio: null, tipo: "fine", titolo: "Tutto qui", testo: ["Per cominciare:"] },
];
