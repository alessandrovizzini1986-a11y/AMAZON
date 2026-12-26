/**
 * Glossario: sigle e parole del lavoro che chi arriva da fuori non conosce.
 * Fonte unica per la pagina del Vademecum (content/vademecum/18-glossario.md, tenuta allineata da un test)
 * e per le spiegazioni al passaggio del mouse (src/components/Sigle.tsx).
 */
import { CODICI_GLS } from "./codiciGls";

export type VoceGlossario = { sigla: string; nome: string; spiega: string; tema: "Persone e costi" | "Amazon" | "GLS" | "Mezzi e spese" | "Sito"; /** dove porta il clic, se non è il Glossario */ link?: string };

export const GLOSSARIO: VoceGlossario[] = [
  { sigla: "ROL", nome: "Riduzione orario di lavoro", spiega: "Ore di permesso retribuito che maturano ogni mese: si usano a ore e il saldo è in busta.", tema: "Persone e costi" },
  { sigla: "PNR", nome: "Permesso non retribuito", spiega: "Assenza autorizzata che non si paga: in busta deve esserci la trattenuta.", tema: "Persone e costi" },
  { sigla: "CCNL", nome: "Contratto collettivo nazionale", spiega: "Il contratto di categoria che fissa paghe, orari e regole: per noi Logistica, Trasporto merci e Spedizione.", tema: "Persone e costi" },
  { sigla: "CTD", nome: "Contratto a tempo determinato", spiega: "Contratto con una data di fine (CTI è quello a tempo indeterminato). FT tempo pieno, PT part-time.", tema: "Persone e costi" },
  { sigla: "LUL", nome: "Libro unico del lavoro", spiega: "I cedolini del mese con il calendario delle presenze di ogni dipendente: è la busta paga ufficiale.", tema: "Persone e costi" },
  { sigla: "F24", nome: "Modello di pagamento di tasse e contributi", spiega: "Il modulo con cui si versano tasse, ritenute e contributi; la quietanza è la ricevuta del pagamento.", tema: "Persone e costi" },
  { sigla: "DM10", nome: "Denuncia contributiva INPS", spiega: "La dichiarazione mensile all'INPS dei contributi dei dipendenti; l'attestazione dice periodo e data di presentazione.", tema: "Persone e costi" },
  { sigla: "UNIEMENS", nome: "Invio mensile all'INPS", spiega: "Il flusso mensile con retribuzioni e contributi di ogni dipendente; la ricevuta riporta azienda, periodo e numero di denunce.", tema: "Persone e costi" },
  { sigla: "INPS", nome: "Istituto nazionale della previdenza sociale", spiega: "L'ente a cui si versano i contributi per pensioni, malattia e disoccupazione.", tema: "Persone e costi" },
  { sigla: "INAIL", nome: "Assicurazione contro gli infortuni sul lavoro", spiega: "L'ente che assicura i dipendenti per gli infortuni: il premio si paga ogni anno in autoliquidazione.", tema: "Persone e costi" },
  { sigla: "IRPEF", nome: "Imposta sul reddito delle persone fisiche", spiega: "La tassa sullo stipendio, trattenuta in busta e versata con l'F24.", tema: "Persone e costi" },
  { sigla: "D.U.R.C.", nome: "Documento unico di regolarità contributiva", spiega: "Il certificato che l'azienda è in regola con INPS e INAIL; vale 120 giorni e va ricaricato prima che scada.", tema: "Persone e costi" },
  { sigla: "DURF", nome: "Documento unico di regolarità fiscale", spiega: "Il certificato dell'Agenzia delle Entrate che l'azienda è in regola con le tasse, chiesto negli appalti; ha una scadenza come il D.U.R.C.", tema: "Persone e costi" },
  { sigla: "TRC", nome: "TRC payroll file", spiega: "Il modello Excel di Amazon con ore, paga netta e lorda di ogni lavoratore per station, da caricare ogni mese nel Compliance Tool.", tema: "Persone e costi" },
  { sigla: "WHC", nome: "Working Hours Compliance", spiega: "Il modello Excel di Amazon sulle ore lavorate, da caricare nel Compliance Tool (folder Varie) entro il 20 del mese dopo.", tema: "Persone e costi" },
  { sigla: "EBILOG", nome: "Ente bilaterale della logistica", spiega: "L'ente del CCNL Logistica a cui sono iscritti i dipendenti; Amazon chiede l'elenco degli iscritti ogni tre mesi.", tema: "Persone e costi" },
  { sigla: "SANILOG", nome: "Fondo sanitario della logistica", spiega: "L'assistenza sanitaria integrativa del CCNL Logistica; Amazon chiede la documentazione ogni sei mesi.", tema: "Persone e costi" },
  { sigla: "PEC", nome: "Posta elettronica certificata", spiega: "Una mail che vale come raccomandata con ricevuta di ritorno: si usa per contestazioni e comunicazioni ufficiali.", tema: "Persone e costi" },
  { sigla: "CSV", nome: "File di dati a colonne", spiega: "Un file di testo con i dati separati da virgole o punti e virgola (per esempio gli «Addetti alla consegna» del portale Amazon): si apre con Excel.", tema: "Sito" },
  { sigla: "PDR", nome: "Premio di Risultato", spiega: "Premio che Amazon paga a parte, con una fattura per station (\"Incentives - Premio di Risultato\"). Nel fatturato è una categoria a sé: non è un incentivo e non entra nel forecast.", tema: "Amazon" },
  { sigla: "DSP", nome: "Delivery Service Partner", spiega: "L'azienda che fa le consegne per Amazon: noi (Professional Solutions) su 7 station.", tema: "Amazon" },
  { sigla: "DS", nome: "Delivery Station", spiega: "Il magazzino Amazon da cui partono i furgoni, con un codice: DER1, DER2, DLO2, DLO4, DLO5, DLZ2, DVN1. GLS è la sede di Castel Maggiore.", tema: "Amazon" },
  { sigla: "CDC", nome: "Centro di costo", spiega: "Il codice contabile a cui va ogni costo e ricavo: 5569 per Amazon, 5565 per GLS. Gli altri CDC sono di altri progetti.", tema: "Persone e costi" },
  { sigla: "SIC", nome: "Dipendenti interni", spiega: "Autisti assunti da Professional Solutions (contratti CTI FT, CTI PT, Dispatcher). La busta del mese M si paga il 27 del mese dopo.", tema: "Persone e costi" },
  { sigla: "CTI", nome: "Contratto dei dipendenti SIC", spiega: "Il contratto dei SIC: FT a tempo pieno, PT part-time (anche 32 ore a settimana).", tema: "Persone e costi" },
  { sigla: "STD", nome: "Somministrati", spiega: "Autisti in somministrazione tramite Adecco: il costo arriva nella fattura ADIT del mese di competenza.", tema: "Persone e costi" },
  { sigla: "MOG", nome: "Monte ore garantito", spiega: "Le ore al mese che un somministrato ha pagate anche se ne lavora meno (file ADECCO_PS): se non le raggiunge, Adecco ci addebita la differenza. Per le multe chi ha il MOG si tratta come gli altri somministrati.", tema: "Persone e costi" },
  { sigla: "ADIT", nome: "Fattura dell'agenzia Adecco", spiega: "La fattura mensile dei somministrati: arriva circa 5 settimane dopo la fine del mese e dice il loro costo vero.", tema: "Persone e costi" },
  { sigla: "CDL", nome: "Costo del lavoro base", spiega: "Il costo mensile di base di ogni dipendente SIC, dal file HR DB_CDL_base. Senza CDL il sito usa la media del contratto nella station.", tema: "Persone e costi" },
  { sigla: "Payroll", nome: "Costi del personale PS", spiega: "Il file con le paghe vere dei dipendenti: quando arriva sostituisce la stima.", tema: "Persone e costi" },
  { sigla: "F.O.", nome: "Foglio mensile dei costi per cliente", spiega: "I file Costi F.O. (uno Amazon, uno GLS) con tutti i costi del mese per voce: il sito prepara i fogli da spostarci dentro.", tema: "Persone e costi" },
  { sigla: "Open book", nome: "Fatturazione a costi documentati", spiega: "Il contratto GLS: ogni mese si fatturano a GLS i costi del mese prima (pedaggi di due mesi prima) più costi accessori, 7 % di struttura e 6,5 % di margine.", tema: "Persone e costi" },
  { sigla: "Accantonamenti", nome: "Costi maturati non ancora pagati", spiega: "Straordinari, ferie e permessi del mese che verranno pagati dopo: nel F.O. si tolgono quelli del mese prima e si aggiungono quelli del mese.", tema: "Persone e costi" },
  { sigla: "Competenza", nome: "Mese di competenza", spiega: "Il mese in cui il lavoro è stato fatto, diverso dal mese in cui arriva la fattura o si paga la busta (registrazione).", tema: "Persone e costi" },
  { sigla: "Tracking", nome: "Fogli presenze delle station", spiega: "I file con le ore di ogni autista, giorno per giorno, dipendenti e somministrati separati: da lì nascono buste e stime dei costi.", tema: "Persone e costi" },
  { sigla: "Badgebox", nome: "Timbrature GLS", spiega: "L'app con cui il personale GLS timbra: il sito la confronta con le presenze per trovare chi non timbra.", tema: "Persone e costi" },
  { sigla: "Teste", nome: "Persone", spiega: "Numero di persone (per contratto o station), da non confondere con le ore o le giornate.", tema: "Persone e costi" },
  { sigla: "OS", nome: "Operation Supervisor", spiega: "Chi segue una station e ne corregge il tracking. Nei testi si trova anche «Ops» o «operations»: sono le stesse persone.", tema: "Persone e costi" },
  { sigla: "fatt_2026", nome: "Foglio delle righe di fattura Amazon", spiega: "Nel file AGGREGATO: una riga per ogni riga delle fatture Amazon, con DS, data, descrizione, imponibile (AVERE) e macroarea.", tema: "Amazon" },
  { sigla: "AVERE", nome: "Imponibile", spiega: "L'importo senza IVA di una riga di fattura.", tema: "Amazon" },
  { sigla: "Week", nome: "Settimana Amazon", spiega: "Le settimane Amazon vanno da domenica a sabato: la numerazione può differire da quella del calendario.", tema: "Amazon" },
  { sigla: "Block", nome: "Rotta", spiega: "\"Block of 8 Hours 24 Minutes\": una rotta di un furgone per un giorno, pagata a tariffa fissa per tipo di rotta.", tema: "Amazon" },
  { sigla: "Forecast", nome: "Previsione delle rotte", spiega: "Le rotte che Amazon prevede per ogni station e giorno: servono a stimare quanto entrerà e quanti furgoni servono.", tema: "Amazon" },
  { sigla: "FuelAllowance", nome: "Rimborso carburante", spiega: "La riga di fattura con cui Amazon rimborsa il carburante: si confronta con la spesa Q8 della stessa settimana.", tema: "Amazon" },
  { sigla: "DNR", nome: "Consegnato ma non ricevuto", spiega: "Pacco segnato consegnato che il cliente dice di non aver ricevuto. Si misura ogni mille consegnati; il sito segnala gli autisti con più DNR del solito.", tema: "Amazon" },
  { sigla: "DCR", nome: "Tasso di completamento delle consegne (Delivery Completion Rate)", spiega: "Pacchi consegnati su quelli usciti in consegna, in percentuale. È una metrica della scorecard di Amazon.", tema: "Amazon" },
  { sigla: "DPMO", nome: "Difetti ogni milione di occasioni (Defects Per Million Opportunities)", spiega: "Quante volte succede una cosa ogni milione di occasioni: Amazon misura così DNR, DSC, LoR e giudizi negativi, per confrontare station grandi e piccole.", tema: "Amazon" },
  { sigla: "DSC", nome: "Delivery Success Conditions", spiega: "Metrica della scorecard di Amazon: i difetti sulle condizioni di riuscita della consegna, contati ogni milione di occasioni (DSC DPMO). Più basso è meglio.", tema: "Amazon" },
  { sigla: "LoR", nome: "Lost On Road", spiega: "Pacchi persi per strada: Amazon li conta ogni milione di occasioni (LoR DPMO). Nei dati che il sito scarica dal portale questa metrica non c'è.", tema: "Amazon" },
  { sigla: "Contact Compliance", nome: "Conformità dei contatti (CC %)", spiega: "Le volte in cui l'autista ha contattato il cliente prima di riportare il pacco, su quelle in cui doveva. È una metrica della scorecard di Amazon.", tema: "Amazon" },
  { sigla: "AMZL", nome: "Programma Amazon Logistics", spiega: "Il programma di Amazon delle nostre station: le metriche della scorecard che il sito scarica (DCR, CC, DNR, DSC) sono di questo programma.", tema: "Amazon" },
  { sigla: "AMXL", nome: "Altro programma di Amazon", spiega: "Ha metriche sue: KPU % (concessioni per unità), DSLP % (performance a livello di slot di consegna), NFPS DPMO (Negative Feedback Per Service). Nel sito non ci sono dati di questo programma.", tema: "Amazon" },
  { sigla: "CDF", nome: "Customer Delivery Feedback", spiega: "I giudizi negativi dei clienti sulla consegna. Nella scorecard di Amazon si contano ogni milione di pacchi (CDF DPMO).", tema: "Amazon" },
  { sigla: "POD", nome: "Photo On Delivery", spiega: "La foto del pacco consegnato: la scorecard di Amazon misura quante consegne hanno la foto valida.", tema: "Amazon" },
  { sigla: "DVIC", nome: "Daily Vehicle Inspection Checklist", spiega: "Il controllo giornaliero del furgone che l'autista fa nell'app di Amazon: la scorecard misura quanti sono fatti bene.", tema: "Amazon" },
  { sigla: "VSA", nome: "Vehicle Safety Audit", spiega: "Le verifiche di sicurezza dei furgoni fatte da Amazon: la scorecard misura quante sono superate.", tema: "Amazon" },
  { sigla: "RTS", nome: "Ritorno in station", spiega: "Pacco riportato in station non consegnato (cliente assente, attività chiusa, accesso o indirizzo). Dal portale Amazon.", tema: "Amazon" },
  { sigla: "Costo per pacco", nome: "Costi ÷ pacchi affidati", spiega: "Quanto costa un pacco Amazon: i costi del mese (gli stessi di Quanto ci resta) divisi per i pacchi affidati, dal portale. Pagina Amazon → Costo di un pacco Amazon.", tema: "Amazon" },
  { sigla: "Giro portale", nome: "Preferito «FleetDSP – Giro portale»", spiega: "L'unico preferito del browser per il portale logistics.amazon.it: premuto sul portale, il sito scarica da solo pacchi, DNR, rotte, qualità e fatture nuove. Ogni giorno alle 14; si trova in Amazon → Rotte fatte.", tema: "Amazon" },
  { sigla: "Transporter ID", nome: "Codice autista di Amazon", spiega: "Il codice con cui Amazon riconosce ogni autista (ID addetto alla consegna); il sito lo collega alla persona, dipendente o somministrato.", tema: "Amazon" },
  { sigla: "Settimana Amazon", nome: "Settimana domenica–sabato", spiega: "Come le fatture e il portale: ha lo stesso numero della settimana ISO (lunedì–domenica) ma comincia un giorno prima.", tema: "Amazon" },
  { sigla: "OTR Services", nome: "Rimborso pedaggi", spiega: "Da aprile 2025 la riga dei pedaggi in fattura Amazon si chiama così.", tema: "Amazon" },
  { sigla: "E3", nome: "Sede GLS di Castel Maggiore", spiega: "La sede GLS di Bologna dove lavoriamo in appalto: le sanzioni che GLS dà alla sede per il nostro lavoro ci vengono riaddebitate.", tema: "GLS" },
  { sigla: "E301", nome: "Punto A della sede E3", spiega: "Un «Punto» della sede di Castel Maggiore, con codici magazzino propri (91xx: 9110 ritardo linea, 9102 non in consegna). Nei report FIFO quasi tutte le spedizioni sono intestate a E301.", tema: "GLS" },
  { sigla: "GESC", nome: "Gruppo Executive Società Consortile", spiega: "La società del gruppo GLS che gestisce linee e centri di smistamento: emette anche sanzioni (linee, carico, peso), che ci vengono riaddebitate come quelle di GLS.", tema: "GLS" },
  { sigla: "PDX", nome: "Esito della spedizione", spiega: "Il codice che dice cosa è successo a una spedizione (consegnata, assente, rifiutata, ritardo linea…), dato dall'autista sul palmare o dal magazzino. Ogni spedizione arrivata ne deve avere uno ogni giorno: senza, 25 € al giorno.", tema: "GLS" },
  { sigla: "BRO", nome: "Borderò", spiega: "L'elenco delle spedizioni: quelle affidate a un autista (firmato sul palmare prima di uscire e al rientro) o quelle arrivate con una linea. La sera i BRO si trasmettono a GLS entro le 23:45.", tema: "GLS" },
  { sigla: "PDC", nome: "Prova di consegna", spiega: "La firma di chi riceve il pacco, con nome e cognome leggibili. Senza PDC la spedizione si paga: 100 € più il valore della merce (OP04).", tema: "GLS" },
  { sigla: "NAP", nome: "Nulla Al Passaggio", spiega: "La prova che l'autista è passato per un ritiro che non era pronto: il palmare chiede nome, cognome e firma della persona contattata. Incompleto o senza firma: 25 € (OS08).", tema: "GLS" },
  { sigla: "FIFO", nome: "Prima il vecchio", spiega: "First in, first out: le spedizioni arrivate prima escono prima. GLS sanziona quelle ferme da troppi giorni: 5 € al 3° giorno netto di ritardo, poi 2,50 €. Il Report FIFO arriva ogni giorno; la colonna FIFO ALERT = SI dice quali caricare per prime.", tema: "GLS" },
  { sigla: "MRS", nome: "File mensile della resa", spiega: "Il file che GLS manda ogni mese con arrivate, consegnate nei tempi, resa e performance di ogni sede: da lì si calcola la resa mancata (SA10).", tema: "GLS" },
  { sigla: "C/A", nome: "Contrassegno", spiega: "L'importo che il destinatario paga alla consegna, in contanti, POS o assegno come scritto sulla spedizione. Non incassato: 10% con minimo 50 € (OP06).", tema: "GLS" },
  { sigla: "ServiceNow", nome: "Piattaforma ticket di GLS", spiega: "Dove si segnalano eventi esterni (scioperi, meteo, linee in ritardo), reclami e richieste di storno. GLS toglie un evento esterno dal calcolo delle sanzioni solo se c'è il ticket, aperto il giorno stesso.", tema: "GLS" },
  { sigla: "PLUS", nome: "Spedizioni di valore", spiega: "Colli con merce di valore o appetibile (Safe Plus): viaggiano in gabbie sigillate e hanno un'area dedicata. Se si perdono per una procedura non rispettata si pagano per intero.", tema: "GLS" },
  { sigla: "ROD", nome: "Ritorno documenti firmati", spiega: "Servizio in cui l'autista fa firmare (o timbrare) un documento al destinatario e lo riporta. Busta vuota o documento non firmato: SA13 15 €, poi OP26 250 €. E-ROD è la versione con il documento da scansionare.", tema: "GLS" },
  { sigla: "FDV", nome: "Foglio di viaggio", spiega: "Il documento della linea: con la lettura del foglio di viaggio e del badge dell'autista all'arrivo si fissa l'ora di arrivo, cioè la prova di un ritardo linea.", tema: "GLS" },
  { sigla: "OPS", nome: "Ufficio operativo di GLS", spiega: "La direzione operativa GLS: riceve le notifiche dei problemi in distribuzione (PDX 19) e decide sulle controversie, per esempio sui disconoscimenti di firma (150 € alla sede che perde).", tema: "GLS" },
  { sigla: "PO.00", nome: "Procedura Addebiti & Sanzioni", spiega: "La procedura GLS con tutte le sanzioni e i loro importi (Rev.65 del 30/04/2026). Tutte le tabelle sono in Aiuto → Istruzioni, alla pagina delle penali GLS.", tema: "GLS" },
  { sigla: "Giacenza", nome: "Spedizione in attesa di istruzioni", spiega: "Spedizione non consegnabile (assente al 2° passaggio, rifiutata, indirizzo errato…) che resta in sede finché il mittente non dà lo svincolo. Si apre la sera stessa.", tema: "GLS" },
  { sigla: "Svincolo", nome: "Istruzioni su una giacenza", spiega: "La risposta del mittente su una giacenza: riconsegna, reso, inoltro. Se arriva entro le 18:00 si lavora in giornata; se non si rispetta: SA03 5 €.", tema: "GLS" },
  { sigla: "Backlog", nome: "Arretrato", spiega: "Le spedizioni ancora in sede che dovevano essere consegnate. Il lunedì costa 5 € ognuna oltre il 5% della media degli arrivi, a meno di consegnare il 155% della media tra sabato e lunedì.", tema: "GLS" },
  { sigla: "Linea", nome: "Camion tra le sedi GLS", spiega: "Il camion che di notte porta la merce in sede (arrivi) o la sera la porta via (partenze). L'ultima linea di E3 è prevista alle 7:00: oltre 45 minuti di ritardo si usa 9010 con PDX 17.", tema: "GLS" },
  { sigla: "Resa Inbound", nome: "Consegnate nei tempi ÷ arrivate", spiega: "La percentuale di spedizioni arrivate in sede e consegnate nei tempi, ogni mese. Sotto il target (94%, detto a voce da GLS) scatta la resa mancata, SA10.", tema: "GLS" },
  { sigla: "Delivery Performance", nome: "Consegnate nei tempi ÷ consegnabili", spiega: "La misura del contratto: comprende anche l'arretrato. Minimo 95%; dal 1/10/2026 sotto il 92% si toglie lo 0,8% del fatturato per ogni punto.", tema: "GLS" },
  { sigla: "Q8", nome: "Carte carburante", spiega: "Le fuel card Q8 dei furgoni: l'export mensile delle transazioni dà la spesa carburante per station.", tema: "Mezzi e spese" },
  { sigla: "Telepass", nome: "Pedaggi", spiega: "I dispositivi sui furgoni: il file mensile dà i pedaggi per station e settimana.", tema: "Mezzi e spese" },
  { sigla: "RMPP", nome: "Mancato pagamento pedaggio", spiega: "Lettera dell'autostrada per un pedaggio non pagato: non è una multa, si paga e si aggiunge ai pedaggi del mese.", tema: "Mezzi e spese" },
  { sigla: "ZTL", nome: "Zona a traffico limitato", spiega: "Accessi alle ZTL (per esempio Rimini) pagati come pedaggi, aggiunti al Telepass del mese.", tema: "Mezzi e spese" },
  { sigla: "Lista Targhe", nome: "Elenco dei mezzi", spiega: "Il file di riferimento della flotta: foglio Attivi (targa, station, contratto) e Cessati (mezzi restituiti).", tema: "Mezzi e spese" },
  { sigla: "LT", nome: "Noleggio a lungo termine", spiega: "Contratto di noleggio di più anni, con canone mensile fisso: è il contratto normale dei furgoni.", tema: "Mezzi e spese" },
  { sigla: "MT", nome: "Noleggio a medio termine", spiega: "Noleggio di alcuni mesi, più caro al mese del lungo termine: si usa per coprire i picchi o in attesa dei mezzi nuovi (per esempio ALD MT).", tema: "Mezzi e spese" },
  { sigla: "BT", nome: "Noleggio a breve termine", spiega: "Noleggio di giorni o settimane, il più caro al giorno: per le emergenze.", tema: "Mezzi e spese" },
  { sigla: "Sostitutivo", nome: "Mezzo sostitutivo", spiega: "Il furgone dato dal noleggiatore mentre il nostro è in officina: non si paga.", tema: "Mezzi e spese" },
  { sigla: "Canone", nome: "Costo mensile del noleggio", spiega: "Quanto si paga al mese per un furgone a noleggio; dalla fattura del noleggiatore, altrimenti stimato.", tema: "Mezzi e spese" },
  { sigla: "Rischio", nome: "Punteggio di rischio delle assenze", spiega: "Da 0 a 100: 50 = come tutte le station insieme, 100 = il doppio o più. Conta insieme malattia (50%), numero di infortuni (25%) e durata degli infortuni (25%), dalle buste.", tema: "Persone e costi" },
  { sigla: "Audit", nome: "Registro delle modifiche", spiega: "Nel menu si chiama «Chi ha fatto cosa»: ogni salvataggio importante lascia una riga, con chi e quando.", tema: "Sito" },
  { sigla: "Anteprima", nome: "Prova prima di salvare", spiega: "Il sito mostra cosa cambierebbe: nulla si scrive finché non premi Applica o Salva.", tema: "Sito" },
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Sigle riconosciute nei testi (solo quelle in maiuscolo o con il punto: le parole comuni no, per non sottolineare tutto). */
/** Voci con la spiegazione al passaggio del mouse: il glossario più i codici GLS (sanzioni e procedure). */
export const VOCI_SPIEGATE: VoceGlossario[] = [...GLOSSARIO, ...CODICI_GLS.map((c) => ({ ...c, tema: "GLS" as const }))];
export const SIGLE_TESTO = VOCI_SPIEGATE.filter((g) => /^[A-Z][A-Z0-9.]+$/.test(g.sigla) || ["fatt_2026", "FuelAllowance", "C/A", "ServiceNow", "Rischio"].includes(g.sigla));
export const REGEX_SIGLE = new RegExp(`(?<![\\w.])(${SIGLE_TESTO.map((g) => escape(g.sigla)).sort((a, b) => b.length - a.length).join("|")})(?![\\w])`, "g");
export const voceDi = (sigla: string) => VOCI_SPIEGATE.find((g) => g.sigla === sigla) ?? null;

/** Divide un testo in pezzi: stringhe e sigle (ogni sigla spiegata solo alla prima comparsa). */
export function pezziConSigle(testo: string): (string | VoceGlossario)[] {
  const out: (string | VoceGlossario)[] = [];
  const viste = new Set<string>();
  let da = 0;
  for (const m of testo.matchAll(REGEX_SIGLE)) {
    const v = voceDi(m[1]);
    if (!v || viste.has(v.sigla)) continue;
    viste.add(v.sigla);
    if (m.index! > da) out.push(testo.slice(da, m.index));
    out.push(v);
    da = m.index! + m[1].length;
  }
  if (da < testo.length) out.push(testo.slice(da));
  return out;
}

/** Le sigle di un testo, ognuna una volta sola: per la riga «Sigle» delle «i» (si legge anche toccando, sul telefono). */
export const sigleDi = (...testi: (string | undefined)[]): VoceGlossario[] => {
  const viste = new Map<string, VoceGlossario>();
  for (const t of testi) if (t) for (const p of pezziConSigle(t)) if (typeof p !== "string" && !viste.has(p.sigla)) viste.set(p.sigla, p);
  return [...viste.values()];
};
